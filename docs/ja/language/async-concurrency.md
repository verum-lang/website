---
sidebar_position: 15
title: 非同期と並行性
description: "Verum ドキュメント: 非同期と並行性。"
locale: "ja"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/ja/docs/language/async-concurrency"
---

# 非同期と並行性 {#async-and-concurrency}

Verum は `async` / `.await` 構文、明示的な Future、スポーンされたタスク、および構造化並行性を提供します。これらを正しく組み合わせるには、すでに実行済みの操作と、まだポーリングを必要とする値とを明確に区別する必要があります。

## `async` 関数 {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

`async fn` を呼び出すと、その本体が即座に（eager に）実行され、宣言された結果が返されます。これがインタプリタおよびネイティブローワリングにおける言語の呼び出しモデルです。`async` マーカーは戻り値を Future でラップせず、直接呼び出しに `.await` を付けても、すでに実行された処理を遅延させることにはなりません。

`async { … }` ブロックも同じ先行評価（eager）ルールに従います。即座に実行され、本体の結果の型を持ちます。囲んでいる関数を非同期コンテキストにすることなく、ブロック内で `.await` を使用できます。ブロックから返される参照には通常の借用およびライフタイム制約がそのまま適用され、`async` がローカル値のライフタイムを延長することはありません。処理を別タスクに属させる必要がある場合は `spawn { … }` を使用してください。

明示的な Future とスポーンされたタスクには、それぞれ独立した完了メカニズムがあります。それらのスケジューリング、キャンセル、およびティア間の制限事項については後述します。先行評価の呼び出し則は、それらのメカニズムが完結していることを保証するものではありません。

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // 先行評価の呼び出しは Int を直接供給する。
    print(takes_int(answer()));
}
```

これは、タイムアウト、キャンセル境界、またはパニックハンドラに処理を渡す際に重要になります。引数は受け取り側の関数が実行される前に評価されるためです。すでに計算済みの `Result` を受け取るラッパーは、それを生成した処理を中断したり捕捉したりできません。境界で操作そのものを囲む必要がある場合は、API の遅延操作形式（クロージャまたは明示的な Future）を使用してください。呼び出しを遅延させることはタイムアウトの最初の要件にすぎず、ブロッキングを行うクロージャは戻るまでスレッドを占有し続けます。操作側とタイムアウト API の双方が、協調的ポーリングまたはその他の明示的な割り込みメカニズムをサポートしている必要があります。

## `.await` {#await}

3 つの異なるケースがあります。

| `.await` される式 | 完了を駆動するもの |
|---|---|
| `Future` を実装する明示的な値 | その `poll` メソッドが `Poll.Pending` または `Poll.Ready(value)` を返し、`.await` は宣言された `Output` を生成する。 |
| `spawn` キーワードから推論されたハンドル | スポーンされたタスクの完了。本体の結果を生成する。 |
| 直接の `async fn` 呼び出し | 先行計算された結果。呼び出し自体は Future を生成しない。 |

明示的なプロトコルは `core.async.future` で宣言されています。その `Output` は関連型であるため、Future はスカラー、レコード、あるいは `Result<T, E>` を返すことができます。`Poll.Ready(Result.Err(error))` は Future がエラーで完了したことを意味し、`Poll.Pending` とは区別されます。

ジェネリックまたは別名化された型エイリアスを介して `Output` が展開されるアーカイブ済みの所有型 Future（たとえば `IoResult<Int>` を生成する `WriteFuture<TcpStream>`）は、`.await` 時点で所有出力レイアウトを直接解決します。一方、中断や返却の境界をまたいで借用参照を保持する Future は借用検査（`E312`）によって拒否されます。

**既知の制限事項:** 検証済みの所有ラッパー以外の任意のネストされたジェネリック Future 出力やカスタム関連型の組み合わせについては、アプリケーションで使用する実行モードでの検証が必要です。

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` はタスクハンドルを生成します。操作自体を子タスク内部で実行する必要がある場合はブロックを使用します。

```verum
let handle = spawn { fetch(url).await };
```

ハンドルの完了と明示的な `Future.poll` は、直接の `async fn` 呼び出しの先行評価ローワリングとは異なるメカニズムです。

