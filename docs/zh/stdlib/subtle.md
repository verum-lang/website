---
sidebar_position: 8
title: "subtle — 常量时间操作与内存清零"
description: "由机器绝不能做的事所定义的操作——绝不泄露时序信息，也绝不省略擦除操作。"
locale: "zh"
canonicalId: "stdlib/subtle"
canonicalSha256: "1dd77c3bb41a1630"
slug: "/zh/docs/stdlib/subtle"
---

# `core.subtle` — 由“绝不能发生之事”定义的操作 {#core-subtle-operations-defined-by-what-must-not-happen}

普通代码由其计算出的值来规范。而这里的操作则由计算过程中**绝不能**发生的事情来规范——正因如此，一个看似显而易见的改写往往会悄无声息地破坏它们。

* `constant_time` — 执行时间不依赖于机密数据的比较与选择操作。对两个字节串使用 `==` 会在首个差异处提前退出，因此其运行时间会泄露正确前缀的长度：这足以让攻击者逐字节伪造 MAC 标签。
* `zeroize` — 在编译器优化后依然保留的内存擦除操作。编译器可能会删除对后续不再读取的内存的写入操作，而这恰恰就是在释放密钥前擦除密钥时的代码形态。

随机数相关功能已迁移至 [`core.random`](/zh/docs/stdlib/random)，在那里可以显式地选择密码学安全伪随机数生成器（CSPRNG）或可复现生成器。

每个密码学程序都需要这三个原语，如今它们都汇集于此。每个原语虽小却至关重要——一旦误用了错误的替代品（常规 `==`、对调试友好的清零或用户态 RNG），现实世界中的密码学部署就会因此沦陷。

## 为什么是这两项？ {#why-these-two}

