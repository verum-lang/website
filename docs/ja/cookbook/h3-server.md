---
title: HTTP/3 サーバー
description: UDP エンドポイントをバインドし、Weft ルーターとミドルウェアを構成し、レスポンスをストリーミングし、サーバープッシュを管理し、HTTP/3 のメトリクスをエクスポートします。
locale: "ja"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/ja/docs/cookbook/h3-server"
---

# HTTP/3 サーバー {#http-3-server}

Verum は 3 つの抽象レベルで HTTP/3 サーバーレイヤーを公開しています：

- **`core.net.h3.server.H3Server`** — 同期コールバック（`run`）または非同期 `H3Handler`（`run_with`）を受け取る直接の UDP + TLS 1.3 HTTP/3 リスナー。
- **`core.net.weft.h3.WeftH3Server`**（および **`core.net.weft.http3.Http3WeftServer`**） — HTTP/3 を Weft の `Router`、`Handler`、および `ServiceBuilder` ミドルウェアスタックと統合します。
- **`core.net.http3.server.Http3Server`** — `QuicListener` 上でヘッダ、DATA フレーム、およびトレーラーをインクリメンタルにストリーミングするためのリクエストハンドル API（`Http3RequestHandle`）。

ワイヤフレーム定数および `SETTINGS` 識別子は `core.net.h3.frame` に置かれており、`core.net.http3.error.Http3ErrorCode` は `core.net.h3.error.H3ErrorCode` の直接の再エクスポートです。

## クイックスタート {#quick-start}

RFC 9218 の `H3Priority` ヒントと `H3Response` を構築し、ヘッダフィールドをシリアライズして、`parse_response_from_fields` でラウンドトリップします：

```verum
mount core.net.h3.priority.{H3Priority};
mount core.net.h3.request.{H3Response, parse_response_from_fields};

fn main() {
    let prio = H3Priority.new(3_u8, true);
    assert_eq(prio.urgency(), 3_u8);
    assert(prio.is_incremental());

    let resp = H3Response.status(200_u16)
        .with_header("content-type", "application/json");
    let fields = resp.to_field_list();
    let parsed = parse_response_from_fields(&fields, List.new()).unwrap();
    assert_eq(parsed.status, 200_u16);
    print(f"h3-server ok: status={parsed.status}, urgency={prio.urgency()}");
}
```

## HTTP/3 サーバーの選択 {#choosing-an-http3-server}

| サーバー API | モジュール | ハンドラ形式 | ミドルウェアとルーティング | ストリーミング制御 | 最適な用途 |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | 同期 `fn(H3Request) -> H3Response`（`run`）または非同期 `Heap<dyn H3Handler>`（`run_with`） | 直接ハンドラ（ルーターなし） | 完全なリクエスト／レスポンスバッファ | 最小限の UDP + TLS 1.3 HTTP/3 エンドポイントおよびベンチマーク |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | 非同期 Weft `Router` + `Handler` | 完全な `ServiceBuilder` レイヤー（レート制限、タイムアウト、トレーシング、メトリクス、SPIFFE） | Weft レスポンス経由で委譲 | HTTP/1.1、HTTP/2、HTTP/3 間でルーター／ミドルウェアを共有する本番サービス |
| `Http3Server` | `core.net.http3.server` | `QuicListener` 上の明示的な `Http3RequestHandle` | 手動 | インクリメンタルなヘッダ、DATA チャンク、およびトレーラー | ストリーミングアップロード／ダウンロード、プロキシ、およびカスタムフレームレベルプロトコル |

## UDP エンドポイントのバインド {#bind-a-udp-endpoint}

リーフ先頭の DER 証明書チェーン（`List<List<Byte>>`）と所有権を持つ `Heap<dyn CertSigner>` を `ServerOptions.from_cert` に渡します。オプションのビルダーには `.with_alpn(alpn)`、`.with_settings(settings)`、および `.with_idle_timeout(duration)` があります。バインドすると UDP ソケットが開きます。ポート `0` を渡すと OS にエフェメラルポートの割り当てを要求します。

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## `H3Server` でリクエストを直接処理する {#serve-requests-directly-with-h3server}

I/O を await せずにリクエストへ応答できる場合は、同期コールバック `fn(H3Request) -> H3Response` を `server.run(...)` に渡します。各レスポンスは対応するリクエストストリームに返されます。`H3Response` は `H3Response.ok(body)`、`H3Response.status(code)`、`.with_header(name, value)`、および `.to_field_list()` を提供します。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

