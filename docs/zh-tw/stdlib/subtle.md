---
sidebar_position: 8
title: "subtle — 常數時間運算與記憶體清零"
description: "以機器「不得」執行的行為來定義的操作 —— 不得洩漏執行時間，亦不得省略清除寫入。"
status: partial
status_detail: "core-tests/subtle/constant_time 在直譯器下為 stable，core-tests/subtle/zeroize 與 core-tests/security/util/constant_time 具備 partial 直譯器涵蓋率（程式碼產生層級已釘選揮發性 memset 的保留）；core-tests/security/util/zeroize 仍為 unverified，原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/zh-tw/docs/stdlib/subtle"
---

# `core.subtle` — 以「不得發生」定義的操作 {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5（`byte-primitive`）— 具側通道意識的比較與揮發性記憶體抹除**

一般程式碼是以其計算出的值來規範。`core.subtle` 中的原語則是以計算過程中**不得**發生的事情來規範——這也是為何看似合理的改寫能通過單元測試，卻會在正式環境中洩漏機密。

- `core.subtle.constant_time` — 以無分支位元遮罩而非短路 `==` 建構的位元組切片相等性、UTF-8 `Text` 相等性與三向位元組切片比較。
- `core.subtle.zeroize` — 在各最佳化層級下皆能免於死存儲消除（dead-store elimination）的揮發性記憶體清除（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`）。

亂數功能位於 [`core.random`](/zh-tw/docs/stdlib/random)，其中在密碼學安全偽亂數產生器（`core.random.secure`）與可重現產生器（`core.random.deterministic`）之間的選擇，會在 `mount` 那一行明確做出。

## 選擇側通道安全原語 {#choosing-a-subtle-primitive}

| 需求 | 會失敗的樸素替代做法 | 應改用的項目 |
|---|---|---|
| 將機密標籤或金鑰與不受信任的位元組比較 | `==`（在第一個相異位元組即離開） | [`constant_time_eq`](#constant-time-equality) |
| 比較機密 UTF-8 字串（十六進位摘要、Bearer 權杖、base64 MAC） | 在 `Text` 上使用 `==`（會在第一個相異位元組短路離開） | [`constant_time_eq_text`](#constant-time-equality) |
| 比較大整數或固定長度的機密位元組陣列 | 字典序 `<` / `==` 迴圈 | [`constant_time_compare`](#constant-time-equality) |
| 在卸除前抹除機密位元組切片或緩衝區 | 一般賦值或非揮發性 `memset`（會被 DSE 刪除） | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| 在卸除前抹除機密 UTF-8 `Text` 緩衝區 | 重新賦值或未經清除即讓 `Text` 卸除 | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| 驗證具金鑰的 HMAC 或 Poly1305 驗證標籤 | 計算標籤後以 `==` 檢查 | [`core.mac`](/zh-tw/docs/stdlib/mac)（`verify_hmac_*` / `poly1305_verify` 皆委派給 `constant_time_eq`） |

## 快速入門 {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## 常數時間相等性 {#constant-time-equality}

### 為何一般的 `==` 會失敗 {#why-ordinary-fails}

使用 `==` 比較兩個位元組切片會在第一個不相符處短路返回。執行時間會隨相符前綴的長度而變化，使反覆送出探測請求的攻擊者得以逐位元組復原機密 MAC 標籤或權杖。

### 原始碼層級的無分支實作 {#source-level-branchless-implementation}

`core.subtle.constant_time` 在 Verum 原始碼層級避免與機密相關的分支以及以機密為索引的記憶體查詢：

- `constant_time_eq(a, b)` 先檢查公開長度，接著走訪每個位元組累加 `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`，最後在迴圈結束後測試一次 `diff == 0`。
- `constant_time_eq_text(a, b)` 直接委派給底層 UTF-8 位元組切片上的 `constant_time_eq(a.as_bytes(), b.as_bytes())`，使機密字串比較共用相同的無分支累加器。
- `constant_time_compare(a, b)` 會疊代走訪等長切片的每個位元組，並使用無分支零遮罩 `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`，使第一個非零位元組差異在迴圈內部無須分支即可鎖存；僅在最後分類最終的公開回傳值（`-1`、`0` 或 `1`）。

### API 介面 {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| 函式 | 回傳值 | 長度不相等時的行為 |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | 立即回傳 `false`；長度視為公開資訊 |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | 立即回傳 `false`；UTF-8 位元組長度視為公開資訊 |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int`（`-1`、`0`、`1`） | 立即比較長度（若 `a.len() < b.len()` 則回傳 `-1`，否則為 `1`） |

