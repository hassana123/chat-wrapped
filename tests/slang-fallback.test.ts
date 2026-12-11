import test from "node:test"
import assert from "node:assert/strict"
import { fallbackSlang, type SlangInput } from "../lib/slang.ts"

const ex = (text: string) => [{ id: 0, who: 0, text, at: 1 }]
test("without the AI, the phrases a chat says most are shown, from the chat itself", () => {
  const input = { names: ["A", "B"], candidates: [
    { term: "no vex", n: [20, 4], examples: ex("abeg no vex me") },
    { term: "i don't know", n: [30, 30], examples: ex("i don't know") },       // all ordinary words: left out
    { term: "dey", n: [143, 2], examples: ex("i dey come") },                  // a single word: left out
    { term: "how far", n: [3, 1], examples: ex("how far") },                    // said too rarely: left out
  ] } as unknown as SlangInput
  const out = fallbackSlang(input)
  assert.deepEqual(out.map(s => s.term), ["no vex"])
  assert.equal(out[0].who, 0)
  assert.equal(out[0].uses[0].text, "abeg no vex me")
})
