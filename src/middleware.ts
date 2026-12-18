import { NextResponse, type NextRequest } from "next/server";

/** Pass the requested path to server components, so the funeral home layout can send visitors to the confidentiality gate. */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!api|_next|brands|favicon.ico|confidentiality|setup).*)"] };
