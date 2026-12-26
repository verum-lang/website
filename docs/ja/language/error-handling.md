---
sidebar_position: 16
title: エラー処理
description: "Verum ドキュメント: エラー処理。"
locale: "ja"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/ja/docs/language/error-handling"
---

# エラー処理 {#error-handling}

Verum には、エラーに対する 5 段階の防御機構があります。

1. **型による防止** — 篩型により、特定のエラークラスそのものを表現不能にします。
2. **静的検証** — SMT が実行前に義務を証明します。
3. **明示的な処理** — `Result<T, E>` と `Maybe<T>` は通常の値です。
4. **フォールトトレランス** — スーパービジョン、再起動、サーキットブレーカー。
5. **パニック封じ込め** — 最終手段としての `panic` を分離・封じ込めします。

## `Result<T, E>` {#result}

標準のエラー型は次のとおりです。

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### `?` による伝播 {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // Err の場合は早期リターン
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` は `Result.Ok` または `Maybe.Some` をアンラップします。同じ呼び出し可能オブジェクト内の `try` ブロックの外側では、失敗すると最も内側の囲む関数またはクロージャから早期リターンします。その戻り値型によって `FromResidual` 変換が選択されます。レコードフィールド、関数引数、または型注釈付きローカル変数が式に対する期待型を提供することはありますが、このリターン境界自体は変わりません。

`F: fn(Int) -> Result<Int, E>` のようなコールバック境界は、選択された呼び出しからクロージャのエラー型 `E` を供給します。ネストしたクロージャ（コールバック）では、`?` は自身の結果型を通じて伝播します。

名前付きジェネリック関数もリカバリ操作を供給できます。`value: Result<T, ParseError>` が与えられたとき、`recover<X>(ParseError) -> Result<X, FrameError>` を `value.or_else(recover)` に渡すと、`X = T` が選択されて `Result<T, FrameError>` が生成されます。名前付き関数の各型パラメータは、その呼び出しによって決定されなければなりません。

被演算子と戻り値型が異なるエラー型を使用している場合、`Result<_, F>` は `E: From<F>` の境界のもとで `E.from(error)` を通じて `Result<_, E>` に伝播します。`Maybe.None` を `Result` へ伝播するには `E: Default` が必要であり、`Result.Err(E.default())` を返します。逆に、`Result.Err` を `Maybe` へ伝播すると `Maybe.None` を返し、エラーを破棄します。値が存在しない場合に特定のエラーが必要であれば、`?` の前に `ok_or` または `ok_or_else` を使用してください。

`Try` と `FromResidual` の契約については、[標準ライブラリの変換表](/ja/docs/stdlib/base#controlflow-and-try)を参照してください。

### 結果の収集と分割 {#collecting-and-partitioning-results}

`collect_results` は成功値を順番に返し、エラーを見つけた時点で即座に停止します。`partition_results` は入力全体を消費し、2 つの出力リストそれぞれの中で元の順序を保持します。

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

独自の遅延ソースでは `core.base.iterator.ConsumingIterator` を実装します。その `Item` を `Result<T, E>` として宣言してください。`into_next(self) -> Maybe<(Self.Item, Self)>` を呼び出すごとに現在のカーソルが消費されます。要素がある場合は `Maybe.Some((item, next_cursor))` を、終端では `Maybe.None` を返します。これにより、コレクタは残りのカーソルを進めたり破棄したりしながら各要素を保持できます。返される参照の参照先は、消費されたカーソルより長生きでなければなりません。オプションの `remaining_lower_bound` メソッドは容量のヒントを提供し、デフォルトはゼロです。

## `throws` {#throws}

一部の関数は型付きのエラー境界を宣言します。

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // ParseError を送出する可能性がある
    resolve(text_addr)?                    // DnsError を送出する可能性がある
}
```

- `throws(E)` は送出されうる意図したエラー型を宣言します。`throws` 宣言が欠落しているか互換性のない状態で `try/recover` の外側で `throw` すると、現在は警告が出力されます。この注釈は、すべての失敗が処理されることを保証するものではありません。
- `throw ErrorValue` はエラー値を構築して伝播します。
- 複数のエラー型は `throws(A | B | C)` と記述します — コンパイラが直和型を合成します。

