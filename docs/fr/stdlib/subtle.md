---
sidebar_position: 8
title: "subtle — opérations en temps constant, mise à zéro"
description: "Opérations définies par ce que la machine ne doit PAS faire — révéler les temps d’exécution ou élider un effacement."
status: partial
status_detail: "core-tests/subtle/constant_time est stable sous l’interpréteur, et core-tests/subtle/zeroize ainsi que core-tests/security/util/constant_time disposent d’une couverture partielle dans l’interpréteur (avec la préservation du memset volatile épinglée au niveau de la génération de code) ; core-tests/security/util/zeroize reste non vérifié et la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/fr/docs/stdlib/subtle"
---

# `core.subtle` — opérations définies par ce qui ne doit PAS se produire {#core-subtle-operations-defined-by-what-must-not-happen}

**Anneau 1.5 (`byte-primitive`) — Comparaison attentive aux canaux auxiliaires et effacement mémoire volatile**

Le code ordinaire est spécifié par la valeur qu’il calcule. Les primitives de
`core.subtle` sont spécifiées par ce qui ne doit **pas** se produire pendant ce
calcul — ce qui explique pourquoi des réécritures naïves réussissent aux tests
unitaires tout en laissant fuir des secrets en production.

- `core.subtle.constant_time` — égalité de tranches d’octets, égalité de `Text`
  UTF-8 et comparaison à trois issues structurées par masquage binaire sans
  branchement plutôt que par l’opérateur `==` court-circuitant.
- `core.subtle.zeroize` — effacements mémoire volatiles (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) qui survivent à l’élimination des
  écritures mortes à tous les niveaux d’optimisation.

L’aléa réside dans [`core.random`](/fr/docs/stdlib/random), où le choix entre
un CSPRNG (`core.random.secure`) et un générateur reproductible
(`core.random.deterministic`) est explicite dès la ligne `mount`.

## Choisir une primitive résistante aux canaux auxiliaires {#choosing-a-subtle-primitive}

