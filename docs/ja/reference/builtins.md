---
sidebar_position: 8
title: 組み込み関数
description: コンパイラが提供する Verum の組み込み関数、プリミティブ型、およびマクロを用いない言語構文の正規リファレンス。
locale: "ja"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/ja/docs/reference/builtins"
---

# 組み込み関数 {#built-in-functions}

Verum には **`!` 接尾辞マクロはありません**。`print`、`assert`、`panic`、
`join` といった日常的な操作は通常の関数呼び出し構文で呼び出され、文字列補間には
`f"..."` リテラル、パターン判定には `is` 演算子、コンパイル時メタプログラミングには
`@` 接頭辞（`@cfg`、`@const`、`@derive`、`@stringify`、`@concat`）を使用します。

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

文法リファレンス（`grammar/verum.ebnf`、§2.20）：

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## 入出力 {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

`value` をフォーマットし、末尾に改行を付けて標準出力へ書き込みます。複数の値や
フォーマット済みフィールドを出力する場合は、`f"..."` フォーマットリテラルを
使用してください：

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` はコンパイル時の `IO` **計算特性**（Computational Property）を持つ
コンパイラ組み込み関数です（そのため `pure fn` 内で呼び出すとコンパイル時に
拒否されます）。`using [...]` 実行時コンテキスト句は**不要**です。ユーザー定義の
実行時コンテキスト（`Logger`、`Database`、`Clock` など）は、引き続き
`using [...]` と `provide` によって明示的に扱います。

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

`value` を標準エラー出力へ書き込みます。`print` と同様に `IO` 計算特性を
持ち、`using [...]` コンテキスト句は不要です。

```verum
eprint(f"Error: could not open {path}");
```

より低水準のストリームハンドル（`stdout()`、`stderr()`、`stdin()`、`read_line()`）
が必要な場合は、`core.io.stdio` をマウントしてください。

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

`Debug` 実装を用いて `value` をフォーマットし、末尾に改行を付けて標準エラー出力へ
書き込んだうえで、式の中に直接挿入できるよう `value` をそのまま返します。
`core.base.panic` からエクスポートされ、`core.prelude` に含まれます。

```verum
let total = dbg(a + b) * 2;
```

---

## アサーション {#assertions}

アサーションは実行時に不変条件を検査し、失敗すると `panic` を呼び出します。
`@verify(static)` または `@verify(formal)` の下では、検証器がこれらを静的にも
検査するため、証明可能な反例はコンパイル時に検出されます。

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

`condition` が `true` でない場合にパニックします。

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

どちらのアサーションも `left`、次いで `right` をそれぞれ 1 回ずつ評価し、
`left == right` と同じ等価比較を行います。`assert_eq` は両者が異なるときに
パニックし、`assert_ne` は等しいと評価されたときにパニックします。デフォルトの
失敗メッセージを上書きするには、第 3 引数に `Text` を渡してください。

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

デバッグビルドでは `assert` と同一ですが、**リリースビルド**
（`verum build --release`）**では完全に削除されます** — デバッグアサーションが
無効な場合、条件式そのものも評価されません。ホットパスにおける高コストな不変条件の
チェックに使用してください。

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

`core.base.panic` モジュール（`core.prelude` で再エクスポート）には、
`debug_assert_eq`、`debug_assert_ne`、`assert_some`、`assert_none`、
`assert_ok`、`assert_err`、`assert_approx_eq`、`assert_between`、
`assert_is_sorted`、`assert_contains`、`assert_panics`、`catch_unwind`、
`catch_unwind_async`、`resume_unwind`、および `unsafe fn unreachable_unchecked`
も用意されています。

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

`condition` をコンパイル時に評価します（リテラル、算術演算、比較演算、
`offset_of(T, field)`、および `T.size`、`T.alignment`、`T.stride` などの
型プロパティを畳み込みます）。成功時は実行時コードを一切出力せず、条件が `false`
であるかコンパイル時に畳み込めない場合はコンパイルを失敗させます。

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## 制御フロー {#control-flow}

制御フローの組み込み関数は **never 型**（`!`）を返し、`Divergent` 計算特性を
持ちます。コンパイラは呼び出し以降のコードを到達不能として扱います。

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

エラーメッセージ（必要に応じて `f"..."` でフォーマット）を伴って現在のタスクまたは
プロセスを終了します。アンワインドが有効なホスト実行環境では、パニックは外側の
`nursery` または `catch_unwind` 境界まで伝播します。ベアメタル構成
（`@cfg(runtime = "embedded")` または `@cfg(runtime = "no_runtime")`）では、
`panic` は組み込みパニックハンドラを呼び出すかアボートします。

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

プログラムの不変条件により実行され得ないことが保証されている分岐を示し、実行時に
到達した場合はパニックします。

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

`"not implemented"`（または指定されたメッセージ）でパニックします。意図的に
未実装のままにしているプロトコルやインターフェースのスタブに使用してください。

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

デフォルトメッセージ `"not yet implemented"`（または指定されたメッセージ）で
パニックします。開発中の未完成分岐のプレースホルダとして使用してください。
残っている `todo()` 呼び出しは `verum lint` によって警告されます。

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## 非同期プリミティブ {#async-primitives}

非同期コンビネータには非同期実行コンテキストが必要です。詳細は
[非同期と並行処理](/ja/docs/language/async-concurrency)を参照してください。文法では
6 つの組み込み非同期名（`join`、`try_join`、`join_all`、`select_any`、`ready`、
`pin`）が定義されており、コンパイラおよび `core.async` / `core.base.memory` によって
提供されます。

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// コンパイラ組み込みは 2 つ以上の future に対応。core.async は join3, join4, join_all もエクスポートします（join5 は core.async.select にあります）。
```

