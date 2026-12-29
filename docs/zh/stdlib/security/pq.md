---
sidebar_position: 8
title: "pq — 后量子密码学（ML-KEM、ML-DSA、SPHINCS+）"
description: "NIST FIPS 203（ML-KEM / Kyber）、FIPS 204（ML-DSA / Dilithium）、FIPS 205（SLH-DSA / SPHINCS+）—— 后量子 KEM 与签名。"
status: partial
status_detail: "Ring 5（领域层）。纯 Verum 实现的 FIPS 203 ML-KEM、FIPS 204 ML-DSA 与 FIPS 205 SLH-DSA；core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} 在解释器下通过，原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/zh/docs/stdlib/security/pq"
---

# `core.security.pq` — 后量子密码学 {#core-security-pq-post-quantum-cryptography}

**Ring 5（`domain`）—— 纯 Verum 实现的 NIST 后量子密钥封装与数字签名**

:::info{title="纯 Verum 实现"}

全部三项 NIST 后量子标准——**ML-KEM**（FIPS 203）、**ML-DSA**（FIPS 204）与 **SLH-DSA / SPHINCS+**（FIPS 205，全部 12 组 SHA-2 与 SHAKE 参数集）——均直接以纯 Verum 实现在 `core/security/pq/` 之中，构建于 Verum 自身的 SHA-2、SHA-3、SHAKE 与 CSPRNG 模块之上，零 C/C++ 垫片，也不存在未注册的运行时内部原语。

:::


## 快速开始 {#quick-start}

在纯 Verum 中运行确定性的 FIPS 203 ML-KEM-768 密钥生成、封装与解封装往返过程：

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## 为什么现在就需要后量子密码学？ {#why-post-quantum-now}

经典公钥密码学（RSA、ECDH、ECDSA）的安全性依赖于大整数分解和离散对数问题的计算困难性。运行在足够大规模量子计算机上的 **Shor 算法**可以在多项式时间内求解这两个问题。尽管目前尚不存在这样的量子计算机，但：

- “先截获，后解密（Record now, decrypt later）” —— 攻击者录下今天的 TLS 握手流量，待量子计算机问世后即可将其解密。具有长期机密性要求的数据（医疗记录、国家机密）*在今天*就已经面临风险。
- NIST 于 2024 年 8 月最终确定了三项 PQ 标准。主流浏览器和大型 CDN 已在生产环境中部署：
  - Chrome 131+（默认启用 X25519MLKEM768）。
  - Cloudflare（在 HTTPS 流量中广泛部署）。
  - Apple iMessage（PQ3 部署）。

Verum 提供了 NIST 于 2024 年 8 月最终确定的全部三项 PQ 标准：

| 标准 | 用途 | 定位 |
|---|---|---|
| **FIPS 203 — ML-KEM**（基于模块格的 KEM，原名 Kyber） | 密钥封装机制 | 经典 ECDH 替代方案 / 混合模式 |
| **FIPS 204 — ML-DSA**（基于模块格的 DSA，原名 Dilithium） | 数字签名 | 经典 RSA / ECDSA 替代方案 |
| **FIPS 205 — SLH-DSA**（无状态基于哈希的 DSA，原名 SPHINCS+） | 数字签名 | 针对 ML-DSA 代数结构被攻破风险的对冲方案 —— 安全性仅依赖于哈希抗碰撞性 |

## 什么时候需要 PQ 密码学？ {#when-do-i-need-pq-crypto}

当前对于需要抵御“先截获，后解密（harvest-now-decrypt-later）”攻击的协议：请使用 `core.security.ecc.x25519`、`core.security.pq.ml_kem` 与 `core.security.kdf.hkdf` 手动组合**混合模式**的 `X25519 + ML-KEM-768` 密钥交换（注：`core.net.tls` / `core.net.tls13` 当前协商经典的 `X25519` 与 `Secp256r1`，尚未将 `X25519MLKEM768` 接入 TLS 1.3 握手流程）。

混合模式意味着：同时运行 X25519 与 ML-KEM-768，并通过 HKDF 组合两个共享密钥。只要其中**任一**方案依然安全，整体就是安全的 —— 针对以下两种威胁提供双重保险：

- 对 ML-KEM 的经典密码分析突破（该 PQ 方案较新，研究尚不如经典算法充分）。
- 对 X25519 的量子计算破解（长期威胁）。

