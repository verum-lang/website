---
sidebar_position: 1
title: 参与贡献
description: 如何提出变更建议、提交 Issue 以及发起 Pull Request。
locale: "zh"
canonicalId: "community/contributing"
canonicalSha256: "a3e7e883368e78a5"
slug: "/zh/docs/community/contributing"
---

# 为 Verum 做出贡献 {#contributing-to-verum}

感谢您愿意伸出援手。Verum 项目正是在各种规模的贡献中不断成长的——无论是文档勘误、Bug 报告、重要特性的实现，还是研究原型。

## 从何处开始 {#where-to-start}

### 使用 Verum 时发现了 Bug {#using-verum-and-found-a-bug}

请在项目仓库中提交一个 Issue，并包含以下信息：
- `verum --version` 的输出。
- 最小复现示例（尽量控制在 20 行以内）。
- 您的预期结果与实际发生的情况。
- 构建命令、操作系统以及 CPU 架构。

仓库根目录下的模板会自动引导填写其余标签与字段。

**如果编译器本身发生崩溃（panic 或 `segmentation fault`）**，工具链已经在 `~/.verum/crashes/` 下生成了结构化报告。请通过以下命令将其打包附带：

```bash
verum diagnose bundle --scrub-paths     # 可安全分享的 tar.gz 压缩包
# 或者，如果已配置 `gh` CLI：
verum diagnose submit --dry-run         # 先预览，确认无误后去掉 --dry-run
```

