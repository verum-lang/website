---
sidebar_position: 1
title: "security — genel bakış"
description: "Verum'un güvenlik ilkelleri — kriptografi, PKI, tedarik zinciri doğrulaması, çalışma zamanı sınıflandırma etiketleri, bölgeler, izin kapıları, iş yükü kimliği ve sırlar."
status: partial
status_detail: "Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (alan güvenliği) ve Ring 5.5 (entegrasyon istemcileri) katmanlarını kapsar. Yorumlayıcı uyumluluk paketleri aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, kimlik doğrulama ilkelleri (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, x509 alt modülleri (ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store dahil), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa ve encrypt.rsa_oaep genelinde geçer; kdf.argon2 (hızlı paketler), sigstore.rekor, util.zeroize ve webauthn.types için ölçülmüş kısmi kapsama sahiptir; x509 validity_test, zk.stark.verifier ve yerel AOT eşliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/tr/docs/stdlib/security/overview"
---

# `core.security` — genel bakış {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Birleşik saf Verum güvenlik kütüphanesi**

`core.security` alt ağacı Verum'un birleştirilmiş güvenlik katmanıdır.
Paralel kripto yığınları veya C FFI ara katmanları yoktur: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF ve uygulama düzeyindeki belirteçlerin tümü
aynı saf Verum uygulamaları üzerine kuruludur.

