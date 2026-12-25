---
sidebar_position: 8
title: "subtle — 常數時間運算與記憶體清零"
description: "以機器「不得」執行的行為來定義的操作 — 不得洩漏執行時間，亦不得省略清除寫入。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/zh-tw/docs/stdlib/subtle"
---

# `core.subtle` — 以「不得發生」定義的操作 {#core-subtle-operations-defined-by-what-must-not-happen}

一般程式碼是以其計算出的值來規範；這裡的操作則是以計算過程中**不得**發生的事情來規範 — 這也是為何看似直觀的改寫會靜默地破壞它們的安全性。

* `constant_time` — 執行時間不取決於機密資料的比較與選擇運算。對兩個位元組字串使用 `==` 會在第一個差異處提前結束，因此其執行時間會洩漏正確前綴的長度：這足以讓攻擊者逐位元組偽造 MAC 標籤。
* `zeroize` — 在編譯器最佳化後依然保留的記憶體清除操作。編譯器可能會刪除對「之後再也不會被讀取」之記憶體的寫入，而這正是釋放前清除金鑰的典型形態。

亂數功能位於 [`core.random`](/zh-tw/docs/stdlib/random)，其中在密碼學安全偽亂數產生器（`core.random.secure`）與可重現產生器（`core.random.deterministic`）之間的選擇，會在 `mount` 那一行明確做出。

所有密碼學程式都需要這兩個小型原語 — 若使用樸素的替代做法（一般的 `==` 或會被死存儲消除（dead-store elimination）移除的普通清除），雖然能通過一般測試，卻會在正式環境中洩漏機密。

## 為何需要這兩個原語？ {#why-these-two}

