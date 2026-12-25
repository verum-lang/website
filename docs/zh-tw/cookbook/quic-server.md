---
title: "QUIC 伺服器"
description: "編碼 QUIC 伺服器傳輸參數並檢視監聽器 API。"
locale: "zh-tw"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/zh-tw/docs/cookbook/quic-server"
---

# QUIC 伺服器 {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` 接收一條由葉憑證優先（leaf-first）排列的 DER 憑證鏈（`List<List<Byte>>`）以及一個 `Heap<dyn CertSigner>`。請實作來自 `core.net.tls13.handshake.server_sm` 的 `CertSigner` 協定，以選擇 TLS 簽章演算法（`scheme(&self) -> SignatureScheme`）並對 CertificateVerify 輸入進行簽章（`sign(&self, scheme, signed_input)`）。讀取所通告的傳輸參數並不會呼叫簽章金鑰。若要在不依賴憑證的情況下獨立檢視伺服器通告，請使用 `TransportParams.server_defaults()`。

針對 PEM 憑證鏈，`core.security.x509.credential` 中的 `Certificate.from_pem_chain` 會保留憑證區塊的原始順序。

## 伺服器通告 {#server-advertisement}

`opts.transport_params()` 會借用傳輸參數以傳遞給 `core.net.quic.transport_params.encode`。伺服器預設會授與對端 10 MiB 的連線接收視窗，以及每條串流 1 MiB 的接收視窗；同時通告雙向與單向各 128 條串流、30 秒閒置逾時，以及 4 個啟用連線 ID 的上限。使用 `opts.with_alpn(protocols)`（`List<List<Byte>>`）即可設定伺服器的 ALPN 偏好順序。

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

編碼後的預設伺服器通告佔用 53 個位元組。

## 監聽連線 {#listening}

`QuicServer.bind(addr, opts).await` 會透過 `SocketAddr.from_text` 解析 `addr`。當位址解析失敗或 UDP 監聽器傳輸層不可用時，高階介面會回傳 `QuicServerError.Bind`。在沒有已繫結監聽器的情況下，`accept().await` 會回傳 `QuicServerError.Closed`，而 `accept_loop(handler)` 則會持續驅動 `accept()` 直至收到 `QuicServerError.Closed`。已繫結的監聽器傳輸層與已完成的 TLS 交握，是成功接受連線與建立串流的前置條件。

## 可觀測性 {#observability}

在負責收集量測資料的元件中維護一個 `EndpointStats`。在每條連線結束時將其最終快照合併一次，並在作用中連線數量變更時更新 `active_connections` 量表。

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

將端點快照傳遞給 `core.net.quic.stats_prometheus` 中的 `render_endpoint`，即可產生適用於 metrics 回應的 Prometheus 文字格式輸出。

## 延伸閱讀 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — 模組參考手冊。
- [傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params) — 伺服器在 EncryptedExtensions 中所通告的內容。
- [TLS 1.3 交握](/zh-tw/docs/stdlib/net/tls/handshake) — 驅動每次交握的伺服器具型別狀態機。
