---
sidebar_position: 5
title: "CLI 命令"
description: "Verum 文档：CLI 命令。"
locale: "zh"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/zh/docs/reference/cli-commands"
---

# CLI 命令 {#cli-commands}

完整的 `verum` 命令参考。若需按使用场景优先的概览，请参阅 **[工具链 → CLI](/zh/docs/tooling/cli)**。

## 项目管理 {#project}

### `verum new <name>` {#verum-new}

创建一个新的 Verum 项目。

标志：
- `-p, --profile <application|systems|research>` — 控制可用特性的语言配置档。
- `-t, --template <binary|library|web-api|cli-app>` — 要生成的项目模板（默认 `binary`）。
- `--lib` — 创建库项目（`--template library` 的简写）。
- `--vcs <git|none>` — 要初始化的版本控制系统（默认 `git`）。
- `--path <DIR>` — 在自定义目录而非 `./<name>` 下创建项目。

### `verum init --profile <PROFILE>` {#verum-init-profile}

在当前目录初始化一个 Verum 项目。

标志：
- `-p, --profile <application|systems|research>`（必填）— 控制可用特性的语言配置档。
- `-t, --template <binary|library|web-api|cli-app>` — 要生成的项目模板（默认 `binary`）。
- `--lib` — 创建库项目（`--template library` 的简写）。
- `--force` — 覆盖已存在的 `verum.toml`。
- `--name <NAME>` — 覆盖项目名称（默认：当前目录名）。

### `verum deps add <name>` {#verum-deps-add}

添加依赖项。标志：
- `--version <version>` — 固定版本。
- `--dev` — 仅开发环境依赖项。
- `--build` — 仅构建阶段依赖项。

### `verum deps remove <name>` {#verum-deps-remove}

移除依赖项。

标志：`--dev`、`--build` — 从开发/构建部分移除。

### `verum deps update [<package>]` {#verum-deps-update}

更新依赖项（全部，或指定包）。

### `verum deps list` {#verum-deps-list}

标志：
- `--tree` — 以树形结构渲染。

## 构建与运行 {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` 编译项目或单个 `.vr` 文件。省略 `PATH` 时构建当前项目。

标志：
- `--profile <NAME>` — 构建配置档名称。
- `--refs <managed|checked|mixed>` — 引用安全模式（`managed`、`checked` 或 `mixed`）。
- `--release` — 选择与 `--profile release` 相同的配置。项目默认使用 `dev`。
- `--target <triple>` — 交叉编译。
- `--target-cpu <CPU>` — 选择目标 CPU 型号。对于 AVR 开发板，请选择与板载微控制器匹配的型号，例如 `atmega328p`。
- `--target-features <FEATURES>` — 用逗号分隔各项特性，不加空格，添加 `+` 或 `-` 前缀以启用或禁用。若值以减号开头，请使用 `=`。这两个选项分别覆盖 `[llvm].target_cpu` 和 `[llvm].target_features`，互不影响。
- `--features <list>` — 启用特性。
- `--all-features`、`--no-default-features`。
- `-j <N>` / `--jobs <N>` — 并行任务数。
- `--timings` — 分阶段耗时报告。
- `--verify <strategy>` — 覆盖验证策略（`runtime | static | formal | fast | thorough | certified | synthesize`）。
- `--smt-stats` — 编译完成后打印验证路由遥测数据。
- `--lto <thin|full>`、`--static-link`、`--strip`、`--strip-debug`。
- `--emit-obj` — 生成可重定位目标文件（`.o`），跳过链接。不能与 `--emit-asm`、`--emit-llvm`、`--emit-bc` 或 `--emit-vbc` 同时使用。
- `--emit-asm` — 生成所选目标平台的汇编代码（`.s`），跳过链接。
- `-o <FILE>` / `--output <FILE>` — 仅在使用 `--emit-obj` 或 `--emit-asm` 时指定输出文件。输出路径必须与输入路径不同。相对路径以运行命令时的工作目录为基准。
- `--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc`。
- `--windows-subsystem <console|gui>` — Windows PE 子系统（默认 `console`，或 `gui`；在非 Windows 目标上忽略）。
- `--keep-temps` — 保留中间产物。
- `--deny-warnings`、`--strict-intrinsics`、`--strict-codegen`、`--lenient`。
- `-D <lint>`、`-W <lint>`、`-A <lint>`、`-F <lint>`。

要强制要求公开 API 提供说明，并在生成代码前发现文档中的不一致，请使用以下选项构建项目或单个 `.vr` 文件。

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| 代码 | 构建规则 | 默认值 | 修正方法 |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | 在公开声明前添加 `///` 说明。 |
| `DOC002` | `doc_integrity` | `-W` | `[Type](#Type)` 等链接必须指向同一模块中唯一可见的目标声明。 |
| `DOC003` | `doc_integrity` | `-W` | 在 `@param` 后填写声明中的参数名，并在同一行写明参数说明。每个参数只写一次。 |
| `DOC004` | `missing_param_docs` | `-A` | 为每个具名参数补充 `@param value 说明`，名称与签名保持一致。 |
| `DOC005` | `doc_integrity` | `-W` | 修正 `verum,check` 代码块的语法。解析器会跳过普通的 `verum` 示例。 |
| `DOC006` | `doc_integrity` | `-W` | 为每个公开声明分配唯一的文档锚点。 |

`-A` 关闭规则，`-W` 发出警告，`-D` 和 `-F` 在发现违规时使构建失败。最严格的设置优先。`-D warnings` 将警告提升为错误，使用 `-A` 关闭的规则仍保持关闭。

### `verum run [FILE]` {#verum-run-file}

运行单个 `.vr` 文件（默认使用解释器）、项目目录（使用配置的 `[codegen].tier`，默认为 `aot`），或通过 `-` 从标准输入执行脚本。

标志：
- `-e, --eval <EXPR>` — 直接在内存中求值内联 Verum 代码或表达式（纯表达式会自动打印结果；多语句脚本按原样运行）。
- `--interp` — 通过 Tier 0 VBC 解释器运行（覆盖项目执行层设置）。
- `--aot` — 通过 LLVM AOT 编译为原生可执行文件并运行，与 `--interp` 互斥。
- `--tier <interpret|aot>` — 显式选择执行层，覆盖 `[codegen].tier`。
- `-r, --release` — 应用 `release` 配置并保留选定的执行层级。脚本中显式指定的 `[profile].opt-level` 优先。
- `--timings` — 将实际执行路径和耗时写入 `stderr`，包括命中缓存的情况。使用 AOT 时，计时在原生程序启动前结束。
  在项目根目录再次运行 `verum run --interp --timings .`。`ProjectCachedVbc` 表示解释器复用了缓存中的字节码。`ProjectInterpreter` 表示 Verum 重新编译了项目。
  在虚拟机中运行时，即使命中字节码缓存，`stderr` 也会输出 `Baseline JIT` 和后续的 JSON。`policy` 表示执行权限，`code_bytes` 表示生成的字节数，`returned` 统计逻辑上返回虚拟机的次数，包括正常退出循环的情况。
