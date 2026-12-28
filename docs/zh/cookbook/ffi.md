---
title: 调用 C 语言库
description: 'extern "C" 块、边界契约与类型封送（marshalling）。'
locale: "zh"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/zh/docs/cookbook/ffi"
---

# 调用 C 语言库 {#calling-into-a-c-library}

Verum 可以直接与 C 交互。无需 bindgen，也无需自动生成的包装代码——只需编写一次边界契约，编译器便会自动强制执行。

## 快速开始 {#quick-start}

定义一个兼容 C ABI 的 `@repr(C)` 记录类型（`CPoint`），使其能够跨越 `extern "C"` 边界并直接在 Verum 中调用：

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

fn dot_c(a: &CPoint, b: &CPoint) -> Float64 {
    a.x * b.x + a.y * b.y
}

fn main() {
    let p = CPoint { x: 3.0, y: 4.0 };
    let q = CPoint { x: 2.0, y: 5.0 };
    assert_eq(dot_c(&p, &q), 26.0);
    print(f"ffi ok: dot={dot_c(&p, &q)}");
}
```

### 边界定义 {#the-boundary}

假设存在一个暴露以下接口的 C 语言库 `libfoo.so`：

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

对应的 Verum 包装代码如下：

`src/foo_bindings.vr`:

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
    fn foo_shutdown();
}

ffi FooC {
    @extern("libfoo.so")
    fn compute(xs: &[Float]) -> Result<Float, Error>;

    requires       xs.len() > 0;
    memory_effects = Reads(xs) + Allocates;
    thread_safe    = true;
    errors_via     = ReturnCode(result < 0);
    @ownership(borrow)

    @extern("libfoo.so")
    fn init() -> Result<(), Error>;
    @extern("libfoo.so")
    fn shutdown();
}
```

`ffi FooC { ... }` 代码块是**类型化**包装层；`extern "C"` 代码块则是原始绑定。每个入口点通过 `@extern` 指明它所来自的库，紧跟在函数之后的契约子句均归属于该函数：`requires` / `ensures`、`memory_effects`、`thread_safe`、`errors_via` 以及 `@ownership`（参见 `grammar/verum.ebnf` 中的 *2.7 FFI Boundary Declarations*）。

由于这些子句附着于其上方的函数，若代码块以一个子句开头而前面没有函数声明，则无法通过解析。这些子句的取值会经过校验：`thread_safe = 42` 会被拒绝并提示 "expected 'true' or 'false'"，而 `memory_effects = Zzz` 会提示 "expected memory effect"。多个内存效应请使用 `+` 组合，而不是用逗号。

### 适用于小型库的简化形式 {#simpler-form-for-small-libraries}

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_shutdown();
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
}

public fn foo_init_safe() -> Result<(), Error> {
    let rc = unsafe { foo_init() };
    if rc == 0 { Result.Ok(()) }
    else { Result.Err(Error.new(f"foo_init failed: {rc}")) }
}

public fn foo_compute_safe(xs: &[Float]) -> Result<Float, Error> {
    let mut out = 0.0;
    let rc = unsafe {
        foo_compute(
            xs.as_ptr() as *const Float,
            xs.len() as Int32,
            &mut out as *mut Float,
        )
    };
    match rc {
        0 => Result.Ok(out),
        n => Result.Err(Error.new(f"foo_compute: {n}")),
    }
}
```

### 类型封送 {#type-marshalling}

| C 类型 | Verum 对应类型 |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float`（或 `Float64`） |
| `bool` / `_Bool` | `Bool` |
| `char *`（C 字符串） | `*const Byte` + 显式长度；通过 `Text.from_utf8` 转换为 `Text` |
| `const T *`（数组） | `*const T` + 独立的长度参数 |
| `T *`（输出参数） | `*mut T` |
| `void *` | `*const Byte` 或不透明类型 |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;`（显式的 `= N` 判别值在解析时会被丢弃；如需自定义 C 枚举值，请使用 `Int32` 常量） |

### 字符串 {#strings}

C 字符串以空字节（null）结尾。向 C 传递字符串：

目前没有现成的 `to_c_string` 辅助函数——标准库也是手动构造缓冲区，可以参照 `core/sys/fs_watch.vr` 的做法：

```verum
fn nul_terminate(t: &Text) -> List<Byte> {
    let mut out = List.with_capacity(t.len() + 1);
    for b in t.clone().into_bytes().iter() { out.push(*b); }
    out.push(0);
    out
}

