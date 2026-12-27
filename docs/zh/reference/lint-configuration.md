---
sidebar_position: 11
title: Lint 配置
description: "Verum 文档：Lint 配置。"
locale: "zh"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/zh/docs/reference/lint-configuration"
---

# `[lint]` 配置 {#lint-configuration}

`verum lint` 从 `verum.toml` 中的 `[lint]` 块读取策略；如果你希望保持清单文件整洁，也可以将其放入专用的 `.verum/lint.toml` 中。其配置模式与清单的其他部分（`[verify]`、`[linker]`、`[codegen]`）保持一致，因此只要你配置过 Verum 中的其他任何选项，上手都会倍感熟悉。

它与你此前用过的 linter 的区别在于，其规则具有**语言感知能力**，这是通用的 AST 访问器无法做到的：

- **精化感知（Refinement-aware）** — 规则可以读取谓词形态（`Int{ x > 0 }`），并对冗余或缺失的约束作出响应。
- **能力感知（Capability-aware）** — `[lint.capability_policy]` 规则用于配置显式能力注解（注意：`@cap(...)` 目前在属性验证器中尚未注册，使用时会发出 `W0400`；请参阅[属性注册表](/zh/docs/reference/attribute-registry)）。
- **上下文感知（Context-aware）** — `using [Database, Logger]` 子句是一等规则输入。
- **CBGR 层级感知（CBGR-tier-aware）** — 受管 `&`（约 15 ns）、`&checked`（0 ns）与 `&unsafe` 都会体现在诊断信息中，并可通过预算规则强制执行每模块的开销上限。

下文参考记录了 `verum lint` 的完整配置模式。

## 快速开始 {#quick-start}

默认配置开箱即用——未包含 `[lint]` 块的项目会使用 `recommended` 预设。如需自定义：

```toml
# verum.toml
[lint]
extends = "recommended"           # 或 "minimal" | "strict" | "relaxed"

# 按规则调整严重级别
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# 规则专属参数
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# 按文件覆盖
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

仅此而已。后续各节将逐一展示所有可用选项。

### 可运行的零警告示例 {#runnable-lint-clean-example}

保存以下文件并同时运行 `verum lint` 与 `verum run`，以确认精化类型、借用参数与显式断言能够干净地通过 `recommended` 与 `strict` 预设检查：

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## 顶层 `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # 基础预设（见“预设”一节）
disabled = []                     # 要静默的规则（同义写法：severity = "off"）
denied   = ["deprecated-syntax"]  # 强制设为 error 级别的规则
allowed  = []                     # 静默规则（“allow” lint 类动词）
warned   = []                     # 强制设为 warn 级别的规则

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| 键 | 类型 | 默认值 | 含义 |
|----|------|--------|------|
| `extends` | 字符串 | `"recommended"` | 要继承的内置预设。参见[§ 预设](#presets)。 |
| `disabled` | 字符串列表 | `[]` | 完全禁用的规则。效果等同于 `severity.<rule> = "off"`。 |
| `denied` | 字符串列表 | `[]` | 强制将严重级别设为 `error`。 |
| `warned` | 字符串列表 | `[]` | 强制将严重级别设为 `warn`。 |
| `allowed` | 字符串列表 | `[]` | 静默规则（`disabled` 的同义词；遵循 libtest 惯例）。 |
| `include` | glob 列表 | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | linter 遍历的文件范围。 |
| `exclude` | glob 列表 | `["target/**", "vendor/**"]` | 从 `include` 中排除的路径。 |

## 按规则设置严重级别 {#per-rule-severity}

在不完全禁用规则的前提下覆盖其默认级别：

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # 等价于 disabled = ["todo-in-code"]
```

可接受的值：`error | warn | info | hint | off`。

规则名称列表会在加载时进行校验——拼写错误会直接报出：
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`。

## 按规则配置 {#per-rule-configuration}

带有参数的规则位于 `[lint.rules.<rule_name>]` 下：

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # 要求 TODO 附带工单链接格式

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # 未匹配任何内容的 `mount foo.*`

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

每条规则都会在 `verum lint --explain <rule>` 中说明其配置项。已知规则节中出现未知键将被视为错误。

## 按文件覆盖 {#per-file-overrides}

针对相对路径进行 glob（或子串）匹配：

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

每项覆盖接受与顶层相同的键：`allow`、`deny`、`warn`、`disable`、`include`（替换父级配置）、`exclude`。

## 配置文件（Profiles） {#profiles}

可通过 `verum lint --profile <name>`（或 `VERUM_LINT_PROFILE` 环境变量）选择具名配置文件。配置文件默认继承顶层设置，并可覆盖任意顶层键：

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

这与 `[verify.profiles.<name>]` 的设计保持一致。

## 架构与分层 {#architecture-layering}

分层与禁用列表将模块导入约束转化为由工具强制执行的规则：

```toml
[lint.architecture]
strict_layering = true                 # 任何被禁止的导入均报错
report_metrics  = true                 # 输出扇入（fan-in）/ 扇出（fan-out）提示

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# 方向感知：“X 不能从 Y 导入”
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

解析方式：每条 `mount X.Y.Z` 都会与导入文件所在层的规则以及所有显式禁用规则进行匹配。违规会报告为 `architecture-violation` lint 命中。

## 命名规范 {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # FFI 类型遵循外部命名惯例
```

可识别的值：`snake_case`、`kebab-case`、`PascalCase`、`camelCase`、`SCREAMING_SNAKE_CASE`、`lowercase`、`UPPERCASE`。无法识别的值会在配置加载时报错。

## Verum 独有的策略块 {#verum-unique-policy-blocks}

这些策略块是该 linter 的核心优势——其他语言都不具备这些块，因为没有其他语言在类型层面同时暴露精化类型、上下文系统、能力以及分层内存模型。

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # 公共函数：Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # 带精化参数隐含需要 @verify
disallow_redundant_refinements    = true   # `Int{ true }` 等冗余精化
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="前瞻性 @cap(...) 属性状态"}
下方的 `[lint.capability_policy]` 配置模式键可在 `verum.toml` 中解析，但 `@cap(...)` 尚未在编译器的属性验证器中注册（使用 `@cap(...)` 目前会发出 `W0400`；请参阅[参考 → 属性注册表](/zh/docs/reference/attribute-registry)）。
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ 需要 @cap 声明
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

