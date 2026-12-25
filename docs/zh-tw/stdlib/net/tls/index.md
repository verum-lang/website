---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: RFC 8446 + RFC 8449 + RFC 8879 的純 Verum 實作，具備具型別交握階段、精化證明之交握記錄，以及經 SMT 檢查的工作階段不變量。
locale: "zh-tw"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/zh-tw/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

一個純 Verum 實作的 TLS 1.3，以完全具型別、經精化驗證的管線為高階 [`core.net.tls`](/zh-tw/docs/stdlib/net#tls-transport) 串流外觀（`TlsStream`、`TlsConfig` 以及支援 `SSL_CERT_FILE` 與平台 CA 憑證套件載入的 `SystemCerts`）提供底層支援。此模組遵循下列規格：

| 規格 | 標題 | 範圍 |
|------|-------|-------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | 記錄層、交握、金鑰排程、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 位元組層級 KAT 覆蓋 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `max_fragment_length` 擴充功能 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | 與 brotli / zstd 壓縮的互通性 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 金鑰排程基元 |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | 供 QUIC 0-RTT 交叉參考 |

Verum 中的 TLS 1.3 設計相較於線路鏡像式實作有兩項刻意的不同之處：

1. **具型別的交握階段** — 工作階段值將其交握狀態作為型別參數攜帶。從 `Handshaking` 轉換到 `Established` 是一次型別轉換，而非執行期檢查。
2. **作為相依參數的交握記錄雜湊** — 每個交握訊息皆以其必須附加至的前綴雜湊進行索引，因此交握記錄不相符的錯誤（例如 Lucky-13 類型）會成為編譯期錯誤，而非執行期的協定中止。

## 模組對照表 {#module-map}

| 關注點 | 模組 | 關鍵型別 |
|---------|--------|-----------|
| 記錄層 | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| 金鑰排程 | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| 交握驅動器 | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| 具型別工作階段 | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| 密碼套件 | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| 具名群組 | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| 簽章方案 | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| 擴充功能 | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| 警示訊息 | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / 工作階段恢復 | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| 交握後驗證 | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, CertificateRequest 觸發器 |
| 防重放 | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, 布隆過濾器 + 撞擊暫存器 |
| kTLS 接手 | `core.net.tls13.record.ktls` | Linux 5.x 核心卸載記錄層 |

## 具型別工作階段流程 {#typed-session-flow}

使用應用程式信任存放區、新鮮的 32 位元組 CSPRNG 值作為 `ClientHello.random`，以及要提供的群組、密碼套件、簽章方案與 ALPN 協定，來建構用戶端設定。

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` 會啟動交握，並回傳交握中的工作階段及其出站 ClientHello 位元組。將一個已解碼的交握訊息傳遞給 `progress`。在 `Progress.Continue` 或 `Progress.Done` 回傳的工作階段上呼叫 `take_pending()`。它會一次性移轉已排入佇列的交握訊息。最後的用戶端飛航訊息包含 Finished。記錄層在傳送應用程式資料之前，必須先使用用戶端交握流量金鑰保護該訊息。[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

已建立的用戶端或伺服器端會公開 `write` 與 `recv`。`TlsServer<Closed>.connected_summary()` 會於已關閉伺服器端的生命週期內借出協商摘要。X25519 金鑰共用推導（`verum.x25519.scalar_mult`）與 Ed25519 簽署/驗證（`core.security.ecc.ed25519`）皆可在沒有外部 C 密碼學程式庫的情況下執行。

## 金鑰排程 (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

金鑰排程是一條線性的 HKDF 鏈。每次推導都是獨立的函式，因此對密鑰標錯標籤（例如從 `server_handshake_secret` 推導 `c hs traffic` 密鑰）會在編譯期被型別系統攔截：

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

三個進入點（`early_secret`、`handshake_secret`、`master_secret`）屬於不同的型別；`derive_secret` 則對雜湊（`Sha256`、`Sha384`）進行模組參數化。

## 精化契約 (V1–V9) {#refinement-contracts-v1-v9}

在型別層級編碼並由 `verum verify` 解除的不變量：

| # | 不變量 | 模組 |
|---|-----------|--------|
| V1 | 記錄序號單調遞增（依方向） | `record` |
| V2 | AEAD nonce = 靜態 IV xor 序列計數器 (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` 相異且非空 | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` 符合雜湊種類（TLS 1.3 元組不變量） | `cipher_suite` |
| V5 | 交握記錄雜湊單調延伸 | `handshake.transcript` |
| V6 | 交握後驗證的 CertificateRequest 允許於 0 個或多個位置出現 | `handshake.post_handshake_auth` |
| V7 | 防重放 `(psk_id, ClientHello hash)` 視窗永不縮減 | `handshake.zero_rtt_antireplay` |
| V8 | 警示層級（`Warning`/`Fatal`）窮舉描述列舉型別 | `alert` |
| V9 | 金鑰更新邊界 ≥ 機密性限制 | 與 QUIC `key_update` 共用 |

每個不變量在 `vcs/specs/L2-standard/net/tls13/` 下皆有對應的定理檔案。這些證明依賴於 HKDF 針對其 RFC 5869 規格所建立的公理化（可透過 `verum audit --framework-axioms` 檢視）。

## 0-RTT / 工作階段恢復 {#0-rtt-resumption}

伺服器端在收到用戶端的 Finished 之後即可傳送 NewSessionTicket。在已建立的用戶端上，`recv` 會透過 `last_post_handshake()` 提供最新的交握後事件。當該事件為 `NewSession(ticket)` 時，呼叫端即擁有該票證。請在處理下一個交握後訊息或關閉工作階段之前將其取出。`close` 會清除此事件。[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` 會啟動一個全新的交握。呈現已儲存的票證並傳送早期應用程式資料需要一個恢復用用戶端建構器，而公開 API 目前並未提供此建構器。

伺服器端必須強制執行防重放防護。`zero_rtt_antireplay` 依據 RFC 8446 §8 提供兩種策略 — 一次性票證（首次使用即銷毀）與針對 `(psk_id, ClientHello-hash)` 的布隆過濾器去重。

## 交握後驗證 (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` 讓伺服器端得以在交握完成後的任意時間點簽發 `CertificateRequest`。具型別的工作階段攜帶了一個幽靈參數 `HasClientAuth`，一旦用戶端傳送其交握後的 `Certificate` 訊息，該參數便會翻轉，讓應用層得以在精化型別的上下文中斷言 `client.is_authenticated()`。

## kTLS 卸載 {#ktls-offload}

`core.net.tls13.record.ktls` 公開了一個 Linux 5.x 核心卸載記錄層：一旦交握完成，`TlsClient<Established>` 便可透過 `setsockopt(TLS_TX)` / `setsockopt(TLS_RX)` 將其流量金鑰交給核心。隨後的 `write`/`read` 接著便會直接走純粹的 `TcpStream` I/O — 由核心套用 AEAD。這在資料平面上省去了一次記憶體複製，且不會削弱 TLS 1.3 狀態機的保證（交握、金鑰更新、警示訊息與交握後驗證全部保留在 Verum 中）。

## 測試 {#testing}

- 位元組層級 RFC 8448 追蹤測試：`vcs/specs/L2-standard/net/tls13/rfc8448_*.vr`（§3、§4、§5、§6、§7）。
- 警示訊息測試演練了兩種層級下的每一個警示描述。
- 防重放快取單元測試模擬了 10⁶ 筆項目的布隆過濾器並驗證誤判率。

## 深入探討頁面 {#deep-dive-pages}

- [交握狀態機 (RFC 8446 §4)](/zh-tw/docs/stdlib/net/tls/handshake) — 具型別狀態的用戶端/伺服器端推進、所有 10 種交握訊息、交握記錄雜湊摺疊 + HRR 重新植入、Finished MAC、CertificateVerify 上下文。
- [擴充功能 (RFC 8446 §4.2)](/zh-tw/docs/stdlib/net/tls/extensions) — 完整目錄與線路佈局：SNI、ALPN、key_share、supported_versions、PSK、early_data、signature_algorithms(_cert)、cookie、status_request、record_size_limit、quic_transport_parameters。
- [金鑰排程 (RFC 8446 §7)](/zh-tw/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label、Derive-Secret、early → handshake → master 鏈、V1/V2 定理。
- [記錄層 (RFC 8446 §5)](/zh-tw/docs/stdlib/net/tls/record-layer) — TLSPlaintext 外層標頭、TLSInnerPlaintext、AEAD 封裝/開啟、nonce 建構、V8 單調性。

## 另請參閱 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — QUIC 透過 CRYPTO 訊框使用 `tls13.handshake`；其 `session` 介面獲得重複使用。
- [`core.net.h3`](/zh-tw/docs/stdlib/net/http3/) — 經 ALPN 協商的 HTTP/3 建構於其上。
- [`core.security`](/zh-tw/docs/stdlib/security/overview) — 憑證鏈驗證（`TrustStore.verify(...)`）以及金鑰排程所使用的加密/AEAD/KDF 基元。

## 狀態 {#status}

`core.net.tls13` 實作了 RFC 8446 1-RTT 與 0-RTT 交握狀態機、HKDF 金鑰排程、HelloRetryRequest、伺服器端交握後驗證、防重放快取（布隆過濾器與撞擊暫存器策略）、記錄保護，以及 Linux kTLS 卸載，並由純 Verum 的 X25519 與 Ed25519 基元提供底層支援。

`core.net.tls13` 各子模組在直譯器中的一致性覆蓋率為部分支援，且公開的 `TlsClient` API 尚未公開用於呈現已儲存票證與早期應用程式資料的恢復用用戶端建構器。請檢視 `core-tests/INVENTORY.md` 以取得各子模組的一致性狀態，並參閱 `vcs/specs/L2-standard/net/tls13/` 以檢視 RFC 8448 已知答案追蹤與經 SMT 解除的精化定理（`V1`、`V2`、`V8`）。

整個模組的安全規範強制執行了常數時間密鑰比對、釋放時將密鑰位元組緩衝區歸零、協定降級防範、平台 CSPRNG 熵來源、0-RTT 重放防護，以及格式錯誤輸入之拒絕。
