---
sidebar_position: 7
title: "ecc — cryptographie sur courbes elliptiques"
description: "Signatures Ed25519, ECDH X25519, NIST P-256, ECVRF (RFC 9381), signatures à seuil sur courbes à couplage BLS12-381."
locale: "fr"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "92b4b17714a76c34"
slug: "/fr/docs/stdlib/security/ecc"
---

# `core.security.ecc` — cryptographie sur courbes elliptiques {#core-security-ecc-elliptic-curve-cryptography}

:::caution{title="Prise en charge des opérations sur les courbes"}

`Ed25519.generate_seed()` et `Ecvrf.generate_secret_key()` tirent 32 octets
depuis le système d’exploitation. `Scalar.from_bytes_le()` vérifie un élément
de corps BLS12-381 par rapport à l’ordre du sous-groupe. `Scalar.random()`
échantillonne un élément de corps et `BlsSecretKey.generate()` échantillonne un
scalaire secret non nul. L’interpréteur exécute ces opérations sur le code
source et le bytecode sérialisé.

La dérivation de clé publique, la signature, la vérification et les couplages
Ed25519 requièrent des primitives de courbe supplémentaires. Par exemple,
`Ed25519.public_key()` requiert `verum.ed25519.keygen`, qui ne possède aucune
implémentation enregistrée. Les constructeurs X25519 `generate_secret_key()` et
`secret_key_from_bytes()` appliquent l’écrêtage de la RFC 7748.
`P256.generate_private_key()` échantillonne un scalaire de groupe non nul et
renvoie son encodage grand-boutiste sur 32 octets. Dans l’interpréteur,
`P256.private_key_from_bytes(&raw)` lit un tableau de 32 octets dans le même
ordre. Il préserve les 32 octets, y compris les zéros en tête, pour les
scalaires de `1` à `n - 1`, où `n` est l’ordre du sous-groupe. Zéro et les
valeurs supérieures ou égales à `n` renvoient `P256Error.InvalidPrivateKey`.
Cette vérification n’offre aucune garantie temporelle.

L’interpréteur exécute la dérivation de clé publique X25519 et l’échange
Diffie–Hellman à partir du code source et du bytecode sérialisé. La compilation
native de ces appels publics peut s’arrêter lors de l’abaissement des tableaux
de taille fixe.

:::

Le module déclare cinq interfaces de courbes.

| Primitive | Courbe | Cas d’usage |
|---|---|---|
| **`ed25519`** | Edwards25519 | Schéma de signature moderne par défaut — SSH, Signal, WireGuard, certificats TLS 1.3 modernes, JWT EdDSA. Compact (cp 32 o / sig 64 o), rapide, déterministe. |
| **`x25519`** | Curve25519 (Montgomery) | Primitive ECDH par défaut — échange de clés TLS 1.3 / QUIC, flux triple-DH de type X3DH. S’associe à `pq.ml_kem` pour l’hybride post-quantique `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Déploiements validés FIPS, JWS ES256, suites ECDSA TLS. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Fonction aléatoire vérifiable — élection de leader, tirage au sort, loterie, NSEC5. Réutilise la paire de clés Ed25519. |
| **`bls12_381`** | BLS12-381 (à couplage) | Signatures à seuil + multisignatures + signatures agrégées, dorsale de couplage ZK (Halo2 / KZG10). Adoptée par Eth2 PoS, Drand, Filecoin, Zcash Sapling, certificats compacts Algorand, Chia. |

L’analyse détaillée d’X25519 qui suit constituait historiquement le cœur de
cette page ; les sections VRF et BLS12-381 à la fin documentent les primitives
plus récentes.

---

## Qu’est-ce que l’ECDH et pourquoi en avons-nous besoin ? {#what-is-ecdh-and-why-do-we-need-it}

Deux parties veulent convenir d’un secret partagé sans jamais l’envoyer sur le
réseau. Solution classique : [l’échange de clés
Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice :                              Bob :
    a  ← aléatoire                     b  ← aléatoire
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Tous deux obtiennent S = g^(ab)
```

