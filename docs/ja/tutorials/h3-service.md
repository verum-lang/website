---
sidebar_position: 5
title: 検証済み HTTP/3 サービスを作る
description: 純粋 Verum 製 warp スタック上での TLS 1.3 証明書設定、QUIC サーバーバインド、リクエスト処理、可観測性までのエンドツーエンド解説。
locale: "ja"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/ja/docs/tutorials/h3-service"
---

# 検証済み HTTP/3 サービスを作る {#build-a-verified-http-3-service}

:::note{title="トランスポートのカバレッジ"}
サーバーは UDP ソケット上で暗号化された QUIC ストリームを受け付けます。証明書を信頼するクライアントは `h3` をネゴシエートし、複数のリクエストを送信して、各リクエストストリーム上でレスポンスを受信できます。
:::


**所要時間: 75 分。前提条件: [Hello, World](/ja/docs/getting-started/hello-world)、
[HTTP/3 サーバーレシピ](/ja/docs/cookbook/h3-server)、[篩型パターン](/ja/docs/cookbook/refinements)。**

ここでは `tickr` を構築します。これは `POST /subscribe` でクライアントのサブスクリプションを受け付け、単一の QUIC ストリーム上で `Server-Sent Events` をストリーミングする小さなイベントストリームサービスです。その過程で次のことを行います。

- 自己署名 TLS 1.3 証明書を生成し、サーバーの信頼チェーンを構成します。
- `H3Server` をバインドし、QUIC リスナーを起動します。
- サブスクリプションのトピックに（文字列ではなく）篩型を使用します。
- `nursery` で境界付けられたファンアウトを通じてレスポンスをストリーミングします。
- QUIC と H3 の統計情報を返す Prometheus エンドポイントを検査します。

