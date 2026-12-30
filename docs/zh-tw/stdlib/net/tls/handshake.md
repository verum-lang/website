---
sidebar_position: 2
title: "TLS 1.3 交握 (RFC 8446 §4)"
description: "具型別狀態的用戶端與伺服器端交握狀態機、訊息佈局、交握記錄摺疊與工作階段票證驗證。"
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} 與傘狀 tls13 測試套件皆已在直譯器下通過；core-tests/net/tls13/handshake/client_sm 仍為 unverified，且原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/zh-tw/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 交握 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` 定義了 TLS 1.3 交握的訊息、編解碼器、交握記錄雜湊（transcript hash）以及用戶端／伺服器端狀態機。用戶端透過 `ClientSm.on_handshake` 消耗每一個已解碼的交握訊息，並回傳下一個狀態連同 `StepOutput`（或 `TlsError`）。

## 快速入門 {#quick-start}

建構並驗證用於工作階段恢復的 TLS 1.3 預共享金鑰（PSK）身分識別項目：

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## 具型別狀態機 {#typed-state-machine}

`ClientSm` 的每個分支皆持有處理下一個合法交握訊息所需的確切狀態：

```verum
// 每個分支皆帶有 `Sm` 後綴，使和型別變體不會與底層的狀態記錄型別衝突。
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

- `ClientSm.start()` 會從 `LocalDhePool` 取得臨時金鑰對。提供自訂金鑰產生的應用程式可將 `&mut dyn DhePool` 傳遞給 `start_with_key_pool`。`DheKeyPair.from_x25519_secret` 會從呼叫端提供的新鮮私鑰推導出公鑰部分。
- `ServerConfig.new` 接受葉憑證優先（leaf-first）的 DER 憑證鏈、`Heap<dyn CertSigner>`、`Heap<dyn DhePool>`、接受的 `NamedGroup` 值、ALPN 偏好設定以及 `CipherSuite` 值。每次交握都會抽取新鮮的 `ServerHello.random`，並向已設定的金鑰池請求專屬的臨時金鑰對。
- `ServerSm` 消耗一個 `ClientHello`、發出伺服器飛航訊息（`ServerHello`、`EncryptedExtensions`、`Certificate`、`CertificateVerify`、`Finished`），並在轉換至已連線工作階段前驗證用戶端的 `Finished`。

:::note{title="動態 CertSigner 控制代碼的直譯器備註"}
直譯器目前在釋放最後一個指向動態實作 `CertSigner` 之具備所有權控制代碼時會回報錯誤。
:::

## 交握訊息表 {#handshake-message-table}

| 型別代碼 | 訊息 | 模組 | RFC 8446 章節 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash`（合成 HRR 摘要） | `handshake.transcript` | §4.4.1 |

每個交握訊息皆使用共通的 4 位元組包裝標頭：

```text
[msg_type u8] [length u24] [body ...]
```

長度前綴輔助函式（`handshake.codec` 中的 `vec_u8`、`vec_u16`、`vec_u24`）會在輸出緩衝區中預留前綴空間，並在同步寫入器閉包回傳後回填長度；主體超過前綴位寬時會回傳 `CodecError.Overflow`，而失敗的寫入器會將已寫入的位元組保留在緩衝區中。

### PSK 要約與 SNI 解析 {#psk-offers-and-sni-resolution}

- **PSK 要約（`handshake.psk`）**：透過 `PskIdentity.new(identity, age)`（1–65,535 位元組）建構每個身分識別，並使用 `OfferedPsks.new(identities, binders)` 組裝要約。`encode_binders` 為每個 32–255 位元組的繫結器（binder）輸出 1 位元組長度。空要約、短於 32 位元組的繫結器或數量不符皆會以 `CodecError.InvalidValue` 失敗。
- **SNI 解析（`handshake.sni_resolver`）**：使用 `with_exact(host, identity)`、`with_wildcard(pattern, identity)`（模式必須以 `*.` 開頭）與 `with_default(identity)` 設定 `ExactMatchResolver`，並透過 `ServerIdentity.new(chain, signer)` 將葉優先憑證鏈與簽署器配對。精確主機名稱優先於單標籤萬用字元，萬用字元又優先於預設身分；未匹配或缺少名稱會產生 `SniResolveError.NoMatch` 或 `SniResolveError.NoSniProvided`。

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // 中繼盒相容性（TLS 1.2）
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

由 `ClientSm` 填入並在 `ServerHello` 上驗證的中繼盒（middlebox）相容性要求（`encode_client_hello` 會依傳入的欄位原樣寫入）：

- `legacy_version` 一律為 `0x0303`；TLS 1.3（`0x0304`）是在 `supported_versions` 擴充功能中協商。
- `legacy_compression_methods` 一律為 `[0x00]`。
- `legacy_session_id` 由伺服器於 `legacy_session_id_echo` 中回傳。

## `ServerHello`、`HelloRetryRequest` 與降級哨兵 {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` 與 `HelloRetryRequest` 共用相同的傳輸佈局。伺服器透過將 `ServerHello.random` 設為 `"HelloRetryRequest"` 的固定 32 位元組 SHA-256 摘要（RFC 8446 §4.1.3）來發出重試訊號：

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

