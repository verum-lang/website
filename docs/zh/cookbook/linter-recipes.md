---
sidebar_position: 36
title: Linter 使用指南
description: "Verum 文档：Linter 使用指南。"
locale: "zh"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/zh/docs/cookbook/linter-recipes"
---

# Linter 使用指南 {#linter-recipes}

这里提供可直接复制粘贴的代码片段，帮助你将 `verum lint` 集成到日常开发工作流中。有关 `[lint]` 的配置模式，请参阅
**[参考 → Lint 配置](/zh/docs/reference/lint-configuration)**；
有关各条规则的语义，请参阅
**[参考 → Lint 规则](/zh/docs/reference/lint-rules)**。

## 快速开始 {#quick-start}

在运行 `verum lint` 之前，从一个包含显式精化类型、完备分支且零未使用绑定的 lint 无警告 Verum 模块起步：

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## 本地查看“当前有哪些问题” {#local-what-s-broken-right-now}

```bash
verum lint                        # 按默认严重级别运行所有内置规则
verum lint --format human         # 带位置下划线与颜色的人类可读输出
verum lint --format json | jq .   # 用于临时分析的 NDJSON 格式
verum lint --explain todo-in-code # 查看单条规则的完整文档
verum lint --explain todo-in-code --open  # 在浏览器中打开文档页面
verum lint --list-rules           # 列出二进制文件支持的所有规则
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # 保存时自动重新检查（300 ms 防抖）
```

`--format human` 的输出格式与 Rust / Clippy / Ruff 用户熟悉的风格一致——方括号内为规则代码，带 `--> ` 的文件路径、脱字符下划线标出的源码行，以及修复建议。在 CI 日志中请设置 `NO_COLOR=1`。

## 使用基线渐进式采用严格模式 — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

在一个已有 200 条警告的代码库上直接启用更严格的 lint 预设，往往会变成典型的*“好主意，但永远落不了地”*的问题。`--write-baseline` 会将当前状态快照保存为一个提交到仓库中的 JSON 文件；之后的运行只会在**不在基线中**的新问题上失败。

```bash
# 1. 为当前的 N 个问题生成快照并提交该文件。
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. 从现在起，CI 仅在新增问题时失败。现有的 200 条警告
#    在团队腾出手处理前会被静默忽略。
verum lint --severity warn --max-warnings 0
```

当有人修复了一条旧警告，该规则不再触发时，下一次执行 `--write-baseline` 会将其从基线中移除（当前运行中未出现的条目会自动被清理）。

匹配策略：
- `(rule, file, message_hash)` 必须完全匹配。
- 行号位置允许有 ±5 行的偏移——把一条 TODO 注释往下移三行不会让抑制失效。超出 ±5 行则视为一次新的触发。

CLI 参数：

| 参数 | 效果 |
|------|--------|
| `--baseline FILE` | 从 FILE 读取抑制项（若存在，默认为 `.verum/lint-baseline.json`）。 |
| `--no-baseline` | 在本次运行中禁用基线查找。 |
| `--write-baseline` | 将本次运行的问题集合快照写入 FILE；即使存在问题也以 0 退出。 |

默认基线路径会自动检测——如果 `.verum/lint-baseline.json` 存在，无需任何参数即可生效。因此在建立基线之后，直接运行 `verum lint` 就能按预期工作。

## Pre-commit 钩子 {#pre-commit-hook}

最快的方式——一条命令，无需复制粘贴：

```bash
verum hooks install
```

这会写入 `.git/hooks/pre-commit`，在提交前运行 `verum lint --since HEAD --severity error` 和 `verum fmt --check`。脚本中带有头部标记，因此 `verum hooks uninstall` 只会移除由我们写入的钩子——绝不会静默覆盖手写的钩子。

```bash
verum hooks status            # 检查钩子是否已安装？是否由我们管理？
verum hooks install --force   # 覆盖现有钩子
verum hooks uninstall         # 移除（仅当归我们管理时）
```

当你需要自定义钩子（额外检查、项目特定门禁）时，可以使用以下手动配方：

