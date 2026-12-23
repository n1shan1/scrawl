/** Runs once when the server starts, so a missing setting fails every page and the health check at once, with its name in the log. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkSettings } = await import("./lib/settings");
  const { problems, warnings } = checkSettings(process.env);
  for (const warning of warnings) console.warn(`Settings: ${warning}`);
  if (problems.length) throw new Error(`Settings are missing or wrong. See .env.example.\n- ${problems.join("\n- ")}`);
}
