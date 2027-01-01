---
sidebar_position: 1
title: "security — przegląd"
description: "Prymitywy bezpieczeństwa języka Verum — kryptografia, PKI, weryfikacja łańcucha dostaw, znaczniki klasyfikacji w czasie wykonania, regiony, bramkowanie uprawnień, tożsamość obciążeń oraz sekrety."
status: partial
status_detail: "Obejmuje Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (bezpieczeństwo domenowe) oraz Ring 5.5 (klienci integracyjni). Zestawy testów zgodności w interpreterze przechodzą dla aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, prymitywów uwierzytelniania (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, podmodułów x509 (w tym ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa oraz encrypt.rsa_oaep, ze zmierzonym częściowym pokryciem w kdf.argon2 (szybkie zestawy), sigstore.rekor, util.zeroize i webauthn.types; x509 validity_test, zk.stark.verifier oraz parytet natywnego AOT wymagają osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/pl/docs/stdlib/security/overview"
---

# `core.security` — przegląd {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Skonsolidowana biblioteka bezpieczeństwa w czystym Verum**

Poddrzewo `core.security` to skonsolidowana warstwa bezpieczeństwa języka Verum.
Nie ma tu równoległych stosów kryptograficznych ani wstawek C FFI: TLS 1.3,
QUIC, SPIFFE, WebAuthn, Sigstore, TUF oraz tokeny na poziomie aplikacji
wszystkie budują na tych samych implementacjach w czystym Verum.

Prymitywy na poziomie bajtów bez zależności od polityk zaufania znajdują się
poniżej tego poddrzewa w Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), podczas gdy czyste algorytmy kryptograficzne wewnątrz
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) również
znajdują się w Ring 1.5, aby `core.net` i `core.cog` mogły z nich korzystać
bez zależności skierowanych w górę. Klienci sieciowi (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) znajdują się w Ring 5.5 powyżej `core.net`.

## Zasady projektowe {#design-principles}

### 1. Jedna warstwa pozioma, zero duplikacji {#1-single-horizontal-layer-zero-duplication}

Prymitywy kryptograficzne istnieją w jednym miejscu i są współdzielone między
protokołami a kodem użytkownika. Gdy QUIC pieczętuje pakiet, wywołuje to samo
`core.security.aead.chacha20_poly1305`, które jest używane przez TLS 1.3 oraz
szyfrowanie tokenów aplikacji.

### 2. Klucze i wartości nonce o stałym rozmiarze {#2-fixed-size-keys-and-nonces}

Typy kluczy i wartości nonce są tablicami bajtów o stałym rozmiarze:
`AesKey128` to `[Byte; 16]`, `AesKey256` to `[Byte; 32]`, `ChaChaKey` to
`[Byte; 32]`, a wartości nonce AEAD to `[Byte; 12]`. Klucze lub wartości nonce
o błędnym rozmiarze kończą się niepowodzeniem na etapie sprawdzania typów
zamiast cichego przycinania lub paniki w czasie wykonania.

### 3. Stałoczasowość z konstrukcji {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Prymitywy w tej warstwie są zaimplementowane w czystym Verum i ustrukturyzowane
na poziomie kodu źródłowego tak, aby unikać przecieków czasowych zależnych od
sekretu:

- brak rozgałęzień przepływu sterowania zależnych od sekretu;
- brak odczytów pamięci indeksowanych sekretem (z odnotowanym wyjątkiem tablic
  przeglądowych S-box dla AES — zobacz
  [`cipher`](/pl/docs/stdlib/security/cipher#side-channels));
- stałe granice iteracji;
- porównania bezpieczne czasowo przez
  [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle).

Wszystkie algorytmy kryptograficzne kompilują się bezpośrednio przez VBC oraz
natywne obniżanie LLVM bez zewnętrznych bibliotek C ani osobnych wstawek
akceleracji sprzętowej. Automatyczna weryfikacja generacji kodu stałoczasowego
wymuszana przez kompilator nie jest jeszcze włączona; zobacz
[`core.subtle`](/pl/docs/stdlib/subtle).

### 4. Zgodność ze standardami {#4-standards-aligned}

Implementacje podążają za opublikowanymi standardami i wektorami testowymi ze
znaną odpowiedzią (stan wykonania dla poszczególnych algorytmów na poziomach
interpretera i AOT podsumowano w sekcji [Stan w czasie wykonania](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Dzienniki certyfikatów / przejrzystości), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Mapa modułu {#module-map}

```text
# Prymitywy bajtowe Ring 1.5 poniżej core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — bezpieczny CSPRNG vs deterministyczny PRNG (stdlib/random)
#   core/subtle/  — porównania stałoczasowe, zerowanie  (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — szyfr blokowy AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — szyfr strumieniowy ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — podpisy Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — parowania BLS12-381, podpisy zagregowane i progowe (Ring 1.5)
├── sig/
│   └── rsa.vr              — weryfikacja RSASSA-PKCS1-v1_5 i RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — szyfrowanie kluczem publicznym RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 nad BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — przejrzyste dowody STARK + FRI (air, prover, verifier, engine)
├── x509/                   — certyfikaty DER X.509, rozszerzenia, walidacja łańcucha/ścieżki,
│                             magazyn zaufania, SPKI, SCT, klienci i weryfikator CRL/OCSP (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) i TOTP (RFC 6238)
├── password_hash.vr        — modularny format PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — kryptograficzne losowe tokeny (URL-safe, hex, numeryczne)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — binarne drzewo Merkle'a RFC 6962 i dowody włączenia
├── transparency_log.vr     — dziennik przejrzystości append-only, punkty kontrolne, dowody spójności (Ring 5.5)
├── provenance.vr           — koperty DSSE, deklaracje in-toto, atestacje SLSA Build L3
├── tuf/                    — The Update Framework (klient, repozytorium, weryfikacja ról; Ring 5.5)
├── sigstore/               — weryfikacja podpisywania bezkluczowego (Fulcio, Rekor, punkty kontrolne; Ring 5.5)
├── webauthn/               — ceremonie rejestracji i uwierzytelniania FIDO2 / WebAuthn
├── oidc.vr                 — wykrywanie OpenID Connect, pamięć podręczna JWKS, weryfikacja tokenów (Ring 5.5)
├── spiffe/
│   ├── id.vr               — parsowanie URI SPIFFE (Ring 5)
│   ├── svid.vr             — typy X.509-SVID i JWT-SVID (Ring 5)
│   └── workload_api.vr     — klient SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — protokół SecretStore (Ring 5.5)
│   ├── aws.vr              — klient AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — klient GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — klient HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — współdzielony materiał poświadczeń AWS IAM / STS (Ring 5)
├── permission.vr           — bramkowanie uprawnień routera w czasie wykonania (`PermissionScope`, `check_permission`)
├── labels.vr               — znaczniki klasyfikacji w czasie wykonania (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — model rachunku regionów Toftego–Talpina
```

Moduł zbiorczy `core.security` reeksportuje `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` oraz
`constant_time_compare`.

## Wybór modułu bezpieczeństwa {#choosing-a-security-module}

| Potrzeba | Moduł(y) | Ring | Dedykowana strona |
| --- | --- | --- | --- |
| Szyfrowanie uwierzytelnione (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Wyprowadzanie kluczy i skróty haseł (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Podpisy cyfrowe i wymiana kluczy (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Postkwantowe KEM i podpisy (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Kryptografia postkwantowa](./pq) |
| Dowody z wiedzą zerową (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Dowody wiedzy zerowej](./zk) |
| Tokeny, MFA, WebAuthn, HPKE, Merkle i łańcuch dostaw (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Prymitywy uwierzytelniania](./auth-primitives) |
| Tożsamość obciążeń (SVID-y SPIFFE / SPIRE) i chmurowe magazyny sekretów | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Sekrety](./secrets) |
| Bramkowanie uprawnień w czasie wykonania, etykiety IFC i czasy życia regionów | `core.security.{permission, labels, regions}` | Ring 5 | [Zdolności](./capabilities) · [Etykiety](./labels) · [Regiony](./regions) |

## Szybki start {#quick-start}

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

## Mapa dokumentacji {#documentation-map}

### Prymitywy kryptograficzne {#cryptographic-primitives}

- [**`kdf`**](/pl/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC oraz Argon2id
- [**`cipher`**](/pl/docs/stdlib/security/cipher) — AES-128 / AES-256 oraz ChaCha20
- [**`aead`**](/pl/docs/stdlib/security/aead) — AES-GCM oraz ChaCha20-Poly1305
- [**`ecc`**](/pl/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF oraz BLS12-381
- [**`pq`**](/pl/docs/stdlib/security/pq) — ML-KEM, ML-DSA oraz SLH-DSA (SPHINCS+)
- [**`zk`**](/pl/docs/stdlib/security/zk) — Halo2 + KZG10 oraz STARK + FRI

### Uwierzytelnianie, tokeny i prymitywy wyższego poziomu {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/pl/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE oraz dowody Merkle'a

### Poniżej tego modułu — prymitywy bajtowe {#below-this-module-byte-primitives}

- [**`core.hash`**](/pl/docs/stdlib/hash) — skróty pogrupowane według gwarancji: checksum / fast / crypto / legacy
- [**`core.mac`**](/pl/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} oraz Poly1305
- [**`core.random`**](/pl/docs/stdlib/random) — bezpieczny CSPRNG vs deterministyczny PRNG
- [**`core.subtle`**](/pl/docs/stdlib/subtle) — porównania stałoczasowe i ulotne zerowanie pamięci

### Tożsamość, sekrety i polityki {#identity-secrets-and-policy}

- [**`spiffe`**](/pl/docs/stdlib/security/spiffe) — tożsamość obciążeń (SPIFFE / SPIRE)
- [**`secrets`**](/pl/docs/stdlib/security/secrets) — backendy sekretów AWS, GCP i Vault
- [**`capabilities`**](/pl/docs/stdlib/security/capabilities) — `core.security.permission`, zdolności na poziomie wartości oraz granice adnotacji kompilatora
- [**`labels`**](/pl/docs/stdlib/security/labels) — znaczniki klasyfikacji w czasie wykonania i porównania przepływu
- [**`regions`**](/pl/docs/stdlib/security/regions) — model rachunku regionów Toftego–Talpina

## Pokrycie zestawów szyfrów TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Każdy zestaw szyfrów TLS 1.3 negocjowany przez QUIC składa się bezpośrednio z
prymitywów Ring 1.5:

| Zestaw szyfrów | Skrót | KDF | AEAD | Wymiana kluczy |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/pl/docs/stdlib/hash) | [`hkdf_sha256`](/pl/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/pl/docs/stdlib/hash) | [`hkdf_sha384`](/pl/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/pl/docs/stdlib/hash) | [`hkdf_sha256`](/pl/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/pl/docs/stdlib/security/aead) | [`x25519`](/pl/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE jest również negocjowane poprzez `NamedGroup.Secp256r1`; postkwantową hybrydę `X25519MLKEM768` można złożyć ręcznie przy użyciu [`ml_kem`](/pl/docs/stdlib/security/pq) z Ring 5 + `x25519` + `hkdf_sha256`, i nie jest ona jeszcze podłączona do negocjacji w `core.net.tls13`.)*

## Model zagrożeń i granice {#threat-model-and-boundaries}

- **Kompromitacja punktu końcowego.** Kryptografia wewnątrzprocesowa nie chroni
  przed skompromitowanym hostem ani zrzutem pamięci procesu. Przechowuj klucze
  główne w zewnętrznych backendach KMS/HSM poprzez
  [`secrets`](/pl/docs/stdlib/security/secrets).
- **Fizyczne kanały boczne.** Ataki zasilania, EM oraz wstrzykiwania błędów
  znajdują się poza zakresem oprogramowania.
- **Klucze jednorazowe i wartości nonce.** Nigdy nie używaj ponownie klucza
  Poly1305 ani pary `(key, nonce)` AEAD.
- **Źródło entropii.** Losowość kryptograficzna musi pochodzić z
  [`core.random.secure`](/pl/docs/stdlib/random), nigdy z
  `core.random.deterministic`.

## Stan w czasie wykonania {#runtime-status}

| Prymityw | Status | Uwagi |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Partial | Czysty Verum; `Sha256.digest` jest zgodny z wektorami FIPS 180-4 w interpreterze. Natywne wykonanie AOT ma ograniczenia reprezentacji tablic o stałym rozmiarze i wymaga oddzielnej walidacji dla każdego algorytmu; zobacz [`core.hash`](/pl/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Pure Verum | Gąbka Keccak-f[1600] w czystym Verum wspierająca `Sha3_256`, `Sha3_512`, `Shake128` i `Shake256` (współdzielona z ML-KEM, ML-DSA oraz SLH-DSA). |
| SHA-1 (legacy) | Interpreter | Czysty Verum (`core.hash.legacy.sha1`); wyłącznie do interoperacyjności ze starszymi protokołami. |
| BLAKE3 | Interpreter | Czysty Verum (`core.hash.crypto.blake3`); tryby bezkluczowy, kluczowany, KDF oraz XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Partial | Czysty Verum; `hmac_sha256` przechodzi wektory RFC 4231 w interpreterze; natywne AOT wymaga oddzielnej walidacji. Zobacz [HMAC](/pl/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Partial / Pure Verum | Czysty Verum w `hkdf.vr`, `pbkdf2.vr` oraz `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); zobacz [`kdf`](/pl/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (szyfr blokowy) | Both tiers | Implementacja referencyjna w czystym Verum zweryfikowana względem wektorów FIPS 197 C.1 / C.3 w interpreterze i AOT. |
| AES-GCM | Interpreter | Ścieżka 12-bajtowego nonce zweryfikowana w interpreterze; natywne AOT napotyka obecnie ograniczenia obniżania pól spakowanych tablic bajtów. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | Implementacje RFC 8439 w czystym Verum zweryfikowane w interpreterze; natywne AOT współdzieli ograniczenia obniżania spakowanych tablic. |
| Ed25519 / P-256 / ECVRF / X25519 | Pure Verum + X25519 intrinsic | Ed25519, P-256 i ECVRF są zaimplementowane w czystym Verum w `core/security/ecc/`; X25519 deleguje mnożenie skalarne do `@intrinsic("verum.x25519.scalar_mult")` i odtwarza wektory RFC 7748 w interpreterze. |
| BLS12-381 | Pure Verum | Arytmetyka Montgomery'ego CIOS w czystym Verum, wieża `F_{p^2} → F_{p^6} → F_{p^12}`, optymalne parowanie Ate, hash-to-curve SSWU RFC 9380, agregacja oraz progowe łączenie Shamira (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Partial | Weryfikacja (`core/security/sig/rsa.vr`) posiada częściowe pokrycie dwupoziomowe; szyfrowanie OAEP znajduje się w `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Pure Verum | Implementacje FIPS 203, FIPS 204 i FIPS 205 w czystym Verum w `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | Silniki w czystym Verum w `core/security/zk/halo2/` oraz `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partial | Moduły w czystym Verum w `core/security/`; zestawy testów zgodności w interpreterze przechodzą dla podmodułów `x509` (w tym `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` oraz `provenance`, natomiast `sigstore/rekor`, `webauthn/types` i `x509/validity_test` pozostają niezweryfikowane. |
| Labels / JWT / Prymitywy uwierzytelniania | Partial | Zestawy testów zgodności w interpreterze przechodzą dla `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` oraz `regions`; parytet natywnego AOT wymaga osobnej walidacji. |

## Zobacz także {#see-also}

- [Przewodnik bezpieczeństwa](/pl/docs/guides/security) — praktyki bezpieczeństwa aplikacji
- [Bezpieczeństwo pamięci CBGR](/pl/docs/language/cbgr) — trójpoziomowy model referencji
- [Kontrakty i weryfikacja](/pl/docs/verification/contracts) — formalne adnotacje kontraktów
- [`core.net`](/pl/docs/stdlib/net) — konsumenci TLS 1.3, QUIC i HTTP/3
