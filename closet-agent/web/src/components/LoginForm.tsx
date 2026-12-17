"use client";

// Email + password form for the cloud app. The server action answers with an error, or opens the Chat page.
import { useActionState } from "react";
import { signIn } from "@/app/login/actions";

// text-base (16 px): smaller text makes iPhone Safari zoom in on tap, and the zoom stays after sign-in (#5)
const FIELD = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base outline-none focus:border-neutral-900";

export default function LoginForm() {
  const [state, formAction, isPending] = useActionState(signIn, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm text-neutral-600">
        Email
        <input name="email" type="email" autoComplete="email" required className={FIELD} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-neutral-600">
        Password
        <input name="password" type="password" autoComplete="current-password" required className={FIELD} />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className="mt-1 rounded-lg bg-neutral-900 px-4 py-2.5 text-[15px] font-medium text-white disabled:opacity-50"
      >
        {isPending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
