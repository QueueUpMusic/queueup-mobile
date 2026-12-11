import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { acknowledgeNativePushPrompt, acknowledgeSeasonWelcome as apiAcknowledgeSeasonWelcome, clearCsrfToken, deleteAccount as apiDeleteAccount, getCsrfToken, getOnboarding, getProfile, getSeasons, getSession, login as apiLogin, logout as apiLogout, signup as apiSignup } from '@/lib/api';
import { ApiError, AuthStatus, OnboardingResponse, SeasonSummary, SessionResponse, SessionUser } from '@/types';
import { addNativePushTokenListener, refreshNativePushRegistration, unregisterNativePush } from '@/lib/native-push';
import * as Network from 'expo-network';

type AuthContextValue = {
  status: AuthStatus;
  user: SessionUser | null;
  profilePictureUrl: string | null;
  refreshProfilePicture: () => Promise<void>;
  onboarding: OnboardingResponse | null;
  seasonWelcome: SeasonSummary | null;
  acknowledgeSeasonWelcome: (seasonId: number) => Promise<void>;
  acknowledgeNativePushPrompt: () => Promise<void>;
  error: ApiError | null;
  refresh: (options?: { silent?: boolean }) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  signup: (payload: Parameters<typeof apiSignup>[0]) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (payload: Parameters<typeof apiDeleteAccount>[0]) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isApproved(session: SessionResponse): boolean {
  return session.user.approved || session.user.is_staff || session.user.is_superuser;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
  const [onboardingState, setOnboardingState] = useState<{
    userId: number;
    data: OnboardingResponse;
    season: SeasonSummary | null;
  } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const authGeneration = useRef(0);
  const logoutInFlight = useRef(false);
  const pendingPollInFlight = useRef(false);

  const applySession = useCallback((session: SessionResponse) => {
    setUser(session.user);
    setProfilePictureUrl(null);
    setStatus(isApproved(session) ? 'approved' : 'pending');
    setError(null);
  }, []);

  const refresh = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (logoutInFlight.current) return;
    const generation = authGeneration.current;
    if (!silent) setError(null);
    try {
      const session = await getSession();
      if (generation !== authGeneration.current) return;
      applySession(session);
    } catch (cause) {
      if (generation !== authGeneration.current) return;
      const apiError = cause instanceof ApiError ? cause : ApiError.networkError('Unable to reach QueueUp');
      if (apiError.statusCode === 401) {
        setUser(null);
        setProfilePictureUrl(null);
        setOnboardingState(null);
        setStatus('logged_out');
      } else if (!silent) {
        const networkState = await Network.getNetworkStateAsync().catch(() => null);
        if (generation !== authGeneration.current) return;
        setError(networkState?.isConnected === false || networkState?.isInternetReachable === false ? ApiError.offlineError() : apiError);
        setStatus('network_error');
      }
    }
  }, [applySession]);

  useEffect(() => {
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (status !== 'pending') return;
    const poll = async () => {
      if (pendingPollInFlight.current) return;
      pendingPollInFlight.current = true;
      try {
        await refresh({ silent: true });
      } finally {
        pendingPollInFlight.current = false;
      }
    };
    const interval = setInterval(() => { void poll(); }, 5000);
    return () => clearInterval(interval);
  }, [refresh, status]);

  useEffect(() => {
    const username = user?.username;
    if (status !== 'approved' || !username) return;
    let active = true;
    void getProfile(username).then((profile) => {
      if (active) setProfilePictureUrl(profile.player.picture_url);
    }).catch(() => {
      // Profile data is optional for the shared header; keep the initials fallback.
    });
    return () => { active = false; };
  }, [status, user?.username]);

  const userId = user?.id;
  const currentOnboarding = onboardingState?.userId === userId ? onboardingState : null;
  const onboarding = currentOnboarding?.data ?? null;
  const seasonWelcome = status === 'approved' && onboarding?.season_welcome?.acknowledged === false
    ? currentOnboarding?.season ?? null
    : null;

  const acknowledgePrompt = useCallback(async () => {
    const generation = authGeneration.current;
    await acknowledgeNativePushPrompt();
    if (generation !== authGeneration.current) return;
    setOnboardingState((current) => {
      if (!current || current.userId !== userId) return current;
      return { ...current, data: { ...current.data, native_push_prompt_seen: true } };
    });
  }, [userId]);

  const acknowledgeWelcome = useCallback(async (seasonId: number) => {
    const generation = authGeneration.current;
    await apiAcknowledgeSeasonWelcome(seasonId);
    if (generation !== authGeneration.current) return;
    setOnboardingState((current) => {
      const welcome = current?.data.season_welcome;
      if (!current || current.userId !== userId || welcome?.season_id !== seasonId) return current;
      return { ...current, data: { ...current.data, season_welcome: { ...welcome, acknowledged: true } } };
    });
  }, [userId]);

  useEffect(() => {
    if ((status !== 'approved' && status !== 'pending') || userId === undefined) return;
    let active = true;
    let latestRequest = 0;
    let triedPushRegistration = false;
    const load = async () => {
      const request = ++latestRequest;
      const generation = authGeneration.current;
      const isCurrent = () => active && request === latestRequest && generation === authGeneration.current;
      const data = await getOnboarding().catch(() => null);
      if (!data || !isCurrent()) return;
      if (data.native_notifications_enabled && !triedPushRegistration) {
        triedPushRegistration = true;
        void refreshNativePushRegistration().catch(() => {
          // Existing opt-in remains intact; Settings can retry registration.
        });
      }
      const welcome = data.season_welcome;
      const seasons = status === 'approved' && welcome && !welcome.acknowledged
        ? await getSeasons().catch(() => null)
        : null;
      if (!isCurrent()) return;
      setOnboardingState((current) => {
        const previous = current?.userId === userId ? current : null;
        const sameSeason = welcome && previous?.data.season_welcome?.season_id === welcome.season_id;
        const season = seasons?.seasons.find(({ id }) => id === welcome?.season_id);
        // A refresh may have started before an acknowledgement finished saving.
        return {
          userId,
          data: {
            ...data,
            native_push_prompt_seen: data.native_push_prompt_seen || previous?.data.native_push_prompt_seen === true,
            season_welcome: sameSeason && previous.data.season_welcome?.acknowledged
              ? { ...welcome, acknowledged: true }
              : welcome,
          },
          season: season ?? (sameSeason ? previous.season : null),
        };
      });
    };
    void load();
    const appStateListener = status === 'approved' ? AppState.addEventListener('change', (next) => {
      if (next === 'active') void load();
    }) : null;
    const tokenListener = addNativePushTokenListener();
    return () => { active = false; appStateListener?.remove(); tokenListener?.remove(); };
  }, [status, userId]);

  const login = useCallback(async (username: string, password: string) => {
    await getCsrfToken();
    await apiLogin({ username, password });
    await getCsrfToken();
    await refresh();
  }, [refresh]);

  const signup = useCallback(async (payload: Parameters<typeof apiSignup>[0]) => {
    await getCsrfToken();
    const session = await apiSignup(payload);
    applySession(session);

    // Django rotates its CSRF token after authentication. Account creation has
    // already succeeded, so refresh the token without turning a transient
    // follow-up failure into a signup failure.
    clearCsrfToken();
    void getCsrfToken().catch(() => clearCsrfToken());
  }, [applySession]);

  const endSession = useCallback(async (request: () => Promise<unknown>) => {
    if (logoutInFlight.current) throw new Error('Sign out already in progress');
    logoutInFlight.current = true;
    authGeneration.current += 1;
    try {
      await request();
      clearCsrfToken();
      setUser(null);
      setProfilePictureUrl(null);
      setOnboardingState(null);
      setError(null);
      setStatus('logged_out');
    } finally {
      authGeneration.current += 1;
      logoutInFlight.current = false;
    }
  }, []);

  const logout = useCallback(() => endSession(async () => {
    await unregisterNativePush();
    await getCsrfToken();
    await apiLogout();
  }), [endSession]);

  const deleteAccount = useCallback((payload: Parameters<typeof apiDeleteAccount>[0]) => (
    endSession(() => apiDeleteAccount(payload))
  ), [endSession]);

  const refreshProfilePicture = useCallback(async () => {
    if (!user?.username) return;
    try {
      const profile = await getProfile(user.username);
      setProfilePictureUrl(profile.player.picture_url);
    } catch {
      // The shared header can keep its initials fallback if this refresh fails.
    }
  }, [user]);

  const value = useMemo(() => ({
    status, user, profilePictureUrl, refreshProfilePicture, onboarding, seasonWelcome,
    acknowledgeSeasonWelcome: acknowledgeWelcome, acknowledgeNativePushPrompt: acknowledgePrompt,
    error, refresh, login, signup, logout, deleteAccount,
  }), [status, user, profilePictureUrl, refreshProfilePicture, onboarding, seasonWelcome, acknowledgeWelcome, acknowledgePrompt, error, refresh, login, signup, logout, deleteAccount]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
