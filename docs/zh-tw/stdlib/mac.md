---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "金鑰訊息驗證碼 — HMAC-SHA-2 系列與 Poly1305 一次性驗證器。"
status: unverified
locale: "zh-tw"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/zh-tw/docs/stdlib/mac"
---

# `core.mac` — 訊息驗證碼（含金鑰） {#core-mac-message-authentication-codes-keyed}

## 什麼是 MAC，為什麼需要它？ {#what-is-a-mac-and-why-do-we-need-one}

**訊息驗證碼（Message Authentication Code，簡稱 MAC）**是一個固定大小的標籤，由以下兩者計算得出：

- **訊息**（任意位元組），以及
- **秘密金鑰**（傳送方與接收方共享）。

此標籤向持有相同金鑰的任何一方證明兩件事：

1. **真實性（Authenticity）** — 訊息確實來自持有該金鑰的人。
2. **完整性（Integrity）** — 訊息在傳輸過程中未遭竄改。

若沒有 MAC，能夠在網路上修改位元組的攻擊者便能偽造或竄改訊息。TLS、QUIC、HTTP Cookie、API 權杖、軟體更新——底層皆仰賴 MAC。

### MAC 與雜湊及簽章的差異 {#mac-vs-hash-vs-signature}

初學者常會混淆這三者，它們之間的差異相當重要：

| 機制 | 是否有秘密金鑰？ | 是否可公開驗證？ | 用途 |
|---|---|---|---|
| 雜湊（SHA-256） | 無金鑰 | 任何人皆可計算 | 校驗碼、檔案識別 |
| MAC（HMAC） | 共享秘密金鑰 | 僅限金鑰持有者 | TLS 記錄完整性、Cookie |
| 簽章（Ed25519） | 私鑰（簽署者）、公鑰（驗證者） | 任何持有公鑰者 | 憑證簽章、軟體簽署 |

當**雙方**共享一個秘密金鑰時，請使用 MAC。當**僅有簽署者**能產生標籤時，請使用簽章。

### 這裡提供兩種 MAC {#two-macs-ship-here}

Verum 標準程式庫提供兩種 MAC，各自擅長不同的工作：

