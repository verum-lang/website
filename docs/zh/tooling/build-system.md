---
sidebar_position: 2
title: 构建系统
description: "Verum 文档：构建系统。"
locale: "zh"
canonicalId: "tooling/build-system"
canonicalSha256: "bce2e3bae02ea545"
slug: "/zh/docs/tooling/build-system"
---

# 构建系统 {#build-system}

`verum build` 以增量和并行方式运行完整的编译流水线（见[架构](/zh/docs/architecture/compilation-pipeline)）。

## 构建配置（Profile） {#profiles}

三种内置配置：

- **`dev`**（默认）—— 快速编译、包含调试信息、启用 CBGR（基于能力与代际的引用）、`@verify(static)`。
- **`release`** —— LLVM -O3、LTO、剥离符号、激进的 CBGR 提升优化。
- **`bench`** —— release 配置加上面向剖析的提示，保留调试符号。

可在 `verum.toml` 中自定义：

```toml
[profile.release]
optimize = "aggressive"        # none | balanced | aggressive
lto      = "thin"              # off | thin | full
codegen-units = 1              # 越少则优化越好，但编译更慢
strip    = true
panic    = "abort"             # abort | unwind
debug    = false
incremental = false            # 每次变更强制全新构建

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## 增量编译 {#incremental-compilation}

按函数粒度记录指纹，以源码和依赖项哈希为键。修改 `src/lib.vr` 只会使实际发生变更的函数及其传递下游失效。缓存存放在 `target/.verum-cache/` 中。

对于 50 K-LOC 项目，改动一行代码后的典型重新构建耗时约为 ~200 ms。

## 并行度 {#parallelism}

- **类型推导**：通过 `rayon` 按模块并行。
- **MIR 优化**：按函数并行。
- **代码生成（Codegen）**：按翻译单元并行，可通过 `codegen-units` 配置。
- **SMT 验证**：按验证义务并行，共享缓存。

`verum build -j 16` 可显式设置并行度级别。

## 交叉编译 {#cross-compilation}

```bash
verum build --target aarch64-linux-gnu
verum build --target wasm32-wasi
verum build --target aarch64-apple-darwin
```

`--target <triple>` 会直接透传给 LLVM —— CLI 不会按固定列表校验它，因此任何 LLVM 后端能够识别的三元组均可请求。目前已完成端到端验证（模块三元组、分平台运行时实现以及零未定义 libc 符号的链接目标文件）的目标包括：`x86_64-unknown-linux-gnu`、`aarch64-unknown-linux-gnu`、`x86_64-apple-darwin`、`aarch64-apple-darwin` 和 `x86_64-pc-windows-msvc`。其他三元组——`wasm32-*`、`riscv64gc-*` 以及嵌入式目标——预期基于相同机制工作，但尚未逐一完成独立验证。

**`verum` 不捆绑 sysroot、交叉链接器或平台 SDK。** 最终链接需要单独安装目标平台自身的工具链——具体要求以及 `verum.toml` 中 `[cross_compile]` 当前支持和尚不支持的内容，请参阅[安装 → 交叉编译 Verum 程序](/zh/docs/getting-started/installation#cross-compiling-verum-programs)。

## 构建脚本——刻意不提供 {#build-scripts-there-are-none-on-purpose}

Verum 没有 `build.vr`，也没有构建脚本阶段。构建脚本本质上是类型检查器看不见的第二个程序，只能通过 stdout 约定与构建过程通信；而它通常用来做的两件事，在这里都是语言的一等构造。

**原生库**直接在使用处声明，链接参数也由声明自动推导：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**编译期资源读取与代码生成**由 `meta` 函数承担，它们在编译期间运行，并像普通函数一样接受类型检查。`BuildAssets` 为只读且受限于项目目录内；`CompileDiag` 会将缺失输入转化为真正的编译器诊断信息，而不是让构建进程直接崩溃：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

关于 `meta` 函数的运行时机请参阅 [meta/staging](/zh/docs/language/meta/staging)，关于生成代码而非读取数据请参阅 [meta/token-api](/zh/docs/language/meta/token-api)。

## 特性开关（Features） {#features}

Cargo 风格的特性标志：

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## 链接 {#linking}

CLI 标志处理常见场景；清单中的 `[linker]` 节负责按平台覆盖配置。

**快速开关**（与 CLI 标志一一对应）：

```bash
verum build --lto thin            # 链接时优化（LTO）
verum build --lto full            # 最大优化收益，链接耗时更长
verum build --static-link         # 请求静态链接；需自行检查产物
verum build --strip               # 剥离所有符号
verum build --strip-debug         # 仅剥离调试信息，保留符号名
```

**清单配置节**：

```toml
[linker]
# 全局默认值
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# 按平台覆盖 — 在匹配的目标平台上与全局默认值合并。
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

