import type { DraftItem } from "../draft";

// The whole contract between the app and an AI provider.
// To add a provider: implement ModelProvider and register it in ./index.ts.

export interface DraftPhoto { number: number; jpeg: Uint8Array }

export interface DraftRequest {
  instructions: string;
  /** The notes and price list as one message. */
  input: string;
  /** JSON Schema the answer should follow. */
  schema: Record<string, unknown>;
  /** The same content in parts, for providers that don't read text. */
  notes: string;
  items: DraftItem[];
  photos: DraftPhoto[];
}

export interface DraftResponse {
  /** Unchecked model output. The app validates it before use. */
  output: unknown;
  /** In millionths of a US dollar. */
  costMicros: number;
}

export interface ModelProvider {
  draft(request: DraftRequest): Promise<DraftResponse>;
}

/** The provider failed. If it still charged for the request, costMicros says how much. */
export class ModelError extends Error {
  constructor(message: string, readonly costMicros: number | null = null, options?: ErrorOptions) {
    super(message, options);
  }
}
