// Who is making this request.
//
// There are two answers, and which one applies is fixed when the application
// is built, not by anything a request can say:
//
//   Standalone server  The build provides `env.ACCOUNTS`. Identity comes from
//                      the session cookie and nothing else. Identity headers
//                      on a request are never read.
//   Hosted             There is no `env.ACCOUNTS`. The host signs people in
//                      and sets identity headers after removing any that the
//                      client sent (see SECURITY.md).
import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { SESSION_COOKIE, type Accounts, type Identity } from "./accounts";

/** The built-in accounts, or null when the host signs people in. */
export function accounts(): Accounts | null {
  return env.ACCOUNTS ?? null;
}

export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function currentIdentity(): Promise<Identity | null> {
  const builtIn = accounts();
  if (builtIn) return builtIn.identify(await sessionToken());
  return getChatGPTUser();
}
