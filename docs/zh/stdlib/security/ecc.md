---
sidebar_position: 7
title: "ecc — 椭圆曲线密码学"
description: "Ed25519 签名、X25519 ECDH、NIST P-256 ECDSA/ECDH、ECVRF（RFC 9381）以及 BLS12-381 配对友好阈值签名。"
status: partial
status_detail: "Ring 1.5（byte-primitive）。纯 Verum 实现的 Ed25519、NIST P-256、X25519、ECVRF 与 BLS12-381。core-tests/security/ecc/{ed25519, p256, x25519, vrf, bls12_381} 下的全部五个测试套件均在解释器下通过，且 BLS12-381 可在 Tier 1 AOT 中原生执行。"
locale: "zh"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "6bff1422971acf3a"
slug: "/zh/docs/stdlib/security/ecc"
---

# `core.security.ecc` — 椭圆曲线密码学 {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5（`byte-primitive`）— 纯 Verum 椭圆曲线签名、密钥交换、VRF 与配对**

:::info{title="纯 Verum 曲线实现"}

`core.security.ecc` 提供了 **Ed25519**（RFC 8032）、**NIST P-256**（FIPS 186-5）、**ECVRF**（RFC 9381）以及 **BLS12-381**（IETF draft-05 签名、配对与门限聚合）的纯 Verum 实现，外加由已注册的 `verum.x25519.scalar_mult` VBC 内建原语支撑的 **X25519**（RFC 7748），零 C/C++ 垫片，也不存在未注册的内建原语。纯 Verum 的 BLS12-381 点解压缩、optimal Ate 配对、多重配对与双线性均可在 Tier 1 AOT 中原生执行，且在文档化 OS ABI 之外不依赖 libc。

:::

该模块声明了五个曲线接口。

| 原语 | 曲线 | 用途 |
|---|---|---|
| **`ed25519`** | Edwards25519 | 默认的现代签名方案 — SSH、Signal、WireGuard、现代 TLS 1.3 证书、EdDSA JWT。体积小（32 B 公钥 / 64 B 签名）、快速、确定性。 |
| **`x25519`** | Curve25519 (Montgomery) | 默认 ECDH 原语 — TLS 1.3 / QUIC 密钥交换、X3DH 风格的三重 DH 流程。与 `pq.ml_kem` 配对组成后量子混合方案 `X25519MLKEM768`。 |
| **`p256`** | NIST P-256 (secp256r1) | 需要 FIPS 认证的部署、JWS ES256、TLS ECDSA 套件。 |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | 可验证随机函数（VRF）— 领导者选举、抽签（sortition）、抽奖、NSEC5。复用 Ed25519 密钥对。 |
| **`bls12_381`** | BLS12-381（配对友好） | 阈值签名 + 多重签名 + 聚合签名、零知识配对后端（Halo2 / KZG10）。被 Eth2 PoS、Drand、Filecoin、Zcash Sapling、Algorand 紧凑证书及 Chia 采用。 |

## 快速开始 {#quick-start}

从 32 字节种子派生 Ed25519 公钥，按 RFC 8032 确定性地对消息签名，并验证篡改会导致认证失败：

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` 在纯 Verum 中基于 GF(2^255 − 19) 实现了确定性 Ed25519 签名以及严格的 RFC 8032 §5.1.7 验签。它是 SSH、JWT（`EdDSA`）、COSE、X.509 证书以及发布签名的默认现代签名方案。

### API 接口 {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| 条目 | 签名 | 说明 |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | 从 `core.random.secure` 抽取 32 字节 |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | 确定性公钥派生（`SHA-512(seed)`、钳位、`s * B`） |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | 校验切片输入长度恰好为 32 字节种子 |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | 确定性 RFC 8032 §5.1.6 签名（签名时不使用 RNG） |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | 基于切片的签名，返回定长数组或 `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | 严格的 RFC 8032 验签 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | 基于切片的严格验签 |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | 生成 64 字节 `seed \|\| public_key` 互操作布局 |

### 严格校验语义 {#strict-validation-semantics}

`verify` 与 `verify_slices` 在检验签名等式之前会先拒绝非规范编码与小阶点：

- 标量 `S >= L` 返回 `Ed25519Error.Malformed`。
- 非规范压缩公钥或 `R` 编码，或任何小阶公钥 / `R`，均返回 `Ed25519Error.Malformed`。
- 签名不匹配返回与值无关的 `Ed25519Error.VerificationFailed`（不暴露任何内部细节）。

