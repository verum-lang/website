---
sidebar_position: 19
title: FFI（外部関数インタフェース）
description: "Verum ドキュメント: FFI（外部関数インタフェース）。"
locale: "ja"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/ja/docs/language/ffi"
---

# 外部関数インタフェース（FFI） {#foreign-function-interface}

Verum は C と直接対話します。すべての FFI 境界は C ABI を使用します — C++ でも、Rust の `extern "Rust"` でも、マーシャリングを隠蔽する高水準バインディングでもありません。これは相互運用に適用された**意味的誠実さ（semantic honesty）**です。境界はシステムレベルのコントラクトであり、Verum はそれ以外のものに見せかけることを拒みます。

## クイックスタート {#quick-start}

`extern "C"` 境界を越えることができる、固定幅の FFI フィールド（`Int64`、`Float64`）を持つ C ABI 互換の `@repr(C)` レコード（`CMetrics`）を定義します:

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

## `extern "C"` ブロック {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Verum から利用可能な C 関数を宣言します。これらの宣言はコードを生成しません — 外部シンボルのシグネチャを記述します。

:::caution{title="Text は C 文字列ではありません"}

可変長引数呼び出し自体は動作します — `snprintf(buf, 32, fmt, 42)` は両方の Tier で `2` を返し `42` を書き込みます — しかし上記のフォーマット引数は C の `const char *` であり、`Text.as_ptr()` はそれを返しません。`Text` は終端文字を持たない長さプレフィックス付きのデータであるため、呼び出し先はどこかでヒープ上のゼロバイトを見つけるまで末尾を越えて読み進めてしまいます。

失敗するかどうかは隣接するヒープメモリに依存するため、見落としやすい問題です。同じ長さの文字列であっても、メモリ上でその直後にたまたま存在するバイトによって異なる振る舞いをすることがあります。

```
"%ld"      後ろに 0 があれば成功      "%d"       後ろに 0 があれば成功
"%ld-x"    後ろに 0 があれば成功      "abcde"    後ろに 0 があれば成功
"%ld-%ld"  末尾を越えて隣接バイトを読み取る
```

明示的な `0` バイトを付けて C 文字列を自分で構築するか、呼び出し先が受け付ける場合はバイトスライスとその長さを渡してください。

:::

:::note{title="可変長引数部のビット幅"}

可変長引数部の末尾に渡される引数には宣言された型がないため、Verum 自身のビット幅で渡されます。すなわち、`Int` は 64 ビット、`Float` は 64 ビットです。これは `%ld`、`%lld`、`%f`、`%p` が読み取る幅と一致します。しかし 32 ビットを読み取る `%d` とは**一致せず**、切り詰めは警告なしに発生します。

```
%d   with 4294967338   prints 42
%ld  with 4294967338   prints 4294967338
```

64 ビットの書式指定子を使用するか、呼び出し前に値を自分で狭い型へ変換してください。

:::

## 呼び出し規約 {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

呼び出し規約には `C`、`stdcall`、`fastcall`、`sysv64`、`system`、`interrupt`、および（アセンブリ相互運用向けの）`naked` があります。

## Verum 関数の C への公開 {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

`@extern("C") public fn` は C リンケージで出力されます。関数名は有効な C 識別子でなければなりません。

## 境界コントラクト {#boundary-contracts}

すべての FFI 境界は、型だけでなく保証も含む境界コントラクトを宣言する必要があります。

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

コントラクトの構成要素は次のとおりです。

- **`requires`** — 呼び出し側が保証しなければならない事前条件。
- **`ensures`** — ライブラリが約束する事後条件。
- **`memory_effects`** — 呼び出しが何の読み取り、書き込み、割り当て、解放を行うか。選択肢は次のとおりです。
  - `Pure` — メモリ副作用（読み取り、書き込み、割り当て、解放）なし。
  - `Reads(path, ...)` — 指定されたメモリ領域から読み取る（現行のパーサはカンマ区切りの複数パスを受け付け、`grammar/verum.ebnf` には単一パスの基本形式が記載されている）。
  - `Writes(path, ...)` — 指定されたメモリ領域に書き込む。
  - `Allocates` — 新しいヒープメモリを割り当てる（呼び出し側が所有権を受け取る）。
  - `Deallocates(path)` — `path` のメモリを解放する。
  - `+` で結合可能：`Reads(input) + Writes(out) + Allocates`。
