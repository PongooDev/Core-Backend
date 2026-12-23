// Runs step on every entry, letting other requests in between: work on every account's files held the backend's one thread
// for its whole length (Core-Backend #580). Each step runs in one go, so what it saves is never half done; another request
// can change or delete a later entry meanwhile. Answers what the steps gave.
const sliceMs = 20;

export async function inSlices(list, step) {
  const found = [];
  let turn = performance.now();
  for (const entry of list) {
    if (performance.now() - turn > sliceMs) {
      await new Promise((resolve) => setImmediate(resolve));
      turn = performance.now();
    }
    found.push(step(entry));
  }
  return found;
}
