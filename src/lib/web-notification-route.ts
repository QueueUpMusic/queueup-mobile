import type { Href } from 'expo-router';

export function getWebNotificationRoute(value: string | null, isStaff: boolean): Href {
  const path = value?.replace(/\/$/, '') || '/';
  switch (path) {
    case '/':
    case '/home': return '/(app)';
    case '/stats':
    case '/profile': return '/profile';
    case '/archive': return '/archive';
    case '/leaderboard':
    case '/rankings': return '/rankings';
    case '/admin/players':
    case '/control/users': return isStaff ? '/admin/players' : '/(app)';
  }

  const round = path.match(/^\/round\/(\d+)(?:\/(submit|songs|vote|voting-complete|vote\/complete))?$/);
  if (round) {
    const id = round[1];
    if (round[2] === 'submit' || round[2] === 'songs') return { pathname: '/round/[id]/submit', params: { id } };
    if (round[2] === 'vote') return { pathname: '/round/[id]/vote', params: { id } };
    if (round[2]) return { pathname: '/round/[id]/vote/complete', params: { id } };
    return { pathname: '/round/[id]', params: { id } };
  }

  const recap = path.match(/^\/seasons?\/(\d+)\/recap$/);
  if (recap) return { pathname: '/season/[id]/recap', params: { id: recap[1] } };

  const profile = path.match(/^\/(?:stats|profile)\/([^/]+)$/);
  if (profile) {
    try {
      const username = decodeURIComponent(profile[1]);
      if (username !== '.' && username !== '..' && /^[\p{L}\p{N}\p{M}_.@+-]+$/u.test(username)) {
        return { pathname: '/profile/[username]', params: { username } };
      }
    } catch { /* An invalid escape is not a player name. */ }
  }
  return '/(app)';
}