显式请求的外部库仍属于程序的依赖项。无论是 `--static-link` 还是静态包含外部库，都不能证明其符合[无 libc 一致性](/zh/docs/architecture/no-libc-architecture)。

按配置作用域覆盖（仅在 `release` 中生效的生产级优化）：

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

单次构建中的优先级顺序为：`CLI 标志 > [profile.<active>.linker] > [linker.<os>] > [linker] > 默认值`。

## 输出中间产物 {#emitting-intermediate-artefacts}

当需要逐步检查编译器输出时：

```bash
verum build --emit-asm      # → target/*.s       （特定目标平台的汇编）
verum build --emit-llvm     # → target/*.ll      （可读的 LLVM IR）
verum build --emit-bc       # → target/*.bc      （LLVM 位码，供外部 LTO 使用）
verum build --emit-types    # → 源码同目录 *.vtyp （受限类型快照）
verum build --emit-vbc      # → target/*.vbc.txt （VBC 反汇编）
verum build --keep-temps    # 构建完成后不删除临时文件
```

`--emit-types` 会在输入源文件旁导出可选的 `.vtyp` 快照。其源码提取器支持一组受限的显式类型注解。对于无法保留的契约——包括泛型或依赖上下文的声明、推导返回类型以及导入声明的身份——它会报错。隐式 prelude 也属于导入，因此使用它的普通模块尚不受此导出器支持。导出错误绝不能被视为成功的快照。标准库 VBC（Verum 字节码）归档及其类型检查元数据使用单独的格式。

以上标志可任意组合传入；每个标志彼此独立。设置这些标志后将取代输出二进制文件（例如仅传入 `--emit-llvm` 的构建会在原生代码生成阶段之前停止）。

## 降级即构建错误 {#degradation-is-a-build-error}

当编译器无法正确完成某项工作时，它会直接中止，而不是生成一个看似能链接但运行行为诡异的产物。两个典型例子：单态化失败会导致泛型调用点解析到被擦除的函数体，而签名冲突会导致函数只有声明没有函数体——二进制文件虽能链接，调用时却会读到垃圾数据。这两种情况都会使构建失败，并在错误信息中指明具体位置。

如果你需要旧版的宽松行为——例如对上游变更进行二分排查，或发布一个已明确了解且可接受某处降级的构建——请显式请求：

```bash
verum build --lenient          # 降级点改为发出警告而非失败
```

该标志作用于整个进程，应审慎使用：优先修复报错位置，仅在你明确决定本次可接受该降级时才使用 `--lenient`。

## 输出目录 {#output}

```
target/
├── debug/
│   ├── myprog            # 可执行文件（库项目则为 myprog.cog）
│   ├── myprog.vbc        # 字节码
│   └── deps/             # 依赖项产物
├── release/
│   └── myprog            # 经 LTO 与符号剥离
├── bench/drivers/        # `verum bench --aot` 合成的驱动器
├── test/                 # 各测试二进制文件与覆盖率 profraw
│   ├── pbt-regressions.json  # PBT 回归数据库
│   └── coverage/
└── .verum-cache/         # 增量指纹缓存
```

## 类 `cargo` 工作区 {#cargo-like-workspace}

```toml
# 工作区根目录下的 verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

工作区成员共享同一个锁文件；公共依赖项共享版本。

## 另请参阅 {#see-also}

- **[Cog 包](/zh/docs/tooling/cog-packages)** —— 分发管理。
- **[verum.toml 参考](/zh/docs/reference/verum-toml)** —— 清单 schema。
- **[架构 → 编译流水线](/zh/docs/architecture/compilation-pipeline)** —— `verum build` 的实际执行流程。
