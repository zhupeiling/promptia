(() => {
if (window.__PROMPTIA_CONTENT_READY__) {
  return;
}
window.__PROMPTIA_CONTENT_READY__ = true;

const GPT_HOSTS = new Set(["chatgpt.com", "chat.openai.com"]);
const INTENTS = ["排障", "调研", "创作", "技能学习", "决策", "总结", "写作润色", "代码实现", "代码解释", "其他"];

const pageState = {
  dashboard: null,
  selectedPromptId: null,
  selectedVersionId: null,
  activeTab: "prompts",
  selectedText: ""
};

function sendPromptiaMessage(type, payload = {}) {
  return chrome.runtime.sendMessage({ type, payload });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatEditedText(text) {
  return escapeHtml(text)
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replaceAll("\n", "<br>")}</p>`)
    .join("");
}

function isGptPage() {
  return GPT_HOSTS.has(window.location.hostname) || window.location.hostname.endsWith(".chatgpt.com");
}

function getCurrentPrompts() {
  return pageState.dashboard?.prompts ?? [];
}

function getSelectedPrompt() {
  return getCurrentPrompts().find((prompt) => prompt.id === pageState.selectedPromptId) ?? getCurrentPrompts()[0] ?? null;
}

function getSelectedVersion(prompt = getSelectedPrompt()) {
  if (!prompt) {
    return null;
  }

  return (
    prompt.versions.find((version) => version.id === pageState.selectedVersionId) ??
    prompt.versions.find((version) => version.id === prompt.currentVersionId) ??
    prompt.versions[0] ??
    null
  );
}

async function refreshDashboard() {
  const response = await sendPromptiaMessage("PROMPTIA_GET_DASHBOARD");
  if (!response?.ok) {
    showToast(response?.error ?? "Promptia 数据读取失败");
    return;
  }

  pageState.dashboard = response.data;
  const prompt = getSelectedPrompt();
  pageState.selectedPromptId = prompt?.id ?? null;
  pageState.selectedVersionId = getSelectedVersion(prompt)?.id ?? null;
  renderDock();
}

function getComposer() {
  const candidates = [
    document.querySelector("#prompt-textarea"),
    document.querySelector('textarea[data-id="root"]'),
    document.querySelector("main form textarea"),
    document.querySelector('main form [contenteditable="true"]'),
    ...document.querySelectorAll('[contenteditable="true"]')
  ].filter(Boolean);

  return candidates.find((node) => node.offsetParent !== null) ?? candidates[0] ?? null;
}

function getComposerText(composer) {
  if (!composer) {
    return "";
  }

  if ("value" in composer) {
    return composer.value ?? "";
  }

  return composer.innerText ?? composer.textContent ?? "";
}

function setComposerText(composer, text) {
  if (!composer) {
    showToast("没有找到 ChatGPT 输入框");
    return;
  }

  composer.focus();

  if ("value" in composer) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(composer, text);
    composer.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    return;
  }

  const range = document.createRange();
  range.selectNodeContents(composer);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand("delete", false);
  document.execCommand("insertText", false, text);
  composer.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}

function applyPromptToComposer(mode) {
  const prompt = getSelectedPrompt();
  const version = getSelectedVersion(prompt);

  if (!version) {
    showToast("还没有可用 Prompt");
    return;
  }

  const composer = getComposer();
  const currentText = getComposerText(composer).trim();
  const selectedText = window.getSelection?.().toString().trim() || pageState.selectedText || currentText;
  const template = version.content ?? "";
  const wrapped = template.includes("{selected_text}")
    ? template.replaceAll("{selected_text}", selectedText)
    : `${template}\n\n${selectedText}`.trim();

  const nextText =
    mode === "replace" ? template : mode === "append" ? [currentText, template].filter(Boolean).join("\n\n") : wrapped;

  setComposerText(composer, nextText);
  showToast(`${mode.toUpperCase()} 已插入`);
}

function showToast(message) {
  let toast = document.querySelector("#promptia-page-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "promptia-page-toast";
    toast.style.cssText =
      "position:fixed;right:22px;bottom:22px;z-index:2147483647;padding:10px 14px;border-radius:999px;background:#1f2f2d;color:#fff;font:13px/1.2 sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.18);";
    document.documentElement.append(toast);
  }

  toast.textContent = message;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.remove(), 2200);
}

function getIntentOptions(selected = "调研") {
  return INTENTS.map((intent) => `<option value="${intent}" ${intent === selected ? "selected" : ""}>${intent}</option>`).join("");
}

function getDockRoot() {
  let host = document.querySelector("#promptia-dock-host");
  if (host?.shadowRoot) {
    return host.shadowRoot;
  }

  host = document.createElement("div");
  host.id = "promptia-dock-host";
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      button, input, textarea, select { font: inherit; }
      .fab {
        position: fixed; right: 22px; bottom: 22px; z-index: 2147483646;
        width: 48px; height: 48px; border: 0; border-radius: 18px;
        background: #1f2f2d; color: #fff; font: 800 20px/1 sans-serif;
        box-shadow: 0 18px 42px rgba(20, 30, 30, .24); cursor: pointer;
      }
      .dock {
        position: fixed; right: 22px; bottom: 82px; z-index: 2147483646;
        width: min(430px, calc(100vw - 44px)); max-height: min(720px, calc(100vh - 110px));
        display: none; overflow: hidden; border-radius: 24px;
        background: linear-gradient(145deg, rgba(255,251,245,.98), rgba(238,225,205,.98));
        border: 1px solid rgba(43,73,72,.16); box-shadow: 0 28px 80px rgba(25,30,28,.28);
        color: #1f2f2d; font: 13px/1.45 "IBM Plex Sans", "Avenir Next", "Segoe UI", sans-serif;
      }
      .dock.is-open { display: grid; grid-template-rows: auto auto 1fr; }
      .head { padding: 14px 16px; display: flex; justify-content: space-between; gap: 12px; align-items: center; }
      .head strong { font-size: 16px; }
      .subtle { color: #63706d; font-size: 12px; }
      .tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; padding: 0 12px 12px; }
      .tab { border: 1px solid rgba(43,73,72,.14); border-radius: 999px; background: rgba(255,255,255,.65); padding: 8px 9px; cursor: pointer; color: #1f2f2d; font-weight: 700; }
      .tab.is-active { background: #1f2f2d; color: #fff; border-color: transparent; }
      .body { padding: 0 14px 14px; overflow: auto; }
      .panel { display: none; gap: 10px; }
      .panel.is-active { display: grid; }
      label { display: grid; gap: 6px; font-weight: 700; color: #5f6f6b; }
      input, textarea, select {
        width: 100%; border: 1px solid rgba(43,73,72,.16); border-radius: 14px;
        background: rgba(255,255,255,.76); color: #1f2f2d; padding: 10px 11px; outline: none;
      }
      textarea { resize: vertical; min-height: 86px; }
      .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .actions { display: flex; gap: 8px; flex-wrap: wrap; }
      .btn { border: 0; border-radius: 14px; padding: 9px 11px; background: #1b6b68; color: #fff; cursor: pointer; font-weight: 800; }
      .btn.alt { background: rgba(31,47,45,.1); color: #1f2f2d; }
      .btn.warn { background: #c45a2d; color: #fff; }
      .prompt-list { display: grid; gap: 8px; max-height: 168px; overflow: auto; }
      .prompt-card { border: 1px solid rgba(43,73,72,.12); border-radius: 16px; background: rgba(255,255,255,.58); padding: 10px; cursor: pointer; }
      .prompt-card.is-active { border-color: rgba(196,90,45,.62); background: rgba(196,90,45,.08); }
      .mini { font-size: 11px; color: #63706d; margin-top: 4px; }
    </style>
    <button class="fab" type="button" title="Promptia">P</button>
    <section class="dock" aria-label="Promptia Dock"></section>
  `;

  root.querySelector(".fab").addEventListener("click", () => {
    root.querySelector(".dock").classList.toggle("is-open");
  });

  return root;
}

async function ensureDockReady() {
  if (!isGptPage()) {
    showToast("Promptia 网页内模式当前只支持 ChatGPT 页面");
    return null;
  }

  if (!pageState.dashboard) {
    await refreshDashboard();
  } else {
    renderDock();
  }

  return getDockRoot();
}

async function setDockOpen(open) {
  const root = await ensureDockReady();
  if (!root) {
    return;
  }

  root.querySelector(".dock")?.classList.toggle("is-open", open);
}

async function toggleDock() {
  const root = await ensureDockReady();
  if (!root) {
    return;
  }

  root.querySelector(".dock")?.classList.toggle("is-open");
}

function renderDock() {
  const root = getDockRoot();
  const dock = root.querySelector(".dock");
  const prompts = getCurrentPrompts();
  const prompt = getSelectedPrompt();
  const version = getSelectedVersion(prompt);

  dock.innerHTML = `
    <header class="head">
      <div>
        <strong>Promptia</strong>
        <div class="subtle">GPT 页面内 Prompt IDE</div>
      </div>
      <button class="btn alt" data-action="refresh" type="button">刷新</button>
    </header>
    <nav class="tabs">
      ${[
        ["prompts", "Prompt"],
        ["optimize", "优化数据"]
      ]
        .map(
          ([id, label]) =>
            `<button class="tab ${pageState.activeTab === id ? "is-active" : ""}" data-tab="${id}" type="button">${label}</button>`
        )
        .join("")}
    </nav>
    <main class="body">
      <section class="panel ${pageState.activeTab === "prompts" ? "is-active" : ""}" data-panel="prompts">
        <label>搜索 Prompt <input id="pi-search" type="search" placeholder="名称 / 标签 / 场景" /></label>
        <div class="prompt-list">
          ${prompts
            .map(
              (item) => `
                <article class="prompt-card ${item.id === prompt?.id ? "is-active" : ""}" data-prompt-id="${item.id}">
                  <strong>${escapeHtml(item.name)}</strong>
                  <div class="mini">${escapeHtml(item.category)} · ${item.versions.length} versions</div>
                  <div class="mini">${escapeHtml(item.recommendedScenarios ?? "")}</div>
                </article>
              `
            )
            .join("") || '<div class="subtle">还没有 Prompt，可以在这里创建第一条。</div>'}
        </div>
        ${
          prompt
            ? ""
            : `
              <div class="row">
                <label>名称 <input id="pi-new-name" value="Untitled Prompt" /></label>
                <label>分类 <input id="pi-new-category" value="General" /></label>
              </div>
            `
        }
        <label>版本
          <select id="pi-version">
            ${(prompt?.versions ?? [])
              .map(
                (item) =>
                  `<option value="${item.id}" ${item.id === version?.id ? "selected" : ""}>${escapeHtml(item.label)} · ${escapeHtml(
                    item.branchName
                  )}</option>`
              )
              .join("")}
          </select>
        </label>
        <label>Prompt 正文 <textarea id="pi-prompt-content" rows="7">${escapeHtml(version?.content ?? "")}</textarea></label>
        <div class="row">
          <label>版本标签 <input id="pi-version-label" value="${escapeHtml(`v${(prompt?.versions?.length ?? 0) + 1}`)}" /></label>
          <label>分支 <input id="pi-branch" value="web-edit" /></label>
        </div>
        <label>说明 <input id="pi-notes" value="网页内编辑保存" /></label>
        <div class="actions">
          <button class="btn" data-action="insert-replace" type="button">Replace</button>
          <button class="btn" data-action="insert-append" type="button">Append</button>
          <button class="btn" data-action="insert-wrap" type="button">Wrap</button>
          ${prompt ? "" : '<button class="btn" data-action="create-prompt" type="button">创建 Prompt</button>'}
          <button class="btn warn" data-action="save-version" type="button">保存新版本</button>
        </div>
      </section>

      <section class="panel ${pageState.activeTab === "optimize" ? "is-active" : ""}" data-panel="optimize">
        <label>意图 <select id="po-intent">${getIntentOptions("调研")}</select></label>
        <label>prompt_in <textarea id="po-in" rows="3" placeholder="原始/较弱 prompt"></textarea></label>
        <label>rejected <textarea id="po-rejected" rows="4" placeholder="模型输出的候选 prompt"></textarea></label>
        <label>chosen <textarea id="po-chosen" rows="4" placeholder="你编辑后的更好 prompt"></textarea></label>
        <button class="btn warn" data-action="save-po" type="button">保存偏好样本</button>
      </section>
    </main>
  `;

  bindDockEvents(root);
}

function bindDockEvents(root) {
  root.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      pageState.activeTab = button.dataset.tab;
      renderDock();
    });
  });

  root.querySelectorAll("[data-prompt-id]").forEach((card) => {
    card.addEventListener("click", () => {
      pageState.selectedPromptId = card.dataset.promptId;
      pageState.selectedVersionId = getSelectedPrompt()?.currentVersionId ?? null;
      renderDock();
    });
  });

  root.querySelector("#pi-version")?.addEventListener("change", (event) => {
    pageState.selectedVersionId = event.target.value;
    renderDock();
  });

  root.querySelector("#pi-search")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    root.querySelectorAll("[data-prompt-id]").forEach((card) => {
      card.style.display = card.textContent.toLowerCase().includes(query) ? "" : "none";
    });
  });

  root.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      void handleDockAction(root, button.dataset.action);
    });
  });
}

