import { NextResponse, type NextRequest } from "next/server";
import { userClient } from "./lib/session";

// Refreshes the visitor's session. Pages and actions still check the visitor themselves.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  await userClient({
    getAll: () => request.cookies.getAll(),
    setAll(changes) {
      for (const { name, value } of changes) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of changes) response.cookies.set(name, value, options);
    },
  }).auth.getUser();
  return response;
}

export const config = { matcher: ["/quotes/:path*", "/price-list"] };
