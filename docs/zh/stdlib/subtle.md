---
sidebar_position: 8
title: "subtle — 常量时间操作与内存清零"
description: "由机器绝不能做的事所定义的操作 — 绝不泄露时序信息，绝不省略内存擦除。"
status: partial
locale: "zh"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/zh/docs/stdlib/subtle"
---

# `core.subtle` — 由“绝不能发生之事”定义的操作 {#core-subtle-operations-defined-by-what-must-not-happen}

普通代码由它计算出的值来规范。这里的操作则由它在计算过程中**绝不能**发生的事情来规范 — 这也正是为什么看似合理的改写会悄无声息地破坏它们。

* `constant_time` — 运行时间不依赖于秘密数据的比较与选择。对两个字节串使用 `==` 会在第一个差异处退出，因此其运行时间会泄露正确前缀的长度：这足以让人逐字节伪造 MAC 标签。
* `zeroize` — 能够经受编译器优化的擦除操作。编译器可能会删除对“此后不再被读取的内存”的写入，而这恰好正是释放密钥前擦除密钥的模式。

随机数位于 [`core.random`](/zh/docs/stdlib/random)，在那里必须于 `mount` 行显式选择 CSPRNG（`core.random.secure`）还是可重现生成器（`core.random.deterministic`）。

每个密码学程序都需要的这两个小原语位于此处 — 使用朴素替代品（常规 `==` 或会被死存储消除优化掉的普通清零）可以通过常规测试，却会在生产环境中泄露秘密。

## 为什么是这两个？ {#why-these-two}

