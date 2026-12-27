// Connects one Go-Tos tab to one Google Maps tab for the length of an import.
// The pair is kept in session storage because Chrome can stop this worker at any time.
const MAPS_LISTS = "https://www.google.com/maps/@/data=!4m2!10m1!1e1#gotos-import";

const getPair = async () => (await chrome.storage.session.get("pair")).pair;
const setPair = (pair) => (pair ? chrome.storage.session.set({ pair }) : chrome.storage.session.remove("pair"));
const tell = (tabId, msg) => chrome.tabs.sendMessage(tabId, msg).catch(() => undefined);

async function fromPage(m, tab) {
  const pair = await getPair();
  if (m.type === "start") {
    if (pair) {
      await setPair(null);
      await chrome.tabs.remove(pair.maps).catch(() => undefined);
    }
    // In front, because Chrome holds back pages in background tabs and people may need to sign in.
    const maps = await chrome.tabs.create({ url: "about:blank", openerTabId: tab.id, active: true });
    await setPair({ page: tab.id, maps: maps.id });
    await chrome.tabs.update(maps.id, { url: MAPS_LISTS });
    return { ok: true };
  }
  if (!pair || pair.page !== tab.id) return { error: "No import is running." };
  if (m.type === "fetch") return (await tell(pair.maps, { type: "fetch", path: m.path })) ?? { error: "Google Maps didn't answer." };
  if (m.type === "finish") {
    await setPair(null);
    await chrome.tabs.remove(pair.maps).catch(() => undefined);
    await chrome.tabs.update(pair.page, { active: true }).catch(() => undefined);
    return { ok: true };
  }
  return { error: "Unknown request." };
}

async function fromMaps(m, tab) {
  const pair = await getPair();
  if (!pair || pair.maps !== tab.id) return { active: false };
  if (m.type === "event") await tell(pair.page, { event: m.event, body: m.body });
  return { active: true };
}

chrome.runtime.onMessage.addListener((m, sender, respond) => {
  if (!sender.tab || !sender.url) return;
  const { origin } = new URL(sender.url);
  const work = origin === "https://www.google.com" ? fromMaps(m, sender.tab) : fromPage(m, sender.tab);
  work.then(respond, () => respond({ error: "Something went wrong in the add-on." }));
  return true;
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const pair = await getPair();
  if (!pair) return;
  if (tabId === pair.maps) {
    await setPair(null);
    await tell(pair.page, { event: "closed" });
  } else if (tabId === pair.page) {
    await setPair(null);
    await chrome.tabs.remove(pair.maps).catch(() => undefined);
  }
});
