---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — 诊断、补全、悬停、精化反例、CBGR 提示。
locale: "zh"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/zh/docs/tooling/lsp"
---

# 语言服务器 {#language-server}

`verum lsp` 默认通过 stdin/stdout 运行 **Language Server Protocol 3.17** 服务器，同时支持 `--transport socket --port <PORT>`（监听 `127.0.0.1` 上的 TCP）与 `--transport pipe`（Unix 域套接字 `/tmp/verum-lsp.sock` 或 Windows 命名管道 `\\.\pipe\verum-lsp`）。所有主流编辑器均可连接。该服务器与 [Studio](/zh/docs/tooling/studio) 及 REPL 共用同一套索引基础设施。

## 快速开始 {#quick-start}

在任意启用了 LSP 的编辑器中打开这个自包含文件，即可查看精化悬停签名、CBGR 借用层级以及来自 `verum lsp` 的实时诊断信息：

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## 60 秒验证你的 LSP 配置 {#verify-lsp-in-60-seconds}

1. **确认服务器二进制可正常启动：** 运行 `verum lsp --help`，并验证编辑器指向 `PATH` 中同一个 `verum` 可执行文件（可使用 `verum doctor` 检查标准库元数据是否可用）。
2. **检查传输模式：** 大多数编辑器通过 stdio 启动 `verum lsp`；如需远程调试或手动检查，可传入 `--transport socket --port 9257` 或 `--transport pipe`。
3. **检查实时分析范围：** 将光标悬停在预导入符号（`List`、`Maybe`）或 `mount core.*` 导入上。若独立宿主报出缺少标准库元数据的诊断，请验证发布版二进制中内嵌的 `.core_metadata` 产物是否完整。
4. **匹配脚本模式与模块模式：** 不带 `#!` 或 `// /// script` frontmatter 的文件默认使用模块语法；打开顶层临时脚本时，请使用 `languageId: "verum-script"` 或添加脚本头。
5. **确认全项目级检查：** LSP 仅检查已打开缓冲区及被引用的依赖声明，以提供低延迟反馈；如需全项目构建与契约验收，请从 CLI 运行 `verum check` 或 `verum verify`。

## 功能特性 {#features}

### 诊断 {#diagnostics}

打开的文档会基于捕获的项目源码代际（generation）进行解析和类型检查。该服务与编译器共用模块候选解析、导出可见性、导入解析以及声明准备机制。因此，项目类型、函数、别名和重导出（re-export）均从同一份源码注册表向诊断、导入名称补全、悬停信息以及定义跳转提供数据。

以 `#!` 开头（兼容 UTF-8 BOM）或带有内联 `// /// script` frontmatter 代码块的源文件会作为脚本进行分析。其顶层语句使用编译器的脚本作用域，且诊断保留原始源码位置。当 `// /// script` ... `// ///` frontmatter 代码块声明了本地 `path` 依赖——无论是表数组形式（`dependencies = [{ name = "helper", path = "./helper" }]`）还是表形式（`[dependencies]` / `helper = { path = "./helper" }`）——语言服务器都会自动提取并解析这些本地模块，用于诊断、悬停提示、补全与跳转到定义，无需 `verum.toml`。不带脚本头的文件默认使用模块语法。客户端可以显式地以 `languageId: "verum-script"` 打开条目以允许顶层语句，或使用 `"verum"` 以保留源声明。该模式归属于对应文档，参与项目修订版计算，并在增量编辑中保持不变。它不会授权在被导入文件中使用脚本语法。如需切换模式，请关闭文档并用对应的语言 ID 重新打开。Studio 在其执行选项中公开了这一共享策略。

