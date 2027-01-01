---
sidebar_position: 1
title: "security — vue d'ensemble"
description: "Primitives de sécurité de Verum — cryptographie, PKI, vérification de la chaîne logistique, étiquettes de classification à l'exécution, régions, contrôle de permissions, identité de charge de travail et secrets."
status: partial
status_detail: "Couvre l'Anneau 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), l'Anneau 5 (sécurité de domaine) et l'Anneau 5.5 (clients d'intégration). Les suites de conformité de l'interpréteur réussissent pour aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, les primitives d'authentification (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, les sous-modules x509 (dont ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa et encrypt.rsa_oaep, avec une couverture partielle mesurée pour kdf.argon2 (suites rapides), sigstore.rekor, util.zeroize et webauthn.types ; x509 validity_test, zk.stark.verifier et la parité AOT native nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/fr/docs/stdlib/security/overview"
---

# `core.security` — vue d'ensemble {#core-security-overview}

**Anneau 1.5 (`byte-primitive`) / Anneau 5 (`domain`) / Anneau 5.5 (`integration-client`) — Bibliothèque de sécurité consolidée en Verum pur**

La sous-arborescence `core.security` constitue la couche de sécurité
consolidée de Verum. Il n'existe ni piles cryptographiques parallèles ni
enveloppes C FFI de contournement : TLS 1.3, QUIC, SPIFFE, WebAuthn, Sigstore,
TUF et les jetons applicatifs reposent tous sur les mêmes implémentations en
Verum pur.

Les primitives au niveau octet sans dépendances à des politiques de confiance
résident sous cette sous-arborescence dans l'Anneau 1.5 (`core.hash`,
`core.mac`, `core.random`, `core.subtle`), tandis que les algorithmes
cryptographiques purs à l'intérieur de `core.security` (`cipher`, `aead`,
`ecc`, `kdf.hkdf`, `kdf.pbkdf2`) siègent également dans l'Anneau 1.5 afin que
`core.net` et `core.cog` puissent les consommer sans dépendances ascendantes.
Les clients réseau (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) se trouvent dans l'Anneau 5.5 au-dessus de
`core.net`.

## Principes de conception {#design-principles}

### 1. Une couche horizontale unique, zéro duplication {#1-single-horizontal-layer-zero-duplication}

Les primitives cryptographiques résident en un seul endroit et sont partagées
entre les protocoles et le code utilisateur. Lorsque QUIC scelle un paquet, il
appelle la même fonction `core.security.aead.chacha20_poly1305` que celle
utilisée par TLS 1.3 et le chiffrement des jetons applicatifs.

### 2. Clés et nonces de taille fixe {#2-fixed-size-keys-and-nonces}

Les types de clés et de nonces sont des tableaux d'octets de taille fixe :
`AesKey128` est `[Byte; 16]`, `AesKey256` est `[Byte; 32]`, `ChaChaKey` est
`[Byte; 32]`, et les nonces AEAD sont `[Byte; 12]`. Des clés ou nonces mal
dimensionnés échouent dès la vérification des types plutôt que de tronquer
silencieusement ou de paniquer à l'exécution.

### 3. Temps constant par construction {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Les primitives de cette couche sont implémentées en Verum pur et structurées
au niveau source pour éviter les fuites temporelles dépendantes des secrets :

