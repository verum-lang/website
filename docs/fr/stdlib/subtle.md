---
sidebar_position: 8
title: "subtle — opérations en temps constant, mise à zéro"
description: "Des opérations définies par ce que la machine ne doit PAS faire : révéler le temps d’exécution ou élider un effacement."
locale: "fr"
canonicalId: "stdlib/subtle"
canonicalSha256: "1dd77c3bb41a1630"
slug: "/fr/docs/stdlib/subtle"
---

# `core.subtle` — opérations définies par ce qui ne doit PAS se produire {#core-subtle-operations-defined-by-what-must-not-happen}

Le code ordinaire est spécifié par la valeur qu’il calcule. Les opérations
présentées ici sont spécifiées par ce qui ne doit **pas** se produire pendant
leur calcul — c’est pourquoi une réécriture d’apparence anodine les détruit
silencieusement.

* `constant_time` — comparaison et sélection dont le temps d’exécution ne
  dépend pas des données secrètes. `==` sur deux chaînes d’octets s’arrête
  dès la première différence, de sorte que son temps d’exécution révèle la
  longueur du préfixe correct : suffisamment pour forger un tag MAC octet
  par octet.
* `zeroize` — effacements qui survivent aux optimisations. Un compilateur peut
  supprimer une écriture en mémoire qui n’est jamais relue ensuite, ce qui
  correspond exactement au cas de l’effacement d’une clé avant libération.

La génération aléatoire a été déplacée vers [`core.random`](/fr/docs/stdlib/random),
où le choix entre un CSPRNG et un générateur reproductible est effectué
explicitement.

Trois primitives dont tout programme cryptographique a besoin, réunies dans
un seul module. Chacune est minuscule mais essentielle — utiliser la mauvaise
alternative (`==` standard, un effacement adapté au débogage, le RNG
utilisateur) est la façon dont des déploiements cryptographiques réels se
retrouvent compromis.

## Pourquoi ces deux primitives ? {#why-these-two}