- **`thread_safe`** — 真偽値。外部の同期なしで並行呼び出しが安全かどうか。
- **`errors_via`** — エラーの報告方法。
  - `None` — 失敗しない（infallible）。
  - `Errno` — スレッドローカルな `errno`。
  - `ReturnCode(pattern)` — センチネル戻り値。現行のパーサは、`grammar/verum.ebnf` のパターン形式に加えて、`ReturnCode(result < 0)`（「負の戻り値がエラー」）のような比較式も受け付けます。
  - `ReturnValue(expr)` — 呼び出しが特定の識別値を返し、それが `expr` と等しい場合にエラーが通知されたことを示します。省略可能な `with Errno` 接尾辞は、`errno` がエラーコードを保持することを示します（例：`ReturnValue(0) with Errno`、またはポインタ戻り値に対する `result.is_null()` チェック）。
  - `Exception` — FFI エラープロトコル文法における外部アンワインド／例外境界（`extern "C++"` 自体は未サポートであるため、C++ ライブラリは `extern "C"` シムでラップしてください）。
- **`@ownership(...)`** — 境界に対する単一の所有権モードを宣言します。モードは次のとおりです。
  - `transfer_to = "caller"` — 呼び出しが所有権付きリソースを返すため、呼び出し側がそれを解放しなければならない。
  - `transfer_from = "caller"` — 呼び出しが引数の所有権を奪うため、呼び出し側は以後それを使用してはならない。
  - `borrow` — 所有権の変更なし。呼び出し側が所有権を保持する。
  - `shared` — 双方が参照カウント付きのビューを保持する。

これらのコントラクトは、すべての呼び出し箇所で SMT の証明義務になります。

## 生ポインタ {#raw-pointers}

```verum
*const T            // 不変生ポインタ
*mut T              // 可変生ポインタ
*volatile T         // volatile 読み取り
*volatile mut T     // volatile 書き込み
```

- 参照外しは `unsafe` です。
- 生ポインタは null になり得ます — `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` で構築し、`ptr.is_null()` で検査します（Verum には `null` キーワードはありません）。
- CBGR（ケイパビリティ付き世代参照）による保護はありません — これらは純粋なアドレスです。
- **ポインタエイリアス上の可変出力パラメータ**: 生ポインタエイリアス型（`type Handle is *mut Byte;` や `PthreadT` など）の可変ローカル変数またはパラメータに対して `&mut handle as *mut Handle` を取得すると、格納されたポインタ値ではなくその束縛のスタックスロット自体がアドレッシングされます。出力パラメータ（`*mut Handle`）を書き込む C 関数は Tier 0 と Tier 1 AOT の両方で呼び出し元の束縛へ新しいハンドルを直接書き戻すことができ、不変借用（`&ptr`）は引き続き読み取り専用アクセスを強制します。

## レイアウト {#layout}

FFI 境界を越える型は安定したレイアウトを持つ必要があります。`@repr(C)` を使用してください。

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // null 終端 UTF-8
    padding: [UInt8; 4],
};
```

`@repr(C)` レコードおよび外部参照されるレコード内のインライン固定長配列フィールド `[T; N]` は、レコードの配列やネストした配列を含め、ソースコンパイルとシリアライズされた VBC ワイヤ形式の双方にわたって厳密な C ABI の要素数・アラインメント・要素ストレージを保持します。レイアウト解決は、宣言済みの型エイリアス（`type CcBytes is [Byte; 20];` など）、単一フィールドの透過ニュータイプ（`type Handle is (*mut Byte);`）、明示的な整数表現を持つユニット列挙型（`@repr(UInt8)`、`@repr(Int32)`、その他の固定幅整数表現）、ネストしたインラインモジュール、さらに `extern "C"` および `ffi` ブロックに加えて単一関数の `@ffi("...") extern fn` 宣言を通して展開されます。

インタプリタは、宣言された C レイアウトと実際の Verum 要素ストレージとの間を双方向にマーシャリングします。インラインの固定長配列はポインタに置き換えられるのではなく、レコード内に直接配置されます。

レイアウト検証は、ポインタサイズのフィールドを暗黙的に捏造するのではなく、コンパイル時にフェイルクローズで失敗します。

- 配列の要素数はレイアウトサイズ上限内の正の定数に解決される必要があり、集合体のネストおよびエイリアス展開は深さが制限されています（最大 8 階層）。
- 未サポートの非 C フィールド型（`Tuple`、サイズ不定の `Slice`、`Text`、ジェネリック型、未解決の型パス、明示的な整数 `@repr(...)` を持たない直和型、循環するまたは深すぎる型エイリアス、値による再帰レコード）はコンパイル時エラーになります。
- 固定長配列 `[T; N]`（直接または型エイリアス経由）は、外部関数シグネチャにおいて値渡しまたは値返しできません。代わりにポインタまたは参照を渡してください。`&[T; N]`、`&mut [T; N]`、`&unsafe [T; N]`、`*const [T; N]`、`*mut [T; N]` は有効なポインタパラメータのままです。

64 ビット ARM および x86 ターゲットでは、AOT 呼び出し側は、真偽値および整数フィールドからなるローカルに構築されたフラットな `@repr(C)` レコードを、固定シグネチャの外部関数へ貸し出すことができます。コンパイラは各フィールドを宣言された C オフセットに配置します。可変パラメータの場合は、呼び出し後にフィールドを書き戻します。たとえば、Darwin の `kevent` は 4 バイトを含むパイプに対して利用可能バイト数 4 を報告し、その符号付きフィルタと完全なポインタサイズのユーザー値が呼び出し側に届きます。

ネイティブ AOT バックエンドは、レコードの割り当て箇所を特定でき、宣言されたフィールド名と型を照合できる必要があります。ネイティブローワリングは、生の Verum オブジェクトヘッダを渡すのではなく、値返しされる集合体、フィールドアダプテーションを必要とする値渡し集合体パラメータ、アダプテーションされない可変長引数または間接的な集合体呼び出し、ストレージが不明なレコード、および変換を必要とするインライン配列やネストしたレコードを含むレイアウトに対してフェイルクローズで失敗します。

ニュータイプラッパーには `@repr(transparent)` を使用します。

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## 文字列の相互運用 {#string-interop}

C 文字列は（null 終端の）`*const Byte` です。Verum には `from_c_str` がありません。ポインタはスライスではないため、長さを指定して明示的にデコードします。

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` は `Result<Text, Utf8Error>` を返します — 検証は変換中に見えない形で行われるものではなく、明示的に扱う値です。代わりに `Text.from_utf8_lossy` は不正なバイト列を置換文字に置き換えます。null 終端でない生のバイト列には `&unsafe [Byte]` を使用します。