该报告包含编译器崩溃时所处的阶段、堆栈回溯（backtrace）、完整命令以及经过过滤的环境变量（疑似敏感密钥的环境变量会自动脱敏；`--scrub-paths` 还会将 `$HOME` 替换为 `~`，并将用户名替换为 `<user>`）。完整工作流请参阅**[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

### 想要提出新特性建议 {#want-to-suggest-a-feature}

小型补充：提交一个 Issue，描述清楚使用场景即可。

任何涉及语言表层语法、类型系统或标准库 ABI 的变更：**请先撰写 RFC**。模板位置：`docs/rfcs/TEMPLATE.md`（目前尚未提供模板——在该文件落地前请先以自由格式撰写 RFC）。

RFC 在合并前需经过**两周的公开征求意见期**。重大变更（如类型系统改动、验证模型改动）可能需要更长时间。

### 想要实现某项功能 {#want-to-implement-something}

1. **查看 [Issue 追踪器](https://github.com/verum-lang/verum/issues)**，了解当前正在推进的工作并与维护者讨论优先级。
2. **在动手前先在 Issue 中认领**——避免重复劳动。
3. **尽早提交草稿 PR**——在标题中标注“WIP”，推送初步代码并在继续打磨前先获取反馈。
4. **测试与文档**：对于任何非平凡改动，这两项都是强制要求。

## 开发环境搭建 {#development-setup}

```bash
git clone <repository-url>
cd verum
./scripts/bootstrap.sh           # 安装 Rust 1.82+、LLVM 21 及内置 SMT 求解器
cargo build --release -p verum_cli
./target/release/verum --version
```

首次运行引导脚本通常需要 20–40 分钟（主要耗时在 LLVM 编译）。

### 编译器开发 {#working-on-the-compiler}

```bash
cargo build -p verum_compiler
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench smt_obligations
```

Crate 分布图：
- `verum_lexer`、`verum_fast_parser`、`verum_ast`、`verum_types`、`verum_cbgr`、`verum_smt`、`verum_vbc`、`verum_codegen`、`verum_verification`、`verum_compiler`、`verum_cli`、`verum_lsp`、`verum_workbench`。

各 Crate 的具体职责请参阅[架构 → Crate 分布图](/zh/docs/architecture/crate-map)。

### 标准库开发 {#working-on-the-stdlib}

```bash
cd core
# .vr 文件；就地编辑
cd ..
cargo test -p verum_compiler --test stdlib
```

### 文档站点开发 {#working-on-the-docs-site}

文档托管在单独的 website 仓库中。该站点是一个 Docusaurus 项目：

```bash
cd website
npm ci
npm run start
```

详情请参阅 website 仓库的 README。

## 代码规范 {#code-standards}

### Rust（编译器代码） {#rust-compiler-code}

- **代码格式化**：提交前运行 `cargo fmt`。CI 会强制检查。
- **静态检查**：必须通过 `cargo clippy --all-targets --all-features -- -D warnings`。
- **测试**：单元测试写在对应文件内的 `#[cfg(test)]` 中；集成测试放在 `tests/` 目录下。每个新增的 `pub fn` 都需要附带包含示例的 rustdoc 文档注释。
- **Panic 策略**：库 Crate **绝不能**在面对用户输入时发生 panic（应传播 `Result`）。二进制 Crate（`verum_cli`）可在遇到不可恢复的系统错误时携带清晰信息 panic。
- **Unsafe 代码**：必须配以 `// SAFETY:` 注释，充分说明其不变式依据。

### Verum（标准库与测试） {#verum-stdlib-tests}

- 提交前运行 **`verum fmt`**。
- 必须通过 **`verum lint --strict`**。
- 在任何承担关键不变式约束的位置使用**精化类型**。
- 默认使用 **`@verify(static)`**；对于安全关键函数，逐步升级为 `@verify(formal)`。

### 提交信息 {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

类型（type）包括：`feat`、`fix`、`perf`、`refactor`、`docs`、`test`、`build`、`chore`。示例：

```
feat(smt): add SyGuS adapter integration

Route synthesis obligations (@verify(synthesize)) to a SyGuS-capable
adapter. The default adapter doesn't support SyGuS; the router now
checks the obligation kind at classification time and dispatches
accordingly.

Closes #1234.
```

### Pull Request 流程 {#pull-request-flow}

1. Fork 本仓库。
2. 创建分支：`feat/short-description` 或 `fix/short-description`。
3. 尽早推送并标记为 Draft（草稿）。
4. 通过追加新的提交来响应评审反馈，让评审者能够看到演进过程。
5. 获得批准后，维护者会将提交压缩合并（squash + merge）。

评审期间**不要**向 PR 分支执行强制推送（force-push）——这会丢失讨论上下文。我们更倾向于追加式提交，合并时再统一压缩。

### 评审检查清单 {#review-checklist}

请求评审前请确认：

- [ ] `cargo fmt` 检查无误。
- [ ] `cargo clippy -- -D warnings` 检查无误。
- [ ] `cargo test --workspace` 全部通过。
- [ ] 提交信息符合格式规范。
- [ ] 新增行为均配有对应测试。
- [ ] 公共 API 变更已补充文档（rustdoc 或官网文档）。

## 许可协议 {#licensing}

Verum 采用 **Apache-2.0 OR MIT** 双重许可。您的贡献也将按相同条款被接纳。提交 PR 即表示您证明自己符合 Developer Certificate of Origin（开发者原创声明，DCO）的要求。

## 沟通渠道 {#communication}

- **GitHub**：Issue 与 Pull Request。
- **Discussions**：用于非 Bug 报告类的开放式讨论与提问。
- **Matrix**：`#verum:matrix.org`。
- **每周答疑时间（Office hours）**：每周四 18:00 UTC 在 Matrix 频道举行。
- **安全问题**：`security@verum-lang.org`——PGP 公钥见 `SECURITY.md`。

## 向后兼容性 {#backwards-compatibility}

### 1.0 之前 {#before-1-0}

Verum 目前处于 1.0 之前的阶段。**破坏性变更仍会发生**。我们会尽量减少此类变更并在发行说明中公告；在 1.0 之前阶段尚不能依赖语义化版本控制（semver）的兼容性保证。

### 1.0 之后 {#after-1-0}

启用稳定的语义化版本控制（semver）。`1.x` 不会在未经过至少一个次要版本的弃用过渡期之前破坏 `1.x-1` 的 API 契约。

## 核心团队决策流程 {#core-team-decision-process}

- **消极共识（Lazy consensus）**：适用于无争议的变更。将 PR 保持开启 48 小时；若无异议即可合并。
- **多数表决（Majority vote）**：适用于核心维护者之间对语言或标准库 ABI 变更的决策。
- **RFC 批准**：任何涉及语法、类型系统、验证模型或 VBC（Verum 字节码）操作码集变更的改动，均需经过 RFC 批准。

## 期望与要求 {#expectations}

- **及时回应评审**：如果变更处于活跃评审中，请在一周内回应。
- **持续跟进自己提交的 Issue**：问题解决后请及时关闭 Issue；如果已不再继续跟进，请更新状态。
- **欢迎新人**：每一位 Verum 工程师都曾是初次贡献者。

## 致谢与认可 {#recognition}

所有贡献都会记录在发行说明和 `AUTHORS` 文件中。重要贡献——尤其是对标准库模块或新验证后端的持续投入——还会在版本发布博客文章中予以特别致谢。

## 相关文档 {#related}

- **[行为准则](/zh/docs/community/code-of-conduct)**——我们共同遵守的社区规范。
- **[架构 → Crate 分布图](/zh/docs/architecture/crate-map)**——各个 Crate 的职责说明。
