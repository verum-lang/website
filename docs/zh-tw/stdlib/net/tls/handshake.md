---
sidebar_position: 2
title: TLS 1.3 交握 (RFC 8446 §4)
description: 具型別狀態的用戶端與伺服器端交握狀態機、訊息佈局，以及交握記錄雜湊摺疊。
locale: "zh-tw"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/zh-tw/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 交握 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` 定義了 TLS 1.3 交握的訊息與狀態。用戶端透過 `ClientSm.on_handshake` 消耗每一個已解碼的交握訊息，並回傳下一個狀態或 TLS 錯誤。

## 具型別狀態機 {#typed-state-machine}

用戶端狀態攜帶了處理下一個訊息所需的資料。

```verum
// 每個分支皆帶有 `Sm` 後綴 — 裸名稱為狀態記錄型別，
// 而和型別的分支不得與它們衝突。
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

`ClientSm.start()` 會從 `LocalDhePool` 取得臨時金鑰對。擁有自有臨時金鑰來源的應用程式，可以將 `DhePool` 傳遞給 `start_with_key_pool`。`DheKeyPair.from_x25519_secret` 會從呼叫端提供的新鮮私鑰推導出公鑰部分。用戶端會傳送每個公開金鑰共用 (public share)，並保留相符的私鑰部分以供 ServerHello 使用。選用 X25519 時，QUIC 用戶端能發出包含 TLS ClientHello、其 32 位元組隨機數與 32 位元組 X25519 公開金鑰共用的 Initial 飛航封包 (Initial flight)。此路徑可在直譯器中直接從原始碼與序列化位元組碼執行。

`ServerConfig.new` 接收一個葉憑證優先 (leaf-first) 的 DER 憑證鏈、一個 `Heap<dyn CertSigner>`、一個 `Heap<dyn DhePool>`、接受的群組、ALPN 偏好設定以及密碼套件。每次伺服器端交握都會抽取新鮮的 `ServerHello.random`。使用共用原則的連線會共用同一個簽署器，並向已設定的金鑰池請求專屬的臨時金鑰對。金鑰池上的鎖定範圍僅涵蓋該次請求。

`ServerSm` 會等待 ClientHello、產生其回應飛航訊息，並在回報已建立連線的工作階段前驗證用戶端的 Finished 訊息。

## 交握訊息表 {#handshake-message-table}

