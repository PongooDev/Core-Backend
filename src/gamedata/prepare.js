import { prepareAthenaData } from "./athena.js";
import { prepareForeignTemplates } from "./templates.js";

// What the first profile and the first catalog need of every build's data, read once the backend listens, a build per
// event loop turn (main.js; Core-Backend #417, #467).
let preparing = null;
export function prepareGameData() {
  preparing ??= prepareForeignTemplates().then(prepareAthenaData).finally(() => (preparing = null));
  return preparing;
}

// A profile or shop request that comes before that is done waits for it, with the other requests answered meanwhile: it
// used to read all that was left itself, holding the backend's one thread for everyone (26 s on a busy PC, Core-Backend
// #580). It waits no longer than that took. Where nothing is being prepared (the tests) nothing waits.
const needsGameData = /^\/fortnite\/api\/(game|storefront|admin\/account)\//i;
export function waitForGameData(req, res, next) {
  if (!preparing || !needsGameData.test(req.path)) return next();
  preparing.then(() => next(), () => next());
}
