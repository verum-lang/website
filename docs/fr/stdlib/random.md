---
sidebar_position: 9
title: "random — aléatoire sécurisé vs déterministe"
description: "Entropie cryptographiquement sûre du système d'exploitation (core.random.secure) séparée dès la ligne mount des PRNG reproductibles fonctionnels ou à état et des lois de probabilité (core.random.deterministic)."
status: partial
status_detail: "Les assistants CSPRNG du SE (core.random.secure) ainsi que les PRNG déterministes, lois de probabilité, permutations et mélanges (core.random.deterministic) sont couverts sous l’interpréteur dans core-tests/random/{secure,deterministic} et core-tests/math/random ; la parité AOT native multiplateforme reste suivie."
locale: "fr"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/fr/docs/stdlib/random"
---

# `core.random` — Aléatoire cryptographique et déterministe {#core-random-cryptographic-and-deterministic-randomness}

`core.random` siège dans l’**Anneau 1.5 (`byte-primitive`)** et scinde délibérément l’aléatoire en deux sous-modules **sans réexportation à la racine**, obligeant chaque appelant à déclarer sa garantie de sécurité dès la ligne `mount` :

## Choisir un module d’aléatoire {#choosing-a-randomness-module}

| Module | Garantie | Initialisable par graine / reproductible | Mode de défaillance | À utiliser pour |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Imprévisible pour un adversaire observant un nombre arbitraire de sorties antérieures (CSPRNG du SE). | Non | Échec sûr (*fail-closed*) : le processus s’arrête si l’entropie du SE échoue (ne se replie jamais sur un PRNG). | Clés, nonces, IV, sels, jetons de session, aveuglement de parts de clés, jetons de réinitialisation de mot de passe. |
| `core.random.deterministic` | Reproduction exacte du flux à partir d’une graine explicite `UInt64` ; clés fonctionnelles divisibles pour tâches parallèles. | Oui | Calcul pur (assertions sur les paramètres de distribution invalides). | Simulations Monte-Carlo, tests basés sur les propriétés, jeux, mélanges, échantillonnage numérique reproductible. |

:::warning{title="La règle de choix"}
Si un adversaire ne doit pas prédire la sortie, utilisez `core.random.secure`. Si une exécution doit être reproductible à partir d’une graine, utilisez `core.random.deterministic`. Observer ne serait-ce qu’une poignée de sorties de `XorShift128` ou `PCG` expose leur état interne — n’utilisez jamais `core.random.deterministic` pour des clés, nonces, sels ou jetons.
:::

## Démarrage rapide {#quick-start}

