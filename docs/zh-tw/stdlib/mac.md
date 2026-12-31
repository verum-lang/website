---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "含金鑰的訊息驗證碼 —— HMAC-SHA-{256, 384, 512, 1} 與 Poly1305 一次性驗證器。"
status: partial
status_detail: "純 Verum 實作的 HMAC 與 Poly1305。core-tests/mac/hmac 與 core-tests/mac/poly1305 中的直譯器一致性測試套件已驗證 RFC 4231（SHA-256/384/512）、RFC 2202（SHA-1）、RFC 8439 §2.5.2（Poly1305）、串流分塊一致性、長金鑰預雜湊，以及固定時間 verify 的正／負向檢查；原生 AOT 一致性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/zh-tw/docs/stdlib/mac"
---

# `core.mac` — 訊息驗證碼（含金鑰） {#core-mac-message-authentication-codes-keyed}

**Ring 1.5（`byte-primitive`）— 純 Verum 含金鑰訊息驗證碼**

**訊息驗證碼（Message Authentication Code，MAC）**透過共享秘密金鑰與訊息計算出固定大小的標籤，同時證明**真實性（authenticity）**（由金鑰持有者建立）與**完整性（integrity）**（在傳輸過程中未遭竄改）。

| 原語 | 秘密？ | 公開驗證者？ | 典型用途 |
|---|---|---|---|
| 雜湊（`core.hash.crypto`） | 無 | 任何人 | 內容識別、承諾（commitments） |
| MAC（`core.mac`） | 共享金鑰 | 僅限金鑰持有者 | Cookie、API 權杖、HKDF/PBKDF2、AEAD 標籤 |
| 簽章（`core.security.ecc`、`core.security.sig`） | 私密簽章金鑰 | 任何持有公開金鑰者 | 憑證、發行版本簽章、JWT RS/EdDSA |

`core.mac` 內建兩個 MAC 家族：

