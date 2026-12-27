---
sidebar_position: 2
title: 构建系统
description: "Verum 文档：构建系统。"
locale: "zh"
canonicalId: "tooling/build-system"
canonicalSha256: "f5e0b6fc763e98c9"
slug: "/zh/docs/tooling/build-system"
---

# 构建系统 {#build-system}

`verum build` 以增量和并行方式运行完整的编译流水线（见[架构](/zh/docs/architecture/compilation-pipeline)）。

## 快速开始 {#quick-start}

在 `verum run --interp` 或 `verum build` 下使用编译期常量（`const`）与源码元数据（`@file()`）验证一个最小化的独立模块：

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## 构建配置（Profile） {#profiles}

三种内置配置：

- **`dev`**（默认）—— 快速编译、包含调试信息、启用 CBGR（基于能力与代际的引用）、`@verify(runtime)`。
- **`release`** —— LLVM `-O3`、LTO、激进的 CBGR 提升优化（`cbgr_checks = "optimized"`）。
- **`bench`** —— 开启 release 优化并保留调试符号以便性能剖析。

### 配置对比 {#profile-comparison}

| 构建配置 | 调用方式 | 优化级别 | 调试信息 | CBGR 与验证默认行为 |
|---|---|---|---|---|
| `dev` | `verum build` | 快速编译（`opt_level = 0`） | 启用 | 完整 CBGR 检查、`@verify(runtime)` |
| `release` | `verum build --release` | `-O3` + LTO | 禁用 | 逃逸分析提升后的 CBGR（`optimized`） |
| `bench` | `verum bench` | `-O3` | 启用（供性能剖析器使用） | Release 优化并保留符号表 |

完整的清单文件模式（`[profile.*]`、`[linker]`、`[runtime]`、`[verify]`）请参阅 **[`verum.toml` 参考](/zh/docs/reference/verum-toml)**。

可在 `verum.toml` 中自定义（`[profile.<name>]` 字段来自 `Profile`）：

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
lto           = true           # true | false
codegen_units = 1              # 越少则优化越好，但编译更慢
debug         = false
incremental   = false          # 每次变更强制全新构建
cbgr_checks   = "optimized"    # all | optimized | proven | audit-points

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

`--target <triple>` 指定代码生成的目标平台，优先于 `Verum.toml` 中的 `[llvm].target_triple`。两者都省略时使用主机平台。仅设置 `[linker].target` 无法更改代码生成的目标。生成可执行文件还需要链接器支持该目标。若要检查代码或使用开发板厂商的链接器，可让构建在链接前结束。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

要用 `verum build --target thumbv7em-none-eabi` 链接静态 ELF 固件映像，请在 `Verum.toml` 中指定开发板所需的两个文件。相对路径以清单所在目录为基准。

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` 定义内存布局。可重定位目标文件 `startup.o` 必须与目标平台匹配，导出复位处理程序，并在可执行节中引用 `verum_main`。通过 `entry_point` 指定该处理程序，或在脚本中使用 `ENTRY(Reset_Handler)`。对于 Thumb，入口地址的第 0 位必须为 1。

使用内置的 ELF 链接器 LLD，并取消设置环境变量 `VERUM_USE_SYSTEM_LINKER`。请勿指定库、搜索路径、导出符号、`extra_flags`、链接时优化（LTO）或 `--strip`。链接时会检查 ELF 结构。请在开发板上测试启动和内存初始化。

[安装 → 交叉编译 Verum 程序](/zh/docs/getting-started/installation#cross-compiling-verum-programs)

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
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll      （可读的 LLVM IR）
verum build --emit-bc       # → *.bc      （LLVM 位码，供外部 LTO 使用）
verum build --emit-types    # → 源码同目录 *.vtyp （受限类型快照）
verum build --emit-vbc      # → *.vbc.txt （VBC 反汇编）
verum build --keep-temps    # 构建完成后不删除临时文件
```

省略 `-o` 或 `--output` 时，单文件构建会在源文件旁生成 `.o` 或 `.s`。对于项目，`--emit-obj` 生成 `target/debug/<cog>.o` 或 `target/release/<cog>.o`，`--emit-asm` 则在与 `src/` 目录同级的位置生成 `src.s`。

`--emit-obj` 和 `--emit-asm` 都会让构建在链接前结束。请将 `--emit-obj` 与 `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-vbc` 分开使用。指定 `--emit-llvm` 或 `--emit-bc` 后，构建仍可能继续执行链接。

`--emit-types` 会在输入源文件旁导出可选的 `.vtyp` 快照。其源码提取器支持一组受限的显式类型注解。对于无法保留的契约——包括泛型或依赖上下文的声明、推导返回类型以及导入声明的身份——它会报错。隐式 prelude 也属于导入，因此使用它的普通模块尚不受此导出器支持。导出错误绝不能被视为成功的快照。标准库 VBC（Verum 字节码）归档及其类型检查元数据使用单独的格式。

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