`Verum.toml` 或 `verum.toml` 清单提供 cog 名称和本地路径依赖，并在存在 `src/` 目录时选择其作为源码根目录。若无清单文件，则将工作区目录作为源码根目录。打开的缓冲区会覆盖捕获的磁盘内容。有效依赖内容发生变化时，会重新检查已打开的使用方（consumer），包括文档版本号尚未改变的使用方。打开或关闭未修改的已保存源文件会复用其他文档的分析结果。关闭源码布局中经过编辑的依赖会恢复其磁盘内容，并在内容不同时使使用方失效。关闭从未保存的文件会从当前代际中移除其声明。复用机制基于检查器实际读取的模块数据，包括失败的查找与别名。无关编辑可以保留已完成的检查结果，同时推进其项目代际回执。重导出、被观测声明的变更以及新近可解析的导入会使该复用失效；目录扫描会保守地依赖于完整目录。文件监视器通知与分析请求同样会检测发生变更的磁盘源码和清单。

位于项目内但不在其配置源码根目录中的已打开条目同样参与分析。它们相对于项目的模块归属与精确缓冲区字节会进入同一源码代际；服务无需先保存它们或搜索额外目录。这些条目在打开期间持续参与分析。导入、类型与导航使用与常规项目源码相同的注册表。若两个源文件声称属于同一模块，则会因歧义而被拒绝；任一文件都不会覆盖另一个。显式脚本模式不会绕过此规则，也不允许某条目替换已安装的库模块。配置项目命名空间时，模块归属权同样会得到保留。具有相同后缀的本地模块与依赖模块保持各自独立的身份；存在歧义的相对请求必须进行限定，而不能按注册顺序随意选取其一。

每次发布的诊断集合都包含其文档版本号；快照请求还会返回一个项目代际哈希，该哈希由有效源码、项目配置与库身份共同派生。文档版本号与重新打开的实例化标识（reopen incarnation）作为独立的发布守卫保持分离。过时的诊断代际无法替换当前结果。`verum/getProfile` 会在 `compilationMetrics.projectChecks` 中报告已完成的项目检查次数，从而使未变更文档的复用变得可观测。位置使用 LSP UTF-16 列坐标，包括非 BMP 字符与 CRLF 行尾。若无工作区根目录，分析将保持在模块本地范围内。

发行版 CLI 会向该服务提供其内置的标准库类型元数据。库导入使用编译器的模块导出投影与类型检查器，涵盖声明归属、公共可见性、常量与静态值。快照包含 `library_metadata.sha256`；该产物身份也参与项目代际哈希的计算。没有源码文本的库符号会提供类型信息，而不会凭空构造导航位置。

独立宿主可以提供匹配的发行版 `.core_metadata` 产物。若未提供，则 `analysis_scope` 会报告仅含内置符号的分析范围。通过注册表安装的二进制 cog 不会被编辑器服务加载。仅基于源码的覆盖协议（blanket protocol）注入仍属于编译器的职责。空的诊断列表仅覆盖已打开的模块体和可用的依赖声明，而不覆盖所有依赖体或整个项目的契约。请使用 CLI 项目检查器进行构建验收。可选的磁盘 lint 仅在已保存源码与缓冲区一致时运行；光标处精化验证则是一个独立请求。

诊断范围归属于产生它们的文件和源码修订版。在导入依赖时发现的错误会发布到该依赖上，包括已关闭的文件；诊断拉取响应会将其作为相关文档报告一并返回。文档快照会在 `dependency_diagnostics` 中单独暴露这些错误（附带源 URI 和 SHA-256），与当前缓冲区的诊断区分开。Unicode 列采用 LSP UTF-16 坐标。

`verum/documentSnapshot` 与 `verum/projectSnapshot` 请求会向 Studio、VS Code 的架构视图以及经过审查的代理工具公开这些相同的声明、已解析绑定、源码哈希、项目修订版和捕获问题。源码捕获受限于最多 4,096 个文件、单文件 512 KiB 以及总计 64 MiB；超出任意限制时会报告分析不可用，而不会保留旧代际的结果。可通过启动时的 `initializationOptions.libraryRoots` 映射（从 cog 名称映射到绝对源码根目录）显式提供源码库目录。自定义构建特性选择、文件相对挂载以及二进制归档加载仍属于编译器构建职责。

### 无损 IDE 语法树 {#lossless-ide-syntax-tree}

