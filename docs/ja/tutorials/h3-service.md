---
sidebar_position: 5
title: 検証済み HTTP/3 サービスを作る
description: 純粋 Verum 製 Weft および HTTP/3 スタック上での TLS 1.3 証明書設定、QUIC サーバーバインド、リクエスト処理、ストリーミング、可観測性までのエンドツーエンド解説。
locale: "ja"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/ja/docs/tutorials/h3-service"
---

# 検証済み HTTP/3 サービスを作る {#build-a-verified-http-3-service}

:::note{title="トランスポートのカバレッジ"}
サーバーは UDP ソケット上で暗号化された QUIC ストリームを受け付けます。証明書を信頼するクライアントは `h3` をネゴシエートし、複数のリクエストを送信して、各リクエストストリーム上でレスポンスを受信できます。
:::

**所要時間: 75 分。前提条件: [Hello, World](/ja/docs/getting-started/hello-world)、
[HTTP/3 サーバーレシピ](/ja/docs/cookbook/h3-server)、[篩型パターン](/ja/docs/cookbook/refinements)。**

ここでは `tickr` を構築します。これはヘルスチェックおよび Prometheus メトリクスエンドポイントに加え、検証済みのサブスクリプションエンドポイントを備えたコンパクトな HTTP/3 サービスです。その過程で次のことを行います。

- 自己署名 Ed25519 TLS 1.3 証明書を生成し、`ServerOptions` を構成します。
- `H3Server` をバインドし、`H3Request` と `H3Response` 上で `H3Handler` を実装します。
- サブスクリプションのトピックを（生の文字列ではなく）篩型としてモデル化します。
- `H3StreamingResponse`、`H3StreamWriter`、および `H3DataSink` を使ってストリーミングレスポンスボディを実装します。
- `WeftMetricsRegistry` と `MetricsLayer` で Prometheus メトリクスを公開し、`WeftH3Server` 経由で Weft アプリケーションを HTTP/3 に接続します。

スタック全体が純粋な Verum で実装されており、外部の TLS や QUIC ライブラリは一切使用していません。すべてのワイヤバイトは `core.net.tls13.handshake`、`core.net.quic.frame`、`core.net.h3.qpack` を通過し、いずれも V1–V10 の検証定理によって裏付けられています。

## クイックスタート {#quick-start}

