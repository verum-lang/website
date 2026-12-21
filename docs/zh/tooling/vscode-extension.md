---
sidebar_position: 7
title: VS Code 扩展
description: "Visual Studio Code 的 Verum 语言支持——语法高亮、LSP、内联提示、调试器与性能剖析仪表盘。"
locale: "zh"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/zh/docs/tooling/vscode-extension"
---

# VS Code 扩展 {#vs-code-extension}

**Verum for VS Code** 扩展是 Verum 的主要 IDE 集成。它是围绕 `verum lsp` 和 `verum dap` 构建的轻量级 VS Code 封装——所有繁重工作（词法/语法解析、类型检查、精化验证、CBGR（基于能力与代际的引用）分析、基于 SMT 的验证）均在 `verum` 二进制文件中完成。该扩展提供编辑器界面层能力：语法高亮、代码片段、命令、内联提示、代码操作、性能剖析仪表盘以及调试集成。

## 安装 {#install}

### 从扩展市场安装 {#from-the-marketplace}

从 Marketplace 安装 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，或在终端中运行以下命令。此扩展需要 VS Code 1.150 或更高版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

### 从 `.vsix` 文件安装 {#from-a-vsix-file}

在“扩展”视图中打开 **…** 菜单，选择“从 VSIX 安装…”，然后打开已下载的 `verum-vscode-<version>.vsix` 文件。

该扩展要求 `$PATH` 中存在 `verum` 二进制文件（或将 `verum.lsp.serverPath` 设为绝对路径）。请按[安装指南](/zh/docs/getting-started/installation)安装工具链。

## 内置功能 {#what-ships-inside}

| 组件 | 功能说明 | 实现依托 |
|-----------|--------------|-----------|
| **TextMate 语法** | 针对 [EBNF 规范](../reference/grammar-ebnf.md)完整覆盖语法的离线语法高亮——关键字、精化谓词、原始多行字符串、标签字面量、`@attribute(args)`。 | `syntaxes/verum.tmLanguage.json` |
| **语义高亮** | 在 TextMate 之上由 LSP 驱动的增强高亮：精化类型与常规类型、CBGR 引用层级、证明标识符、上下文提供者 / 消费者。 | `verum lsp` → `textDocument/semanticTokens` |
| **代码片段** | 基于前缀触发的模板脚手架：`type is`、`is protocol { }`、`implement for`、`mount`、`fn-verify-formal`、`nursery`、`select`、精化形式、标签字面量、证明块。 | `snippets/verum.json` |
| **诊断信息** | 针对打开缓冲区的版本化编译器诊断；显式光标处精化结果拥有独立的证明状态。 | `verum lsp` → `textDocument/publishDiagnostics` |
| **代码操作** | 将 `&T` 提升为 `&checked T`、插入运行时检查回退、弱化精化约束、转换为 Sigma 类型。 | `textDocument/codeAction` |
| **内联提示** | 推断出的精化类型、推断出的泛型参数、CBGR 层级提示。 | `textDocument/inlayHint` |
| **性能剖析仪表盘** | 展示验证 / CBGR / 编译指标及热点跳转导航的 Webview。 | `verum/getProfile` 自定义请求 |
| **调试适配器** | 通过基于 stdio 协议的 `verum dap` 实现启动 / 单步 / 断点调试。 | `verum dap --transport stdio` |
| **任务提供器** | 将 `build` / `run` / `test` / `check` 接入 `verum`，并配合 `$verum` 问题匹配器。 | VS Code 任务 API |
| **终端链接** | 任意终端中的 `file.vr:42:10` 均可点击跳转。 | VS Code 终端链接 API |

## 激活条件 {#activation}

满足以下任一条件时扩展即会激活：

- 打开 `.vr` 文件（`onLanguage:verum`）。
- 打开包含 `verum.toml` 或任意 `.vr` 文件的工作区。
- 启动 `type: verum` 类型的调试会话。

激活时，扩展会启动以下进程：

```
${verum.lsp.serverPath} lsp --transport stdio
```

并在窗口生命周期内保持客户端存活。你打开的第一个 `.vr` 文件将作为单个模块进行分析。后续编辑会触发版本化分析；跨文件导入的类型和全项目契约检查则需要执行项目级检查。

## 探索架构 {#explore-architecture}

打开 **Verum: Show Architecture** 可检查当前活动文件的声明、显式上下文需求、导入项及诊断信息。该树形视图使用与 [Studio](./studio.md) 相同的 `verum/documentSnapshot` 响应，扩展内部不包含第二套解析器。选中某一项即可导航到其源码范围。

快照必须与当前打开缓冲区的 URI、版本号和源码哈希相匹配。编辑、关闭或切换文档会清除过时条目；迟到的响应无法恢复它们。这是“架构即类型（Architecture as Type）”的源码级视图，并非运行时行为的证明或完整的跨模块分析。请同步更新 `verum` 二进制文件与扩展以提供此协议支持。