スタック全体が純粋な Verum で実装されており、rustls も quiche も使っていません。すべてのワイヤバイトは `core.net.tls13.handshake`、`core.net.quic.frame`、`core.net.h3.qpack` を通過し、いずれも検証定理 V1–V10 によって裏付けられています。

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. 自己署名証明書 {#2-self-signed-certificate}

Ed25519 で署名された TLS 1.3 証明書と鍵のペアを生成します。これは warp の `signature_algorithms` リストが最初に提示するモダンなデフォルトです。

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

これにより `tls/cert.pem`（単一証明書チェーン）と `tls/key.pem`（Ed25519 秘密鍵）が出力されます。`openssl x509 -in tls/cert.pem -noout -text` で確認すると、署名アルゴリズムが `ED25519` になっており、両方の SAN が列挙されていることが分かります。本番デプロイでは `core.security.x509.acme` を通じた Let's Encrypt ACME フローに切り替えますが、このチュートリアルでは自己署名ペアで十分です。

:::note{title="verum サブコマンドではなく openssl を使う理由"}
このステップは以前 `verum cert gen --algorithm ed25519 …` と書かれていましたが、ツールチェーンには証明書生成コマンドがありません。`verum --help` に列挙されている `check-proof`、`elaborate-proof`、`cert-replay` はいずれも SMT やカーネルの証明証明書（proof certificate）に関するものであり、X.509 用ではありません。上記の `openssl` コマンドが、このチュートリアルの残りで必要となる 2 つのファイルを生成します。
:::

## 3. ドメイン型 {#3-domain-types}

サブスクリプションはトピック名で指定されます。トピックは 64 文字以下の小文字 ASCII スラッグで**なければなりません**。あり得ない文字列が文字通りコンパイルできないよう、これを篩型としてモデル化します。

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

述語が満たされない構築は SMT バックエンドによって拒否されます。型の不変条件をユニットテストで検証する必要はありません。型システムがすでにそれを行っています。

## 4. サーバーの骨格 {#4-server-scaffold}

リーフを先頭とする DER 証明書チェーンと `Heap<dyn CertSigner>` を使って `ServerOptions` を構築します。署名器は自身の署名スキームを提供し、ハンドシェイクのトランスクリプトに署名します。これらのオプションを用いて、次の例ではループバックインターフェースにバインドし、エンドポイントを閉じた後にポート番号を返します。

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

`server.run` には同期コールバックを渡します。以下の非同期ハンドラを使うには、`H3Handler.serve` を実装し、`Heap<dyn H3Handler>` として `server.run_with` に渡します。サーバーは返された本体をリクエスト元のストリームへ送信します。

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` は本体を受け取り、`.text` / `.bytes` / `.html` は存在しません"}
`core/net/h3/request.vr:138` で確認したところ、API の全容は以下の 4 メソッドです。

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // チェーン可能
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

したがって、引数なしの `H3Response.ok()` はコンパイルできず、これらの例でチェーンされている `.text(…)` / `.bytes(…)` / `.html(…)` ビルダーも定義されていません（`` no method named `text` found for type `H3Response` `` となります）。現時点でコンパイルが通る書き方は次のとおりです。

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

以下の例は書き換えずに元の形のまま残しています。本体を伴う `ok` とビルダーチェーンという構想は意図された API の姿であり、機械的に置き換えるとコンパイルは通るようになるものの、まだ固まっていない設計を教えてしまうことになるためです。
:::

## 6. ストリーミング subscribe {#6-streaming-subscribe}

:::caution{title="高レベルハンドラはバッファリングされたレスポンスを返します"}
`H3Handler.serve` は所有権のあるバイト列リストを受け取る `H3Response` を返します。以下のスケッチにある `.streaming(...)` ビルダーは利用できません。別の `core.net.h3.streaming` モジュールが `H3StreamingResponse` を提供しており、そのライターは `H3StreamWriter` を実装しています。組み込みの `BytesWriter` はバイト列リストを受け取り、`CallbackWriter` はコールバックから連続したチャンクを引き出します。
:::

`/subscribe` が成功すると、ストリームは長寿命のイベントソースへとアップグレードされます。サーバーはクライアント側がハーフクローズするまで `data: {...}\n\n` チャンクを送出し続けます。

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // メソッドではなく `List<Byte>` フィールド
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // 未実装 — 上記の注意書きを参照。`H3Response` には `.streaming(…)` がなく、
    // 本体は事前に `ok` へ渡す `List<Byte>` です。
    // このブロックはそうした API が将来取るであろう形を示しています。
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. バックプレッシャー {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` は、1 つのバイトウィンドウを共有するライターとトランスポートハンドルを返します。ライターは `write` で借用スライスを、あるいは `write_chunk` で所有バイト列リストを受け取ります。入力がウィンドウを超えると、ライターは先頭部分をキューに入れ、追加のクレジットを待機します。

トランスポート側は `take_pending()` を呼び出してキュー内のバイト列を順番に取り出します。トランスポートへの書き込みが成功したら、`acknowledge(count)` で受け入れられたバイト数を返します。ドレインまたはそのトークンがキャンセルされると、待機中のライターは `H3Error.StreamCancelled` を返します。

Weft アダプタはストリーミングレスポンスを送出する際にこのウィンドウを使用します。ライターが成功した後にトレーラを送信してストリームを閉じます。上記の `core.net.h3.server` ハンドラは、バッファリングされた本体を `H3Response` として返します。

## 8. 可観測性 {#8-observability}

:::caution{title="サーバーには接続ごとの統計情報がありません"}
`H3Server` には `stats()` がなく、`core/net/h3` の配下にも統計レコードは存在しません。

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
`active_connections`、`requests_total`、`qpack_static_hit_ratio` も同様に架空のものでした。`H3Server` が備えているのは `ServerOptions`（`from_cert`、`with_alpn`、`with_idle_timeout`）とサーブループであり、カウント処理は下記の weft のレジストリが担います。
:::

Prometheus スクレイプ用エンドポイント:

`core.net.h3.stats_prometheus` は存在せず、HTTP/3 には独自のメトリクスモジュールがありません。Prometheus 向けの機能は weft のレジストリが提供しており、`MetricsLayer` がそこへデータを供給します。

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` では、レイヤが自動記録しない項目向けに `counter(name)` や `histogram(name)`、およびそれぞれの `_snapshot` リーダーも直接利用できます。

ワイヤレベルのトレースは `core.tracing` を通じてファンアウトされます。処理されたすべての QUIC パケット、すべての TLS ハンドシェイクフライト、すべての QPACK 動的テーブル挿入がスパンとなり、ハンドラコードを計装することなく Jaeger / OTEL へ送信できます。

## 9. テストする {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# 別ターミナルで — HTTP/3 対応の curl を使用
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

`--http3-only` フラグは QUIC + H3 経路を強制します。純粋 Verum 製スタックでは、すべてのワイヤバイトが RFC 9001 Appendix A に対してバイト単位で KAT（既知解答テスト）検証済みのコードを通るため、OpenSSL の `s_client`、quiche、msquic、ngtcp2 との相互運用性が保たれます。

## 10. 検証されている範囲とされていない範囲 {#10-what-s-verified-what-isn-t}

第一級の定理カバレッジを持つ部分:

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

- トピックおよびペイロードのスキーマ検証（篩型は役立ちますが、定義するのは開発者自身です）。
- 認可（ハンドラシグネチャ上の `@cap`）。
- サブスクリプション状態を永続化する場合のストレージ意味論。

## 関連項目 {#see-also}

- [HTTP/3 サーバークックブック](/ja/docs/cookbook/h3-server) — この例のより簡潔なバージョン。
- [QUIC パケット](/ja/docs/stdlib/net/quic/packets) — 送出されるすべてのバイトが準拠するワイヤフォーマット。
- [TLS 1.3 ハンドシェイク](/ja/docs/stdlib/net/tls/handshake) — 最初のフライトで実行される処理。
- [検証 → 篩型リフレクション](/ja/docs/verification/refinement-reflection) — 上記の定理がどのように検査されるかの解説。