:::warning{title="@verify(constant_time) 目前的程式碼產生邊界"}
這三個函式在原始碼中皆帶有 `@verify(constant_time)` 以記錄設計意圖，並採用在原始碼層級避免機密相依分支的純 Verum 位元遮罩演算法。**目前尚未強制執行常數時間機器碼降階的自動編譯器／程式碼產生驗證**：`@verify(constant_time)` 目前尚未閘控或自動稽核 LLVM 最佳化階段，以證明沒有任何目標指令會引入機密相依分支。在硬體層級時序保證至關重要的情境下，請針對您的平台與最佳化層級檢視產生的目標組合語言。
:::

### 使用時機 {#when-to-use}

比較以下項目時，務必使用 `constant_time_eq`（針對位元組切片）或 `constant_time_eq_text`（針對 UTF-8 `Text` 值）而非 `==`：

- HMAC、Poly1305 或含金鑰 BLAKE3 驗證標籤（原始位元組、十六進位或 base64）。
- 密碼雜湊、Bearer 權杖、API 金鑰與工作階段識別字。
- 憑證指紋與簽章位元組元件。

高階 AEAD 解密（`Aes128Gcm.decrypt`、`Aes256Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）在內部已經呼叫 `constant_time_eq`。若長度本身亦屬於機密，請在比較前先將兩筆輸入填充至共同的固定長度。

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## 清零 — 從記憶體中清除機密資料 {#zeroise-clearing-secrets-from-memory}

### 為何普通清零會失敗 {#why-plain-zeroing-fails}

在緩衝區即將離開作用域前對其寫入零值是一種死存儲（dead store）：最佳化階段（`DeadStoreElimination`、`MemCpyOpt`）可能會完全省略非揮發性寫入，導致金鑰或明文殘留於程序記憶體、置換空間（swap）或當機傾印（crash dump）中。

### API 介面 — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` 透過 `secure_zero` VBC 內建函式路由，降階為揮發性 LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）。由於寫入具備揮發性，從 `-O0` 到 `-O3` 以及 LTO 的所有最佳化階段都會保留該覆寫操作。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 透過揮發性 memset 將位元組切片清零。空切片為無操作（no-op）。
public fn secure_zero(slice: &mut [Byte]);

/// 將 `text` 中的每個位元組替換為 NUL，同時保留位元組長度。
/// 擁有權儲存空間會以揮發性寫入抹除；由字面值支援或共用的
/// 儲存空間則會替換為全新填滿零的緩衝區。
public fn secure_zero_text(text: &mut Text);

/// 透過揮發性 memset 將 `ptr` 處的 `n` 個位元組清零。
/// 安全性：`ptr` 必須為非空，且指向至少 `n` 個位元組的可寫、獨佔存取區域。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 快速範例 — 抹除暫時性金鑰材料 {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### 不變量與常見陷阱 {#invariants-and-pitfalls}

- **不會釋放儲存空間。** `secure_zero` 僅就地覆寫位元組而不釋放容器。請在抹除後進行卸除（drop）或釋放配置。
- **僅涵蓋所提供的緩衝區。** 較早複製出的任何複本仍會保留其原始位元組；請避免無意間複製機密緩衝區。
- **需要獨佔存取權。** 切片抹除強制要求獨佔可變存取權；`secure_zero_bytes` 要求呼叫端確保該 `n` 個位元組範圍的有效性與獨佔性。
- **短生命週期機密與錯誤路徑清理。** 僅在所需的最短作用域內載入金鑰材料，並確保沿著錯誤路徑以及正常返回路徑皆執行抹除。避免在記錄或診斷訊息中列印機密緩衝區。

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/subtle/mod.vr` | 匯出 `constant_time` 與 `zeroize` 的傘狀模組 |
| `core/subtle/constant_time.vr` | `constant_time_eq`、`constant_time_eq_text` 與 `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`、`secure_zero_text` 與 `secure_zero_bytes` |

## 延伸閱讀 {#see-also}

- [`core.mac`](/zh-tw/docs/stdlib/mac) — HMAC 與 Poly1305 標籤產生（請與 `constant_time_eq` 配對驗證）
- [`core.security.aead`](/zh-tw/docs/stdlib/security/aead) — 內部使用 `constant_time_eq` 的驗證加密
- [`core.security.spiffe`](/zh-tw/docs/stdlib/security/spiffe) — 使用 `secure_zero` 抹除的工作負載身分憑證
- [`core.random`](/zh-tw/docs/stdlib/random) — `core.random.secure` CSPRNG 與 `core.random.deterministic`
