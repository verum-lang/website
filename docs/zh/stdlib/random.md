---
sidebar_position: 9
title: "random — 安全与确定性随机数"
description: "通过挂载路径严格隔离的加密安全 OS 熵源（core.random.secure）与可复现的函数式/有状态 PRNG 及概率分布采样器（core.random.deterministic）。"
status: partial
status_detail: "OS CSPRNG 辅助函数（core.random.secure）以及确定性 PRNG、概率分布、排列与洗牌（core.random.deterministic）已在解释器下通过 core-tests/random/{secure,deterministic} 与 core-tests/math/random 覆盖；跨平台原生 AOT 一致性仍在持续跟进中。"
locale: "zh"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/zh/docs/stdlib/random"
---

# `core.random` — 密码学安全与确定性随机数 {#core-random-cryptographic-and-deterministic-randomness}

`core.random` 位于 **Ring 1.5（byte-primitive）**，刻意将随机数拆分为两个子模块且**不提供根模块重导出**，迫使每次调用都在 `mount` 行显式声明其安全性保证：

## 选择随机数模块 {#choosing-a-randomness-module}

| 模块 | 保证 | 可种子化 / 可复现 | 失效模式 | 适用场景 |
| --- | --- | --- | --- | --- |
| `core.random.secure` | 对已观测任意数量此前输出的攻击者而言不可预测（OS CSPRNG）。 | 否 | 失效关闭（fail-closed）：若 OS 熵源失败则直接终止进程（绝不回退到 PRNG）。 | 密钥、随机数（nonce）、IV、盐值、会话令牌、密钥共享盲化、密码重置令牌。 |
| `core.random.deterministic` | 从显式 `UInt64` 种子精确复现输出流；提供面向并行任务的函数式可拆分密钥。 | 是 | 纯计算（针对无效分布参数触发断言）。 | 蒙特卡洛模拟、属性测试、游戏、洗牌、可复现的数值采样。 |

:::warning{title="选择原则"}
如果攻击者绝不能预测输出，请使用 `core.random.secure`。如果一次运行必须能从种子精确复现，请使用 `core.random.deterministic`。仅观察 `XorShift128` 或 `PCG` 的少量输出即可暴露其内部状态——切勿将 `core.random.deterministic` 用于密钥、nonce、盐值或令牌。
:::

## 快速开始 {#quick-start}

通过 `core.random.secure` 从 OS CSPRNG 抽取不可预测的整数，并通过 `core.random.deterministic` 构建可复现的带种子流或独立的 PCG 子流：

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

## `core.random.secure` — 操作系统 CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure` 通过 `@intrinsic("random_u64")`（以及运行时的 `RandomU64` / `RandomFloat` VBC 操作）直接从平台 CSPRNG 填充字节缓冲区：

- **Linux：** 直接调用 `getrandom(2)` 系统调用并在 `EINTR` 时重试（无 libc）。
- **macOS：** 通过 `libSystem` 调用 `getentropy(3)`。
- **Windows：** `BCryptGenRandom`（解释器）/ `ProcessPrng`（原生 AOT）。
- **不支持的目标平台：** 立即中止进程（不存在基于时钟种子或用户态的后备方案）。

需要可失败的字节切片抽取接口的底层运行时代码，请使用 `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`。

### 安全 API 参考 {#secure-api-reference}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | 原地使用新鲜的 OS CSPRNG 字节覆写全部 `buf.len()` 个字节。零长度列表为空操作（请使用 `List.from_elem(0_u8, n)`，而不要仅使用 `List.with_capacity(n)`）。 |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | 使用 `buf.len()` 个 CSPRNG 字节覆写栈分配的定长字节数组。 |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | 原地使用新鲜的 OS CSPRNG 字节覆写任意可变字节切片（或子切片）。 |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | 分配并返回一个包含 `n` 个 CSPRNG 字节的新 `List<Byte>`（当 `n <= 0` 时返回空 `List`）。 |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | 从 OS CSPRNG 抽取单个密码学安全的无符号整数。 |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | 通过拒绝采样在 `[0, bound)` 内均匀抽取一个密码学安全的无偏整数（若 `bound <= 1_u64` 则返回 `0_u64`）。 |

高层密码学 API（`X25519.generate_secret_key()`、`ml_kem_keygen`、`ml_dsa_sign`）会在内部从 CSPRNG 抽取随机数；在构建自定义 nonce、盐值或令牌时请直接调用 `core.random.secure`：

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