### 快速示例 — Ed25519 签名与验签 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` 以纯 Verum 实现了 NIST P-256（`secp256r1`），包含 8×32 位 CIOS Montgomery 算术、Renes–Costello–Batina 完备射影坐标加法、RFC 6979 确定性 ECDSA 签名、非确定性 ECDSA 签名、ECDH 密钥协商，以及面向 X.509 / TLS / Sigstore 互操作的 ASN.1 DER `ECDSA-Sig-Value` 转换。

### API 接口 {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B 压缩或 65 B 未压缩 SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // 定宽 r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| 类别 | `P256` / `P256PublicKey` 上的方法 | 说明 |
|---|---|---|
| 密钥生成与导入 | `P256.generate_private_key()`、`P256.private_key_from_bytes(&[Byte; 32])`、`P256.public_key(&[Byte; 32])`、`P256.public_key_from_sk_slice(&[Byte])`、`P256.public_key_from_bytes(&[Byte])`、`P256PublicKey.into_bytes(self)` | 校验私钥标量位于 `[1, n - 1]` 并拒绝不在曲线上或单位元 SEC 1 点；`public_key` 输出 65 字节未压缩 SEC 1（`0x04 \|\| x \|\| y`） |
| ECDH 密钥协商 | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`、`P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | 返回 32 字节大端序共享 `x` 坐标；用于对称加密前需经过 HKDF 处理 |
| 确定性 ECDSA（RFC 6979） | `P256.sign(&[Byte; 32], &[Byte])`、`P256.sign_slices(&[Byte], &[Byte])`、`P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`、`P256.sign_prehashed_slices(&[Byte], &[Byte])` | 通过 HMAC-SHA-256 DRBG 确定性派生 Nonce `k`（消除因 Nonce 复用导致的私钥恢复风险） |
| 随机化 ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`、`P256.sign_random_slices(&[Byte], &[Byte])` | 每次签名从 CSPRNG 抽取全新的 Nonce `k` |
| ECDSA 验签 | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`、`P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`、`P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`、`P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | 严格的 FIPS 186-5 §6.4.2 范围检查（`r, s` 在 `[1, n - 1]` 内）及与值无关的 `VerificationFailed` |
| ASN.1 DER 互操作 | `P256.signature_to_der(&[Byte; 64])`、`P256.signature_to_der_slice(&[Byte])`、`P256.signature_from_der(&[Byte])`、`P256.signature_from_der_bytes(&[Byte])` | 在定宽 `r \|\| s` 与严格 DER `SEQUENCE { INTEGER r, INTEGER s }`（RFC 3279 §2.2.3）之间转换 |

### 快速示例 — P-256 ECDSA、DER 编码与 ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // 面向 X.509 / TLS 的确定性 RFC 6979 ECDSA + DER 往返转换
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH 密钥协商
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### 什么是 ECDH，为什么需要它？ {#what-is-ecdh-and-why-do-we-need-it}

通信双方希望在不通过网络传输秘密本身的前提下协商出一个共享秘密。经典方案是 [Diffie–Hellman 密钥交换](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange)。

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

窃听线路的攻击者只能看到 `A` 和 `B`，但若想推导出 `S`，就必须从 `g^a` 中算出 `a`（即**离散对数问题**，通常认为计算上不可行）。

Diffie-Hellman 构造适用于任何离散对数困难的群。**椭圆曲线 Diffie-Hellman**（ECDH）使用椭圆曲线上的点群代替模素数整数群——在同等安全级别下密钥尺寸小得多（32 字节对比约 400 字节）。

### 为什么选择 Curve25519？ {#why-curve25519}

Daniel J. Bernstein 于 2005 年设计了 Curve25519，凭借几项巧妙的设计决策，它成为当今部署最广泛的椭圆曲线：

1. **方程：** 定义在素数域 `2^255 - 19`（因此得名“25519”）上的 `y^2 = x^3 + 486662 x^2 + x`。
2. **Montgomery 形式 + Montgomery 阶梯** — 其核心算法结构天然以恒定时间、无分支的方式运行，无需额外技巧即可规避时序侧信道。
3. **所有标量均有效** — 无需检查随机 32 字节标量是否落在有效区间内，只需钳位即可使用。
4. **不存在素数阶子群攻击** — 小子群点恰好就是映射到全零共享秘密的“低阶点”，RFC 8446 / RFC 7748 建议将其拒绝（本库会自动执行该检查）。
5. **软件实现极快。** 在无硬件加速的情况下比 P-256 或 P-384 快约 50–100 倍，非常适合移动端和嵌入式设备。

采用情况：TLS 1.3 默认（RFC 8446）、QUIC（RFC 9001）、SSH、Signal、Wireguard、WhatsApp、OpenSSH、Tor、Apple iMessage、Google Fi——几乎涵盖所有现代安全协议。

### 后量子背景 {#post-quantum-context}

经典 ECDH 在量子计算机上会被 Shor 算法攻破。如今 TLS 1.3 / QUIC 中的后量子混合（PQ-hybrid）方案是**组合**密钥交换 `X25519MLKEM768`（Chrome 131+、Cloudflare 约 36% 的 HTTPS 流量、Apple iMessage）：同时运行 X25519 和 ML-KEM-768，然后通过 KDF 将两者的共享秘密结合。只要其中**任意一个**保持安全，整个密钥交换就是安全的——这是针对经典密码学破解 ML-KEM 与量子计算破解 ECDH 的双重保险。

混合构造需要同时具备 X25519 标量乘法和 ML-KEM 密钥封装。Verum 分别声明了这两个接口。[ML-KEM 参考文档](/zh/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // 类型
    X25519SecretKey,        // [Byte; 32] — 钳位后的标量
    X25519PublicKey,        // [Byte; 32] — u 坐标
    X25519SharedSecret,     // [Byte; 32] — DH 结果
    X25519Error,
    // 尺寸常量
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 基点 (u=9)
    // 操作
    X25519,                 // 命名空间类型
};

public type X25519Error is
    | AllZeroOutput         // 对端发送了低阶点（攻击行为！）
    | BackendNotReady;      // 缺少内建后端（构建错误）

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

这三个 32 字节类型均为 `[Byte; 32]` 的语义类型别名，用于在 API 签名中清晰区分私钥、公钥与共享密钥。

## 快速开始：完整的 ECDH 交换 {#quick-start-full-ecdh-exchange}

### 配置通信双方 {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice（本地）
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob（本地）
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- 网络交换：Alice 将 alice_pk 发送给 Bob，Bob 将 bob_pk 发送给 Alice ---

// Alice 计算共享秘密
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob 计算共享秘密
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### 使用共享密钥：始终通过 HKDF {#using-the-shared-secret-always-via-hkdf}

原始共享秘密**不能**直接作为 AEAD 密钥安全使用。请务必通过 HKDF 将其派生为均匀分布的会话密钥：

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... 以类似方式派生 mac_key、nonce_iv ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

这就是 TLS 1.3“early secret”→“handshake secret”→“master secret”派生链的基本形态。

### 确定性测试向量 {#deterministic-test-vectors}

为了进行可复现的测试，可以直接提供钳位后的标量：

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes 会自动应用钳位
```

