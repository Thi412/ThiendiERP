import { redirect } from "next/navigation";
import { getCurrentUserContext } from "@/lib/auth/current-user-context";
import { LoginForm } from "@/components/auth/login-form";

export default async function LoginPage() {
  const context = await getCurrentUserContext();

  // Already signed in and provisioned — no reason to show the login form.
  // (Middleware also handles this at the edge; this is a belt-and-suspenders
  // check for the case where middleware's matcher doesn't cover this exact
  // request, e.g. a direct server-side navigation.)
  if (context) {
    redirect("/dashboard");
  }

  return (
    <>
      <p className="mb-6 text-small text-neutral-500">Sign in to continue.</p>
      <LoginForm />
    </>
  );
}
