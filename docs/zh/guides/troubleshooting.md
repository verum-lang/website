---
sidebar_position: 4
title: 故障排除
description: 常见错误及其解决方法。
locale: "zh"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/zh/docs/guides/troubleshooting"
---

# 故障排除 {#troubleshooting}

常见故障的简明排查方案。如需查看特定诊断码，请运行
`verum explain E####`（例如 `verum explain E310` 或
`verum explain E0601`）。

## 快速开始 {#quick-start}

保持 `match` 表达式对和类型的每个变体穷尽匹配，从而避免编译器报出 `E0601` 错误：

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## 快速分诊——从症状到命令 {#symptom-to-command}

| 症状 | 首选运行命令 | 返回信息 |
|---|---|---|
| 语法、挂载（mount）或类型错误 | `verum check` | 无需代码生成或链接的快速前端诊断 |
| 不熟悉的错误码（`E####` / `W####`） | `verum explain E####` | 规则说明、最小复现示例与修复模式 |
| 精化类型 / `requires` / `ensures` 失败 | `verum verify`（或 `verum verify --dump-smt <DIR>`） | 打印具体的求解器反例，并可选导出 `.smt2` 查询 |
| `&checked T` 逃逸错误（`E310`）或意外的 CBGR 检查 | `verum analyze --escape` | 逃逸分析报告，说明引用为何停留在 Tier 0 |
| 编译器崩溃或内部错误报告 | `verum diagnose show` | 查看捕获的本地崩溃诊断包与轨迹记录 |
| 工具链、链接器或目标环境问题 | `verum doctor` | 检查工具链健康状况、编译目标与环境路径 |

## 构建错误 {#build-errors}

### 精化或契约违规 {#refinement-or-contract-violation}

