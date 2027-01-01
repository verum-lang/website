---
sidebar_position: 1
title: "security — 概览"
description: "Verum 的安全原语 —— 密码学、PKI、供应链验证、运行时分类标签、区域、权限门控、工作负载身份与密钥管理。"
status: partial
status_detail: "横跨 Ring 1.5（aead、cipher、ecc、kdf.hkdf、kdf.pbkdf2）、Ring 5（领域安全）与 Ring 5.5（集成客户端）。解释器一致性测试套件已通过 aead、cipher、ecc、kdf.{hkdf, pbkdf2}、pq.{ml_kem, ml_dsa, sphincs_plus}、zk.{halo2, stark.air}、身份认证原语（jwt、cose、otp、password_hash、token、hpke、merkle）、transparency_log、x509 子模块（包括 ext/key_usage、name、ocsp、path_building、path_validation、sct、server_identity、spki、time、trust_store）、tuf.{canonical, repository, role_verify}、sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}、webauthn.{attestation, authenticator_data, cose_key}、oidc、provenance、spiffe.{id, svid}、secrets.{core_protocol, aws, gcp, vault}、aws_credentials、permission、labels、regions、sig.rsa 与 encrypt.rsa_oaep，并在 kdf.argon2（快速套件）、sigstore.rekor、util.zeroize 与 webauthn.types 上具备经实测的 partial 覆盖；x509 validity_test、zk.stark.verifier 与原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/zh/docs/stdlib/security/overview"
---

# `core.security` — 概览 {#core-security-overview}

**Ring 1.5（`byte-primitive`）/ Ring 5（`domain`）/ Ring 5.5（`integration-client`）— 整合的纯 Verum 安全库**

`core.security` 子树是 Verum 的整合安全层。这里没有并行的密码学栈，也没有 C FFI 垫片：TLS 1.3、QUIC、SPIFFE、WebAuthn、Sigstore、TUF 以及应用级令牌全部构建于同一套纯 Verum 实现之上。

不依赖信任策略的字节级原语位于该子树下方的 Ring 1.5（`core.hash`、`core.mac`、`core.random`、`core.subtle`），而 `core.security` 内部的纯密码学算法（`cipher`、`aead`、`ecc`、`kdf.hkdf`、`kdf.pbkdf2`）同样位于 Ring 1.5，以便 `core.net` 和 `core.cog` 能够直接消费而不产生向上依赖。网络化客户端（`spiffe.workload_api`、`x509.{crl_client, ocsp_client, verifier}`、`sigstore`、`tuf`、`oidc`、`transparency_log`、`secrets`）则位于 `core.net` 之上的 Ring 5.5。

## 设计原则 {#design-principles}

### 1. 单一水平层，零重复 {#1-single-horizontal-layer-zero-duplication}

密码学原语只存在一份，并由所有协议和用户代码共同复用。当 QUIC 封装数据包时，它调用的正是 TLS 1.3 与应用层令牌加密所使用的同一个 `core.security.aead.chacha20_poly1305`。

### 2. 定长密钥与 Nonce {#2-fixed-size-keys-and-nonces}

所有密钥与 Nonce 类型均为定长字节数组：`AesKey128` 是 `[Byte; 16]`，`AesKey256` 是 `[Byte; 32]`，`ChaChaKey` 是 `[Byte; 32]`，AEAD Nonce 是 `[Byte; 12]`。尺寸不匹配的密钥或 Nonce 会在类型检查阶段失败，而不会在运行时静默截断或触发 panic。

### 3. 构造即恒定时间 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

本层中的原语均以纯 Verum 实现，并在源码层面按避免依赖秘密的时序泄漏来组织结构：

- 不存在依赖秘密的控制流分支；
- 不存在以秘密为索引的内存查找（已注明的 AES S-box 查表除外 —— 参见 [`cipher`](/zh/docs/stdlib/security/cipher#side-channels)）；
- 固定的迭代次数上界；
- 通过 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle) 执行时序安全比较。

所有密码学算法均直接通过 VBC 与原生 LLVM 降级进行编译，无需外部 C 库或单独的硬件加速垫片。编译器强制的自动恒定时间代码生成验证尚未启用；参见 [`core.subtle`](/zh/docs/stdlib/subtle)。

### 4. 对齐行业标准 {#4-standards-aligned}

