/**
 * @param {chrome.runtime.MessageSender} sender
 * @param {(response: { ok: boolean; dataUrl?: string; error?: string }) => void} sendResponse
 */
function captureChunkFromSender(sender, sendResponse) {
  (async () => {
    try {
      const windowId = sender.tab?.windowId;
      if (windowId == null) {
        sendResponse({ ok: false, error: "No sender tab for captureChunk" });
        return;
      }
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });
      sendResponse({ ok: true, dataUrl });
    } catch (err) {
      console.error("captureChunk failed", err);
      sendResponse({ ok: false, error: String(err?.message || err) });
    }
  })();
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === "captureChunk") {
    captureChunkFromSender(sender, sendResponse);
    return true;
  }
  return false;
});

// Annotator tabs keep their screenshot in IndexedDB under "tab:<id>" so a reload
// keeps it. Delete it as soon as the tab closes.
chrome.tabs.onRemoved.addListener((tabId) => {
  const request = indexedDB.open("SnapMarkDB", 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains("screenshots")) db.createObjectStore("screenshots");
  };
  request.onsuccess = () => {
    const db = request.result;
    try {
      const tx = db.transaction("screenshots", "readwrite");
      tx.objectStore("screenshots").delete(`tab:${tabId}`);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  };
});
