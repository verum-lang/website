---
sidebar_position: 9
title: "random — 安全与确定性"
description: "同一名称下的两种随机性，让开发者在 mount 行上就做出一次性且有意为之的选择。"
status: partial
locale: "zh"
canonicalId: "stdlib/random"
canonicalSha256: "69746090962eba86"
slug: "/zh/docs/stdlib/random"
---

# `core.random` — 按其所承载的保证拆分的随机性 {#core-random-randomness-split-by-the-guarantee-it-carries}

这里并存着两种随机性，选错其中任何一种都会造成静默且彻底的失效：在测试和调试器中，两者的输出看起来同样随机。它们被并排放在同一个命名之下，以便在 `mount` 行就做出一次性且有意为之的选择。

| 模块 | 保证 | 用途 |
|---|---|---|
| `core.random.secure` | 对已观测任意数量此前输出的攻击者而言不可预测 | 所有涉及机密的抽取：密钥、随机数（nonce）、初始化向量（IV）、盐（salt）、会话令牌、密钥共享盲化、重置令牌 |
| `core.random.deterministic` | 同一粒种子可精确复现整条输出流 | 蒙特卡洛方法、仿真、基于属性的测试、洗牌、张量初始化 |

## 选择原则 {#the-choice-rule}

如果攻击者绝不能预测该值，请使用 `secure`。如果运行结果必须能够从种子精确复现，请使用 `deterministic`。没有任何场景会同时需要两者——必须不可预测的抽取永远不可能可复现。

速度并不是选择 `deterministic` 的理由：平台 CSPRNG 的开销是摊销在整段缓冲区上的单次系统调用，而任何真实协议所抽取的随机数都远少于其执行哈希的数据量。

只需观察 `deterministic`（PCG、XorShift128+、SplitMix64）的少量输出即可推导出其内部状态——这正是它无法用于任何机密场景的原因，也正是它适用于可复现仿真的原因。

## `core.random.secure` {#core-random-secure}

本库中所有需要随机性的密码学原语都会调用运行时内建函数 `verum.rng.fill_secure`。它按平台分别绑定至：

- **Linux / Android** → `getrandom(2)` 系统调用。
- **macOS / iOS** → `arc4random_buf`（由 ChaCha20 支撑的 CSPRNG）。
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`。
- **BSD 系列** → `getrandom(2)` 或 `arc4random_buf`。

这些均为内核/操作系统级 CSPRNG，会从硬件熵源（x86 上的 RDRAND、ARM 上的 `arch_get_random_*`、PMU 随机性、物理中断）重新播种，并满足 `NIST SP 800-90B` 随机比特生成器要求。

### 当你需要随机字节时 {#when-you-need-random-bytes}

绝大多数情况下你并不需要手动获取——高层 API 会自动处理：

- `X25519.generate_secret_key()` — 使用 CSPRNG。
- `ml_kem_keygen(variant)` — 使用 CSPRNG。
- `ml_dsa_sign(...)` — 使用 CSPRNG 进行对冲签名（hedged signing）。

如果你确实需要原始随机字节（例如为库未直接支持的协议生成随机数 nonce）：

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

针对常见场景，`core.random.secure` 在该内建函数之上提供了符合人体工程学的辅助函数：

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // 定长形式

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // 动态长度形式
```

两者均为 `core.random.secure` 中的自由函数。使用 `List.from_elem(value, n)` 构造长度为 `n` 的列表，`fill_secure` 填充的正是该长度（它读取 `buf.len()`，因此通过 `with_capacity` 创建的长度为零的列表返回后仍为空）。

对于固定大小的密钥或随机数，请使用 `fill_secure_array<N>` 并传入其声明长度 `N`；对于列表，请使用 `fill_secure`。若操作系统熵源抽取失败，进程将在任一函数返回调用方之前直接终止。因此，密钥与随机数生成器仅在所有必需抽取均成功后才会发布其结果。

### 绝对不要使用的做法 {#what-not-to-use}

**切勿**将 `core.random.deterministic` 或任何其他用户态 PRNG 用于密码学用途。它们具有确定性、可复现性，且针对速度进行了优化——这非常适合仿真与测试，但用于密码学则是致命的。

经验法则：**如果输出未来有可能被用作密钥、随机数（nonce）、初始化向量（IV）、盐（salt）或签名随机数**，它就必须来自 `verum.rng.fill_secure`。

### 失败绝不静默 {#failure-is-not-silent}

安全随机性请求要么成功，要么立即中止进程。这里刻意不提供 PRNG 回退路径，也不提供“尽力而为”的路径：调用方请求安全随机性，是因为密钥、随机数、盐或会话令牌依赖于它，而一个可猜测的答案比没有答案更糟糕——它会静默失败、通过所有测试，最终被攻击者而非我们自己发现。

## `core.random.deterministic` {#core-random-deterministic}

提供可复现生成器（PCG、XorShift128+、SplitMix64）与概率分布（均匀分布、正态分布、指数分布），以及洗牌和排列工具。完全采用纯 Verum 编写；`RandomKey` 可使随机流保持函数式特性并支持并行化。

## 另请参阅 {#see-also}

- [`core.subtle`](/zh/docs/stdlib/subtle) — 常量时间比较与防优化清零
- [`core.hash`](/zh/docs/stdlib/hash) — 按保证分类的摘要算法
