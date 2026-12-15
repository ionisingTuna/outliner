"use strict";
const assert = require("assert");
const core = require("../app.js");

// parseOutlineText: bullets, numbering, nesting, tabs
let forest = core.parseOutlineText("- one\n  - child\n  - child two\n- two\n1. numbered");
assert.strictEqual(forest.length, 3);
assert.strictEqual(forest[0].text, "one");
assert.strictEqual(forest[0].children.length, 2);
assert.strictEqual(forest[2].text, "numbered");
forest = core.parseOutlineText("a\n\tb\n\t\tc\nd");
assert.strictEqual(forest[0].children[0].children[0].text, "c");
assert.strictEqual(forest[1].text, "d");
assert.deepStrictEqual(core.parseOutlineText("\n\n"), []);

// dedupeIds: duplicate and missing ids replaced, structure kept
const dup = [{ id: "x", text: "a", children: [{ id: "x", text: "b", children: [] }, { text: "c" }] }];
core.dedupeIds(dup);
const ids = [dup[0].id, dup[0].children[0].id, dup[0].children[1].id];
assert.strictEqual(new Set(ids).size, 3);
assert.strictEqual(dup[0].children[1].collapsed, false);

// countMatches: all occurrences, case insensitive, nested
const tree = [{ text: "Cat cat", children: [{ text: "concatenate", children: [] }] }];
assert.strictEqual(core.countMatches(tree, "cat"), 3);
assert.strictEqual(core.countMatches(tree, ""), 0);

// cloneNode: deep copy with fresh ids
const orig = core.makeNode("root");
orig.children.push(core.makeNode("kid"));
const copy = core.cloneNode(orig);
assert.notStrictEqual(copy.id, orig.id);
assert.notStrictEqual(copy.children[0].id, orig.children[0].id);
copy.children[0].text = "changed";
assert.strictEqual(orig.children[0].text, "kid");

// lastNode respects collapsed
const list = [{ text: "a", collapsed: true, children: [{ text: "b", children: [] }] }];
assert.strictEqual(core.lastNode(list).text, "a");

console.log("all outliner core tests passed");