| 需求 | 会失效的朴素替代方案 | 应当使用的原语 |
|---|---|---|
| 将机密字节切片与用户提供的切片进行比较 | `==` | [`constant_time_eq`](#constant-time-equality) |
| 在释放前从内存中清除机密字节 | `= 0` / `memset` | `verum.mem.zeroise` 内建函数 —— 参见 [Zeroise](#zeroise-clearing-secrets-from-memory) |
| 生成密码学安全的随机字节 | `rand.random`、`Math.random()` | `verum.rng.fill_secure` 内建函数 |

其中的共同点在于：每一种替代方案看起来都正确，也能通过测试，但在生产环境中面对实际攻击时会泄露机密信息。

---

## 常量时间相等性比较 {#constant-time-equality}

### 问题所在 {#the-problem}

假设你正在验证请求中附带的 HMAC 标签。朴素的检查写法如下：

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

在现代 CPU 上，字节切片的 `==` 会在遇到第一个不匹配的字节时短路退出。该函数耗时与匹配前缀的长度成正比：

- 0 个匹配字节 → ~1 ns。
- 1 个匹配字节 → ~2 ns。
- 2 个匹配字节 → ~3 ns。
- ...

攻击者通过多次探测并测量响应时间，就能从第一个字节开始逐字节地推算出完整标签。一个 32 字节的 MAC（256 位安全性）大约只需向远程服务器发送 32 × 256 = 8192 次探测即可被攻破——这在实际中完全可行。

这种攻击并非纸上谈兵。[Xbox 360 签名密钥恢复攻击](https://www.youtube.com/watch?v=9Jrht_UwA7o)、[Lucky-13 TLS 攻击](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack) 以及 [针对 OpenSSL ECDSA 的时序攻击](https://eprint.iacr.org/2018/367)——全都利用了同一类时序侧信道。

### 解决方案 {#the-fix}

无论首个不匹配字节位于何处，`constant_time_eq(a, b)` 的运行时间都保持恒定。其实现如下：

```verum
pub fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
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

关键特性：

1. **无短路退出。** 无论输入如何，循环固定迭代 `a.len()` 次。
2. **向 `diff` 异或累积。** 当且仅当每个字节都匹配时，`diff` 才为 `0`。末尾读取 `diff == 0` 是结果离开常量时间域的唯一位置。
3. **长度检查不是机密。** 攻击者已经知道自己提交的探测输入长度，因此在长度不匹配时提前返回不会泄露任何他们尚未知晓的信息。

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// 当且仅当两个切片长度相等且每个字节都匹配时返回 true。
/// 无论输入内容如何，运行时间均为 O(n)。
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// 三路比较（类似 strcmp，返回 -1 / 0 / +1）—— 常量时间。
/// 供大整数密码学原语中的 MPI 比较使用。
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 属性用于指示代码生成后端**拒绝**任何会重新引入数据相关分支或数据相关内存访问的优化。带有此注解的生产构建会在编译期强制执行该约束。

### 何时使用——每次比较机密数据时 {#when-to-use-every-time-you-compare-secrets}

在以下场景中，务必使用 `constant_time_eq`（绝不要使用 `==`）：

- 验证 HMAC / Poly1305 / HKDF 输出标签。
- 将 AEAD 标签与计算出的值进行比较（AEAD 自身的 `decrypt` 已在内部执行此操作；但如果你自行编写组合密码逻辑，也必须这样做）。
- 将 ECDSA / Ed25519 / ML-DSA 签名的“整数分量”与预期模式进行比对。
- 验证密码（不过对于密码，使用 Argon2 等*密码哈希*比 HMAC 更为合适）。
- 检查证书指纹。
- 比较任何密码学机密（会话密钥、承载令牌等）。

### 何时不使用 {#when-not-to-use}

- 用于**非机密数据**——例如文件路径、URL、头部名称、协议标识符。此时使用 `==` 完全没问题且更快。
- 用于长度本身也是机密的**长度前缀验证**不透明数据块——在这种情况下，应先将输入填充至统一大小，然后再进行比较。

### 快速示例——为 Cookie 签名 {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ 切勿写成 `expected == *tag`
}
```

### 示例——验证 AEAD 标签（已内置处理） {#example-verifying-an-aead-tag-done-for-you}

高层 AEAD API（`Aes128Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）已在内部使用 `constant_time_eq`。只有当你在 AEAD 层之下直接工作时，才需要手动调用它。

### 算法——为什么 `diff == 0` 是安全的 {#algorithm-why-diff-0-is-safe}

末尾的 `diff == 0` 检查会从一个 32 位整数生成布尔值。在大多数 CPU 架构上，`CMP` + `SETE` 会将其编译为单条无分支指令。在编译器可能插入条件跳转的架构上，`@verify(constant_time)` 属性会促使代码生成器将其降级为位运算（`diff |= (diff >> 16); diff |= (diff >> 8); …`），以保持无分支执行。

---

## Zeroise — 从内存中清除机密数据 {#zeroise-clearing-secrets-from-memory}

### 问题所在 {#the-problem-1}

当承载机密数据的值（私钥、会话密钥、密码）离开作用域时，这些字节仍会残留在内存中，直到被其他数据覆盖为止。分页内存可能通过 swap 写入磁盘；核心转储（core dump）可能将其捕获；事后攻击者（对被扣押设备进行取证分析）也有可能将其恢复。

朴素的 `buf = [0; 32]` 无济于事——聪明的优化编译器会发现 `buf` 之后再也不会被读取，从而将整个清零操作作为“死存储消除（dead store elimination, DSE）”彻底删除。这一陷阱几乎坑过每一种语言中的密码学代码——OpenSSL 不得不引入 `OPENSSL_cleanse`，libsodium 提供了 `sodium_memzero`，Rust 生态则有 `zeroize` crate。

### 解决方案 {#the-fix-1}

一个合格的 `zeroise` 函数应当：

1. 向内存写入零值。
2. 具有编译器可见的副作用，以阻止死存储消除（DSE）。
3. 理想情况下，在平台支持时调用特定于平台的系统调用（`explicit_bzero`、`memset_s`、`SecureZeroMemory`）。

### 当前模式——使用内建函数（Intrinsic） {#today-s-pattern-the-intrinsic}

编译器内建函数 `verum.mem.zeroise` 带有*不可省略（don't elide）*提示，能够躲过 DSE 优化，并在提供对应机制的平台上降级为 `explicit_bzero` / `memset_s` / `SecureZeroMemory`：

```verum
fn wipe(buf: &mut [Byte; 32]) {
    @intrinsic("verum.mem.zeroise", buf);
}
```

一个稳定的包装模块（`core.subtle.zeroize`）已列入本模块的近期新增计划——待其落地后，调用方式将简化为 `zeroise(buf)`。在此之前，该内建函数是清除机密数据的权威方式。

### 最佳实践——纵深防御 {#best-practices-defence-in-depth}

- **缩短机密生命周期。** 让密钥在作用域内停留的时间尽可能短。仅在使用前立即从密钥库加载，用后即刻清零。
- **禁止调试打印。** 拒绝为机密类型实现 `Debug` 格式化。未来的 `@opaque_debug` 属性将在静态层面强制执行此规则。
- **使用硬件密钥库。** 对于长期密钥，最理想的状态是根本不让其进入进程内存——改用硬件安全模块（HSM）、平台 KMS，或仅在使用时解密的 TPM 封装数据块。
- **规避 panic-on-drop 陷阱。** 在 drop 过程中发生 panic 可能会阻止清零逻辑执行。应优先采用无论如何退出作用域都会执行清零的 [`ScopeGuard`](https://docs.verum-lang.org/docs/stdlib/runtime) 模式。

---

## 与其他模块的关系 {#relationship-to-other-modules}

- [`mac/hmac`](/zh/docs/stdlib/mac) — HMAC-SHA-2 家族。务必使用 `constant_time_eq` 验证标签。
- [`aead`](/zh/docs/stdlib/security/aead) — AEAD 解密内部已使用 `constant_time_eq`。
- [`ecc/x25519`](/zh/docs/stdlib/security/ecc) — 依赖 `verum.rng.fill_secure` 生成标量。
- [`pq/ml_kem`](/zh/docs/stdlib/security/pq) — 密钥生成同样依赖上述机制。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/subtle/constant_time.vr` | 时序安全比较 + 三路比较 |
| `core/random/secure.vr` | 基于 `verum.rng.fill_secure` 内建函数构建的随机辅助工具 |

## 参考资料 {#references}

- [NIST SP 800-90A](https://csrc.nist.gov/publications/detail/sp/800-90a/rev-1/final) — 随机数生成器（Random Bit Generator）建议规范
- [RFC 4086](https://datatracker.ietf.org/doc/html/rfc4086) — 安全性所需的随机性要求
- [Bernstein 的时序攻击论文](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — 针对 AES 的经典缓存时序攻击
- [`libsodium` 设计原则](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` crate](https://docs.rs/subtle/) — Rust 生态中的同类常量时间原语
