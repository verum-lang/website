---
sidebar_position: 19
title: FFI（外部函数接口）
description: "Verum 文档：外部函数接口（FFI）。"
locale: "zh"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/zh/docs/language/ffi"
---

# 外部函数接口 {#foreign-function-interface}

Verum 直接使用 C 的语言契约。每个 FFI 边界都采用 C ABI——既不是 C++，也不是 Rust 的 `extern "Rust"`，更不是隐藏数据编组的高层绑定。这就是应用于互操作的**语义诚实（semantic honesty）**：边界是一个系统级契约，Verum 拒绝将其伪装成其他形式。

## 快速开始 {#quick-start}

定义一个兼容 C ABI 的 `@repr(C)` 记录（`CMetrics`），其中包含可跨越 `extern "C"` 边界的定长 FFI 字段（`Int64`、`Float64`）：

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## `extern "C"` 块 {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

用于声明可供 Verum 调用的 C 函数。这些声明不会生成代码——它们只描述外部符号的签名。

:::caution{title="Text 并非 C 字符串"}

变参调用本身可以工作——`snprintf(buf, 32, fmt, 42)` 在两个执行层上都会返回 `2` 并写入 `42`——但上述格式参数需要的是 C 的 `const char *`，而 `Text.as_ptr()` 并不会为你提供这样的指针。`Text` 采用长度前缀且没有终止符，因此被调用方会越界向后读取，直到在堆中某处碰到一个零字节为止。

是否失败取决于相邻的堆内存内容，因此极易被忽略。即使长度完全相同的字符串，也可能因为内存中紧随其后的字节不同而表现出截然不同的行为：

```
"%ld"      若后跟 0 则成功          "%d"       若后跟 0 则成功
"%ld-x"    若后跟 0 则成功          "abcde"    若后跟 0 则成功
"%ld-%ld"  越界读取相邻字节
```

请自行构造带显式 `0` 字节的 C 字符串，或在被调用方支持时将字节切片连同其长度一并传入。

:::

:::note{title="变参尾部的位宽"}

变参尾部的参数没有声明类型，因此它们按 Verum 自身的位宽传递：`Int` 为 64 位，`Float` 为 64 位。这与 `%ld`、`%lld`、`%f` 和 `%p` 读取的位宽一致，但与读取 32 位的 `%d` **不匹配**——而且截断是静默发生的：

```
%d   传入 4294967338   输出 42
%ld  传入 4294967338   输出 4294967338
```

请使用 64 位格式说明符，或在调用前自行收窄参数值。

:::

## 调用约定 {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

支持的调用约定包括：`C`、`stdcall`、`fastcall`、`sysv64`、`system`、`interrupt` 以及 `naked`（用于汇编互操作）。

## 向 C 暴露 Verum 函数 {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

带有 `@extern("C") public fn` 的函数会以 C 链接方式生成。其名称必须是合法的 C 标识符。

## 边界契约 {#boundary-contracts}

每个 FFI 边界都必须声明边界契约——不仅是类型，还包括保证条件：

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

契约组成部分如下：

- **`requires`**——调用方必须保证的前置条件。
- **`ensures`**——库承诺的后置条件。
- **`memory_effects`**——调用所进行的读取、写入、分配和释放操作。可选项包括：
  - `Pure`——无内存副作用（不进行读取、写入、分配或释放）。
  - `Reads(path, ...)`——从指定的一个或多个内存区域读取（实际运行的解析器接受以逗号分隔的多个路径；`grammar/verum.ebnf` 仅列出了单路径的基础形式）。
  - `Writes(path, ...)`——向指定的一个或多个内存区域写入。
  - `Allocates`——分配新的堆内存（由调用方取得所有权）。
  - `Deallocates(path)`——释放位于 `path` 的内存。
  - 使用 `+` 组合：`Reads(input) + Writes(out) + Allocates`。
