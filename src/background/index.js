import {
  createPrompt,
  createPromptVersion,
  ensureSeedData,
  getDashboardData,
  saveMaskRewriteSample,
  savePromptOptimizationSample,
  updatePromptMetadata
} from "../shared/storage.js";

const MENU_ID = "promptia-save-selection";

async function setupContextMenu() {
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Open Promptia",
    contexts: ["selection", "page"]
  });
}

async function sendToActiveTab(type, payload = {}) {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  if (!tab?.id) {
    return null;
  }

  return sendToTab(tab.id, type, payload);
}

async function ensureContentScript(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["src/content/index.js"]
    });
    return true;
  } catch (_error) {
    return false;
  }
}

async function sendToTab(tabId, type, payload = {}) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type, payload });
  } catch (_error) {
    const injected = await ensureContentScript(tabId);
    if (!injected) {
      return null;
    }

    try {
      return await chrome.tabs.sendMessage(tabId, { type, payload });
    } catch (_retryError) {
      return null;
    }
  }
}

async function bootstrap() {
  await ensureSeedData();
  await setupContextMenu();
}

chrome.runtime.onInstalled.addListener(() => {
  void bootstrap();
});

chrome.runtime.onStartup.addListener(() => {
  void bootstrap();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) {
    return;
  }

  void (async () => {
    if (tab?.id) {
      try {
        await sendToTab(tab.id, "PROMPTIA_SHOW_DOCK", {
          selectedText: info.selectionText ?? ""
        });
      } catch (_error) {
        // Content script may be unavailable on restricted browser pages.
      }
    }
  })();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-promptia-dock") {
    void sendToActiveTab("PROMPTIA_TOGGLE_DOCK");
  }

  if (command === "open-promptia-dock") {
    void sendToActiveTab("PROMPTIA_SHOW_DOCK");
  }
});

chrome.action.onClicked.addListener(() => {
  void sendToActiveTab("PROMPTIA_TOGGLE_DOCK");
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message?.type?.startsWith("PROMPTIA_")) {
    return false;
  }

  void (async () => {
    try {
      if (message.type === "PROMPTIA_GET_DASHBOARD") {
        sendResponse({ ok: true, data: await getDashboardData() });
        return;
      }

      if (message.type === "PROMPTIA_SAVE_PROMPT_OPTIMIZATION") {
        const sample = await savePromptOptimizationSample(message.payload ?? {});
        sendResponse({ ok: true, data: sample });
        return;
      }

      if (message.type === "PROMPTIA_SAVE_MASK_REWRITE") {
        const sample = await saveMaskRewriteSample(message.payload ?? {});
        sendResponse({ ok: true, data: sample });
        return;
      }

      if (message.type === "PROMPTIA_CREATE_PROMPT_VERSION") {
        const payload = message.payload ?? {};
        const version = await createPromptVersion(payload.promptId, {
          label: payload.label,
          branchName: payload.branchName,
          notes: payload.notes,
          content: payload.content,
          parentVersionId: payload.parentVersionId
        });

        if (payload.promptId && payload.metadata) {
          await updatePromptMetadata(payload.promptId, payload.metadata);
        }

        sendResponse({ ok: true, data: version });
        return;
      }

      if (message.type === "PROMPTIA_CREATE_PROMPT") {
        const prompt = await createPrompt(message.payload ?? {});
        sendResponse({ ok: true, data: prompt });
        return;
      }

      sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
    } catch (error) {
      sendResponse({ ok: false, error: error?.message ?? String(error) });
    }
  })();

  return true;
});
