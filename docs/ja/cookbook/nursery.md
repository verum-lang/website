---
title: "nursery による構造化並行性"
description: "子タスクをグループ化し、ブロックの末尾で合流させ、型付き障害をリカバリします。"
locale: "ja"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/ja/docs/cookbook/nursery"
---

# `nursery` による構造化並行性 {#structured-concurrency-with-nursery}

**nursery** は子タスクをグループ化します。インタープリタは、ローカル値がまだ生存している間に、本体のあらゆる出口で子タスクを合流（join）させます。子タスクは型付きの障害を周囲の `recover` ブロックに報告できます。

Verum の nursery 文法：

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## 子タスクの障害をリカバリする {#recover-a-child-failure}

ワーカーと呼び出し元は `NurseryError` 宣言を共有します。呼び出し元は実際のメッセージを確認し、`37` を返します。

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## スケジューリングオプション {#scheduling-options}

整数のタイムアウトは予算をミリ秒単位で設定します。インタープリタは、子タスクが yield または処理を await する際に単調増加期限（monotonic deadline）をチェックします。期限が切れると、nursery は保留中の処理に割り込みをかけ、完了して終了するのを待ちます。割り込みを処理したりスレッドをブロックしたりする子タスクは、この待機時間を延長することがあります。インタープリタは `max_tasks` と `on_error` を記録します。それらのスケジューリング動作については言語リファレンスに記載されています。[Nursery オプション](/ja/docs/language/async-concurrency#options)

## 有界並列性 {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// 使用例:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore`（`core.async.semaphore`）がノンブロッキングな同時実行数の上限を提供します。`Mutex.lock()`（`core.sync.mutex`）は同期操作であり、`.await` の完了後にのみ取得します。正常終了時、nursery は子タスクを合流させます。

## スーパービジョン付きファイア・アンド・フォーゲット {#fire-and-forget-with-supervision}

再起動セマンティクスが必要な長時間実行バックグラウンドタスクには、`nursery` の代わりに `Supervisor` を使用します：

`Supervisor` はツリー内に実装を持たない**プロトコル**であり、`SupervisorHandle` がその具象型です。子タスクの開始関数は `ChildSpec` のフィールドではなく `supervise` への引数であり、`ChildSpec` にはポリシーのみが含まれます：`name`、`restart`、`shutdown_timeout_ms`、`max_restarts`、`restart_window_secs`、`priority`。

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 60 秒あたり最大 5 回再起動
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

スーパーバイザは nursery のセマンティクスを再起動ポリシーで拡張します — [`stdlib/runtime`](/ja/docs/stdlib/runtime) を参照してください。

## ハンドラ {#handlers}

子タスクの障害を処理するには `recover |error| { ... }` を使用します。本体とリカバリ式は同じ型を返さなければなりません。送出された `NurseryError` はそのバリアントとペイロードを保持します。nursery にリカバリハンドラがない場合、周囲の関数が障害を受け取ります。

早期リターンは、ローカル値を解放する前に子タスクの完了を待ちます。`on_cancel` を介した外部キャンセルにはスケジューラのサポートが必要です。

## 落とし穴 {#pitfalls}

### nursery が管理するリソースに外側からアクセスしない {#don-t-reach-outside-the-nursery-for-resources-it-manages}

nursery はタスクを途中でキャンセルすることがあるため、「外側」に手を伸ばすと構築途中の不完全な状態が漏れる可能性があります：

```verum
// 誤り: キャンセル時に `result` に不整合な部分状態が含まれる可能性がある
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// （構文的に拒否される: `result` が Mutex なしで可変共有されている）

// 正解: result のスコープを nursery 本体に限定し、`.await` の後にのみロックする
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### 再起動には `Supervisor` を使用する {#use-a-supervisor-for-restart}

`nursery` タスクは失敗時に再起動されません。「ワーカーがクラッシュしたら新しいものを起動する」必要がある長時間稼働サービスには、`SupervisorHandle` を使用してください。

### `nursery` なしの `spawn` も依然として合法 {#a-spawn-without-a-nursery-is-still-legal}

囲む nursery がない素の `spawn` は、呼び出し元が await する必要がある `JoinHandle` を返します。これはアドホックな 2 タスクの合流（`let h = spawn work(); ...; h.await;`）には適切ですが、タスクが呼び出し元より長く生存しないことを保証することはできなくなります。

### nursery のネスト {#nesting-nurseries}

内側の nursery は自身の子タスクを合流させます。子タスクが独自の nursery を作成した場合、外側のスコープはその子タスクを単一のタスクとして待機します。

## 関連項目 {#see-also}

- **[async → nursery](/ja/docs/stdlib/async)** — 完全な API。
- **[runtime → supervision](/ja/docs/stdlib/runtime)** — `Supervisor`。
- **[language/async-concurrency](/ja/docs/language/async-concurrency)** —
  文法および規範リファレンス。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — nursery の上に構築するリトライ、サーキットブレーカ、バルクヘッド。
- **[チャネル](/ja/docs/cookbook/channels)** — nursery 内のタスク間通信向け。
- **[非同期パイプラインチュートリアル](/ja/docs/tutorials/async-pipeline)** —
  本番環境を想定した例。
