---
sidebar_position: 9
title: random — sécurisé vs déterministe
description: "Deux sortes d’aléa sous un même nom, afin que le choix soit fait une seule fois, délibérément, à la ligne mount."
locale: "fr"
canonicalId: "stdlib/random"
canonicalSha256: "7129fac76f0ea2a4"
slug: "/fr/docs/stdlib/random"
---

# `core.random` — l’aléa, séparé selon la garantie qu’il offre {#core-random-randomness-split-by-the-guarantee-it-carries}

Deux sortes d’aléa résident ici, et choisir la mauvaise est une
défaillance silencieuse et totale : la sortie semble tout aussi aléatoire dans un test et dans
un débogueur. Elles cohabitent côte à côte, sous un même nom, afin que le choix soit
fait une seule fois, délibérément, à la ligne `mount`.

| module | garantie | usage |
|---|---|---|
| `core.random.secure` | imprévisible pour un adversaire ayant observé n’importe quelle quantité de sorties précédentes | tout tirage portant un secret : clés, nonces, IV, sels, jetons de session, aveuglement de partage de clé, jetons de réinitialisation |
| `core.random.deterministic` | une graine reproduit exactement l’intégralité du flux | Monte-Carlo, simulation, tests de propriétés, mélanges, initialisation de tenseurs |

## La règle de choix {#the-choice-rule}

Si un adversaire ne doit pas pouvoir prédire la valeur, utilisez `secure`. Si une exécution doit
être répétable à partir d’une graine, utilisez `deterministic`. Rien n’a besoin des deux — un
tirage qui doit être imprévisible ne peut jamais être reproductible.

La vitesse n’est pas une raison pour se tourner vers `deterministic` : le CSPRNG de la plateforme
coûte un appel système amorti sur un tampon, et tout protocole réel consomme
beaucoup moins d’aléa qu’il n’effectue de hachages.

Observer quelques sorties de `deterministic` (PCG, XorShift128+,
SplitMix64) révèle son état interne, ce qui le rend inutilisable
pour tout ce qui est secret — et exactement ce qui le rend utile pour une
simulation reproductible.

## `core.random.secure` {#core-random-secure}

Chaque primitive cryptographique de cette bibliothèque qui a besoin d’aléa
appelle l’intrinsèque d’exécution `verum.rng.fill_secure`. Elle est liée
selon la plateforme :

- **Linux / Android** → appel système `getrandom(2)`.
- **macOS / iOS** → `arc4random_buf` (CSPRNG adossé à ChaCha20).
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`.
- **BSD** → `getrandom(2)` ou `arc4random_buf`.

Ce sont les CSPRNG du noyau/OS, réensemencés à partir de l’entropie matérielle
(RDRAND sur x86, `arch_get_random_*` sur ARM, aléa PMU, interruptions
matérielles). Ils satisfont aux exigences de générateur de bits aléatoires
de la norme `NIST SP 800-90B`.

### Lorsque vous avez besoin d’octets aléatoires {#when-you-need-random-bytes}

La plupart du temps, vous n’en avez pas besoin — les API de haut niveau s’en chargent :

- `X25519.generate_secret_key()` — utilise le CSPRNG.
- `ml_kem_keygen(variant)` — utilise le CSPRNG.
- `ml_dsa_sign(...)` — utilise le CSPRNG pour la signature couverte (hedged signing).

Si vous avez vraiment besoin d’octets aléatoires bruts (par ex. générer un nonce pour un
protocole que la bibliothèque ne prend pas directement en charge) :

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

Pour le cas courant, `core.random.secure` expose des fonctions auxiliaires
ergonomiques construites par-dessus l’intrinsèque :

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // forme à taille fixe

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // forme à taille dynamique
```

Les deux sont des fonctions libres dans `core.random.secure`. Utilisez
`List.from_elem(value, n)` pour construire une
liste de longueur `n`, et la longueur correspond à ce que remplit `fill_secure` (elle lit
`buf.len()`, de sorte qu’une liste initialisée avec `with_capacity` et de longueur nulle reviendrait
vide).

Utilisez `fill_secure_array<N>` pour une clé ou un nonce de taille fixe et fournissez sa
longueur déclarée en tant que `N`. Utilisez `fill_secure` pour une liste. Un échec de tirage
d’entropie auprès de l’OS met fin au processus avant que l’une ou l’autre fonction ne puisse revenir à son appelant.
Les générateurs de clés et de nonces ne publient donc leur résultat qu’après réussite de tous
les tirages requis.

### Ce qu’il ne faut PAS utiliser {#what-not-to-use}

**N’utilisez pas** `core.random.deterministic` ni aucun autre PRNG en espace utilisateur à des fins
cryptographiques. Ceux-ci sont déterministes, reproductibles,
optimisés pour la vitesse — parfaits pour la simulation et les tests, fatals pour la
cryptographie.

Règle empirique : **si la sortie doit jamais servir de clé,
nonce, IV, sel ou aléa de signature**, elle doit provenir de
`verum.rng.fill_secure`.

### L’échec n’est pas silencieux {#failure-is-not-silent}

Une demande d’aléa sécurisé soit réussit, soit arrête le processus.
Il n’existe volontairement aucun repli sur un PRNG et aucun chemin « au mieux » : un
appelant demande un aléa sécurisé parce qu’une clé, un nonce, un sel ou un jeton de session
en dépend, et une réponse devinable est pire qu’aucune réponse —
elle échoue silencieusement, passe tous les tests, et finit par être trouvée par un attaquant
plutôt que par nous.

## `core.random.deterministic` {#core-random-deterministic}

Générateurs reproductibles (PCG, XorShift128+, SplitMix64) et lois de
probabilité (uniforme, normale, exponentielle), ainsi que des utilitaires de mélange et de
permutation. Écrit en pur Verum ; un `RandomKey` rend un
flux fonctionnel et parallélisable.

## Voir aussi {#see-also}

- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison en temps constant et mise à zéro
- [`core.hash`](/fr/docs/stdlib/hash) — condensats, groupés par garantie
