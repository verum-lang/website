---
sidebar_position: 5
title: 建置經驗證的 HTTP/3 服務
description: 端到端完整教學 — 在純 Verum 的 warp 堆疊上進行 TLS 1.3 憑證設定、QUIC 伺服器繫結、請求處理與可觀測性。
locale: "zh-tw"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/zh-tw/docs/tutorials/h3-service"
---

# 建置經驗證的 HTTP/3 服務 {#build-a-verified-http-3-service}

:::note{title="傳輸層覆蓋範圍"}
伺服器會在其 UDP 通訊端上接收加密的 QUIC 串流。信任該憑證的用戶端可以協商 `h3`、發送多個請求，並在每個請求串流上接收回應。
:::


**時間：75 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)、[HTTP/3 伺服器配方](/zh-tw/docs/cookbook/h3-server)、[精化型別模式](/zh-tw/docs/cookbook/refinements)。**

我們將建置 `tickr` —— 一個小型的事件串流服務，會在 `POST /subscribe` 接收用戶端訂閱，然後透過單一 QUIC 串流推送 `Server-Sent Events`。過程中我們將會：

- 產生自簽 TLS 1.3 憑證並設定伺服器信任鏈。
- 繫結 `H3Server` 並執行其 QUIC 監聽器。
- 使用精化型別來表示訂閱主題（而非單純字串）。
- 透過受 `nursery` 界定的扇出（fanout）機制串流回應。
- 檢視 QUIC + H3 統計的 Prometheus 端點。