async function handleDockAction(root, action) {
  if (action === "refresh") {
    await refreshDashboard();
    return;
  }

  if (action === "insert-replace") {
    applyPromptToComposer("replace");
    return;
  }

  if (action === "insert-append") {
    applyPromptToComposer("append");
    return;
  }

  if (action === "insert-wrap") {
    applyPromptToComposer("wrap");
    return;
  }

  if (action === "save-version") {
    await savePromptVersionFromDock(root);
    return;
  }

  if (action === "create-prompt") {
    await createPromptFromDock(root);
    return;
  }

  if (action === "save-po") {
    await savePromptOptimizationFromDock(root);
  }
}

async function savePromptVersionFromDock(root) {
  const prompt = getSelectedPrompt();
  const currentVersion = getSelectedVersion(prompt);

  if (!prompt) {
    showToast("还没有选择 Prompt");
    return;
  }

  const response = await sendPromptiaMessage("PROMPTIA_CREATE_PROMPT_VERSION", {
    promptId: prompt.id,
    parentVersionId: currentVersion?.id ?? null,
    label: root.querySelector("#pi-version-label")?.value.trim(),
    branchName: root.querySelector("#pi-branch")?.value.trim() || "web-edit",
    notes: root.querySelector("#pi-notes")?.value.trim(),
    content: root.querySelector("#pi-prompt-content")?.value.trim()
  });

  if (!response?.ok) {
    showToast(response?.error ?? "保存版本失败");
    return;
  }

  showToast("Prompt 新版本已保存");
  await refreshDashboard();
}

