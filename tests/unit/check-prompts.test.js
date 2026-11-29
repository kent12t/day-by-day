import { describe, expect, it } from "vitest";
import { loadPrompts, validatePrompts } from "../../scripts/check-prompts.mjs";

describe("prompt dataset", () => {
  it("is valid", () => {
    expect(validatePrompts(loadPrompts())).toEqual([]);
  });

  it("reports duplicate ids and bad fields", () => {
    const prompt = { id: "x", topic: "self", depth: "gentle", text: "Hi", followUp: "" };
    const errors = validatePrompts([prompt, { ...prompt }, { ...prompt, id: "y", topic: "nope", text: "" }]);
    expect(errors).toHaveLength(3);
  });
});