已打开的文档会经由无损增量语法树管线（`LosslessParser` / 搭配 `AstSink` 的 `EventBasedParser`）进行解析，在保留可逐字往返（round-trip）的源文本的同时，构建供诊断、导航和重构使用的语义 AST。

所有表层写法的协议声明——`protocol`、`context protocol`、`context type ... is protocol`、`type ... is protocol` 以及 `unsafe type ... is protocol`——都直接委派给规范的编译器文法，而非独立的精简解析器。无损具体语法树与降级后的规范 `TypeDecl` 协议载体均完整保留精确的 `FileId` 标识、字节精确的源码跨度（span）、连续的前置外部属性（如 `@cfg` 与 `@deprecated`）、可见性修饰符（包括受限可见性 `public(in ...)`）、泛型参数、`extends` 约束、`where` 与 `where meta` 子句、关联类型与关联常量，以及上下文方法签名。当语法恢复在格式错误的协议声明内部运行时，每一条恢复出的解析器诊断都会在其精确的出错词元跨度处发出。

### 代码导航 {#code-navigation}

- **跳转到定义 / 声明 / 类型定义 / 实现。**
- **查找引用** —— 包括协议方法派发。对于通过 `mount` 引入的函数，服务器会跨已打开文件追踪该声明，包括通过导入别名进行的调用。同名的局部绑定属于不同的声明。
- **文档符号** —— 顶层项的可折叠树状结构。
- **工作区符号** —— 跨 cog 的模糊搜索。
- **文档高亮与链接** —— 同符号高亮以及可点击的 `mount` 链接。
- **选择范围与折叠范围** —— 语法感知的扩大/缩小选择与代码折叠。
- **调用层次结构** —— 谁调用了该函数，以及它调用了谁。
- **类型层次结构** —— 谁实现了该协议，谁扩展了该协议。
- **代码透镜与内联调试值** —— 可运行入口点与调试器值检查。

### 编辑辅助 {#editing}

- **自动补全** —— 上下文感知、`.` 后的协议方法、`match` 中的模式补全、`mount` 后的模块项补全。具有有限允许值集合的属性参数会发出 LSP 选择片段：输入 `@inline(` 会内联提供 `always | never | hint | release`；`@repr(` 提供 `C | packed | transparent | cache_optimal`；`@optimize(` 提供 `none | size | speed | balanced`；`@device(` 提供 `cpu | gpu`。
- **签名帮助** —— 输入函数调用时实时提供参数提示。
- **悬停提示** —— 完整类型、精化、契约、属性、文档注释以及计算出的**有效**属性（例如“已提升为 `&checked`”）。
- **内嵌提示（Inlay hints）**：
  - `let` 绑定的推导类型。
  - CBGR（基于能力与代际的引用）层级（提升后显示 `&T` → `&checked T`）。
  - 能力位（`Database with [Read]`）。
  - `using [...]` 上下文子句（当隐式存在时）。
  - 精化谓词（当被推导得出时）。
- **重命名** —— 具备符号感知能力，遵循可见性规则。对于通过 `mount` 引入的函数，请在重命名声明前先打开导入它的文件。如果项目图谱识别出存在已关闭的导入方，服务器会拒绝该重命名以避免产生不完整的编辑。它同样会拒绝存在歧义的编辑以及会覆盖局部导入别名的修改。
- **代码操作（Code actions）**：
  - 自动导入。
  - 派生缺失的协议方法。
  - 添加 `@verify(...)` 注解。
  - 拆分 / 合并 `match` 分支。
  - 在证明成功处提升为 `&checked`。
  - 将 `if let` 转换为 `match`。
  - 内联展开宏。
  - “提取函数”，并自动传播 `using [...]`。

### 格式化 {#formatting}

- 通过 `verum fmt` 实现**整文件、选区与键入时格式化**（在输入 `}`、`;`、`\n` 以及用于 `|>` 管道的 `>` 时触发；当 `fmt.enabled` 为 `false` 时回退到 LSP 内置格式化器）。
- 可通过 `verum.toml` 或 `.verum.toml` 中的 `[fmt]`（或 `[format]`）配置：

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### 重构 {#refactoring}

