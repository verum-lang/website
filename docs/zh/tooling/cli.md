---
sidebar_position: 1
title: "命令行界面 (CLI)"
description: "Verum 文档：命令行界面 (CLI)。"
locale: "zh"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/zh/docs/tooling/cli"
---

# `verum` — 命令行界面 {#verum-command-line-interface}

`verum` 二进制文件是自包含的：编译器、解释器、链接器、包管理器、LSP 服务器与格式化工具集于同一可执行文件中。它提供以下子命令。

## 快速开始 — 任务到命令速查 {#task-to-command}

| 目标 | 命令 |
|---|---|
| 创建新项目 | `verum new my_app`（或 `--template cli-app` / `web-api` / `library`） |
| 快速运行单个 `.vr` 文件（Tier 0 解释器） | `verum run --interp src/main.vr` |
| 仅执行类型检查而不构建二进制文件 | `verum check` |
| 使用 SMT 消解精化与契约 | `verum verify`（默认为 `--mode proof`） |
| 运行 `tests/` 下的单元测试与属性测试 | `verum test`（或 `verum test --interp --filter <substr>`） |
| 构建经过优化的原生 AOT 二进制文件（Tier 1） | `verum build --release` |
| 在 CI 中执行格式化与静态检查 | `verum fmt --check && verum lint --deny-warnings` |
| 启动可视化 Studio IDE | `verum studio` |

### 可运行的 CLI 目标 {#runnable-cli-target}

将此文件保存为 `src/main.vr`（或直接传递给 `verum run --interp`），即可对 `verum check`、`verum run --interp`、`verum build` 与 `verum test` 进行冒烟测试：

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## 项目生命周期 {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## 构建、运行与测试 {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` 默认使用解释器。使用 `verum run` 或 `verum run ./my-project` 运行项目时，会读取清单中的 `[codegen].tier`（默认值为 `"aot"`）。传递 `--interp` 或 `--aot` 可显式选择后端；`--tier interpret` 与 `--tier aot` 为等效的命名选择器。`--release` 会更改构建设置，而不会覆盖所选后端。优先级与配置详见[执行模式](/zh/docs/architecture/runtime-tiers#selecting-the-execution-mode)。

