---
sidebar_position: 9
title: "random — 安全隨機與決定性隨機"
description: "同一個名稱下區分兩種隨機性，讓開發者在 mount 那一行就審慎地做出唯一一次選擇。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/zh-tw/docs/stdlib/random"
---

# `core.random` — 依保證性質劃分的隨機性 {#core-random-randomness-split-by-the-guarantee-it-carries}

這裡存在兩種截然不同的隨機性，選錯任何一種都會導致靜默且徹底的失敗：其輸出在測試與除錯器中看起來同樣隨機。它們並列在同一個名稱底下，目的就是讓開發者在 `mount` 那一行就審慎地做出一次明確選擇。

| 模組 | 保證 | 適用情境 |
|---|---|---|
| `core.random.secure` | 對已看過任意數量先前輸出的攻擊者而言仍不可預測 | 所有承載機密的取樣：金鑰、nonce、IV、鹽值（salt）、工作階段權杖、金鑰共享遮盲、重設權杖 |
| `core.random.deterministic` | 同一組種子可精確重現整條隨機序列 | 蒙地卡羅模擬、性質測試、洗牌、張量初始化 |

## 選擇規則 {#the-choice-rule}

如果攻擊者絕不能預測該數值，請使用 `secure`。如果某次執行必須能從種子重現，請使用 `deterministic`。沒有任何情境需要兩者兼具——一個必須不可預測的取樣永遠不可能可重現。

執行速度不是選用 `deterministic` 的理由：平台 CSPRNG 攤銷在緩衝區上僅需一次系統呼叫，而且任何真實協定所消耗的隨機性都遠少於它計算雜湊的成本。

觀察 `deterministic`（PCG、XorShift128+、SplitMix64）的少數幾筆輸出就會揭露其內部狀態，這正是為何它完全不能用於任何機密用途——同時也正是它適合用於可重現模擬的原因。

## `core.random.secure` {#core-random-secure}

`core.random.secure` 透過執行期 VBC 隨機操作（`RandomU64`，透過 `@intrinsic("random_u64")` 公開，以及 `RandomFloat`）從作業系統的 CSPRNG 擷取熵。Tier 0 解譯與 Tier 1 AOT 皆透過單一經檢查的作業系統 CSPRNG 權威來源來降級這些取樣：

- **Linux** → 直接使用 `getrandom(2)` 系統呼叫並針對 `EINTR` 重試（無 libc）。
- **macOS** → 透過 `libSystem` 呼叫 `getentropy(3)`。
- **Windows** → `BCryptGenRandom`（Tier 0）/ `ProcessPrng`（Tier 1 AOT）。
- **其他目標平台** → 中止行程（絕不使用時鐘種子或使用者空間 PRNG 後備方案）。

浮點數取樣是從密碼學級 64 位元字組的高 53 個位元（`(bits >> 11) * 2^-53`）擷取出位於 `[0.0, 1.0)` 的均勻分布 IEEE 754 `Float`，因此 `[0.0, 1.0)` 中每個可表示的二進位分數都具有相等機率，且捨入絕不會產生 `1.0`。具範圍縮放的 `RandomFloat` 取樣會驗證數值 `Float`/`Int` 邊界（遇非數值運算元時以型別不符拒絕），並在解譯器與原生程式碼產生階段均保留浮點數暫存器型別。

需要可失敗位元組切片取樣的低階執行期與配置器程式碼（例如 `core.mem.init_encoding_keys` 中的堆積指標編碼金鑰播種），會呼叫 `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`。在 Linux 上這會直接發出 `getrandom(2)` 系統呼叫；在 Windows 上會呼叫 `BCryptGenRandom`；在 macOS 上則透過 `core.sys.darwin.libsystem.safe_getentropy(buf, len)` 分塊執行，該函式在 Tier 0 與 Tier 1 AOT 中皆透過 `@intrinsic("sys_getentropy", buf, len)` 分派（驗證 `0 <= len <= 256` 且在 `len > 0` 時 `buf` 非空）。在 Tier 1 AOT 中，`verum_sys_getentropy` 使用依目標三元組（target triple）決定的作業系統熵源（Darwin 為 `getentropy` + `__error`，Linux 為重試 `-EINTR` 的直接 `SYS_GETRANDOM` 內聯系統呼叫，Windows 為 `ProcessPrng`，不支援的目標平台則為 `-ENOSYS`），絕無補零 stub，且在已文件化的作業系統 ABI 之外不使用任何 libc。

