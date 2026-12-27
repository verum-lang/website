---
sidebar_position: 10
title: "增量编译"
description: "编译缓存、失效边界、并行标准库检查与性能剖析。"
locale: "zh"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/zh/docs/architecture/incremental-compilation"
---

# 增量编译 {#incremental-compilation}

Verum 在不同的编译阶段使用多种缓存。已解析的模块、已编译的脚本以及原生目标文件各自拥有不同的输入与有效性条件。某一级缓存命中并不意味着构建的其余阶段都可以跳过。

## 快速上手 {#quick-start}

运行一个确定性的纯模块，其内容指纹在多次增量 `verum check` / `verum build` 运行中保持稳定：

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## 缓存边界 {#cache-boundaries}

| 缓存 | 复用的工作 | 作用域 |
|---|---|---|
| 已解析模块 | 源码解析 | 模块加载器状态，附带源码哈希与文件元数据 |
| 增量分析 | 跨度无关的接口指纹与条目哈希 | 编译器与 LSP 分析；仅修改函数体的编辑可复用缓存的消费方检查结果，并就地刷新定义跨度，而无需对未变更的消费方重新执行类型检查 |
| 持久化 CLI `CheckCache` | 零错误整项目 `verum check` 判定结果与警告诊断 | `target/.verum-check-cache/v1.bin`，以 BLAKE3 项目指纹为键（可通过 `VERUM_NO_CHECK_CACHE=1` 禁用） |
| 标准库归档与 `VRMETA2` 元数据 | 已编译的库函数体与分片 `CoreMetadataIndex` 类型元数据 | 经过校验的 `.vbca` 归档，以及按引用的标准库模块按需解码的零拷贝分片 `VRMETA2` 元数据 |
| 脚本字节码 | 整脚本编译 | `verum run` 及其所记录的依赖闭包 |
| 原生目标文件 | LLVM 降级（lowering）与目标文件发射 | 符合相同输入条件的重复 AOT 编译 |

这些机制并不构成针对 VBC（Verum 字节码）、LLVM IR、目标文件及证明证书的统一逐函数缓存。增量分析基础设施并不保证每条命令都会跳过每一个未更改的函数。

## 缓存标识 {#cache-identity}

脚本字节码缓存、持久化 `CheckCache` 与原生目标文件缓存均包含编译器可执行程序的内容摘要。仅因版本号、文件长度和时间戳相同，已变更的编译器并不能复用旧缓存条目；而复制到另一路径下的完全相同可执行程序则会保留相同的内容标识。可执行程序在运行期间必须保持不可变。

### 持久化 CLI `CheckCache` {#persistent-cli-checkcache}

`verum check` 会将零错误（`0` errors）的项目检查判定结果持久化到 `target/.verum-check-cache/v1.bin`。其 BLAKE3 缓存键覆盖以下内容：

- 编译器可执行程序的内容标识；
- 已解析的标准库标识及环境变量覆盖（`VERUM_STDLIB_ARCHIVE`、`VERUM_CORE_DIR`、`VERUM_STDLIB_PATH`、`VERUM_FULL_STDLIB`、`VERUM_NO_STDLIB_SCOPE`、`VERUM_VERIFY_MODE`）；
- 构建模式、验证模式、目标三元组 / CPU / 特性、`cfg` 标志与语言特性；
- `Verum.toml` 清单字节内容；以及
- 项目模块和本地路径依赖 cog 中每一条按序排列的 `(module_path, physical_path, content_blake3)` 记录。

失败的运行绝不会被缓存。产生警告的零错误运行会将这些 `Diagnostic` 记录序列化并在缓存命中时忠实重放。磁盘 I/O 错误会静默降级，设置 `VERUM_NO_CHECK_CACHE=1` 则会完全绕过该缓存。

### 跨度无关的接口指纹与分片 `VRMETA2` 元数据 {#interface-fingerprinting-and-vrmeta2}

在增量 IDE 与编译器分析期间，模块导出的接口会独立于源码字节偏移量和函数体计算指纹。当依赖项发生仅修改函数体的编辑时，只要其所观测的接口指纹未发生变化，消费方就会复用已缓存的类型检查结果，并就地刷新定义跨度。而对导出签名、类型定义或重导出的修改会使接口指纹失效，并触发受影响消费方的重新检查。