Un attaquant qui observe le réseau voit `A` et `B`, mais pour dériver `S`, il
doit calculer `a` à partir de `g^a` (le **problème du logarithme discret**,
supposé difficile).

La construction Diffie–Hellman fonctionne dans tout groupe où le logarithme
discret est difficile. **Diffie–Hellman sur courbes elliptiques** (ECDH)
utilise un groupe de points sur une courbe elliptique au lieu d’entiers modulo
un nombre premier — des clés plus petites pour le même niveau de sécurité (32
octets contre ~400 octets).

### Pourquoi Curve25519 ? {#why-curve25519}

Daniel J. Bernstein a conçu Curve25519 en 2005 avec quelques choix brillants
qui en font aujourd’hui la courbe ECC la plus largement déployée :

1. **Équation :** `y^2 = x^3 + 486662 x^2 + x` sur le corps premier
   `2^255 - 19` (d’où « 25519 »).
2. **Forme de Montgomery + échelle de Montgomery** — la structure algorithmique
   dominante s’exécute naturellement en temps constant, sans branchement. Aucune
   précaution particulière n’est requise pour éviter les canaux auxiliaires
   temporels.
3. **Tous les scalaires sont valides** — inutile de vérifier qu’un scalaire
   aléatoire de 32 octets tombe dans la plage valide. Il suffit de l’écrêter et
   de l’utiliser.
4. **Aucune attaque de sous-groupe d’ordre premier** — les points de petit
   sous-groupe sont exactement les « points de petit ordre » qui mènent au
   secret partagé entièrement nul, que la RFC 8446 / RFC 7748 recommandent de
   rejeter (ce que notre bibliothèque fait automatiquement).
5. **Rapide en logiciel.** ~50 à 100× plus rapide que P-256 ou P-384 sans
   accélération matérielle. Idéal pour le mobile et l’embarqué.

Adoption : valeur par défaut de TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH,
Signal, WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — en
pratique, tout protocole de sécurité moderne.

### Contexte post-quantique {#post-quantum-context}

L’ECDH classique cède face à l’algorithme de Shor sur un ordinateur quantique.
La solution hybride post-quantique actuelle dans TLS 1.3 / QUIC est l’échange
de clés **combiné** `X25519MLKEM768` (Chrome 131+, Cloudflare ~36 % du HTTPS,
Apple iMessage) : exécuter X25519 ET ML-KEM-768 simultanément, puis passer les
deux secrets partagés ensemble dans une KDF. L’échange est sûr si L’UN OU
L’AUTRE est sûr — une double ceinture contre une cassure classique de ML-KEM
comme contre une cassure quantique de l’ECDH.

Une construction hybride nécessite à la fois la multiplication scalaire X25519
et l’encapsulation de clé ML-KEM. Verum déclare les deux interfaces séparément.
[Référence ML-KEM](/fr/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Types
    X25519SecretKey,        // [Byte; 32] — scalaire écrêté
    X25519PublicKey,        // [Byte; 32] — coordonnée u
    X25519SharedSecret,     // [Byte; 32] — résultat du DH
    X25519Error,
    // Tailles
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — point de base RFC 7748 (u=9)
    // Opérations
    X25519,                 // type espace de noms
};

public type X25519Error is
    | AllZeroOutput         // le pair a envoyé un point de petit ordre (attaque !)
    | BackendNotReady;      // dorsale intrinsèque manquante (erreur de compilation)

