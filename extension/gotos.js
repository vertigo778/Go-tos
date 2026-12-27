// Runs on Go-Tos. Passes messages between the import page and the add-on.
const reply = (msg) => window.postMessage({ from: "gotos-addon", ...msg }, location.origin);

window.addEventListener("message", async (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.from !== "gotos-page") return;
  const { id, type, path } = e.data;
  if (type === "ping") return reply({ id, ok: true });
  if (!["start", "fetch", "finish"].includes(type)) return;
  try {
    reply({ id, ...(await chrome.runtime.sendMessage({ to: "background", type, path })) });
  } catch {
    reply({ id, error: "The add-on was updated. Reload this page and try again." });
  }
});

chrome.runtime.onMessage.addListener((m) => {
  if (m.event) reply({ event: m.event, body: m.body });
});
