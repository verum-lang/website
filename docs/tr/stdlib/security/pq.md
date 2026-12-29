---
sidebar_position: 8
title: "pq — kuantum sonrası (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — kuantum sonrası KEM ve imzalar."
status: partial
status_detail: "Katman 5 (alan). Saf Verum FIPS 203 ML-KEM, FIPS 204 ML-DSA ve FIPS 205 SLH-DSA gerçekleştirimleri; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} yorumlayıcı altında geçer, yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/tr/docs/stdlib/security/pq"
---

# `core.security.pq` — kuantum sonrası kriptografi {#core-security-pq-post-quantum-cryptography}

**Katman 5 (`domain`) — Saf Verum NIST kuantum sonrası anahtar kapsülleme ve imzalar**

:::info{title="Saf Verum gerçekleştirimi"}

Üç NIST kuantum sonrası standardının tamamı—**ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
ve **SLH-DSA / SPHINCS+** (FIPS 205, tüm 12 SHA-2 ve SHAKE parametre kümesi)—sıfır C/C++ ara
katmanı ve sıfır kayıt dışı çalışma zamanı içsel işleviyle (intrinsic), doğrudan Verum'un
SHA-2, SHA-3, SHAKE ve CSPRNG modülleri üzerinde `core/security/pq/` içinde saf Verum
ile gerçekleştirilmiştir.

:::


## Hızlı başlangıç {#quick-start}

Saf Verum'da deterministik bir FIPS 203 ML-KEM-768 anahtar üretimi, kapsülleme ve kapsül açma gidiş-dönüşü çalıştırın:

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

## Neden şimdi kuantum sonrası? {#why-post-quantum-now}

Klasik açık anahtarlı kriptografi (RSA, ECDH, ECDSA), tam sayı çarpanlara ayırma
ve ayrık logaritma problemlerinin zorluğuna dayanır. Yeterince büyük bir kuantum
bilgisayarında çalışan **Shor algoritması**, her ikisini de polinom zamanda çözer.
Bugün böyle bir kuantum bilgisayar yoktur, ancak:

- "Şimdi kaydet, sonra çöz" — bugünün TLS el sıkışmalarını kaydeden bir saldırgan,
  kuantum bilgisayar ortaya çıktığında bunların şifresini çözebilir.
  Uzun gizlilik ömrüne sahip veriler (sağlık kayıtları, devlet sırları) *bugün*
  zaten risk altındadır.
- NIST, Ağustos 2024'te üç PQ standardını kesinleştirdi. Tarayıcılar ve
  büyük CDN'ler bunları üretimde kullanıma aldı:
  - Chrome 131+ (varsayılan X25519MLKEM768).
  - Cloudflare (HTTPS trafiğinde yaygın kullanım).
  - Apple iMessage (PQ3 dağıtımı).

Verum, Ağustos 2024'te kesinleştirilen üç NIST PQ standardının tamamını sunar:

| Standart | Amaç | Rol |
|---|---|---|
| **FIPS 203 — ML-KEM** (Modül-Kafes KEM, eski adıyla Kyber) | Anahtar Kapsülleme Mekanizması | Klasik ECDH'nin yerini alır / hibrit |
| **FIPS 204 — ML-DSA** (Modül-Kafes DSA, eski adıyla Dilithium) | Sayısal İmza | Klasik RSA / ECDSA'nın yerini alır |
| **FIPS 205 — SLH-DSA** (Durumsuz Özet Tabanlı DSA, eski adıyla SPHINCS+) | Sayısal İmza | ML-DSA'nın cebirsel yapı kırılmalarına karşı güvence — güvenliği yalnızca özet çakışma direncine dayanır |

## PQ kriptoya ne zaman ihtiyacım var? {#when-do-i-need-pq-crypto}

Şu anda, "şimdi kaydet, sonra çöz" koruması gerektiren protokoller için:
`core.security.ecc.x25519`, `core.security.pq.ml_kem` ve
`core.security.kdf.hkdf` kullanarak **hibrit** bir `X25519 + ML-KEM-768`
anahtar değişimi oluşturun (not: `core.net.tls` / `core.net.tls13` şu anda
klasik `X25519` ve `Secp256r1` müzakere eder ve `X25519MLKEM768`'i henüz
TLS 1.3 el sıkışmalarına bağlamaz).

