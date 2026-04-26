function makeId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function buildDefaultSeed() {
  const now = new Date().toISOString();

  const summaryPromptId = makeId("prompt");
  const summaryVersionId = makeId("version");
  const lintPromptId = makeId("prompt");
  const lintVersionId = makeId("version");

  return {
    prompts: [
      {
        id: summaryPromptId,
        name: "Academic Summary Structurer",
        category: "Research",
        tags: ["summary", "structured-output", "paper"],
        applicableAssistants: ["ChatGPT", "Claude", "Gemini"],
        recommendedScenarios: "论文摘要、长文总结、结构化提炼。",
        avoidScenarios: "开放创作、自由发散类任务。",
        createdAt: now,
        updatedAt: now,
        currentVersionId: summaryVersionId,
        versions: [
          {
            id: summaryVersionId,
            label: "v1",
            branchName: "main",
            notes: "第一版结构化总结模板。",
            content:
              "你是一个严谨的研究助理。请阅读以下内容，并按“主题 / 核心观点 / 证据 / 局限 / 可复用结论”五个部分输出。若信息不足，请明确标记缺失项。",
            parentVersionId: null,
            createdAt: now
          }
        ]
      },
      {
        id: lintPromptId,
        name: "Prompt Lint Reviewer",
        category: "Prompt Engineering",
        tags: ["lint", "review", "constraints"],
        applicableAssistants: ["ChatGPT", "Claude", "DeepSeek", "Qwen"],
        recommendedScenarios: "检查提示词是否清晰、是否显式约束输出格式。",
        avoidScenarios: "直接执行具体业务任务。",
        createdAt: now,
        updatedAt: now,
        currentVersionId: lintVersionId,
        versions: [
          {
            id: lintVersionId,
            label: "v1",
            branchName: "main",
            notes: "偏审查的基础版本。",
            content:
              "请检查下面这条 prompt 是否存在目标不清、格式约束缺失、角色描述模糊、步骤冲突或失败处理缺失的问题，并按“问题 / 风险 / 修改建议”输出。",
            parentVersionId: null,
            createdAt: now
          }
        ]
      }
    ],
    promptOptimizationSamples: [],
    maskRewriteSamples: []
  };
}