- `--allow <SCOPE>`（可重复）— 授予脚本权限（`<kind>[=<targets>]`，例如 `fs:read=./data`、`net=api.example.com:443`、`env=APP_MODE`）。
- `--allow-all` — 无条件授予全部脚本权限类别；与 `--deny-all` 互斥。
- `--deny-all` — 撤回全部脚本权限（含 frontmatter 声明）；与 `--allow-all` 互斥。
- `--stdin-filepath PATH` — 将从标准输入读取的源码（`-`）按此项目文件路径解析（无需实际写入磁盘），包括其项目导入。
- `--stdin-mode source|script` — 该标准输入入口的解析策略。`source` 保留模块声明与脚本头部；`script` 同时允许裸顶层语句。必须配合 `--stdin-filepath` 使用；省略该标志时保留 CLI 标准输入脚本的默认行为。导入的文件保留其源文件中声明的模式。
- `--` 之后的参数将转发给目标程序。
- `--runtime-report FILE` — 写出有界的 CBGR（基于能力与代际的引用）错误、VBC（Verum 字节码）方法分派测量数据以及异步任务结果；要求使用 `--interp` 且目标为源文件、标准输入（`-`）或表达式（`-e`），不能用于项目运行。输出必须是新建文件；已存在的文件与符号链接会被拒绝。
- `--runtime-run-id ID` — `--runtime-report` 的可选调用标识；否则自动生成 UUID。接受 1–128 个 ASCII 字母、数字、`-`、`_` 或 `.`。