光标精化操作是显式触发的，且要求源码已保存。结果和建议的编辑在展示或应用前都会对照文档修订版本进行校验。四种验证结果分别为 **valid**（有效）、**invalid**（无效）、**unknown**（未知）和 **not applicable**（不适用）；空诊断列表绝不会被标注为“已验证”。确切边界请参见[验证结果](./lsp.md#analysis-revisions-and-verification-outcomes)。

## 命令 {#commands}

所有命令均位于 **`Verum`** 分类下（Ctrl/Cmd-Shift-P）：

| 命令 | 默认快捷键 | 效果 |
|---------|-----------------|--------|
| `Verum: Run Current File` | `Cmd+Shift+R` | 在编辑器终端中运行 `verum run <file>`。 |
| `Verum: Run Test` | — | 在光标处运行 `verum test <file> --filter <fn>`。 |
| `Verum: Verify Function Contracts` | — | 语言服务器未开放函数级契约验证；请使用编译器证明工作流。 |
| `Verum: Show Escape Analysis` | — | 显示光标处 `&` 符号的 CBGR 逃逸分析报告。该命令重新分发至 `editor.action.showHover`；悬停气泡中已包含结构化 Markdown（层级、可变性、逃逸判定、可提升性），由 LSP 代码操作“View escape analysis details”触发。 |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | 请求服务器附带证明注释将 `&T` 升级为 `&checked T`。 |
| `Verum: Add Runtime Check (Result<T, E>)` | — | 当逃逸分析失败时，包装一层运行时回退检查。 |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | 请求服务器为光标处的符号提供精化类型建议。 |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | 对光标处的精化约束执行一次性 SMT 验证。 |
| `Verum: Profile Current File` | — | 运行性能剖析；结果将填充至仪表盘。 |
| `Verum: Open Profile Dashboard` | — | 聚焦至资源管理器面板中的 Webview。 |
| `Verum: Restart Language Server` | — | 终止并重新启动 `verum lsp`。 |
| `Verum: Show Language Server Status` | — | 显示当前状态及崩溃计数。 |
| `Verum: Format Document` | `Cmd+Shift+F` | 委托给 LSP 格式化器执行格式化。 |

支撑语言检查的 `verum/*` JSON-RPC 方法与 Studio 共用；服务器通过 `LspService.build(...).custom_method(...)` 对其进行路由。SMT 层被隔离在专用的 `verum-smt-worker` 操作系统线程之后，以确保处理器 Future 满足 `Send`——完整调用路径参见 [LSP → 自定义 `verum/*` JSON-RPC 方法架构](/zh/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)。

## 配置 {#configuration}

扩展读取 `verum.*` 下的配置项。其默认值与 [CLI](/zh/docs/tooling/cli) 和 [LSP](/zh/docs/tooling/lsp) 中的推荐值保持一致。

### LSP {#lsp}

| 配置项 | 默认值 | 含义 |
|---------|---------|---------|
| `verum.lsp.enable` | `true` | 总开关。 |
| `verum.lsp.serverPath` | `"verum"` | `verum` 二进制文件路径。 |
| `verum.lsp.validationMode` | `"quick"` | `quick`（100 ms 截止时间）/ `thorough`（1 s）/ `complete`（按配置超时）。 |
| `verum.lsp.enableRefinementValidation` | `true` | 启用显式光标精化验证；标准编译器诊断保持独立。 |
| `verum.lsp.showCounterexamples` | `true` | 为精化错误附加具体反例见证值。 |
| `verum.lsp.showInlayHints` | `true` | 内联显示推断出的类型与 CBGR 层级。 |
| `verum.lsp.diagnosticDelay` | `200` ms | 编辑后刷新架构视图的防抖延迟。 |
| `verum.lsp.verificationEngine` | `"auto"` | 求解器无关的验证模式（`auto` / `fast` / `balanced` / `thorough` / `disabled`）。底层验证引擎属于编译器内部实现。 |
| `verum.lsp.verificationTimeout` | `50` ms | 实时光标验证的单个验证义务超时时间（构建期超时独立配置；参见 `verum.toml [verify] solver_timeout_ms`）。 |
| `verum.lsp.cacheValidationResults` | `true` | 按源码内容、位置、模式和配置缓存光标验证结果。 |
| `verum.lsp.cacheTtlSeconds` | `300` | 缓存条目生存时间（TTL）。服务器在收到 `workspace/didChangeConfiguration` 时热切换容量与 TTL——无需重启。 |
| `verum.lsp.cacheMaxEntries` | `1000` | 缓存容量。缩容时按最旧条目淘汰。 |
| `verum.lsp.maxCounterexampleTraces` | `5` | 附加到反例上的最大执行轨迹步数。 |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` 会将 LSP 通信报文转储到输出通道。 |

### CBGR {#cbgr}

| 配置项 | 默认值 | 含义 |
|---------|---------|---------|
| `verum.cbgr.enableProfiling` | `false` | 启用 CBGR 每次解引用的性能剖析（目标每次检查 `< 15 ns`）。 |
| `verum.cbgr.showOptimizationHints` | `false` | 可选开启的每个 `&` 引用内联提示——紧凑徽章（可提升为 `0ns`，CBGR Tier 0 为 `~1.5ns`，`&checked` / `&unsafe` 不显示）。类型位置（`fn f(p: &T)`）会跳过。默认关闭；悬停气泡已按需显示这些信息。 |

### 验证 {#verification}

| 配置项 | 默认值 | 含义 |
|---------|---------|---------|
| `verum.verification.showCostWarnings` | `true` | 当单个验证义务超过慢速阈值时发出警告。 |
| `verum.verification.slowThresholdMs` | `5000` | 慢速验证阈值。 |

### Lint 与格式化集成 {#lint-and-formatting-integration}

| 配置项 | 默认值 | 含义 |
|---------|---------|---------|
| `verum.lint.enabled` | `true` | 在为已保存缓冲区发布诊断时运行 `verum lint`。 |
| `verum.lint.profile` | `null` | 转发给 `verum lint` 的可选 `--profile NAME`。 |
| `verum.lint.binary` | `null` | 用于 Lint 检查的 `verum` 二进制文件路径（`null` 表示从 `PATH` 解析）。 |
| `verum.fmt.enabled` | `true` | 将 `verum fmt` 作为 `textDocument/formatting` 的权威格式化器（`false` 时回退到 LSP 内置格式化器）。 |
| `verum.fmt.binary` | `null` | 用于格式化的 `verum` 二进制文件路径（`null` 表示从 `PATH` 解析）。 |

### 代码透镜 / 格式化 / 调试 {#code-lens-formatting-debug}

| 配置项 | 默认值 | 含义 |
|---------|---------|---------|
| `verum.codeLens.enable` | `true` | 所有代码透镜的总开关。 |
| `verum.codeLens.showRunButton` | `true` | 在 `fn main` 上方显示 “▶ Run”。 |
| `verum.codeLens.showTestButton` | `true` | 在 `@test fn` 上方显示 “▶ Test”。 |
| `verum.codeLens.showReferences` | `true` | 在每个顶层符号上方显示引用计数。 |
| `verum.formatting.enable` | `true` | 保存时格式化。 |
| `verum.semanticHighlighting.enable` | `true` | 在 TextMate 之上启用 LSP 语义词元。 |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter`（VBC（Verum 字节码），完整单步与断点支持）或 `aot`（LLVM，断点能力受限）。 |
| `verum.debug.dapServerPath` | `""` | 覆盖 DAP 服务器路径；留空时回退到 `verum.lsp.serverPath`。 |

配置变更会通过 `workspace/didChangeConfiguration` 实时下发——任何设置均无需重启。

## 语法高亮模型 {#syntax-highlighting-model}

高亮语法由**文法驱动**：[EBNF 规范](../reference/grammar-ebnf.md)中的每一个关键字、字面量形式和属性形态都有对应的 TextMate 模式。核心要点如下：

- **关键字**。所有四个层级——保留字（`let` / `fn` / `is`）、主关键字（`type` / `where` / `using`）、控制流、异步与证明关键字——均被详尽匹配。Rust 风格的 `struct` / `enum` / `trait` / `impl` / `ref` / `move` / `drop` **不是** Verum 语法，因此不会高亮。
- **字符串**。三引号 `"""..."""`（始终为原始且支持多行）、字节串 `b"..."`、插值字符串 `f"..."` / `f"""..."""`（内部支持 `{expr:format}` 格式说明符作用域）、字符字面量 `'x'`。
- **标签字面量**。`sql#"""..."""` 及其约 40 种格式标签（`json`、`json5`、`yaml`、`toml`、`xml`、`html`、`csv`、`rx`、`url`、`d`、`dur`、`ip`、`b64`、`hex`、`sh`、`css`、`lua`、`asm` 等），在适用的标签内提供对应语言的内嵌作用域，并支持 `${expr}` 插值。
- **精化谓词**。类型引用之后的 `{ self > 0 && self <= 100 }` 形态会被启发式识别，并划入 `meta.refinement.verum` 作用域，其中 `self` 会作为语言变量高亮。
- **属性**。`@derive(A, B)` 会高亮每个派生项；`@verify(formal)` 会依据文法中的 13 种策略进行校验；`@name(args)` 会获得通用的参数/值作用域。
- **无 `#[...]`**。Verum 仅使用 `@`；不存在 Rust 风格的井号属性。
- **无 `name!` 宏**。Verum 没有感叹号宏语法——编译期构造一律使用 `@`（`@derive`、`@const`、`@cfg`、`@sql_query`、用户自定义的 `@my_macro`）。

## 代码片段速查表 {#snippets-cheatsheet}

最常用的前缀如下：

| 前缀 | 展开内容 |
|--------|-----------|
| `fn` | 函数定义 |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | 带类型化错误边界的函数 |
| `fn-using` | 带 `using [Context]` 子句的函数 |
| `type` | 类型别名 |
| `type-refined` | 精化类型（`Int { self > 0 }`） |
| `type-record` / `type-variant` | 记录类型 / 和类型 |
| `type-newtype` | 不透明包装类型（`type X is (Int);`） |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` 形式 |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | 模块导入 |
| `match-maybe` / `match-result` | 针对 `Maybe<T>` / `Result<T, E>` 的模式匹配 |
| `try` / `try-finally` / `try-full` | 错误处理块 |
| `defer` / `errdefer` | 作用域清理 |
| `async-fn` / `spawn` / `nursery` / `select` | 异步 / 结构化并发 |
| `ref-checked` / `ref-unsafe` | CBGR 层级符号 |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | 证明构造 |
| `sql` / `rx` / `json` / `html` / `url` / `date` | 标签字面量脚手架 |
| `fstring` / `fstring-multi` / `raw-string` | 字符串字面量形态 |

## 调试 {#debugging}

扩展内置了名为 `verum` 的 VS Code 调试配置类型。在任意 `.vr` 文件中按 F5 即可启动默认配置：

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` 通过 VBC 解释器运行程序，提供完整的 DAP 支持（单步步入、单步跳过、断点、变量查看）。`tier: "aot"` 执行原生链接，仅提供受限的断点集。初始配置面板提供三个模板：*Debug Current File*（调试当前文件）、*Debug with Arguments*（带参数调试）、*Debug (Stop on Entry)*（调试并在入口处暂停）。

## 任务 {#tasks}

扩展注册了 `verum` 任务类型。在 `.vscode/tasks.json` 中配置如下：

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

`$verum` 问题匹配器会解析 `error[V####]: …` / `--> file.vr:L:C` 输出，并将其作为诊断信息呈现于“问题（Problems）”面板。

## 故障排查 {#troubleshooting}

### 状态栏显示 `Verum: Error` {#status-bar-shows-verum-error}

LSP 服务器未能启动。请查看 *Verum Language Server* 输出通道以获取实际的 stderr 日志。最可能的原因包括：

- `$PATH` 中没有 `verum` —— 请修正 `verum.lsp.serverPath`。
- `verum` 版本过旧，不支持你文件中的语法 —— 请从 [GitHub Releases](https://github.com/verum-lang/verum/releases) 重新下载二进制文件并替换 `/usr/local/bin/verum`。
- 企业 VPN 重写证书 —— 与此无关；LSP 使用 stdio 通信。

### 将 `verum.lsp.verificationEngine` 设为 `fast` 或 `disabled` 会跳过复杂精化 {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

这是预期行为——`fast` 会采用较小的验证预算以保证交互响应延迟，而 `disabled` 会关闭光标精化查询（返回 `unknown`）。日常精化检查建议使用 `auto` 或 `balanced`，在主动证明较难的验证义务时可使用 `thorough`。参见[验证 / SMT 路由](/zh/docs/verification/smt-routing)。

### 输入时 `@verify(formal)` 验证义务超时 {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` 默认为 `quick`（≤ 100 ms 预算）。对于正在积极编写证明的热点文件，可将其调高至 `thorough`——它会放宽至 1 s 上限，并使用不同策略重试。若需完整求解器预算，请在构建期通过 `verum check` 进行验证，而非在输入时实时验证。

### “Cannot promote: escape analysis could not prove safety” {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` 会请求编译器将 CBGR 引用升级为零成本层级。如果逃逸分析无法证明该引用仅局限于栈上，则会拒绝提升。请改用 `Verum: Add Runtime Check (Result<T, E>)`，它会将解引用包装为可失败的结果。

## 另请参阅 {#see-also}

- **[LSP](/zh/docs/tooling/lsp)** —— 扩展在底层呈现的协议级功能集。
- **[CLI](/zh/docs/tooling/cli)** —— 任务 / 运行 / 测试 / 调试操作所调用的命令。
- **[安装指南](/zh/docs/getting-started/installation)** —— 安装扩展所驱动的 `verum` 二进制文件。
- **[Studio](/zh/docs/tooling/studio)** —— 共用同一套语言服务的图形化工作区。