async function createPromptFromDock(root) {
  const content = root.querySelector("#pi-prompt-content")?.value.trim() ?? "";

  if (!content) {
    showToast("Prompt 正文不能为空");
    return;
  }

  const response = await sendPromptiaMessage("PROMPTIA_CREATE_PROMPT", {
    name: root.querySelector("#pi-new-name")?.value.trim() || "Untitled Prompt",
    category: root.querySelector("#pi-new-category")?.value.trim() || "General",
    tags: [],
    applicableAssistants: ["ChatGPT"],
    recommendedScenarios: "",
    avoidScenarios: "",
    versionLabel: root.querySelector("#pi-version-label")?.value.trim() || "v1",
    branchName: root.querySelector("#pi-branch")?.value.trim() || "main",
    versionNotes: root.querySelector("#pi-notes")?.value.trim(),
    content
  });

  if (!response?.ok) {
    showToast(response?.error ?? "创建 Prompt 失败");
    return;
  }

  pageState.selectedPromptId = response.data.id;
  pageState.selectedVersionId = response.data.currentVersionId;
  showToast("Prompt 已创建");
  await refreshDashboard();
}

async function savePromptOptimizationFromDock(root) {
  const payload = {
    intent: root.querySelector("#po-intent")?.value ?? "其他",
    prompt_in: root.querySelector("#po-in")?.value.trim() ?? "",
    rejected: root.querySelector("#po-rejected")?.value.trim() ?? "",
    chosen: root.querySelector("#po-chosen")?.value.trim() ?? ""
  };

  if (!payload.prompt_in || !payload.rejected || !payload.chosen) {
    showToast("样本字段不完整");
    return;
  }

  const response = await sendPromptiaMessage("PROMPTIA_SAVE_PROMPT_OPTIMIZATION", payload);
  if (!response?.ok) {
    showToast(response?.error ?? "保存样本失败");
    return;
  }

  showToast("Prompt 优化样本已保存");
}

