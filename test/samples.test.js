const test = require("node:test");
const assert = require("node:assert/strict");
const readStream = require("../src/stream.js");
const latest = require("../src/events.js");
const fuse = require("../src/search.js");

test("retains the final token when it includes the completion flag", () => {
  assert.deepEqual([...readStream([{ text: "one " }, { text: "two", done: true }])], ["one ", "two"]);
});
test("does not wait for events after completion", () => {
  function* source() {
    yield { done: true };
    throw Error("unreachable");
  }
  assert.deepEqual([...readStream(source())], []);
});
test("rejects an unterminated stream even after partial output", () => {
  const reader = readStream([{ text: "partial" }]);
  assert.equal(reader.next().value, "partial");
  assert.throws(() => reader.next(), /Incomplete response/);
});
test("empty streams and non-boolean completion flags cannot finish", () => {
  for (const chunks of [[], [{ done: "true" }]]) {
    assert.throws(() => [...readStream(chunks)], /Incomplete response/);
  }
});
test("propagates errors before reporting success", () => {
  assert.throws(() => [...readStream([{ done: true, error: "unavailable" }])], /unavailable/);
});
const open = { id: "A", rev: 0, status: "open" };
const paid = { id: "A", rev: 2, status: "paid" };
const shipped = { id: "B", rev: 8, status: "shipped" };
test("a delayed update cannot move the order backwards", () => {
  assert.deepEqual(latest([paid, open]), [paid]);
});
test("keeps independent orders in first-seen order", () => {
  assert.deepEqual(latest([open, shipped, paid]), [paid, shipped]);
});
test("replaying a batch is idempotent", () => {
  const input = [open, paid, shipped];
  assert.deepEqual(latest(input.concat(input)), latest(input));
});
test("equal revisions preserve the first record", () => {
  assert.deepEqual(latest([paid, { ...paid, status: "cancelled" }]), [paid]);
});
test("merges batches with no input", () => assert.deepEqual(latest([]), []));
test("promotes a document found by both search methods", () => {
  const results = fuse([
    ["one", "both"],
    ["two", "both"],
  ]);
  assert.equal(results[0][0], "both");
  assert.equal(results[0][1], 2 / 62);
});
test("a duplicate cannot give a document another vote or displace another rank", () => {
  assert.deepEqual(fuse([["a", "a", "b"]]), fuse([["a", "b"]]));
});
test("equal scores retain first-seen order", () => {
  assert.deepEqual(
    fuse([["z"], ["a"]]).map(([id]) => id),
    ["z", "a"],
  );
});
test("rank starts at one and respects a custom smoothing constant", () => {
  assert.deepEqual(fuse([["a", "b"]], 1), [
    ["a", 0.5],
    ["b", 1 / 3],
  ]);
});
test("handles no matching documents", () => assert.deepEqual(fuse([[], []]), []));