Tirez des entiers imprévisibles depuis le CSPRNG du SE via `core.random.secure`, et construisez des flux reproductibles initialisés par graine ou des sous-flux PCG indépendants via `core.random.deterministic` :

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG du système d’exploitation {#core-random-secure-operating-system-csprng}

`core.random.secure` remplit des tampons d’octets directement depuis le CSPRNG de la plateforme via `@intrinsic("random_u64")` (et les opérations VBC d’exécution `RandomU64` / `RandomFloat`) :

- **Linux :** appel système direct `getrandom(2)` réessayant sur `EINTR` (sans libc).
- **macOS :** `getentropy(3)` via `libSystem`.
- **Windows :** `BCryptGenRandom` (interpréteur) / `ProcessPrng` (AOT natif).
- **Cibles non prises en charge :** arrêt immédiat du processus (aucun repli sur l’horloge ni en espace utilisateur).

Le code d’exécution bas niveau nécessitant un tirage faillible en tranche d’octets utilise `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Référence de l’API sécurisée {#secure-api-reference}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Écrase tous les `buf.len()` octets sur place avec de nouveaux octets du CSPRNG du SE. Les listes de longueur nulle sont sans effet (utilisez `List.from_elem(0_u8, n)`, et non `List.with_capacity(n)` seul). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Écrase un tableau d’octets de taille fixe alloué sur la pile avec `buf.len()` octets du CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Écrase sur place toute tranche (ou sous-tranche) mutable d’octets avec de nouveaux octets du CSPRNG du SE. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Alloue et renvoie une nouvelle `List<Byte>` de `n` octets du CSPRNG (renvoie une `List` vide lorsque `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Tire un unique entier non signé cryptographiquement sûr depuis le CSPRNG du SE. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Tire un entier cryptographiquement sûr et sans biais uniformément dans `[0, bound)` par échantillonnage par rejet (renvoie `0_u64` si `bound <= 1_u64`). |

Les API cryptographiques de haut niveau (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) puisent dans le CSPRNG en interne ; appelez `core.random.secure` directement lors de la construction de nonces, sels ou jetons personnalisés :

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Garanties d’exécution, d’entropie matérielle et d’encodage filaire {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNG du SE adossés au matériel :** les CSPRNG de plateforme se réensemencent depuis des sources d’entropie matérielles (`RDRAND` sur x86, instructions d’entropie ARM et pools d’interruptions du SE) et satisfont aux exigences NIST SP 800-90B.
- **Tirages flottants uniformes IEEE 754 :** les tirages `RandomFloat` du runtime calculent `(bits >> 11) * 2^-53` à partir de 53 bits cryptographiques afin que chaque valeur dyadique représentable dans `[0.0, 1.0)` soit uniforme et que l’arrondi ne produise jamais `1.0`. Les tirages mis à l’échelle sur intervalle valident les bornes numériques à la fois dans l’interpréteur et dans l’abaissement AOT natif.
- **Contrat à échec sûr (*fail-closed*) :** si l’entropie du SE ne peut pas être obtenue, le runtime s’arrête plutôt que de renvoyer des octets partiels ou faibles.
- **Enveloppe filaire VBC échappée par `0xFF` :** `RandomU64` et `RandomFloat` s’encodent dans l’enveloppe d’opcode étendu préfixée par longueur et échappée par `0xFF`, rejetant les octets d’opérandes excédentaires et les anciens opcodes non échappés avant exécution.

## `core.random.deterministic` — PRNG reproductibles et lois de probabilité {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` est écrit en Verum pur et prend en charge deux styles :

1. **Clés fonctionnelles divisibles (`RandomKey`)** — clés 128 bits de style JAX qui se scindent en sous-clés indépendantes pour un échantillonnage parallèle déterministe sans état mutable partagé.
2. **Générateurs impératifs à état (`XorShift128`, `PCG`, `Rng`)** — générateurs mutables pour les boucles séquentielles.

*(En interne, `RandomKey` et `XorShift128` utilisent une fonction de brassage privée SplitMix64 pour l’expansion de graine et la division de clés ; SplitMix64 est une fonction auxiliaire interne et non un type public.)*

### Générateurs et clés {#generators-and-keys}

#### `RandomKey` (clé fonctionnelle sur 128 bits) {#randomkey-functional-128-bit-key}

| Méthode | Signature | Description |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Étend une graine 64 bits en une `RandomKey` de 128 bits. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Scinde en deux sous-clés indépendantes. Scindez toujours avant d’échantillonner ; ne passez jamais la même clé à deux tirages. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Produit `n` sous-clés indépendantes (pour travailleurs parallèles ou échantillons vectorisés). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Incorpore de façon déterministe un indice d’étape ou un identifiant de travailleur dans une nouvelle sous-clé. |

#### `XorShift128` (XorShift128+ à état, période $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Méthode | Signature | Description |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Initialise l’état à partir d’une graine 64 bits. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Mot non signé 64 bits suivant. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme dans `[0.0, 1.0)` (53 bits). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` uniforme dans `[0.0, 1.0)` (24 bits). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Entier non biaisé par échantillonnage par rejet dans `[0, bound)` (renvoie `0` si `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` uniforme issu du bit de poids fort. |

#### `PCG` (PCG-XSH-RR 32/64 avec flux indépendants) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Méthode | Signature | Description |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Initialise un flux PCG (`inc = (stream << 1) \| 1`). Des identifiants `stream` distincts produisent des séquences statistiquement indépendantes même pour une même `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Sortie permutée 32 bits suivante. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Mot 64 bits assemblé à partir de deux tirages `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme dans `[0.0, 1.0)`. |

#### `Rng` (enveloppe impérative autour de `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` encapsule une `RandomKey` et la scinde automatiquement à chaque tirage :

- Constructeurs : `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Méthodes d’échantillonnage : `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Lois de probabilité {#probability-distributions}

Les 17 échantillonneurs fonctionnels de lois consomment une `RandomKey` :

| Fonction | Signature | Loi et remarques |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Uniforme continue sur `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Uniforme continue sur `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Uniforme discrète sur `[0, bound)` par échantillonnage par rejet. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Uniforme discrète sur `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Normale centrée réduite $\mathcal{N}(0, 1)$ par transformation de Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normale $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normale par échantillonnage par rejet sur `[low, high]` ; borne le dernier tirage après `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Exponentielle de paramètre $\lambda$ (moyenne $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Essai unique renvoyant `true` avec probabilité `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` essais de Bernoulli indépendants. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Échecs avant le premier succès ; vérifie `0.0 < p && p <= 1.0` (renvoie `0` lorsque `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$) ; algorithme de Knuth pour $\lambda < 30$, rejet normal pour $\lambda \ge 30$ ; vérifie `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) via Ahrens-Dieter ($\alpha < 1$) et Marsaglia-Tsang ($\alpha \ge 1$) ; vérifie `shape > 0.0 && rate > 0.0`. Nommée `gamma_sample` pour éviter la collision avec `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) sur `[0, 1]` à partir de deux tirages gamma indépendants. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ via `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Loi de Student à $\nu$ degrés de liberté. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) par fonction de répartition inverse. |

### Mélanges, permutations et échantillonnage {#shuffling-permutations-and-sampling}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Permutation de Fisher-Yates uniforme de `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Mélange de Fisher-Yates sur place. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Élément uniforme unique tiré de `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` tirages indépendants avec remise. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` tirages distincts via `permutation` ; vérifie `n <= v.len()`. |

### Exemple Monte-Carlo reproductible {#reproducible-monte-carlo-example}

L’utilisation de `RandomKey.fold_in` donne à chaque essai une sous-clé indépendante, quel que soit l’ordre d’exécution ou le parallélisme :

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // identique au bit près d'une exécution à l'autre

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Ne réutilisez jamais une RandomKey"}
Les valeurs `RandomKey` sont des graines déterministes, et non des curseurs mutables. Passer la même clé à deux tirages (`uniform_01(key)` et `uniform_01(key)`) produit des nombres identiques ; dérivez toujours de nouvelles sous-clés avec `split()`, `split_n(n)` ou `fold_in(tag)`.
:::

### `PCG` impératif multi-flux et mélange avec `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Lorsque vous écrivez des boucles séquentielles ou des flux de travailleurs indépendants, utilisez `PCG` avec des identifiants `stream` distincts ou `Rng` pour gérer automatiquement le découpage des clés :

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Deux flux PCG indépendants à partir de la même graine.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng à état scinde automatiquement sa RandomKey interne à chaque tirage.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Statut {#status}

| Fichier | Statut | Remarques |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — couvre `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` et `secure_range` sans biais sous l’interpréteur. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) et [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — couvre `RandomKey`, `XorShift128`, `PCG` multi-flux, `Rng`, tous les échantillonneurs de lois, permutations, mélanges et tirages sous l’interpréteur. |

## Voir aussi {#see-also}

- [`core.id`](/fr/docs/stdlib/id) — générateurs d’identifiants UUID, ULID, NanoID et Snowflake.
- [`core.subtle`](/fr/docs/stdlib/subtle) — comparaison en temps constant et mise à zéro des secrets.
- [`core.hash`](/fr/docs/stdlib/hash) — condensats cryptographiques et non cryptographiques.
- [`core.math`](/fr/docs/stdlib/math) — fonctions élémentaires, constantes et échantillonnage de tenseurs.
