/** Consume decoded model events. Keep text on a terminal event. */
function* readStream(chunks) {
  for (const chunk of chunks) {
    const { text, done, error } = chunk;
    if (error) throw Error(error);
    if (text) yield text;
    if (done === true) return;
  }
  throw Error("Incomplete response");
}

if (typeof module !== "undefined") module.exports = readStream;
