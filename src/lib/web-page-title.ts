const pageTitles: Readonly<Record<string, string>> = {
  '/': 'Home',
  '/about': 'About',
  '/account-deleted': 'Account Deleted',
  '/delete-account': 'Delete Account',
  '/reset-password': 'Choose a New Password',
  '/admin': 'Admin',
  '/admin/badges': 'Badges',
  '/admin/badges/edit': 'Badge Editor',
  '/admin/countdowns': 'Countdowns',
  '/admin/countdowns/edit': 'Countdown Editor',
  '/admin/notifications': 'Notifications',
  '/admin/notifications/new': 'New Notification',
  '/admin/players': 'Players',
  '/admin/rounds': 'Rounds',
  '/admin/rounds/edit': 'Edit Round',
  '/admin/rounds/new': 'New Round',
  '/admin/seasons': 'Seasons',
  '/admin/seasons/new': 'New Season',
  '/archive': 'Archive',
  '/login': 'Log In',
  '/native-entry': 'Home',
  '/password-reset': 'Reset Password',
  '/pending': 'Waiting for Approval',
  '/profile': 'Profile',
  '/profile/edit': 'Edit Profile',
  '/rankings': 'Rankings',
  '/settings': 'Settings',
  '/signup': 'Sign Up',
};

const dynamicTitles: readonly (readonly [RegExp, string])[] = [
  [/^\/admin\/rounds\/[^/]+\/stats$/, 'Round Stats'],
  [/^\/profile\/[^/]+\/history$/, 'Submission History'],
  [/^\/profile\/[^/]+$/, 'Player Profile'],
  [/^\/round\/[^/]+\/submit$/, 'Submit a Song'],
  [/^\/round\/[^/]+\/vote\/complete$/, 'Voting Complete'],
  [/^\/round\/[^/]+\/vote$/, 'Vote'],
  [/^\/round\/[^/]+$/, 'Round Details'],
  [/^\/season\/[^/]+\/recap$/, 'Season Recap'],
];

export function getWebPageTitle(pathname: string): string {
  const path = '/' + pathname.split('/').filter((segment) => segment && segment !== '(app)').join('/');
  const title = pageTitles[path] ?? dynamicTitles.find(([pattern]) => pattern.test(path))?.[1] ?? 'Page Not Found';
  return `QueueUp | ${title}`;
}
