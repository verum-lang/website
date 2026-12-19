---
sidebar_position: 4
title: "kdf — dérivation de clés HKDF"
description: "HKDF (RFC 5869) sur SHA-256 / SHA-384 / SHA-512 — la fonction standard de dérivation de clés pour TLS 1.3, QUIC et les protocoles modernes."
locale: "fr"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "4950e43dfe010352"
slug: "/fr/docs/stdlib/security/kdf"
---

# `core.security.kdf` — dérivation de clés HKDF {#core-security-kdf-hkdf-key-derivation}

:::caution{title="HKDF-SHA-256 dépend de l’implémentation de hachage affectée"}

Les fonctions HKDF SHA-256 appellent HMAC-SHA-256, qui finalise des états
SHA-256. Elles sont exposées à [l’échec de conversion d’octets SHA-256 de
l’interpréteur](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Il s’agit d’une limitation de dépendance ; une dérivation de clés réussie exige
ses propres vérifications d’exécution. Les descriptions d’API et d’algorithme
ci-dessous ne garantissent pas le bon fonctionnement à l’interpréteur ni en AOT
pour chaque variante.

:::

## Qu’est-ce qu’une KDF et pourquoi en avons-nous besoin ? {#what-is-a-kdf-and-why-do-we-need-one}

Une **fonction de dérivation de clés** (KDF, *Key Derivation Function*)
transforme un secret en plusieurs secrets. Vous disposez d’un secret « racine »
— issu peut-être d’un échange Diffie-Hellman, d’un mot de passe maître ou d’un
secret chargé depuis un HSM — et vous devez en tirer :

- une clé de chiffrement AEAD,
- une clé MAC distincte,
- un IV / nonce,
- des sous-clés spécifiques à l’application (une par session, une par locataire, …),

toutes cryptographiquement indépendantes. Vous ne pouvez pas simplement découper
le secret racine : que faire s’il fait 128 bits alors que vous avez besoin de
trois clés de 256 bits ? Ou si vous avez besoin d’une indépendance
cryptographique entre sous-clés afin que la fuite de l’une ne compromette pas
les autres ?

Une KDF résout exactement ce problème. Donnez-lui :

1. un **matériel de clé d’entrée** (IKM, *input keying material*) — votre secret
   racine,
2. un **sel** facultatif (*salt*) — une chaîne non secrète utilisée pour
   diversifier,
3. une chaîne **`info`** par sortie — un marqueur de séparation de domaine,
4. la **longueur de sortie souhaitée**.

Elle restitue des octets de sortie cryptographiquement robustes et d’apparence
indépendante. Des valeurs `info` différentes produisent des clés indépendantes à
partir du même IKM ; il n’existe aucun moyen (dans l’état actuel de la
cryptographie) de retrouver l’IKM à partir d’une sortie ou de prédire une sortie
à partir d’une autre.

## HKDF — la réponse standard {#hkdf-the-standard-answer}

Il existe plusieurs KDF répandues (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63).
Pour la plupart des protocoles modernes, la bonne réponse est **HKDF**, définie
dans la [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) :

- Standardisée.
- Construite à partir de HMAC, donc sa sécurité se ramène à celle de la
  fonction de hachage sous-jacente.
- Prend en charge une longueur de sortie arbitraire.
- Utilisée par le calendrier de clés de TLS 1.3, le chiffrement des clés QUIC,
  le protocole Signal, la dérivation moderne de jetons OAuth, WireGuard, le
  cadre Noise, …

**PBKDF2 / Argon2 / scrypt sont d’une autre nature** — ce sont des KDF
*basées sur mot de passe* conçues pour être lentes. Utilisez-les pour les mots
de passe, pas pour la dérivation de clés de session. HKDF s’emploie lorsque
vous disposez déjà d’un IKM à forte entropie (secret partagé DH, octets
aléatoires).

## Deux étapes : Extract puis Expand {#two-stage-extract-then-expand}

HKDF fonctionne en deux étapes :

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ octets de sortie
  salt ───▶│  basé HMAC  │        │  basé HMAC   │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                longueur  │
```

**Extract** compresse une entrée potentiellement faible (IKM + sel) en une
*clé pseudo-aléatoire* (PRK, *pseudorandom key*) uniformément distribuée et de
taille fixe.

**Expand** prend la PRK et un contexte (`info`) et produit le nombre demandé
d’octets de sortie via une chaîne de HMAC.

Vous pouvez les combiner en un seul appel (`hkdf_sha256(salt, ikm, info, len, out)`)
ou les utiliser séparément lorsque vous souhaitez réutiliser la PRK pour
plusieurs contextes `info` différents.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Variante SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Variante SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Variante SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — renvoie une PRK de taille fixe {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` est traité selon la RFC 5869 §2.2 comme une chaîne remplie de
  zéros de la longueur de sortie du hachage (32/48/64 octets de `0x00`). C’est
  sûr, mais HKDF sans sel est légèrement plus faible qu’avec sel ; passez
  toujours un sel si vous en avez un.

### Expand — toute longueur de sortie jusqu’à 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // doit être ≥ 32 octets (HashLen)
    info: &[Byte],    // contexte de séparation de domaine (peut être vide)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Combiné — Extract + Expand en un seul appel {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — forme identique, fonction de hachage différente
```

### Erreurs {#errors}

```verum
public type HkdfError is
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
```

- `OutputTooLong` — vous avez demandé plus de 255 × HashLen octets. Solution :
  utilisez une fonction de hachage plus large (SHA-512 : 16320 o) ou deux PRK
  avec des valeurs `info` différentes.
- `InvalidPrk` — la PRK que vous avez fournie à `expand` est plus courte que
  HashLen. Ne se produit que si vous avez contourné `extract`.

### Constantes {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Démarrage rapide — dériver des clés de session depuis un secret partagé {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Étape 1. Diffie-Hellman nous donne un secret partagé de 32 octets (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Étape 2. Utiliser HKDF pour dériver des clés distinctes pour le chiffrement +
    //          l'authentification + un sel de nonce, chacune paramétrée par une
    //          chaîne `info` distincte pour la séparation de domaine.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Sel : n'importe quelle valeur non secrète ; identifiant de session, transcription
    // de négociation, identifiant de protocole — tout convient. Ici une étiquette constante.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Les trois chaînes `info` (`"aead key"`, `"mac key"`, `"nonce iv"`) assurent la
**séparation de domaine** — même si les trois clés dérivent du même secret
partagé, la chaîne HMAC dans `expand` garantit qu’elles sont cryptographiquement
indépendantes.

## Extraire + réutiliser la PRK pour plusieurs Expand {#extract-reuse-prk-for-several-expands}

Lorsque vous souhaitez obtenir plusieurs clés à partir du même IKM sans
réexécuter `extract` :

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extraire une fois.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Étendre plusieurs fois avec des info différents.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Ce schéma est la façon dont TLS 1.3 dérive tout son calendrier de clés à partir
d’une unique PRK issue de la négociation.

## Algorithme — pour les spécialistes {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Si `salt` est vide, utilisez `HashLen` octets à zéro comme sel. La sortie a une
longueur de `HashLen` octets.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i est un seul octet
OKM  = T(1) || T(2) || ... || T(N), tronqué à L octets
```

`i` est un compteur d’un octet démarrant à 1 ; `N ≤ 255` est ce qui plafonne
la sortie à `255 × HashLen` octets.

La propriété de chaînage (`T(i)` dépend de `T(i-1)`) confère à HKDF sa
résistance aux affaiblissements par attaque parallèle.

### Pourquoi pas simplement HMAC(PRK, info) ? {#why-not-just-hmac-prk-info}

Parce que cela produit une sortie fixe de 32 octets, et non une longueur
arbitraire. HKDF-Expand enveloppe HMAC dans une construction en mode compteur
qui permet de demander n’importe quelle longueur jusqu’à `255 × HashLen`.

### Pourquoi chaîner T(i) au lieu de HMAC(PRK, info || i) ? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Le chaînage déjoue une classe d’attaques où l’attaquant obtient une sortie
précoce et tente de l’utiliser pour prédire une sortie ultérieure. Avec le
chaînage, calculer `T(3)` impose de calculer d’abord `T(1)` et `T(2)` ; il n’y
a aucun raccourci.

## Quelle variante choisir ? {#which-variant-should-i-use}

| Protocole que vous implémentez | Utilisez |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (hérite du chiffrement TLS 1.3 négocié) | celui choisi par TLS |
| Cadre Noise | HKDF-SHA-256 (par défaut) ou -SHA-512 (haute sécurité) |
| Protocole Signal | HKDF-SHA-256 |
| Protocole personnalisé, objectif de sécurité 128 bits | HKDF-SHA-256 |
| Protocole personnalisé, objectif 256 bits ou prêt pour PQ | HKDF-SHA-512 |

Pour une nouvelle conception, **HKDF-SHA-256 convient presque toujours**.
HKDF-SHA-512 double le budget de sortie et offre une plus grande marge de
sécurité contre les attaques futures, mais coûte environ 2× en débit.

## HKDF-Expand-Label de TLS 1.3 {#tls-1-3-hkdf-expand-label}

TLS 1.3 définit une couche au-dessus de HKDF-Expand avec un encodage `info`
spécifique :

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Cette structure `HkdfLabel` devient le paramètre `info`. Le préfixe `"tls13 "`
confère à TLS 1.3 sa propre séparation de domaine par rapport aux autres
protocoles utilisant le même HKDF.

La bibliothèque standard de Verum fournit HKDF au niveau primitive ;
l’enveloppe `HKDF-Expand-Label` de TLS 1.3 vit dans `core.net.tls` car son
encodage est spécifique à TLS. La dérivation de clés équivalente de QUIC
(RFC 9001) réutilise `HKDF-Expand-Label` de TLS 1.3 à l’identique.

## Performances {#performance}

Le coût d’HKDF-Expand est dominé par les appels HMAC de sa chaîne : un HMAC
par tranche de `HashLen` octets de sortie. Avec l’implémentation de référence
HMAC en Verum pur :

| Taille de sortie | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 o | ~10 µs | ~13 µs | ~13 µs |
| 256 o | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

Avec accélération (SHA-NI / AVX-512) — divisez par environ 10×.

## Vecteurs de test — RFC 5869 §A {#test-vectors-rfc-5869-a}

Vérification ponctuelle :

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Décharge VCS : `vcs/specs/L1-core/security/hmac_hkdf.vr` (forme) plus les
exécutions pilotées par RFC 5869 sous `L1-core/security/run/`.

## Considérations de sécurité {#security-considerations}

- **La réutilisation du sel est acceptable** — contrairement aux nonces, les
  sels HKDF peuvent (et devraient généralement) être stables par déploiement.
  Le motif courant est un identifiant de protocole tel que `"tls13 key"` ou
  `"my-app-v1 session"`.

- **La réutilisation de la PRK entre domaines est sûre si `info` diffère.**
  HKDF est précisément conçu pour permettre d’extraire une fois et d’étendre de
  nombreuses fois.

- **L’IKM doit avoir ≥ `HashLen` × 8 bits d’entropie** pour obtenir toute la
  sécurité de la fonction de hachage sous-jacente.

- **Tronquer la sortie est sûr** — contrairement à un marqueur MAC, la sortie
  HKDF peut être utilisée à n’importe quelle longueur jusqu’à son maximum sans
  compromettre la sécurité (les octets de sortie sont cryptographiquement
  indépendants).

- **HKDF n’est PAS un hachage de mot de passe.** Si votre IKM est un mot de
  passe utilisateur (faible entropie, 10 à 30 bits), utilisez plutôt PBKDF2 /
  Argon2 / scrypt. HKDF suppose que l’IKM possède déjà une forte entropie.

## Erreurs fréquentes {#common-mistakes}

1. **Utiliser un `info` vide partout.** Des usages différents pour des clés
   dérivées du même IKM DOIVENT utiliser des valeurs `info` différentes. Sinon,
   vous dérivez la même clé pour des usages distincts, ce qui brise la
   séparation de domaine.

2. **Utiliser HKDF pour hacher des mots de passe.** HKDF n’est pas conçu pour
   être lent. Le hachage de mots de passe requiert une fonction exigeante en
   mémoire et à coût paramétrable (Argon2id, scrypt).

3. **Demander plus de 255 × HashLen octets.** C’est une limite stricte de la
   construction — le compteur sur 1 octet dans Expand. Si vous avez besoin de
   plus, utilisez SHA-512 (16 KiB max), ou extrayez deux fois avec des sels
   différents.

4. **Passer la PRK comme IKM à un second Extract.** Ce n’est pas ainsi que
   HKDF est conçu. À la place, extrayez une fois, étendez plusieurs fois.

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Modules connexes {#related-modules}

- [`core.mac.hmac`](/fr/docs/stdlib/mac) — la PRF sous-jacente.
- [`core.hash.crypto`](/fr/docs/stdlib/hash) — les fonctions de hachage avec
  lesquelles HMAC est paramétré.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — consomme HKDF pour le calendrier
  de clés de TLS 1.3.

## `pbkdf2` — KDF basée sur mot de passe (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF est l’extenseur de matériel de clé d’entrée pour des secrets à entropie
déjà élevée (par ex. des secrets partagés dérivés par DH). PBKDF2 est
l’extenseur itératif pour les **entrées à faible entropie** — les mots de
passe.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // base de référence NIST SP 800-63B 2024
    32,             // octets de sortie
)?;
```

Longueur de sortie plafonnée à 1 MiB. Entrée à zéro itération rejetée. Trois
largeurs de PRF correspondant à la famille HMAC existante — choisissez la
largeur adaptée à la longueur de votre clé en aval.

Pour le **protocole de hachage de mots de passe** de plus haut niveau avec
chaînes au format modulaire PHC, plancher de nombre d’itérations et
vérification en temps constant — voir
[`password_hash`](/fr/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Références {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — dérivation de matériel de clé
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — recommandations sur les itérations de vérification de mots de passe (la révision 2024 recommande ≥ 600k pour SHA-256).
- Krawczyk, « Cryptographic Extraction and Key Derivation » (2010) — preuve de sécurité d’HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` de TLS 1.3.