Hibrit şu anlama gelir: X25519 VE ML-KEM-768'i aynı anda çalıştırın, iki
paylaşılan sırrı HKDF üzerinden birleştirin. İKİ şemadan BİRİ sağlam kaldığı
sürece güvenlidir — her iki ihtimale karşı çift katmanlı koruma sağlar:

- ML-KEM'in klasik bir kırılması (PQ şeması daha yenidir, üzerinde daha az çalışılmıştır).
- X25519'un kuantum kırılması (uzun vadeli tehdit).

Sertifikalar / yazılım güncellemeleri üzerindeki imzalar için: ekosistem
hâlâ geçiş sürecindedir. ML-DSA FIPS onaylıdır ancak bugün çok az X.509
zinciri bunu kullanmaktadır (sertifika sıkıştırma / boyut bir dağıtım engelidir).
Her iki ucu da kontrol ettiğiniz dahili servisten servise kimlik doğrulama için
kullanın; CA ekosistemi yetişene kadar genel PKI için erteleyin.

## Mimari: saf Verum {#architecture-pure-verum}

Üç kuantum sonrası modülün tamamı C/C++ ara katmanları ve harici FFI
bağımlılıkları olmadan doğrudan saf Verum ile gerçekleştirilmiştir:

- `core/security/pq/ml_kem.vr` — `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) ve `core.random.secure` üzerinde NTT polinom aritmetiği ile FIPS 203 ML-KEM-512/768/1024.
- `core/security/pq/ml_dsa.vr` — NTT aritmetiği, reddetme örneklemesi (rejection sampling), korumalı/deterministik imzalama ve bağlam-bağlı imzalama/doğrulama ile FIPS 204 ML-DSA-44/65/87.
- `core/security/pq/sphincs_plus.vr` — Kesinlikle yinelemeli, sıfır özyinelemeli treehash yapısı kullanan tüm 12 parametre kümesinde (SHA-2 ve SHAKE, `s`/`f`) FIPS 205 SLH-DSA.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### ML-KEM nedir? {#what-is-ml-kem}

Bir **Anahtar Kapsülleme Mekanizması** (KEM), açık anahtarlı şifrelemenin
iki iletili bir çeşididir:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   pk_A kullanır,│
                                  │   üretir:      │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  sk_A kullanır,│
   │  ss'yi kurtarır│
   └──────────────┘
```

`ss` paylaşılan sırdır (ML-KEM için 32 bayt). Bir tur PK ve bir tur CT
iletişiminin ardından her iki taraf da `ss`'ye sahip olur. ECDH'nin aksine, bu
asimetriktir — yalnızca `sk_A` sahibi kapsülü açabilir (decapsulate).

### Parametre kümeleri {#parameter-sets}

FIPS 203 §8 üç parametre kümesi tanımlar:

| Varyant | NIST kategorisi | Güvenlik | PK | SK | CT | Kullanım |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Kategori 1 | ~128-bit | 800 B | 1632 B | 768 B | Boyut kısıtlı |
| ML-KEM-768 | Kategori 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **Önerilen varsayılan** (TLS) |
| ML-KEM-1024 | Kategori 5 | ~256-bit | 1568 B | 3168 B | 1568 B | Yüksek güvenlik payı |

TLS 1.3 / QUIC hibriti `X25519MLKEM768`, güvenlik payı ile el sıkışma
bant genişliği arasında denge kurduğu için orta varyantı kullanır.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Uzunluk sabitleri
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // İşlemler
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // uzunluk = variant.public_key_len()
    public secret_key: List<Byte>,    // uzunluk = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // uzunluk = variant.ciphertext_len()
    public shared_secret: List<Byte>, // uzunluk = her zaman 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Deterministik FIPS 203 dahili giriş noktaları (bilinen yanıt testleri için):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Varyant üzerindeki yardımcı yöntemler:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // her zaman 32
}
```

### Hatalar {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // nadir — yalnızca bozuk biçimli girdiler için
```

Not: doğru dağıtımlarda **kapsül açma (decapsulation) gerçekten geçersiz bir
şifreli metin için asla başarısız olmaz**. ML-KEM, Fujisaki-Okamoto dönüşümü
aracılığıyla IND-CCA2 güvenlidir; bir saldırganın şifreli metni, eşin kullanacağı
deterministik bir "örtük ret" (implicit-rejection) paylaşılan sırrı üretir ve bu da
gözlemlenebilir bir hata yerine alt katmanda bir kimlik doğrulama uyuşmazlığına
yol açar. Bu, seçilmiş şifreli metin kâhinlerine (chosen-ciphertext oracle) karşı koruma sağlar.