let c_string = nul_terminate(&"hello");
unsafe { c_fn(c_string.as_ptr()); }
```

从 C 接收字符串：

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // 你必须知道长度：C 返回的是指针，而不是切片。
    // 若库未告知长度，则需通过 `strlen` 计算，然后再解码。
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr 属于借用；若所有权归 C 侧，切勿手动释放。
}
```

### 结构体 — `@repr(C)` {#structs-repr-c}

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

@ffi("libgeom.so")
extern "C" {
    fn distance(a: *const CPoint, b: *const CPoint) -> Float64;
}

let a = CPoint { x: 0.0, y: 0.0 };
let b = CPoint { x: 3.0, y: 4.0 };
let d = unsafe { distance(&a as *const CPoint, &b as *const CPoint) };     // 5.0
```

`@repr(C)` 保证：
- 字段顺序与声明顺序完全一致。
- 内存填充（padding）符合 C ABI 规范。
- 对于 `Copy` 类型不包含额外标签位。

对于包裹基础类型的透明新类型（newtype），请使用 `@repr(transparent)`。

### 回调函数 {#callbacks}

在 macOS 上，libSystem 中的 `bsearch` 接收一个比较两个元素地址的回调函数。请在外部函数声明中写出回调类型，并将 Verum 比较函数的名称传入。读取元素时请按照其声明宽度加载。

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

下面这两次调用应位于同一个函数中，以确保键和数组的存储空间在每次查找期间保持有效。

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

第一次查找返回指向值为 41 的元素的指针；第二次查找由于 32 不存在，返回空指针。比较回调在每次 `bsearch` 调用期间同步执行。

### 链接 {#linking}

`@ffi("libfoo.so")` 和 `@extern("libfoo.so")` 上的库名称用于在声明处标识外部库。`verum.toml` 中并没有 `[ffi.<name>]` 配置表——请在 `verum.toml` 的 `[linker]` 下传入额外的原生库搜索路径和链接器参数（或在 `verum build` 期间通过平台链接器环境变量传递）。

### 不透明句柄 {#opaque-handles}

针对返回不透明 `void *` 指针的 C API，在 `@repr(transparent)` 新类型中包装 `*mut Byte`：

```verum
@repr(transparent)
type FooHandle is (*mut Byte);

@ffi("libfoo.so")
extern "C" {
    fn foo_new() -> FooHandle;
    fn foo_free(h: FooHandle);
    fn foo_use(h: FooHandle, x: Int) -> Int;
}

public type Foo is { h: FooHandle };

implement Foo {
    public fn new() -> Foo { Foo { h: unsafe { foo_new() } } }
    public fn use_(&self, x: Int) -> Int { unsafe { foo_use(self.h, x) } }
}

implement Drop for Foo {
    fn drop(&mut self) { unsafe { foo_free(self.h); } }
}
```

### 常见陷阱 {#pitfalls}

- **切勿跨越 FFI 边界触发 panic。** 请将 `extern "C" fn` 的函数体包裹在 `try { ... } recover { _ => sentinel_error_code }` 中。
- **不要在 C 代码内部保存引用。** C 并不了解 CBGR（基于能力与代际的引用）；传入 C 侧的任何 Verum 引用实际上都等同于 `&unsafe T`。
- **空指针**：务必检查。解引用前先调用 `ptr.is_null()`。
- **位宽**：Verum 中的 `Int` 默认为 64 位，而 C 中的 `int` 为 32 位。请在签名中显式使用 `Int32`。
- **对齐与紧凑布局**：若 C 结构体为紧凑布局，请使用 `@repr(packed)`；否则按标准对齐规则处理。

### 另见 {#see-also}

- **[语言参考 → FFI](/zh/docs/language/ffi)** — 完整的边界契约文法。
- **[intrinsics → 内存](/zh/docs/stdlib/intrinsics#memory)** — 原始指针操作。
- **[sys](/zh/docs/stdlib/sys)** — V-LLSI 系统调用层（一个更大型的 FFI 实例）。
