---
title: 呼叫 C 程式庫
description: 'extern "C" 區塊、邊界合約與型別封送處理。'
locale: "zh-tw"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/zh-tw/docs/cookbook/ffi"
---

# 呼叫 C 程式庫 {#calling-into-a-c-library}

Verum 能直接與 C 語言互通。無需 bindgen，也不需要自動產生的包裝程式——您只需撰寫一次邊界合約，編譯器便會強制執行。

## 快速入門 {#quick-start}

定義一個與 C ABI 相容、可跨越 `extern "C"` 邊界的 `@repr(C)` 紀錄型別（`CPoint`），並直接在 Verum 中測試使用：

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

### 邊界合約 {#the-boundary}

假設有一個 C 程式庫 `libfoo.so` 公開了以下函式：

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

對應的 Verum 包裝如下：

`src/foo_bindings.vr`：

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

`ffi FooC { ... }` 區塊是**強型別（typed）**包裝；`extern "C"` 區塊則是原始繫結。每個進入點都透過 `@extern` 指定其所屬的程式庫，緊接在函式後方的合約子句即歸屬於該函式：`requires` / `ensures`、`memory_effects`、`thread_safe`、`errors_via` 與 `@ownership`（參見 `grammar/verum.ebnf` 的 *2.7 FFI Boundary Declarations*）。

由於子句會附著於其上方最近的函式，若區塊一開頭便是子句而前方沒有函式，將會無法通過剖析。子句的值亦會受到檢查：`thread_safe = 42` 會因「expected 'true' or 'false'」而被拒絕，而 `memory_effects = Zzz` 則會因「expected memory effect」而被拒絕。請使用 `+` 號（而非逗號）來組合多個記憶體效應。

### 小型程式庫的簡化形式 {#simpler-form-for-small-libraries}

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

### 型別封送處理 {#type-marshalling}

| C 型別 | Verum 對應型別 |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float`（或 `Float64`） |
| `bool` / `_Bool` | `Bool` |
| `char *`（C 字串） | `*const Byte` + 明確長度；透過 `Text.from_utf8` 轉換為 `Text` |
| `const T *`（陣列） | `*const T` + 獨立的長度參數 |
| `T *`（輸出參數） | `*mut T` |
| `void *` | `*const Byte` 或不透明型別 |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;`（明確指定的 `= N` 判別值會被剖析並捨棄；若需自訂 C 列舉數值，請改用 `Int32` 常數） |

### 字串 {#strings}

C 字串以空字元（null）結尾。傳入 C 字串的方式如下：

標準程式庫並未提供 `to_c_string` 輔助函式，而是手動建構緩衝區，`core/sys/fs_watch.vr` 即為範例模式：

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

接收 C 字串的方式如下：

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // 您必須知道長度：C 傳回的是指標，而非切片。
    // 若程式庫未告知長度，可先透過 `strlen` 取得後再解碼。
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr 為借用；若由 C 端擁有其所有權，切勿釋放它。
}
```

### 結構 — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` 保證：
- 欄位順序與宣告順序一致。
- 記憶體對齊填補（padding）符合 C ABI。
- `Copy` 型別不會附加標籤位元（tag bits）。

針對基本型別的透明新類型（transparent newtype），請使用 `@repr(transparent)`。

### 回呼函式 {#callbacks}

在 macOS 上，`libSystem` 中的 `bsearch` 接受一個比較兩個元素位址的比較器（comparator）。請在外部函式上宣告回呼型別，並傳入 Verum 比較函式的名稱，再依照宣告的寬度載入每個元素。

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

這兩次呼叫應位於同一個函式中，以確保搜尋鍵值與陣列儲存空間在每次搜尋期間皆持續存活。

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

第一次查詢會傳回指向數值 41 元素的指標；第二次則因為 32 不在陣列中而傳回空指標。比較器會在每次呼叫期間同步執行。

### 連結 {#linking}

`@ffi("libfoo.so")` 與 `@extern("libfoo.so")` 上的程式庫名稱會在宣告處識別外部程式庫。`verum.toml` 並沒有 `[ffi.<name>]` 資料表 —— 請在 `verum.toml` 的 `[linker]` 區段下傳入額外的原生程式庫搜尋路徑與連結器引數（或在執行 `verum build` 時透過平台連結器環境變數傳入）。

### 不透明控制代碼 {#opaque-handles}

針對會回傳不透明 `void *` 指標的 C API，請將 `*mut Byte` 包裝於 `@repr(transparent)` 新類型中：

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

### 常見陷阱 {#pitfalls}

- **切勿跨越 FFI 邊界發生 panic。** 請使用 `try { ... } recover { _ => sentinel_error_code }` 包裝 `extern "C" fn` 的主體。
- **切勿在 C 程式碼內部保存參考。** C 語言並不知道 CBGR（基於權能與世代的參考）；任何傳入的 Verum 參考在 C 端實質上都會變成 `&unsafe T`。
- **空指標**：務必檢查。在解參考（dereference）之前請先使用 `ptr.is_null()` 確認。
- **型別大小**：Verum 中的 `Int` 預設為 64 位元；C 語言的 `int` 則為 32 位元。在函式簽章中請明確使用 `Int32`。
- **對齊與緊密打包（packing）**：若 C 結構體為緊密打包，請加上 `@repr(packed)`；否則預設採用標準對齊方式。

### 延伸閱讀 {#see-also}

- **[語言 → FFI](/zh-tw/docs/language/ffi)** — 完整的邊界合約語法。
- **[內建函式 → memory](/zh-tw/docs/stdlib/intrinsics#memory)** — 原始指標操作。
- **[sys](/zh-tw/docs/stdlib/sys)** — V-LLSI 系統呼叫層（一個規模更大的 FFI 範例）。
