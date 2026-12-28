---
sidebar_position: 5
title: 建置經驗證的 HTTP/3 服務
description: 端對端完整教學 —— 在純 Verum 的 Weft 與 HTTP/3 堆疊上進行 TLS 1.3 憑證設定、QUIC 伺服器繫結、請求處理、串流傳輸與可觀測性。
locale: "zh-tw"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/zh-tw/docs/tutorials/h3-service"
---

# 建置經驗證的 HTTP/3 服務 {#build-a-verified-http-3-service}

:::note{title="傳輸層覆蓋範圍"}
伺服器會在其 UDP 通訊端上接收加密的 QUIC 串流。信任該憑證的用戶端可以協商 `h3`、發送多個請求，並在每個請求串流上接收回應。
:::

**時間：75 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)、[HTTP/3 伺服器配方](/zh-tw/docs/cookbook/h3-server)、[精化型別模式](/zh-tw/docs/cookbook/refinements)。**

我們將建置 `tickr` —— 一個精簡的 HTTP/3 服務，提供健康檢查與 Prometheus 指標端點，以及經過驗證的訂閱端點。過程中我們將會：

- 產生自簽的 Ed25519 TLS 1.3 憑證並設定 `ServerOptions`。
- 繫結 `H3Server` 並透過 `H3Request` 與 `H3Response` 實作 `H3Handler`。
- 將訂閱主題建模為精化型別（而非原始字串）。
- 使用 `H3StreamingResponse`、`H3StreamWriter` 與 `H3DataSink` 實作串流回應本文。
- 使用 `WeftMetricsRegistry` 與 `MetricsLayer` 公開 Prometheus 指標，並透過 `WeftH3Server` 將 Weft 應用程式橋接至 HTTP/3。

整套堆疊皆為純 Verum 實作 —— 不依賴外部的 TLS 或 QUIC 函式庫。網路線上的每一個位元組都會經過 `core.net.tls13.handshake`、`core.net.quic.frame` 與 `core.net.h3.qpack`，並由 V1–V10 驗證定理提供背書。

## 快速開始 {#quick-start}

在接上 TLS 與 UDP 通訊端之前，先離線測試 `tickr` 的純粹 HTTP/3 路由處理函式與經精化的 `TopicName` 領域型別：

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

## 1. 建立專案骨架 {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`：

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

`core` 標準程式庫已內建於工具鏈中（`verum new` 預設亦會在 `[dependencies]` 下寫入 `stdlib = "0.1"` 以固定資訊清單版本，但 `core.*` 模組無須新增額外相依項目即可自動解析）。

## 2. 自簽憑證 {#2-self-signed-certificate}

產生以 Ed25519 簽署的 TLS 1.3 憑證與私鑰 —— 這是 Verum 的 TLS 1.3 交握（`core.net.tls13`）優先採用的預設簽章演算法：

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

這會產出 `tls/cert.pem`（單一憑證鏈）與 `tls/key.pem`（Ed25519 私鑰）。可使用 `openssl x509 -in tls/cert.pem -noout -text` 驗證 —— 簽章演算法會顯示 `ED25519`，且兩個 SAN 都會列在其中。在正式環境部署時，請透過 CA 簽發憑證（例如使用外部 ACME 用戶端），並以 `core.security.x509.credential.Certificate.from_pem_chain` 載入 PEM 憑證鏈。

## 3. 領域型別 {#3-domain-types}

訂閱以主題名稱定址。主題必須為 1 到 64 個位元組的小寫 ASCII 代稱（slug）—— 將其建模為精化型別，讓不合法的字串在邊界處即遭拒絕：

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

一旦建構出 `TopicName`，下游處理器便無須再次驗證 —— 精化條件會隨著型別一併傳遞。

## 4. 伺服器骨架 {#4-server-scaffold}

使用葉憑證優先（leaf-first）的 DER 憑證鏈（透過 `Certificate.from_pem_chain` 載入並以 `.der_bytes()` 轉換）與負責簽署 TLS 1.3 交握記錄的 `Heap<dyn CertSigner>` 建構 `ServerOptions`。透過這些選項，`H3Server.bind` 會開啟 UDP 通訊端：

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

## 5. 請求處理 {#5-request-handling}

可將同步回呼函式 `fn(H3Request) -> H3Response` 傳遞給 `server.run`。針對非同步處理器，請實作 `H3Handler.serve` 並將 `Heap<dyn H3Handler>` 傳遞給 `server.run_with`。

`H3Request` 會保持其欄位私有，並透過 `req.into_parts()` 轉移所有權（或透過 `req.body_bytes()` 借用酬載）。`H3Response` 提供 `H3Response.ok(body: List<Byte>)`、`H3Response.status(code: UInt16)` 以及可鏈式呼叫的 `.with_header(name: Text, value: Text)`：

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

## 6. 串流回應 {#6-streaming-responses}

