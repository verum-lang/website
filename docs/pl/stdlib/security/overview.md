---
sidebar_position: 1
title: "security — przegląd"
description: "Prymitywy bezpieczeństwa Verum — kryptografia, etykiety klasyfikacji w czasie wykonania, regiony, uprawnienia, tożsamość, sekrety. Jednolita biblioteka standardowa klasy przemysłowej."
locale: "pl"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/pl/docs/stdlib/security/overview"
---

# `core.security` — przegląd {#core-security-overview}

Poddrzewo `core.security` stanowi skonsolidowaną warstwę bezpieczeństwa języka Verum.
Obejmuje etykiety klasyfikacji w czasie wykonania oraz jawne porównania przepływu;
to aplikacje decydują, jak stosować te porównania. Nie ma tu równoległych stosów kryptograficznych
ani skrótowych wrapperów FFI — warstwa pod spodem TLS, QUIC, SPIFFE,
tokenów gRPC i tokenów AEAD na poziomie aplikacji to **ten sam kod**.

## Zasady projektowe {#design-principles}

### 1. Jedna warstwa pozioma, zero duplikacji {#1-single-horizontal-layer-zero-duplication}

Nadrzędna decyzja architektoniczna: prymitywy kryptograficzne istnieją raz, w
`core.security`, i są używane przez każdy protokół. Gdy pakiet QUIC
potrzebuje AEAD, wywołuje to samo `aead.chacha20_poly1305`, z którego
korzysta warstwa rekordów TLS 1.3 i którego sama aplikacja
może użyć do zapieczętowania pliku cookie.

Jeśli poczujesz pokusę opakowania innej biblioteki kryptograficznej dla
„tylko tego jednego przypadku użycia", to jest to błąd. Zgłoś problem (issue).

### 2. Klucze i wartości nonce oparte na typach uściślających {#2-refinement-typed-keys-and-nonces}

Wszystkie typy kluczy i wartości nonce są tablicami bajtów o stałym rozmiarze. `AesKey128` to
`[Byte; 16]`, `AesKey256` to `[Byte; 32]`, `ChaChaKey` to `[Byte; 32]`,
a każdy nonce AEAD to `[Byte; 12]` (konwencja RFC 8446 / RFC 9001).
Klucze lub wartości nonce o niewłaściwym rozmiarze stanowią **błąd typu**, a nie warunek
w czasie wykonania. Błędy ponownego użycia nonce, które prześladują API szyfrów w innych
ekosystemach, stają się strukturalnie znacznie trudniejsze do popełnienia.

### 3. Czas stały z definicji {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Każdy prymityw w tej warstwie jest zaimplementowany w czystym języku Verum i zaprojektowany
do wykonywania w czasie stałym na poziomie algorytmu:

