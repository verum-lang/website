---
sidebar_position: 8
title: "subtle — opérations en temps constant, mise à zéro"
description: "Opérations définies par ce que la machine ne doit PAS faire — révéler les temps d’exécution ou élider un effacement."
status: partial
locale: "fr"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/fr/docs/stdlib/subtle"
---

# `core.subtle` — opérations définies par ce qui ne doit PAS se produire {#core-subtle-operations-defined-by-what-must-not-happen}

Le code ordinaire est spécifié par la valeur qu’il calcule. Les opérations ici
sont spécifiées par ce qui ne doit **pas** se produire pendant le calcul — ce
qui explique pourquoi une réécriture d’apparence évidente les détruit
silencieusement.

* `constant_time` — comparaison et sélection dont le temps d’exécution ne dépend
  pas de données secrètes. `==` sur deux chaînes d’octets s’arrête à la première
  différence, de sorte que son temps d’exécution révèle la longueur du préfixe
  correct : de quoi forger une étiquette MAC octet par octet.
* `zeroize` — effacements qui survivent à l’optimisation. Un compilateur peut
  supprimer une écriture en mémoire qui n’est plus jamais relue, ce qui est
  précisément le cas lors de l’effacement d’une clé avant sa libération.

L’aléa réside dans [`core.random`](/fr/docs/stdlib/random), où le choix entre
un CSPRNG (`core.random.secure`) et un générateur reproductible
(`core.random.deterministic`) est fait explicitement sur la ligne `mount`.

Deux petites primitives dont tout programme cryptographique a besoin résident
ici — utiliser l’alternative naïve (un `==` ordinaire ou une remise à zéro
simple que l’élimination des écritures mortes supprime) réussit aux tests
ordinaires tout en laissant fuir des secrets en production.

## Pourquoi ces deux-là ? {#why-these-two}

