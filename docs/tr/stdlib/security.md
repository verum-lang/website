---
sidebar_position: 2
title: security
description: "Güvenlik stdlib'i — kriptografik temeller, çalışma zamanı sınıflandırma etiketleri, iş yükü kimliği, gizli bilgiler ve bölgeler."
status: partial
status_detail: "Kriptografik ilkeller (Argon2id dahil KDF, şifreleyiciler, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (türler, COSE anahtarları, kimlik doğrulayıcı verisi, tasdik, kayıt ve uçtan uca Ed25519 kimlik doğrulaması), güvenlik etiketleri, yetkinlikler, gizli bilgiler, bölgeler, SPIFFE, X.509, TUF, Sigstore ve sabit zamanlı/sıfırlama (zeroize) yardımcıları core-tests/security/* genelinde kısmi yorumlayıcı kapsamına sahiptir; canlı harici KMS/OIDC uç noktaları ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/tr/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security`; kriptografik yapıları, kimlik bilgilerini, PKI'ı,
tedarik zinciri doğrulamasını, iş yükü kimliğini, gizli bilgi depolarını,
çalışma zamanı sınıflandırma etiketlerini ve bölge tabanlı yalıtımı kapsar:

- **Kriptografik yapılar** — KDF'ler (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), simetrik
  şifreleyiciler (`cipher`: AES, ChaCha20), AEAD'ler (`aead`: AES-GCM,
  ChaCha20-Poly1305), eliptik eğri kriptografisi (`ecc`: Ed25519,
  X25519, P-256, ECVRF, BLS12-381 eşleşmesi), RSA imzaları ve şifrelemesi
  (`sig`, `encrypt`), kuantum sonrası kriptografi (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) ve sıfır bilgi kanıt sistemleri
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Üst düzey kimlik doğrulama ve kimlik bilgisi temelleri** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), PHC modüler biçimli parola
  özetleme (`password_hash`), oturum/CSRF/OTP belirteçleri (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) ve AWS
  kimlik bilgileri (`aws_credentials`).
- **Bütünlük, PKI ve köken bilgisi (provenance)** — Merkle ağaçları (`merkle`, RFC 6962),
  şeffaflık günlükleri (`transparency_log`), SLSA/DSSE/in-toto köken bilgisi (`provenance`), TUF (`tuf`),
  Sigstore (`sigstore`) ve X.509 (`x509`) + RFC 6125 sunucu kimliği doğrulaması.
- **Çalışma zamanı sınıflandırma etiketleri** (`labels`) ve açık akış karşılaştırmaları.
- **İş yükü kimliği** (`spiffe` — SPIFFE / SPIRE).
- **Gizli bilgi depoları** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Bölge tabanlı yalıtım** (`regions`) ve çalışma zamanı yetki geçidi
  (`permission`).

## Hızlı başlangıç {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Güvenlik alt modülü seçimi {#choosing-a-security-submodule}

| Amaç | Alt modül | Kılavuz |
|---|---|---|
| Anahtar türetme veya parola özetleme | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](/tr/docs/stdlib/security/kdf) |
| Kimlik doğrulamalı şifreleme (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](/tr/docs/stdlib/security/aead) |
| Sayısal imzalar ve anahtar değişimi | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](/tr/docs/stdlib/security/ecc) / [`pq`](/tr/docs/stdlib/security/pq) |
| Web / API belirteçleri ve kimlik doğrulama | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](/tr/docs/stdlib/security/auth-primitives) |
| Bulut gizli bilgileri ve iş yükü kimliği | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](/tr/docs/stdlib/security/secrets) / [`spiffe`](/tr/docs/stdlib/security/spiffe) |
| PKI, Merkle günlükleri, tedarik zinciri | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Aşağıda ele alınmıştır |
| Çalışma zamanı etiketleri, bölgeler, izinler | `core.security.{labels, regions, permission}` | [`labels`](/tr/docs/stdlib/security/labels) / [`regions`](/tr/docs/stdlib/security/regions) / [`capabilities`](/tr/docs/stdlib/security/capabilities) |
| Sabit zamanlı karşılaştırma ve sıfırlama | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](/tr/docs/stdlib/subtle) |

:::info{title="Özetler, MAC'ler, rastgelelik ve sabit zamanlı temeller Halka 1.5'te (Ring 1.5) yaşar"}
Bayt düzeyindeki özet (digest), MAC, entropi ve sabit zamanlılık/sıfırlama
temelleri `core.security` altında **yaşamaz**. Alt katmanların (`core.collections`,
`core.encoding`, `core.storage`) güvenlik yığınına bağımlı olmadan bunları
kullanabilmesi için altındaki Halka 1.5'te (Ring 1.5) yaşarlar:

