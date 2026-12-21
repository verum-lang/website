---
sidebar_position: 1
title: "security — 概览"
description: "Verum 的安全原语 —— 密码学、运行时分类标签、区域、能力与身份和密钥。统一的工业标准库。"
locale: "zh"
canonicalId: "stdlib/security/overview"
canonicalSha256: "14cbac91e2f63278"
slug: "/zh/docs/stdlib/security/overview"
---

# `core.security` — 概览 {#core-security-overview}

`core.security` 子树是 Verum 的整合安全层。它包含运行时分类标签和显式流比较；应用程序自行决定如何应用这些比较。这里没有并行的密码学栈，也没有捷径式的 FFI 包装器 —— TLS、QUIC、SPIFFE、gRPC 令牌以及应用级 AEAD 令牌之下的底层都是**同一份代码**。

## 设计原则 {#design-principles}

### 1. 单一水平层，零重复 {#1-single-horizontal-layer-zero-duplication}

核心架构决策是：密码学原语只存在一份，位于 `core.security` 中，并由所有协议共同消费。当 QUIC 数据包需要 AEAD 时，它调用的正是 TLS 1.3 记录层所使用的同一个 `aead.chacha20_poly1305`，同时也是应用程序本身可用于封装 Cookie 的同一个实现。

如果您发现自己想为“仅仅这一个用例”包装另一个密码学库，那是一个 Bug。请提交 Issue。

### 2. 精化类型化的密钥与 Nonce {#2-refinement-typed-keys-and-nonces}

所有密钥和 Nonce 类型都是定长字节数组。`AesKey128` 是 `[Byte; 16]`，`AesKey256` 是 `[Byte; 32]`，`ChaChaKey` 是 `[Byte; 32]`，每个 AEAD Nonce 都是 `[Byte; 12]`（遵循 RFC 8446 / RFC 9001 约定）。长度错误的密钥或 Nonce 会触发**类型错误**，而非运行时条件判断。困扰其他生态系统的加密 API 的 Nonce 重用 Bug，在结构上就更难被写出。

### 3. 构造即恒定时间 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

该层中的每个原语均以纯 Verum 实现，并在算法层面按恒定时间执行设计：

- 不存在依赖秘密数据的数据分支；
- 不存在以秘密字节作为索引的内存访问（AES 除外，它使用 S-box 查找 —— 参见 [`cipher`](/zh/docs/stdlib/security/cipher#side-channels)）；
- 固定次数的迭代；
- 通过 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle) 进行恒定时间比较。

所有密码学算法均直接通过 VBC 和原生 LLVM 降级编译，无需外部 C 库或单独的硬件加速垫片。

### 4. 生产优先，与标准对齐 {#4-production-first-standards-aligned}

