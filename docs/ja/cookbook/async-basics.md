---
title: async / await の基礎
description: 先行評価される async 呼び出し、明示的な Future、spawn されたタスク、および完了の正しい処理方法。
locale: "ja"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/ja/docs/cookbook/async-basics"
---

# async / await の基礎 {#async-await-basics}

現在の実装では、`async fn` の呼び出し、`Future` を実装する明示的な値、`spawn` で生成されたタスクのそれぞれで完了パスが異なります。これらを組み合わせる際には、以下の制約に注意する必要があります。構文については、[非同期と並行性](/ja/docs/language/async-concurrency)を参照してください。

## `async fn` {#an-async-fn}

**現在の実装上の制約:** `async fn` を呼び出すと、本体が先行評価（eagerly）で即座に実行され、その結果が返されます。ローワリングは `.await` まで開始を待つ中断可能な Future を生成しません。`async` 修飾子は関数内で await ポイントを使用できるようにするためのものであり、呼び出し時の副作用を遅延させるものではありません。

`spawn` ブロックを使うと、処理が子タスクに配置されます。キーワードによるタスクハンドルを await すると、そのタスクの結果を取得できます。

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

期待される出力：

```text
before call
double ran
after call
double ran
async-basics: ok
```

最初の `double` 呼び出しは `after call` が出力される前に実行されます。2 回目の呼び出しは `spawn` されたブロック内で実行されます。直接の async 呼び出しに対する `.await` は、先行評価で計算済みの値を囲むイールドポイントにすぎません。一方、キーワードのハンドルに対する `.await` は子タスクの完了を待機します。[async 呼び出しのセマンティクス](/ja/docs/language/async-concurrency#async-functions)および[キーワード await ハンドラ](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs)を参照してください。

## 明示的な Future の駆動 {#driving-an-explicit-future}

明示的な Future は `core.async.future.Future` を実装します。その `poll` メソッドは処理が残っている間は `Poll.Pending` を返し、完了すると `Poll.Ready(output)` を返します。`.await` は関連型 `Output` の値を返し、その出力自体が `Result` である場合もあります。

これは、先行評価される async 呼び出しの結果を変数に代入するのとは異なります。`Future` プロトコルの型注釈を付けても、先行評価される `async fn` 呼び出しが遅延されるわけではありません。

`block_on`（`core.async.executor.block_on`）は明示的な Future のためのエグゼキュータ API です。すでに計算済みの async 呼び出し結果を渡して、以前の副作用がエグゼキュータ上で遅延実行されると期待しないでください。そのパスを選択する前に[エグゼキュータの制約](/ja/docs/stdlib/async#localexecutor)を確認してください。`block_on` や明示的なエグゼキュータ API は、上記のキーワードを使った例と同等の検証済みカバレッジを備えていません。

## タスクの結果とジョインエラー {#task-results-and-join-errors}

現在の実装には 2 つの異なる完了パスがあります。

| await される値 | 完了値 |
|---|---|
| `spawn` キーワードから推論されたハンドル | 現在のキーワードパスにおけるタスク本体の結果 `T`。本体が `Result<T, E>` を返す場合、受け取る結果もそれになります。 |
| 宣言された `Future` 実装を通じたライブラリ型 `core.async.task.JoinHandle<T>` | `Result<T, JoinError>`。`T` がすでに `Result<Value, WorkError>` である場合、完了値は `Result` が二重にネストします。 |

ライブラリの `core.async.task.spawn(future)` は、渡された `Future + Send` の値をアクティブな `AsyncRuntime`（`current_runtime()`）上にスケジュールし、`JoinHandle<F.Output>` を返します。アクティブな `AsyncRuntime` の外で `core.async.task.spawn` を呼び出すと、明示的にパニックします。これに対し、上記の実行可能な例では `spawn { ... }` キーワードを使用しており、コンパイラのキーワードタスクパス上で実行され、`T` を直接返します。

ライブラリの `JoinHandle<T>` の契約では、`Result.Ok(Result.Ok(value))` がアプリケーションの成功、`Result.Ok(Result.Err(error))` がアプリケーションの拒否（エラー）、`Result.Err(JoinError.Cancelled)` または `Result.Err(JoinError.Panicked)` がジョインの失敗を表します。`JoinError` の 2 つのバリアントはペイロードを持ちません。キャンセル用のメソッドは `cancel()` です。

**既知の制約:** キーワードのタスク表現とライブラリの `JoinHandle<T>` レコード型には互換性がありません。明示的な型注釈、レコードフィールド、あるいはインポートしたジェネリックラッパーによって、異なる型検査パスや await パスが選択されることがあります。キャンセル機能や追加のエラー層を得る目的で、キーワードタスクにライブラリハンドルの型注釈を付けないでください。特に、ライブラリ側に `JoinError` が宣言されているからといって、キーワードタスクの失敗が `JoinError` として届くことが保証されているわけではありません。この違いは、[チェッカの await ルール](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs)、[await のローワリング](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)、および[ライブラリ側のタスク実装](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)で確認できます。

キーワードハンドルは、`let mut pending = List.new()` のように推論されたリストに収集できます。コレクションに無関係なライブラリレコード型の注釈を付けるのではなく、推論されたハンドル型をそのまま維持してください。

タスクの結果を収集する際は、各ハンドルを 1 回だけ消費してください。データをコミットする前にすべての子タスクを完了させなければならない場合は、残りの子タスクをジョインしながら失敗を保持し、そのうえでコミットするかどうかを判断してください。最初のアプリケーションエラーで即座にリターンしても、兄弟タスクが完了したことは保証されません。成功パスのみのテストではパニックやキャンセル時のクリーンアップまでは検証されないため、実際にデプロイする実行モードでそれらのパスを検証してください。

## タイムアウトとキャンセル {#timeouts-and-cancellation}

引数は関数が受け取る前に評価されます。先行評価される async 呼び出しを `timeout`、`join`、その他の Future コンビネータに渡しても、その呼び出しが遅延評価になるわけではありません。境界で処理全体を囲む必要がある場合は、明示的な Future か、API がドキュメント化している遅延実行形式を使用してください。遅延されたブロッキング呼び出しであっても、タイムアウトによって処理を停止させるには割り込み機構または協調的なポーリングが必要です。

`.await` は万能のキャンセルチェックポイントではありません。キャンセルとクリーンアップの挙動は、操作、エグゼキュータ、バックエンドに依存します。ブロッキング処理はクリティカルセクションの外に出し、無関係な I/O の待機中にロックを保持しないようにしてください。[キャンセル API](/ja/docs/stdlib/async#cancellation)および[ガードのライフタイム制約](/ja/docs/language/async-concurrency#mutex-rwlock)を参照してください。

## 破棄された結果 {#discarded-results}

先行評価される async 呼び出しの結果を破棄しても、その本体は実行されます。明示的な Future を破棄してもその `poll` 実装は駆動されず、タスクハンドルを破棄しても子タスクが完了したことは保証されません。アプリケーションの結果を適切に処理し、処理の完了要件が満たされるまで該当する Future またはタスクハンドルを保持してください。

## 関連項目 {#see-also}

- [非同期と並行性](/ja/docs/language/async-concurrency) — 構文と実行境界。
- [`core.async`](/ja/docs/stdlib/async) — API シグネチャとバックエンドの制約。
- [ナーサリー](/ja/docs/cookbook/nursery) — タスクスコープ。
- [チャネル](/ja/docs/cookbook/channels) — タスク間の通信。
- [ジェネレータ](/ja/docs/cookbook/generators) — `fn*` と `async fn*`。