| 型別代碼 | 訊息 | 模組 | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | 同上 | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | 同上 | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | 同上 | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | 同上 | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | 同上 | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | 同上 | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | 同上 | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | 同上 | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | 同上 | [`handshake_roundtrip`](#references) |
| 254 | `message_hash`（合成訊息，§4.4.1） | 同上 | [`derive_secret_label_bytes`](#references) |

每個訊息都使用共通的 4 位元組包裝器進行編碼：

```
[msg_type u8] [length u24] [body ...]
```

[`handshake_roundtrip`](#references) 針對所有 10 個發出的變體演練了往返編碼 → 解碼測試。

編碼器會在輸出中預留長度欄位，並在主體編碼成功後回填。失敗的寫入器會保留已附加的位元組。對於前綴而言過大的主體會回傳 `CodecError.Overflow`。公開函式 `vec_u8`、`vec_u16` 與 `vec_u24` 需要同步寫入器。

針對 PSK 提供內容，請使用 `PskIdentity.new(identity, age)` 建構每個身分，再將身分與對應的繫結器傳遞給 `OfferedPsks.new`。兩個建構器皆回傳 `Result<..., CodecError>`。身分包含 1–65,535 個位元組。`encode_binders` 會為每個 32–255 位元組的繫結器寫入 1 位元組的長度。空的提供內容、短於 32 位元組的繫結器，或身分與繫結器數量不符，皆會以 `CodecError.InvalidValue` 遭到拒絕。

使用 `with_exact(host, identity)`、`with_wildcard(pattern, identity)` 與 `with_default(identity)` 設定來自 `core.net.tls13.handshake.sni_resolver` 的 `ExactMatchResolver`。每個方法都會回傳已設定的解析器；萬用字元樣式必須以 `*.` 開頭，否則 `with_wildcard` 會維持解析器不變。`ServerIdentity.new(chain, signer)` 將葉憑證優先的憑證鏈與簽署後端結合在一起。精確主機名稱優先於萬用字元（萬用字元會比對單一非空標籤）。預設值則涵蓋未比對到或缺席的名稱。沒有相符項目或預設值的解析器會回傳 `SniResolveError.NoMatch` 或 `SniResolveError.NoSniProvided`。

直譯器目前在釋放動態實作之 `CertSigner` 的最後一個具所有權控制代碼時會回報錯誤。

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← 中間盒相容性 (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

內建於編碼器中的中間盒穿越注意事項：

- `legacy_version` 永遠為 `0x0303`；真實版本位於 `supported_versions` 擴充功能中。
- `legacy_compression_methods` 永遠為 `[0x00]`。
- `legacy_session_id` 會由伺服器端在其 `legacy_session_id_echo` 中回傳；典型值為 32 位元組。

## ServerHello 與 HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello 與 HRR 共用相同的線路形狀。伺服器端藉由將 `random` 欄位設為 `"HelloRetryRequest"` 的固定 32 位元組 SHA-256 雜湊值來發出「請求重試」訊號（RFC 8446 §4.1.3）：

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

用戶端偵測方式：將收到的隨機數與 `HRR_RANDOM` 進行逐位元組精確比對。伺服器端必須發出此確切數值；請參閱 [`hrr_random_sentinel`](#references)。

## 降級哨兵值 (§4.1.3) {#downgrade-sentinel-4-1-3}

支援 TLS 1.3 的伺服器若被迫協商為 1.2，必須將 `ServerHello.random` 的最後 8 個位元組設為哨兵值：

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

支援 1.3 的用戶端在 1.2 ServerHello 中偵測到任一哨兵值時，會以 `TlsError.ProtocolVersion` 中止連線。請參閱 [`version_codepoints`](#references)。

## 交握記錄雜湊 (§4.4.1) {#transcript-hash-4-4-1}

單一執行中的雜湊器會累積從 `ClientHello1` 到目前時間點的每一個交握訊息位元組。`Transcript.snapshot()` 會回傳一個具所有權的 `List<Byte>`（SHA-256 為 32 位元組，SHA-384 為 48 位元組）。密碼套件的 `HashKind` 實作了 `Clone`。複製該選擇器可保留演算法以供交握記錄與金鑰排程使用。當交握記錄繼續接收更多訊息時，呼叫端仍可保留或修改快照。HelloRetryRequest 會以合成的 `message_hash` 記錄重新植入 (reseed) 交握記錄。

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` 會以全新雜湊器取代現有雜湊器，並饋入 4 位元組前綴 + `Hash(CH1)`。請參閱 [`transcript_surface`](#references)。

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` 是目前階段*寫入端*的流量密鑰（用戶端 Finished 使用 `client_handshake_traffic_secret`，伺服器端 Finished 則使用 `server_handshake_traffic_secret`）。Finished 交握訊息的主體即為 `verify_data`，除了標準的 4 位元組交握包裝器外沒有額外框架。

兩個交握狀態機皆會檢查 MAC 是否具有協商的雜湊長度，並以常數時間比對其位元組。在有效的用戶端 Finished 之後，伺服器端狀態機與其完成輸出會共用已協商的工作階段。即使在狀態機被釋放後，該輸出仍保留用戶端與伺服器端應用程式流量密鑰。

請參閱 [`finished_mac`](#references) 與 [`finished_encode_kat`](#references)。

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

收到伺服器端 Certificate 訊息後，`WaitCertVerify.received_certificate()` 會借用已剖析的葉憑證，而 `received_chain_der()` 會以線路順序借用原始的 DER 項目。在此階段，對等端僅呈現了這些位元組。驗證對等端仍需要 CertificateVerify、信任鏈與主機名稱檢查，以及 Finished 驗證。`StepOutput.is_connected()` 會回報某個步驟是否產生了已建立的連線。

若要編碼伺服器端 Certificate 訊息，請將 DER 項目依預期順序傳遞給 `CertificateMessage.server_chain`。編碼器會發出空的請求上下文與空的每項目擴充功能清單。

簽章係針對以下內容進行計算：

```
64 × 0x20 (空白填補)
|| context_string
|| 0x00
|| Transcript-Hash(截至並包含 Certificate)
```

上下文字串：

- `"TLS 1.3, server CertificateVerify"`（伺服器端 → 用戶端）
- `"TLS 1.3, client CertificateVerify"`（用戶端 → 伺服器端，mTLS）

`CertificateVerify` 訊息攜帶：

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3 禁止將 SHA-1 與 PKCS#1 v1.5 用於 CertificateVerify；僅允許使用 RSA-PSS、ECDSA-SHA2 與 Ed25519/Ed448 方案。`SignatureScheme.is_valid_for_certificate_verify()` 會強制執行此規則。

## ClientHello → Finished 往返流程 {#clienthello-finished-round-trip}

完整 1-RTT 飛航流程（無 HRR、無恢復）：

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease extensions]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [others]
← Certificate
← CertificateVerify
← Finished

→ [選用的 ChangeCipherSpec 中間盒虛擬封包]
→ Finished
→ (application data)

← NewSessionTicket × N   (伺服器端可能會延遲傳送)
```

RFC 8448 附錄 A 固定了此流程的位元組精確交握記錄 — 請參閱 [`rfc8448_simple_1rtt`](#references)。附錄 B 涵蓋恢復 / 0-RTT 變體；附錄 C 涵蓋 HRR 變體。

## 交握後程序 {#post-handshake}

- **KeyUpdate (§4.6.3)：** 請求金鑰輪替；對等端應該 (SHOULD) 以其自身的 KeyUpdate 回應。雙方透過 `HKDF-Expand-Label(current, "traffic upd", "", len)` 推導下一世代流量密鑰。V2 定理會解除單調性義務（請參閱 [`v2_key_update_theorem`](#references)）。
- **NewSessionTicket (§4.6.1)：** 伺服器端核發繫結至主密鑰的恢復材料；可能攜帶 `early_data` 擴充功能，宣告用於 0-RTT 的 `max_early_data_size`。
- **CertificateRequest (§4.6.2)：** 交握後相互驗證 — 用戶端的 `post_handshake_auth` 擴充功能於 ClientHello 時選擇啟用。

`core.net.tls13.handshake.ticket_issuer` 函式 `issue_post_handshake_ticket` 與 `issue_post_handshake_tickets` 接收一個無號的 Unix 時間戳記（秒）作為其最後一個引數。伺服器端會將該時間戳記儲存於加密的票證中。每張票證都會為其存活時間隱蔽器與 nonce 使用新鮮的作業系統隨機性。一旦發生作業系統熵失敗，核發程序便會在回傳任何票證前停止。用戶端在建立工作階段時，會以單調的 `Instant` 記錄其本機接收時間。

`client_session_from_nst` 會從收到的 `NewSessionTicket` 建立一個用戶端工作階段。在該工作階段上呼叫 `offer_identity(now)` 會產生其不透明身分與目前的遮罩存活時間。核發者會在加密的票證中驗證存留期、存活時間遮罩、核發時間與早期資料限制。最大存留期為七天。零存留期則會停用恢復功能。

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` 會回傳 `Result<ResumedSession, ResumeVerifyError>`，其中 `selected_identity()` 提供以 0 為基底的選定身分索引，而 `early_data_limit()` 提供早期資料位元組限制。超過十秒的存活時間差異仍允許進行早期資料限制為零的 1-RTT 恢復。只有第一個提供的身分能接收早期資料。伺服器端在接受 0-RTT 前仍需要其部署環境的重放防護。選定票證上不相符的繫結器會以 `ResumeVerifyError.BinderMismatch` 導致交握失敗。驗證器會略過已過期的票證、未來的核發時間，以及未攜帶已驗證存留期的較舊票證格式。

## 參考資料 {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