## コールバック {#callbacks}

`extern "C"` 宣言の関数型パラメータには、名前付きの Verum 関数を渡します。ネイティブコンパイラはパラメータと結果の型を用いて C エントリポイントを生成します。次の比較関数は、生存しているバイトへの 2 つのポインタを受け取り、負・ゼロ・正の `Int32` を返します。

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

コールバックは生ポインタとサポートされるスカラー値を取ることができます。引数と戻り値は、宣言された C シグネチャと一致しなければなりません。ネイティブエントリはプログラム全体のライフタイムを持ちます。呼び出し側は、各呼び出しの間、ポインタ経由で参照されるあらゆるデータを生存させておく必要があります。キャプチャされた状態、ランタイムコンテキスト、非同期関数、例外送出シグネチャ、および値渡しされる集合体には別のインタフェースが必要です。

## ビルドシステムとの統合 {#build-system-integration}

`Verum.toml`（小文字の `verum.toml` はレガシーフォールバックとして受け付けられます）:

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

複雑な構成にはビルドスクリプトを使用してください。**[ビルドシステム](/ja/docs/tooling/build-system)**を参照してください。

## Verum が行わないこと {#what-verum-does-not-do}

- **bindgen なし**：Verum は C ヘッダから FFI バインディングを自動生成しません。C ライブラリへのバインディングは、意図的にコントラクトを記述する行為です。
- **`extern "C++"` なし**：複雑な ABI を持つ C++ は対象外です。C シムで C++ をラップしてください。
- **自動マーシャリングなし**：`Text` が暗黙的に `char*` になることはありません。変換は自分で記述します。

## 実践例 — 最小限の `libsodium` バインディング {#worked-example-a-minimal-libsodium-binding}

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

// FFI バイトバッファは必ずパック済み `[Byte; N]` 配列（またはパック済み
// バイトストレージに裏打ちされた部分スライス `&[Byte]` / `&mut [Byte]`）として
// C 境界を越えなければなりません。`List<Byte>` は連続した `uint8_t` バイトではなく
// 8 バイトの NaN ボックス化スロットを格納するため、`List<Byte>.as_mut_ptr()` は
// 決して使用しないでください。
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

すべての `unsafe` ブロックは狭い範囲に限定され、境界コントラクトがライブラリの読み書き対象を固定し、SMT が各呼び出し箇所で `requires` を検証（discharge）します。エラー変換を含む完全なウォークスルーについては、**[クックブック → FFI](/ja/docs/cookbook/ffi)** を参照してください。

## 関連項目 {#see-also}

- **[クックブック → FFI](/ja/docs/cookbook/ffi)** — 境界を越えるエラー変換を含むエンドツーエンドのウォークスルー。
- **[言語 → 属性](/ja/docs/language/attributes)** — `@extern`、`@repr`。
- **[標準ライブラリ → sys](/ja/docs/stdlib/sys)** — 同じ FFI 機構を使用する V-LLSI カーネルブートストラップ層。
- **[アーキテクチャ → コード生成](/ja/docs/architecture/codegen)** — LLVM バックエンドが FFI トランポリンを生成する仕組み。
