---
sidebar_position: 15
title: "无 libc —— 核心架构不变量"
description: "针对生成 AOT 程序的严格无 libc 约束、可移植宿主 CLI 要求、当前实现缺口以及产物验证。"
slug: "/zh/docs/architecture/no-libc-architecture"
locale: "zh"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "984529ebf5a79cd8"
---

# 无 libc 架构 {#no-libc-architecture}

**状态：严格无 libc 是生成 AOT 程序的架构要求；
原生实现仍存在缺口。宿主 CLI
则有独立的操作系统兼容性与打包要求。**

Verum 生成的 **AOT 程序**（Tier 1），包括其发射出的运行时、
库文件与目标文件，必须遵守下文所述的无 libc 边界。在 macOS 上，
Apple 受支持的 libSystem ABI 是经文档记录的平台边界。

**`verum` CLI 与 VBC（Verum 字节码）解释器**（Tier 0）可以使用 libc 及其他
基础系统库。它们必须能够在每个经文档记录的受支持目标操作系统的全新安装环境中运行，
无需单独安装第三方库。
这意味着必须明确定义并测试操作系统基线，
而不能假定构建机上的所有库都存在于用户系统中。
Homebrew OpenSSL 路径属于打包缺陷；
宿主工具本身使用 libc 并不构成对 AOT 无 libc 边界的违反。

构建编译器本身还需要文档规定的 Rust/C++/LLVM
宿主工具链。构建前置条件、CLI 部署依赖与
生成程序的依赖是三项相互独立的检查。
仅在构建宿主上完成单文件下载或成功执行 `--version`，
并不能对干净的目标机器证明这三项中的任何一项。

解释器处理程序与 AOT 降级路径必须实现相同的语言
与平台操作契约。允许 Tier 0 使用 libc，
并不意味着允许宿主 libc 调用泄漏到生成的 AOT 代码中。

## 1. 分平台替换策略 {#1-per-platform-replacement-strategy}

| AOT 目标 | 要求的生成运行时边界 |
|--------|---------------------------|
| Linux | 直接内核系统调用：x86_64 使用 `syscall`，aarch64 使用 `svc #0`；不使用 glibc 或 musl。 |
| macOS | Apple 受支持的 `libSystem.B.dylib` ABI，包括其操作系统与线程入口点。 |
| Windows | `kernel32.dll` + `ntdll.dll`；不使用 MSVC CRT 或 UCRT。 |
| FreeBSD | 直接内核系统调用。 |
| 嵌入式 | 裸机设施；无操作系统运行时。 |

macOS 使用受支持的系统库 ABI，而不依赖于
不稳定的直接系统调用接口。Windows 使用已声明的 DLL 边界。
GPU 框架以及应用程序显式请求的外部库会引入
额外的依赖项，这些依赖项必须单独披露并接受审计。
WASM-WASI 程序使用其宿主环境的 WASI 导入；
这是另一种独立的运行时边界，而非独立原生可执行文件的声明。

## 2. 为什么这很重要 {#2-why-this-matters}

AOT 契约使操作系统访问与运行时依赖变得显式。在 Linux 上，
满足该契约可以消除对发行版 libc 版本的依赖；
不过，内核特性与目标架构仍会约束兼容性。
它同时还使运行时实现本身可供审查。
无论是该设计本身，还是缺少某个链接库，
都不能单独证明特定程序的安全性或性能。

## 3. 这排除了什么 {#3-what-this-rules-out}

以下是对符合规范的生成 AOT 运行时的要求，
并非对当前所有实现路径的描述，也不构成对宿主 CLI 使用 libc 的禁止：

- 文件、网络、时间与进程操作必须使用上文规定的目标平台边界。
  不得用 `open`、`socket`、`clock_gettime` 与 `__errno_location` 等
  Linux libc 包装函数替代直接系统调用。
- 内存分配必须使用 Verum 自身的分配器与操作系统映射原语，
  而不是 C 运行时的 `malloc`、`calloc`、`realloc` 或 `free`。
