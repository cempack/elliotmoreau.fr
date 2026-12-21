import { test } from "node:test";
import assert from "node:assert/strict";
import { letterSheet, COLS } from "../../src/components/apps/contact/typewriter/paper";

test("the sheet preserves accents and counts composed characters as a single column", () => {
  const page = letterSheet("12 oct.", "Café ?", "Ça va e\u0301 🐶");
  assert.deepEqual(page.lines, ["12 oct.", "Café ?", "", "Ça va e\u0301 🐶"]);
  assert.equal(page.col, 9);
  assert.equal(page.row, 3);
});

test("a long message follows edits and keeps the blank line after a return", () => {
  const body = "Première ligne\n" + "Bonjour !\n".repeat(48);
  const end = letterSheet("date", "", body);
  assert.equal(end.row, 51);
  assert.equal(end.lines.at(-1), "");
  assert.equal(end.col, 0);
  const edit = letterSheet("date", "", body, { field: "body", offset: 4 });
  assert.equal(edit.lines.at(-1), "Première ligne");
  assert.equal(edit.col, 4);
  assert.equal(edit.row, 2);
});

test("word wrapping and hard breaks keep the caret in range", () => {
  const subject = "Un petit mot pour Elliot";
  const page = letterSheet("date", subject, "Message", { field: "subject", offset: subject.length });
  assert.equal(page.lines.at(-1), "Elliot");
  assert.equal(page.col, 6);
  const word = "a".repeat(COLS * 3 + 2);
  const paste = letterSheet("date", "", word);
  assert.equal(paste.lines.slice(2).join(""), word);
  assert.equal(paste.col, 2);
  assert.equal(paste.row, 5);
});

test("a space at the margin does not indent the next word or shift its cursor", () => {
  const subject = "a".repeat(COLS) + " voilà";
  const page = letterSheet("date", subject, "");
  assert.equal(page.lines.at(-1), "voilà");
  assert.equal(page.col, 5);
});