- **提取函数 / 变量。**
- **内联函数 / 变量。**
- **转换精化形式** —— 内联 ↔ 类型级 ↔ 裸 `requires` 子句。
- **提升 / 下沉** —— 在代码块结构中向上或向下移动绑定。
- **去糖** —— `if let Some(x) = … else { return }` ↔ `let Some(x) = … else { return };` ↔ `let x = …?;`。

### 语义高亮 {#semantic-tokens}

基于静态分析的细粒度语法高亮：

- 区分**未使用** / 被修改 / 已移动的变量。
- 为**携带能力的引用**着以不同颜色。
- 指示**已验证**与未验证的代码路径。
- 为**纯**函数与**使用上下文或带有副作用**的函数使用不同色调。

## 配置 {#configuration}

服务器会响应客户端通过 `initializationOptions`（启动时）**以及** `workspace/didChangeConfiguration`（实时生效，无需重启）发送的每一个配置项。通过 `workspace/didChangeConfiguration` 推送的嵌套 `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }` 对象会被展平到下方列出的同一组 `LspConfig` 键上。

### `initializationOptions` 键 {#initializationoptions-keys}

| 键 | 类型 | 默认值 | 用途 |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | 精化诊断总开关。 |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | 单次调用超时上限：100 ms、1 s 或配置的 `verificationTimeout`。 |
| `showCounterexamples` | bool | `true` | 在诊断中包含具体反例。 |
| `maxCounterexampleTraces` | int | `5` | 反例中执行轨迹步数的上限。 |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | 光标精化验证所采用的求解器无关验证策略（`"disabled"` 会禁用工作线程查询并返回 `unknown`）。 |
| `verificationTimeout` | int (ms) | `50` | 实时光标验证的单次查询超时时间（也接受别名 `smtTimeout`）。 |
| `cacheValidationResults` | bool | `true` | 缓存验证查询结果，使未变更的精化无需重新运行。 |
| `cacheTtlSeconds` | int | `300` | 缓存条目生存时间（TTL）。 |
| `cacheMaxEntries` | int | `1000` | 缓存容量。缩容时会淘汰最旧的条目。 |
| `cbgrEnableProfiling` | bool | `false` | 开启 CBGR 运行时性能分析插桩。 |
| `cbgrShowOptimizationHints` | bool | `false` | 可选开启的 CBGR 内嵌提示（`0ns` / `~1.5ns` 徽章）。 |
| `verificationShowCostWarnings` | bool | `true` | 当函数验证耗时过长时发布诊断警告。 |
| `verificationSlowThresholdMs` | int | `5000` | 函数被判定为“慢”的耗时阈值。 |
| `lint.enabled` | bool | `true` | 在发布诊断时对已保存的文档运行 `verum lint`（扁平别名：`lintEnabled`）。 |
| `lint.profile` | string \| null | `null` | 转发给 `verum lint` 的可选 `--profile NAME`（扁平别名：`lintProfile`）。 |
| `lint.binary` | string \| null | `null` | 用于 Lint 检查的 `verum` 二进制文件显式路径（`null` 表示使用 `PATH`；扁平别名：`lintBinary`）。 |
| `fmt.enabled` | bool | `true` | 将 `textDocument/formatting` 路由至 `verum fmt`（`false` 时回退到 LSP 内置格式化器；扁平别名：`fmtEnabled`）。 |
| `fmt.binary` | string \| null | `null` | 用于格式化的 `verum` 二进制文件显式路径（`null` 表示使用 `PATH`；扁平别名：`fmtBinary`）。 |
| `libraryRoots` | Record\<string, string\> | `{}` | 可选的启动映射，从 cog 名称映射到源码库的绝对源码根目录。 |

