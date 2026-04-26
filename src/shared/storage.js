import { buildDefaultSeed } from "./default-data.js";

const STORAGE_KEYS = ["prompts", "promptOptimizationSamples", "maskRewriteSamples"];
const OBSOLETE_STORAGE_KEYS = ["runs", "feedback", "assistants", "context"];

function makeId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function getVersionLabel(versions) {
  return `v${versions.length + 1}`;
}

export async function ensureSeedData() {
  await chrome.storage.local.remove(OBSOLETE_STORAGE_KEYS);
  const current = await chrome.storage.local.get(STORAGE_KEYS);
  const hasSeed =
    Array.isArray(current.prompts) &&
    Array.isArray(current.promptOptimizationSamples) &&
    Array.isArray(current.maskRewriteSamples);

  if (hasSeed) {
    return current;
  }

  const seed = buildDefaultSeed();
  const migrated = {
    ...seed,
    ...current,
    prompts: Array.isArray(current.prompts) ? current.prompts : seed.prompts,
    promptOptimizationSamples: Array.isArray(current.promptOptimizationSamples)
      ? current.promptOptimizationSamples
      : [],
    maskRewriteSamples: Array.isArray(current.maskRewriteSamples) ? current.maskRewriteSamples : []
  };

  await chrome.storage.local.set(migrated);
  return migrated;
}

export async function getDashboardData() {
  await ensureSeedData();
  const data = await chrome.storage.local.get(STORAGE_KEYS);

  return {
    prompts: data.prompts ?? [],
    promptOptimizationSamples: data.promptOptimizationSamples ?? [],
    maskRewriteSamples: data.maskRewriteSamples ?? []
  };
}

export async function createPrompt(payload) {
  const data = await getDashboardData();
  const now = new Date().toISOString();
  const promptId = makeId("prompt");
  const versionId = makeId("version");

  const prompt = {
    id: promptId,
    name: payload.name,
    category: payload.category,
    tags: payload.tags,
    applicableAssistants: payload.applicableAssistants,
    recommendedScenarios: payload.recommendedScenarios,
    avoidScenarios: payload.avoidScenarios,
    createdAt: now,
    updatedAt: now,
    currentVersionId: versionId,
    versions: [
      {
        id: versionId,
        label: payload.versionLabel || "v1",
        branchName: payload.branchName || "main",
        notes: payload.versionNotes,
        content: payload.content,
        parentVersionId: null,
        createdAt: now
      }
    ]
  };

  const prompts = [prompt, ...data.prompts];
  await chrome.storage.local.set({ prompts });
  return prompt;
}

export async function updatePromptMetadata(promptId, patch) {
  const data = await getDashboardData();
  const now = new Date().toISOString();

  const prompts = data.prompts.map((prompt) =>
    prompt.id === promptId
      ? {
          ...prompt,
          ...patch,
          updatedAt: now
        }
      : prompt
  );

  await chrome.storage.local.set({ prompts });
}

export async function createPromptVersion(promptId, payload) {
  const data = await getDashboardData();
  const now = new Date().toISOString();
  let createdVersion = null;

  const prompts = data.prompts.map((prompt) => {
    if (prompt.id !== promptId) {
      return prompt;
    }

    createdVersion = {
      id: makeId("version"),
      label: payload.label || getVersionLabel(prompt.versions),
      branchName: payload.branchName || "main",
      notes: payload.notes,
      content: payload.content,
      parentVersionId: payload.parentVersionId ?? prompt.currentVersionId,
      createdAt: now
    };

    return {
      ...prompt,
      versions: [createdVersion, ...prompt.versions],
      currentVersionId: createdVersion.id,
      updatedAt: now
    };
  });

  await chrome.storage.local.set({ prompts });
  return createdVersion;
}

export async function savePromptOptimizationSample(payload) {
  const data = await getDashboardData();
  const now = new Date().toISOString();
  const sample = {
    id: payload.id ?? makeId("po"),
    intent: payload.intent ?? "其他",
    prompt_in: payload.prompt_in ?? "",
    rejected: payload.rejected ?? "",
    chosen: payload.chosen ?? "",
    createdAt: now
  };

  await chrome.storage.local.set({
    promptOptimizationSamples: [sample, ...data.promptOptimizationSamples]
  });

  return sample;
}

export async function saveMaskRewriteSample(payload) {
  const data = await getDashboardData();
  const now = new Date().toISOString();
  const existing = data.maskRewriteSamples.find((item) => item.id === payload.id) ?? null;
  const sample = {
    id: payload.id ?? makeId("mr"),
    intent: payload.intent ?? "其他",
    raw: payload.raw ?? "",
    edited: payload.edited ?? "",
    ops: Array.isArray(payload.ops) ? payload.ops : [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  };

  await chrome.storage.local.set({
    maskRewriteSamples: existing
      ? data.maskRewriteSamples.map((item) => (item.id === sample.id ? sample : item))
      : [sample, ...data.maskRewriteSamples]
  });

  return sample;
}
