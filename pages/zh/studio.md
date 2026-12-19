---
id: "page:/zh/studio"
slug: "/zh/studio"
title: "Verum Studio"
description: "用于 Verum 源码编辑、实时 LSP 诊断、项目 Lint 检查、源码绑定证明回放、ATS-V 检查以及受审智能体协作的本地图形化工作区。"
locale: "zh"
canonicalId: "page:/studio"
canonicalSha256: "6cd860abd0de6417"
---

# Verum Studio {#verum-studio}

**Verum Studio** 是直接内建于 Verum 平台（`verum_workbench`）的本地浏览器图形化工作区。它将源码编辑、实时语言服务器诊断、全局项目 Lint 检查、受限执行回执、源码绑定证明回放、ATS-V 架构检查以及受审智能体协作会话集成于同一界面——提供完整的**深色**与**浅色**主题，且零 CDN 依赖。

<StudioGallery hydrate="load" locale="zh" />

## Studio 的设计初衷 {#why-studio-exists}

Verum 横跨系统编程、渐进式验证、架构类型以及本地智能体工作流。阅读编译器错误、运行脚本、通过 `verum-source-replay` 回放定理证书，以及审查智能体提交的差异（diff），全都依赖于精确的源码修订版本。

Studio 将编辑器缓冲区、编译器分析、执行回执和证明证据绑定到同一 SHA-256 源码摘要和项目修订版本。修改任何一行代码都会使过期的计划失效，并显式标记旧回执，绝不会让过时的检查冒充当前证据。

## 核心能力 {#core-capabilities}

| 工作区面板 | 检查与执行内容 | 参考链接 |
| --- | --- | --- |
| **资源管理器与 Git 审查** | 延迟加载的目录树、路径过滤（`Cmd/Ctrl+P`）、Git 暂存区/工作区状态徽标（`M`、`A`、`D`、`R`、`??`）以及只读暂存区/工作区差异审查 | [浏览项目](/zh/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **共享 LSP 编辑器** | 由同一 `verum lsp` 工作进程驱动的内置编辑器：实时未保存缓冲区诊断、悬停签名、代码补全、格式化、跳转定义（`F12`）、快速修复（`Cmd/Ctrl+.`）以及符号重命名（`F2`） | [语言分析](/zh/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **项目 Lint 与诊断** | 支持精确短语搜索、严重级别筛选、可复制诊断报告以及单步可撤销编辑预览的工作区级 Linter | [审查项目 Lint](/zh/docs/tooling/studio#review-project-lint) |
| **证明与 CBGR（基于能力与代际的引用）检查器** | 实时 Proof Infoview、诚实性检查以及支持一键安全提升（`&T → &checked T`）的 CBGR 引用热图 | [检查证明证据](/zh/docs/tooling/studio#inspect-proof-evidence) |
| **交互式 VBC（Verum 字节码）调试器** | 行号槽断点、单步跳过/步入/步出执行、实时调用栈、变量与寄存器视图以及 CBGR 遥测栏 | [探索脚本执行](/zh/docs/tooling/studio#explore-a-script) |
| **源码绑定证明回放** | 对逻辑定理（`verum-source-pi-id/1`）和有限函数契约运行 `verum-source-replay`，展示义务范围与检查器包 | [检查证明证据](/zh/docs/tooling/studio#inspect-proof-evidence) |
| **结构与 ATS-V** | 包含 `using` 上下文、`requires`/`ensures` 子句、`@arch_module` 内核解释与默认值以及机器可读文档证据包的 AST 声明树 | [项目结构](/zh/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **执行与运行时诊断** | 通过 CLI 运行脚本与模块，支持可配置的挂钟时间预算、权限模式、`verum.runtime-report/2` 方法分派/CBGR/任务快照以及持久化的 `.verum-studio/runs/` 回执 | [运行时诊断](/zh/docs/tooling/studio#inspect-runtime-diagnostics) |
| **受审智能体协作者** | 连接本地 Codex 或 Antigravity（`agy acp`）提供方，区分 Author/Reviewer 角色，支持分派前的显式计划检查、邮箱交接以及经过验证的操作顺序追踪 | [与智能体协作](/zh/docs/tooling/studio#work-with-an-agent) |
| **键盘优先与双主题** | 命令面板（`Cmd/Ctrl+Shift+P`）、可重映射快捷键注册表（`F1`）、System / Light / Dark 主题，以及在不丢弃草稿的情况下实时切换英语/俄语界面 | [键盘命令](/zh/docs/tooling/studio#keyboard-commands) |

## 快速开始 {#quick-start}

从 Verum 仓库构建独立的 Studio 宿主与原生源码证明工作进程：

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

在浏览器中打开输出到本地终端的回环 URL。启动 URL 携带一个按会话生成的凭据，该凭据保存在当前浏览器标签页中并在每次 API 调用时进行校验。包含 Studio 的 CLI 构建版本还提供 `verum studio DIRECTORY`（以及 `verum playground`）命令。

:::note{title="安全与执行边界"}
Verum Studio 仅绑定至回环接口（`127.0.0.1`），专用于单用户本地工程开发。提交的 Verum 程序会使用您当前操作系统的账户权限运行；挂钟时间预算与流输出预算属于资源限制，而非操作系统级沙箱。请仅打开并执行您信任的代码。
:::

## 浅色与深色主题一致性 {#light-and-dark-theme-parity}

Verum Studio 中的每个面板——资源管理器、CodeMirror 编辑器、诊断面板、证明证据、结构视图、差异审查、命令面板以及设置——均基于同一套支持 **System**、**Light** 与 **Dark** 模式的语义化 CSS Token 表构建。使用上方实时截图画廊中的 **Compare both** 按钮即可并排对比浅色与深色模式的一致性，或点击任意截图全屏查看。

## 延伸阅读 {#continue-reading}

- [Verum Studio 完整参考手册](/zh/docs/tooling/studio) — 快捷键、证明回放契约、运行时诊断、智能体角色以及标准库构建对比
- [原生证明回放（`verum-native/1`）](/zh/docs/tooling/native-proof-replay) — 证明工作进程使用的精确双重替换 + NbE 内核规则
- [语言服务器协议（`verum lsp`）](/zh/docs/tooling/lsp) — 共享编译器分析服务
- [CLI 与工具链](/zh/docs/tooling/cli) — 命令行构建、检查、验证与分层一致性工作流
