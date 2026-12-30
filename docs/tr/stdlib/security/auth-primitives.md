---
sidebar_position: 15
title: "Kimlik doğrulama temelleri"
description: "JWT, COSE, TOTP/HOTP, parola özetleme (Argon2id ve PBKDF2), belirteç üretimi, HPKE ve Merkle ağaçları"
status: partial
status_detail: "Halka 5 (domain) ve Halka 5.5 (tedarik zinciri doğrulayıcıları). Yorumlayıcı uyumluluk paketleri core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} ve x509 alt modülleri genelinde geçer; yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/tr/docs/stdlib/security/auth-primitives"
---

# `core.security` kimlik doğrulama temelleri {#core-security-auth-primitives}

**Halka 5 (`domain`) — Üst düzey kimlik doğrulama, imzalama, parola özetleme ve taahhüt (commitment) ilkelleri**

Alt düzey kriptografi üzerine katmanlandırılmış üst düzey kimlik doğrulama ve
yetkilendirme ilkeleri. Her web hizmeti, mobil uygulama ve 2FA akışı
bunlardan birine başvurur.

## Bir bakışta {#at-a-glance}

| Modül | Biçim | Tipik kullanım |
| ------ | ------ | ----------- |
| `jwt` | JSON tabanlı | API taşıyıcı (bearer) belirteçleri, OAuth/OIDC |
| `cose` | CBOR tabanlı | WebAuthn geçiş anahtarları (passkeys), CWT, mDoc |
| `otp` | Rakam dizisi | 2FA / e-posta doğrulama kodları |
| `password_hash` | PHC dizesi | Kullanıcı hesabı parola depolama |
| `token` | Metin/bayt | Oturum kimlikleri, CSRF belirteçleri, API anahtarları |
| `hpke` | İkili zarf | ECH, MLS, Privacy Pass |
| `merkle` | Özet ağacı | Şeffaflık günlükleri, Sigstore, TUF |

## Hızlı başlangıç {#quick-start}

Açık algoritma izin listesiyle sıkıştırılmış bir HS256 JWT imzalayın ve doğrulayın:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### İmzalama {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Doğrulama {#verify}

`VerifyOptions` beş yapılandırma alanını (`allowed_algorithms`,
`expected_iss`, `expected_aud`, `now_unix`, `clock_skew_sec`) ergonomik
kurucuların yanında açık (`public`) olarak sunar: Unix başlangıç zamanı
(epoch) saniyelerini `Int` olarak geçirip
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` ile
oluşturun ve gerektiğinde `.with_iss(...)` ve `.with_aud(...)` zincirleyin:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

`verify_compact` çağrısından önce bir doğrulama anahtarı seçmek için
`header.key_id()` veya `header.algorithm()` değerini incelemeniz gerektiğinde
`decode_header_only(&token)` kullanın (doğrulanmamış bir üstbilgiye asla
güvenmeyin). Doğrulanmış taleplere `parsed.claims()` aracılığıyla erişin.
`MAX_JWT_TOKEN_BYTES` (64 KiB) sınırını aşan belirteçler ayrıştırmadan önce
`JwtError.TokenTooLong` ile reddedilir.

### Desteklenen algoritmalar {#supported-algorithms}

| Kimlik | Tür | Anahtar |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` ayrıca JOSE varyantlarını (`RS256`..`ES512`, `None`)
bildirir; şu anda hem `verify_compact` hem de `decode_header_only`
tarafından kullanılan `parse_header`, `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` ve `"none"` üstbilgilerini tanır (`"none"` değerini
`JwtError.AlgNone` ile, tanınmayan `"RS256"`..`"ES512"` üstbilgilerini ise
`JwtError.AlgorithmMismatch` ile reddeder); `sign_compact` ise `None` ve
gerçekleştirilmemiş RSA/ECDSA varyantlarını `JwtError.WrongKeyKind` ile
reddeder.

### Güvenlik duruşu {#security-posture}