`forbid`、`allow`、`forbid_all` 这几个键沿用了类似 VPN 的显式白名单/黑名单形式。解析遵循清单配置节的 glob 优先级（更具体的路径优先）。

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ 必须使用 &checked / &unsafe
```

由 `cbgr-budget-exceeded` 读取。当通过 `measurements` 配置了有效的性能分析文件时，lint 会将记录的 `deref_ns_p99` 值与预算进行对比；否则回退到每次解引用 15 ns 的静态估算值。

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # 公共函数 ⇒ 必须标注 @verify(...)
default_strategy_for_lint     = "fast"     # 自动建议所采用的默认策略模式
```

## 文档策略 {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # 编写成本较高 — 按需开启
example_must_compile      = true           # /// @example 代码块必须能通过 `verum check`
```

## 命名之外的风格策略 {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## 严重级别 / 输出 / 修复策略 {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # 拼写错误防护

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

`auto_fix` 级别说明：

- `off` — 从不自动应用，仅在输出中给出建议。
- `safe-only`（默认）— 仅应用经形式化证明不会改变语义的规则（空白字符、冗余 clone、将 glob 导入展开为显式导入）。
- `all` — 应用所有带有 `suggestion` 字段的规则。可能会为可读性而重新格式化代码；请审阅 diff。
- `manual` — 将统一 diff 输出到 `target/lint/fixes.diff`，供用户手动应用。

## 输出模式（Schemas） {#output-schemas}

每种 `--format` 都会生成稳定且有文档规范的输出流——CI 脚本和仪表盘可以放心依赖其结构在补丁版本之间保持不变。

### `--format human` — 带源码跨度下划线的诊断 {#format-human-span-underlined-diagnostics}

每位 Rust / Python / JS 开发者都熟悉的格式：方括号中的规则代码、带 `--> ` 的文件路径、触发问题的源码行、指向问题列的脱字符下划线，以及当规则提供建议时附带的 help 提示行。对于 `Box::new(5)`，分配诊断信息出现在第 13 列；第二条诊断信息指向第 16 列的 `::` 分隔符。

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

脱字符的长度会沿着起始列处的类标识符词法单元延伸，上限为 80 个字符，以免超长行占满整个屏幕。ANSI 颜色通过现有的 `--color` 感知路径添加；设置 `NO_COLOR=1` 会生成完全相同的单色诊断输出——非常适用于会剥离 ANSI 转义码的 CI 日志。

此格式是面向人类读者的推荐默认格式。`pretty` 格式仍然可用（且为默认值），以兼容解析其输出的现有脚本。

### `--format json` — 换行分隔的 JSON {#format-json-newline-delimited-json}

每行一条问题记录。每行都包含 `schema_version`，以便消费方在解析字段前确认自己理解当前结构。新增字段属于非破坏性变更；重命名或移除字段则会递增版本号。下面的分配诊断示例为便于阅读而展开显示。

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `event` | 字符串 | 诊断行固定为 `"lint"` |
| `schema_version` | 整数 | `1` |
| `rule` | 字符串 | kebab-case 规则名称 |
| `level` | 字符串 | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | 字符串 | 相对于调用目录的路径 |
| `line` | 整数 | 从 1 开始计数的行号 |
| `column` | 整数 | 从 1 开始计数的列号 |
| `message` | 字符串 | 人类可读的摘要信息 |
| `fixable` | 布尔值 | 当 `--fix` 知道如何修复该问题时为 `true` |
| `suggestion` | 字符串 | 替换 / 提示文本。当 `fixable` 为 `true` 时存在；也可能作为手动操作提示出现在不可自动修复的问题上 |
| `fix.edits` | 数组 | 当存在自动修复时提供 LSP 风格的结构化编辑。仅在具有精确替换方案的 `fixable` 问题上出现。每个元素为 `{start_line, start_column, end_line, end_column, new_text}`，全部从 1 开始计数。新增此字段属于非破坏性变更——`schema_version` 保持为 1；不理解 `fix` 的消费方会忽略它 |

#### 流式输出与顺序 {#streaming-ordering}

当运行既不使用 `--baseline`（读取或 `--write-baseline`）也不使用 `--fix` 时，`--format json` 会以**流式模式（streaming mode）**运行。诊断会在每个文件的单文件阶段完成时立即刷新到 stdout，而跨文件分析的结果则在跨文件阶段结束时输出。首字节延迟从“全语料库延迟”降至“单文件延迟”——这对于希望在后续文件仍在分析时就先渲染首批问题的 IDE / CI 消费方非常有用。

随之而来的结果是：**输出顺序并非按文件排序**。流式顺序取决于工作线程的完成先后，在 rayon 并行调度下具有非确定性。一条诊断信息在模式层面稳定的唯一标识是 `(rule, file, line, column)`——需要有序列表的消费方应事后按这些键排序。

当 `--baseline` / `--write-baseline` / `--fix` 中任意一项生效时，运行器会回退到非流式路径：所有诊断会被缓冲、排序、过滤，然后作为单个整块输出。输出模式与字段集合完全相同，仅顺序有所变化。

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

每次运行输出一个符合 OASIS SARIF 2.1.0 模式的 JSON 文档，供 GitHub Code Scanning、Azure DevOps 及大多数静态分析聚合器使用。级别词汇表映射关系如下：

| Verum 级别 | SARIF 级别 |
|------------|------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | （省略） |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

先输出 `TAP version 13`，接着是 `1..N` 计划行，以及每条问题对应的一行 `ok` / `not ok`。error 和 warning 输出 `not ok`；info 和 hint 输出 `ok ... # SKIP info`，从而让严格的 TAP 消费方不会因非阻塞问题而失败。每条 `not ok` 均附带一个包含规则、级别、文件、行号和列号的 YAML 诊断块。

