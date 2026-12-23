import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Database } from "./database.types";
import { env } from "./env";

type NewCookies = { name: string; value: string; options: CookieOptions }[];
interface CookieJar {
  getAll(): { name: string; value: string }[];
  setAll(cookies: NewCookies): void;
}

/** Acts as the demo visitor, so row-level security limits what it can reach. */
export function userClient(jar: CookieJar) {
  return createServerClient<Database>(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    cookies: jar,
    // Only the server reads the session, so page scripts never need it.
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  });
}

export const session = cache(async () => {
  const jar = await cookies();
  return userClient({
    getAll: () => jar.getAll(),
    setAll(changes) {
      try {
        for (const { name, value, options } of changes) jar.set(name, value, options);
      } catch {
        // Pages cannot set cookies. The proxy has already refreshed the session by then.
      }
    },
  });
});

/** Use in every demo page and action. */
export const requireVisitor = cache(async () => {
  const db = await session();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/?ended=1");
  return db;
});
