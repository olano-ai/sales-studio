"use client";
// The screens a signed-out visitor sees on a server where Sales Studio signs
// people in itself: first-account setup, sign in, joining from an invitation
// link, and choosing a new password from a reset link.
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PASSWORD_MIN, type AccountStatus } from "@/lib/accounts";
import { Field } from "./ui";

type Screen = "setup" | "sign_in" | "register" | "reset";

export async function accountRequest<T = unknown>(
  body: Record<string, unknown>,
) {
  const response = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(data.error || "That did not work. Please try again.");
  return data;
}

export function AccountGate({
  invite,
  reset,
  onSignedIn,
}: {
  /** Tokens from the page address: `?invite=` and `?reset=`. */
  invite: string;
  reset: string;
  /** Called once signed in, with the link that was used up, if any. */
  onSignedIn: (used: "invite" | "reset" | "") => void;
}) {
  const [status, setStatus] = useState<AccountStatus | null>(null),
    [loadError, setLoadError] = useState(""),
    [signInInstead, setSignInInstead] = useState(false),
    [form, setForm] = useState({ code: "", name: "", email: "", password: "" }),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams();
    if (invite) query.set("invite", invite);
    if (reset) query.set("reset", reset);
    fetch(`/api/account?${query}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data: AccountStatus = await response.json();
        if (!current) return;
        // Already signed in, and no working password link to act on: there
        // is nothing to do here.
        if (data.account && !(reset && data.reset)) {
          if (reset)
            toast.error("This password link has expired or was already used.");
          onSignedIn(reset ? "reset" : "");
          return;
        }
        setStatus(data);
      })
      .catch(() => {
        if (current)
          setLoadError("Sales Studio could not be reached. Please try again.");
      });
    return () => {
      current = false;
    };
    // onSignedIn is a new function on every render of the caller; the
    // status is wanted once per link, not once per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite, reset]);

  if (!status)
    return (
      <div className="loading-screen">
        <Brand />
        {loadError ? (
          <>
            <p role="alert">{loadError}</p>
            <Button onClick={() => location.reload()}>Try again</Button>
          </>
        ) : (
          <>
            <Loader2 className="animate-spin" />
            <p>Opening Sales Studio…</p>
          </>
        )}
      </div>
    );

  const screen: Screen = status.setupRequired
    ? "setup"
    : reset && status.reset
      ? "reset"
      : invite && status.invitation && !signInInstead
        ? "register"
        : "sign_in";
  // A link that no longer works is said so, above the ordinary sign-in.
  const notice =
    screen !== "sign_in"
      ? ""
      : reset && !status.reset
        ? "This password link has expired or was already used. Ask your workspace owner for a new one."
        : invite && !status.invitation
          ? "This invitation has expired or was already used. Ask your manager for a new one, or sign in if you already have an account."
          : "";

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (screen === "setup")
        await accountRequest({ action: "setup", ...form });
      else if (screen === "register")
        await accountRequest({
          action: "register",
          invite,
          name: form.name,
          password: form.password,
        });
      else if (screen === "reset")
        await accountRequest({
          action: "reset_password",
          token: reset,
          password: form.password,
        });
      else
        await accountRequest({
          action: "sign_in",
          email: form.email,
          password: form.password,
        });
      onSignedIn(
        screen === "register" ? "invite" : screen === "reset" ? "reset" : "",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setBusy(false);
    }
  }

  const choosing = screen !== "sign_in";
  const heading = {
    setup: "Create the first account",
    sign_in: "Sign in",
    register: `Join ${status.invitation?.workspace || "your team"}`,
    reset: "Choose a new password",
  }[screen];
  const intro = {
    setup:
      "This account owns the workspace. Once you are in, you can invite your team from Settings.",
    sign_in: "",
    register:
      "You were invited to this workspace. Choose a password to create your account.",
    reset: "Choosing a new password signs you out on your other devices.",
  }[screen];

  return (
    <div className="account-gate">
      <Brand />
      <form className="account-card" onSubmit={submit}>
        <h1>{heading}</h1>
        {intro && <p className="account-intro">{intro}</p>}
        {notice && <p className="account-notice">{notice}</p>}
        {screen === "setup" && (
          <Field
            label="Setup code"
            hint="Sales Studio prints this code in the server log when it starts. It shows that you are the person who installed it."
          >
            <Input
              value={form.code}
              onChange={(e) => set("code")(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              required
              autoFocus
            />
          </Field>
        )}
        {(screen === "setup" || screen === "register") && (
          <Field label="Your name">
            <Input
              value={form.name}
              onChange={(e) => set("name")(e.target.value)}
              autoComplete="name"
              maxLength={80}
              required
              autoFocus={screen === "register"}
            />
          </Field>
        )}
        {screen === "setup" || screen === "sign_in" ? (
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => set("email")(e.target.value)}
              autoComplete="username"
              placeholder="name@company.com"
              required
              autoFocus={screen === "sign_in"}
            />
          </Field>
        ) : (
          // Read-only, and named as the username so a password manager saves
          // the new password against the right address.
          <Field label="Email">
            <Input
              type="email"
              value={
                (screen === "register"
                  ? status.invitation?.email
                  : status.reset?.email) || ""
              }
              autoComplete="username"
              readOnly
            />
          </Field>
        )}
        <Field
          label={screen === "reset" ? "New password" : "Password"}
          hint={
            choosing
              ? `At least ${PASSWORD_MIN} characters. A few unrelated words work well.`
              : undefined
          }
        >
          <Input
            type={show ? "text" : "password"}
            value={form.password}
            onChange={(e) => set("password")(e.target.value)}
            autoComplete={choosing ? "new-password" : "current-password"}
            minLength={choosing ? PASSWORD_MIN : undefined}
            required
            autoFocus={screen === "reset"}
          />
        </Field>
        <label className="account-show">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          Show password
        </label>
        {error && (
          <p className="account-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} className="account-submit">
          {busy ? (
            <Loader2 className="animate-spin" size={16} />
          ) : (
            <>
              {
                {
                  setup: "Create account",
                  sign_in: "Sign in",
                  register: "Create account",
                  reset: "Save and sign in",
                }[screen]
              }
              <ArrowRight size={16} />
            </>
          )}
        </Button>
        {screen === "register" && (
          <p className="account-foot">
            Already have an account?{" "}
            <button type="button" onClick={() => setSignInInstead(true)}>
              Sign in
            </button>
          </p>
        )}
        {screen === "sign_in" && (
          <p className="account-foot">
            Forgotten your password? Ask your workspace owner for a reset link.
          </p>
        )}
      </form>
    </div>
  );
}

function Brand() {
  return (
    <>
      <span className="brand-word">
        olano<span>.</span>
      </span>
      <div className="eyebrow">SALES STUDIO</div>
    </>
  );
}
