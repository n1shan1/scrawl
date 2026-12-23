import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { BadDraft, checkDraft, draftSchema, numbersIn, type DraftItem } from "@/lib/draft";
import { draftInput, INSTRUCTIONS } from "@/lib/instructions";
import { claudeProvider } from "@/lib/model/claude";
import { scriptedProvider } from "@/lib/model/scripted";

const items: DraftItem[] = [
  { ref: "P1", id: "step", name: "Step flashing", unit: "linear ft", category: "Flashing" },
  { ref: "P2", id: "patch", name: "Replace damaged shingle", unit: "each", category: "Shingles" },
  { ref: "P3", id: "steep", name: "Steep roof charge", unit: "square", category: "Labor" },
  { ref: "P4", id: "tarp", name: "Emergency tarp", unit: "job", category: "Labor" },
  { ref: "P5", id: "boot", name: "Pipe boot, replace", unit: "each", category: "Flashing" },
];
const notes = "Replace flashing, about 20 ft, two damaged shingles, steep roof. Tarp it today. Swap the pipe boot";
const line = (more = {}) => ({ source: "Replace flashing, about 20 ft", reason: "Same work.", item: "P1", description: "Step flashing", quantity: 20, unit: "linear ft", ...more });
const answer = (lines: unknown[], more = {}) => ({ lines, questions: [], scope: "", assumptions: "", ...more });
const check = (lines: unknown[], more = {}) => checkDraft(answer(lines, more), notes, items);

describe("a good draft", () => {
  it("keeps items and quantities that are in the notes", () => {
    const draft = check([line(), line({ source: "two damaged shingles", item: "P2", quantity: 2, unit: "each" }), line({ source: "tarp it", item: "P4", quantity: 1, unit: "job" }), line({ source: "Swap the pipe boot", item: "P5", quantity: 1, unit: "each" })]);
    expect(draft.lines.map((l) => [l.priceItemId, l.quantityHundredths])).toEqual([["step", 2000], ["patch", 200], ["tarp", 100], ["boot", 100]]);
    expect(draft).toMatchObject({ questions: [], leftOut: [] });
  });
  it("keeps unmatched work as a line that needs a price", () => {
    expect(check([line({ item: null, description: "Lead flashing" })]).lines[0]).toMatchObject({ priceItemId: null, description: "Lead flashing", quantityHundredths: 2000 });
  });
});

describe("bad items", () => {
  it("never accepts an item that isn't on the price list", () => {
    for (const item of ["P99", "step", "", "__proto__", "P1 "]) {
      const draft = check([line({ item, description: "Copper flashing" })]);
      expect(draft.lines[0], item).toMatchObject({ priceItemId: null, description: "Copper flashing" });
      expect(draft.questions[0]).toContain("isn't on your price list");
    }
  });
  it("leaves out work the notes don't mention", () => {
    const draft = check([line({ source: "replace the gutters", item: "P2" }), line({ source: "" }), line({ source: "  " })]);
    expect(draft.lines).toEqual([]);
    expect(draft.leftOut).toHaveLength(3);
    expect(draft.leftOut[0]).toBe("Replace damaged shingle: your notes don't mention it.");
  });
  it("uses the price list's name, and drops repeats", () => {
    const draft = check([line({ description: "Gold flashing $1" }), line()]);
    expect(draft.lines.map((l) => l.description)).toEqual(["Step flashing"]);
  });
});

describe("bad quantities", () => {
  it.each([25, 40, 0, -20, 20.123, 1e9, 1])("leaves %d blank, because the notes say 20", (quantity) => {
    const draft = check([line({ quantity })]);
    expect(draft.lines[0]).toMatchObject({ priceItemId: "step", quantityHundredths: null });
    expect(draft.questions[0]).toContain("Step flashing");
  });
  it("won't count feet as squares, whichever unit the model claims", () => {
    for (const unit of ["linear ft", "square"]) {
      const draft = check([line({ item: "P3", quantity: 20, unit })]);
      expect(draft.lines[0].quantityHundredths, unit).toBeNull();
      expect(draft.questions).toHaveLength(1);
    }
  });
  it("won't borrow a number from another part of the notes", () => {
    expect(check([line({ source: "steep roof", item: "P3", quantity: 2, unit: "square" })]).lines[0].quantityHundredths).toBeNull();
  });
  it("accepts a missing quantity", () => expect(check([line({ quantity: null })])).toMatchObject({ lines: [{ quantityHundredths: null }], questions: [] }));
});