这是 RFC 7748 §6.1 中的 `alice` 标量；配合同一 RFC 中的 Bob 标量即可完成确定性往返测试。

---

## 算法细节（面向专业读者） {#algorithm-details-for-professionals}

### 标量钳位（RFC 7748 §5） {#scalar-clamping-rfc-7748-5}

X25519 要求标量满足：

```
scalar[0]  &= 248     // 清除最低 3 位
scalar[31] &= 127     // 清除最高位
scalar[31] |=  64     // 置位次高位
```

效果如下：

1. 最高位固定 → 无论秘密标量如何，Montgomery 阶梯的迭代次数恒定。这对恒定时间执行至关重要。
2. 清除最低 3 位确保标量是余因子（8）的倍数 → 消除来自小阶扭转（twist）分量的任何贡献。
3. 置位第 254 位确保标量 `≥ 2^254` → 封堵针对弱标量的一类攻击。

我们的 `secret_key_from_bytes` 和 `generate_secret_key` 会自动应用此钳位。调用方永远不会接触到未钳位的标量。

### Montgomery 阶梯（RFC 7748 §5） {#montgomery-ladder-rfc-7748-5}

Montgomery 曲线上的标量乘法 `k * P` 使用 **Montgomery 阶梯**：

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

在实践中，实现通过**条件交换**（`cswap`）将两个分支统一为单一的恒定时间代码路径。这正是 Curve25519 以“易于安全实现”而著称的原因。

X25519 API 将 Curve25519 标量乘法委托给 `verum.x25519.scalar_mult`，该操作已在 VBC 内建原语注册表中注册，同时支撑公钥派生与 ECDH。

### 基点 {#base-point}

