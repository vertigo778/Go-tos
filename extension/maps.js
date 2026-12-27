// Runs on Google Maps, and does nothing unless a Go-Tos import opened this tab.
// It notes which requests Maps makes for your lists, asks for the same data
// again, and passes the raw answers to Go-Tos. It only ever reads.
const LISTS_URL = "https://www.google.com/maps/@/data=!4m2!10m1!1e1";
const LIST_REQUEST = /^\/(locationhistory\/preview\/mas|maps\/preview\/entitylist\/getlist)$/;
const GET_LIST = /^\/maps\/preview\/entitylist\/getlist\?/;

const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ active: false }));
const event = (name, body) => send({ type: "event", event: name, body });

let account = "0";

async function read(url) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`Google Maps answered with an error (${res.status}).`);
  return res.text();
}

async function run() {
  const { active } = await send({ type: "hello" });
  if (!active) return;

  // Signing in can drop the "show my lists" part of the address. Put it back, but never loop.
  const tries = Number(sessionStorage.getItem("gotos-tries") ?? 0);
  if (!location.href.includes("!10m1!1e1") && tries < 3) {
    sessionStorage.setItem("gotos-tries", String(tries + 1));
    location.replace(LISTS_URL);
    return;
  }

  const seen = new Set();
  new PerformanceObserver((entries) => {
    for (const { name } of entries.getEntries()) {
      const url = new URL(name, location.href);
      if (url.origin !== location.origin || !LIST_REQUEST.test(url.pathname) || seen.has(url.href)) continue;
      seen.add(url.href);
      account = url.searchParams.get("authuser") ?? account;
      read(url.href).then((body) => event("capture", body), () => undefined);
    }
  }).observe({ type: "resource", buffered: true });

  chrome.runtime.onMessage.addListener((m, _sender, respond) => {
    if (m.type !== "fetch" || !GET_LIST.test(m.path ?? "")) return;
    const url = new URL(m.path, location.origin);
    url.searchParams.set("authuser", account);
    seen.add(url.href);
    read(url.href).then((body) => respond({ body }), (e) => respond({ error: e.message }));
    return true;
  });

  const signedOut = () => document.querySelector('a[href^="https://accounts.google.com/ServiceLogin"]') !== null;
  const loaded = () => event(signedOut() ? "signed-out" : "ready");
  if (document.readyState === "complete") loaded();
  else window.addEventListener("load", loaded, { once: true });
}

run();
