---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Weft サービスの準備完了状態をポーリングし、パーミットを用いてリクエストをディスパッチし、借用を伴うレイヤーを合成します。"
locale: "ja"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/ja/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` は `Req` 型のリクエストを処理し、`Result<Resp, Self.Error>` を返します。実装型は `poll_ready` と `call` を提供します。アプリケーションコードでは、`ready` と `Permit.dispatch` を使用して各呼び出し前にキャパシティを待機できます。

## 準備完了の待機とディスパッチ {#wait-for-readiness-and-dispatch}

| `poll_ready` の結果 | `ready` の動作 |
| --- | --- |
| `Poll.Pending` | Waker を待機し、サービスを再度ポーリングします。 |
| `Poll.Ready(Result.Ok(()))` | 1リクエスト分のパーミットを返します。 |
| `Poll.Ready(Result.Err(error))` | そのエラーを返し、フューチャーを完了します。 |

`Poll.Pending` を返すサービスは、次のポーリングで処理を前進できる状態になったときにウェイクアップを手配します。次の例では、最初のポーリング時に即座にリトライをスケジュールしています。キューを背後に持つサービスでは、空きができるまで Waker を保持できます。

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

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

`Permit` と `PollReadyFuture` は `affine` 型であり、`dispatch` はパーミットを消費します。同じサービスから別のパーミットを要求する前に、そのパーミットの使用を完了してください。ムーブ済みのパーミットを通じて2回目のディスパッチを行うと、コンパイラが拒否します。また、呼び出し側は個別の `await` 式をまたいで排他的アクセスを維持する必要があります。完了済みの準備完了フューチャーを再度ポーリングするとパニックします。

## レイヤーによるサービスのラップ {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` は内部値の所有権を取得します。`layer` メソッドは `self` と `L: Layer<S>` を満たす `&L` 型のレイヤー引数を受け取ります。このメソッドは `layer.wrap(inner)` を呼び出し、`ServiceBuilder<L.Wrapped>` を返します。連続して呼び出すごとに直前の結果をラップします。`build()` は最終的な値を返します。

レイヤーは自身の状態への参照を返すことができます。呼び出し側は、その結果が使用されている間、そのレイヤーを生存させておく必要があります。

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()` は、`wrap` が内部値をそのまま変更せずに返すレイヤーを提供します。

## リクエストデッドラインの設定 {#set-a-request-deadline}

`Handler` に対して `core.net.weft.timeout` の `TimeoutLayer.ms(limit)`、`TimeoutLayer.secs(seconds)`、または `TimeoutLayer.new(duration)` を使用します。レイヤーを参照で `ServiceBuilder.layer` に渡し、`build()` を呼び出して `TimeoutHandler`（内部ハンドラを `Shared<H>` でラップします）を取得します。各リクエストには新しいデッドラインが割り当てられます。0以下の予算を指定すると、ディスパッチ前に `WeftError.Timeout` が返されます。正の期間は必要に応じて次の整数ミリ秒へ切り上げられます。

ハンドラが成功レスポンスを返した場合、そのステータスとボディは保持されます。ハンドラが `WeftError.BadRequest` を返した場合は、`WeftError` の `IntoResponse.into_route_result` がフレームワークエラーを `Result.Err` のまま保持するため、そのメッセージが維持されます。カスタムエラーはその `IntoResponse` 実装を使用するため、ステータス 422 のレスポンスはそのステータスを保持します。期限切れのリクエストは `WeftError.Timeout` を返し、HTTP 504 にマップされます。

インタプリタはリクエストタスクとその子タスクの終了を待機します。中断ポイント（サスペンションポイント）により保留中のハンドラを中断できます。ブロッキングコードや、中断を捕捉するハンドラは待機時間を延長させる可能性があります。ジェネリックなリクエストタスクのネイティブローワリングは利用できません。

## 関連ドキュメント {#related-documentation}

- Weft のリクエスト処理とエクストラクタ。[ハンドラ](./handler)
- ルートマッチングとディスパッチ。[ルータ](./router)