## `try` / `recover` / `finally` {#try-recover-finally}

構造化されたエラー処理は次のとおりです。

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — 送出しうるブロック。
- `recover` — エラーに対するパターンマッチ。
- `finally` — 常に実行されます（成功、失敗、早期リターンのいずれでも）。

クロージャ形式の記述方法もあります。

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

各リカバリハンドラは自身のパターン束縛を所有します。それらは当該ハンドラのガードと本体でのみ利用でき、兄弟ハンドラや `recover` の後では利用できません。周囲の式の型が推論されるか注釈されるかにかかわらず、ガードの型は `Bool` でなければなりません。ハンドラは外側の束縛をシャドウできますが、ハンドラを抜けた後に外側の束縛を置き換えることはありません。

例外がスコープを抜ける際、囲むハンドラがその例外を受け取る前に、クリーンアップによって生存中の所有者が解放されます。通常のスコープ終了時に同期的な `Drop.drop` デストラクタが明示的な `throw` を送出した場合（スカラー値であれ、`Heap<T>` のドロップやタプル兄弟要素のドロップを含む一度だけ所有されるレコードであれ）、送出された値はソースおよびワイヤ VBC イメージの両方で `try ... recover` をまたいで保持され、`panic(...)` が生じるランタイム `PanicInfo` パケットとは区別されます。`throw` に渡された名前付き所有ローカル変数と `recover` が捕捉する所有束縛は、それぞれちょうど 1 回だけ正しくドロップされます。すでに先行する例外の巻き戻し中に `Drop` メソッドが例外を送出した場合、ランタイムは二次的な失敗を標準エラーに出力してクリーンアップを継続し、元の例外を `recover` に渡します。

### ネストした呼び出し可能オブジェクトとリカバリ {#nested-callables-and-recovery}

`try` ブロック内では、`?` は同じ呼び出し可能オブジェクト内のリカバリハンドラに失敗をルーティングします。ネストした関数やクロージャは独自のリカバリスコープを持ちます。外側の `try` の内部でクロージャを宣言しても、そのクロージャ自身の `?` を外側の `recover` が処理することはありません。ローカルの `try` がなければ、`Result` を返すクロージャは呼び出し元にエラーを返します。これは、囲む `try` が完了した後にそのクロージャが呼び出された場合も同様です。

クロージャ内部の `try` は失敗をローカルで処理します。囲む側の呼び出し可能オブジェクトは、後続の式のために自身のハンドラを保持します。呼び出し元が自身の `try` 内でクロージャの返した `Result` に `?` を適用した場合、その個別の伝播には呼び出し元のリカバリハンドラが使われます。

## 篩型によるエラーの防止 {#preventing-errors-with-refinements}

篩型を使うと、エラーのカテゴリ全体を到達不能にできます。

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

`b` はゼロになり得ないため `Err(DivByZero)` のケースは存在せず、ゼロになり得る `b` で `divide` を呼び出すと型エラーになります。

## スーパービジョン {#supervision}

長時間稼働する並行システムでは、`SupervisorHandle`（`core.runtime.supervisor` の `Supervisor` プロトコルを実装）が `SupervisionStrategy` に従って失敗した子タスクを監視および再起動します。

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` は、スーパーバイザが再起動ごとに新しい Future を構築できるように Future ファクトリ（`fn() -> F`）を受け取り、そこに `SupervisorRestartStrategy`（`Permanent`、`Transient`、または `Temporary`）で設定された `ChildSpec` を組み合わせて渡します。スーパーバイザおよび監視下のすべての子タスクをクリーンに停止するには `sup.shutdown().await` を呼び出します。

スーパービジョン戦略（`SupervisionStrategy`）：
- `OneForOne` — 失敗した子タスクのみを再起動し、兄弟タスクはそのまま実行を続けます。
- `OneForAll` — 失敗した子タスクとすべての兄弟タスクを再起動します。
- `RestForOne` — 失敗した子タスクと、それより後に開始されたすべての子タスクを再起動します。

## サーキットブレーカー {#circuit-breakers}

不安定な下流の依存関係に対して使います。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// ブレーカーはクロージャを直接ラップしない — 呼び出し前に実行可否を確認する。
// 呼び出しが許可されるかを答え、呼び出し結果の報告を受け取る。
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` も上記の値と同じ設定になります。`failure_threshold` 回連続して失敗するとブレーカーが開き、`reset_timeout_ms` が経過するまで `is_call_allowed` は `false` を返します。その後、再び閉じる前に `half_open_max_calls` 回のプローブを許可します。