- **[HMAC](#hmac)**（`core.mac.hmac`）— 基於 SHA-256、SHA-384、SHA-512 與舊版 SHA-1 的通用含金鑰雜湊。適用於任意金鑰長度，且可跨多則訊息重複使用。預設請選擇 **HMAC-SHA-256**。
- **[Poly1305](#poly1305)**（`core.mac.poly1305`）— `ChaCha20Poly1305` 內部使用的快速 16 位元組**一次性**驗證器。一把 Poly1305 金鑰絕不可驗證超過一則訊息。

## 選擇 MAC 原語 {#choosing-a-mac-primitive}

| 需求 | API | 標籤大小 | 金鑰紀律 |
|---|---|---|---|
| 通用訊息驗證（Cookie、Webhook、API 權杖、HKDF） | `hmac_sha256` / `verify_hmac_sha256`（`HmacSha256`） | `32` 位元組 | 任意長度的可重複使用共享金鑰（預設選擇） |
| 在單一長期金鑰下的高頻簽章／驗證 | `PreparedHmacSha256` | `32` 位元組 | 一次性預先吸收內外填充區塊；請將該值視為秘密材料 |
| 寬輸出 MAC 或 TLS 1.3 / JWT HS384 與 HS512 互通 | `hmac_sha384` / `hmac_sha512`（`HmacSha384` / `HmacSha512`） | `48` / `64` 位元組 | 可重複使用共享金鑰；SHA-512 區塊大小為 `128` 位元組 |
| 舊版協定相容性（RFC 4226 HOTP / RFC 6238 TOTP） | `hmac_sha1` / `verify_hmac_sha1`（`HmacSha1`） | `20` 位元組 | 僅供舊版線路協定互通；新協定請優先選用 `hmac_sha256` |
| 自訂 AEAD 或保證單次使用的驗證器 | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` 位元組 | **嚴格一次性** 32 位元組金鑰 — 重複使用金鑰會破壞真實性 |
| 同時具備機密性與完整性（驗證加密） | [`core.security.aead`](/zh-tw/docs/stdlib/security/aead)（`ChaCha20Poly1305`、`AesGcm`） | `16` 位元組 | 自動管理每則訊息的隨機數（nonce）與標籤衍生 |

---

## HMAC {#hmac}

`core.mac.hmac` 以純 Verum 實作 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)：

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

雙重雜湊建構可抵禦破壞 Merkle–Damgård 雜湊上樸素 `H(key || message)` 方案的長度擴展攻擊。

### API 介面 {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| 型別／函式 | 輸出大小 | 方法／簽章 | 典型用途 |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | 預設 MAC、TLS 1.3 SHA-256、JWT HS256、HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`、`mac(&self, data: &[Byte]) -> [Byte; 32]`、`verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | 預先吸收內外填充（inner/outer pads），適用於單一金鑰下的重複 MAC 與固定時間驗證 |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384、JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512、寬輸出金鑰衍生 |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | 舊版協定互通（RFC 4226 HOTP、RFC 6238 TOTP） |

所有 `.verify(...)` 方法與 `verify_hmac_*` 獨立函式皆直接委派給 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle)，確保呼叫端絕不會落入提前結束（early-exit）的 `==` 比較。

### 透過 `PreparedHmacSha256` 重複使用金鑰 {#key-reuse-with-preparedhmacsha256}

當大量訊息共用同一把金鑰時，`PreparedHmacSha256.new(key)` 會一次性吸收含金鑰的內外填充，並在每次 `mac(data)` 呼叫時分叉（fork）這些狀態，避免重複進行金鑰填充與初始區塊壓縮。請將 `PreparedHmacSha256` 值視為秘密金鑰材料。根據[原生陣列儲存限制](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)，回傳陣列之密碼學呼叫的原生 AOT 執行需另行驗證。

### 快速開始 — 簽章與驗證 Cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // 務必使用 constant_time_eq，切勿使用 `==`。
    constant_time_eq(&expected, tag)
}

fn main() {
    // 正式環境中請從您的秘密管理服務載入 32 位元組金鑰。
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### 串流模式 — 大型訊息 {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` 與舊版協定互通 {#hmacsha1-and-legacy-interop}

雖然 SHA-1 在數位簽章中的抗碰撞性已遭破解，但 RFC 6151 指出 HMAC 的含金鑰建構不會以相同方式崩潰。`HmacSha1` 與 `hmac_sha1` 專門提供給強制要求 HMAC-SHA-1 的協定（尤其是 RFC 4226 HOTP 與 RFC 6238 TOTP 預設值）。所有新協定皆應優先選用 `hmac_sha256`。

### 參考測試向量（RFC 4231 / RFC 2202） {#reference-test-vectors-rfc-4231-rfc-2202}

針對 `key = 0x0b` 重複 20 次與 `data = b"Hi There"`：

| 演算法 | 預期標籤（十六進位） |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### 安全性考量 {#security-considerations}

- **強制使用固定時間驗證。** 比較標籤時請務必使用 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle)，切勿使用 `==`。
- **金鑰長度。** RFC 2104 建議金鑰長度至少與雜湊輸出 `L` 相同。長於區塊大小（SHA-1/SHA-256 為 `64` B，SHA-384/SHA-512 為 `128` B）的金鑰會先被雜湊縮減至 `L` 位元組。
- **先驗證再剖析。** 在執行複雜的主體剖析器之前，先驗證線路訊框。
- **網域分離金鑰。** 透過 HKDF 為每個協定衍生獨立的 HMAC 金鑰，而非跨上下文重複使用同一把金鑰。

---

## Poly1305 {#poly1305}

`core.mac.poly1305` 實作了 [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5)，這是一個位於 GF(2^130 − 5) 上的 Wegman–Carter **一次性**驗證器，從 32 位元組金鑰產生 16 位元組標籤。

:::caution{title="一次性金鑰不變量 — 絕不重複使用 Poly1305 金鑰"}
在相同的 32 位元組 Poly1305 金鑰下驗證兩則不同的訊息，會洩漏秘密的 `r` 參數並使攻擊者得以任意偽造標籤。應用程式程式碼幾乎一律應使用 [`core.security.aead.chacha20_poly1305`](/zh-tw/docs/stdlib/security/aead#chacha20-poly1305)，它會為每則訊息從 `ChaCha20(key, counter = 0, nonce)` 衍生全新的一次性金鑰。僅在建構自訂 AEAD 或能保證提供單次使用金鑰的協定時，才直接使用 `Poly1305`。
:::

### API 介面 {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 串流模式
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// 單次呼叫
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### 快速範例 {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### 演算法與實作註記 {#algorithm-and-implementation-notes}

1. 將 32 位元組的一次性金鑰拆分為 `r = key[0..16]`（低 16 位元組）與 `s = key[16..32]`（高 16 位元組）。
2. `Poly1305.new` 會自動鉗制（clamp）`r`（清除位元組 3、7、11、15 的高 4 位元，以及位元組 4、8、12 的低 2 位元）。
3. 每個 16 位元組區塊會在五個 26 位元 `UInt32` 分段（limb）上累加，搭配 `UInt64` 中間乘積與模 2^130 − 5 的延遲進位傳播。
4. 最終化簡使用無分支進位遮罩，隨後加上模 2^128 的 `s` 並以小端序序列化。

`core.mac.poly1305` 完全以純 Verum 執行，無須 C FFI 或額外的硬體加速功能旗標。

### 參考測試向量（RFC 8439 §2.5.2） {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/mac/mod.vr` | 匯出 `hmac` 與 `poly1305` 的傘狀模組 |
| `core/mac/hmac.vr` | `HmacSha256`、`PreparedHmacSha256`、`HmacSha384`、`HmacSha512`、`HmacSha1` 與單次函式 |
| `core/mac/poly1305.vr` | `Poly1305`、`Poly1305Key`、`Poly1305Tag` 與 `poly1305_mac` |

## 延伸閱讀 {#see-also}

- [`core.hash`](/zh-tw/docs/stdlib/hash) — 底層 SHA-2 與舊版 SHA-1 摘要
- [`core.security.kdf`](/zh-tw/docs/stdlib/security/kdf) — 建構於 HMAC 之上的 HKDF 與 PBKDF2
- [`core.security.aead`](/zh-tw/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD（推薦用於 Poly1305 的包裝介面）
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 時序安全的標籤比較（`constant_time_eq`）與記憶體清零
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)、[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231)、[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