| 需求 | 会失败的朴素替代方案 | 应使用的原语 |
|---|---|---|
| 将秘密字节切片与用户提供的切片进行比较 | `==` | [`constant_time_eq`](#constant-time-equality) |
| 在释放前清除内存中的秘密字节或 `Text` | `= 0` / 普通 `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

核心主旨：每种替代方案看起来都正确，在测试中也能正常运行，但在生产环境中面对实际攻击时会泄露秘密。

---

## 常量时间相等性 {#constant-time-equality}

### 问题所在 {#the-problem}

假设你正在验证请求所附带的 HMAC 标签。朴素检查如下：

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

在现代 CPU 上，字节切片的 `==` 会在第一个不匹配处短路退出。该函数耗时与匹配前缀长度成正比：

- 0 个匹配字节 → ~1 ns。
- 1 个匹配字节 → ~2 ns。
- 2 个匹配字节 → ~3 ns。
- ...

攻击者通过多次探测测量响应时间，就能从第一个字节开始逐字节获知标签内容。一个 32 字节的 MAC（256 位安全性）只需向远程服务器发起约 32 × 256 = 8192 次探测即可攻破 — 这在实践中完全可行。

这种攻击并非停留在理论上。[Xbox 360 签名密钥恢复](https://www.youtube.com/watch?v=9Jrht_UwA7o)、[Lucky-13 TLS 攻击](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)以及 [OpenSSL ECDSA 时序攻击](https://eprint.iacr.org/2018/367) — 全都利用了同一类时序侧信道。

### 解决方案 {#the-fix}

无论第一个不匹配位于何处，`constant_time_eq(a, b)` 的运行时间都相同。其实现如下：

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

关键特性：

1. **无短路退出。** 无论内容如何，循环都会迭代 `a.len()` 次。
2. **向 `diff` 异或累积。** 当且仅当每个字节都匹配时，`diff` 才为 `0`。在最后读取 `diff == 0` 是结果离开常量时间域的唯一一点。
3. **长度检查不是秘密。** 攻击者已经知道自己探测输入的长度（这是他们提交的），因此在长度不匹配时提前返回不会泄露任何他们尚不知道的信息。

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

/// 三路比较（类似 strcmp 的 -1 / 0 / +1）— 常量时间。
/// 由大整数密码学原语中的 MPI 比较使用。
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 属性向代码生成后端发出请求，要求**拒绝**任何会重新引入数据相关分支或内存访问的优化。带有此注解的生产构建会在编译期强制执行该约束。

### 何时使用 — 每次比较秘密时都应使用 {#when-to-use-every-time-you-compare-secrets}

在以下场景中务必使用 `constant_time_eq`（切勿使用 `==`）：

- 验证 HMAC / Poly1305 / HKDF 输出标签。
- 将 AEAD 标签与计算值进行比较（AEAD 自身的 `decrypt` 已在内部执行此操作；若你自行编写了组合密码逻辑，也必须如此）。
- 将 ECDSA / Ed25519 / ML-DSA 签名的“整数分量”与期望模式进行比较。
- 验证密码（不过对于密码，像 Argon2 这样的*密码哈希*比 HMAC 更合适）。
- 检查证书指纹。
- 比较任何密码学秘密（会话密钥、承载令牌等）。

### 何时不使用 {#when-not-to-use}

- 用于**非秘密数据** — 文件路径、URL、请求头名称、协议标识符。此时用 `==` 即可且更快。
- 用于**长度前缀校验的**不透明二进制块，且长度本身也是秘密时 — 在这种情况下，应先将输入填充到统一大小，再进行比较。

### 快速示例 — 为 Cookie 签名 {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ 切勿使用 `expected == *tag`
}
```

### 示例 — 验证 AEAD 标签（已为你内置） {#example-verifying-an-aead-tag-done-for-you}

高层 AEAD API（`Aes128Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）已经在内部使用了 `constant_time_eq`。只有当你在 AEAD 层以下工作时才需要手动调用它。

### 算法 — 为何 `diff == 0` 是安全的 {#algorithm-why-diff-0-is-safe}

末尾的 `diff == 0` 检查从一个 32 位整数生成 Bool。在大多数 CPU 架构上，`CMP` + `SETE` 会将其编译为单条无分支指令。在编译器可能插入条件跳转的架构上，`@verify(constant_time)` 属性会使代码生成降级为位运算（`diff |= (diff >> 16); diff |= (diff >> 8); …`）以保持无分支。

---

## 清零 — 从内存中清除秘密 {#zeroise-clearing-secrets-from-memory}

### 问题所在 {#the-problem-1}

当携带秘密的值（私钥、会话密钥、密码）离开作用域时，这些字节仍会留在内存中，直到其他数据覆盖它们。分页内存可能会通过交换分区（swap）落盘；核心转储（core dump）可能会捕获它；事后攻击者（对被扣押设备进行取证分析）也能恢复它们。

朴素的 `buf = [0; 32]` 无济于事 — 聪明的优化编译器会发现 `buf` 此后再也不会被读取，于是将整段清零作为“死存储消除（dead store elimination）”彻底删除。这一问题曾坑过所有语言中的密码学代码 — OpenSSL 不得不引入 `OPENSSL_cleanse`，libsodium 有 `sodium_memzero`，Rust 有 `zeroize` crate。

### 解决方案 {#the-fix-1}

一个 `zeroise` 函数应当：

1. 向内存写入零。
2. 具有编译器可见的副作用，以防止死存储消除 (DSE)。
3. 理想情况下在可用时使用平台特定系统调用（`explicit_bzero`、`memset_s`、`SecureZeroMemory`）。

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` 通过 `secure_zero` 编译器内建原语（intrinsic）路由，它会降级为易失性（volatile）LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）。由于该写入是易失性的，包括死存储消除和 `MemCpyOpt` 在内的优化遍（pass）在 `-O0` 到 `-O3` 以及 LTO 下都会保留它。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 通过易失性 memset 将字节切片清零。空切片为空操作。
public fn secure_zero(slice: &mut [Byte]);

/// 在保留字节长度的同时，将 `text` 中的每个字节替换为 NUL。
/// 拥有的存储会使用易失性写入擦除；字面量支持或共享的存储会被替换为全新的全零缓冲区。
public fn secure_zero_text(text: &mut Text);

/// 通过易失性 memset 将 `ptr` 处的 `n` 个字节清零。
/// 安全性：`ptr` 必须非空，且指向至少 `n` 个字节的可写、独占访问区域。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 快速示例 — 擦除临时密钥缓冲区 {#quick-example-wiping-a-temporary-key-buffer}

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

关键不变量与常见陷阱：

- **不会释放存储。** `secure_zero` 原地覆写字节，不会释放容器。请在擦除后释放或销毁该值。
- **仅覆盖传入的缓冲区。** 在调用 `secure_zero` 或 `secure_zero_text` 之前创建的副本仍保留其原始字节。
- **常量时间覆写。** 切片的每个字节都会在没有数据相关分支的情况下被写入。

### 最佳实践 — 纵深防御 {#best-practices-defence-in-depth}

- **短生命周期秘密。** 尽可能缩短密钥在作用域内的存活时间。仅在使用前立即从密钥库加载，使用后立即清零。
- **禁止调试打印。** 拒绝为秘密类型实现 `Debug` 格式化。未来的 `@opaque_debug` 属性将对此进行静态强制约束。
- **硬件密钥库。** 对于长期密钥，最理想的位置是根本不进入进程内存 — 硬件安全模块 (HSM)、平台 KMS，或仅在使用时解密的 TPM 封装二进制块。
- **避免 Drop-on-panic 隐患。** panic 时的析构异常可能会阻止清零执行。优先使用无论如何退出作用域都会执行清零的 [`ScopeGuard`](/zh/docs/stdlib/runtime) 模式。

---

## 与其他模块的关系 {#relationship-to-other-modules}

- [`mac/hmac`](/zh/docs/stdlib/mac) — HMAC-SHA-2 系列。务必使用 `constant_time_eq` 验证标签。
- [`aead`](/zh/docs/stdlib/security/aead) — AEAD 解密内部已使用 `constant_time_eq`。
- [`random`](/zh/docs/stdlib/random) — 密码学安全随机数生成器与确定性随机数生成器（`core.random.secure` / `core.random.deterministic`）。

---

## 文件布局 {#file-layout}

| 文件 | 作用 |
|---|---|
| `core/subtle/mod.vr` | 总览模块，重新导出 `constant_time` 与 `zeroize` |
| `core/subtle/constant_time.vr` | 时序安全的相等性比较（`constant_time_eq`）与三路比较（`constant_time_compare`） |
| `core/subtle/zeroize.vr` | 易失性内存擦除（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`） |

## 参考资料 {#references}

- [Bernstein 时序攻击论文](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — 针对 AES 的经典缓存时序攻击
- [`libsodium` 设计原则](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` crate](https://docs.rs/subtle/) — Rust 生态中类似的常量时间原语