- 字节与字符串操作必须使用内部实现或合适的 LLVM 内建原语（intrinsic）。
  LLVM 可能会将某个内建原语降级为库调用，
  因此仍需检查最终生成的目标文件与链接结果。
- 数字格式化与解析必须使用内部实现，
  而不能使用 libc 中的 `printf`、`snprintf`、`strtol` 或 `strtod`。
- 线程处理必须遵循平台边界。Linux 不得依赖 `pthread`；
  macOS 的 pthread 入口点属于允许的 libSystem 边界的一部分。
  Windows 使用其操作系统 API。
- 错误处理必须遵循目标 ABI：例如，Linux 系统调用结果
  携带负的 errno 值；macOS 可以使用 libSystem 的 `__error`。

## 4. 目标三元组（target-triple）规范 {#4-the-target-triple-discipline}

生成代码中与平台相关的决策——包括系统调用号、结构体布局、
errno 入口点与调用约定——必须读取**目标（target）**三元组。
宿主 `#[cfg(target_os = "...")]` 条件编译决策
不能替代所请求的目标平台。

`crates/verum_codegen/src/llvm/target_triple.rs` 提供了规范的
Linux / Darwin / Windows 与架构谓词。链接配置、
入口点与目标库必须与同一个目标三元组保持一致。

## 5. 验证流程 {#5-verification-procedure}

必须使用**不同的标准**对所分发的确切 CLI 文件与生成的确切程序进行审计。
记录它们的目标平台、构建配置与校验和。例如：