TLS と UDP ソケットを接続する前に、`tickr` の純粋な HTTP/3 ルートハンドラと篩型によるドメイン型 `TopicName` をオフラインで動作確認します。

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. ひな形を作る {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

`core` 標準ライブラリはツールチェーンに組み込まれています（`verum new` はマニフェストのバージョン固定のためにデフォルトで `[dependencies]` 配下に `stdlib = "0.1"` も書き込みますが、`core.*` モジュールは追加の依存関係を加えることなく自動的に解決されます）。

## 2. 自己署名証明書 {#2-self-signed-certificate}

Ed25519 で署名された TLS 1.3 証明書と秘密鍵を生成します。これは Verum の TLS 1.3 ハンドシェイク（`core.net.tls13`）が優先するデフォルトの署名アルゴリズムです。

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

これにより `tls/cert.pem`（単一証明書チェーン）と `tls/key.pem`（Ed25519 秘密鍵）が作成されます。`openssl x509 -in tls/cert.pem -noout -text` で確認すると、署名アルゴリズムが `ED25519` と表示され、両方の SAN が列挙されていることが分かります。本番デプロイでは、CA 署名証明書をプロビジョニングし（たとえば外部 ACME クライアント経由）、`core.security.x509.credential.Certificate.from_pem_chain` で PEM チェーンを読み込んでください。

## 3. ドメイン型 {#3-domain-types}

サブスクリプションはトピック名で指定されます。トピックは 1〜64 バイトの小文字 ASCII スラッグでなければならないため、不正な文字列を境界で弾けるよう篩型としてモデル化します。

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

一度 `TopicName` が構築されれば、下流のハンドラで再検証する必要はありません — 篩は型に付随して伝播します。

## 4. サーバーの骨格 {#4-server-scaffold}

リーフを先頭とする DER 証明書チェーン（`Certificate.from_pem_chain` で読み込み、`.der_bytes()` で変換したもの）と、TLS 1.3 ハンドシェイクのトランスクリプトに署名する `Heap<dyn CertSigner>` を使って `ServerOptions` を構築します。これらのオプションを用いて、`H3Server.bind` が UDP ソケットを開きます:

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

## 5. リクエスト処理 {#5-request-handling}

同期コールバック `fn(H3Request) -> H3Response` は `server.run` に渡せます。非同期ハンドラの場合は `H3Handler.serve` を実装し、`Heap<dyn H3Handler>` を `server.run_with` に渡します。

`H3Request` はフィールドを非公開に保持し、`req.into_parts()` 経由で所有権を移譲します（あるいは `req.body_bytes()` でペイロードを借用します）。`H3Response` は `H3Response.ok(body: List<Byte>)`、`H3Response.status(code: UInt16)`、およびチェーン可能な `.with_header(name: Text, value: Text)` を公開しています:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. ストリーミングレスポンス {#6-streaming-responses}

:::caution{title="バッファリングされる H3Handler.serve とストリーミング用 H3StreamingResponse"}
`H3Handler.serve` はバッファリングされた `H3Response` を返し、その本文全体を `List<Byte>` として所有します。Server-Sent Events や大規模ダウンロードのような長寿命またはチャンク化されたレスポンス本文には、`core.net.h3.streaming` の `H3StreamingResponse`、`H3StreamWriter`、および `H3DataSink` を使用します。このモジュールには `BytesWriter`（所有された `List<Byte>` をラップ）と `CallbackWriter`（`fn() -> Maybe<List<Byte>> + Send` コールバックからチャンクを引き出す）も同梱されています。
:::

フロー制御のバックプレッシャーを伴う `H3DataSink` へ SSE イベントを送出するには、`H3StreamWriter` を実装します:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. バックプレッシャー {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` は、1 つのバイトウィンドウを共有するライター（`H3DataSink`）とトランスポートハンドル（`H3DataDrain`）を返します。ライターは `write` で借用スライスを、`write_text` で UTF-8 テキストを、あるいは `write_chunk` で所有バイト列リストを受け取ります。入力が利用可能なクレジットを超えると、ライターは先頭部分をキューに入れ、追加のクレジットを待機します。

トランスポート側は `take_pending()` を呼び出してキュー内のバイト列を順番に取り出します。それらを QUIC ストリームへ書き込んだ後、`acknowledge(count)` でクレジットを返却します。ドレインまたはその `CancellationToken` をキャンセルすると、待機中のライターは `Result.Err(H3Error.StreamCancelled)` を返します。

Weft HTTP/3 アダプタはストリーミングレスポンスを送出する際にこのウィンドウを使用し、ライターが `Result.Ok(())` を返した後にトレーラを送出してストリームを閉じます。

## 8. 可観測性と Weft 統合 {#8-observability-and-weft-integration}

メトリクスは `core.net.weft.metrics` を通じて収集されます。`WeftMetricsRegistry` は名前付きカウンタ（`counter`）とミリ秒単位のレイテンシヒストグラム（`histogram`）を追跡し、`render_prometheus()` で Prometheus テキスト形式を出力し、`counter_snapshot()` および `histogram_snapshot()` で決定的なスナップショットを公開します。

Weft の `Handler` または `Router` を HTTP/3 上で提供する場合は、`MetricsLayer` でラップして `WeftH3Server`（`core.net.weft.h3`）にマウントします:

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

ワイヤレベルのトレースは `core.tracing` を通じてファンアウトされます — QUIC パケット処理、TLS ハンドシェイクフライト、および QPACK テーブル更新は、ハンドラコード内に追加の計装を行うことなくスパンを発行します。

## 9. テストする {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# 別ターミナルで — HTTP/3 対応の curl を使用
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

`--http3-only` フラグは QUIC + HTTP/3 経路を強制します。すべてのワイヤバイトは Verum の純粋 Verum 製 TLS 1.3、QUIC、および QPACK モジュールを通過し、標準 HTTP/3 クライアントとの相互運用性のために RFC 9001 Appendix A テストベクターに準拠しています。

## 10. 検証されている範囲とされていない範囲 {#10-what-s-verified-what-isn-t}

定理カバレッジによって裏付けられたプロトコル不変条件:

| 定理 | 証明内容 |
|------|----------|
| V1 | 異なるラベルに対して `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 世代カウンタが単調増加であり、ピアとの差が 1 以下 |
| V3 | `AckRanges.insert(pn)` が非重複性と降順性を保持 |
| V4 | PN 空間で `next_pn > largest_acked` が常に成立 |
| V5 | NewReno の `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 不変条件 |
| V6 | アクティブな CID 数 ≤ `active_connection_id_limit` |
| V7 | 増幅攻撃対策バジェット ≤ 受信バイト数の 3 倍 |
| V8 | AEAD レコードの `seq` が方向ごとに狭義単調増加 |
| V9 | トランスポートパラメータの境界（RFC 9000 §18.2） |
| V10 | X.509 チェーン検証: 非空かつ署名エッジが完備 |

アプリケーション作成者自身がなお責任を持つ部分:

- トピックおよびペイロードのスキーマ検証（篩型は役立ちますが、述語を定義するのは開発者自身です）。
- 認可（`core.context.standard` の `using [Auth]` を注入するか、ハンドラ／ミドルウェアでアクセスチェックを強制します）。
- サブスクリプション状態を永続化する場合のストレージ意味論。

## 関連項目 {#see-also}

- [HTTP/3 サーバークックブック](/ja/docs/cookbook/h3-server) — この例のより簡潔なバージョン。
- [QUIC パケット](/ja/docs/stdlib/net/quic/packets) — 送出されるすべてのバイトが準拠するワイヤフォーマット。
- [TLS 1.3 ハンドシェイク](/ja/docs/stdlib/net/tls/handshake) — 最初のフライトで実行される処理。
- [検証 → 篩型リフレクション](/ja/docs/verification/refinement-reflection) — 上記の定理がどのように検査されるかの解説。
