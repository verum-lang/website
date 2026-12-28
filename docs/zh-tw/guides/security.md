---
sidebar_position: 6
title: 安全性
description: 建構安全的 Verum 程式——以及需要注意的事項。
locale: "zh-tw"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/zh-tw/docs/guides/security"
---

# 安全性 {#security}

Verum 的型別系統與驗證管線從根本上消除了整類安全漏洞。本指南將綜覽相關工具與殘餘風險。

:::caution{title="本指南的建議內容，與目前建置版本的執行狀態"}

下表列出各個密碼學原語目前可用的執行階層。

| 本指南建議 | 目前建置版本的狀態 |
|---|---|
| ML-DSA 簽章、ML-KEM-768 金鑰交換 | 位於 `core.security.pq` 的純 Verum FIPS 203 / 204 / 205 實作（請依個別演算法確認目標執行階層）。 |
| X25519 金鑰交換 | 公鑰推導與共享密鑰計算可於直譯器中執行。這些公開呼叫的原生編譯可能會在固定陣列降階階段中止。 |
| HKDF、HMAC、SHA-2 | 純 Verum 實作；已在直譯器下驗證；原生 AOT 執行仍存在固定陣列降階限制。 |
| AES-128 / AES-256 區塊加密 | 已在 Tier 0 與 Tier 1 AOT 上通過 FIPS-197 測試向量驗證。 |
| ChaCha20、Poly1305 與各 AEAD 模式 | 純 Verum 實作；已在直譯器下驗證；原生 AOT 執行仍存在固定陣列降階限制。 |

因此，關於 AEAD 的建議在設計上成立，但目前僅能在 `verum run` 下執行。在針對下表任何一列進行規劃之前，請先查閱 [`security/overview`](/zh-tw/docs/stdlib/security/overview)——該頁面記載了每個原語的實測狀態，並會隨著缺陷修復而持續更新。

:::

## Verum 透過建構方式消除的漏洞類型 {#what-verum-prevents-by-construction}

| 漏洞類別 | 防護機制 |
|---|---|
| 釋放後使用（Use-after-free） | [CBGR（基於權能與世代的參考）](/zh-tw/docs/language/cbgr)世代檢查 |
| 重複釋放（Double-free） | CBGR 追蹤目前的世代值 |
| 空指標解參考 | 無 `null`；`Maybe<T>` 強制處理缺值 |
| 緩衝區溢位 | 邊界檢查索引；精化型別證明索引位於範圍內 |
| 整數溢位 | 顯式的 `checked_*` / `saturating_*` / `wrapping_*` API |
| 讀取未初始化記憶體 | `MaybeUninit<T>` + 逃逸檢查 |
| 型別混淆 | 具名型別（nominal types）；必須顯式轉型 |
| 資料競爭（Data race） | `Send` / `Sync` 於編譯期強制執行緒安全性 |
| Shell 指令注入攻擊 | `sh#"..."` 自動跳脫插值引數；`Command.new(...).arg(...)` 避開 Shell 剖析 |
| SQL / HTML 注入攻擊 | 參數化查詢 API（`core.database`）與顯式 HTML 編碼器（預設 CLI 管線僅針對 `json#` 與 `sh#` 執行剖析期檢查） |
| 反序列化不匹配 | 顯式 `Deserialize` 實作搭配精化型別 |
| 未經驗證的使用者輸入 | 精化型別強制於邊界處進行驗證 |

## 仍需工程紀律把關的領域 {#what-still-requires-discipline}

- **密碼學正確性** —— 請使用 [`core.security`](/zh-tw/docs/stdlib/security/overview)
  下經過嚴格審查的標準程式庫密碼學原語：以 [`aead`](/zh-tw/docs/stdlib/security/aead)
  進行認證加密、[`ecc`](/zh-tw/docs/stdlib/security/ecc) 進行 X25519 金鑰交換、[`pq`](/zh-tw/docs/stdlib/security/pq)
  進行 ML-KEM / ML-DSA 運算、[`kdf`](/zh-tw/docs/stdlib/security/kdf) 進行 HKDF。切勿自行實作密碼學原語——選錯模式或截斷驗證標籤會造成災難性的安全性削弱。