ライブラリ `core.async.task.JoinHandle<T>` は `Future.Output` として `Result<T, JoinError>` を宣言しています。キーワードのタスク表現とこのライブラリレコードは、単一のチェック済み完了パスを共有していません。推論されたキーワードハンドルは `T` を直接返すことがあります。ライブラリの型注釈を付けても、キャンセルサポートが確立されたり JoinError レイヤーが挿入されたりするわけではありません。特に `T` 自体が `Result` である場合の区別については、[タスク結果の境界](/ja/docs/cookbook/async-basics#task-results-and-join-errors) を参照してください。

**既知の制限事項:** 同じハンドルを 2 回 `.await` することは現在許可されています。単一コンシューマ（single-consumer）のハンドル規律の強制をチェッカに依存しないでください。タスク結果を収集する際は、ハンドルを値渡しで消費してください。

### コンテキストの転送 {#context-forwarding}

デフォルトでは、スポーンされたタスクは**親のコンテキストスタックを継承**します。タスクは、親が `spawn` を呼び出した時点で保持していたのと同じ `Database`、`Logger`、`Http` などのコンテキストを参照できます。

明示的な転送では、子タスクへ引き継ぐコンテキストを列挙し、残りは破棄します。

```verum
spawn using [Database, Logger] async { ... }
// ─ 子タスクは Database と Logger のみを参照でき、Http や Clock などは参照できない
```

これは安全性機能（タスク境界を越えたケイパビリティ漏洩の防止）であると同時に、監査ツール（各 `spawn` が子の利用可能なリソースを明示的に列挙する）でもあります。

## `select` {#select}

`select` は、明示的な `Future` 値または `spawn` キーワードによって生成されたハンドルをポーリングします。準備完了（ready）となったアームは、その結果をアーム本体に渡します。保留中（pending）のアームがあっても、他のアームのポーリングは妨げられません。

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

この例は `7` を出力します。2 番目のアームが準備完了になった時点で、1 番目のアームはまだ保留中だからです。各オペランドには `.await` を使用する必要があります。直接の先行評価 `async fn` の結果は、戻り値自体が `Future` を実装していない限り参加できません。

ガードは選択の開始時にソース順で一度だけ評価されます。偽のガードはそのアームの Future の構築を防ぎます。完了した結果がそのパターンにマッチしない場合、そのアームはこの選択において恒久的に無効化され、再びポーリングされることはありません。有効なアームのいずれもマッチする準備完了結果を生成しなかった場合、1 回のスイープ後に `else` アームが実行されます。`else` がなく、すべての適格なアームが尽きた場合はエラーが発生します。

`biased` を指定すると、各スイープは常に最初のアームから開始されます。指定しない場合、選択はランダムな開始アームを選び、巡回的にアームを訪問します。ランダム順序は決定的な公平性やレイテンシ上限を保証しません。

名前付き Future およびフィールドや参照を通じて到達される Future は借用されます。`poll` による変更（レシーバの置き換えを含む）は所有者からも可視のまま残ります。一時的な Future は選択に所有されます。それらのクリーンアップは選択された本体の前に実行され、破棄された準備完了結果は宣言された出力型を使ってクリーンアップされます。未サポートの所有権メタデータは拒否され、再帰的な所有宣言グラフはこのクリーンアップパスではサポートされていません。

**実行上の制限:** ドライバは保留中のスイープ間で協調的にイールド（yield）しますが、準備完了通知によるパーク（待機）は行いません。ブロッキングを行う `poll` メソッドはドライバをブロックし、恒久的に保留中の選択はポーリングを継続し続けます。汎用でスケーラブルな非同期実行には、完全な非同期ステートマシンへのローワリングとリアクタ統合が必要です。

## `nursery` — 構造化並行性 {#nursery-structured-concurrency}

ナーサリ（`nursery`）は、その本体内でスポーンされたタスクのスコープを限定します。インタプリタでは、本体のローカル値を解放する前に、すべての脱出経路で子タスクの完了を待機します。これには早期 `return`、ループ脱出、および例外が含まれます。子タスク内部での通常の `spawn` も同じスコープに属します。ネストされたナーサリは自身の子タスクを追跡し、より早いデッドラインを継承します。

`recover` パラメータの型は `core.async.nursery.NurseryError` です。次の例は `37` を返します。子タスクがメッセージを供給し、親がそれを検査します。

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

### オプション {#options}

| オプション | 受け付けるソース型または値 | インタプリタの動作 |
|---|---|---|
| `timeout` | `Duration` または整数ミリ秒 | 整数はミリ秒単位の単調デッドラインを設定します。期限切れになると協調的中断ポイントで保留中の子タスクに割り込み、子タスクの終了後に `NurseryError.Timeout` を報告します。 |
| `max_tasks` | `Int` | 設定された上限を記録します。インタプリタのスケジューラはそれより多くのタスクを開始する場合があります。 |
| `on_error` | `cancel_all`、`wait_all`、`fail_fast` | ポリシーを記録します。本体の終了時、インタプリタは失敗後の残りの兄弟タスクを含めて子タスクを待機します。デフォルトは `cancel_all` です。 |

### 完了とリカバリ {#completion-and-recovery}

成功したナーサリは本体の値を返します。子タスクが失敗すると、親は `NurseryError` を受け取ります。`recover` ブロックは本体と同じ型の代替値を返すことができます。`recover` ブロックのないナーサリは失敗を伝播させます。子タスクから脱出した `throw 37` は、メッセージ `unhandled exception: 37` を持つ `NurseryError.Panic` として現れます。

タイムアウトは、スケジューラが期限切れを観測した時点で保留中だった直接の子タスク数と、正常終了していた子タスク数を記録します。スレッドをブロックするタスクや割り込みを捕捉するタスクは、待機時間を延長させる可能性があります。本体からの元の例外はクリーンアップ後も保持されます。`on_cancel` 構文には、インタプリタでは利用できない外部スケジューラからのキャンセルサポートが必要です。

## ジェネレータ: `fn*` と `async fn*` {#generators-fn-and-async-fn}

Verum は非同期とは直交する第一級の言語機能としてジェネレータを備えています。**同期ジェネレータ** `fn*` はイテレータを生成し、**非同期ジェネレータ** `async fn*` は非同期イテレータを生成します。

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### 消費方法 {#consumption}

```verum
// 同期ジェネレータ → 通常の for ループ:
for i in range(10) { print(i); }

// 非同期ジェネレータ → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### 文法 {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` は `fn*` または `async fn*` の本体内部でのみ有効です。
- ジェネレータは `return expr` を使用できません（停止するための引数なし `return` のみ使用可能）。
- すべての `yield` 式は互換性のある型を生成する必要があります。

### ジェネレータ vs. `cofix` {#generators-vs-cofix}

ジェネレータは*命令型*のプロデューサ形式であり、`cofix` は*観測的（observational）*なプロデューサ形式です。どちらを選ぶべきかについては [コパターン](/ja/docs/language/copatterns) を参照してください。

## キャンセル {#cancellation}

キャンセルは協調的です。タスクにキャンセル済みマークが付けられ、次の `.await`（またはキャンセルチェックポイント）でそのフラグが観測されて伝播します。構造化並行性の契約にはクリーンアップおよび `on_cancel` ハンドラが含まれます。ネイティブのリソースクリーンアップには [Mutex / RwLock](#mutex-rwlock) で説明する制限があり、キャンセル構文だけではガードが解放されたことは保証されません。

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`、`join3`、`join4`、`join5`、および `join_all` はすべての Future を待機し、`try_join`、`try_join3`、および `try_join_all` は最初の `Err` で即座に失敗します（fail fast）。

## チャネル {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

チャネルを構築するコンストラクタごとの種別は次のとおりです。
- `bounded<T>(n)` / `channel<T>()` — MPSC（複数プロデューサ・単一コンシューマ）。ペアは `(Sender<T>, Receiver<T>)` であり、`Sender` はクローン可能ですが、`Receiver` は意図的にクローン不可となっています。
- `broadcast_channel<T>(n)` — 複数プロデューサ・複数コンシューマ（すべてのレシーバがすべてのメッセージを受信します）。ペアは `(BroadcastSender<T>, BroadcastReceiver<T>)` で、`tx.subscribe()` により追加のレシーバを取得できます。
- `oneshot<T>()` — 単一送信・単一受信。`(OneshotSender<T>, OneshotReceiver<T>)`。公開、送信側ドロップ、受信側ポーリング、受信側ドロップが単一の状態ロックの下で同期されるため、偽の `RecvError` を生じずに送信値が最大 1 回だけ消費され、どちらのエンドポイントをドロップしても保留中のウェイカーや未消費の値が即座に解放され、すべてのウェイカーコールバックおよびドロップはミューテックスガードの外側で実行されます。

`Channel<T>` 自体は基盤となる素朴な有界リングバッファです。送信側・受信側のペアではなく単一オブジェクトとして扱いたい場合は `Channel.new(capacity)` で構築してください。

`T: Send` であるとき、チャネルは `Send` 安全です。

## Send / Sync {#send-sync}

- `Send` — この型の値はスレッド間で移動（ムーブ）できます。
- `Sync` — `&T` をスレッド間で共有できます（`&T: Send` と等価）。

どちらも自動導出されます。明示的にオプトアウトするには `!Send` / `!Sync` を使用します。

## アトミック型 {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` は、明示的なメモリオーダリング（`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`）を備えた標準のアトミック型を公開しています。

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` は**同期的でブロッキング**な操作です。`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>` を返し、呼び出しの後に `.await` を書いても非同期にはなりません。競合するロックを待機している間、協調的エグゼキュータスレッドをブロックしないよう注意してください。

ガードは `Deref` を通じて保護された値へのアクセスを提供します。アクセスとリソースライフタイムは別個の契約であり、ガード経由の読み取りが成功したとしても、それをドロップした際にミューテックスがアンロックされることの実証にはなりません。

**既知の制限事項:** ガードのライフタイムは両バックエンドで不完全です。インタプリタでは、ガードがスコープ内に残っているにもかかわらずミューテックスがアンロックされたと報告される場合があります。ネイティブのクリーンアップでは、スコープ脱出後にロックが保持されたままになる場合があります。解放時だけでなくガード使用中の所有権も検証してください。一般的なネイティブ RAII とキャンセル時のクリーンアップは確立されていません。[参照とリソースライフタイム](/ja/docs/language/references#resource-lifetime) を参照してください。

## ワークスティーリングエグゼキュータ {#work-stealing-executor}

ランタイムにはワークスティーリングスケジューラとプラットフォーム I/O ドライバが含まれています。これらのコンポーネントは、先行評価の関数本体を中断可能にするわけではありません。ある操作が協調的ポーリングに参加するには、API が実際に Future を返し、その Future を通じて準備完了（readiness）を報告する必要があります。

インタプリタとネイティブバックエンドは、選択した API に対してそれぞれ個別の検証が必要です。[実行モード](/ja/docs/architecture/runtime-tiers#axis-1-execution-mode) を参照してください。

## ランタイム設定 {#runtime-configurations}

スケジューラの設定には `[runtime]` セクションを使用します。

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # ワーカー数の自動決定
```

実行モードは `[codegen].tier` または CLI フラグで別途選択します。提案されているランタイムプロファイルについては [ランタイムプロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles) で説明されています。`[runtime] kind = "full"` はサポートされたプロファイルセレクタではありません。

## 実践パターン {#worked-patterns}

### 有界並行性によるファンアウト / ファンイン {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

詳細は **[クックブック → nursery](/ja/docs/cookbook/nursery)** を参照してください。

### バックプレッシャ付きプロデューサ / コンシューマ {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // 満杯なら中断する
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

パイプライン全体については **[非同期パイプラインチュートリアル](/ja/docs/tutorials/async-pipeline)** を参照してください。

### タイムアウト付きレース {#racing-with-timeout}

タイムアウトは遅延操作を囲む形で開始してください。`fetch(url)` が先行評価の `async fn` である場合、`fetch(url)` をタイムアウトヘルパへ渡すと、そのヘルパが開始する前にフェッチが評価されてしまいます。クロージャや明示的な Future を渡すことが有効なのは、そのヘルパの API がそれを受け取って駆動する場合に限られます。イールドせずにブロックするクロージャは、単にコールバックとして渡しただけでは割り込み可能になりません。

複数ステップの操作では、デッドラインが操作全体を対象とするのか、それとも各試行を対象とするのかを決定してください。たとえば、1 バイト受信するたびにタイムアウトをリセットすると、遅いピアによって総リクエスト時間が無期限に延長される恐れがあります。

合成の語彙については [クックブック → resilience](/ja/docs/cookbook/resilience) を参照し、各 API の評価契約を確認してください。

## 関連項目 {#see-also}

- **[標準ライブラリ → async](/ja/docs/stdlib/async)** — Future、エグゼキュータ、タイマ。
- **[標準ライブラリ → sync](/ja/docs/stdlib/sync)** — アトミック型、ロック、バリア。
- **[コンテキストシステム](/ja/docs/language/context-system)** — 伝播。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — 動作の仕組み。
- **[アーキテクチャ → 実行環境 (θ+)](/ja/docs/architecture/execution-environment)**
  — タスクごとのコンテキスト構造。
- **[クックブック → 非同期の基礎](/ja/docs/cookbook/async-basics)**
- **[クックブック → チャネル](/ja/docs/cookbook/channels)**
- **[クックブック → ジェネレータ](/ja/docs/cookbook/generators)**
- **[クックブック → nursery](/ja/docs/cookbook/nursery)**
- **[クックブック → スケジューラ](/ja/docs/cookbook/scheduler)**
- **[非同期パイプラインチュートリアル](/ja/docs/tutorials/async-pipeline)**