运行时报告会分别标识提交的源字节与 CLI 准备后的源码。对于 `-e`，提交的源码是生成的 `print` 语句。若编译器拒绝该输入，则观测数据不可用；终止进程可能会留下不完整的报告。使用方在使用报告前必须检查 schema、运行标识和源码哈希。捕获限制与源码导航请参阅 [Studio 运行时观测](../tooling/studio.md#inspect-runtime-diagnostics)。运行时观测并不能证明未执行路径的内存安全性。

### `verum check [PATH]` {#verum-check-path}

仅执行类型检查。

标志：
- `--workspace` — 检查工作区内的所有成员。
- `--parse-only` — 显式在语法检查后停止。
- `--script` — 允许在选定的入口文件中使用顶层语句；不能用于项目，也不能与 `--workspace` 联用。

常规检查会执行类型分析。诸如 `@skip`、`@test: parser` 或 `@expect` 等测试运行器注释不会改变编译器检查行为。

零错误（`0` errors）的项目检查结果会缓存在磁盘上的 `target/.verum-check-cache/v1.bin`（`CheckCache`）中，其 BLAKE3 项目指纹涵盖编译器二进制标识、已解析标准库标识与环境变量覆盖、目标/cfg/验证/语言选项、清单字节内容，以及项目与本地路径依赖 cog 中按序排列的每一条 `(module_path, physical_path, content_blake3)`。失败的运行绝不会被缓存；带有警告的零错误运行会在热缓存命中时重放完全一致的序列化诊断信息。设置 `VERUM_NO_CHECK_CACHE=1` 可绕过该缓存。

### `verum test` {#verum-test}

在 `tests/` 和 `core-tests/` 中发现 `@test`、`@property` 和 `@test_case` 函数，并直接使用二进制文件内嵌的预编译标准库归档（`runtime.vbca` 与 `runtime.core_metadata`）运行它们，无需相邻的 `core/` 源码目录。执行层级由 `--interp` / `--aot` 控制（默认：AOT；属性测试无论如何始终通过解释器运行 — 参见 **[工具链 → 属性测试](/zh/docs/tooling/property-testing)**）。

只有当包名为 `core` 且包所在的 `core/` 目录包含 `mod.vr` 时，才会额外搜索 `../core-tests/`。

过滤：
- `--filter <STR>` — 按测试名称子串匹配。
- `--exact` — 要求完全匹配而非子串匹配。
- `--skip <PATTERN>` — 排除名称包含 `PATTERN` 的测试；可重复指定。
- `--include-ignored` — 运行所有测试，包括标记 `@ignore` 的测试。
- `--ignored` — 仅运行标记 `@ignore` 的测试。
- `--list` — 打印发现的测试并直接退出而不运行。

执行层级：
- `--interp` — Tier 0 解释器。选择多个测试文件时，Verum 通常为每个文件启动单独的进程。
- `--aot` — 每个测试生成 Tier 1 原生二进制文件（默认）。
- `--tier interpret|aot` — 同上，长参数形式。

运行时：
- `--release`。
- `--nocapture` — 不抑制标准输出/标准错误。
- `--test-threads <N>` — 使用同一状态目录的 `--interp` 和 `--aot` 运行共享两个工作槽位。使用 `--test-threads 1` 可串行运行测试套件。
- `--coverage` — 在 AOT 测试二进制文件上启用按函数入口计数的覆盖率插桩（不包含外部工具分析文件导出）。

输出：
- `--format pretty|terse|json|junit|tap|sarif`（默认 `pretty`）。`json` 为 NDJSON 格式（每个测试一条事件外加一条汇总）。`junit`、`tap` 和 `sarif` 会抑制前导文本，输出单个可供 CI 解析采集的文档。

### `verum bench` {#verum-bench}

发现 `@bench` 函数，并使用基于时间预算的采样方式（Criterion 惯例）测量每个函数的耗时。

过滤：
- `--filter <STR>`。

执行层级：
- `--interp` / `--aot` / `--tier interpret|aot` — 默认为 AOT。解释器在进程内执行（无需 `fn main()`）；AOT 为每个 `@bench` 函数合成一个驱动二进制文件。

采样：
- `--warm-up-time <SECS>`（默认 `3.0`）。
- `--measurement-time <SECS>`（默认 `5.0`）。
- `--min-samples <N>`（默认 `10`）。
- `--max-samples <N>`（默认 `100`）。
- `--sample-size <N>` — 固定迭代次数（覆盖时间预算）。

输出：
- `--format table|json|csv|markdown`（默认 `table`）。报告的统计量包括：中位数、均值、标准差、MAD、Bootstrap 95% 置信区间、Tukey 1.5×IQR 离群值计数。

基线：
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`。
- `--baseline <NAME>` — 将当前运行结果与已保存的基线进行对比。
- `--noise-threshold <PCT>`（默认 `2.0`）— 低于此百分比的回归将被归类为噪声。

### `verum fmt` {#verum-fmt}

标志：
- `--check` — 若存在未格式化的文件则报错（CI 模式）。
- `--stdin` — 从标准输入读取源码并将格式化后的输出写入标准输出。
- `--stdin-filename <PATH>` — 从 `--stdin` 读取时用于诊断信息的文件名。
- `--threads <N>` — 多文件格式化的工作线程数。
- `--on-parse-error <MODE>` — 文件解析失败时的行为（`fallback`、`skip` 或 `error`；默认为 `fallback`）。
- `--verbose`。

### `verum lint` {#verum-lint}

Verum 的静态分析套件。可通过 `verum.toml` 中的 `[lint]` 块配置；完整 schema 请参阅 **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)**（包括按规则设置的严重级别、配置档、按文件覆盖、架构分层、命名规范，以及 Verum 特有的精化 / 能力 / 上下文 / CBGR 层级 / 验证策略块）。

标志（在原有的 `--fix` / `--deny-warnings` 基础上扩展）：

- `--fix` — 在可用的地方应用自动修复。
- `--deny-warnings` — 将每条警告视为错误（CI 门禁）。
- `--profile <NAME>` — 应用 `[lint.profiles.<NAME>]`。亦可通过 `VERUM_LINT_PROFILE` 环境变量选择。
- `--explain <RULE>` — 打印规则文档、违规示例以及推荐修复方案。
- `--open` — 在系统浏览器中打开该规则的在线文档页面（需要配合 `--explain <RULE>`）。
- `--inspect` — 检查已保存的工作区源码并输出绑定到修订版本的 JSON 报告及审查编辑（与标准 lint 标志互斥）。
- `--list-rules` — 列出每条已知规则及其类别和默认严重级别。
- `--validate-config` — 仅运行配置加载器的校验器；退出码为 0 或非零。适用于 pre-commit 钩子。
- `--since <GIT_REF>` — 仅对自指定 git 引用（`HEAD~1`、`origin/main`、`abc123` 等）以来发生变更的文件执行 lint。
- `--severity <LEVEL>` — 报告此级别或更高级别的问题（`error | warn | info | hint`）。
- `--format <FMT>` — `pretty`（默认）| `human` | `json` | `sarif` | `github-actions`（`gha`）| `tap`。
- `--watch` — 文件变更时重新执行 lint。先运行初始扫描，随后监听器对文件系统事件进行防抖处理（300 ms）并重新运行流水线。横幅提示行（`Watching for changes`、`change detected`）输出至 stderr。
- `--watch-clear` — 与 `--watch` 类似，但在每次重新运行前清空屏幕（ANSI `2J` + 光标归位）。
- `--threads <N>` — 按文件阶段的 rayon 工作线程数。`0` 表示顺序执行（调试辅助）。默认为逻辑 CPU 核心数。
- `--no-cache` — 本次运行绕过按文件摘要缓存（也可通过 `VERUM_LINT_NO_CACHE=1` 设置）。
- `--clean-cache` — 清空 `target/lint-cache/` 并退出。幂等操作。
- `--baseline <FILE>` — 读取预先记录的抑制集合；与条目匹配的实时问题将被静默（并附带一行计数信息）。
- `--write-baseline` — 将当前运行的问题集合快照写入 `.verum/lint-baseline.json`（或通过 `--baseline` 传入的路径），无论问题数量多少均以 0 退出。
- `--no-baseline` — 即使默认路径存在基线文件，也禁用基线读取路径。
- `--max-warnings <N>` — 若警告数量超过 `N` 则使运行失败（两者同时设置时优先级高于 `--deny-warnings`；`N=0` 等价于 `--deny-warnings`）。
- `--new-only-since <GIT_REF>` — 与 `--since` 类似，但额外过滤掉在 `<GIT_REF>` 处就已存在的问题 — 仅暴露当前分支引入的新问题（与 `--since` 互斥）。
- `--list-groups` — 列出每个 lint 规则组（`verum::correctness`、`verum::strict`、`verum::pedantic`、`verum::nursery`、`verum::deprecated`）及其包含的规则。

`verum lint` 的逐规则严重级别覆盖可在 `verum.toml` 的 `[lint.severity]` 中配置，或在源码中使用 `@allow` / `@warn` / `@deny` 属性；`-D` / `-W` / `-A` / `-F` 标志适用于 `verum build` 的编译器 lint，而非 `verum lint`。

#### `--format json` 下的输出顺序 {#output-ordering-with-format-json}

当 `--format json` 生效且未设置 `--baseline` / `--write-baseline` / `--fix` 中的任何一项时，`verum lint` 将以**流式模式**运行：每个文件的按文件阶段一旦完成，其诊断信息就会立即刷新输出到 stdout。输出顺序是不确定的（取决于工作线程的完成顺序）。schema 稳定的唯一标识为 `(rule, file, line, column)`；需要有序列表的消费方应在事后按这些键排序。其他格式（pretty / human / sarif / tap / gha）以及基线 / 修复路径会先缓冲为单个块，并按现有的排序顺序输出。

### `verum doc` {#verum-doc}

请在项目根目录执行。生成器从 `src/**/*.vr` 中的 `//!` 读取模块概述，从 `///` 或 `@doc` 读取说明。独立的 `.md` 文件不在处理范围内。

- `--format <html|markdown|md|json>` — 公开 API 的索引与模块页面写入 `target/doc`。索引默认为 `index.html`，两种 Markdown 写法均生成 `index.md`，JSON 则生成 `index.json`。
- `--document-private-items` — 包含私有声明并单独输出到 `target/doc-private`。仅发布公开 API 的目录。
- `--open` — 生成成功后打开索引。
- `--no-deps` — 仅导出当前项目。这也是默认行为。

文档问题会生成诊断信息。源文件解析失败时会保留不完整的页面（JSON 中标为 `"partial": true`），命令返回非零退出码。生成器不会对示例做类型检查或执行示例。验证注解记录了请求的验证方式，证明结果需要另行获取。

### `verum doc-render` {#verum-doc-render}

自动论文文档生成器 — 将一组互相交叉引用的 `.vr` 文档（定理、引文）渲染为单个可发布的产物。子命令：

- `render` — 将语料库渲染为单个文档。
- `graph` — 导出引用图（引用方 → 被引用方）。
- `check-refs` — 审计损坏的交叉引用，若存在任何悬空引文则以**非零状态码退出**（对 CI 友好）。

通用标志：`--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum clean` {#verum-clean}

标志：
- `--all` — 同时清空缓存，而不仅仅是 `target/`。

### `verum watch [COMMAND]` {#verum-watch-command}

监听源码变更并重新构建项目（`build`、`test`、`run`）或重新运行独立 `.vr` 脚本。`COMMAND` 默认为 `build`。`--` 之后的参数会转发给被监听脚本。

标志：
- `--clear` — 每次运行前清空终端。
- `--aot` — 使用 Tier 1 AOT 而非解释器编译并运行被监听脚本。

## 验证 {#verification}

### `verum verify [FILE]` {#verum-verify-file}

对给定文件（若省略 `FILE`，则针对整个项目）运行形式化验证流水线。另请参阅 **[验证 → CLI 工作流](/zh/docs/verification/cli-workflow)**。

**策略**：
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough | certified | compare | cubical | dependent`。**默认为 `proof`**。（`runtime` 仅执行运行时检查；`thorough` 强制检查循环不变量与终止度量；`certified` 在送交 SMT 前会重新检验证明内核构造；`compare` 对比运行时检查与证明的开销；`cubical` 与 `dependent` 启用专用策略流水线。）
- `--solver <auto|portfolio|capability>` — 默认 `auto`。选择验证分派模式（`auto`、并行 `portfolio` 或 `capability` 路由）。未知值会报错并列出可接受的值列表。
- `--timeout <SECONDS>` — 基础求解器超时时间（默认 `120`）。不同策略会应用特定乘数：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。
- `--smt-proof-preference <FORMAT>` — `Certified` 策略导出证明轨迹时偏好的证明证书格式（`verum-native | canonical | alethe`）。默认为 `verum-native`。仅影响证书导出；不改变由哪个内部引擎消解证明义务。

**范围**：
- `--function <NAME>` — 验证单个函数。
- `--diff <GIT_REF>` — 仅验证自指定 git 引用（`HEAD~1`、`main`、`origin/main`、`abc123` 等）以来源码发生变更的函数。非常适合 CI：`verum verify --diff origin/main`。
- `--verify-profile <NAME>` — 应用 `verum.toml` 中具名的 `[verify.profiles.<NAME>]` 配置档。CLI 标志优先级仍高于配置档；配置档优先级高于顶层 `[verify]` 块。

**预算与缓存**：
- `--budget <DURATION>` — 设置项目时间预算，可用 `120s`、`2m`、`1h` 或纯数字表示秒数。指定 `FILE` 时，命令会发出警告并忽略预算。
- `--cache` — 写入并读取磁盘上的证明缓存（默认位于 `.verum/verify-cache`）。
- `--closure-cache` — 启用按定理闭包哈希的增量验证缓存（默认根目录 `target/.verum_cache/closure-hashes/`）。
- `--closure-cache-root <PATH>` — 覆盖闭包缓存根目录（隐含 `--closure-cache`）。
- `--distributed-cache <URL>` — 声明共享缓存地址，例如 `s3://bucket/path` 或 `redis://host/`。打通用于跨次运行复用的 CI 证明缓存。
- `--ladder` — 通过有类型的验证阶梯分派器路由 `@verify(strategy)` 义务，并按定理输出判定结果（`Closed`、`Open`、`DispatchPending`、`Timeout`）。
  如果声明的策略包含 `thorough` 或 `certified`，每条待处理的定理只计入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 为正时退出码为 `105`。`hard_failures = open + timeout + pending_strict`。
- `--ladder-format <plain|json>` — `--ladder` 的输出格式（默认 `plain`）。

**性能剖析**：
- `--profile` — 分别显示分析、证明准备和验证所用的时间。
- `--profile-obligation` — 启用 `--profile`，按耗时从长到短列出最多 10 项检查，包括失败的检查。
- `--export <PATH>` — 启用 `--profile` 并保存 JSON 报告。检查单个文件时可运行 `verum verify src/main.vr --export report.json`。
  项目报告用 `files[].status` 记录每个文件的结果。证明策略通常记录在 `mode` 中。若 `mode` 为 `compare`，则证明策略记录在 `comparison_strategy` 中。项目验证单独使用 `--mode runtime` 且不进行比较时，CLI 输出纯文本，忽略 `--budget` 和 `--export`。
  检查定理时，请先查看 `status`。`timeout` 表示已超时，`interrupted` 表示求解器被中断，`inconclusive` 表示此次检查无法判定结论。若状态为 `failed` 且 `counterexample` 为空，请查看 `diagnostic` 了解证明未完成的原因。复现反例需要使用模型给出的值。

**调试**：
- `--dump-smt <DIR>` — 转储生成的每一条 SMT-LIB 查询，每个义务一个文件（`<function>-<idx>.smt2`）。验证器仍正常运行；转储属于副作用。可使用 `--check-smt-formula` 回放转储的查询。
- `--check-smt-formula <SMT_FILE>` — 绕过验证器，直接将原始 SMT-LIB 2 文件分发给已配置的求解器并打印 `sat | unsat | unknown`。与位置参数 `FILE` 不兼容。
- `--solver-protocol` — 将每次求解器发送/接收记录输出到 stderr（前缀为 `[→]` / `[←]`）。有助于诊断跨求解器的异常行为。
- `--show-cost` — 打印 SMT 义务代价模型。
- 对于项目，`--compare-modes` 比较证明验证和普通检查。

**交互 / 集成**：
- `--interactive` — 每次步进处理一个证明义务。
- `--interactive-tactic` — Ltac2 风格的策略 REPL，打印目标并逐行接受策略。
- `--lsp-mode` — 将诊断信息以换行分隔的 JSON LSP `Diagnostic` 格式输出至 stdout（抑制人类可读报告）。供通过 JSON-RPC 管道调用 `verum verify` 的 IDE 集成使用。

### `verum analyze` {#verum-analyze}

运行静态分析套件。

标志：
- `--escape` — CBGR 逃逸分析。
- `--context` — 能力上下文分析。
- `--refinement` — 精化类型分析。
- `--all` — 运行以上全部分析。

### `verum audit` {#verum-audit}

多模态信任边界审计器 — 单一命令，通过显式标志门控多种正交审计。默认模式（无标志）运行**依赖项公告** + **按定理坐标审计**。

标志（特定审计模式；任选其一）：
- `--framework-axioms` — 按框架分组枚举每一个 `@framework(name, "citation")` 标记。遇到格式错误的标记时以非零状态码退出。
- `--kernel-rules` — 打印 `verum_kernel` 实现的 38 条内核推理规则（面向审计人员的 TCB 枚举：9 条结构规则、6 条立方规则、4 条精化规则、3 条商类型规则、3 条归纳规则、2 条 SMT/公理规则、11 条 Diakrisis 规则）。
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` — 重新检查证明产物、检视内核可靠性覆盖范围，并报告已注册的信任扩展。
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — 使用已配置的外部证明器回放导出的产物。
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` — 跨独立检查器实现比对证书判定结果。
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` — 检视代码生成遍证明（attestation）、反射塔层级、ATS-V 架构消解、跨框架桥接消解，或输出合并审计包。
- `--dependent-theorems <AXIOM>` — 列出传递证明依赖于 `<AXIOM>` 的每一条定理。
- `--epsilon` — 按 ε 原语分组列出每一个 `@enact(epsilon = …)` 标记（与 `--framework-axioms` 对偶）。
- `--coord` — 按定理输出 `(Framework, ν, τ)` MSFS 坐标（默认开启；`--no-coord` 可关闭裸 `audit` 的默认坐标检查）。
- `--accessibility` — 列出缺乏 `@accessibility(λ)` 标注的 `@enact` / `EpsilonOf` 标记（Diakrisis Axi-4 闭包检查）。
- `--hygiene` — 建议性检查，显露每一种已识别的自指表层形式。
- `--hygiene-strict` — 严格强制模式：遍历每个顶层自由函数体查找裸 `self`；非方法函数不能合法绑定 `self`。发现 `E_HYGIENE_UNFACTORED_SELF` 违规时以非零状态码退出。
- `--owl2-classify` — OWL 2 分类审计（子类闭包以及环 / 不相交性违规）。
- `--framework-conflicts` — 检查已知不兼容的框架组合（如 uip ⊥ univalence 等）— 发现任何冲突即以非零状态码退出。
- `--round-trip` — 按定理报告 108.T 往返状态（Decidable / SemiDecidable / Undecidable）。
- `--coherent` — 按定理报告 `@verify(coherent*)` 的 α-cert ⟺ ε-cert 对应状态。
- `--proof-honesty` — [证明体清单](../verification/proof-honesty.md)。报告声明形态、单次应用目标及文件诊断信息。使用 `--format json` 获取机器可读报告。若解析或源码检查拒绝了某个文件，命令将报错退出。
- `--framework-soundness` — 按公理执行 K-FwAx 分类（`sound` / `trivial-placeholder`）。在审计阶段镜像内核侧的 `SubsingletonRegime.ClosedPropositionOnly` 门禁。
- `--coord-consistency` — 按定理检查 (Fw, ν, τ) 上确界不变量（`consistent` / `verify-lift` / `missing-framework`）。在审计阶段镜像内核侧的 `check_coord_cite` 检查，发现任何 `missing-framework` 违规时以非零状态码退出。

通用标志：
- `--details` — 按公告输出完整详情。
- `--direct-only` — 跳过传递依赖。
- `--no-coord` — 退出默认开启的按定理坐标审计。
- `--format <plain|json>` — 默认 `plain`。`json` 输出具有稳定 schema，可用于 CI 强制门禁（例如在 PR 新增框架公理依赖时使构建失败）。

使用 `--format json` 调用时，各审计模式分别输出以下文件之一：
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`。

各项审计的详细信息请参阅：
- [证明诚实性审计](/zh/docs/verification/proof-honesty)
- [坐标一致性 + 框架可靠性](/zh/docs/verification/coord-consistency-audit)
- [MSFS 坐标](/zh/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

诊断验证工具链 — 列出已链接的后端、高级能力矩阵（插值、合成、溯因）以及建议启用的特性。不会触及用户代码。

标志：`--json`。

### `verum smt-stats` {#verum-smt-stats}

读取最近一次验证会话的路由统计信息。

标志：
- `--json`。
- `--reset` — 打印后清空统计信息。

## 证明工具 {#proof-tooling}

证明通道命令用于操作可由内核校验的证明证书（`.vproof`）、策略脚本以及验证缓存。所有这些命令均接受全局标志 `--verbose` / `--quiet` / `--color <auto|always|never>`，下方各命令列表中不再重复列出。

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

将 `.vr` 源文件中的定理详化为可由内核校验的 `.vproof` 证书。

标志：
- `--output-dir <DIR>` — 输出 `.vproof` 文件的目录（默认：`<source-dir>/elaborated/`）。
- `--allow-empty` — 即使生成的证书数为零（所有定理均被跳过）也以 0 退出。若未指定此标志，全跳过运行将视为错误：空的成功结果与未接入的门禁无法区分，在 CI 中会被误判为通过。

### `verum check-proof <FILE>` {#verum-check-proof}

通过证明内核重新校验 `.vproof` 证明证书。

标志：
- `--meta-mode` — 宇宙层级提升重检：将每个 `Universe(n)` 解释为 `Universe(n + 1)` 重新运行内核，即在严格更强的宇宙下执行证明回放。闭合证书必须在 lift 0 接受当且仅当其在任何更高 lift 下也被接受（宇宙累积性）；若结果不一致，说明存在移位实现缺陷，或证明结构中存在不可靠的宇宙标识依赖。适合在发布前作为健全性检查。
- `--meta-lift <LIFT>` — 显式指定提升层级（`--meta-mode` 等价于 `--meta-lift 1`；`--meta-lift 0` 与默认运行完全相同）。

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

为当前聚焦的目标起草证明义务建议。

标志：
- `--theorem <THEOREM>` — 定理名称（用于诊断标注和历史归因）。
- `--goal <GOAL>` — 聚焦目标的命题文本表示；对于多行目标，可使用 `--goal -` 通过标准输入传入。
- `--lemma <NAME:::SIGNATURE>` — 作用域内的引理（可重复）。
- `--max <MAX>` — 最大建议条数（默认 5）。
- `--format <plain|json>`。

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

按失败类型键控，为失败的证明提供修复建议。

标志：
- `--kind <KIND>` — 失败类型标签。
- `--field <KEY=VALUE>` — 按类型提供的结构化字段（可重复）；不同类型所需的必填键不同，缺少必填键时会报错为点名该键的 `InvalidArgument` 错误。
- `--max <MAX>`（默认 5），`--format <plain|json>`。

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

支持分步策略反馈的实时证明 REPL。子命令：

- `batch` — 非交互式运行 REPL 命令，输入来自文件（`--commands`）和/或重复的 `--cmd` 标志，按 CLI 顺序拼接执行。
- `tree` — 应用一系列策略并将生成的证明树输出为 Graphviz DOT（适用于 `dot -Tsvg`）；内核若拒绝任何步骤则以非零状态码退出。

### `verum tactic <COMMAND>` {#verum-tactic}

策略组合子目录界面。子命令：

- `list` — 列出规范目录中的每一个组合子及其单行语义摘要。
- `explain` — 输出单个组合子的完整结构化文档。
- `laws` — 列出规范的代数定律清单。

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

LCF 风格、失败闭锁（fail-closed）的 LLM 策略提议器 — 提议只能通过内核检查才能被接纳，绝不直接采信。子命令：`propose`、`audit-trail`、`models`。

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT 证书检查与适配器报告。结构检查不等同于逻辑证明回放；参见[支持的行为](/zh/docs/tooling/cert-replay)。子命令：`replay`、`cross-check`、`formats`、`backends`。

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

基于闭包哈希的增量验证缓存。子命令：

- `stat` — 汇总统计：条目数、大小、命中率。
- `list` — 所有已缓存的定理名称。
- `get` — 获取单条记录（指纹 + 判定结果）。
- `clear` — 移除所有缓存条目（幂等）。
- `decide` — 探测缓存：针对给定指纹报告 Skip / Recheck。

### `verum cubical <COMMAND>` {#verum-cubical}

立方类型论 / 同伦类型论（Cubical / HoTT）原语目录。子命令：

- `primitives` — 列出每个原语及其单行语义摘要；`--category` 可过滤为 `identity` / `path_ops` / `induction` / `transport` / `composition` / `glue` / `universe` 之一。
- `explain` — 输出单个原语的完整结构化文档。
- `rules` — 列出每条计算 / 归约规则。
- `face` — 解析并校验面公式（例如 `i = 0 ∧ j = 1`）。

## 性能剖析 {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

检查单个源文件或当前 cog，并报告编译器所执行的工作。未指定分节标志时，命令会包含所有可用的分节。

| 选项 | 报告中的证据 |
| --- | --- |
| `--cpu`, `--compilation` | 检查总耗时以及各记录了耗时的编译器阶段的墙上时钟耗时。 |
| `--memory` | 编译器记录的引用层级计数，以及基于源码估算的按函数 CBGR 开销。JSON 报告中包含模型假设。 |
| `--cache` | 编译器 CBGR 分析缓存中保留的条目数量。 |
| `--all` | 在单次检查中输出以上全部三个分节。 |
| `--functions a,b` | 按精确的裸名称或限定名称过滤函数估算结果。编译器耗时与层级计数仍涵盖完整检查。 |
| `--hot-threshold PCT`, `--suggest` | 标记建模的 CBGR 开销达到该阈值的函数。默认值为百分之五。 |
| `--precision us`, `--precision ns` | 以微秒或纳秒显示经过的时间。 |
| `--json`, `-o PATH` | 向 stdout 输出单个 JSON 文档，或将报告写入指定文件。两个选项可组合使用。 |

项目模式会作为常规项目检查的一部分检查导入项和已安装的依赖项。任何检查错误均会导致非零退出。若要测量程序的实际执行性能，请使用基准测试。

## 文档与诊断 {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

打印指定错误码的扩展说明（例如 `E0312`，或省略前缀写作 `0312`）。

标志：`--no-color`。

### `verum info` {#verum-info}

编译器信息。

标志：
- `--features` — 已启用的构建特性。
- `--llvm` — LLVM 版本与特性。
- `--all`。

### `verum diagnose` {#verum-diagnose}

检查并导出由 `verum` 崩溃报告器捕获的崩溃报告（panic 与致命信号，持久化保存在 `~/.verum/crashes/` 下）。完整格式、脱敏策略和保留规则请参阅 **[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

除非 `VERUM_HOME` 覆盖了根目录，否则所有子命令均从 `~/.verum/crashes/` 读取数据。

#### `verum diagnose list` {#verum-diagnose-list}

列出最近的报告，按时间倒序排列。

标志：
- `--limit <N>`（默认 20）— 限制显示的条目数量。

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

将单份报告打印到 stdout。默认显示最近的一份。

标志：
- `REPORT` — `.log` 或 `.json` 文件的路径。
- `--json` — 打印结构化形式，而非人类可读日志。
- `--scrub-paths` — 在打印输出中将 `$HOME` 替换为 `~`，并将当前用户名替换为 `<user>`。磁盘上的原报告不会被修改。

#### `verum diagnose bundle` {#verum-diagnose-bundle}

将最近的报告（成对的 `.log` + `.json`）打包为单个 `.tar.gz` 归档，以便随 issue 一同提交。

标志：
- `-o, --output <path>`（默认 `./verum-crash-bundle-<ts>.tar.gz`）。
- `--recent <N>`（默认 5）。
- `--scrub-paths` — 对放入归档的每个文件进行路径脱敏处理。`~/.verum/crashes/` 中的原始文件保持不变。

#### `verum diagnose submit` {#verum-diagnose-submit}

通过 `gh` CLI 使用最近的报告创建一个新的 GitHub issue。上传前路径始终会经过脱敏；命令会打印出归档包路径以便用户手动附加（`gh` CLI 在创建 issue 时不支持直接附加文件）。

标志：
- `--repo <owner/name>`（默认 `verum-lang/verum`）。
- `--recent <N>`（默认 3）。
- `--dry-run` — 仅打印将要执行的 `gh` 命令而不实际运行。

需要预先执行 `gh auth login`。若未安装 `gh`，将给出明确错误并退出。

#### `verum diagnose env` {#verum-diagnose-env}

打印报告器在安装时捕获的构建/宿主环境快照 — `verum` 版本、git SHA、构建配置档、目标三元组、`rustc --version`、操作系统、架构以及 CPU 核心数。

标志：`--json`。

#### `verum diagnose clean` {#verum-diagnose-clean}

删除崩溃目录中的所有报告。

标志：
- `--yes` — 跳过确认提示。

## 服务 {#services}

### `verum lsp` {#verum-lsp}

语言服务器。

标志：
- `--transport <stdio|socket>`（默认 `stdio`）。
- `--port <N>`（使用 `socket` 时必填）。
- 语言特性覆盖选项。

客户端可将 `initializationOptions.verumStdlibSource` 设为 `true`。如果 SDK 包含匹配的源码且服务器声明支持 `capabilities.experimental.verumStdlibSource`，转到定义和 Peek 预览即可打开只读的 `verum-stdlib://<id>/core/…` 文档。要获取正文，请将服务器返回的原始 URI 传给 `verum/stdlibSource`。

### `verum dap` {#verum-dap}

调试适配器。

标志：与 `lsp` 形式相同。

## 交互式工具 {#interactive}

### `verum repl` {#verum-repl}

标志：
- `--preload <file>`。
- `--skip-verify`。

### `verum studio [WORKSPACE]`（别名 `verum playground`） {#verum-studio-workspace-alias-verum-playground}

在本地或远程开发、构建、GPU 节点上打开图形化工作区。`WORKSPACE` 默认为当前目录（`.`）。

标志：
- `--host <IP_OR_HOST>` — 绑定的网络接口 IP 或主机名（默认 `127.0.0.1`；也可通过 `VERUM_STUDIO_HOST` 指定）。远程节点托管时可使用 `0.0.0.0`、`::` 或具体的局域网 / WireGuard / Tailscale IP。
- `--port <PORT>` — TCP 监听端口（`0` 表示自动选择可用的临时端口）。
- `--public-origin <ORIGIN>`（可重复）— 反向代理托管时显式声明的公开来源（如 `https://studio.node1.example.com`；也可通过逗号分隔的 `VERUM_STUDIO_PUBLIC_ORIGIN` 指定）。用于锁定允许的 `Host` 与 `Origin` 请求头。
- `--token <TOKEN>` — 可选的预共享 Bearer 会话令牌（不少于 24 个非空白可打印字符；也可通过 `VERUM_STUDIO_TOKEN` 指定）。省略时，Studio 会在启动时生成全新的 256 位 CSPRNG 令牌。
- `--codex <PATH>` / `--agy <PATH>` — 指定本地 Codex 或 Antigravity CLI 可执行文件路径。
- `--proof <PATH>` — 指定 `verum-source-replay` 源码证明工作进程路径。

在未指定 `--public-origin` 时绑定通配地址（`0.0.0.0` 或 `::`），Studio 要求浏览器的 `Origin` 主机和端口与 `Host` 一致。Studio 在绑定监听器上使用明文 HTTP；将其暴露到回环之外时，请通过 HTTPS 反向代理、WireGuard/Tailscale 或 SSH 端口转发终结 TLS。

请参阅 **[Verum Studio](/zh/studio)** 与 **[Studio 参考手册](../tooling/studio.md#local-and-remote-node-hosting)**。

### `verum cache <COMMAND>` {#verum-cache}

查看和管理持久化的 VBC 缓存。脚本和本地项目共用同一目录，各自保存独立的缓存条目。默认目录为 `$HOME/.verum/script-cache`。所有子命令均可通过 `--root <DIR>` 指定其他目录。

对于没有外部依赖且未通过环境变量覆盖配置的本地项目，如果上次检查没有出现错误或警告，解释器可以复用字节码。复用前，Verum 会确认项目清单、源文件列表和各文件的内容均未发生变化。

子命令：
- `path` — 打印解析后的缓存根目录。
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — 显示缓存条目（`--limit 0` 表示不限制数量；`--json` 输出 NDJSON）。
- `clear [-y|--yes]` — 删除缓存中的所有条目（`--yes` 跳过确认提示）。
- `gc [--max-size BYTES] [--dry-run]` — 按最近最少访问顺序淘汰条目，直至总大小不超过 `--max-size`（支持 `K`/`M`/`G` 二进制后缀；默认 `256M`）。
- `show <KEY>` — 按 64 位十六进制 BLAKE3 键或任意唯一前缀（至少 4 个十六进制字符）显示单条缓存的元数据。

### `verum serve --agent` {#verum-serve-agent}

通过 stdio 使用带 `Content-Length` 帧头的 JSON-RPC 提供面向机器的 Agent Protocol 服务（`stdout` 仅输出协议帧）。

### `verum hooks <COMMAND>` {#verum-hooks}

管理当前仓库中由 Verum 托管的 git 钩子。

子命令：
- `install` — 安装 `.git/hooks/pre-commit`，在提交前运行 `verum lint --since HEAD --severity error` 与 `verum fmt --check`。
- `uninstall` — 移除由 Verum 管理的 pre-commit 钩子（拒绝删除非 Verum 管理的钩子）。
- `status` — 报告钩子是否已安装且由 Verum 管理。

## 诊断、层级一致性与架构 {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

运行工具链安装健康检查。

标志：
- `--json` — 每项检查输出一个 NDJSON 对象，而非人类可读输出。
- `--strict` — 除失败外，出现警告也以非零状态码退出。

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

先用 VBC 解释器执行 `.vr` 文件，再用 LLVM AOT 执行。若执行失败、无法确认执行路径或 `stdout` 有任何字节不同，则返回退出码 `3`。

标志：
- `--json` — 输出机器可读的一致性报告。

### `verum inspect <BINARY>` {#verum-inspect}

无需源文件即可读取已编译 Verum AOT 二进制文件中嵌入的 ATS-V `Shape` 清单。

标志：
- `--json` — 打印原始清单 JSON。

### `verum arch <COMMAND>` {#verum-arch}

ATS-V 架构类型系统（Architectural Type System）操作。

子命令：
- `query` — 检查推导出的传递能力表面、`@arch_module` 固定约束以及双向判定（`--json` 输出机器契约）。
- `explain` — 输出 cog 的结构化 `Shape` 数据、反模式发现及修复建议。
- `catalog` — 列出规范的反模式代码（`ATS-V-AP-NNN`）。
- `check` — 解析 `.vr` 文件，提取 `@arch_module(...)` 属性，运行反模式目录检查并报告违规。

### `verum benchmark <COMMAND>` {#verum-benchmark}

跨证明系统运行并比较形式化验证基准测试套件。

子命令：
- `run` — 针对单个系统执行测试套件并输出原始结果。
- `compare` — 跨多个系统运行（`--system` 过滤目标）并输出对比矩阵。
- `metrics` — 列出支持的指标及其 `higher_is_better` 方向。

## 打包与分发 {#packaging}

### `verum package publish` {#verum-package-publish}

发布到注册表。

标志：
- `--dry-run`。
- `--allow-dirty` — 允许在存在未提交更改时发布。

### `verum package search <query>` {#verum-package-search}

标志：`--limit <N>`（默认 10）。

### `verum package install <name>` {#verum-package-install}

标志：`--version <version>`。

### `verum cog precompile` {#verum-cog-precompile}

将本地 cog 预编译为 `.vbca` 归档 — 采用与烘焙标准库相同的全局注册流水线，应用于您的 cog。命令读取 `Verum.toml` 获取 cog 名称和版本，遍历源码树，并将归档写入规范的注册表路径 `target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`。分发预编译 cog 可让消费方在其格式与声明元数据兼容当前工具链时跳过源码重编译。

如果编译器报告未知的归档字段可见性、歧义字符串标识或缺失可调用声明权威（missing callable declaration authority），请使用当前工具链执行 `verum cog precompile --cog-dir <DIR>` 重新构建该声明 cog。源码目录必须包含 `Verum.toml`。重新构建还会针对当前 schema 重新生成编译器元数据缓存。仅编辑版本头无法恢复缺失的字段策略、源码类型等式或捕获所有权信息。请参阅 [归档兼容性](/zh/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)。

标志：
- `--cog-dir <DIR>` — 包含 `Verum.toml` 的 cog 目录（默认：当前目录）。
- `--out <FILE>` — 覆盖输出的 `.vbca` 路径。
- `--target <TRIPLE>` — 编译目标三元组（默认：宿主平台）。
- `--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

验证注册表分发的 `.vbca` 与对其源码执行全新本地预编译的结果是否**逐字节一致** — 用于可重现性与防篡改校验。三种模式：

- **本地模式：** `--source-dir <DIR> --reference-vbca <FILE>`。
- **压缩包模式：** `--source-tar <PATH> --reference-vbca <FILE>`。
- **远程模式：** `<name>@<version> [--registry <URL>]` — 从注册表同时拉取源码压缩包和参考归档，在本地预编译并进行逐字节比对。

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Cog 分发注册表操作。

子命令：`publish`、`lookup`、`search`、`verify`、`consensus`、`seed-demo`。

### `verum stdlib <COMMAND>` {#verum-stdlib}

标准库 `.vbca` 归档与本地 SDK 源码管理。常规 `verum build`、`verum run` 和 `verum test` 命令直接使用二进制文件内嵌的预编译归档，无需相邻的 `core/` 源码树；本地 SDK 源码树仅在源码遍历工具（`verum audit`、LSP 跳转定义、调试器单步调试）中需要。

子命令：
- `check` — 针对所选目标平台的声明对指定的标准库模块执行类型检查。
- `precompile` — 将 `core/` 预编译为 `.vbca` 归档（默认输出到 `target/precompiled-stdlib/runtime.vbca`；可通过 `--stdlib-path` 覆盖源码路径）。
- `install` — 将匹配的 stdlib SDK 源码树安装到 `~/.verum/sdk-<blake3-prefix>/core/`，供源码遍历工具（`verum audit`、LSP、调试器）使用。
- `verify` — 重新计算磁盘上 SDK 的 blake3 摘要并与当前运行编译器内置的归档前缀比对，不匹配时以非零状态码退出。
- `list` — 列出 `~/.verum/` 下已安装的 Verum SDK 源码树，并标出与当前运行二进制文件匹配的版本。

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

检查 `.vbc` / `.vbca` 归档头或字节码载荷。

标志：
- `--raw` — 输出单行 `key=value` 格式，便于脚本解析。
- `--dump-fn <SUBSTRING>` — 转储所有名称包含 `<SUBSTRING>` 的函数的字节码。
- `--string <ID>` — 将字符串表标识符（例如 `CallM` 方法选择器）解析为其名称。

### `verum tree` {#verum-tree}

依赖树。

标志：
- `--duplicates`。
- `--depth <N>`。

## 工作区 {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

在每个工作区成员中运行指定命令。

## 配置 {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` 应用命令行选项后验证 `verum.toml`。如果显式设置了 `debug_info`，命令会显示应用 `-Z codegen.debug_info=<MODE>` 覆盖后的值。未指定时，命令读取 `[profile.dev].debug`，值为 `true` 时显示 `line`，为 `false` 时显示 `none`。对应的 JSON 字段为 `features.codegen.debug_info`。

标志：
- `--json` — 机器可读输出（跨版本保持稳定的 schema）。
- `-Z key=val` — 覆盖受支持的语言功能设置。
- `--tier interpret|aot` — 预览覆盖执行层级后的效果。
- 同样支持所有其他语言特性覆盖选项（`--cbgr MODE`、`--scheduler`、`--no-cubical`、`--no-refinement` 等）。

### `verum config validate` {#verum-config-validate}

在不构建的情况下校验 `verum.toml`。成功时以 0 退出，存在无效值时以非零状态码退出并附带诊断信息（包括针对枚举拼写错误的“did you mean”建议）。

标志：
- `-Z key=val` 与语言特性覆盖选项 — 校验针对合并后的有效配置执行，因此由 CLI 标志引入的不受支持组合也会被一并捕获。

## 证明导出 {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

为单个源文件导出带版本的类型化 IR（`typed-ir`），或为项目导出 OWL 2 函数式语法本体（`owl2-fs`）。外部证明助手目标（`dedukti`、`coq`、`lean`、`agda`、`metamath`）在创建或替换输出文件前会被识别并拒绝，因为精确保持陈述的证明翻译不可用。

`verum export-proofs` 是 `verum export` 的别名，具有相同的格式限制和证明目标拒绝行为——参见[证明导出](../verification/proof-export.md)与[验证 CLI 工作流](../verification/cli-workflow.md)。

标志：
- `--to <FORMAT>` — `typed-ir`（带版本的类型化 AST）或 `owl2-fs`（本体）。
- `[FILE]` — `typed-ir` 必需的源文件；`owl2-fs` 不使用此参数。
- `-o <PATH>` / `--output <PATH>` — 输出文件路径（`typed-ir` 默认为 `<source>.vtir`，`owl2-fs` 默认为 `certificates/owl2-fs/export.ofn`）。
- `--with-provenance` — 在 `<output>.provenance.json` 输出本体溯源辅助文件（记录来源归属，并非经检查的定理；`typed-ir` 不使用此标志）。

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

与 `verum export` 方向相反的入站工具 — 将定理陈述*从*其他证明系统导入到 Verum 中。解析来自 `coq` / `rocq`、`lean4` / `lean` / `mathlib`、`mizar`、`isabelle` 或 `hol` 的源文件，并渲染其中发现的声明。

标志：
- `--from <SYSTEM>` — 源证明系统（见上方列表）。
- `--out <PATH>` — 将渲染输出写入文件，而非 stdout。
- `--format <FORMAT>` — `skeleton`（默认 — 输出 `.vr` 源码）、`json`（面向工具的结构化载荷）或 `summary`（人类可读列表）。

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

将知识库格式导入为 Verum 类型。支持的源格式为 **OWL 2** 函数式语法（`--from owl2-fs`，亦可写作 `ofn`）；导入器会生成一个 `.vr` 文件（默认为 `<input>.vr`，可通过 `-o/--output` 覆盖），将该本体的类与关系建模为 Verum 声明。

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

遍历项目中的 `@extract` / `@extract_witness` / `@extract_contract` 标记，并在 `<DIR>/<decl>.<ext>`（默认 `extracted/`）输出按目标语言划分的程序文件（Verum、OCaml、Lean 或 Coq）。

这是*程序*提取（Curry-Howard 计算内容），不同于为外部证明器输出*证明证书*的 `verum export`。

标志：
- `[FILE]` — 可选的显式 `.vr` 输入文件。若省略，则扫描清单目录下的所有 `.vr` 文件。
- `--output <DIR>` — 输出目录（默认 `extracted/`）。

行为：
- 每个标记都会为每个目标生成一个文件。带有多个 `@extract(<target>)` 属性的声明会为每个目标生成一个文件。
- 任意 `@extract*` 属性上的 `realize="<fn_name>"` 关键字会短路主体合成，并生成一个薄包装器直接委托给指定的原生函数 — 适合将已验证的表面绑定到运行时内建函数。

完整指南请参阅 **[验证 → 程序提取](/zh/docs/verification/program-extraction)**。

### `verum completions <SHELL>` {#verum-completions}

生成 shell 自动补全脚本。

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

支持的 shell：`bash`、`zsh`、`fish`、`powershell`、`elvish`。

## 版本信息 {#version}

### `verum version` {#verum-version}

标志：`--verbose`。

详细输出包括嵌入的 Git 修订版本与脏工作区状态、以 Unix 秒表示的构建时间戳、实际的 Rust 编译器版本以及目标三元组。这些同样是崩溃报告中使用的由应用程序自身持有的字段值。脱离 Git 仓库构建的源码版本会在修订版本与脏状态中报告 `unknown`。

## 语言特性覆盖 {#language-feature-overrides}

所有编译或检查代码的命令（`build`、`run`、`check`、`test`、`bench`、`fmt`、`lint`、`doc`、`repl`、`dap`、`lsp`、`config show`、`config validate`）均接受同一组语言特性覆盖选项：

:::caution{title="verum verify 不在其列"}
`verum verify` 不接受编译特性覆盖选项 — `verum verify --tier interpret file.vr` 会报错退出：`error: unexpected argument '--tier' found`。它采用自身独立的验证参数轴（`--mode`、`--solver`、`--timeout`、`--budget`）；请参阅 [验证 → CLI 工作流](../verification/cli-workflow.md)。
:::

**高层标志：**

| 标志 | verum.toml 等价配置 |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**通用逃生舱口：**

```
-Z <section>.<field>=<value>
```

指向清单中任意点分隔路径的键（例如 `-Z types.cubical=false`、`-Z test.timeout_secs=120`、`-Z safety.mls_level=secret`）。

**优先级**（由低到高）：默认值 < `verum.toml` < 高层标志 < `-Z` 覆盖项。

无效的 `-Z` 键会生成列出所有有效前缀的描述性错误。拼写错误会触发“did you mean”建议。

## 环境变量 {#environment-variables}

```
VERUM_HOME                  # 工具链根目录（默认 ~/.verum）
VERUM_LOG                   # 日志级别（trace|debug|info|warn|error）
VERUM_REGISTRY_TOKEN        # package publish 使用的 bearer 令牌
VERUM_NO_CHECK_CACHE        # 设为 1 以绕过 verum check 持久化 CheckCache
VERUM_STUDIO_HOST           # verum studio / verum-studio 的默认 --host
VERUM_STUDIO_PUBLIC_ORIGIN  # Studio 反向代理使用的逗号分隔 --public-origin 列表
VERUM_STUDIO_TOKEN          # 预共享的 Studio 会话令牌（>= 24 个字符）
```

SMT 路由遥测通过 `verum build --smt-stats` 或 `verum.toml` 中的 `[verify].enable_telemetry` / `[verify].persist_stats` 配置，而非通过环境变量配置。

`verum package publish` 会优先于凭据文件读取 `VERUM_REGISTRY_TOKEN`。认证与发布要求请参阅 [Cog 包](/zh/docs/tooling/cog-packages#publishing)。

## 另请参阅 {#see-also}

- **[工具链 → CLI](/zh/docs/tooling/cli)** — 面向使用场景的概览。
- **[验证 → 渐进式验证](/zh/docs/verification/gradual-verification)** — verify `--mode` 策略说明。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` 内部机制。