服务器会在 `initialize` 时应用一次这些键，并在每次收到 `workspace/didChangeConfiguration` 时重新应用。缓存会就地执行 `resize` —— 新容量允许范围内的热缓存条目将被保留。注意：`verum_lsp` 从 LSP 的 `initializationOptions` 与 `workspace/didChangeConfiguration` 读取配置，而不是从 `verum.toml` 中的 `[lsp]` 配置节读取。

### 编辑器侧覆盖配置（VS Code） {#editor-side-overrides-vs-code}

VS Code 扩展会在 `settings.json` 中注册以下 `verum.*` 设置，并在启动及实时配置变更时将面向服务器的键转发给语言服务器：

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code 配置模式与完整 LSP 初始化选项"}
`verum.lsp.smtTimeout` 会作为 `smtTimeout` 转发（`verum lsp` 同时接受 `smtTimeout` 与 `verificationTimeout`）。其余服务端键 `verificationEngine`、`verificationTimeout`、`lint.*`、`fmt.*` 与 `libraryRoots` 则由 `verum lsp` 直接通过 LSP `initializationOptions` 接收（例如在 Neovim 或自定义 LSP 客户端中），而未在 VS Code 扩展清单中声明为配置项。
:::

### 自定义 `verum/*` JSON-RPC 方法 — 架构 {#custom-verum-json-rpc-methods-architecture}

