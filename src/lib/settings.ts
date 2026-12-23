import { isContact } from "./contact";

/** Problems make every page fail. Warnings are for settings that may be intended. */
export function checkSettings(env: Record<string, string | undefined>) {
  const problems = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY"].filter((name) => !env[name]).map((name) => `${name} is empty.`);
  const warnings: string[] = [];
  if (env.SUPABASE_PUBLISHABLE_KEY && (env.SUPABASE_PUBLISHABLE_KEY === env.SUPABASE_SECRET_KEY || /^sb_secret_/.test(env.SUPABASE_PUBLISHABLE_KEY))) {
    problems.push("SUPABASE_PUBLISHABLE_KEY holds a secret key, which would skip all access rules.");
  }
  for (const name of ["DEMO_START_LIMIT", "DRAFTS_PER_DEMO", "DRAFTS_PER_DAY", "AI_MONTHLY_CAP_USD"]) {
    if (env[name] && !(Number(env[name]) >= 0)) problems.push(`${name} must be a number, 0 or more.`);
  }
  const provider = env.MODEL_PROVIDER || "claude";
  if (!["claude", "scripted"].includes(provider)) problems.push(`MODEL_PROVIDER can't be "${provider}". Use claude or scripted.`);
  if (provider === "claude" && !env.ANTHROPIC_API_KEY) warnings.push("ANTHROPIC_API_KEY is empty, so drafting will fail unless Claude credentials come from somewhere else.");
  if (provider === "scripted") warnings.push("MODEL_PROVIDER is scripted, so drafts come from word matching and no AI is used.");
  if (env.CONTACT_URL && !isContact(env.CONTACT_URL)) problems.push("CONTACT_URL must start with https:// or mailto:.");
  if (env.NODE_ENV === "production" && !env.VERCEL && !env.CLIENT_IP_HEADER) warnings.push("CLIENT_IP_HEADER is empty, so x-forwarded-for is used. Check that your host sets it, or every visitor shares the same limits.");
  return { problems, warnings };
}
