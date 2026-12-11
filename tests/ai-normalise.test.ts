import test from "node:test"
import assert from "node:assert/strict"
import { reviewedRelationship } from "../lib/decide.ts"

// The route converts string ids to numbers before the app sees them; this pins what the app expects.
test("a relationship is only accepted with a numeric id that matches a real clue", () => {
  const samples = [{ id: 4582, who: 0, text: "we're a couple", cue: "couple" as const }]
  assert.equal(reviewedRelationship({ relationship: "couple", relationshipEvidence: [4582] }, samples, false), "couple")
  assert.equal(reviewedRelationship({ relationship: "couple", relationshipEvidence: ["4582"] }, samples, false), "friends")
  assert.equal(reviewedRelationship({ relationship: "couple", relationshipEvidence: [] }, samples, false), "friends")
})
