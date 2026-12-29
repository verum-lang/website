---
sidebar_position: 8
title: "pq — 後量子密碼學（ML-KEM、ML-DSA、SPHINCS+）"
description: "NIST FIPS 203（ML-KEM / Kyber）、FIPS 204（ML-DSA / Dilithium）、FIPS 205（SLH-DSA / SPHINCS+）——後量子 KEM 與數位簽章。"
status: partial
status_detail: "Ring 5（領域層）。純 Verum 實作的 FIPS 203 ML-KEM、FIPS 204 ML-DSA 與 FIPS 205 SLH-DSA；core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} 已在直譯器下通過，原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/zh-tw/docs/stdlib/security/pq"
---

# `core.security.pq` — 後量子密碼學 {#core-security-pq-post-quantum-cryptography}

**Ring 5（`domain`）— 純 Verum NIST 後量子金鑰封裝與數位簽章**

:::info{title="純 Verum 實作"}

全部三項 NIST 後量子標準——**ML-KEM**（FIPS 203）、**ML-DSA**（FIPS 204）以及 **SLH-DSA / SPHINCS+**（FIPS 205，涵蓋所有 12 組 SHA-2 與 SHAKE 參數集）——皆直接在 `core/security/pq/` 中以純 Verum 實作，建基於 Verum 的 SHA-2、SHA-3、SHAKE 與 CSPRNG 模組之上，完全沒有 C/C++ 墊片層，也沒有未註冊的執行期內建原語（intrinsics）。

:::


## 快速入門 {#quick-start}

以純 Verum 執行具決定性的 FIPS 203 ML-KEM-768 金鑰產生、封裝與解封裝來回測試：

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

## 為何現在就需要後量子密碼學？ {#why-post-quantum-now}

傳統公鑰密碼學（RSA、ECDH、ECDSA）的安全性建基於整數因數分解與離散對數的計算困難度。當規模足夠龐大的量子電腦出現時，**Shor 演算法**可在多項式時間內解決這兩類問題。儘管這類量子電腦目前尚未問世，但仍有以下現實威脅：

- 「先記錄，後解密」（Record now, decrypt later）——攻擊者現在就可以錄下今日的 TLS 交握封包，待未來量子電腦問世後再進行解密。具有長期機密性需求的資料（醫療紀錄、國家機密）在*今日*就已經處於風險之中。
- NIST 已於 2024 年 8 月正式定案三項後量子（PQ）標準。主流瀏覽器與大型 CDN 皆已將其投入生產環境部署：
  - Chrome 131+（預設啟用 X25519MLKEM768）。
  - Cloudflare（於 HTTPS 流量中廣泛部署）。
  - Apple iMessage（推行 PQ3 協定）。

Verum 內建 2024 年 8 月定案的全部三項 NIST 後量子標準：

| 標準 | 用途 | 角色 |
|---|---|---|
| **FIPS 203 — ML-KEM**（Module-Lattice KEM，前身為 Kyber） | 金鑰封裝機制 | 傳統 ECDH 的替代方案 / 混合模式 |
| **FIPS 204 — ML-DSA**（Module-Lattice DSA，前身為 Dilithium） | 數位簽章 | 傳統 RSA / ECDSA 的替代方案 |
| **FIPS 205 — SLH-DSA**（Stateless Hash-based DSA，前身為 SPHINCS+） | 數位簽章 | 針對 ML-DSA 代數結構遭破解的避險方案——安全性僅依賴雜湊函數的抗碰撞性 |

## 何時需要後量子密碼學？ {#when-do-i-need-pq-crypto}

就目前需要防範「先收集、後解密」（harvest-now-decrypt-later）威脅的協定而言：
請使用 `core.security.ecc.x25519`、`core.security.pq.ml_kem` 與
`core.security.kdf.hkdf` 組合出**混合式**的 `X25519 + ML-KEM-768` 金鑰交換
（注意：`core.net.tls` / `core.net.tls13` 目前僅協商傳統的 `X25519` 與 `Secp256r1`，尚未將 `X25519MLKEM768` 接線至 TLS 1.3 交握流程中）。

