---
id: "page:/zh/studio"
slug: "/zh/studio"
title: "Verum Studio"
description: "面向本地与远程节点 Verum 编辑、实时 LSP 诊断、交互式 VBC 调试、Proof Infoview、CBGR 提升、检查点以及受审智能体协作的浏览器图形化工作区。"
locale: "zh"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** 是直接内建于 Verum 平台（`verum_workbench`）的浏览器图形化工作区，同时支持本地工作站以及远程开发或构建节点。它将多标签页源码编辑、实时语言服务器诊断、全局项目搜索与 Lint 检查、检查点、交互式 VBC Tier-0 调试、原生测试执行、Proof Infoview 与 CBGR 提升、源码绑定证明回放、ATS-V 架构检查以及受审智能体协作会话集成于同一界面——提供完整的**深色**与**浅色**主题，且零 CDN 依赖。

<StudioGallery hydrate="load" locale="zh" />

## Studio 的设计初衷 {#why-studio-exists}

Verum 横跨系统编程、渐进式验证、架构类型以及本地智能体工作流。阅读编译器错误、运行脚本、通过 `verum-source-replay` 回放定理证书，以及审查智能体提交的差异（diff），全都依赖于精确的源码修订版本。

Studio 将编辑器缓冲区、编译器分析、执行回执和证明证据绑定到同一 SHA-256 源码摘要和项目修订版本。修改任何一行代码都会使过期的计划失效，并显式标记旧回执，绝不会让过时的检查冒充当前证据。

## 核心能力 {#core-capabilities}

