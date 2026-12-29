---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 ve Argon2id"
description: "Anahtar türetme işlevleri — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) ve bellek-zor (memory-hard) Argon2id (RFC 9106)."
status: partial
status_detail: "HKDF ve PBKDF2 Katman 1.5'te (bayt ilkeli) yer alır ve yorumlayıcı altında geçer (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id Katman 5'te (alan) yer alır ve core-tests/security/kdf/argon2 uyumluluk envanterinde doğrulanmamış durumdadır."
locale: "tr"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/tr/docs/stdlib/security/kdf"
---

# `core.security.kdf` — anahtar türetme işlevleri {#core-security-kdf-key-derivation-functions}

**Katman 1.5 (`hkdf`, `pbkdf2`) / Katman 5 (`argon2`) — Saf Verum anahtar türetme ve parola uzatma işlevleri**

| Alt modül | Standart | Katman | Girdi entropisi | Tipik kullanım |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Katman 1.5 | Yüksek entropili IKM (ECDH, CSPRNG, HSM) | TLS 1.3 / QUIC anahtar çizelgeleri, alana göre ayrılmış alt anahtarlar |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Katman 1.5 | Düşük entropili parolalar | FIPS 140 parola uzatma, SCRAM-SHA-256, eski KDF'ler |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Katman 5 | Düşük entropili parolalar | Modern bellek-zor (memory-hard) parola özetleme ve anahtar türetme |

## Hızlı başlangıç {#quick-start}

Paylaşılan girdi anahtarlama malzemesinden `hkdf_sha256` ile alana göre ayrılmış bağımsız 32 baytlık anahtarlar türetin:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Bağımsız alan ayırma bağlamı farklı bir anahtar üretir
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## KDF nedir ve neden ihtiyacımız vardır? {#what-is-a-kdf-and-why-do-we-need-one}

Bir **Anahtar Türetme İşlevi** (Key Derivation Function — KDF), tek bir sırrı birçok sırra dönüştürür. Bir "kök" sırrınız vardır — belki bir Diffie-Hellman değişiminin çıktısı, bir ana parola veya bir HSM'den yüklenen bir sır — ve bundan şunları elde etmeniz gerekir:

- bir AEAD şifreleme anahtarı,
- ayrı bir MAC anahtarı,
- bir IV / nonce,
- uygulamaya özgü alt anahtarlar (oturum başına bir tane, kiracı başına bir tane, …),

ve bunların tümü kriptografik olarak bağımsız olmalıdır. Kök sırrı yalnızca bölemezsiniz: ya 128 bitlik bir sırra sahipsiniz ama üç adet 256 bitlik anahtara ihtiyacınız varsa? Ya da birinin sızmasının diğerlerini tehlikeye atmaması için alt anahtarlar arasında kriptografik bağımsızlık gerekiyorsa?

Bir KDF tam olarak bunu çözer. Ona şunları verirsiniz:

1. biraz **girdi anahtarlama malzemesi** (IKM) — kök sırrınız,
2. isteğe bağlı bir **tuz** (salt) — çeşitlendirmek için kullanılan gizli olmayan bir dize,
3. çıktı başına bir **info** dizesi — bir alan ayırma etiketi (domain-separation tag),
4. **istenen çıktı uzunluğu**.

Size kriptografik olarak güçlü, bağımsız görünümlü çıktı baytları geri verir. Farklı `info` değerleri aynı IKM'den bağımsız anahtarlar üretir; (mevcut kriptografi göz önüne alındığında) çıktıdan IKM'yi kurtarmanın veya bir çıktıdan diğerini çapraz tahmin etmenin bir yolu yoktur.

## HKDF — standart yanıt {#hkdf-the-standard-answer}

Pratikte çeşitli KDF'ler vardır (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63). Çoğu modern protokol için doğru yanıt, [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) içinde tanımlanan **HKDF**'tir:

- Standartlaştırılmıştır.
- HMAC üzerine kuruludur, bu nedenle güvenliği alttaki özet (hash) işlevinin güvenliğine indirgenir.
- İsteğe bağlı çıktı uzunluğunu destekler.
- TLS 1.3 anahtar çizelgesi, QUIC anahtarlama, Signal Protokolü, modern OAuth belirteç türetme, WireGuard, Noise çerçevesi ve benzerlerinde kullanılır.

**PBKDF2 / Argon2 / scrypt farklı türde araçlardır** — bunlar yavaş olacak şekilde tasarlanmış *parola tabanlı* KDF'lerdir. Bunları oturum anahtarı türetme için değil, parolalar için kullanın. HKDF, hâlihazırda yüksek entropili bir IKM'ye (DH paylaşılan sırrı, rastgele baytlar) sahip olduğunuz durumlar içindir.

