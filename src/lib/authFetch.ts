import { getSupabaseBrowserClient } from "./supabase";

/**
 * Wrapper around fetch() that automatically attaches the signed-in user's
 * Supabase Bearer access token for authenticated write API endpoints.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const supabase = getSupabaseBrowserClient();
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch {
      // Proceed without token; server will return 401 if required
    }
  }
  return fetch(input, { ...init, headers });
}