- **常數時間（Constant-time）程式碼** —— 編譯器預設不保證抗旁通道攻擊。標準程式庫的密碼學原語在建構上即為常數時間執行，而比對任何機密位元組時，都必須強制使用 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle)。切勿在自己的程式碼中依據機密位元組進行條件分支。
- **供應鏈信任** —— 關於 cog 簽章與安全公告，請參閱[信任模型](/zh-tw/docs/tooling/cog-packages#trust-model)。
- **資源耗盡** —— 透過記憶體、開啟的檔案描述符（FD）或任務佇列發動的阻斷服務（DoS）攻擊。請使用有界通道、號誌（semaphore）與 `nursery` 限制。
- **商業邏輯臭蟲** —— 驗證能證明*你所寫的規格*；如果規格本身就寫錯了，證明也無能為力。請將經過驗證的程式碼與完善的測試搭配使用。

## 實務檢查清單 {#practical-checklist}

### 輸入 {#inputs}

- 所有外部輸入皆應透過顯式 `Deserialize` 實作搭配精化型別進行剖析，或針對任意 JSON 結構使用 `Data` 搭配顯式驗證。
- 透過 `core.text.regex` 顯式驗證正規表示式（預設 CLI 管線不會自動執行 `rx#` 驗證）。
- 透過 `core.database` 使用參數化查詢，而非將未受信任的文字內插至 SQL 字串中。
- 透過 `Command.new(...).arg(...)` 或 `sh#"..."` 標籤字面值（會自動跳脫內插值）執行 Shell 指令——絕不進行字串串接。
- 在渲染 HTML 前顯式跳脫未受信任的文字。

### 常數時間檢查與機密清除範例 {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### 驗證／授權 {#authentication-authorisation}

- 敏感操作必須要求 `using [Auth]`——杜絕全域驗證狀態。
- 使用受能力限制的型別：例如對於絕不能進行寫入的檢視操作，使用 `Database with [Read]`。
- [`security.labels`](/zh-tw/docs/stdlib/security/labels) 提供執行期分類標籤與顯式比對功能。請在應用程式策略中落實標籤比對的結果；單純將值包裝在 `Labeled<T>` 中並不會自動限制該值的流向。

- 工作負載身分識別（K8s / 多叢集 / 多雲環境）——
  [`security.spiffe`](/zh-tw/docs/stdlib/security/spiffe) 提供基於 SPIFFE-ID 且支援自動輪替的 mTLS。

### 機密資訊 {#secrets}

- 確保機密資訊不會出現在日誌或公開回應中。執行期的 `Labeled<T>` 標籤並不會讓記錄器自動拒絕輸出敏感資料。
- 對於持有金鑰材料的型別，請實作 `Drop`，並在釋放前使用 [`core.subtle.zeroize`](/zh-tw/docs/stdlib/subtle)（位元組切片使用 `secure_zero`，`Text` 使用 `secure_zero_text`）將緩衝區歸零。
- 從專用的機密儲存服務拉取機密資訊，而非使用環境變數：透過 [`security.secrets`](/zh-tw/docs/stdlib/security/secrets) 介接 HashiCorp Vault、AWS Secrets Manager 或 GCP Secret Manager。
- 在無法取得專用儲存服務時，使用環境變數優於磁碟上的明文檔案；使用容器機密（container secrets）則優於環境變數。

### 密碼學 {#crypto}

- **認證加密** —— 請使用 AEAD 層：[AES-128/256-GCM 或 ChaCha20-Poly1305](/zh-tw/docs/stdlib/security/aead)。切勿使用原始 AES 或原始 ChaCha20——它們缺乏完整性認證。
- **數位簽章** —— 後量子簽章請使用 [ML-DSA（後量子）](/zh-tw/docs/stdlib/security/pq)；傳統與既有系統互通請使用純 Verum 實作的 [Ed25519 與 ECDSA-P256](/zh-tw/docs/stdlib/security/ecc)。
- **金鑰交換** —— 將 [X25519](/zh-tw/docs/stdlib/security/ecc) 與 [ML-KEM-768](/zh-tw/docs/stdlib/security/pq) 搭配用於後量子混合（PQ-hybrid）模式，這是 TLS 1.3 / QUIC 的預設選擇。
- **金鑰衍生函式（KDF）** —— 從高熵初始金鑰材料（IKM）衍生金鑰時，請使用 [HKDF-SHA-256 / -SHA-384 / -SHA-512](/zh-tw/docs/stdlib/security/kdf)。[Argon2id 介面](/zh-tw/docs/stdlib/security/auth-primitives#argon2id-support)可驗證設定檔參數，但衍生函式目前會回傳 `PasswordHashError.UnsupportedBackend`。
- **訊息鑑別碼（MAC）** —— Cookie 簽章與權杖 MAC 的預設正確選擇是 [HMAC-SHA-256](/zh-tw/docs/stdlib/mac)。驗證標籤時務必使用 `constant_time_eq`，切勿使用 `==`。
- **絕不要**在未先將記憶體歸零的情況下，於 `[Byte; N]` 與其他型別之間進行 `unsafe` 轉型。

### 網路 {#network}

- **僅支援 TLS 1.3。** Verum 位於 [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) 的純 Verum TLS 堆疊在設計上僅支援 1.3；不存在 `tls12_fallback` 旗標。用戶端會偵測 `ServerHello.random` 中的 RFC 8446 §4.1.3 降級哨兵值（`"DOWNGRD\x01"` / `"DOWNGRD\x00"`），並以 `ProtocolVersion` 中止連線。
- 明確載入系統信任庫：`ClientOptions.with_system_trust()`（H3）或 `QuicClientOptions.with_system_trust()`——兩者皆會包裝 `TrustStore.system()`，並在 macOS / Windows 後端失敗時提供決定性的備援，回退至空的信任庫。
- 憑證釘選（Certificate pinning）：透過 `TrustStore.from_der(&[...])` 從已釘選的 DER 憑證鏈建構 `TrustStore`，並在你的 TLS 1.3 交握 `ClientConfig` 上進行設定（請注意，目前 `ClientOptions` 與 `QuicClientOptions` 的 `trust` 與 `verify_hostname` 欄位仍為私有，僅公開 `with_system_trust()` 作為公開的信任建構方法）。
- 主機名稱驗證——在 `ClientOptions` / `QuicClientOptions` 內部預設啟用（`verify_hostname: true`），透過 RFC 6125 §6.4 SAN 比對進行驗證。**不支援** CN 備援比對（已棄用）。
- [QUIC](/zh-tw/docs/stdlib/net/quic/) 在路徑驗證完成前，具有上限為已接收位元組數 3× 的防放大攻擊限制（§21.1）；無須額外設定——該限制直接強制實作於 `path.vr` 中。
- 限制傳入連線速率：使用 `Semaphore` 控管並行連線數，並使用漏桶（leaky bucket）限制單一 IP 吞吐量。

### 並行處理 {#concurrency}

- 使用搭配 `on_error: cancel_all` 的 `nursery` 來限制任務樹的範圍。
- 使用有界通道（`bounded(N)`）來限制佇列深度。
- 避免可變的共享狀態；優先採用訊息傳遞（message-passing）。
- `@verify(static)` 會在編譯期捕獲違反 `Send` / `Sync` 的情況。

### FFI {#ffi}

- 每個 `extern "C"` 區塊都必須附帶邊界契約（`requires`、`ensures`、`memory_effects`、`thread_safe`、`errors_via`、`@ownership`）。
- 輸入指標：驗證非空指標，並對長度進行邊界檢查。
- 輸出指標：若在發生錯誤時提前返回，先將緩衝區歸零。
- 跨邊界傳遞的字串：使用 `Text.from_utf8`——它回傳 `Result<Text, Utf8Error>`，使無效輸入成為一個必須由你處理的值。

### 驗證 {#verification}

- 安全關鍵程式碼：使用 `@verify(thorough)`。
- 安全性關鍵引理：使用帶有證明項（proof term）的 `@verify(certified)`。
- 在 CI 中針對任何涉及密碼學、身份驗證或原始記憶體操作的模組強制執行 `@verify(certified)`。

## 稽核 {#auditing}

```bash
verum audit                      # 依據安全公告資料庫掃描相依套件
verum analyze --context          # 檢視每個函式的能力上下文曝露面
verum analyze --escape           # 參考階層分佈
verum analyze --refinement       # 精化與驗證覆蓋率
verum analyze --all              # 單次執行所有分析項目
verum smt-stats                  # 檢視上次建置的求解器路由統計
```

## 回報安全漏洞 {#reporting-vulnerabilities}

若發現 Verum 本身的安全性問題，請將概念驗證（PoC）寄送至 `security@verum-lang.org`。團隊遵循 90 天協調揭露政策（coordinated-disclosure policy）。

## 延伸閱讀 {#see-also}

- **[安全性標準程式庫](/zh-tw/docs/stdlib/security)** —— 標籤、區域。
- **[工具鏈 → cog 套件 → 信任](/zh-tw/docs/tooling/cog-packages#trust-model)** —— 供應鏈信任。
- **[驗證 → thorough 策略](/zh-tw/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** —— 求解器交叉驗證。
- **[FFI](/zh-tw/docs/language/ffi)** —— 邊界契約。