显式指定的解释执行文件会选择自身的入口点，即使编译器复用了缓存的字节码也是如此。如果项目中有多个模块声明了 `main`，请指定包含目标入口的文件。详见[入口点](/zh/docs/getting-started/project-structure#entry-points)。

### 脚本调用 {#script-invocation}

**单文件脚本**使用 `#!` shebang 行或内联 `// /// script` 元数据块，以便在不包裹 `fn main()` 的情况下支持顶层语句。直接调用 `verum file.vr`（不带 `run` 子命令）与 `./file.vr` 直接执行均要求第 0 字节处带有 `#!` shebang，并默认采用解释器。若要将脚本编译为原生代码，请使用 `verum run --aot file.vr`（或在 `// /// script` 中设置 `[profile] tier = 1`）；脚本头部同样会启用脚本解析。快速单行脚本或管道可使用 `verum -e '<code_or_expr>'` 或通过 `verum -` 从标准输入读取源码。

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # 操作系统级 shebang 执行（需先 chmod +x）
$ verum hello.vr                # 裸调用，不带 `run`（需要 #!）
$ verum -e '21 * 2'             # 内联表达式（自动输出 42）
$ echo 'print(42);' | verum -   # 从标准输入执行脚本
```

缺少 shebang 的 `.vr` 文件必须使用显式的 `verum run` 形式——裸简写会给出可操作的提示，指回 `verum run`。完整契约、frontmatter 架构与退出码传播见 **[快速入门 → 脚本模式](/zh/docs/getting-started/script-mode)**。

#### 权限标志 {#permission-flags}

使用显式的 `verum run` 形式为脚本设置权限标志。这些标志会扩充 frontmatter 中的声明：

```bash
verum run --allow=<scope>[=<target>] script.vr  # 添加单个授权
verum run --allow-all script.vr               # 全量授权集合
verum run --deny-all script.vr                # 空授权集合
```

`--allow` 可重复指定：`--allow=net=api.example.com:443 --allow=fs:read=./data` 会同时启用这两项。`--allow-all` 与 `--deny-all` 互斥，且会覆盖重复指定的 `--allow` 标志。

在裸调用 `verum script.vr ...` 中，文件名之后的参数会传递给脚本。设置运行器标志时请使用 `verum run`。

即使没有 frontmatter，显式权限标志也会安装策略。显式空权限数组与 `--deny-all` 会选择强制空授权；同时省略声明和标志则保留传统的无限制执行。权限模式与授权内容都会计入 VBC（Verum 字节码）与 AOT 缓存标识。

文件系统授权 `fs:read` 与 `fs:write` 已实现严格分离并支持词法路径规范化，`env` 授权门控读取、写入及 `env.vars()` 枚举，`net` 授权支持 `*.domain` 通配符子域名。运行时边界表之外的未分类原始 FFI 符号仍会绕过 FFI 门控，且这些运行时控制不能替代针对不受信任代码的操作系统级隔离。详见[脚本权限与强制执行限制](/zh/docs/getting-started/script-mode#enforcement-limits)。

`verum test` 与 `verum bench` 构成面向开发者的测试界面——包括带集成缩减（shrinking）的基于属性测试、参数化测试、确定性种子回放、CI 输出格式（JUnit / TAP / SARIF）以及 Criterion 风格的时间预算基准测试。完整指南见 **[工具链 → 测试](/zh/docs/tooling/testing)**；基于属性测试（PBT）的深入介绍见 **[工具链 → 属性测试](/zh/docs/tooling/property-testing)**。

## 标准库编译 {#standard-library-compilation}

要在开发期间检查单个模块，请传入其限定文件模块名。编译器会针对目标平台选定的完整源码树解析导入，并对所命名模块的函数体进行类型检查。

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

默认情况下，检查使用宿主机平台。使用 `--target` 可为不同平台选择由 `@cfg` 启用的声明与函数体。例如，你可以在 macOS 上检查 Linux 源码。

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

被目标平台排除的模块会导致检查失败。源码检查不会发布归档文件，也不会运行目标代码。

要检查所有模块并生成归档文件及其元数据，请运行完整构建。

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` 限制独立源码准入工作线程的数量。使用 `1` 可进行顺序准入；省略该选项则使用编译器默认的可用并行度。零和非整数计数会被拒绝。该工作线程预算并不会并行化所有编译阶段。每个工作线程拥有各自的推断状态，而声明则通过不可变的项目快照共享。源码诊断保留其原始顺序，并指向所选源码树中的文件。当一个方法失败时，编译器会继续检查同一实现中的其他活跃方法。每条诊断都指向导致该错误的对应方法。

当多个模块报告同一个相关源码范围时，失败摘要会列出其文件、行号、诊断码（若可用）以及受影响的模块数量。例如，多个字段访问错误可能共同指向同一个可见性声明。每条单独的错误仍会标明编译器所拒绝的具体使用位置。

任何源码准入失败都会阻止归档发布。成功的正式调用会写入归档文件、类型元数据、符号图及其验证回执。若提供了 `--target`，它必须与归档生成器的构建目标一致。

`Modules with unavailable operations` 统计编译器在其中发现不可用内建函数（intrinsic）或元函数的不同源码模块数。一个归档成员中可包含多个源码模块。即使该计数非零，构建仍可发布归档。执行流到达所报告的操作时会触发 panic。

配合 `--verbose` 时，`verum stdlib precompile` 会在发布后向标准错误输出一行报告。去掉前缀 `[stdlib-unavailable] `（含尾部空格），即可将其余部分解析为 JSON。`affected_modules` 字段给出上述计数。`operations` 中的每一项标明源码 `module`、其源文件中的从零开始的字节偏移 `offset`、所在 `function`（或 `<top-level>`）以及 `operation`。空数组表示编译器在本次构建中未发现此类位点。请运行项目以检查其实际使用的代码路径。

构建 Rust 工具链时，将 `VERUM_PRECOMPILE_THREADS` 设为相同的正整数工作线程数即可控制自动标准库编译。该调度设置不会使过期的归档生效，也不会禁用任何语义检查。

## 架构查询与层级一致性 {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # 这段代码允许做什么？
verum diff-tiers FILE [--json]        # 两个执行层级对其结果是否一致？
```

**`verum arch query`** 回答了 ATS-V-2“推断优先”准则下面向机器的问题：模块的*推断*能力表面（行多态求解且具传递性——辅助函数的 `Network` 会通过调用图传达到模块表面，而挂载的被调用方会跨模块边界解析）、`@arch_module` *钉选（pin）*（若已声明），以及两者之间的双向判定——**越权升级（escalations）**（代码超出了钉选范围）与**冗余权限（dead rights）**（已钉选但从未行使）。每个函数的摘要均携带其开放行变量（具名的带能力参数），而未解析的局部调用会被*显式呈报，绝不猜测*。`--json` 输出编码智能体在 ask → patch → diff 循环中消费的只追加（append-only）机器模式；每个原子项都带有其来源（`computed`，或外部钉选与协议 `@max_shape` 声明的引用出处）。

**`verum diff-tiers`**会运行程序两次。请使用相同的输入，并隔离两次运行的写入操作。只有在两条执行路径均已确认、两个进程都以 `0` 退出且 `stdout` 逐字节一致时，结果才为 `identical`。否则命令会报告 `DIVERGENT` 并以 `3` 退出。`--json` 报告中的 `reason` 给出原因，各次运行的 `route` 给出实际执行路径。若输出不同，报告还会列出首次出现差异的行号和字节偏移量。

## 二进制形态清单 {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # 该二进制文件声称能做什么？
```

每个 AOT 二进制文件都内嵌一份**形态清单（shape manifest）**：一个带有魔数标签的 JSON 块，记录架构版本、构建工具链以及由编译器判定的程序能力表面（包含钉选与推断结果）。`verum inspect` **无需编译器**即可将其读回——适用于任何地点、任何 Verum 二进制文件——从而使已部署的制品在构建多年后仍能回答“你被允许做什么？”。非 Verum 二进制文件会被诊断并拒绝（退出码 1），绝不猜测。

## 验证与分析 {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` 运行两个协同引擎：一条快速文本扫描路径（20 条规则——Rust 习惯残留、缺失上下文声明、CBGR（基于能力与代际的引用）热点路径等）以及一条 AST 驱动路径（精化类型与其他依托结构化证据的 Verum 独有规则）。内置规则集见 **[参考 → Lint 规则](/zh/docs/reference/lint-rules)**，引擎设计见 **[架构 → Lint 引擎](/zh/docs/architecture/lint-engine)**，pre-commit / CI / 迁移方案见 **[实战指南 → Linter 配方](/zh/docs/cookbook/linter-recipes)**。

各验证模式映射至 **[验证 → 渐进式验证](/zh/docs/verification/gradual-verification)** 中记录的策略。

### 审计子命令 —— `verum audit` {#audit-subcommands}

`verum audit` 是全项目范围的信任边界工具。它提供 **52 个门控（gate）**（按九个分段组织的 51 个独立门控加上 `--bundle` 聚合器），以及门控修饰标志（`--no-coord`、`--docker`、`--backend` 与 `--strict`）。每个门控同时输出人类可读文本和结构化 JSON（位于 `target/audit-reports/*.json` 下）；JSON 受 `schema_version` 钉选以供归档使用。谓词级形式化定义见[验证 → 可信度门控](../verification/soundness-gates.md)；工作流程见[ATS-V → 审计协议](../architecture-types/audit-protocol.md)。

#### 内核可信度分段（13 个门控） {#kernel-soundness-band-13-gates}

| 标志 | 验证内容 |
|------|----------|
| `--kernel-rules` | 可信基础推理规则列表（每条规则一行并附引文） |
| `--kernel-recheck` | 针对可信基础重新检查项目中的每一条定理 |
| `--kernel-soundness` | 检查抽象规则清单并导出 Lean 与 Coq 模式文件。报告会列出不支持的操作与缺失的模型判定。外部工具执行与 Rust 对应关系具有独立证据。 |
| `--trust-extension-report` | 列出每条规则的模式状态、未验证框架引用、显式公理引入（admission）、可执行拒绝或缺失的模型判定。[框架公理](/zh/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | 在各自导出结果上运行 Lean、Coq 与 Isabelle。Lean 与 Coq 检查受支持的规则模式；Isabelle 覆盖结构化片段。`SchemaElaborated` 结果表示工具接受了其生成的模式。`--backend` 选择证明器，`--strict` 要求所选的每个证明器均可用。[外部证明器验证](/zh/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | 将规范证书测试集分别通过 Rust 与 Lean 可执行文件运行，并逐一比较其接受/拒绝决策。[差分 Lean 检查器](/zh/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | `kernel_v0` Verum 自举清单与文件系统的对照 |
| `--kernel-intrinsics` | 内核内建函数注册表——每一项 `kernel_*` 派发条目 |
| `--kernel-discharged-axioms` | 内建函数证据清单；`structural_only`，零证明消解（discharge），存在未验证义务时返回非零 |
| `--differential-kernel` | 针对规范 24 证书测试集的 N 路一致性门控。将每份证书通过默认内核注册表——Slot A（双向类型检查 + WHNF）、Slot B（基于闭包与层索引引用的按求值归一化 NbE）、Slot C（清单驱动的元可信度验证器）——运行，并断言一致接受/拒绝。与 `--differential-lean-checker` 互补：后者将可信基础内核与跨语言的独立 Lean 重实现对比；本门控在同一进程内以同一测试集对比三种结构截然不同的算法。见 [three-kernel-differential](/zh/docs/architecture/three-kernel-differential)。 |
| `--differential-kernel-fuzz` | 基于规范测试集种子名录的属性突变模糊测试。每次迭代选取一个种子，从 11 种变体的语法中采样一条长度为 1–3 的突变链（宇宙层级提升、子项交换、绑定域重写、应用注入、自由变量替换），施加突变后通过默认内核注册表（Slot A / B / C）运行突变体。发现分歧时通过贪心单元素移除自动缩减至最小失败用例。审计报告包含按突变类型命中数 + 按种子命中数 + 链长分布，从而使采样偏差在门控通过时也可观测。见 [property-fuzz](/zh/docs/architecture/property-fuzz)。 |
| `--reflection-tower` | 声明的足迹（footprints）与有限反射样本；属于结构性诊断，而非定理证明 |
| `--codegen-attestation` | 按 Pass 划分的代码生成内核消解状态 |

#### ATS-V（架构即类型）分段（6 个门控） {#ats-v-architectural-types-band-6-gates}

| 标志 | 验证内容 |
|------|----------|
| `--arch-discharges` | 46 项反模式目录（`ATS-V-AP-001`..`ATS-V-AP-046`） |
| `--arch-coverage` | 注解密度 + 缺失 Shape 报告 |
| `--arch-corpus` | 按生命周期统计已注解 cog 的清单 |
| `--counterfactual` | 针对 Shape 的非破坏性反事实场景测试集 |
| `--adjunctions` | 架构伴随（adjunction）检测（4 组规范对） |
| `--yoneda` | 依据 ATS-V 规范 §20.7 的米田（Yoneda）等价检查器 |

#### 框架与引文分段（10 个门控） {#framework-citation-band-10-gates}

| 标志 | 验证内容 |
|------|----------|
| `--framework-axioms` | 分组列出每一处 `@framework(name, "citation")` 标记 |
| `--framework-conflicts` | 已知不兼容的框架配对 |
| `--framework-soundness` | 按公理划分的 K-FwAx 分类（`sound` / `trivial-placeholder`） |
| `--foundation-profiles` | 按 cog 划分的基础设施配置（Foundation）清单 |
| `--accessibility` | 缺少 `@accessibility(λ)` 的 enact / EpsilonOf |
| `--soundness-iou` | 按类别列出未解决规则，区分显式公理引入、未验证引用、不支持操作以及模型外原生检查 |
| `--dependent-theorems <axiom>` | 用于评估下游影响的应用图遍历器 |
| `--apply-graph` | 依赖解析与未验证定理清单；解析成功并不代表证明了应用 |
| `--bridge-discharge` | 遍历证明体中的 `apply kernel_*_strict(args)` 调用，并通过 `verum_kernel::dispatch_intrinsic` 重放字面量参数调用 |
| `--bridge-admits` | 桥接标记公理引入及其引文欠条（IOU） |

#### 卫生性与相干性分段（7 个门控） {#hygiene-coherence-band-7-gates}

| 标志 | 验证内容 |
|------|----------|
| `--hygiene` | 自指表层形式分类（因式分解报告） |
| `--hygiene-strict` | 拒绝自由函数中的原始 `self`（CI 门控） |
| `--coord` | 按定理划分的 `(Framework, ν, τ)` MSFS 坐标（仅坐标模式，跳过依赖审计） |
| `--coord-consistency` | 按定理划分的所引坐标上确界（supremum）门控 |
| `--coherent` | 按定理划分的 `@verify(coherent*)` α-证书 ⟺ ε-证书状态 |
| `--epsilon` | 按 ε-原语分组列出每一处 `@enact(epsilon = …)` 标记 |
| `--proof-honesty` | 按定理划分的证明体形态分类 |

#### 跨格式与导出分段（3 个门控） {#cross-format-export-band-3-gates}

| 标志 | 验证内容 |
|------|----------|
| `--round-trip` | 按定理划分的 108.T 往返转换状态（Decidable / SemiDecidable / Undecidable） |
| `--cross-format` | 跨格式覆盖矩阵（Lean / Coq / Dedukti / Metamath / Isabelle） |
| `--owl2-classify` | OWL 2 子类闭包 + 循环 / 不相交性违规 |

#### 机械化与覆盖率分段（6 个门控） {#mechanisation-coverage-band-6-gates}

| 标志 | 验证内容 |
|------|----------|
| `--htt-roadmap` | Lurie HTT 机械化覆盖率状态 |
| `--ar-roadmap` | Adámek-Rosický 机械化覆盖率状态 |
| `--manifest-coverage` | 审计每一个 `verum.toml` 清单字段并报告其编译器接入状态（`load-bearing` / `partial` / `forward-looking`） |
| `--mls-coverage` | 审计 `.vr` 源码中的多级安全（MLS）覆盖率（`@declassify` 边界、密级函数与参数以及汇上下文消费方） |
| `--verify-ladder` | 按 cog 枚举验证策略阶梯（ladder） |
| `--ladder-monotonicity` | 验证阶梯上的 ν-序数单调性检查 |

#### 工具链分段（2 个门控） {#tooling-band-2-gates}

| 标志 | 验证内容 |
|------|----------|
| `--proof-term-library` | 规范证明项示例清单 |
| `--signatures` | 跨格式往返签名审计 |

#### 门控修饰标志 {#gate-modifier-flags}

以下标志用于修饰特定审计模式，而非作为独立审计门控：

| 标志 | 修饰对象 | 效果 |
|------|----------|------|
| `--no-coord` | 裸调用 `verum audit` | 跳过裸调用 `verum audit` 在依赖审计之外默认运行的按定理坐标检查；当指定任何具体审计门控标志时会被忽略。 |
| `--docker` | `--cross-format-roundtrip` | 在容器镜像内部而非宿主机 `PATH` 二进制文件中运行外部证明工具（等价于 `VERUM_FOREIGN_TOOL_BACKEND=docker`）。 |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | 选择要调用的证明器后端（可重复指定；默认为 `all`）。 |
| `--strict` | `--external-prover-replay` | 在证明器不可用以及硬错误时均使该门控失败。 |

#### 预编译标准库与注册表分段（4 个门控） {#precompiled-stdlib-registry-band-4-gates}

| 标志 | 验证内容 |
|------|----------|
| `--stdlib-layers` | 针对嵌入式标准库归档的 runtime / proof / meta 分层分类 |
| `--proof-archive` | 解码嵌入式归档的 `theorems` 表并重新检查每条消解回执 |
| `--cross-format-roundtrip` | 逐定理 Coq / Lean 4 导出及外部工具往返检查 |
| `--attribute-registry` | 导出编译器识别的每一个属性及其作用目标与元数 |

#### 领域专用派发器分段 {#domain-specific-dispatcher-band}

专用派发器通过现有的能力路由器基础设施（不引入新的 FFI 表面）路由特定形态的谓词，并生成映射到验证判定的结构化结果。这些派发器会自动运行，而不是由单独的 `verum audit` CLI 标志触发（`verum audit` 没有 `--count-o-dispatch` 选项）：

| 派发器 | 路由 |
|--------|------|
| `verum_smt::count_o_dispatch` | 精化受限上下文中的 OWL 2 `count_o_unbounded` 谓词 → SMT 有限模型查找（见[验证 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)）。 |

#### 聚合器（1 个门控） {#aggregator-1-gate}

| 标志 | 验证内容 |
|------|----------|
| `--bundle` | 聚合已配置的审计；汇总结果并非语料库中每一条定理的证明证书 |

`--format plain`（默认）输出人类可读文本。`--format json` 输出适合 CI 仪表盘及 `audit-reports/*.json` 归档的稳定机器可解析模式。每个子命令可单独传入（如 `verum audit --framework-axioms`）；请检查捆绑报告以确认实际包含的门控。

内建函数、反射与应用图证明门控将结构性证据与证明状态分开报告。当仍存在未验证的义务时，它们返回非零值。无论正面诊断还是参考文献条目，均不构成原生证明项。见[证明诚实性审计](../verification/proof-honesty.md)。

### 验证性能分析与预算 —— `verum verify` {#verification-profiling--budgets}

默认为 `--mode proof`。`thorough` 和 `certified` 分别选择对应的策略。验证单个文件时，`compare`、`cubical` 和 `dependent` 也走证明流程。项目的 `runtime` 模式只做检查，不证明契约。 文件报告和退出码详见[验证指南](../verification/cli-workflow.md)。

| 标志 | 用途 |
|------|------|
| `--profile` | 分别显示分析、证明准备和验证所用的时间。 |
| `--profile-obligation` | 启用 `--profile`，按耗时从长到短列出最多 10 项检查，包括失败的检查。 |
| `--budget DURATION` | 设置项目时间预算，可用 `120s`、`2m`、`1h` 或纯数字表示秒数。指定 `FILE` 时，命令会发出警告并忽略预算。项目验证单独使用 `--mode runtime` 且不进行比较时，CLI 输出纯文本，忽略 `--budget` 和 `--export`。 |
| `--export PATH` | 启用 `--profile` 并保存 JSON 报告。检查单个文件时可运行 `verum verify src/main.vr --export report.json`。项目报告用 `files[].status` 记录每个文件的结果。证明策略通常记录在 `mode` 中。若 `mode` 为 `compare`，则证明策略记录在 `comparison_strategy` 中。 |
| `--distributed-cache URL` | S3 / Redis 共享证明缓存（如 `s3://bucket/verify-cache`）。 |
| `--verify-profile NAME` | 从项目 `verum.toml` 的 `[verify.profiles]` 中选择配置。 |
| `--diff GIT_REF` | `--diff` 列出的变更文件不保证是唯一的验证对象。需要单独验证一个文件时，请指定其路径。 |
| `--dump-smt DIR` | 将每条 SMT-LIB 查询转储至 `DIR/<function>-<idx>.smt2`。 |
| `--check-smt-formula FILE` | 将原始 `.smt2` 文件派发给已配置的求解器；输出 `sat/unsat/unknown`。忽略 `FILE` 位置参数。 |
| `--solver-protocol` | 在 stderr 上记录每次求解器收发，前缀为 `[→]` / `[←]`。 |
| `--lsp-mode` | `--lsp-mode` 或 `VERUM_LSP_MODE` 以每行一条 JSON 的形式输出诊断。`--export` 和常规退出码仍然有效。 |
| `--interactive-tactic` | 打开与 `--interactive` 相同的项目交互会话。请省略 `FILE`。 |
| `--smt-proof-preference FORMAT` | 检查格式名称（默认为 `verum-native`，也可以选择 `canonical` 或 `alethe`），不写出证书。 |
| `--closure-cache` | 在项目中，`--closure-cache` 请求缓存定理的验证结果。`--closure-cache-root PATH` 还指定缓存目录。请使用相同的[输入](../tooling/incremental-cache.md)进行比较，并在确认缓存命中后再判断是否由缓存带来提速。 |
| `--closure-cache-root PATH` | 指定项目定理缓存目录，同时启用 `--closure-cache`。 |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) 单独运行项目的策略调度器。查看 `theorems[].verdict`。`open` 和 `timeout` 表示失败。`dispatch_pending` 在 `thorough` 和 `certified` 下表示失败，对其他策略只作提示。只有 `closed` 表示调度器完成了该证明义务。如果声明的策略包含 `thorough` 或 `certified`，每条待处理的定理只计入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 为正时退出码为 `105`。`hard_failures = open + timeout + pending_strict`。 |
| `--ladder-format plain\|json` | `--ladder` 的输出格式。JSON 适合 CI / IDE 消费。 |

`[verify]` 中的清单等价配置：`total_budget`、`slow_threshold`、`distributed_cache`、`cache_dir`、`cache_max_size`、`cache_ttl`、`profile_slow_functions`、`profile_threshold`、`profiles.<name>.*`。CLI 标志始终覆盖清单设置。

## 策略目录 {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

展示规范的 15 组合子目录及 12 条代数定律。供 IDE 补全、文档生成器与 CI 形态钉选使用。完整指南见 **[工具链 → 策略目录](/zh/docs/tooling/tactic-catalogue)**。

## 证明起草 {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

为当前聚焦的证明状态提供经排序的下一步策略建议。用于驱动 LSP / REPL 悬停面板。完整指南见 **[工具链 → 证明起草](/zh/docs/tooling/proof-drafting)**。

## 证明修复 {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

其中 `<K>` 为以下之一：`refine-depth`、`positivity`、`universe`、`fwax-not-prop`、`adjunction`、`type-mismatch`、`unbound-name`、`apply-mismatch`、`tactic-open`。

面向强类型证明 / 内核失败的结构化修复建议引擎。完整指南见 **[工具链 → 证明修复](/zh/docs/tooling/proof-repair)**。

## 闭包哈希增量缓存 {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

按定理闭包哈希缓存（`target/.verum_cache/closure-hashes/`）的检查与控制界面。`verum verify --closure-cache` 标志是生产环境的读写器；本子命令用于临时检查与 CI 脚本。完整指南见 **[工具链 → 增量缓存](/zh/docs/tooling/incremental-cache)**。

## 外部系统定理导入 {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

读取 Coq / Lean 4 / Mizar / Isabelle 源文件，并生成一份 Verum `.vr` 骨架文件，为每条导入的定理生成一条以 `proof by axiom;` 承认的声明，并通过 `@framework(<system>, "<source>:<line>")` 溯源回原文件。请注意，`verum export` 当前会拒绝外部证明目标（`coq`、`lean`、`dedukti`、`agda`、`metamath`）；完整工作流及 `axiom` 骨架注意事项见 **[工具链 → 外部系统导入](/zh/docs/tooling/foreign-import)**。

## LLM 策略协议 {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF 风格的故障闭合（fail-closed）LLM 证明提议器。LLM 可为聚焦的目标提出策略序列，但在提交之前，内核会重新检查每一步——任何一步被拒绝都会丢弃整个提议。每次调用都会以模型 ID + 提示词哈希 + 补全哈希为键记录在只追加审计追踪中，从而可从日志中复现该证明。完整指南见 **[工具链 → LLM 策略协议](/zh/docs/tooling/llm-tactic)**。

## 证明 REPL {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

用于证明 REPL 状态机的非交互式批处理驱动器。应用策略、使用 `undo` / `redo` 导航、请求提示，并将证明树导出为 Graphviz DOT——全部通过 shell 完成，每一步均提供完整的内核级反馈。任何内核拒绝都会返回非零退出码（对 CI 友好）。完整指南见 **[工具链 → 证明 REPL](/zh/docs/tooling/proof-repl)**。

## Cog 分发注册表 {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

这些命令维护一个本地 JSON 验证清单目录。`publish` 与 `verify` 会根据信封中存储的哈希字符串重新计算链哈希。它们不会对源文件或构建输出计算哈希、认证证明声明（attestations），或确立可复现性。

在已存在的名称和版本处，记录的链哈希若不同将被拒绝。相同的链哈希将被作为空操作接受，即使提交的描述、标签或证明声明有所不同，已存储的清单也保持不变。`consensus` 会跨文件系统根目录比较记录的链哈希。

关于这些命令及其限制，见[本地 cog 清单注册表](/zh/docs/tooling/cog-registry)。源码归档发布使用独立的 [cog 包工作流](/zh/docs/tooling/cog-packages)。

## SMT 证书回放 {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT 证书检查与适配器报告。仅内核适配器会检查完整性与结构；它并不确立逻辑有效性，也不会将求解器从可信计算基中移除。不支持外部推理回放适配器。两条回放命令都会输出报告并在缺少证明权威时失败，包括未指定 `--require-consensus` 的交叉检查。结果含义与限制见 [SMT 证书检查](/zh/docs/tooling/cert-replay)。

## 持续基准测试 {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

与 Coq / Lean4 / Isabelle / Agda 在九项规范指标（内核代码行数、编译速度、内存峰值、跨格式导出覆盖率、策略库覆盖率、信任分散度、LLM 策略接受率等）上的正面对比表面。Markdown 输出会高亮标注每项指标的领先单元格。完整指南见 **[工具链 → 持续基准测试](/zh/docs/tooling/benchmarking)**。

## 论文文档自动生成 {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

遍历项目中的每一处 `theorem`、`lemma`、`corollary` 与 `axiom` 声明（若传入 `--public` 则仅遍历 `public` 声明），直接从语料库渲染 Markdown / LaTeX / HTML。消除双重来源问题（`paper.tex` + Verum 语料库）：语料库本身就是论文草稿。完整指南见 **[工具链 → 自动论文生成器](/zh/docs/tooling/auto-paper)**。

## 性能分析 —— `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

第一条命令统计当前 cog 的检查耗时。第二条命令检查单个文件并将打印出的同一份报告保存下来。最后一条将静态成本模型限定到所命名的函数。项目级报告会用模块名限定函数名，从而使两个同名的函数仍可区分。

使用编译器计时信息来排查缓慢的检查。使用 CBGR 模型检查引用并选择需要基准测试的目标。运行时执行与证明验证各自拥有独立的度量。

## 文档与诊断 {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # 例如 verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # 验证后端
verum smt-stats [--json] [--reset]     # 上一会话的路由遥测数据
```

`verum explain` 接受与诊断输出完全一致的错误码——即 `error<E400>: type mismatch` 中的 `E400`。前缀 `E` 是可选的，因此 `verum explain 400` 同样有效。错误码按出错类别分段：

| 号段 | 含义 | 示例 |
|------|------|------|
| `E0xx` | 解析 | `E001` 意外词元（unexpected token） |
| `E1xx` | 名称解析 | `E100` 未定义变量（undefined variable），`E102` 参数数量错误（wrong arity） |
| `E2xx` | 模块 | `E201` 循环导入（circular import） |
| `E3xx` | 内存与生命周期 | `E305` 未初始化值（uninitialized value），`E310` 移动后使用（use after move） |
| `E4xx` | 类型 | `E400` 类型不匹配（type mismatch），`E404` 未知成员（unknown member）、未解析类型或缺少协议实现 |
| `E5xx` | 验证 | `E502` 精化谓词为假（refinement predicate false） |
| `E6xx` | 上下文 | `E600` 未提供上下文（context not provided） |
| `E8xx` | FFI | `E800` 外部调用约定（foreign call convention） |
| `E9xx` | 内部错误 | `E900` 内部编译器错误（internal compiler error） |

运行 `verum explain E404` 可查看如何修正记录字段以及如何为空列表指定元素类型。对于拼写错误的记录字段，诊断信息会指向该标签。编译器会考虑所选类型上的可见字段，并在多个名称同样接近时省略修改建议。

使用 `--stdin-filepath` 从标准输入运行草稿时，诊断信息显示编译器实际检查的文本。磁盘上的文件保持不变。如果某个位置可能对应同一会话中的多个不同修订版本，编译器会输出位置而不附带源码摘录。

失败的项目检查会输出一份汇总。不同行上的两条错误仍会保留各自的位置，即使它们的报错信息相同。

诸如 `source dependencies changed while loading` 的消息会指明其早期类型检查曾依赖另一套模块注册表的声明。请在消息中查看发生变化的查找项、模块别名或目录。冲突声明意味着在同一限定名下提交了两个定义。对于冲突的可调用声明，`--interp`（Tier 0）与 `--aot`（Tier 1）在人类可读（`pretty`）和结构化（`--format json`）诊断输出中都会同时报告两处物理源码位置 `file:line:column`，且冲突的可调用名称仅引用一次、不暴露内部函数标识符。编译器会拒绝复用任一不一致的结果。若在干净项目中发生此情况，请在错误报告中附上导入语句、目标平台、CLI 版本以及完整诊断信息。

请保留所有前导零。`verum explain E0801` 用于解释在为原生构建特化泛型代码时发生的失败。请检查第一条消息以获取具体类型及任何所需协议。如果它报告无效的字节码范围，请使用当前编译器重新构建受影响的库。`E801` 指 ABI 不匹配，而 `E613` 标识未声明的上下文需求。

如果原生编译在检查运行时类型或释放（drop）值时失败，消息可能会指明函数、VBC 指令和寄存器。指令索引在该函数内从零开始计数。例如，`IsType` 在运行时测试值的标识。缺失标识意味着编译器无法确定如何在目标平台上执行该测试。报告时请附上完整消息和目标平台。当存在源码位置时，可利用它进行导航跳转。

对于强类型回调，`CallClosureTyped` 会标出调用点及持有该回调的寄存器。如果编译器为该调用选定了特定函数，消息中也可能将其命名为生产者（producer）。未解析的签名意味着编译器无法为原生代码确立该回调的完整类型。报告此错误时请附上回调声明以及调用点所使用的类型。

## 崩溃报告 {#crash-reports}

工具链会将 panic 与致命信号捕获为结构化报告，保存在 `~/.verum/crashes/` 下。完整工作流见 **[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**；相关命令如下：

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## 交互式工具 {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio`（别名 `verum playground`）默认绑定 `--host 127.0.0.1` 与 `--port 0`（自动选择临时端口）。在远程节点、局域网/VPN 或 HTTPS 反向代理后托管时，请配置 `--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`）以及可选的预共享 `--token`（`VERUM_STUDIO_TOKEN`，不少于 24 个非空白可打印字符）。Bearer 令牌认证始终强制启用；绑定到回环之外时请通过 HTTPS 反向代理、WireGuard/Tailscale 或 SSH 端口转发终结 TLS。详见 **[Verum Studio — 本地与远程节点托管](./studio.md#local-and-remote-node-hosting)**。

## 打包 {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog 预编译与可复现性（`verum cog`） {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` 将本地 cog 的源码树（来自 `--cog-dir` 或当前目录的 `Verum.toml`）编译为 `.vbca` 归档，除非通过 `--out` 覆盖，否则输出至 `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`。

`verum cog reproduce` 用于验证参考 `.vbca` 归档与本地预编译其源码的结果是否逐字节一致。它支持三种模式：本地源码树（`--source-dir` + `--reference-vbca`）、本地源码 tarball（`--source-tar` + `--reference-vbca`），或远程注册表规格（`<name>@<version> [--registry URL]`）。传入 `--keep-workdir` 可在比较完成后保留临时构建目录。

## 工作区 {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## 架构类型系统（`verum arch`） {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

这些命令在提供人类友好 CLI 输出的同时，也为编码智能体提供结构化的机器可读界面（双受众设计）：

| 子命令 | 展示内容 |
|---|---|
| `query`   | “该路径下的代码允许做什么？”——推断出的能力表面（行多态求解、可传递）、`@arch_module` 钉选以及两者之间的判定。`--json` 是只追加（append-only）的机器契约。 |
| `explain` | 面向 cog 的结构化架构类型信息：`Shape` + 反模式违规 + 修复建议。 |
| `catalog` | 带有稳定编码 `ATS-V-AP-NNN` 的反模式目录，共 46 项（`ATS-V-AP-001`..`ATS-V-AP-046`）。等价于过滤至目录表的 `verum audit --arch-discharges`。 |
| `check`   | 检查单个 `.vr` 文件上的 ATS-V 不变量：解析文件，遍历每条模块声明，读取 `@arch_module(...)`，运行目录检查并报告违规。未标注该注解的模块将空洞通过（vacuously）。 |

内核推理规则清单请使用 `verum audit --kernel-rules`。目录本身见 **[架构即类型 → 反模式概览](/zh/docs/architecture-types/anti-patterns)**。

## Cubical / HoTT 原语（`verum cubical`） {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

强类型 Cubical / HoTT 原语清单（Path / Refl / J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence 以及另外 7 项）、计算规则注册表和面公式（face-formula）验证器。这是 Verum 中基础中立（foundation-neutral）立方类型论的架构基础。见 **[工具链 → Cubical](/zh/docs/tooling/cubical)**。

## 知识库导入（`verum import`） {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

`verum export` 的逆操作。读取外部知识库格式并生成带有对应强类型属性的 `.vr` 文件。支持 OWL 2 函数式语法（Functional-Style Syntax）；可与 `verum export --to owl2-fs` 往返转换。

Coq / Lean4 / Mizar / Isabelle 定理导入见上方的 `verum foreign-import`。

## 程序提取（`verum extract`） {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

遍历项目中标有 `@extract` / `@extract_witness` / `@extract_contract` 的声明，将每一项派发至该属性 `ExtractTarget` 对应的程序提取流水线，并在 `<output>/<decl>.{vr,ml,lean,v}` 输出按目标划分的文件。默认输出目录为 `extracted/`。见 **[验证 → 程序提取](/zh/docs/verification/program-extraction)**。

## 证明项验证 {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` 通过可移植原生检查器（`proof_checker`）重新验证 `.vproof` JSON 证书（`{ term, claimed_type, metadata }`）。当且仅当该项具有所声称的类型时退出码为 0。检查器实现了 17 条类型检查与转换规则（`T-Var`..`T-Conv`，以及 `T-Data`、`T-Construct`、`T-Induct` 与 `T-Let`，覆盖带宇宙多态的 Π、Σ、Id、一阶归纳类型以及透明局部定义）。传入 `--meta-mode`（等价于 `--meta-lift 1`）或 `--meta-lift N` 可在将每个 `Universe(n)` 提升为 `Universe(n + N)` 后重新检查证书。

`elaborate-proof` 遍历 `<FILE>` 中的每一条 `theorem`、`lemma` 与 `corollary`，并为每条完成繁饰的声明向 `<output-dir>`（默认：`<source-dir>/elaborated/`）输出一个 `<theorem-name>.vproof` 文件。其输出可供 `check-proof` 消费。若未传入 `--allow-empty`，当全跳过运行导致生成零份证书时会以非零退出码退出。

## 脚本模式缓存（`verum cache`） {#script-mode-cache-verum-cache}

```bash
verum cache path                 # 显示缓存根目录
verum cache list                 # 按哈希列出条目
verum cache show <ENTRY>         # 条目详情
verum cache gc [--max-size BYTES]  # 按 LRU 淘汰直至低于大小限制
verum cache clear                # 清空全部缓存
```

脚本模式 VBC 缓存位于 `~/.verum/script-cache/`。其缓存键包含源码字节、可执行文件的内容摘要、标准库标识、编译器版本以及执行标志。缓存查找还会校验已记录的源码依赖。更改编译器字节会使条目失效，即使版本号、文件大小与时间戳保持不变；复制完全相同的可执行文件则会保留其标识。可执行文件在运行期间必须保持不变。若无法读取其内容标识，脚本执行会报错，而不会复用仅依赖版本的键。

`gc` 按最近最少访问原则淘汰条目直至低于预算；`clear` 会移除全部条目。

## 健康检查与诊断（`verum doctor`） {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

对 Verum 安装环境进行健康检查巡检。验证主目录是否可写，检查脚本缓存与内容存储，解析当前工作目录中的 `verum.lock`，并探测权限语法表面。`--json` 输出供脚本使用的 NDJSON；`--strict` 在出现警告或失败时均返回非零退出码。

关于 panic / 致命信号崩溃报告，见上方的 [`verum diagnose`](#crash-reports) 系列命令。

## VBC 归档检查（`verum vbc-version`） {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

对于单个 `.vbc` 模块，默认命令读取固定头部并报告魔数、版本、节区偏移、哈希以及与当前工具链的兼容性。使用 `--raw` 可输出单行 `key=value` 字段。头部检查不会验证函数体。

对于 `.vbca` 归档，请任选一项查询。每次查询按归档顺序读取模块，并同时支持已压缩和未压缩的成员。

- `--dump-fn` 打印名称包含该子串的每个函数的字节与解码指令。没有字节码的声明会标为 `EMPTY BODY`。
- `--string` 在每个模块中查找数字字符串 ID。ID 在模块内是局部的。从反汇编输出读取方法 ID 时，请使用包含该函数的模块对应的行。
- `--find-strings` 在每个字符串表（包括字面量和诊断消息）中搜索区分大小写的子串。JSON 报告包含 `is_stdlib`、`module_count`、`modules_scanned`、`string_count`、`match_count` 以及 `matches` 数组。每个匹配项包含 `module`、`id` 与 `text`。成功搜索但无匹配项时，`matches` 返回空数组。
  `archive_blake3` 是对归档文件全部字节（包括压缩后的数据）计算得到的哈希值。可将其与标准库构建记录中的 `archive=` 值进行比对。

字符串查询会验证所有字节码。`--dump-fn` 会检查成员哈希并仅解码匹配的函数体。检查失败会使命令出错退出。使用任何已打印的行之前请先检查退出状态。JSON 报告仅在扫描完成后才写入。

## Git 钩子（`verum hooks`） {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

管理当前项目的 Git 钩子。`install` 子命令将 `verum lint --since HEAD --severity error` + `verum fmt --check` 接入 `.git/hooks/pre-commit`。生成的每个钩子都带有头部标记，因此 `uninstall` 仅会触碰由我们写入的文件，而 `status` 会报告是否已安装钩子以及它是否由我们生成。

## Shell 自动补全（`verum completions`） {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

生成指定 shell 的补全脚本。将其放入 shell 的补全路径（例如 `~/.zsh/completions/_verum`）即可为所有 `verum` 子命令与标志启用 Tab 补全。

## 服务 {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` 通过 stdio 使用带 `Content-Length` 帧封装的 JSON-RPC 提供面向机器的 Agent Protocol（`stdout` 仅输出协议帧）。

## 配置 {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # 对 verum.toml 进行拼写检查

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # 别名

verum clean [--all]
verum version [--verbose]
```

`config show` 解析 `verum.toml` + CLI 覆盖项并打印有效配置——“实际参与编译的配置”的唯一事实来源。清单模式见 **[参考 → verum.toml](/zh/docs/reference/verum-toml)**。

`typed-ir` 为单个源文件导出带版本的强类型 AST。`owl2-fs` 导出项目本体；其可选的 provenance 旁路文件记录的是归属出处而非定理认证。

外部证明格式 `lean`、`coq`、`dedukti`、`agda` 与 `metamath` 会被识别，但在创建或替换文件前即被拒绝：它们的导出器无法保持精确的原命题与证明。`export-proofs` 具有相同限制。独立的原生认证路径见 **[验证 → 证明导出](/zh/docs/verification/proof-export)**。

## 全局与共享编译标志 {#global-and-shared-compilation-flags}

```
--verbose / -v          # 详细输出（全局）
--quiet / -q            # 抑制非必要输出（全局）
--color auto|always|never
--tier interpret|aot|check  # 覆盖执行层级
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # 清单 / 语言特性覆盖
-D <lint>               # 拒绝 lint（`verum build`）
-W <lint>               # lint 警告（`verum build`）
-A <lint>               # 允许 lint（`verum build`）
-F <lint>               # 禁止 lint（`verum build`）
```

`--tier`、`--cbgr` 与 `-Z` 由编译和配置子命令接受（`build`、`run`、`test`、`bench`、`check`、`fmt`、`lint`、`doc`、`repl`、`lsp`、`dap`、`config show`、`config validate`）。`-D`、`-W`、`-A` 和 `-F` 用于在 `verum build` 上控制 lint 级别。

## 环境变量 {#environment-variables}

```
VERUM_HOME=~/.verum               # 工具链根目录
VERUM_LOG=debug                   # 日志级别
VERUM_REGISTRY_TOKEN=...          # 包发布的 Bearer 令牌
```

SMT 路由统计信息通过 `verum build --smt-stats` 或 `verum.toml` 中的 `[verify].enable_telemetry` / `[verify].persist_stats` 启用（持久化至 `.verum/state/smt-stats.json`），而非通过环境变量配置。

`verum package publish` 会优先于其凭据文件读取 `VERUM_REGISTRY_TOKEN`。认证与发布要求见 [Cog 包](/zh/docs/tooling/cog-packages#publishing)。

## 配置文件 {#configuration-files}

- **`verum.toml`** — 项目清单（见 [verum.toml](/zh/docs/reference/verum-toml)）。
- **`target/.verum-cache/core/`** — 预编译标准库核心缓存。
- **`target/.verum-check-cache/v1.bin`** — 增量类型检查缓存。
- **`target/aot-object-cache/`** — AOT 目标文件缓存。
- **`target/.verum_cache/closure-hashes/`** — 闭包哈希验证缓存。
- **`.verum/verify-cache`** — 持久化 SMT 验证缓存。

## 另请参阅 {#see-also}

- **[构建系统](/zh/docs/tooling/build-system)** — 调用如何驱动编译流水线。
- **[Cog 包](/zh/docs/tooling/cog-packages)** — `verum package` 工作流。
- **[参考 → CLI 命令](/zh/docs/reference/cli-commands)** — 包含所有标志的完整逐命令参考。