### Hızlı başlangıç — tam PQ-KEM gidiş-dönüşü {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice bir anahtar çifti üretir.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice, alice.public_key değerini yayınlar; Bob bunu alır.
    // … ağ …

    // 3. Bob, Alice'in açık anahtarına karşı kapsülleme yapar.
    //    Elde ettikleri: gönderilecek şifreli metin ve saklanacak paylaşılan sır.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … bob_enc.ciphertext değerini Alice'e gönder …

    // 4. Alice kendi gizli anahtarıyla kapsülü açar.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### X25519 ile PQ-hibrit KEX {#pq-hybrid-kex-with-x25519}

Kanonik TLS 1.3 / QUIC örüntüsü:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// İstemci HEM klasik bir pay HEM DE bir PQ payı duyurur.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// İstemcinin ağ üzerinden gönderdiği `key_share` = ecdh_pk || pq_kp.public_key

// Sunucu alır, kapsüller ve her iki payı geri gönderir:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Birleştir: "hibrit" paylaşılan sır ecdh_ss || pq_ss'dir, ardından HKDF uygulanır.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Hibrit kuantum sonrası anahtar anlaşmasına ihtiyaç duyan uygulamalar bu
bileşimi doğrudan `X25519`, `ml_kem` ve `hkdf_sha256` üzerine kurabilir
(`core.net.tls` içindeki yerleşik TLS 1.3 el sıkışmaları şu anda `X25519`
ve `Secp256r1` müzakere etmektedir).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### ML-DSA nedir? {#what-is-ml-dsa}

Bir sayısal imza şemasıdır. Alice bir iletiyi gizli anahtarıyla imzalar;
açık anahtarına sahip olan herkes imzayı doğrulayabilir. ECDH/ML-KEM'in
(iki taraf arasındaki paylaşılan sır) aksine, imzalar *herkese açık doğrulanabilirlik* sunar.

### Parametre kümeleri {#parameter-sets-1}

FIPS 204 §3.6:

| Varyant | NIST kategorisi | Güvenlik | PK | SK | İmza | Kullanım |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Kategori 2 | ~128-bit | 1312 B | 2560 B | 2420 B | Boyut kısıtlı |
| ML-DSA-65 | Kategori 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **Önerilen varsayılan** |
| ML-DSA-87 | Kategori 5 | ~256-bit | 2592 B | 4896 B | 4627 B | Yüksek güvenlik payı |

İmzalar klasik imzalardan çok daha büyüktür (ECDSA P-256 imzası = 64 bayt).
Sertifika zincirleri fark edilir bir bant genişliği maliyetine dönüşür — bu,
günümüzde genel PKI'da benimsenmenin önündeki başlıca engeldir.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Sabitler
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // İşlemler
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

`ml_dsa_verify` işlevinin `Result<Bool, PqError>` döndürdüğüne dikkat edin:

- `Result.Ok(true)` — imza geçerli.
- `Result.Ok(false)` — imza geçersiz (yanlış imza uzunluğu veya 255 bayttan uzun bağlam dahil).
- `Result.Err(PqError.InvalidKeyLength { ... })` — yanlış açık anahtar uzunluğu.

