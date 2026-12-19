---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Codes d’authentification de messages à clé — famille HMAC-SHA-2 et authentificateur à usage unique Poly1305.
locale: "fr"
canonicalId: "stdlib/mac"
canonicalSha256: "192120d0b561beed"
slug: "/fr/docs/stdlib/mac"
---

# `core.mac` — codes d’authentification de messages (à clé) {#core-mac-message-authentication-codes-keyed}

## Qu’est-ce qu’un MAC et pourquoi en avons-nous besoin ? {#what-is-a-mac-and-why-do-we-need-one}

Un **code d’authentification de message** (MAC) est une étiquette de taille fixe
calculée à partir de :

- un **message** (des octets quelconques), et
- une **clé secrète** (partagée entre l’émetteur et le destinataire).

L’étiquette prouve deux choses à quiconque détient la même clé :

1. **Authenticité** — le message provient réellement de quelqu’un possédant la clé.
2. **Intégrité** — le message n’a pas été modifié en transit.

Sans MAC, un attaquant capable de modifier des octets sur le réseau peut
forger ou altérer des messages. TLS, QUIC, les cookies HTTP, les jetons
d’API, les mises à jour logicielles — tous reposent en interne sur des MAC.

### MAC vs hachage vs signature {#mac-vs-hash-vs-signature}

Les débutants les confondent souvent. La différence est essentielle :

| Schéma | Secret ? | Vérifieur public ? | Usage |
|---|---|---|---|
| Hachage (SHA-256) | ❌ Aucune clé | Tout le monde peut calculer | Sommes de contrôle, identité de fichier |
| MAC (HMAC) | ✅ Secret partagé | Uniquement les détenteurs de la clé | Intégrité des enregistrements TLS, cookies |
| Signature (Ed25519) | ✅ Clé privée (signataire), clé publique (vérifieur) | Quiconque possède la clé publique | Signatures de certificats, signature logicielle |

Utilisez un MAC lorsque les **deux** parties partagent un secret. Utilisez une
signature lorsque **seul le signataire** doit pouvoir produire des étiquettes.

### Deux MAC sont fournis ici {#two-macs-ship-here}

La bibliothèque standard de Verum en fournit deux, chacun adapté à un usage différent :

