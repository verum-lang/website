---
sidebar_position: 1
title: "security — genel bakış"
description: "Verum'un güvenlik temelleri — kriptografi, çalışma zamanı sınıflandırma etiketleri, bölgeler, yetkiler, kimlik, sırlar. Birleşik endüstri standardı kütüphane."
locale: "tr"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/tr/docs/stdlib/security/overview"
---

# `core.security` — genel bakış {#core-security-overview}

`core.security` alt ağacı, Verum'un birleştirilmiş güvenlik katmanıdır.
Çalışma zamanı sınıflandırma etiketlerini ve açık akış karşılaştırmalarını içerir;
bu karşılaştırmaların nasıl uygulanacağına uygulamalar karar verir. Paralel kripto
yığınları ya da kestirme FFI sarmalayıcıları yoktur — TLS, QUIC, SPIFFE,
gRPC belirteçleri ve uygulama düzeyindeki AEAD belirteçlerinin altındaki katman **aynı koddur**.

## Tasarım ilkeleri {#design-principles}

### 1. Tek yatay katman, sıfır tekrar {#1-single-horizontal-layer-zero-duplication}

Yol gösterici mimari karar şudur: kripto temelleri tek bir yerde,
`core.security` içinde yaşar ve her protokol tarafından tüketilir. Bir QUIC
paketi AEAD'ye ihtiyaç duyduğunda, TLS 1.3'ün kayıt katmanının kullandığı
aynı `aead.chacha20_poly1305` işlevini ve uygulamanın kendisinin bir
çerezi mühürlemek için kullanabileceği aynı işlevi çağırır.

Kendinizi "yalnızca bu tek kullanım durumu" için farklı bir kripto
kütüphanesini sarmalamak isterken bulursanız, bu bir hatadır. Bir hata kaydı açın.

### 2. İyileştirme türleriyle tanımlı anahtarlar ve tek kullanımlık sayılar (nonce) {#2-refinement-typed-keys-and-nonces}

Tüm anahtar ve nonce türleri sabit boyutlu bayt dizileridir. `AesKey128`
`[Byte; 16]`, `AesKey256` `[Byte; 32]`, `ChaChaKey` `[Byte; 32]` ve
her AEAD nonce'ı `[Byte; 12]` türündedir (RFC 8446 / RFC 9001 kuralı).
Yanlış boyutlandırılmış anahtarlar veya nonce'lar bir çalışma zamanı koşulu
değil, **tür hatasıdır**. Diğer ekosistemlerde şifre API'lerinin başına bela olan
nonce yeniden kullanım hatalarının yazılması yapısal olarak zorlaştırılmıştır.

### 3. Tasarım gereği sabit zamanlı {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Bu katmandaki her temel bileşen saf Verum ile gerçekleştirilmiştir ve algoritma
düzeyinde sabit zamanlı yürütme için tasarlanmıştır:

- gizli veriler üzerinde veriye bağlı dallanma yoktur;
- gizli baytlarla indekslenen bellek erişimleri yoktur (belirtilen tek istisna,
  S-box aramaları kullanan AES'tir — bkz. [`cipher`](/tr/docs/stdlib/security/cipher#side-channels));
- sabit sayılı yinelemeler;
- [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle) üzerinden
  sabit zamanlı karşılaştırmalar.

Tüm kriptografik algoritmalar, harici C kütüphaneleri veya ayrı donanım
hızlandırma ara katmanları olmadan doğrudan VBC ve yerel LLVM
indirmesi (lowering) üzerinden derlenir.

### 4. Üretim odaklı, standartlarla uyumlu {#4-production-first-standards-aligned}

Algoritma standartları beklenen davranışı ve test vektörlerini tanımlar.
Verum'da bu vektörlerle eşleşmek, ilgili API'nin ve arka ucun başarılı
bir şekilde yürütülmesini gerektirir; bilinen kısıtlamalar için
[çalışma zamanı durumuna](#runtime-status) bakın.

- FIPS 180-4 (SHA-2 ailesi)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA kuantum sonrası)
- RFC 2104 (HMAC), 4231 (HMAC test vektörleri)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Doğrulanabilir Rastgele İşlev)
- IETF draft-irtf-cfrg-bls-signature (BLS12-381 imzaları + eşikli toplama)
- IETF draft-irtf-cfrg-pairing-friendly-curves (BLS12-381 parametre sabitleme)
- BLAKE3 belirtimi (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Halo2 belirtimi (Zcash Foundation, Bowe / Grigg / Hopwood 2019 üzerine kuruludur)
- Ben-Sasson vd. STARK + FRI (2018)

## Modül haritası {#module-map}

Aşağıdaki ağaç `core/security/` ile birebir eşleşir — her dosya adı
kendine ait bir dokümantasyon sayfasına bağlıdır.

```
# Özetler, MAC'ler, entropi ve sabit zamanlı temeller BURADA DEĞİLDİR:
# bunlar baytlar üzerinde hesaplamalardır, yalnızca `core`'a bağımlıdırlar ve
# bir Bloom filtresinin kripto yığınına bağımlı olmadan özet alabilmesi için
# bu modülün altında yer alırlar.
#
#   core/hash/    — sağlama toplamı / hızlı / kripto / eski   (bkz: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                            (bkz: stdlib/mac)
#   core/random/  — güvenli ve deterministik ayrımı           (bkz: stdlib/random)
#   core/subtle/  — sabit zamanlı karşılaştırma, sıfırlama    (bkz: stdlib/subtle)
#
# Aşağıda kalanlar gerçekten güven üzerine akıl yürüten bileşenlerdir.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 blok şifresi
│   └── chacha20.vr     — ChaCha20 akış şifresi
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 imzaları (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381 eşleme eğrisi, eşikli + toplu imzalar
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 parametre kümesi
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (BLS12-381 üzerinde Plonk tarzı)
│   │   ├── circuit.vr  —   devre DSL'si (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   evrensel SRS + seremoni
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (PQ-güvenli, şeffaf kurulum)
│       ├── air.vr      —   AIR DSL'si (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI ayrıştırma
│   ├── svid.vr         — X.509-SVID + JWT-SVID türleri
│   └── workload_api.vr — SPIRE istemcisi
├── secrets/
│   ├── core_protocol.vr — Sırlar arka ucu soyutlaması
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — Çalışma zamanı sınıflandırma etiketleri
└── regions.vr          — Bölge tabanlı yalıtım
```

## Dokümantasyon haritası {#documentation-map}

### Kriptografik temeller {#cryptographic-primitives}

- [**`kdf`**](/tr/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/tr/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/tr/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/tr/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (eşleme + eşikli imzalar)
- [**`pq`**](/tr/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ kuantum sonrası
- [**`zk`**](/tr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) ve STARK + FRI (PQ-güvenli)

### Bu modülün altı — güvenlik politikası değil, bayt temelleri {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/tr/docs/stdlib/hash) — güvenceye göre gruplandırılmış özetler: sağlama toplamı / hızlı / kripto / eski
- [**`core.mac`**](/tr/docs/stdlib/mac) — HMAC-SHA ailesi + Poly1305
- [**`core.random`**](/tr/docs/stdlib/random) — güvenli (CSPRNG) ve deterministik (yeniden üretilebilir) ayrımı
- [**`core.subtle`**](/tr/docs/stdlib/subtle) — sabit zamanlı karşılaştırma, sıfırlama

### Kimlik, sırlar, politika {#identity-secrets-policy}

- [**`spiffe`**](/tr/docs/stdlib/security/spiffe) — iş yükü kimliği (SPIFFE/SPIRE)
- [**`secrets`**](/tr/docs/stdlib/security/secrets) — bulut / Vault sır arka uçları
- [**`labels`**](/tr/docs/stdlib/security/labels) — çalışma zamanı etiketleri ve akış karşılaştırmaları
- [**`regions`**](/tr/docs/stdlib/security/regions) — bölge tabanlı yalıtım
- [**`capabilities`**](/tr/docs/stdlib/security/capabilities) — yetki kısıtlamaları ve ek açıklama sınırlamaları

## TLS 1.3 / QUIC şifre paketi kapsamı {#tls-1-3-quic-cipher-suite-coverage}

Bu matris, "tek yatay katman" iddiasının somut gerekçesidir. QUIC'in
müzakere ettiği her TLS 1.3 şifre paketi yalnızca bu alt ağaçtaki
modüllerle gerçekleştirilebilir.

| Şifre paketi | Özet (Hash) | KDF | AEAD | KEX |
|--------------|-------------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/tr/docs/stdlib/hash) | [`hkdf_sha256`](/tr/docs/stdlib/security/kdf) | [`aes_gcm-128`](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/tr/docs/stdlib/hash) | [`hkdf_sha384`](/tr/docs/stdlib/security/kdf) | [`aes_gcm-256`](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/tr/docs/stdlib/hash) | [`hkdf_sha256`](/tr/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/tr/docs/stdlib/security/aead) | [`x25519`](/tr/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (PQ hibrit) | — | — | — | [`x25519`](/tr/docs/stdlib/security/ecc) + [`ml_kem-768`](/tr/docs/stdlib/security/pq) |

:::caution{title="Bu matrisin iddia ettikleri ve etmedikleri"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` ve `STARK`,
harici C ara katmanları veya kayıt dışı içsel işlevler (intrinsics) olmadan
saf Verum ile gerçekleştirilmiştir. Uçtan uca protokol uyumluluğu yine de
algoritma ve yürütme katmanı başına ayrı doğrulama gerektirir; temel bileşen
başına katman durumu için aşağıdaki tabloya bakın.

:::

## Tehdit modeli ve katmanın KAPSAMADIĞI alanlar {#threat-model-and-what-the-layer-does-not-cover}

- **Uç nokta ele geçirilmesi.** Süreç ele geçirilmişse, bu kütüphanenin
  yaptığı hiçbir şey anahtar hırsızlığını önleyemez. Yüksek değerli
  anahtarlar için donanım destekli anahtar depoları kullanın (platform KMS,
  [`secrets`](/tr/docs/stdlib/security/secrets) üzerinden HSM).

- **Fiziksel yan kanallar.** Güç analizi, elektromanyetik yayılımlar ve
  akustik saldırılar kapsam dışındadır. Bunlara karşı dayanıklılık gerekiyorsa,
  sırlarınızı bir TEE (Intel SGX / TDX, AMD SEV-SNP, ARM CCA) içinde çalıştırın.
  Kütüphanenin sabit zamanlı disiplini yalnızca *zamanlama* yan kanallarına
  karşı koruma sağlar.

- **Kriptanalitik kırılmalar.** Bir temel bileşen kırıldığında, kütüphanenin
  azaltım yaklaşımı derleme zamanında bir kullanımdan kaldırma uyarısı yayınlamak
  ve bir geçiş yolu sunmaktır.
  Herkese açık yapılandırmalara sahip alt protokoller (TLS 1.3 şifre paketi
  müzakeresi), kırılan temel bileşeni varsayılanlarından kaldırırken açık bir
  tercih (opt-in) bayrağı altında kullanılabilir bırakır.

- **Tek kullanımlık anahtarların yanlış kullanımı.** Poly1305'in güvenliği,
  MAC anahtarının **tam olarak bir kez** kullanılmasına bağlıdır.
  [`aead`](/tr/docs/stdlib/security/aead) yapısı her ileti için ChaCha20'den
  taze bir Poly1305 anahtarı türetir — özel bir şema geliştiriyorsanız aynı
  örüntüyü izleyin.

- **Zayıf RNG.** Bu kütüphanedeki tüm rastgelelik platformun CSPRNG'sinden
  (`getrandom(2)`, `arc4random_buf`, `BCryptGenRandom`) gelir. Denetlenmiş bir
  CSPRNG'den gelmedikçe kendi "rastgele" baytlarınızı SAĞLAMAYIN.

## Diğer Verum belgeleriyle ilişkisi {#relationship-to-other-verum-docs}

- **[guides/security](/tr/docs/guides/security)** — üst düzey uygulayıcı
  rehberi: Verum'un tasarım gereği neleri önlediği ve nelerin programcı disiplini
  gerektirdiği.
- **[language/cbgr](/tr/docs/language/cbgr)** — bellek güvenliği.
- **[verification/contracts](/tr/docs/verification/contracts)** — kripto
  işlevleri üzerindeki biçimsel sözleşmeler (sabit zamanlılık iyileştirmesi ve
  nonce'un yeniden kullanılmaması değişmezleri).
- **[stdlib/net](/tr/docs/stdlib/net)** — TLS 1.3 kayıt katmanı, QUIC, HTTP/3
  tümüyle buradaki temel bileşenleri kullanır.

## Çalışma zamanı durumu {#runtime-status}

| Temel Bileşen | Durum | Notlar |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Kısmi | Saf Verum gerçekleştirimleri; `Sha256.digest` yorumlayıcı altında FIPS 180-4 test vektörleriyle eşleşir. Yerel AOT özet yürütmesi hâlâ sabit dizi gösterimi kısıtlamalarına sahiptir ve algoritma başına ayrı doğrulama gerektirir; bkz. [`core.hash`](/tr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Saf Verum | SHA3-256/384/512 ve SHAKE128/256'yı destekleyen saf Verum Keccak-f[1600] süngeri (ML-KEM, ML-DSA ve SLH-DSA ile paylaşılır). |
| SHA-1 (eski) | Yorumlayıcı | Saf Verum; yorumlayıcı altında bilinen yanıt vektörleriyle (`abc` → `a9993e36…`) eşleşir; yerel AOT yürütmesi sabit bayt dizisi alan indirmesi tarafından kısıtlanmaya devam etmektedir. |
| BLAKE3 | Yorumlayıcı | Saf Verum; yorumlayıcı altında bilinen yanıt vektörleriyle (`abc` → `6437b3ac…`) eşleşir; yerel AOT yürütmesi sabit bayt dizisi alan indirmesi tarafından kısıtlanmaya devam etmektedir. |
| HMAC-SHA-{256,384,512} | Kısmi | Saf Verum; `hmac_sha256` yorumlayıcı altında RFC 4231 test vektörlerini geçer; yerel AOT yürütmesi ayrı doğrulama gerektirir. Bkz. [HMAC](/tr/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Kısmi | Saf Verum; `hkdf_sha256` yorumlayıcı altında uçtan uca çalışır; yerel AOT yürütmesi ayrı doğrulama gerektirir. Bkz. [HKDF](/tr/docs/stdlib/security/kdf). |
| AES-128 (blok şifresi) | Her iki katman | Hem Katman 0 hem de Katman 1 AOT üzerinde FIPS-197 C.1 vektörüne karşı doğrulanan saf Verum referans gerçekleştirimi (anahtar `2b7e151628aed2a6abf7158809cf4f3c`, düz metin `3243f6a8885a308d313198a2e0370734`, şifreli metin `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (blok şifresi) | Her iki katman | Hem Katman 0 hem de Katman 1 AOT üzerinde FIPS-197 C.3 vektörüne karşı doğrulanan saf Verum gerçekleştirimi (anahtar `000102…1f`, düz metin `00112233445566778899aabbccddeeff`, şifreli metin `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Yorumlayıcı | TLS/QUIC tarafından kullanılan 12 baytlık IV yolu yorumlayıcı altında geçer. Yerel AOT, paketlenmiş bir bayt dizisi alan referansı üzerinden GHASH alt anahtarını okurken `gcm_encrypt_common` içinde hata verir. |
| ChaCha20 | Yorumlayıcı | Yorumlayıcı altında doğrulanan saf Verum RFC 8439 şifresi; yerel AOT döndürülen paketlenmiş `[Byte; 64]` bloğunu indekslerken hata verir. |
| Poly1305 | Yorumlayıcı | Yorumlayıcı altında doğrulanan 5 × 26-bit uzuvlar (limbs); yerel AOT `Poly1305.update` içinde paketlenmiş `[Byte; N]` arabellek alanını okurken hata verir. |
| ChaCha20-Poly1305 AEAD | Yorumlayıcı | Yorumlayıcı altında doğrulanan saf Verum RFC 8439 AEAD; yerel AOT yukarıdaki ChaCha20 ve Poly1305 paketlenmiş dizi indirme kısıtlamasını paylaşır. |
| X25519 | Yorumlayıcı | Açık anahtar türetme ve anahtar anlaşması, kaynak koddan ve serileştirilmiş bayt kodundan RFC 7748 vektörlerini yeniden üretir. Yerel skaler işlem Montgomery merdivenini uygular; açık yöntemlerin yerel derlemeleri yine de sabit dizi indirme sınırlarına takılabilir. |
| ML-KEM | Saf Verum | NTT aritmetiği ve örtük retli kapsül açma (implicit-rejection decapsulation) ile SHA-3 / SHAKE üzerinde saf Verum ile gerçekleştirilmiş FIPS 203 ML-KEM-512 / 768 / 1024 (`core/security/pq/ml_kem.vr`). |
| ML-DSA | Saf Verum | Korumalı (hedged) imzalama ve doğrulama ile saf Verum ile gerçekleştirilmiş FIPS 204 ML-DSA-44 / 65 / 87 (`core/security/pq/ml_dsa.vr`). |
| SLH-DSA (SPHINCS+) | Saf Verum | Yinelemeli treehash ile saf Verum ile gerçekleştirilmiş FIPS 205 tüm 12 parametre kümesi (SHA-2 ve SHAKE, `s`/`f`) (`core/security/pq/sphincs_plus.vr`). |
| BLS12-381 | Saf Verum | 32-bit uzuvlu CIOS Montgomery aritmetiği, `F_{p^2} -> F_{p^6} -> F_{p^12}` kulesi, nokta açma, optimal Ate eşlemesi, çoklu eşleme, çift doğrusallık (bilinearity), RFC 9380 SSWU hash-to-curve, IETF draft-05 imzaları, toplama ve eşikli Shamir birleştirme (`core/security/ecc/bls12_381.vr`); belgelenmiş OS ABI dışında libc olmadan Katman 1 AOT ve Katman 0'da yerel olarak çalışır. |
| Halo2 + KZG10 & STARK + FRI | Saf Verum | BLS12-381 üzerinde saf Verum Plonkish + KZG10 motoru (`core/security/zk/halo2/engine.vr`) ve Goldilocks/BabyBear/Mersenne31/özel alanlar üzerinde STARK + FRI motoru (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Saf Verum | `core/security/ecc/ed25519.vr` içinde RFC 8032 imzaları (ECVRF ile paylaşılır). |
| P-256 (ECDSA + ECDHE) | Saf Verum | `core/security/ecc/p256.vr` içinde FIPS 186-4 NIST P-256 eğri aritmetiği, ECDH ve ECDSA. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Saf Verum | Saf Verum ile doğrulama (`core/security/sig/rsa.vr`) ve OAEP şifreleme (`core/security/encrypt/rsa_oaep.vr`). |
| AES-GCM-SIV | Kısmi | Nonce yanlış kullanımına dayanıklı AEAD. |

## Atıflar {#citations}

Bu kütüphaneye bir makalede veya denetim raporunda atıf yaparken şunu kullanın:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Gerçekleştirimler şu standartlarla uyumludur:

- NIST FIPS 180-4 (Güvenli Özet Standardı)
- NIST FIPS 197 (Gelişmiş Şifreleme Standardı)
- NIST FIPS 203 (Modül-Kafes Tabanlı Anahtar Kapsülleme)
- NIST FIPS 204 (Modül-Kafes Tabanlı Sayısal İmza)
- NIST SP 800-38D (Galois/Sayaç Modu)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