- **`"alg":"none"`** koşulsuz olarak reddedilir (`JwtError.AlgNone`).
- **Algoritma karıştırma (confusion)** türlendirilmiş `JwtKey` toplam türü
  tarafından engellenir — asimetrik bir anahtarın beklendiği yere HMAC gizli
  anahtarı geçirilemez.
- Doğrulamada **`allowed_algorithms`** zorunludur — joker karakterle algoritma
  kabulüne izin verilmez.
- **İmza karşılaştırması** `constant_time_eq` üzerinden yapılır.
- **Talep zorlaması (Claim enforcement)** — Unix başlangıcı `now_unix: Int`
  değerine karşı yapılandırılabilir `clock_skew_sec` ile `exp` / `nbf`
  denetimi, artı isteğe bağlı `iss` / `aud` eşitlik kontrolleri.

## `cose` — CBOR Nesne İmzalama (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn geçiş anahtarlarının (passkeys), CWT'nin (CBOR Web Token, RFC 8392),
mDoc mobil sürücü belgelerinin (ISO 18013-5) ve OAuth DPoP bağlı belirteçlerin
arkasındaki CBOR tabanlı imzalama zarfıdır. `CoseHeaders` alanları gizlidir;
üstbilgileri `CoseHeaders.new(alg)` ile oluşturun ve `.with_kid(kid_bytes)`
ile isteğe bağlı bir anahtar kimliği ekleyin.

