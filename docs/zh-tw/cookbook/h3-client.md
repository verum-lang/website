---
title: HTTP/3 用戶端
description: '在純 Verum QUIC 堆疊之上使用 `core.net.h3.client.H3Client` 設定 HTTP/3 用戶端設定、請求與回應。'
locale: "zh-tw"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/zh-tw/docs/cookbook/h3-client"
---

# HTTP/3 用戶端 {#http-3-client}

HTTP/3 訊息與訊框（frame）API 會直接操作 QUIC 串流位元組。`H3Client` 會解析對等端位址，並在記憶體內的 `H3Connection` 中將初始的 HTTP/3 控制與 QPACK 單向串流排入佇列，而其 QUIC 網路傳輸的傳送／接收掛鉤（hooks）目前尚未接線以進行對等端位元組交換。以下範例涵蓋如何設定用戶端選項與組態、建構請求，以及在記憶體中檢查回應。

## 設定欄位區段上限 {#configure-a-field-section-limit}

宣告對等端傳送的未壓縮欄位區段上限為 32 KiB。`H3Settings.defaults()` 預設會省略此設定（`field_section_limit()` 會傳回 `Maybe.None`）。傳入 `0_u64` 會宣告一個有限的零位元組上限；超過 `QUIC_VARINT_MAX`（`2⁶² − 1`）的值則會傳回 `H3Error.SettingOutOfRange`。

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

在建立用戶端之前，請將傳回的設定傳給 `ClientOptions.default().with_settings(settings)`。`ClientOptions.default()` 預設帶有空的信任存放區（`TrustStore.empty()`）、ALPN `[b"h3"]`、30 秒的 `idle_timeout`、10 秒的 `connect_timeout` 以及 `verify_hostname: true`；若需在可用時載入系統信任錨（trust anchors），請呼叫 `ClientOptions.with_system_trust()`。

## 建立請求 {#build-a-request}

`H3Request.get(authority, path)` 會建立一個 HTTPS GET 請求。若要攜帶擁有所有權的 `List<Byte>` 主體，請使用 `H3Request.post(authority, path, body)`，並鏈式呼叫 `with_header(name, value)` 來加入 `content-type` 或其他標頭欄位。`to_field_list()` 會優先輸出四個請求偽標頭（`:method`、`:scheme`、`:authority`、`:path`），接著依照插入順序輸出一般標頭。

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

在 `H3Client` 上呼叫 `send(&req).await` 會將請求排入下一個用戶端雙向串流，並持續輪詢直到收到回應或 `idle_timeout` 逾時為止。便利方法 `get(path).await` 與 `post(path, content_type, body).await` 會重複使用從連線 URL 解析出來的 authority。

## 讀取回應 {#read-a-response}

可直接讀取 `H3Response` 的公開欄位：`status` 為 `UInt16`，`body` 為擁有所有權的 `List<Byte>`，而 `headers` 與 `trailers` 則為 `QpackHeaderField` 值（包含 `name` 與 `value` 文字）的列表。當重複的欄位名稱具順序意義時，請依照列表順序迭代。空的 `trailers` 列表代表該回應沒有尾隨欄位區段（trailing field section）。

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

建構回應時，可使用 `H3Response.ok(body)` 建立狀態碼為 `200_u16` 的回應，或使用 `H3Response.status(code)` 明確指定狀態碼。使用 `with_header(name, value)` 附加標頭。在將回應傳遞給 `H3Connection.send_response` 之前，您可以先設定 `body` 與 `trailers`。請參閱 [HTTP/3 模組概覽](/zh-tw/docs/stdlib/net/http3/)。

## 傳輸與連線恢復 {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` 會解析 `https` URL（對於任何其他協定配置則傳回 `H3ClientError.UnsupportedScheme`），透過 `core.net.dns.resolve_async` 解析對等端位址（或直接剖析括號包覆的 IPv6 字面值），並建立一個記憶體內的 `H3Connection.new_client(opts.settings)`。您可以透過 `authority()`、`peer_addr()` 與 `selected_alpn()` 檢查解析後的狀態。

`H3Client.connect_resumed(url_text, opts, session, early_data).await` 會先將 `early_data.len()` 與 `session.early_data_limit()` 進行比對，若超出上限則傳回 `H3ClientError.EarlyDataTooLarge`，否則才委派給 `H3Client.connect`。傳送請求、接收對等端回應以及確認 early-data 是否被接受，皆需要附加 QUIC 串流傳輸層；若未附加，則 `send`、`get` 與 `post` 會等待直到 `opts.idle_timeout` 到期並傳回 `H3ClientError.Timeout`。欄位區段上限會獨立於連線票證（ticket）的 early-data 上限來控制 HTTP/3 標頭大小。

## 錯誤 {#errors}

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

`H3Layer(_)` 包裝了 RFC 9114 §8.1 錯誤模型——請參閱 [HTTP/3 錯誤目錄](/zh-tw/docs/stdlib/net/http3/)。

## 延伸閱讀 {#see-also}

- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — `H3Client` 所發出的線路層（wire layer）。
- [QPACK](/zh-tw/docs/stdlib/net/http3/qpack) — 請求標頭如何進行壓縮。
- [`core.net.quic.api.QuicClient`](/zh-tw/docs/cookbook/quic-client) — 底層的傳輸層。
