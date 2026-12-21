---
sidebar_position: 9
title: "random — aléatoire sécurisé vs déterministe"
description: "Deux formes d’aléatoire sous un même nom, afin que le choix soit fait une fois pour toutes, délibérément, à la ligne mount."
status: partial
locale: "fr"
canonicalId: "stdlib/random"
canonicalSha256: "62a88dd7f1d1fe86"
slug: "/fr/docs/stdlib/random"
---

# `core.random` — l’aléatoire, séparé selon la garantie qu’il offre {#core-random-randomness-split-by-the-guarantee-it-carries}

Deux formes d’aléatoire coexistent ici, et choisir la mauvaise constitue une défaillance silencieuse et totale : la sortie semble tout aussi aléatoire dans un test et dans un débogueur. Elles sont placées côte à côte, sous un même nom, afin que le choix soit effectué une fois pour toutes, délibérément, à la ligne `mount`.

| module | garantie | usage |
|---|---|---|
| `core.random.secure` | imprévisible pour un adversaire ayant observé une quantité quelconque de sorties précédentes | tout tirage portant un secret : clés, nonces, IV, sels, jetons de session, aveuglement d’échange de clés, jetons de réinitialisation |
| `core.random.deterministic` | une graine reproduit exactement tout le flux | Monte-Carlo, simulation, tests basés sur les propriétés, mélanges, initialisation de tenseurs |

## La règle de choix {#the-choice-rule}

Si un adversaire ne doit pas pouvoir prédire la valeur, utilisez `secure`. Si une exécution doit être répétable à partir d’une graine, utilisez `deterministic`. Rien n’a besoin des deux — un tirage qui doit être imprévisible ne peut jamais être reproductible.

La vitesse n’est pas une raison pour se tourner vers `deterministic` : le CSPRNG de la plateforme coûte un appel système amorti sur un tampon, et tout protocole réel consomme bien moins d’aléatoire qu’il ne calcule de hachages.

Observer quelques sorties de `deterministic` (PCG, XorShift128+, SplitMix64) révèle son état interne, ce qui le rend inutilisable pour tout secret — et c’est précisément ce qui le rend utile pour une simulation reproductible.

## `core.random.secure` {#core-random-secure}

`core.random.secure` puise dans le CSPRNG du système d’exploitation via l’intrinsèque d’exécution `@intrinsic("random_u64")`, qui en Tier 1 AOT est abaissé selon le triplet cible vers :

- **Linux** → appel système direct `getrandom(2)` avec nouvelle tentative sur `EINTR` (sans libc).
- **macOS** → `getentropy(3)` via `libSystem`.
- **Windows** → `ProcessPrng`.
- **Autres cibles** → arrêt du processus (aucune source de repli n’est revendiquée).

Le code bas niveau du runtime et de l’allocateur nécessitant un tirage faillible dans une tranche d’octets (comme l’initialisation des clés d’encodage de pointeurs du tas dans `core.mem.init_encoding_keys`) appelle `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`. Sous Linux, cette fonction exécute des appels système directs `getrandom(2)` ; sous Windows, elle appelle `BCryptGenRandom` ; sous macOS, elle procède par blocs de 256 octets via `core.sys.darwin.libsystem.safe_getentropy(buf, len)`, qui s’achemine par `@intrinsic("sys_getentropy", buf, len)` en Tier 0 comme en Tier 1 AOT (en validant `0 <= len <= 256` et un pointeur `buf` non nul lorsque `len > 0`). En Tier 1 AOT, `verum_sys_getentropy` utilise l’entropie réelle du système selon le triplet cible — `getentropy` + `__error` sous Darwin, boucle d’appel système direct en ligne `SYS_GETRANDOM` réessayant `-EINTR` sous Linux, `ProcessPrng` sous Windows et `-ENOSYS` sur les cibles non prises en charge — sans bouchon de mise à zéro et sans libc hors des ABI OS documentées.

Ces CSPRNG du système d’exploitation sont réensemencés à partir de l’entropie matérielle (`RDRAND` sur x86, `arch_get_random_*` sur ARM, aléa PMU, interruptions physiques) et satisfont aux exigences des générateurs de bits aléatoires `NIST SP 800-90B`.

### Quand vous avez besoin d’octets aléatoires {#when-you-need-random-bytes}

La plupart du temps, vous n’en avez pas besoin — les API de haut niveau s’en chargent :

- `X25519.generate_secret_key()` — utilise le CSPRNG.
- `ml_kem_keygen(variant)` — utilise le CSPRNG.
- `ml_dsa_sign(...)` — utilise le CSPRNG pour la signature couverte (*hedged signing*).

Lorsque vous avez directement besoin d’octets aléatoires bruts (par exemple pour générer un nonce pour un protocole personnalisé), utilisez les fonctions utilitaires de `core.random.secure` :

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // forme à taille fixe
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // remplissage en place à taille dynamique

let salt: List<Byte> = secure_random_bytes(16); // forme pratique avec allocation
```

Toutes trois sont des fonctions libres dans `core.random.secure`. Utilisez `List.from_elem(value, n)` pour construire une liste de longueur `n`, et c’est cette longueur que `fill_secure` remplit (elle lit `buf.len()`, donc une liste allouée avec `with_capacity` de longueur zéro reviendrait vide).

Utilisez `fill_secure_array<N>` pour une clé ou un nonce de taille fixe et fournissez sa longueur déclarée en tant que `N`. Utilisez `fill_secure` pour remplir une liste existante, ou `secure_random_bytes(n)` pour allouer une nouvelle `List<Byte>` de `n` octets aléatoires sécurisés. Un échec de tirage d’entropie du système d’exploitation termine le processus avant que l’une ou l’autre fonction ne puisse rendre la main à son appelant. Les générateurs de clés et de nonces ne publient donc leur résultat qu’une fois tous les tirages requis réussis.

### Ce qu’il ne faut PAS utiliser {#what-not-to-use}

**N’utilisez pas** `core.random.deterministic` ni aucun autre PRNG en espace utilisateur à des fins cryptographiques. Ceux-ci sont déterministes, reproductibles et optimisés pour la vitesse — parfaits pour la simulation et les tests, fatals pour la cryptographie.

Règle générale : **si la sortie doit un jour servir de clé, de nonce, d’IV, de sel ou d’aléa de signature**, elle doit provenir de `core.random.secure` (ou de `core.sys.common.random_bytes` pour les tirages faillibles d’entropie système bas niveau).

### L’échec n’est pas silencieux {#failure-is-not-silent}

Une demande d’aléatoire sécurisé soit réussit, soit arrête le processus. Il n’y a délibérément aucun repli sur un PRNG ni de chemin « au mieux » : un appelant demande un aléatoire sécurisé parce qu’une clé, un nonce, un sel ou un jeton de session en dépend, et une réponse devinable est pire qu’aucune réponse — elle échoue silencieusement, passe tous les tests et finit par être découverte par un attaquant plutôt que par nous.

## `core.random.deterministic` {#core-random-deterministic}

Générateurs reproductibles (PCG, XorShift128+, SplitMix64) et distributions de probabilité (uniforme, normale, exponentielle), ainsi que des utilitaires de mélange et de permutation. Écrits en Verum pur ; un `RandomKey` rend un flux fonctionnel et parallélisable.

## Voir aussi {#see-also}

- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison en temps constant et mise à zéro
- [`core.hash`](/fr/docs/stdlib/hash) — empreintes, regroupées par garantie
