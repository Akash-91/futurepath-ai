import { NextResponse, type NextRequest } from "next/server";

// Keep this name aligned with app/config.py: Settings.auth_cookie_name.
const SESSION_COOKIE_NAME = "futurepath_session";

const PUBLIC_PATHS = new Set(["/", "/register"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // This is an optimistic page-navigation gate only. The FastAPI API remains
  // authoritative and validates the JWT and active user on every protected API.
  if (!request.cookies.has(SESSION_COOKIE_NAME)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)",
  ],
};
