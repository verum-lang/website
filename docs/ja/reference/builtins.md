---
sidebar_position: 8
title: 組み込み関数
description: "`print`、`assert`、`panic`、`join` など、コンパイラが提供する関数の完全なレジストリ。"
locale: "ja"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/ja/docs/reference/builtins"
---

# 組み込み関数 {#built-in-functions}

少数の関数は標準ライブラリではなく**コンパイラによって直接提供**されます。これらは通常の関数呼び出しとして記述されます（Verum には Rust のような `!` 接尾辞付きマクロはありません）が、その実装はコンパイラに組み込まれています。

このページはカテゴリ別に整理された正規のレジストリです。

文法リファレンス:

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## I/O {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

引数をスペース区切りで標準出力に書き込み、末尾に改行を出力します。`Display` を実装する任意の個数の値を受け取ります。

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   （フォーマット文字列）
```

`print` は**組み込み関数**であり、これを呼び出す関数に `using [...]` 句は**不要**です。標準出力は、ユーザー定義コンテキスト機構をバイパスする少数の組み込み作用（`print`、`eprint`、`println`、`assert`、`panic`、`unreachable`、`todo`、`unimplemented`）の 1 つです。ユーザー宣言コンテキスト（`Logger`、`Database`、`Clock` など）には、引き続き明示的な `using [...]` 宣言が必要です。

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

`print` と同じ動作ですが、標準エラー出力に書き込みます。

```verum
eprint(f"Error: could not open {path}");
```

## アサーション {#assertions}

アサーションは失敗時に `panic` を呼び出す実行時チェックです。`@verify(static)` または `@verify(formal)` の下では、SMT エンジンがコンパイル時にもこれらを検証します。証明可能な反例を伴う失敗アサーションはコンパイルエラーになります。

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

`condition` が `true` でない場合にパニックします。

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

どちらのアサーションも、左オペランドを評価し、次に右オペランドをそれぞれ 1 回ずつ評価します。`left == right` と同じ等価演算を使用します。`assert_eq` はオペランドが異なるときに失敗し、`assert_ne` は等しいと比較されたときに失敗します。失敗した期待値を識別するために、第 3 引数として文字列リテラルを渡すことができます。2 引数の場合、失敗メッセージはそれぞれ `assertion failed: left != right` または `assertion failed: left == right` となります。

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

`assert` と同じですが、**リリースビルド（`verum build --release`）では省略**されます。ホットパスにおけるコストの高い不変条件のチェックに使用します。

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## 制御フロー {#control-flow}

これらの関数は **never 型**（`!`）を返します。コンパイラはその呼び出し元を発散（diverge）するものとして扱い、そのスコープ内の後続のコードは到達不能とみなされます。

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

エラーメッセージとともに現在のタスクまたはプロセスを終了させます。スレッド内では（巻戻し（unwinding）が有効な場合）スタックを巻き戻してナーサリーへ伝播させ、`#[no_std]` 環境ではアボートします。

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

"unreachable code reached" というメッセージでパニックします。入力を網羅しているがコンパイラには網羅性を証明できない `match` アームや、不変条件によって絶対に実行されないことが保証されている箇所で使用します。

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

"not yet implemented" でパニックします。意味的には `todo()` と等価ですが、本体を未実装のまま残す予定の場合（ユーザーが埋める必要のあるインターフェーススタブなど）に `unimplemented` を使用します。

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

"todo" でパニックします。開発中にプレースホルダを残すために使用します。`verum lint` ツールは `todo()` 呼び出しを警告として報告します。

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## 非同期プリミティブ {#async-primitives}

すべての非同期組み込み関数には非同期ランタイムコンテキストが必要です。[非同期と並行性](/ja/docs/language/async-concurrency)を参照してください。

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// …最大 8 引数まで
```

すべてのフューチャを並行して実行します。すべてが完了した時点で結果をタプルとして返します。いずれかのフューチャがパニックした場合、残りはキャンセルされ、そのパニックが再送出されます。

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// …最大 8 引数まで
```

`join` と同様ですが、最初の `Err` で短絡終了（short-circuit）します。タプルのすべての要素は同じエラー型を持つ必要があります。

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

同じ結果型を持つ可変個のフューチャを実行し、すべての結果を `List<T>` として返します。いずれかのパニックは伝播します。

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