当 `verum verify` 检测到被违反的后置条件或精化验证义务时，它会输出一份按函数组织的验证报告，其中包含失败的验证义务和反例，而不是 rustc 风格的编译错误块。诊断输出的捕获示例请参见
[工具链 → LSP](/zh/docs/tooling/lsp#diagnostics)。

要在调用点满足前置条件或精化义务：
1. 在调用前通过守卫条件收窄值域（`if input != 0 { divide(10, input) }`），*或者*
2. 在调用方的参数上携带该精化约束（`input: Int { self != 0 }`）。

### `[E310]: borrow conflict or &checked T may escape`（借用冲突或 `&checked T` 可能逃逸） {#e310-borrow-conflict-or-checked-t-may-escape}

逃逸分析未能证明 `&checked T` 引用会停留在其目标的生命周期内（或检测到冲突借用及移动后使用）。你可以选择：
1. 使用受管引用 `&T` 并接受 CBGR 检查（警告 `W1009` 表示停留在 Tier 0 的引用）；*或者*
2. 重构调用方式，使引用的目标可被证明为局部且不逃逸。

### `[E0601]: non-exhaustive patterns`（模式覆盖不完整） {#e0601-non-exhaustive-patterns}

补全缺失的匹配分支。编译器会报告 `match` 表达式中未被覆盖的模式。

### `[E200]` / `[E203]: import or module not found`（未找到导入项或模块） {#e200-e203-import-or-module-not-found}

`mount` 路径拼写有误，或该依赖未在 `verum.toml` 中声明。请运行
`verum check`——它会在代码生成前校验导入与模块解析。

### `error: linking with `cc` failed`（使用 `cc` 链接失败） {#error-linking-with-cc-failed}

你的平台缺少链接器。在 Debian/Ubuntu 上运行：
`apt install build-essential`；在 Arch 上运行：`pacman -S base-devel`；在
macOS 上运行：`xcode-select --install`。

## 验证问题 {#verification-issues}

### “验证引擎超时” {#the-verification-engine-timed-out}

在 `verum.toml` 中，`[verify].solver_timeout_ms` 默认为 `10_000` ms
（10 s），并附带策略倍率（`fast` 为 0.3×、`thorough` 为 2×、
`certified` 为 3×、`synthesize` 为 5×）。在命令行中，`verum verify --timeout`
默认为 `120` 秒。常见超时原因：

- 无界量词：`forall x: Int. P(x)` → 为其添加边界——`forall x in 0..n. P(x)`。
- 复杂非线性运算：升级为 `@verify(thorough)`，或运行
  `verum verify --solver portfolio` 以尝试多种验证策略。
- 缓存了过期结果：运行 `verum clean` 后重试。

在 `verum.toml` 中按项目提高超时上限：

```toml
[verify]
solver_timeout_ms = 30_000
```

### “验证后端对证明义务结果不一致” {#verification-backends-disagreed-on-obligation}

双引擎交叉验证（`@verify(reliable)` 或 `@verify(certified)`）发现两个独立后端给出了不一致的结果。请采集触发失败的源码，连同验证跟踪日志和导出的查询一并保存，以便排查问题：

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### “我能看出证明义务为真，但自动验证无法证明” {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

三种解决手段：
1. **添加一个纯辅助谓词** 来命名关键性质，使验证器可以复用该片段，而无需重新推导。
2. 在 proof 块中 **通过 `have` 提供提示**：
   `have h: x < y by auto;`。
3. **升级为 `@verify(proof)`**（如果还需要可导出的证明证书，则使用 `@verify(certified)`）并显式编写策略证明。

### “无法反射被反射函数 — NotReflectable” {#cannot-reflect-a-reflected-function-notreflectable}

该函数违反了可靠性闸门（纯函数 + 全函数 + 封闭）。
请检查：
- 纯函数（Pure）：无 IO、无变更、无上下文。
- 全函数（Total）：覆盖所有输入。递归时需使用 `decreases` 度量。
- 封闭（Closed）：未从环境中捕获自由变量。

参见 [精化反射 → 局限性](/zh/docs/verification/refinement-reflection)。

## 运行时问题 {#runtime-issues}

### “UseAfterFreeError”（释放后使用错误） {#useafterfreeerror}

CBGR 捕获了一个悬垂引用或无效的代际/纪元头部。
`UseAfterFreeError` 携带以下信息：
- 目标类型名（`type_name`）。
- 期望的代际与纪元（`expected_gen`、`expected_epoch`）以及实际观测到的 `(actual_gen, actual_epoch)` 对（`actual`）。
- 诊断信息 `description`。

这通常意味着某个 `&unsafe T` 在其目标生命周期结束后仍被持有，某个 Arena 在句柄仍存活时被重置，或者某个引用超出了其对应内存分配的生命周期。请审查每个 `&unsafe` 块的 `SAFETY` 注释，确认所声称的不变量确实成立。

### “stack overflow”（栈溢出） {#stack-overflow}

递归过深。你可以选择：
- 改写为带有显式工作列表（worklist）的迭代形式。
- 在 `verum.toml` 中增大派生任务的栈大小：
  `[runtime] task_stack_size = 4_194_304`（0 表示使用操作系统默认值）。
- 对相互递归调用链使用蹦床（trampoline）/ 续延传递风格（CPS）。

### “attempt to panic during panic”（panic 期间再次触发 panic） {#attempt-to-panic-during-panic}

析构函数（`fn drop`）在进程已处于栈展开（unwinding）过程中再次发生 panic。
请确保 `drop` 不会失败：在其内部吞掉或记录错误，而不要向外传播。

### “nursery task panicked”（nursery 任务发生 panic） {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

在启用 `on_error: cancel_all` 时，同级任务会被取消，nursery
返回 `NurseryError.Panic(msg)`。如果该 panic 可恢复，请使用
`recover { NurseryError.Panic(msg) => ... }` 捕获；否则任其继续传播。

## 性能问题 {#performance-issues}

### “我的热点循环运行很慢” {#my-hot-loop-is-slow}

运行 `verum analyze --escape` 检查 CBGR 提升率，并查看各个引用停留在 Tier 0 的原因：

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

较低的提升率意味着大多数 `&T` 引用仍在执行运行时检查。可选方案：
1. 重构代码使引用不发生逃逸——例如对局部集合或切片进行迭代。
2. 显式要求使用 `&checked T`；编译器会明确指出为何无法证明其安全性。
3. 对于已证实为性能热点的内层循环，可使用 `&unsafe T` 并附上 `// SAFETY: ...` 论证说明。

### “构建速度很慢” {#build-is-slow}

```bash
verum build --timings
```

会输出各阶段的耗时。常见瓶颈包括：
- 在包含大量 `@verify(formal)` 函数的大型文件上执行契约与精化验证：将形式化验证范围缩小到关键函数，或在 `verum.toml` 中定义具名的 `[verify.profiles.<name>]` 配置并通过 `verum verify --verify-profile <name>` 选择。
- 在大型 cog 上执行 AOT LLVM 代码生成：在 `[profile.release]` 中调大 `codegen_units`（提高并行度，略微减少跨单元内联）。

### “Release 二进制文件过大” {#release-binary-too-large}

在 `verum.toml` 中调整发布优化与 LTO 配置：

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

在构建时通过 CLI 标志剥离符号：

```bash
verum build --release --lto full --strip
```

使用 `verum build --emit-vbc` 导出 VBC，并检查生成的 `.vbc.txt` 反汇编中体积过大的函数（宏展开过度膨胀是常见原因）。

## 工具链问题 {#toolchain-issues}

### 安装后出现“verum: command not found” {#verum-command-not-found-after-install}

安装程序会将可执行文件放在 `~/.verum/bin`。请将其添加到 `PATH`：

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### “verum.toml not found”（未找到 verum.toml） {#verum-toml-not-found}

你在项目目录之外运行了 `verum build`。请先 `cd` 进入项目目录，或以位置参数传入项目路径（或 `.vr` 文件）：`verum build path/to/project`。

### “LSP 无响应” {#lsp-not-responding}

请在编辑器中查看 Verum Language Server 的输出通道（例如 VS Code 中的 Output → Verum Language Server，或 Neovim 中的 `:LspLog`）。常见原因：
- `PATH` 中的 `verum` 二进制文件不对；请检查 `verum --version`。
- 工作区缺少 `verum.toml`；LSP 需要项目根目录。
- 首次打开大型项目；初始索引可能需要数十秒。

### “`@verify(proof)` 或 `@verify(certified)` 需要证明项” {#verify-proof-or-verify-certified-needs-a-proof-term}

要求经内核检查的证明项的策略会拒绝那些缺少证明体且无法自动消除义务的声明。请在定理或引理上从 `proof by auto;` 开始，然后使用策略（`have`、`induction`、`rewrite`、`smt`）逐步细化。参见 [验证 → 证明](/zh/docs/verification/proofs)。

## 打包与发布问题 {#packaging-issues}

### “发布归档校验和不匹配” {#publication-archive-checksum-mismatch}

客户端会在发送 HTTP 请求之前对源码归档的精确字节流计算哈希，
并与发布元数据中的校验和进行比对。请同时重新生成归档及其元数据，
并确保在计算摘要与上传之间归档内容未发生变化。

注册表版本冲突是服务端返回的另一类响应。关于客户端检查及
注册表集成限制，请参见 [发布](/zh/docs/tooling/cog-packages#publishing)。

### “依赖版本冲突” {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

在各 cog 的 `[dependencies]` 中统一版本约束（例如将 `cog-a` 升级到兼容 `2.0` 的版本，或为 `cog-b` 选择兼容的版本），然后运行 `verum deps update` 刷新 `Verum.lock`。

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

- `verum explain E####` — 查看诊断码的详细说明。
- [崩溃诊断](/zh/docs/tooling/diagnostics) — 报告、面包屑追踪与信号处理。
- [术语表](/zh/docs/reference/glossary) — 所有术语的完整定义。
- [常见问题](/zh/docs/guides/faq) — 常见概念性问题。
- 项目仓库上的 GitHub Discussions
- IRC / Matrix：libera.chat 上的 #verum