## İki aşama: Önce Extract, sonra Expand {#two-stage-extract-then-expand}

HKDF iki aşamada çalışır:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract**, potansiyel olarak zayıf girdiyi (IKM + salt) sabit boyutlu, tekdüze dağılımlı bir *sözde rastgele anahtara* (PRK) sıkıştırır.

**Expand**, PRK'yi ve bir bağlamı (`info`) alır ve bir HMAC zinciri aracılığıyla istenen sayıda çıktı baytı üretir.

Bunları tek bir çağrıda birleştirebilir (`hkdf_sha256(salt, ikm, info, len, out)`) veya PRK'yi birkaç farklı `info` bağlamı için yeniden kullanmak istediğinizde ayrı ayrı kullanabilirsiniz.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 varyantı
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 varyantı
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 varyantı
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — sabit boyutlu PRK döndürür {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]`, RFC 5869 §2.2 uyarınca özet çıktı uzunluğunda (32/48/64 bayt `0x00`) sıfırlarla doldurulmuş bir dize olarak ele alınır. Bu güvenlidir ancak tuzsuz HKDF tuzluya göre biraz daha zayıftır; elinizde varsa her zaman bir tuz geçirin.

### Expand — 255 × HashLen değerine kadar herhangi bir çıktı uzunluğu {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // ≥ 32 bayt (HashLen) olmalıdır
    info: &[Byte],    // alan ayırma bağlamı (boş olabilir)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Birleşik — Tek çağrıda Extract + Expand {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — aynı biçim, farklı özet
```

### Hatalar {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — 255 × HashLen bayttan fazlasını istediniz. Çözüm: daha geniş bir özet (SHA-512: 16320 B) veya farklı `info` değerleriyle iki PRK kullanın.
- `InvalidPrk` — `expand` işlevine sağladığınız PRK, HashLen değerinden daha kısadır. Yalnızca `extract` adımını atladıysanız gerçekleşir.

### Sabitler {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Hızlı başlangıç — paylaşılan bir sırdan oturum anahtarları türetme {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Adım 1. Diffie-Hellman bize 32 baytlık bir paylaşılan sır (IKM) verir.
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Adım 2. Şifreleme + kimlik doğrulama + bir nonce tuzu için ayrı
    //         anahtarlar türetmek üzere HKDF kullanın; her biri alan ayırma
    //         için farklı bir `info` dizesiyle anahtarlanır.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Tuz: gizli olmayan herhangi bir şey; oturum kimliği, el sıkışma dökümü,
    // protokol tanımlayıcısı — hepsi işe yarar. Burada sabit bir etiket kullanıyoruz.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Üç `info` dizesi (`"aead key"`, `"mac key"`, `"nonce iv"`) **alan ayırma** (domain separation) sağlar — üç anahtarın tümü aynı paylaşılan sırdan türetilmiş olsa bile `expand` içindeki HMAC zinciri bunların kriptografik olarak bağımsız olmasını garanti eder.

## Extract + birden fazla Expand için PRK'yi yeniden kullanma {#extract-reuse-prk-for-several-expands}

`extract` adımını yeniden çalıştırmadan aynı IKM'den birkaç anahtar türetmek istediğinizde:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Bir kez extract yapın.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Farklı info değerleriyle birçok kez expand yapın.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

TLS 1.3, el sıkışmadan türetilen tek bir PRK'den tüm anahtar çizelgesini bu örüntüyle türetir.

## Algoritma — profesyoneller için {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