implement X25519 {
    pub fn generate_secret_key() -> X25519SecretKey;
    pub fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    pub fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    pub fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Les trois types de 32 octets sont des types nominaux distincts — vous ne
pouvez pas passer accidentellement une clé publique là où un secret était
attendu (erreur à la compilation).

## Démarrage rapide — échange ECDH complet {#quick-start-full-ecdh-exchange}

### Configuration des deux extrémités {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (localement)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (localement)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Échange réseau : Alice envoie alice_pk à Bob, Bob envoie bob_pk à Alice ---

// Alice calcule le secret partagé
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob calcule le secret partagé
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Utiliser le secret partagé — toujours via HKDF {#using-the-shared-secret-always-via-hkdf}

Le secret partagé brut n’est **pas** sûr pour être utilisé directement comme
clé AEAD. Passez-le toujours par HKDF pour obtenir des clés de session
uniformément distribuées :

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, _> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... dériver mac_key, nonce_iv de manière similaire ...
    Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

C’est la forme de base de la chaîne de TLS 1.3 « early secret » → « handshake
secret » → « master secret ».

### Vecteurs de test déterministes {#deterministic-test-vectors}

Pour des tests reproductibles, fournissez directement un scalaire écrêté :

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes applique l'écrêtage automatiquement
```

Il s’agit du scalaire `alice` de la RFC 7748 §6.1 ; associez-le au scalaire de
Bob tiré de la même RFC pour des tests aller-retour déterministes.

---

## Détails de l’algorithme — pour les spécialistes {#algorithm-details-for-professionals}

### Écrêtage des scalaires (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 impose que les scalaires satisfassent :

```
scalar[0]  &= 248     // effacer les 3 bits de poids faible
scalar[31] &= 127     // effacer le bit de poids fort
scalar[31] |=  64     // positionner le deuxième bit de poids fort
```

Effets :

1. Le bit de poids fort est fixé → le nombre d’itérations de l’échelle de
   Montgomery est constant quel que soit le scalaire secret. Crucial pour le
   temps constant.
2. L’effacement des 3 bits de poids faible garantit que le scalaire est un
   multiple du cofacteur (8) → élimine toute contribution de la composante de
   torsion de petit ordre.
3. La mise à 1 du bit 254 garantit des scalaires ≥ 2^254 → bloque toute une
   classe d’attaques sur les scalaires faibles.

Nos fonctions `secret_key_from_bytes` et `generate_secret_key` appliquent cet
écrêtage automatiquement. Les appelants ne voient jamais de scalaire non écrêté.

### Échelle de Montgomery (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

La multiplication scalaire `k * P` sur une courbe de Montgomery utilise
l’**échelle de Montgomery** :

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

En pratique, les implémentations utilisent un **échange conditionnel** (`cswap`)
pour unifier les deux branches en un unique chemin de code en temps constant.
C’est ce qui rend Curve25519 célèbre pour sa facilité d’implémentation sûre.

L’API X25519 appelle `verum.x25519.scalar_mult`. La dérivation de clé publique
et l’ECDH requièrent une implémentation de cette opération dans le registre des
intrinsèques.

### Point de base {#base-point}

Le point de base de la RFC 7748 est `u = 9`. Le calcul de `public_key(sk)`
exécute l’échelle sur le point de base :

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G sur Curve25519   # en représentation de Montgomery
```

`BASE_POINT` est exposé publiquement comme `[Byte; 32]` (représentation
petit-boutiste de 9) pour quiconque doit calculer explicitement `sk * G` — par
ex. pour vérifier par lots plusieurs clés publiques.

### Rejet de la sortie entièrement nulle {#all-zero-output-rejection}

Lorsque le pair envoie un « point de petit ordre » (l’un des 12 points de
petit ordre sur Curve25519), le secret partagé `sk * peer_pk` est **le point
tout à zéro**. Cela peut se produire :

- **Accidentellement** — de mauvaises implémentations générant des clés
  invalides.
- **Malicieusement** — dans certains scénarios d’attaque sur les négociations
  TLS, un `all-zero shared secret` permet à l’attaquant de forcer les clés de
  session à une valeur connue.

La RFC 8446 §7.4.2 et la RFC 7748 §6.1 imposent toutes deux de rejeter les
secrets partagés entièrement nuls. La fonction `diffie_hellman` de Verum le fait
automatiquement et renvoie `Err(X25519Error.AllZeroOutput)`. Les appelants
doivent traiter cette erreur comme un échec fatal de négociation.

### Tailles et conversions {#sizes-and-conversions}

Les trois types sont `[Byte; 32]` sur le fil :

- **Clé secrète** : scalaire écrêté, octets petit-boutistes. Ne jamais
  divulguer.
- **Clé publique** : coordonnée u (Montgomery-X) de `sk * G`. Peut être envoyée
  en clair.
- **Secret partagé** : coordonnée u de `sk * peer_pk`. À passer par HKDF avant
  utilisation.

### Propriété contributive — pourquoi `AllZeroOutput` importe {#contributory-property-why-allzerooutput-matters}

La RFC 7748 spécifie que `X25519(k, u)` **est** la coordonnée u de `k * u`.
Elle ne précise PAS s’il faut rejeter les valeurs de u « dégénérées ». La RFC
appelle ce choix « contributif » par opposition à « non contributif » :

- **Contributif** (ce que font TLS 1.3 / QUIC) : rejeter la sortie entièrement
  nulle. Exige que les deux parties contribuent de manière non triviale au
  secret.
- **Non contributif** (ce que fait Signal) : accepter la sortie entièrement
  nulle et en dériver d’autres clés. Cela permet à un participant de fixer
  unilatéralement le secret partagé.

Nous choisissons par défaut le mode contributif car c’est ce qu’exige TLS 1.3.
Si vous avez besoin du mode non contributif (Signal, certaines variantes
X3DH), interceptez `AllZeroOutput` et poursuivez.

---

## Considérations de sécurité {#security-considerations}

`X25519.generate_secret_key()` remplit un tableau de taille fixe à partir du
système d’exploitation. Les deux constructeurs de clé secrète X25519 effacent
les trois bits de poids faible du premier octet, effacent le bit de poids fort
du dernier octet et positionnent son deuxième bit de poids fort.
`X25519.diffie_hellman` vérifie les 32 octets après la multiplication scalaire
et renvoie `X25519Error.AllZeroOutput` pour un résultat entièrement nul.

### Ce que vous devez gérer {#what-you-must-handle}

- **Stockage de la clé secrète.** Les scalaires écrêtés de 32 octets sont aussi
  sensibles que des clés à long terme. Stockez-les dans un coffre de clés
  sécurisé ; effacez la mémoire à la libération (voir
  [`util`](/fr/docs/stdlib/subtle) pour `zeroise`).
- **KDF en aval.** N’utilisez jamais `X25519SharedSecret` brut comme clé AEAD.
  Passez-le par HKDF avec un sel et un contexte `info` spécifiques au protocole
  (voir [`kdf`](/fr/docs/stdlib/security/kdf)).
- **Prévention du rejeu.** L’ECDH seul n’empêche pas le rejeu. Associez-le à
  un nonce ou à un numéro de séquence.
- **Authentification.** L’ECDH éphémère-éphémère offre une confidentialité
  persistante parfaite MAIS aucune authentification. Combinez-le avec des
  signatures (ML-DSA ou, une fois disponible, Ed25519) si vous devez savoir
  que vous communiquez avec le bon pair.

### L’attaque par point de petit ordre en détail {#low-order-point-attack-in-detail}

Si le pair envoie :

- Le point identité (`u = 0`),
- La coordonnée `y` d’un point de 2-, 4- ou 8-torsion, ou
- L’une des 9 coordonnées `u` spécifiques de « petit ordre » répertoriées sur
  [Curve25519](https://cr.yp.to/ecdh.html),

alors `sk * peer_pk` est toujours égal à l’identité, quelle que soit votre clé
secrète. Cela signifie que le secret partagé est identique pour chaque
participant — l’attaquant le connaît.

Notre fonction `diffie_hellman` calcule le résultat, le compare au motif
entièrement nul et renvoie `AllZeroOutput` afin que la négociation échoue en
toute sécurité.

### DH non authentifié — la moitié manquante {#unauthenticated-dh-the-missing-half}

X25519 fournit la **confidentialité** (l’attaquant ne peut pas apprendre le
secret partagé) mais PAS **l’authentification** (l’attaquant pourrait se faire
passer pour le pair par une attaque de l’homme du milieu). Les protocoles réels
associent l’ECDH à :

- **Des clés éphémères signées par certificat** (TLS 1.3 avec
  `CertificateVerify`).
- **Des clés d’identité prépartagées** (Signal, Noise).
- **Une vérification TOFU / d’empreinte** (`known-hosts` SSH).

La primitive `X25519` seule n’est qu’une couche d’une pile d’authentification
plus vaste. Ne l’utilisez pas nue à moins que les deux parties disposent déjà
d’un canal authentifié.

---

## Vecteurs de test — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Ces valeurs proviennent de la RFC 7748 et donnent les résultats attendus pour
la multiplication scalaire. L’opération d’écrêtage disponible peut être
exercée séparément.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/ecc/ed25519.vr`   | Signatures Ed25519 — surface + distribution d’intrinsèques |
| `core/security/ecc/p256.vr`      | NIST P-256 — surface + distribution d’intrinsèques |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 — surface + distribution d’intrinsèques |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI selon RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Opérations de groupe BLS12-381 + couplage + signatures IETF + seuil |

## Modules connexes {#related-modules}

- [`core.security.pq.ml_kem`](/fr/docs/stdlib/security/pq) — à associer à
  X25519 pour l’hybride post-quantique `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/fr/docs/stdlib/security/kdf) — post-traitez
  toujours le secret partagé via HKDF.
- [`core.subtle`](/fr/docs/stdlib/subtle) — `zeroise` pour effacer la mémoire
  des scalaires ; `constant_time_eq` si vous comparez des clés publiques.
- [`core.net.tls`](/fr/docs/stdlib/net/tls/) — consomme X25519 dans le
  `key_share` de négociation TLS 1.3.

## Références {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` de TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Le projet fiat-crypto](https://github.com/mit-plv/fiat-crypto) — travaux de recherche sur la synthèse d’arithmétique de corps vérifiée
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — recommandations pour la cryptographie basée sur le logarithme discret

---

## ECVRF — Fonction aléatoire vérifiable (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

Une VRF est une fonction pseudo-aléatoire « vérifiable » : le détenteur de la
clé secrète produit une sortie unique pour toute entrée ainsi qu’une *preuve*
d’exactitude ; quiconque possède la clé publique peut vérifier la preuve. La
sortie est infalsifiable et pseudo-aléatoire même vis-à-vis de la clé publique.

### Où les VRF sont utilisées {#where-vrfs-are-used}

* **Élection équitable de leader** — proposant de bloc sélectionné par VRF sur
  une graine de tour. Le leadership est vérifiable mais imprévisible à
  l’avance.
* **Tirage au sort** dans les comités pondérés par mise (Algorand, drand).
* **Anti-énumération dans DNS** — NSEC5 utilise VRF pour masquer l’ensemble
  d’existence des enregistrements de zone.
* **Loterie / distribution VRF-NFT** — aléa sur chaîne prouvablement équitable.

### Suite cryptographique {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — groupe Edwards25519 +
hachage SHA-512 + hachage vers la courbe par essai et incrément. Figée comme
unique suite en v0.1.

### Tailles sur le fil {#wire-sizes}

| Objet | Taille |
|-------|--------|
| Clé secrète (= graine Ed25519) | 32 o |
| Clé publique | 32 o |
| Preuve π (Γ‖c‖s = 32+16+32) | 80 o |
| Sortie β (SHA-512 de l’encodage canonique de Γ) | 64 o |

### Réutilisation de clés avec Ed25519 {#key-reuse-with-ed25519}

La clé secrète `sk` de 32 octets **est** la graine Ed25519 bit pour bit ; la
clé publique `pk` de 32 octets **est** la clé publique Ed25519 bit pour bit.
La séparation de domaine provient du marqueur de suite ECVRF (`0x03`) préfixé
dans chaque hachage interne, de sorte qu’une seule clé de compte sert les deux
protocoles sans contrefaçon croisée entre protocoles (la RFC 9381 §3 approuve
ce double usage).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Prouver — déterministe ; même (sk, alpha) → même (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 o)
//  r.output: VrfOutput (64 o — pseudo-aléatoire)

// Vérifier — le rejet en mode strict (s ≥ L, Γ hors courbe, pk de petit ordre)
// remonte sous forme de VrfError typé.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Tirage numérique dans [0, modulus) — sans biais par rejet.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Déterminisme {#determinism}

Comme la signature Ed25519, la preuve ECVRF est **entièrement déterministe**.
Aucun aléa frais au moment de la preuve. Le nonce déterministe est dérivé de
`sk` et `alpha` via SHA-512 (RFC 9381 §5.4.2.2).

### Références {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Historique des brouillons IRTF CFRG — `draft-irtf-cfrg-vrf-15` (devenu RFC 9381 sans errata).

---

## BLS12-381 — signatures à seuil sur courbes à couplage {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 est la courbe elliptique à couplage adoptée par les protocoles
modernes qui nécessitent des signatures courtes ainsi qu’une composition à
seuil ou par agrégation : Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard,
certificats compacts Algorand, Chia.

### Résumé de la courbe {#curve-summary}

* Corps premier 𝔽_p avec p ≈ 2²⁸¹ (~128 bits de sécurité classique).
* G1 : sous-groupe d’ordre premier de E(𝔽_p) d’ordre r ≈ 2²⁵⁵.
  Point compressé : **48 o**.
* G2 : sous-groupe d’ordre premier de E'(𝔽_p²) de même ordre r.
  Point compressé : **96 o**.
* GT : racines r-ièmes de l’unité dans 𝔽_p¹². Cible du couplage. **576 o** (12 × 48 o).
* Couplage e : G1 × G2 → GT (Ate optimal, boucle de Miller ~64 bits).

### Deux suites cryptographiques {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // clé publique G1 (48 o), signature G2 (96 o) — défaut Eth2 / Drand
    | MinSig;   // clé publique G2 (96 o), signature G1 (48 o) — Filecoin StorageMarket
```

Le brouillon IETF fige les deux. `MinPk` est canonique pour le BFT de
validateurs à seuil + multisignature (chaque chaîne moderne à ensemble de
validateurs l’utilise). `MinSig` est canonique lorsque les signatures
individuelles dominent.

Mélanger les suites au sein d’un agrégat lève `BlsError.AggregateMismatch` à
l’exécution — la règle porteuse qui empêche la plupart des bogues BLS en
production.

### Surface d’API {#api-surface}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Génération de clé.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Signer + vérifier.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multisignature (tout le monde signe le même m). PoP requise au préalable.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let agg_sig = aggregate_signatures(&[sig1, sig2, sig3])?;
let agg_pk  = aggregate_public_keys(&[pk1, pk2, pk3])?;
fast_aggregate_verify(&[pk1, pk2, pk3], b"message", &agg_sig)?;

// Vérification agrégée (chaque signataire a son propre message).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### Seuil (Shamir t-sur-n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Combiner ≥ t parts en une signature complète sous la clé publique de groupe.
// Interpolation de Lagrange dans 𝔽_r sur des identifiants de part distincts.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hachage vers la courbe {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` et `G2Point.hash_to_curve(msg, dst)`
implémentent la RFC 9380 §8.8.{1,2} : SSWU + XMD:SHA-256. Les marqueurs DST
sont figés par `BlsCipherSuite.dst()` conformément au brouillon IETF §4.2.3.

### Dorsale {#backend}

L’API BLS déclare des opérations pour l’arithmétique de groupe et les
couplages. La dérivation de clé publique, la signature et la vérification
requièrent des implémentations de ces opérations. Le constructeur et
l’échantillonneur de scalaires s’exécutent indépendamment.

### Références {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Signatures BLS de l’IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — fixation des paramètres BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing to Elliptic Curves
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — astuce anti-clé malveillante