請使用 `is_hello_retry_request(&server_hello)` 區分 HRR 與一般 `ServerHello`。

依據 RFC 8446 §4.1.3，支援 TLS 1.3 的伺服器在協商 TLS 1.2 或 1.1 時，會在 `ServerHello.random` 尾端置入一個 8 位元組哨兵：

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` 會偵測任一哨兵並以 `TlsError.ProtocolVersion` 中止連線。

## 交握記錄雜湊（§4.4.1） {#transcript-hash-4-4-1}

`Transcript` 從 `ClientHello1` 起累積每一個交握訊息位元組。`Transcript.snapshot()` 回傳一個具備所有權的 `List<Byte>`（`HashKind.Sha256` 為 32 位元組，`HashKind.Sha384` 為 48 位元組），且不會變更運行中的雜湊器狀態。遇到 `HelloRetryRequest` 時，`Transcript.reseed_for_hrr()` 會以一個填入合成 `message_hash` 分幀的新執行個體取代運行中的雜湊器：

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC（§4.4.4） {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` 為寫入端的交握流量密鑰（`client_handshake_traffic_secret` 或 `server_handshake_traffic_secret`）。兩個狀態機皆會驗證精確摘要長度，並以常數時間比較 `verify_data`。在驗證用戶端的 `Finished` 後，`ServerSm` 會將協商後的工作階段分享給其完成輸出，使應用程式流量密鑰在狀態機釋放後依然可用。

## `Certificate` 與 `CertificateVerify`（§4.4.2–§4.4.3） {#certificate-and-certificateverify-4-4-2-4-4-3}

處理完伺服器的 `Certificate` 訊息後，`WaitCertVerify.received_certificate()` 會借用已解析的葉憑證，而 `received_chain_der()` 則依傳輸順序借用原始 DER 項目。直到 `CertificateVerify`、信任鏈／主機名稱驗證以及 `Finished` 皆成功為止，對等端身分認證才算完成；`StepOutput.is_connected()` 會回報交握何時完成。

若要編碼伺服器憑證鏈，請將葉優先的 DER 項目傳遞給 `CertificateMessage.server_chain`，其會輸出空的請求上下文與空的逐項擴充功能。

`CertificateVerify` 簽署以下內容：

```text
64 * 0x20 (ASCII 空白)
|| context_string
|| 0x00
|| Transcript-Hash(包含 Certificate 為止的所有訊息)
```

上下文（context）字串分別為 `"TLS 1.3, server CertificateVerify"`（伺服器至用戶端）與 `"TLS 1.3, client CertificateVerify"`（用戶端至伺服器）。依據 RFC 8446 §4.4.3，SHA-1 與 RSA PKCS#1 v1.5 在 `CertificateVerify` 中皆屬禁用；`SignatureScheme.is_valid_for_certificate_verify()` 會強制執行此規則。

## 完整 1-RTT 飛航流程 {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [可選的 ChangeCipherSpec 中繼盒相容性訊息]
-> Finished
-> (應用程式資料)

<- NewSessionTicket * N
```

## 交握後訊息與票證恢復 {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate`（§4.6.3）**：透過 `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)` 輪替應用程式流量金鑰。
- **`NewSessionTicket`（§4.6.1）**：`core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` 接受無號 Unix 時間戳記（秒）作為最後一個引數，使用新鮮的作業系統熵在加密票證內部驗證生命週期、年齡遮罩、核發時間與早期資料限制（熵取得失敗時採取失敗關閉），並以 `IssueError.Ticket(TicketError.MalformedTicket)` 拒絕 `lifetime_seconds > 604_800`（7 天）（生命週期為 `0` 表示停用恢復）。
- **用戶端恢復狀態（`handshake.resumption`）**：`client_session_from_nst` 建構一個記錄本機單調接收時間的 `ClientSession`；`offer_identity(now)` 計算不透明身分識別與混淆後的票證年齡。
- **伺服器端 PSK 驗證（`handshake.resume_verify`）**：`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` 回傳 `Result<ResumedSession, ResumeVerifyError>`，並公開 `selected_identity()`（以 0 起算的索引）與 `early_data_limit()`。年齡偏差超過 10 秒時仍允許進行早期資料上限為零的 1-RTT 恢復；僅有身分識別索引 `0` 可接收早期資料，且伺服器仍須強制執行重放防護（`core.net.tls13.handshake.zero_rtt_antireplay`）。繫結器不符會以 `ResumeVerifyError.BinderMismatch` 失敗，而過期、未來日期或舊版未經認證的票證則會被略過。

## 另請參閱 {#see-also}

- [`core.net.tls13` 概覽](/zh-tw/docs/stdlib/net/tls/) — 模組對照表與一致性狀態。
- [擴充功能 (RFC 8446 §4.2)](/zh-tw/docs/stdlib/net/tls/extensions) — 載體上下文與傳輸格式。
- [金鑰排程 (RFC 8446 §7)](/zh-tw/docs/stdlib/net/tls/keyschedule) — 密鑰衍生鏈。
- [記錄層 (RFC 8446 §5)](/zh-tw/docs/stdlib/net/tls/record-layer) — AEAD 分幀與 `HandshakeReassembler`。
