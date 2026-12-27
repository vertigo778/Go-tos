// End-to-end smoke test against a running app + local Supabase (with Mailpit).
//   npx supabase@3 db reset && npm run build && npm start   (in another shell)
//   node e2e/smoke.mjs
// Signs up by magic link, builds and publishes a list, votes, comments,
// follows, saves, copies and imports a Takeout CSV. Screenshots go to e2e/out/.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "out");
fs.mkdirSync(OUT, { recursive: true });
const email = `elan.e2e.${Date.now()}@example.com`;

const step = (m) => console.log(`- ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function magicLink(to) {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    const { messages = [] } = await res.json();
    if (messages.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const m = (msg.Text ?? msg.HTML).match(/https?:\/\/[^\s)"<]+verify[^\s)"<]+/);
      if (m) return m[0].replace(/&amp;/g, "&");
    }
    await sleep(500);
  }
  throw new Error("no magic link email");
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });

try {
  await page.goto(`${BASE}/los-angeles`);
  await page.getByRole("heading", { name: "Los Angeles", level: 1 }).waitFor();
  await shot("01-city");
  step("city page renders");

  await page.goto(`${BASE}/los-angeles/my-la-taco-go-tos-mk3f`);
  await page.getByRole("button", { name: "Upvote list" }).click();
  await page.waitForURL(/\/login\?next=/);
  step("voting while signed out sends you to sign in");

  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /sign-in link/ }).click();
  await page.getByText("Check").waitFor();
  await page.goto(await magicLink(email));
  await page.waitForURL((u) => u.pathname.includes("/los-angeles/my-la-taco-go-tos-mk3f"));
  step("magic link signs in and returns to the list");

  // Vote list + entry, follow, save, comment
  await page.getByRole("button", { name: "Upvote list" }).click();
  await page.getByRole("button", { name: "This belongs" }).first().click();
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await page.getByRole("button", { name: "Save this list", exact: true }).click();
  await page.getByLabel("Add a comment").fill("Adding Sonoratown to my March trip.");
  await page.getByRole("button", { name: "Post" }).click();
  await page.getByText("Adding Sonoratown to my March trip.").waitFor();
  await sleep(500);
  await page.reload();
  const listScore = await page.locator("button[aria-label='Upvote list'] + span > span").first().innerText();
  if (listScore !== "4") throw new Error(`list score after vote = ${listScore}, want 4`);
  if ((await page.getByRole("button", { name: "Upvote list" }).getAttribute("aria-pressed")) !== "true") throw new Error("list vote not persisted");
  if ((await page.getByRole("button", { name: "This belongs" }).first().getAttribute("aria-pressed")) !== "true") throw new Error("entry vote not persisted");
  await page.getByRole("button", { name: "Following" }).waitFor();
  await page.getByRole("button", { name: /Saved for Los Angeles/ }).waitFor();
  await page.getByRole("button", { name: "Copy link" }).click();
  await page.getByRole("button", { name: "Copied" }).waitFor();
  await shot("02-list-signed-in");
  step("votes, follow, save and comment persist");

  await page.goto(`${BASE}/saved`);
  await page.getByText("My LA taco go-tos").first().waitFor();
  step("saved page shows the list");
  await page.goto(`${BASE}/me?tab=following`);
  await page.getByText("Maya Okafor").first().waitFor();
  await shot("03b-dashboard");
  step("dashboard shows people you follow");

  // Built-in Favorites / Want to Go lists, private by default.
  await page.goto(`${BASE}/los-angeles/my-la-taco-go-tos-mk3f`);
  await rowTool(page, "Add Sonoratown to Favorites");
  await page.getByRole("button", { name: "Remove Sonoratown from Favorites" }).waitFor();
  await rowTool(page, "Add Holbox to Want to Go");
  await page.getByRole("button", { name: "Remove Holbox from Want to Go" }).waitFor();
  await sleep(500);
  await page.goto(`${BASE}/me`);
  const yours = page.getByRole("region", { name: "Your places" });
  await yours.getByText("1 place · Private").first().waitFor();
  if ((await yours.getByText("1 place · Private").count()) !== 2) throw new Error("Favorites and Want to Go should each have 1 place");
  await yours.getByRole("link", { name: /Favorites/ }).click();
  await page.locator("ol li [data-place-name]", { hasText: "Sonoratown" }).waitFor();
  step("Favorites and Want to Go exist for everyone, start private, and collect places");

  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { name: "From Keepers you follow" }).waitFor();
  await page.getByText("My LA taco go-tos").first().waitFor();
  await shot("03-home-feed");
  step("home feed shows followed maker's list");

  // Create a list with the place picker
  await page.goto(`${BASE}/lists/new`);
  await page.getByLabel("Title").fill("Coffee and a view");
  await page.getByLabel("Tags").fill("Coffee, Views");
  await page.getByRole("radio", { name: /Public/ }).check();
  await page.getByRole("button", { name: "Create and add places" }).click();
  await page.waitForURL(/\/lists\/[0-9a-f-]+\/edit/);
  const editUrl = page.url();
  for (const q of ["Maru", "Griffith", "Verve"]) {
    await page.getByLabel("Add a place").fill(q);
    await page.locator("#place-results [role=option]").first().click();
    await page.getByRole("listitem").filter({ hasText: new RegExp(q) }).first().waitFor();
  }
  step("place picker adds three places");
  await page.getByLabel("Note").first().fill("Pour-over, then walk up the hill.");
  await page.getByLabel("Note").first().blur();
  await page.getByText("Saved", { exact: true }).waitFor();
  await rowTool(page, /Move Griffith Observatory up/);
  await sleep(800);
  // Made as Public, so it went live on the third place.
  await page.reload();
  await page.getByText("Published", { exact: true }).waitFor();
  await shot("04-editor");
  step("notes and reorder work; a Public list goes live at 3 places");

  await page.getByRole("link", { name: "View list" }).click();
  await page.getByRole("heading", { name: "Coffee and a view" }).waitFor();
  const names = await page.locator("ol li [data-place-name]").allInnerTexts();
  if (names[0] !== "Griffith Observatory") throw new Error(`order after move: ${names.join(", ")}`);
  await shot("05-my-list");
  step("published list page shows new order");

  // Owner edits right on the list page, no Edit button.
  await page.getByLabel("Add a place").fill("Grand Central");
  await page.locator("#place-results [role=option]").first().click();
  await page.locator("ol li [data-place-name]", { hasText: "Grand Central Market" }).waitFor();
  const title = page.getByLabel("List title");
  await title.fill("Coffee, eggs and a view");
  await title.press("Enter");
  await page.getByText("Saved", { exact: true }).first().waitFor();
  await rowTool(page, /Remove Grand Central Market/);
  await page.locator("ol li [data-place-name]", { hasText: "Grand Central Market" }).waitFor({ state: "detached" });
  await sleep(800);
  await page.reload();
  if ((await page.getByLabel("List title").inputValue()) !== "Coffee, eggs and a view") throw new Error("inline title not saved");
  if ((await page.locator("ol li [data-place-name]", { hasText: "Grand Central Market" }).count()) !== 0) throw new Error("remove not saved");
  await shot("05b-owner-inline");

  // Owner right-clicks the map to drop a named custom spot.
  const map = page.getByTestId("sketch-map");
  const box = await map.boundingBox();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.7, { button: "right" });
  await page.getByLabel("Spot name").fill("Secret sunset bench");
  await page.getByRole("button", { name: "Add to list" }).click();
  await page.locator("ol li [data-place-name]", { hasText: "Secret sunset bench" }).waitFor();
  await page.reload();
  await page.locator("ol li [data-place-name]", { hasText: "Secret sunset bench" }).waitFor();
  await rowTool(page, /Remove Secret sunset bench/);
  await page.locator("ol li [data-place-name]", { hasText: "Secret sunset bench" }).waitFor({ state: "detached" });
  step("owner drops a named custom spot by right-clicking the map");

  // Owner gives a place their own name, then clears it to get the real name back.
  await rowTool(page, "Rename Griffith Observatory");
  await page.getByLabel("New name for Griffith Observatory").fill("The Observatory");
  await page.getByLabel("New name for Griffith Observatory").press("Enter");
  await page.locator("ol li [data-place-name]", { hasText: "The Observatory" }).waitFor();
  await sleep(500);
  await page.reload();
  await page.locator("ol li [data-place-name]", { hasText: "The Observatory" }).waitFor();
  await rowTool(page, "Rename The Observatory");
  await page.getByLabel("New name for Griffith Observatory").fill("");
  await page.getByLabel("New name for Griffith Observatory").press("Enter");
  await sleep(500);
  await page.reload();
  await page.locator("ol li [data-place-name]", { hasText: "Griffith Observatory" }).waitFor();
  step("owner renames a place on their list and can reset it");

  // Photo gallery: owner adds two photos at once, sees them on the row and the map pin, deletes them.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
    "base64",
  );
  const griffithRow = page.locator("ol li", { hasText: "Griffith Observatory" });
  await griffithRow.getByRole("button", { name: "Photos of Griffith Observatory", exact: true }).click();
  const gallery = page.getByRole("dialog", { name: "Photos of Griffith Observatory" });
  await gallery.getByText("No photos yet").waitFor();
  await gallery.getByLabel("Photo files for Griffith Observatory").setInputFiles([
    { name: "one.png", mimeType: "image/png", buffer: png },
    { name: "two.png", mimeType: "image/png", buffer: png },
  ]);
  await gallery.getByText("2 of 2").waitFor();
  await gallery.getByRole("button", { name: "Previous photo" }).click();
  await gallery.getByText("1 of 2").waitFor();
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });
  await griffithRow.locator("img[src*='entry-photos']").waitFor();
  await page.reload();
  await griffithRow.locator("img[src*='entry-photos']").waitFor();
  // From the map: select the pin, then its camera button opens the same gallery.
  await page.getByTestId("sketch-map").getByRole("button", { name: /Griffith Observatory/ }).first().click();
  await page.locator('[data-testid=sketch-map] span[role=button][aria-label="Photos of Griffith Observatory"]').click();
  await gallery.getByText("1 of 2").waitFor();
  for (const left of ["1 of 1", "No photos yet"]) {
    await gallery.getByRole("button", { name: "Delete photo" }).click();
    await gallery.getByRole("button", { name: "Delete", exact: true }).click();
    await gallery.getByText(left).waitFor();
  }
  await page.keyboard.press("Escape");
  await sleep(500);
  await page.reload();
  if ((await griffithRow.locator("img[src*='entry-photos']").count()) !== 0) throw new Error("gallery photos not deleted");
  step("owner adds several photos in the gallery (from the row and the map) and deletes them");
  step("owner adds from the map search, renames and removes inline");

  // Copy Maya's list
  await page.goto(`${BASE}/los-angeles/my-la-taco-go-tos-mk3f`);
  await page.getByRole("button", { name: "Remix it" }).click();
  await page.waitForURL(/\/edit\?copied=1/);
  await page.getByText("Copied.").waitFor();
  if ((await page.getByLabel("Note").count()) !== 8) throw new Error("copy missing entries");
  step("copy creates a private draft with all 8 entries");

  // Import Takeout CSV
  const csvPath = path.join(OUT, "Want to go.csv");
  fs.writeFileSync(
    csvPath,
    'Title,Note,URL,Tags,Comment\nThe Getty,Gardens,"https://www.google.com/maps/place/The+Getty/@34.078,-118.474,17z",,\nGrand Central Market,,https://www.google.com/maps/place/Grand+Central+Market,,\nNowhere Real Cafe,,https://www.google.com/maps/place/Nowhere,,\n',
  );
  const csv2 = path.join(OUT, "Chicago eats.csv");
  fs.writeFileSync(csv2, "Title,Note,URL,Tags,Comment\nSome Chicago Spot,,https://www.google.com/maps/place/Some+Chicago+Spot,,\n");
  await page.goto(`${BASE}/import/google-maps`);
  const gmaps = page.getByRole("main");
  const csv3 = path.join(OUT, "Favorite places.csv");
  fs.writeFileSync(csv3, 'Title,Note,URL,Tags,Comment\nGrand Central Market,,"https://www.google.com/maps/place/Grand+Central+Market/@34.0508,-118.2489,17z",,\n');
  await gmaps.getByText("Files from Google Takeout").click();
  await gmaps.locator("input[type=file]").setInputFiles([csvPath, csv2, csv3]);
  const files = page.getByRole("list", { name: "Lists to import" });
  // Google's Favorites export defaults to the built-in Favorites list.
  if ((await files.getByLabel("Where Favorite places.csv goes").inputValue()) !== "favorites") throw new Error("Favorites not detected");
  if ((await files.getByLabel("Where Want to go.csv goes").inputValue()) !== "want_to_go") throw new Error("Want to go not detected");
  await files.getByLabel("Where Want to go.csv goes").selectOption("new");
  await gmaps.getByRole("button", { name: "Import 3 lists" }).click();
  await page.getByText("Imported 3 of 3 lists").waitFor();
  await files.getByText(/2 places in Want to go · Los Angeles · 1 not matched/).waitFor();
  await files.getByText(/0 places in Chicago eats · Chicago/).waitFor();
  await files.getByText(/1 place added to Favorites/).waitFor();
  await shot("06-import");

  // Delete a list right from the dashboard.
  await page.goto(`${BASE}/me?tab=drafts`);
  await page.getByRole("button", { name: "Delete Chicago eats" }).click();
  await page.getByRole("group", { name: "Confirm deleting Chicago eats" }).getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText("Chicago eats").first().waitFor({ state: "detached" }).catch(async () => {
    await page.reload();
  });
  await page.reload();
  if ((await page.getByText("Chicago eats").count()) !== 0) throw new Error("deleted list still on dashboard");
  step("lists can be deleted from the dashboard");
  step("bulk Takeout import: detects cities, routes Favorites to the built-in list, reports misses");

  // Profile
  await page.goto(`${BASE}/settings`);
  await page.getByLabel("Username").fill(`elan_${Date.now() % 100000}`);
  await page.getByLabel("Display name").fill("Elan");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("Saved.").waitFor();
  await page.getByRole("link", { name: "My Go-Tos dashboard" }).click();
  await page.getByRole("link", { name: "Your public profile" }).click();
  await page.getByRole("heading", { name: "Elan" }).waitFor();
  await page.getByRole("heading", { name: "Your drafts" }).waitFor();
  await shot("07-profile");
  step("profile settings save; profile shows drafts and published lists");

  // Search
  await page.goto(`${BASE}/search?q=getty`);
  await page.getByText("The places every first-timer").first().waitFor();
  step("search finds lists by a place on them");

  // Signed-out visitor can't see drafts
  const anon = await browser.newPage();
  const r = await anon.goto(editUrl);
  if (!anon.url().includes("/login")) throw new Error("edit page reachable signed out");
  void r;
  step("edit page requires sign-in");

  console.log("E2E PASSED");
} catch (e) {
  await shot("zz-failure").catch(() => {});
  console.error("E2E FAILED:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}

// Row tools only show while the row is hovered, like a real mouse user.
async function rowTool(page, name) {
  const b = page.getByRole("button", { name });
  await b.locator("xpath=ancestor::li[1]").hover();
  await b.click();
}