| Besoin | Alternative naïve qui échoue | Quoi utiliser |
|---|---|---|
| Comparer une tranche d’octets secrète à une tranche fournie par l’utilisateur | `==` | [`constant_time_eq`](#constant-time-equality) |
| Effacer des octets secrets ou un `Text` de la mémoire avant la libération | `= 0` / simple `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Le principe : chaque alternative semble correcte, passe les tests, mais laisse
fuir des secrets en production face à des attaques pratiques.

---

## Égalité en temps constant {#constant-time-equality}

### Le problème {#the-problem}

Supposons que vous vérifiiez une étiquette HMAC jointe à une requête. La
vérification naïve :

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Sur les processeurs modernes, `==` sur des tranches d’octets court-circuite dès
la première discordance. Le temps que prend cette fonction est proportionnel à
la longueur du préfixe correspondant :

- 0 octet correspondant → ~1 ns.
- 1 octet correspondant → ~2 ns.
- 2 octets correspondants → ~3 ns.
- ...

Un attaquant mesurant le temps de réponse sur de nombreux sondages apprend
l’étiquette octet par octet, en commençant par le premier octet et en
progressant. Un MAC de 32 octets (256 bits de sécurité) tombe en environ
32 × 256 = 8192 requêtes vers un serveur distant — tout à fait réalisable en
pratique.

Cette attaque n’est pas théorique. La [récupération de la clé de signature de
la Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), l’[attaque TLS
Lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack) et les [attaques
temporelles sur ECDSA dans OpenSSL](https://eprint.iacr.org/2018/367) exploitent
toutes cette même classe de canal auxiliaire temporel.

### La solution {#the-fix}

`constant_time_eq(a, b)` s’exécute pendant la même durée quel que soit
l’endroit où se situe la première différence. L’implémentation :

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Propriétés clés :

1. **Pas de court-circuit.** La boucle s’exécute `a.len()` fois quoi qu’il
   arrive.
2. **Accumulation par XOR dans `diff`.** `diff` vaut `0` ssi chaque octet
   correspond. La lecture de `diff == 0` à la fin est l’unique point où le
   résultat quitte le domaine à temps constant.
3. **La vérification de longueur n’est PAS secrète.** L’attaquant connaît déjà la
   longueur de sa sonde (il l’a soumise), donc retourner tôt sur une discordance
   de longueur ne divulgue rien qu’il ne sache déjà.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Renvoie true ssi les deux tranches ont la même longueur ET que chaque octet
/// correspond. Le temps d’exécution est en O(n) quel que soit le contenu.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Comparaison ternaire (-1 / 0 / +1 comme strcmp) — en temps constant.
/// Utilisée par la comparaison MPI dans les primitives crypto grands entiers.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

L’attribut `@verify(constant_time)` est une requête adressée au backend de
génération de code pour **rejeter** toute optimisation qui réintroduirait des
branchements ou des accès mémoire dépendants des données. Les builds de
production dotés de cette annotation imposent la contrainte à la compilation.

### Quand l’utiliser — à chaque comparaison de secrets {#when-to-use-every-time-you-compare-secrets}

Utilisez toujours `constant_time_eq` (jamais `==`) pour :

- Vérifier une étiquette de sortie HMAC / Poly1305 / HKDF.
- Comparer une étiquette AEAD à une valeur calculée (la méthode `decrypt` de
  l’AEAD le fait déjà en interne ; si vous avez écrit votre propre crypto
  combinée, vous devez le faire aussi).
- Vérifier les « composantes entières » d’une signature ECDSA / Ed25519 / ML-DSA
  par rapport à un motif attendu.
- Vérifier des mots de passe (bien qu’un *hachage de mot de passe* comme Argon2
  soit plus approprié que HMAC pour les mots de passe).
- Contrôler des empreintes de certificats.
- Comparer tout secret cryptographique (clé de session, jeton bearer, …).

### Quand NE PAS l’utiliser {#when-not-to-use}

- Pour des **données non secrètes** — chemins de fichiers, URL, noms
  d’en-têtes, identifiants de protocole. `==` convient parfaitement et est plus
  rapide.
- Pour des objets opaques **validés avec préfixe de longueur** lorsque la
  longueur est elle-même secrète — dans ce cas, complétez d’abord les entrées
  jusqu’à une taille commune, puis comparez.

### Exemple rapide — signer un cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ PAS `expected == *tag`
}
```

### Exemple — vérifier une étiquette AEAD (fait pour vous) {#example-verifying-an-aead-tag-done-for-you}

Les API AEAD de haut niveau (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
utilisent déjà `constant_time_eq` en interne. Vous n’avez besoin de l’appeler
que si vous travaillez sous la couche AEAD.

### Algorithme — pourquoi `diff == 0` est sûr {#algorithm-why-diff-0-is-safe}

Le test `diff == 0` à la fin produit un `Bool` à partir d’un entier sur 32 bits.
Sur la plupart des architectures CPU, `CMP` + `SETE` le compilent en une seule
instruction sans branchement. Sur les architectures où le compilateur pourrait
insérer un saut conditionnel, l’attribut `@verify(constant_time)` fait en sorte
que la génération de code abaisse l’opération vers de la manipulation de bits
(`diff |= (diff >> 16); diff |= (diff >> 8); …`) afin de rester sans
branchement.

---

## Mise à zéro — effacer les secrets de la mémoire {#zeroise-clearing-secrets-from-memory}

### Le problème {#the-problem-1}

Lorsqu’une valeur portant un secret (une clé privée, une clé de session, un mot
de passe) sort de sa portée, les octets restent en mémoire jusqu’à ce que
quelque chose d’autre les écrase. La mémoire paginée peut atteindre le disque via
le swap ; les vidages mémoire (core dumps) peuvent la capturer ; un attaquant
post-mortem (analyse forensique d’un appareil saisi) peut les récupérer.

Un simple `buf = [0; 32]` n’aide pas — un compilateur optimiseur avisé voit que
`buf` n’est plus jamais relu et supprime entièrement l’effacement par
« élimination des écritures mortes » (dead store elimination). Ce problème a
piégé du code cryptographique dans tous les langages — OpenSSL a dû introduire
`OPENSSL_cleanse`, libsodium possède `sodium_memzero`, Rust dispose de la crate
`zeroize`.

### La solution {#the-fix-1}

Une fonction de mise à zéro qui :

1. Écrit des zéros en mémoire.
2. Possède un effet de bord visible par le compilateur empêchant l’élimination
   des écritures mortes (DSE).
3. Idéalement, utilise un appel système propre à la plateforme
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`) lorsqu’il est disponible.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` passe par l’intrinsèque compilateur `secure_zero`, qui
s’abaisse vers un `memset` LLVM volatile (`llvm.memset.p0.i64(..., i1 true)`).
Comme l’écriture est volatile, les passes d’optimisation, y compris
l’élimination des écritures mortes et `MemCpyOpt`, la préservent de `-O0` à
`-O3` et avec le LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Met à zéro une tranche d’octets via memset volatile. Les tranches vides sont sans effet.
public fn secure_zero(slice: &mut [Byte]);

/// Remplace chaque octet de `text` par NUL tout en préservant sa longueur en octets.
/// Le stockage possédé est effacé par des écritures volatiles ; le stockage adossé
/// à un littéral ou partagé est remplacé par un nouveau tampon rempli de zéros.
public fn secure_zero_text(text: &mut Text);

/// Met à zéro `n` octets à `ptr` via memset volatile.
/// Sûreté : `ptr` doit être non nul et pointer vers une zone accessible en écriture,
/// exclusivement détenue, d’au moins `n` octets.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Exemple rapide — effacer un tampon de clé temporaire {#quick-example-wiping-a-temporary-key-buffer}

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

Invariants et pièges clés :

- **Ne libère pas le stockage.** `secure_zero` écrase les octets en place et ne
  désalloue pas le conteneur. Libérez ou désallouez la valeur après
  l’effacement.
- **Ne couvre que le tampon fourni.** Les copies créées avant l’appel à
  `secure_zero` ou `secure_zero_text` conservent leurs octets d’origine.
- **Écrasement en temps constant.** Chaque octet de la tranche est écrit sans
  branchements dépendants des données.

### Bonnes pratiques — défense en profondeur {#best-practices-defence-in-depth}

- **Secrets à durée de vie courte.** Gardez les clés dans la portée aussi peu
  de temps que possible. Chargez-les depuis le magasin de clés juste avant
  utilisation, puis mettez-les à zéro ensuite.
- **Pas d’affichage de débogage.** Refusez d’implémenter le formatage `Debug`
  sur les types secrets. Un futur attribut `@opaque_debug` imposera cela
  statiquement.
- **Magasins de clés matériels.** Pour les clés à long terme, l’endroit idéal
  est de ne jamais se trouver en mémoire de processus du tout — module de
  sécurité matériel (HSM), KMS de plateforme ou objet scellé par TPM déchiffré
  uniquement à l’usage.
- **Évitez les pièges du Drop sur panique.** Une panique pendant un `Drop` peut
  empêcher la mise à zéro de s’exécuter. Préférez des motifs
  [`ScopeGuard`](/fr/docs/stdlib/runtime) qui mettent à zéro à la sortie de
  portée dans tous les cas.

---

## Relations avec les autres modules {#relationship-to-other-modules}

- [`mac/hmac`](/fr/docs/stdlib/mac) — la famille HMAC-SHA-2. Vérifiez toujours
  les étiquettes avec `constant_time_eq`.
- [`aead`](/fr/docs/stdlib/security/aead) — le déchiffrement AEAD utilise déjà
  `constant_time_eq` en interne.
- [`random`](/fr/docs/stdlib/random) — générateurs aléatoires
  cryptographiquement sûrs et déterministes (`core.random.secure` /
  `core.random.deterministic`).

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/subtle/mod.vr` | Module chapeau réexportant `constant_time` et `zeroize` |
| `core/subtle/constant_time.vr` | Égalité sûre vis-à-vis des temps (`constant_time_eq`) et comparaison ternaire (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Effacement volatile de la mémoire (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Références {#references}

- [Article de Bernstein sur les attaques temporelles](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — l’attaque canonique par temps de cache sur AES
- [Principes de conception de `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate Rust `subtle`](https://docs.rs/subtle/) — primitives en temps constant similaires pour l’écosystème Rust