- brak rozgałęzień zależnych od tajnych danych;
- brak dostępów do pamięci indeksowanych tajnymi bajtami (z wyraźnym
  wyjątkiem szyfru AES, który wykorzystuje tablice S-box — zob.
  [`cipher`](/pl/docs/stdlib/security/cipher#side-channels));
- iteracje o stałej liczbie kroków;
- porównania w czasie stałym poprzez
  [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle).

Wszystkie algorytmy kryptograficzne kompilują się bezpośrednio przez VBC (kod bajtowy Verum) i natywne
obniżanie LLVM bez zewnętrznych bibliotek C ani osobnych warstw pośrednich akceleracji sprzętowej.

### 4. Nastawienie na produkcję i zgodność ze standardami {#4-production-first-standards-aligned}

Standardy algorytmów definiują oczekiwane zachowanie oraz wektory testowe.
Zgodność z tymi wektorami w Verum wymaga pomyślnego wykonania
konkretnego API i backendu; znane ograniczenia opisano w sekcji [Status w czasie wykonania](#runtime-status).

- FIPS 180-4 (rodzina SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (kryptografia postkwantowa ML-KEM / ML-DSA / SLH-DSA)
- RFC 2104 (HMAC), 4231 (wektory testowe HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — weryfikowalna funkcja losowa)
- IETF draft-irtf-cfrg-bls-signature (podpisy BLS12-381 + agregacja progowa)
- IETF draft-irtf-cfrg-pairing-friendly-curves (ustalenie parametrów BLS12-381)
- Specyfikacja BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Specyfikacja Halo2 (Zcash Foundation, oparta na Bowe / Grigg / Hopwood 2019)
- Ben-Sasson i in., STARK + FRI (2018)

## Mapa modułów {#module-map}

Poniższe drzewo odpowiada dokładnie katalogowi `core/security/` — każda nazwa pliku
prowadzi do dedykowanej strony dokumentacji.

```
# Skróty, kody MAC, entropia i prymitywy czasu stałego NIE znajdują się tutaj:
# są to obliczenia na bajtach, zależą wyłącznie od `core` i mieszkają poniżej
# tego modułu, aby filtr Blooma mógł uzyskać funkcję skrótu bez
# zależności od stosu kryptograficznego.
#
#   core/hash/    — checksum / fast / crypto / legacy   (zob.: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                      (zob.: stdlib/mac)
#   core/random/  — bezpieczny vs deterministyczny        (zob.: stdlib/random)
#   core/subtle/  — porównanie w czasie stałym, zerowanie (zob.: stdlib/subtle)
#
# Poniżej pozostaje to, co rzeczywiście operuje na modelu zaufania.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — szyfr blokowy AES-128 / AES-256
│   └── chacha20.vr     — szyfr strumieniowy ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — podpisy Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — krzywa z parowaniem BLS12-381, podpisy progowe + agregacja
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 zestawów parametrów
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (w stylu Plonk nad BLS12-381)
│   │   ├── circuit.vr  —   DSL obwodów (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   uniwersalne SRS + ceremonia
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (odporny postkwantowo, przezroczysta konfiguracja)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — parsowanie identyfikatorów URI SPIFFE
│   ├── svid.vr         — typy X.509-SVID + JWT-SVID
│   └── workload_api.vr — klient SPIRE
├── secrets/
│   ├── core_protocol.vr — abstrakcja backendu sekretów
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — etykiety klasyfikacji w czasie wykonania
└── regions.vr          — izolacja oparta na regionach
```

## Mapa dokumentacji {#documentation-map}

### Prymitywy kryptograficzne {#cryptographic-primitives}

- [**`kdf`**](/pl/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/pl/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/pl/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/pl/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (parowanie + podpisy progowe)
- [**`pq`**](/pl/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ (kryptografia postkwantowa)
- [**`zk`**](/pl/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) oraz STARK + FRI (bezpieczny postkwantowo)

### Poniżej tego modułu — prymitywy bajtowe, a nie polityka bezpieczeństwa {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/pl/docs/stdlib/hash) — funkcje skrótu pogrupowane według gwarancji: checksum / fast / crypto / legacy
- [**`core.mac`**](/pl/docs/stdlib/mac) — rodzina HMAC-SHA + Poly1305
- [**`core.random`**](/pl/docs/stdlib/random) — bezpieczny (CSPRNG) vs deterministyczny (odtwarzalny)
- [**`core.subtle`**](/pl/docs/stdlib/subtle) — porównania w czasie stałym, zerowanie

### Tożsamość, sekrety, polityka {#identity-secrets-policy}

- [**`spiffe`**](/pl/docs/stdlib/security/spiffe) — tożsamość obciążeń (SPIFFE/SPIRE)
- [**`secrets`**](/pl/docs/stdlib/security/secrets) — chmurowe / Vaultowe backendy sekretów
- [**`labels`**](/pl/docs/stdlib/security/labels) — etykiety w czasie wykonania i porównania przepływu
- [**`regions`**](/pl/docs/stdlib/security/regions) — izolacja oparta na regionach
- [**`capabilities`**](/pl/docs/stdlib/security/capabilities) — ograniczenia uprawnień i limity adnotacji

## Pokrycie zestawów szyfrów TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Poniższa macierz stanowi konkretne uzasadnienie tezy o „jednej warstwie
poziomej". Każdy zestaw szyfrów TLS 1.3 negocjowany przez QUIC
można zaimplementować wyłącznie za pomocą modułów z tego poddrzewa.

| Zestaw szyfrów | Skrót | KDF | AEAD | KEX |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/pl/docs/stdlib/hash) | [`hkdf_sha256`](/pl/docs/stdlib/security/kdf) | [`aes_gcm-128`](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/pl/docs/stdlib/hash) | [`hkdf_sha384`](/pl/docs/stdlib/security/kdf) | [`aes_gcm-256`](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/pl/docs/stdlib/hash) | [`hkdf_sha256`](/pl/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (hybrydowy PQ) | — | — | — | [`x25519`](/pl/docs/stdlib/security/ecc) + [`ml_kem-768`](/pl/docs/stdlib/security/pq) |

:::caution{title="Co ta macierz deklaruje, a czego nie deklaruje"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` oraz `STARK`
są zaimplementowane w czystym języku Verum bez zewnętrznych warstw C ani
niezarejestrowanych intrynseków. Zgodność całego protokołu od końca do końca
wciąż wymaga osobnej walidacji dla każdego algorytmu i poziomu wykonania;
status poszczególnych prymitywów na poziomach przedstawiono w tabeli poniżej.

:::

## Model zagrożeń i czego ta warstwa NIE obejmuje {#threat-model-and-what-the-layer-does-not-cover}

- **Kompromitacja punktu końcowego.** Jeśli proces został skompromitowany,
  nic w tej bibliotece nie zapobiegnie kradzieży klucza. Dla kluczy o wysokiej
  wartości używaj magazynów opartych na sprzęcie (platformowy KMS, HSM przez
  [`secrets`](/pl/docs/stdlib/security/secrets)).

- **Fizyczne kanały boczne.** Analiza poboru mocy, emisje
  elektromagnetyczne oraz ataki akustyczne pozostają poza zakresem. Jeśli potrzebujesz
  odporności na takie ataki, przetwarzaj sekrety wewnątrz TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). Dyscyplina czasu stałego tej biblioteki
  chroni wyłącznie przed *czasowymi* kanałami bocznymi.

- **Złamanie kryptoanalityczne.** Gdy prymityw zostanie złamany,
  środkiem zaradczym biblioteki jest emisja ostrzeżenia o wycofaniu w czasie kompilacji
  oraz zapewnienie ścieżki migracji.
  Protokoły nadrzędne z publiczną konfiguracją (negocjacja zestawów szyfrów TLS 1.3)
  usuwają złamany prymityw z wartości domyślnych,
  pozostawiając go dostępnym pod jawną flagą opt-in.

- **Niewłaściwe użycie kluczy jednorazowych.** Bezpieczeństwo Poly1305 zależy od tego,
  czy klucz MAC zostanie użyty **dokładnie raz**. Konstrukcja
  [`aead`](/pl/docs/stdlib/security/aead) wyprowadza świeży klucz
  Poly1305 z ChaCha20 dla każdej wiadomości — stosuj ten sam
  wzorzec, jeśli budujesz własny schemat.

- **Słaby generator losowy (RNG).** Cała losowość w tej bibliotece pochodzi z
  platformowego CSPRNG (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). NIE podawaj własnych „losowych" bajtów,
  chyba że pochodzą z zaudytowanego CSPRNG.

## Związek z innymi dokumentami Verum {#relationship-to-other-verum-docs}

- **[guides/security](/pl/docs/guides/security)** — wysokopoziomowy
  przewodnik praktyka: przed czym Verum chroni z definicji, a co
  wymaga dyscypliny programisty.
- **[language/cbgr](/pl/docs/language/cbgr)** — bezpieczeństwo pamięci.
- **[verification/contracts](/pl/docs/verification/contracts)** —
  formalne kontrakty funkcji kryptograficznych (uściślenia czasu stałego oraz
  niezmienniki jednorazowości nonce).
- **[stdlib/net](/pl/docs/stdlib/net)** — warstwa rekordów TLS 1.3,
  QUIC i HTTP/3 korzystają ze znajdujących się tu prymitywów.

## Status w czasie wykonania {#runtime-status}

| Prymityw | Status | Uwagi |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Częściowy | Implementacje w czystym Verum; `Sha256.digest` zgadza się z wektorami testowymi FIPS 180-4 w interpreterze. Natywne wykonanie skrótu AOT nadal ma ograniczenia reprezentacji tablic o stałym rozmiarze i wymaga osobnej walidacji dla każdego algorytmu; zob. [`core.hash`](/pl/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Czysty Verum | Gąbka Keccak-f[1600] w czystym Verum obsługująca SHA3-256/384/512 oraz SHAKE128/256 (współdzielona z ML-KEM, ML-DSA i SLH-DSA). |
| SHA-1 (starszy) | Interpreter | Czysty Verum; zgadza się z wektorami znanych odpowiedzi (`abc` → `a9993e36…`) w interpreterze; natywne wykonanie AOT pozostaje ograniczone przez obniżanie pól tablic bajtowych o stałym rozmiarze. |
| BLAKE3 | Interpreter | Czysty Verum; zgadza się z wektorami znanych odpowiedzi (`abc` → `6437b3ac…`) w interpreterze; natywne wykonanie AOT pozostaje ograniczone przez obniżanie pól tablic bajtowych o stałym rozmiarze. |
| HMAC-SHA-{256,384,512} | Częściowy | Czysty Verum; `hmac_sha256` przechodzi wektory testowe RFC 4231 w interpreterze; natywne wykonanie AOT wymaga osobnej walidacji. Zob. [HMAC](/pl/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Częściowy | Czysty Verum; `hkdf_sha256` działa od końca do końca w interpreterze; natywne wykonanie AOT wymaga osobnej walidacji. Zob. [HKDF](/pl/docs/stdlib/security/kdf). |
| AES-128 (szyfr blokowy) | Oba poziomy | Referencyjna implementacja w czystym Verum zweryfikowana względem wektora FIPS-197 C.1 zarówno na Poziomie 0, jak i Poziomie 1 AOT (klucz `2b7e151628aed2a6abf7158809cf4f3c`, tekst jawny `3243f6a8885a308d313198a2e0370734`, szyfrogram `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (szyfr blokowy) | Oba poziomy | Implementacja w czystym Verum zweryfikowana względem wektora FIPS-197 C.3 zarówno na Poziomie 0, jak i Poziomie 1 AOT (klucz `000102…1f`, tekst jawny `00112233445566778899aabbccddeeff`, szyfrogram `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interpreter | Ścieżka 12-bajtowego IV używana przez TLS/QUIC przechodzi w interpreterze. Natywny AOT ulega awarii wewnątrz `gcm_encrypt_common` podczas odczytu podklucza GHASH przez referencję do spakowanego pola tablicy bajtów. |
| ChaCha20 | Interpreter | Szyfr RFC 8439 w czystym Verum zweryfikowany w interpreterze; natywny AOT ulega awarii przy indeksowaniu zwracanego spakowanego bloku `[Byte; 64]`. |
| Poly1305 | Interpreter | Kończyny 5 × 26-bitowe zweryfikowane w interpreterze; natywny AOT ulega awarii przy odczycie spakowanego pola bufora `[Byte; N]` wewnątrz `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Interpreter | AEAD RFC 8439 w czystym Verum zweryfikowany w interpreterze; natywny AOT dzieli powyższe ograniczenie obniżania spakowanych tablic z ChaCha20 i Poly1305. |
| X25519 | Interpreter | Wyprowadzanie klucza publicznego i uzgadnianie klucza odtwarzają wektory RFC 7748 ze źródeł i zserializowanego kodu bajtowego. Natywna operacja skalarna implementuje drabinkę Montgomery'ego; natywne kompilacje metod publicznych mogą nadal napotykać limity obniżania tablic o stałym rozmiarze. |
| ML-KEM | Czysty Verum | FIPS 203 ML-KEM-512 / 768 / 1024 zaimplementowany w czystym Verum (`core/security/pq/ml_kem.vr`) nad SHA-3 / SHAKE z arytmetyką NTT i dekapsulacją z niejawnym odrzucaniem. |
| ML-DSA | Czysty Verum | FIPS 204 ML-DSA-44 / 65 / 87 zaimplementowany w czystym Verum (`core/security/pq/ml_dsa.vr`) z podpisywaniem z losowym zabezpieczeniem (hedged signing) i weryfikacją. |
| SLH-DSA (SPHINCS+) | Czysty Verum | FIPS 205 wszystkie 12 zestawów parametrów (SHA-2 i SHAKE, `s`/`f`) zaimplementowane w czystym Verum (`core/security/pq/sphincs_plus.vr`) z iteracyjnym treehash. |
| BLS12-381 | Czysty Verum | 32-bitowa arytmetyka Montgomery'ego CIOS, wieża `F_{p^2} -> F_{p^6} -> F_{p^12}`, dekompresja punktów, optymalne parowanie Ate, parowanie wielokrotne (multi-pairing), dwuliniowość, hash-to-curve SSWU RFC 9380, podpisy IETF draft-05, agregacja oraz progowe łączenie Shamira (`core/security/ecc/bls12_381.vr`); działa natywnie na Poziomie 1 AOT i Poziomie 0 bez libc poza udokumentowanym ABI systemu operacyjnego. |
| Halo2 + KZG10 & STARK + FRI | Czysty Verum | Silnik Plonkish + KZG10 w czystym Verum nad BLS12-381 (`core/security/zk/halo2/engine.vr`) oraz silnik STARK + FRI nad ciałami Goldilocks/BabyBear/Mersenne31/niestandardowymi (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Czysty Verum | Podpisy RFC 8032 w `core/security/ecc/ed25519.vr` (współdzielone z ECVRF). |
| P-256 (ECDSA + ECDHE) | Czysty Verum | Arytmetyka krzywej NIST P-256 FIPS 186-4, ECDH oraz ECDSA w `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Czysty Verum | Weryfikacja (`core/security/sig/rsa.vr`) oraz szyfrowanie OAEP (`core/security/encrypt/rsa_oaep.vr`) w czystym Verum. |
| AES-GCM-SIV | Częściowy | AEAD odporny na niewłaściwe użycie wartości nonce. |

## Cytowanie {#citations}

Przy cytowaniu tej biblioteki w artykule naukowym lub raporcie z audytu użyj:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Implementacje są zgodne z:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
