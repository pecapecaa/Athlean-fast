// Loaded before every test (tests/run.sh, NODE_OPTIONS=--require). Tests talk
// only to the local copy of the site. On GitHub the network is open, so a
// sign-up that slipped past a test's own stub would reach Web3Forms or
// FormSubmit for real and land in the trainer's inbox. Here every browser a
// test starts sends everything but localhost to a proxy that does not exist,
// so it fails. Requests a test answers itself (page.route) never reach the
// network and work as before.
const playwright = require('playwright');

const NOWHERE = { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' };
const launch = playwright.chromium.launch.bind(playwright.chromium);
playwright.chromium.launch = (options = {}) => launch({ ...options, proxy: NOWHERE });
