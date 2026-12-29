---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 et Argon2id"
description: "Fonctions de dérivation de clés — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) et Argon2id à forte exigence mémoire (RFC 9106)."
status: partial
status_detail: "HKDF et PBKDF2 siègent dans l’Anneau 1.5 (primitive d’octets) et réussissent sous l’interpréteur (core-tests/security/kdf/{hkdf, pbkdf2}) ; Argon2id siège dans l’Anneau 5 (domaine) et core-tests/security/kdf/argon2 reste non vérifié dans l’inventaire de conformité."
locale: "fr"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/fr/docs/stdlib/security/kdf"
---

# `core.security.kdf` — fonctions de dérivation de clés {#core-security-kdf-key-derivation-functions}

**Anneau 1.5 (`hkdf`, `pbkdf2`) / Anneau 5 (`argon2`) — Fonctions de dérivation de clés et d’étirement de mots de passe en Verum pur**

| Sous-module | Standard | Anneau | Entropie d’entrée | Usage typique |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Anneau 1.5 | IKM à forte entropie (ECDH, CSPRNG, HSM) | Calendriers de clés TLS 1.3 / QUIC, sous-clés séparées par domaine |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Anneau 1.5 | Mots de passe à faible entropie | Étirement de mots de passe FIPS 140, SCRAM-SHA-256, KDF héritées |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Anneau 5 | Mots de passe à faible entropie | Hachage de mots de passe moderne à forte exigence mémoire et dérivation de clés |

## Démarrage rapide {#quick-start}

Dérivez des clés indépendantes de 32 octets séparées par domaine à partir d’un matériel de clé d’entrée partagé avec `hkdf_sha256` :

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Un contexte de séparation de domaine indépendant produit une clé distincte
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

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
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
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
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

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

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```text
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
l’enveloppe `HKDF-Expand-Label` de TLS 1.3 (`hkdf_expand_label`) vit dans
`core.net.tls13.keyschedule.hkdf_label` car son encodage est spécifique à TLS.
La dérivation de clés équivalente de QUIC (RFC 9001) réutilise
`HKDF-Expand-Label` de TLS 1.3 à l’identique.

## Performances {#performance}

Le coût d’HKDF-Expand est dominé par les appels HMAC de sa chaîne : un HMAC
par tranche de `HashLen` octets de sortie. Avec l’implémentation de référence
HMAC en Verum pur :

| Taille de sortie | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 o | ~10 µs | ~13 µs | ~13 µs |
| 256 o | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Vecteurs de test — RFC 5869 §A {#test-vectors-rfc-5869-a}

Vérification ponctuelle :

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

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

## `pbkdf2` — KDF basée sur mot de passe (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Anneau 1.5) implémente l’étirement de clé par
itérations pour les mots de passe à faible entropie et l’interopérabilité
FIPS 140 / SCRAM sur les trois largeurs HMAC SHA-2.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Contrainte | Valeur | Erreur en cas de violation |
|---|---|---|
| `out_len` | `1..=1_048_576` (plafond à 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` utilise `PreparedHmacSha256` en interne afin que les
bourrages HMAC interne et externe du mot de passe soient absorbés une seule
fois par dérivation plutôt qu’une fois par itération.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B recommande >= 600 000 itérations pour HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Pour le stockage de mots de passe au format PHC avec un plancher d’itérations
imposé (`MIN_PBKDF2_ITERATIONS = 100_000`) et vérification en temps constant,
voir [`core.security.password_hash`](/fr/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — Argon2id à forte exigence mémoire (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Anneau 5) implémente RFC 9106 Argon2id
(version `0x13`) en Verum pur, adossé à BLAKE2b (RFC 7693), `H'` de longueur
variable, la compression BlaMka `G`/`P` et l’indexation hybride de blocs
indépendante et dépendante des données. Il fournit à la fois :

- **`Argon2idHasher`** — hachage de mots de passe conforme aux planchers OWASP
  implémentant `PasswordHasher` (également réexporté depuis
  `core.security.password_hash`), produisant et vérifiant des chaînes PHC
  standard (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — dérivation directe de clé selon la RFC 9106 prenant en
  charge les entrées optionnelles `secret` (poivre) et `associated_data`.

### Constantes et profils nommés {#constants-and-named-profiles}

| Constante / Profil | Valeur | Remarques |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Version figée par la RFC 9106 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Le sel par défaut pour le hachage de mots de passe est de 16 octets (`derive_raw` accepte `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Le marqueur par défaut du hacheur est de 32 octets (`derive_raw` accepte `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Imposé par `validate_params` et `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Imposé par `validate_params` et `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Imposé conjointement avec `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Valeur par défaut sensible OWASP (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Profil de connexion interactif |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Protection de clés hors ligne haute sécurité |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Fourni par l’opérateur | Construit directement ou via `Argon2idProfile.custom(m, t, p)` |

### Surface d’API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Exemples rapides — hachage de mots de passe PHC et dérivation de clé brute {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Valeurs par défaut OWASP Sensitive : 19 MiB, 2 itérations, 1 voie, sel CSPRNG de 16 octets, marqueur de 32 octets
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` applique les bornes de la spécification RFC 9106 §3
(`m >= 8 * p`, `t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`,
`4 <= tag_len <= 64`) afin que les vecteurs de test RFC 9106 et les appelants
KDF personnalisés fonctionnent directement ; pour le stockage de mots de passe
utilisateurs, privilégiez toujours `Argon2idHasher`, qui impose les planchers
OWASP plus élevés en mémoire et en itérations à la fois dans `hash` et
`verify`.

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Anneau 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Anneau 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b en Verum pur (RFC 9106, Anneau 5) |

## Modules connexes {#related-modules}

- [`core.mac.hmac`](/fr/docs/stdlib/mac) — PRF sous-jacente pour HKDF et PBKDF2.
- [`core.hash.crypto`](/fr/docs/stdlib/hash) — fonctions de hachage SHA-2 sous-jacentes.
- [`core.security.password_hash`](/fr/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — protocole `PasswordHasher` et enveloppes au format modulaire PHC.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — consomme HKDF pour le calendrier de clés de TLS 1.3.

## Références {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — dérivation de matériel de clé
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — recommandations sur les itérations de vérification de mots de passe
- Krawczyk, « Cryptographic Extraction and Key Derivation » (2010) — preuve de sécurité d’HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` de TLS 1.3.