混合式意味著：同時執行 X25519 與 ML-KEM-768，並透過 HKDF 結合兩者的共享秘密。只要其中**任一**方案依然安全，整體通訊即具備安全性——提供雙重保險以同時抵禦：

- ML-KEM 的傳統密碼分析突破（後量子方案較新，研究歷程較短）。
- X25519 的量子運算突破（長期威脅）。

至於憑證或軟體更新的數位簽章：目前生態系仍在過渡期。ML-DSA 雖已獲得 FIPS 核准，但現今極少數 X.509 憑證鏈採用它（憑證壓縮與體積膨脹是目前部署上的主要障礙）。建議在您能同時掌控通訊兩端的內部服務對服務驗證中使用；至於公開 PKI，則可待 CA 生態系跟進後再行採用。

## 架構：純 Verum 實作 {#architecture-pure-verum}

全部三個後量子模組皆直接以純 Verum 實作，無任何 C/C++ 中介層或外部 FFI 相依性：

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024，於 `core.hash.crypto.sha3`（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）與 `core.random.secure` 之上實作 NTT 多項式算術。
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87，具備 NTT 算術、拒絕取樣（rejection sampling）、避險／決定性簽章，以及具上下文繫結的簽章／驗證。
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA，涵蓋全部 12 組參數集（SHA-2 與 SHAKE、`s`/`f`），採用嚴格疊代式、零遞迴的 treehash 建構。

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### 什麼是 ML-KEM？ {#what-is-ml-kem}

**金鑰封裝機制**（Key Encapsulation Mechanism，KEM）是公鑰加密的一種雙訊息變體：

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` 即為共享秘密（在 ML-KEM 中為 32 位元組）。經過一輪公鑰傳輸與一輪密文傳輸後，雙方皆可取得 `ss`。與 ECDH 不同，這是非對稱的——只有持有 `sk_A` 的一方才能進行解封裝。

### 參數集 {#parameter-sets}

FIPS 203 第 8 節定義了三組參數集：

| 變體 | NIST 安全等級 | 安全性 | 公鑰（PK） | 私鑰（SK） | 密文（CT） | 用途 |
|---|---|---|---|---|---|---|
| ML-KEM-512 | 第 1 級 | 約 128-bit | 800 B | 1632 B | 768 B | 空間受限環境 |
| ML-KEM-768 | 第 3 級 | 約 192-bit | 1184 B | 2400 B | 1088 B | **建議預設值**（TLS） |
| ML-KEM-1024 | 第 5 級 | 約 256-bit | 1568 B | 3168 B | 1568 B | 高安全裕度 |

TLS 1.3 / QUIC 混合模式 `X25519MLKEM768` 採用中間變體，因為它在安全裕度與交握頻寬之間取得了最佳平衡。

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // 長度常數
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // 操作函式
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // 長度 = variant.public_key_len()
    public secret_key: List<Byte>,    // 長度 = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // 長度 = variant.ciphertext_len()
    public shared_secret: List<Byte>, // 長度恆為 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// 具決定性的 FIPS 203 內部進入點（用於已知答案測試）：
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

變體型別上的輔助方法：

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // 恆為 32
}
```