RFC 7748 基点为 `u = 9`。计算 `public_key(sk)` 会在基点上运行 Montgomery 阶梯：

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # 采用 Montgomery 表示
```

`BASE_POINT` 以 `[Byte; 32]`（9 的小端序表示）公开导出，供需要显式计算 `sk * G` 的场景（例如批量验证多个公钥）使用。

### 全零输出拒绝 {#all-zero-output-rejection}

当对端发送“低阶点”（Curve25519 上 12 个小阶点之一）时，共享秘密 `sk * peer_pk` 将成为**全零点**。这可能由于以下原因发生：

- **意外情况** — 有缺陷的实现生成了垃圾密钥。
- **恶意攻击** — 在针对 TLS 握手的特定攻击场景中，`全零共享秘密`使攻击者能够强行将会话密钥固定为已知值。

RFC 8446 §7.4.2 与 RFC 7748 §6.1 均强制要求拒绝全零共享秘密。Verum 的 `diffie_hellman` 会自动执行此检查并返回 `Result.Err(X25519Error.AllZeroOutput)`。调用方应将该错误视为致命的握手失败。

### 大小与转换 {#sizes-and-conversions}

在线路传输上，这三种类型均为 `[Byte; 32]`：

- **私钥（Secret key）**：钳位后的标量，小端序字节。切勿泄露。
- **公钥（Public key）**：`sk * G` 的 u 坐标（Montgomery-X）。可明文发送。
- **共享秘密（Shared secret）**：`sk * peer_pk` 的 u 坐标。使用前须经由 HKDF 处理。

### 贡献性（Contributory）— 为什么 `AllZeroOutput` 很重要 {#contributory-property-why-allzerooutput-matters}

RFC 7748 规定 `X25519(k, u)` **就是** `k * u` 的 u 坐标，但并未规定对于“退化”的 `u` 值是否应予拒绝。该 RFC 将这一选择称为“贡献性（contributory）”与“非贡献性（non-contributory）”：

- **贡献性**（TLS 1.3 / QUIC 的做法）：拒绝全零输出。要求双方都对最终秘密做出非平凡贡献。
- **非贡献性**（Signal 的做法）：接受全零输出并继续从中派生后续密钥。这允许单方参与者单方面决定共享秘密。

我们默认采用贡献性行为，因为这正是 TLS 1.3 所需要的。如果你需要非贡献性行为（如 Signal、某些 X3DH 变体），请捕获 `AllZeroOutput` 后继续执行。

---

## 安全注意事项 {#security-considerations}

`X25519.generate_secret_key()` 从操作系统填充定长数组。两个 X25519 私钥构造函数都会清除首字节的最低三位、清除末字节的最高位，并置位末字节的次高位。`X25519.diffie_hellman` 在标量乘法后检查全部 32 个字节，若结果为全零则返回 `X25519Error.AllZeroOutput`。

### 你必须处理的事项 {#what-you-must-handle}

- **私钥存储。** 钳位后的 32 字节标量与长期密钥同等敏感。请将其存放在安全密钥库中，并在释放（drop）时清零内存（`core.subtle.zeroize.secure_zero` 请参阅 [`core.subtle`](/zh/docs/stdlib/subtle)）。
- **下游 KDF。** 切勿将原始 `X25519SharedSecret` 直接用作 AEAD 密钥。务必使用协议专用的盐值和 `info` 上下文通过 HKDF 进行派生（参阅 [`kdf`](/zh/docs/stdlib/security/kdf)）。
- **重放防护。** 单纯的 ECDH 不能防重放，请配合 Nonce 或序列号使用。
- **身份认证。** 临时-临时（ephemeral-ephemeral）ECDH 提供了完美前向保密，但**不提供**身份认证。如果你需要确认通信对端的身份，请结合签名（Ed25519 或 ML-DSA）使用。

### 低阶点攻击详解 {#low-order-point-attack-in-detail}

如果对端发送：

- 单位元点（`u = 0`），
- 2 阶、4 阶或 8 阶挠点（torsion point）的坐标，或
- [Curve25519](https://cr.yp.to/ecdh.html) 中列出的 9 个特定“小阶”u 坐标之一，

那么无论你的私钥是什么，`sk * peer_pk` 始终等于单位元。这意味着所有参与者得到的共享秘密完全相同——攻击者确切知道它是什么。

我们的 `diffie_hellman` 会计算结果、将其与全零模式比对，并返回 `AllZeroOutput` 从而安全地中止握手。

### 未认证 DH — 缺失的另一半 {#unauthenticated-dh-the-missing-half}

X25519 提供**机密性**（攻击者无法获知共享秘密），但**不提供身份认证**（攻击者可以通过中间人攻击冒充对端）。实际协议通常将 ECDH 与以下机制配对：

- **证书签名的临时密钥**（带有 `CertificateVerify` 的 TLS 1.3）。
- **预共享身份密钥**（Signal、Noise）。
- **TOFU / 指纹校验**（SSH known-hosts）。

单独的 `X25519` 原语只是完整认证栈中的一层。除非双方已经拥有经过认证的信道，否则切勿裸用。

---

## 测试向量 — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

这些数值来自 RFC 7748，给出了标量乘法的预期结果。可用的钳位操作也可以单独进行测试。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/ecc/ed25519.vr`   | 纯 Verum Ed25519 签名（RFC 8032） |
| `core/security/ecc/p256.vr`      | 纯 Verum NIST P-256 ECDH 与 ECDSA（FIPS 186-5） |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 Montgomery 阶梯 ECDH（RFC 7748） |
| `core/security/ecc/vrf.vr`       | 纯 Verum ECVRF-EDWARDS25519-SHA512-TAI（RFC 9381） |
| `core/security/ecc/bls12_381.vr` | 纯 Verum BLS12-381 群运算、optimal Ate 配对、IETF 签名与门限签名 |