### `--format github-actions` {#format-github-actions}

每条问题对应一行工作流注解：
`::error file=path,line=N,col=M,title=<rule><message>`。消息中的换行符会被编码为 `%0A`，以确保多行消息能够完整通过 GitHub 面向行的注解解析器。

## 源码内属性 {#in-source-attributes}

无需修改 `verum.toml`，即可针对单个条目进行覆盖。kebab-case 风格的规则名称必须作为字符串字面量加引号（不加引号时，`unused-import` 会被解析为减法 `unused - import`）：

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

当 `require_allow_reason = true`（`strict` 预设下的默认值）时，必须提供 `reason = "..."`。该原因会写入 `--format json` 的输出中，以便审阅者了解*为何*静默某条 lint。

属性作用域：

- 位于 `fn` 上 → 覆盖该函数的源码跨度（span）
- 位于 `type` 上 → 覆盖该类型声明的源码跨度
- 位于 `theorem`、`lemma`、`corollary` 或 `axiom` 上 → 覆盖该声明的源码跨度
- 位于模块（文件）级别 → 覆盖该文件中的每一行

## 规则弃用与迁移 {#rule-deprecations-migration}

当某条规则被重命名（或计划移除）时，它不会立即消失——那样会破坏所有引用它的配置。相反，该规则会转入 *Deprecated*（已弃用）状态：它不再触发自身的诊断，但在一个小版本周期内，对它的引用（`[lint.severity]`、`@allow / @deny / @warn`、CLI 标志）仍会继续生效，并发出指向替代规则的提示。

