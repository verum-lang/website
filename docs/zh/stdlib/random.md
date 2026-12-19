---
sidebar_position: 9
title: "random — 安全随机数与确定性随机数"
description: "同一名称下的两种随机性，使选择在 mount 语句处一次性明确做出。"
locale: "zh"
canonicalId: "stdlib/random"
canonicalSha256: "7129fac76f0ea2a4"
slug: "/zh/docs/stdlib/random"
---

# `core.random` — 按所携带保障划分的随机性 {#core-random-randomness-split-by-the-guarantee-it-carries}

这里存在两种截然不同的随机性，选错其中任何一种都会导致静默且彻底的失败：在测试和调试器中，两者的输出看起来同样随机。它们并肩置于同一个命名之下，正是为了让开发者在 `mount` 语句处一次性、有意识地做出明确选择。

| 模块 | 保障 | 适用场景 |
|---|---|---|
| `core.random.secure` | 对已观测到任意数量历史输出的攻击者而言均不可预测 | 所有涉及机密的采样：密钥、nonce、IV、盐值（salt）、会话令牌、密钥共享盲化（key-share blinding）、重置令牌 |
| `core.random.deterministic` | 同一颗种子可精确复现整条随机数流 | 蒙特卡洛方法、仿真、基于属性的测试（property tests）、洗牌、张量初始化 |

## 选择准则 {#the-choice-rule}

如果攻击者绝不能预测该值，请使用 `secure`。如果某次运行必须能够从一颗种子精确复现，请使用 `deterministic`。没有任何场景需要同时具备两者——必须不可预测的采样永远不可能同时是可复现的。

性能并不是选用 `deterministic` 的理由：平台 CSPRNG 摊销到整个缓冲区上的开销仅相当于一次系统调用，而且任何真实协议消耗的随机字节数都远小于它进行哈希计算的数据量。

只需观测 `deterministic`（PCG、XorShift128+、SplitMix64）的少量输出，即可还原出其内部状态，这正是它绝对不能用于任何机密用途的原因——也恰恰是它非常适合可复现仿真的原因。

## `core.random.secure` {#core-random-secure}

本库中每一个需要随机数的密码学原语都会调用运行时内建指令 `verum.rng.fill_secure`。该指令按平台绑定如下实现：

- **Linux / Android** → `getrandom(2)` 系统调用。
- **macOS / iOS** → `arc4random_buf`（由 ChaCha20 驱动的 CSPRNG）。
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`。
- **BSD 系列** → `getrandom(2)` 或 `arc4random_buf`。

这些均为内核/操作系统级 CSPRNG，由硬件熵源（x86 上的 RDRAND、ARM 上的 `arch_get_random_*`、PMU 随机性、物理中断）定期重新播种。它们满足 `NIST SP 800-90B` 随机比特生成器要求。

### 何时需要原始随机字节 {#when-you-need-random-bytes}

大多数情况下你并不需要手动获取——高层 API 会自动处理：

- `X25519.generate_secret_key()` —— 使用 CSPRNG。
- `ml_kem_keygen(variant)` —— 使用 CSPRNG。
- `ml_dsa_sign(...)` —— 使用 CSPRNG 进行对冲签名（hedged signing）。

如果你确实需要原始随机字节（例如为本库尚未直接支持的协议生成 nonce）：

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

针对常见场景，`core.random.secure` 在该内建指令之上暴露了符合人体工程学的辅助函数：

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // 定长数组形式

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // 动态长度列表形式
```

两者均为 `core.random.secure` 中的自由函数。使用 `List.from_elem(value, n)` 构造长度为 `n` 的列表，`fill_secure` 正是按长度来填充的（它读取 `buf.len()`，因此一个通过 `with_capacity` 创建但长度为零的列表在返回时仍将为空）。

对于定长密钥或 nonce，请使用 `fill_secure_array<N>` 并传入其声明的长度作为 `N`。对于列表，请使用 `fill_secure`。若操作系统熵源提取失败，进程会在任一函数返回调用方之前立即终止。因此，密钥与 nonce 生成器只有在所有必需的随机采样全部成功后才会向外发布结果。

### 禁忌用法 {#what-not-to-use}

**切勿**将 `core.random.deterministic` 或任何其他用户态 PRNG 用于密码学用途。它们是确定性的、可复现的且针对速度进行了优化——非常适合仿真和测试，但用于密码学则是致命错误。

经验法则：**如果输出的结果未来将被用作密钥、nonce、IV、盐值或签名随机数**，它就必须源自 `verum.rng.fill_secure`。

### 失败绝不静默 {#failure-is-not-silent}

对安全随机数的请求要么成功，要么直接终止进程。此处刻意不提供任何 PRNG 回退方案，也不提供“尽力而为（best effort）”的路径：调用方请求安全随机数，是因为密钥、nonce、盐值或会话令牌的安全性依赖于它，而一个可猜测的结果比没有任何结果更危险——它会静默失败、通过所有测试，并最终被攻击者而非我们自己发现。

## `core.random.deterministic` {#core-random-deterministic}

提供可复现生成器（PCG、XorShift128+、SplitMix64）和概率分布（均匀分布、正态分布、指数分布），以及洗牌和排列组合工具函数。完全使用纯 Verum 编写；`RandomKey` 使随机数流具备函数式与可并行化的特性。

## 另请参阅 {#see-also}

- [`core.subtle`](/zh/docs/stdlib/subtle) — 恒定时间比较与内存清零
- [`core.hash`](/zh/docs/stdlib/hash) — 按保障级别分组的摘要算法