对于证书或软件更新签名：生态仍在过渡中。ML-DSA 已获得 FIPS 批准，但目前极少有 X.509 证书链使用它（证书压缩与体积是部署障碍）。在您能同时控制通信双方的内部服务间认证中可以使用它；在公共 PKI 场景中建议推迟至 CA 生态跟进。

## 架构：纯 Verum {#architecture-pure-verum}

全部三个后量子模块均直接采用纯 Verum 实现，零 C/C++ 中间层，无外部 FFI 依赖：

- `core/security/pq/ml_kem.vr` —— 基于 `core.hash.crypto.sha3`（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）与 `core.random.secure` 实现的 FIPS 203 ML-KEM-512/768/1024 及 NTT 多项式算术。
- `core/security/pq/ml_dsa.vr` —— 包含 NTT 算术、拒绝采样、对冲/确定性签名以及上下文绑定签名/验证的 FIPS 204 ML-DSA-44/65/87。
- `core/security/pq/sphincs_plus.vr` —— 覆盖全部 12 组参数集（SHA-2 与 SHAKE，`s`/`f`）的 FIPS 205 SLH-DSA，采用严格迭代、零递归的 treehash 构造。

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### 什么是 ML-KEM？ {#what-is-ml-kem}

**密钥封装机制**（KEM）是公钥加密的一种两消息变体：

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   使用 pk_A,   │
                                  │   生成         │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  使用 sk_A,  │
   │  恢复 ss     │
   └──────────────┘
```

`ss` 是共享密钥（在 ML-KEM 中为 32 字节）。经过一轮公钥传输和一轮密文传输后，双方都拥有了 `ss`。与 ECDH 不同，这一过程是非对称的 —— 只有 `sk_A` 的持有者才能进行解封装。

### 参数集 {#parameter-sets}

FIPS 203 §8 定义了三组参数集：

| 变体 | NIST 安全等级 | 安全强度 | 公钥 (PK) | 私钥 (SK) | 密文 (CT) | 用途 |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Category 1 | ~128-bit | 800 B | 1632 B | 768 B | 体积受限场景 |
| ML-KEM-768 | Category 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **推荐默认值**（TLS） |
| ML-KEM-1024 | Category 5 | ~256-bit | 1568 B | 3168 B | 1568 B | 高安全余量 |

TLS 1.3 / QUIC 混合模式 `X25519MLKEM768` 使用中间变体，因为它在安全余量与握手带宽之间取得了平衡。

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // 长度常量
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // 操作
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // length = variant.public_key_len()
    public secret_key: List<Byte>,    // length = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // length = variant.ciphertext_len()
    public shared_secret: List<Byte>, // length = 32 always
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// 确定性 FIPS 203 内部入口（用于已知答案测试）：
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

变体上的辅助方法：

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // 始终为 32
}
```