function scanAssistantReplies() {
  const replyNodes = [
    ...document.querySelectorAll('[data-message-author-role="assistant"]'),
    ...document.querySelectorAll("article .markdown")
  ];

  replyNodes.forEach((node) => {
    const contentNode = node.matches?.(".markdown") ? node : node.querySelector?.(".markdown") ?? node;
    if (!contentNode || contentNode.dataset.promptiaBound === "1") {
      return;
    }

    contentNode.dataset.promptiaBound = "1";
    const toolbar = document.createElement("div");
    toolbar.className = "promptia-reply-toolbar";
    toolbar.style.cssText = "display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:6px 0 10px;";
    toolbar.innerHTML =
      '<button type="button" data-pi-edit style="border:1px solid var(--border-light, rgba(0,0,0,.12));border-radius:8px;padding:4px 8px;background:transparent;color:inherit;font:500 12px sans-serif;cursor:pointer;">Edit reply</button>';
    toolbar.querySelector("[data-pi-edit]").addEventListener("click", () => enterInlineReplyEdit(contentNode, toolbar));
    contentNode.before(toolbar);
  });
}

function setContentNodeEditingStyle(contentNode, isEditing) {
  contentNode.style.whiteSpace = "pre-wrap";
  contentNode.style.outline = isEditing ? "2px solid rgba(27,107,104,.35)" : "";
  contentNode.style.outlineOffset = isEditing ? "6px" : "";
  contentNode.style.borderRadius = isEditing ? "10px" : "";
  contentNode.style.background = isEditing ? "rgba(27,107,104,.06)" : "";
}

