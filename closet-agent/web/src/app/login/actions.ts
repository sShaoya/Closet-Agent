"use server";
// Sign in and sign out (Supabase Auth, one user, no sign-up). Cloud only: local runs have sign-in off.
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabaseServer";

export type SignInState = { error: string } | undefined;

const WRONG = "Wrong email or password.";

export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: WRONG };
  const { error } = await (await supabaseServer()).auth.signInWithPassword({ email, password });
  if (error) return { error: WRONG };
  redirect("/");
}

export async function signOut(): Promise<void> {
  await (await supabaseServer()).auth.signOut();
  redirect("/login");
}