### 运行时、硬件熵源与线编码保证 {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **硬件支撑的 OS CSPRNG：** 平台 CSPRNG 从硬件熵源（x86 上的 RDRAND、ARM 熵指令以及操作系统中断池）重新播种，并满足 NIST SP 800-90B 要求。
- **IEEE 754 均匀浮点抽取：** 运行时 `RandomFloat` 抽取从 53 个密码学比特计算 `(bits >> 11) * 2^-53`，因此 `[0.0, 1.0)` 中每个可表示的二进有理值均服从均匀分布，且舍入绝不会产生 `1.0`。按区间缩放的抽取在解释器与原生 AOT 降级中均会校验数值边界。
- **失效关闭契约：** 如果无法获取 OS 熵源，运行时会直接终止，而不会返回部分字节或弱随机字节。
- **`0xFF` 转义的 VBC 线编码封装：** `RandomU64` 与 `RandomFloat` 编码在带长度前缀的 `0xFF` 转义扩展操作码封装内部，并在执行前拒绝尾部多余操作数字节以及旧版未转义操作码。

## `core.random.deterministic` — 可复现 PRNG 与概率分布 {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` 完全采用纯 Verum 实现，支持两种编程风格：

1. **函数式可拆分密钥（`RandomKey`）** —— JAX 风格的 128 位密钥，可拆分为独立的子密钥，从而在无共享可变状态的情况下实现确定性并行采样。
2. **命令式有状态生成器（`XorShift128`、`PCG`、`Rng`）** —— 适用于顺序循环的可变生成器。

*（在内部，`RandomKey` 与 `XorShift128` 使用私有的 SplitMix64 混合函数进行种子扩展和密钥拆分；SplitMix64 是内部辅助函数，并非公开类型。）*

### 生成器与密钥 {#generators-and-keys}

#### `RandomKey`（函数式 128 位密钥） {#randomkey-functional-128-bit-key}

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | 将 64 位种子扩展为 128 位 `RandomKey`。 |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | 拆分为两个独立的子密钥。每次采样前务必拆分；切勿将同一个密钥传给两次抽取。 |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | 生成 `n` 个独立子密钥（用于并行工作线程或向量化样本）。 |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | 确定性地将步骤索引或工作线程 ID 混入一个新的子密钥。 |

#### `XorShift128`（有状态 XorShift128+，周期 $2^{128} - 1$） {#xorshift128-stateful-xorshift128-period-2-128-1}

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | 从 64 位种子初始化状态。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 下一个 64 位无符号字。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 内的均匀 `Float`（53 位精度）。 |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `[0.0, 1.0)` 内的均匀 `Float32`（24 位精度）。 |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | 通过无偏拒绝采样生成 `[0, bound)` 内的整数（若 `bound == 0` 则返回 `0`）。 |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | 取最高位生成的均匀 `Bool`。 |

#### `PCG`（带独立流的 PCG-XSH-RR 32/64） {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | 初始化一个 PCG 流（`inc = (stream << 1) \| 1`）。即使使用相同的 `seed`，不同的 `stream` ID 也会产生统计上独立的序列。 |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | 下一个 32 位置换输出。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 由两次 `next_u32()` 抽取组装而成的 64 位字。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 内的均匀 `Float`。 |

#### `Rng`（对 `RandomKey` 的命令式包装） {#rng-imperative-wrapper-over-randomkey}

`Rng` 包装了一个 `RandomKey`，并在每次抽取时自动将其拆分：

- 构造函数与密钥访问：`Rng.new(seed: UInt64) -> Self`、`Rng.from_key(key: RandomKey) -> Self`、`next_key(&mut self) -> RandomKey`。
- 采样方法：`uniform_01(&mut self) -> Float`、`uniform(&mut self, low: Float, high: Float) -> Float`、`normal_01(&mut self) -> Float`、`normal(&mut self, mean: Float, std: Float) -> Float`、`exponential(&mut self, rate: Float) -> Float`、`bernoulli(&mut self, p: Float) -> Bool`、`uniform_int(&mut self, bound: UInt64) -> UInt64`、`permutation(&mut self, n: USize) -> List<USize>`、`shuffle<T: Copy>(&mut self, v: &mut List<T>)`。

### 概率分布 {#probability-distributions}