- **[HMAC](#hmac)** — 通用型含金鑰雜湊。建構於 SHA-2 之上。適用於任意金鑰長度與任意訊息長度。廣泛用於 TLS 1.3 HKDF、JWT HS256/384/512、Cookie 簽署，幾乎涵蓋所有場景。
- **[Poly1305](#poly1305)** — **一次性**驗證器。速度極快，但每把金鑰**只能使用一次**。將它與串流加密器（ChaCha20）配對即可構成完整的 AEAD。用於 `chacha20_poly1305` 內部。

如果您不確定該選哪一個：請使用 **HMAC-SHA-256**。在 95% 的情況下，這都是正確的選擇。

---

## HMAC {#hmac}

### 在多個訊息間重複使用金鑰 {#reuse-a-key-across-messages}

當多個訊息使用同一把金鑰時，請掛載 `core.mac.hmac.PreparedHmacSha256`。`PreparedHmacSha256.new(key)` 會一次性吸收含金鑰的內部與外部填充（inner and outer pads）。每次呼叫 `mac(data)` 都會借用此狀態並回傳一個全新的 32 位元組標籤。請將預處理狀態視為秘密金鑰材料加以保護。PBKDF2-HMAC-SHA-256 即利用此操作進行連續回合的運算。

VBC（Verum 位元組碼）已知答案測試會檢查同一金鑰下不同訊息的標籤、長於 SHA-256 區塊的金鑰，以及多區塊 PBKDF2 結果。原生執行則需要針對其陣列處理進行個別驗證。
[Verum 已知答案程式](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [原生陣列儲存](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)。

### 什麼是 HMAC？ {#what-is-hmac}

HMAC 定義於 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)，是一種將任意雜湊函式（SHA-256、SHA-384、SHA-512……）轉換為 MAC 的建構方式。它是使用共享金鑰驗證訊息的業界實質標準。

演算法直覺如下：

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

其中 `H` 為底層雜湊函式。採用不同 XOR 填充的雙重雜湊設計，能有效抵禦長度擴展攻擊（length-extension attacks），這類攻擊否則會破壞單純的 `H(key || message)` 建構。

### API {#api}

Verum 的 `core.mac` 提供三種串流式 HMAC 型別（對應三種 SHA-2 變體），外加三個單次呼叫輔助函式：

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### 串流式 — 適用於大型訊息 {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize 回傳 [Byte; 48]
// HmacSha512 — finalize 回傳 [Byte; 64]
```

#### 單次呼叫 — 適用於小型訊息的便利函式 {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### 快速開始 — 簽署 Cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// 從機密儲存區載入，切勿寫死在程式碼中
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // 使用 `to_list`；`vec` 並非 Verum 詞彙
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ 務必使用 constant_time_eq，切勿使用 `==`。請參閱下方「安全性考量」一節。
    constant_time_eq(&expected, tag)
}
```

### 串流式 — 適用於大型訊息 {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### 該選擇哪種 HMAC 變體？ {#which-hmac-variant}

| 您正在實作…… | 使用 |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 交握 | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 交握 | HMAC-SHA-384 |
| 使用 HS256 的 JWT | HMAC-SHA-256 |
| 使用 HS384 / HS512 的 JWT | HMAC-SHA-384 / -SHA-512 |
| 通用 API 權杖 | HMAC-SHA-256（已具備足夠安全性的最短標籤） |
| 自訂協定、預留長期安全邊際 | HMAC-SHA-512（長期安全邊際） |

### 演算法 — 進階說明 {#algorithm-for-professionals}

RFC 2104 §2。給定區塊大小 `B`（取決於雜湊函式：SHA-256 為 64，SHA-384/512 為 128）與輸出大小 `L`：

```
1. If len(key) > B:   key' = H(key)         # 預先對金鑰進行雜湊
   else if len(key) < B:  key' = key || 0x00...0   # 以 0 填充至 B 位元組
   else:                 key' = key

2. ipad = 0x36...0x36 (B 位元組)
   opad = 0x5C...0x5C (B 位元組)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum 的 `HmacSha256.new` 會在建構時預先計算 `(key' XOR ipad)` 並預先播種（pre-seed）內部雜湊狀態，因此 `update` 呼叫會直接送入內部壓縮函式——相較於單純的 SHA-256，每個位元組幾乎沒有額外開銷。

### 測試向量 — RFC 4231 {#test-vectors-rfc-4231}

所有三種變體皆通過 [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231) 中的每一個測試向量。抽查驗證：

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### 安全性考量 {#security-considerations}

- **必須使用常數時間比較（Constant-time comparison）。** 使用 `==` 比較標籤會開啟計時側通道攻擊（timing side-channel）——攻擊者可藉由測量回應時間逐位元組推算出標籤。務必使用 [`constant_time_eq`](/zh-tw/docs/stdlib/subtle)。

- **金鑰長度。** RFC 2104 建議金鑰長度 ≥ L（輸出大小）位元組。較短的金鑰仍可運作，但會縮減暴力破解的安全邊際。長於 B（區塊大小）的金鑰會被預先雜湊為 L 位元組。

- **HMAC 與 `hash(key || msg)` 的比較。** 後者對於 Merkle-Damgård 雜湊（SHA-2）而言並不安全，容易遭受長度擴展攻擊。切勿自行拼湊 MAC，請務必使用 HMAC。

- **底層的常數時間雜湊。** 所有三種 SHA-2 變體皆為原生常數時間實作（對輸入位元組無分支相依）。因此 HMAC 也繼承了此項特性。

- **演算法敏捷性（Algorithm agility）。** 下游協定（TLS 1.3、JWT 等）會在執行期協商 HMAC 變體。您的程式碼應能接受符合所協商加密套件（cipher-suite）的任一變體。

### 常見錯誤 {#common-mistakes}

1. **未先驗證即對不可信資料使用 HMAC。** 若有效負載（payload）剖析器在遇到格式錯誤的輸入時崩潰，標籤檢查就永遠不會執行。務必遵循：剖析長度 → 驗證標籤 → 剖析主體。

2. **跨協定重複使用同一把金鑰。** HMAC 金鑰應該具備*領域隔離（domain-separated）*：每個協定使用一把專屬金鑰，必要時透過 HKDF 從主金鑰衍生而來。

3. **截斷標籤。** 某些協定會將 HMAC-SHA-256 截斷為 16 位元組（「HMAC-SHA-256-128」）。這會將安全強度從 128 位元削弱至 64 位元（生日界限）。除非規格明確要求（例如用於 JWT JWS 的 TLS 1.3 沒問題；您自行設計的臨時協定則不應這麼做），否則請勿截斷。

---

## Poly1305 {#poly1305}

### 什麼是 Poly1305？ {#what-is-poly1305}

Poly1305 定義於 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)，是一種 **Wegman-Carter 一次性驗證器**。它從一把 32 位元組金鑰與任意長度的訊息產生一個 16 位元組標籤，其特性為：

- **極為快速** — 在軟體實作上比 HMAC-SHA-256 快約 10 倍。
- **一次性使用** — 金鑰**絕對只能使用一次**。重複使用同一把金鑰會讓攻擊者得以從兩個標籤中還原出金鑰。

「一次性」的限制聽起來很嚇人，但其實很容易滿足：將 Poly1305 與串流加密器配對，讓串流加密器針對每個訊息從 `(key, nonce)` 配對衍生出一把全新的金鑰。這正是 ChaCha20-Poly1305 AEAD 的運作方式——Poly1305 金鑰即是 `ChaCha20(key, counter=0, nonce)` 的前 32 位元組。

### 何時直接使用 Poly1305 {#when-to-use-poly1305-directly}

幾乎從不直接使用。請改用 [`chacha20_poly1305` AEAD](/zh-tw/docs/stdlib/security/aead)——它會自動為您處理逐訊息的金鑰衍生，並將驗證與加密結合在一起。

之所以公開 `Poly1305` 型別，是因為：

- 您可能正在實作一種以不同方式使用 Poly1305 的**自訂 AEAD**（例如巢狀驗證機制的內層，或用於學術研究的變體）。
- 您可能正在整合某個直接使用 Poly1305 搭配暫時性金鑰的協定（例如 Wireguard 的 `mac1` / `mac2` 欄位）。

若兩者皆非您的需求：請選用 `chacha20_poly1305` 或 HMAC。

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 串流式
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// 單次呼叫
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### 快速範例 {#quick-example}

```verum
// ⚠ 切勿對 Poly1305 重複使用同一把金鑰兩次！
// 實際用法：透過 ChaCha20(master_key, counter=0, nonce) 衍生 `poly_key`。
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 接收方重新計算相同標籤，並使用 constant_time_eq 進行比較 ...
```

### 演算法 — 進階說明 {#algorithm-for-professionals-1}

RFC 8439 §2.5。在質數體 GF(2^130 − 5) 上運作：

```
1. 將 32 位元組金鑰拆分為 r（低 16 B）與 s（高 16 B）。
2. 鉗位（Clamp）r：清除位元組 3、7、11、15 的最高 4 個位元，以及位元組 4、8、12 的最低 2 個位元。
3. 累加器 a = 0。
4. 針對輸入的每個 16 位元組區塊 m（最後一個區塊補零，並在最後一個內容位元組之後放置尾隨的 0x01）：
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    （以小端序序列化）
```

步驟 4 中的 `2^128` 項是附加到每個完整區塊的隱含「1」位元；較短的最終區塊則會在填充後的區塊內明確放入該位元。

Verum 的參考實作將 `a` 儲存為 `UInt32` 中的五個 26 位元節段（limbs），以傳統乘法搭配延遲約簡（schoolbook lazy reduction）放入 `UInt64` 中間值，並在每個區塊執行一次進位傳遞。最終約簡透過進位遮罩（carry mask）使用常數時間的條件減法（無相依於秘密資料的分支）。

`@cfg(feature = "crypto-accel")` 會將內部乘法替換為使用延遲約簡的 AVX2 / NEON 向量化變體——典型吞吐量可達 2–4 GiB/s，相較於參考實作約為 ~100 MiB/s。

### 鉗位（Clamping）原理 {#clamping-rationale}

對 `r` 進行鉗位（將特定位元遮罩為 0）是使 Poly1305 在資訊理論上具備一次性安全性的關鍵。鉗位可確保在均勻隨機的鉗位 `r` 下，`r * (a + m + 2^128) mod p` 的分佈接近均勻分佈——從而適用標準的 Wegman-Carter 萬用雜湊界限（universal-hash bound）。

略過或修改鉗位操作**會徹底破壞安全性論證**。`Poly1305.new` 會自動執行鉗位——切勿繞過它。

### 安全性考量 {#security-considerations-1}

- **一次性金鑰，絕無例外。** 對兩個不同訊息重複使用相同的 `(r, s)` 會讓攻擊者得以還原 `r` 並偽造任意標籤。AEAD 建構存在的目的正是為每個 nonce 衍生新金鑰以防止此情況發生。

- **標籤長度為 16 位元組。** 切勿截斷。128 位元標籤是標準的 Poly1305 輸出；較短的標籤會使安全性降至可接受門檻以下。

- **常數時間驗證。** 與 HMAC 相同規則——使用 [`constant_time_eq`](/zh-tw/docs/stdlib/subtle) 比較標籤，切勿使用 `==`。

- **Poly1305 不是雜湊函式。** `(r, s)` 金鑰是安全性的核心要素；無金鑰的 Poly1305 毫無意義。

### 測試向量 — RFC 8439 {#test-vectors-rfc-8439}

抽查驗證（RFC 8439 §2.5.2）：

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = 已嵌入測試中；完整 32 位元組金鑰為：
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## 檔案配置 {#file-layout}

| 檔案 | 職責 |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## 相關模組 {#related-modules}

- [`core.hash.crypto`](/zh-tw/docs/stdlib/hash) — HMAC 所建構於其上的 SHA-2 原語。
- [`core.security.kdf.hkdf`](/zh-tw/docs/stdlib/security/kdf) — 使用 HMAC 作為其底層 PRF。
- [`core.security.aead`](/zh-tw/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD，這也是 Poly1305 在 TLS / QUIC 中的實際使用方式。
- [`core.subtle.constant_time`](/zh-tw/docs/stdlib/subtle) — 常數時間標籤比較（強制要求）。

## 參考資料 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — HMAC-SHA-2 的識別碼與測試向量](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — 用於 IETF 協定的 ChaCha20-Poly1305](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) — HMAC 安全性證明。
- Bernstein, "The Poly1305-AES message-authentication code" (2005)。
