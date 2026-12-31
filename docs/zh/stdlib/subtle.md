---
sidebar_position: 8
title: "subtle — 常量时间操作与内存清零"
description: "由机器绝不能做的事所定义的操作 —— 绝不泄露时序信息，绝不省略内存擦除。"
status: partial
status_detail: "core-tests/subtle/constant_time 在解释器下为 stable，core-tests/subtle/zeroize 与 core-tests/security/util/constant_time 具备 partial 解释器覆盖（并在代码生成层面固定了 volatile-memset 保留行为）；core-tests/security/util/zeroize 仍未验证，原生 AOT 一致性单独追踪。"
locale: "zh"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/zh/docs/stdlib/subtle"
---

# `core.subtle` — 由“绝不能发生之事”定义的操作 {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5（`byte-primitive`）—— 关注侧信道安全的比较与易失性内存擦除**

普通代码由它计算出的值来规范。`core.subtle` 中的原语则由它在计算过程中**绝不能**发生的事情来规范——这正是为什么朴素的改写可以通过单元测试，却会在生产环境中泄露秘密。

- `core.subtle.constant_time` —— 采用无分支位掩码而非短路 `==` 构造的字节切片相等性判断、UTF-8 `Text` 相等性判断与三路字节切片比较。
- `core.subtle.zeroize` —— 能够跨优化级别抵御死存储消除（DSE）的易失性内存擦除（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`）。

随机数位于 [`core.random`](/zh/docs/stdlib/random)，在那里必须在 `mount` 行显式选择 CSPRNG（`core.random.secure`）或可复现生成器（`core.random.deterministic`）。

## 选择侧信道安全原语 {#choosing-a-subtle-primitive}

| 需求 | 会失败的朴素替代方案 | 应使用的原语 |
|---|---|---|
| 将秘密标签或密钥与不可信字节进行比较 | `==`（在首个不同字节处提前退出） | [`constant_time_eq`](#constant-time-equality) |
| 比较秘密 UTF-8 字符串（十六进制摘要、Bearer 令牌、base64 MAC） | 对 `Text` 使用 `==`（在首个不同字节处短路） | [`constant_time_eq_text`](#constant-time-equality) |
| 比较大整数或定长秘密字节数组 | 字典序 `<` / `==` 循环 | [`constant_time_compare`](#constant-time-equality) |
| 在释放前擦除秘密字节切片或缓冲区 | 普通赋值或非易失性 `memset`（会被 DSE 删除） | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| 在释放前擦除秘密 UTF-8 `Text` 缓冲区 | 重新赋值或直接释放 `Text` 而不清零 | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| 验证带密钥的 HMAC 或 Poly1305 认证标签 | 计算标签后使用 `==` 进行校验 | [`core.mac`](/zh/docs/stdlib/mac)（`verify_hmac_*` / `poly1305_verify` 内部委托给 `constant_time_eq`） |

## 快速开始 {#quick-start}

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

## 常量时间相等性 {#constant-time-equality}

### 为何普通 `==` 会失败 {#why-ordinary-fails}

使用 `==` 比较两个字节切片会在首个不匹配处短路退出。执行耗时随匹配前缀的长度线性变化，使攻击者能够通过提交重复探测逐字节恢复秘密 MAC 标签或令牌。

### 源码级无分支实现 {#source-level-branchless-implementation}

`core.subtle.constant_time` 在 Verum 源码层面避免了依赖秘密数据的分支以及依赖秘密数据的内存查表：

- `constant_time_eq(a, b)` 先检查公开长度，然后遍历每一个字节累加 `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`，最后在循环外一次性测试 `diff == 0`。
- `constant_time_eq_text(a, b)` 直接委托给底层 UTF-8 字节切片上的 `constant_time_eq(a.as_bytes(), b.as_bytes())`，使秘密字符串比较共享同一套无分支累加器。
- `constant_time_compare(a, b)` 遍历等长切片的每一个字节，并使用无分支零掩码 `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`，从而在循环内部不产生分支地锁存首个非零字节差异；仅在末尾对最终公开返回值（`-1`、`0` 或 `1`）进行分类。

### API 表面 {#api-surface}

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

| 函数 | 返回值 | 长度不等时的行为 |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | 立即返回 `false`；长度视为公开信息 |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | 立即返回 `false`；UTF-8 字节长度视为公开信息 |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int`（`-1`、`0`、`1`） | 立即比较长度（若 `a.len() < b.len()` 则返回 `-1`，否则返回 `1`） |

