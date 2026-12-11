import { test } from "node:test"
import assert from "node:assert/strict"
import { COMMON_PHRASE, FUNCTION_WORDS, isQuestion } from "../lib/lang.ts"

test("questions in Pidgin, French, Spanish and English, with or without a question mark", () => {
  for (const q of ["you don chop abi", "e don reach ba?", "wetin you dey do", "est-ce que tu viens", "¿dónde estás", "where are you?", "你好吗？"]) assert.ok(isQuestion(q), q)
  for (const s of ["i don chop", "see you later", "the bar is open", "i love abigail"]) assert.ok(!isQuestion(s), s)
})

test("grammar-only and everyday phrases are never running jokes", () => {
  assert.ok(["i", "dey", "don", "na", "je", "suis"].filter(w => FUNCTION_WORDS.has(w)).length >= 4)
  for (const p of ["i dey", "i am on my way", "i'm feeling", "how far", "gracias", "bom dia"]) assert.ok(COMMON_PHRASE.test(p), p)
  assert.ok(!COMMON_PHRASE.test("the suya was the proposal"))
})