這些作業系統 CSPRNG 會從硬體熵（x86 上的 RDRAND、ARM 上的 `arch_get_random_*`、PMU 隨機性、實體中斷）重新播種，並滿足 `NIST SP 800-90B` 隨機位元產生器需求。

### 當你需要隨機位元組時 {#when-you-need-random-bytes}

大多數時候你不需要直接擷取——高階 API 已為你處理妥當：

- `X25519.generate_secret_key()` —— 使用 CSPRNG。
- `ml_kem_keygen(variant)` —— 使用 CSPRNG。
- `ml_dsa_sign(...)` —— 使用 CSPRNG 進行對沖簽章（hedged signing）。

當你需要直接取得原始隨機位元組（例如為自訂協定產生 nonce）時，請使用 `core.random.secure` 中的輔助函式：

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // 固定大小形式
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // 動態大小原地填入形式

let salt: List<Byte> = secure_random_bytes(16); // 另行配置的便利形式
```

這三者皆為 `core.random.secure` 中的自由函式。請使用 `List.from_elem(value, n)` 建構長度為 `n` 的串列，而 `fill_secure` 所填入的正是該長度（它讀取 `buf.len()`，因此以 `with_capacity` 建立、長度為零的串列傳回時仍會是空的）。

針對固定大小的金鑰或 nonce，請使用 `fill_secure_array<N>` 並提供其宣告長度 `N`。若要填入現有串列請用 `fill_secure`，若要配置全新的 `n` 個安全隨機位元組 `List<Byte>` 請用 `secure_random_bytes(n)`。若作業系統熵擷取失敗，行程會在上述任何函式傳回給呼叫端之前終止。因此金鑰與 nonce 產生器僅在所有必要的取樣皆成功後才會發布結果。

### 絕對不要使用的項目 {#what-not-to-use}

**絕對不要**將 `core.random.deterministic` 或任何其他使用者空間 PRNG 用於密碼學用途。它們是決定性、可重現且針對速度最佳化的——非常適合模擬與測試，但用於密碼學則是致命錯誤。

經驗法則：**如果輸出將作為金鑰、nonce、IV、鹽值或簽章隨機數使用**，它就必須來自 `core.random.secure`（或用於低階可失敗作業系統熵取樣的 `core.sys.common.random_bytes`）。

### 失敗絕不靜默 {#failure-is-not-silent}

要求安全隨機性的呼叫要嘛成功，要嘛讓行程停止。這裡刻意不提供 PRNG 後備方案，也沒有「盡力而為」的路徑：呼叫端之所以要求安全隨機性，是因為有金鑰、nonce、鹽值或工作階段權杖依賴於它；可被猜測的答案比沒有答案更糟——它會靜默失敗、通過每一項測試，最後不是被我們發現，而是被攻擊者發現。

### 位元組碼線路編碼與受檢查的無號數算術 {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **`0xFF` 跳脫線路封裝。** `RandomU64` 與 `RandomFloat` 編碼於長度前綴的 `0xFF` 跳脫延伸操作碼封裝之內，且解碼器會拒絕封裝內多餘的尾端運算元位元組。舊版未跳脫的裸 RNG 操作碼僅保留供遷移解碼，並在執行前予以拒絕直到重新編碼為止。
- **受檢查的無號數除法與取餘數。** 橫跨 VBC 解譯器與原生 AOT 降級階段，無號整數除法與取餘數（`UDivI` 與 `UModI`）會在內聯整數、裝箱 64 位元整數與 128 位元整數之間檢查運算元型別。將窄 64 位元無號整數與 128 位元運算元混用時，會將該 64 位元位元模式零擴展（保留第 63 位元而非符號擴展）；非整數運算元會引發型別不符錯誤，而除數為零則會乾淨地引發除以零錯誤。

## `core.random.deterministic` {#core-random-deterministic}

可重現的產生器（PCG、XorShift128+、SplitMix64）與機率分布（均勻、常態、指數），加上洗牌與排列工具。以純 Verum 撰寫；`RandomKey` 使串流具備函式性且可平行化。

## 延伸閱讀 {#see-also}

- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 常數時間比較與清零
- [`core.hash`](/zh-tw/docs/stdlib/hash) — 依保證等級分組的摘要