バインド後、ミュータブルな `H3Server` に対して `server.run(echo).await?` を呼び出します。並行するリクエストは独立した双方向ストリーム上で実行されます。

非同期処理を行うには、`H3Handler` を実装し、ボックス化された `Heap<dyn H3Handler>` を `server.run_with(...)` に渡します。サーバーはリクエストごとのナーサリータスク間でハンドラを共有し、返された各 `H3Response` を元のストリーム上で送信します：

```verum
mount core.net.h3.{H3Request, H3Response};
mount core.net.h3.server.{H3Handler, H3Server, H3ServerError, ServerOptions};

type HealthHandler is {};

implement H3Handler for HealthHandler {
    async fn serve(&self, request: H3Request) -> H3Response {
        let (_, _, _, path, _, _) = request.into_parts();
        if path == "/health" {
            H3Response.ok("ok\n".into_bytes())
                .with_header("content-type", "text/plain; charset=utf-8")
        } else {
            H3Response.status(404_u16)
        }
    }
}

async fn run_async_h3(options: ServerOptions) -> Result<(), H3ServerError> {
    let addr: Text = "0.0.0.0:4433";
    let mut server = H3Server.bind(&addr, options).await?;
    let handler: Heap<dyn H3Handler> = Heap.new(HealthHandler {}) as Heap<dyn H3Handler>;
    server.run_with(handler).await
}
```

## Weft を用いたルーターとミドルウェア {#router-and-middleware-with-weft}

`H3Server.run` は同期の `fn(H3Request) -> H3Response` を期待しますが、Weft の `Router` は非同期の `Handler` プロトコル（`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`）を実装しています。HTTP/3 上で Weft の `Router` とミドルウェアスタックを提供するには、`core.net.weft.h3` の `WeftH3Config` と `WeftH3Server` を使用してください。

`ServiceBuilder` と `Layer`（`core.net.weft.service`）を使って `Router` の周りにミドルウェアを構成します。標準ライブラリには以下の本番用レイヤーが同梱されています：

- **バックプレッシャー (`core.net.weft.backpressure`)**: `RateLimitLayer`、`ConcurrencyLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer`
- **適応型同時実行制御 (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **タイムアウト (`core.net.weft.timeout`)**: `TimeoutLayer`
- **可観測性 (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`、`MetricsLayer`
- **セキュリティとゲートウェイ (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`、`WasmFilterLayer`、`ZeroRttGateLayer`
- **プロキシ耐障害性 (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`、`RetryLayer`

```verum
mount core.collections.list.{List};
mount core.time.duration.{Duration};
mount core.net.http.{Response};
mount core.net.tls13.handshake.server_sm.{CertSigner};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.router.{Router};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};

type UserGetHandler is {};

implement Handler for UserGetHandler {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let id = req.path_param(&"id")
            .ok_or(WeftError.BadRequest("missing id"))?;
        Result.Ok(resp_text(f"user {id}\n"))
    }
}

async fn serve_weft_h3(
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("ok\n"))))
        .get("/users/:id", UserGetHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let app = ServiceBuilder.new(router)
        .layer(&TimeoutLayer.secs(10))
        .layer(&ConcurrencyLimitLayer.new(512))
        .layer(&RateLimitLayer.new(2_000, 200))
        .layer(&TracingLayer.named("orders-h3"))
        .layer(&metrics_layer)
        .build();

    let config = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(4_096)
        .with_idle_timeout(Duration.from_secs(30));

    let addr: Text = "0.0.0.0:4433";
    let server = WeftH3Server.bind(&addr, app, config).await?;
    server.serve().await
}
```

カスタムの `CertSigner` ではなく、パース済みの `Certificate` と `PrivateKey`（`core.security.x509.credential`）をすでに保持している場合は、同等に `WeftQuicConfig.server(cert, key)` を用いて `core.net.weft.http3.Http3WeftServer` をバインドできます。`H3Server.run_with` を直接駆動する場合は、`WeftH3RequestHandler.new(app, max_concurrent, token)` が任意の Weft `Handler` を `H3Handler` へと適合させます。

## ストリーミングレスポンス {#streaming-responses}

バッファリングされた `H3Response` は、ペイロード全体を `List<Byte>` として保持します。Server-Sent Events や大容量ダウンロード、あるいはボディ全体をあらかじめ具象化しないチャンクエンコーダ向けに、Verum は 2 つの相補的なストリーミング API を提供しています。

### フロー制御付きの `H3StreamWriter` と `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