- [`core.hash`](/tr/docs/stdlib/hash) — sağlama toplamları, hızlı kripto olmayan özetler, SHA-2 / SHA-3 / BLAKE3, eski SHA-1
- [`core.mac`](/tr/docs/stdlib/mac) — HMAC-SHA-2 ve Poly1305
- [`core.random`](/tr/docs/stdlib/random) — güvenli CSPRNG (`core.random.secure`) ve deterministik PRNG (`core.random.deterministic`)
- [`core.subtle`](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma ve uçucu (volatile) bellek sıfırlama

`core.security`, kolaylık sağlaması açısından seçilmiş yüksek frekanslı türleri
(`Sha256`, `Blake3`, `HmacSha256`, `constant_time_eq`) yeniden dışa aktarır, ancak
bunların kanonik yuvaları yukarıdaki Halka 1.5 modülleridir.
:::

Tam harita ve mimari bağlam için
**[güvenlik genel bakışı](/tr/docs/stdlib/security/overview)** ile başlayın.

## Sertifika kimliği, yollar ve iptal {#certificate-identity-paths-and-revocation}

`parse_certificate`, sertifikanın baytlarını, imzalanmış TBSCertificate
bölümünü ve imzayı saklar. Bir `X509Certificate`'i klonlamak, değişmez ayrıştırma
sonucunu paylaşır. `verify_server_identity`, DNS adlarını DNS konu alternatif
adlarıyla (SAN) ve IP sabit değerlerini IP girdileriyle eşleştirir. Bir IP adresi
içeren bir DNS girdisi bir IP başvurusunu karşılayamaz.

`build_paths`, sağlanan güven deposundaki bir çapada (anchor) sonlanan aday
zincirler döndürür. Çağıranlar seçilen zinciri doğrulamalıdır.
`build_ocsp_request`, yaprak seri numarasını ve veren kuruluşun kodlanmış konu
adı ile genel anahtar bit dizisinin özetlerini kodlar. OCSP ve CRL yanıt
ayrıştırıcıları şu anda hata döndürmektedir. Bu nedenle sert-hata (hard-fail) iptal
denetimi, getirilen bir yanıttan geçerli bir durum tesis edemez. Bozulmuş
(poisoned) bir CRL önbellek kilidi `CrlOperationError.CachePoisoned` döndürür.

WebAuthn packed ve FIDO U2F onaylamaları (attestations), biçim tarafından
belirtildiği şekilde kimlik bilgisini veya yaprak onaylama sertifikasını
kullanarak imzayı doğrular. Çağıran, yapılandırılmış güven köklerine karşı bir
onaylama sertifika zincirini denetler. Apple onaylaması, sertifika tek seferlik
sayısı (nonce) ve kimlik bilgisi-anahtar bağlaması desteklenmediği için
`WebAuthnError.InvalidAttestation` döndürür.

`core.security.x509.SpkiRsaPublicKey`, SubjectPublicKeyInfo'dan kodu çözülen
RSA bileşenlerini temsil eder. İmza doğrulayıcı, ayrı `core.security.sig.rsa.RsaPublicKey`
türünü alır.

## X.509 nesne tanımlayıcıları {#x-509-object-identifiers}

`core.security.x509.oid.Oid`, `UInt32` yay (arc) değerlerinden oluşan sıralı bir
dizi depolar. `Oid.from` sağlanan dilimi kopyalar. `Clone`, `PartialEq`, `Eq`,
`Hash`, `Display` ve `Debug` uygular; eşitlik tam diziyi karşılaştırır ve `Hash`,
dizi uzunluğu ve her yay dâhil olmak üzere kanonik `List` özetini kullanır. Eşit
yaylara sahip ayrı olarak ayrılmış tanımlayıcılar eşit olarak karşılaştırılır ve
bir özetleyiciye (hasher) aynı değerleri besler. Jenerik işlevler bu protokolleri
zorunlu kılabilir.

## Köken bilgisi değer eşitliği {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` ve
`SlsaProvenance`, `PartialEq` uygular. Ek açıklamalar (annotations) ve derleme
parametreleri için JSON değer eşitliği kullanırlar.

## TUF rol imzaları {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures`, zarfın `signed` üyesinin
kanonik baytlarını bir `RoleDef` ve güvenilir bir anahtar eşlemine karşı denetler.
Her yetkili anahtar tanımlayıcısı, başarılı bir doğrulamadan sonra bir kez
sayılır. Yinelenen imzalar ve rol dışındaki anahtarlar sayımı artırmaz.
`RoleDef.new(keyids, threshold)`, birden düşük bir eşik için `Maybe.None`
döndürür. Bir rol yetersiz kaldığında, `InsufficientSignatures` doğrulanan sayıyı
ve gerekli eşiği bildirir.

Verum TUF profili RFC 8785 JSON Kanonikleştirme Şemasını (JCS) kullanır.
`verify_one_signature` dört saf-Verum imza şemasını destekler:

- `ed25519` — `core.security.ecc.ed25519.Ed25519` aracılığıyla 32 baytlık genel
  anahtar (onaltılık veya PEM `PUBLIC KEY` SubjectPublicKeyInfo) ve 64 baytlık
  onaltılık imza.
- `ecdsa-sha2-nistp256` — `core.security.ecc.p256.P256` aracılığıyla P-256 genel
  anahtar (onaltılık veya PEM `PUBLIC KEY` SubjectPublicKeyInfo) ve onaltılık DER
  imza.
- `rsassa-pkcs1v15-sha256` ve `rsassa-pss-sha256` — En az 2048 bitlik bir modüle
  sahip RSA PEM `PUBLIC KEY` (SubjectPublicKeyInfo) ve onaltılık imza (PSS,
  MGF1 için SHA-256 ve 32 baytlık bir tuz kullanır).

Tanınmayan şema adları `UnsupportedScheme`, uyumsuz anahtar türü / şema çiftleri
ise `MalformedKey` döndürür.

Alt düzey `core.security.sig.rsa` işlevleri; SHA-256, SHA-384 veya SHA-512 ile
PKCS#1 v1.5 ve PSS'yi doğrular. `verify_pkcs1_v15` ve `verify_pss` mesaj baytları
alır. Bunların `_prehashed` karşılıkları, seçilen özetin tam uzunluğunda bir
özet (digest) alır. Her iki PSS işlevi de açık bir tuz uzunluğu alır.
[Rol doğrulama](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
ve [RSA doğrulama](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Yerel TUF depoları {#local-tuf-repositories}

`TufKey`; anahtar türünü, şemasını ve JSON anahtar malzemesini `PartialEq`
üzerinden karşılaştırır.

`core.security.tuf.repository.LocalRepository`, üst verileri ve hedefleri
`core.io.file.read_async` aracılığıyla okur. Kök sürüm 2 için bir istek, her iki
anlık görüntü (snapshot) modunda da `metadata/2.root.json` dosyasını okur. Zaman
damgası her zaman `metadata/timestamp.json` kullanır. Tutarlı anlık görüntü
(consistent-snapshot) modunda, istenen bir sürüm ayrıca snapshot, targets ve
devredilen (delegated) üst verilerin adlarının önüne eklenir.
`compose_metadata_url`, HTTP depoları için aynı adlandırma kurallarını izler. Her
iki aktarım da istenen rol veya hedef için boyut sınırını uygular.

Bir işletim sistemi `NotFound` hatası, üst veri için `RepoError.NotFound` veya
bir hedef için `RepoError.TargetNotFound` hâline gelir. Diğer dosya hataları
`RepoError.IoFailure` olarak kalır; izin ve yol çözümleme hataları eksik içerik
olarak bildirilmez. Yöntemler bir dosya sistemi bağlamı gerektirmez.

İçeriği sabitlenmiş bir `root.json` zarfını `parse_root_public` işlevine geçirin,
ardından elde edilen kökü `trusted_state_new` işlevine aktarın.
`rotate_root(&mut state, bytes)`, imzalı yükü önceki kökün rolü ve önerilen
kökün rolü altında doğruladıktan sonra tam olarak bir sonraki kök sürümünü
kabul eder. Başarısızlık durumunda, `state.root_version()` önceki sürümü
döndürmeye devam eder.

`update(&mut state, &repository).await`; zaman damgasını, anlık görüntüyü ve
üst düzey hedef üst verilerini doğrular.
`download_target(&state, &repository, &path)` gerektiğinde eşleşen yetki
devirlerini (delegations) getirir. Her üst öğe (parent), alt öğesi (child) için
yetkili anahtarları, imza eşiğini ve yol kısıtlamalarını sağlar. Bir yol,
imzalı bir glob veya UTF-8 baytlarının bir SHA-256 ön eki ile eşleşebilir.
İstemci, baytlarını döndürmeden önce indirilen hedefin uzunluğunu ve beyan
edilen özetlerini denetler.

Çevrimdışı arama için `cache_delegated_targets`, imzalı bir devredilmiş zarfı
güvenilir anlık görüntüye ve adlandırılmış üst öğesine karşı doğrular.
`lookup_target` durumda hâlihazırda bulunan doğrulanmış üst verileri kullanır.
Depo uygulamaları, eksik bir üst veri revizyonu için
`RepoError.NotFound { role, version }` döndürebilir.

Tutarlı bir anlık görüntü için hem `LocalRepository.fetch_target` hem de
`compose_target_url`, sağlanan özeti hedefin temel adının (basename) önüne ekler.
Örneğin, mantıksal `bin/café` yolu `bin/<hash>.café` olur. Tutarlı anlık
görüntüler devre dışıyken veya sağlanan bir özet olmadığında yol `bin/café`
olarak kalır.

`repo_cache_insert`, bir bayt listesini ve eklenme zamanını depolar.
`repo_cache_lookup`, son kullanma saniyesi de dâhil olmak üzere girdi TTL süresi
içindeyken bağımsız bir kopya döndürür. Süre dolduktan sonra, ekleme zaman
damgasından önce veya bozulmuş bir kilitten yapılan bir okuma `Maybe.None`
döndürür. Bozulmuş bir önbelleği kurtaran ilk yazıcı, içeriğini yeni girdiyle
değiştirir.

Kaynaklar: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (depolar, URL oluşturma ve `RepoCache`) ve [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` ve `lookup_target`; `parse_root_public`, `rotate_root` ve `cache_delegated_targets` öğelerini doğrudan `core.security.tuf.client` içinden `mount` edin).

## Kimlik bilgileri, OIDC ve şeffaflık günlükleri {#credentials-oidc-transparency-log}

Üç üst katman güvenlik modülü; `core.storage`, `core.cog` ve `core.security`
genelinde kimlik bilgilerini, birleşik (federated) kimlik doğrulamasını ve
yalnızca ekleme yapılabilen denetlenebilirliği paylaşır:

| Modül | Görev | Temel genel yüzey |
|---|---|---|
| `core.security.aws_credentials` | `core.security.secrets.aws` ve `core.storage.s3.signing` tarafından paylaşılan AWS IAM / STS kimlik bilgisi materyali için tek yetkili kaynak (Halka 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` her zaman `AwsCredentials([redacted])` çıktısı üretir |
| `core.security.oidc` | OpenID Connect keşfi (`/.well-known/openid-configuration`), TTL önbellekli JWKS getirme ve RFC 8725 JWT doğrulaması (Halka 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Ed25519 `SignedTreeHead` taahhütleri ve tutarlılık kanıtları ile RFC 6962 / RFC 9162 döşeme adresli (tile-addressed) yalnızca eklenebilir şeffaflık günlüğü (Halka 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Rekor v2, Fulcio CSR sertifikaları, DSSE paketleri (bundles) ve OIDC kimlik bağlamaları genelinde anahtarsız kod imzalama ve doğrulama | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | COSE_Key (Ed25519, EC2, RSA) ve onaylama (attestation) denetimleri ile sunucu tarafı WebAuthn Level 3 / FIDO2 CTAP2 güvenen taraf (relying-party) kayıt ve kimlik doğrulama seremonileri | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Secrets Manager ve S3 SigV4 tarafından paylaşılan gizlenmiş AWS kimlik bilgisi kapsayıcısı.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Güvenilir yayımlama için OIDC doğrulayıcı seçenekleri (tam issuer + audience eşleşmesi;
    // OidcAudience, Single(Text) ve OneOf(Set<Text>) seçeneklerini sunar).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID değer eşitliği ve özetleme.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Hızlı bağlantılar {#quick-links}

### Temel yapılar (Halka 1.5 — `core.security` dışında) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/tr/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128-bit), eski SHA-1
- [`core.mac`](/tr/docs/stdlib/mac) — HMAC-SHA-2 ailesi + Poly1305
- [`core.random`](/tr/docs/stdlib/random) — İşletim sistemi CSPRNG (`core.random.secure`) +
  deterministik PRNG'ler (`core.random.deterministic`)
- [`core.subtle`](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma
  (`constant_time`) + uçucu bellek sıfırlama (`zeroize`)

### `core.security` içindeki kriptografik yapılar {#cryptographic-constructions-in-core-security}

- [`kdf`](/tr/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) ve `argon2` (OWASP 2024 profilleri ve PHC biçimlendirmesi ile RFC 9106 Argon2id)
- [`cipher`](/tr/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/tr/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/tr/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), BLS12-381 eşleşmesi + eşik imzalar
- [`pq`](/tr/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ kuantum sonrası
- [`zk`](/tr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (PQ güvenli)
- `hpke` — RFC 9180 Hibrit Genel Anahtar Şifrelemesi (Temel Mod / Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — ECH, MLS, Privacy Pass
  arkasındaki temel
- `sig` / `encrypt` — Eski birlikte çalışabilirlik için RSA PKCS#1 v1.5 / PSS
  imza doğrulama ve RSA-OAEP şifreleme

### Belirteç / kimlik bilgisi temelleri {#token-credential-primitives}

- `jwt` — HS256/384/512 ve EdDSA ile JSON Web Tokens (RFC 7519 + 7515);
  `alg:none` reddedilir, algoritma karışıklığı tiplenmiş `JwtKey` ile
  engellenir, sabit zamanlı imza karşılaştırması yapılır
- `cose` — CBOR Nesne İmzalama ve Şifreleme (RFC 9052); Sign1 (EdDSA) + Mac0
  (HS256/384/512) — WebAuthn geçiş anahtarları (passkeys), CWT ve mDoc
  arkasındaki biçim
- `webauthn` — FIDO2 / WebAuthn Düzey 2 güvenen taraf (relying-party) doğrulaması
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`); COSE anahtar çözme, CBOR tasdik
  ayrıştırma, `rpIdHash`/UP/UV/signCount zorlaması ve Ed25519/ECDSA/RSA
  iddia (assertion) doğrulaması
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); reddetme örneklemeli (rejection-sampled)
  tekdüze, ±pencere kayma önleyici doğrulama, otpauth:// sağlama URI'si
- `password_hash` — PBKDF2-HMAC-SHA256 arka ucuyla PHC modüler biçimi; 100 bin
  yineleme alt sınırı, sabit zamanlı doğrulama
- `token` — 128 bitlik entropi alt sınırıyla CSPRNG destekli oturum/CSRF/OTP
  belirteçleri (URL güvenli base64, onaltılık, sayısal)
- `merkle` — RFC 6962 CT tarzı Merkle ağacı; tek yaprak yükseltmeli içerme
  kanıtları (CVE-2012-2459 güvenli)

`password_hash`, `otp` ve `token`; taze tuzları, gizli anahtarları ve rastgele
baytları işletim sistemi CSPRNG'si tarafından desteklenen `core.random.secure`
(`fill_secure` / `fill_secure_array`) aracılığıyla alır.

### Kimlik, gizli bilgiler, ilke {#identity-secrets-policy}

- [`spiffe`](/tr/docs/stdlib/security/spiffe) — iş yükü kimliği
- [`secrets`](/tr/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/tr/docs/stdlib/security/labels) — çalışma zamanı etiketleri ve akış karşılaştırmaları
- [`regions`](/tr/docs/stdlib/security/regions) — bölge tabanlı yalıtım
- [`capabilities`](/tr/docs/stdlib/security/capabilities) — yetki kısıtlamaları ve ek açıklama sınırlamaları

## Nereden başlamalı {#where-to-start}

- **Kriptoda yeni misiniz?** Mimari bağlam ve tehdit modeli için önce
  [genel bakış](/tr/docs/stdlib/security/overview) sayfasını okuyun, ardından
  ihtiyaç duyduğunuz temeldeki hızlı başlangıcı izleyin.
- **TLS / QUIC mi oluşturuyorsunuz?**
  [`aead`](/tr/docs/stdlib/security/aead),
  [`kdf`](/tr/docs/stdlib/security/kdf),
  [`ecc`](/tr/docs/stdlib/security/ecc) ve
  [`pq`](/tr/docs/stdlib/security/pq) kullanacaksınız. Çoğu TLS işi, bunları
  alt düzey temelleri olarak tüketen [`core.net.tls`](/tr/docs/stdlib/net)
  içinde gerçekleşir.
- **PII / düzenlemeye tabi veriler mi işliyorsunuz?**
  [`labels`](/tr/docs/stdlib/security/labels) çalışma zamanı etiketlerini ve
  sınırlarını açıklar. Uygulamanız günlüklerde, yanıtlarda ve diğer çıktı
  sınırlarında kendi ilkesini zorunlu kılmalıdır.
- **Kubernetes üzerinde mi çalışıyorsunuz?**
  [`spiffe`](/tr/docs/stdlib/security/spiffe) size SPIRE üzerinden iş yükü
  kimliği sağlar; [`secrets`](/tr/docs/stdlib/security/secrets) size Vault /
  bulut gizli bilgilerini sunar.

## İlgili kılavuzlar {#related-guides}

- [Güvenlik uygulayıcısı kılavuzu](/tr/docs/guides/security) — Verum'un
  tasarım gereği neleri önlediği ve nelerin programcı disiplini gerektirdiği.