## 相关模块 {#related-modules}

- [`core.security.pq.ml_kem`](/zh/docs/stdlib/security/pq) — 与 X25519 配对实现后量子混合方案 `X25519MLKEM768`。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) — 始终通过 HKDF 对共享秘密进行后处理。
- [`core.subtle`](/zh/docs/stdlib/subtle) — 用于清除标量内存的 `core.subtle.zeroize.secure_zero`；如比较公钥可使用 `core.subtle.constant_time.constant_time_eq`。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) — 在 TLS 1.3 握手的 `key_share` 中使用 X25519。

## 参考资料 {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 `key_share`
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — 关于合成经形式化验证的有限域算术的研究
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — 基于离散对数的密码学建议

---

## ECVRF — 可验证随机函数（RFC 9381） {#ecvrf-verifiable-random-function-rfc-9381}

VRF 是一种“可验证的”伪随机函数：私钥持有者为任意输入生成唯一输出以及一份正确性*证明*；任何拥有公钥的人都可以校验该证明。即使相对于公钥而言，其输出也具有不可伪造性与伪随机性。

### VRF 的应用场景 {#where-vrfs-are-used}

* **公平的领导者选举** — 通过对轮次种子计算 VRF 来选出出块提议者。领导权事后可验证，但无法提前预测。
* 权益加权委员会中的**抽签（Sortition）**（Algorand、drand）。
* **DNS 防枚举** — NSEC5 使用 VRF 隐藏区域记录的存在集合。
* **抽奖 / VRF-NFT 分发** — 可证明公平的链上随机性。

### 密码套件 {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI`（RFC 9381 §5.5）— Edwards25519 群 + SHA-512 哈希 + 试错递增（try-and-increment）哈希到曲线。这是 `core.security.ecc.vrf` 提供的标准 ECVRF 密码套件。

### 线缆尺寸 {#wire-sizes}

| 对象 | 大小 |
|--------|------|
| 私钥（= Ed25519 种子） | 32 B |
| 公钥 | 32 B |
| 证明 π（Γ‖c‖s = 32+16+32） | 80 B |
| 输出 β（规范 Γ 编码的 SHA-512） | 64 B |

### 与 Ed25519 复用密钥 {#key-reuse-with-ed25519}

32 字节私钥**逐比特等同于** Ed25519 种子；32 字节公钥**逐比特等同于** Ed25519 公钥。域分离由每个内部哈希前附加的 ECVRF 套件标签（`0x03`）保证，因此单个账户密钥可同时服务于两种协议而不会发生跨协议伪造（RFC 9381 §3 认可此双重用途）。

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// 证明 — 确定性；相同的 (sk, alpha) → 相同的 (proof, β)。
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — 伪随机输出)

// 验证 — 严格模式拒绝（s ≥ L、Γ 不在曲线上、低阶 pk）
// 会以强类型 VrfError 暴露出来。
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// 在 [0, modulus) 范围内均匀抽样数值 — 通过拒绝采样消除偏差。
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### 确定性 {#determinism}

