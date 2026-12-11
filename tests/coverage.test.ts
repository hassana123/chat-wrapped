import { test } from "node:test"
import assert from "node:assert/strict"
import { phraseCoverage } from "../lib/coverage.ts"

test("coverage: English chat has no warning; frequent unknown reactions are listed", () => {
  const bodies = [
    ...Array(40).fill("how was the day today and what are we eating tonight"),
    ...Array(12).fill("wahala dey"), ...Array(10).fill("haha"), ...Array(8).fill("I love you"),
  ]
  const c = phraseCoverage(bodies)
  assert.equal(c.warning, "")
  assert.deepEqual(c.unknown[0], { text: "wahala dey", n: 12 })
  assert.ok(c.recognised > 0.2 && c.recognised < 0.4)
})

test("coverage: a chat in another script or language is flagged", () => {
  const thai = Array(50).fill("วันนี้กินข้าวหรือยัง")
  assert.match(phraseCoverage(thai).warning, /script/)
  const yoruba = Array(60).fill("ẹ kú àárọ̀ ṣé dáadáa ni ẹ wà lónìí báwo ni iṣẹ ṣe rí")
  assert.match(phraseCoverage(yoruba).warning, /non-English/)
})