| 工作区面板 | 检查与执行内容 | 参考链接 |
| --- | --- | --- |
| **资源管理器、搜索与 Git** | 支持文件增删改的延迟加载目录树、路径过滤（`Cmd/Ctrl+P`）、可停靠的工作区搜索（`Cmd/Ctrl+Shift+F`，支持正则/全词/区分大小写/路径过滤）、Git 徽标（`M`、`A`、`D`、`R`、`??`）、差异审查、暂存、取消暂存与提交 | [浏览项目](/zh/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **共享 LSP 编辑器** | 由 `verum lsp` 驱动的多标签页编辑器，配备高/低优先级快慢队列、语义高亮（`&checked`/`&unsafe`/`deprecated`/`async`）、代码折叠、内嵌提示、签名帮助、调用/类型层次结构、符号与引用、快速修复（`Cmd/Ctrl+.`）以及原子多文件重命名（`F2`） | [语言分析](/zh/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **检查点与实时推送** | 工作区检查点（`.verum-studio/checkpoints/`），支持差异预览、多标签页恢复与自动应用前快照，以及经身份认证的 SSE（`GET /events`）实时更新 | [检查点与工作区搜索](/zh/docs/tooling/studio#checkpoints-and-workspace-search) |
| **项目 Lint 与原生测试** | 支持短语搜索、严重级别筛选和单步可撤销编辑预览的工作区级 Linter，外加集成的原生测试运行器 | [审查项目 Lint](/zh/docs/tooling/studio#review-project-lint) |
| **Proof Infoview 与 CBGR 热图** | 交互式 Proof Infoview（`Alt+Shift+P`），提供求解器无关策略建议、内联策略 REPL 与公理/依赖警告，以及支持一键安全提升（`&T → &checked T`，`Alt+Shift+C`）的 CBGR 引用热图（`Alt+Shift+E`） | [Proof Infoview 与 CBGR 热图](/zh/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **交互式 VBC 调试器** | Tier-0 调试器，支持行号槽断点（`F9`）、单步控制（`F5`/`F10`/`F11`/`Shift+F11`）、实时调用栈、带 CBGR 引用胶囊的变量与寄存器视图、表达式求值器、捕获控制台以及 CBGR 遥测 | [交互式 VBC 调试器](/zh/docs/tooling/studio#interactive-vbc-debugger) |
| **源码绑定证明回放** | 对逻辑定理（`verum-source-pi-id/1`）和有限函数契约运行 `verum-source-replay`，展示义务范围与检查器包 | [检查证明证据](/zh/docs/tooling/studio#inspect-proof-evidence) |
| **结构与 ATS-V** | 包含 `using` 上下文、`requires`/`ensures` 子句、`@arch_module` 内核解释与默认值、同步验证门控以及机器可读文档证据包的 AST 声明树 | [项目结构](/zh/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **执行与运行时诊断** | 通过 CLI 运行脚本与模块，支持可配置的挂钟时间预算、权限模式、`verum.runtime-report/2` 方法分派/CBGR/任务快照以及持久化的 `.verum-studio/runs/` 回执 | [运行时诊断](/zh/docs/tooling/studio#inspect-runtime-diagnostics) |
| **受审智能体协作者** | 连接 Codex 或 Antigravity（`agy acp`）提供方，区分 Author/Reviewer 角色，支持同步提案验证、分派前的显式计划检查、邮箱交接以及经过验证的操作顺序追踪 | [与智能体协作](/zh/docs/tooling/studio#work-with-an-agent) |
| **本地与远程节点托管** | 默认安全的 `127.0.0.1` 回环绑定（支持 SSH 端口转发）、直接局域网 / Tailscale / WireGuard 绑定（`--host`、`--port`）、HTTPS 反向代理来源锁定（`--public-origin`）以及强制恒定时间 Bearer 令牌认证（`--token`） | [本地与远程节点托管](/zh/docs/tooling/studio#local-and-remote-node-hosting) |
| **键盘优先与双主题** | 命令面板（`Cmd/Ctrl+Shift+P`）、可重映射快捷键注册表（`F1`）、字号与连字控制、System / Light / Dark 主题，以及在不丢弃草稿的情况下实时切换英语/俄语界面 | [键盘命令](/zh/docs/tooling/studio#keyboard-commands) |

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

在浏览器中打开输出的 URL。默认情况下，Studio 绑定至 `127.0.0.1`，并生成全新的 256 位 CSPRNG 会话凭据，在每次 `/api` 与 `/events` 请求时执行校验。包含 Studio 的 CLI 构建版本还提供 `verum studio [WORKSPACE]`（别名 `verum playground`）命令。

`verum studio` 与独立的 `verum-studio` 均支持通过 `--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`）以及 `--token`（`VERUM_STUDIO_TOKEN`，不少于 24 个字符）在远程开发、构建或 GPU 节点上托管：

```bash
# 在远程节点上置于 HTTPS 反向代理之后
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

有关 SSH 端口转发、WireGuard / Tailscale 直接绑定以及反向代理配置，请参阅[本地与远程节点托管](/zh/docs/tooling/studio#local-and-remote-node-hosting)。

:::note{title="安全与执行边界"}
Verum Studio 默认绑定至 `127.0.0.1` 并启用严格的 DNS 重绑定防护，同时要求对每个 `/api` 和 `/events` 请求执行恒定时间 Bearer 令牌认证并拒绝跨站 CSRF 请求。在远程节点上托管时，请务必通过 HTTPS 反向代理、WireGuard、Tailscale 或 SSH 隧道终结 TLS 加密。提交的 Verum 程序会以宿主操作系统账户的权限执行；挂钟时间预算与流输出预算属于资源限制，而非操作系统级沙箱。请仅打开并执行您信任的代码。
:::

## 浅色与深色主题一致性 {#light-and-dark-theme-parity}

Verum Studio 中的每个面板——资源管理器、CodeMirror 编辑器、诊断面板、证明证据、结构视图、差异审查、命令面板以及设置——均基于同一套支持 **System**、**Light** 与 **Dark** 模式的语义化 CSS Token 表构建。使用上方实时截图画廊中的 **Compare both** 按钮即可并排对比浅色与深色模式的一致性，或点击任意截图全屏查看。

## 延伸阅读 {#continue-reading}

- [Verum Studio 完整参考手册](/zh/docs/tooling/studio) — 快捷键、证明回放契约、运行时诊断、智能体角色以及标准库构建对比
- [原生证明回放（`verum-native/1`）](/zh/docs/tooling/native-proof-replay) — 证明工作进程使用的精确双重替换 + NbE 内核规则
- [语言服务器协议（`verum lsp`）](/zh/docs/tooling/lsp) — 共享编译器分析服务
- [CLI 与工具链](/zh/docs/tooling/cli) — 命令行构建、检查、验证与分层一致性工作流