| Besoin | Alternative naïve qui échoue | Ce qu’il faut utiliser |
|---|---|---|
| Comparer une tranche d’octets secrète à une tranche fournie par l’utilisateur | `==` | [`constant_time_eq`](#constant-time-equality) |
| Effacer des octets secrets de la mémoire avant la libération | `= 0` / `memset` | l’intrinsèque `verum.mem.zeroise` — voir [Zeroise](#zeroise-clearing-secrets-from-memory) |
| Générer des octets cryptographiquement aléatoires | `rand.random`, `Math.random()` | l’intrinsèque `verum.rng.fill_secure` |

Le fil conducteur : chaque alternative semble correcte, passe les tests, mais
divulgue des secrets en production lorsqu’elle est soumise à des attaques
pratiques.

---

## Égalité en temps constant {#constant-time-equality}

### Le problème {#the-problem}

Supposons que vous vérifiiez un tag HMAC joint à une requête. La vérification
naïve :

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Sur les processeurs modernes, `==` sur des tranches d’octets court-circuite dès
la première non-correspondance. Le temps que prend cette fonction est
proportionnel à la longueur du préfixe qui correspond :

- 0 octet correspondant → ~1 ns.
- 1 octet correspondant → ~2 ns.
- 2 octets correspondants → ~3 ns.
- ...

Un attaquant mesurant le temps de réponse sur de nombreux sondages découvre
le tag octet par octet, en commençant par le premier octet et en progressant.
Un MAC de 32 octets (256 bits de sécurité) tombe en environ 32 × 256 = 8192
requêtes vers un serveur distant — tout à fait réalisable en pratique.

Cette attaque n’est pas théorique. La [récupération de la clé de signature
de la Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), l’[attaque
TLS Lucky 13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack) et les
[attaques temporelles sur ECDSA d’OpenSSL](https://eprint.iacr.org/2018/367)
reposent toutes sur cette même classe de canal auxiliaire temporel.

### La solution {#the-fix}

`constant_time_eq(a, b)` s’exécute pendant la même durée quel que soit
l’endroit où se trouve la première différence. L’implémentation :

```verum
pub fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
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

1. **Aucun court-circuit.** La boucle itère `a.len()` fois quoi qu’il arrive.
2. **Accumulation par XOR dans `diff`.** `diff` vaut `0` si et seulement si
   chaque octet correspond. La lecture de `diff == 0` à la fin est l’unique
   point où le résultat quitte le domaine en temps constant.
3. **La vérification de longueur n’est PAS secrète.** L’attaquant connaît déjà
   la longueur de son sondage (il l’a soumise), donc retourner tôt en cas de
   différence de longueur ne divulgue rien qu’il ne sache déjà.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Retourne true si et seulement si les deux tranches ont la même longueur ET
/// que chaque octet correspond. Le temps d’exécution est O(n) quel que soit le contenu.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Comparaison ternaire (-1 / 0 / +1 comme strcmp) — en temps constant.
/// Utilisée par la comparaison MPI dans les primitives cryptographiques sur grands entiers.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

L’attribut `@verify(constant_time)` demande au backend de génération de code
de **rejeter** toute optimisation qui réintroduirait des branchements ou des
accès mémoire dépendants des données. Les builds de production dotés de cette
annotation imposent cette contrainte à la compilation.

### Quand l’utiliser — chaque fois que vous comparez des secrets {#when-to-use-every-time-you-compare-secrets}

Utilisez toujours `constant_time_eq` (jamais `==`) pour :

- Vérifier un tag de sortie HMAC / Poly1305 / HKDF.
- Comparer un tag AEAD avec une valeur calculée (la méthode `decrypt` de
  l’AEAD le fait déjà en interne ; si vous écrivez votre propre cryptographie
  combinée, vous devez le faire aussi).
- Vérifier les « composantes entières » d’une signature ECDSA / Ed25519 / ML-DSA
  par rapport à un motif attendu.
- Vérifier des mots de passe (bien que le *hachage de mot de passe* tel
  qu’Argon2 soit plus adapté que HMAC pour les mots de passe).
- Vérifier des empreintes de certificats.
- Comparer tout secret cryptographique (clé de session, jeton bearer, …).

### Quand NE PAS l’utiliser {#when-not-to-use}

- Pour des **données non secrètes** — chemins de fichiers, URL, noms
  d’en-têtes, identifiants de protocole. `==` convient parfaitement et est plus
  rapide.
- Pour des blobs opaques **validés par préfixe de longueur** dont la longueur
  est elle-même un secret — dans ce cas, complétez d’abord les entrées jusqu’à
  une taille commune, puis comparez.

### Exemple rapide — signer un cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ PAS `expected == *tag`
}
```

### Exemple — vérifier un tag AEAD (géré pour vous) {#example-verifying-an-aead-tag-done-for-you}

Les API AEAD de haut niveau (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
utilisent déjà `constant_time_eq` en interne. Vous n’avez besoin de l’appeler
que si vous travaillez sous la couche AEAD.

### Algorithme — pourquoi `diff == 0` est sûr {#algorithm-why-diff-0-is-safe}

La vérification `diff == 0` à la fin produit un `Bool` à partir d’un entier sur
32 bits. Sur la plupart des architectures CPU, `CMP` + `SETE` compilent cela
en une seule instruction sans branchement. Sur les architectures où le
compilateur pourrait insérer un saut conditionnel, l’attribut
`@verify(constant_time)` fait en sorte que la génération de code abaisse
l’opération en manipulation binaire (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
pour rester sans branchement.

---

## Zeroise — effacer les secrets de la mémoire {#zeroise-clearing-secrets-from-memory}

### Le problème {#the-problem-1}

Lorsqu’une valeur contenant un secret (une clé privée, une clé de session, un
mot de passe) sort de la portée, les octets restent en mémoire jusqu’à ce que
quelque chose d’autre les écrase. La mémoire paginée peut atteindre le disque
via le swap ; les vidages mémoire (core dumps) peuvent la capturer ; un
attaquant post-mortem (analyse forensique d’un appareil saisi) peut les
récupérer.

Un naïf `buf = [0; 32]` ne suffit pas — un compilateur optimiseur astucieux
voit que `buf` n’est plus jamais relu et supprime entièrement l’effacement par
« élimination de stockage mort » (dead store elimination, DSE). Cela a piégé
du code cryptographique dans tous les langages : OpenSSL a dû introduire
`OPENSSL_cleanse`, libsodium dispose de `sodium_memzero`, et Rust possède la
crate `zeroize`.

### La solution {#the-fix-1}

Une fonction `zeroise` qui :

1. Écrit des zéros en mémoire.
2. Possède un effet de bord visible par le compilateur empêchant la DSE.
3. Utilise idéalement un appel système spécifique à la plateforme
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`) lorsqu’il est disponible.

### Modèle actuel — l’intrinsèque {#today-s-pattern-the-intrinsic}

L’intrinsèque du compilateur `verum.mem.zeroise` porte une indication *ne pas
élider* qui survit à la DSE et s’abaisse vers `explicit_bzero` / `memset_s` /
`SecureZeroMemory` sur les plateformes qui en exposent un :

```verum
fn wipe(buf: &mut [Byte; 32]) {
    @intrinsic("verum.mem.zeroise", buf);
}
```

Un module enveloppe stable (`core.subtle.zeroize`) figure en tête de liste des
ajouts prévus pour ce module — lorsqu’il sera disponible, l’appel se réduira à
`zeroise(buf)`. D’ici là, l’intrinsèque reste la manière faisant autorité pour
effacer des secrets.

### Bonnes pratiques — défense en profondeur {#best-practices-defence-in-depth}

- **Secrets à durée de vie courte.** Gardez les clés dans la portée aussi peu
  de temps que possible. Chargez-les depuis le trousseau de clés juste avant
  utilisation, puis mettez-les à zéro aussitôt après.
- **Pas d’affichage de débogage.** Refusez d’implémenter le formatage `Debug`
  pour les types secrets. Un futur attribut `@opaque_debug` imposera cela
  statiquement.
- **Trousseaux matériels.** Pour les clés à long terme, l’endroit idéal est
  de ne jamais se trouver du tout dans la mémoire du processus — module de
  sécurité matériel (HSM), KMS de la plateforme ou blob scellé par TPM
  déchiffré uniquement au moment de l’utilisation.
- **Évitez les pièges de destruction lors d’un panic.** Un panic pendant la
  destruction peut empêcher l’exécution de la mise à zéro. Privilégiez les
  motifs [`ScopeGuard`](https://docs.verum-lang.org/docs/stdlib/runtime) qui
  mettent à zéro à la sortie de portée dans tous les cas.

---

## Relations avec les autres modules {#relationship-to-other-modules}

- [`mac/hmac`](/fr/docs/stdlib/mac) — la famille HMAC-SHA-2. Vérifiez toujours
  les tags avec `constant_time_eq`.
- [`aead`](/fr/docs/stdlib/security/aead) — le déchiffrement AEAD utilise déjà
  `constant_time_eq` en interne.
- [`ecc/x25519`](/fr/docs/stdlib/security/ecc) — s’appuie sur
  `verum.rng.fill_secure` pour la génération de scalaires.
- [`pq/ml_kem`](/fr/docs/stdlib/security/pq) — idem pour la génération de clés.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/subtle/constant_time.vr` | Comparaison sûre vis-à-vis du temps d’exécution + comparaison ternaire |
| `core/random/secure.vr` | assistants aléatoires reposant sur l’intrinsèque `verum.rng.fill_secure` |

## Références {#references}

- [NIST SP 800-90A](https://csrc.nist.gov/publications/detail/sp/800-90a/rev-1/final) — Recommandations pour les générateurs de bits aléatoires
- [RFC 4086](https://datatracker.ietf.org/doc/html/rfc4086) — Exigences d’aléa pour la sécurité
- [Article de Bernstein sur les attaques temporelles](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — l’attaque canonique par canal auxiliaire de cache sur AES
- [Principes de conception de `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate Rust `subtle`](https://docs.rs/subtle/) — primitives en temps constant similaires pour l’écosystème Rust
