/** Reduce a batch of versioned snapshots. First writer wins equal revisions. */
function latest(events) {
  const state = new Map();
  for (const event of events) {
    const prev = state.get(event.id);
    if (prev && prev.rev >= event.rev) continue;
    state.set(event.id, event);
  }
  return [...state.values()];
}

if (typeof module !== "undefined") module.exports = latest;
