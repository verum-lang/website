---
sidebar_position: 7
title: "无 libc —— 关键架构不变量"
description: "跨所有层级的源码级无 C/C++ 中间层规则、生成 AOT 程序的严格无 libc 契约、可移植宿主 CLI 要求、其余检查项以及产物验证。"
locale: "zh"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/zh/docs/architecture/no-libc-architecture"
---

# 无 libc 架构 {#no-libc-architecture}

**状态：适用两条独立的架构边界——跨所有层级的源码级无 C/C++ 中间层规则，以及针对生成 AOT 程序的严格无 libc 依赖契约。宿主 CLI 另有一项单独的操作系统兼容性与打包要求。**

## 快速开始 {#quick-start}

运行完全通过 VBC 内联函数直接降级的纯 Verum 字节处理代码，无需任何手写 C/C++ 垫片或 libc 调用：

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## 源码级边界（所有层级） {#source-level-boundary-all-tiers}

语言与标准库原语均实现为 **VBC（Verum 字节码）内联函数**。内联函数注册表拥有它们的标识；解释器（Tier 0）直接执行其 VBC 操作，而原生后端（Tier 1）则将该 VBC 操作直接降级为目标机器指令或 LLVM IR。

**任何层级均不允许使用项目自行编写的 C/C++ 中间层来实现 Verum 操作。** 将 C/C++ 垫片编译为目标文件或 LLVM 位码、将其嵌入 Rust 中，或者对其静态链接，同样是被禁止的。不带动态 libc 导入的静态可执行文件，并不能作为遵守了该源码边界的证据。编译器宿主对 LLVM、LLD 和 TableGen 的绑定，以及独立的基准测试基线，均属于宿主工具链和度量基础设施——而非 Verum 操作的实现。有关 VBC 内联函数分发、返回引用及 FFI 字节缓冲区契约，请参阅**[内联函数、值拷贝与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts)**。

## 二进制与运行时边界 {#binary-and-runtime-boundaries}

Verum 生成的 **AOT 程序**（Tier 1），包括其发射的运行时、库和目标文件，必须遵守下述无 libc 边界。在 macOS 上，Apple 受支持的 `libSystem.B.dylib` ABI 是记录在案的平台例外。

**`verum` CLI 与 VBC 解释器**（Tier 0）可以使用 libc 和其他基线系统库。它们必须能够在每一个记录在案的受支持目标操作系统的纯净安装环境中运行，而无需额外安装第三方库。这意味着需要定义并测试操作系统基线，而不能假设构建机上的每一个库都存在于用户的系统中。Homebrew 的 OpenSSL 路径属于打包缺陷；宿主工具使用 libc 并不构成 AOT 无 libc 违规。

构建编译器本身还需要记录在案的 Rust/C++/LLVM 宿主工具链。构建前置条件、CLI 部署依赖项与生成程序的依赖项属于三项相互独立的检查。单文件下载成功或在构建宿主上成功执行 `--version`，均不能证明它们在纯净目标机上成立。

解释器处理器与 AOT 降级实现必须实现相同的语言与平台操作契约。允许在 Tier 0 中使用基线操作系统库，并不意味着允许宿主 libc 调用泄漏到生成的 AOT 代码中。

## 1. 按平台划分的替换策略 {#1-per-platform-replacement-strategy}

| AOT 目标 | 要求的生成运行时边界 |
|---|---|
| Linux | 直接内核系统调用：x86_64 上使用 `syscall`，aarch64 上使用 `svc #0`；不使用 glibc 或 musl。 |
| macOS | Apple 受支持的 `libSystem.B.dylib` ABI，包括其操作系统和线程入口点。 |
| Windows | `kernel32.dll` + `ntdll.dll`；不使用 MSVC CRT 或 UCRT。 |
| FreeBSD | 直接内核系统调用。 |
| Embedded | 裸机设施；无操作系统运行时。 |

macOS 使用受支持的系统库 ABI，而不依赖不稳定的直接系统调用接口。Windows 使用已声明的 DLL 边界。GPU 框架以及应用程序请求的外部库会引入额外的依赖项，这些依赖项必须单独披露与审计。WASM-WASI 程序使用其宿主的 WASI 导入；这属于另一套运行时边界，并非声称其为独立的原生可执行文件。

## 2. 为何如此重要 {#2-why-this-matters}

AOT 契约使操作系统访问与运行时依赖变得显式。在 Linux 上，满足该契约可以消除对发行版 libc 版本的依赖；不过内核特性和目标架构仍会制约兼容性。它还使得运行时实现本身可供审查。无论是这一设计还是缺少已链接的库，都无法单独证明某个特定程序的安全性或性能。

## 3. 此架构排除的内容 {#3-what-this-rules-out}