```bash
# Linux：在不执行二进制文件的情况下进行检查。
readelf -l ./verum          # 程序解释器（如存在）
readelf -d ./verum          # NEEDED 共享库（如存在）
readelf --version-info ./verum
nm -u ./verum               # 未定义符号；同时检查发射出的目标文件

# 对 verum build 生成的程序重复上述检查。
readelf -l ./program
readelf -d ./program

# macOS：导入的库与框架。
otool -L ./verum
otool -L ./program

# Windows：导入的 DLL。
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

对于**生成的 Linux AOT 程序**，应拒绝 glibc/musl 以及非预期的运行时库。
若要声明为**完全静态 ELF**，还必须检查其中不存在程序解释器
且不存在动态库依赖；仅靠静态链接并不能排除
静态链接的 libc，因此还应一并检查符号与链接输入。
对于生成的 macOS 与 Windows 程序，应将导入项与 AOT 平台边界
以及任何显式请求的功能库进行比对。

对于**宿主 CLI**，应将导入项与符号版本和受支持操作系统的
全新安装环境进行比对，然后在该基线上运行兼容性测试。
Linux glibc 符号要求属于兼容性约束，而非 CLI 违反无 libc 原则。
不能假定 OpenSSL、C++ 运行时库与 Windows CRT 组件在所有安装环境中都存在；
应在声明的基线上验证其可用性，并打包或移除缺失的依赖项。
无 libc AOT 冒烟检查不能替代此干净宿主测试。

`scripts/ci/check_no_libc_link.sh` 会在唯一的临时工作区中构建一个
**生成的 AOT 冒烟程序**，或者使用 `--artifact PATH` 检查现有可执行文件。
该检查器会根据产物自动识别 ELF、Mach-O 或 PE，而不依赖宿主平台。
未知导入项、缺失工具、检查失败、格式错误的输出以及不支持的格式
都会产生非成功结果。Linux 对照项不允许存在动态运行时或用户态加载器；
macOS 对照项仅允许 libSystem；Windows 对照项允许 kernel32/ntdll，
并同时检查延迟加载导入。显式的应用 FFI 或能力库需要单独审计。

回归测试覆盖了依赖判定与冒烟环境隔离。
对真实 ELF、PE 与 Mach-O 宿主 CLI 产物的检查在 AOT 策略下拒绝了它们的依赖项；
生成的 Darwin 对照项通过了检查。依赖项检查不会执行目标产物。
这些检查并不能证明静态 libc 的缺失、完整的运行时覆盖
或 Linux/Windows 上的实际执行。宿主 CLI 兼容性仍是一项独立的发布要求。

## 6. 实现进展与剩余检查项 {#6-implementation-and-remaining-checks}

普通整数与 Float 的打印现已采用自研格式化器与统一的、目标感知的写入器。
针对性的生成代码检查覆盖了混合输出顺序、极小与极大有限 f64 值、
带符号零、部分写入以及目标导入项。
这些检查覆盖了源码降级、LLVM/JIT 执行以及发射出的目标文件；
完整的 CLI 执行与目标系统验收仍属独立环节。

以下方面仍需要生成 AOT 验收：

| 表面 | 当前限制 |
|---------|--------------------|
| 终端支持 | `core/term/raw/termios.vr` 为终端/I/O 操作声明了 `@ffi("libc")`；`core/term/event/source.vr` 也声明了 libc 的 `poll`。AOT 降级必须遵守目标边界：Linux 上使用直接系统调用，macOS 上使用允许的 libSystem 入口点。 |
| 数值格式化 | 默认的 f64 打印与浮点转文本使用共享的自研格式化器。显式精度、仅源码转换以及其余展示模式需要单独的语义检查。一次成功的格式化检查并不能保证所有输出或链接器路径。 |
| 链接器回退 | `crates/verum_codegen/src/link.rs` 中的 `NoLibcConfig::nostdlib_cc_driver_enabled` 默认禁用。因此编译器驱动回退路径仍可能向生成的程序添加默认运行时库。源码中存在无 libc 配置并不等于每次最终链接都会启用它。 |

以下宿主表面具有**独立的可移植性要求**，而非一概禁止使用 libc：

| 宿主表面 | 必须检查的内容 |
|--------------|----------------------|
| 分发的 CLI | 构建工作流会对 `--version` 进行冒烟测试，并检查打包的可执行文件是否包含外部 Git/OpenSSL 依赖。该检查并不能证明 Linux 符号版本、Windows 运行时可用性或干净操作系统上的可执行性。[安装指南](../getting-started/installation.md#what-the-verum-binary-itself-links-against)链接了产物检查证据并说明了所需的兼容性检查。 |
| 解释器网络层 | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` 使用 `std::net` 与 libc 套接字操作。这些是受允许的宿主实现选择，但受制于所支持的操作系统基线以及与 AOT 的 API 一致性。 |
| 解释器 FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` 使用 libc 的动态加载与内存映射函数。其宿主依赖与显式请求的外部库需要各自独立的部署检查；它们不得演变为隐式的 AOT 运行时依赖。 |

Linux 异常降级现已使用 LLVM SJLJ 内建原语；
Darwin 使用 libSystem 的 `_setjmp` / `longjmp`。
这消除了此前认为 Linux 函数体必然调用 libc 的说法，
但生成出的产物仍需要其自身的链接与执行检查。

一个通过的 AOT 冒烟程序仅能确立该程序自身的实测边界。
其他发射路径仍需要检查与执行验证。
完整的 AOT 无 libc 一致性尚未完成；CLI 可移植性则另行验证。

## 7. 归属与机制 {#7-owner-and-mechanism}

代码生成与运行时维护者负责严格把控生成的 AOT 边界。
解释器维护者必须跨层级保持语言与平台操作语义的一致性。
发布维护者负责确保 CLI 与干净的受支持操作系统基线兼容。
评审时必须说明受影响的产物并执行相应的检查；
AOT 违规与宿主打包缺陷必须保持各自可见，不能将两项要求混为一谈。

## 8. 交叉引用 {#8-cross-references}

- [安装指南与分发二进制文件的依赖](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [架构 → 编译流水线](./compilation-pipeline.md)
- [架构 → 代码生成](./codegen.md)
- [架构 → 运行时层级](./runtime-tiers.md)
- [验证 → 代码生成证明](../verification/codegen-attestation.md)
