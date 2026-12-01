import { NextRequest } from "next/server";
import { getSupabaseServerAdmin } from "./supabase";
import { getLinkedCoachIdForEmail, isOwnerAdminEmail } from "./admin";

export interface VerifiedAuthResult {
  ok: true;
  userId: string;
  email: string;
  role: "admin" | "coach" | "gym" | "parent";
  isAdmin: boolean;
  linkedCoachId: string | null;
}

export interface FailedAuthResult {
  ok: false;
  status: 401 | 403;
  error: string;
}

/**
 * Cryptographically verifies the Supabase Bearer JWT from the Authorization header.
 * In local dev without Supabase env vars, allows local testing seamlessly.
 */
export async function verifyRequestUser(
  request: NextRequest
): Promise<VerifiedAuthResult | FailedAuthResult> {
  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return {
      ok: true,
      userId: "local-dev",
      email: "local@cheersphere.net",
      role: "admin",
      isAdmin: true,
      linkedCoachId: null,
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Please sign in at /account.",
    };
  }

  const token = match[1].trim();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.email) {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired session. Please sign in again.",
    };
  }

  const user = data.user;
  const email = (user.email || "").trim().toLowerCase();
  const isAdmin = isOwnerAdminEmail(email);
  const linkedCoachId = getLinkedCoachIdForEmail(email);

  let role: "admin" | "coach" | "gym" | "parent" = isAdmin
    ? "admin"
    : ((user.user_metadata?.role as "coach" | "gym" | "parent") || "parent");

  if (!isAdmin) {
    try {
      const { data: prof } = await admin
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      if (
        prof?.role === "admin" ||
        prof?.role === "coach" ||
        prof?.role === "gym" ||
        prof?.role === "parent"
      ) {
        role = prof.role;
      }
    } catch {
      // Keep metadata role
    }
  }

  return {
    ok: true,
    userId: user.id,
    email,
    role,
    isAdmin: isAdmin || role === "admin",
    linkedCoachId,
  };
}