```bash
#!/usr/bin/env bash
set -euo pipefail

# 如果没有改动 .vr 文件，快速以 0 退出
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. 模式校验 —— 如果 verum.toml 有误则快速失败
verum lint --validate-config

# 2. 仅以 error 严重级别运行 linter —— warning / info 不会
#    阻塞提交，但仍会在编辑器中显示。
verum lint --severity error

# 3. 可选：用于逐步清理的警告预算
verum lint --severity warn --max-warnings 50
```

将其保存为 `.git/hooks/pre-commit` 并执行 `chmod +x`。

## 将项目固定为“strict”模式 {#pin-a-project-to-strict-mode}

`verum.toml`：

```toml
[lint]
extends = "strict"

# 为已知模式保留少量豁免项。
[lint.severity]
todo-in-code = "warn"        # 不要因 TODO 导致 CI 失败

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` 会将所有安全性（Safety）/ 验证（Verification）警告提升为错误。`per_file_overrides` 为 `tests/` 和 `benches/` 划出豁免范围，避免仅用于测试的模式破坏构建。

## 仅报告 PR 引入的问题 {#pr-only-issue-reporting}

`--since GIT_REF` 仅对自 REF 以来变更过的文件运行 lint，但会报告这些文件中的*所有*问题——包括之前就存在的问题。对于*“保持此 PR 干净”*的门禁，你通常只希望报告本次 diff 引入的**新**问题。这正是 `--new-only-since` 的用途：

```yaml
# .github/workflows/lint-pr.yml
- name: 仅检查新增 lint 问题
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

工作原理：

1. 对 HEAD（PR 分支）运行 lint → 集合 A。
2. 在临时目录执行 `git worktree add --detach <REF>` 并对其运行 lint → 集合 B。
3. 报告 A − B（基于规则、文件、行号与消息哈希进行匹配）。
4. 清理临时 worktree。

采用 worktree 的方式意味着用户的暂存区（index / staging area）永远不会被干扰，且在实时工作树上的并发编辑也不会在运行中途改变结果。与 `--since` 互斥。

## CI 门禁（GitHub Actions） {#ci-gate-github-actions}

```yaml
- name: 校验 lint 配置
  run: verum lint --validate-config

- name: 运行 linter（在 PR 上添加行内注解）
  run: verum lint --format github-actions

- name: 生成用于代码扫描的 SARIF
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` 会输出 `::error file=…,line=N,col=M,title=<rule>::<msg>` 注解，在 GitHub UI 中*直接内联显示在 PR diff 上*——无需额外的报告步骤。

## CI 门禁（GitLab） {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## 完整 CI 配方（生产环境） {#comprehensive-ci-recipe-production}

该流水线按推荐顺序组合了所有稳定参数，适用于严肃的生产环境 CI：

```yaml
- name: 校验 lint 配置本身
  run: verum lint --validate-config

- name: 仅 PR 门禁 —— 仅因新增问题而失败
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: 全量代码库警告预算
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: 上传 SARIF 至代码扫描
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

每一步为你带来的收益：

- **validate-config** —— 针对格式错误的 `verum.toml` 快速失败，开销极低。
- **--new-only-since** —— 仅因新增问题使 PR 失败，避免遗留噪音的基线卡住每次改动。
- **--max-warnings + --baseline** —— 在 PR 门禁之后执行全量代码库检查。基线负责静默遗留的 200 条警告；预算确保团队自觉不再新增警告。
- **SARIF upload** —— 即使失败也运行（`if: always()`），确保无论构建结果如何，GitHub Code Scanning 都能收到报告。

## 迁移遗留代码库 {#migrating-a-legacy-codebase}

第 1 步——从 `minimal` 起步，只暴露硬性错误：

```toml
[lint]
extends = "minimal"
```

第 2 步——逐条开启规则：

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import          = "warn"        # 准备好清理导入时再开启
deprecated-syntax      = "error"       # 在 minimal 中已是 error
empty-refinement-bound = "error"       # AST 驱动，零误报
```

第 3 步——代码库清理完成后，切换到 `recommended`：

```toml
[lint]
extends = "recommended"
```

## 自动修复常见问题 {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # 应用每条可修复规则的修改建议
verum lint --fix && git diff      # 审查修改结果
```

