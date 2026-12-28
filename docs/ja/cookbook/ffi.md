---
title: C ライブラリの呼び出し
description: "extern \"C\" ブロック、境界契約、型マーシャリング。"
locale: "ja"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/ja/docs/cookbook/ffi"
---

# C ライブラリの呼び出し {#calling-into-a-c-library}

Verum は C と直接やり取りできます。bindgen も自動生成ラッパーも不要で、境界契約を一度記述すればコンパイラがそれを強制します。

## クイックスタート {#quick-start}

`extern "C"` 境界をまたぐ準備ができた C-ABI 互換の `@repr(C)` レコード（`CPoint`）を定義し、Verum 内で直接動作を確認します：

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

### 境界定義 {#the-boundary}

次のような関数を公開する C ライブラリ `libfoo.so` を考えます。

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Verum 側のラッパーは次のようになります。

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

`ffi FooC { ... }` ブロックが**型付き**ラッパー、`extern "C"` ブロックが生のバインディングです。各エントリポイントは `@extern` で所属ライブラリを指定し、関数の後ろに続く契約句（`requires` / `ensures`、`memory_effects`、`thread_safe`、`errors_via`、`@ownership`）はその関数に結び付きます（`grammar/verum.ebnf`、*2.7 FFI Boundary Declarations*）。

契約句は直前の関数にアタッチされるため、関数宣言なしに契約句から始まるブロックはパースエラーになります。また、契約句の値は検査されます。たとえば `thread_safe = 42` は「expected 'true' or 'false'」として拒否され、`memory_effects = Zzz` は「expected memory effect」として拒否されます。複数のメモリエフェクトはカンマではなく `+` で結合してください。

### 小規模ライブラリ向けの簡潔な形式 {#simpler-form-for-small-libraries}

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

### 型マーシャリング {#type-marshalling}

| C の型 | 対応する Verum の型 |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float`（または `Float64`） |
| `bool` / `_Bool` | `Bool` |
| `char *`（C 文字列） | `*const Byte` + 明示的な長さ。`Text.from_utf8` で `Text` へ変換 |
| `const T *`（配列） | `*const T` + 個別の長さ |
| `T *`（出力引数） | `*mut T` |
| `void *` | `*const Byte` または不透明型（opaque type） |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;`（明示的な `= N` 判別子はパース時に破棄されるため、カスタムの C enum 値には `Int32` 定数を使用） |

### 文字列 {#strings}

C 文字列はヌル終端です。渡す場合：

`to_c_string` ヘルパーは存在しないため、標準ライブラリでは手作業でバッファを構築しています。`core/sys/fs_watch.vr` がその手本になります。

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

受け取る場合：

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // 長さを把握している必要があります。C が返すのはスライスではなくポインタです。
    // ライブラリが長さを教えてくれない場合は `strlen` を使い、その後デコードします。
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr は借用です。C 側が所有している場合は解放しないでください。
}
```

### 構造体 — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` は以下を保証します。
- フィールド順 = 宣言順。
- パディングが C ABI と一致。
- `Copy` 型にタグビットを付けない。

プリミティブを包む透過的なニュータイプには `@repr(transparent)` を使用します。

### コールバック {#callbacks}

macOS では、libSystem の `bsearch` が 2 つの要素アドレスを受け取る比較関数を取ります。外部関数側にコールバック型を宣言し、Verum の比較関数の名前を渡します。各要素は宣言された幅を使ってロードします。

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

各探索のあいだキーと配列のストレージが生存し続けるよう、これら 2 つの呼び出しは同じ関数内に配置してください。

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

最初の検索は値 41 の要素を指すポインタを返します。2 つ目の検索は 32 が存在しないためヌルポインタを返します。比較関数は各呼び出し中に同期的に実行されます。

### リンク設定 {#linking}

`@ffi("libfoo.so")` および `@extern("libfoo.so")` のライブラリ名によって、宣言箇所で外部ライブラリが識別されます。`verum.toml` には `[ffi.<name>]` テーブルはありません — 追加のネイティブライブラリ検索パスやリンカ引数は `verum.toml` の `[linker]` セクションで渡してください（または `verum build` 実行時のプラットフォームのリンカ環境を通じて指定してください）。

### 不透明ハンドル {#opaque-handles}

不透明ポインタ `void *` を返す C API は、`*mut Byte` を `@repr(transparent)` ニュータイプでラップします：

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

### 落とし穴 {#pitfalls}

- **FFI 境界を越えてパニックしない。** `extern "C" fn` の本体は `try { ... } recover { _ => sentinel_error_code }` で囲んでください。
- **C コードの内部に参照を保持させない。** C は CBGR（ケイパビリティ付き世代参照）を知らないため、渡した Verum の参照は C 側では事実上 `&unsafe T` として扱われます。
- **ヌルポインタ**: 必ずチェックしてください。参照外しの前に `ptr.is_null()` を確認します。
- **サイズの違い**: Verum の `Int` はデフォルトで 64 ビットですが、C の `int` は 32 ビットです。シグネチャには明示的に `Int32` を使用してください。
- **アライメントとパッキング**: C 構造体がパックされている場合は `@repr(packed)` を指定します。それ以外の場合は標準のアライメントが仮定されます。

### 関連項目 {#see-also}

- **[言語 → FFI](/ja/docs/language/ffi)** — 完全な境界契約の文法。
- **[intrinsics → memory](/ja/docs/stdlib/intrinsics#memory)** — 生ポインタ操作。
- **[sys](/ja/docs/stdlib/sys)** — V-LLSI システムコール層（より大規模な FFI の実例）。