全部 17 个函数式分布采样器均消耗一个 `RandomKey`：

| 函数 | 签名 | 分布与说明 |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | `[0.0, 1.0)` 上的连续均匀分布。 |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | `[low, high)` 上的连续均匀分布。 |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | 通过拒绝采样在 `[0, bound)` 上生成离散均匀分布。 |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | `[low, high)` 上的离散均匀分布。 |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | 通过 Box-Muller 变换生成标准正态分布 $\mathcal{N}(0, 1)$。 |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | 正态分布 $\mathcal{N}(\text{mean}, \text{std}^2)$。 |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | `[low, high]` 上的拒绝采样正态分布；在 `max_attempts` 次后对最终样本钳制。 |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | 速率为 $\lambda$（均值为 $1/\lambda$）的指数分布。 |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | 单次伯努利试验，以概率 `p` 返回 `true`。 |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` 次独立伯努利试验。 |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | 首次成功前的失败次数；断言 `0.0 < p && p <= 1.0`（当 `p == 1.0` 时返回 `0`）。 |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | 泊松分布 Poisson($\lambda$)；当 $\lambda < 30$ 时使用 Knuth 算法，当 $\lambda \ge 30$ 时使用正态拒绝采样；断言 `lambda >= 0.0`。 |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | 通过 Ahrens-Dieter（$\alpha < 1$）与 Marsaglia-Tsang（$\alpha \ge 1$）采样 Gamma($\alpha, \beta$)；断言 `shape > 0.0 && rate > 0.0`。命名为 `gamma_sample` 以避免与 `core.math.special.gamma` 冲突。 |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | 由两个独立伽马样本生成的 `[0, 1]` 上的 Beta($\alpha, \beta$) 分布。 |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | 通过 `gamma_sample(key, k / 2.0, 0.5)` 生成的 $\chi^2(k)$ 分布。 |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | 自由度为 $\nu$ 的学生 $t$ 分布。 |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | 通过逆 CDF 生成的柯西分布 Cauchy($x_0, \gamma$)。 |

### 洗牌、排列与采样 {#shuffling-permutations-and-sampling}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | `0..n` 的均匀 Fisher-Yates 随机排列。 |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | 原地 Fisher-Yates 洗牌。 |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | 从 `v` 中均匀抽取单个元素。 |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` 次有放回独立采样。 |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | 通过 `permutation` 进行 `n` 次无放回不重复采样；断言 `n <= v.len()`。 |

### 可复现蒙特卡洛示例 {#reproducible-monte-carlo-example}

使用 `RandomKey.fold_in` 可为每次试验分配一个独立的子密钥，无论执行顺序或并行度如何：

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
    assert_eq(a, b);  // 跨多次运行逐比特完全一致

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="切勿复用 RandomKey"}
`RandomKey` 值是确定性种子，而不是可变游标。将同一个密钥传入两次抽取（`uniform_01(key)` 与 `uniform_01(key)`）会产生完全相同的数字；请务必使用 `split()`、`split_n(n)` 或 `fold_in(tag)` 派生新鲜的子密钥。
:::

### 命令式多流 `PCG` 与 `Rng` 洗牌 {#imperative-multi-stream-pcg-and-rng-shuffling}

编写顺序循环或独立工作流时，请使用带有不同 `stream` ID 的 `PCG`，或使用 `Rng` 自动管理密钥拆分：

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // 来自同一种子的两条独立 PCG 流。
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // 有状态 Rng 在每次抽取时自动拆分其内部 RandomKey。
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — 解释器下覆盖 `fill_secure`、`fill_secure_array`、`fill_secure_slice`、`secure_random_bytes`、`secure_u64`、`secure_u32` 与无偏 `secure_range`。 |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) 与 [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — 解释器下覆盖 `RandomKey`、`XorShift128`、多流 `PCG`、`Rng`、全部概率分布采样器、排列、洗牌与采样。 |

## 另见 {#see-also}

- [`core.id`](/zh/docs/stdlib/id) — UUID、ULID、NanoID 与 Snowflake 标识符生成器。
- [`core.subtle`](/zh/docs/stdlib/subtle) — 恒定时间比较与机密内存清零。
- [`core.hash`](/zh/docs/stdlib/hash) — 密码学与非密码学摘要。
- [`core.math`](/zh/docs/stdlib/math) — 初等函数、常量与张量采样。