**最初**のフューチャが完了した時点で完了します。結果、勝利したフューチャのインデックス、および残りの（ポーリングされていない）フューチャのリストを返します。

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` はまだ生存しているため、破棄するか再度 await できます。
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

同期値を即座に準備完了となる `Future<T>` でラップします。フューチャを期待するスタブや制御フローで便利です。

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

自己参照フューチャを安全にポーリングできるよう、値を現在のメモリ位置に固定（ピン留め）します。ほとんどのユーザーは `async` 展開を通じて間接的に `pin` を利用するため、手動で使用することはほとんどありません。

## 時刻・システム組み込み関数 {#time-system-intrinsics}

`core.intrinsics.runtime.time` から提供され、すべての cog で自動的にマウントされます。これらは OS クロックへの直接ラッパーであり、コストはそれぞれのプラットフォームにおける 1 回のシステムコール、または 1 回の `mach_absolute_time` / `QueryPerformanceCounter` 呼び出しと同等です。

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

単調増加する不透明な基準点（Linux ではカーネル起動時、macOS では `mach_absolute_time`）からの経過ナノ秒数を返します。返される値に Unix エポックとしての意味はないため、*差分*の計測にのみ使用してください。

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

実時刻の調整（NTP ステップ、サマータイム、ユーザーによる時刻変更）の影響を受けません。ベンチマーク、タイムアウト、レート制限における唯一の正しい選択肢です。

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Unix エポック（1970-01-01T00:00:00Z UTC）からの経過ナノ秒数です。タイムスタンプやログに使用してください。クロックが逆行する可能性があるため、時間間隔の計測には使用**しない**でください。

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Unix エポックからの経過秒数（整数）です。`realtime_nanos` と同じ注意点があります。

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

カーネルが認識している論理 CPU 数です。スレッドプールやワークキューのファンアウトのサイズ決定に使用します。`async_worker_threads = 0` のときに非同期スケジューラが自動選択する数と一致します。

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

現在のスレッド（`async` 関数から呼び出された場合はタスク）を、少なくとも指定された期間だけブロックします。精度は OS に依存します（Linux では `sleep_ns` は `nanosleep` に、macOS では `mach_wait_until` に解決されます）。

非同期コードでの使用は控えめにし、非同期ランタイムが公開するキャンセル可能なスリープ（`time.sleep(...).await`）を優先してください。

## フォーマット文字列（`f"..."`） {#format-strings-f}

関数ではありませんが、`print` と密接に結びついています。`f"..."` は `{expr}` による埋め込みが型チェックされるリテラルです。文法については[タグ付きリテラル](/ja/docs/language/tagged-literals)を参照してください。

書式指定はコロン区切りを使用します:

```verum
f"{value:04}"                 // 幅 4 でゼロ埋め
f"{price:.2}"                 // 小数点以下 2 桁
f"{p:>10}"                    // 右寄せ、幅 10
f"{msg:^.20}"                 // 中央寄せ、20 文字で切り詰め
f"{bytes:#x}"                 // 0x 接頭辞付きの 16 進数
f"{value:?}"                  // デバッグ形式
```

書式指定ミニ言語:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## 組み込みでは*ない*もの {#what-is-not-a-built-in}

組み込み関数のように見えても、実際には標準ライブラリや文法上の構文であるものがいくつかあります:

- `select { … }` — 関数呼び出しではなく式です。[非同期と並行性](/ja/docs/language/async-concurrency)を参照してください。
- `nursery { … }` — オプションとハンドラを持つ式です。
- `format` — そのような関数はありません。`f"..."` を使用してください。
- `matches!` — Verum では `is` 演算子を使用します: `value is Some(x)`。
- `vec!` / `list!` / `hashmap!` — リテラル構文（`[1, 2]`、`{k: v, ...}`）またはコンストラクタ（`Set.from(...)`、`Map.from(...)`）を使用してください。

## 関連項目 {#see-also}

- **[メタ関数](/ja/docs/reference/meta-functions)** — `@` 接頭辞を持つコンパイル時の対応機能（`@const`、`@cfg`、`@stringify`）。
- **[非同期と並行性](/ja/docs/language/async-concurrency)** — `select`、`nursery`、`spawn`。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `f"..."`。
