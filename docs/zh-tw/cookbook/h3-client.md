---
title: HTTP/3 用戶端
description: 使用 core.net.http3.Http3Client 透過 QUIC 發送 HTTP/3 請求，並使用 core.net.h3 組態底層 HTTP/3 設定、訊框與請求。
locale: "zh-tw"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/zh-tw/docs/cookbook/h3-client"
---

# HTTP/3 用戶端 {#http-3-client}

Verum 在兩個層級上提供 HTTP/3 用戶端工具：

- **`core.net.http3.client.Http3Client`** —— 基於 `QuicConnection` 的端對端純 Verum HTTP/3 用戶端（RFC 9114 + RFC 9204 QPACK），可直接連線至線上 QUIC 伺服器並交換 HTTP/3 請求與回應。
- **`core.net.h3`** —— 規範的線路層級 HTTP/3 訊框（`core.net.h3.frame`）、`SETTINGS`（`H3Settings`）、`H3Request` / `H3Response`、`H3Connection`，以及記憶體內的 `core.net.h3.client.H3Client` 外觀（facade）。

`core.net.http3.error.Http3ErrorCode` 是 `core.net.h3.error.H3ErrorCode` 的直接重新匯出，而訊框與 `SETTINGS` 線路常數則位於 `core.net.h3.frame`。

## 快速入門 {#quick-start}

組態符合 RFC 9114 的 `H3Settings`、建構 `H3Request`、將其編碼為 QPACK 標頭欄位，並透過 `parse_request_from_fields` 剖析回來：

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

## 使用 `Http3Client` 進行端對端 HTTP/3 請求 {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` 會建立一條 QUIC 連線（若 `config.alpn` 為空則自動加入 ALPN `"h3"`）、開啟三條 RFC 9114 §6.2 單向串流（帶有 `SETTINGS` 的控制串流、QPACK 編碼器與 QPACK 解碼器），並回傳可重複使用的用戶端控制柄（handle）。

使用 `client.request(method, &path, &headers, body_slice).await?` 發出請求，並使用 `client.close().await?` 優雅關閉：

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

    // 1. GET 請求
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. 帶有 JSON 酬載的 POST 請求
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

可直接透過 `Http3Response` 的公開欄位檢查回應：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `status` | `StatusCode` | 解碼後的 HTTP 狀態碼（`resp.status.code()`、`resp.status.is_success()`）。 |
| `headers` | `List<HeaderField>` | 依線路順序排列的回應標頭（`h.name()`、`h.value()`）。 |
| `body` | `List<Byte>` | 從 `DATA` 訊框重新組裝而成的完整回應酬載。 |
| `trailers` | `List<HeaderField>` | 在 `DATA` 之後傳送的尾隨標頭（若有）。 |

## 處理 `Http3Error` 與線路層錯誤碼 {#handling-http3error-and-wire-error-codes}

`Http3Client` 操作會回傳 `Result<T, Http3Error>`（`core.net.http3.error`）。對 `Http3Error` 變體進行模式比對，並將 `Http3ErrorCode` 與 RFC 9114 §8.1 及 RFC 9204 §6 常數進行比較：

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

`Http3Error` 變體包含 `ConnectionError { code, reason }`、`StreamError { stream_id, code, reason }`、`FrameError(Text)`、`QpackError(Text)`、`ResponseWriter(H3Error)`、`NeedMore` 與 `Closed`。

## 低階 `core.net.h3` 設定、請求與訊框 {#low-level-core-net-h3-settings-requests-and-framing}

在建置自訂 HTTP/3 狀態機、測試 QPACK / 訊框線路編解碼器，或透過自有傳輸層驅動 `H3Connection` 時，可直接使用 `core.net.h3`。

### 設定欄位區段上限 {#configure-a-field-section-limit}

宣告對等端傳送的未壓縮欄位區段上限為 32 KiB。`H3Settings.defaults()` 預設會省略此設定（`field_section_limit()` 會傳回 `Maybe.None`）。傳入 `0_u64` 會宣告一個有限的零位元組上限；超過 `QUIC_VARINT_MAX`（2⁶² − 1）的值則會傳回 `H3Error.SettingOutOfRange`。

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

在組態 `core.net.h3.client` 選項結構時，將傳回的設定傳給 `ClientOptions.default().with_settings(settings)`。`ClientOptions.default()` 預設帶有空的信任存放區（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒的 `idle_timeout`、10 秒的 `connect_timeout` 以及 `verify_hostname: true`；若需在可用時載入系統信任錨（trust anchors），請呼叫 `ClientOptions.with_system_trust()`。

### 建構 `H3Request` 並檢查 `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` 會建立一個 HTTPS GET 請求。若要攜帶擁有所有權的 `List<Byte>` 主體，請使用 `H3Request.post(authority, path, body)`，並鏈式呼叫 `with_header(name, value)` 加入一般標頭。`to_field_list()` 會優先輸出四個請求偽標頭（`:method`、`:scheme`、`:authority`、`:path`），接著依照插入順序輸出一般標頭。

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

在 `H3Response` 上，`status` 為 `UInt16`，`body` 為 `List<Byte>`，而 `headers` / `trailers` 則為 `List<QpackHeaderField>`。可使用 `H3Response.ok(body)` 或 `H3Response.status(code)` 搭配 `.with_header(name, value)` 來建構回應。

### `H3Client` 記憶體內外觀與連線恢復檢查 {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client 與 core.net.h3.client.H3Client 之比較"}

若需透過 QUIC 進行即時網路請求，請使用上方第一節的 `core.net.http3.client.Http3Client`。`core.net.h3.client.H3Client` 會解析對等端位址並準備一個記憶體內的 `H3Connection.new_client(opts.settings)`（公開 `authority()`、`peer_addr()` 與 `selected_alpn()`），但其 QUIC 傳送／接收傳輸掛鉤並未接線以進行對等端位元組交換 —— 呼叫 `send`、`get` 或 `post` 會等待直到 `opts.idle_timeout` 到期並回傳 `H3ClientError.Timeout`。

:::

`H3Client.connect(url_text, opts).await` 會驗證 `https` URL（對於任何其他協定配置則傳回 `H3ClientError.UnsupportedScheme`），並透過 `core.net.dns.resolve_async` 解析對等端位址（或直接剖析括號包覆的 IPv6 字面值）。`H3Client.connect_resumed(url_text, opts, session, early_data).await` 會先將 `early_data.len()` 與 `session.early_data_limit()` 進行比對，若超出上限則傳回 `H3ClientError.EarlyDataTooLarge`，否則才委派給 `connect`。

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

## 延伸閱讀 {#see-also}

- [HTTP/3 模組概覽](/zh-tw/docs/stdlib/net/http3/) — 錯誤碼與連線狀態機。
- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — 線路訊框編碼與 `SETTINGS` 常數。
- [QPACK](/zh-tw/docs/stdlib/net/http3/qpack) — 請求與回應標頭如何進行壓縮。
- [QUIC 用戶端](/zh-tw/docs/cookbook/quic-client) — 底層的 `QuicConnection` 傳輸層。
- [HTTP/3 伺服器](/zh-tw/docs/cookbook/h3-server) — 對應的伺服器端實作。