:::warning{title="@verify(constant_time) 的当前代码生成边界"}
这三个函数在源码中均带有 `@verify(constant_time)` 以表明设计意图，并采用在源码级避免依赖秘密分支的纯 Verum 位掩码算法。**编译器/代码生成层面对常量时间机器码降级的自动验证尚未强制启用**：LLVM 优化遍目前尚未受 `@verify(constant_time)` 门控或自动审计以证明没有任何目标指令引入了依赖秘密数据的分支。在硬件级时序保证至关重要的场景中，请针对你的目标平台与优化级别检查生成的目标汇编代码。
:::

### 何时使用 {#when-to-use}

在比较以下数据时，请始终使用 `constant_time_eq`（针对字节切片）或 `constant_time_eq_text`（针对 UTF-8 `Text` 值），而不要使用 `==`：

- HMAC、Poly1305 或带密钥 BLAKE3 认证标签（原始字节、十六进制或 base64）。
- 口令哈希、Bearer 令牌、API 密钥与会话标识符。
- 证书指纹与签名字节分量。

高层 AEAD 解密（`Aes128Gcm.decrypt`、`Aes256Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）已在内部调用了 `constant_time_eq`。如果长度本身也是秘密信息，请在比较前将两个输入填充至统一的固定长度。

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

## 内存清零 —— 从内存中清除秘密 {#zeroise-clearing-secrets-from-memory}

### 为何普通清零会失败 {#why-plain-zeroing-fails}

在缓冲区离开作用域前向其写入零属于死存储（dead store）：优化遍（`DeadStoreElimination`、`MemCpyOpt`）可能会将非易失性存储完全消除，从而把密钥或明文残留在进程内存、交换分区或崩溃转储中。

### API 表面 —— `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` 路由至 `secure_zero` VBC 内建原语，后者会降级为易失性 LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）。由于写入带有 `volatile` 属性，从 `-O0` 到 `-O3` 及 LTO 的优化遍都会保留这次覆写。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 通过易失性 memset 将字节切片清零。空切片为空操作。
public fn secure_zero(slice: &mut [Byte]);

/// 将 `text` 中的每个字节替换为 NUL，同时保留字节长度。
/// 拥有所有权的存储通过易失性写入擦除；字面量支持或共享的
/// 存储则被替换为全新的全零缓冲区。
public fn secure_zero_text(text: &mut Text);

/// 通过易失性 memset 将 `ptr` 处的 `n` 个字节清零。
/// 安全性要求：`ptr` 必须非空，且指向至少 `n` 字节的可写、独占访问区域。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 快速示例 —— 擦除临时密钥材料 {#quick-example-wiping-ephemeral-key-material}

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

### 不变量与常见陷阱 {#invariants-and-pitfalls}

- **不释放底层存储。** `secure_zero` 就地覆写字节而不释放容器。请在擦除后再执行丢弃或释放。
- **仅覆盖传入的缓冲区。** 此前被克隆出来的任何副本仍保留原始字节；请避免对秘密缓冲区进行意外克隆。
- **要求独占访问。** 切片擦除强制要求独占可变借用；`secure_zero_bytes` 要求调用方在 `n` 个字节范围内维护有效性及独占性。
- **短生命周期秘密与错误路径清理。** 仅在所需的最小作用域内加载密钥材料，并确保在错误返回路径与正常返回路径上均执行擦除。避免在日志或诊断信息中打印秘密缓冲区。

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/subtle/mod.vr` | 导出 `constant_time` 与 `zeroize` 的伞形模块 |
| `core/subtle/constant_time.vr` | `constant_time_eq`、`constant_time_eq_text` 与 `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`、`secure_zero_text` 与 `secure_zero_bytes` |

## 另请参阅 {#see-also}

- [`core.mac`](/zh/docs/stdlib/mac) —— HMAC 与 Poly1305 标签生成（与 `constant_time_eq` 配合验证）
- [`core.security.aead`](/zh/docs/stdlib/security/aead) —— 内部使用 `constant_time_eq` 的认证加密
- [`core.security.spiffe`](/zh/docs/stdlib/security/spiffe) —— 使用 `secure_zero` 擦除的工作负载身份凭据
- [`core.random`](/zh/docs/stdlib/random) —— `core.random.secure` CSPRNG 与 `core.random.deterministic`