各实现遵循已发布的标准及已知答案测试向量（跨解释器与 AOT 执行层的各算法运行状态汇总于[运行时状态](#runtime-status)）：

- FIPS 180-4（SHA-2）、FIPS 202（SHA-3 / SHAKE）、FIPS 197（AES）、SP 800-38D（AES-GCM）
- FIPS 203（ML-KEM）、FIPS 204（ML-DSA）、FIPS 205（SLH-DSA / SPHINCS+）
- RFC 2104 / 4231（HMAC）、RFC 5869（HKDF）、RFC 8018（PBKDF2）、RFC 9106（Argon2id）
- RFC 7748（X25519）、RFC 8032（Ed25519）、FIPS 186-4（P-256）、RFC 8017（RSA PKCS#1 v1.5 / PSS / OAEP）
- RFC 8439（ChaCha20-Poly1305）、RFC 9180（HPKE）、RFC 9381（ECVRF）
- RFC 5280（X.509）、RFC 7515 / 7519（JWS / JWT）、RFC 9052（COSE）、RFC 4226 / 6238（HOTP / TOTP）
- RFC 6962 / 9162（证书 / 透明日志）、TUF、SLSA / in-toto / DSSE、Sigstore、WebAuthn / FIDO2、OIDC
- IETF draft-irtf-cfrg-bls-signature（BLS12-381）、Halo2 + KZG10、STARK + FRI

## 模块总览 {#module-map}

```text
# 位于 core.security 之下的 Ring 1.5 字节原语：
#   core/hash/    — 校验和 / 快速 / 密码学 / 遗留      (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}、Poly1305 (stdlib/mac)
#   core/random/  — 安全 CSPRNG 与确定性 PRNG          (stdlib/random)
#   core/subtle/  — 恒定时间比较、内存清零              (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 分组密码 (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 流密码 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 签名 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 配对、聚合与门限签名 (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 与 RSA-PSS 验签 (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP 公钥加密 (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — 基于 BLS12-381 的 Halo2 + KZG10 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI 透明证明 (air, prover, verifier, engine)
├── x509/                   — X.509 DER 证书、扩展、链/路径验证、
│                             信任库、SPKI、SCT、CRL/OCSP 客户端与验证器 (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR 对象签名与加密 (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) 与 TOTP (RFC 6238)
├── password_hash.vr        — PHC 模块化格式 (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — 密码学随机令牌（URL 安全、十六进制、数字）
├── hpke/                   — 混合公钥加密 (RFC 9180)
├── merkle.vr               — RFC 6962 二叉 Merkle 树与包含性证明
├── transparency_log.vr     — 只追加透明日志、检查点、一致性证明 (Ring 5.5)
├── provenance.vr           — DSSE 信封、in-toto 声明、SLSA Build L3 证明
├── tuf/                    — 更新框架 TUF（客户端、仓库、角色验证；Ring 5.5）
├── sigstore/               — 无密钥签名验证（Fulcio、Rekor、检查点；Ring 5.5）
├── webauthn/               — FIDO2 / WebAuthn 注册与认证流程
├── oidc.vr                 — OpenID Connect 发现、JWKS 缓存、令牌校验 (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI 解析 (Ring 5)
│   ├── svid.vr             — X.509-SVID 与 JWT-SVID 类型 (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API 客户端 (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore 协议 (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager 客户端 (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager 客户端 (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 客户端 (Ring 5.5)
├── aws_credentials.vr      — 共享 AWS IAM / STS 凭据材料 (Ring 5)
├── permission.vr           — 运行时权限路由门控 (`PermissionScope`、`check_permission`)
├── labels.vr               — 运行时分类标签 (`Label`、`Labeled<T>`、`flows_to`、`join`)
└── regions.vr              — Tofte-Talpin 区域演算模型
```

伞状模块 `core.security` 重导出了 `Sha256`、`Sha1`、`Blake3`、`blake3`、`blake3_keyed`、`blake3_derive_key`、`HmacSha256`、`hmac_sha256`、`hkdf_extract_sha256`、`hkdf_expand_sha256`、`hkdf_sha256`、`HkdfError`、`constant_time_eq` 以及 `constant_time_compare`。

## 选择安全模块 {#choosing-a-security-module}

| 需求 | 模块 | Ring | 专题页面 |
| --- | --- | --- | --- |
| 认证加密（AES-GCM、ChaCha20-Poly1305） | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| 密钥派生与密码哈希（HKDF、PBKDF2、Argon2id） | `core.security.kdf`、`core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| 数字签名与密钥交换（Ed25519、P-256、X25519、BLS12-381、RSA） | `core.security.ecc`、`core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| 后量子 KEM 与签名（ML-KEM、ML-DSA、SLH-DSA） | `core.security.pq` | Ring 5 | [后量子密码](./pq) |
| 零知识证明（Halo2/KZG10、STARK/FRI） | `core.security.zk` | Ring 5 | [零知识证明](./zk) |
| 令牌、MFA、WebAuthn、HPKE、Merkle 与供应链（JWT、COSE、TOTP、TUF、Sigstore） | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [身份认证原语](./auth-primitives) |
| 工作负载身份（SPIFFE / SPIRE SVID）与云端密钥存储 | `core.security.spiffe`、`core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [密钥管理](./secrets) |
| 运行时权限门控、IFC 信息流标签与区域生命周期 | `core.security.{permission, labels, regions}` | Ring 5 | [能力](./capabilities) · [标签](./labels) · [区域](./regions) |

## 快速开始 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## 文档导航 {#documentation-map}

### 密码学原语 {#cryptographic-primitives}

- [**`kdf`**](/zh/docs/stdlib/security/kdf) — HKDF、PBKDF2-HMAC 与 Argon2id
- [**`cipher`**](/zh/docs/stdlib/security/cipher) — AES-128 / AES-256 与 ChaCha20
- [**`aead`**](/zh/docs/stdlib/security/aead) — AES-GCM 与 ChaCha20-Poly1305
- [**`ecc`**](/zh/docs/stdlib/security/ecc) — Ed25519、NIST P-256、X25519、ECVRF 与 BLS12-381
- [**`pq`**](/zh/docs/stdlib/security/pq) — ML-KEM、ML-DSA 与 SLH-DSA（SPHINCS+）
- [**`zk`**](/zh/docs/stdlib/security/zk) — Halo2 + KZG10 与 STARK + FRI

### 身份认证、令牌与高层原语 {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/zh/docs/stdlib/security/auth-primitives) — JWT、COSE、HOTP/TOTP、`token`、PHC `password_hash`（PBKDF2 + Argon2id）、HPKE 与 Merkle 证明

### 下层模块 — 字节原语 {#below-this-module-byte-primitives}

- [**`core.hash`**](/zh/docs/stdlib/hash) — 按保证级别分组的摘要算法：校验和 / 快速 / 密码学 / 遗留
- [**`core.mac`**](/zh/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} 与 Poly1305
- [**`core.random`**](/zh/docs/stdlib/random) — 安全 CSPRNG 与确定性 PRNG
- [**`core.subtle`**](/zh/docs/stdlib/subtle) — 恒定时间比较与易失性内存清零

### 身份、密钥与策略 {#identity-secrets-and-policy}

- [**`spiffe`**](/zh/docs/stdlib/security/spiffe) — 工作负载身份（SPIFFE / SPIRE）
- [**`secrets`**](/zh/docs/stdlib/security/secrets) — AWS、GCP 与 Vault 密钥后端
- [**`capabilities`**](/zh/docs/stdlib/security/capabilities) — `core.security.permission`、值级能力与编译器注解边界
- [**`labels`**](/zh/docs/stdlib/security/labels) — 运行时分类标签与信息流比较
- [**`regions`**](/zh/docs/stdlib/security/regions) — Tofte-Talpin 区域演算模型

## TLS 1.3 / QUIC 密码套件覆盖 {#tls-1-3-quic-cipher-suite-coverage}

QUIC 协商的每一种 TLS 1.3 密码套件均直接由 Ring 1.5 原语组合而成：

| 密码套件 | 哈希 | KDF | AEAD | 密钥交换 |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/zh/docs/stdlib/hash) | [`hkdf_sha256`](/zh/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/zh/docs/stdlib/hash) | [`hkdf_sha384`](/zh/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/zh/docs/stdlib/hash) | [`hkdf_sha256`](/zh/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/zh/docs/stdlib/security/aead) | [`x25519`](/zh/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE 也会通过 `NamedGroup.Secp256r1` 进行协商；后量子混合方案 `X25519MLKEM768` 可使用 Ring 5 的 [`ml_kem`](/zh/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256` 手动组合实现，目前尚未接入 `core.net.tls13` 协商流程。)*