- **`thread_safe`**——布尔值。表示该调用在无外部同步的情况下是否可安全地并发执行。
- **`errors_via`**——错误报告方式：
  - `None`——不会失败。
  - `Errno`——线程局部的 `errno`。
  - `ReturnCode(pattern)`——哨兵返回值。除 `grammar/verum.ebnf` 中的模式形式外，实际运行的解析器还接受诸如 `ReturnCode(result < 0)`（“负返回值代表错误”）之类的比较表达式。
  - `ReturnValue(expr)`——调用返回一个特定区分值；若返回值等于 `expr`，则表示发生了错误。可选的 `with Errno` 后缀表示由 `errno` 携带错误码：`ReturnValue(0) with Errno`（或对指针返回值检查 `result.is_null()`）。
  - `Exception`——FFI 错误协议文法中的外部栈展开 / 异常边界（`extern "C++"` 本身不受支持；请将 C++ 库封装在 `extern "C"` 垫片中）。
- **`@ownership(...)`**——为边界声明单一的所有权模式：
  - `transfer_to = "caller"`——调用返回一个拥有所有权的资源；调用方必须负责释放。
  - `transfer_from = "caller"`——调用接管某个参数的所有权；调用方不得再使用它。
  - `borrow`——所有权不变；调用方保留所有权。
  - `shared`——双方各自保留一个引用计数视图。

这些契约会在每个调用点转化为 SMT 验证义务。

## 裸指针 {#raw-pointers}

```verum
*const T            // 不可变裸指针
*mut T              // 可变裸指针
*volatile T         // volatile 读取
*volatile mut T     // volatile 写入
```

- 解引用属于 `unsafe` 操作。
- 裸指针可能为空——使用 `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` 构造，并使用 `ptr.is_null()` 进行检查（Verum 没有 `null` 关键字）。
- 没有 CBGR（基于能力与代际的引用）保护——它们只是纯粹的内存地址。
- **指针别名上的可变输出参数**：对类型为原始指针别名（如 `type Handle is *mut Byte;` 或 `PthreadT`）的可变局部变量或参数取 `&mut handle as *mut Handle` 时，会寻址该绑定自身的栈槽位而非其中保存的指针值。填充输出参数（`*mut Handle`）的 C 函数在 Tier 0 与 Tier 1 AOT 中都会将新句柄直接写回调用方绑定，而不可变借用（`&ptr`）仍会强制执行只读访问约束。

## 内存布局 {#layout}

跨越 FFI 边界的类型必须具有稳定的内存布局。请使用 `@repr(C)`：

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // 以 null 结尾的 UTF-8 字符串
    padding: [UInt8; 4],
};
```

`@repr(C)` 记录以及外部函数引用的记录中的内联定长数组字段 `[T; N]`，在源码编译和序列化 VBC 线格式中都会保留精确的 C ABI 长度、对齐方式与元素存储，包括记录数组和嵌套数组。除 `extern "C"` 与 `ffi` 块之外，布局解析还会穿透展开已声明的类型别名（例如 `type CcBytes is [Byte; 20];`）、透明单字段新类型（`type Handle is (*mut Byte);`）、带有显式整数表示的单元枚举（`@repr(UInt8)`、`@repr(Int32)` 以及其他定宽整数表示）、嵌套内联模块，以及单函数 `@ffi("...") extern fn` 声明。

解释器会在声明的 C 布局与实时 Verum 元素存储之间执行双向编组；内联定长数组会直接布局在记录内部，而不会被替换为指针。

布局校验在编译期采用“失败即拒绝（fail-closed）”策略，绝不会静默伪造指针大小的字段：

- 数组长度必须解析为不超过布局大小上限的正常量，且聚合类型嵌套与类型别名展开均受深度限制（最多 8 层）。
- 不支持的非 C 字段类型——`Tuple`、非定长 `Slice`、`Text`、泛型类型、未解析的类型路径、未显式指定整数 `@repr(...)` 的和类型、循环或过深的类型别名，以及按值递归的记录——均会在编译期报错。
- 外部函数签名中不能按值传递或返回定长数组 `[T; N]`（无论直接使用还是通过类型别名）。请改用指针或引用：`&[T; N]`、`&mut [T; N]`、`&unsafe [T; N]`、`*const [T; N]` 和 `*mut [T; N]` 均为合法的指针参数。

在 64 位 ARM 和 x86 目标平台上，AOT 调用方可以将局部构造的、仅包含布尔和整数字段的扁平 `@repr(C)` 记录借用给具有固定签名的外部函数。编译器会按声明的 C 偏移量布局每个字段。对于可变参数，它会在调用返回后将字段复制回原处。例如，Darwin 的 `kevent` 会在管道中存在四个字节时报告四个可用字节，其带符号的 filter 以及完整指针大小的 user 值都能准确传回调用方。

原生 AOT 后端必须能够识别该记录的分配来源，并匹配其声明的字段名称与类型。原生降级采用失败即拒绝策略——绝不传递原始 Verum 对象头——对于按值返回聚合类型、需要字段适配的按值聚合参数、未经适配的变参或间接聚合调用、存储未知的记录，以及包含内联数组或需要转换的嵌套记录的布局，均会直接拒绝。

用于新类型（newtype）包装器的 `@repr(transparent)`：

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## 字符串互操作 {#string-interop}

C 字符串是 `*const Byte`（以 null 结尾）。Verum 没有 `from_c_str`：指针不是切片，因此你必须提供长度并显式解码。

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` 返回 `Result<Text, Utf8Error>`——校验结果是一个由你显式处理的值，而不会在转换过程中静默发生。`Text.from_utf8_lossy` 则会改用替换字符。不以 null 结尾的原始字节序列使用 `&unsafe [Byte]`。