以下针对的是符合规范的生成 AOT 运行时的要求，并非对当前每一条实现路径的描述，也不是禁止宿主 CLI 使用 libc：

- 文件、网络、时间与进程操作必须使用上述目标边界。Linux 的 libc 包装器（如 `open`、`socket`、`clock_gettime` 和 `__errno_location`）不得替代直接系统调用。
- 内存分配必须使用 Verum 的分配器和操作系统映射原语，而不是来自 C 运行时的 `malloc`、`calloc`、`realloc` 或 `free`。
- 字节与字符串操作必须使用内部实现或合适的 LLVM 内联函数。LLVM 可能会将某个内联函数降级为库调用，因此仍需对最终目标文件和链接结果进行检查。
- 数值格式化与解析必须使用内部实现，而不是来自 libc 的 `printf`、`snprintf`、`strtol` 或 `strtod`。
- 线程必须遵循平台边界。Linux 不得依赖 `pthread`；macOS 的 pthread 入口点属于允许的 `libSystem` 边界之内。Windows 则使用其操作系统 API。
- 错误处理必须遵循目标 ABI：例如，Linux 系统调用结果携带负的 errno 值；macOS 可以使用 `libSystem` 的 `__error`。

## 4. 目标三元组规范 {#4-the-target-triple-discipline}

生成代码中按平台划分的决策——系统调用号、结构体布局、errno 入口点以及调用约定——必须读取**目标**三元组。宿主 `#[cfg(target_os = "...")]` 决策不能替代所请求的目标平台。

`crates/verum_codegen/src/llvm/target_triple.rs` 提供了规范的 Linux / Darwin / Windows 与架构谓词。链接配置、入口点和目标库必须与同一个目标保持一致。

## 5. 验证流程 {#5-verification-procedure}

请依据**不同的标准**对确切的 CLI 下载产物和确切的生成程序进行审计。记录它们的目标平台、构建配置及校验和。例如：

```bash
# Linux：在不执行二进制文件的情况下进行检查。
readelf -l ./verum          # 程序解释器（如存在）
readelf -d ./verum          # NEEDED 共享库（如存在）
readelf --version-info ./verum
nm -u ./verum               # 未定义符号；同时检查发射的目标文件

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

对于**生成的 Linux AOT 程序**，拒绝 glibc/musl 及非预期的运行时库。若要声称**完全静态 ELF**，还需额外检查不存在程序解释器且不存在动态库依赖；仅仅静态链接本身并不能排除静态链接的 libc。同样需要检查符号以及链接输入。对于生成的 macOS 和 Windows 程序，请将导入项与 AOT 平台边界以及任何显式请求的特性库进行比对。

对于**宿主 CLI**，将导入项和符号版本与纯净的受支持操作系统安装环境进行比对，随后在该基线上运行兼容性测试。Linux glibc 符号要求属于兼容性约束，并非 CLI 的无 libc 违规。不得假设每台安装环境上都存在 OpenSSL、C++ 运行时库和 Windows CRT 组件；请在声明的基线上验证其可用性，并打包或移除缺失的依赖项。无 libc AOT 冒烟检查不能替代这项纯净宿主测试。

`scripts/ci/check_no_libc_link.sh` 会在唯一的临时工作区中构建一个**生成的 AOT 冒烟程序**，或者通过 `--artifact PATH` 检查现有可执行文件。该检查器会根据产物独立于宿主选择 ELF、Mach-O 或 PE。未知导入、缺少工具、检查失败、格式错误的输出以及不受支持的格式都会产生非成功结果。Linux 对照项不允许动态运行时或用户态加载器；macOS 对照项仅允许 `libSystem`；Windows 对照项允许 `kernel32`/`ntdll` 并同时检查延迟导入。显式的应用程序 FFI 或能力库需要单独审计。

回归测试覆盖了依赖项决策与冒烟隔离。对真实 ELF、PE 和 Mach-O 宿主 CLI 产物的检查在 AOT 策略下拒绝了它们的依赖项；生成的 Darwin 对照项通过了检查。依赖项检查并不执行该产物。这些检查不能证明静态 libc 的缺失、完整的运行时覆盖度，或 Linux/Windows 上的实际执行。宿主 CLI 兼容性仍是一项独立的发布要求。

## 6. 实现与其余检查项 {#6-implementation-and-remaining-checks}

Linux AOT 代码生成通过目标感知的 LLVM IR 与直接 Linux 系统调用，消除了多处历史上的 libc 泄漏：

- **errno 与进程/线程标识**：Linux AOT 避免调用 glibc 的 `__errno_location`、`getpid` 与 `gettid`，而是直接从负的 Linux 系统调用返回值推导 errno，并直接发出 `SYS_getpid` / `SYS_gettid` 系统调用。
- **数学与内存原语**：浮点求余（`fmod`）以及批量内存/字符串例程（`memcpy`、`strlen`）采用自有内联降级或目标安全的 LLVM 内联函数，而不再导入 libc 符号。
- **目标三元组规范**：`verum_codegen` 中所有按平台划分的降级决策均通过 `crates/verum_codegen/src/llvm/target_triple.rs` 读取 `module.get_triple()`，消除了交叉编译期间宿主 `#[cfg(target_os = "...")]` 条件编译带来的泄漏。
- **数值格式化**：普通整数与 `Float` 打印使用自有格式化器以及通用的目标感知写入器。针对性的生成代码检查覆盖了混合输出顺序、极小与极大的有限 `f64` 值、带符号零、部分写入以及目标导入。