`join(...)` はコンパイラが処理する**可変長引数**組み込み関数です。2 つ以上の
future を受け取り、それらを並行してポーリングし、すべての future が完了した時点で
一致するアリティの出力タプルへ解決します（`core.async` が再エクスポートする固定アリティの
`join3` および `join4` ヘルパー、ならびに `core.async.select` の `join5` とは異なります）。

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

`join` と同様ですが、最初の `Result.Err` が発生した時点で短絡評価します。
`core.async.select` では `try_join3` および `try_join_all` も提供されています。

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

同種の future の動的なリストを並行実行し、入力と同じ順序で結果を `List<T>` として
返します。

### `select_any` / `select_all` {#selectany-selectall}

文法上、`select_any` は動的な競合呼び出し名として予約されています。
`core.async` では、future のリストに対する動的な競合は `select_all` によって
提供されます（2 つの future 向けの `select_either` および `race`、ならびに
異種の分岐を扱う組み込み `select { ... }` 式とあわせて用意されています）：

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` は `{ value, index, remaining }` を返します。ここで
`remaining` には未完了の future が格納されます。空のリストを渡すと
`Result.Err(SelectError.EmptyInput)` を返します。

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

同期的な値を、初回のポーリングで即座に解決する `Future<Output = T>` にラップします
（`core.async` からエクスポートされています）。

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// core.base.memory 内のプレリュード型：
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

自己参照的な future やジェネレータを安全にポーリングできるよう、値を安定した
アドレスにピン留めします。`Pin<T>` は `core.base.memory`（`core.prelude` に
含まれます）で定義されており、`Pin.new(value)` でピン留めされた値を構築します。

---

## プリミティブ型とプレリュード {#primitive-types-and-prelude}

### 文法上のプリミティブ型 {#grammar-primitive-types}

文法（`grammar/verum.ebnf`）およびパーサは、以下の組み込み型を直接定義しています：

| 型 | 意味 |
|---|---|
| `Int` | デフォルトの 64 ビット符号付き整数（`Int64`）。 |
| `Float` | デフォルトの 64 ビット IEEE 754 浮動小数点数（`Float64`）。 |
| `Bool` | 真偽値（`true` / `false`）。 |
| `Char` | Unicode スカラ値（`'a'`、`'λ'`）。 |
| `Text` | 所有される UTF-8 セマンティックテキスト型。 |
| `()` | ユニット型（単一の値 `()`）。 |
| `!` | Never / ボトム型（発散する式。すべての型の部分型）。 |
| `unknown` | トップ型（すべての型のスーパータイプ。`is` または `match` による絞り込みが必要）。 |
| `Interval` | 端点 `i0` と `i1` を持つキュービカル区間型。 |
| `Prop` | 証明無関係な命題の宇宙（`Prop : Type(1)`）。 |

### 固定幅数値型（`core.base.primitives`） {#fixed-width-numeric-types-core-base-primitives}

`Int` と `Float` に加えて、`core.base.primitives`（`core.prelude` に含まれます）
ではビット幅を明示した整数型および浮動小数点数型が提供されます：

- **符号付き整数**：`Int8`、`Int16`、`Int32`、`Int64`、`Int128`、`ISize`
- **符号なし整数**：`UInt8`（別名 `Byte`）、`UInt16`、`UInt32`、
  `UInt64`、`UInt128`、`USize`
- **IEEE 754 浮動小数点数**：`Float32`、`Float64`

### 厳選プレリュード（`core/mod.vr` の `core.prelude`） {#curated-prelude-core-prelude-in-core-mod-vr}

すべての Verum モジュールは `core.prelude` を自動的にマウントします。ここには
言語自体が依存する名前のみが含まれます：

- **コアキャリア型**：`Maybe<T>`（`Some`、`None`）、`Result<T, E>`（`Ok`、`Err`）、
  `Ordering`（`Less`、`Equal`、`Greater`）、`Error`
- **セマンティックコレクションとテキスト**：`Text`、`List<T>`、`Map<K, V>`、`Set<T>`
- **メモリとセル**：`Heap<T>`、`Shared<T>`、`Pin<T>`、`Cell<T>`、`RefCell<T>`、
  `drop`
- **コアプロトコルとイテレーション**：`Eq`、`PartialEq`、`Ord`、`PartialOrd`、
  `Clone`、`Copy`、`Default`、`Debug`、`Display`、`Hash`、`Send`、`Sync`、
  `Unpin`、`Iterator`、`IntoIterator`、`Range`、`RangeInclusive`、`range`、
  `range_inclusive`
- **パニックとアサーションのヘルパー**：`panic`、`abort`、`exit`、`assert`、
  `assert_eq`、`assert_ne`、`debug_assert`、`debug_assert_eq`、
  `debug_assert_ne`、`unreachable`、`unimplemented`、`todo`、`dbg`

それ以外の機能 — ファイルシステム I/O、同期プリミティブ、数学関数、ネットワーク、
時刻、標準コンテキストなど — は、`mount` を使って明示的にマウントします。

---

## 時刻・システム組み込み関数 {#time-system-intrinsics}

`core.intrinsics.runtime.time` で宣言され（`core.intrinsics` で再エクスポート）、
必要に応じて明示的にマウントします：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

これらは libc に依存せず、OS のクロックプリミティブへ直接ローワリングされます。
対象は Linux（VDSO `clock_gettime`）、macOS（`libSystem` `mach_absolute_time` /
`gettimeofday`）、および Windows（`kernel32` `QueryPerformanceCounter` /
`GetSystemTimeAsFileTime`）です。

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

不透明な単調増加クロックからのナノ秒を返します。経過時間の差分計測にのみ使用して
ください — ウォールクロックの調整（NTP ステップや夏時間）の影響を受けません：

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Unix エポック（`1970-01-01T00:00:00Z` UTC）からの経過ナノ秒を返します。タイム
スタンプやログ記録に使用してください。ウォールクロックは逆行する可能性があるため、
経過時間の計測には使用しないでください。

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Unix エポックからの経過秒数（整数）を返します。注意点は `realtime_nanos` と
同様です。

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

OS が報告する論理 CPU 数を返します。ワーカープールのサイズを決定する際に
有用です。

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

現在の OS スレッドを指定された時間以上ブロックします。`async` 関数内では、
エグゼキュータスレッドをブロックしないよう `core.async.timer` のキャンセル可能な
タイマー（`sleep_ms(...).await` / `sleep(...).await`）を優先してください。

---

## フォーマット文字列（`f"..."`） {#format-strings-f}

Verum はファーストクラスのフォーマットリテラル `f"..."`（および生複数行
`f"""..."""`）を提供しており、`{expr}` による補間が直接パースおよび型検査
されます。リテラル構文の詳細は [タグ付きリテラル](/ja/docs/language/tagged-literals)
を参照してください。

フォーマット指定は `{...}` 内のコロンの後に記述します：

```verum
f"{value:04}"                 // 幅 4 になるようゼロ埋め
f"{price:.2}"                 // 小数点以下 2 桁
f"{p:>10}"                    // 右寄せ、幅 10
f"{msg:^.20}"                 // 中央寄せ、20 文字で切り詰め
f"{bytes:#x}"                 // 0x 接頭辞付きの 16 進数
f"{value:?}"                  // デバッグ形式
```

フォーマット指定のミニ言語：

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## マクロを用いない言語構文 {#macro-less-language-constructs}

他の言語ではマクロとして提供される構文のいくつかは、Verum ではネイティブの
文法形式または `@` 接頭辞付きのコンパイル時関数として組み込まれています：

| 用途 | Verum 構文 | 種類 |
|---|---|---|
| フォーマット文字列 | `f"x = {x}, y = {y}"` | フォーマット文字列リテラル |
| パターン述語 | `value is Some(x)` | `is` 比較式 |
| 非同期多重化 | `select { a = f1.await => ..., b = f2.await => ... }` | `select` 式 |
| 構造化並行性 | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` 式 |
| 配列・コレクションリテラル | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | リテラルとコンストラクタ |
| コンパイル時メタ関数 | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@` 接頭辞メタ関数（`verum_ast::meta_fn::REGISTRY`） |
| コンパイル時レイアウト・識別プロパティ | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | 型プロパティ |

式位置の `@name(...)` 呼び出しは、`verum_ast::meta_fn::REGISTRY`（および
オープンな `@builtin_*` 名前空間）に対して検証されます。`Status::Unimplemented`
を持つ予約済みリフレクション名（`@type_name`、`@type_fields`、`@type_of`、
`@size_of` など）は、暗黙に `nil` を返すのではなく `E0442` で拒否されます。
代わりに型プロパティ（`T.name`、`T.size`、`T.alignment`、`T.id`）を
使用してください。

---

## 関連項目 {#see-also}

- **[メタ関数](/ja/docs/reference/meta-functions)** — `@` 接頭辞によるコンパイル時側の対応機能（`@const`、`@cfg`、`@stringify`、`@concat`、`@file`、`@line`）および完全な `meta_fn::REGISTRY` ステータス表。
- **[非同期と並行処理](/ja/docs/language/async-concurrency)** — `select`、
  `nursery`、`spawn`、および `core.async`。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `f"..."` および
  タグ付きリテラル（`json#"..."`、`sql#"..."`、`rx#"..."`）。
- **[文法（EBNF）](/ja/docs/reference/grammar-ebnf)** — 完全な構文仕様。
