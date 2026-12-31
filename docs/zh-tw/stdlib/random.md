---
sidebar_position: 9
title: "random — 安全隨機與決定性隨機"
description: "由掛載路徑區隔密碼學安全的作業系統熵（core.random.secure）與可重現的函式式／具狀態 PRNG 及機率分布（core.random.deterministic）。"
status: partial
status_detail: "作業系統 CSPRNG 輔助函式（core.random.secure）以及決定性 PRNG、機率分布、排列與洗牌（core.random.deterministic）已在直譯器下透過 core-tests/random/{secure,deterministic} 與 core-tests/math/random 涵蓋；跨平台原生 AOT 對等性仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/zh-tw/docs/stdlib/random"
---

# `core.random` — 密碼學與決定性隨機性 {#core-random-cryptographic-and-deterministic-randomness}

`core.random` 位於 **Ring 1.5（`byte-primitive`）**，刻意將隨機性拆分為兩個子模組且**不提供根目錄重新匯出**，強制每個呼叫端在 `mount` 那一行就必須宣告其安全性保證：

## 選擇隨機性模組 {#choosing-a-randomness-module}

| 模組 | 保證 | 可設種子／可重現 | 失敗模式 | 適用情境 |
| --- | --- | --- | --- | --- |
| `core.random.secure` | 對已觀察過任意數量先前輸出的攻擊者而言仍不可預測（作業系統 CSPRNG）。 | 否 | 失效關閉（Fail-closed）：若作業系統熵源失敗則終止處理序（絕不退回 PRNG）。 | 金鑰、nonce、IV、鹽值（salt）、工作階段權杖、金鑰共享遮盲、密碼重設權杖。 |
| `core.random.deterministic` | 從明確的 `UInt64` 種子精確重現整條串流；供平行任務使用的函式式可分割金鑰。 | 是 | 純計算（對無效分布參數執行斷言）。 | 蒙地卡羅模擬、性質測試、遊戲、洗牌、可重現數值取樣。 |

:::warning{title="選擇規則"}
如果攻擊者絕不能預測輸出，請使用 `core.random.secure`。如果執行必須能從種子重現，請使用 `core.random.deterministic`。僅觀察 `XorShift128` 或 `PCG` 的少數幾筆輸出就會揭露其內部狀態 — 絕不可將 `core.random.deterministic` 用於金鑰、nonce、鹽值或權杖。
:::

## 快速入門 {#quick-start}

透過 `core.random.secure` 從作業系統 CSPRNG 抽取不可預測的整數，並透過 `core.random.deterministic` 建立可重現的具種子串流或獨立的 PCG 子串流：

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — 作業系統 CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure` 透過 `@intrinsic("random_u64")`（以及執行期 `RandomU64` / `RandomFloat` VBC 操作）直接從平台 CSPRNG 填入位元組緩衝區：

- **Linux：** 直接透過 `getrandom(2)` 系統呼叫並重試 `EINTR`（無 libc）。
- **macOS：** 透過 `libSystem` 呼叫 `getentropy(3)`。
- **Windows：** `BCryptGenRandom`（直譯器）／`ProcessPrng`（原生 AOT）。
- **不支援的目標平台：** 立即中止處理序（不提供以時鐘播種或使用者空間的退回實作）。

需要可失敗位元組切片擷取的低階執行期程式碼請使用 `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`。

### 安全 API 參考 {#secure-api-reference}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | 以全新的作業系統 CSPRNG 位元組原地覆寫所有 `buf.len()` 個位元組。長度為零的串列為無動作（請使用 `List.from_elem(0_u8, n)`，切勿僅使用 `List.with_capacity(n)`）。 |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | 以 `buf.len()` 個 CSPRNG 位元組覆寫堆疊配置的固定大小位元組陣列。 |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | 以全新的作業系統 CSPRNG 位元組原地覆寫任何可變位元組切片（或子切片）。 |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | 配置並回傳包含 `n` 個 CSPRNG 位元組的新鮮 `List<Byte>`（當 `n <= 0` 時回傳空 `List`）。 |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | 從作業系統 CSPRNG 抽取單一密碼學安全的無號整數。 |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | 透過拒絕取樣在 `[0, bound)` 中均勻抽取一個密碼學安全的無偏差整數（若 `bound <= 1_u64` 則回傳 `0_u64`）。 |

高階密碼學 API（`X25519.generate_secret_key()`、`ml_kem_keygen`、`ml_dsa_sign`）皆會在內部從 CSPRNG 抽取亂數；建構自訂 nonce、鹽值或權杖時，請直接呼叫 `core.random.secure`：

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### 執行期、硬體熵與線路編碼保證 {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **硬體支撐的作業系統 CSPRNG：** 平台 CSPRNG 會從硬體熵源（x86 上的 RDRAND、ARM 熵指令與作業系統中斷池）重新播種，並滿足 NIST SP 800-90B 要求。
- **IEEE 754 均勻浮點數抽取：** 執行期 `RandomFloat` 抽取會從 53 個密碼學位元計算 `(bits >> 11) * 2^-53`，使 `[0.0, 1.0)` 中每個可表示的二進小數皆呈均勻分布，且進位絕不會產生 `1.0`。範圍縮放抽取在直譯器與原生 AOT 降階兩者間皆會驗證數值邊界。
- **失效關閉合約：** 若無法取得作業系統熵，執行期會終止而非回傳部分或弱隨機位元組。
- **`0xFF` 跳脫 VBC 線路封包：** `RandomU64` 與 `RandomFloat` 編碼於具長度前綴的 `0xFF` 跳脫擴充操作碼封包內，在執行前即拒絕尾隨運算元位元組與舊版未跳脫操作碼。

## `core.random.deterministic` — 可重現的 PRNG 與機率分布 {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` 為純 Verum 實作，支援兩種風格：