`core.net.h3.streaming.H3StreamWriter`（`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`）を実装し、そのライターを `H3StreamingResponse.ok(...)` または `H3StreamingResponse.status(code, ...)` でラップして、`Http3RequestHandle` とともに `core.net.weft.http3.emit_streaming_response` へ渡します。

`H3DataSink` はストリームのフロー制御クレジットを尊重し、`write(&[Byte])`、`write_chunk(List<Byte>)`、`write_text(&Text)`、および `finish()` を公開します。ピアが `STOP_SENDING` を送信するかキャンセルトークンが発火すると、`write` / `write_text` は `Result.Err(H3Error.StreamCancelled)` を返します。組み込みアダプターの `BytesWriter.new(bytes)` と `CallbackWriter` は、単発のバッファやジェネレータ形式のコールバックをカバーします。

```verum
mount core.async.cancellation.{CancellationToken};
mount core.async.timer.{sleep_ms};
mount core.net.h3.error.{H3Error};
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount core.net.http3.error.{Http3Error};
mount core.net.http3.server.{Http3RequestHandle};
mount core.net.weft.http3.{emit_streaming_response};

type SseTickWriter is {
    ticks: Int,
};

implement H3StreamWriter for SseTickWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        let mut i: Int = 0;
        while i < self.ticks {
            let event = f"data: tick {i}\n\n";
            sink.write_text(&event).await?;
            sleep_ms(1_000).await;
            i = i + 1;
        }
        Result.Ok(())
    }
}

async fn stream_sse(
    handle: Http3RequestHandle,
    cancel: CancellationToken,
) -> Result<(), Http3Error> {
    let writer: Heap<dyn H3StreamWriter> =
        Heap.new(SseTickWriter { ticks: 100 }) as Heap<dyn H3StreamWriter>;
    let response = H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache");
    emit_streaming_response(handle, response, cancel).await
}
```

### `Http3Server` と `Http3RequestHandle` による直接的なインクリメンタルフレーム制御 {#direct-incremental-frames-with-http3server-and-http3requesthandle}

ヘッダ、`DATA` チャンク、および末尾の `HEADERS` フレーム（RFC 9114 §4.4）を直接制御したい場合は、`core.net.http3.server.Http3Server` からリクエストを受け取り、`Http3RequestHandle` へ書き込みます：

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.http.{StatusCode};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.error.{Http3Error, Http3ErrorCode};
mount core.net.http3.server.{Http3Request, Http3RequestHandle, Http3Server};
mount core.net.quic.{QuicConfig};

