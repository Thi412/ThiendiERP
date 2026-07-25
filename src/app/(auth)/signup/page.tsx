import { redirect } from "next/navigation";
import { getCurrentUserContext } from "@/lib/auth/current-user-context";
import { SignupForm } from "@/components/auth/signup-form";

export default async function SignupPage() {
  const context = await getCurrentUserContext();

  if (context) {
    redirect("/dashboard");
  }

  return (
    <>
      <p className="mb-6 text-small text-neutral-500">Create your account.</p>
      <SignupForm />
    </>
  );
}