与 Ed25519 签名类似，ECVRF 的 `prove` 也是**完全确定性的**。生成证明时不使用新的随机数。确定性 Nonce 通过 SHA-512 从 `sk` 和 `alpha` 派生而来（RFC 9381 §5.4.2.2）。

### 参考资料 {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG 草案历史 — `draft-irtf-cfrg-vrf-15`（已定稿为无勘误的 RFC 9381）。

---

## BLS12-381 — 配对友好阈值签名 {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 是一种配对友好（pairing-friendly）的椭圆曲线，被需要短签名与阈值/聚合组合的现代协议广泛采用：Eth2 PoS、Drand、Filecoin、Zcash Sapling/Orchard、Algorand 紧凑证书以及 Chia。

### 曲线摘要 {#curve-summary}

* 素数域 `𝔽_p`，其中 `p ≈ 2³⁸¹`（约 128 位经典安全性）。
* G1：`E(𝔽_p)` 的素数阶子群，阶 `r ≈ 2²⁵⁵`。压缩点：**48 B**。
* G2：`E'(𝔽_p²)` 同阶 `r` 的素数阶子群。压缩点：**96 B**。
* GT：`𝔽_p¹²` 中的 `r` 次单位根。配对目标群。**576 B**（`12 × 48 B`）。
* 双线性配对 `e: G1 × G2 → GT`（optimal-Ate，约 64 位 Miller 循环）。

### 两种密码套件 {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1 公钥 (48 B)、G2 签名 (96 B) — Eth2 / Drand 默认
    | MinSig;   // G2 公钥 (96 B)、G1 签名 (48 B) — Filecoin StorageMarket
```

IETF 草案对这两种套件均作了规范。`MinPk` 是阈值签名 + 多重签名验证者 BFT 共识的标准选择（几乎所有现代验证者集区块链均采用它）；`MinSig` 则适用于单个签名占主导地位的场景。

在聚合操作中混用不同套件会在运行时引发 `BlsError.AggregateMismatch`——这一关键约束可以防止大多数生产环境中的 BLS 错误。

### API 概览 {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// 密钥生成。
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// 签名 + 验证。
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// 多重签名（所有人对同一消息 m 签名）。需先提供持有证明（PoP）。
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// 聚合验证（每个签名者拥有各自不同的消息）。
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`，支持跨越全部八个错误变体的直接相等性断言（`==` / `!=`）和格式化诊断输出。

### 阈值签名（t-of-n Shamir） {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// 将 ≥ t 个分片组合为群公钥下的完整签名。
// 在 𝔽_r 上对不同分片 ID 执行拉格朗日插值。
let group_sig = threshold_combine(&shares, threshold)?;
```

### 哈希到曲线 {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` 和 `G2Point.hash_to_curve(msg, dst)` 实现了 RFC 9380 §8.8.{1,2}：SSWU + XMD:SHA-256。DST 标签依据 IETF 草案 §4.2.3 由 `BlsCipherSuite.dst()` 固定。

### 纯 Verum 实现 {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` 是完整的 **100% 纯 Verum** 实现，零 FFI、零 C/C++ 垫片，且无未注册的内建原语：

- **域与扩域塔算术**：基于 `UInt64` 的 32 位肢（limb）CIOS Montgomery 算术（`F_p` 为 12 肢，`F_r` 为 8 肢）以及完整扩域塔 `F_{p^2} -> F_{p^6} -> F_{p^12}`。
- **群法则与子群检查**：完备的射影坐标 `E_1` / `E_2` 加法公式、快速 `G1` / `G2` 子群成员检查，以及附带 11-同源 / 3-同源映射与余因子清除的 RFC 9380 SSWU 哈希到曲线。
- **配对与签名**：带有最优最终幂运算的 optimal Ate 配对（`pairing`）与多重配对（`multi_pairing`）、IETF draft-05 BLS 签名与验证、持有证明（`prove_possession` / `verify_possession`）、签名与公钥聚合，以及 `t`-of-`n` Shamir 门限重构（`threshold_combine`）。
- **Tier 1 AOT 原生执行**：点解压缩（`G1Point.from_compressed` / `G2Point.from_compressed`）、optimal Ate 配对、多重配对与双线性均可在 Tier 1 AOT 以及 Tier 0 中原生执行，且在文档化 OS ABI 之外零 libc 依赖。

### 参考资料 {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS 签名规范
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381 参数规范
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — 椭圆曲线哈希映射
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — 抗流氓密钥（anti-rogue-key）技巧
