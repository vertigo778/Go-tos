// Tests the browser add-on end to end: the real extension in Chromium, a real
// Go-Tos on localhost:3000 with local Supabase, and a stand-in for Google Maps
// that starts signed out. Run it like e2e/smoke.mjs:
//   node e2e/maps-addon.mjs
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = "http://localhost:3000";
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const OUT = path.join(ROOT, "e2e", "out");
fs.mkdirSync(OUT, { recursive: true });
const step = (m) => console.log(`- ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, what) => {
  if (!ok) throw new Error(what);
};

// The published add-on only runs on the live site; point a copy at localhost.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gotos-addon-"));
const ext = path.join(tmp, "ext");
fs.cpSync(path.join(ROOT, "extension"), ext, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8"));
manifest.content_scripts[0].matches = [`${BASE}/*`];
fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(manifest));

const place = (name, note, lat, lng) => [null, [null, null, "", null, "", [null, null, lat, lng], ["1", "2"]], name, note];
const list = (id, type, name, places) => [[id, type, null, 1, 1], 4, [2], ["Sam"], name, "", null, null, places, null, [1], [2], places.length];
const LISTS = [
  list("list-la-favourites-0001", 1, "LA weekend", [
    place("The Getty", "Gardens first", 34.078, -118.474),
    place("Grand Central Market", "", 34.0508, -118.2489),
    place("Nowhere Real Cafe", "", 34.05, -118.25),
  ]),
  list("list-want-to-go-000002", 3, "Want to go", [place("Grand Central Market", "", 34.0508, -118.2489)]),
  list("list-skipped-00000003", 1, "Not this one", [place("The Getty", "", 34.078, -118.474)]),
];
const google = (v) => ({ contentType: "application/json", body: `)]}'\n${JSON.stringify(v)}` });

let signedIn = false;
const asked = [];
async function fakeMaps(route) {
  const url = new URL(route.request().url());
  if (url.pathname === "/locationhistory/preview/mas") {
    return route.fulfill(google([null, [LISTS.map((l) => l.map((x, i) => (i === 8 ? null : x)))]]));
  }
  if (url.pathname === "/maps/preview/entitylist/getlist") {
    asked.push(url.searchParams.get("authuser"));
    const id = url.searchParams.get("pb").match(/!1s([\w-]+)/)[1];
    return route.fulfill(google([LISTS.find((l) => l[0][0] === id) ?? null]));
  }
  const showsLists = signedIn && url.pathname.includes("!10m1!1e1");
  return route.fulfill({
    contentType: "text/html",
    body: `<title>Google Maps</title>${signedIn ? "" : '<a href="https://accounts.google.com/ServiceLogin?x">Sign in</a>'}
      ${showsLists ? "<script>fetch('/locationhistory/preview/mas?authuser=1&pb=x')</script>" : ""}`,
  });
}

async function magicLink(to) {
  for (let i = 0; i < 30; i++) {
    const { messages = [] } = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json();
    if (messages.length) {
      const mail = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const m = (mail.Text ?? mail.HTML).match(/https?:\/\/[^\s)"<]+verify[^\s)"<]+/);
      if (m) return m[0].replace(/&amp;/g, "&");
    }
    await sleep(500);
  }
  throw new Error("no magic link email");
}

const context = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
  channel: "chromium",
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  viewport: { width: 1280, height: 1000 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
context.setDefaultTimeout(20_000);
await context.route("https://www.google.com/**", fakeMaps);
await context.route("https://accounts.google.com/**", (route) => {
  signedIn = true;
  // Google sends people back to plain Maps, without the "show my lists" part.
  return route.fulfill({ contentType: "text/html", body: '<script>location.replace("https://www.google.com/maps")</script>' });
});
const page = await context.newPage();
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));

try {
  const email = `addon.e2e.${Date.now()}@example.com`;
  await page.goto(`${BASE}/login?next=/import/google-maps`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /sign-in link/ }).click();
  await page.getByText("Check").waitFor();
  await page.goto(await magicLink(email));
  await page.waitForURL(/\/import\/google-maps/);
  await page.getByRole("button", { name: "Get my Google Maps lists" }).waitFor();
  await page.screenshot({ path: path.join(OUT, "addon-1-start.png"), fullPage: true });
  step("the import page sees the add-on");

  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Get my Google Maps lists" }).click();
  const maps = await opened;
  await page.getByText("Sign in to Google in the Maps tab").waitFor();
  step("signed out of Google: asks for sign-in and waits");
  const closed = maps.waitForEvent("close");
  await maps.getByRole("link", { name: "Sign in" }).click();

  const rows = page.getByRole("list", { name: "Lists to import" });
  await rows.getByText("Not this one").waitFor();
  await closed;
  check((await rows.getByRole("listitem").count()) === 3, "expected 3 lists");
  check(asked.length >= 3 && asked.every((a) => a === "1"), `wrong Google account used: ${asked}`);
  check((await rows.getByLabel("Where Want to go goes").inputValue()) === "want_to_go", "Want to go not routed to the built-in list");
  step("after sign-in, all lists arrive and the Maps tab closes");

  await rows.getByLabel("Import Not this one").uncheck();
  await page.screenshot({ path: path.join(OUT, "addon-2-choose.png"), fullPage: true });
  await page.getByRole("button", { name: "Import 2 lists" }).click();
  await page.getByText("Imported 2 of 2 lists").waitFor();
  await rows.getByText(/2 places in LA weekend · Los Angeles · 1 not matched/).waitFor();
  await rows.getByText(/1 place added to Want to Go/).waitFor();
  check((await rows.getByText("Not this one").count()) === 0, "unticked list was imported");
  await page.screenshot({ path: path.join(OUT, "addon-3-done.png"), fullPage: true });
  step("chosen lists import, matched by location; the unticked one is left alone");

  // Closing the Maps tab early is reported, and a retry works.
  await page.getByRole("button", { name: "Import more" }).click();
  signedIn = false;
  const again = context.waitForEvent("page");
  await page.getByRole("button", { name: "Get my Google Maps lists" }).click();
  await page.getByText("Sign in to Google in the Maps tab").waitFor();
  await (await again).close();
  await page.getByText("tab was closed before").waitFor();
  signedIn = true;
  await page.getByRole("button", { name: "Get my Google Maps lists" }).click();
  await rows.getByText("Not this one").waitFor();
  step("closing the Maps tab is explained, and trying again works");

  // Ordinary Maps browsing is left alone.
  const before = asked.length;
  const other = await context.newPage();
  await other.goto("https://www.google.com/maps/@/data=!4m2!10m1!1e1#gotos-import");
  await sleep(1500);
  check(asked.length === before && other.url().includes("!10m1"), "add-on acted outside an import");
  step("the add-on does nothing on Maps tabs it didn't open");
  console.log("PASS");
} catch (e) {
  await page.screenshot({ path: path.join(OUT, "addon-failure.png"), fullPage: true });
  console.error(e);
  process.exitCode = 1;
} finally {
  await context.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
