---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Codes d’authentification de message à clé secrète — HMAC-SHA-{256, 384, 512, 1} et authentificateur à usage unique Poly1305."
status: partial
status_detail: "Implémentations de HMAC et de Poly1305 en pur Verum. Les suites de conformité dans l’interpréteur core-tests/mac/hmac et core-tests/mac/poly1305 vérifient la RFC 4231 (SHA-256/384/512), la RFC 2202 (SHA-1), la RFC 8439 §2.5.2 (Poly1305), la parité par morceaux en flux, le pré-hachage des clés longues et les contrôles positifs/négatifs de vérification en temps constant ; la parité native AOT nécessite une validation distincte."
locale: "fr"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/fr/docs/stdlib/mac"
---

# `core.mac` — codes d’authentification de message (à clé) {#core-mac-message-authentication-codes-keyed}

**Anneau 1.5 (`byte-primitive`) — Codes d’authentification de message à clé en pur Verum**

Un **code d’authentification de message (MAC)** calcule une étiquette de
taille fixe à partir d’une clé secrète partagée et d’un message, prouvant à la
fois l’**authenticité** (créé par un détenteur de la clé) et l’**intégrité**
(non modifié en transit).

| Primitive | Secret ? | Vérificateur public ? | Usage typique |
|---|---|---|---|
| Hachage (`core.hash.crypto`) | Aucun | Tout le monde | Identité de contenu, engagements |
| MAC (`core.mac`) | Clé partagée | Uniquement les détenteurs de la clé | Cookies, jetons d’API, HKDF/PBKDF2, étiquettes AEAD |
| Signature (`core.security.ecc`, `core.security.sig`) | Clé privée de signature | Quiconque détient la clé publique | Certificats, signature de versions, JWT RS/EdDSA |

Deux familles de MAC sont fournies dans `core.mac` :

