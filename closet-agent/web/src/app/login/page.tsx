import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-12">
      <h1 className="mb-1 text-2xl font-semibold">Closet Agent</h1>
      <p className="mb-6 text-sm text-neutral-500">Sign in to your wardrobe.</p>
      <LoginForm />
    </div>
  );
}