async fn serve_streaming_chunks(local: &SocketAddr, config: QuicConfig) -> Result<(), Http3Error> {
    let server = Http3Server.bind(local, config).await?;
    loop {
        let (req, handle) = server.accept().await?;
        if req.path == "/stream" {
            let headers: List<HeaderField> = [
                HeaderField.new("content-type", "text/plain; charset=utf-8"),
            ];
            handle.send_response_headers(StatusCode.ok(), &headers).await?;
            handle.write_body("chunk 1\n".as_bytes()).await?;
            handle.write_body("chunk 2\n".as_bytes()).await?;
            let trailers: List<HeaderField> = [
                HeaderField.new("x-checksum", "ok"),
            ];
            handle.write_trailers(&trailers).await?;
            handle.finish().await?;
        } else {
            let empty: List<HeaderField> = [];
            handle.send_response_headers(StatusCode.not_found(), &empty).await?;
            handle.finish().await?;
        }
    }
}
```

`handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` を呼び出すと、RFC 9114 エラーコードでリクエストストリームの双方向を中断します。

## サーバープッシュ（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

サーバープッシュのバジェットはコネクションごとに `core.net.h3.push.PushEmitter` によって追跡されます。エミッタはクライアントの累積 `MAX_PUSH_ID` 付与を強制し、クライアントの `CANCEL_PUSH` フレームを記録し、クライアントの `GOAWAY` 上限を尊重します：

- `PushEmitter.new()` は**付与なし**（`limit_inclusive: Maybe.None`）で開始します。RFC 9114 §7.2.7 に従い、クライアントが `MAX_PUSH_ID` を送信していない場合はプッシュが無効化されており、`reserve(...)` を呼び出すと `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })` が返されます。
- クライアントから `MAX_PUSH_ID = 0` を受信すると **プッシュ ID `0` が許可されます**（上限は両端を含みます）。制御ストリームに `MAX_PUSH_ID` フレームが到着するたびに `emitter.grant(limit)` を呼び出してください。
- 約束されたリクエストヘッダを `core.net.h3.qpack.encode_field_section` でエンコードし、`emitter.reserve(encoded_headers)` を呼び出して次の `push_id` を割り当て、`H3Frame.PushPromiseFrame`（`reservation.id()` と `reservation.into_frame()`）を構築します。
- クライアントのキャンセルは `emitter.mark_cancelled(push_id)`（`emitter.is_cancelled(push_id)` で照会可能）で、クライアントの `GOAWAY` 境界は `emitter.mark_client_goneaway(max_push_id)` で記録します。

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{encode_frame, encode_stream_type, UniStreamType};
mount core.net.h3.push.{PushEmitter, PushError, PushReservation};
mount core.net.h3.qpack.{QpackHeaderField, encode_field_section};

fn reserve_stylesheet_push(
    emitter: &mut PushEmitter,
    authority: Text,
) -> Result<(UInt64, List<Byte>, List<Byte>), PushError> {
    let promised_fields: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method",    value: "GET" },
        QpackHeaderField { name: ":scheme",    value: "https" },
        QpackHeaderField { name: ":authority", value: authority },
        QpackHeaderField { name: ":path",      value: "/style.css" },
    ];
    let encoded_headers = encode_field_section(&promised_fields);
    let reservation: PushReservation = emitter.reserve(encoded_headers)?;
    let push_id = reservation.id();

    // 1. 元のリクエストストリーム上の PUSH_PROMISE フレーム用ワイヤバイト列。
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. 単方向プッシュストリーム用のストリームタイププレフィックス (0x01 + push_id varint)。
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

単方向プッシュストリーム上でプッシュ対象のレスポンスボディを送信する前に `!emitter.is_cancelled(push_id)` を確認し、プッシュされたアセットを参照するレスポンス `DATA` フレームより先に元のリクエストストリーム上で `PUSH_PROMISE` フレームを送信してください。

## リスナーの停止 {#stop-the-listener}

- **直接の `H3Server`**: タスクがサーバーを所有し、`run` または `run_with` を await できます。囲んでいるナーサリーをキャンセルするとタスクとそのリスナーがドロップされ、別のバインドのために UDP ポートが解放されます。アイドル状態で所有されている `H3Server` は、`server.close().await` で明示的にクローズできます。
- **`WeftH3Server`**: `server.shutdown()` を呼び出します（または `server.shutdown_token()` が返すトークンをキャンセルします）。後続のリクエストには HTTP `503 Service Unavailable` が返され、`serve()` はすでに受理されたリクエストがドレインされるまで最大 30 秒間待機します。

## 可観測性 {#observability}

HTTP レイヤーのメトリクスと QUIC トランスポートのメトリクスは別々にエクスポートされます：

- **HTTP リクエストカウンタとレイテンシヒストグラム**は `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` から取得されます。`Router` を `MetricsLayer` でラップし、`/metrics` ルートから `registry.render_prometheus()` を提供してください。
- **QUIC トランスポートのカウンタとゲージ**は `core.net.quic.stats.{EndpointStats, QuicStats}` にあり、`core.net.quic.stats_prometheus.{render_endpoint, render_connection}` を介して Prometheus テキストエクスポジション形式にレンダリングされます。

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};
mount core.net.weft.metrics.{WeftMetricsRegistry};

fn render_all_metrics(http_reg: &WeftMetricsRegistry, quic: &EndpointStats) -> Text {
    let http_prom = http_reg.render_prometheus();
    let quic_prom = render_endpoint(quic);
    f"{http_prom}\n{quic_prom}"
}
```

## 関連項目 {#see-also}

- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — ワイヤフレーミングと `SETTINGS` 定数。
- [サーバープッシュ](/ja/docs/stdlib/net/http3/server-push) — `push_id` のライフサイクルと RFC 9114 の規則。
- [HTTP/3 クライアント](/ja/docs/cookbook/h3-client) — QUIC 上での HTTP/3 リクエストの発行。
- [QUIC サーバー](/ja/docs/cookbook/quic-server) — 下位のトランスポート層。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — ルーター、ハンドラ、およびミドルウェアスタック。
