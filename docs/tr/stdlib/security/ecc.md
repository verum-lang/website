---
sidebar_position: 7
title: ecc — eliptik eğri kriptografisi
description: "Ed25519 imzaları, X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) ve BLS12-381 eşleme dostu eşik imzaları."
status: unverified
status_detail: "Ring 1.5 (bayt ilkeli). Saf Verum Ed25519, NIST P-256, X25519, ECVRF ve BLS12-381 uygulamaları. core-tests/security/ecc/* altındaki uyumluluk paketleri envanterde henüz doğrulanmamıştır; X25519 yorumlayıcı altında RFC 7748 vektörlerini yeniden üretir ve BLS12-381 Katman 1 AOT'de yerel olarak yürütülür."
locale: "tr"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/tr/docs/stdlib/security/ecc"
---

# `core.security.ecc` — eliptik eğri kriptografisi {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Saf Verum eliptik eğri imzaları, anahtar değişimi, VRF ve eşlemeler**

:::info{title="Saf Verum eğri uygulamaları"}

`core.security.ecc`, sıfır C/C++ ara katmanı ve sıfır kayıtsız yerleşik işlem (intrinsic) ile **Ed25519** (RFC 8032), **NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) ve **BLS12-381** (IETF draft-05 imzaları, eşlemeler ve eşik toplama) için saf Verum uygulamalarının yanı sıra, kayıtlı `verum.x25519.scalar_mult` VBC yerleşik işlemiyle desteklenen **X25519** (RFC 7748) uygulamasını sunar. Saf Verum BLS12-381 nokta açma, optimal Ate eşlemesi, çoklu eşleme ve ikili doğrusallık, belgelenmiş OS ABI'si dışında libc olmadan Katman 1 AOT içinde yerel olarak yürütülür.

:::

Modül beş eğri arayüzü bildirir.

| Temel yapı taşı | Eğri | Kullanım alanı |
|---|---|---|
| **`ed25519`** | Edwards25519 | Varsayılan modern imza şeması — SSH, Signal, WireGuard, modern TLS 1.3 sertifikaları, EdDSA JWT'ler. Küçük (32 B pk / 64 B sig), hızlı, deterministik. |
| **`x25519`** | Curve25519 (Montgomery) | Varsayılan ECDH temel yapı taşı — TLS 1.3 / QUIC anahtar değişimi, X3DH tarzı üçlü-DH akışları. Kuantum sonrası hibrit `X25519MLKEM768` için `pq.ml_kem` ile eşleşir. |
| **`p256`** | NIST P-256 (secp256r1) | FIPS onaylı dağıtımlar, JWS ES256, TLS ECDSA paketleri. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Doğrulanabilir Rastgele İşlev — lider seçimi, kura (sortition), çekiliş, NSEC5. Ed25519 anahtar çiftini yeniden kullanır. |
| **`bls12_381`** | BLS12-381 (eşleme dostu) | Eşik + çoklu imza + toplu imzalar, ZK eşleme arka ucu (Halo2 / KZG10). Eth2 PoS, Drand, Filecoin, Zcash Sapling, Algorand kompakt sertifikaları, Chia tarafından benimsenmiştir. |

## Hızlı başlangıç {#quick-start}

32 baytlık bir tohumdan bir Ed25519 açık anahtarı türetin, bir iletiyi RFC 8032'ye göre deterministik olarak imzalayın ve kurcalamanın kimlik doğrulamadan geçemediğini doğrulayın:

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

`core.security.ecc.ed25519`, GF(2^255 − 19) üzerinde saf Verum ile deterministik Ed25519 imzalama ve katı RFC 8032 §5.1.7 doğrulama işlemlerini gerçekleştirir. SSH, JWT (`EdDSA`), COSE, X.509 sertifikaları ve sürüm imzalama için varsayılan modern imza seçimidir.

### API yüzeyi {#api-surface}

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