:::caution{title="已緩衝的 H3Handler.serve 與串流的 H3StreamingResponse"}
`H3Handler.serve` 會回傳已緩衝的 `H3Response`，其擁有完整本文作為 `List<Byte>`。長生命週期或分塊傳送的本文 —— 例如 Server-Sent Events 或大型檔案下載 —— 請使用 `core.net.h3.streaming` 中的 `H3StreamingResponse`、`H3StreamWriter` 與 `H3DataSink`。該模組亦內建 `BytesWriter`（包裝具有所有權的 `List<Byte>`）與 `CallbackWriter`（從 `fn() -> Maybe<List<Byte>> + Send` 回呼函式拉取資料區塊）。
:::

實作 `H3StreamWriter` 以具備流量控制背壓的方式將 SSE 事件寫入 `H3DataSink`：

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

## 7. 背壓 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` 會回傳共享同一個位元組視窗的寫入器（`H3DataSink`）與傳輸層控制柄（`H3DataDrain`）。寫入器可透過 `write` 接受借用的切片、透過 `write_text` 接受 UTF-8 文字，或透過 `write_chunk` 接受具擁有權的位元組串列。當輸入超過可用額度時，寫入器會將前綴放入佇列並等待更多額度（credit）。

傳輸層會呼叫 `take_pending()` 依序取出佇列中的位元組。在將其寫入 QUIC 串流後，它會透過 `acknowledge(count)` 歸還額度。取消該 drain 或其 `CancellationToken` 會導致等待中的寫入器回傳 `Result.Err(H3Error.StreamCancelled)`。

Weft HTTP/3 配接器在發出串流回應時會使用這個視窗，並在寫入器回傳 `Result.Ok(())` 後發出尾端標頭（trailers）並關閉串流。

## 8. 可觀測性與 Weft 整合 {#8-observability-and-weft-integration}

指標透過 `core.net.weft.metrics` 收集：`WeftMetricsRegistry` 追蹤具名計數器（`counter`）與毫秒延遲直方圖（`histogram`），透過 `render_prometheus()` 輸出 Prometheus 文字格式，並透過 `counter_snapshot()` 與 `histogram_snapshot()` 提供決定性的快照。

當透過 HTTP/3 提供 Weft `Handler` 或 `Router` 服務時，請使用 `MetricsLayer` 包裝並掛載於 `WeftH3Server`（`core.net.weft.h3`）上：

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

線路層級的追蹤（trace）會透過 `core.tracing` 扇出 —— QUIC 封包處理、TLS 交握流程以及 QPACK 表格更新都會發出 span，無須在處理器程式碼中加入額外的儀器化程式碼。

## 9. 實際測試 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# 在另一個終端機中 —— 使用支援 HTTP/3 的 curl。
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

`--http3-only` 旗標會強制走 QUIC + HTTP/3 路徑。網路線上的每一個位元組都會經過 Verum 的純 Verum TLS 1.3、QUIC 與 QPACK 模組，這些模組均符合 RFC 9001 Appendix A 測試向量，可與標準 HTTP/3 用戶端互通。

## 10. 哪些已驗證，哪些尚未驗證 {#10-what-s-verified-what-isn-t}

具備定理覆蓋的協定不變式：

| 定理 | 證明內容 |
|------|----------|
| V1 | 對於相異標籤，`derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 世代計數器單調遞增，對等端差距 ≤ 1 |
| V3 | `AckRanges.insert(pn)` 保持不重疊且遞減 |
| V4 | PN 空間的 `next_pn > largest_acked` 恆成立 |
| V5 | NewReno 的 `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 不變式 |
| V6 | 作用中 CID 數量 ≤ `active_connection_id_limit` |
| V7 | 抗放大攻擊預算 ≤ 已接收位元組數的 3 倍 |
| V8 | AEAD 記錄 `seq` 在各方向上嚴格單調遞增 |
| V9 | 傳輸參數邊界（RFC 9000 §18.2） |
| V10 | X.509 憑證鏈驗證：非空且簽章邊（signature-edge）完整 |

作為應用程式作者，你仍須自行負責的部分：

- 主題與酬載結構描述（schema）驗證（精化型別能提供協助，而述詞由你定義）。
- 授權檢查（從 `core.context.standard` 注入 `using [Auth]`，或在處理器／中介軟體中執行存取檢查）。
- 若需持久化訂閱狀態，相關的儲存語意。

## 延伸閱讀 {#see-also}

- [HTTP/3 伺服器實戰指南](/zh-tw/docs/cookbook/h3-server) —— 本範例的精簡版本。
- [QUIC 封包](/zh-tw/docs/stdlib/net/quic/packets) —— 每個輸出位元組所遵循的線路格式。
- [TLS 1.3 交握](/zh-tw/docs/stdlib/net/tls/handshake) —— 首趟連線（first flight）執行的流程。
- [驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection) —— 上述定理的檢查方式。
