---
sidebar_position: 5
title: intrinsics
description: "Intrinsèques du compilateur — arithmétique, opérations bit à bit, flottants, mémoire, atomiques, tenseurs, GPU, environnement d'exécution et opérations matérielles bas niveau."
status: partial
status_detail: "La couverture de conformité en interpréteur et en natif couvre les intrinsèques arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor et gpu, avec des lacunes documentées en Tier-1 AOT par sous-module suivies dans INVENTORY.md."
locale: "fr"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/fr/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrinsèques du compilateur {#core-intrinsics-compiler-intrinsics}

La passerelle fournie par le compilateur entre le code Verum et les opérations
du processeur ou de l'environnement d'exécution. Les modules de plus haut niveau
de la bibliothèque standard encapsulent ces primitives derrière des API sûres ;
cette page recense la surface brute destinée aux auteurs de l'environnement
d'exécution, aux développeurs de pilotes et aux spécialistes de la micro-optimisation.

## Privilégier les API de haut niveau de la bibliothèque standard {#prefer-high-level-apis}

La plupart du code applicatif doit monter les enveloppes sûres de plus haut niveau plutôt que d'appeler directement `core.intrinsics.*` :

| Domaine d'intrinsèques | Module de haut niveau à utiliser à la place |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Méthodes propres sur `Int`, `Float`, `UInt*`, `Int*` dans [`core.base`](/fr/docs/stdlib/base) |
| `float` (trigonométrie élémentaire, exp, sqrt, arrondi) | [`core.math`](/fr/docs/stdlib/math) |
| `atomic` (chargements, écritures, CAS, barrières) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` dans [`core.sync`](/fr/docs/stdlib/sync) |
| `memory` (allocation, copie, non initialisé) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` dans [`core.base`](/fr/docs/stdlib/base) et [`core.mem`](/fr/docs/stdlib/mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](/fr/docs/stdlib/simd), `core.math.tensor` et [`core.math`](/fr/docs/stdlib/math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](/fr/docs/stdlib/sys) et [`core.runtime`](/fr/docs/stdlib/runtime) |

## Choisir un groupe d'intrinsèques {#choosing-an-intrinsic-group}

Utilisez ce tableau de décision lors de l'implémentation de primitives bas niveau d'environnement d'exécution, d'allocateur ou de noyau qui ne peuvent pas s'exprimer à l'aide des enveloppes de plus haut niveau de la bibliothèque standard :

| Tâche | Sous-module d'intrinsèques | Ring | Notes |
| --- | --- | --- | --- |
| Arithmétique entière vérifiée, modulaire, saturante ou élargie | `core.intrinsics.arithmetic` | Ring 0 | Primitives à largeur exacte sous-tendant les opérations propres de `Int`/`UInt*` |
| Décalages, rotations, décalages en entonnoir, `clz`/`ctz`/`popcnt`, échanges d'octets | `core.intrinsics.bitwise` | Ring 0 | Déterministe en Tier 0 et Tier 1 |
| Arrondis IEEE 754, FMA/FMS, classification, réinterprétation bit à bit | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Privilégiez `core.math` pour les mathématiques scalaires portables |
| Chargements, écritures, CAS, opérations RMW sans verrou, barrières mémoire/compilateur | `core.intrinsics.atomic` | Ring 0 | Privilégiez `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Copies par pointeurs bruts, `uninit`/`zeroed`, blocs volatils, opérations brutes sur tranches | `core.intrinsics.memory` | Ring 0 | Préserve les témoins d'agencement ; privilégiez les enveloppes sûres de `core.mem` |
| Agencement de type à la compilation (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Propriétés d'agencement portées par la déclaration |
| Indications de branchement, pièges, `catch_unwind`, métadonnées cible, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG du système et frontières de déroulement de pile |
| Voies vectorielles, opérations tensorielles opaques et noyaux GPU (périphériques/flux) | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Privilégiez `core.simd` et `core.math.tensor` |
| Points d'accroche ABI d'exécution directs (async, CBGR, mémoire brute, sync, TLS, scripts) | `core.intrinsics.runtime.*` | Ring 0 | Frontière interne de l'environnement d'exécution ; utilisez `core.async`/`core.runtime`/`core.sys` |
| Registres spécifiques à l'architecture, fonctionnalités CPU, opérations noyau et MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` et `kernel` sont `@llvm_only` ; `mmio` fonctionne sur les deux niveaux |

## Démarrage rapide {#quick-start}

Appelez directement l'arithmétique vérifiée, le comptage de bits à largeur exacte et les propriétés d'agencement de type issues de la déclaration :

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Couches d'anneaux : Anneau 0 vs Anneau 1 {#ring-layering-ring-0-vs-ring-1}

| Sous-arbre | Anneau | Raison |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Anneau 0 (`primitive`, cohésif)** | Primitives centrales reconnues par le compilateur, mutuellement dépendantes de `core.base` (`Maybe`, `Result`) et `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Anneau 1 (`platform`, cohésif)** | La détection des fonctionnalités matérielles (`lowlevel.aarch64`) lit `core.sys.linux.auxv`, et `core.sys` s'appuie directement sur ces intrinsèques. |

| Catégorie | Module / Fichiers | Rôle |
|---|---|---|
| [Arithmétique](#arithmetic) | `arithmetic.vr` | Arithmétique entière/numérique vérifiée, modulaire, saturante, à débordement et élargie |
| [Opérations bit à bit](#bitwise) | `bitwise.vr` | Manipulation de bits, décalages, rotations, décalages en entonnoir, comptes de bits/zéros, échanges d'octets/bits |
| [Flottants](#float) | `float.vr` | Mathématiques élémentaires, arrondis, FMA/FMS, classification IEEE 754 et réinterprétation bit à bit |
| [Atomiques](#atomic) | `atomic.vr` | Chargements, écritures, CAS, opérations RMW génériques et typés par largeur, et barrières mémoire/compilateur |
| [Mémoire](#memory) | `memory.vr` | Copies en bloc/typées, pointeurs bruts, tranches, `uninit`/`zeroed`, `list_storage_move`, blocs volatils |
| [Informations de type](#type-info) | `type_info.vr` | Propriétés d'agencement à la compilation (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Conversion](#conversion) | `conversion.vr` | Transtypages numériques, `bitcast`, conversions d'octets selon le boutisme, codecs de bits IEEE 754 |
| [Contrôle](#control) | `control.vr` | Indications de branchement (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG OS |
| [Plateforme](#platform) | `platform.vr` | Requêtes cible (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Splat vectoriel au niveau des voies, extraction/insertion, permutation, arithmétique, réductions, masques |
| [Tenseurs](#tensor) | `tensor.vr` | Création de tenseurs à descripteur opaque, forme, algèbre linéaire, réductions, convolutions, normalisation |
| [GPU](#gpu) | `gpu.vr` | Gestion des périphériques, allocation, transferts, flux, événements, capture de graphe, lancement de noyaux |
| [Environnement d'exécution](#runtime) | `runtime/*.vr` | ABI d'exécution pour opérations asynchrones, CBGR, moteur d'E/S, mémoire brute, appels système OS, scripts, sync, texte, niveau, temps, TLS |
| [Bas niveau](#low-level) | `lowlevel/*.vr` | Intrinsèques matériels spécifiques aux architectures en Anneau 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Annotations que vous rencontrerez sur les déclarations d'intrinsèques :
- `@intrinsic("…")` — associe une déclaration à une clé d'intrinsèque VBC enregistrée.
- `@llvm_only` — disponible uniquement lors de l'abaissement vers LLVM (absent de
  l'interpréteur VBC).
- `@inline(always)` — le compilateur procède toujours à l'inlining.
- `@target_feature(enable = "…")` — requiert une fonctionnalité matérielle spécifique du processeur cible.

---

## Clés d'intrinsèques non enregistrées {#unimplemented-intrinsic-keys}

Une fonction déclarée avec une clé `@intrinsic` non enregistrée échoue de
manière sécurisée (fail-closed) : la compilation du code utilisateur émet un
avertissement sur la clé inconnue, et l'appel à la fonction déclenche un piège
(trap) à l'exécution nommant la clé manquante au lieu de renvoyer une valeur
factice.

Toutes les clés d'intrinsèques dans l'espace de noms `verum.*` déclarées dans
`core/` (`verum.io.write_stderr`, `verum.process.exit` et
`verum.x25519.scalar_mult`) sont enregistrées dans le registre VBC, ne laissant
aucune clé `verum.*` non implémentée dans la bibliothèque standard. Les
primitives cryptographiques (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 et
schémas post-quantiques), TLS 1.3, QUIC, HTTP/3, les opérations flottantes
IEEE 754 déterministes (`core.math.ieee754_deterministic`), l'identité SPIFFE,
Kubernetes et les clients de magasins de secrets (`core.security.secrets`) sont
implémentés en Verum pur au-dessus des primitives VBC enregistrées plutôt que
par des intrinsèques hôtes non implémentés.

Les primitives du langage et de la bibliothèque standard sont implémentées
directement sous forme d'intrinsèques VBC enregistrés, abaissés par
l'interpréteur et le backend natif LLVM, sans aucune couche intermédiaire
C/C++ écrite pour le projet. La sélection de la cible et les restrictions de
niveau s'appliquent (par exemple, les intrinsèques matériels `@llvm_only` ne
sont pas disponibles dans l'interpréteur VBC). Les
[outils CLI](/fr/docs/tooling/cli) signalent les diagnostics d'intrinsèques
propres à la cible sélectionnée.

## État de conformité par sous-module {#conformance-status-by-submodule}

Les statuts suivent la [convention de statut](./status-convention.md), avec
des suites de conformité sous `core-tests/intrinsics/<module>/`.

| Sous-module | Statut | Suite de conformité et notes |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — les opérations entières génériques vérifiées et saturantes respectent les largeurs déclarées des opérandes ; les autres familles d'opérations nécessitent une validation distincte. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — les décalages principaux, rotations, comptes de bits et échanges sont couverts ; un sous-ensemble de régressions reste suivi. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — les fonctions élémentaires, d'arrondi (`roundeven`/`rint`/`nearbyint` via `RoundEvenF64`), d'extrema (`minimum`/`maximum`) et les utilitaires de classification sont couverts sur les deux niveaux ; la négation flottante polymorphe (`fneg`/`fms`) reste limitée lors de l'abaissement AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — opérations au niveau valeur et passerelle de pointeurs bruts ; `uninit<T>()` et `zeroed<T>()` conservent les métadonnées d'agencement de stockage déclaré (`InitMemory`) à travers l'instanciation générique sur les deux niveaux. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — la suite de l'interpréteur exerce load/store/RMW/CAS/barrières ; le traitement du tuple `(observed, succeeded)` du compare-and-swap en AOT et le stockage atomique sur pointeur brut adossé à `List` restent partiels. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — les propriétés de type préservent les témoins de déclaration dans les deux niveaux ; `needs_drop<T>()` lit le plan de destruction déclaré et refuse les témoins incomplets. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — voir [limitations des conversions d'octets](#byte-conversion-limitations) ; la réinterprétation de bits Float32 comporte également une limitation AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — les indications de branchement, les opérations neutres et les utilitaires aléatoires du système passent sous l'interpréteur ; la récupération de charges utiles de panique via `catch_unwind` et le déballage de `expect<T>` générique dans les opérations arithmétiques restent limités. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — métadonnées cible, capacité atomique, requêtes de fonctionnalités CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — l'interpréteur exécute les noyaux CPU complets ; l'AOT abaisse le groupe central et déclenche un piège explicite sur les opérations non prises en charge. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` s'abaisse actuellement vers un repli scalaire mono-voie ; `gpu` ne dispose pas d'une conformité backend complète. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` fonctionne sur les deux niveaux ; `x86_64`, `aarch64` et `kernel` sont privilégiés/`@llvm_only` et indisponibles dans l'interpréteur. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — les suites de pont runtime couvrant requêtes de niveau, horloges, mémoire brute, CBGR, futex/spinlock/barrières/waitgroup et emplacements TLS passent sous l'interpréteur. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — le pont runtime bas niveau pour UTF-8 et l'encodage texte passe les suites unitaires et de propriétés sous l'interpréteur ; certains chemins d'intégration restent partiels. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — les ponts d'intrinsèques bas niveau pour le moteur d'E/S et les appels système OS restent non vérifiés. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — l'interpréteur couvre la classification des issues, `last_error_kind`, les globales, le carburant du bac à sable et le marshaling de `List` ; l'AOT sans point d'accroche compilateur signale le type d'erreur `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — déclarations ABI brutes ; privilégiez les enveloppes typées dans `core.async` et `core.sys`. |
| `mod` chapeaux | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — privilégiez les listes explicites de réexportation plutôt que les montages à accolades avec joker. |

Limitations transverses ouvertes : déréférencement de pointeurs bruts sous les
vérifications de Niveau 0, résolution non déterministe des montages à accolades
avec joker dans les modules chapeaux, certains corps génériques précompilés
d'intrinsèques hors de la suite arithmétique, conversion des littéraux `Int`
nus vers des paramètres `USize`/`ISize` sur les fonctions libres précompilées,
sélection de la branche de repli de `@cfg` sur les éléments `const`, et
isolation de l'état entre tests lors d'exécutions fortement concurrentes de
l'interpréteur.

---

## Arithmétique {#arithmetic}

Arithmétique générique sur `<T>` sans contrainte ou `<T: Integer>`. Plusieurs variantes couvrent les
sémantiques vérifiée (`checked`), modulaires (`wrapping`), saturante (`saturating`)
et à signalement de débordement (`overflowing`).

Pour des arguments entiers du même type, `checked_add`, `checked_sub` et
`checked_mul` renvoient `None` si le résultat exact sort de l'intervalle de ce
type. Les variantes correspondantes `saturating_add`, `saturating_sub` et
`saturating_mul` bornent le résultat à la limite la plus proche. Par exemple,
additionner 250 et 10 en tant que `UInt8` donne `None` pour l'addition vérifiée
et 255 pour l'addition saturante. Avec des opérandes `Int64`, les mêmes appels
renvoient `Some(260)` et 260.

```verum
// Opérations de base
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Vérifiées — renvoient Maybe<T> ; None en cas de débordement
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Signalement de débordement — renvoie (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Modulaires — arithmétique modulaire, sans débordement
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturantes — bornent à T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Comparaison
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Arithmétique large
widening_mul<T: Integer>(a, b) -> (T, T)          // poids faible, poids fort
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilitaires
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` renvoie les moitiés basse et haute du produit non signé à la
largeur d'entier déclarée. `widening_mul_signed` interprète les deux opérandes
comme des valeurs signées en complément à deux de cette largeur. `carrying_add`
et `borrowing_sub` renvoient une retenue ou un emprunt non signé à la même
largeur, y compris lorsque les arguments ont un type signé. Par exemple,
multiplier deux valeurs `255_u8` produit `(1_u8, 254_u8)`. Les opérations sur
mots acceptent les entiers primitifs et leurs alias transparents via
`core.base.protocols.Integer`. La conversion d'une valeur `UInt128` avec `as T`
utilise la largeur et la nature signée ou non de la destination lorsque
`T: Integer`. Par exemple, `254_u128` devient `-2_i8` pour `Int8` et `254_u8`
pour `UInt8`. Les types enregistrements définis par l'utilisateur peuvent
fournir une arithmétique au moyen de protocoles d'opérateurs tels que `Mul`.

Des variantes à largeur explicite (par ex. `wrapping_add_u32`, `saturating_mul_u8`)
sont fournies pour éviter l'instanciation générique dans les chemins critiques.

### Conditions de panique sur les formes piégeantes {#panic-conditions-on-the-trapping-forms}

Les opérations autres que `checked_*` / `wrapping_*` / `saturating_*` entrent
en panique sur les entrées ci-dessous. Utilisez la famille `checked_*` pour
récupérer sans panique.

| Opération | Panique sur (entier signé T) | Comportement flottant |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | débordement positif / négatif | IEEE 754 — sature à `±inf` |
| `div` | `b == 0` ; **également** `T.MIN / -1` (le résultat mathématique n'est pas représentable) | `x / 0.0 = ±inf` ; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0` ; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (le résultat mathématique `\|T.MIN\|` n'est pas représentable) | inverse le signe / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (la paire `T.MIN / -1` boucle modulairement au lieu de paniquer) | n/a |

`signum` est totale : elle renvoie `-1` / `0` / `1` pour les entiers ; pour un
flottant NaN elle renvoie NaN. `add` / `sub` / `mul` sur un type `T` non signé
sont les opérations modulaires usuelles sur la largeur en bits et ne paniquent
jamais par débordement.

### État de conformité — arithmétique (partiel) {#conformance-status-arithmetic-partial}

Suite : `core-tests/intrinsics/arithmetic/`.

**Couvert sous `--interp` :** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum` ; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(ainsi que `_u64`) ; `add_overflow`, `sub_overflow`, `mul_overflow` et
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr` ; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) ainsi que les variantes à largeur explicite `wrapping_*_u8`/`_i8`/`_u32` ;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` et `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64` ;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub` ;
les encapsuleurs de comparaison (`eq`/`ne`/`lt`/`le`/`gt`/`ge`) ; et les utilitaires entiers
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Les opérations sans
opcode VBC dédié (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
sont implémentées directement sous forme de corps Verum pur dans `core/intrinsics/arithmetic.vr`.
Les déclarations explicites `mount X.{name}` lient directement le nom de l'intrinsèque monté
sans collision avec des surcharges non montées. Les fonctions libres génériques `min`,
`max` et `clamp` s'abaissent via les intrinsèques de comparaison génériques (`le` / `ge`)
pour assurer un ordre exact sur les types entiers comme flottants (en accord avec
`x.min(y)`, `x.max(y)` et `x.clamp(lo, hi)`).

**Limitation connue :**

- **Routage d'appels imbriqués :** des appels imbriqués à des intrinsèques génériques tels
  que `mul(a, add(b, c))` peuvent mal router l'appel externe. Privilégiez les formes
  d'opérateurs (`==`, `<`, `+`, `*`, …) et les intrinsèques à largeur explicite
  (`saturating_add_u32`, …) dans les expressions génériques imbriquées.

---

## Opérations bit à bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // décalage en entonnoir (funnel shift)

clz<T>(a) -> Int            // compte des zéros de tête
ctz<T>(a) -> Int            // compte des zéros de queue
popcnt<T>(a) -> Int         // compte de bits à 1 (population count)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Variantes dimensionnées : `clz_u32`, `ctz_u64`, `popcnt_u64`, etc.

Toutes les formes génériques opèrent sur **64 bits** (les valeurs entières VBC
sont des i64 à l'exécution — même modèle que l'[arithmétique](#arithmetic)). Les
variantes de comptage `_u32` respectent la largeur : `clz_u32` soustrait le
rembourrage du support 32 bits (`clz64(x) - 32`) et `ctz_u32` positionne un bit
de garde (`ctz64(x | 1<<32)`) afin qu'un mot entièrement nul produise `32` et non `64`.

`byte_swap_bits` inverse l'ordre des bits *à l'intérieur* de chaque octet
(positions des octets inchangées) — l'identité `byte_swap_bits = bswap ∘ bitreverse`.
`ashr` propage le signe ; `lshr` remplit avec des zéros ; `shr` nu est arithmétique.

### État de conformité — opérations bit à bit (partiel) {#conformance-status-bitwise-complete}

Suite : `core-tests/intrinsics/bitwise/`. Les commandes `verum test --interp` et
`verum test --aot` exercent la surface publique des opérations bit à bit, notamment
les lois de l'algèbre booléenne (commutativité, associativité, De Morgan,
distributivité, idempotence), les invariants de manipulation de bits (involutions,
préservation du `popcnt`, inversion de rotation), `clz_u32`/`ctz_u32` respectant
la largeur, les décalages à droite logique et arithmétique (`lshr`/`ashr`) et
`byte_swap_bits`. Certaines régressions sélectionnées restent suivies dans
l'inventaire de conformité.

En mode de compilation AOT normal, le cog `core` de la bibliothèque standard est servi
depuis l'archive précompilée embarquée afin que la génération de code natif ne compile que
les fonctions atteignables.

---

## Flottants {#float}

```verum
// Élémentaires
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Arrondi
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fusionnés
fma<T>(a, b, c) -> T       // a*b+c avec un seul arrondi
fms<T>(a, b, c) -> T       // a*b-c

// Signe / magnitude
copysign<T>(mag, sign) -> T
minnum / maxnum            // gestion NaN IEEE 754
minimum / maximum          // sensible au zéro signé
fmod / remquo              fabs / fneg

// Trigonométrie
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hyperboliques
sinh / cosh / tanh / asinh / acosh / atanh

// Classification
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Pour `Float32` et `Float64`, `exp10(x)` calcule dix élevé à la puissance `x`. Les
deux zéros signés donnent un. L'infini négatif donne zéro positif et l'infini
positif donne l'infini positif.

`remquo(x, y)` renvoie le reste IEEE et un `Int`. Il arrondit le quotient à
l'entier le plus proche, en départageant les égalités vers l'entier pair. Le
résultat entier conserve les sept bits de poids faible de la magnitude du quotient
avec le signe du quotient. Un reste nul conserve le signe de `x`. Une entrée NaN,
un dividende infini ou un diviseur nul donne `(NaN, 0)`. Pour un dividende fini
et un diviseur infini, le résultat est `(x, 0)`.

### Opérations sur les bits IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Modèle d'exécution : les flottants VBC sont au format IEEE **f64** (`Float32`
s'élargit en f64 à l'exécution) ; les formes génériques sont naturellement en f64
et `_f32`/`_f64` portent leur largeur. La plupart des fonctions sont routées via
un opcode `MathExtended` (~2 ns).

### État de conformité — flottants (partiel) {#conformance-status-float-partial}

Suite : `core-tests/intrinsics/float/`. Les deux niveaux enregistrent et
abaissent les mathématiques élémentaires, l'arrondi au pair le plus proche
(`roundeven`, `rint`, `nearbyint` via `MathSubOpcode::RoundEvenF64`), `trunc`
(via `trunc_f64`), les extrema (`minimum`, `maximum`), les prédicats de
classification (`is_subnormal`, `is_sign_negative`, `is_sign_positive`),
`expm1`, `log1p`, `hypot`, `cbrt`, `powi` et les constantes IEEE-754
(`epsilon`, `min_positive`, `max_float`).

**Limitation connue — AOT uniquement (l'interpréteur passe) :** la négation
flottante polymorphe (`fneg`/`fms`) ne nie pas les flottants lors de
l'abaissement AOT.

---

## Atomiques {#atomic}

`MemoryOrder` possède cinq variantes : `Relaxed`, `Acquire`, `Release`, `AcqRel`
et `SeqCst`. Chaque opération prend un ordonnancement explicite.

| Opération | Borne générique | Stockage et résultat |
|---|---|---|
| `atomic_load` | `T: Atomic` | Lit `&T`, renvoie `T` |
| `atomic_store` | `T: Atomic` | Écrit une valeur dans `&mut T` |
| `atomic_xchg` | `T: Atomic` | Échange via `&mut T`, renvoie l'ancienne valeur |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Compare et échange via `&mut T`, renvoie `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Met à jour via `&mut T`, renvoie l'ancienne valeur |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Utilise une comparaison signée et renvoie l'ancienne valeur |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Utilise une comparaison non signée et renvoie l'ancienne valeur |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Effectue une mise à jour bit à bit et renvoie l'ancienne valeur |

Compare-and-exchange accepte des ordonnancements distincts pour le succès et
l'échec. La variante faible (`weak`) peut échouer de manière fallacieuse.
`atomic_fence(order)` et `compiler_fence(order)` fournissent des barrières sans
opérande de stockage.

`Atomic` et `Integer` sont des capacités indépendantes : l'arithmétique entière
inclut les valeurs 128 bits, tandis que les implémentations atomiques standard
couvrent les largeurs scalaires jusqu'à 64 bits. `target_has_atomic<T>()` vérifie
la prise en charge pour la cible sélectionnée ; une implémentation de protocole
seule n'établit ni la prise en charge cible ni l'absence de verrouillage (lock freedom).

Les 11 opérations RMW génériques (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) disposent d'entrées de registre
directes préservant la largeur (`DeclaredAtomicRmw`) ; `atomic_load`,
`atomic_store`, `atomic_cmpxchg` et `atomic_cmpxchg_weak` pointent encore vers
des opérations VBC 64 bits, utilisez donc les primitives explicites à largeur
dédiée pour un stockage plus étroit. Les fonctions génériques de transfert
peuvent également être rejetées avec `E312` pendant que le vérificateur établit
la provenance des références stockées. Ces limitations résident dans le chemin
des encapsuleurs génériques, indépendamment de la requête de capacité de la
cible. Voir
l'[implémentation du routage des intrinsèques](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitives VBC directes à largeur explicite {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Taille d'entier (largeur de pointeur de la plateforme) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Chaque intrinsèque `atomic_cas_*` renvoie `(T, Bool)` — `(observed_value, succeeded)` :
en cas de succès `observed == expected` et `desired` est installé (`succeeded == true`) ;
en cas d'échec `observed` est la valeur courante de la cellule et celle-ci reste intacte
(`succeeded == false`). Les constantes `ORDERING_*` forment l'échelle de force `UInt8`
(`Relaxed` = `0` … `SeqCst` = `4`) consommée par les intrinsèques typés par largeur ; le
type algébrique `MemoryOrder` constitue la surface typée au-dessus d'elles.

### État de conformité — atomiques (partiel) {#conformance-status-atomic-partial}

Suite : `core-tests/intrinsics/atomic/`. Les tests de conformité mono-thread vérifient la
sémantique de valeur (résultat read-modify-write et valeur précédente renvoyée) pour
load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`, compare-and-swap et les
barrières sous l'interpréteur. Les opérations atomiques de lecture, d'écriture, de
comparaison-échange et RMW fonctionnent également de manière uniforme à travers les
frontières d'appel sur les registres scalaires locaux exposés comme sur les champs
d'enregistrements aux niveaux 0 et 1, tout en rejetant proprement avant l'accès mémoire
les supports incompatibles (en-têtes d'objets gérés du tas, largeurs scalaires
incompatibles, adresses retirées de registres exposés, opérandes non entiers et écritures
via des emprunts en lecture seule).

**Limitations connues — AOT uniquement :** les tests opérationnels qui exécutent des
opérations atomiques via un pointeur brut obtenu depuis `List.as_mut_ptr()`
échouent en AOT (y compris les simples `store` et `load`) en raison du chemin
de stockage AOT des pointeurs bruts adossés à `List`, et non des instructions
atomiques elles-mêmes. Le type `MemoryOrder`, les constantes `ORDERING_*` et
les barrières passent sur les deux niveaux. La sémantique d'ordonnancement
inter-threads relève d'une suite de concurrence (hors périmètre ici).

---

## Mémoire {#memory}

```verum
// En bloc
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Typées
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // comportement indéfini (UB) si chevauchement
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // fuite volontaire, sans destructeur (drop)
transmute<S, D>(value: S) -> D                    // réinterprétation des bits

// Pointeur
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Tranche (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Initialisation brute
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Opérations sur registre unique depuis core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Opérations en bloc et sur le stockage de listes unsafe depuis core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Assistants frères : list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Conversion de référence
ptr_to_ref<T>(p: *const T) -> &T                   // comportement indéfini (UB) si nul
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Une tranche brute sur `*const Byte` lit des octets contigus à partir de
l'adresse fournie. Pour écrire des octets en place, fournissez un `*mut Byte` à
`slice_from_raw_parts_mut`. La longueur compte des éléments. Lorsque le
propriétaire est un `List<Byte>`, utilisez sa méthode `as_slice()` ou
`as_mut_slice()` afin que la vue conserve l'agencement de stockage de la liste.

`list_storage_move` déplace `count` emplacements d'éléments au sein d'une même
liste empruntée exclusivement et renvoie `()`. Les deux plages doivent tenir
dans la capacité de la liste et peuvent se chevaucher. L'opération laisse la
longueur inchangée et n'exécute ni clonage ni destruction (drop) d'éléments.
L'appelant doit suivre quels emplacements restent initialisés et s'assurer que
chaque valeur active est détruite exactement une fois. Déplacer une référence
entre emplacements préserve sa durée de vie d'origine.

Les appels directs `@intrinsic("replace", slot, replacement)` suivent le même contrat
vérifié d'écriture d'emplacement que `core.base.memory.replace` : le vérificateur de types
contrôle l'arité, exige une référence mutable exclusive sur l'emplacement, vérifie le type
du remplacement, applique les règles d'emprunt d'appel et de consommation affine, rejette
les échappements de références vérifiées, préserve le suivi d'origine de l'ancienne charge
utile sur la valeur retournée et conserve la provenance d'écriture des emprunts stockés sur
l'emplacement de destination.

### Suivi de l'initialisation {#tracking-initialization}

Utilisez `Maybe<T>` lorsque vous devez vérifier si un emplacement contient une
valeur. `is_some()` inspecte la variante sans lire le stockage brut.
`replace(value)` stocke `Some(value)` et renvoie l'option précédente. `take()`
renvoie l'option courante et laisse `None`. Zéro est une charge utile valide.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

Dans `core.intrinsics.memory`, les fonctions `unsafe` `uninit<T>()` et
`zeroed<T>()` renvoient `T` directement et préservent l'agencement de stockage
déclaré de `T` (`InitMemory`) à travers l'instanciation générique sur les deux
niveaux d'exécution. Initialisez le stockage issu de `uninit<T>()` avant de le
lire ou de le détruire. N'utilisez le résultat de `zeroed<T>()` comme valeur
que lorsque le motif de bits tout à zéro est valide pour `T`.

Pour l'initialisation manuelle, `core.base.memory.MaybeUninit<T>` encapsule un
unique `T` sans étiquette d'initialisation. Suivez vous-même les écritures
réussies, y compris les écritures via `as_mut_ptr()`. N'appelez `assume_init()`,
`assume_init_ref()` ou `assume_init_mut()` qu'après avoir établi que
l'emplacement contient un `T` valide. Une référence brute ne permet pas d'établir
ce fait.

La méthode `write(value)` de l'encapsuleur écrase l'emplacement sans détruire
l'ancienne charge utile. Détruire l'encapsuleur omet également le destructeur de
la charge utile. Avant de réutiliser ou de libérer le stockage, déplacez hors de
celui-ci ou détruisez toute valeur active exactement une fois.

### Mémoire brute et alignement {#raw-memory-and-alignment}

Utilisez `ptr_is_aligned<T>` pour vérifier l'adresse par rapport à
`T.alignment`. Cette vérification ne lit pas la valeur et n'établit pas que
l'adresse est active. Utilisez `ptr_read_unaligned<T>` ou `ptr_write_unaligned<T>`
pour une valeur à une adresse susceptible de ne pas respecter l'alignement
naturel de `T`. L'appelant requiert une région active, lisible ou
inscriptible couvrant la valeur complète. Une valeur lue depuis le stockage doit
avoir une représentation valide pour son type déclaré. Appelez `volatile_copy` et
`volatile_set` dans un bloc `unsafe`. Le compteur est exprimé en éléments.
Fournissez un entier concret de largeur 8, 16, 32 ou 64 bits, `Float32`,
`Float64`, `Bool` ou `Char`. Un paramètre de type ouvert ou un type enregistrement
de même taille ne peut pas établir le type d'élément.

Pour un compteur non nul, fournissez des pointeurs alignés et suffisamment
d'espace inscriptible à la destination. Une copie requiert également des éléments
sources initialisés et lisibles. Les plages qui se chevauchent sont autorisées.
Une auto-copie exécute chaque lecture et écriture volatile. Un
compteur nul autorise les pointeurs nuls. L'accès volatile ne fournit ni
atomicité ni synchronisation.

Une écriture brute transfère la propriété de son argument et ignore le destructeur
du contenu précédent. Libérez d'abord tout propriétaire précédent. Après avoir
relu une valeur affine, consommez ce propriétaire une seule fois et considérez
les anciens octets comme non initialisés. Un enregistrement à plusieurs champs
occupe des emplacements de valeur Verum complets. Pour un format filaire externe,
lisez les champs scalaires un par un et tenez compte explicitement de l'ordre
des octets.

---

## Informations de type {#type-info}

Utilisez les propriétés de type pour l'agencement en mémoire et l'identité. Elles
conservent les arguments de type exacts à travers les appels génériques et le
bytecode enregistré.

| Propriété | Résultat | Signification |
|----------|--------|---------|
| `T.size` | `Int` | Taille de stockage déclarée en octets |
| `T.alignment` | `Int` | Alignement de stockage requis |
| `T.stride` | `Int` | Pas aligné entre éléments d'un tableau |
| `T.bits` | `Int` | Taille de stockage déclarée en bits |
| `T.id` | `UInt64` | Identité vérifiée au sein d'un programme lié |
| `T.name` | `Text` | Nom de diagnostic du type complet |

Les tailles proviennent de la déclaration résolue, y compris les alias et les
arguments génériques. L'orthographe d'un type n'établit pas son agencement. Une
métadonnée d'agencement manquante est une erreur ; elle ne produit pas une
taille de mot machine par défaut.

`T.id` identifie le type complet résolu au sein d'un même programme lié. Les
alias partagent l'identité avec leurs cibles ; les déclarations nominales et les
arguments génériques restent distincts. L'implémentation vérifie la clé complète
avant d'accepter un identifiant compact. Des témoins manquants ou une collision
produisent une erreur. Ces nombres ne sont pas des schémas persistants ni des
identifiants inter-compilations. Voir
[propriétés de type](/fr/docs/language/type-properties#names-and-identifiers).

`T.name` résout les alias et inclut les propriétaires nominaux ainsi que les
arguments génériques. Il s'agit d'un texte de diagnostic, et non d'une clé
unique ni d'une autorisation de convertir une valeur. Les types appelables dont
le contrat computationnel complet est indisponible pour VBC ainsi que les
projections non résolues sont refusés plutôt que de se voir attribuer un nom
effacé.

`core.intrinsics.type_info` exporte deux requêtes supplémentaires :

- `needs_drop<T>() -> Bool` indique si le plan de destruction effectivement
  détenu par la déclaration réalise un nettoyage. L'absence de champ ou de
  preuve de destructeur est une erreur. Un enregistrement détenu requiert un
  nettoyage même si ses champs sont des scalaires.
- `min_align() -> USize` obtient l'alignement primitif minimal à partir de
  l'agencement en octets déclaré.


---

## Conversion {#conversion}

```verum
// Entier ↔ flottant
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Précision
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Réinterprétation au niveau des bits
unsafe fn bitcast<S, D>(x: S) -> D   // scalaires numériques de largeur égale

// Agencements d'octets
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Spécifiques à la largeur : entrée/sortie Int, avec tableaux de 2, 4 ou 8 octets
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Boutisme (endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Commodité
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Utilisez `bitcast` dans un bloc `unsafe` pour réinterpréter les bits d'un entier
ou d'une valeur flottante IEEE. Les deux arguments de type doivent se résoudre en
scalaires numériques de largeur en bits égale. Une référence, un enregistrement
ou un descripteur (handle) ne peut pas tenir lieu de scalaire numérique au seul
motif que son stockage a la même taille.

Pour les paires IEEE fixes, utilisez `f32_to_bits`, `f32_from_bits`,
`f64_to_bits` et `f64_from_bits`. L'interpréteur rejette les motifs NaN
binary64 qui entreraient en conflit avec ses étiquettes de valeur. Sur les cibles
petit-boutistes (little-endian), `to_le` et `from_le` préservent l'ordre des
octets et `to_be` et `from_be` l'inversent.

### État de conformité — conversion (partiel) {#conformance-status-conversion-partial}

Suite : `core-tests/intrinsics/conversion/`.

La prise en charge de la conversion en octets dépend de la déclaration numérique
sélectionnée et du backend d'exécution. Les déclarations dans
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
spécifient les formes des résultats ; le producteur sélectionné détermine
également leur stockage.

### Limitations des conversions d'octets {#byte-conversion-limitations}

Les vérifications ordinaires de l'interpréteur sur macOS arm64 vérifient chaque
octet de sortie pour ces formes :

| Appel et liaison du résultat | Interpréteur |
|---|---|
| `UInt64.to_be_bytes()`, type de résultat inféré | Les octets attendus passent, y compris les lectures indexées dans une boucle. |
| `UInt64.to_be_bytes()` ou `UInt64.to_le_bytes()`, résultat explicite `[Byte; 8]` | Les octets attendus passent. |
| Littéral typé `[Byte; 8]` | Les octets attendus passent. |
| `UInt16.to_be_bytes()` avec `[Byte; 2]`, ou `UInt32.to_be_bytes()` avec `[Byte; 4]` | Les octets attendus passent. |

La validation AOT demeure distincte. Des contrôles ciblés LLVM/JIT couvrent des
corps numériques choisis et le stockage de résultats d'appels renvoyant des
tableaux, mais n'établissent ni des programmes AOT complets, ni les conversions
inverses, ni l'usage arbitraire aux frontières de fonctions. Les consommateurs
natifs dont le stockage n'est pas prouvé conservent les
[refus de compilation documentés](/fr/docs/architecture/codegen#storage-of-array-call-results).

Les tableaux d'octets de taille fixe n'ont pas un agencement de stockage unique
et universel. Certaines fonctions sélectionnées ayant des signatures de tableau
identiques peuvent renvoyer des valeurs compactées ou adossées à une liste. Lier
un résultat à `[Byte; N]` ne le copie pas en soi dans un tampon d'octets
contigu. Ni un type de retour déclaré ni une vérification réussie d'élément
n'établit un pointeur d'octets brut sûr pour la FFI. Suivez le
[contrat de tampon d'octets](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
pour le producteur et le consommateur effectifs sur le backend cible.

[`Sha256.digest`](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
renvoie également le condensat attendu pour une entrée à réponse connue via
l'interpréteur ordinaire, y compris sa conversion interne de longueur en
gros-boutiste (big-endian). Les autres fonctions de hachage et l'exécution native
des condensats nécessitent leur propre validation.

La réinterprétation de bits Float32 comporte une limitation AOT distincte :
`f32_to_bits` et `f32_from_bits` peuvent renvoyer `0` au lieu du motif de bits
attendu.

---

## Contrôle {#control}

```verum
trap() -> !                         // abandon — « ne devrait pas s'exécuter »
unsafe fn unreachable() -> !         // indication de comportement indéfini (UB)
debugtrap()                          // point d'arrêt
nop()                                 // espace réservé sans opération
unsafe fn assume(cond: Bool)          // indication pour l'optimiseur
likely(cond: Bool) -> Bool            // indication de prédiction de branchement
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // immédiat ; sans déroulement de pile
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG du système d'exploitation
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` exécute une fonction de rappel synchrone
et renvoie sa valeur dans `Result.Ok`. S'il intercepte une panique, l'erreur est
un `IntrinsicPanicInfo`. Appelez `message()` pour emprunter son texte et
`location()` pour obtenir un `IntrinsicSourceLocation` emprunté optionnel. Lisez
l'emplacement avec `file()`, `line()`, `column()` et `offset()`. L'entrée
`panic_impl` fournit le fichier, la ligne et la colonne et enregistre un décalage
nul. [Tests de charge utile de panique](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### État de conformité — contrôle (non vérifié) {#conformance-status-control-value-surface-both-tiers}

Suite : `core-tests/intrinsics/control/` (`verum test --interp` et `--aot`).

Les intrinsèques d'**indication de branchement** sont sémantiquement transparents —
ils orientent l'optimiseur mais doivent renvoyer leur opérande principal
inchangé : `likely(c)` / `unlikely(c)` renvoient `c`, et `expect<T>(v, hint)`
renvoie `v` (l'indication est purement consultative).

`likely`, `unlikely` et `expect` s'abaissent via l'intrinsèque enregistré
`expect`, qui renvoie son premier argument inchangé et traite l'opérande
d'indication comme purement consultatif sur les deux niveaux d'exécution.

Les opérations couvertes incluent l'identité des indications de branchement (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`,
`random_u64()` et les indications intégrées au flot de contrôle.

**Limitation connue :** la forme générique `expect<T>` peut renvoyer une représentation de
valeur encapsulée dont l'utilisation arithmétique (`acc + expect(i * i, 0)`) produit un
résultat incorrect ; les indications non génériques `likely` et `unlikely` ne sont pas
affectées.

Les tests de charge utile de panique couvrent l'achèvement normal du rappel et
la récupération d'une panique localisée dans l'interpréteur, y compris
l'exécution depuis du bytecode sérialisé. La couverture des opérations divergentes et de
préchargement reste partielle.

---

## Plateforme {#platform}

Les constantes de cible et de mode de compilation utilisent la configuration de
compilation sélectionnée. `is_debug()` suit son drapeau d'assertions de
débogage ; `is_release()` en est le complément. Ces requêtes décrivent la
cible, et non la machine qui exécute le compilateur.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // encodage compact, voir platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // instruction pause / yield
```

Sur x86_64, `rdtscp()` lit conjointement le compteur d'horodatage et
`IA32_TSC_AUX`. Le système d'exploitation choisit la valeur auxiliaire. Elle
peut avoir une signification différente d'un identifiant de processeur.
L'exécution requiert l'autorisation d'utiliser CPUID et de lire le compteur, et
échoue sur un processeur dépourvu de RDTSCP. Cette opération ne fournit ni
barrière mémoire complète ni synchronisation entre cœurs.

`target_has_atomic<T>()` signale la prise en charge du stockage atomique pour
un type entier, booléen ou pointeur déclaré, y compris les alias. Elle combine
la limite de largeur atomique du backend sélectionné avec les largeurs
implémentées par VBC. Une taille égale ne rend pas un enregistrement atomique ;
les arguments de type non résolus sont rejetés. Le bytecode générique conserve
le témoin de type et l'évalue par rapport à la cible d'exécution.

`target_has_feature(feature: Text)` vérifie par nom exact le catalogue des
fonctionnalités CPU sélectionnées. Les noms désactivés ou inconnus renvoient
`false` ; des métadonnées cibles indisponibles constituent une erreur. Les
options de processeur et de fonctionnalités gouvernent à la fois les requêtes et
la génération de code natif. Les noms de processeur invalides et les bascules de
fonctionnalités invalides sont rejetés.

La prise en charge du stockage atomique suit le modèle d'exécution de la cible ;
elle ne promet pas l'exécution multithread en mémoire partagée. Par exemple,
WebAssembly peut prendre en charge des opérations de stockage atomique dans son
modèle mono-thread sans la fonctionnalité CPU `atomics`. Utilisez la requête de
fonctionnalité lorsque cette distinction importe. Ces fonctions n'étendent pas
les prédicats `@cfg` pris en charge. Les intégrateurs VBC autonomes doivent
fournir explicitement les capacités de la cible ; des capacités manquantes ne
deviennent jamais une réponse devinée.

---

## SIMD {#simd}

Primitives au niveau des voies (`core/intrinsics/simd.vr`). L'API de plus haut niveau se trouve dans [`simd`](/fr/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Réductions horizontales
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Arithmétique élément par élément
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Comparaisons et sélection masquée
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Opérations bit à bit et décalages
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tenseurs {#tensor}

Calcul tensoriel à l'exécution sur des **descripteurs opaques** (`Int` en
surface). Sous-tend `math.tensor` et la pile de différenciation automatique.
L'interpréteur exécute des noyaux CPU
(`crates/verum_vbc/src/interpreter/tensor.rs` ; SVD/QR/eig/einsum/conv2d
inclus) ; le Niveau 1 s'abaisse directement vers de l'IR LLVM sans couche
intermédiaire C/C++.

**Contrat filaire et encodage des sous-opcodes.** Chaque intrinsèque tensoriel
émet `Opcode::TensorExtended` (`0xFC`) avec les opérandes
`[dst][mode?][arg-registers…]` — toutes les valeurs arrivent dans des
registres, jamais comme immédiats en ligne, et l'enveloppe d'octets d'opérandes
(et non les lectures de la branche) fait avancer le flux d'instructions. C'est
l'autorité unique partagée par l'émetteur, les branches de l'interpréteur et
l'abaissement AOT. Dans `TensorSubOpcode` :

- `TensorSubOpcode::BatchNorm` reçoit le sous-opcode **`0xB9`**.
- L'octet de sous-opcode **`0xFF`** est réservé de façon permanente comme
  `TENSOR_EXT_ESCAPE_SUB_OP` pour les enveloppes d'échappement étendues
  `TensorExtSubOpcode` (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` renvoie de façon permanente `None`,
  garantissant que les opérandes de `BatchNorm` ne peuvent pas entrer en
  collision avec les enveloppes d'échappement.

### Constantes de types d'éléments (`DTYPE_*`) {#element-dtypes-dtype-constants}

Passez ces constantes à `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — elles reflètent l'encodage en octets de `DType` à l'exécution :

| Constante | Id | | Constante | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Les lectures (`tensor_get_scalar → Float`) et les écritures (`tensor_set_scalar`,
remplissages, copies `from_slice`) effectuent une **conversion de dtype** dans
les deux sens, y compris pour les tenseurs F32 et entiers. L’allocation native
de tenseurs, l’initialisation depuis une tranche et la libération
(`verum_tensor_free`) calculent la taille en octets du tampon sous-jacent à
partir du `dtype` `u8` enregistré dans l’en-tête du tenseur (`16` octets par
élément pour `DTYPE_COMPLEX128`, `8` octets par élément pour les dtypes
scalaires), garantissant l’accord constant des largeurs d’allocation et de
libération.

### Tables de codes opératoires {#op-code-tables}

| Opération `tensor_unop` | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop` : 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp` : 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tenseur Bool).
`tensor_reduce` : 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 réduit tout).
`tensor_cumulative` : 0 sum · 1 prod · 2 max · 3 min.

Les valeurs d'octets sont définies par `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` et `CompareOp` dans les définitions d'instructions VBC.

### Surface par groupe {#surface-by-group}

```verum
// Création                        // Fabriques
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Forme                           // Indexation
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // Liste de descripteurs
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // Liste de descripteurs
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Élément par élément             // Algèbre linéaire
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Réductions                      // Normalisation
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // par voie
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE stable
tensor_argmax(t, axis)  // → TENSEUR d'indices I64 (axis<0 ⇒ global aplati)
tensor_topk(t, k, axis) // → tenseur de VALEURS, trié par ordre décroissant
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Convolutions (remplissage valide, pas de 1)
tensor_conv(input, kernel)     // opérandes 1-D automatiquement encapsulés en NCHW
tensor_conv2d(input, kernel)   // entrée NCHW, noyau OIHW

// Avancé
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Contrats à sortie unique {#single-output-contracts}

La surface `.vr` renvoie UN seul descripteur, si bien que chaque décomposition
renvoie son **facteur principal** documenté : `tensor_qr → Q`,
`tensor_svd → valeurs singulières`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → valeurs propres`, `tensor_topk → valeurs`,
`tensor_split → handle` (renvoyant un descripteur vers la liste découpée). Les tuples de retour
multi-facteurs ne sont pas exposés via cette surface de descripteurs bruts ;
utilisez les décompositions de `core.math.linalg` lorsque tous les facteurs
sont nécessaires.

### Contrat par niveau d'exécution {#tier-contract}

* **Interpréteur (Niveau 0)** — surface complète, noyaux CPU ;
  conformité : `core-tests/intrinsics/tensor`.
* **AOT (Niveau 1)** — le groupe central (`new`/`fill`/`from_slice`/
  accès aux éléments/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) s'abaisse vers des corps IR natifs ; toute
  autre opération s'abaisse vers un piège d'exécution nommant l'opération non
  prise en charge plutôt que vers un symbole externe non défini, de sorte
  qu'une opération non prise en charge échoue au site d'appel au lieu
  d'échouer à l'édition de liens. Les variantes `reduce` et `softmax`
  respectant `axis` figurent parmi les opérations dépourvues d'abaissement
  de Niveau 1.

### Limitations connues {#open-defects}

| Limitation | Ce que cela signifie pour vous |
|---|---|
| Le broadcasting ne renvoie rien pour une tuile de ligne contre une matrice | Étendez l'opérande explicitement avant l'opération. |
| `det` et `trace` répondent via le mauvais canal de valeur | Leurs résultats ne sont pas exploitables ; calculez à partir d'une factorisation à la place. |
| La réduction et le softmax ignorent `axis` lorsqu'ils sont compilés en AOT | Ils réduisent sur l'ensemble du tenseur. Sous l'interpréteur `axis` est respecté. |
| Les tenseurs manquent de récupération automatique et de formatage `Display` | Les tenseurs natifs stockent des métadonnées d'en-tête internes `dtype`/forme pour l'allocation et `verum_tensor_free`, mais ils ne sont pas récupérés automatiquement dans les boucles longues et s'affichent comme des descripteurs bruts dans les f-strings. |
| L'accès aux éléments ignore les pas (strides) d'une vue | Lisez via le tenseur de base plutôt qu'à travers une vue. |

---

## GPU {#gpu}

Intrinsèques d'orchestration bas niveau (`core/intrinsics/gpu.vr`) utilisés par `math.gpu` et `@kernel`. Chaque fonction de cette couche brute est non générique et échange des descripteurs/codes de statut `Int` opaques :

```verum
// Gestion des périphériques
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Allocation
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transferts
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Flux et événements
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Lancement de noyaux (6 args : kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API Graphe (capture + rejeu)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Énumération
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profilage
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Environnement d'exécution {#runtime}

Intrinsèques de la couche d'exécution sous `core/intrinsics/runtime/` qui soutiennent les fonctionnalités actives de l'environnement d'exécution. Voir [`runtime`](/fr/docs/stdlib/runtime)
pour les variantes configurées.

### Asynchrone (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Ce module déclare l'ABI brute de l'environnement d'exécution. Ses descripteurs
opaques n'implémentent pas `Future`, et une déclaration seule n'établit pas la
prise en charge par le backend.

La fonction typée d'interrogation ponctuelle est
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Elle invoque une fois l'implémentation `Future.poll` sélectionnée avec le
`&mut Context` de l'appelant, renvoyant `Some(value)` pour `Poll.Ready(value)`
et `None` pour `Poll.Pending`. Un future en attente peut cloner le waker fourni
pour une notification ultérieure, et une valeur prête préserve toute durée de
vie de référence fournie par le future ou le contexte. Elle ne pilote pas
d'exécuteur.

Les opérations brutes `@intrinsic("future_poll_sync")` et
`@intrinsic("exec_with_recovery")` n'ont pas d'implémentation. Les appels à ces
déclarations sont rejetés par la VM ; l'abaissement AOT rejette les déclarations
non prises en charge atteignables. Ni un résultat en attente ni une récupération
réussie ne peuvent être inférés depuis ces opérations brutes. Utilisez
l'interface typée `Future` pour l'interrogation ; les API de récupération
nécessitent leur propre implémentation et validation.

Les autres déclarations brutes réexportées depuis `core.intrinsics` incluent
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` et `supervisor_set_parent`,
ainsi que `RecoveryError` (réexporté depuis `RawRecoveryError`) et les
enveloppes de descripteurs opaques `RawJoinHandleOpaque`, `RawExecutorHandle`,
`RawFutureHandle`, `RawSupervisorHandleOpaque`, `RawChildSpecOpaque`,
`RawExecutionEnvOpaque`, `RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`,
`RawIODriverHandle`, `RawMiddlewareChainOpaque` et
`RawSingleThreadExecutorOpaque`. Voir [async](/fr/docs/stdlib/async) et
[runtime](/fr/docs/stdlib/runtime) pour les API typées et leurs limitations.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Appels système (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Temps (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` interroge l'hôte d'exécution au moment de l'exécution. L'abaissement
AOT fournit une implémentation pour Linux et macOS ; les cibles non prises en
charge sont rejetées. Un échec de requête au système d'exploitation est signalé
comme une erreur plutôt que comme un nombre de processeurs fabriqué.

### Mémoire brute (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Opérations mémoire sur adresses brutes (pointeurs `Int`) — la couche à granularité
d'octet sous les pointeurs typés de `core/intrinsics/memory.vr`. Les adresses
sont de simples entiers (obtenez-en une depuis `cbgr_allocate` ou la FFI) ; tous
les décalages sont exprimés en octets.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // sans chevauchement (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // sûr en cas de chevauchement (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // remplit avec value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // enveloppe sur memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // jusqu'au premier NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Le suffixe `_addr` sur `memcpy_addr`, `memmove_addr`, `memset_addr` et
`memcmp_addr` distingue ces fonctions à adresse `Int` des déclarations à
pointeurs typés `memcpy`, `memmove`, `memset` et `memcmp` dans
`core.intrinsics.memory`.

### Appels système OS (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Intrinsèques centralisés à la frontière du noyau alimentant `core.sys`, `core.io`,
`core.net` et `core.base.panic`. Les déclarations conservent la convention de
nommage `__*_raw` ; le Niveau 0 dispatche via les gestionnaires du runtime VBC
tandis que le Niveau 1 émet de l'IR LLVM spécifique au triplet cible
(`syscall`/`svc #0` sous Linux, `libSystem` sous macOS, `kernel32`/`ntdll` sous Windows).

| Groupe | Fonctions |
|---|---|
| **E/S sur fichiers** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **E/S réacteur avec délai** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (statut : `>0` progression, `0` vide/aucun, `-1` EOF, `-2` expiration, `-3` erreur réacteur, `-4` erreur d'E/S) |
| **Temps et alloc brute** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Processus et env** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Contexte, defer et sync** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr et sortie** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Moteur d'E/S et sockets (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Intrinsèques bas niveau de multiplexage de disponibilité et d'options de socket
alimentant `core.io.engine` (`epoll` sous Linux, `kqueue` sous macOS, IOCP + WinSock sous Windows) :

```verum
// Multiplexeur de disponibilité
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Options de socket
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// E/S de socket asynchrones médiées par le moteur
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Scripts embarqués (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Liaisons de l'interpréteur VBC hôte-vers-script sous-jacentes à l'API ergonomique
[`core.script`](/fr/docs/stdlib/script). Le code applicatif doit privilégier
`core.script` ; n'utilisez ces intrinsèques que pour construire des liaisons hôtes
personnalisées. La compilation de sources exige un point d'accroche compilateur
installé (disponible dans la CLI et le REPL) ; les binaires AOT dépouillés sans
point d'accroche compilateur signalent le type d'erreur `4` (`compiler-unavailable`).

| Groupe | Types / Fonctions |
|---|---|
| **Descripteurs opaques** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Moteur et bac à sable** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Éval et sessions liées** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` aucun, `1` compilation, `2` exécution, `3` point d'entrée introuvable, `4` compilateur indisponible, `5` interne) |
| **Inspection d'issue** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opaque), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Marshaling de collections** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Globales et rappels** | Côté hôte : `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Côté script : `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Mondes partagés** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Synchronisation (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Primitives WaitGroup brutes :
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validation — sans piège (renvoie le verdict ; les pièges de style ChkRef
// sont les vérifications sur site de déréférencement, pas cette API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Passerelle publique d'allocation — API de pointeur utilisateur sur le modèle
// AllocationHeader de 32 octets (size@0, align@4, generation@8, epoch@12,
// flags@20). Les deux niveaux partagent l'agencement : AOT via l'environnement
// d'exécution verum_cbgr_*, l'interpréteur via une implémentation identique au bit près.
// L'alignement est respecté jusqu'à 32 (puissance de deux) ; 0 = échec.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // sans effet sur 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // préserve min(old,new)

// Primitives supplémentaires de cycle de vie et de vérification à l'exécution :
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Texte (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

La copie possède ses octets UTF-8 et préserve les octets NUL intégrés. La
longueur compte les octets. Les deux opérations acceptent du texte emprunté, y
compris des valeurs créées à l'exécution.

| Opération | Résultat |
| --- | --- |
| `text_capacity(&Text)` | Capacité de stockage utilisable en octets |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Vue brute sur les octets et assistants de cycle de vie du stockage détenu |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` et `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` détenu |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` et `(Char, Int)` pour une tranche d'octets |
| `char_encode_utf8(ch, buf)` | Nombre d'octets UTF-8 écrits dans la tranche d'octets mutable |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Prédicats de classification de caractères Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Conversion de casse, échappement de débogage et recherche de catégorie générale Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Points d'accroche de panique et d'assertion de débogage à l'exécution avec message texte |


### Niveau d'exécution (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true dans l'interpréteur VBC (Niveau 0) ; false en AOT
get_tier() -> UInt8             // 0 = interpréteur VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // indication de promotion de niveau
```

`get_tier()` indique le niveau d'exécution VBC/AOT (`0` pour l'interpréteur
VBC, `3` pour LLVM AOT) ; Verum compile vers l'interpréteur VBC ou en AOT natif
sans JIT. Les niveaux de sécurité des références CBGR (`ExecutionTier`)
constituent un type distinct défini dans `core.runtime.env`.

---

## Bas niveau (Anneau 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` se situe dans l'**Anneau 1 (`platform`)** plutôt que
dans l'Anneau 0 car la détection matérielle interagit avec `core.sys` (par
exemple, `lowlevel.aarch64` inspecte `core.sys.linux.auxv`). Les intrinsèques
spécifiques aux architectures dans `x86_64`, `aarch64` et `kernel` sont
`@llvm_only` et ne sont pas disponibles dans l'interpréteur VBC ; les primitives
de registres volatils dans `lowlevel.mmio` sont prises en charge sur les deux
niveaux.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Élément | Signature / Type | Description |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Instantané portable des capacités CPU de la cible. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Largeur maximale en bits des registres SIMD de la cible. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Largeur préférée en bits des registres SIMD de la cible. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Accès volatils aux registres d'E/S mappés en mémoire et barrières mémoire,
partagés entre les pilotes bare-metal (`core.sys.mmio`) et la synchronisation
bas niveau. L'interpréteur comme l'AOT natif émettent des accès volatils de la
largeur du registre (les pointeurs doivent désigner un stockage vivant et
naturellement aligné).

```verum
// Chargements et écritures volatils de registres
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Barrières mémoire (BarrierKind est réexporté par core.sys.mmio)
public type BarrierKind is
    | Compiler    // Empêche uniquement la réorganisation par le compilateur
    | Acquire     // Barrière de chargement
    | Release     // Barrière d'écriture
    | AcqRel      // Acquisition + libération
    | SeqCst;     // Cohérence séquentielle complète

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Barrière de synchronisation des données

@intrinsic("isb")
public fn isb();   // Barrière de synchronisation des instructions
```

Sur les cibles hébergées (interpréteur et AOT), `barrier(kind)` est
actuellement une enveloppe sans opération tandis que `volatile_load_acquire` /
`volatile_store_release` et les intrinsèques atomiques portent une sémantique
d'ordonnancement explicite ; les compilations noyau et embarquées associent
`volatile_*` à `dsb()` et `isb()`.


### `lowlevel/x86_64.vr` (x86_64 uniquement) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Manipulation de bits
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Cryptographie
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Privilégiées et contrôle du noyau
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Chronométrage / sérialisation
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Entrées/sorties par ports
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (aarch64 uniquement) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Chaque champ de capacité porte le préfixe `has_`, y compris ceux
// abrégés ici auparavant ; `sve_width` est le seul UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // l'alias portable
cpu_features() -> Aarch64CpuFeatures

// NEON flottant
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON entier
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Produit scalaire (avec accumulation : acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Cryptographie
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atomiques LSE
ldadd_i64 / swp_i64 / cas_i64

// Registres système et exceptions
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Barrières mémoire
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache et TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Indications
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Points d'entrée de démarrage
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prologues / épilogues d'interruption et contrôle des interruptions
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Références croisées {#cross-references}

- **[simd](/fr/docs/stdlib/simd)** — encapsuleurs de haut niveau autour des intrinsèques SIMD.
- **[math](/fr/docs/stdlib/math)** — couches libm, tenseurs et GPU bâties sur ces intrinsèques.
- **[mem](/fr/docs/stdlib/mem)** — CBGR (références générationnelles à capacités) utilise les intrinsèques atomiques et mémoire.
- **[sys](/fr/docs/stdlib/sys)** — les intrinsèques d'appels système pilotent les opérations de la plateforme.
- **[Langage → attributs](/fr/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
