export const CHECKED_ACCOUNT_KEY = 'confirm-identity-account';

// The account id a provider check left as, kept so the return page can name a different account.
export const rememberCheckedAccount = (userId: string): void => {
  window.sessionStorage.setItem(CHECKED_ACCOUNT_KEY, userId);
};

// Reads and clears the id, so one check is compared once.
export const takeCheckedAccount = (): string | null => {
  const userId = window.sessionStorage.getItem(CHECKED_ACCOUNT_KEY);
  window.sessionStorage.removeItem(CHECKED_ACCOUNT_KEY);
  return userId;
};