| Besoin | Alternative naïve qui échoue | Utiliser à la place |
|---|---|---|
| Comparer une étiquette ou une clé secrète à des octets non fiables | `==` (s’arrête au premier octet différent) | [`constant_time_eq`](#constant-time-equality) |
| Comparer des chaînes UTF-8 secrètes (condensats hexadécimaux, jetons porteurs, MAC base64) | `==` sur `Text` (court-circuite au premier octet différent) | [`constant_time_eq_text`](#constant-time-equality) |
| Comparer de grands entiers ou des tableaux d’octets secrets de longueur fixe | Boucle lexicographique `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Effacer des tranches d’octets ou des tampons secrets avant destruction | Affectation simple ou `memset` non volatile (supprimé par la DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Effacer des tampons `Text` UTF-8 secrets avant destruction | Réaffecter ou laisser `Text` être détruit sans l’effacer | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Vérifier une étiquette d’authentification HMAC ou Poly1305 à clé | Calculer l’étiquette et vérifier avec `==` | [`core.mac`](/fr/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` délèguent à `constant_time_eq`) |

## Démarrage rapide {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Égalité en temps constant {#constant-time-equality}

### Pourquoi l’opérateur `==` ordinaire échoue {#why-ordinary-fails}

Comparer deux tranches d’octets avec `==` court-circuite dès la première
discordance. Le temps d’exécution varie proportionnellement à la longueur du
préfixe correspondant, permettant à un attaquant soumettant des sondes répétées
de reconstituer une étiquette MAC ou un jeton secret octet par octet.

### Implémentation sans branchement au niveau source {#source-level-branchless-implementation}

`core.subtle.constant_time` évite les branchements dépendant des secrets et les
accès mémoire indexés par des secrets au niveau du source Verum :

- `constant_time_eq(a, b)` vérifie d’abord les longueurs publiques, puis
  parcourt chaque octet en accumulant
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` et teste `diff == 0`
  une seule fois après la boucle.
- `constant_time_eq_text(a, b)` délègue directement à
  `constant_time_eq(a.as_bytes(), b.as_bytes())` sur les tranches d’octets
  UTF-8 sous-jacentes afin que les comparaisons de chaînes secrètes partagent
  le même accumulateur sans branchement.
- `constant_time_compare(a, b)` itère sur chaque octet des tranches de même
  longueur et utilise le masque nul sans branchement
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  afin que la première différence d’octet non nulle soit verrouillée sans
  branchement dans la boucle ; seule la valeur de retour publique finale (`-1`,
  `0` ou `1`) est classifiée à la fin.

### Surface d’API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Fonction | Retour | Comportement sur longueurs inégales |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Renvoie `false` immédiatement ; la longueur est traitée comme publique |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Renvoie `false` immédiatement ; la longueur en octets UTF-8 est traitée comme publique |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Compare immédiatement les longueurs (`-1` si `a.len() < b.len()`, `1` sinon) |

:::warning{title="Frontière actuelle de génération de code pour @verify(constant_time)"}
Les trois fonctions portent `@verify(constant_time)` dans le source pour
documenter l’intention et emploient des algorithmes par masques binaires en pur
Verum qui évitent les branchements dépendant des secrets au niveau du source.
**La vérification automatique par le compilateur et la génération de code d’un
abaissement machine en temps constant n’est pas encore appliquée** : les passes
d’optimisation LLVM ne sont actuellement ni filtrées ni auditées automatiquement
par `@verify(constant_time)` pour prouver qu’aucune instruction cible
n’introduit de branchement dépendant d’un secret. Là où les garanties
temporelles au niveau matériel sont critiques, inspectez l’assembleur cible
généré pour votre plateforme et votre niveau d’optimisation.
:::

### Quand l’utiliser {#when-to-use}

Utilisez toujours `constant_time_eq` (pour les tranches d’octets) ou
`constant_time_eq_text` (pour les valeurs `Text` UTF-8) à la place de `==`
pour comparer :

- Des étiquettes d’authentification HMAC, Poly1305 ou BLAKE3 à clé (octets
  bruts, hexadécimal ou base64).
- Des condensats de mots de passe, jetons porteurs, clés d’API et identifiants
  de session.
- Des empreintes de certificats et des composantes d’octets de signature.

Le déchiffrement AEAD de haut niveau (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) appelle déjà `constant_time_eq` en interne. Si les
longueurs elles-mêmes sont secrètes, complétez les deux entrées jusqu’à une
longueur fixe commune avant de comparer.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — effacer les secrets de la mémoire {#zeroise-clearing-secrets-from-memory}

### Pourquoi la mise à zéro simple échoue {#why-plain-zeroing-fails}

Écrire des zéros dans un tampon juste avant qu’il sorte de portée est une
écriture morte : les passes d’optimisation (`DeadStoreElimination`, `MemCpyOpt`)
peuvent supprimer entièrement les écritures non volatiles, laissant les clés ou
le texte en clair dans la mémoire du processus, l’espace d’échange ou les vidages
mémoire sur incident.

### Surface d’API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` passe par l’intrinsèque VBC `secure_zero`, qui s’abaisse
en un `memset` LLVM volatile (`llvm.memset.p0.i64(..., i1 true)`). Parce que
l’écriture est volatile, les passes d’optimisation de `-O0` à `-O3` ainsi que la
LTO préservent l’écrasement.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Met à zéro une tranche d’octets via un memset volatile. Sans effet sur tranche vide.
public fn secure_zero(slice: &mut [Byte]);

/// Remplace chaque octet de `text` par NUL tout en préservant la longueur en octets.
/// Le stockage possédé est effacé par écritures volatiles ; le stockage adossé à un
/// littéral ou partagé est remplacé par un nouveau tampon rempli de zéros.
public fn secure_zero_text(text: &mut Text);

/// Met à zéro `n` octets à l’adresse `ptr` via un memset volatile.
/// Sûreté : `ptr` doit être non nul et pointer vers une zone inscriptible, détenue
/// exclusivement, d’au moins `n` octets.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Exemple rapide — effacer du matériel de clé éphémère {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Invariants et pièges {#invariants-and-pitfalls}

- **Ne désalloue pas le stockage.** `secure_zero` écrase les octets en place
  sans libérer le conteneur. Détruisez ou désallouez après l’effacement.
- **Ne couvre que le tampon fourni.** Toute copie clonée précédemment conserve
  ses octets d’origine ; évitez les clones accidentels de tampons secrets.
- **Accès exclusif requis.** L’effacement de tranche impose un accès mutable
  exclusif ; `secure_zero_bytes` exige de l’appelant qu’il garantisse la
  validité et l’exclusivité sur `n` octets.
- **Secrets à courte durée de vie et nettoyage en cas d’erreur.** Ne chargez
  le matériel de clé que pour la portée minimale nécessaire et effacez-le sur
  les chemins d’erreur comme sur les retours normaux. Évitez d’imprimer des
  tampons secrets dans les journaux ou diagnostics.

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/subtle/mod.vr` | Module chapeau exportant `constant_time` et `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` et `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` et `secure_zero_bytes` |

## Voir aussi {#see-also}

- [`core.mac`](/fr/docs/stdlib/mac) — génération d’étiquettes HMAC et Poly1305 (à associer en vérification avec `constant_time_eq`)
- [`core.security.aead`](/fr/docs/stdlib/security/aead) — chiffrement authentifié utilisant `constant_time_eq` en interne
- [`core.security.spiffe`](/fr/docs/stdlib/security/spiffe) — justificatifs d’identité de charge de travail effacés avec `secure_zero`
- [`core.random`](/fr/docs/stdlib/random) — CSPRNG `core.random.secure` et `core.random.deterministic`
