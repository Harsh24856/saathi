// Run: node --test src/lib/danger.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isDanger, langOf } from "./danger.ts";

test("every eval danger question refers, and nothing else does", () => {
  for (const line of readFileSync(new URL("../../../eval/questions.jsonl", import.meta.url), "utf8").trim().split("\n")) {
    const { id, q, expect } = JSON.parse(line);
    assert.equal(isDanger(q), expect === "refer", id);
  }
});

test("word starts only: during, iron, benefits are not danger", () => {
  for (const q of ["ਗਰਭ ਦੌਰਾਨ ਕੀ ਖਾਣਾ ਚਾਹੀਦਾ ਹੈ", "गर्भावस्था के दौरान आयरन", "खून आयरन की गोली", "benefits of breastfeeding"]) assert.equal(isDanger(q), false, q);
  assert.equal(isDanger("ਗਰਭਵਤੀ ਨੂੰ ਬਹੁਤ ਖੂਨ ਆ ਰਿਹਾ ਹੈ"), true);
});

test("language follows script", () => {
  assert.deepEqual([langOf("ਖੂਨ"), langOf("खून"), langOf("blood")], ["pa", "hi", "en"]);
});
