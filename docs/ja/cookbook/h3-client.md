---
title: "HTTP/3 クライアント"
description: "core.net.http3.Http3Client を使って QUIC 上で HTTP/3 リクエストを送信し、core.net.h3 で低レベルの HTTP/3 設定・フレーミング・リクエストを構成する方法。"
locale: "ja"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/ja/docs/cookbook/h3-client"
---

# HTTP/3 クライアント {#http-3-client}

Verum は 2 つのレイヤで HTTP/3 クライアントツールを提供しています。

- **`core.net.http3.client.Http3Client`** — `QuicConnection` 上に構築されたエンドツーエンドの純粋 Verum 製 HTTP/3 クライアント（RFC 9114 + RFC 9204 QPACK）。稼働中の QUIC サーバーへ接続し、HTTP/3 のリクエストとレスポンスを交換できます。
- **`core.net.h3`** — 正規のワイヤレベル HTTP/3 フレーミング（`core.net.h3.frame`）、`SETTINGS`（`H3Settings`）、`H3Request` / `H3Response`、`H3Connection`、およびインメモリの `core.net.h3.client.H3Client` ファサード。

`core.net.http3.error.Http3ErrorCode` は `core.net.h3.error.H3ErrorCode` の直接の再エクスポートであり、フレームおよび `SETTINGS` のワイヤ定数は `core.net.h3.frame` に定義されています。

## クイックスタート {#quick-start}

RFC 9114 の `H3Settings` を構成し、`H3Request` を構築して QPACK ヘッダフィールドへエンコードし、`parse_request_from_fields` でパースし直します：

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## `Http3Client` を使ったエンドツーエンドの HTTP/3 リクエスト {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` は QUIC 接続を確立し（`config.alpn` が空の場合は ALPN `"h3"` を自動追加）、RFC 9114 §6.2 の 3 本の単方向ストリーム（`SETTINGS` を含む制御ストリーム、QPACK エンコーダ、QPACK デコーダ）を開いて再利用可能なクライアントハンドルを返します。

`client.request(method, &path, &headers, body_slice).await?` でリクエストを発行し、`client.close().await?` でクリーンに閉じます:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. GET リクエスト
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. JSON ペイロード付き POST リクエスト
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

`Http3Response` の公開フィールドを直接検査できます:

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `status` | `StatusCode` | デコードされた HTTP ステータス（`resp.status.code()`、`resp.status.is_success()`）。 |
| `headers` | `List<HeaderField>` | ワイヤ順のレスポンスヘッダ（`h.name()`、`h.value()`）。 |
| `body` | `List<Byte>` | `DATA` フレームから再構成された完全なレスポンスペイロード。 |
| `trailers` | `List<HeaderField>` | `DATA` の後に送信されたトレーラヘッダ（存在する場合）。 |

## `Http3Error` とワイヤエラーコードの扱い {#handling-http3error-and-wire-error-codes}

`Http3Client` の操作は `Result<T, Http3Error>`（`core.net.http3.error`）を返します。`Http3Error` バリアントでマッチし、`Http3ErrorCode` を RFC 9114 §8.1 および RFC 9204 §6 の定数と比較します:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

`Http3Error` のバリアントは `ConnectionError { code, reason }`、`StreamError { stream_id, code, reason }`、`FrameError(Text)`、`QpackError(Text)`、`ResponseWriter(H3Error)`、`NeedMore`、および `Closed` です。

## 低レベル `core.net.h3` 設定・リクエスト・フレーミング {#low-level-core-net-h3-settings-requests-and-framing}

カスタム HTTP/3 ステートマシンの構築、QPACK / フレームのワイヤコーデックのテスト、あるいは独自のトランスポート上で `H3Connection` を駆動する場合には、`core.net.h3` を直接使用します。

### フィールドセクションサイズ上限の設定 {#configure-a-field-section-limit}

ピアが送信する非圧縮フィールドセクションに対して 32 KiB の上限を広告します。`H3Settings.defaults()` はこの設定を省略します（`field_section_limit()` は `Maybe.None` を返します）。`0_u64` を渡すと有限の 0 バイト上限を広告し、`QUIC_VARINT_MAX`（2⁶² − 1）を超える値は `H3Error.SettingOutOfRange` を返します。

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

`core.net.h3.client` のオプション構造体を設定する際は、返された設定を `ClientOptions.default().with_settings(settings)` に渡します。`ClientOptions.default()` は空のトラストストア（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒の `idle_timeout`、10 秒の `connect_timeout`、および `verify_hostname: true` で開始します。利用可能な場合にシステムのトラストアンカーを読み込むには `ClientOptions.with_system_trust()` を呼び出します。

### `H3Request` の構築と `H3Response` の検査 {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` は HTTPS GET リクエストを構築します。所有された `List<Byte>` ボディを伴うリクエストには `H3Request.post(authority, path, body)` を使い、`with_header(name, value)` をチェーンして通常のヘッダを追加します。`to_field_list()` は 4 つのリクエスト疑似ヘッダ（`:method`、`:scheme`、`:authority`、`:path`）を先頭に出力し、その後に通常のヘッダを挿入順で続けます。

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

`H3Response` では、`status` が `UInt16`、`body` が `List<Byte>`、`headers` と `trailers` が `List<QpackHeaderField>` です。レスポンスを構築するには、`H3Response.ok(body)` または `H3Response.status(code)` に `.with_header(name, value)` を組み合わせて使用します。

### `H3Client` インメモリファサードとセッション再開チェック {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client と core.net.h3.client.H3Client の使い分け"}

QUIC 上で実際のネットワークリクエストを行うには、上記の最初のセクションにある `core.net.http3.client.Http3Client` を使用してください。`core.net.h3.client.H3Client` はピアアドレスを解決してインメモリの `H3Connection.new_client(opts.settings)` を準備します（`authority()`、`peer_addr()`、`selected_alpn()` を公開）が、その QUIC 送受信トランスポートフックはピアバイト列を交換するよう接続されていないため、`send`、`get`、`post` を呼び出すと `opts.idle_timeout` まで待機したのち `H3ClientError.Timeout` を返します。

:::

`H3Client.connect(url_text, opts).await` は `https` URL を検証し（それ以外のスキームでは `H3ClientError.UnsupportedScheme` を返します）、`core.net.dns.resolve_async` 経由でピアを解決します（角括弧付き IPv6 リテラルは直接解析します）。`H3Client.connect_resumed(url_text, opts, session, early_data).await` はまず `early_data.len()` を `session.early_data_limit()` と比較し、超過時には `H3ClientError.EarlyDataTooLarge` を返してから `connect` に委譲します。

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## 関連項目 {#see-also}

- [HTTP/3 モジュール概要](/ja/docs/stdlib/net/http3/) — エラーコードと接続ステートマシン。
- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — ワイヤフレームエンコーディングと `SETTINGS` 定数。
- [QPACK](/ja/docs/stdlib/net/http3/qpack) — リクエストヘッダおよびレスポンスヘッダの圧縮方式。
- [QUIC クライアント](/ja/docs/cookbook/quic-client) — 背後にある `QuicConnection` トランスポート。
- [HTTP/3 サーバー](/ja/docs/cookbook/h3-server) — サーバー側の対応機能。