各项算法标准定义了预期的行为和测试向量。在 Verum 中匹配这些向量需要特定 API 和后端的成功执行；已知限制请参见[运行时状态](#runtime-status)。

- FIPS 180-4（SHA-2 系列）
- FIPS 197（AES）
- NIST SP 800-38D（AES-GCM）
- NIST FIPS 203 / 204 / 205（ML-KEM / ML-DSA / SLH-DSA 后量子标准）
- RFC 2104（HMAC）、4231（HMAC 测试向量）
- RFC 5869（HKDF）
- RFC 7748（Curve25519 / X25519）
- RFC 8032（Ed25519）
- RFC 8439（ChaCha20-Poly1305）
- RFC 8446（TLS 1.3）、9001（QUIC）、9113（HTTP/2）
- RFC 9381（ECVRF —— 可验证随机函数）
- IETF draft-irtf-cfrg-bls-signature（BLS12-381 签名 + 门限聚合）
- IETF draft-irtf-cfrg-pairing-friendly-curves（BLS12-381 参数固定）
- BLAKE3 规范（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）
- Halo2 规范（Zcash Foundation，基于 Bowe / Grigg / Hopwood 2019）
- Ben-Sasson 等人的 STARK + FRI（2018）

## 模块映射 {#module-map}

下面的树形结构精确映射到 `core/security/` —— 每个文件名都链接到专门的文档页面。

```
# 摘要、MAC、熵和恒定时间原语不在此处：它们是字节上的计算，
# 仅依赖于 `core`，并且位于本模块之下，以便布隆过滤器可以在
# 不依赖密码学栈的情况下获取哈希。
#
#   core/hash/    — 校验和 / 快速 / 密码学 / 遗留   (参见: stdlib/hash)
#   core/mac/     — HMAC、Poly1305                     (参见: stdlib/mac)
#   core/random/  — 安全 vs 确定性                     (参见: stdlib/random)
#   core/subtle/  — 恒定时间比较、清零                 (参见: stdlib/subtle)
#
# 下方保留的是真正对信任进行推理的部分。

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 分组密码
│   └── chacha20.vr     — ChaCha20 流密码
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 签名 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381 配对曲线、门限与聚合签名
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 组参数集
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (基于 BLS12-381 的 Plonk 风格)
│   │   ├── circuit.vr  —   电路 DSL (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   通用 SRS + 仪式
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (抗量子安全、透明设置)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI 解析
│   ├── svid.vr         — X.509-SVID + JWT-SVID 类型
│   └── workload_api.vr — SPIRE 客户端
├── secrets/
│   ├── core_protocol.vr — 密钥后端抽象
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — 运行时分类标签
└── regions.vr          — 基于区域的隔离
```

## 文档映射 {#documentation-map}

### 密码学原语 {#cryptographic-primitives}

- [**`kdf`**](/zh/docs/stdlib/security/kdf) —— HKDF（Extract/Expand）
- [**`cipher`**](/zh/docs/stdlib/security/cipher) —— AES、ChaCha20
- [**`aead`**](/zh/docs/stdlib/security/aead) —— AES-GCM、ChaCha20-Poly1305
- [**`ecc`**](/zh/docs/stdlib/security/ecc) —— Ed25519、P-256、X25519、ECVRF (RFC 9381)、BLS12-381（配对 + 门限签名）
- [**`pq`**](/zh/docs/stdlib/security/pq) —— ML-KEM、ML-DSA、SPHINCS+ 后量子密码学
- [**`zk`**](/zh/docs/stdlib/security/zk) —— Halo2 + KZG10 (BLS12-381) 与 STARK + FRI（抗量子安全）

### 本模块之下 —— 字节原语，而非安全策略 {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/zh/docs/stdlib/hash) —— 按保障级别分组的摘要：校验和 / 快速 / 密码学 / 遗留
- [**`core.mac`**](/zh/docs/stdlib/mac) —— HMAC-SHA 系列 + Poly1305
- [**`core.random`**](/zh/docs/stdlib/random) —— 安全（CSPRNG）vs 确定性（可复现）
- [**`core.subtle`**](/zh/docs/stdlib/subtle) —— 恒定时间比较、清零

### 身份、密钥与策略 {#identity-secrets-policy}

- [**`spiffe`**](/zh/docs/stdlib/security/spiffe) —— 工作负载身份（SPIFFE/SPIRE）
- [**`secrets`**](/zh/docs/stdlib/security/secrets) —— 云端 / Vault 密钥后端
- [**`labels`**](/zh/docs/stdlib/security/labels) —— 运行时标签与流比较
- [**`regions`**](/zh/docs/stdlib/security/regions) —— 基于区域的隔离
- [**`capabilities`**](/zh/docs/stdlib/security/capabilities) —— 能力限制与注解局限性

## TLS 1.3 / QUIC 密码套件覆盖率 {#tls-1-3-quic-cipher-suite-coverage}

该矩阵是“单一水平层”主张的具体证明。QUIC 协商的每一个 TLS 1.3 密码套件都可以仅使用此子树中的模块来实现。

| 密码套件 | 哈希 | KDF | AEAD | 密钥交换 (KEX) |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/zh/docs/stdlib/hash) | [`hkdf_sha256`](/zh/docs/stdlib/security/kdf) | [`aes_gcm-128`](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/zh/docs/stdlib/hash) | [`hkdf_sha384`](/zh/docs/stdlib/security/kdf) | [`aes_gcm-256`](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/zh/docs/stdlib/hash) | [`hkdf_sha256`](/zh/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |
| `X25519MLKEM768`（PQ 混合） | — | — | — | [`x25519`](/zh/docs/stdlib/security/ecc) + [`ml_kem-768`](/zh/docs/stdlib/security/pq) |

:::caution{title="该矩阵所声明的内容与未声明的内容"}

`X25519`、`ML-KEM`、`ML-DSA`、`SLH-DSA`、`BLS12-381`、`Halo2` 与 `STARK` 均采用纯 Verum 实现，不依赖外部 C 垫片或未注册的内建原语。端到端协议一致性仍需针对各算法与各执行层级分别验证；各原语当前的分层支持状态请参见下表。

:::

## 威胁模型及本层未覆盖的范畴 {#threat-model-and-what-the-layer-does-not-cover}

- **端点失陷。** 如果进程已被攻陷，本库采取的任何措施都无法阻止密钥窃取。对于高价值密钥，请使用硬件支持的密钥库（通过 [`secrets`](/zh/docs/stdlib/security/secrets) 对接平台 KMS、HSM）。

- **物理侧信道。** 功耗分析、电磁辐射、声学攻击不在本层覆盖范围内。如果您需要抵御此类攻击，请在 TEE（Intel SGX / TDX、AMD SEV-SNP、ARM CCA）内运行您的密钥代码。本库的恒定时间规范仅防范*时间*侧信道。

- **密码分析破解。** 当某个原语被攻破时，本库的缓解措施是在下一个版本中通过编译期警告标记弃用，并提供迁移路径。带有公开配置的下游协议（TLS 1.3 密码套件协商）会将已攻破的原语从默认配置中移除，同时保留在显式选择加入（opt-in）标志下可用。

- **一次性密钥的误用。** Poly1305 的安全性取决于 MAC 密钥**仅使用一次**。[`aead`](/zh/docs/stdlib/security/aead) 构造会为每条消息从 ChaCha20 派生一个新的 Poly1305 密钥 —— 如果您在构建自定义方案，请遵循相同的模式。

- **弱随机数生成器（RNG）。** 本库中的所有随机性均来自平台 CSPRNG（`getrandom(2)`、`arc4random_buf`、`BCryptGenRandom`）。除非您的“随机”字节源自经过审计的 CSPRNG，否则请勿自行提供。

## 与其他 Verum 文档的关系 {#relationship-to-other-verum-docs}

- **[guides/security](/zh/docs/guides/security)** —— 面向实践者的高级指南：Verum 通过构造防止了什么，以及哪些方面需要程序员遵守规范。
- **[language/cbgr](/zh/docs/language/cbgr)** —— 内存安全。
- **[verification/contracts](/zh/docs/verification/contracts)** —— 密码学函数的形式化契约（恒定时间精化与 Nonce 不重用不变式正在推进中）。
- **[stdlib/net](/zh/docs/stdlib/net)** —— TLS 1.3 记录层、QUIC、HTTP/3 均消费此处的原语。

## 运行时状态 {#runtime-status}

| 原语 | 状态 | 说明 |
|---|---|---|
| SHA-256、SHA-384、SHA-512 | 部分支持 | 纯 Verum 实现；`Sha256.digest` 在解释器下符合 FIPS 180-4 测试向量。原生 AOT 摘要执行仍受限于定长数组表示，每种算法仍需单独验证；参见 [`core.hash`](/zh/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。 |
| SHA-3 / SHAKE | 纯 Verum | 纯 Verum Keccak-f[1600] 海绵结构，支持 SHA3-256/384/512 与 SHAKE128/256（与 ML-KEM、ML-DSA 和 SLH-DSA 共用）。 |
| SHA-1（遗留） | 解释器 | 纯 Verum；在解释器下符合已知答案测试向量（`abc` → `a9993e36…`）；原生 AOT 执行仍受限于定长字节数组字段降级。 |
| BLAKE3 | 解释器 | 纯 Verum；在解释器下符合已知答案测试向量（`abc` → `6437b3ac…`）；原生 AOT 执行仍受限于定长字节数组字段降级。 |
| HMAC-SHA-{256,384,512} | 部分支持 | 纯 Verum；`hmac_sha256` 在解释器下通过 RFC 4231 测试向量；原生 AOT 执行需单独验证。参见 [HMAC](/zh/docs/stdlib/mac#hmac)。 |
| HKDF-SHA-{256,384,512} | 部分支持 | 纯 Verum；`hkdf_sha256` 在解释器下可端到端运行；原生 AOT 执行需单独验证。参见 [HKDF](/zh/docs/stdlib/security/kdf)。 |
| AES-128（分组密码） | 双层 | 纯 Verum 参考实现，已在 Tier 0 和 Tier 1 AOT 下针对 FIPS-197 C.1 向量验证（密钥 `2b7e151628aed2a6abf7158809cf4f3c`，明文 `3243f6a8885a308d313198a2e0370734`，密文 `3925841d02dc09fbdc118597196a0b32`）。 |
| AES-256（分组密码） | 双层 | 纯 Verum 实现，已在 Tier 0 和 Tier 1 AOT 下针对 FIPS-197 C.3 向量验证（密钥 `000102…1f`，明文 `00112233445566778899aabbccddeeff`，密文 `8ea2b7ca516745bfeafc49904b496089`）。 |
| AES-GCM | 解释器 | TLS/QUIC 使用的 12 字节 IV 路径在解释器下通过。原生 AOT 当前在 `gcm_encrypt_common` 中通过紧凑字节数组字段引用读取 GHASH 子密钥时会发生故障。 |
| ChaCha20 | 解释器 | 在解释器下验证通过的纯 Verum RFC 8439 流密码；原生 AOT 当前在索引返回的紧凑 `[Byte; 64]` 块时会发生故障。 |
| Poly1305 | 解释器 | 5 × 26 位肢实现在解释器下验证通过；原生 AOT 当前在 `Poly1305.update` 内部读取紧凑 `[Byte; N]` 缓冲区字段时会发生故障。 |
| ChaCha20-Poly1305 AEAD | 解释器 | 在解释器下验证通过的纯 Verum RFC 8439 AEAD；原生 AOT 存在上述 ChaCha20 与 Poly1305 紧凑数组降级限制。 |
| X25519 | 解释器 | 公钥派生与密钥协商从源码和序列化字节码均可复现 RFC 7748 向量。原生标量操作实现了 Montgomery 阶梯算法；公共方法的原生构建仍可能触发定长数组降级限制。 |
| ML-KEM | 纯 Verum | FIPS 203 ML-KEM-512 / 768 / 1024 纯 Verum 实现（`core/security/pq/ml_kem.vr`），基于 SHA-3 / SHAKE、NTT 算术与隐式拒绝解封装。 |
| ML-DSA | 纯 Verum | FIPS 204 ML-DSA-44 / 65 / 87 纯 Verum 实现（`core/security/pq/ml_dsa.vr`），支持对冲签名与验证。 |
| SLH-DSA (SPHINCS+) | 纯 Verum | FIPS 205 全部 12 组参数集（SHA-2 与 SHAKE，`s`/`f`）纯 Verum 实现（`core/security/pq/sphincs_plus.vr`），采用迭代式 treehash 构造。 |
| BLS12-381 | 纯 Verum | 32 位肢 CIOS Montgomery 算术、扩域塔 `F_{p^2} -> F_{p^6} -> F_{p^12}`、点解压缩、optimal Ate 配对、多重配对、双线性、RFC 9380 SSWU 哈希到曲线、IETF draft-05 签名、聚合及门限 Shamir 组合（`core/security/ecc/bls12_381.vr`）；在 Tier 1 AOT 与 Tier 0 中原生执行，且在文档化 OS ABI 之外不依赖 libc。 |
| Halo2 + KZG10 & STARK + FRI | 纯 Verum | 基于 BLS12-381 的纯 Verum Plonkish + KZG10 引擎（`core/security/zk/halo2/engine.vr`）以及基于 Goldilocks / BabyBear / Mersenne31 / 自定义素域的 STARK + FRI 引擎（`core/security/zk/stark/engine.vr`）。 |
| Ed25519 | 纯 Verum | 位于 `core/security/ecc/ed25519.vr` 中的 RFC 8032 签名（与 ECVRF 共享）。 |
| P-256（ECDSA + ECDHE） | 纯 Verum | 位于 `core/security/ecc/p256.vr` 中的 FIPS 186-4 NIST P-256 曲线算术、ECDH 与 ECDSA。 |
| RSA（PKCS#1 v1.5 / PSS / OAEP） | 纯 Verum | 纯 Verum 实现的签名验证（`core/security/sig/rsa.vr`）与 OAEP 加密（`core/security/encrypt/rsa_oaep.vr`）。 |
| AES-GCM-SIV | 部分支持 | 抗 Nonce 误用 AEAD。 |

## 引用 {#citations}

在论文或审计报告中引用本库时，请使用：

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

实现与以下标准对齐：

- NIST FIPS 180-4（安全哈希标准）
- NIST FIPS 197（高级加密标准）
- NIST FIPS 203（基于模块格的密钥封装）
- NIST FIPS 204（基于模块格的数字签名）
- NIST SP 800-38D（伽罗瓦/计数器模式）
- IETF RFC 2104、4231、5869、7748、8439、8446、9001