- **[HMAC](#hmac)** (`core.mac.hmac`) — hachage à clé polyvalent sur SHA-256,
  SHA-384, SHA-512 et SHA-1 historique. Fonctionne avec toute longueur de clé et
  est réutilisable sur plusieurs messages. Choisissez **HMAC-SHA-256** par
  défaut.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — authentificateur rapide
  **à usage unique** sur 16 octets utilisé à l’intérieur de
  `ChaCha20Poly1305`. Une clé Poly1305 ne doit jamais authentifier plus d’un
  message.

## Choisir une primitive MAC {#choosing-a-mac-primitive}

| Besoin | API | Taille d’étiquette | Discipline de clé |
|---|---|---|---|
| Authentification de message polyvalente (cookies, webhooks, jetons d’API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` octets | Clé partagée réutilisable de toute longueur (choix par défaut) |
| Signature/vérification à haute fréquence sous une même clé de longue durée | `PreparedHmacSha256` | `32` octets | Pré-absorbe une seule fois les blocs de bourrage interne/externe ; traitez la valeur comme du matériel secret |
| MAC à sortie large ou interopérabilité TLS 1.3 / JWT HS384 & HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` octets | Clé partagée réutilisable ; la taille de bloc de SHA-512 est de `128` octets |
| Compatibilité protocolaire historique (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` octets | Interopérabilité filaire historique uniquement ; préférez `hmac_sha256` pour les nouveaux protocoles |
| AEAD personnalisé ou authentificateur à usage unique garanti | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` octets | Clé de 32 octets **strictement à usage unique** — réutiliser une clé brise l’authenticité |
| Confidentialité et intégrité conjointes (chiffrement authentifié) | [`core.security.aead`](/fr/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` octets | Gère automatiquement la dérivation du nonce et de l’étiquette par message |

---

## HMAC {#hmac}

`core.mac.hmac` implémente la [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
en pur Verum :

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

La construction à double hachage résiste aux attaques par extension de
longueur qui cassent les schémas naïfs `H(key || message)` sur les fonctions de
hachage de Merkle–Damgård.

### Surface d’API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Type / Fonction | Taille de sortie | Méthodes / Signature | Usage typique |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC par défaut, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Remplissages interne/externe pré-absorbés pour des MAC répétés et une vérification en temps constant sous une même clé |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, dérivation de clés à sortie large |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interopérabilité protocolaire historique (RFC 4226 HOTP, RFC 6238 TOTP) |

Toutes les méthodes `.verify(...)` et les fonctions libres `verify_hmac_*` délèguent directement à [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle) afin que les appelants ne recourent jamais à des comparaisons `==` à sortie précoce.

### Réutilisation de clé avec `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Lorsque de nombreux messages partagent la même clé, `PreparedHmacSha256.new(key)`
absorbe une seule fois les bourrages interne et externe à clé et dérive ces
états à chaque appel à `mac(data)`, évitant ainsi la répétition du bourrage de
clé et de la compression du bloc initial. Traitez une valeur `PreparedHmacSha256`
comme du matériel de clé secrète. L’exécution native AOT des appels
cryptographiques renvoyant des tableaux nécessite une validation distincte selon
les [limites de stockage des tableaux en natif](/fr/docs/architecture/codegen#storage-of-array-call-results).

### Démarrage rapide — signer et vérifier un cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Utilisez toujours constant_time_eq, jamais `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Chargez la clé de 32 octets depuis votre gestionnaire de secrets en production.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Flux — grands messages {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` et interopérabilité historique {#hmacsha1-and-legacy-interop}

Bien que la résistance aux collisions de SHA-1 soit cassée pour les signatures
numériques, la RFC 6151 note que la construction à clé de HMAC ne s’effondre pas
de la même manière. `HmacSha1` et `hmac_sha1` existent pour les protocoles qui
imposent HMAC-SHA-1 (notamment les valeurs par défaut de RFC 4226 HOTP et
RFC 6238 TOTP). Préférez `hmac_sha256` pour tous les nouveaux protocoles.

### Vecteurs de test de référence (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Pour `key = 0x0b` répété 20 fois et `data = b"Hi There"` :

| Algorithme | Étiquette attendue (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Considérations de sécurité {#security-considerations}

- **La vérification en temps constant est obligatoire.** Comparez les
  étiquettes avec
  [`core.subtle.constant_time.constant_time_eq`](/fr/docs/stdlib/subtle),
  jamais avec `==`.
- **Dimensionnement de clé.** La RFC 2104 recommande des clés au moins aussi
  longues que la sortie de hachage `L`. Les clés plus longues que la taille de
  bloc (`64` o pour SHA-1/SHA-256, `128` o pour SHA-384/SHA-512) sont
  pré-hachées sur `L` octets.
- **Vérifier avant d’analyser.** Authentifiez les trames réseau avant d’exécuter
  des analyseurs de corps complexes.
- **Séparer les clés par domaine.** Dérivez des clés HMAC distinctes par
  protocole via HKDF plutôt que de réutiliser une même clé entre contextes.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implémente la
[RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5), un
authentificateur **à usage unique** de Wegman–Carter dans GF(2^130 − 5)
produisant une étiquette de 16 octets à partir d’une clé de 32 octets.

:::caution{title="Invariant de clé à usage unique — ne réutilisez jamais une clé Poly1305"}
Authentifier deux messages distincts avec la même clé Poly1305 de 32 octets
divulgue le paramètre secret `r` et permet la falsification arbitraire
d’étiquettes. Le code applicatif doit presque toujours utiliser
[`core.security.aead.chacha20_poly1305`](/fr/docs/stdlib/security/aead#chacha20-poly1305),
qui dérive une nouvelle clé à usage unique depuis
`ChaCha20(key, counter = 0, nonce)` pour chaque message. N’utilisez `Poly1305`
directement que lors de la construction d’un AEAD ou d’un protocole sur mesure
fournissant une clé garantie à usage unique.
:::

### Surface d’API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Flux
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// En une passe
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Exemple rapide {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Algorithme et notes d’implémentation {#algorithm-and-implementation-notes}

1. Découpez la clé à usage unique de 32 octets en `r = key[0..16]` (16 octets
   de poids faible) et `s = key[16..32]` (16 octets de poids fort).
2. `Poly1305.new` masque automatiquement `r` (en mettant à zéro les 4 bits de
   poids fort des octets 3, 7, 11, 15 et les 2 bits de poids faible des octets
   4, 8, 12).
3. Chaque bloc de 16 octets est accumulé sur cinq membres `UInt32` de 26 bits
   avec des produits intermédiaires `UInt64` et une propagation paresseuse des
   retenues modulo 2^130 − 5.
4. La réduction finale utilise un masquage de retenue sans branchement avant
   d’ajouter `s` modulo 2^128 et de sérialiser en petit-boutiste.

`core.mac.poly1305` s’exécute entièrement en pur Verum sans FFI C ni indicateur
de fonctionnalité d’accélération matérielle distinct.

### Vecteur de test de référence (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/mac/mod.vr` | Module chapeau exportant `hmac` et `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` et fonctions en une passe |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` et `poly1305_mac` |

## Voir aussi {#see-also}

- [`core.hash`](/fr/docs/stdlib/hash) — condensats SHA-2 et SHA-1 historique sous-jacents
- [`core.security.kdf`](/fr/docs/stdlib/security/kdf) — HKDF et PBKDF2 construits sur HMAC
- [`core.security.aead`](/fr/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (enveloppe recommandée pour Poly1305)
- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison d’étiquettes sûre face aux canaux temporels (`constant_time_eq`) et mise à zéro
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