判定と報告を分離しているのは意図的な設計です。ブレーカーは Future を一切所有しないため、非同期呼び出し、ブロッキング呼び出し、または手動でカウントするバッチのいずれに対しても同じように機能します。

## リトライ {#retries}

ポリシーを可変参照で渡し、試行ごとに 1 つの Future を生成する関数を指定します。Future はその試行の値またはエラーを返します。

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` と `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` は `cond` が偽の場合にパニックします（または `@cfg(release)` + `@verify(static)` 証明付きのリリースビルドでは削除されます）。
- `panic(msg)` は現在のタスクを巻き戻します。スーパーバイザ配下のコンテキストでは、どのように応答するかをスーパーバイザが決定します。スーパーバイザの外では、`panic` はプロセスをアボートします。

`unreachable()` と `todo()` は、慣例的な意味論を持つパニックです。

## 制御フローにパニックを使わない {#don-t-use-panic-for-control-flow}

パニックは「決して起こってはならないこと」のためのものです。「成功しないかもしれないこと」には `Result` / `Maybe` を使用してください。

## エラーと `Drop` {#errors-and-drop}

API 設計では `Drop.drop` を失敗しないクリーンアップとして扱ってください。通常の同期的ドロップ中に送出された明示的な `throw` は囲む `recover` ハンドラへ伝播します（巻き戻し中の二次的なデストラクタ失敗は元の例外を優先したまま標準エラーに報告されます）が、正当に失敗しうるクリーンアップには `Result` を返す `close()` メソッドを公開し、呼び出し側が明示的にエラーを処理できるようにしてください。

## 実践例 — 5 つの層の合成 {#worked-example-composing-the-five-layers}

不安定なリモートサービスに対する耐障害性の高いクライアントは、すべての層を正しい順序で組み合わせます。

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // リトライは `retry` オブジェクトのメソッドではなく、設定を受け取る自由関数である:
        // `core.async.spawn_with` の `execute_with_retry_config(f, config)`。
        // `max_retries` 後に返るため、使い果たした状態そのものが `Err` となる —
        // `retry.exhausted()` のような述語はなく、リトライ自体は内部で行われる。
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

各層の役割は次のとおりです。

1. **防止（Prevent）** — `events: NonEmpty<Event>` により、呼び出し境界で空バッチのエッジケースを排除します。
2. **検証（Verify）** — リトライ予算が `RetryConfig` に保持されるため、コンパイラはリトライ予算を使い果たした後にのみその分岐が到達可能であることを認識します。
3. **処理（Handle）** — `Result` を明示的に通し、サーキットオープン信号を見落とす可能性のある `?` のショートカットを使いません。
4. **許容（Tolerate）** — `CircuitBreaker` と `RetryConfig` が合成されます。この関数の上位にあるスーパーバイザが、パニック時に再起動を行います。
5. **封じ込め（Contain）** — どこにも `panic` はありません。呼び出し元は常に型付きの `Error` を受け取ります。

この関数を取り巻くスーパービジョンツリーの配線については、**[クックブック → 耐障害性](/ja/docs/cookbook/resilience)** を参照してください。

## 関連項目 {#see-also}

- **[関数](/ja/docs/language/functions)** — `throws`、`ensures`、`requires`。
- **[標準ライブラリ → base](/ja/docs/stdlib/base)** — `Result`、`Maybe`、エラー型。
- **[検証 → 契約](/ja/docs/verification/contracts)** — 契約がどのようにエラーをコンパイル時義務へと変えるか。
- **[クックブック → 耐障害性](/ja/docs/cookbook/resilience)** — 完全なパイプラインにおけるリトライ + サーキットブレーカー + スーパービジョン。
- **[非同期と並行処理](/ja/docs/language/async-concurrency)** — 構造化並行性とキャンセルがエラーフローとどう相互作用するか。