## 威胁模型与边界 {#threat-model-and-boundaries}

- **端点失陷。** 进程内密码学无法防御已被攻破的宿主或进程内存转储。请通过 [`secrets`](/zh/docs/stdlib/security/secrets) 将根密钥保存在外部 KMS/HSM 后端中。
- **物理侧信道。** 功耗、电磁辐射与故障注入攻击超出软件层的防护范围。
- **一次性密钥与 Nonce。** 切勿复用 Poly1305 密钥或 AEAD 的 `(key, nonce)` 密钥对。
- **熵源。** 密码学随机数必须来自 [`core.random.secure`](/zh/docs/stdlib/random)，绝不能使用 `core.random.deterministic`。

## 运行时状态 {#runtime-status}

| 原语 | 状态 | 说明 |
|---|---|---|
| SHA-256、SHA-384、SHA-512 | Partial | 纯 Verum 实现；`Sha256.digest` 在解释器下匹配 FIPS 180-4 向量。原生 AOT 执行存在定长数组表示限制，各算法需分别验证；参见 [`core.hash`](/zh/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。 |
| SHA-3 / SHAKE | Pure Verum | 纯 Verum Keccak-f[1600] 海绵结构，支撑 `Sha3_256`、`Sha3_512`、`Shake128` 与 `Shake256`（由 ML-KEM、ML-DSA 与 SLH-DSA 共用）。 |
| SHA-1（遗留） | Interpreter | 纯 Verum（`core.hash.legacy.sha1`）；仅用于旧协议互操作。 |
| BLAKE3 | Interpreter | 纯 Verum（`core.hash.crypto.blake3`）；支持无密钥、带密钥、KDF 与 XOF 模式。 |
| HMAC-SHA-{1, 256, 384, 512} | Partial | 纯 Verum；`hmac_sha256` 在解释器下通过 RFC 4231 向量；原生 AOT 需单独验证。参见 [HMAC](/zh/docs/stdlib/mac#hmac)。 |
| HKDF、PBKDF2、Argon2id | Partial / Pure Verum | `hkdf.vr`、`pbkdf2.vr` 与 `argon2.vr`（RFC 9106 Argon2id + BLAKE2b）均为纯 Verum；参见 [`kdf`](/zh/docs/stdlib/security/kdf)。 |
| AES-128 / AES-256（分组密码） | Both tiers | 纯 Verum 参考实现已在解释器与 AOT 上通过 FIPS 197 C.1 / C.3 向量验证。 |
| AES-GCM | Interpreter | 12 字节 Nonce 路径已在解释器下验证；原生 AOT 目前受限于紧致字节数组字段降级限制。 |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | 纯 Verum RFC 8439 实现已在解释器下验证；原生 AOT 存在同样的紧致数组降级限制。 |
| Ed25519 / P-256 / ECVRF / X25519 | Pure Verum + X25519 intrinsic | Ed25519、P-256 与 ECVRF 位于 `core/security/ecc/`，采用纯 Verum 实现；X25519 将标量乘法委托给 `@intrinsic("verum.x25519.scalar_mult")`，并在解释器下可复现 RFC 7748 向量。 |
| BLS12-381 | Pure Verum | 纯 Verum CIOS Montgomery 算术、扩域塔 `F_{p^2} → F_{p^6} → F_{p^12}`、optimal Ate 配对、RFC 9380 SSWU 哈希到曲线、聚合与 Shamir 门限组合（`core/security/ecc/bls12_381.vr`）。 |
| RSA（PKCS#1 v1.5 / PSS / OAEP） | Partial | 验签（`core/security/sig/rsa.vr`）具备部分双层覆盖；OAEP 加密位于 `core/security/encrypt/rsa_oaep.vr`。 |
| ML-KEM / ML-DSA / SLH-DSA | Pure Verum | 位于 `core/security/pq/` 下的 FIPS 203、FIPS 204 与 FIPS 205 纯 Verum 实现。 |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | 位于 `core/security/zk/halo2/` 与 `core/security/zk/stark/` 下的纯 Verum 引擎。 |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partial | 位于 `core/security/` 下的纯 Verum 模块；`x509` 子模块（包括 `ext/key_usage`、`name`、`ocsp`、`path_building`、`path_validation`、`sct`、`server_identity`、`spki`、`time`、`trust_store`）、`tuf.{canonical, repository, role_verify}`、`sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`、`transparency_log`、`webauthn.{attestation, authenticator_data, cose_key}`、`oidc` 与 `provenance` 的解释器一致性套件已通过，而 `sigstore/rekor`、`webauthn/types` 与 `x509/validity_test` 仍处于未验证状态。 |
| Labels / JWT / 身份认证原语 | Partial | `labels`、`jwt`、`cose`、`otp`、`password_hash`、`token`、`hpke`、`merkle`、`permission` 与 `regions` 的解释器一致性套件已通过；原生 AOT 对等性需单独验证。 |

## 另请参阅 {#see-also}

- [安全指南](/zh/docs/guides/security) — 应用安全实践
- [CBGR 内存安全](/zh/docs/language/cbgr) — 三级引用模型
- [契约与验证](/zh/docs/verification/contracts) — 形式化契约注解
- [`core.net`](/zh/docs/stdlib/net) — TLS 1.3、QUIC 与 HTTP/3 的消费方
