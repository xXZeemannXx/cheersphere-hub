import { redirect } from "next/navigation";

export default async function JoinRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const sp = await searchParams;
  const role = sp?.role;
  if (role === "coach" || role === "gym" || role === "parent") {
    redirect(`/account?role=${role}`);
  }
  redirect("/account");
}