describe("bad answers", () => {
  it.each([null, "text", [], {}, { lines: "none" }, { lines: [], questions: [1], scope: "", assumptions: "" }])("refuses %j as a whole", (output) =>
    expect(() => checkDraft(output, notes, items)).toThrow(BadDraft));
  it("skips a broken line and keeps the rest", () => {
    const draft = check([null, { item: "P1" }, line({ quantity: "20" }), line({ unit: "mile" }), line({ quantity: Number.NaN }), line()]);
    expect(draft.lines).toHaveLength(1);
    expect(draft.leftOut).toHaveLength(5);
  });
  it("drops wording with invented numbers, and limits length and count", () => {
    const draft = check(Array.from({ length: 60 }, (_, i) => line({ item: null, description: `Job ${i}` })), {
      scope: "Replace 20 ft of flashing.", assumptions: "Decking is $98 a sheet.", questions: Array.from({ length: 40 }, (_, i) => `Question ${i} ${"x".repeat(500)}`),
    });
    expect(draft.scope).toBe("Replace 20 ft of flashing.");
    expect(draft.assumptions).toBe("");
    expect(draft.leftOut).toContain("Assumptions: it included a number that isn't in your notes.");
    expect(draft.lines).toHaveLength(30);
    expect(draft.questions).toHaveLength(12);
    expect(draft.questions[0].length).toBeLessThanOrEqual(200);
  });
});

it("reads numbers the way people write them", () => {
  const read = (text: string) => numbersIn(text).map((n) => [n.value, n.unit]);
  expect(read("20ft, 1,250 sq ft, 3.5 hrs and two sheets")).toEqual([[20, "linear ft"], [1250, "sq ft"], [3.5, "hour"], [2, "sheet"]]);
  expect(read("2 1/2 squares on an 8/12 pitch, a dozen shingles")).toEqual([[2.5, "square"], [12, null]]);
  expect(read("20-yard container, $500, 40'")).toEqual([[20, "other"], [500, "other"], [40, "linear ft"]]);
  expect(read("someone often weighed")).toEqual([]);
});

it("the test-mode provider drafts the demo notes and passes the same checks", async () => {
  const text = "replace flashing, about 20 ft, two damaged shingles, steep roof";
  const { output } = await scriptedProvider.draft({ instructions: "", input: "", schema: {}, notes: text, items });
  const draft = checkDraft(output, text, items);
  expect(draft.lines.map((l) => [l.description, l.quantityHundredths])).toEqual([["Step flashing", 2000], ["Replace damaged shingle", 200], ["Steep roof charge", null]]);
  expect(draft.questions).toEqual(["Step flashing: is 20 exact?", "Steep roof charge: how much is it?"]);
});

describe("Claude", () => {
  const reply = (more: object) => ({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 500 }, content: [{ type: "text", text: JSON.stringify(answer([line()])) }], ...more });
  const provider = (body: object, status = 200) => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
    return { fetch, claude: claudeProvider({ client: new Anthropic({ apiKey: "test", maxRetries: 0, fetch }) }) };
  };
  const request = { instructions: INSTRUCTIONS, input: draftInput(notes, items), schema: draftSchema, notes, items };

  it("asks for the schema, sends no prices, and works out the cost", async () => {
    const { fetch, claude } = provider(reply({}));
    const { output, costMicros } = await claude.draft(request);
    expect(checkDraft(output, notes, items).lines).toHaveLength(1);
    expect(costMicros).toBe(14_000); // 1,000 x $4 + 500 x $20, per million.
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ model: "claude-opus-5-6", output_config: { format: { type: "json_schema" } } });
    expect(sent.messages[0].content).toContain("P1 | Step flashing | per linear ft | Flashing");
    expect(sent.messages[0].content).not.toMatch(/\$|cents/i);
  });
  it.each(["max_tokens", "refusal", "schema_enforcement_failed"])("uses nothing when it stops with %s, but counts the cost", async (stop_reason) => {
    await expect(provider(reply({ stop_reason })).claude.draft(request)).rejects.toMatchObject({ costMicros: 14_000 });
  });
  it("reports broken JSON and failed requests", async () => {
    await expect(provider(reply({ content: [{ type: "text", text: "{\"lines\": [" }] })).claude.draft(request)).rejects.toThrow("not valid JSON");
    await expect(provider(reply({ content: [] })).claude.draft(request)).rejects.toThrow("not valid JSON");
    await expect(provider({ type: "error", error: { type: "authentication_error", message: "no" } }, 401).claude.draft(request)).rejects.toThrow("ANTHROPIC_API_KEY");
  });
});
