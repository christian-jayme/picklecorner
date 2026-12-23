import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authMode, DEMO_COOKIE, SESSION_COOKIE } from "@/lib/auth-mode";
import { canOpen, isRole, ROLES } from "@/lib/staff";

/**
 * First check for staff pages, and where an expiring session gets renewed.
 * Roles are checked again in each page (requireStaff) and each server action.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const admin = path.startsWith("/admin");
  const go = (to: string, next?: string) => {
    const url = new URL(to, request.url);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };
  const login = () => go("/login", path === "/admin" ? undefined : path);

  if (authMode === "incomplete") return admin ? login() : NextResponse.next();
  if (authMode === "demo") {
    const role = request.cookies.get(DEMO_COOKIE)?.value;
    if (!admin) return NextResponse.next();
    if (!isRole(role)) return login();
    return canOpen(role, path) ? NextResponse.next() : go(ROLES[role].home);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (admin && !data?.claims) {
    const out = login();
    response.cookies.getAll().forEach((c) => out.cookies.set(c));
    return out;
  }
  return response;
}

export const config = { matcher: ["/admin/:path*", "/login"] };