弃用周期如下：

1. **标记为已弃用。** 该规则移入 `DEPRECATED_RULES` 辅助映射表，带有 `since: "<version>"` 和 `replacement: Some(...)`。`--list-rules` 会为其标注：`[DEPRECATED — use new-name]`。
2. **一个版本的宽限期。** 在此窗口期内两个名称均有效；旧名称上的抑制配置仍会作用于新规则触发的诊断。
3. **移除。** 下一个次版本会同时从规则目录和已弃用映射表中删除该条目。仍引用旧名称的配置将在 `--validate-config` 时失败。

在通过此弃用流程重命名或退役规则之前，已弃用规则列表为空。

## Lint 规则组 {#lint-groups}

`extends` 既接受四个内置预设，也接受用于按需启用规则族的 `verum::<group>` 句柄。当你希望一次性开启一组具名规则而无需在 `[lint.severity]` 中逐一列举规则名时，可以使用规则组。

```toml
[lint]
extends = "verum::strict"
```

可用的规则组：

| 规则组 | 成员 |
|--------|------|
| `verum::correctness` | 所有 error 级别的规则。用于捕获实际 bug 的最低限度门禁。 |
| `verum::strict` | 所有 safety + verification 规则，外加所有 error 级别的规则。CI 级别严格度。 |
| `verum::pedantic` | 所有 hint 级别的规则。适用于代码库重构模式。 |
| `verum::nursery` | 实验性规则（`inconsistent-public-doc`、`unused-public`、`mount-cycle-via-stdlib`）。在所有其他预设中默认关闭。 |
| `verum::deprecated` | 计划移除的规则；当没有规则被弃用时为空。 |

运行 `verum lint --list-groups` 可打印每个规则组及其当前成员规则——注册表是唯一权威来源，因此该命令的输出始终与二进制文件实际应用的规则保持一致。

## 自定义规则 {#custom-rules}

提供两种形式：**正则（regex）**规则（文本扫描——快速、模糊匹配，适合捕获诸如 TODO 格式之类的字符串约定）和 **AST 模式（AST-pattern）**规则（AST 感知，精确度严格更高——它们遍历已解析的模块，因此不会在字符串字面量或注释中的子串上误报）。每条规则需且仅需提供 `pattern` 或 `[lint.custom.ast_match]` 中的一种。

### 正则规则 {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # 自动修复替换文本（可选）
```

### AST 模式规则 {#ast-pattern-rules}

```toml
# 1. 方法调用匹配：任意 `.method(...)` 调用。
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. 自由函数调用匹配：点分路径被调用方。
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. 属性匹配：带有此 @attribute 的任意条目。
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Unsafe 块匹配：任意 `unsafe { ... }` 块。
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

