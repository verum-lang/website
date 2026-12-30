---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Weft サービスの準備状態をポーリングし、アフィン Permit でリクエストをディスパッチし、借用を伴うミドルウェアレイヤーを合成し、リクエスト単位のタイムアウトを適用します。"
status: partial
status_detail: "core-tests/net/weft/service はインタプリタ下で通過し、ServiceBuilder、Identity、Layer.wrap、および TimeoutLayer の構築をカバーしています。汎用 ServiceBuilder.layer の関連型ディスパッチおよびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/ja/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` は Weft の合成可能なリクエスト処理プロトコル（`Service<Req, Resp>` および `Layer<Inner>`）、アフィン準備完了トークン（`Permit`）、および流暢なミドルウェア合成器（`ServiceBuilder<S>`）を定義します。`core.net.weft.timeout` は `Layer` の上にリクエスト単位のデッドライン強制（`TimeoutLayer`）を構築します。

## クイックスタート {#quick-start}

`Identity`、リクエスト単位の `TimeoutLayer`、および `ServiceBuilder` を構築します：

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` とアフィン `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` はバックプレッシャーポーリング（`poll_ready`）をリクエスト実行（`call`）から分離します：

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

アプリケーションコードでは、`poll_ready` と `call` を手動で呼び出す代わりに、`ready(&mut service).await?` を介してアフィンな `Permit<S, Req, Resp>` を取得すべきです。アフィン型規則により、各準備完了許可が高々 1 回の `permit.dispatch(req).await` のみを認可することが静的に保証されます。

| `poll_ready` の結果 | `ready(&mut svc)` の振る舞い |
| --- | --- |
| `Poll.Pending` | 登録された Waker が通知するまでサスペンドし、再度ポーリングします |
| `Poll.Ready(Result.Ok(()))` | 1 回の `dispatch` を認可する `Result.Ok(permit)` として解決されます |
| `Poll.Ready(Result.Err(error))` | `Result.Err(error)` で完了します |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit` と `PollReadyFuture` は `affine` です。`dispatch` で `permit` を消費すると `&mut S` 借用が解放されるため、その後すぐに新しいパーミットを要求できます。
- すでに `Poll.Ready` を返した後の `PollReadyFuture` をポーリングするとパニックします。

## `Layer<Inner>`、`ServiceBuilder<S>`、および `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

主な合成規則：

- **`ServiceBuilder.layer` は `&L` を借用します**: `layer` を値ムーブするのではなく `&layer` を渡してください。カスタム `Layer` が `&self` を借用するラッパーを返す場合、呼び出し側は構築されたサービスの生存期間中そのレイヤーを生かしておく必要があります。標準レイヤーは所有権を持つ `'static` ラッパーを生成します。ステートフルなレイヤー（`RateLimitLayer`、`ConcurrencyLimitLayer`、`SpiffeAuthLayer`、および `core.net.proxy` の `CircuitBreakerLayer` と `RetryLayer`）は内部の `Shared<...>` ハンドルをクローンし（`RetryLayer` は設定されている場合にオプションのリトライバジェットもクローンします）、一方 `TimeoutLayer` はその `Duration` をコピーして `wrap` 内で `inner` を `Shared.new(inner)` にラップします。
- **内側から外側へのラッピング**: `.layer(&a).layer(&b)` は最初に `inner` を `a` でラップし、その結果を `b` でラップするため、受信リクエストに対しては `b` が最初に実行され、`a` は最も内側のハンドラに近い側で実行されます。
- **`Identity.new()`**: 内部のサービスを変更せずにそのまま通過させます。条件付きミドルウェアスタックに有用です。

### 借用を伴うレイヤーの例 {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## 実践サーバ例: `TimeoutLayer` を用いたミドルウェア合成 {#worked-server-example-composing-middleware-with-timeoutlayer}

この例では、`Router` を `RateLimitLayer`、`TimeoutLayer`、および `LoadShedLayer` でラップし、`WeftApp` でバインドします：

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // 受信順: load_shed -> timeout -> rate_limit -> router
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## リクエスト単位のデッドライン（`core.net.weft.timeout`） {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`、`TimeoutLayer.secs(seconds)`、および `TimeoutLayer.new(duration)` は、任意の `Handler` を `TimeoutHandler<H>`（内部ハンドラを `Shared<H>` に格納）でラップします。

- 各リクエストには新しいデッドラインが割り当てられ、非正の期間を指定するとディスパッチ前に即座に `WeftError.Timeout` が返されます。正の期間は必要に応じて次の整数ミリ秒に切り上げられます。
- `WeftError`（`WeftError.BadRequest` など）を返すハンドラは、`IntoResponse.into_route_result` を通じてそのエラーを保持します。カスタムエラーはその `IntoResponse` 実装を介してレンダリングされます（たとえば HTTP 422 を保持）。期限切れのデッドラインは `WeftError.Timeout`（HTTP 504）を返します。
- インタプリタ下では、タイムアウトレイヤーはリクエストタスクとその子タスクの終了を待機します。サスペンドポイントは割り込みを観測しますが、イールドしないブロッキングコードは待機を延長させる可能性があります。ジェネリックなタイムアウトタスクのネイティブローワリングは現在利用できません。

## 関連項目 {#see-also}

- [Handler & FromRequest エクストラクタ](./handler)
- [Router](./router)
- [バックプレッシャーと負荷制限](./backpressure)
- [エラーモデル](./error)
