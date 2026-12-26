---
sidebar_position: 1
title: 参与贡献
description: 如何提出变更、提交 Issue 与发起 Pull Request。
locale: "zh"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/zh/docs/community/contributing"
---

# 为 Verum 做出贡献 {#contributing-to-verum}

感谢你愿意参与建设。Verum 项目的成长离不开各种规模的贡献——无论是文档勘误、缺陷报告、一致性测试，还是编译器与标准库实现以及研究型原型。

## 从哪里开始 {#where-to-start}

### 使用 Verum 时发现了缺陷 {#using-verum-and-found-a-bug}

请在项目仓库提交 Issue，并附带以下信息：

- `verum --version` 的输出。
- 最小复现示例（尽量控制在 20 行以内）。
- 预期行为与实际行为的差异。
- 构建命令、操作系统与 CPU 架构。

**如果编译器本身发生崩溃（panic 或 `segmentation fault`）**，工具链已在 `~/.verum/crashes/` 下生成结构化崩溃报告。可通过以下命令打包提交：

```bash
verum diagnose bundle --scrub-paths     # 生成可安全分享的 tar.gz
# 如果已配置 `gh` CLI：
verum diagnose submit --dry-run         # 先预览，确认后去掉 --dry-run
```

报告包含崩溃时所处的编译阶段、调用栈、精确命令以及过滤后的环境变量（疑似密钥的变量会自动脱敏；`--scrub-paths` 还会将 `$HOME` 替换为 `~`、用户名替换为 `<user>`）。完整流程请参阅 **[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

### 想提出新特性建议 {#want-to-suggest-a-feature}

小型增补可直接提交描述使用场景的 Issue。

凡涉及语言表层语法、类型系统、验证模型或标准库 ABI 的变更，请先**提出 RFC**：以设计 Issue 或 Pull Request 形式阐明动机、语法影响、类型系统规则与备选方案。

RFC 在合并前需经过**为期两周的公开征求意见期**；重大提案（类型系统或验证模型变更）可能耗时更长。

### 想动手实现某项工作 {#want-to-implement-something}

1. **查看 [Issue 跟踪列表](https://github.com/verum-lang/verum/issues)**，了解进行中的任务并与维护者对齐优先级。
2. **动工前在 Issue 中认领**，避免重复劳动。
3. **尽早提交 Draft PR**——标题注明 “WIP”，推送初步实现并在打磨细节前收集反馈。
4. **测试与文档**是任何非平凡变更的必备条件。

## 开发环境搭建 {#development-setup}

前置条件：

- **Rust 工具链**：由 `rust-toolchain.toml` 锁定（Rust 2024 edition；运行 `cargo` 时 `rustup` 会自动安装锁定的 nightly 版本）。
- **LLVM 23.1.8**：通过 `./llvm/build.sh` 在本地构建至 `llvm/install/`（`verum_llvm_sys` 与 `verum_codegen` 链接于此）。
- 默认构建会从 `vendor/z3` 中的源码编译 Z3 5.5.0。可选的 cvc5 后端需要 cvc5 1.5.0。
- **宿主操作系统**：原生支持 macOS 或 Linux；Windows 可通过 MSVC 或 WSL2 支持。

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# 可选：如果参与 cvc5 后端开发，同时初始化其子模块：
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # 在 llvm/install/ 构建本地 LLVM 23.1.8
cargo build --release -p verum_cli
./target/release/verum --version
```

如果要将 LLVM 源码、构建文件和安装目录放在仓库之外，请在构建前将 `VERUM_LLVM_BUILD_ROOT` 设置为绝对路径。更换 SDK 版本时请使用新目录。

### 参与编译器开发 {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

核心 crate 包括 `verum_common`、`verum_lexer`、`verum_fast_parser`、`verum_parser`、`verum_ast`、`verum_types`、`verum_cbgr`、`verum_smt`、`verum_kernel`、`verum_vbc`、`verum_codegen`、`verum_verification`、`verum_modules`、`verum_compiler`、`verum_cli`、`verum_lsp`、`verum_dap` 与 `verum_workbench`。

完整工作区结构与各 crate 职责请参阅[架构 → Crate 地图](/zh/docs/architecture/crate-map)。

### 参与标准库与一致性套件开发 {#working-on-the-stdlib-and-conformance-suite}

标准库源码位于 `core/`，一致性测试套件位于 `core-tests/` 与 `vcs/specs/`：

```bash
# 通过编译器测试套件校验 core/ 标准库契约
cargo test -p verum_compiler --test core_stdlib_validation_test

# 运行 Verum 一致性套件（VCS）
cd vcs
make test-l0 test-l1
```

### 参与文档站点开发 {#working-on-the-docs-site}

公开文档位于独立的 `website` 仓库，采用 **Omnitron Lumen** 与 **Prism** 配合 Node 24 与 `pnpm` 构建：

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # 启动带热重载的 Lumen 开发服务器
pnpm check           # 运行 Lumen 语料、翻译与一致性门禁
pnpm build           # 执行完整受检生产构建
```

包仓库认证与发布验证门禁详见 `website` 仓库的 `README.md`。

## 代码规范 {#code-standards}

### Rust（编译器代码） {#rust-compiler-code}

- **格式化**：提交前运行 `cargo fmt --all`。
- **警告与静态检查**：`RUSTFLAGS="-D warnings" cargo build --workspace --locked` 与 `cargo clippy --workspace --all-targets` 必须零警告通过。
- **测试**：将测试放入 `tests/` 目录（而非内联 `#[cfg(test)]` 块）。每个新增 `pub fn` 均需编写 rustdoc 注释。
- **语义类型**：面向 Verum 的边界统一使用 `verum_common::{List, Text, Map, Set, Maybe, Shared}`，而非原始 Rust 标准库集合。
- **有界遍历**：禁止使用栈扩容库或增大线程栈来绕过深度递归，应改用显式有界工作队列与结构有界操作。
- **VBC 内建原语**：语言与标准库原语须实现为在解释器与原生后端直接降级的 VBC 内建操作，禁止编写项目自研 C/C++ 垫片层。
- **Panic 准则**：库 crate **绝不得**在用户输入上发生 panic（应返回 `Result`）；可执行 crate（`verum_cli`）可在不可恢复的系统错误时输出清晰错误信息。
- **Unsafe**：每个 `unsafe` 代码块都必须附带说明不变量的 `// SAFETY:` 注释。

### Verum（标准库与测试） {#verum-stdlib-tests}

- **语法**：严格遵循 `grammar/verum.ebnf`（`type Name is ...`、`implement`、`mount`、`Heap`、`List`、`Text`、`f"..."`、`@macro(...)`，无 Rust 风格 `!` 宏语法）。
- 提交前运行 **`verum fmt`**。
- **`verum lint --deny-warnings`** 必须通过。
- 凡涉及核心不变量处均应使用**精化类型**。
- **验证标注**：项目配置档案默认采用 `runtime`（`application` 与 `systems`）或 `formal` / `certified`（`research`），且 `[verify].default_strategy` 默认值为 `"formal"`；请为安全关键的标准库函数显式标注 `@verify(formal)`（或更高级别）。

### 提交信息规范 {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

类型：`feat`、`fix`、`perf`、`refactor`、`docs`、`test`、`build`、`chore`、`ci`。示例：

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Pull Request 流程 {#pull-request-flow}

1. Fork 仓库。
2. 创建分支：`feat/short-description` 或 `fix/short-description`。
3. 尽早推送并标记为 Draft。
4. 通过追加提交回应评审意见，便于评审者追踪演进过程。
5. 编写清晰、自解释的提交信息以服务长期历史维护。

评审期间请**不要**向 PR 分支执行 force-push，以免破坏评审上下文。

### 评审前检查清单 {#review-checklist}

请求评审前请确认：

- [ ] `cargo fmt --all -- --check` 通过。
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` 无警告通过。
- [ ] `cargo clippy --workspace --all-targets` 无警告通过。
- [ ] `cargo test --workspace --lib --bins` 通过。
- [ ] 涉及语言或标准库变更时 `cd vcs && make test-l0 test-l1` 通过。
- [ ] 提交信息符合规范。
- [ ] 新行为配有相应测试。
- [ ] 公开 API 变更已更新文档（rustdoc 与文档站点）。

## 许可协议 {#licensing}

Verum 为开源项目（MIT / Apache-2.0 许可条款见仓库根目录 `LICENSE` 文件与工作区 `Cargo.toml`）。提交 PR 即表示你遵守 Developer Certificate of Origin，并同意按项目许可协议发布你的贡献。

## 沟通渠道 {#communication}

- **GitHub**：Issue、Pull Request 以及用于开放讨论的 Discussions。
- **Zulip**：`verum-lang.zulipchat.com`，用于日常技术交流与答疑时段。
- **安全漏洞**：请私下发送至 `security@verum-lang.org`，切勿直接公开提交 Issue。

## 向后兼容性 {#backwards-compatibility}

### 1.0 之前 {#before-1-0}

Verum 仍处于 1.0 之前的阶段，**可能发生破坏性变更**。我们会尽量减少破坏性改动并在发布说明中提前公告；1.0 之前无法依赖 semver 承诺。

### 1.0 之后 {#after-1-0}

遵循稳定 semver 承诺：`1.x` 不会在缺少至少一个小版本弃用过渡期的情况下破坏 `1.x-1` 的 API 契约。

## 核心团队决策机制 {#core-team-decision-process}

- **静默共识**：适用于无争议变更——PR 开放 48 小时无异议即可合并。
- **多数表决**：核心维护者就语言或标准库 ABI 变更进行表决。
- **RFC 审批**：凡涉及语法、类型系统、验证模型或 VBC 操作码集合的变更均需 RFC 批准。

## 社区期望 {#expectations}

- **及时回应评审**：处于活跃评审阶段的 PR 请在一周内响应。
- **跟进所提 Issue**：问题解决后及时关闭，若不再推进也请更新状态。
- **友善对待新人**：每位 Verum 开发者都曾有过第一次贡献。

## 贡献致谢 {#recognition}

所有贡献均记录在提交历史与发布说明中。显著贡献——特别是对标准库模块或验证基础设施的持续投入——会在版本发布博客中特别致谢。

## 相关页面 {#related}

- **[行为准则](/zh/docs/community/code-of-conduct)** — 社区成员共同遵守的规范。
- **[架构 → Crate 地图](/zh/docs/architecture/crate-map)** — 各个 crate 的职责说明。