Güven ilkesi bağımlılığı olmayan bayt düzeyindeki ilkeller bu alt ağacın
altında Ring 1.5'te (`core.hash`, `core.mac`, `core.random`, `core.subtle`)
yer alırken, `core.security` içindeki saf kriptografik algoritmalar (`cipher`,
`aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) da `core.net` ve `core.cog`
modüllerinin yukarı yönlü bağımlılık olmadan tüketebilmesi için Ring 1.5'te
konumlanır. Ağ bağlantılı istemciler (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) `core.net` üzerinde Ring 5.5'te yer alır.

## Tasarım ilkeleri {#design-principles}

### 1. Tek yatay katman, sıfır tekrar {#1-single-horizontal-layer-zero-duplication}

Kripto ilkelleri tek bir yerde yaşar ve protokoller ile kullanıcı kodu
arasında paylaşılır. QUIC bir paketi mühürlediğinde, TLS 1.3 ve uygulama
belirteci şifrelemesi tarafından kullanılan aynı
`core.security.aead.chacha20_poly1305` modülünü çağırır.

### 2. Sabit boyutlu anahtarlar ve tek kullanımlık sayılar (nonce) {#2-fixed-size-keys-and-nonces}

Anahtar ve nonce türleri sabit boyutlu bayt dizileridir: `AesKey128`
`[Byte; 16]`, `AesKey256` `[Byte; 32]`, `ChaChaKey` `[Byte; 32]` ve
AEAD nonce'ları `[Byte; 12]` türündedir. Yanlış boyutlandırılmış anahtarlar
veya nonce'lar çalışma zamanında sessizce kırpmak ya da paniklemek yerine
tür denetiminde başarısız olur.

### 3. Tasarım gereği sabit zamanlı {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Bu katmandaki ilkeller saf Verum ile gerçekleştirilmiştir ve gizli veriye bağlı
zamanlama sızıntılarından kaçınmak için kaynak düzeyinde yapılandırılmıştır:

- gizli veriye bağlı denetim akışı dalları yoktur;
- gizli veriyle indekslenen bellek aramaları yoktur (belirtilen AES S-box
  tablo aramaları istisnasıyla — bkz.
  [`cipher`](/tr/docs/stdlib/security/cipher#side-channels));
- sabit yineleme sınırları;
- [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle)
  aracılığıyla zamanlama-güvenli karşılaştırmalar.

Tüm kriptografik algoritmalar, harici C kütüphaneleri veya ayrı donanım
hızlandırma ara katmanları olmadan doğrudan VBC ve yerel LLVM indirmesi
üzerinden derlenir. Otomatik derleyici zorlamalı sabit zamanlı kod üretimi
doğrulaması henüz etkin değildir; bkz. [`core.subtle`](/tr/docs/stdlib/subtle).

### 4. Standartlarla uyumlu {#4-standards-aligned}

Gerçekleştirimler yayımlanmış standartları ve bilinen yanıt test vektörlerini
izler (yorumlayıcı ve AOT katmanları arasındaki algoritma başına yürütme
durumu [Çalışma zamanı durumu](#runtime-status) bölümünde özetlenmiştir):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Certificate / Transparency Logs), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Modül haritası {#module-map}

```text
# core.security altındaki Ring 1.5 bayt ilkelleri:
#   core/hash/    — sağlama toplamı / hızlı / kripto / eski (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305      (stdlib/mac)
#   core/random/  — güvenli CSPRNG ve deterministik PRNG   (stdlib/random)
#   core/subtle/  — sabit zamanlı karşılaştırma, sıfırlama (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 blok şifreleyicisi (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 akış şifreleyicisi (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 imzaları (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 eşleme, toplu ve eşik imzaları (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 ve RSA-PSS doğrulaması (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP açık anahtarlı şifreleme (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — BLS12-381 üzerinde Halo2 + KZG10 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI şeffaf kanıtları (air, prover, verifier, engine)
├── x509/                   — X.509 DER sertifikaları, eklentiler, zincir/yol doğrulaması,
│                             güven deposu, SPKI, SCT, CRL/OCSP istemcileri ve doğrulayıcı (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) ve TOTP (RFC 6238)
├── password_hash.vr        — PHC modüler biçimi (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Kriptografik rastgele belirteçler (URL-güvenli, onaltılık, sayısal)
├── hpke/                   — Hibrit Açık Anahtar Şifreleme (RFC 9180)
├── merkle.vr               — RFC 6962 ikili Merkle ağacı ve içerme kanıtları
├── transparency_log.vr     — Yalnızca eklenen şeffaflık günlüğü, kontrol noktaları, tutarlılık kanıtları (Ring 5.5)
├── provenance.vr           — DSSE zarfları, in-toto ifadeleri, SLSA Build L3 onayları
├── tuf/                    — The Update Framework (istemci, depo, rol doğrulaması; Ring 5.5)
├── sigstore/               — Anahtarsız imzalama doğrulaması (Fulcio, Rekor, kontrol noktaları; Ring 5.5)
├── webauthn/               — FIDO2 / WebAuthn kayıt ve kimlik doğrulama seremonileri
├── oidc.vr                 — OpenID Connect keşfi, JWKS önbelleği, belirteç doğrulaması (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI ayrıştırma (Ring 5)
│   ├── svid.vr             — X.509-SVID ve JWT-SVID türleri (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API istemcisi (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore protokolü (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager istemcisi (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager istemcisi (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 istemcisi (Ring 5.5)
├── aws_credentials.vr      — Paylaşılan AWS IAM / STS kimlik bilgisi materyali (Ring 5)
├── permission.vr           — Çalışma zamanı izin yönlendiricisi kapısı (`PermissionScope`, `check_permission`)
├── labels.vr               — Çalışma zamanı sınıflandırma etiketleri (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin bölge hesabı modeli
```

`core.security` şemsiyesi `Sha256`, `Sha1`, `Blake3`, `blake3`, `blake3_keyed`,
`blake3_derive_key`, `HmacSha256`, `hmac_sha256`, `hkdf_extract_sha256`,
`hkdf_expand_sha256`, `hkdf_sha256`, `HkdfError`, `constant_time_eq` ve
`constant_time_compare` öğelerini yeniden dışa aktarır.

## Bir güvenlik modülü seçme {#choosing-a-security-module}

| Gereksinim | Modül(ler) | Ring | Özel sayfa |
| --- | --- | --- | --- |
| Kimlik doğrulamalı şifreleme (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Anahtar türetme ve parola özetleme (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Dijital imzalar ve anahtar değişimi (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Kuantum sonrası KEM ve imzalar (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Kuantum sonrası](./pq) |
| Sıfır bilgi kanıtları (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Sıfır bilgi](./zk) |
| Belirteçler, MFA, WebAuthn, HPKE, Merkle ve tedarik zinciri (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Kimlik doğrulama ilkelleri](./auth-primitives) |
| İş yükü kimliği (SPIFFE / SPIRE SVID'leri) ve bulut sır depoları | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Sırlar](./secrets) |
| Çalışma zamanı izin kapıları, IFC etiketleri ve bölge ömürleri | `core.security.{permission, labels, regions}` | Ring 5 | [Yetkiler](./capabilities) · [Etiketler](./labels) · [Bölgeler](./regions) |

## Hızlı başlangıç {#quick-start}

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

## Belgelendirme haritası {#documentation-map}

### Kriptografik ilkeller {#cryptographic-primitives}

- [**`kdf`**](/tr/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC ve Argon2id
- [**`cipher`**](/tr/docs/stdlib/security/cipher) — AES-128 / AES-256 ve ChaCha20
- [**`aead`**](/tr/docs/stdlib/security/aead) — AES-GCM ve ChaCha20-Poly1305
- [**`ecc`**](/tr/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF ve BLS12-381
- [**`pq`**](/tr/docs/stdlib/security/pq) — ML-KEM, ML-DSA ve SLH-DSA (SPHINCS+)
- [**`zk`**](/tr/docs/stdlib/security/zk) — Halo2 + KZG10 ve STARK + FRI

### Kimlik doğrulama, belirteçler ve üst düzey ilkeller {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/tr/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE ve Merkle kanıtları

### Bu modülün altı — bayt ilkelleri {#below-this-module-byte-primitives}

- [**`core.hash`**](/tr/docs/stdlib/hash) — güvenceye göre gruplandırılmış özetler: sağlama toplamı / hızlı / kripto / eski
- [**`core.mac`**](/tr/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} ve Poly1305
- [**`core.random`**](/tr/docs/stdlib/random) — güvenli CSPRNG ve deterministik PRNG ayrımı
- [**`core.subtle`**](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma ve uçucu sıfırlama

### Kimlik, sırlar ve ilke {#identity-secrets-and-policy}

- [**`spiffe`**](/tr/docs/stdlib/security/spiffe) — iş yükü kimliği (SPIFFE / SPIRE)
- [**`secrets`**](/tr/docs/stdlib/security/secrets) — AWS, GCP ve Vault sır arka uçları
- [**`capabilities`**](/tr/docs/stdlib/security/capabilities) — `core.security.permission`, değer düzeyinde yetkiler ve derleyici ek açıklama sınırları
- [**`labels`**](/tr/docs/stdlib/security/labels) — çalışma zamanı sınıflandırma etiketleri ve akış karşılaştırmaları
- [**`regions`**](/tr/docs/stdlib/security/regions) — Tofte-Talpin bölge hesabı modeli

## TLS 1.3 / QUIC şifre paketi kapsamı {#tls-1-3-quic-cipher-suite-coverage}

QUIC tarafından müzakere edilen her TLS 1.3 şifre paketi doğrudan Ring 1.5
ilkelerinden oluşur:

| Şifre paketi | Özet (Hash) | KDF | AEAD | Anahtar değişimi |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/tr/docs/stdlib/hash) | [`hkdf_sha256`](/tr/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/tr/docs/stdlib/hash) | [`hkdf_sha384`](/tr/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/tr/docs/stdlib/hash) | [`hkdf_sha256`](/tr/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE ayrıca `NamedGroup.Secp256r1` üzerinden müzakere edilir; kuantum sonrası hibrit `X25519MLKEM768`, Ring 5 [`ml_kem`](/tr/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256` kullanılarak elle oluşturulabilir ve henüz `core.net.tls13` müzakeresine bağlanmamıştır.)*

## Tehdit modeli ve sınırlar {#threat-model-and-boundaries}

- **Uç nokta ele geçirilmesi.** Süreç içi kriptografi, ele geçirilmiş bir
  konağa veya süreç bellek dökümüne karşı koruma sağlayamaz. Kök anahtarları
  [`secrets`](/tr/docs/stdlib/security/secrets) üzerinden harici KMS/HSM
  arka uçlarında saklayın.
- **Fiziksel yan kanallar.** Güç, EM ve hata enjeksiyonu saldırıları yazılım
  kapsamının dışındadır.
- **Tek kullanımlık anahtarlar ve nonce'lar.** Bir Poly1305 anahtarını veya
  bir AEAD `(key, nonce)` çiftini asla yeniden kullanmayın.
- **Entropi kaynağı.** Kriptografik rastgelelik asla
  `core.random.deterministic` yerine
  [`core.random.secure`](/tr/docs/stdlib/random) modülünden gelmelidir.

## Çalışma zamanı durumu {#runtime-status}

| İlkel | Durum | Notlar |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Kısmi | Saf Verum; `Sha256.digest` yorumlayıcı altında FIPS 180-4 vektörleriyle eşleşir. Yerel AOT yürütmesinin sabit dizi gösterimi kısıtlamaları vardır ve algoritma başına ayrı doğrulama gerektirir; bkz. [`core.hash`](/tr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Saf Verum | `Sha3_256`, `Sha3_512`, `Shake128` ve `Shake256`'yı destekleyen saf Verum Keccak-f[1600] süngeri (ML-KEM, ML-DSA ve SLH-DSA ile paylaşılır). |
| SHA-1 (eski) | Yorumlayıcı | Saf Verum (`core.hash.legacy.sha1`); yalnızca eski protokol birlikte çalışabilirliği içindir. |
| BLAKE3 | Yorumlayıcı | Saf Verum (`core.hash.crypto.blake3`); anahtarsız, anahtarlı, KDF ve XOF kipleri. |
| HMAC-SHA-{1, 256, 384, 512} | Kısmi | Saf Verum; `hmac_sha256` yorumlayıcı altında RFC 4231 vektörlerini geçer; yerel AOT ayrı doğrulama gerektirir. Bkz. [HMAC](/tr/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Kısmi / Saf Verum | `hkdf.vr`, `pbkdf2.vr` ve `argon2.vr` genelinde saf Verum (RFC 9106 Argon2id + BLAKE2b); bkz. [`kdf`](/tr/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (blok şifresi) | Her iki katman | Yorumlayıcı ve AOT üzerinde FIPS 197 C.1 / C.3 vektörlerine karşı doğrulanan saf Verum referans uygulaması. |
| AES-GCM | Yorumlayıcı | 12 baytlık nonce yolu yorumlayıcı altında doğrulanmıştır; yerel AOT şu anda paketlenmiş bayt dizisi alanı indirme sınırlarına takılmaktadır. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Yorumlayıcı | Yorumlayıcı altında doğrulanan saf Verum RFC 8439 uygulamaları; yerel AOT paketlenmiş dizi indirme sınırlarını paylaşır. |
| Ed25519 / P-256 / ECVRF / X25519 | Saf Verum + X25519 içsel işlevi | Ed25519, P-256 ve ECVRF, `core/security/ecc/` içinde saf Verum'dur; X25519 skaler çarpımı `@intrinsic("verum.x25519.scalar_mult")` işlevine devreder ve yorumlayıcıda RFC 7748 vektörlerini yeniden üretir. |
| BLS12-381 | Saf Verum | Saf Verum CIOS Montgomery aritmetiği, `F_{p^2} → F_{p^6} → F_{p^12}` kulesi, optimal Ate eşlemesi, RFC 9380 SSWU eğriye özetleme, toplama ve Shamir eşik birleştirme (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Kısmi | Doğrulama (`core/security/sig/rsa.vr`) kısmi çift katmanlı kapsama sahiptir; OAEP şifreleme `core/security/encrypt/rsa_oaep.vr` içinde yer alır. |
| ML-KEM / ML-DSA / SLH-DSA | Saf Verum | `core/security/pq/` altında FIPS 203, FIPS 204 ve FIPS 205 saf Verum uygulamaları. |
| Halo2 + KZG10 ve STARK + FRI | Saf Verum | `core/security/zk/halo2/` ve `core/security/zk/stark/` altında saf Verum motorları. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Kısmi | `core/security/` altında saf Verum modülleri; yorumlayıcı uyumluluk paketleri `x509` alt modülleri (`ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store` dahil), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` ve `provenance` için geçerken `sigstore/rekor`, `webauthn/types` ve `x509/validity_test` doğrulanmamış durumdadır. |
| Labels / JWT / Kimlik doğrulama ilkelleri | Kısmi | Yorumlayıcı uyumluluk paketleri `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` ve `regions` için geçer; yerel AOT eşliği ayrı doğrulama gerektirir. |

## Ayrıca bkz. {#see-also}

- [Güvenlik kılavuzu](/tr/docs/guides/security) — uygulama güvenliği pratikleri
- [CBGR bellek güvenliği](/tr/docs/language/cbgr) — üç katmanlı referans modeli
- [Sözleşmeler ve doğrulama](/tr/docs/verification/contracts) — biçimsel sözleşme ek açıklamaları
- [`core.net`](/tr/docs/stdlib/net) — TLS 1.3, QUIC ve HTTP/3 tüketicileri