这四个 `kind` 值完整覆盖了大多数团队所需的 AST 形态——方法调用、自由函数调用、属性检查与 `unsafe` 块。每条规则都会通过 `verum_ast.Visitor` 遍历已解析模块，并以自身的 `name` 发出诊断，因此内置规则所使用的 `[lint.severity]`、按文件覆盖、`@allow(...)` 属性以及 `--severity` 过滤机制均可统一应用于用户自定义规则。

| 字段 | 是否必填 | 含义 |
|------|----------|------|
| `name` | 是 | 规则名称（kebab-case，不得与内置规则冲突） |
| `pattern` | pattern / ast_match 二选一 | PCRE 风格正则表达式 |
| `ast_match.kind` | pattern / ast_match 二选一 | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | 适用于 `method_call` | 方法名称（如 `"unwrap"`）；为空则匹配任意方法 |
| `ast_match.path` | 适用于 `call` | 点分被调用方路径（如 `"core.unsafe.from_raw"`）；为空则匹配任意自由函数调用 |
| `ast_match.name` | 适用于 `attribute` | 不带 `@` 的属性名称（如 `"deprecated"`） |
| `message` / `description` | 是 | 要展示的提示信息 |
| `level` / `severity` | 否 | `error \| warn \| info \| hint`；默认为 `warn` |
| `paths` | 否 | glob 包含路径 |
| `exclude` | 否 | glob 排除路径 |
| `suggestion` | 否 | `--fix` 使用的替换文本（仅限正则规则） |

## 预设（Presets） {#presets}

内置的 `extends` 可选值。每个预设都会按下方表格填充严重级别映射；显式的 `[lint.severity]` 条目始终优先于预设选择，因此同时设置 `extends = "strict"` 与 `severity.deprecated-syntax = "warn"` 会在除这一条规则外的所有规则上保持 strict 行为。

| 预设 | 行为 |
|------|------|
| `minimal` | 仅保留 `Error` 级别规则为 error；其余全部设为 `Off`。适用于将遗留代码迁移至 Verum 时避免海量警告刷屏。 |
| `recommended` *（默认）* | 每条规则保持其内置级别。未指定预设时的默认行为。 |
| `strict` | 所有 error 保持为 error；**Safety** 与 **Verification** 类警告会*提升为 error*；其余保持原级别。CI 级别严格度。 |
| `relaxed` | error 保持为 error；warning → info；info → hint。适合作为仅限 IDE 的“建议模式”，不会中断构建。 |

下表展示了各预设对常见规则的影响。如需完整目录，请运行 `verum lint --list-rules`。

| 规则 | 类别 | 默认 | minimal | recommended | strict | relaxed |
|------|------|------|---------|-------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

实现参见 `lint` 模块中的 `LintPreset.level_for`。

## 优先级栈 {#precedence-stack}

当 `verum lint` 为 `(rule, file, item)` 解析有效严重级别时，会按以下顺序应用规则——优先级高的在前：

1. **源码内属性** — 位于该条目或外层文件上的 `@allow("rule")`、`@deny("rule")`、`@warn("rule")`（匹配到的最小行跨度胜出）。`@allow` 会在配置严重级别查找运行前直接丢弃匹配的诊断；`@deny` 和 `@warn` 会设置该条目的诊断级别，除非被文件或规则配置条目覆盖。
2. **当前激活的配置文件** — 通过 `--profile <name>` 或 `$VERUM_LINT_PROFILE`（`[lint.profiles.<name>]`）选择，合并覆盖在基础配置之上。
3. **按文件覆盖** — `[lint.per_file_overrides]`（匹配到的最长 glob 模式胜出）。
4. **按规则严重级别** — `[lint.severity]`。
5. **Allow / deny / warn / disable 列表** — 顶层 `[lint]`（`disabled`、`allowed`、`denied`、`warned`）。
6. **Extends 预设或规则组** — `recommended` / `strict` / `minimal` / `relaxed` 或 `verum::<group>`。
7. **内置默认值** — 规则的固有级别。