function buildToolbarControls(contentNode) {
  return `
    <select data-pi-intent style="max-width:150px;border:1px solid var(--border-light, rgba(0,0,0,.12));border-radius:8px;background:transparent;color:inherit;padding:4px 6px;font:12px sans-serif;">
      ${getIntentOptions("调研")}
    </select>
    <span data-pi-op-count style="font:12px sans-serif;color:var(--text-secondary, inherit);opacity:.72;">0 changes</span>
    <span data-pi-save-state style="font:12px sans-serif;color:var(--text-secondary, inherit);opacity:.72;">local</span>
    <button type="button" data-pi-cancel style="border:1px solid var(--border-light, rgba(0,0,0,.12));border-radius:8px;padding:4px 8px;background:transparent;color:inherit;font:500 12px sans-serif;cursor:pointer;">Cancel</button>
    <button type="button" data-pi-save style="border:1px solid rgba(27,107,104,.45);border-radius:8px;padding:4px 8px;background:rgba(27,107,104,.12);color:inherit;font:600 12px sans-serif;cursor:pointer;">Save edit</button>
  `;
}

function enterInlineReplyEdit(contentNode, toolbar) {
  if (contentNode.dataset.promptiaEditing === "1") {
    return;
  }

  const raw = contentNode.dataset.promptiaRawText || contentNode.innerText.trim();
  contentNode.dataset.promptiaRawText = raw;
  contentNode.dataset.promptiaSampleId ||= `mr_${crypto.randomUUID()}`;
  contentNode.dataset.promptiaBackupHtml = contentNode.innerHTML;
  contentNode.dataset.promptiaEditing = "1";
  contentNode.contentEditable = "plaintext-only";
  contentNode.textContent = contentNode.innerText.trim();
  setContentNodeEditingStyle(contentNode, true);

  const editButton = toolbar.querySelector("[data-pi-edit]");
  if (editButton) {
    editButton.style.display = "none";
  }

  const controls = document.createElement("div");
  controls.className = "promptia-inline-controls";
  controls.style.cssText = "display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap;";
  controls.innerHTML = buildToolbarControls(contentNode);
  toolbar.append(controls);

  const updateCount = () => {
    const ops = buildEditOps(raw, readEditableText(contentNode));
    const node = controls.querySelector("[data-pi-op-count]");
    if (node) {
      node.textContent = `${ops.length} changes`;
    }
  };

  const autosave = createReplyAutosave(contentNode, toolbar, raw);
  const handleInput = () => {
    updateCount();
    autosave.schedule();
  };

  contentNode.addEventListener("input", handleInput);
  contentNode.dataset.promptiaInputBound = "1";

  controls.querySelector("[data-pi-cancel]").addEventListener("click", () =>
    cancelInlineReplyEdit(contentNode, toolbar, handleInput, autosave)
  );
  controls.querySelector("[data-pi-save]").addEventListener("click", () => {
    void saveInlineReplyEdit(contentNode, toolbar, raw, handleInput, autosave);
  });

  updateCount();
  focusEditableEnd(contentNode);
}