| 需求 | 會失敗的樸素替代做法 | 應使用的項目 |
|---|---|---|
| 將機密位元組切片與使用者提供的資料比較 | `==` | [`constant_time_eq`](#constant-time-equality) |
| 在釋放前清除記憶體中的機密位元組或 `Text` | `= 0` / 一般 `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

核心主旨一致：每種替代做法表面看似正確、測試也能通過，但在正式環境面臨實際攻擊時便會洩漏機密。

---

## 常數時間相等性比較 {#constant-time-equality}

### 問題所在 {#the-problem}

假設你要驗證附加在請求上的 HMAC 標籤。樸素的檢查如下：

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

在現代 CPU 上，位元組切片的 `==` 會在第一個不匹配的位置短路返回。此函式花費的時間與相符前綴的長度成正比：

- 0 個位元組相符 → 約 1 ns。
- 1 個位元組相符 → 約 2 ns。
- 2 個位元組相符 → 約 3 ns。
- ……

攻擊者透過多次探測並量測回應時間，就能從第一個位元組開始逐一推導出整個標籤。一個 32 位元組的 MAC（256 位元安全性）對遠端伺服器只需大約 32 × 256 = 8192 次探測即可破解 — 這在實務上是可行的。

這類攻擊並非紙上談兵。[Xbox 360 簽章金鑰復原](https://www.youtube.com/watch?v=9Jrht_UwA7o)、[Lucky-13 TLS 攻擊](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)以及 [OpenSSL ECDSA 計時攻擊](https://eprint.iacr.org/2018/367) — 全都利用了同類型的時間側通道（timing side-channel）。

### 解決方案 {#the-fix}

無論第一個不匹配出現在哪個位置，`constant_time_eq(a, b)` 的執行時間都相同。其實作如下：

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

關鍵性質：

1. **無短路返回。** 無論內容為何，迴圈固定疊代 `a.len()` 次。
2. **將 XOR 結果累積至 `diff`。** 若且唯若所有位元組皆相符時，`diff` 才為 `0`。最後讀取 `diff == 0` 是結果離開常數時間領域的唯一節點。
3. **長度檢查並非機密。** 攻擊者已經知道自己送出的探測資料長度，因此長度不符時提早返回不會洩漏任何額外資訊。

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// 若且唯若兩個切片長度相等且每個位元組皆相符時回傳 true。
/// 無論輸入內容為何，執行時間皆為 O(n)。
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// 三向比較（類似 strcmp 回傳 -1 / 0 / +1）— 常數時間。
/// 供大整數密碼學原語中的 MPI 比較使用。
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 屬性會要求程式碼產生（codegen）後端**拒絕**任何會重新引入資料相依分支或資料相依記憶體存取的最佳化。帶有此標註的正式建置會在編譯期強制執行這項限制。

### 何時使用 — 每次比較機密資料時 {#when-to-use-every-time-you-compare-secrets}

在以下情況務必使用 `constant_time_eq`（切勿使用 `==`）：

- 驗證 HMAC / Poly1305 / HKDF 輸出標籤。
- 將 AEAD 標籤與計算值進行比較（AEAD 本身的 `decrypt` 內部已這樣做；但若你自行組合密碼學流程，也必須如此）。
- 比對 ECDSA / Ed25519 / ML-DSA 簽章的「整數分量」與預期模式。
- 驗證密碼（不過對於密碼而言，像 Argon2 這類*密碼雜湊*比 HMAC 更合適）。
- 檢查憑證指紋。
- 比較任何密碼學機密（工作階段金鑰、Bearer 權杖等）。

### 何時不需使用 {#when-not-to-use}

- 針對**非機密資料** — 檔案路徑、URL、標頭名稱、協定識別碼。使用 `==` 即可且速度更快。
- 針對**長度前綴驗證**的不透明二進位資料，若連長度本身也是機密 — 此時應先將輸入填補至固定共同大小，再進行比較。

### 快速範例 — 簽章 Cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ 切勿寫成 `expected == *tag`
}
```

### 範例 — 驗證 AEAD 標籤（已內建處理） {#example-verifying-an-aead-tag-done-for-you}

高階 AEAD API（`Aes128Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）內部已使用 `constant_time_eq`。只有當你在 AEAD 層之下運作時，才需要自行呼叫它。

### 演算法 — 為何 `diff == 0` 是安全的 {#algorithm-why-diff-0-is-safe}

結尾處的 `diff == 0` 檢查會從 32 位元整數產生一個 `Bool`。在大多數 CPU 架構上，`CMP` + `SETE` 會將其編譯為單一非分支指令。在編譯器可能會插入條件跳躍的架構上，`@verify(constant_time)` 屬性會促使程式碼產生器降階為位元運算（`diff |= (diff >> 16); diff |= (diff >> 8); …`）以維持無分支執行。

---

## 清零（Zeroise）— 從記憶體中清除機密資料 {#zeroise-clearing-secrets-from-memory}

### 問題所在 {#the-problem-1}

當攜帶機密的數值（私鑰、工作階段金鑰、密碼）離開作用域時，這些位元組會繼續留在記憶體中，直到被其他資料覆寫為止。分頁記憶體可能會透過 swap 寫入磁碟；核心傾印（core dump）可能會將其擷取；事後鑑識攻擊者（對扣押裝置進行鑑識分析）也能將其復原。

樸素的 `buf = [0; 32]` 並無幫助 — 聰明的最佳化編譯器會發現 `buf` 再也不會被讀取，並將清除動作作為「死存儲消除（dead store elimination）」整個刪除。這個問題曾坑過所有語言的密碼學程式碼 — OpenSSL 因此必須引入 `OPENSSL_cleanse`、libsodium 有 `sodium_memzero`，而 Rust 則有 `zeroize` crate。

### 解決方案 {#the-fix-1}

一個 `zeroise` 函式必須：

1. 將零寫入記憶體。
2. 具備編譯器可見的副作用，以防止 DSE（死存儲消除）。
3. 在可用時盡可能使用平台特定的系統呼叫（`explicit_bzero`、`memset_s`、`SecureZeroMemory`）。

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` 會透過 `secure_zero` 編譯器內建函式（intrinsic）路由，並降階為 volatile LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）。由於寫入是 volatile 的，包括死存儲消除與 `MemCpyOpt` 在內的最佳化通道在 `-O0` 至 `-O3` 以及 LTO 下都會保留它。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 透過 volatile memset 將位元組切片清零。空切片為無操作（no-op）。
public fn secure_zero(slice: &mut [Byte]);

/// 將 `text` 中的每個位元組替換為 NUL，同時保留其位元組長度。
/// 擁有的儲存空間會以 volatile 寫入清除；由字面值支持或共享的
/// 儲存空間則會替換為全新的全零緩衝區。
public fn secure_zero_text(text: &mut Text);

/// 透過 volatile memset 將 `ptr` 處的 `n` 個位元組清零。
/// 安全性：`ptr` 必須非空且指向一塊可寫入、獨占存取且至少有 `n` 個位元組的區域。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 快速範例 — 清除暫存金鑰緩衝區 {#quick-example-wiping-a-temporary-key-buffer}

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

關鍵不變量與陷阱：

- **不會釋放儲存空間。** `secure_zero` 會就地覆寫位元組，而不會釋放容器記憶體。請在清除後再行卸除（drop）或釋放該值。
- **僅涵蓋傳入的緩衝區。** 在呼叫 `secure_zero` 或 `secure_zero_text` 之前建立的複本仍會保留原始位元組。
- **常數時間覆寫。** 切片中的每個位元組都會在沒有資料相依分支的情況下被寫入。

### 最佳實踐 — 縱深防禦 {#best-practices-defence-in-depth}

- **短生命週期的機密。** 讓金鑰留在作用域內的時間越短越好。僅在即將使用前從金鑰儲存庫載入，並在用完後立即清零。
- **禁止除錯輸出。** 拒絕為機密型別實作 `Debug` 格式化輸出。未來將會有 `@opaque_debug` 屬性以靜態方式強制執行此規範。
- **硬體金鑰儲存庫。** 對於長期金鑰，最理想的情況是讓它完全不出現在行程記憶體中 — 使用硬體安全模組（HSM）、平台 KMS 或僅在使用時解密的 TPM 密封資料塊（blob）。
- **避免 Drop-on-panic 的陷阱。** 在卸除（drop）期間發生 panic 可能會阻止清零執行。建議優先採用無論如何都會在離開作用域時執行清零的 [`ScopeGuard`](/zh-tw/docs/stdlib/runtime) 模式。

---

## 與其他模組的關聯 {#relationship-to-other-modules}

- [`mac/hmac`](/zh-tw/docs/stdlib/mac) — HMAC-SHA-2 系列。務必使用 `constant_time_eq` 驗證標籤。
- [`aead`](/zh-tw/docs/stdlib/security/aead) — AEAD 解密內部已使用 `constant_time_eq`。
- [`random`](/zh-tw/docs/stdlib/random) — 密碼學安全與可重現的亂數產生器（`core.random.secure` / `core.random.deterministic`）。

---

## 檔案結構 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/subtle/mod.vr` | 重新匯出 `constant_time` 與 `zeroize` 的總括模組 |
| `core/subtle/constant_time.vr` | 時間安全相等性比較（`constant_time_eq`）與三向比較（`constant_time_compare`） |
| `core/subtle/zeroize.vr` | Volatile 記憶體清除（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`） |

## 參考資料 {#references}

- [Bernstein 的計時攻擊論文](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — AES 經典的快取計時攻擊論文
- [`libsodium` 設計原則](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` crate](https://docs.rs/subtle/) — Rust 生態系中類似的常數時間原語