例如，`--fix` 可以将 `Vec<T>` 替换为 `List<T>`。对于 Rust 风格的 `Box::new(x)` 调用，`deprecated-syntax` 诊断会建议手动修改为 `Heap.new(x)`。

## 抑制单条问题 {#suppressing-one-issue}

对于需要在调用点就地处理的情况——当抑制说明应当*与代码本身放在一起*，而非放在远处的配置文件中时——在源码中使用 `@allow / @deny / @warn`：

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

第一个参数是**字符串字面量**（规则名称使用 kebab-case，无法作为 Verum 标识符解析）。抑制作用域为该项的源码跨度（span）；发生重叠时最具体（最小范围）的匹配生效；源码内属性始终优先于 `[lint.severity]` 与 CLI 参数。请参阅 **[参考 → 属性注册表 → Lint 抑制](/zh/docs/reference/attribute-registry#lint-suppression-promotion)**。

你也可以通过配置在规则级别进行抑制：

```toml
[lint.severity]
unused-import = "off"       # 全局关闭
```

……或者按文件抑制，当噪音集中在已知路径集合（遗留模块、生成的胶水代码、集成测试）中时非常有用：

```toml
[lint.per_file_overrides]
"src/legacy/**"       = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"            = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob 模式支持 `**`、`**/`, `/**`、`*`（单级路径段）以及通用子串 `*`。当多个模式同时匹配同一文件时，最具体（最长）的模式生效。

## 捕获精化类型陷阱 {#catching-refinement-type-traps}

两条由 AST 驱动的规则能发现其他 linter 无法察觉的缺陷：

```verum
type Always is Int{ true };                  // 提示：redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // 错误：empty-refinement-bound
//                                              区间 `101..=49` 为空
```

`Empty` 是无法构造的类型——所有自以为持有 `Empty` 值的调用点都是死代码。在 lint 阶段捕获它比在运行时发现要便宜得多。

## 编写项目本地 AST 规则 {#author-a-project-local-ast-rule}

想在不编写 Rust 编译遍（pass）的情况下禁止生产代码中的 `.unwrap()`？`[lint.custom.ast_match]` 可以声明式地描述 AST 形态：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "请使用 `?` 或 `expect(\"why\")` 代替 unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

其他开箱即用的匹配形态：

```toml
# 禁止所有直接的 `panic(...)` 调用。
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panic 应当置于经精化检查的前置条件之后"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 标出所有 `@deprecated` 项 —— 在发布分支切出前很有用。
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated 项必须在发布前移除"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 禁止应用层中的所有 `unsafe { ... }` 块。
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe 仅保留给运行时 / FFI 桥接代码"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST 模式规则严格比正则表达式规则更精确——它们通过 `verum_ast::visitor::Visitor` 遍历解析后的模块，因此不会在字符串字面量或注释中误触发。请注意，`[[lint.custom]]` 中的 `paths` 与 `exclude` 匹配的是字面路径子串（例如 `"src/"` 或 `"src/legacy/"`），这与使用 glob 模式的 `[lint.per_file_overrides]` 不同。自定义规则与内置规则一样参与 `[lint.severity]`、按文件覆盖以及 `@allow(...)`。

## 以编程方式读取 lint 输出 {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # 统计错误数量
```

该输出模式在各版本之间保持稳定——请参阅
[lint 配置 § 输出格式](/zh/docs/reference/lint-configuration#severity-output-fix-policy)
一节。

## 另请参阅 {#see-also}

- **[参考 → Lint 配置](/zh/docs/reference/lint-configuration)** —— 完整配置模式。
- **[参考 → Lint 规则](/zh/docs/reference/lint-rules)** —— 每条规则及其示例。
- **[架构 → Lint 引擎](/zh/docs/architecture/lint-engine)** —— 内部原理（文本扫描 + AST）。
- **[工具链 → CLI](/zh/docs/tooling/cli)** —— `verum lint` 快速参考。