function readEditableText(contentNode) {
  return (contentNode.innerText ?? contentNode.textContent ?? "").replace(/\u00a0/g, " ").trim();
}

function focusEditableEnd(node) {
  node.focus();
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function tokenizeText(text) {
  return text.match(/\r\n|[\n]|[ \t]+|[，。！？；：,.!?;:()（）“”"'、】【《》…—-]|[^\s，。！？；：,.!?;:()（）“”"'、】【《》…—-]+/g) ?? [];
}

function buildTokenOffsets(tokens) {
  const offsets = [];
  let cursor = 0;
  for (const token of tokens) {
    offsets.push(cursor);
    cursor += token.length;
  }
  offsets.push(cursor);
  return offsets;
}

function buildEditOps(raw, edited) {
  if (raw === edited) {
    return [];
  }

  const rawTokens = tokenizeText(raw);
  const editedTokens = tokenizeText(edited);
  const n = rawTokens.length;
  const m = editedTokens.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] =
        rawTokens[i] === editedTokens[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const rawOffsets = buildTokenOffsets(rawTokens);
  const editedOffsets = buildTokenOffsets(editedTokens);
  const ops = [];
  let i = 0;
  let j = 0;
  let rawStart = null;
  let editedStart = null;

  const flush = () => {
    if (rawStart === null && editedStart === null) {
      return;
    }

    const currentRawStart = rawStart ?? i;
    const currentEditedStart = editedStart ?? j;
    const rawEnd = i;
    const editedEnd = j;
    const start = rawOffsets[currentRawStart];
    const end = rawOffsets[rawEnd];
    const inserted = edited.slice(editedOffsets[currentEditedStart], editedOffsets[editedEnd]);

    if (start === end && inserted) {
      ops.push({ op: "insert", start, end: start, text: inserted });
    } else if (start !== end && !inserted) {
      ops.push({ op: "mask", start, end });
    } else if (start !== end || inserted) {
      ops.push({ op: "rewrite", start, end, text: inserted });
    }

    rawStart = null;
    editedStart = null;
  };

  while (i < n && j < m) {
    if (rawTokens[i] === editedTokens[j]) {
      flush();
      i += 1;
      j += 1;
      continue;
    }

    rawStart ??= i;
    editedStart ??= j;
    if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  if (i < n || j < m) {
    rawStart ??= i;
    editedStart ??= j;
    i = n;
    j = m;
  }

  flush();
  return ops;
}

function setReplySaveState(toolbar, text, color = "") {
  const node = toolbar.querySelector("[data-pi-save-state]");
  if (!node) {
    return;
  }

  node.textContent = text;
  node.style.color = color || "";
}

function createReplyAutosave(contentNode, toolbar, raw) {
  let timer = null;

  const run = async () => {
    timer = null;
    const edited = readEditableText(contentNode);
    if (!raw || !edited) {
      return { ok: false, error: "empty" };
    }

    setReplySaveState(toolbar, "saving...");
    const response = await sendPromptiaMessage("PROMPTIA_SAVE_MASK_REWRITE", {
      id: contentNode.dataset.promptiaSampleId,
      intent: toolbar.querySelector("[data-pi-intent]")?.value ?? "其他",
      raw,
      edited,
      ops: buildEditOps(raw, edited)
    });

    if (!response?.ok) {
      setReplySaveState(toolbar, "save failed", "#c45a2d");
      return { ok: false, error: response?.error ?? "save failed" };
    }

    contentNode.dataset.promptiaSampleId = response.data.id;
    setReplySaveState(toolbar, "saved local");
    return { ok: true, data: response.data };
  };

  return {
    schedule() {
      window.clearTimeout(timer);
      setReplySaveState(toolbar, "pending...");
      timer = window.setTimeout(() => {
        void run();
      }, 500);
    },
    async flush() {
      window.clearTimeout(timer);
      return run();
    },
    cancel() {
      window.clearTimeout(timer);
      timer = null;
    }
  };
}

function cleanupInlineReplyEdit(contentNode, toolbar, inputHandler, autosave) {
  if (contentNode.dataset.promptiaInputBound === "1") {
    contentNode.removeEventListener("input", inputHandler);
    delete contentNode.dataset.promptiaInputBound;
  }

  autosave?.cancel();

  contentNode.contentEditable = "false";
  contentNode.removeAttribute("contenteditable");
  delete contentNode.dataset.promptiaEditing;
  delete contentNode.dataset.promptiaBackupHtml;
  setContentNodeEditingStyle(contentNode, false);

  toolbar.querySelector(".promptia-inline-controls")?.remove();
  const editButton = toolbar.querySelector("[data-pi-edit]");
  if (editButton) {
    editButton.style.display = "";
  }
}

function cancelInlineReplyEdit(contentNode, toolbar, inputHandler, autosave) {
  contentNode.innerHTML = contentNode.dataset.promptiaBackupHtml ?? contentNode.innerHTML;
  cleanupInlineReplyEdit(contentNode, toolbar, inputHandler, autosave);
}

async function saveInlineReplyEdit(contentNode, toolbar, raw, inputHandler, autosave) {
  const edited = readEditableText(contentNode);

  if (!raw || !edited) {
    showToast("回复数据不完整");
    return;
  }

  const response = await autosave.flush();

  if (!response?.ok) {
    showToast(response?.error ?? "保存回复样本失败");
    return;
  }

  contentNode.innerHTML = formatEditedText(edited);
  contentNode.dataset.promptiaEdited = "1";
  cleanupInlineReplyEdit(contentNode, toolbar, inputHandler, autosave);
  showToast("回复已更新，样本已保存");
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "PROMPTIA_SHOW_DOCK") {
    pageState.selectedText = message.payload?.selectedText ?? pageState.selectedText;
    void setDockOpen(true);
    sendResponse({ ok: true });
  }

  if (message?.type === "PROMPTIA_TOGGLE_DOCK") {
    void toggleDock();
    sendResponse({ ok: true });
  }
});

if (isGptPage()) {
  void refreshDashboard();
  window.setInterval(scanAssistantReplies, 2500);
}
})();