### Hızlı örnek {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // İmzalayan
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Doğrulayan (ayrı taraf, zaten kp.public_key değerine sahip)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Korumalı (hedged) imzalama {#hedged-signing}

FIPS 204 §6 hem **deterministik** hem de **korumalı (hedged)** imzaları tanımlar.
Verum'un `ml_dsa_sign` işlevi korumalı imzalama kullanır: her imza, çalışma
zamanı CSPRNG'sinden taze rastgelelik örnekler ve bunu ileti özetiyle birleştirir.
Bu, her iki modun güvenlik özelliklerini korurken deterministik imzalara yönelik
hata enjeksiyonu saldırılarına karşı savunma sağlar.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### SPHINCS+ nedir? {#what-is-sphincs}

*Durumsuz özet tabanlı* (stateless hash-based) bir sayısal imza şemasıdır.
Güvenliği, yalnızca altta yatan özet işlevinin **çakışma direnci + ikinci ön-görüntü direncine**
dayanır — başka hiçbir şeye değil. Cebirsel yapı yoktur, kafes varsayımları yoktur,
sayı teorisi problemleri yoktur.

Bu özellik SPHINCS+'ı mevcut en muhafazakâr PQ seçeneği yapar: bilinen kuantum
algoritmaları (Grover ve Brassard'ın varyantı) saldırıyı genel bir O(2^(n/2)) iş
faktörüyle sınırlar; bu da her özet tabanlı temel bileşenin karşılaştığı aynı tabandır.
Kafes kriptanalizi beklenenden hızlı ilerler ve ML-DSA kırılırsa, SPHINCS+ aynı
arızalanma biçimini paylaşmayan yedek seçenektir.

### ML-DSA'ya göre ödünleşimler {#trade-offs-vs-ml-dsa}

| Özellik | SPHINCS+ | ML-DSA |
|---|---|---|
| Açık anahtar | 32–64 B | 1.3–2.6 KB |
| Gizli anahtar | 64–128 B | 2.5–4.9 KB |
| İmza | 7.8–49.9 KB | 2.4–4.6 KB |
| İmzalama verimi | yavaş (~3–100 ms) | hızlı (~0.5–2 ms) |
| Doğrulama verimi | hızlı (~30–200 µs) | hızlı (~50–200 µs) |
| Güvenlik varsayımı | yalnızca özet çakışma direnci | kafes (M-LWE / M-SIS) |

Üretim dağıtımlarının çoğu birincil imza olarak ML-DSA'yı, güvence olarak da
SPHINCS+'ı kullanır — örneğin her iki şemayla çapraz imzalayan X.509 hibrit
sertifikaları. Uygulamanın birleşime güvenmesine izin verilir; bir saldırganın
her ikisini de kırması gerekir.

### On iki parametre kümesi {#twelve-parameter-sets}

On iki standartlaştırılmış parametre kümesi (FIPS 205 §10.1 Tablo 2):

* **Özet ailesi** — SHA-2 veya SHAKE.
* **Güvenlik düzeyi** — 128 / 192 / 256 bit PQ.
* **Varyant** — `s` (küçük imza, daha yavaş imzalama) veya `f` (hızlı imzalama, daha büyük imza).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Varyant başına boyut erişicileri ML-DSA ile aynıdır:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 veya 5
    public fn is_fast(&self) -> Bool;          // `f` varyantları için true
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

### Korumalı imzalama (varsayılan) {#hedged-signing-default}

`slh_dsa_sign`, FIPS 205 Alg. 19/22 uyarınca korumalıdır (hedged):
`core.random.secure.secure_random_bytes(n)` üzerinden taze `n` baytlık
rastgelelik (`opt_rand`) çekilir ve doğrudan `PRF_msg(SK.prf, opt_rand, M')`
işlevine beslenir. CSPRNG `n` bayttan az döndürürse `PK.seed` değerine
(deterministik kip) geri döner — imza geçerli kalır; tek kayıp hata
enjeksiyonu direncidir. Deterministik (`slh_dsa_sign_deterministic`) ve
bağlam-bağlı (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`)
giriş noktaları da dışa aktarılır.

### Hangi varyant ne zaman seçilmeli {#when-to-choose-which-variant}

| Senaryo | Önerilen |
|---|---|
| Küçük zincir üstü açık anahtar bütçesi; bir kez imzala | `SlhDsaSha2_128s` |
| Yüksek verimli günlük akışı için hızlı imzalama | `SlhDsaSha2_128f` |
| En üst düzey 256-bit PQ tabanı; bir kez imzala-çok kez doğrula | `SlhDsaSha2_256s` |
| Tamamen SHAKE kripto yığını | ilgili `SlhDsaShake_*` |

---

## Güvenlik değerlendirmeleri {#security-considerations}

### ML-KEM'de örtük ret {#implicit-rejection-in-ml-kem}

ML-KEM'in `decapsulate` işlevi, doğru uzunluktaki düzgün biçimli bir girdi için
**asla** temiz bir "geçersiz şifreli metin" hatası döndürmez. Çöp bir şifreli
metin gönderen bir saldırgan, sk olmadan tahmin edemeyeceği deterministik bir
paylaşılan sır — özellikle `Hash(sk, ct)` — geri alır.

Bu, Fujisaki-Okamoto dönüşümünün temel özelliğidir: "yanlış" paylaşılan sırrın
alt katmanda kullanılması, kapsül açmadan çok uzakta kimlik doğrulama
hatalarına yol açarak saldırgana öğrenecek hiçbir şey bırakmaz.

Protokolünüz döndürülen paylaşılan sırrı kullanmaya devam etmeli ve normal
AEAD kimlik doğrulamasının başarısız olmasına izin vermelidir. "Yanlış görünen"
bir şifreli metni erken reddederek özel durum **oluşturmayın** — bu bilgi sızdırır.

### Anahtar saklama {#key-storage}

- ML-KEM gizli anahtarları 1.6–3.2 KiB boyutundadır — 32 baytlık bir ECDH skaleri
  gibi tek bir yoğun değer değildir. Bunları dikkatli saklayın; parçalarını başka
  anahtarlarla karıştırmayın.
- ML-DSA gizli anahtarları 2.5–4.9 KiB boyutundadır.
- Bırakıldığında (drop) belleği silin; uzun ömürlü anahtarlar için donanım anahtar
  depolarını tercih edin.

### Yan kanallar {#side-channels}

- Üç şemanın tamamı saf Verum ile sabit zamanlı disiplinle gerçekleştirilmiştir;
  kafes ve özet ağacı işlemleri gizli bitler üzerinde dallanmaktan kaçınır.
- Polinom çarpımı (sıcak yol), doğal olarak sabit zamanlı olan sayı teorisi
  dönüşümlerini (NTT) kullanır.
- Gizli bitlerle indekslenen sıfır tablo vardır.

### Klasik ile hibrit — önerilen {#hybrid-with-classical-recommended}

Hiçbir PQ şeması, RSA / ECC'nin sahip olduğu onlarca yıllık kriptanalitik
incelemeye henüz sahip değildir. Topluluk mutabakatı (NIST, IETF, Chrome,
Cloudflare, …), öngörülebilir gelecek için **hibritler** dağıtmaktır.
ML-KEM'in kırıldığı keşfedilse bile, klasik X25519 ayağı el sıkışmayı güvenli tutar.

Bir protokol hibrit anahtar değişimi gerektirdiğinde `X25519` + `ml_kem` +
`hkdf_sha256` bileşimini kurun (`core.net.tls` şu anda klasik `X25519` ve
`Secp256r1` müzakere etmektedir).

### İmza tekrar oynatma {#signature-replay}

ML-DSA bir iletiyi kimin imzaladığına dair *inkâr edilemezlik* (non-repudiation)
sağlar, ancak tekrar oynatma (replay) önlemi SAĞLAMAZ. Tekrar oynatma bir endişe
kaynağıysa imzalanan iletiye her zaman benzersiz bir tanımlayıcı (nonce, zaman
damgası, sıra numarası) ekleyin.

---

## Başarım özellikleri {#performance-characteristics}

Üç şemanın tamamı harici C kütüphaneleri olmadan saf Verum NTT, SHA-2 ve
SHA-3/SHAKE gerçekleştirimleri üzerinden çalışır. ML-KEM işlemleri yerel
kodda milisaniye altındadır (X25519 ECDH'den birkaç kat daha yavaştır);
ML-DSA imzalaması reddetme örneklemesi döngüsü nedeniyle değişken gecikmeye
sahiptir; SLH-DSA `f` varyantları daha büyük imzalar pahasına imzalama
gecikmesini optimize ederken `s` varyantları imza boyutunu en aza indirir.

## Test vektörleri {#test-vectors}

Yayımlanan NIST ACVP bilinen yanıt vektörleri ML-KEM, ML-DSA ve SLH-DSA'yı
kapsar:

- [NIST ACVP kuantum sonrası kriptografi](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Uyumluluk test dizinleri `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` ve `core-tests/security/pq/sphincs_plus` altında
yer alır (yorumlayıcı altında geçer; yerel AOT eşliği ayrı olarak takip edilir).

---

## Dosya yerleşimi {#file-layout}

| Dosya | Rol |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 parametre kümesi |
| `core/security/pq/mod.vr`          | Herkese açık yeniden dışa aktarmalar |

## İlgili modüller {#related-modules}

- [`core.security.ecc.x25519`](/tr/docs/stdlib/security/ecc) — PQ-hibrit KEX
  için ML-KEM ile eşleştirin.
- [`core.security.kdf.hkdf`](/tr/docs/stdlib/security/kdf) — hibrit paylaşılan
  sırları HKDF üzerinden birleştirin.
- [`core.net.tls`](/tr/docs/stdlib/net/tls/) — TLS 1.3 taşıması (şu anda `X25519` ve `Secp256r1` müzakere eder).

## Kaynakça {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS hibrit tasarımı
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