受支持的 `verum/*` 方法列于 [自定义 LSP 扩展](#custom-lsp-extensions)。其调用路径如下：

1. 客户端通过 stdio / TCP / 管道传输发送 `verum/validateRefinement`（或类似请求）。
2. LSP 路由器将其派发给匹配的 `handle_*` 异步方法，该方法通过标准自定义方法链注册。
3. 精化处理器捕获已打开的文档并分析该精确源码。验证工作会将 SMT 任务发送至专用的 `verum-smt-worker` 线程。如果在分析期间文档被修改、关闭或重新打开，响应将被拒绝。
4. 该工作线程独占持有求解器适配器上下文；它通过 `tokio.sync.oneshot` 返回 `SmtCheckResult`。只有满足 `Send` 的类型会跨越 await 边界。
5. `getEscapeAnalysis` 与 `getProfile` 不触及 SMT 层 —— 它们直接在处理器的异步上下文中运行。

互补的客户端侧入口：

- `verum.showEscapeAnalysis`（VS Code 命令）会重新定位光标并调用 `editor.action.showHover` —— 悬停气泡中已包含服务器返回的完整 CBGR Markdown 内容。
- 快速修复 / 提升为 checked 同样可通过标准 `textDocument/codeAction` 获取，LSP 已为其提供路由支持。
- `verum profile` / `verum verify --profile` CLI 命令仍是非交互式入口。

## 编辑器集成 {#editor-integration}

### VS Code {#vs-code}

从 Marketplace 安装 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，或在终端中运行以下命令。此扩展需要 VS Code 1.150 或更高版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

VS Code 扩展独有的功能：

- 内联反例浏览器。
- “在光标处运行测试”代码透镜（Code Lens）。
- 带有明确不确定（inconclusive）结果状态的显式光标精化验证。

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDE {#jetbrains-ides}

从插件市场安装 **Verum** 插件。它会注册一个原生 LSP 客户端，并在 IntelliJ 意图菜单中暴露 Verum 专属的快速修复。

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / 任意支持 LSP 的编辑器 {#kate-sublime-any-lsp-capable-editor}

通用 LSP 配置：命令 `verum lsp`，根目录标记 `verum.toml`，文件扩展名 `.vr`。

## 自定义 LSP 扩展 {#custom-lsp-extensions}

在标准 LSP 3.17 之外，Verum 服务器还路由以下 JSON-RPC 方法：

| 方法                         | 用途                                                                                                        |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | 返回 `core.*` 模块 URI 对应的内嵌标准库源码文本（用于跳转到标准库中的定义）。                               |
| `verum/validateRefinement`   | 验证光标位置处的精化；返回 `{ status, valid, diagnostics, performance_ms }`，附带反例和快速修复编辑。 |
| `verum/promoteToChecked`     | 附带证明注释将 `&T` 升级为 `&checked T`；返回要应用的 `TextEdit` 列表。                                     |
| `verum/inferRefinement`      | 从使用点推导某个符号的最紧精化类型；返回 `{ inferred_type, confidence, usages, edits }`。                   |
| `verum/getEscapeAnalysis`    | 光标下引用符号的 CBGR 逃逸分析报告；返回 `{ markdown, range, sigil, tier, derefCostNs, promotable }`。     |
| `verum/getProfile`           | 返回仪表板 webview 使用的按文档缓存的编译 / CBGR 性能分析摘要。                                             |
| `verum/documentSnapshot`     | 为已打开文档返回 `verum-document-analysis/1`（源码哈希、版本号、诊断、声明、上下文、挂载项、依赖诊断）。    |
| `verum/documentEvidence`     | 为已打开文档快照返回结构化的验证与分析证据。                                                                |
| `verum/projectSnapshot`      | 跨已打开文档与源码依赖返回 `verum-project-analysis/1`（`coverage: "open-documents-and-source-dependencies"`），包含导入拓扑与库元数据。 |
| `verum/checkSnapshot`        | 检查已打开文档（热路径）或临时替代草稿源码，并在返回时恢复已打开的缓冲区。                                  |

这些方法通过 LSP 服务的自定义方法链注册。驱动精化方法的 SMT 适配器会话运行在隔离于异步运行时的专用 OS 线程（`verum-smt-worker`）上，因此跨越 `Send` 边界的 future 绝不会捕获非 `Send` 的适配器绑定类型。

## 分析修订版与验证结果 {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` 接收 `{ textDocument: { uri }, version }` 并返回 `verum-document-analysis/1`：包含精确的源码哈希、版本号、编译器诊断、声明范围、上下文需求以及挂载项。版本号不匹配时将以 `ContentModified` 拒绝请求。`verum/documentEvidence` 用于检查已打开文档快照的结构化证据，`verum/checkSnapshot` 则可检查热路径中的已打开缓冲区或临时草稿源码，并在退出时恢复已打开的缓冲区。`verum/projectSnapshot` 跨已打开文档与源码依赖返回 `verum-project-analysis/1`，且带有 `coverage: "open-documents-and-source-dependencies"`；它并非全项目证明。[Studio](./studio.md) 与 [VS Code 扩展](./vscode-extension.md) 消费这些共享投影。

精化方法使用 snake_case 字段：`text_document`、`include_proof`、`inferred_type` 和 `performance_ms`。目标文档必须在当前 LSP 会话中处于打开状态。`verum/validateRefinement` 会报告以下状态之一：

| 状态 | 含义 |
|--------|---------|
| `valid` | 所选的精化义务已被卸除。 |
| `invalid` | 针对该义务找到了反例。 |
| `unknown` | 验证已禁用、不被所选工作线程支持、超时或结果不确定。 |
| `not_applicable` | 在光标处未找到受支持的精化义务。 |

兼容性字段 `valid` 仅在状态为 `valid` 时为 true。缺失义务、无结果或超时绝不能被呈现为证明通过。验证缓存与源码内容、光标位置、模式及配置绑定。不确定的结果不会被缓存。将 `verificationEngine` 设为 `"disabled"` 会返回 `unknown`，而非声称有效。此光标操作不能确立整个函数或整个项目的正确性；若需履行这些义务，请使用验证命令。

## 性能 {#performance}

语言服务器结合三项增量机制，使大型工作区下的编辑操作保持敏捷响应：

- **声明与函数体分离的接口指纹**：每个模块独立于函数体为其导出声明计算跨度无关（span-insensitive）的哈希指纹。当依赖项发生仅修改函数体的编辑时，未变更的消费方可复用已缓存的类型检查结果，并就地刷新定义跨度，而无需重新对依赖模块执行类型检查；签名或导出变更则会触发受影响消费方的重新检查。
- **延迟启动的验证工作线程**：专用的后台验证工作线程仅在首次收到精化验证请求时才按需派生，而不是在服务器启动时立即创建，从而降低日常编辑场景下的冷启动耗时。精化查询严格遵守单次调用超时上限，并在源码与设置完全一致时复用缓存结果；超时绝不会被计为验证成功。
- **分片 `VRMETA2` `CoreMetadataIndex`**：标准库类型元数据从分片 `VRMETA2` 边车文件加载，前期仅解码模块目录（对于内嵌发行版元数据为零拷贝），并在导入引用具体标准库模块时按需解码对应分片。

## 日志与诊断 {#logging-and-diagnostics}

由于在 stdio 模式下 `stdout` 与 `stderr` 用于承载 LSP JSON-RPC 流，`verum lsp` 会将服务器追踪日志追加写入 `/tmp/verum-lsp.log`：

```bash
tail -f /tmp/verum-lsp.log
```

你也可以将编辑器的 LSP 追踪级别设为 `"verbose"`，直接在编辑器的输出面板中查看 JSON-RPC 消息、请求耗时、缓存命中率以及验证工作线程的决策。

## 针对恶意输入的健壮性 {#robustness-against-adversarial-input}

LSP 运行在编辑器进程内或作为长生命周期服务器子进程运行；任何请求处理器中的 panic 都会导致语言服务器连接中断并迫使手动重启。Verum 的 LSP 恪守严格的**对任意输入均不 panic（no-panic-on-any-input）** 契约：每一个接收任意文档文本与光标位置的入口都必须在不崩溃的前提下终止，即便面对以下输入：

- **多字节 UTF-8 光标** —— 组合重音符（`U+0301`）、4 字节辅助平面码点（`U+1F980`）、CJK 标识符（`测试`、`函数`）、位于标识符或注释位置中的希腊 / 西里尔 / 希伯来 / 阿拉伯字母。由 LSP 传输的光标位置可能落在多字节序列内部（UTF-16 ↔ UTF-8 列舍入）；服务器会将其向下对齐到最近的前导字符边界，而不是在切片时 panic。
- **不配对的分隔符**（例如 `((((((`、`}}}}}}`、交错的 `({[<({[<({[<`）。
- **截断的词元** —— 在单词中间被截断的任意关键字与结构形式。
- **病态结构输入** —— 256 层嵌套泛型、1000 个分支的 `match`、1000 步方法链、256 层堆叠的 `@inline` 属性、64 KB 单行文本、10 万行空行文档。
- **格式错误的转义序列** —— 字符串与字符字面量中的畸形转义，包括未闭合形式。
- 源码中间出现的 **NUL 字节**。

服务器具备 UTF-8 安全性的文本原语位于 `verum_common::text_utf8` 中，并在 LSP、REPL、诊断系统及字节码反汇编器之间共享：

- `clamp_to_char_boundary(text, byte_offset)` —— 将字节偏移量向下（DOWN）舍入至最近的前导字符边界。
- `safe_prefix(text, byte_offset)` —— UTF-8 安全的 `&text[..n]` 替代方案。
- `truncate_chars(text, max_chars)` —— 按字符计数截断（用于诊断预览片段）。
- `find_word_bounds(text, byte_offset, is_word_char)` —— 返回对齐在字符边界处的单词起止字节边界；供 `prepare_rename`、`word_at_position`、`complete_at_position` 使用。

这些原语在热路径上零分配，仅依赖标准库（`is_char_boundary` / `char_indices`），并且以 `O(prefix-length)` 时间复杂度运行 —— 与它们所替代的有缺陷临时代码处于同一量级。

## 另请参阅 {#see-also}

- **[CLI](/zh/docs/tooling/cli)** — `verum lsp` 子命令。
- **[Studio](/zh/docs/tooling/studio)** — 使用同一套语言服务的图形化工作区。
- **[REPL](/zh/docs/tooling/repl)** — 面向行的交互模式。
- **[安装](/zh/docs/getting-started/installation)** — 编辑器配置。
