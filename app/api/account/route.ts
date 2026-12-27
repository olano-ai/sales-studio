// Sign-in for the standalone server: first-account setup, sign in and out,
// joining from an invitation, and passwords.
//
// These routes exist only where Sales Studio signs people in itself. On a
// host that does that for it they answer 404.
import { z } from "zod";
import {
  PASSWORD_MAX,
  SESSION_COOKIE,
  type AccountStatus,
  type SignedIn,
} from "@/lib/accounts";
import { accounts, currentIdentity, sessionToken } from "@/lib/identity";
import {
  checkOrigin,
  HttpError,
  responseError,
  secureCookie,
} from "@/lib/server";

const headers = { "Cache-Control": "no-store" };
const notHere = () =>
  Response.json({ error: "Not found." }, { status: 404, headers });

const email = z.string().trim().toLowerCase().email().max(254);
const name = z.string().trim().min(1).max(80);
// Length rules for a new password are enforced, with their own messages,
// where the password is hashed. The cap here only bounds the work.
const password = z
  .string()
  .min(1)
  .max(PASSWORD_MAX * 4);
const token = z.string().min(30).max(100);

function sessionCookie(request: Request, value: string, maxAge: number) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookie(request)}`;
}

function signedIn(request: Request, session: SignedIn) {
  return Response.json(
    { account: { email: session.account.email, name: session.account.name } },
    {
      headers: {
        ...headers,
        "Set-Cookie": sessionCookie(request, session.token, session.maxAge),
      },
    },
  );
}

export async function GET(request: Request) {
  try {
    const builtIn = accounts();
    if (!builtIn) return notHere();
    const query = new URL(request.url).searchParams,
      invite = query.get("invite"),
      reset = query.get("reset");
    const identity = await currentIdentity();
    const status: AccountStatus = {
      setupRequired: await builtIn.setupRequired(),
      account: identity && {
        email: identity.email,
        name: identity.displayName,
      },
    };
    if (invite) status.invitation = await builtIn.invitation(invite);
    if (reset) status.reset = await builtIn.reset(reset);
    return Response.json(status, { headers });
  } catch (e) {
    return responseError(e);
  }
}

export async function POST(request: Request) {
  try {
    const builtIn = accounts();
    if (!builtIn) return notHere();
    checkOrigin(request);
    const raw = await request.text();
    if (raw.length > 10_000)
      throw new HttpError(413, "That request is too large.");
    let b: Record<string, unknown>;
    try {
      b = JSON.parse(raw);
    } catch {
      throw new HttpError(400, "Please send a valid request.");
    }
    switch (b?.action) {
      case "setup":
        return signedIn(
          request,
          await builtIn.setup(
            z
              .object({
                code: z.string().min(1).max(100),
                name,
                email,
                password,
              })
              .parse(b),
          ),
        );
      case "sign_in":
        return signedIn(
          request,
          await builtIn.signIn(
            z
              .object({
                // Not checked as an address: a wrong one is a wrong guess.
                email: z.string().max(254),
                password,
              })
              .parse(b),
          ),
        );
      case "register":
        return signedIn(
          request,
          await builtIn.register(
            z.object({ invite: token, name, password }).parse(b),
          ),
        );
      case "reset_password":
        return signedIn(
          request,
          await builtIn.resetPassword(z.object({ token, password }).parse(b)),
        );
      case "change_password":
        await builtIn.changePassword({
          sessionToken: await sessionToken(),
          ...z.object({ current: password, next: password }).parse(b),
        });
        return Response.json({ changed: true }, { headers });
      case "sign_out":
        await builtIn.signOut(await sessionToken());
        return Response.json(
          { signedOut: true },
          {
            headers: {
              ...headers,
              "Set-Cookie": sessionCookie(request, "", 0),
            },
          },
        );
      default:
        throw new HttpError(400, "Unknown action.");
    }
  } catch (e) {
    if (e instanceof z.ZodError)
      return Response.json(
        {
          error: e.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
        { status: 422, headers },
      );
    return responseError(e);
  }
}