1. **函式式可分割金鑰（`RandomKey`）** — JAX 風格的 128 位元金鑰，可分割為獨立的子金鑰以進行無共用可變狀態的決定性平行取樣。
2. **命令式具狀態產生器（`XorShift128`、`PCG`、`Rng`）** — 供循序迴圈使用的可變產生器。

*（在內部，`RandomKey` 與 `XorShift128` 使用私有的 SplitMix64 混合函式進行種子擴展與金鑰分割；SplitMix64 為內部輔助函式，並非公開型別。）*

### 產生器與金鑰 {#generators-and-keys}

#### `RandomKey`（函式式 128 位元金鑰） {#randomkey-functional-128-bit-key}

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | 將 64 位元種子擴展為 128 位元 `RandomKey`。 |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | 分割為兩個獨立子金鑰。取樣前務必先行分割；絕不可將同一把金鑰傳入兩次抽取。 |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | 產生 `n` 個獨立子金鑰（供平行工作執行緒或向量化取樣使用）。 |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | 以決定性方式將步驟索引或工作執行緒 ID 混入新的子金鑰。 |

#### `XorShift128`（具狀態的 XorShift128+，週期 $2^{128} - 1$） {#xorshift128-stateful-xorshift128-period-2-128-1}

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | 從 64 位元種子初始化狀態。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 下一個 64 位元無號字組。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 內的均勻 `Float`（53 位元）。 |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `[0.0, 1.0)` 內的均勻 `Float32`（24 位元）。 |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | 透過拒絕取樣產生 `[0, bound)` 內的無偏差整數（若 `bound == 0` 則回傳 `0`）。 |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | 取自最高位元的均勻 `Bool`。 |

#### `PCG`（具獨立串流的 PCG-XSH-RR 32/64） {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | 初始化 PCG 串流（`inc = (stream << 1) \| 1`）。即使 `seed` 相同，不同的 `stream` ID 也會產生統計上獨立的序列。 |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | 下一個 32 位元置換輸出。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 由兩次 `next_u32()` 抽取組合成的 64 位元字組。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 內的均勻 `Float`。 |

#### `Rng`（基於 `RandomKey` 的命令式包裝器） {#rng-imperative-wrapper-over-randomkey}

`Rng` 包裝了一個 `RandomKey`，並在每次抽取時自動進行分割：

- 建構子：`Rng.new(seed: UInt64) -> Self`、`Rng.from_key(key: RandomKey) -> Self`、`next_key(&mut self) -> RandomKey`。
- 取樣方法：`uniform_01(&mut self) -> Float`、`uniform(&mut self, low: Float, high: Float) -> Float`、`normal_01(&mut self) -> Float`、`normal(&mut self, mean: Float, std: Float) -> Float`、`exponential(&mut self, rate: Float) -> Float`、`bernoulli(&mut self, p: Float) -> Bool`、`uniform_int(&mut self, bound: UInt64) -> UInt64`、`permutation(&mut self, n: USize) -> List<USize>`、`shuffle<T: Copy>(&mut self, v: &mut List<T>)`。

