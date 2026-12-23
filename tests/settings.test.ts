import { expect, it } from "vitest";
import { checkSettings } from "@/lib/settings";

const good = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", ANTHROPIC_API_KEY: "x", NODE_ENV: "production", VERCEL: "1" };

it("accepts a full setup, stops on a wrong one and warns about an odd one", () => {
  expect(checkSettings(good)).toEqual({ problems: [], warnings: [] });
  expect(checkSettings({}).problems).toHaveLength(3);
  for (const bad of [{ SUPABASE_PUBLISHABLE_KEY: "sb_secret_y" }, { MODEL_PROVIDER: "gpt" }, { DRAFTS_PER_DAY: "many" }, { CONTACT_URL: "me@example.com" }]) expect(checkSettings({ ...good, ...bad }).problems).toHaveLength(1);
  for (const odd of [{ MODEL_PROVIDER: "scripted" }, { ANTHROPIC_API_KEY: "" }, { VERCEL: "" }]) expect(checkSettings({ ...good, ...odd })).toMatchObject({ problems: [], warnings: [expect.any(String)] });
});