- aucun branchement de flot de contrôle dépendant d'un secret ;
- aucun accès mémoire indexé par un secret (à l'exception notée des tables de
  consultation S-box d'AES — voir
  [`cipher`](/fr/docs/stdlib/security/cipher#side-channels)) ;
- bornes d'itération fixes ;
- comparaisons sûres vis-à-vis des canaux temporels via
  [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle).

Tous les algorithmes cryptographiques se compilent directement via VBC et
l'abaissement natif LLVM sans bibliothèques C externes ni adaptateurs séparés
d'accélération matérielle. La vérification automatique par le compilateur de la
génération de code en temps constant n'est pas encore activée ; voir
[`core.subtle`](/fr/docs/stdlib/subtle).

### 4. Conformité aux standards {#4-standards-aligned}

Les implémentations suivent les standards publiés et les vecteurs de test à
réponses connues (le statut d'exécution par algorithme à travers l'interpréteur
et l'AOT est résumé dans [Statut à l'exécution](#runtime-status)) :

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (journaux de certificats / de transparence), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Carte des modules {#module-map}

```text
# Primitives d'octets de l'Anneau 1.5 sous core.security :
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — CSPRNG sûr vs PRNG déterministe     (stdlib/random)
#   core/subtle/  — comparaison en temps constant, mise à zéro (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Anneau 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Anneau 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Anneau 5)
├── cipher/
│   ├── aes.vr              — chiffrement par blocs AES-128 / AES-256 (Anneau 1.5)
│   └── chacha20.vr         — chiffrement par flot ChaCha20 (Anneau 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Anneau 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Anneau 1.5)
├── ecc/
│   ├── ed25519.vr          — signatures Ed25519 (RFC 8032, Anneau 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Anneau 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Anneau 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Anneau 1.5)
│   └── bls12_381.vr        — couplages BLS12-381, signatures agrégées et à seuil (Anneau 1.5)
├── sig/
│   └── rsa.vr              — vérification RSASSA-PKCS1-v1_5 et RSA-PSS (Anneau 5)
├── encrypt/
│   └── rsa_oaep.vr         — chiffrement à clé publique RSA-OAEP (Anneau 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Anneau 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Anneau 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Anneau 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 sur BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — preuves transparentes STARK + FRI (air, prover, verifier, engine)
├── x509/                   — certificats DER X.509, extensions, validation de chaîne/chemin,
│                             magasin de confiance, SPKI, SCT, clients et vérificateur CRL/OCSP (Anneau 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) et TOTP (RFC 6238)
├── password_hash.vr        — format modulaire PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — jetons aléatoires cryptographiques (URL-safe, hex, numérique)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — arbre de Merkle binaire RFC 6962 et preuves d'inclusion
├── transparency_log.vr     — journal de transparence en ajout seul, points de contrôle, preuves de cohérence (Anneau 5.5)
├── provenance.vr           — enveloppes DSSE, déclarations in-toto, attestations SLSA Build L3
├── tuf/                    — The Update Framework (client, dépôt, vérification de rôles ; Anneau 5.5)
├── sigstore/               — vérification de signature sans clé (Fulcio, Rekor, points de contrôle ; Anneau 5.5)
├── webauthn/               — cérémonies d'enregistrement et d'authentification FIDO2 / WebAuthn
├── oidc.vr                 — découverte OpenID Connect, cache JWKS, vérification de jetons (Anneau 5.5)
├── spiffe/
│   ├── id.vr               — analyse d'URI SPIFFE (Anneau 5)
│   ├── svid.vr             — types X.509-SVID et JWT-SVID (Anneau 5)
│   └── workload_api.vr     — client SPIRE Workload API (Anneau 5.5)
├── secrets/
│   ├── core_protocol.vr    — protocole SecretStore (Anneau 5.5)
│   ├── aws.vr              — client AWS Secrets Manager (Anneau 5.5)
│   ├── gcp.vr              — client GCP Secret Manager (Anneau 5.5)
│   └── vault.vr            — client HashiCorp Vault KV v2 (Anneau 5.5)
├── aws_credentials.vr      — matériel d'identifiants partagé AWS IAM / STS (Anneau 5)
├── permission.vr           — contrôle du routeur de permissions à l'exécution (`PermissionScope`, `check_permission`)
├── labels.vr               — étiquettes de classification à l'exécution (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — modèle de calcul de régions de Tofte-Talpin
```

Le chapeau `core.security` réexporte `Sha256`, `Sha1`, `Blake3`, `blake3`,
`blake3_keyed`, `blake3_derive_key`, `HmacSha256`, `hmac_sha256`,
`hkdf_extract_sha256`, `hkdf_expand_sha256`, `hkdf_sha256`, `HkdfError`,
`constant_time_eq` et `constant_time_compare`.

## Choisir un module de sécurité {#choosing-a-security-module}

| Besoin | Module(s) | Ring | Page dédiée |
| --- | --- | --- | --- |
| Chiffrement authentifié (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Dérivation de clés et hachage de mots de passe (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Signatures numériques et échange de clés (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM et signatures post-quantiques (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Post-quantique](./pq) |
| Preuves à divulgation nulle de connaissance (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Divulgation nulle](./zk) |
| Jetons, MFA, WebAuthn, HPKE, Merkle et chaîne logistique (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Primitives d'authentification](./auth-primitives) |
| Identité de charge de travail (SVID SPIFFE / SPIRE) et gestionnaires de secrets cloud | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Secrets](./secrets) |
| Contrôles de permissions à l'exécution, étiquettes IFC et durées de vie de régions | `core.security.{permission, labels, regions}` | Ring 5 | [Capacités](./capabilities) · [Étiquettes](./labels) · [Régions](./regions) |

## Démarrage rapide {#quick-start}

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

## Carte de la documentation {#documentation-map}

### Primitives cryptographiques {#cryptographic-primitives}

- [**`kdf`**](/fr/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC et Argon2id
- [**`cipher`**](/fr/docs/stdlib/security/cipher) — AES-128 / AES-256 et ChaCha20
- [**`aead`**](/fr/docs/stdlib/security/aead) — AES-GCM et ChaCha20-Poly1305
- [**`ecc`**](/fr/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF et BLS12-381
- [**`pq`**](/fr/docs/stdlib/security/pq) — ML-KEM, ML-DSA et SLH-DSA (SPHINCS+)
- [**`zk`**](/fr/docs/stdlib/security/zk) — Halo2 + KZG10 et STARK + FRI

### Authentification, jetons et primitives de plus haut niveau {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/fr/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, `password_hash` PHC (PBKDF2 + Argon2id), HPKE et preuves de Merkle

### Sous ce module — primitives d'octets {#below-this-module-byte-primitives}

- [**`core.hash`**](/fr/docs/stdlib/hash) — condensats regroupés par garantie : checksum / fast / crypto / legacy
- [**`core.mac`**](/fr/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} et Poly1305
- [**`core.random`**](/fr/docs/stdlib/random) — CSPRNG sûr vs PRNG déterministe
- [**`core.subtle`**](/fr/docs/stdlib/subtle) — comparaison en temps constant et mise à zéro volatile

### Identité, secrets et politiques {#identity-secrets-and-policy}

- [**`spiffe`**](/fr/docs/stdlib/security/spiffe) — identité de charge de travail (SPIFFE / SPIRE)
- [**`secrets`**](/fr/docs/stdlib/security/secrets) — backends de secrets AWS, GCP et Vault
- [**`capabilities`**](/fr/docs/stdlib/security/capabilities) — `core.security.permission`, capacités au niveau valeur et frontières des annotations du compilateur
- [**`labels`**](/fr/docs/stdlib/security/labels) — étiquettes de classification à l'exécution et comparaisons de flux
- [**`regions`**](/fr/docs/stdlib/security/regions) — modèle de calcul de régions de Tofte-Talpin

## Couverture des suites cryptographiques TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Chaque suite cryptographique TLS 1.3 négociée par QUIC se compose directement
à partir des primitives de l'Anneau 1.5 :

| Suite cryptographique | Hachage | KDF | AEAD | Échange de clés |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/fr/docs/stdlib/hash) | [`hkdf_sha256`](/fr/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/fr/docs/stdlib/hash) | [`hkdf_sha384`](/fr/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/fr/docs/stdlib/hash) | [`hkdf_sha256`](/fr/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |

*(L'ECDHE NIST P-256 est également négocié via `NamedGroup.Secp256r1` ; l'hybride post-quantique `X25519MLKEM768` peut être composé manuellement avec [`ml_kem`](/fr/docs/stdlib/security/pq) de l'Anneau 5 + `x25519` + `hkdf_sha256`, et n'est pas encore intégré dans la négociation de `core.net.tls13`.)*

## Modèle de menaces et frontières {#threat-model-and-boundaries}

- **Compromission du point de terminaison.** La cryptographie en processus ne
  peut pas protéger contre un hôte compromis ou un vidage mémoire du processus.
  Stockez les clés racines dans des backends KMS/HSM externes via
  [`secrets`](/fr/docs/stdlib/security/secrets).
- **Canaux auxiliaires physiques.** Les attaques par consommation électrique,
  rayonnement électromagnétique et injection de fautes sortent du périmètre
  logiciel.
- **Clés et nonces à usage unique.** Ne réutilisez jamais une clé Poly1305 ni
  une paire AEAD `(key, nonce)`.
- **Source d'entropie.** L'aléa cryptographique doit provenir de
  [`core.random.secure`](/fr/docs/stdlib/random), jamais de
  `core.random.deterministic`.

## Statut à l'exécution {#runtime-status}

| Primitive | Statut | Notes |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Partiel | Verum pur ; `Sha256.digest` correspond aux vecteurs FIPS 180-4 sous l'interpréteur. L'exécution AOT native présente des limitations de représentation sur les tableaux fixes et nécessite une validation distincte par algorithme ; voir [`core.hash`](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum pur | Éponge Keccak-f[1600] en Verum pur prenant en charge `Sha3_256`, `Sha3_512`, `Shake128` et `Shake256` (partagée avec ML-KEM, ML-DSA et SLH-DSA). |
| SHA-1 (hérité) | Interpréteur | Verum pur (`core.hash.legacy.sha1`) ; interopérabilité avec les protocoles hérités uniquement. |
| BLAKE3 | Interpréteur | Verum pur (`core.hash.crypto.blake3`) ; modes sans clé, à clé, KDF et XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Partiel | Verum pur ; `hmac_sha256` passe les vecteurs RFC 4231 sous l'interpréteur ; l'AOT natif nécessite une validation distincte. Voir [HMAC](/fr/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Partiel / Verum pur | Verum pur à travers `hkdf.vr`, `pbkdf2.vr` et `argon2.vr` (Argon2id RFC 9106 + BLAKE2b) ; voir [`kdf`](/fr/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (chiffrement par blocs) | Deux niveaux | Référence en Verum pur vérifiée contre les vecteurs FIPS 197 C.1 / C.3 sous l'interpréteur et en AOT. |
| AES-GCM | Interpréteur | Chemin à nonce de 12 octets vérifié sous l'interpréteur ; l'AOT natif rencontre actuellement des limitations d'abaissement de champs sur tableaux d'octets compactés. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpréteur | Implémentations RFC 8439 en Verum pur vérifiées sous l'interpréteur ; l'AOT natif partage les limitations d'abaissement sur tableaux compactés. |
| Ed25519 / P-256 / ECVRF / X25519 | Verum pur + intrinsèque X25519 | Ed25519, P-256 et ECVRF sont en Verum pur dans `core/security/ecc/` ; X25519 délègue la multiplication scalaire à `@intrinsic("verum.x25519.scalar_mult")` et reproduit les vecteurs RFC 7748 sous l'interpréteur. |
| BLS12-381 | Verum pur | Arithmétique de Montgomery CIOS en Verum pur, tour `F_{p^2} → F_{p^6} → F_{p^12}`, couplage d'Ate optimal, hachage vers la courbe SSWU RFC 9380, agrégation et combinaison à seuil de Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Partiel | La vérification (`core/security/sig/rsa.vr`) dispose d'une couverture partielle sur les deux niveaux ; le chiffrement OAEP réside dans `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Verum pur | Implémentations FIPS 203, FIPS 204 et FIPS 205 en Verum pur sous `core/security/pq/`. |
| Halo2 + KZG10 et STARK + FRI | Verum pur | Moteurs en Verum pur sous `core/security/zk/halo2/` et `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partiel | Modules en Verum pur sous `core/security/` ; les suites de conformité de l'interpréteur réussissent pour les sous-modules `x509` (dont `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` et `provenance`, tandis que `sigstore/rekor`, `webauthn/types` et `x509/validity_test` restent non vérifiés. |
| Labels / JWT / Primitives d'authentification | Partiel | Les suites de conformité de l'interpréteur réussissent pour `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` et `regions` ; la parité AOT native nécessite une validation séparée. |

## Voir aussi {#see-also}

- [Guide de sécurité](/fr/docs/guides/security) — pratiques de sécurité applicative
- [Sûreté mémoire CBGR](/fr/docs/language/cbgr) — modèle de références à trois niveaux
- [Contrats et vérification](/fr/docs/verification/contracts) — annotations formelles de contrats
- [`core.net`](/fr/docs/stdlib/net) — consommateurs TLS 1.3, QUIC et HTTP/3
