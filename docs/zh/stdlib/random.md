---
sidebar_position: 9
title: "random — 安全与确定性"
description: "同一名称下的两种随机性，让开发者在 mount 行上就做出一次性且有意为之的选择。"
status: partial
locale: "zh"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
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

`core.random.secure` 通过运行时 VBC 随机操作（`RandomU64`，经由 `@intrinsic("random_u64")` 暴露，以及 `RandomFloat`）从操作系统 CSPRNG 获取熵。Tier 0 解释执行与 Tier 1 AOT 均通过单一经检查的操作系统 CSPRNG 权威源降级这些抽取操作：

- **Linux** → 直接调用 `getrandom(2)` 系统调用并在遇到 `EINTR` 时重试（不依赖 libc）。
- **macOS** → 通过 `libSystem` 调用 `getentropy(3)`。
- **Windows** → `BCryptGenRandom`（Tier 0）/ `ProcessPrng`（Tier 1 AOT）。
- **其他目标** → 直接中止进程（不提供基于时钟种子或用户态 PRNG 的回退）。

浮点抽取从密码学 64 位字的高 53 位提取 `[0.0, 1.0)` 区间内均匀分布的 IEEE 754 `Float`（`(bits >> 11) * 2^-53`），从而使 `[0.0, 1.0)` 内每个可表示的二进有理值等概率出现，且舍入绝不会产生 `1.0`。带范围缩放的 `RandomFloat` 抽取会校验数值型 `Float`/`Int` 边界（遇到非数值操作数时以类型不匹配拒绝），并在解释器与原生代码生成两侧均保持浮点寄存器类型。

需要可返回错误的字节切片熵源抽取的底层运行时与分配器代码（例如 `core.mem.init_encoding_keys` 中的堆指针编码密钥播种）会调用 `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`。在 Linux 上该函数发起直接 `getrandom(2)` 系统调用；在 Windows 上调用 `BCryptGenRandom`；在 macOS 上通过 `core.sys.darwin.libsystem.safe_getentropy(buf, len)` 以 256 字节分块获取，而 `safe_getentropy` 在 Tier 0 与 Tier 1 AOT 中均经由 `@intrinsic("sys_getentropy", buf, len)` 分派（校验 `0 <= len <= 256` 且当 `len > 0` 时 `buf` 非空）。在 Tier 1 AOT 中，`verum_sys_getentropy` 按目标三元组使用真实操作系统熵源——Darwin 上为 `getentropy` 与 `__error`，Linux 上为在 `-EINTR` 时重试的直接内联 `SYS_GETRANDOM` 系统调用循环，Windows 上为 `ProcessPrng`，不支持的目标返回 `-ENOSYS`——不包含任何清零占位实现，也不在既定操作系统 ABI 之外引入 libc。

这些操作系统 CSPRNG 会从硬件熵源（x86 上的 RDRAND、ARM 上的 `arch_get_random_*`、PMU 随机性、物理中断）重新播种，并满足 `NIST SP 800-90B` 随机比特生成器要求。

### 当你需要随机字节时 {#when-you-need-random-bytes}

绝大多数情况下你并不需要手动获取——高层 API 会自动处理：

- `X25519.generate_secret_key()` — 使用 CSPRNG。
- `ml_kem_keygen(variant)` — 使用 CSPRNG。
- `ml_dsa_sign(...)` — 使用 CSPRNG 进行对冲签名（hedged signing）。

当你确实需要直接获取原始随机字节（例如为自定义协议生成随机数 nonce）时，请使用 `core.random.secure` 中的辅助函数：

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // 定长形式
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // 动态长度原地填充形式

let salt: List<Byte> = secure_random_bytes(16); // 分配新列表的便捷形式
```

三者均为 `core.random.secure` 中的自由函数。使用 `List.from_elem(value, n)` 构造长度为 `n` 的列表，`fill_secure` 填充的正是该长度（它读取 `buf.len()`，因此通过 `with_capacity` 创建的长度为零的列表返回后仍为空）。

对于固定大小的密钥或随机数，请使用 `fill_secure_array<N>` 并传入其声明长度 `N`；若需填充已有列表请使用 `fill_secure`，若需新分配一个包含 `n` 字节安全随机数据的 `List<Byte>` 请使用 `secure_random_bytes(n)`。若操作系统熵源抽取失败，进程将在这些函数返回调用方之前直接终止。因此，密钥与随机数生成器仅在所有必需抽取均成功后才会发布其结果。

### 绝对不要使用的做法 {#what-not-to-use}

**切勿**将 `core.random.deterministic` 或任何其他用户态 PRNG 用于密码学用途。它们具有确定性、可复现性，且针对速度进行了优化——这非常适合仿真与测试，但用于密码学则是致命的。

经验法则：**如果输出未来有可能被用作密钥、随机数（nonce）、初始化向量（IV）、盐（salt）或签名随机数**，它就必须来自 `core.random.secure`（或在底层可失败抽取场景中使用 `core.sys.common.random_bytes`）。

### 失败绝不静默 {#failure-is-not-silent}

安全随机性请求要么成功，要么立即中止进程。这里刻意不提供 PRNG 回退路径，也不提供“尽力而为”的路径：调用方请求安全随机性，是因为密钥、随机数、盐或会话令牌依赖于它，而一个可猜测的答案比没有答案更糟糕——它会静默失败、通过所有测试，最终被攻击者而非我们自己发现。

### 字节码线格式编码与带检查的无符号算术 {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **`0xFF` 转义线格式封装。** `RandomU64` 与 `RandomFloat` 编码在带长度前缀的 `0xFF` 转义扩展操作码封装（envelope）内，且解码器会拒绝封装内的多余尾随操作数字节。旧版未转义的裸 RNG 操作码仅出于迁移目的仍可解码，并在重新编码之前于执行前被拒绝。
- **带检查的无符号除法与取模。** 在 VBC 解释器与原生 AOT 降级两端，无符号整数除法与取模（`UDivI` 与 `UModI`）会跨内联整数、装箱 64 位整数与 128 位整数检查操作数类型。将较窄的 64 位无符号整数与 128 位操作数混合运算时，会对 64 位比特模式执行零扩展（保留第 63 位而非符号扩展）；非整数操作数会触发类型不匹配错误，零除数则会清晰地触发除零错误。

## `core.random.deterministic` {#core-random-deterministic}

提供可复现生成器（PCG、XorShift128+、SplitMix64）与概率分布（均匀分布、正态分布、指数分布），以及洗牌和排列工具。完全采用纯 Verum 编写；`RandomKey` 可使随机流保持函数式特性并支持并行化。

## 另请参阅 {#see-also}

- [`core.subtle`](/zh/docs/stdlib/subtle) — 常量时间比较与防优化清零
- [`core.hash`](/zh/docs/stdlib/hash) — 按保证分类的摘要算法