### 機率分布 {#probability-distributions}

全部 17 個函式式分布取樣器皆消耗一個 `RandomKey`：

| 函式 | 簽章 | 分布與備註 |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | `[0.0, 1.0)` 上的連續均勻分布。 |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | `[low, high)` 上的連續均勻分布。 |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | 透過拒絕取樣的 `[0, bound)` 離散均勻分布。 |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | `[low, high)` 上的離散均勻分布。 |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | 透過 Box-Muller 變換的標準常態分布 $\mathcal{N}(0, 1)$。 |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | 常態分布 $\mathcal{N}(\text{mean}, \text{std}^2)$。 |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | `[low, high]` 上經拒絕取樣的常態分布；超過 `max_attempts` 後將最後一次抽取夾限於邊界內。 |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | 速率參數為 $\lambda$ 的指數分布（平均值為 $1/\lambda$）。 |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | 單次試驗，以機率 `p` 回傳 `true`。 |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` 次獨立的伯努利試驗。 |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | 首次成功前的失敗次數；斷言 `0.0 < p && p <= 1.0`（當 `p == 1.0` 時回傳 `0`）。 |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$)；$\lambda < 30$ 時使用 Knuth 演算法，$\lambda \ge 30$ 時使用常態拒絕取樣；斷言 `lambda >= 0.0`。 |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$)，透過 Ahrens-Dieter（$\alpha < 1$）與 Marsaglia-Tsang（$\alpha \ge 1$）；斷言 `shape > 0.0 && rate > 0.0`。命名為 `gamma_sample` 以避免與 `core.math.special.gamma` 撞名。 |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | 由兩個獨立 Gamma 樣本推導出的 `[0, 1]` 上 Beta($\alpha, \beta$) 分布。 |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | 透過 `gamma_sample(key, k / 2.0, 0.5)` 計算的 $\chi^2(k)$ 分布。 |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | 自由度為 $\nu$ 的 Student's $t$ 分布。 |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | 透過反累積分布函式計算的 Cauchy($x_0, \gamma$) 分布。 |

### 洗牌、排列與抽樣 {#shuffling-permutations-and-sampling}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | `0..n` 的均勻 Fisher-Yates 排列。 |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | 原地 Fisher-Yates 洗牌。 |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | 從 `v` 中均勻抽取單一元素。 |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | 取後放回地進行 `n` 次獨立抽樣。 |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | 透過 `permutation` 進行 `n` 次不重複抽樣；斷言 `n <= v.len()`。 |

### 可重現蒙地卡羅範例 {#reproducible-monte-carlo-example}

使用 `RandomKey.fold_in` 可為每次試驗分配獨立的子金鑰，無論執行順序或平行度如何皆可精確重現：

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // 跨次執行位元完全相同

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="絕勿重複使用 RandomKey"}
`RandomKey` 值是決定性種子，而非可變游標。將同一把金鑰傳入兩次抽取（`uniform_01(key)` 與 `uniform_01(key)`）會產生完全相同的數字；請務必透過 `split()`、`split_n(n)` 或 `fold_in(tag)` 衍生新的子金鑰。
:::

### 命令式多串流 `PCG` 與 `Rng` 洗牌 {#imperative-multi-stream-pcg-and-rng-shuffling}

撰寫循序迴圈或獨立工作執行緒串流時，請使用帶有不同 `stream` ID 的 `PCG` 或使用 `Rng` 來自動管理金鑰分割：

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // 來自相同種子的兩條獨立 PCG 串流。
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // 具狀態的 Rng 在每次抽取時都會自動分割其內部 RandomKey。
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — 直譯器下涵蓋 `fill_secure`、`fill_secure_array`、`fill_secure_slice`、`secure_random_bytes`、`secure_u64`、`secure_u32` 與無偏差 `secure_range`。 |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) 與 [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — 直譯器下涵蓋 `RandomKey`、`XorShift128`、多串流 `PCG`、`Rng`、所有機率分布取樣器、排列、洗牌與抽樣。 |

## 另請參閱 {#see-also}

- [`core.id`](/zh-tw/docs/stdlib/id) — UUID、ULID、NanoID 與 Snowflake 識別碼產生器。
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 固定時間比較與機密歸零。
- [`core.hash`](/zh-tw/docs/stdlib/hash) — 密碼學與非密碼學雜湊摘要。
- [`core.math`](/zh-tw/docs/stdlib/math) — 初等函式、常數與張量取樣。
