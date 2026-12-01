export const OWNER_ADMIN_EMAILS = [
  "sorriv@gmail.com",
  "zachjlemunyon@gmail.com",
] as const;

export const COACH_ACCOUNT_EMAIL_MAP: Record<string, string> = {
  "zachjlemunyon@gmail.com": "zach-lemunyon",
  "zach@cheersphere.net": "zach-lemunyon",
  "antonella.rinaldo27@gmail.com": "antonella-rinaldo",
  "antonella@cheersphere.net": "antonella-rinaldo",
  "teddybarr7@gmail.com": "theodore-barr",
  "theodore@cheersphere.net": "theodore-barr",
};

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (OWNER_ADMIN_EMAILS as readonly string[]).includes(
    email.trim().toLowerCase()
  );
}

export function getLinkedCoachIdForEmail(email?: string | null): string | null {
  if (!email) return null;
  return COACH_ACCOUNT_EMAIL_MAP[email.trim().toLowerCase()] || null;
}
