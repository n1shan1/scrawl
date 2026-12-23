import "server-only";
import { claudeProvider } from "./claude";
import { scriptedProvider } from "./scripted";
import type { ModelProvider } from "./types";

const providers = {
  claude: () => claudeProvider(),
  scripted: () => scriptedProvider,
} satisfies Record<string, () => ModelProvider>;

export function providerName(): keyof typeof providers {
  const name = process.env.MODEL_PROVIDER || "claude";
  if (!Object.hasOwn(providers, name)) throw new Error(`Unknown MODEL_PROVIDER "${name}". Use one of: ${Object.keys(providers).join(", ")}.`);
  return name as keyof typeof providers;
}

export const getProvider = (): ModelProvider => providers[providerName()]();