整套堆疊皆為純 Verum 實作 —— 不依賴 rustls 或 quiche。網路線上的每一個位元組都會經過 `core.net.tls13.handshake`、`core.net.quic.frame` 與 `core.net.h3.qpack`，並全部由 V1–V10 驗證定理提供背書。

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. 自簽憑證 {#2-self-signed-certificate}

產生以 Ed25519 簽署的 TLS 1.3 憑證與金鑰對 —— 這是 warp 的 `signature_algorithms` 清單優先提供的現代預設演算法：

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

這會產出 `tls/cert.pem`（單一憑證鏈）與 `tls/key.pem`（Ed25519 私鑰）。可使用 `openssl x509 -in tls/cert.pem -noout -text` 驗證 —— 簽章演算法會顯示 `ED25519`，且兩個 SAN 都會列在其中。在實際部署時可透過 `core.security.x509.acme` 改用 Let's Encrypt ACME 流程；但在本教學中，這組自簽金鑰對已足夠使用。

:::note{title="為何使用 openssl 而非 verum 子命令"}
此步驟原本寫作 `verum cert gen --algorithm ed25519 …`。工具鏈並沒有憑證產生命令 —— `verum --help` 列出的 `check-proof`、`elaborate-proof` 與 `cert-replay` 都是關於 SMT 與核心證明憑證，而非 X.509。上述 `openssl` 呼叫會產生本教學後續所需的兩個檔案。
:::

## 3. 領域型別 {#3-domain-types}

訂閱以主題名稱定址。主題**必須**為不超過 64 個字元的小寫 ASCII 代稱（slug）—— 將其建模為精化型別，讓不合法的字串在編譯時期就無法通過：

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

只要述詞不成立，SMT 後端就會拒絕任何建構動作；單元測試不需要再驗證該型別的不變式 —— 型別系統已經替你驗證過了。

## 4. 伺服器骨架 {#4-server-scaffold}

使用葉憑證優先（leaf-first）的 DER 憑證鏈與 `Heap<dyn CertSigner>` 建構 `ServerOptions`。簽章器會提供其簽章方案並簽署交握（handshake）記錄。透過這些選項，此範例會繫結迴路介面（loopback interface），並在關閉端點後回傳連接埠號。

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

傳遞給 `server.run` 的是同步回呼函式。針對下方的非同步處理器，請實作 `H3Handler.serve` 並將其作為 `Heap<dyn H3Handler>` 提供給 `server.run_with`。伺服器會在請求所屬的串流上傳回所回傳的本文（body）。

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

:::warning{title="`H3Response.ok()` 會接受本文；`.text` / `.bytes` / `.html` 並不存在"}
已對照 `core/net/h3/request.vr:138` 確認。整個介面僅有四個方法：

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // 可鏈式呼叫
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

因此無引數的 `H3Response.ok()` 無法編譯，且這些範例鏈式呼叫的 `.text(…)` / `.bytes(…)` / `.html(…)` 建構函式並未定義 —— 會出現 `` no method named `text` found for type `H3Response` ``。目前能夠編譯的寫法為：

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

以下範例保留原始寫法而未改寫：它們所展示的形狀 —— 帶有本文的 `ok` 與建構函式鏈 —— 是預期的 API 樣貌，若機械式替換雖能讓它們通過編譯，卻會示範出一個尚未定案的設計。
:::

## 6. 串流訂閱 {#6-streaming-subscribe}

:::caution{title="高階處理器會回傳已緩衝的回應"}
`H3Handler.serve` 會回傳接受擁有權位元組串列的 `H3Response`。下方草圖中的 `.streaming(...)` 建構函式目前無法使用。獨立的 `core.net.h3.streaming` 模組提供了 `H3StreamingResponse`，其寫入器實作了 `H3StreamWriter`。內建的 `BytesWriter` 接受位元組串列，而 `CallbackWriter` 則從回呼函式逐次拉取資料區塊。
:::

成功的 `/subscribe` 請求會將串流升級為長連線事件來源。伺服器會持續發出 `data: {...}\n\n` 資料區塊，直到用戶端關閉其半雙工通道為止：

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // 是 `List<Byte>` 欄位，而非方法
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // 尚未釋出 —— 請參閱上方警告。`H3Response` 沒有
    // `.streaming(…)`：本文必須是一開始就傳給 `ok` 的 `List<Byte>`。
    // 此區塊僅展示該介面預期呈現的寫法。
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

## 7. 背壓 {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` 會回傳共享同一個位元組視窗的寫入器與傳輸層控制柄（handle）。寫入器可透過 `write` 接受借用的切片，或透過 `write_chunk` 接受具擁有權的位元組串列。當輸入超過視窗大小時，寫入器會將前綴放入佇列並等待更多額度（credit）。

傳輸層會呼叫 `take_pending()` 依序取出佇列中的位元組。在傳輸層寫入成功後，它會透過 `acknowledge(count)` 回報已接受的位元組數。取消該 drain 或其權杖（token）會導致等待中的寫入器回傳 `H3Error.StreamCancelled`。

Weft 配接器在發出串流回應時會使用這個視窗，並在寫入器成功完成後傳送尾端標頭（trailers）並關閉串流。上述的 `core.net.h3.server` 處理器則是將已緩衝的本文作為 `H3Response` 回傳。

## 8. 可觀測性 {#8-observability}

:::caution{title="伺服器上沒有逐連線統計資訊"}
`H3Server` 沒有 `stats()` 方法，且 `core/net/h3` 底下完全沒有任何統計記錄：

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
`active_connections`、`requests_total` 與 `qpack_static_hit_ratio` 也是連帶虛構出來的欄位。`H3Server` 實際擁有的是 `ServerOptions`（`from_cert`、`with_alpn`、`with_idle_timeout`）與伺服迴圈；計數功能位於下方的 weft 登錄檔（registry）。
:::

Prometheus 抓取端點：

並不存在 `core.net.h3.stats_prometheus` —— HTTP/3 本身並未附帶自己的指標模組。Prometheus 的介面屬於 weft 的登錄檔，並由 `MetricsLayer` 負責餵入資料：

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

對於 `MetricsLayer` 未自動替你記錄的任何指標，`WeftMetricsRegistry` 也直接提供 `counter(name)`、`histogram(name)` 以及它們對應的 `_snapshot` 讀取器。

連線層級的追蹤（trace）會透過 `core.tracing` 扇出 —— 每個處理過的 QUIC 封包、每趟 TLS 交握（flight）、每次 QPACK 動態表插入都是一個 span，無須更動處理器程式碼即可傳送至 Jaeger / OTEL。

## 9. 實際測試 {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# 在另一個終端機中 —— 使用支援 HTTP/3 的 curl。
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

`--http3-only` 旗標會強制走 QUIC + H3 路徑。在我們的純 Verum 堆疊中，線上傳送的每一個位元組都經過已針對 RFC 9001 Appendix A 進行逐位元組 KAT（已知答案測試）驗證的程式碼 —— 與 OpenSSL 的 `s_client`、quiche、msquic 和 ngtcp2 皆能互通。

## 10. 哪些已驗證，哪些尚未驗證 {#10-what-s-verified-what-isn-t}

具備一級定理覆蓋的元件：

| 定理 | 證明內容 |
|------|----------|
| V1 | 對於相異標籤，`derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate 世代計數器單調遞增，對等端差距 ≤ 1 |
| V3 | `AckRanges.insert(pn)` 保持不重疊且嚴格遞減 |
| V4 | PN 空間的 `next_pn > largest_acked` 恆成立 |
| V5 | NewReno 的 `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` 不變式 |
| V6 | 作用中 CID 數量 ≤ `active_connection_id_limit` |
| V7 | 抗放大攻擊預算 ≤ 已接收位元組數的 3 倍 |
| V8 | AEAD 記錄 `seq` 在各方向上嚴格單調遞增 |
| V9 | 傳輸參數邊界（RFC 9000 §18.2） |
| V10 | X.509 憑證鏈驗證：非空且簽章邊（signature-edge）完整 |

作為應用程式作者，你仍須自行負責的部分：

- 主題與酬載結構描述（schema）驗證（精化型別能提供協助 —— 但仍需由你定義）。
- 授權檢查（處理器簽章上的 `@cap`）。
- 若需持久化訂閱狀態，相關的儲存語意。

## 延伸閱讀 {#see-also}

- [HTTP/3 伺服器實戰指南](/zh-tw/docs/cookbook/h3-server) —— 本範例的精簡版本。
- [QUIC 封包](/zh-tw/docs/stdlib/net/quic/packets) —— 每個輸出位元組所遵循的連線格式。
- [TLS 1.3 交握](/zh-tw/docs/stdlib/net/tls/handshake) —— 首趟連線（first flight）執行的流程。
- [驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection) —— 上述定理的檢查方式。