这些检查覆盖了源码降级、LLVM/JIT 执行与发射的目标文件；完整的 CLI 执行和目标系统验收仍然相互独立。

以下表面仍需进行生成 AOT 验收：

| 表面 | 当前限制 |
|---|---|
| 数值格式化 | 默认的 `f64` 打印与浮点转文本使用共享的自有格式化器。显式精度、仅源码转换以及其余展示模式仍需单独的语义检查。格式化检查通过并不等同于认证了所有输出或链接器路径。 |
| 链接器回退 | `crates/verum_codegen/src/link.rs` 中的 `NoLibcConfig::nostdlib_cc_driver_enabled` 默认为禁用（可通过 `VERUM_NOSTDLIB_CC_DRIVER` 启用）。因此编译器驱动回退可能会向生成的程序添加默认运行时库。源码中存在无 libc 配置并不能证明每一次最终链接都使用了它。 |

标准库终端路径（`core/term/raw/termios.vr` 和 `core/term/event/source.vr`）不包含 `@ffi("libc")` 声明：Linux 终端控制使用直接 `ioctl` 系统调用（`core.sys.linux.syscall`），macOS 使用记录在案的 `libSystem` 边界（`core.sys.darwin.libsystem`），而就绪轮询则经由 `core.sys.common` 和 Windows `kernel32.dll` 路由。

下列宿主表面具有**独立的可移植性要求**，而非一刀切的无 libc 禁令：

| 宿主表面 | 必须检查的内容 |
|---|---|
| 分发的 CLI | 构建工作流会对 `--version` 进行冒烟测试，并检查打包的可执行文件是否带有外部 Git/OpenSSL 依赖。该检查不认证 Linux 符号版本、Windows 运行时可用性或在纯净操作系统上的执行。[安装](../getting-started/installation.md#what-the-verum-binary-itself-links-against)链接了产物检查证据并说明了所需的兼容性检查。 |
| 解释器网络 | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` 使用 `std::net` 与 libc 套接字操作。这些属于允许的宿主实现选择，但须符合受支持的操作系统基线以及与 AOT 的 API 一致性。 |
| 解释器 FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` 使用 libc 的动态加载与映射函数。其宿主依赖与显式请求的外部库需要各自独立的部署检查；它们不得成为隐式的 AOT 运行时依赖。 |

Linux 异常降级现已使用 LLVM SJLJ 内联函数；Darwin 使用 `libSystem` 的 `_setjmp` / `longjmp`。这消除了此前关于 Linux 主体必然调用 libc 的说法，但生成的结果产物仍需要各自的链接与执行检查。

一个通过检查的 AOT 冒烟程序仅能确立该特定程序经检查的边界。其他发射路径仍需进行检查与执行验证。完整的 AOT 无 libc 一致性尚未全部完成；CLI 可移植性则单独进行验证。

## 7. 责任人与机制 {#7-owner-and-mechanism}

代码生成与运行时维护者负责严格的生成 AOT 边界以及源码级无 C/C++ 中间层不变量。解释器维护者必须跨层级保持语言与平台操作语义的一致。发布维护者负责 CLI 与纯净受支持操作系统基线的兼容性。评审必须指明受影响的产物并应用其对应的检查；AOT 违规与宿主打包缺陷必须保持可见，不得将两项要求混为一谈。

## 8. 交叉引用 {#8-cross-references}

- [内联函数、值拷贝与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts) —— VBC 内联函数分发权威、返回引用、值拷贝、FFI 字节缓冲区与跨目标降级
- [标准库 → 内联函数](/zh/docs/stdlib/intrinsics) —— 编译器提供的 VBC 内联函数表面
- [安装与分发二进制文件依赖项](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [架构 → 编译流水线](./compilation-pipeline.md)
- [架构 → 代码生成](./codegen.md)
- [架构 → 运行时层级](./runtime-tiers.md)
- [验证 → 代码生成证明](../verification/codegen-attestation.md)
