---
title: Kimlik doğrulama temelleri
description: "JWT, COSE, TOTP/HOTP, parola özetleme, belirteç üretimi, Merkle ağaçları"
locale: "tr"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/tr/docs/stdlib/security/auth-primitives"
---

# `core.security` kimlik doğrulama temelleri {#core-security-auth-primitives}

Alt düzey kripto üzerine katmanlandırılmış üst düzey kimlik doğrulama ve
yetkilendirme temelleri. Her web hizmeti, mobil uygulama ve 2FA akışı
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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### İmzalama {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Doğrulama {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Desteklenen algoritmalar {#supported-algorithms}

| Kimlik | Tür | Anahtar |
| -- | ---- | ---- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Güvenlik duruşu {#security-posture}

- **`"alg":"none"`** koşulsuz olarak reddedilir (CVE-2015-2951 atlatması yeniden etkinleştirilemez).
- **Algoritma karışıklığı** tiplenmiş `JwtKey` toplam türüyle engellenir — asimetrik bir anahtarın beklendiği yere bir HMAC gizli anahtarı geçirilemez.
- **`allowed_algorithms`** doğrulamada zorunludur — "belirteç ne iddia ediyorsa kabul et" şeklindeki joker karakter yaklaşımı bir duruş değildir.
- **İmza karşılaştırması** `constant_time_eq` aracılığıyla yapılır.
- **İddia (claim) zorlama** — yapılandırılabilir saat sapmalı `exp` / `nbf`, isteğe bağlı `iss` / `aud` eşitlik denetimi.

## `cose` — CBOR Nesne İmzalama (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn geçiş anahtarları (passkeys), CWT (CBOR Web Token, RFC 8392), mDoc
mobil sürücü belgeleri (ISO 18013-5) ve OAuth DPoP bağlantılı belirteçlerin
arkasındaki CBOR tabanlı imzalama zarfı.

### Sign1 (tek imzalayıcı) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Eş (peer) üzerinde doğrulama.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (tek alıcı MAC) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Kablo yerleşimi {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Korumalı başlıklar ({1: alg, [4: kid]}) `cbor.encode_canonical` ile
serileştirilir; böylece doğrulayıcı ve imzalayıcı, CBOR eşlem-anahtarı ekleme
sırasından bağımsız olarak bayt düzeyinde özdeş girdiler görür.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Üretme + doğrulama {#generate-verify}

```verum
// 32 baytlık paylaşılan gizli anahtar.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Klasik 30 sn adım, 6 haneli kod, SHA-256 (SHA-1 yerine önerilir).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// ±1 adımlık saat kayması toleransıyla doğrulama.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Doğrulama `constant_time_eq` kullanır — yanlış kod zamanlaması doğru kod
zamanlamasından ayırt edilemez.

### Kayıt QR'ı {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password bu URI'yi QR kod
taramasıyla doğrudan tüketir.

### Rakam tekdüzeliği {#digit-uniformity}

`generate_numeric(digits)`, modulo yanlılığını ortadan kaldırmak için 32 bitlik
tekdüze bir çekim üzerinde reddetme örneklemesi (rejection sampling) kullanır —
10'un kuvveti olmayan alfabeler için bile her konumdaki her rakam eşit
olasılıklıdır.

## `password_hash` — PHC modüler biçimi {#passwordhash-phc-modular-format}

`PasswordHasher` protokolü `hash` ve `verify` işlevlerini sunar. Uygulamayı
açıkça seçin. Bir PHC dizesi algoritma tanımlayıcısını, parametreleri, tuzu ve
etiketi depolar.

### Argon2id desteği {#argon2id-support}

**Verum Argon2id özetleri üretemez veya doğrulayamaz.** Kütüphane
`Argon2idHasher` türünü sunar ve yapılandırmasını doğrular. Türetme işlevi,
geçerli girdiler için `PasswordHashError.UnsupportedBackend` döndürür. Bu
nedenle bir özetleyici oluşturmak veya bir profili doğrulamak, türetme
algoritmasının kullanılabilirliği hakkında hiçbir şey söylemez. Hatayı
kullanılamayan bir işlem olarak değerlendirin. Bir parola uyuşmazlığı
`Result.Ok(false)` döndürür.

`Argon2idHasher.from_profile` aşağıdaki parametreleri doğrular.

| Profil | Bellek (KiB) | Yinelemeler | Paralellik |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Bir `Custom` profili `memory_kib`, `iterations` ve `parallelism` alır.
Doğrulayıcı 12,288 ile 4,194,304 KiB arasında bellek, 2 ile 2,147,483,647
arasında yineleme ve 1 ile 64 arasında şerit (lane) kabul eder. Bellek ayrıca
şerit başına en az sekiz KiB olmalıdır. Aralık dışı değerler
`PasswordHashError.WeakParameters` üretir. Bozuk biçimli bir PHC dizesi,
türetme çalışmadan önce ayrıştırma sırasında başarısız olabilir.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Sınır | Alt/üst eşik | Sınır dışı eylem |
| ----- | ----- | ------------ |
| Yinelemeler | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Tuz baytları | 8 | `WeakParameters` |
| Çıktı baytları | 16 | `WeakParameters` |
| Yineleme tavanı | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

`Pbkdf2Sha256Hasher` seçildiğinde açıkça PBKDF2 uygulaması kullanılır. Bir
Argon2id işlemi hata durumunda asla algoritma değiştirmez.

Alt sınırın altındaki her yapılandırma özetleme zamanında reddedilir — sessiz
geri dönüş (fallback) yoktur. PHC dizesi her parametreyi taşır; bu nedenle
doğrulama, özetleyicinin neyle yapılandırıldığına dair yan kanal bilgisine
ihtiyaç duymaz.

## `token` — oturum / CSRF / OTP belirteçleri {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP varsayılanı — URL güvenli base64, 256 bit entropi.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Onaltılık biçim günlüklerde daha okunaklıdır.
let api_key = token.generate_hex(16);

// Baştaki bayt eşleşmelerinden bağımsız sürede doğrulama denetimi.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Tüm kurucular `fill_secure` (CSPRNG) üzerinden geçer; zayıf-PRNG geri dönüşü
yoktur. `MIN_TOKEN_BYTES = 16`, kazara yapılan kısa belirteç isteklerini
128 bit entropiye sabitleyerek (clamp) yükseltir.

## `hpke` — Hibrit Genel Anahtar Şifrelemesi (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Tek paketlik uygulama — her dağıtımın desteklediği yaygın HPKE profili:

| Rol | Kimlik | Değer |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mod | 0 | Base |

ECH (Encrypted ClientHello, TLS 1.3), MLS mesajlaşması, Privacy Pass, Oblivious
DoH tarafından kullanılır.

### Gönderen {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Alıcı {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Sıra numaraları monotonik olarak artar; başa sarma (wrap-around) RFC 9180 §5.2
gereğince ölümcül (fatal) hatadır. AEAD açma hatasında düz metin asla açığa
çıkarılmaz.

## `merkle` — İkili Merkle ağacı (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Her yaprak kendi özgün baytlarına ve konumuna bağlanır (commit). Bir
doğrulayıcı, bir içerme (inclusion) kanıtını denetlemek için kimliği doğrulanmış
kökü ve ağaç boyutunu kullanır.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Bir kanıtı iletmek için `proof.into_siblings()` çağrısı yapın. Sonuç, yapraktan
köke doğru sırayla 32 baytlık SHA-256 kardeş özetlerini içerir. Kanıtı
`InclusionProof.from_siblings(siblings)` ile yeniden oluşturun ve kimliği
doğrulanmış kök, ağaç boyutu, yaprak dizini ve özgün yaprak baytlarına karşı
doğrulayın. Fazladan veya eksik bir kardeş, doğrulamanın başarısız olmasına
neden olur.

Yalnızca eklemeli bir günlük (append-only log) için
`core.security.transparency_log.consistency_proof`, geçmiş bir başlık dâhil
olmak üzere iki ön ek boyutu arasında bir yol üretir. `verify_consistency` bu
yolu sağlanan her iki ağaç başlığına karşı denetler. Bozuk biçimli özet
uzunluklarını, boş olmayan ön ekler için değişmiş kökleri ve fazladan kardeşleri
reddeder. Güvenmeden önce her başlığın imzasını beklenen operatör anahtarına
karşı doğrulayın. [RFC 9162, Merkle tutarlılık kanıtları](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Alan ayrımlı özetleme {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 / 0x01 ön ek baytları, yapraklar ve iç düğümler arasında ikinci ön görüntü
(second-preimage) çakışmalarını önler (Halevi-Krawczyk 1997).

Rekor v1 girdileri için `core.security.sigstore.entry_id.RekorEntryId.parse`,
isteğe bağlı 16 karakterlik onaltılık ağaç kimliği ön ekiyle 64 karakterlik
onaltılık bir yaprak özetini kabul eder. `decode_body` yöntemi, yaprak özeti
eşleştiğinde kodu çözülmüş baytları döndürür. İçermeyi doğrulamak için denetim
yolunu kimliği doğrulanmış bir kontrol noktasına (checkpoint) karşı doğrulayın.

### Tek yaprak işleme {#odd-leaf-handling}

Bir düzeyde tek sayıda girdi bulunduğunda, son girdi değiştirilmeden bir
sonraki düzeye yükseltilir — RFC 6962 ile eşleşir ve iki farklı ağacın aynı
köke özetlenebildiği Bitcoin ailesi CVE-2012-2459 yineleme çakışmasını önler.

## Sigstore yanıtları {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response`, bir Fulcio v2
yanıtı içeren bir bayt dilimi alır. Gömülü veya ayrılmış bir SCT varyantını
kabul eder ve her PEM sertifikasını sağlanan sırayla DER olarak döndürür.
Ayrılmış varyant ayrıca `scts_raw` içinde kodu çözülmüş
`signedCertificateTimestamp` baytlarını döndürür. Gömülü zaman damgaları
sertifikada kalır. Ayrıştırıcı 256 KiB sınırını, UTF-8'i, yinelenen JSON
anahtarlarını ve her dizi öğesindeki PEM bloklarının etiketini ve sayısını
denetler. Bir `P256PublicKey`, `into_bytes()` aracılığıyla SEC 1 kodlamasını
sağlar. Fulcio genel anahtar ve sahiplik kanıtı (proof-of-possession)
yardımcıları, çağıranların bir P-256 anahtar işlemi hatasını yayabilmesi için
bir `Result` döndürür.

`core.security.sigstore.rekor.parse_log_entry_response`, tek bir Rekor v1
girdisi içeren bir bayt listesi alır. UUID'yi tam olarak kodu çözülmüş gövdeye
karşı denetler ve özgün Base64 gövdesini ve imzalı girdi zaman damgasını (SET)
korur. hashedrekord 0.0.1, intoto 0.0.2 ve dsse 0.0.1 biçimlerini çözer. Diğer
türler ve sürümler özgün JSON'larını `EntryBody.Raw` içinde taşır. Ayrıştırılan
özet (digest), `algorithm()` ve `hex()` aracılığıyla algoritmasını ve onaltılık
dizesini sağlar. `EntryBody`, `PartialEq` uygular. `Raw` varyantı korunan JSON'u
yapısal olarak karşılaştırır.

`core.security.sigstore.rekor.verify_inclusion_proof`, kanıtın parça-yerel
(shard-local) dizininde üyeliği denetler. Girdi ayrıca imzalı sanal günlük
dizinini de taşır. Sonucu imzalı günlük kanıtı olarak kullanmak için kontrol
noktasının ve SET'in kimliğini doğrulayın.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`,
kimliği doğrulanmış parça (shard) üst verilerinden bir Rekor kontrol noktası
oluşturur. Parçalanmamış bir günlük sıfırdan başlar. 1000'den başlayan bir
parçada konum 2'deki bir kanıt, dizin 1002'deki imzalı bir girdiye eşlik
etmelidir. Doğrulayıcı aynı günlüğü, ağaç boyutunu ve kökü gerektirir, imzalı
girdi zaman damgasını doğrular ve Merkle yolunu yeniden hesaplar. Geçersiz
özetler ve temsil edilemeyen dizin aralıkları `None` döndürür.

`IdentityMatcher.matches(subject)`, tam bir özneyi, bir glob'u veya bir etki
alanını (domain) sınar. Bir glob içindeki `?`, bir Unicode skalerini eşleştirir.
Bir etki alanı, bir HTTP veya HTTPS özne URI'sinin ana bilgisayarını (host) veya
bir e-posta öznesinin etki alanını eşleştirir. URL kullanıcı bilgileri, yollar,
sorgular ve parçalar ana bilgisayarı sağlamaz. Fulcio'nun güncel OIDC veren
kuruluş (issuer) uzantısı tek bir DER UTF8String kodlar. Bir sertifika eski
veren kuruluş uzantısını da taşıdığında, metinleri uyuşmalıdır.

Doğrulayıcı girdilerini `ExpectedIdentity.new(issuer, matcher)` ve
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`
ile oluşturun. Bir `RekorClientConfig.new(base_url, public_key, log_id_hex)`,
çağıranın güvenilir üst verilerinden P-256 anahtarını ve günlük tanımlayıcısını
alır ve 32 baytlık tanımlayıcı kodlamasını denetler. Günlük kimliği ve SET tam
olarak kaydedilen baytları kullanır.

Ayrıştırılmış bir `X509Certificate`, özgün baytları değişmez dilimler üzerinden
sunar. `der_bytes()` tüm sertifikayı, `tbs_der_bytes()` veren kuruluşun
imzaladığı tam DER kodlu TBSCertificate'i ve `signature_bytes()` BIT STRING'in
kullanılmayan bit sayısından sonraki imza sekizlilerini döndürür. Her dilim
kendi sertifikasını ödünç alır. Doğrulayıcılar, sertifikayı yeniden kodlamadan
özgün baytları karşılaştırabilir veya özetleyebilir.

`validate_chain`, önce uç varlık (end-entity) sertifikasını, ardından varsa ara
sertifikaları ve isteğe bağlı olarak güven çapasını (trust anchor) alır. Boş bir
yol veya yalnızca güvenilir çapayı içeren bir yol `ChainError.EmptyChain`
döndürür. `TrustStore.contains`, kodlanmış konu adını ve genel anahtarı
karşılaştırır. Bilinmeyen bir veren kuruluş, geçerlilik penceresinden önceki bir
yaprak ve süresi dolmuş bir yaprak farklı hatalar üretir.

DNS ad kısıtlamaları, sertifikadaki izin verilen ve hariç tutulan
`GeneralSubtrees` alanlarını kullanır. Eşleştirme ASCII büyük/küçük harfe
duyarsızdır ve etiket sınırlarına uyar. Hariç tutulan bir alt ağaç, alt
öğelerini de hariç tutar. Ed25519 sertifika imzaları, herhangi bir harici
kütüphane veya ayrı konak içseli (intrinsic) gerektirmeden, doğrudan
`core.security.ecc.ed25519` içindeki saf-Verum RFC 8032 uygulaması (katı
kanonik kodlama ve küçük sıra denetimleriyle ref10 tarzı GF(2^255 − 19)
aritmetiği) aracılığıyla doğrulanır.

## İleri okuma {#further-reading}

- [`hash`](/tr/docs/stdlib/hash) — alttaki SHA / CRC / kripto olmayan parmak izi temelleri.
- [`ecc`](/tr/docs/stdlib/security/ecc) — bu temellerin üzerine kurulduğu Ed25519 / X25519 / P-256 eğrileri.
- [encoding/cbor](/tr/docs/stdlib/encoding) + [encoding/jcs](/tr/docs/stdlib/encoding)
  — COSE + JCS imzalı JSON'un üzerinde çalıştığı serileştirme katmanları.