### 错误 {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // 罕见 —— 仅针对格式错误的输入
```

注意：在正确部署中，**解封装绝不会因真正无效的密文而失败**。ML-KEM 通过 Fujisaki-Okamoto 变换实现 IND-CCA2 安全性；攻击者的密文会产生一个确定性的“隐式拒绝”共享密钥，对等方会使用该密钥，从而导致下游认证不匹配，而非可观测的错误。这可以抵御选择密文攻击预言机（oracle）。

### 快速入门 —— 完整 PQ-KEM 往返示例 {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice 生成密钥对。
    let alice = ml_kem_keygen(v)?;

    // 2. Alice 发布 alice.public_key；Bob 获取它。
    // … 网络传输 …

    // 3. Bob 使用 Alice 的公钥进行封装。
    //    他得到：需要发送的密文，以及需要保留的共享密钥。
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … 将 bob_enc.ciphertext 发送给 Alice …

    // 4. Alice 使用她的私钥进行解封装。
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### 与 X25519 结合的 PQ 混合密钥交换 {#pq-hybrid-kex-with-x25519}

规范的 TLS 1.3 / QUIC 模式：

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// 客户端同时通告经典共享与 PQ 共享。
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// 客户端在线路上发送的 `key_share` = ecdh_pk || pq_kp.public_key

// 服务端接收、封装并回传双方共享：
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// 组合：“混合”共享密钥为 ecdh_ss || pq_ss，随后执行 HKDF。
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

需要混合后量子密钥协商的应用可以直接基于 `X25519`、`ml_kem` 与 `hkdf_sha256` 接入上述组合方式（`core.net.tls` 中内置的 TLS 1.3 握手当前协商 `X25519` 与 `Secp256r1`）。

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### 什么是 ML-DSA？ {#what-is-ml-dsa}

一种数字签名方案。Alice 使用她的私钥对消息进行签名；任何持有她公钥的人都可以验证该签名。与 ECDH/ML-KEM（双方之间的共享密钥）不同，签名具有*公开可验证性*。

### 参数集 {#parameter-sets-1}

FIPS 204 §3.6：

| 变体 | NIST 安全等级 | 安全强度 | 公钥 (PK) | 私钥 (SK) | 签名 (Sig) | 用途 |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Category 2 | ~128-bit | 1312 B | 2560 B | 2420 B | 体积受限场景 |
| ML-DSA-65 | Category 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **推荐默认值** |
| ML-DSA-87 | Category 5 | ~256-bit | 2592 B | 4896 B | 4627 B | 高安全余量 |

签名比经典方案（ECDSA P-256 签名 = 64 字节）大得多。证书链会带来显著的带宽开销 —— 这是当今公共 PKI 采用的主要障碍。

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // 常量
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // 操作
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

注意 `ml_dsa_verify` 返回 `Result<Bool, PqError>`：

- `Result.Ok(true)` —— 签名有效。
- `Result.Ok(false)` —— 签名无效（包括签名长度错误或上下文长度超过 255 字节）。
- `Result.Err(PqError.InvalidKeyLength { ... })` —— 公钥长度错误。

### 快速示例 {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // 签名方
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // 验证方（独立方，已持有 kp.public_key）
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### 对冲签名（Hedged signing） {#hedged-signing}

FIPS 204 §6 同时定义了**确定性**签名和**对冲（hedged）**签名。Verum 的 `ml_dsa_sign` 使用对冲签名：每次签名都会从运行时 CSPRNG 中采样新鲜随机性，并与消息哈希结合。这可以防御针对确定性签名的故障注入攻击，同时保留两种模式的安全性属性。

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### 什么是 SPHINCS+ {#what-is-sphincs}

一种*无状态基于哈希*的数字签名方案。安全性仅依赖于底层哈希函数的**抗碰撞性 + 抗第二原像性** —— 除此之外别无其他。不依赖任何代数结构、格假设或数论难题。

这使得 SPHINCS+ 成为现有最保守的 PQ 选项：已知量子算法（Grover 及其 Brassard 变体）将攻击工作量界定在通用的 O(2^(n/2))，这与所有基于哈希的原语所面临的下界相同。如果格密码分析的进展快于预期且 ML-DSA 被攻破，SPHINCS+ 作为后备方案不会与它共享同一失效模式。

### 与 ML-DSA 的权衡对比 {#trade-offs-vs-ml-dsa}

| 属性 | SPHINCS+ | ML-DSA |
|---|---|---|
| 公钥 | 32–64 B | 1.3–2.6 KB |
| 私钥 | 64–128 B | 2.5–4.9 KB |
| 签名 | 7.8–49.9 KB | 2.4–4.6 KB |
| 签名吞吐量 | 较慢（~3–100 ms） | 较快（~0.5–2 ms） |
| 验证吞吐量 | 较快（~30–200 µs） | 较快（~50–200 µs） |
| 安全假设 | 仅哈希抗碰撞性 | 格难题（M-LWE / M-SIS） |

大多数生产部署将 ML-DSA 作为主签名，并将 SPHINCS+ 作为对冲 —— 例如使用两种方案交叉签名的 X.509 混合证书。应用程序可以信任二者的并集；攻击者必须同时攻破两种方案。

### 十二组参数集 {#twelve-parameter-sets}

十二组标准化参数集（FIPS 205 §10.1 表 2）：

* **哈希族** —— SHA-2 或 SHAKE。
* **安全等级** —— 128 / 192 / 256 位 PQ 安全强度。
* **变体** —— `s`（小签名，签名较慢）或 `f`（快速签名，签名较大）。

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

各变体的长度访问器与 ML-DSA 保持一致：

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1、3 或 5
    public fn is_fast(&self) -> Bool;          // 对于 `f` 变体为 true
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### 对冲签名（默认） {#hedged-signing-default}

`slh_dsa_sign` 遵循 FIPS 205 Alg. 19/22 采用对冲签名：从 `core.random.secure.secure_random_bytes(n)` 中抽取新鲜的 `n` 字节随机性（`opt_rand`），并直接输入 `PRF_msg(SK.prf, opt_rand, M')`。如果 CSPRNG 返回的字节数少于 `n` 字节，则回退到 `PK.seed`（确定性模式）—— 签名依然有效；唯一损失的是抗故障注入能力。同时还导出了确定性签名（`slh_dsa_sign_deterministic`）与上下文绑定签名/验证（`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`）入口。

### 何时选择哪种变体 {#when-to-choose-which-variant}

| 场景 | 推荐变体 |
|---|---|
| 链上公钥预算极小；单次签名 | `SlhDsaSha2_128s` |
| 高吞吐日志流的快速签名 | `SlhDsaSha2_128f` |
| 顶级 256 位 PQ 底线；单次签名多次验证 | `SlhDsaSha2_256s` |
| 全 SHAKE 密码学栈 | 对应的 `SlhDsaShake_*` |

---

## 安全注意事项 {#security-considerations}

### ML-KEM 中的隐式拒绝 {#implicit-rejection-in-ml-kem}

对于长度正确的格式合规输入，ML-KEM 的 `decapsulate` **绝不会**返回明确的“无效密文”错误。提交垃圾密文的攻击者会得到一个确定性的共享密钥 —— 具体而言是 `Hash(sk, ct)` —— 在不知道 sk 的情况下他们无法预测该值。

这是 Fujisaki-Okamoto 变换的关键性质：下游使用这个“错误”的共享密钥会导致远离解封装位置的认证失败，从而不给攻击者留下任何可学习的信息。

您的协议必须继续使用返回的共享密钥，并让正常的 AEAD 认证失败。**切勿**对“看起来不对”的密文做特例处理而提前拒绝 —— 那会泄漏信息。

### 密钥存储 {#key-storage}

- ML-KEM 私钥大小为 1.6–3.2 KiB —— 不像 32 字节 ECDH 标量那样是一个单一的紧凑值。请妥善存储；切勿与其他密钥混用片段。
- ML-DSA 私钥大小为 2.5–4.9 KiB。
- 销毁时擦除内存；长期密钥优先使用硬件密钥库。

### 侧信道 {#side-channels}

- 全部三种方案均在纯 Verum 中按恒定时间规范实现；格运算与哈希树运算避免根据秘密比特产生分支。
- 多项式乘法（热路径）采用原生恒定时间的数论变换（NTT）。
- 不存在以秘密比特索引的查找表。

### 与经典算法混合使用 —— 推荐 {#hybrid-with-classical-recommended}

没有任何一种 PQ 方案经历过像 RSA / ECC 那样长达数十年的密码分析检验。社区共识（NIST、IETF、Chrome、Cloudflare 等）是在可预见的未来部署**混合模式**。即使发现了针对 ML-KEM 的破解方法，经典的 X25519 分支仍能保障握手安全。

当协议需要混合密钥交换时，请组合使用 `X25519` + `ml_kem` + `hkdf_sha256`（`core.net.tls` 当前协商经典的 `X25519` 与 `Secp256r1`）。

### 签名重放 {#signature-replay}

ML-DSA 提供消息签名者身份的*不可否认性*，但**不**提供防重放保护。如果重放是一个关注点，请务必在被签名的消息中包含唯一标识符（Nonce、时间戳、序列号）。

---

## 性能特征 {#performance-characteristics}

全部三种方案均通过纯 Verum 的 NTT、SHA-2 和 SHA-3/SHAKE 实现执行，不依赖外部 C 库。ML-KEM 运算在原生代码中处于亚毫秒级（比 X25519 ECDH 慢数倍）；ML-DSA 签名由于拒绝采样循环而具有可变的延迟；SLH-DSA `f` 变体以更大的签名体积为代价优化了签名延迟，而 `s` 变体则最小化签名体积。

## 测试向量 {#test-vectors}

公开的 NIST ACVP 已知答案测试向量覆盖了 ML-KEM、ML-DSA 和 SLH-DSA：

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

一致性测试目录位于 `core-tests/security/pq/ml_kem`、`core-tests/security/pq/ml_dsa` 与 `core-tests/security/pq/sphincs_plus`（在解释器下通过；原生 AOT 对等性另行跟踪）。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} —— 12 组参数集 |
| `core/security/pq/mod.vr`          | 公共重导出 |

## 相关模块 {#related-modules}

- [`core.security.ecc.x25519`](/zh/docs/stdlib/security/ecc) —— 与 ML-KEM 配对用于 PQ 混合密钥交换。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) —— 通过 HKDF 组合混合共享密钥。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) —— TLS 1.3 传输层（当前协商 `X25519` 与 `Secp256r1`）。

## 参考文献 {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) —— TLS 混合设计
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
