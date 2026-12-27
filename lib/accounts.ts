// Built-in accounts: what the application asks of them.
//
// Sales Studio runs in two places. On a host that signs people in for it
// (ChatGPT Sites), identity arrives with each request and none of this is
// used. On your own server there is no such host, so the standalone build
// provides an implementation of `Accounts` (standalone/accounts.ts) and the
// application signs people in itself, with an email address and a password.
//
// This file has types and constants only, so both the browser and the server
// can import it.

export const SESSION_COOKIE = "studio_session";
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;

/** Who is making a request, whichever way they signed in. */
export type Identity = {
  userId: string;
  email: string;
  displayName: string;
  fullName: string | null;
};

/** A new session: the cookie value and how long the cookie should live. */
export type SignedIn = {
  token: string;
  maxAge: number;
  account: { id: string; email: string; name: string };
};

export interface Accounts {
  /** True until the first account exists. */
  setupRequired(): Promise<boolean>;
  /** The account a session cookie belongs to, or null. */
  identify(sessionToken: string | undefined): Promise<Identity | null>;
  /** Creates the first account. Needs the setup code from the server log. */
  setup(input: {
    code: string;
    name: string;
    email: string;
    password: string;
  }): Promise<SignedIn>;
  signIn(input: { email: string; password: string }): Promise<SignedIn>;
  signOut(sessionToken: string | undefined): Promise<void>;
  /** What an invitation link is for, or null if it cannot be used. */
  invitation(
    token: string,
  ): Promise<{ email: string; workspace: string } | null>;
  /** Creates the invited person's account and adds them to the workspace. */
  register(input: {
    invite: string;
    name: string;
    password: string;
  }): Promise<SignedIn>;
  /** Changes the password and signs the account out everywhere else. */
  changePassword(input: {
    sessionToken: string | undefined;
    current: string;
    next: string;
  }): Promise<void>;
  /** Makes a one-time link token that lets its holder set a new password. */
  createReset(accountId: string): Promise<{ token: string; expiresAt: string }>;
  /** Whose password a reset link sets, or null if it cannot be used. */
  reset(token: string): Promise<{ email: string } | null>;
  resetPassword(input: { token: string; password: string }): Promise<SignedIn>;
  /**
   * Signs an account out everywhere and leaves it with no password and no
   * password link, so nobody can sign in to it. The account and the person's
   * work stay; a new password link lets them back in.
   */
  removeAccess(accountId: string): Promise<void>;
  /** The ids of the accounts that nobody can sign in to. */
  withoutAccess(): Promise<string[]>;
}

/** What the browser is told about sign-in on this server. */
export type AccountStatus = {
  setupRequired: boolean;
  account: { email: string; name: string } | null;
  invitation?: { email: string; workspace: string } | null;
  reset?: { email: string } | null;
};