| Öğe | İmza | Notlar |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | `core.random.secure` üzerinden 32 bayt çeker |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Deterministik açık anahtar türetme (`SHA-512(seed)`, kıskaçlama, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Dilim girdileri tam 32 baytlık tohum uzunluğu için doğrulanır |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Deterministik RFC 8032 §5.1.6 imzalama (imza anında RNG yok) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Sabit dizi veya `List<Byte>` döndüren dilim tabanlı imzalama |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Katı RFC 8032 doğrulaması |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Dilim tabanlı katı doğrulama |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | 64 baytlık `seed \|\| public_key` birlikte çalışabilirlik düzenini üretir |

### Katı doğrulama anlambilimi {#strict-validation-semantics}

`verify` ve `verify_slices`, imza denklemini denetlemeden önce kurallı olmayan kodlamaları ve küçük mertebeli noktaları reddeder:

- `S >= L` skaleri `Ed25519Error.Malformed` döndürür.
- Kurallı olmayan sıkıştırılmış açık anahtar veya `R` kodlaması ya da herhangi bir küçük mertebeli açık anahtar / `R`, `Ed25519Error.Malformed` döndürür.
- İmza uyuşmazlığı, değere duyarsız `Ed25519Error.VerificationFailed` döndürür (hiçbir iç ayrıntı açığa çıkarılmaz).

### Hızlı örnek — Ed25519 imzalama ve doğrulama {#quick-example-ed25519-sign-and-verify}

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

`core.security.ecc.p256`; 8×32-bit CIOS Montgomery aritmetiği, Renes–Costello–Batina tam projektif toplama, RFC 6979 deterministik ECDSA imzalama, deterministik olmayan ECDSA imzalama, ECDH anahtar anlaşması ve X.509 / TLS / Sigstore birlikte çalışabilirliği için ASN.1 DER `ECDSA-Sig-Value` dönüştürmesi ile saf Verum olarak NIST P-256 (`secp256r1`) uygular.

### API yüzeyi {#api-surface-1}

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
public type P256PublicKey is { bytes: List<Byte> }; // 33 B sıkıştırılmış veya 65 B sıkıştırılmamış SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // sabit genişlikli r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Kategori | `P256` / `P256PublicKey` yöntemleri | Notlar |
|---|---|---|
| Anahtar üretimi ve içe aktarma | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Özel skalerleri `[1, n - 1]` aralığında doğrular ve eğri dışı veya birim SEC 1 noktalarını reddeder; `public_key` 65 baytlık sıkıştırılmamış SEC 1 (`0x04 \|\| x \|\| y`) üretir |
| ECDH anahtar anlaşması | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | 32 baytlık big-endian paylaşılan `x`-koordinatını döndürür; simetrik kullanım öncesinde HKDF'den geçirin |
| Deterministik ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | HMAC-SHA-256 DRBG üzerinden deterministik olarak `k` tek kullanımlık sayısını türetir (nonce yeniden kullanımıyla anahtar kurtarma saldırısını ortadan kaldırır) |
| Rastgeleleştirilmiş ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Her imza için yeni bir CSPRNG `k` tek kullanımlık sayısı çeker |
| ECDSA doğrulama | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Katı FIPS 186-5 §6.4.2 aralık denetimleri (`r, s` ∈ `[1, n - 1]`) ve değere duyarsız `VerificationFailed` |
| ASN.1 DER birlikte çalışabilirliği | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Sabit genişlikli `r \|\| s` ile katı DER `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) arasında dönüşüm yapar |

### Hızlı örnek — P-256 ECDSA, DER kodlaması ve ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // X.509 / TLS için deterministik RFC 6979 ECDSA + DER gidiş-dönüşü
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH anahtar anlaşması
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### ECDH nedir ve neden ihtiyacımız vardır? {#what-is-ecdh-and-why-do-we-need-it}

İki taraf, paylaşılan bir sırrı ağ üzerinden hiç göndermeden üzerinde anlaşmak ister. Klasik çözüm: [Diffie–Hellman anahtar değişimi](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

Ağı izleyen bir saldırgan `A` ve `B` değerlerini görür ancak `S`'yi türetmek için `g^a` üzerinden `a`'yı hesaplaması gerekir (**ayrık logaritma problemi**, zor olduğu kabul edilir).

Diffie-Hellman yapısı, ayrık logaritmanın zor olduğu herhangi bir grupta çalışır. **Eliptik Eğri Diffie-Hellman** (ECDH), bir asal sayı modülündeki tam sayılar yerine bir eliptik eğri üzerindeki noktalar grubunu kullanır — aynı güvenlik düzeyi için daha küçük anahtarlar (yaklaşık ~400 bayt yerine 32 bayt).

### Neden Curve25519? {#why-curve25519}

Daniel J. Bernstein, Curve25519'u 2005 yılında bugün en yaygın kullanılan ECC eğrisi hâline getiren birkaç parlak tercihle tasarladı:

1. **Denklem:** `2^255 - 19` asal cismi üzerinde `y^2 = x^3 + 486662 x^2 + x` ("25519" buradan gelir).
2. **Montgomery formu + Montgomery merdiveni** — baskın algoritma yapısı doğal olarak sabit zamanda, dalsız (branch-free) çalışır. Zamanlama yan kanallarından kaçınmak için özel bir çaba gerekmez.
3. **Tüm skalerler geçerlidir** — rastgele 32 baytlık bir skalerin geçerli aralıkta olup olmadığını denetlemeye gerek yoktur. Sadece kıskaçlayın (clamp) ve kullanın.
4. **Asal mertebeli alt grup saldırıları yoktur** — küçük alt grup noktaları, tam olarak tümü sıfır paylaşılan sırra eşlenen "düşük mertebeli noktalardır"; RFC 8446 / RFC 7748 bunların reddedilmesini önerir (kütüphanemiz bunu otomatik olarak yapar).
5. **Yazılımda hızlıdır.** Donanım hızlandırması olmadan P-256 veya P-384'ten yaklaşık ~50–100× daha hızlıdır. Mobil / gömülü sistemler için idealdir.

Benimsenme: TLS 1.3 varsayılanı (RFC 8446), QUIC (RFC 9001), SSH, Signal, Wireguard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — neredeyse her modern güvenlik protokolü.

### Kuantum sonrası bağlam {#post-quantum-context}

Klasik ECDH, bir kuantum bilgisayarda Shor algoritmasına yenik düşer. Bugünün TLS 1.3 / QUIC'teki kuantum sonrası hibrit (PQ-hybrid) çözümü, **birleşik** anahtar değişimi `X25519MLKEM768`'dir (Chrome 131+, Cloudflare HTTPS trafiğinin ~%36'sı, Apple iMessage): X25519 VE ML-KEM-768'i aynı anda çalıştırın, ardından her iki paylaşılan sırrı birlikte KDF'den geçirin. Bunlardan HERHANGİ BİRİ güvenliyse değişim de güvenlidir — hem ML-KEM'in klasik kırılmalarına hem de ECDH'nin kuantum kırılmalarına karşı çifte güvence.

Hibrit bir yapı hem X25519 skaler çarpmasına hem de ML-KEM anahtar kapsüllemeye ihtiyaç duyar. Verum bu iki arayüzü ayrı ayrı bildirir. [ML-KEM başvurusu](/tr/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Türler
    X25519SecretKey,        // [Byte; 32] — kıskaçlanmış (clamped) skaler
    X25519PublicKey,        // [Byte; 32] — u-koordinatı
    X25519SharedSecret,     // [Byte; 32] — DH sonucu
    X25519Error,
    // Boyutlar
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 taban noktası (u=9)
    // İşlemler
    X25519,                 // ad alanı türü
};

public type X25519Error is
    | AllZeroOutput         // eş düşük mertebeli bir nokta gönderdi (saldırı!)
    | BackendNotReady;      // yerleşik işlem arka ucu eksik (derleme hatası)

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

Üç 32 baytlık türün tamamı, API imzalarında gizli anahtarları, genel anahtarları ve paylaşılan sırları açıkça ayırt eden anlamsal `[Byte; 32]` tür takma adlarıdır.

## Hızlı başlangıç — tam ECDH değişimi {#quick-start-full-ecdh-exchange}

### Her iki ucu kurma {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (yerel olarak)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (yerel olarak)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Ağ değişimi: Alice alice_pk'yi Bob'a gönderir, Bob bob_pk'yi Alice'e gönderir ---

// Alice paylaşılan sırrı hesaplar
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob paylaşılan sırrı hesaplar
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Paylaşılan sırrı kullanma — her zaman HKDF üzerinden {#using-the-shared-secret-always-via-hkdf}

Ham paylaşılan sırrın doğrudan bir AEAD anahtarı olarak kullanılması **güvenli değildir**. Tekdüze dağılımlı oturum anahtarları elde etmek için onu her zaman HKDF'den geçirin:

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
    // ... mac_key, nonce_iv vb. benzer şekilde türetilir ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Bu, TLS 1.3'ün "erken sır" → "el sıkışma sırrı" → "ana sır" zincirinin temel biçimidir.

### Deterministik test vektörleri {#deterministic-test-vectors}

Tekrarlanabilir testler için doğrudan kıskaçlanmış bir skaler sağlayın:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes kıskaçlamayı otomatik olarak uygular
```

Bu, RFC 7748 §6.1'deki `alice` skaleridir; deterministik gidiş-dönüş (round-trip) testleri için aynı RFC'deki Bob'un skaleriyle eşleştirin.

---

## Algoritma ayrıntıları — profesyoneller için {#algorithm-details-for-professionals}

### Skaler kıskaçlama (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519, skalerlerin şunları sağlamasını gerektirir:

```
scalar[0]  &= 248     // alt 3 biti temizle
scalar[31] &= 127     // en üst biti temizle
scalar[31] |=  64     // en yüksek ikinci biti ayarla
```

Etkileri:

1. En üst bit sabitlenmiştir → Montgomery merdiveninin yineleme sayısı gizli skalerden bağımsız olarak sabittir. Sabit zamanlılık için hayati önem taşır.
2. Alt 3 bitin temizlenmesi, skalerin eş çarpanın (8) bir katı olmasını sağlar → küçük mertebeli bükülme (twist) bileşeninden gelen her türlü katkıyı ortadan kaldırır.
3. 254. bitin ayarlanması skalerlerin ≥ 2^254 olmasını sağlar → zayıf skalerlere yönelik bir saldırı sınıfını engeller.

`secret_key_from_bytes` ve `generate_secret_key` işlevlerimiz bu kıskaçlamayı otomatik olarak uygular. Çağıranlar hiçbir zaman kıskaçlanmamış bir skaler görmez.

### Montgomery merdiveni (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Bir Montgomery eğrisi üzerinde `k * P` skaler çarpması **Montgomery merdivenini** kullanır:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

Pratikte uygulamalar, her iki dalı tek bir sabit zamanlı kod yolunda birleştirmek için **koşullu takas** (`cswap`) kullanır. Curve25519'un güvenli bir şekilde uygulanmasının meşhur derecede kolay olmasının nedeni budur.

X25519 API'si, Curve25519 skaler çarpmasını VBC yerleşik işlem kayıt defterinde kayıtlı olan ve hem genel anahtar türetmeyi hem de ECDH'yi destekleyen `verum.x25519.scalar_mult` işlevine devreder.

### Taban noktası {#base-point}

RFC 7748 taban noktası `u = 9`'dur. `public_key(sk)` hesaplaması merdiveni taban noktası üzerinde çalıştırır:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # in Montgomery representation
```

`BASE_POINT`, açıkça `sk * G` hesaplaması yapması gereken herkes için — örn. birden fazla genel anahtarı toplu olarak doğrulamak için — `[Byte; 32]` (9'un küçük sonlu gösterimi) olarak herkese açık şekilde sunulur.

### Tümü sıfır çıktısının reddedilmesi {#all-zero-output-rejection}

Eş bir "düşük mertebeli nokta" (Curve25519 üzerindeki küçük mertebeli 12 noktadan biri) gönderdiğinde, paylaşılan sır `sk * peer_pk` **tümü sıfır noktasıdır**. Bu şu durumlarda gerçekleşebilir:

- **Kazara** — bozuk anahtarlar üreten hatalı uygulamalar.
- **Kötü niyetli** — TLS el sıkışmalarındaki belirli saldırı senaryolarında, `tümü sıfır paylaşılan sır`, saldırganın oturum anahtarlarını bilinen bir değere zorlamasına olanak tanır.

RFC 8446 §7.4.2 ve RFC 7748 §6.1, tümü sıfır paylaşılan sırların reddedilmesini zorunlu kılar. Verum'un `diffie_hellman` işlevi bunu otomatik olarak yapar ve `Result.Err(X25519Error.AllZeroOutput)` döndürür. Çağıranlar bu hatayı ölümcül bir el sıkışma hatası olarak ele almalıdır.

### Boyutlar ve dönüşümler {#sizes-and-conversions}

Her üç tür de ağ üzerinde `[Byte; 32]` biçimindedir:

- **Gizli anahtar**: kıskaçlanmış skaler, küçük sonlu (little-endian) baytlar. Asla açığa çıkarmayın.
- **Genel anahtar**: `sk * G`'nin u-koordinatı (Montgomery-X). Açıkça gönderilmesi güvenlidir.
- **Paylaşılan sır**: `sk * peer_pk`'nin u-koordinatı. Kullanmadan önce HKDF'den geçirin.

### Katkı özelliği — `AllZeroOutput` neden önemlidir? {#contributory-property-why-allzerooutput-matters}

RFC 7748, `X25519(k, u)`'nun `k * u`'nun u-koordinatı **olduğunu** belirtir. "Dejenere" u değerleri için bunun reddedilip reddedilmeyeceğini BELİRTMEZ. RFC bu seçimi "katkılı" (contributory) ile "katkısız" (non-contributory) olarak adlandırır:

- **Katkılı** (TLS 1.3 / QUIC'in yaptığı): tümü sıfır çıktıyı reddet. Her iki tarafın da sırra önemsiz olmayan şekilde katkıda bulunmasını gerektirir.
- **Katkısız** (Signal'ın yaptığı): tümü sıfır çıktıyı kabul et ve ondan daha ileri anahtarlar türet. Bu, bir katılımcının paylaşılan sırrı tek taraflı olarak belirlemesine olanak tanır.

TLS 1.3'ün ihtiyaç duyduğu davranış olduğu için varsayılan olarak katkılı davranışı benimsiyoruz. Katkısız davranışa ihtiyacınız varsa (Signal, bazı X3DH varyantları), `AllZeroOutput` hatasını yakalayıp devam edin.

---

## Güvenlik değerlendirmeleri {#security-considerations}

`X25519.generate_secret_key()` işletim sisteminden sabit bir diziyi doldurur. Her iki X25519 gizli anahtar oluşturucusu ilk baytın alt üç bitini temizler, son baytın en yüksek bitini temizler ve bir sonraki en yüksek bitini ayarlar. `X25519.diffie_hellman` skaler çarpmadan sonra tüm 32 baytı denetler ve tümü sıfır bir sonuç için `X25519Error.AllZeroOutput` döndürür.

### Sizin yönetmeniz gerekenler {#what-you-must-handle}

- **Gizli anahtar depolama.** Kıskaçlanmış 32 baytlık skalerler uzun ömürlü anahtarlar kadar hassastır. Güvenli bir anahtar deposunda saklayın; düşürülürken (drop) belleği sıfırlayın (`core.subtle.zeroize.secure_zero` için bkz. [`core.subtle`](/tr/docs/stdlib/subtle)).
- **Alt akış KDF.** Ham `X25519SharedSecret` değerini asla bir AEAD anahtarı olarak kullanmayın. Protokole özgü bir tuz ve info bağlamı ile HKDF'den geçirin (bkz. [`kdf`](/tr/docs/stdlib/security/kdf)).
- **Tekrar saldırısı önleme.** Tek başına ECDH tekrar saldırılarını engellemez. Bir nonce veya sıra numarası ile eşleştirin.
- **Kimlik doğrulama.** Geçici-geçici (ephemeral-ephemeral) ECDH mükemmel ileri gizlilik (perfect forward secrecy) sağlar ANCAK kimlik doğrulama sağlamaz. Doğru eşle konuştuğunuzdan emin olmanız gerekiyorsa imzalarla (Ed25519 veya ML-DSA) birleştirin.

### Ayrıntılı olarak düşük mertebeli nokta saldırısı {#low-order-point-attack-in-detail}

Eş şunları gönderirse:

- Birim nokta (`u = 0`),
- 2-, 4- veya 8-burulma (torsion) noktasının `y`-koordinatı veya
- [Curve25519](https://cr.yp.to/ecdh.html) sayfasında listelenen 9 belirli "küçük mertebeli" u-koordinatından biri,

o zaman gizli anahtarınızdan bağımsız olarak `sk * peer_pk` her zaman birim noktaya eşit olur. Bu, paylaşılan sırrın her katılımcı için özdeş olduğu anlamına gelir — saldırgan bunun ne olduğunu bilir.

`diffie_hellman` işlevimiz sonucu hesaplar, tümü sıfır örüntüsüne karşı denetler ve el sıkışmanın güvenli biçimde başarısız olması için `AllZeroOutput` döndürür.

### Kimliği doğrulanmamış DH — eksik yarım {#unauthenticated-dh-the-missing-half}

X25519 **gizlilik** sağlar (saldırgan paylaşılan sırrı öğrenemez) ANCAK **kimlik doğrulama** SAĞLAMAZ (saldırgan ortadaki adam saldırısıyla eş gibi davranabilir). Gerçek protokoller ECDH'yi şunlarla eşleştirir:

- **Sertifikayla imzalanmış geçici anahtarlar** (`CertificateVerify` ile TLS 1.3).
- **Önceden paylaşılmış kimlik anahtarları** (Signal, Noise).
- **TOFU / parmak izi doğrulaması** (SSH known-hosts).

`X25519` temel yapı taşı tek başına daha büyük bir kimlik doğrulama yığınının bir katmanıdır. Her iki taraf zaten kimliği doğrulanmış bir kanala sahip olmadıkça bunu tek başına kullanmayın.

---

## Test vektörleri — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Bu değerler RFC 7748'den alınmıştır ve skaler çarpma için beklenen sonuçları verir. Kullanılabilir kıskaçlama işlemi ayrı olarak denenebilir.

---

## Dosya düzeni {#file-layout}

| Dosya | Görev |
|---|---|
| `core/security/ecc/ed25519.vr`   | Saf Verum Ed25519 imzaları (RFC 8032) |
| `core/security/ecc/p256.vr`      | Saf Verum NIST P-256 ECDH ve ECDSA (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 Montgomery merdiveni ECDH (RFC 7748) |
| `core/security/ecc/vrf.vr`       | RFC 9381 uyarınca saf Verum ECVRF-EDWARDS25519-SHA512-TAI |
| `core/security/ecc/bls12_381.vr` | Saf Verum BLS12-381 grup işlemleri, optimal Ate eşlemesi, IETF imzaları ve eşik |

## İlgili modüller {#related-modules}

- [`core.security.pq.ml_kem`](/tr/docs/stdlib/security/pq) — kuantum sonrası hibrit `X25519MLKEM768` için X25519 ile eşleştirin.
- [`core.security.kdf.hkdf`](/tr/docs/stdlib/security/kdf) — paylaşılan sırrı her zaman HKDF ile sonradan işleyin.
- [`core.subtle`](/tr/docs/stdlib/subtle) — skaler belleği temizlemek için `core.subtle.zeroize.secure_zero`; genel anahtarları karşılaştırıyorsanız `core.subtle.constant_time.constant_time_eq`.
- [`core.net.tls`](/tr/docs/stdlib/net/tls/) — TLS 1.3 el sıkışması key_share içinde X25519 tüketir.

## Kaynaklar {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 key_share
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — doğrulanmış cisim aritmetiği sentezleme araştırması
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Ayrık Logaritma Tabanlı Kriptografi Önerileri

---

## ECVRF — Doğrulanabilir Rastgele İşlev (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF "doğrulanabilir" bir sözde rastgele işlevdir: gizli anahtar sahibi herhangi bir girdi için benzersiz bir çıktı ve bir doğruluk *kanıtı* üretir; genel anahtara sahip herkes bu kanıtı denetleyebilir. Çıktı, genel anahtara göre bile taklit edilemez ve sözde rastgeledir.

### VRF'lerin kullanıldığı yerler {#where-vrfs-are-used}

* **Adil lider seçimi** — bir tur tohumu üzerinden VRF ile seçilen blok önericisi. Liderlik doğrulanabilirdir ancak önceden tahmin edilemez.
* Hisse ağırlıklı komitelerde **kura (sortition)** (Algorand, drand).
* **DNS'de numaralandırma karşıtlığı** — NSEC5, bölge kayıtlarının varlık kümesini gizlemek için VRF kullanır.
* **Çekiliş / VRF-NFT dağıtımı** — zincir üzerinde kanıtlanabilir biçimde adil rastgelelik.

### Şifre paketi {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — Edwards25519 grubu + SHA-512 özeti + dene-ve-artır (try-and-increment) eğriye özetleme. Bu, `core.security.ecc.vrf` tarafından sağlanan standart ECVRF şifre paketidir.

### Ağ boyutları {#wire-sizes}

| Nesne | Boyut |
|--------|------|
| Gizli anahtar (= Ed25519 tohumu) | 32 B |
| Genel anahtar | 32 B |
| Kanıt π (Γ‖c‖s = 32+16+32) | 80 B |
| Çıktı β (kurallı Γ kodlamasının SHA-512'si) | 64 B |

### Ed25519 ile anahtar yeniden kullanımı {#key-reuse-with-ed25519}

32 baytlık sk bit düzeyinde Ed25519 tohumu **ile aynıdır**; 32 baytlık pk bit düzeyinde Ed25519 genel anahtarı **ile aynıdır**. Alan ayırma, her dahili özete ön ek olarak eklenen ECVRF paket etiketinden (`0x03`) gelir; böylece tek bir hesap anahtarı protokoller arası sahtecilik olmadan her iki protokole de hizmet eder (RFC 9381 §3 bu ikili kullanımı onaylar).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Kanıtla — deterministik; aynı (sk, alpha) → aynı (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — sözde rastgele)

// Doğrula — katı kipte reddetme (s ≥ L, Γ eğri dışı, düşük mertebeli pk)
// türlendirilmiş VrfError olarak ortaya çıkar.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// [0, modulus) aralığında sayısal çekiliş — reddetme yöntemiyle yanlılıktan arındırılmış.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinizm {#determinism}

Ed25519 imzalaması gibi, ECVRF kanıtlama da **tamamen deterministiktir**. Kanıtlama sırasında yeni rastgelelik yoktur. Deterministik nonce, SHA-512 aracılığıyla `sk` ve `alpha` değerlerinden türetilir (RFC 9381 §5.4.2.2).

### Kaynaklar {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG taslak geçmişi — `draft-irtf-cfrg-vrf-15` (RFC 9381 errata temiz sürümüne dönüştürüldü).

---

## BLS12-381 — eşleme dostu eşik imzaları {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381, kısa imzaların yanı sıra eşik/toplu birleşime ihtiyaç duyan modern protokoller tarafından benimsenen eşleme dostu eliptik eğridir: Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard, Algorand kompakt sertifikaları, Chia.

### Eğri özeti {#curve-summary}

* p ≈ 2³⁸¹ (~128 bit klasik güvenlik) ile asal cisim 𝔽_p.
* G1: r ≈ 2²⁵⁵ mertebeli E(𝔽_p)'nin asal mertebeli alt grubu. Sıkıştırılmış nokta: **48 B**.
* G2: aynı r mertebeli E'(𝔽_p²)'nin asal mertebeli alt grubu. Sıkıştırılmış nokta: **96 B**.
* GT: 𝔽_p¹² içindeki r'inci birimin kökleri. Eşleme hedefi. **576 B** (12 × 48 B).
* Eşleme e: G1 × G2 → GT (optimal-Ate, ~64 bit Miller döngüsü).

### İki şifre paketi {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1 genel anahtar (48 B), G2 imza (96 B) — Eth2 / Drand varsayılanı
    | MinSig;   // G2 genel anahtar (96 B), G1 imza (48 B) — Filecoin StorageMarket
```

IETF taslağı her ikisini de sabitler. `MinPk` eşik + çoklu imza doğrulayıcı BFT için kurallıdır (her modern doğrulayıcı kümesi zinciri bunu kullanır). `MinSig` ise bireysel imzaların baskın olduğu yerlerde kurallıdır.

Bir toplu imza içinde paketleri karıştırmak çalışma zamanında `BlsError.AggregateMismatch` yükseltir — üretimdeki çoğu BLS hatasını önleyen yük taşıyıcı kural budur.

### API yüzeyi {#api-surface-2}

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

// Anahtar üretimi.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// İmzalama + doğrulama.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Çoklu imza (herkes aynı m'yi imzalar). Önce PoP gerekir.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Toplu doğrulama (her imzalayanın kendi iletisi vardır).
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

`BlsError`; `Display`, `Debug`, `PartialEq` ve `Eq` uygular ve sekiz hata varyantının tamamında doğrudan eşitlik doğrulamalarını (`==` / `!=`) ve biçimlendirilmiş tanılamaları etkinleştirir.

### Eşik (n üzerinden t Shamir) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// ≥ t payı grup genel anahtarı altında tam bir imzada birleştirin.
// Ayrı pay kimlikleri üzerinde 𝔽_r'de Lagrange enterpolasyonu.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Eğriye özetleme {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` ve `G2Point.hash_to_curve(msg, dst)`, RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256 uygular. DST etiketleri IETF taslağı §4.2.3 uyarınca `BlsCipherSuite.dst()` tarafından sabitlenir.

### Saf Verum uygulaması {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr`, sıfır FFI, sıfır C/C++ ara katmanı ve sıfır kayıtsız yerleşik işlem (intrinsic) içeren eksiksiz bir **%100 saf Verum** uygulamasıdır:

- **Cisim ve kule aritmetiği**: `UInt64` üzerinde 32 bitlik uzuv (limb) CIOS Montgomery aritmetiği (`F_p` için 12 uzuv, `F_r` için 8 uzuv) ve tam genişleme kulesi `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Grup yasaları ve alt grup denetimleri**: Tam projektif `E_1` / `E_2` toplama formülleri, hızlı `G1` / `G2` alt grup üyelik denetimleri ve 11-izojeni / 3-izojeni eşlemeleri ile eş çarpan temizlemeli RFC 9380 SSWU eğriye özetleme.
- **Eşlemeler ve imzalar**: Optimal son üs alma ile optimal Ate eşlemesi (`pairing`) ve çoklu eşleme (`multi_pairing`), IETF draft-05 BLS imzalama/doğrulama, sahiplik kanıtları (`prove_possession` / `verify_possession`), imza ve genel anahtar toplama ve `n` üzerinden `t` Shamir eşik yeniden yapılandırması (`threshold_combine`).
- **Yerel Katman 1 AOT yürütme**: Nokta açma (`G1Point.from_compressed` / `G2Point.from_compressed`), optimal Ate eşlemesi, çoklu eşleme ve ikili doğrusallık, belgelenmiş OS ABI'si dışında sıfır libc ile Katman 0'ın yanı sıra Katman 1 AOT'de de yerel olarak yürütülür.

### Kaynaklar {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS İmzaları
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381 parametre sabitleme
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Eliptik Eğrilere Özetleme
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — sahte anahtar (rogue-key) karşıtı numara