`salt` boşsa, tuz olarak `HashLen` adet sıfır baytı kullanın. Çıktı `HashLen` bayt uzunluğundadır.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i is a single byte
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i`, 1'den başlayan tek baytlık bir sayaçtır; çıktıyı `255 × HashLen` baytla sınırlayan şey `N ≤ 255` kısıtıdır.

Zincirleme özelliği (`T(i)`'nin `T(i-1)`'e bağlı olması), HKDF'ye paralel saldırı zayıflatmasına karşı direncini kazandıran şeydir.

### Neden yalnızca HMAC(PRK, info) değil? {#why-not-just-hmac-prk-info}

Çünkü o sabit 32 baytlık bir çıktı verir, isteğe bağlı uzunlukta çıktı vermez. HKDF-Expand, HMAC'i 255 × HashLen değerine kadar herhangi bir uzunluğu istemenize olanak tanıyan bir sayaç kipi yapısına sarar.

### Neden HMAC(PRK, info || i) yerine zincirli T(i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Zincir, saldırganın erken bir çıktıyı elde edip bunu sonraki bir çıktıyı tahmin etmek için kullanmaya çalıştığı bir saldırı sınıfını boşa çıkarır. Zincir ile T(3)'ü hesaplamak önce T(1) ve T(2)'yi hesaplamayı gerektirir; kestirme bir yol yoktur.

## Hangi varyantı kullanmalıyım? {#which-variant-should-i-use}

| Uyguladığınız protokol | Kullanılacak varyant |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (anlaşılan TLS 1.3 şifresinden devralır) | TLS hangisini seçtiyse |
| Noise çerçevesi | HKDF-SHA-256 (varsayılan) veya -SHA-512 (yüksek güvenlik) |
| Signal Protokolü | HKDF-SHA-256 |
| Özel protokol, 128 bit güvenlik hedefi | HKDF-SHA-256 |
| Özel protokol, 256 bit güvenlik hedefi veya kuantum sonrası (PQ) hazır | HKDF-SHA-512 |

Yeni bir tasarım için **HKDF-SHA-256 neredeyse her zaman doğrudur**. HKDF-SHA-512 çıktı bütçesini iki katına çıkarır ve gelecekteki saldırılara karşı daha geniş bir güvenlik marjı sağlar, ancak iş hacminde (throughput) yaklaşık 2× maliyeti vardır.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3, belirli bir `info` kodlamasıyla HKDF-Expand üzerinde bir katman tanımlar:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Bu `HkdfLabel` yapısı `info` parametresi hâline gelir. `"tls13 "` ön eki, TLS 1.3'e aynı HKDF'yi kullanan diğer protokollerden kendi alan ayırmasını kazandırır.

Verum'un standart kütüphanesi HKDF'yi temel yapı taşı düzeyinde sağlar; TLS 1.3'ün `HKDF-Expand-Label` sarmalayıcısı (`hkdf_expand_label`), kodlaması TLS'ye özgü olduğu için `core.net.tls13.keyschedule.hkdf_label` içinde yer alır. QUIC'in eşdeğer anahtar türetmesi (RFC 9001), TLS 1.3'ün `HKDF-Expand-Label` yapısını birebir yeniden kullanır.

## Başarım {#performance}

HKDF-Expand'in maliyetine zincirindeki HMAC çağrıları egemendir: her `HashLen` baytlık çıktı için bir HMAC. Saf Verum HMAC referansı ile:

| Çıktı boyutu | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Test vektörleri — RFC 5869 §A {#test-vectors-rfc-5869-a}

Örnek kontrol:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Güvenlik değerlendirmeleri {#security-considerations}

- **Tuzun yeniden kullanımı sorun değildir** — nonce'ların aksine, HKDF tuzları dağıtım başına kararlı olabilir (ve genellikle öyle olmalıdır). Yaygın örüntü `"tls13 key"` veya `"my-app-v1 session"` gibi bir protokol tanımlayıcısıdır.

- **`info` farklıysa PRK'nin alanlar arasında yeniden kullanımı uygundur.** HKDF, bir kez extract edip birçok kez expand etmenize olanak tanımak üzere özel olarak tasarlanmıştır.

- Alttaki özetten tam güvenlik elde etmek için **IKM ≥ `HashLen` × 8 bit entropiye sahip olmalıdır**.

- **Çıktıyı kırpmak güvenlidir** — bir MAC etiketinin aksine, HKDF çıktısı güvenliği tehlikeye atmadan azami uzunluğuna kadar herhangi bir uzunlukta kullanılabilir (çıktı baytları kriptografik olarak bağımsızdır).

- **HKDF bir parola özeti DEĞİLDİR.** IKM'niz bir kullanıcı parolasıysa (düşük entropi, 10-30 bit), bunun yerine PBKDF2 / Argon2 / scrypt kullanın. HKDF, IKM'nin zaten yüksek entropili olduğunu varsayar.

## Yaygın hatalar {#common-mistakes}

1. **Her yerde boş `info` kullanmak.** Aynı IKM'den türetilen anahtarların farklı kullanım durumları FARKLI `info` değerlerine sahip OLMALIDIR. Aksi hâlde farklı amaçlar için aynı anahtarı türetmiş olursunuz, bu da alan ayırmayı bozar.

2. **Parolaları özetlemek için HKDF kullanmak.** HKDF yavaş olacak şekilde tasarlanmamıştır. Parola özetleme, bellek-zor (memory-hard), ayarlanabilir maliyetli bir işlev (Argon2id, scrypt) gerektirir.

3. **255 × HashLen bayttan fazlasını istemek.** Bu, yapının sert bir sınırıdır — Expand içindeki 1 baytlık sayaç. Daha fazlasına ihtiyacınız varsa SHA-512 (azami 16 KiB) kullanın veya farklı tuzlarla iki kez extract edin.

4. **PRK'yi ikinci bir extract işlemine IKM olarak geçirmek.** HKDF bu şekilde tasarlanmamıştır. Bunun yerine bir kez extract yapın, birçok kez expand yapın.

## `pbkdf2` — parola tabanlı KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Katman 1.5), düşük entropili parolalar ve
FIPS 140 / SCRAM birlikte çalışabilirliği için üç SHA-2 HMAC genişliğinin
tamamında yineleme tabanlı anahtar uzatma uygular.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Kısıt | Değer | İhlal durumunda hata |
|---|---|---|
| `out_len` | `1..=1_048_576` (1 MiB sınırı) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256`, parolanın iç ve dış HMAC dolgularının yineleme başına
değil türetme başına bir kez soğurulması için dahili olarak
`PreparedHmacSha256` kullanır.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B, HMAC-SHA-256 için >= 600.000 yineleme önerir
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Zorunlu bir asgari yineleme tabanı (`MIN_PBKDF2_ITERATIONS = 100_000`) ve
sabit zamanlı doğrulama ile PHC biçimli parola saklama için
[`core.security.password_hash`](/tr/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format)
bölümüne bakın.

