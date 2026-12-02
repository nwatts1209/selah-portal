import { SignInSecurityCard } from "@/components/account/SignInSecurityCard";

/** Client account page: how they sign in (password, Microsoft, other devices). */
export default function Page() {
  return (
    <>
      <div><h1>Sign-In &amp; Security</h1></div>
      <SignInSecurityCard variant="client" back="/portal/account" />
    </>
  );
}
