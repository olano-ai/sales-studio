// Stands in for app/chatgpt-auth.ts in the standalone build.
//
// That module reads the identity headers a hosting platform sets. A
// standalone server has no such platform in front of it, so anyone could
// send those headers. The standalone build therefore replaces the module
// with this one (see vite.standalone.config.ts): the code that reads the
// headers is not in the server at all, and the only way to be signed in is
// a session cookie (lib/identity.ts).
import type { ChatGPTUser } from "../app/chatgpt-auth";

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  return null;
}