### Sign1 (tek imzalayıcı) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (tek alıcı MAC) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Kablo yerleşimi {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Korunan üstbilgiler (`{1: alg, [4: kid]}`), doğrulayıcı ve imzalayıcının
CBOR eşlem anahtarı ekleme sırasından bağımsız olarak bayt düzeyinde özdeş
girdiler görmesi için `core.encoding.cbor.encode_canonical` ile serileştirilir.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Üret + doğrula {#generate-verify}

`totp` ve `totp_verify`, Unix başlangıç zamanı saniyelerini (`Instant.now()`
değil) `UInt64` olarak alır. `step_sec == 0` durumu `OtpError.InvalidStep`
döndürür ve `totp_verify` negatif sapma pencerelerini veya `MAX_TOTP_WINDOW`
(`100` adım) üzerindeki pencereleri reddeder.

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-byte CSPRNG shared secret (clamped to >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30-second step, 6-digit code, HMAC-SHA-256 (recommended over SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verify with ±1 step clock-drift tolerance (constant-time comparison)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Kayıt QR {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP ve 1Password bu URI'yi QR taraması
yoluyla doğrudan tüketir. `OtpHash.Sha1`, eski kimlik doğrulayıcılarla
uyumluluk için `OtpHash.Sha256` ve `OtpHash.Sha512` ile birlikte sunulur.

## `password_hash` — PHC modüler biçimi {#passwordhash-phc-modular-format}

`PasswordHasher` protokolü `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
ve `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`
yöntemlerini açığa çıkarır. Her PHC dizesi algoritma tanımlayıcısını,
doğrulanmış parametrelerini, tuzunu (salt) ve etiketini taşır; doğrulama
etiketleri sabit zamanda karşılaştırır.

### Argon2id desteği {#argon2id-support}

RFC 7693 BLAKE2b ile desteklenen saf Verum RFC 9106 **Argon2id** (sürüm `0x13`),
`core.security.kdf.argon2` içinde gerçekleştirilmiş ve
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`) tarafından yeniden
dışa aktarılmıştır. İsteğe bağlı gizli bilgi (pepper) ve ilişkili verilerle
ham anahtar türetme için `core.security.kdf.argon2.derive_raw` çağrısı yapın.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive defaults: 19,456 KiB, 2 iterations, 1 lane, 16 B salt, 32 B tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` profil parametrelerini OWASP taban
değerlerine göre doğrular ve 16 baytlık CSPRNG tuzu ile 32 baytlık etikete
sahip bir özetleyici oluşturur:

| Profil | Bellek (KiB) | Yineleme | Paralellik |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19.456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65.536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262.144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (veya
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) aynı sınırlar
altında doğrulanır: `12_288..=4_194_304` KiB bellek, `2..=2_147_483_647`
yineleme, `1..=64` şerit ve `memory_kib >= 8 * parallelism`. Aralık dışı
değerler `PasswordHashError.WeakParameters` döndürür. `derive_raw` ve tam
parametre sabitleri için [`core.security.kdf`](/tr/docs/stdlib/security/kdf)
sayfasına bakın.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Sınır | Limit | Aralık dışında eylem |
| ----- | ----- | -------------------- |
| Yineleme alt sınırı | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Yineleme üst sınırı | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (PHC `verify` sırasında zorlanır; `pbkdf2_hmac_sha256`, `hash` sırasındaki üst sınır ihlalini `EncodingError` olarak eşler) |
| Tuz baytları | `>= 8` (varsayılan `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Çıktı baytları | `>= 16` (varsayılan `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` ve `Pbkdf2Sha256Hasher` asla sessizce sürüm düşürmez veya
algoritma değiştirmez: farklı bir algoritma tanımlayıcısına sahip bir PHC
dizesi, bölüm sayıları eşleştiğinde `PasswordHashError.UnsupportedBackend`,
`$`-bölüm sayısı farklı olduğunda ise `PasswordHashError.MalformedHash`
döndürür (Argon2id için `6` bölüm, PBKDF2-SHA256 için `5` bölüm).

## `token` — oturum / CSRF / sayısal doğrulama belirteçleri {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP default — URL-safe Base64, 256 bits entropy (32 bytes)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Lowercase hex token (128 bits entropy = 16 bytes)
let api_key = generate_hex(16);

// Uniform decimal verification code (rejection-sampled to eliminate modulo bias)
let email_code = generate_numeric(6);

// Constant-time comparison
let ok = compare_tokens(&incoming, &stored_in_db);
```

Tüm kurucular `core.random.secure` (CSPRNG) kaynağından çeker.
`MIN_TOKEN_BYTES = 16`, kısa bayt uzunluğu isteklerini en az 128 bit
entropiye yükseltir. `generate_numeric(digits)`, modulo yanlılığını önlemek
amacıyla her konumdaki her ondalık rakamın eşit olasılıklı olması için 32
bitlik tekdüze çekim üzerinde ret örneklemesi kullanır.

## `hpke` — Hibrit Açık Anahtar Şifreleme (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Tek paketli gerçekleştirim — her dağıtımın desteklediği yaygın HPKE profili:

| Rol | Kimlik | Değer |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Kip | `0` | Base |

ECH (Encrypted ClientHello, TLS 1.3), MLS mesajlaşma, Privacy Pass ve
Oblivious DoH tarafından kullanılır.

### Gönderici {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Alıcı {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Sıra numaraları monoton olarak artar; başa sarması (wrap-around) RFC 9180
§5.2 uyarınca ölümcüldür. AEAD açma hatasında düz metin asla açığa çıkarılmaz.

## `merkle` — İkili Merkle ağacı (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Her yaprak kendi özgün baytlarına ve konumuna bağlanır. Bir doğrulayıcı,
bir kapsama kanıtını denetlemek için kimliği doğrulanmış kökü ve ağaç
boyutunu kullanır.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Bir kanıtı iletmek için `proof.into_siblings()` çağrısı yapın. Sonuç,
yapraktan köke sırayla 32 baytlık SHA-256 kardeş özetlerini içerir. Kanıtı
`InclusionProof.from_siblings(siblings)` ile yeniden oluşturun ve kimliği
doğrulanmış kök, ağaç boyutu, yaprak dizini ve özgün yaprak baytlarına
karşı doğrulayın. Fazladan veya eksik bir kardeş özet doğrulamayı başarısız
kılar.

Yalnızca eklenebilir bir günlük için `core.security.transparency_log.consistency_proof`,
tarihsel bir başlık dahil iki önek boyutu arasında bir yol üretir.
`verify_consistency`, bu yolu sağlanan her iki ağaç başlığına karşı
denetler. Hatalı biçimlendirilmiş özet uzunluklarını, boş olmayan önekler
için değişen kökleri ve fazladan kardeş özetleri reddeder. Her başlığın
imzasını güvenmeden önce beklenen işletmen anahtarına karşı doğrulayın.
[RFC 9162, Merkle tutarlılık kanıtları](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Alan ayrılmış özetleme {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 / 0x01 ön ek baytları yapraklar ve iç düğümler arasında ikinci
ön görüntü (second-preimage) çakışmalarını önler (Halevi-Krawczyk 1997).

Rekor v1 girdileri için `core.security.sigstore.entry_id.RekorEntryId.parse`,
isteğe bağlı 16 karakterlik onaltılık ağaç kimliği ön ekine sahip 64
karakterlik onaltılık bir yaprak özetini kabul eder. `decode_body` yöntemi,
yaprak özeti eşleştiğinde kodu çözülmüş baytları döndürür. Kapsamayı
kanıtlamak için denetim yolunu kimliği doğrulanmış bir denetim noktasına
karşı doğrulayın.

### Tek sayılı yaprak işleme {#odd-leaf-handling}

Bir düzeyde tek sayıda girdi bulunduğunda, son girdi değiştirilmeden bir
sonraki düzeye yükseltilir — RFC 6962 ile uyumludur ve iki farklı ağacın aynı
kök özetini üretebildiği Bitcoin ailesi CVE-2012-2459 yineleme çakışmasını
önler.

## Sigstore yanıtları {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response`, bir Fulcio v2
yanıtı içeren bir bayt dilimi alır. Gömülü veya ayrılmış bir SCT varyantını
kabul eder ve her PEM sertifikasını sağlanan sırayla DER olarak döndürür.
Ayrılmış varyant ayrıca kodu çözülmüş `signedCertificateTimestamp` baytlarını
`scts_raw` içinde döndürür. Gömülü zaman damgaları sertifikada kalır.
Ayrıştırıcı 256 KiB sınırını, UTF-8 kodlamasını, yinelenen JSON
anahtarlarını ve her dizi öğesindeki PEM bloklarının etiketini ve sayısını
denetler. Bir `P256PublicKey`, SEC 1 kodlamasını `into_bytes()` aracılığıyla
sağlar. Fulcio açık anahtar ve sahiplik kanıtı yardımcıları, çağıranların
bir P-256 anahtar işlemi hatasını yayabilmesi için bir `Result` döndürür.

`core.security.sigstore.rekor.parse_log_entry_response`, tek bir Rekor v1
girdisi içeren bir bayt listesi alır. UUID'yi kodu çözülmüş tam gövdeye
karşı denetler ve özgün Base64 gövdesini ile imzalı girdi zaman damgasını
korur. `hashedrekord 0.0.1`, `intoto 0.0.2` ve `dsse 0.0.1` biçimlerinin
kodunu çözer. Diğer türler ve sürümler özgün JSON'larını `EntryBody.Raw`
içinde taşır. Ayrıştırılmış özet, algoritmasını ve onaltılık dizgesini
`algorithm()` ve `hex()` aracılığıyla sağlar. `EntryBody`, `PartialEq`
uygular. `Raw` varyantı korunan JSON'ı yapısal olarak karşılaştırır.

`core.security.sigstore.rekor.verify_inclusion_proof`, kanıtın parça-yerel
(shard-local) dizininde üyeliği denetler. Girdi ayrıca imzalı sanal günlük
dizinini de taşır. Sonucu imzalı günlük kanıtı olarak kullanmak için
denetim noktasının ve SET'in kimliğini doğrulayın.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`,
kimliği doğrulanmış parça üstverilerinden bir Rekor denetim noktası
oluşturur. Parçalanmamış bir günlük sıfırdan başlar. 1000'den başlayan bir
parçada konum 2'deki bir kanıt, 1002 dizinindeki imzalı bir girdiye eşlik
etmelidir. Doğrulayıcı aynı günlüğü, ağaç boyutunu ve kökü gerektirir,
imzalı girdi zaman damgasını doğrular ve Merkle yolunu yeniden hesaplar.
Geçersiz özetler ve temsil edilemeyen dizin aralıkları `None` döndürür.

`IdentityMatcher.matches(subject)`, tam bir özneyi, bir glob örüntüsünü
veya bir etki alanını sınar. Bir glob içindeki `?` bir Unicode skaler
değerle eşleşir. Bir etki alanı, bir HTTP veya HTTPS özne URI'sinin konak
adını ya da bir e-posta öznesinin etki alanını eşleştirir. URL kullanıcı
bilgileri, yolları, sorguları ve parçaları konak adını sağlamaz. Fulcio'nun
geçerli OIDC düzenleyici (issuer) uzantısı tek bir DER UTF8String kodlar.
Bir sertifika eski düzenleyici uzantısını da taşıdığında, metinleri
uyuşmalıdır.

Doğrulayıcı girdilerini `ExpectedIdentity.new(issuer, matcher)` ve
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`
ile oluşturun. Bir `RekorClientConfig.new(base_url, public_key, log_id_hex)`,
P-256 anahtarını ve günlük tanımlayıcısını çağıranın güvenilen
üstverilerinden alır ve 32 baytlık tanımlayıcı kodlamasını denetler. Günlük
kimliği ve SET, kaydedilen tam baytları kullanır.

Ayrıştırılmış bir `X509Certificate`, özgün baytları değişmez dilimler
aracılığıyla açığa çıkarır. `der_bytes()` sertifikanın tamamını,
`tbs_der_bytes()` düzenleyicinin imzaladığı tam DER kodlu TBSCertificate
yapısını ve `signature_bytes()` BIT STRING'in kullanılmayan bit sayısından
sonraki imza sekizlilerini döndürür. Her dilim kendi sertifikasını ödünç
alır. Doğrulayıcılar sertifikayı yeniden kodlamadan özgün baytları
karşılaştırabilir veya özetleyebilir.

`validate_chain`, önce uç varlık sertifikasını, ardından ara sertifikaları
ve isteğe bağlı olarak güven çapasını (trust anchor) alır. Boş bir yol
veya yalnızca güvenilen çapayı içeren bir yol `ChainError.EmptyChain`
döndürür. `TrustStore.contains`, kodlanmış özne adını ve açık anahtarı
karşılaştırır. Bilinmeyen bir düzenleyici, geçerlilik penceresinden önceki
bir yaprak ve süresi dolmuş bir yaprak ayrı hatalar üretir.

DNS ad kısıtları sertifikadaki izin verilen ve hariç tutulan
`GeneralSubtrees` alanlarını kullanır. Eşleştirme ASCII büyük/küçük harf
duyarsızdır ve etiket sınırlarına uyar. Hariç tutulan bir alt ağaç, alt
öğelerini de hariç tutar. Ed25519 sertifika imzaları, harici bir kütüphane
veya ayrı bir konak içsel işlevi gerektirmeden doğrudan
`core.security.ecc.ed25519` içindeki saf Verum RFC 8032 gerçeklemesi
aracılığıyla doğrulanır (katı kurallı kodlama ve küçük sıra denetimleriyle
ref10 tarzı GF(2^255 − 19) aritmetiği).

## İleri okuma {#further-reading}

- [`hash`](/tr/docs/stdlib/hash) — alttaki SHA / CRC / kriptografik olmayan parmak izi ilkelleri.
- [`ecc`](/tr/docs/stdlib/security/ecc) — bu ilkellerin üzerine kurulduğu Ed25519 / X25519 / P-256 eğrileri.
- [encoding/cbor](/tr/docs/stdlib/encoding) + [encoding/jcs](/tr/docs/stdlib/encoding) — COSE + JCS imzalı JSON'ın üzerinde çalıştığı serileştirme katmanları.