### 錯誤型別 {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // 極為罕見——僅於輸入格式損毀時發生
```

請注意：在正確的部署中，**面對真正無效的密文時，解封裝絕對不會失敗**。ML-KEM 透過 Fujisaki-Okamoto 變換達成 IND-CCA2 安全性；攻擊者提交的密文會產生一個決定性的「隱式拒絕」（implicit-rejection）共享秘密並交由對等端使用，進而導致下游驗證不符，而非產生可觀察到的錯誤。這能有效防範選擇密文預言機（chosen-ciphertext oracle）攻擊。

### 快速入門——完整的 PQ-KEM 往返流程 {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice 產生一對金鑰。
    let alice = ml_kem_keygen(v)?;

    // 2. Alice 公開 alice.public_key；Bob 取得該公鑰。
    // … 透過網路傳輸 …

    // 3. Bob 使用 Alice 的公鑰進行封裝。
    //    他會取得：要傳送出去的密文，以及自己保留的共享秘密。
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … 將 bob_enc.ciphertext 傳送給 Alice …

    // 4. Alice 使用自己的私鑰進行解封裝。
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### 結合 X25519 的後量子混合金鑰交換 {#pq-hybrid-kex-with-x25519}

標準的 TLS 1.3 / QUIC 實作模式：

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// 用戶端同時宣告傳統金鑰份額與後量子金鑰份額。
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// 用戶端透過網路傳送的 `key_share` = ecdh_pk || pq_kp.public_key

// 伺服器端接收後進行封裝，並回傳雙方的金鑰份額：
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// 結合兩者：「混合」共享秘密為 ecdh_ss || pq_ss，接著經過 HKDF 推導。
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

需要混合式後量子金鑰協議的應用程式，可直接透過 `X25519`、`ml_kem` 與
`hkdf_sha256` 接線組合此架構（`core.net.tls` 內建的 TLS 1.3 交握目前協商 `X25519` 與 `Secp256r1`）。

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### 什麼是 ML-DSA？ {#what-is-ml-dsa}

一種數位簽章方案。Alice 使用她的私鑰對訊息進行簽章；任何持有她公鑰的人都可以驗證該簽章。與 ECDH/ML-KEM（雙方之間的共享秘密）不同，簽章具備*公開可驗證性*。

### 參數集 {#parameter-sets-1}

FIPS 204 第 3.6 節：

| 變體 | NIST 安全等級 | 安全性 | 公鑰（PK） | 私鑰（SK） | 簽章（Sig） | 用途 |
|---|---|---|---|---|---|---|
| ML-DSA-44 | 第 2 級 | 約 128-bit | 1312 B | 2560 B | 2420 B | 空間受限環境 |
| ML-DSA-65 | 第 3 級 | 約 192-bit | 1952 B | 4032 B | 3309 B | **建議預設值** |
| ML-DSA-87 | 第 5 級 | 約 256-bit | 2592 B | 4896 B | 4627 B | 高安全裕度 |

簽章體積比傳統演算法大上許多（ECDSA P-256 簽章僅 64 位元組）。憑證鏈會帶來顯著的頻寬成本——這正是目前公開 PKI 採用上的主要阻礙。

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // 常數
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // 操作函式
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

請注意 `ml_dsa_verify` 回傳 `Result<Bool, PqError>`：

- `Result.Ok(true)` — 簽章有效。
- `Result.Ok(false)` — 簽章無效（包含簽章長度錯誤或上下文長度超過 255 位元組）。
- `Result.Err(PqError.InvalidKeyLength { ... })` — 公鑰長度錯誤。

### 快速範例 {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // 簽章端
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // 驗證端（獨立的另一方，已持有 kp.public_key）
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### 避險簽章 {#hedged-signing}

FIPS 204 第 6 節同時定義了**決定性**（deterministic）與**避險**（hedged）簽章。Verum 的 `ml_dsa_sign` 採用避險簽章：每次簽章都會從執行期 CSPRNG 取樣全新的隨機數，並與訊息雜湊結合。這能在保留兩種模式安全特性的同時，有效防禦針對決定性簽章的故障注入攻擊（fault-injection attack）。

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### 什麼是 SPHINCS+ {#what-is-sphincs}

一種*無狀態雜湊式*（stateless hash-based）數位簽章方案。其安全性完全建基於底層雜湊函式的**抗碰撞性（collision-resistance）+ 抗第二原像性（second-preimage-resistance）**——別無其他假設。沒有代數結構、沒有晶格假設，也沒有數論難題。

這使得 SPHINCS+ 成為目前最保守可靠的後量子選項：已知的量子演算法（Grover 及其 Brassard 變體）將攻擊複雜度限制在通用的 O(2^(n/2)) 工作量下限，這也是所有雜湊式原語面臨的相同安全底線。若晶格密碼分析的進展快於預期而導致 ML-DSA 失守，SPHINCS+ 正是不會共享同一失效模式的備援方案。

### 與 ML-DSA 的權衡比較 {#trade-offs-vs-ml-dsa}

| 屬性 | SPHINCS+ | ML-DSA |
|---|---|---|
| 公鑰大小 | 32–64 B | 1.3–2.6 KB |
| 私鑰大小 | 64–128 B | 2.5–4.9 KB |
| 簽章大小 | 7.8–49.9 KB | 2.4–4.6 KB |
| 簽章吞吐量 | 較慢（約 3–100 ms） | 快速（約 0.5–2 ms） |
| 驗證吞吐量 | 快速（約 30–200 µs） | 快速（約 50–200 µs） |
| 安全性假設 | 僅依賴雜湊抗碰撞性 | 晶格問題（M-LWE / M-SIS） |

多數生產環境部署會以 ML-DSA 作為主要簽章，並以 SPHINCS+ 作為避險備援——例如同時使用兩種方案交叉簽署的 X.509 混合憑證。應用程式可信任兩者的聯集驗證；攻擊者必須同時破解兩種演算法才能偽造簽章。

### 十二組參數集 {#twelve-parameter-sets}

十二組標準化參數集（FIPS 205 第 10.1 節表 2）：

* **雜湊家族** — SHA-2 或 SHAKE。
* **安全等級** — 128 / 192 / 256 位元後量子安全性。
* **變體** — `s`（較小簽章體積，簽章速度較慢）或 `f`（快速簽章，簽章體積較大）。

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

各變體的大小存取函式與 ML-DSA 保持一致：

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1、3 或 5
    public fn is_fast(&self) -> Bool;          // `f` 變體回傳 true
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

### 避險簽章（預設） {#hedged-signing-default}

`slh_dsa_sign` 依據 FIPS 205 Alg. 19/22 採用避險簽章：每次會從 `core.random.secure.secure_random_bytes(n)` 抽取全新的 `n` 位元組隨機數（`opt_rand`），並直接送入 `PRF_msg(SK.prf, opt_rand, M')`。若 CSPRNG 回傳少於 `n` 個位元組，則會降級為 `PK.seed`（決定性模式）——簽章本身依然有效，唯一損失的是抗故障注入攻擊的能力。此外亦匯出了決定性（`slh_dsa_sign_deterministic`）與具上下文繫結（`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`）的進入點。

### 如何選擇參數變體 {#when-to-choose-which-variant}

| 應用情境 | 建議選用 |
|---|---|
| 鏈上公鑰預算極為有限；簽章一次即可 | `SlhDsaSha2_128s` |
| 高吞吐量日誌串流需要快速簽章 | `SlhDsaSha2_128f` |
| 頂級 256-bit 後量子安全底線；簽章一次、多次驗證 | `SlhDsaSha2_256s` |
| 全 SHAKE 密碼學堆疊 | 對應的 `SlhDsaShake_*` |

---

## 安全性考量 {#security-considerations}

### ML-KEM 中的隱式拒絕 {#implicit-rejection-in-ml-kem}

面對長度正確且格式合規的輸入時，ML-KEM 的 `decapsulate` **絕對不會**回傳「無效密文」錯誤。提交垃圾密文的攻擊者會獲得一個決定性的共享秘密——具體而言是 `Hash(sk, ct)`——但在不知道 `sk` 的情況下無法預測該值。

這正是 Fujisaki-Okamoto 變換的關鍵特性：後續使用「錯誤」的共享秘密會在遠離解封裝步驟的地方導致驗證失敗，使攻擊者無從得知任何有效資訊。

您的協定必須繼續使用回傳的共享秘密，並交由標準的 AEAD 驗證機制來判定失敗。**切勿**對「看起來不對勁」的密文進行特例處理並提前拒絕——這樣做反而會洩漏資訊。

### 金鑰儲存 {#key-storage}

- ML-KEM 私鑰大小為 1.6–3.2 KiB——並非像 32 位元組 ECDH 純量那樣的單一緊湊數值。請妥善儲存它們；切勿與其他金鑰混用部分片段。
- ML-DSA 私鑰大小為 2.5–4.9 KiB。
- 釋放時應清除記憶體內容；對於長期金鑰，建議優先使用硬體金鑰儲存區。

### 側通道 {#side-channels}

- 全部三種方案皆以純 Verum 遵循常數時間紀律實作；晶格與雜湊樹運算皆避免依據機密位元進行條件分支。
- 多項式乘法（效能熱點路徑）採用本質上即為常數時間的數論變換（NTT）。
- 完全不使用以機密位元作為索引的查表操作。

### 建議與傳統演算法混合部署 {#hybrid-with-classical-recommended}

沒有任何一個後量子方案曾經歷過像 RSA / ECC 那樣長達數十年的密碼分析考驗。業界與學界的共識（NIST、IETF、Chrome、Cloudflare 等）是在可預見的未來部署**混合模式**。即使未來發現了針對 ML-KEM 的破解手法，傳統的 X25519 路徑仍能維持交握過程的安全性。

每當協定需要混合式金鑰交換時，請組合 `X25519` + `ml_kem` + `hkdf_sha256`（`core.net.tls` 目前僅協商傳統的 `X25519` 與 `Secp256r1`）。

### 簽章重放攻擊 {#signature-replay}

ML-DSA 提供的是簽署者身分的*不可否認性*，但**不**具備防重放（replay prevention）功能。如果重放攻擊在您的威脅模型考量之中，請務必在被簽署的訊息中加入唯一識別碼（例如 Nonce、時間戳記或序號）。

---

## 效能特性 {#performance-characteristics}

這三種方案皆透過純 Verum 的 NTT、SHA-2 與 SHA-3/SHAKE 實作執行，不依賴任何外部 C 程式庫。ML-KEM 操作在原生程式碼中屬於亞毫秒等級（比 X25519 ECDH 慢數倍）；ML-DSA 簽章因拒絕取樣迴圈而具有可變延遲；SLH-DSA `f` 變體以較大的簽章體積換取較低的簽章延遲，而 `s` 變體則將簽章大小最小化。

## 測試向量 {#test-vectors}

已發布的 NIST ACVP 已知答案測試向量涵蓋了 ML-KEM、ML-DSA 與 SLH-DSA：

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

一致性測試目錄位於 `core-tests/security/pq/ml_kem`、`core-tests/security/pq/ml_dsa` 與 `core-tests/security/pq/sphincs_plus`（已在直譯器下通過；原生 AOT 對等性另行追蹤）。

---

## 檔案配置 {#file-layout}

| 檔案 | 職責 |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 組參數集 |
| `core/security/pq/mod.vr`          | 公開重新匯出介面 |

## 相關模組 {#related-modules}

- [`core.security.ecc.x25519`](/zh-tw/docs/stdlib/security/ecc) — 與 ML-KEM 配對以實現後量子混合金鑰交換。
- [`core.security.kdf.hkdf`](/zh-tw/docs/stdlib/security/kdf) — 透過 HKDF 結合混合式共享秘密。
- [`core.net.tls`](/zh-tw/docs/stdlib/net/tls/) — TLS 1.3 傳輸層（目前協商 `X25519` 與 `Secp256r1`）。

## 參考資料 {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS 混合式設計
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
