---
sidebar_position: 1
title: "security — vue d'ensemble"
description: "Primitives de sécurité de Verum — cryptographie, étiquettes de classification à l'exécution, régions, capacités, identité, secrets. Bibliothèque unifiée de niveau industriel."
locale: "fr"
canonicalId: "stdlib/security/overview"
canonicalSha256: "3caaa60273ceff8b"
slug: "/fr/docs/stdlib/security/overview"
---

# `core.security` — vue d’ensemble {#core-security-overview}

La sous-arborescence `core.security` constitue la couche de sécurité consolidée de Verum. Elle inclut des étiquettes de classification à l’exécution ainsi que des comparaisons explicites de flux ; les applications décident de la manière d’appliquer ces comparaisons. Il n’existe ni piles cryptographiques parallèles ni enveloppes FFI de contournement — la couche située sous TLS, QUIC, SPIFFE, les jetons gRPC et les jetons AEAD de niveau applicatif est **exactement le même code**.

## Principes de conception {#design-principles}

### 1. Une couche horizontale unique, zéro duplication {#1-single-horizontal-layer-zero-duplication}

La décision architecturale directrice : les primitives cryptographiques résident une seule fois, dans `core.security`, et sont consommées par chaque protocole. Lorsqu’un paquet QUIC a besoin d’AEAD, il appelle la même fonction `aead.chacha20_poly1305` que celle utilisée par la couche d’enregistrement de TLS 1.3, et la même que l’application elle-même peut utiliser pour sceller un cookie.

Si vous ressentez le besoin d’envelopper une autre bibliothèque cryptographique « juste pour ce cas d’usage », c’est un bogue. Ouvrez un ticket.

### 2. Clés et nonces typés par raffinement {#2-refinement-typed-keys-and-nonces}

Tous les types de clés et de nonces sont des tableaux d’octets de taille fixe. `AesKey128` est `[Byte; 16]`, `AesKey256` est `[Byte; 32]`, `ChaChaKey` est `[Byte; 32]`, et chaque nonce AEAD est `[Byte; 12]` (convention RFC 8446 / RFC 9001). Des clés ou nonces mal dimensionnés constituent une **erreur de type**, et non une condition à l’exécution. Les bogues de réutilisation de nonce qui hantent les API de chiffrement dans d’autres écosystèmes deviennent structurellement plus difficiles à écrire.

### 3. Temps constant par construction — avec accélération matérielle pour les performances {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Chaque primitive de cette couche est à temps constant au niveau algorithmique. Les implémentations de référence n’utilisent :

