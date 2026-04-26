# Promptia 技术框架

## 1. 当前目标

当前版本聚焦一个窄闭环：

- 网页内管理 Prompt 资产。
- 网页内调用 Prompt 到 ChatGPT 输入框。
- 网页内编辑 GPT 回复，显示编辑后的内容。
- 保存两类最小训练数据：Prompt 优化偏好数据、AI 回复 mask/rewrite 数据。

不再维护侧边栏、Run Tracker、Feedback Loop 或页面 context 存储。

## 2. 技术选择

- `Manifest V3`
- `Content Script` 注入网页内 Dock 和回复内嵌编辑器
- `Service Worker` 负责初始化、右键菜单、快捷键、消息路由
- `chrome.storage.local` 作为本地数据层
- 原生 `ES Modules`
- 无构建工具

## 3. 模块划分

### `src/background`

- 初始化默认数据。
- 注册右键菜单。
- 处理扩展图标和快捷键。
- 在旧标签页缺少 content script 时主动注入。
- 转发网页内 UI 的数据读写请求。

### `src/content`

- 只在 ChatGPT 页面激活网页内 Dock。
- 管理 Prompt 创建、选择、编辑和插入。
- 自动扫描 GPT 回复，注入原地编辑入口。
- 提供回复下方原地展开的内嵌编辑器。
- 保存 Prompt 优化样本和 mask/rewrite 样本。

### `src/shared`

- `default-data.js` 提供默认 Prompt seed。
- `storage.js` 封装 `chrome.storage.local` 读写。

## 4. 数据模型

### `Prompt`

```json
{
  "id": "prompt_xxx",
  "name": "Academic Summary",
  "category": "Research",
  "tags": ["structured", "summary"],
  "applicableAssistants": ["ChatGPT"],
  "recommendedScenarios": "论文摘要结构化总结",
  "avoidScenarios": "开放式创意写作",
  "currentVersionId": "version_xxx",
  "versions": []
}
```

### `PromptVersion`

```json
{
  "id": "version_xxx",
  "label": "v1",
  "branchName": "main",
  "notes": "基础版本",
  "content": "Prompt body",
  "parentVersionId": null,
  "createdAt": "2026-04-23T00:00:00.000Z"
}
```

### `PromptOptimizationSample`

```json
{
  "id": "po_xxx",
  "intent": "调研",
  "prompt_in": "帮我总结这篇文章",
  "rejected": "模型生成的候选 prompt",
  "chosen": "用户编辑后的更好 prompt",
  "createdAt": "2026-04-23T00:00:00.000Z"
}
```

### `MaskRewriteSample`

```json
{
  "id": "mr_xxx",
  "intent": "排障",
  "raw": "AI 原始回复",
  "edited": "用户编辑后的回复",
  "ops": [
    {
      "op": "mask",
      "start": 12,
      "end": 28
    },
    {
      "op": "rewrite",
      "start": 45,
      "end": 81,
      "text": "改写后的片段"
    }
  ],
  "createdAt": "2026-04-23T00:00:00.000Z"
}
```

## 5. 当前存储 Keys

```text
prompts
promptOptimizationSamples
maskRewriteSamples
```

旧 keys `context / runs / feedback / assistants` 不再读写。
