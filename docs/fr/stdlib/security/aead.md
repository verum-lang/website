---
sidebar_position: 6
title: "aead — Chiffrements AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Chiffrement authentifié avec données associées. AES-128/256-GCM et ChaCha20-Poly1305. La couche AEAD utilisée par TLS 1.3 et QUIC."
status: unverified
status_detail: "Anneau 1.5 (byte-primitive). Implémentations en Verum pur d'AES-GCM et de ChaCha20-Poly1305. Les suites restent non vérifiées dans l'inventaire de conformité ; les tests à réponses connues sous l'interpréteur réussissent tandis que l'AOT natif partage les limitations d'abaissement des champs de tableaux d'octets compactés."
locale: "fr"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/fr/docs/stdlib/security/aead"
---

# `core.security.aead` — chiffrement authentifié {#core-security-aead-authenticated-encryption}

**Anneau 1.5 (`byte-primitive`) — Chiffrement authentifié avec données associées en Verum pur**

## Démarrage rapide {#quick-start}

Scellez et ouvrez un message avec `chacha20_poly1305_seal` / `chacha20_poly1305_open`, et vérifiez que l’altération des données associées (AAD) fait échouer l’authentification :

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // L’altération des AAD fait échouer l’authentification proprement
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Qu’est-ce que l’AEAD et pourquoi est-ce essentiel ? {#what-is-aead-and-why-does-it-matter}

**AEAD** signifie **A**uthenticated **E**ncryption with **A**ssociated
**D**ata (chiffrement authentifié avec données associées). C’est la méthode
moderne et *incontournable* pour chiffrer des données susceptibles d’être
altérées en transit.

Un schéma AEAD accomplit trois choses en un seul appel :

1. **Chiffre** le texte en clair → texte chiffré (à l’aide d’une clé partagée +
   d’un nonce unique).
2. **Authentifie** le texte chiffré — produit une courte étiquette de
   validation (`tag`, 16 octets) que le destinataire vérifie.
3. **Authentifie les données associées (AAD)** — des octets supplémentaires qui
   ne sont *pas* chiffrés mais qui *sont* couverts par l’étiquette (en-têtes de
   paquets, métadonnées de routage, …).

Si le texte chiffré ou les AAD ont été modifiés en transit, le déchiffrement
échoue proprement avec une erreur `TagMismatch` — le texte en clair n’est
jamais exposé. Cela prévient des classes entières d’attaques :

- **Basculement de bits** (*bit-flipping*) dans le texte chiffré (attaque
  classique du mode CTR).
- **Attaques par oracle de bourrage** (*padding-oracle*, attaque classique du
  mode CBC).
- **Attaques à texte chiffré choisi** de manière générale.

TLS 1.3 (RFC 8446) impose l’AEAD. QUIC (RFC 9001) impose l’AEAD. Les
anciennes suites de chiffrement CBC « chiffrer puis MAC » (*encrypt-then-MAC*)
de TLS 1.2 sont obsolètes car elles constituent un ajout tardif d’AEAD dont la
vérification MAC présentait des erreurs subtiles dans de nombreuses
implémentations.

Si vous chiffrez des données destinées à être stockées ou transmises :
utilisez un AEAD. Pas d’AES brut + HMAC brut. Pas de CBC + HMAC puis
chiffrement. Toujours un AEAD.

## Deux AEAD, une même forme d’API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 API AEAD (même forme pour les deux)              │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Verum pur         │              │  Verum pur (ARX)         │
   │  Défaut TLS/QUIC   │              │  Logiciel temps constant │
   └────────────────────┘              └──────────────────────────┘
```

Les deux AEAD exposent le même contrat `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, en renvoyant
`Result<(), GcmError>` pour AES-GCM et `Result<(), AeadError>` pour
ChaCha20-Poly1305.

## Quel AEAD choisir ? {#which-aead-should-i-use}

| Scénario | Recommandation |
|---|---|
| Serveur avec AES-NI, chiffrement en masse | AES-128-GCM ou AES-256-GCM |
| Client mobile, sensible à la batterie | ChaCha20-Poly1305 |
| Embarqué sans accélération AES | ChaCha20-Poly1305 |
| Besoin de sécurité à long terme (50+ ans) | AES-256-GCM |
| Stockage de données au repos | l’un ou l’autre — AES-256-GCM est courant |
| Interopérabilité avec TLS 1.3 | négocié lors du handshake |
| Interopérabilité avec QUIC | hérite de la négociation TLS 1.3 |

En cas de doute, **suivez ce que recommande la spécification du protocole**.
Pour de nouvelles conceptions sans contrainte protocolaire, utilisez
**AES-128-GCM sur les hôtes dotés d’AES-NI et ChaCha20-Poly1305 sur ceux qui
n’en disposent pas** — ce qui correspond en pratique à ce que négocie
TLS 1.3.

## Les trois règles strictes — à lire deux fois {#the-three-hard-rules-read-twice}

1. **Ne réutilisez jamais un nonce avec la même clé.** Pas même une seule fois.
   La réutilisation d’un nonce casse *catastrophiquement* aussi bien AES-GCM
   que ChaCha20-Poly1305 — l’attaquant peut retrouver la clé
   d’authentification et forger des messages arbitraires. La bibliothèque
   standard fournit AES-GCM et ChaCha20-Poly1305 ; les schémas résistants au
   mauvais usage des nonces tels qu’AES-GCM-SIV et XChaCha20-Poly1305 à nonce
   étendu ne sont pas fournis actuellement. Pour chaque algorithme livré, les
   nonces doivent être **uniques par couple (clé, message)**.

2. **Ne tronquez jamais l’étiquette (`tag`).** L’étiquette complète de 16 octets
   constitue la garantie d’authentification. La tronquer à 8 ou 12 octets
   affaiblit considérablement la borne de contrefaçon.

3. **N’exposez jamais de texte en clair partiel lors d’un déchiffrement
   échoué.** La bibliothèque applique déjà cette règle : `decrypt` vérifie
   l’étiquette *avant* de révéler tout texte en clair. Si vous appelez
   directement les primitives de plus bas niveau, vous devez préserver cet
   invariant.

Ce ne sont pas des particularités propres à Verum — ce sont des règles
universelles de l’AEAD. Tout déploiement AEAD sécurisé s’y conforme.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Qu’est-ce qu’AES-GCM ? {#what-is-aes-gcm}

AES-GCM associe AES en **mode Compteur** (pour la confidentialité) à **GHASH**
(un MAC par hachage polynomial sur GF(2^128)). Il est défini dans la norme
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D), standardisé
dans TLS depuis la version 1.2 et obligatoire dans TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — forme identique ; la clé est &AesKey256 (32 octets)
```

### IV de 12 octets — la convention TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Notre API n’accepte **que** les IV de 12 octets. NIST SP 800-38D autorise aussi
des IV de longueur arbitraire via une dérivation interne
`GHASH(IV || 0^s || len(IV))`, mais :

- Les IV de 12 octets utilisent la construction directe
  `J_0 = IV || 0x00000001` (plus rapide, plus simple).
- Tous les protocoles modernes (TLS 1.3, QUIC, spécifications GCM-SIV, IPsec ESP)
  normalisent sur 12 octets.
- Les longueurs d’IV non standard constituent un piège d’usage : la dérivation
  GHASH de repli coûte un bloc AES-ECB supplémentaire et brouille le modèle
  d’unicité du nonce.

En n’exposant que le chemin à 12 octets, nous rendons la réutilisation
accidentelle de nonce plus difficile à écrire.

### Exemple rapide {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Scellement
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … envoi de ct + tag (et aad) sur le réseau …

    // Ouverture
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 octets, depuis votre magasin de clés
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt identique à Aes128Gcm
```

### Algorithme — pour les professionnels {#algorithm-for-professionals}

#### Initialisation {#setup}

```
H    = E_K(0^128)                    # « sous-clé de hachage » — clé GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # compteur initial (cas IV 96 bits)
```

#### Chiffrement {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # mode compteur démarrant à J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # étiquette d’authentification
```

- `GCTR_K(counter, plain)` effectue un XOR entre le clair et `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` est le hachage polynomial dans GF(2^128) indexé par H ;
  polynôme de réduction `x^128 + x^7 + x^2 + x + 1`.

#### Déchiffrement {#decrypt}

Vérifiez l’étiquette *en premier* :

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

La comparaison d’étiquettes utilise
[`constant_time_eq`](/fr/docs/stdlib/subtle) — indispensable pour empêcher les
attaques temporelles (*timing attacks*) qui permettraient sinon à un attaquant
de forger des étiquettes octet par octet.

### Fonctionnement interne et implémentation de GHASH {#ghash-internals-and-implementation}

GHASH est un hachage universel de Wegman-Carter dans GF(2^128). Pour chaque
bloc de 16 octets, effectuez un XOR dans l’accumulateur, puis multipliez
l’accumulateur par `H` dans GF(2^128). Le polynôme de réduction est représenté
en ordre de bits inversé par `0xE1` dans l’octet de poids fort d’un bloc de
16 octets — voir `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` est une implémentation **en Verum pur** sans
couche intermédiaire C FFI et sans drapeau de fonctionnalité distinct pour
l’accélération matérielle. Comme le chiffrement par blocs AES en Verum pur
sous-jacent utilise des tables de consultation S-box, préférez `ChaCha20Poly1305`
lorsqu’une exécution logicielle pure en temps constant sur matériel partagé est
requise.

Pour un cadrage filaire en un seul appel (`ciphertext || tag`), le module fournit
également `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` et
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Qu’est-ce que c’est ? {#what-is-it}

La construction AEAD RFC 8439 associant ChaCha20 et Poly1305. L’élégance de
cette conception :

- **Poly1305 est un MAC à usage unique** — mais la construction dérive une clé
  Poly1305 fraîche par message à partir de `ChaCha20(key, counter=0, nonce)`.
- Chaque paire unique `(key, nonce)` obtient sa propre clé Poly1305
  indépendante. La discipline de clé à usage unique est automatique — vous
  n’avez pas à vous en soucier.
- Les données sont chiffrées avec `ChaCha20(key, counter=1..N, nonce)`.
- Tout repose uniquement sur ADD, XOR et la multiplication entière dans les
  primitives sous-jacentes. **Naturellement en temps constant en logiciel.**

C’est ce qui en fait l’AEAD de prédilection pour le mobile et l’embarqué.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Aliasing du type nonce : `ChaChaNonce` issu de `cipher/chacha20.vr` est
également `[Byte; 12]`, et peut donc être utilisé de manière interchangeable
avec le type `[Byte; 12]` des paramètres AEAD.

### Exemple rapide {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algorithme — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Dériver la clé Poly1305 à usage unique depuis le premier bloc ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Chiffrer le texte en clair en commençant à counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Construire l’entrée du MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Calculer l’étiquette.
tag = Poly1305(poly_key, mac_data)
```

Vérification : recalculer `tag` à partir du couple `ciphertext+AAD` reçu,
comparer à l’étiquette reçue sur le fil avec `constant_time_eq`, puis et
seulement alors déchiffrer avec `ChaCha20_XOR`.

### Notes d’implémentation {#implementation-notes}

`core.security.aead.chacha20_poly1305` s’exécute entièrement en Verum pur
au-dessus de `core.security.cipher.chacha20` et `core.mac.poly1305`, sans
consultation de tables et sans drapeau de fonctionnalité distinct pour
l’accélération matérielle. Pour un cadrage `ciphertext || tag` en un seul appel,
utilisez `chacha20_poly1305_seal` et `chacha20_poly1305_open`.

### Vecteurs de test — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Considérations de sécurité — communes aux deux AEAD {#security-considerations-shared-by-both-aeads}

### Unicité du nonce — la règle n° 1 {#nonce-uniqueness-the-1-rule}

AES-GCM et ChaCha20-Poly1305 **se brisent tous deux de façon catastrophique**
si une même paire `(key, nonce)` chiffre deux messages différents :

- L’attaquant effectue un XOR des deux textes chiffrés et obtient le XOR des
  deux textes en clair — attaque classique sur le chiffrement par flot.
- Pire encore, l’attaquant peut retrouver la clé d’authentification et forger
  des messages arbitraires pour cette paire `(key, nonce)`.

Stratégies pour garantir l’unicité :

1. **Nonces basés sur un compteur** — maintenir un compteur sur 64 bits par
   clé, sérialisé dans les 8 octets de poids faible du nonce de 12 octets. La
   construction la plus répandue dans TLS / QUIC.
2. **Nonces aléatoires de 96 bits** — ~2^48 nonces avant collision à la borne
   des anniversaires. Acceptable pour quelques milliards de messages par clé.
3. **XOR avec un numéro de séquence** — TLS 1.3 effectue en pratique un XOR de
   son numéro de séquence d’enregistrement avec un IV statique fixe par clé.
   Cela reste déterministe tout en garantissant l’unicité tant que le numéro
   de séquence ne boucle pas.

L’API de Verum n’impose **pas** l’unicité du nonce — cette responsabilité
incombe à l’appelant. En cas de doute, vérifiez comment votre protocole cible
procède.

### Limites de longueur de message {#message-length-limits}

- **AES-GCM** : max `2^36 - 32 = ~64 Gio` par message. La limite provient du
  compteur 32 bits + taille de bloc de 128 bits. Effectuez une rotation des
  clés avant d’approcher cette limite.
- **ChaCha20-Poly1305** : max `2^38 - 64 = 274_877_906_880` octets (~256 Gio) par message (`(2^32 - 1) × 64`, car le compteur `0` dérive la clé Poly1305 à usage unique).

En pratique, TLS 1.3 effectue la rotation des clés *bien* en deçà de ces
limites (tous les 2^24 ≈ 16 M d’enregistrements).

### Contrefaçon d’étiquette {#tag-forgery}

Les deux AEAD disposent d’étiquettes de 128 bits. La contrefaçon exige 2^128
essais en moyenne — infaisable d’un point de vue calculatoire. Ne tronquez pas.

### Sémantique des données associées authentifiées (AAD) {#authenticated-associated-data-aad-semantics}

- Les AAD sont authentifiées mais **non chiffrées**. Elles circulent en clair.
- Usage typique : en-têtes protocolaires (type d’enregistrement TLS, numéro de
  paquet QUIC, métadonnées de routage).
- Les AAD et le texte en clair sont liés cryptographiquement. Modifier l’un ou
  l’autre sans la clé → `TagMismatch`.

Ne mettez JAMAIS de secrets dans les AAD. C’est du texte en clair.

### Quand ChaCha20-Poly1305 est légèrement plus sûr {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 possède un avantage architectural sur AES-GCM : il n’a PAS
besoin d’une implémentation AES en temps constant (ce qui est difficile en
logiciel). Sur les plateformes sans AES-NI, l’implémentation AES de référence
devient le chemin vulnérable aux attaques temporelles par cache ; ChaCha20 est
naturellement sûr vis-à-vis des canaux temporels.

Pour cette raison, AWS recommande ChaCha20-Poly1305 pour le chiffrement côté
client sur appareils mobiles, et Google l’a fortement privilégié pour QUIC sur
Android.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## Modules associés {#related-modules}

- [`core.security.cipher.aes`](/fr/docs/stdlib/security/cipher#aes) — le chiffrement par blocs sous-jacent.
- [`core.security.cipher.chacha20`](/fr/docs/stdlib/security/cipher#chacha20) — le chiffrement par flot sous-jacent.
- [`core.mac.poly1305`](/fr/docs/stdlib/mac#poly1305) — le MAC à usage unique au cœur de ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/fr/docs/stdlib/subtle) — vérification d’étiquette en temps constant.
- [`core.security.kdf.hkdf`](/fr/docs/stdlib/security/kdf) — généralement utilisé pour dériver la clé AEAD à partir d’un secret partagé.

## Références {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — l’interface AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — suite de chiffrement TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — utilisation de l’AEAD dans TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — protection des paquets QUIC
- Rogaway, « Authenticated encryption and the GCM security proof » (2004)
