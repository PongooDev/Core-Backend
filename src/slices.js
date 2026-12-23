// Runs step on every entry, letting other requests in between: work on every account's files held the backend's one thread
// for its whole length (Core-Backend #580). Each step runs in one go, so what it saves is never half done; another request
// can change or delete a later entry meanwhile. Answers what the steps gave.
export async function inSlices(list, step) {
  const found = [];
  const pause = slices();
  for (const entry of list) {
    await pause();
    found.push(step(entry));
  }
  return found;
}

// The same for a loop of its own: awaiting pause() before each step lets others in once the slice is used up.
const sliceMs = 20;
export function slices() {
  let turn = performance.now();
  return async () => {
    if (performance.now() - turn <= sliceMs) return;
    await new Promise((resolve) => setImmediate(resolve));
    turn = performance.now();
  };
}