- aucun branchement dépendant des données sur des données secrètes ;
- aucun accès mémoire indexé par des octets secrets (à l’exception notable d’AES, qui utilise des recherches dans une S-box — voir [`cipher`](/fr/docs/stdlib/security/cipher#side-channels)) ;
- uniquement des itérations à nombre fixe ;
- des comparaisons à temps constant via [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle).

Pour le débit en production, chaque chemin critique dispose d’un point de substitution `@cfg(feature = "crypto-accel")` qui se lie aux primitives matérielles (AES-NI, VAES-512, SHA-NI, PCLMULQDQ, ARMv8 Crypto Extensions). Le code de référence reste disponible et fait l’objet de tests différentiels contre le chemin accéléré via des tests basés sur les propriétés dans `vcs/specs/L1-core/security/`.

### 4. Orientée production, alignée sur les standards {#4-production-first-standards-aligned}

Les standards algorithmiques définissent le comportement attendu et les vecteurs de test. Faire correspondre ces vecteurs dans Verum exige une exécution réussie de l’API et du backend spécifiques ; voir le [statut d’exécution](#runtime-status) pour les limitations connues.

- FIPS 180-4 (famille SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA post-quantique)
- RFC 2104 (HMAC), 4231 (vecteurs de test HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — fonction aléatoire vérifiable)
- IETF draft-irtf-cfrg-bls-signature (signatures BLS12-381 + agrégation à seuil)
- IETF draft-irtf-cfrg-pairing-friendly-curves (figement des paramètres BLS12-381)
- Spécification BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Spécification Halo2 (Zcash Foundation, fondée sur Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Carte des modules {#module-map}

L’arborescence ci-dessous correspond exactement à `core/security/` — chaque nom de fichier est lié à une page de documentation dédiée.

```
# Les condensats, MAC, sources d'entropie et primitives à temps constant ne sont PAS ici :
# ce sont des calculs sur des octets qui ne dépendent que de `core`, et ils résident
# sous ce module afin qu'un filtre de Bloom puisse obtenir un hachage sans
# dépendre de la pile cryptographique.
#
#   core/hash/    — somme de contrôle / rapide / crypto / hérité (voir : stdlib/hash)
#   core/mac/     — HMAC, Poly1305                                (voir : stdlib/mac)
#   core/random/  — sécurisé vs déterministe                      (voir : stdlib/random)
#   core/subtle/  — comparaison à temps constant, mise à zéro     (voir : stdlib/subtle)
#
# Ce qui reste ci-dessous est ce qui raisonne véritablement sur la confiance.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — chiffrement par blocs AES-128 / AES-256
│   └── chacha20.vr     — chiffrement par flot ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — signatures Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — ECDH Curve25519 (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — courbe de couplage BLS12-381, signatures à seuil + agrégées
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 jeux de paramètres
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (style Plonk sur BLS12-381)
│   │   ├── circuit.vr  —   DSL de circuit (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS universel + cérémonie
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (résistant PQ, configuration transparente)
│       ├── air.vr      —   DSL AIR (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — analyse d'URI SPIFFE
│   ├── svid.vr         — types X.509-SVID + JWT-SVID
│   └── workload_api.vr — client SPIRE
├── secrets/
│   ├── core_protocol.vr — abstraction de backend de secrets
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — étiquettes de classification à l'exécution
└── regions.vr          — isolation par régions
```

## Carte de la documentation {#documentation-map}

### Primitives cryptographiques {#cryptographic-primitives}

- [**`kdf`**](/fr/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/fr/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/fr/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/fr/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (couplage + signatures à seuil)
- [**`pq`**](/fr/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ post-quantique
- [**`zk`**](/fr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) et STARK + FRI (sécurité PQ)

### Sous ce module — primitives sur octets, pas de politique de sécurité {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/fr/docs/stdlib/hash) — condensats regroupés par garantie : somme de contrôle / rapide / crypto / hérité
- [**`core.mac`**](/fr/docs/stdlib/mac) — famille HMAC-SHA + Poly1305
- [**`core.random`**](/fr/docs/stdlib/random) — sécurisé (CSPRNG) vs déterministe (reproductible)
- [**`core.subtle`**](/fr/docs/stdlib/subtle) — comparaison à temps constant, mise à zéro

### Identité, secrets, politique {#identity-secrets-policy}

- [**`spiffe`**](/fr/docs/stdlib/security/spiffe) — identité de charge de travail (SPIFFE/SPIRE)
- [**`secrets`**](/fr/docs/stdlib/security/secrets) — backends de secrets cloud / Vault
- [**`labels`**](/fr/docs/stdlib/security/labels) — étiquettes à l’exécution et comparaisons de flux
- [**`regions`**](/fr/docs/stdlib/security/regions) — isolation par régions
- [**`capabilities`**](/fr/docs/stdlib/security/capabilities) — restrictions par capacités et limitations des annotations

## Couverture des suites cryptographiques TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Cette matrice constitue la justification concrète de l’affirmation d’une « couche horizontale unique ». Chaque suite cryptographique TLS 1.3 négociée par QUIC est implémentable à partir des seuls modules de cette sous-arborescence.

| Suite cryptographique | Hachage | KDF | AEAD | KEX |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/fr/docs/stdlib/hash) | [`hkdf_sha256`](/fr/docs/stdlib/security/kdf) | [`aes_gcm-128`](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/fr/docs/stdlib/hash) | [`hkdf_sha384`](/fr/docs/stdlib/security/kdf) | [`aes_gcm-256`](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/fr/docs/stdlib/hash) | [`hkdf_sha256`](/fr/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/fr/docs/stdlib/security/aead) | [`x25519`](/fr/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (hybride PQ) | — | — | — | [`x25519`](/fr/docs/stdlib/security/ecc) + [`ml_kem-768`](/fr/docs/stdlib/security/pq) |

:::caution{title="Ce que cette matrice garantit, et ce qu'elle ne garantit pas"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` et `STARK` sont
implémentés en Verum pur sans couche intermédiaire C externe ni intrinsèques
non enregistrées. La conformité protocolaire de bout en bout requiert toujours
une validation distincte par algorithme et par niveau d’exécution ; consultez
le tableau ci-dessous pour le statut actuel par primitive et par niveau.

:::

## Modèle de menace et ce que cette couche NE couvre PAS {#threat-model-and-what-the-layer-does-not-cover}

- **Compromission du point de terminaison.** Si le processus a été compromis, rien dans cette bibliothèque n’empêche le vol de clés. Utilisez des magasins de clés matériels pour les clés de grande valeur (KMS de plateforme, HSM via [`secrets`](/fr/docs/stdlib/security/secrets)).

- **Canaux auxiliaires physiques.** L’analyse de consommation électrique, les émanations électromagnétiques et les attaques acoustiques sont hors du périmètre. Si vous avez besoin d’une résistance à ce type d’attaques, exécutez vos secrets dans un TEE (Intel SGX / TDX, AMD SEV-SNP, ARM CCA). La discipline à temps constant de la bibliothèque protège uniquement contre les canaux auxiliaires *temporels*.

- **Cassures cryptanalytiques.** Lorsqu’une primitive est cassée, l’atténuation prévue par la bibliothèque consiste à signaler sa dépréciation par un avertissement à la compilation dès la version suivante et à fournir un chemin de migration. Les protocoles en aval disposant de configurations publiques (négociation de suite cryptographique TLS 1.3) retirent la primitive cassée de leurs valeurs par défaut tout en la laissant disponible sous un indicateur d’activation explicite.

- **Mauvais usage des clés à usage unique.** La sécurité de Poly1305 repose sur le fait que la clé MAC est utilisée **exactement une fois**. La construction [`aead`](/fr/docs/stdlib/security/aead) dérive une nouvelle clé Poly1305 à partir de ChaCha20 pour chaque message — suivez le même schéma si vous concevez un mécanisme sur mesure.

- **Générateur aléatoire faible.** Tout l’aléa de cette bibliothèque provient du CSPRNG de la plateforme (`getrandom(2)`, `arc4random_buf`, `BCryptGenRandom`). Ne fournissez JAMAIS vos propres octets « aléatoires » à moins qu’ils ne proviennent d’un CSPRNG audité.

## Relations avec les autres documentations Verum {#relationship-to-other-verum-docs}

- **[guides/security](/fr/docs/guides/security)** — le guide pratique de haut niveau : ce que Verum empêche par construction et ce qui exige la discipline du programmeur.
- **[language/cbgr](/fr/docs/language/cbgr)** — sûreté mémoire.
- **[verification/contracts](/fr/docs/verification/contracts)** — contrats formels sur les fonctions cryptographiques (raffinement à temps constant, invariants de non-réutilisation de nonce en cours de développement).
- **[stdlib/net](/fr/docs/stdlib/net)** — la couche d’enregistrement TLS 1.3, QUIC et HTTP/3 consomment tous les primitives présentées ici.

## Statut d’exécution {#runtime-status}

| Primitive | Statut | Notes |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | ⚠️ Partiel | La finalisation sous l’interpréteur de SHA-256 échoue lors de l’indexation d’un résultat d’octets gros-boutiste inféré. L’exécution native des condensats présente également des limitations liées à la représentation des tableaux. Chaque algorithme et chaque backend nécessite une validation séparée ; voir les [limitations d’exécution du hachage](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-1 (hérité) | ⚠️ Interpréteur uniquement | Même profil et même défaut : `abc` donne `a9993e36…` sous l’interpréteur, `0x0` dans `Sha1.update` en AOT. |
| BLAKE3 | ⚠️ Interpréteur uniquement | Même profil et même défaut : `abc` donne `6437b3ac…` sous l’interpréteur, `0x0` dans `Blake3.update` en AOT. |
| HMAC-SHA-{256,384,512} | ⚠️ Partiel | HMAC-SHA-256 finalise les états SHA-256 affectés. Cette dépendance empêche toute garantie générale de prise en charge par l’interpréteur ; l’exécution native présente également des limitations d’accès aux tableaux. Voir [HMAC](/fr/docs/stdlib/mac#hmac) pour le périmètre exact. |
| HKDF-SHA-{256,384,512} | ⚠️ Partiel | HKDF-SHA-256 dépend de HMAC-SHA-256 et du finaliseur SHA-256 affecté. Une dérivation réussie nécessite des vérifications d’exécution distinctes pour chaque variante et chaque backend ; voir [HKDF](/fr/docs/stdlib/security/kdf). |
| AES-128 (chiffrement par blocs) | ✅ Production | Référence + point de raccordement AES-NI / ARMv8. Vérifié par rapport au vecteur FIPS-197 C.1 aux DEUX niveaux, octet par octet : clé `2b7e151628aed2a6abf7158809cf4f3c`, texte en clair `3243f6a8885a308d313198a2e0370734`, texte chiffré `3925841d02dc09fbdc118597196a0b32`. Vérifié contre le vecteur publié plutôt que sur le critère « ne plante plus » — un chiffrement par blocs résolu mais erroné produit une étiquette nulle et ne plante jamais. |
| AES-256 (chiffrement par blocs) | ✅ Production | Vérifié par rapport au vecteur FIPS-197 C.3 aux DEUX niveaux, octet par octet : clé `000102…1f`, texte en clair `00112233445566778899aabbccddeeff`, texte chiffré `8ea2b7ca516745bfeafc49904b496089`. Mesuré séparément d’AES-128 — la dérivation de clé à 60 mots suit son propre chemin de code et le vecteur 128 bits ne permet pas d’en préjuger. |
| AES-GCM | ⚠️ Interpréteur uniquement | Le chemin IV de 12 octets utilisé par TLS/QUIC possède un témoin sous l’interpréteur avec un texte chiffré de 4 octets et une étiquette de 16 octets. Le témoin AOT enregistré termine `Aes128Gcm.new` mais déclenche une erreur dans `gcm_encrypt_common` lors de la lecture de la sous-clé GHASH via `h: &[Byte; 16]`, une référence vers un champ d’octets compacté. |
| ChaCha20 | ⚠️ Interpréteur uniquement | RFC 8439. Exact sous l’interpréteur — `chacha20_xor` sur 8 octets nuls retourne 8 octets de suite chiffrante non nuls — tandis que le binaire AOT plante à l’adresse `0x7a385155bee7079f`. Cette adresse est la suite chiffrante elle-même utilisée comme pointeur : `chacha20_block` RETOURNE un `[Byte; 64]` compacté, et son indexation sollicite le même classifieur de conteneur à l’exécution décrit pour les condensats. Vérifié aussi bien via la fonction de bloc bas niveau que via l’API `chacha20_xor`, qui plantent à l’adresse identique. |
| Poly1305 | ⚠️ Interpréteur uniquement | 5 membres de 26 bits. Exact sous l’interpréteur — `poly1305_mac` retourne une étiquette de 16 octets tous non nuls — tandis que le binaire AOT plante à `0x0` dans `Poly1305.update`, même profil que les condensats : un champ tampon `[Byte; N]` lu via le classifieur de conteneur à l’exécution. Vérifié. |
| ChaCha20-Poly1305 AEAD | ⚠️ Interpréteur uniquement | RFC 8439. Exact sous l’interpréteur : un texte en clair de 4 octets produit un texte chiffré de 4 octets et une étiquette de 16 octets tous non nuls. Le binaire AOT plante à `0x0` dans `chacha20_block` — les deux moitiés de cette construction sont affectées individuellement (voir les deux lignes ci-dessus), et l’exécution échoue d’abord dans la moitié chiffrement. Vérifié. |
| X25519 | Interpréteur | La dérivation de clé publique et l’accord de clé reproduisent les vecteurs RFC 7748 à partir du code source et du bytecode sérialisé. L’opération scalaire native implémente l’échelle de Montgomery. Une compilation native des méthodes publiques peut s’arrêter lors de l’abaissement des tableaux de taille fixe. |
| ML-KEM | ✅ Verum pur | FIPS 203 ML-KEM-512 / 768 / 1024 implémenté en Verum pur (`core/security/pq/ml_kem.vr`) sur SHA-3 / SHAKE avec arithmétique NTT et décapsulation à rejet implicite. |
| ML-DSA | ✅ Verum pur | FIPS 204 ML-DSA-44 / 65 / 87 implémenté en Verum pur (`core/security/pq/ml_dsa.vr`) avec signature sécurisée (hedged) et vérification. |
| SLH-DSA (SPHINCS+) | ✅ Verum pur | FIPS 205, les 12 jeux de paramètres (SHA-2 et SHAKE, `s`/`f`) implémentés en Verum pur (`core/security/pq/sphincs_plus.vr`) avec `treehash` itératif. |
| BLS12-381 | ✅ Verum pur | Arithmétique de Montgomery CIOS en membres de 32 bits, tour `F_{p^2} -> F_{p^6} -> F_{p^12}`, décompression de points, couplage d’Ate optimal, multi-couplage, bilinéarité, hachage vers la courbe SSWU RFC 9380, signatures IETF draft-05, agrégation et combinaison à seuil de Shamir (`core/security/ecc/bls12_381.vr`) ; s’exécute nativement en Niveau 1 AOT et Niveau 0 sans libc en dehors de l’ABI système documentée. |
| Halo2 + KZG10 & STARK + FRI | ✅ Verum pur | Moteur Plonkish + KZG10 en Verum pur sur BLS12-381 (`core/security/zk/halo2/engine.vr`) et moteur STARK + FRI sur Goldilocks/BabyBear/Mersenne31/corps personnalisés (`core/security/zk/stark/engine.vr`). |
| Ed25519 | ✅ Verum pur | Signatures RFC 8032 dans `core/security/ecc/ed25519.vr` (partagé avec ECVRF). |
| P-256 (ECDSA + ECDHE) | ✅ Verum pur | Arithmétique de courbe NIST P-256 FIPS 186-4, ECDH et ECDSA dans `core/security/ecc/p256.vr`. |
| RSA-PSS (vérification uniquement) | ⚠️ Partiel | Chaînes de certificats héritées |
| AES-GCM-SIV | ⚠️ Partiel | Résistant au mauvais usage de nonce |

## Citations {#citations}

Lorsque vous citez cette bibliothèque dans un article ou un rapport d’audit, utilisez :

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Les implémentations s’alignent sur :

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
