---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "RFC 8446、RFC 8449 與 RFC 8879 的純 Verum 實作，具備具型別交握階段、線性 HKDF 金鑰排程以及純 Verum X25519/Ed25519 原語。"
status: partial
status_detail: "代碼點子模組（alert、cipher_suite、named_group、sig_scheme、version）在直譯器下為 stable；傘狀 tls13、cert_compress、error、handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}、keyschedule.{derive_secret, hkdf_label, schedule}、record.{aead, content_type, fragment, plaintext} 與 session.state 測試套件具備直譯器部分涵蓋（partial）；原生 AOT 對等性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/zh-tw/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` 是 Verum 的純 Verum TLS 1.3 協定引擎（位於 `core/rings.toml` 中的 **Ring 5 — domain**）。它為高階 [`core.net.tls`](/zh-tw/docs/stdlib/net#tls-transport) 串流外觀（`TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`，以及支援 `SSL_CERT_FILE` 與平台 CA 憑證套件載入的 `SystemCerts`）提供底層支援，而無需外部 C TLS 程式庫。

## 選擇 TLS 1.3 層級 {#choosing-a-tls13-layer}

| 需求 | 模組 | 主要型別與進入點 |
| --- | --- | --- |
| 具備系統根 CA 的高階 TLS 用戶端／伺服器 Socket | [`core.net.tls`](/zh-tw/docs/stdlib/net#tls-transport) | `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor`、`SystemCerts` |
| 具型別的 sans-I/O 用戶端／伺服器工作階段（`Handshaking` → `Established` → `Closed`） | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Progress`、`ServerProgress` |
| 直接使用 RFC 8446 交握狀態機、擴充功能與 SNI 路由 | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`Tls13ClientConfig`、`ServerConfig`、`ExactMatchResolver` |
| 線性 HKDF 金鑰排程與交握記錄雜湊 | `core.net.tls13.keyschedule` | `EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| 記錄保護、分幀與密碼套件／具名群組／簽章協商 | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`、`TlsPlaintext`、`CipherSuite`、`NamedGroup`、`SignatureScheme` |
| 0-RTT 早期資料、工作階段票證與防重放保護 | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`、`ClientSession`、`ReplayCache`、`ReplayGuard` |

## 快速入門 {#quick-start}

無需開啟網路 Socket，即可協商 TLS 1.3 密碼套件並驗證 Ed25519 簽章能力：

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## 規格對齊 {#specification-alignment}

| 規格 | 標題 | 範圍 |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | 記錄層、交握狀態機、HKDF 金鑰排程、0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 線路層級追蹤對齊 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` 擴充功能 |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | 可擴充性 GREASE 輔助函式 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` 擴充功能與壓縮憑證訊息 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 金鑰排程衍生原語 |

Verum 中的 TLS 1.3 強調兩項結構性質：

1. **具型別的工作階段與交握階段** — `TlsClient<Phase>` 與 `TlsServer<Phase>` 在型別層級攜帶其生命週期階段（`Handshaking`、`Established`、`Closed`），且 `ClientSm` / `ServerSm` 將每個 RFC 8446 交握步驟編碼為明確的狀態變體。
2. **分階段金鑰排程與單調交握記錄** — `EarlySecret`、`HandshakeSecret`、`MasterSecret` 與 `TrafficSecret` 是消耗 `Transcript` 快照的不同型別，可防止跨階段的機密誤用。

## 模組對照表 {#module-map}

| 關注點 | 模組 | 關鍵型別與函式 |
| --- | --- | --- |
| 記錄層 | `core.net.tls13.record` | `AeadState`、`ContentType`、`TlsPlaintext`、`Tls13RecordError`、`HandshakeReassembler`、`seal_all` |
| 金鑰排程 | `core.net.tls13.keyschedule` | `SecretBytes`、`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`、`TrafficKeys` |
| 交握狀態機 | `core.net.tls13.handshake` | `ClientSm`、`ServerSm`、`ClientConfig`（`client_sm.Tls13ClientConfig` 的別名）、`ServerConfig`、`Transcript`、`HandshakeMessage` |
| 具型別工作階段 | `core.net.tls13.session` | `TlsClient<Phase>`、`TlsServer<Phase>`、`Handshaking`、`Established`、`Closed`、`Progress`、`ServerProgress` |
| 密碼套件 | `core.net.tls13.cipher_suite` | `CipherSuite`、`AeadKind`、`HashKind`、`select_server_suite` |
| 具名群組 | `core.net.tls13.named_group` | `NamedGroup`（`X25519`、`Secp256r1`、`Secp384r1`、`Secp521r1`、`X448`、`Ffdhe2048`…） |
| 簽章方案 | `core.net.tls13.sig_scheme` | `SignatureScheme`、`default_offer_list`、`is_valid_for_certificate_verify` |
| 擴充功能 | `core.net.tls13.handshake.extension` | `Extension`、`ExtensionContext`、SNI、ALPN、KeyShare、EarlyData、PostHandshakeAuthExt、QUIC TP |
| 警示與錯誤 | `core.net.tls13.{alert, error}` | `AlertRecord`、`AlertLevel`、`AlertDescription`、`TlsError` |
| 0-RTT 與恢復 | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`、`PskIdentity`、`OfferedPsks`、`ClientSession`、`ResumedSession`、`issue_post_handshake_ticket` |
| 防重放 | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`、`ReplayConfig`、`ReplayStats`、`ReplayGuard`、`NoReplayGuard` |
| SNI 路由 | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`、`ServerIdentity`、`ExactMatchResolver`、`SniResolveError` |
| 憑證壓縮 | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`、`CompressCertificate`、`CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` 與 RFC 8701 代碼點輔助函式 |

## 具型別工作階段流程 {#typed-session-flow}

使用應用程式 `TrustStore`、為 `ClientHello.random` 產生的全新 32 位元組 CSPRNG 值，以及提供的具名群組、密碼套件、簽章方案與 ALPN 協定來建構用戶端組態：

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` 會啟動交握並回傳 `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>`，其中攜帶外發的 `ClientHello` 交握位元組。將每個解碼後的對端交握訊息餵入 `progress(self, &inbound) -> Result<Progress, TlsError>`（會消耗目前的控制代碼）。在 `Progress.Continue` 或 `Progress.Done` 內回傳的工作階段上呼叫 `take_pending()` 一次，以排空排隊的外發交握位元組；最後一次用戶端傳輸會攜帶 `Finished`，記錄層會在傳送應用程式資料之前先使用用戶端交握流量金鑰加以保護（[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)）。

已建立的 `TlsClient<Established>` 或 `TlsServer<Established>` 公開了 `write(&mut self, data: &[Byte])` 與 `recv(&mut self, wire: &[Byte])`。`TlsServer<Closed>.connected_summary()` 會在已關閉伺服器的生命週期內借用協商摘要。X25519 金鑰交換與 Ed25519 簽章／驗證（`core.security.ecc.ed25519`）皆以純 Verum 執行，無須任何外部 C 密碼學程式庫。

## 金鑰排程（RFC 8446 §7.1） {#key-schedule-rfc-8446-7-1}

金鑰排程是一條線性的 HKDF 鏈，每個階段皆具有不同的型別，使跨階段的機密混淆在編譯期即遭拒絕：

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`、`HandshakeSecret`、`MasterSecret` 與 `TrafficSecret` 位於 `core.net.tls13.keyschedule.schedule`，並同時支援 `HashKind.Sha256` 與 `HashKind.Sha384`。

## 協定不變量 {#protocol-invariants}

模組架構在其型別與編解碼器之間強制執行下列核心 RFC 8446 不變量：

| 不變量 | 強制執行於 |
| --- | --- |
| 每個方向的 AEAD 序號計數器單調遞增，並在 `UInt64` 溢位時失效關閉 | `core.net.tls13.record.aead`（`AeadState`） |
| 每個記錄的 AEAD nonce 等於靜態 12 位元組 IV XOR 大端序 64 位元序號計數器（§5.3） | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` 彼此相異且非空；`CertificateVerify` 會拒絕 SHA-1 與 RSA PKCS#1 v1.5 | `core.net.tls13.sig_scheme` |
| 每個 `CipherSuite` 乾淨地映射至其 RFC 8446 `(AeadKind, HashKind)` 配對 | `core.net.tls13.cipher_suite` |
| `Transcript` 單調延伸，並在收到 HelloRetryRequest 時透過合成的 `message_hash` 重新播種（§4.4.1） | `core.net.tls13.handshake.transcript` |
| 降級哨兵（`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`）會中止遭降級的交握（§4.1.3） | `core.net.tls13.version` 與 `client_sm` |
| 輪替雙桶 Bloom 過濾器 `ReplayCache` 涵蓋含寬限重疊的完整新鮮度視窗（§8.2） | `core.net.tls13.handshake.zero_rtt_antireplay` |
| 針對 `Finished` 與 PSK 繫結器（binder）的固定時間 MAC 驗證 | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="機密緩衝區處理"}
`SecretBytes` 將 `List<Byte>` 包裝為具型別的機密載體；編譯器目前尚未在卸除（drop）時自動發出歸零指令，因此具有嚴格記憶體清除需求的呼叫端應在卸除敏感緩衝區前明確覆寫其內容。
:::

## 0-RTT 與工作階段恢復 {#0-rtt-and-session-resumption}

在收到用戶端的 `Finished` 後，伺服器可透過 `core.net.tls13.handshake.ticket_issuer` 發送一個或多個 `NewSessionTicket` 訊息。在已建立的用戶端上，`recv` 會透過 `last_post_handshake()` 公開最新的交握後事件。當它回傳 `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))` 時，請在處理下一個交握後訊息或呼叫 `close()`（該操作會轉換至 `TlsClient<Closed>`，其中不再公開 `last_post_handshake()`）之前取得該票證的所有權。

`TlsClient.new(config)` 一律會啟動全新的 1-RTT 交握；`TlsClient` 目前尚未公開可呈交已儲存票證並傳送早期應用程式資料的公開恢復用戶端建構子。伺服器端 PSK 驗證（`core.net.tls13.handshake.resume_verify.verify_offered_psks`）與 0-RTT 防重放（`ReplayCache` 輪替 Bloom 過濾器與單次使用票證追蹤）則可作為 sans-I/O 元件使用。

## 交握後驗證與 kTLS 卸載 {#post-handshake-authentication-ktls-offload}

- **交握後驗證（RFC 8446 §4.6.2）**：`core.net.tls13.handshake.extension` 模型化了 `Extension.PostHandshakeAuthExt` 線路擴充功能（ID 49），而 `core.net.tls13.handshake.messages` 則編碼／解碼 `CertificateRequest`（型別 13）。自動交握後用戶端重新驗證尚未串接至 `TlsClient`/`TlsServer`。
- **核心 TLS（kTLS）卸載**：kTLS 公開於串流包裝器 [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/zh-tw/docs/stdlib/net#tls-transport)，而非 `core.net.tls13.record` 內部。一旦在 Linux Socket 上完成 TLS 1.3 交握，`enable_ktls` 便會將協商後的流量金鑰安裝至核心 Socket，使後續讀寫將 AEAD 卸載給核心執行，同時將交握、金鑰更新與警示邏輯保留在 Verum 中。

## 深入探索頁面 {#deep-dive-pages}

- [交握狀態機（RFC 8446 §4）](/zh-tw/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` 演進、交握訊息、交握記錄折疊、HRR 重新播種、`Finished` MAC、`CertificateVerify` 與恢復票證驗證。
- [擴充功能（RFC 8446 §4.2）](/zh-tw/docs/stdlib/net/tls/extensions) — 擴充功能目錄，包含線路佈局、承載上下文、GREASE、PSK、早期資料與 QUIC 傳輸參數。
- [金鑰排程（RFC 8446 §7）](/zh-tw/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`、`Derive-Secret`、早期／交握／主金鑰衍生、流量金鑰與 `KeyUpdate` 輪替。
- [記錄層（RFC 8446 §5）](/zh-tw/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`、內部明文填補、`AeadState` 封裝／解封、nonce 建構與 `HandshakeReassembler`。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.tls13`（傘狀模組） | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` 與 `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## 另請參閱 {#see-also}

- [`core.net.tls`](/zh-tw/docs/stdlib/net#tls-transport) — 高階 `TlsStream`、`TlsConfig`、`TlsConnector`、`TlsAcceptor` 與 `enable_ktls`。
- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — QUIC 在 `CRYPTO` 訊框中承載 `core.net.tls13.handshake`。
- [`core.net.h3`](/zh-tw/docs/stdlib/net/http3/) — 透過 ALPN 協商並疊加於 QUIC 之上的 HTTP/3。
- [`core.security`](/zh-tw/docs/stdlib/security/overview) — X.509 `TrustStore.verify`、AEAD、橢圓曲線與 HKDF 原語。
