/** Reciprocal rank fusion. Each retriever votes once per document. */
function fuse(lists, k = 60) {
  const scores = new Map();
  for (const list of lists) {
    [...new Set(list)].forEach((id, i) => {
      const score = scores.get(id) ?? 0;
      scores.set(id, score + 1 / (k + i + 1));
    });
  }
  return [...scores].sort((a, b) => b[1] - a[1]);
}

if (typeof module !== "undefined") module.exports = fuse;