- **[HMAC](#hmac)** — le hachage à clé polyvalent. Construit au-dessus de
  SHA-2. Fonctionne avec n’importe quelle taille de clé et n’importe quelle
  taille de message. Utilisé par TLS 1.3 HKDF, JWT HS256/384/512, la signature
  de cookies, pratiquement partout.
- **[Poly1305](#poly1305)** — un authentificateur **à usage unique**.
  Extrêmement rapide, mais la clé ne peut être utilisée **qu’une seule fois**.
  Associez-le à un chiffrement par flot (ChaCha20) pour obtenir un AEAD complet.
  Utilisé à l’intérieur de `chacha20_poly1305`.

Si vous hésitez sur celui à choisir : utilisez **HMAC-SHA-256**. C’est le
bon choix dans 95 % des cas.

---

## HMAC {#hmac}

### Réutiliser une clé sur plusieurs messages {#reuse-a-key-across-messages}

Importez `core.mac.hmac.PreparedHmacSha256` lorsque plusieurs messages utilisent
la même clé. `PreparedHmacSha256.new(key)` absorbe une seule fois les bourrages
interne et externe à clé. Chaque appel à `mac(data)` emprunte cet état et
renvoie une nouvelle étiquette de 32 octets. Traitez l’état préparé comme du
matériel de clé secrète. PBKDF2-HMAC-SHA-256 utilise cette opération pour ses
itérations successives.

Le test à réponse connue VBC vérifie les étiquettes pour des messages distincts
sous une même clé, une clé plus longue que le bloc SHA-256 et un résultat
PBKDF2 multi-blocs. L’exécution native nécessite une validation distincte pour
sa gestion des tableaux.
[Programme de test à réponse connue Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Stockage natif des tableaux](/fr/docs/architecture/codegen#storage-of-array-call-results).

### Qu’est-ce que HMAC ? {#what-is-hmac}

HMAC, défini dans la [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
est une construction qui transforme toute fonction de hachage (SHA-256,
SHA-384, SHA-512, ...) en un MAC. C’est la norme industrielle de facto pour
authentifier des messages avec une clé partagée.

L’algorithme (pour l’intuition) :

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

où `H` est la fonction de hachage sous-jacente. Le double hachage avec des
bourrages XOR différents empêche les attaques par extension de longueur qui
casseraient sinon une construction naïve `H(key || message)`.

### API {#api}

`core.mac` de Verum fournit trois types HMAC en flux continu (un par variante
SHA-2) ainsi que trois fonctions utilitaires en un seul appel :

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Flux continu — pour les grands messages {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize renvoie [Byte; 48]
// HmacSha512 — finalize renvoie [Byte; 64]
```

#### En un seul appel — pratique pour les petits messages {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Démarrage rapide — signer un cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// chargée depuis les secrets, PAS codée en dur
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list` ; `vec` n’appartient pas au vocabulaire Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, PAS `==`. Voir la section « Sécurité » ci-dessous.
    constant_time_eq(&expected, tag)
}
```

### Flux continu — pour les grands messages {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Quelle variante HMAC choisir ? {#which-hmac-variant}

| Vous implémentez... | Utilisez |
|---|---|
| Négociation TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Négociation TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT avec HS256 | HMAC-SHA-256 |
| JWT avec HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Jeton d’API générique | HMAC-SHA-256 (étiquette la plus courte encore suffisante) |
| Protocole personnalisé, marge pour l’avenir | HMAC-SHA-512 (marge de sécurité à long terme) |

### Algorithme — pour les spécialistes {#algorithm-for-professionals}

RFC 2104 §2. Soient la taille de bloc `B` (dépendante du hachage : 64 pour
SHA-256, 128 pour SHA-384/512) et la taille de sortie `L` :

```
1. Si len(key) > B :   key' = H(key)            # pré-hacher la clé
   sinon si len(key) < B :  key' = key || 0x00...0   # compléter avec des zéros jusqu’à B
   sinon :               key' = key

2. ipad = 0x36...0x36 (B octets)
   opad = 0x5C...0x5C (B octets)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` de Verum pré-calcule `(key' XOR ipad)` et pré-initialise l’état
du hachage interne dès la construction, de sorte que les appels à `update`
alimentent directement la compression interne — aucun surcoût par octet par
rapport à SHA-256 nu.

### Vecteurs de test — RFC 4231 {#test-vectors-rfc-4231}

Les trois variantes passent tous les vecteurs de la
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Vérification ponctuelle :

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Considérations de sécurité {#security-considerations}

- **Comparaison en temps constant obligatoire.** Comparer des étiquettes avec
  `==` ouvre un canal auxiliaire temporel — l’attaquant peut déterminer
  l’étiquette octet par octet en mesurant le temps de réponse. Utilisez
  toujours [`constant_time_eq`](/fr/docs/stdlib/subtle).

- **Longueur de clé.** La RFC 2104 recommande des clés ≥ L (taille de sortie)
  octets. Les clés plus courtes fonctionnent mais réduisent la marge contre la
  force brute. Les clés plus longues que B (taille de bloc) sont pré-hachées
  à L octets.

- **HMAC vs `hash(key || msg)`.** Cette dernière construction est cassée pour
  les hachages de Merkle-Damgård (SHA-2) à cause de l’extension de longueur.
  Ne bricolez jamais un MAC maison. Utilisez HMAC.

- **Hachage en temps constant sous-jacent.** Les trois variantes SHA-2 sont
  nativement en temps constant (sans branchement dépendant des octets d’entrée).
  HMAC hérite donc de cette propriété.

- **Agilité algorithmique.** Les protocoles en aval (TLS 1.3, JWT, etc.)
  négocient la variante HMAC à l’exécution. Votre code doit accepter la
  variante correspondant à la suite cryptographique négociée.

### Erreurs courantes {#common-mistakes}

1. **Utiliser HMAC sur des données non fiables sans vérifier d’abord.** Si
   l’analyseur de charge utile plante sur une entrée malformée, la
   vérification d’étiquette ne s’exécute jamais. Toujours : analyser la
   longueur → vérifier l’étiquette → analyser le corps.

2. **Réutiliser une clé entre protocoles.** Les clés HMAC doivent être
   *séparées par domaine* : une clé par protocole, dérivée via HKDF à partir
   d’une clé maîtresse si nécessaire.

3. **Tronquer l’étiquette.** Certains protocoles tronquent HMAC-SHA-256 à
   16 octets (« HMAC-SHA-256-128 »). Cela réduit le niveau de sécurité de
   128 bits à 64 bits (borne des anniversaires). Ne tronquez pas à moins
   qu’une spécification ne l’exige explicitement (TLS 1.3 pour JWT JWS est
   acceptable ; votre protocole ad hoc ne l’est pas).

---

## Poly1305 {#poly1305}

### Qu’est-ce que Poly1305 ? {#what-is-poly1305}

Poly1305, défini dans la [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
est un **authentificateur à usage unique de Wegman-Carter**. Il produit une
étiquette de 16 octets à partir d’une clé de 32 octets et d’un message de
longueur arbitraire, et il est :

- **Très rapide** — ~10× plus rapide que HMAC-SHA-256 en logiciel.
- **À usage unique** — la clé ne doit être utilisée **qu’une seule fois**.
  Jamais plus. Réutiliser une clé permet à l’attaquant de la retrouver à partir
  de deux étiquettes.

La contrainte « à usage unique » semble intimidante mais est simple à
satisfaire : associez Poly1305 à un chiffrement par flot qui dérive une nouvelle
clé à partir d’une paire (clé, nonce) pour chaque message. C’est exactement ce
que fait l’AEAD ChaCha20-Poly1305 — la clé Poly1305 est constituée des 32
premiers octets de `ChaCha20(key, counter=0, nonce)`.

### Quand utiliser Poly1305 directement {#when-to-use-poly1305-directly}

Pratiquement jamais. Utilisez plutôt l’[AEAD `chacha20_poly1305`](/fr/docs/stdlib/security/aead)
— il gère pour vous la dérivation de clé par message et combine
authentification et chiffrement.

Le type `Poly1305` est exposé publiquement parce que :

- Vous pourriez implémenter un **AEAD personnalisé** utilisant Poly1305
  différemment (par exemple la couche interne d’un schéma d’authentification
  imbriqué, ou une variante pour la recherche académique).
- Vous pourriez intégrer un protocole (par exemple les champs `mac1` /
  `mac2` de Wireguard) qui utilise Poly1305 directement avec une clé
  éphémère.

Si aucun de ces cas ne s’applique : choisissez `chacha20_poly1305` ou HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Flux continu
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// En un seul appel
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Exemple rapide {#quick-example}

```verum
// ⚠ N’utilisez JAMAIS deux fois la même clé avec Poly1305 !
// Usage réel : dérivez `poly_key` via ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... le destinataire recalcule la même étiquette, compare avec constant_time_eq ...
```

### Algorithme — pour les spécialistes {#algorithm-for-professionals-1}

RFC 8439 §2.5. Opérant dans le corps premier GF(2^130 − 5) :

```
1. Découper la clé de 32 octets en r (16 octets bas) et s (16 octets hauts).
2. Brider r : mettre à zéro les 4 bits de poids fort des octets 3,7,11,15 et les 2 bits de poids faible de 4,8,12.
3. Accumulateur a = 0.
4. Pour chaque bloc m de 16 octets de l’entrée (dernier bloc complété par des zéros avec
   un 0x01 placé après le dernier octet de contenu) :
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (sérialisation petit-boutiste)
```

Le terme `2^128` à l’étape 4 est le bit « 1 » implicite ajouté à chaque bloc
complet ; les blocs finaux courts reçoivent ce bit explicitement à l’intérieur
du bloc complété.

L’implémentation de référence de Verum stocke `a` sous forme de cinq membres de
26 bits dans `UInt32`, effectue la multiplication par réduction paresseuse
classique vers des intermédiaires `UInt64`, et propage les retenues une fois
par bloc. La réduction finale utilise une soustraction conditionnelle en temps
constant via un masque de retenue (aucun branchement dépendant du secret).

`@cfg(feature = "crypto-accel")` remplace la multiplication interne par des
variantes vectorisées AVX2 / NEON utilisant la réduction paresseuse — débit
typique de 2–4 Gio/s contre ~100 Mio/s pour la référence.

### Justification du bridage {#clamping-rationale}

Brider `r` (masquer certains bits à 0) est ce qui rend Poly1305 sûr au sens de
la théorie de l’information pour un usage unique. Le bridage garantit que la
distribution de `r * (a + m + 2^128) mod p` pour un `r` bridé uniformément
aléatoire est quasi uniforme — la borne standard de hachage universel de
Wegman-Carter s’applique.

Ignorer ou modifier le bridage **détruit l’argument de sécurité**.
`Poly1305.new` bride automatiquement — ne le contournez pas.

### Considérations de sécurité {#security-considerations-1}

- **Clé à usage unique, sans exception.** Réutiliser la même paire `(r, s)`
  avec deux messages différents permet à l’attaquant de retrouver `r` et de
  forger des étiquettes arbitraires. La construction AEAD existe précisément pour
  l’empêcher en dérivant une nouvelle clé par nonce.

- **La longueur d’étiquette est de 16 octets.** Ne la tronquez pas. L’étiquette
  de 128 bits est la sortie standard de Poly1305 ; des étiquettes plus courtes
  abaissent la sécurité sous le seuil acceptable.

- **Vérification en temps constant.** Même règle que pour HMAC — comparez les
  étiquettes avec [`constant_time_eq`](/fr/docs/stdlib/subtle), pas avec `==`.

- **Poly1305 n’est pas une fonction de hachage.** La clé `(r, s)` fait partie
  intégrante de la sécurité ; un Poly1305 sans clé n’a aucun sens.

### Vecteurs de test — RFC 8439 {#test-vectors-rfc-8439}

Vérification ponctuelle (RFC 8439 §2.5.2) :

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = déjà inclus dans le test ; clé complète de 32 octets :
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Modules associés {#related-modules}

- [`core.hash.crypto`](/fr/docs/stdlib/hash) — la primitive SHA-2 sur
  laquelle repose HMAC.
- [`core.security.kdf.hkdf`](/fr/docs/stdlib/security/kdf) — utilise HMAC
  comme PRF sous-jacente.
- [`core.security.aead`](/fr/docs/stdlib/security/aead) — l’AEAD
  ChaCha20-Poly1305, qui est la façon dont Poly1305 est réellement utilisé dans
  TLS / QUIC.
- [`core.subtle.constant_time`](/fr/docs/stdlib/subtle) — comparaison
  d’étiquettes en temps constant (obligatoire).

## Références {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiants et vecteurs de test pour HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 pour les protocoles IETF](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, « Keying Hash Functions for Message Authentication » (1996) — la preuve de sécurité de HMAC.
- Bernstein, « The Poly1305-AES message-authentication code » (2005).