## 回调 {#callbacks}

将具名 Verum 函数传递给 `extern "C"` 声明中的函数类型参数。原生编译器会利用参数类型和结果类型生成 C 入口点。下面的比较器接收两个指向有效字节的指针，并返回负值、零或正值的 `Int32`。

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

回调可以接收裸指针以及受支持的标量值。它的参数和返回值必须与声明的 C 签名匹配。原生入口具有整个程序生命周期。调用方必须确保每次调用期间通过指针访问的任何数据都保持存活。捕获状态、运行时上下文、异步函数、抛出错误的签名以及按值传递的聚合类型需要采用不同的接口。

## 构建系统集成 {#build-system-integration}

`Verum.toml`（小写的 `verum.toml` 作为遗留兼容回退项仍被接受）：

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

对于复杂配置，也可以使用构建脚本。参见 **[构建系统](/zh/docs/tooling/build-system)**。

## Verum 不做什么 {#what-verum-does-not-do}

- **不提供 bindgen**：Verum 不会从 C 头文件自动生成 FFI 绑定。绑定 C 库是一项有意识的契约编写行为。
- **不支持 `extern "C++"`**：C++ 及其繁杂的 ABI 不在支持范围内。请用 C 垫片（shim）封装 C++。
- **不进行自动编组**：`Text` 不会静默变成 `char*`。转换逻辑由你显式编写。

## 实战示例——最小 `libsodium` 绑定 {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// FFI 字节缓冲区必须以紧致 `[Byte; N]` 数组（或由紧致字节存储支撑的
// `&[Byte]` / `&mut [Byte]` 子切片）跨越 C 边界，切勿使用 `List<Byte>.as_mut_ptr()`，
// 因为 `List<Byte>` 存储的是 8 字节 NaN-boxed 槽位，而非连续的 `uint8_t` 字节。
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

每个 `unsafe` 块的作用域都严格受限，边界契约明确锁定了库读写的内容，而 SMT 会在每个调用点消解 `requires` 义务。参见 **[实践指南 → FFI](/zh/docs/cookbook/ffi)** 获取包含跨边界错误转换的完整演练。

## 延伸阅读 {#see-also}

- **[实践指南 → FFI](/zh/docs/cookbook/ffi)**——包含跨边界错误转换的端到端演练。
- **[语言 → 属性](/zh/docs/language/attributes)**——`@extern`、`@repr`。
- **[标准库 → sys](/zh/docs/stdlib/sys)**——V-LLSI 内核引导层，使用了同一套 FFI 机制。
- **[架构 → 代码生成](/zh/docs/architecture/codegen)**——LLVM 后端如何生成 FFI 跳板代码（trampoline）。