标准库类型元数据以分片 `VRMETA2` 二进制格式分发，通过 `CoreMetadataIndex` 打开。打开内嵌或边车（sidecar）`VRMETA2` 索引时，前期仅解码紧凑的顶层模块目录（对于内嵌发行版边车为零拷贝），各个模块分片则在首次导入时延迟加载，从而避免冷启动 `check` 或 LSP 时对整个标准库执行全量反序列化。

脚本缓存键还包含源码字节、编译标志及字节码模式（schema）。查询时会检查所记录的源码与依赖元数据。若无法读取编译器标识，则无法构造脚本缓存键。

原生目标文件缓存键包含输入源码字节、编译器可执行文件摘要、所选嵌入式标准库归档摘要及其匹配的声明元数据，以及目标平台和降级配置——因此独立 SDK 二进制文件无需相邻的 `core/` 源码树即可复用已缓存的 AOT 目标文件。当编译器标识不可用时，该次编译会禁用目标文件复用。当缓存键无法覆盖当前编译形态时——包括显式标准库源码覆盖、注入声明、合并项目模块或外部 cog、未使用嵌入式标准库归档的构建，以及需要实时 LLVM 输出的模式（如 LTO 或 IR 发射）——原生缓存将被绕过。

缓存命中不能替代程序的验证义务。单独的验证路径请参见[验证缓存](/zh/docs/architecture/verification-pipeline#5-6-caching)。

## 标准库编译 {#standard-library-compilation}

标准库预编译器在检查与生成归档前会先对其源码输入建立快照。其生成器标识覆盖本地 Cargo 依赖闭包及受支持的构建输入。Cargo 清单、锁文件、本地依赖源码以及编译器配置均参与缓存失效判断。这并不构成对任意构建脚本环境变量或外部原生工具的密封执行（hermetic execution）承诺。

彼此独立的原始源码检查采用隔离的类型检查状态与有界工作线程池。所有选定模块都必须通过检查后，才会继续进行降级。各个独立失败会被统一收集，最终诊断信息仍保留源码顺序。失败的运行不会将其暂存归档发布为成功结果。

在 Verum 源码检出目录中，可以显式指定工作线程预算：

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` 选择串行准入检查；省略该选项时则使用编译器的默认可用并行度。工作线程预算仅控制独立的源码检查，并不会使每一个代码生成或链接阶段并行化。自动编译器构建通过 `VERUM_PRECOMPILE_THREADS` 接受相同的预算设置。

归档发布时会附带匹配的元数据与生成器回执。缓存归档必须与这些输入一致；过时的成功构建不能用于不同的源码树或编译器。归档的生成与安装详见 [CLI 参考](/zh/docs/tooling/cli)。

## 检查工具 {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` 用于管理通常位于 `~/.verum/script-cache` 下的脚本字节码缓存。它不报告逐函数的编译器命中率，也不管理原生目标文件缓存；原生目标文件使用项目下的 `target/aot-object-cache` 目录。

在排查编译器问题时，`RUST_LOG=verum_compiler::profile=info` 可输出记录的编译阶段耗时区间；补充 `verum_compiler::phases::semantic_analysis=debug` 则可识别标准库源码检查及其工作线程。记录测量结果时，请一并保留精确的生成器、源码快照、目标平台、工作线程数与进程执行结果。

## 性能指标解读 {#interpreting-performance}

请将全量冷构建、热缓存重构建与失败诊断耗时分开测量。一次失败的准入检查耗时并不是完整的编译时间；未优化的编译器构建与经过优化的分发版可执行程序也属于不同口径的测量对象。

当各项检查彼此独立时，增加工作线程数可以提高吞吐量，同时也会提高并发内存占用。请在相同条件下比较完整的工作负载；无论单次缓存命中还是小型并行测试夹具，都不能用来断定所有原生构建都具备普适加速比或逐字节确定性。

## 另请参阅 {#see-also}

- [编译流水线](/zh/docs/architecture/compilation-pipeline)
- [性能](/zh/docs/guides/performance)
- [模块与导入](/zh/docs/language/modules)
