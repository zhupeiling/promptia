# Promptia

Promptia 是一个网页内的 Prompt IDE 浏览器扩展原型，当前优先支持 ChatGPT 页面。

这版不再走侧边栏，而是聚焦一个更窄但更可用的闭环：

- 页面内管理 Prompt 资产
- 页面内把 Prompt 插入 ChatGPT 输入框
- 页面内原地编辑 AI 回复
- 保存两类最小训练数据

## 当前实现

本仓库包含一个可直接加载到 Chrome/Chromium 的 Manifest V3 扩展原型，不依赖构建工具。

核心能力：

- 右下角 `Promptia Dock`：在 ChatGPT 页面内搜索、选择、编辑 Prompt
- Prompt 资产管理：名称、分类、标签、适用 assistant、版本内容
- Prompt 调用：把当前版本 `Replace / Append / Wrap` 到输入框
- 回复原地编辑：直接在 GPT 回复块上进入编辑状态
- 自动本地保存：编辑中的回复会回存到 `chrome.storage.local`
- 最小数据采集：
  - `promptOptimizationSamples`
  - `maskRewriteSamples`

## 目录结构

```text
.
├── manifest.json
├── promptia.md
├── README.md
├── TECH_FRAMEWORK.md
├── docs
│   └── prompt_optimizer_training_notes.md
└── src
    ├── background
    │   └── index.js
    ├── content
    │   └── index.js
    └── shared
        ├── default-data.js
        └── storage.js
```

## 如何运行

1. 打开 Chrome 或 Edge 的扩展管理页。
2. 开启“开发者模式”。
3. 选择“加载已解压的扩展程序”。
4. 选择当前目录。
5. 打开 `chatgpt.com`。
6. 点击扩展图标或使用快捷键，打开页面内 Promptia Dock。

## 快捷入口

- 点击扩展图标：打开网页内 Dock
- 快捷键 `Ctrl+Shift+Y`：切换 Dock
- 快捷键 `Ctrl+Shift+U`：打开 Dock
- 右键菜单：`Open Promptia`

## 当前存储

`chrome.storage.local` 中当前只维护三个 key：

- `prompts`
- `promptOptimizationSamples`
- `maskRewriteSamples`

## 文档

- 技术框架见 [TECH_FRAMEWORK.md](TECH_FRAMEWORK.md)
- 训练思路见 [docs/prompt_optimizer_training_notes.md](docs/prompt_optimizer_training_notes.md)
- 产品规划原文见 [promptia.md](promptia.md)