空值或未设置的条目会向下穿透；显式的 `off`（或 `allow` / `disable`）会在对应层级抑制该规则。在按规则解析出严重级别之后，CLI 运行时选项随即生效：`--severity <level>` 将输出过滤为该阈值及以上的诊断，`--baseline` 静默基线中的已有问题，而 `--deny-warnings` / `--max-warnings <N>` 控制退出状态码。

## CLI 接口 {#cli-surface}

除 `--fix` 与 `--deny-warnings` 外：

```bash
verum lint --profile ci                  # 当前激活的配置文件
verum lint --explain unused-import       # 单条规则的文档与示例
verum lint --list-rules                  # 所有已知规则与类别
verum lint --list-groups                 # 所有 lint 规则组与成员规则
verum lint --validate-config             # 仅校验配置，退出码 0 / 非 0
verum lint --since origin/main           # 仅检查相对引用发生变更的文件
verum lint --new-only-since origin/main  # 仅报告相对引用新引入的问题
verum lint --severity error              # 报告该级别及以上的诊断
verum lint --format human                # 带源码跨度下划线的人类可读输出
verum lint --format sarif > x.sarif      # 机器可读格式
verum lint --format github-actions       # ::warning file=…::msg 注解
verum lint --max-warnings 50             # 若警告数超出预算则失败
verum lint --no-cache                    # 绕过按文件摘要缓存
verum lint --clean-cache                 # 清空 target/lint-cache/ 并退出
verum lint --watch                       # 监听变更，保存时重新 lint
verum lint --threads 4                   # 工作线程数（0 = 顺序执行）
```

`verum lint` **不接受** `-D`、`-W`、`-A` 或 `-F` 标志——这些标志属于 `verum build`，用于编译器构建期 lint（例如 `missing_intrinsic`、`missing_docs`、`missing_param_docs` 与 `doc_integrity`）。要调整单条 `verum lint` 规则，请使用 `[lint.severity]`、`[lint.per_file_overrides]`、`[lint.profiles.*]` 或源码内 `@allow` / `@deny` / `@warn` 属性。

### `--max-warnings N` 预算 — `verum lint` {#--max-warnings-n-budget}

当经过所有过滤（`severity_map`、按文件覆盖、`--severity`、baseline、`@allow`）后输出的警告数超过 N 时，使运行失败。无论 N 为何值，error 始终会导致失败——该预算仅针对警告桶。

| 调用方式 | 效果 |
|----------|------|
| `--max-warnings 0` | 存在任何警告即失败。等价于 `--deny-warnings`。 |
| `--max-warnings 50` | 警告数 ≤ 50 时通过，> 50 时失败。 |
| （省略） | 无上限。若设置了 `--deny-warnings` 则按其语义执行。 |

渐进式清理代码时的典型 CI 门禁配置：

```bash
verum lint --severity warn --max-warnings 50
```

随着团队逐步修复警告，不断下调预算。一旦有人引入第 51 条警告，构建就会失败，从而保证质量基线绝不倒退。

## 配置校验 {#validation}

配置错误应当具有明确提示。加载器按以下顺序进行校验：

1. **模式（Schema）** — 每个键都必须可识别；未知键会发出 `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`。
2. **规则名称** — 引用的每条规则都必须是已知规则。拼写错误会附带修正建议。
3. **阈值范围** — 拒绝负数或越界值。
4. **配置文件循环** — 捕获配置文件之间 `extends` 的循环引用并打印循环追踪栈。
5. **层引用** — 若禁用规则引用了未声明的层，会发出警告。

`verum lint --validate-config` 仅运行校验器。退出码为 0 / 非零——可用于 pre-commit 钩子和 CI。

## 示例配置 {#sample-configs}

### 小型库 — 最小化配置 {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### 生产级应用 — 严格模式 {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # 热路径必须完成层级提升

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### 研究型代码库 — 仅限 IDE 建议 {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## 另请参阅 {#see-also}

- **[参考 → CLI 命令 → verum lint](/zh/docs/reference/cli-commands#verum-lint)** — 所有命令行标志。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** — 完整清单配置模式。
- **[参考 → 属性注册表](/zh/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`。
- **[工具链 → CLI](/zh/docs/tooling/cli)** — 快速参考。
