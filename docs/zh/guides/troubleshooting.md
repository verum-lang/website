---
sidebar_position: 4
title: 故障排除
description: 常见错误及其解决方法。
locale: "zh"
canonicalId: "guides/troubleshooting"
canonicalSha256: "8cab7c3adac74881"
slug: "/zh/docs/guides/troubleshooting"
---

# 故障排除 {#troubleshooting}

常见故障的简明排查方案。如需查看特定错误码，请运行
`verum explain V####`。

## 构建错误 {#build-errors}

### 在调用点违反精化约束 {#refinement-violated-at-call-site}

**本节此前曾展示了一段针对该错误的虚构输出记录，现已更正而非直接修补。** 经直接测试：
一个要求 `b != 0` 的函数在以字面量 `0` 调用时，在 `verum verify` 下报告的是
`Proved`——而非失败。因此，此前的说法（“SMT 求解器会拒绝未确立的调用点义务”）
目前无法复现，无论其失败输出形态如何。如果你确实遇到了此类情况，真正的
`verum verify` 输出是按函数组织的报告并附带原始反例，而不是锚定到源码行的
`error[...]` 块——真实输出形态（针对后置条件而非前置条件，该部分已独立确认）
请参见 [工具链 → LSP](/zh/docs/tooling/lsp#diagnostics) 中捕获的示例。

如果在调用前收窄值域（`if input != 0 { divide(10,
input) }`）或将参数类型改为 `Int { self != 0 }`
后仍无法解决你遇到的问题，说明你发现了一个值得报告的问题，而非已知模式。

### `[V5201]: cannot prove reference is safe for &checked T`（无法证明引用对 `&checked T` 是安全的） {#v5201-cannot-prove-reference-is-safe-for-checked-t}

逃逸分析未能将 `&T` 提升为 `&checked T`。你可以选择：
1. 去掉 `checked`——接受运行时检查（1.2–1.7 ns）；*或者*
2. 重构调用方式，使引用的目标可被证明为局部作用域内有效。

### `[V4101]: non-exhaustive patterns`（模式覆盖不完整） {#v4101-non-exhaustive-patterns}

补全缺失的分支。编译器会输出缺失的模式：

```
note: pattern `Err(ConnectionError.Timeout { .. })` not covered
```

### `[V1001]: `mount` target not found`（未找到 `mount` 目标） {#v1001-mount-target-not-found}

路径拼写有误，或该依赖未在 `verum.toml` 中声明。请运行
`verum check`——它会在编译前校验导入。

### `error: linking with `cc` failed`（使用 `cc` 链接失败） {#error-linking-with-cc-failed}

你的平台缺少链接器。在 Debian/Ubuntu 上运行：
`apt install build-essential`；在 Arch 上运行：`pacman -S base-devel`；在
macOS 上运行：`xcode-select --install`。

## SMT 问题 {#smt-issues}

### “求解器超时” {#the-solver-timed-out}

每条证明义务的默认超时时间为 5 s。常见原因：
- 无界量词：`forall x: Int. P(x)` → 为其添加边界——`forall x in 0..n. P(x)`。
- 复杂非线性运算：升级为 `@verify(thorough)`——这会让默认适配器与具备
  CAD 能力的适配器（更擅长非线性算术）竞速求解。
- 缓存了过期结果：运行 `verum clean` 后重试。

按项目提高超时上限：`verum.toml [verify] solver_timeout_ms = 30_000`。

### “求解器对证明义务结果不一致” {#solvers-disagreed-on-obligation}

组合求解（portfolio run）发现两个适配器给出了相互矛盾的结果。这种情况非常罕见——
通常是求解器本身的缺陷。请连同触发失败的源码及证明器跟踪日志
（`VERUM_TRACE_PROOFS=1 verum verify …`）
一并提交报告，以便 Verum 团队向上游反馈。

### “我能看出证明义务为真，但求解器无法证明” {#i-can-see-my-obligation-is-true-but-the-solver-can-t}

三种解决手段：
1. **添加一个纯辅助谓词** 来命名关键谓词。求解器可以复用该片段，而无需重新推导。
2. 在 proof 块中 **通过 `have` 提供提示**：
   `have h: x < y by auto;`。
3. **升级为 `@verify(certified)`** 并手动编写证明。

### “无法反射被反射函数 — NotReflectable” {#cannot-reflect-a-reflected-function-notreflectable}

该函数违反了可靠性闸门（纯函数 + 全函数 + 封闭）。
请检查：
- 纯函数（Pure）：无 IO、无变更、无上下文。
- 全函数（Total）：覆盖所有输入。递归时需使用 `decreases` 度量。
- 封闭（Closed）：未从环境中捕获自由变量。

参见 [精化反射 → 局限性](/zh/docs/verification/refinement-reflection)。

## 运行时问题 {#runtime-issues}

### “UseAfterFreeError”（释放后使用错误） {#useafterfreeerror}

CBGR（基于能力与代际的引用）捕获了一个悬垂引用。该错误包含：
- 指针地址。
- 期望与实际的代际（generation）及纪元（epoch）。
- 创建位置与尝试解引用位置的栈回溯。

这几乎总是意味着某个 `&unsafe T` 在其目标生命周期结束后仍被持有，
或者某个引用被存入了静态 / 全局变量并超出了对应内存分配的生命周期。
请审查该 `&unsafe` 块的 `SAFETY` 注释；确认所声称的不变量确实成立。

### “stack overflow”（栈溢出） {#stack-overflow}

递归过深。你可以选择：
- 改写为迭代形式。
- 增大栈空间：`verum.toml [runtime] stack_size = 4_194_304`。
- 对相互递归调用链使用蹦床（trampoline）/ CPS。

### “attempt to panic during panic”（panic 期间再次触发 panic） {#attempt-to-panic-during-panic}

析构函数（`fn drop`）在进程已处于栈展开（unwinding）过程中再次发生 panic。
请确保 `drop` 不会失败：在其内部吞掉或记录错误，而不要向外传播。

### “nursery task panicked”（nursery 任务发生 panic） {#nursery-task-panicked}

```
NurseryError.Panic { task_name, info }
```

在启用 `on_error: cancel_all` 时，同级任务会被取消；nursery
返回该错误。如果该 panic 可恢复，请使用 `recover { NurseryError.Panic(_) => ... }`
捕获；否则任其继续传播。

## 性能问题 {#performance-issues}

### “我的热点循环运行很慢” {#my-hot-loop-is-slow}

运行 `verum analyze --escape`：

```
function          total   tier0   tier1   tier2   promoted
tight_loop           48      45       3       0     3/48 (6.3%)
```

较低的提升率意味着大多数 `&T` 引用仍在执行运行时检查。可选方案：
1. 重构代码使引用不发生逃逸——例如对局部数组进行迭代。
2. 显式要求使用 `&checked T`；编译器会明确指出为何无法证明其安全性。
3. 对于已证实为性能热点的内层循环，可使用 `&unsafe T` 并附上 `SAFETY` 论证块。

### “构建速度很慢” {#build-is-slow}

```bash
verum build --timings
```

会显示各阶段的耗时。常见瓶颈包括：
- 在包含大量 `@verify(formal)` 函数的大型文件上执行 Phase 3a 契约或 Phase 4 精化验证：
  缩小需要 SMT 验证的范围，或仅通过 `[verify.modules.*]` 为确实需要的函数提高
  `[verify] solver_timeout_ms`。
- 在大型 cog 上执行 Phase 7（AOT：VBC（Verum 字节码） → LLVM）：在
  `[profile.release]` 中调大 `codegen_units`（提高并行度，略微减少内联）。

### “Release 二进制文件过大” {#release-binary-too-large}

```toml
[profile.release]
optimize = "aggressive"
lto      = "full"
strip    = true
panic    = "abort"
```

使用 `verum build --emit-vbc` 导出 VBC，并检查
`target/release/*.vbc.txt` 中体积过大的函数
（宏展开过度膨胀是常见原因）。

## 工具链问题 {#toolchain-issues}

### 安装后出现“verum: command not found” {#verum-command-not-found-after-install}

安装程序会将可执行文件放在 `~/.verum/bin`。请将其添加到 `PATH`：

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### “verum.toml not found”（未找到 verum.toml） {#verum-toml-not-found}

你在项目目录之外运行了 `verum build`。请先 `cd` 进入项目目录，
或指定 `--manifest-path path/to/verum.toml`。

### “LSP 无响应” {#lsp-not-responding}

请在编辑器中检查日志：在 VS Code 中运行 `VerumLSPLog` 命令，或在
neovim 中运行 `:LspLog`。常见原因：
- PATH 中的 `verum` 二进制文件不对；请检查 `verum --version`。
- 工作区缺少 `verum.toml`；LSP 需要项目根目录。
- 首次打开超大型项目；初始索引可能需要数十秒。

### “`@verify(certified)` 需要证明项，但我没有提供” {#verify-certified-needs-a-proof-term-but-i-didn-t-supply-one}

在本页其他 `error[V####]` 风格示例被证实为格式虚构之前（见上文说明），
此处原先展示的输出记录并未经过独立复核，因此已直接移除，
不再未经核验地沿用。如果 `@verify(certified)`
拒绝了缺少证明项的声明，请先从 `proof by auto` 开始，再逐步细化。参见
[验证 → 证明](/zh/docs/verification/proofs)。

## 打包与发布问题 {#packaging-issues}

### “发布归档校验和不匹配” {#publication-archive-checksum-mismatch}

客户端会在发送 HTTP 请求之前对源码归档的精确字节流计算哈希，
并与发布元数据中的校验和进行比对。请同时重新生成归档及其元数据，
并确保在计算摘要与上传之间归档内容未发生变化。

注册表版本冲突是服务端返回的另一类响应。关于客户端检查及
注册表集成限制，请参见 [发布](/zh/docs/tooling/cog-packages#publishing)。

### “依赖版本冲突” {#dependency-version-conflict}

```
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

将 cog-a 升级到使用 serde 2.0（如有提供），或在 `[overrides]` 中将 cog-b
固定到与 serde 1.4 兼容的版本。

## 编译器崩溃（panic、SIGSEGV 等） {#compiler-crashes-panics-sigsegv}

如果 `verum` 发生崩溃——触发 panic 或因 `[1] … segmentation fault` 终止——
工具链已经自动捕获了详细信息。无需使用自定义日志重新运行；
直接查看崩溃报告器刚刚写入的报告即可。

### 定位报告 {#locate-the-report}

```bash
verum diagnose list
```

每一行都会显示报告路径、类型（`panic` 或致命信号）、消息、构建标识
以及编译流水线的 *最后已知阶段*。通常仅凭该阶段就足以对崩溃进行归类。

### 读取最新报告 {#read-the-most-recent-report}

```bash
verum diagnose show                       # 完整人类可读格式
verum diagnose show --json                # 结构化格式
verum diagnose show --scrub-paths         # 脱敏路径，可安全公开发布
```

报告包含以下内容：

- 完整的 `verum …` 命令、当前工作目录（cwd）及经过过滤的环境变量；
- 构建标识（`verum` 版本、git SHA、构建配置、目标平台、
  `rustc` 版本）——足以供任何人复现该构建；
- 一直延伸到失败阶段的面包屑追踪记录
  （例如 `compiler.phase.generate_native`、`compiler.phase.verify`）；
- Rust 栈回溯信息。

如果栈回溯中只显示经过名称修饰（mangled）的 LLVM 符号，请使用
`release-debug-tables` 配置重新构建并重试——行号表会输出到外部
`.dSYM` / `.dwp` 包中，报告器会自动读取它们：

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # 复现崩溃
verum diagnose show                              # 现在可以解析 file:line
```

### 提交 issue {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # 生成用于附带的 tar.gz 压缩包
verum diagnose submit --dry-run                  # 或交由 gh 提交
```

`submit` 会通过 `gh` CLI 构造一个 GitHub issue，并预填最新报告的摘要
（路径已脱敏）。完整工作流请参见
**[工具链 → 崩溃诊断](/zh/docs/tooling/diagnostics)**。

## 获取更多帮助 {#getting-more-help}

- `verum explain V####` — 查看错误码的详细说明。
- [崩溃诊断](/zh/docs/tooling/diagnostics) — 报告、面包屑追踪与信号处理。
- [术语表](/zh/docs/reference/glossary) — 所有术语的完整定义。
- [常见问题](/zh/docs/guides/faq) — 常见概念性问题。
- 项目仓库上的 GitHub Discussions
- IRC / Matrix：libera.chat 上的 #verum
