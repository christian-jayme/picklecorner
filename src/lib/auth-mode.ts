/** Server only: the service key is never sent to the browser. */
const keys = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY];

/**
 * demo: no Supabase keys at all, so staff pick a role and see sample data.
 * incomplete: some keys are missing. Nobody gets in, rather than falling back to the open demo.
 */
export const authMode: "live" | "demo" | "incomplete" = keys.every(Boolean) ? "live" : keys.some(Boolean) ? "incomplete" : "demo";

export const DEMO_COOKIE = "pc_demo_role";

/** Only the server reads the session, so page scripts never need to see it. */
export const SESSION_COOKIE = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;