---

## `argon2` — Argon2id bellek-zor KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Katman 5), RFC 7693 BLAKE2b, değişken uzunluklu
`H'`, BlaMka `G`/`P` sıkıştırması ve hibrit veriden-bağımsız / veriye-bağımlı
blok indeksleme ile desteklenen saf Verum RFC 9106 Argon2id (`0x13` sürümü)
gerçekleştirir. Hem şunları sağlar:

- **`Argon2idHasher`** — `PasswordHasher` protokolünü uygulayan (ayrıca
  `core.security.password_hash` üzerinden yeniden dışa aktarılan) ve standart
  PHC dizgeleri (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`)
  üreten ve doğrulayan OWASP tabanlı parola özetleme.
- **`derive_raw`** — isteğe bağlı `secret` (biber/pepper) ve `associated_data`
  girdilerini destekleyen doğrudan RFC 9106 anahtar türetme.

### Sabitler ve adlandırılmış profiller {#constants-and-named-profiles}

| Sabit / Profil | Değer | Notlar |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Sabit RFC 9106 sürümü |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Varsayılan parola-özeti tuzu 16 bayttır (`derive_raw` `8..=256` kabul eder) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Varsayılan özetleyici etiketi 32 bayttır (`derive_raw` `4..=64` kabul eder) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | `validate_params` ve `Argon2idHasher` tarafından zorunlu kılınır |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | `validate_params` ve `Argon2idHasher` tarafından zorunlu kılınır |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | `memory_kib >= 8 * parallelism` ile birlikte zorunlu kılınır |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP hassas varsayılanı (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Etkileşimli oturum açma profili |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Yüksek güvenlikli çevrimdışı anahtar koruma |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | İşletmen tarafından sağlanır | Doğrudan veya `Argon2idProfile.custom(m, t, p)` ile oluşturulur |

### API yüzeyi {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Hızlı örnekler — PHC parola özetleme ve ham anahtar türetme {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive varsayılanları: 19 MiB, 2 yineleme, 1 şerit, 16 bayt CSPRNG tuzu, 32 bayt etiket
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw`, RFC 9106 §3 belirtim sınırlarını (`m >= 8 * p`, `t >= 1`,
`1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`) uygular;
böylece RFC 9106 test vektörleri ve özel KDF çağıranları doğrudan çalışır.
Kullanıcı parolası saklamak için her zaman hem `hash` hem de `verify` üzerinde
daha yüksek OWASP bellek ve yineleme tabanlarını zorunlu kılan `Argon2idHasher`
türünü tercih edin.

## Dosya düzeni {#file-layout}

| Dosya | Görev |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Katman 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Katman 1.5) |
| `core/security/kdf/argon2.vr` | Saf Verum Argon2id + BLAKE2b (RFC 9106, Katman 5) |

## İlgili modüller {#related-modules}

- [`core.mac.hmac`](/tr/docs/stdlib/mac) — HKDF ve PBKDF2 için alttaki PRF.
- [`core.hash.crypto`](/tr/docs/stdlib/hash) — alttaki SHA-2 özet işlevleri.
- [`core.security.password_hash`](/tr/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` protokolü ve PHC modüler biçim sarmalayıcıları.
- [`core.net.tls`](/tr/docs/stdlib/net/tls/) — TLS 1.3 anahtar çizelgesi için HKDF tüketir.

## Kaynaklar {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Anahtarlama Malzemesi Türetme
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — parola doğrulayıcı yineleme rehberi
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF güvenlik kanıtı.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.
