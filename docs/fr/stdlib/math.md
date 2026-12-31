---
sidebar_position: 1
title: math
description: "Pile mathématique en couches — libm, algèbre linéaire, calcul différentiel et intégral, tenseurs, différenciation automatique, réseaux de neurones, SSM, agents, mathématiques pures."
status: partial
status_detail: "Les tests de conformité dans l'interpréteur passent pour core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), tandis que les sous-arbres de calcul scientifique (y compris advanced, autodiff, checked, complex, internal, tensor), de réseaux neuronaux/SSM/agents, de mathématiques pures et d'∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) et de cadres fondationnels (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) disposent d'une couverture partielle dans l'interpréteur ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/fr/docs/stdlib/math"
---

# `core.math` — Mathématiques {#core-math-mathematics}

`core.math` est la bibliothèque mathématique en couches de Verum : une pile de
calcul scientifique en 10 couches accompagnée d'une branche de mathématiques
pures, d'∞-topos et de cadres fondationnels. Elle est sans dépendance à libm :
chaque routine scalaire, transcendante et d'algèbre linéaire est implémentée en
Verum au-dessus des intrinsèques CPU.

- **Couches d'anneaux (*rings*, `core/rings.toml`) :**
  - **Anneau 2 (`data`)** : pile mathématique centrale (`core.math` et
    `core.math.frameworks.msfs.key_symbols`).
  - **Anneau 3 (`runtime`)** : sous-modules de passerelle avec le runtime et les
    vecteurs (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Anneau 5 (`domain`)** : catalogues externes d'axiomes de cadres formels et
    d'auto-reconnaissance (`core.math.frameworks`, `core.math.foundations`).
- **Chemins de montage :** `core.math` réexporte les éléments couramment utilisés
  des couches 0 à 7, ou importez directement des sous-modules individuels (tels
  que `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` ou `core.math.frameworks`).
- **Quand choisir `core.math` ou ses alternatives :** utilisez `core.math.simple`
  pour des assistants pratiques sur les tenseurs et l'entraînement,
  `core.math.advanced` pour le tuilage explicite, les tampons et les noyaux CPU
  personnalisés, `core.simd` pour les voies SIMD portables brutes, et
  `core.random` pour la génération pseudo-aléatoire scalaire ou cryptographiquement
  sûre.

## Choisir un domaine de `core.math` {#choosing-a-math-domain}

| Charge de travail | Commencer par | Anneau | Points d’entrée typiques |
|---|---|---|---|
| Mathématiques scalaires, arithmétique entière, grands entiers, vecteurs de bits | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Anneau 2 | `f64_decompose`, `BigUint`, division euclidienne / par défaut / par excès |
| Vecteurs, matrices, décompositions, calcul numérique | `linalg`, `calculus`, `complex` | Anneau 2 | Opérations matricielles, transposition, intégration/dérivation numérique |
| Tenseurs, différenciation automatique, réseaux de neurones, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Anneau 2 | `DynTensor`, autodiff avant/arrière, couches |
| Collectives distribuées et PRNG vectoriel | `distributed`, `random_vec` | Anneau 3 | Métadonnées collectives, RNG vectoriel divisible |
| Mathématiques pures, HoTT/cubique, ∞-topos et axiomes de cadres | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Anneau 2 / Anneau 5 | Chemins, fibrations, théories épistémiques, OWL 2 FS |

## Démarrage rapide {#quick-start}

Montez directement un sous-module ciblé — ici `core.math.integers` pour la division euclidienne / par défaut et les opérations de théorie des nombres :

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Statut des modules {#module-status}

Chaque module `core.math.*` audité suit sa conformité dans `core-tests/math/`
selon la [convention de statut partagée](./status-convention.md#status-keywords) :

| Module | Statut | Suite de conformité |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — variantes de `DivMode`, division euclidienne / par défaut / par excès, PGCD/PPCM et arithmétique modulaire |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — construction de `RandomKey` et opérations de division de clés PRNG |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` et primitives d'état d'agent |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — arithmétique non signée en précision arbitraire `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — constructeurs et opérations de vecteurs de bits à largeur fixe |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — transposition matricielle et surface de données d'algèbre linéaire |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — surface `OttType` de la théorie des types observationnelle |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — variantes et étiquettes `Stratum` de stratification MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — plages d'octets, porteurs entiers, propriété du stockage, conversions, vues à pas (*strided*) et bornes dans l'interpréteur et en AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — comparaisons exactes au bit près pour `exp`, `exp2`, `expm1`, `ln` et `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — sous-ensemble de différenciation automatique avant/arrière |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — types et métadonnées de communication collective |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — extrema signés, égalités et magnitudes sous l'interpréteur et en AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` et opérations `Int64` vérifiées / saturantes |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — catégories finies, objets, morphismes et recherche de composition |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — porteurs différentiables, descripteurs GPU, protocole neuronal `Module`, primitives RAG/garde-fous/SSM et PRNG vectoriel |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Suites de mathématiques pures, d'∞-topos et catégoriques dans [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) couvrant les structures algébriques/topologiques/analytiques, les chemins HoTT/cubiques, les modalités cohésives, les extensions de Kan, la convolution de Day, les matrices densité de logique quantique, les protocoles simpliciaux/de catégories de modèles/d'∞-catégories/d'∞-topos, les tribus de Giry, la géométrie différentielle synthétique et les témoins porteurs épistémiques/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Suites de porteurs d'axiomes de cadres dans [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) couvrant la classification des catastrophes, les étiquettes épistémiques, les sortes/décomptes OWL 2 FS, l'unicité du registre canonique de cadres et les protocoles de témoins catégoriques/géométriques |

## Aperçu des couches {#layer-overview}

Les sous-modules plats dans `core/math/` sont des fichiers `.vr` uniques (sans `/`
final) ; seuls `frameworks/`, `foundations/`, `rich_s/` et `s_definable/` sont
des sous-répertoires.

```text
Couche 9  Agents, garde-fous et RAG                agent  guardrails  rag
Couche 8  Modèles à espace d'états et distribué    ssm  distributed (Ring 3)
Couche 7  Réseaux de neurones                      nn
Couche 6  Différenciation automatique              differentiable  autodiff
Couche 5  GPU / accélérateur                       gpu
Couche 4  Système tensoriel                        tensor
Couche 3  Analyse numérique et aléatoire vectoriel calculus  random_vec (Ring 3)  (PRNG scalaire : core.random.deterministic)
Couche 2  Algèbre linéaire (style BLAS)            linalg
Couche 1  Mathématiques scalaires                  constants  elementary  hyperbolic  special
Couche 0  Fondations                               ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Mathématiques pures :** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Fondations des ∞-topos :** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Paquets fondationnels et de cadres formels :** sous-répertoires `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, ainsi que les modules Diakrisis et
MSFS de premier niveau (`strata`, `stack_model`, `meta_cls`,
`meta_cls_theorems`, `syn_mod`, `syn_mod_axioms`, `absolute_layer`,
`dual_absolute_layer`, `dual_absolute_layer_theorems`, `diakrisis_primitive`,
`open_question`).

**Autres :** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Couche 0 — Fondations {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Les fonctions de décomposition renvoient des enregistrements dotés de trois champs publics.
`sign` vaut vrai pour un bit de signe négatif. `exponent` est le champ d'exposant biaisé non
signé. `mantissa` contient les bits de fraction stockés. La fonction de composition
correspondante accepte le type enregistrement indiqué ci-dessous.

| Format | Décomposition | Enregistrement | Composition |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` et `classify_f32` distinguent les valeurs zéro, dénormalisées, normales, infinies
et NaN. Le module fournit également les prédicats correspondants, ainsi que `signbit` et
`copysign`. Pour binary64, `next_up` et `next_down` renvoient la valeur représentable
adjacente dans la direction choisie. `ulp_distance` compte les pas représentables, traite
les deux zéros signés comme égaux et renvoie `UInt64.MAX` si l'une des entrées est NaN.

L'intrinsèque `core.intrinsics.conversion.f64_from_bits` réinterprète un `UInt64` en
binary64. Les conversions bit à bit natives et les constantes flottantes sérialisées
préservent les 64 bits, y compris les charges utiles NaN.

Les registres de l'interpréteur préservent chaque valeur finie, l'infini et les NaN de
signalisation. Pour un NaN silencieux, le signe et les 48 bits de fraction de poids faible
sont toujours conservés. Les trois bits de charge utile supérieurs (les bits de fraction 50
à 48) déterminent quels NaN silencieux tiennent exactement. Un NaN silencieux positif tient
lorsque ces bits sont nuls. Un NaN silencieux négatif tient pour les valeurs de zéro à six.
Pour chacun des deux cas restants, une conversion bit à bit explicite ou un chargement de
constante flottante signale la limite du registre. Les résultats arithmétiques, les
flottants importés d'un script ou d'un appel étranger, et les flottants lus depuis un
stockage compacté peuvent déjà avoir ces trois bits remis à zéro lorsque `f64_to_bits`
observe la valeur.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Le module exporte `sqrt(x: Float) -> Float` et `sqrtf(x: Float32) -> Float32`. Les deux
préservent le signe de zéro. Elles renvoient l'infini positif pour l'infini positif et NaN
pour les entrées négatives non nulles. L'interpréteur et le code natif utilisent une racine
carrée à la précision déclarée.

`hypot(x, y)` et `hypotf(x, y)` calculent la longueur d'un vecteur bidimensionnel. Si l'une
des composantes est infinie, le résultat est l'infini positif même lorsque l'autre
composante est NaN. Deux composantes nulles donnent zéro positif.

`cbrt(x)` et `cbrtf(x)` calculent la racine cubique réelle. Elles préservent le signe de
zéro et de l'infini et acceptent les entrées finies négatives.

Ces quatre fonctions opèrent sur les mantisses entières et arrondissent une seule fois au
résultat représentable le plus proche, en choisissant la mantisse paire en cas d'égalité.
Les noms se terminant par `f` prennent et renvoient `Float32`. Les deux autres utilisent
`Float` (binary64).

L'exponentielle naturelle `exp(x)` calcule *e* élevé à la puissance *x*. L'exponentielle en
base deux `exp2(x)` calcule deux élevé à la puissance *x*. Les deux utilisent binary64. Les
fonctions binary32 correspondantes sont `expf(x)` et `exp2f(x)`. Toutes quatre renvoient un
pour chaque signe de zéro, zéro pour l'infini négatif et l'infini positif pour l'infini
positif. Les entrées NaN produisent NaN.

Utilisez `expm1(x)` pour *e* élevé à la puissance *x* moins un, ou `expm1f(x)` pour
binary32. Ces fonctions soustraient un avant d'arrondir. Cela préserve les petits résultats
près de zéro, là où arrondir l'exponentielle d'abord peut donner exactement un. Les deux
préservent le signe de zéro. L'infini négatif donne −1, l'infini positif donne l'infini
positif et NaN donne NaN.

L'implémentation borne le résultat par arithmétique entière. Pour l'exponentielle naturelle,
elle encadre d'abord le reste après soustraction d'un multiple de ln(2). Elle augmente la
précision jusqu'à ce que les deux bornes s'arrondissent à la même valeur, y compris pour les
résultats dénormalisés. Si le budget de précision est épuisé avant que les bornes ne
concordent, l'opération panique.

Les autres fonctions trigonométriques (`sin`, `cos`, `tan`, `asin`, `acos`,
`atan`, `atan2`), hyperboliques (`sinh`, `cosh`, `tanh`), logarithmiques (`ln`,
`log2`, `log10`, `ln1p`) et de puissance (`pow`) — ainsi que leurs équivalents
binary32 `*f` — sont également implémentées en Verum pur dans
`core/math/ieee754_deterministic.vr`, à l'aide d'encadrements adaptatifs en
virgule fixe construits uniquement sur les intrinsèques enregistrés
`sqrt_f64`/`sqrt_f32` et `f{32,64}_{to,from}_bits`. Pour des fonctions
transcendantes d'usage général plus rapides sans arrondi exact au bit près,
voir `core.math.libm` ou `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory fournit mod_pow
```

`gcd`, `gcd_binary` et `lcm` renvoient des entiers signés positifs ou nuls. Ils paniquent si
le résultat dépasse `Int.MAX`. Les formes vérifiées `try_gcd` et `try_lcm` renvoient
`Maybe<Int>`. Par exemple, `try_gcd(Int.MIN, -12)` renvoie `Some(4)`, et `lcm(0, Int.MIN)`
renvoie zéro.

`gcd_magnitude(a, b)` renvoie le diviseur exact sous forme de `UInt64`. Elle est également
disponible sous le nom `core.math.number_theory.gcd`. Pour `(Int.MIN, 0)`, le diviseur est
9223372036854775808. Pour calculer un plus petit commun multiple avec un résultat `UInt64`,
utilisez `try_lcm_magnitude(a, b)`. Il renvoie `None` dès que le produit dépasse
`UInt64.MAX`.

`core.math.number_theory.prime_factors` factorise la magnitude et répète chaque nombre
premier selon sa multiplicité. Pour `Int.MIN`, elle renvoie 63 deux.
`IntFraction.try_new(p, q)` réduit les deux composantes avant de tester leurs plages
signées. Elle renvoie `None` pour un dénominateur nul ou une fraction réduite qui ne peut
pas avoir un dénominateur positif avec ses deux composantes dans `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Enveloppes arithmétiques sûres contre les débordements (couche mince au-dessus des
intrinsèques, mais utilisant des types de raffinement pour documenter les invariants).

### `math.big_uint` {#math-biguint}

Entiers non signés en précision arbitraire (`BigUint`) stockés sous forme de
membres normalisés `List<UInt32>` en ordre petit-boutiste, sans membres nuls de
queue (`BigUint.zero()` ne comporte aucun membre). Conçus pour la vérification
à clé publique RSA/DH et l'arithmétique modulaire lorsque les entiers fixes sur
64 bits ne suffisent pas.

| Élément | Signature | Sémantique |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Éléments neutres additif et multiplicatif |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Construit à partir d'un entier non signé sur 64 bits |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Décode des octets gros-boutistes du fil (supprime les zéros de tête) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Encode en gros-boutiste avec remplissage par zéros à gauche jusqu'à `target_len` ; renvoie `Maybe.None` si négatif ou trop petit pour contenir `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` ssi `self` n'a aucun membre |
| `BigUint.bit_len` | `fn(&self) -> Int` | Position du bit à 1 de poids le plus fort (`0` pour zéro) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Comparaison ternaire (`-1`, `0`, `+1`) et égalité par valeur |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Addition non signée exacte |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Renvoie `Maybe.None` en cas de soupassement (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Multiplication scolaire des membres en `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Division longue normalisée en base `2^32` (algorithme D) ; renvoie `BigUint.zero()` si `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Décalage logique à gauche de `n` bits |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Élévation au carré et multiplication binaires de droite à gauche en réduisant modulo `modulus` à chaque étape |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Non temps constant"}
`core.math.big_uint` effectue une multiplication scolaire en temps variable et
une exponentiation modulaire dépendante des branchements. Il convient à la
vérification à clé publique et aux exposants publics, et non à la signature par
clé secrète ou au déchiffrement sur des exposants sensibles.
:::

### `math.libm` {#math-libm}

Bibliothèque mathématique scalaire en Verum pur (`sin`, `cos`, `exp`, `log`, `pow`, etc.)
implémentée au-dessus des primitives au niveau bit ci-dessus sans aucune dépendance à la
bibliothèque C. `core.math.libm.atan` et `atan2` utilisent une courte série
polynomiale près de `|x| = 1` ; préférez `core.math.elementary` pour
`atan`/`atan2` avec réduction de domaine ou `core.math.ieee754_deterministic`
pour des résultats correctement arrondis.

---

## Couche 1 — Mathématiques scalaires {#layer-1-scalar-math}

### Multiplication complexe {#complex-multiplication}

`core.math.complex.Complex<T>` prend en charge `left * right` lorsque les composantes
implémentent `Copy` et que l'addition, la soustraction et la multiplication renvoient
chacune `T`. Par exemple, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` vaut
`Complex<Int>.new(-7, 22)`.

Pour les composantes qui implémentent `Clone`, `left.product(&right)` emprunte les deux
opérandes et multiplie leurs composantes clonées. Conservez les opérandes en vie si le type
de composante peut emprunter depuis le récepteur d'un clone. `left.scale(&factor)` multiplie
les deux composantes par un scalaire emprunté de type `T`.

:::note{title="Comportement et précision des mathématiques scalaires"}

Les témoins enregistrés pour `core.math.elementary` utilisent des entrées non nulles pour
distinguer la fonction sélectionnée d'un résultat par défaut :

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Chacun donne le bon nombre. Les écarts restants relèvent de la précision ordinaire, et non
d'un mauvais appelé : `exp`, `expm1` et `log` atteignent environ neuf chiffres
significatifs, ce qui correspond à l'implémentation en Verum pur de cette pile plutôt qu'à
la libm de la plateforme.

`atan` utilise une réduction d'intervalle pour préserver sa plage `(−π/2, π/2)` et éviter la
convergence lente d'une série de Taylor courte près de `|x| = 1`. Les comparaisons
enregistrées donnent :

```text
entrée  elementary atan        référence
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

L'erreur maximale enregistrée sur `[−40, 40]` est `1.65e-10` ; il s'agit d'un contrôle
numérique borné, et non d'une garantie sur toutes les entrées flottantes. `atan2` utilise la
même implémentation.

**Trois implémentations d'`atan`.** `core.math.elementary.atan` / `atan2` applique une
réduction de domaine et atteint une précision d'environ `1.65e-10`
(`atan(1.0) ≈ 0.7853981636`) ; `core.math.libm.atan` / `atan2` évalue une
courte série de Taylor près de `|x| = 1` (`atan(1.0) ≈ 0.7543`) ; et
`core.math.ieee754_deterministic.atan` / `atan2` utilise des encadrements adaptatifs en
virgule fixe pour des résultats binary64 correctement arrondis
(`atan(1.0) = 0.7853981633974483`). Un `mount core.math.*` nu se résout vers
`core.math.elementary` ; nommez le module explicitement lorsqu'un arrondi strict importe.

`core.math.elementary.asin` et `acos` prennent des valeurs dans `[−1, 1]` et renvoient des
radians. À `0.5`, les résultats sont π/6 et π/3 à la précision flottante près. Près de `1`,
`acos` calcule le petit angle directement. Pour une entrée dont la plage est inconnue,
`asin_safe` et `acos_safe` renvoient `None` pour NaN ou une valeur hors de l'intervalle.
:::

### `math.constants` {#math-constants}

Constantes fondamentales binary64/binary32 et alias de types par raffinement
pour les domaines mathématiques :

| Symbole | Définition / Valeur | Domaine ou rôle |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Constantes `Float` | Constantes circulaires, exponentielle et nombre d'or (ainsi que `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Constantes `Float` IEEE 754 | Valeurs spéciales et limites binary64 (ainsi que `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` pour `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Intervalle ouvert `(0, 1)` (`Probability` est un alias de `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Intervalle fermé `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Angle principal `[-π, π)` en radians |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Angle positif ou nul `[0, 2π)` en radians |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Coefficient de corrélation `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Entier positif ou nul, entier strictement positif et dimension matricielle positive |

### `math.elementary` {#math-elementary}

```verum
// Trigonométrie
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponentielles et logarithmes
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Puissances et racines
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Arrondis
floor / ceil / round / rint / trunc / fract

// Min/max/clamp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Opérations fusionnées
fma(a, b, c)                            // (a*b + c) avec un seul arrondi
lerp(a, b, t)                            // interpolation linéaire
inverse_lerp(a, b, x) -> Float           // position de x dans [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // remappe x de [lo1, hi1] vers [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Variantes sûres — renvoient Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Fonctions hyperboliques et hyperboliques inverses en Verum pur construites sur
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Fonctions spéciales en Verum pur (approximations de Lanczos / Stirling et
développements en série) construites sur `core.math.elementary`.

---

## Couche 2 — Algèbre linéaire {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` prend une liste en ordre ligne par ligne (row-major).
Les deux dimensions doivent être positives ou nulles, leur produit doit tenir dans `Int`, et
la liste doit contenir ce nombre exact d'éléments. Une liste vide peut représenter une
matrice à zéro ligne ou zéro colonne. `get(row, col)` et `set(row, col, value)` exigent que
les deux coordonnées restent dans les limites de leur axe respectif. Une coordonnée hors
limites déclenche un panic.

`transpose()` échange les nombres de lignes et de colonnes, y compris lorsque l'un d'eux est
nul. `matmul()` sur une matrice `m` par `k` et une matrice `k` par `n` renvoie une matrice
`m` par `n` en ordre ligne par ligne. Lorsque `k` vaut zéro, chaque entrée de sortie est
l'élément neutre additif. `matvec()` suit la même règle pour chaque ligne de sortie.

`Vector.get(i)` et `Matrix.get(row, col)` renvoient l'élément par valeur. Les deux paniquent
sur un indice hors limites. Leur récepteur `@noescape &self` limite l'emprunt partagé du
conteneur à la durée de l'appel. Toute référence stockée dans l'élément renvoyé conserve sa
durée de vie d'origine.

`Vector.get_ref(i)` et `Matrix.get_ref(row, col)` renvoient une référence partagée vers
l'élément stocké. Les deux vérifient chaque indice, y compris sa borne inférieure. Utilisez
ces accesseurs pour inspecter un élément affine via son propriétaire. Pour un élément
copiable, `Vector.get_or(i, default)` renvoie l'élément lorsque l'indice est dans les
limites et la valeur fournie sinon.

`clone()` sur l'un ou l'autre conteneur exige `T: Clone` et appelle l'implémentation de
clonage de l'élément. `Vector.swap(&mut other)` échange les listes sous-jacentes de vecteurs
de même longueur. `Matrix.swap_rows(i, j)` échange les deux lignes sur place. Les deux
échanges prennent également en charge les éléments sans implémentation de clonage.

`gemv` accepte `Transpose.NoTrans`, `Transpose.Trans` et `Transpose.ConjTrans`. Pour une
matrice à `m` lignes et `n` colonnes, une multiplication transposée lit `m` éléments
d'entrée et met à jour `n` éléments de sortie. Une incompatibilité de forme déclenche un
panic.

`gemm` calcule `C = α op(A) op(B) + β C`. Les deux drapeaux de transposition sélectionnent
indépendamment la matrice d'origine, sa transposée ou sa transposée conjuguée complexe. Les
dimensions intérieures doivent concorder, et `C` doit avoir les nombres de lignes et de
colonnes résultants. Avec une dimension intérieure vide, l'opération met `C` à l'échelle par
`β`.

`trsm` écrase `B` avec la solution de `op(A) X = α B` à gauche ou `X op(A) = α B` à droite.
Le drapeau de triangle décrit la matrice carrée `A` stockée avant transposition.
`DiagonalType.Unit` traite sa diagonale comme des uns.

`syrk` met à jour le triangle sélectionné d'une sortie carrée avec `α A Aᵀ + β C` ou
`α Aᵀ A + β C`. Le triangle opposé conserve ses entrées d'origine. Ce produit symétrique
utilise la transposition ordinaire même lorsque l'appelant fournit `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` et `Matrix<T>` ont des dimensions à l'exécution. `StaticVector<T, N>` et
`StaticMatrix<T, M, N>` portent leurs dimensions positives comme paramètres `meta USize`.
`StaticMatrix.from_rows` prend exactement `M` lignes de `N` éléments. Appeler `into_rows()`
consomme la matrice et renvoie les lignes dans leur ordre d'origine. L'interpréteur VBC
(Verum Bytecode) prend en charge l'extraction de ces lignes fixes. La compilation native
d'un programme qui les extrait et les indexe peut s'arrêter lors de la preuve du stockage du
tableau renvoyé à travers le flot de contrôle.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Niveau 1 (opérations vectorielles)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // indice du max |élément|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Niveau 2 (matrice-vecteur)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // résolution triangulaire
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // rang-1 symétrique

// Niveau 3 (matrice-matrice)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Décompositions
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Solveurs
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` sélectionne un pivot par magnitude dans chaque colonne. `T` est le type des
éléments de la matrice et `R` est le type réel renvoyé par sa norme. Utilisez `lu_solve`
avec le même facteur carré pour les seconds membres successifs. Un zéro exact sur la
diagonale du facteur supérieur provoque un panic de `lu_solve`. `solve<T, R>` renvoie
`Maybe.None` pour une matrice carrée singulière. `inverse<T, R>` résout chaque colonne de
l'inverse avec une seule factorisation LU et renvoie également `Maybe.None` pour une matrice
singulière.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` factorise une matrice carrée symétrique définie positive à l'aide de son
triangle inférieur. Un pivot négatif ou nul renvoie `Maybe.None`. Passez le facteur à
`cholesky_solve` pour résoudre un autre système avec la même matrice.

Pour une matrice réelle comportant au moins autant de lignes que de colonnes, `qr_solve`
utilise sa factorisation QR de Householder pour résoudre au sens des moindres carrés. Pour
un rang colonne plein, le résidu est orthogonal aux colonnes de l'entrée. Si une entrée
diagonale du facteur triangulaire a une magnitude au plus égale à l'epsilon machine,
`qr_solve` met cette composante de la solution à zéro.

Pour une matrice réelle finie de `m` lignes et `n` colonnes, `svd(&a).into_factors()`
renvoie `(u, values, vt)`. Avec `k = min(m, n)`, `u` possède `k` colonnes orthonormées,
`values` contient `k` valeurs singulières positives ou nulles en ordre décroissant, et `vt`
est le facteur droit transposé complet `n` par `n`. Multiplier `u`, la diagonale de `values`
et les `k` premières lignes de `vt` reconstruit `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` renvoie `Maybe.Some` du rapport entre la plus grande et la plus petite valeur
singulière. Un spectre vide ou une plus petite valeur singulière nulle donne `Maybe.None`.
`cond(&a)` panique sur un spectre vide. Pour une matrice singulière, il divise un par zéro
dans le type scalaire. `Float` et `Float32` renvoient l'infini positif. `rank(&a, tol)`
compte les valeurs singulières strictement supérieures à la tolérance absolue positive ou
nulle. Les colonnes de `null_space(&a, tol)` forment une base orthonormée pour le noyau
droit correspondant.

Pour une matrice carrée symétrique finie, `eigh(&a).into_eigenpairs()` renvoie les valeurs
propres en ordre décroissant ainsi qu'une matrice dont les colonnes sont leurs vecteurs
propres correspondants. Une entrée asymétrique déclenche une assertion. `into_eigenvalues()`
consomme la même décomposition et renvoie uniquement ses valeurs propres sous forme de
`List<T>`.

Pour une matrice carrée réelle finie, `schur(&a).into_factors()` renvoie `(t, z)`. Les
colonnes orthogonales de `z` satisfont `a z = z t`. La diagonale de `t` contient des blocs
réels un-par-un et des blocs deux-par-deux pour les paires conjuguées.
`eig(&a).into_parts()` renvoie des vecteurs parallèles de parties réelles et imaginaires
dans l'ordre des blocs. Chaque paire conjuguée liste sa partie imaginaire positive en
premier. L'itération de Schur panique si elle atteint sa limite d'itérations.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` commence avec le vecteur normalisé composé uniquement
de uns. Elle s'arrête lorsque la norme euclidienne de `a v − λ v` est au plus égale à `tol`
ou que le budget d'itérations est épuisé. `inverse_iteration(&a, sigma, max_iter, tol)`
réutilise la factorisation de `a − sigma I`. Des vecteurs unitaires successifs qui ne
diffèrent que par leur signe représentent la même direction. Une résolution décalée
singulière panique.

---

## Couche 3 — Analyse numérique et aléatoire {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Dérivation
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // dérivée seconde, O(h²)
diff_central_5pt(f, x, h) -> Float           // schéma à 5 points, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // différence centrée avec optimal_h
richardson(f, x, h, order: USize) -> Float   // ordre dans 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Intégration
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // requiert n pair positif
simpson38(f, a, b, n: USize) -> Float        // requiert n positif divisible par 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // à 2, 3 ou 5 points (5 par défaut)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Solveurs d'EDO — système dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Recherche de racines
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // porte la dernière approximation

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // dérivée explicite df
newton(f, x0, tol, max_iter: USize) -> RootResult               // sans dérivée (différence centrée)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimisation
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Notez la distinction entre `newton` et `newton_raphson` : `newton` est sans
dérivée et approxime `f'(x)` par différences centrées à l'aide de `optimal_h(x)`,
tandis que `newton_raphson` accepte une dérivée analytique `df`. Chaque
algorithme de recherche de racines renvoie `RootResult` (`Found(x)` ou
`NoConvergence(last)`), et chaque optimiseur renvoie `OptimResult` (contenant le
point final `x`, la valeur de l'objectif `f_val`, le drapeau de convergence
`converged` et `iterations`).

### Échantillonnage aléatoire (`core.random.deterministic`) {#mathrandom}

Les générateurs pseudo-aléatoires déterministes et les distributions scalaires ou
sur listes résident dans `core.random.deterministic` (Anneau 1.5). Les
échantillonneurs vectoriels qui renvoient ou empruntent
`core.math.linalg.Vector<Float>` résident séparément dans `core.math.random_vec`
(Anneau 3, documenté ci-dessous).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// GÉNÉRATEURS BRUTS — un flux de bits, rien d'autre.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // deux mots : graine et flux

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// ÉCHANTILLONNAGE — `Rng` est un ENREGISTREMENT contenant une clé, et il possède
// les méthodes de distribution avec état. Les générateurs bruts ci-dessus ne les ont PAS.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Échantillonneurs scalaires et sur listes à clé dans core.random.deterministic"}
`Rng` est une enveloppe avec état autour de `RandomKey` (`{ high: UInt64, low: UInt64 }`),
tandis que les générateurs bruts tels que `XorShift128` et `PCG` sont des types
distincts. Les fonctions libres sans état prenant une clé dans
`core.random.deterministic` incluent `uniform_01`, `uniform`, `uniform_int`,
`uniform_int_range`, `normal_01`, `normal`, `truncated_normal`, `exponential`,
`bernoulli`, `bernoulli_vec` (renvoie `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` et
`choice_without_replacement`.

Les échantillonneurs de `Vector<Float>` — dont `categorical`,
`categorical_logits`, `multinomial` et les générateurs vectoriels `*_vec` —
résident dans `core.math.random_vec`, et non dans `core.random.deterministic`.
:::

### Échantillonneurs vectoriels (`core.math.random_vec`, Anneau 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` fait le pont entre `core.random.deterministic.RandomKey`
(Anneau 1.5) et `core.math.linalg.Vector<Float>` (Anneau 2), si bien qu'il est
placé dans l'**Anneau 3 (`runtime`)** pour préserver des dépendances d'anneaux
strictement descendantes. Chaque fonction découpe la `RandomKey` fournie en
sous-clés indépendantes par élément via `key.split_n(...)`.

| Fonction | Signature | Sémantique |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Échantillonne `n` valeurs indépendantes dans `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Échantillonne `n` valeurs indépendantes dans `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Échantillonne `n` valeurs normales centrées réduites `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Échantillonne `n` valeurs normales `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Échantillonne `n` tirages exponentiels de paramètre `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Échantillonne un indice de catégorie dans `0..probs.len()` depuis des probabilités normalisées |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Échantillonnage Gumbel-max numériquement stable depuis des log-probabilités non normalisées |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Effectue `n` tirages catégoriels indépendants et renvoie les effectifs par catégorie |

---

## Couche 4 — Système tensoriel {#layer-4-tensor-system}

Un `DynTensor<T>` possède un type d'élément et une forme déterminés à l'exécution.
`Tensor<T>` et `RuntimeShapedTensor<T>` sont des alias pour le même type. Un
`DynTensor<USize>` peut contenir des indices, et un `DynTensor<Bool>` peut contenir les
prédicats produits par une comparaison élément par élément. Passez ce masque à
`where_tensor(&mask, &x, &y)` pour sélectionner un élément de `x` à chaque position vraie et
de `y` à chaque position fausse. Les trois tenseurs doivent avoir la même forme et le même
périphérique. Le résultat conserve la forme et le type d'élément de `x`. Sur CPU,
`ge(&scores, &zero)` inclut les scores égaux à zéro. Pour les scores `[-1, 3, 0, -2]`, le
masque sélectionne la deuxième et la troisième valeur de `x` ainsi que la première et la
quatrième de `y`. Chaque opérande utilise ses propres foulées (strides).

Les requêtes de forme utilisent la même interface pour chaque type d'élément. `rank()` et
`ndim()` donnent le nombre d'axes. `dim(axis)` lit la longueur d'un axe et exige
`axis < rank()`. Les fonctions arithmétiques déclarent leurs propres exigences. Par exemple,
`tensor_sqrt` exige un élément `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Le compilateur accepte une requête de rang sur un tenseur d'indices. Appliquer `tensor_sqrt`
à ce tenseur produit une erreur de contrainte au point d'appel. La même distinction vaut
pour les fonctions génériques sur le type d'élément.

`core.math.tensor.Device.from_device_id(id)` convertit un identifiant du registre en
`Maybe<Device>`. L'identifiant CPU donne `Maybe.Some(Device.CPU)`. Un GPU indexé préserve
son indice. Un identifiant TPU donne `Maybe.None`. `Device.current()` lit ce placement
depuis le `ComputeDevice` fourni. Deux placements CPU sont égaux. Deux placements GPU sont
égaux lorsque leurs indices de périphérique correspondent. Un placement CPU et un placement
GPU sont inégaux. `core.math.simple.device()` lit le placement par défaut du registre. Les
deux signalent un placement non pris en charge si l'identifiant sélectionné ne peut pas être
représenté.

Les constructeurs `core.math.simple` `zeros`, `ones`, `full`, `arange`, `linspace`, `eye` et
`tensor` exigent le `ComputeDevice` de l'appelant. `layer_norm(shape)` utilise le même
contexte pour créer les tenseurs d'échelle et de biais. `rms_norm(width)` l'utilise pour
créer le tenseur d'échelle. Les fonctions d'échantillonnage `rand` et `randn`, ainsi que les
constructeurs de couches `linear` et `linear_no_bias`, exigent à la fois `Random` et
`ComputeDevice`. Un appelant peut déclarer ces contextes dans sa signature ou les fournir
avant l'appel. Par exemple, les déclarations suivantes passent la vérification des types.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` accepte des longueurs d'axes signées. Une valeur `-1` demande
l'unique longueur qui préserve le nombre d'éléments en entrée. Pour 24 éléments,
`[2, -1, 3]` se résout en `[2, 4, 3]`. Une forme vide décrit un scalaire. Pour un tenseur
vide, `[3, -1]` se résout en `[3, 0]`, tandis que `[0, -1]` laisse l'axe inféré ambigu. Le
calcul de forme rejette plusieurs axes inférés, les autres longueurs négatives, un produit
dépassant `USize` et une modification du nombre d'éléments.

Les tenseurs remplis utilisent le stockage CPU sélectionné par le `ComputeDevice` de
l'appelant. `full<Float>` stocke des valeurs 64 bits et `full<Float32>` stocke des valeurs
32 bits. `zeros_like`, `ones_like` et `full_like` allouent sur le périphérique du tenseur
d'entrée avec sa forme. Une forme vide contient un scalaire. Un axe de longueur nulle rend
le tenseur vide et préserve les longueurs des autres axes. Le stockage CPU prend en charge
jusqu'à huit axes. Une demande de remplissage sur un GPU échoue avant l'allocation.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Avec un fournisseur CPU, `make_sheet().get(&[1, 2])` lit `-3.5` et les cinq autres
coordonnées conservent `7.25`. Les fabriques CPU `eye`, `arange` et `linspace` exposent la
forme et le type d'élément de leur stockage calculé. Par exemple, `eye(2)` a la forme
`[2, 2]`, avec des uns sur sa diagonale.

`core.math.tensor.mm` multiplie deux tenseurs de rang deux. Par exemple,
`[[1, -2, 3], [4, 0, -1]]` multiplié par `[[2, 1], [-1, 3], [0, 2]]` donne
`[[4, 1], [8, 2]]`. `bmm` appaire des matrices dans deux tenseurs de rang trois ayant des
tailles de lot égales. `matmul` diffuse les dimensions de lot de tête et contracte le
dernier axe de l'opérande gauche avec l'axe des lignes matricielles de l'opérande droit. Les
axes de lot singletons peuvent s'étendre indépendamment. Deux vecteurs produisent un produit
scalaire. Un vecteur apparié avec une matrice produit un vecteur. Une contraction vide
produit des zéros. Des dimensions de contraction ou de lot incompatibles lèvent une erreur.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` compte les éléments dans l’ordre logique de `source`. Le décalage `offset` désigne le premier élément de la vue. Avec la forme `[2, 2]`, les pas `[3, -1]` et le décalage `2`, la vue sélectionne les indices `[[2, 1], [5, 4]]`. Elle maintient le stockage du tenseur de base en vie. `to_tensor()` matérialise les valeurs sélectionnées.

`core.math.advanced.tensor_with_buffer` emprunte une tranche modifiable sans copier ses éléments. Avec la forme `[2, 2]` et les pas `[3, 1]`, les lignes occupent les positions `0, 1` et `3, 4`. La position `2` reste intacte. Conservez la vue renvoyée par `write` pour le prochain accès. Pour inverser les lignes, utilisez `HostTensorView<Float>.at_offset` avec les pas `[-3, 1]` et la position initiale `3`. Les plages des axes accessibles en écriture doivent être disjointes.

`core.math.internal.tensor_debug_info` fournit un instantané du `DynTensor`. Le champ `id` identifie le résultat dans l’environnement d’exécution. `storage_size` indique le nombre d’octets alloués aux données. Il peut différer du produit du nombre logique d’éléments par la taille de leur type.

Pour multiplier deux matrices sur le CPU, choisissez l’implémentation de `PrecisionMode` selon le type des éléments. Utilisez `MatrixFloat32` pour `Float32` et `MatrixFloat64` pour `Float`. Ces deux modes préservent les nombres sous-normaux et arrondissent au plus proche, avec départage au pair. `core.math.advanced.matmul_precise` utilise des blocs de taille 32 sur chaque axe. `matmul_tiled` prend trois tailles de bloc strictement positives et exige que `ComputeDevice` sélectionne le CPU. Les deux fonctions refusent les modes `Float16`, `BFloat16` et `TensorFloat32` ainsi que toute précision incompatible avec le type des éléments.

Dans `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` prend possession d’un lot de tâches `CpuTask`. `record_event(&work, 2)` place un repère après la deuxième tâche sans en exécuter aucune. Conservez le flux renvoyé par `wait_event(work, &event)`. Cet appel exécute les tâches jusqu’au repère sans répéter celles déjà terminées. `stream_synchronize` exécute les tâches restantes et renvoie le flux. `with_stream` les exécute et transmet l’état final à une fonction de rappel. Le flux refuse les événements d’un autre lot et n’envoie aucune tâche au GPU.

Dans `core.math.advanced`, conservez le nouveau `KernelRegistry<T>` renvoyé par `register_kernel` en cas de succès. Le registre initial reste intact. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` recherche le nom exact et emprunte les tenseurs d’entrée. Seuls les tenseurs `Float` ou `Float32` sur CPU sont admis. Avant d’appeler les deux fonctions enregistrées, le registre vérifie les capacités SIMD de la cible et le nombre d’entrées. Il calcule d’abord la forme attendue. Si le rang ou la taille d’un axe du résultat diffère, l’appel renvoie `KernelError.ShapeMismatch`.

Pour un tenseur d’indices `indices: DynTensor<USize>`, l’appel à `indices.cast<Float32>()` conserve la forme et arrondit chaque entier directement au format binary32. Par exemple, `16777217` devient `16777216`. Gardez le tenseur d’origine pour accéder aux positions exactes.

### Réductions et classification {#reductions-and-classification}

En VBC, `core.math.simple.sum`, `mean`, `min` et `max` réduisent tout le tenseur en un
scalaire. `sum_dim` et `mean_dim` suppriment l'axe sélectionné et conservent les axes
restants dans l'ordre. Un axe négatif compte depuis la fin. Pour un tenseur contenant les
entiers de 0 à 23 dans la forme `[2, 3, 4]`, la somme le long de l'axe 1 a pour forme
`[2, 4]` et son élément à `[1, 2]` vaut 54. `core.math.tensor.sum_keepdim` préserve cet axe
avec une longueur de un. Un axe hors du rang du tenseur lève une erreur. Sur le backend
natif macOS, une réduction d'axe sur la forme `[2, 3]` peut produire un tenseur à un seul
élément là où trois sommes de colonnes sont attendues.

En VBC, `core.math.tensor.softmax` et `log_softmax` normalisent chaque voie le long de l'axe
sélectionné. Les lignes sont indépendantes lorsque l'axe vaut `-1`. Pour des logits
`[[1000, 1001], [1000, 999]]`, la première ligne a pour probabilités
`[0.26894142, 0.73105858]`. Le long de l'axe `0`, la première colonne a pour probabilités
`[0.5, 0.5]`. Les deux fonctions préservent la forme et le type d'élément du tenseur. Le
softmax natif normalise tous les éléments ensemble plutôt que par axe.

`core.math.tensor.one_hot<Float32>(labels, 3)` transforme un `DynTensor<USize>` contenant
`[2, 0, 1]` en trois lignes `[0, 0, 1]`, `[1, 0, 0]` et `[0, 1, 0]` en VBC. `one_hot<Float>`
produit des entrées en double précision. Les étiquettes doivent former un tenseur de rang
un, le nombre de classes doit être positif, et chaque étiquette doit être inférieure à ce
nombre. Un vecteur d'étiquettes vide donne la forme `[0, classes]`. L'opération one-hot
native lève une erreur.

`core.math.tensor.accuracy` compte les éléments égaux dans des tenseurs de même forme.
`top_k_accuracy` accepte des scores de forme `[rows, classes]` et un indice de classe par
ligne, qui peut provenir de `argmax_axis`. En cas d'égalité de scores, l'indice de classe le
plus bas est classé en premier. Les indices de classe doivent être dans la plage valide, et
`k` doit être compris entre un et le nombre de classes. Pour des scores et étiquettes
signés, `true_positives`, `false_positives` et `false_negatives` utilisent les valeurs
strictement supérieures à zéro comme classe positive.

En VBC avec un fournisseur de calcul CPU, `bernoulli<Float>(shape, p)` effectue un tirage
uniforme depuis le fournisseur `Random` actif par élément. Un tirage inférieur à `p` donne
1.0, et un tirage supérieur ou égal à `p` donne 0.0. La plage acceptée pour `p` va de 0 à 1
inclus. Pour des logits de forme `[rows, classes]`, `categorical_sample<Float>(&logits)`
effectue un tirage par logit et renvoie un indice de classe entier pour chaque ligne.

---

## Couche 5 — GPU {#layer-5-gpu}

`get_registry()` découvre les périphériques lors de son premier appel et renvoie un
instantané partagé. Le CPU occupe l'indice zéro. `get_registry().get_device(DeviceId.cpu())` renvoie les
informations de son processeur, et `select_device(DeviceSelector.ByIndex(i))` renvoie `None`
pour un indice au-delà du registre. Dans l'interpréteur par défaut, les allocations et
copies sur `DeviceId.cpu()` utilisent la mémoire hôte. L'énumération des GPU physiques via
ce registre est indisponible pour Metal, CUDA, ROCm et Vulkan.

| Opération | Résultat |
|---|---|
| `get_registry().device_count()` | Nombre de périphériques enregistrés, y compris le CPU |
| `GPUBuffer.allocate(count, device)` | Stockage possédé pour `count` éléments du type de tampon déclaré |
| `to_device(&values[..], device)` | Tampon possédé contenant les éléments de la tranche hôte |
| `to_host(&buffer)` | Une nouvelle `List<T>` dans l'ordre d'origine des éléments |
| `buffer.free()` | Consomme le tampon et libère son allocation |
| `parallel_devices(&ids[..], &data[..], f)` | Applique `f(device, &element)` dans l'ordre des périphériques et renvoie les résultats dans une liste |

Les transferts acceptent les entiers de taille machine, les entiers 8, 16, 32 et 64 bits,
`Float32` et `Float`. Ils vérifient le type d'élément et le nombre d'octets avant la copie.
Une tranche numérique vide donne un tampon vide et se relit sous forme de liste vide. Le
mappage sur périphériques exige au moins un élément d'entrée par périphérique demandé.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` avance un `DevicePtr<T>` de `n` éléments. Le descripteur d'origine
conserve son adresse. Avancer de trois éléments déplace de trois octets pour `UInt8` et de
six octets pour `UInt16`. Le décalage en octets doit tenir dans `ISize`. Le résultat doit
rester dans la même allocation ou pointer juste un élément au-delà de sa fin. Seul un
pointeur dans les limites peut être déréférencé.

`MemorySpace` décrit le placement, et `PinnedBuffer<T>` identifie une plage hôte épinglée.
L'API de noyau déclare `launch(config, kernel, args)` et `device_synchronize()`. Ses types
de flux, d'événement et de graphe sont `GpuStream`, `GpuEvent` et `CudaGraph`.

Voir [`simd.gpu`](/fr/docs/stdlib/simd#gpu-simd-gpu) et
[`intrinsics → gpu`](/fr/docs/stdlib/intrinsics#gpu) pour les intrinsèques côté
périphérique.

---

## Couche 6 — Différenciation automatique {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Choisit ForwardMode lorsque output_dim > input_dim, sinon ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradients
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Produits vecteur-jacobienne
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Ordre supérieur
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Produit hessienne-vecteur
gnvp(f, &x, &v) -> Vector<Float>            // Produit de Gauss–Newton

// Contrôle
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Mémoire
core.math.autodiff.checkpoint(f, x)         // marque le ruban de gradient actif
recompute(values)
```

`ComputeGraph.new()` crée un graphe vide. `record_op` enregistre les dépendances dans l’ordre des opérandes. Les entrées externes n’ajoutent aucune arête. Utiliser deux fois une même valeur calculée ajoute deux arêtes. Si vous réutilisez un identifiant de sortie ou employez une entrée comme sortie, `record_op` renvoie une erreur et laisse le graphe intact. Le seul enregistrement des opérations ne calcule pas les gradients.

`core.math.autodiff.TensorTape` enregistre explicitement les opérations sur CPU. Appelez `watch(&w)` pour chaque feuille du graphe. Utilisez `apply` pour `Add`, `Sub`, `Mul`, `Div`, `Neg` et la somme de tous les éléments avec `Sum`. Pour une opération personnalisée, appelez `register_vjp` et `apply_custom` sur le même ruban. `backward(&loss)` exige un tenseur de perte enregistré à un seul élément. `get_grad(&w)` renvoie un gradient uniquement pour les feuilles qui ont contribué à la perte.

Pour calculer le gradient moyen sur deux étapes, appelez `accumulated_backward(&first, 2, false)`, rappelez `watch` pour les mêmes poids, enregistrez le second graphe et appelez `accumulated_backward(&second, 2, true)`. La moyenne locale devient disponible à la dernière étape. Pour `w = 3` et les pertes `w²` et `4w`, le gradient vaut `(6 + 4) / 2 = 5`. Créez un nouveau ruban pour le lot suivant.

### Portées d'enregistrement {#recording-scopes}

`GradientScope.no_grad()` suspend l'enregistrement sur le ruban courant.
`GradientScope.enable_grad()` peut reprendre l'enregistrement à l'intérieur d'une portée
`no_grad`. `GradientScope.inference_mode()` maintient l'enregistrement suspendu à travers
les appels imbriqués à `enable_grad`. La destruction du garde restaure le mode englobant.
Une exception vérifiée restaure le mode qui était actif à l'entrée de l'expression `try` du
bloc de récupération.

L’enregistrement suit le calcul en cours et ne nécessite aucun fournisseur de `AutodiffContext`. `with_no_grad(f)` et `with_inference(f)`
maintiennent le garde correspondant pendant l'exécution de `f`. Démarrer une dérivée alors
que l'enregistrement est suspendu signale une erreur. Un calcul scalaire effectué pendant
que l'enregistrement est suspendu contribue tout de même sa valeur au résultat et contribue
zéro à sa dérivée.

### Positions de points de contrôle {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` renvoie des positions
de couches en ordre croissant. Une séquence vide n'a aucune position. Pour une séquence non
vide, la position zéro représente l'entrée initiale. Le budget limite le nombre de positions
supplémentaires que la planification conserve. Neuf couches avec un emplacement
supplémentaire donnent `[0, 5]`. Avec huit emplacements, l'espacement en racine carrée donne
`[0, 3, 6]`.

### Points de contrôle tensoriels {#tensor-checkpoints}

Dans l'interpréteur de bytecode, `core.math.advanced.checkpoint(segment, inputs)` exécute un
segment tensoriel une fois. Son `GradientCheckpoint` possède le segment et ses tenseurs
d'entrée. Appelez `value()` pour le résultat direct et `pullback(seed)` pour une liste des
gradients d'entrée dans l'ordre des entrées. Chaque pullback recalcule le segment.
Implémentez `CheckpointSegment.forward` de sorte que le rejeu produise le même résultat à
partir des entrées sauvegardées. Son `pullback` reçoit ces entrées, la sortie recalculée et
le gradient entrant. Fournissez le produit vecteur–jacobienne de votre opération. La graine
(seed) doit correspondre à la forme et au périphérique de la sortie, et chaque gradient
renvoyé doit correspondre à son entrée.

Pour le carré de 3, une graine de −2 donne le gradient −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Pour une séquence de segments unaires, `optimal_checkpoint(layers, input)` conserve l'entrée
à chaque frontière de bloc. Chaque bloc contient jusqu'à `ceil(sqrt(layers.len()))` couches.
Une passe arrière parcourt les blocs dans l'ordre inverse, recalcule les sorties de chaque
bloc et applique les pullbacks de segment du dernier au premier. Une séquence vide renvoie
l'entrée et laisse passer la graine. La fonction qualifiée séparément
`core.math.autodiff.checkpoint` marque le ruban de gradient actif dans l'interpréteur.
Utilisez l'API tensorielle ci-dessus lorsqu'une passe arrière doit rejouer un segment
fourni.

### Mise à l'échelle de perte en précision mixte {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` prend un `Float` positif et fini.
`scale_loss` applique cette échelle avant d'arrondir le résultat à la précision de stockage
du tenseur. Par exemple, avec une échelle de 4, un gradient Float32 stocké de −10 se remet à
l'échelle à −2.5. `unscale_and_check(&mut grads)` met à jour chaque tenseur de la liste, y
compris les vues à foulée (strided views). Il renvoie `false` lorsqu'un résultat quelconque
est infini ou NaN. Cette étape divise l'échelle par deux et réinitialise le compteur de
croissance. Après 2 000 étapes finies consécutives, l'échelle double. Une mise à jour
conserve l'échelle précédente si la nouvelle valeur devait subir un soupassement (underflow)
vers zéro ou un dépassement (overflow) vers l'infini.

### Hessiennes de fonctions scalaires {#hessians-of-scalar-functions}

`hessian(f)(&point)` évalue la fonction de rappel une fois et renvoie une `Matrix<Float>`
carrée en ordre ligne par ligne. Chaque coordonnée d'entrée possède sa propre dérivée, y
compris les coordonnées de valeurs égales. Un point vide donne une matrice zéro par zéro. La
fonction de rappel prend un `Vector<Float>` partagé et renvoie un `Float` fini. Utilisez
`point.get_or(i, 0.0)` pour lire une coordonnée.

`hvp(f, &point, &direction)` calcule la hessienne multipliée par une direction en une seule
passe directionnelle. Elle prend une composante de direction finie par coordonnée d'entrée.
Pour `f(x, y) = x³ + 2xy + xy²` en `(-2, 3)`, les lignes de la hessienne sont `[-12, 8]` et
`[8, -4]`. La direction `(2, -3)` donne `(-48, 28)`.

Les deux opérations différencient les instructions scalaires atteintes par la fonction de
rappel. Elles rejettent une coordonnée d'entrée non finie et signalent une erreur si la
fonction de rappel stocke une coordonnée différenciée dans un champ d'enregistrement.

### Dérivées scalaires en mode direct {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` renvoie un `JVPResult`. Appelez `primal()` pour emprunter la valeur
de `f(x)` et `tangent()` pour emprunter la dérivée directionnelle. La fonction de rappel
s'exécute une fois. Pour le carré de 3, une direction de −2 donne une valeur primale de 9 et
une tangente de −12. Une direction nulle donne une tangente nulle. Pour une fonction qui
renvoie toujours 3, la tangente est nulle même lorsque son entrée vaut également 3.

L'interpréteur et le backend natif macOS prennent en charge ces polynômes en `Float`, y
compris une fonction de rappel qui capture un coefficient indépendant. Un enregistrement de
gradient imbriqué lève une erreur de différenciation d'ordre supérieur. Passer un
enregistrement ayant sa propre implémentation de `Differentiable` lève une erreur de porteur
non pris en charge lors de la différenciation scalaire directe.

### Gradients scalaires dans l'interpréteur {#scalar-gradients-in-the-interpreter}

`grad(f)` renvoie une fonction dérivée. `value_and_grad(f)` renvoie une fonction qui évalue
le primal une fois et renvoie à la fois sa valeur et sa dérivée. Le type d'entrée de ces
fonctions synchrones implémente `Differentiable` et `Copy`. Un témoin `Copy` garantit que la
libération de l'entrée ne peut pas exécuter de destructeur utilisateur. Les interfaces
générales `vjp` et `jvp` prennent une entrée `Differentiable`. Leur ruban scalaire exécute
l'arithmétique `Float` dans l'interpréteur.

Pour `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` donne `(20.0, 33.0)`, et
`value_and_grad(f)(-1.0)` donne `(80.0, -107.0)`.

`grad_argnums(f, positions)` prend une fonction de rappel avec un argument positionnel.
Sélectionner `[0]` renvoie une liste contenant le cotangent de cet argument. Sélectionner
`[]` évalue la fonction de rappel une fois et renvoie une liste vide. Une position répétée
ou un indice en dehors de la liste des paramètres de la fonction de rappel lève une erreur
lors de la construction de la transformation.

`jacobian` et `gnvp` prennent une fonction de rappel de type
`fn(&Vector<Float>) -> Vector<Float>`. Leurs entrées et leurs dérivées sont des vecteurs.
Exécuter ces produits sur des vecteurs non vides exige un enregistrement agrégé, ce que le
ruban scalaire de l'interpréteur ne prend pas en charge.

`vjp(f, x)` évalue `f` une fois. Le résultat conserve sa valeur primale et ses opérations
enregistrées. Appelez `primal()` pour emprunter cette valeur et `pullback(seed)` pour
multiplier la dérivée par une graine cotangente. Chaque pullback repart de la graine
fournie, de sorte que vous pouvez réutiliser un résultat après avoir différencié une autre
entrée.

Pour `f(x) = x³ − 4x + 1`, le primal en 2 vaut 1 et la dérivée vaut 8. Une graine de −0.5
donne −4. En −1, le primal vaut 4 et la dérivée vaut −1. Une graine de 3 donne alors −3.
L'interpréteur conserve le ruban scalaire enregistré après la sortie de portée du résultat,
de sorte que des enregistrements répétés peuvent accroître la consommation mémoire.

Dans l'interpréteur, chaque enregistrement scalaire peut contenir jusqu'à 65 536 nœuds
tensoriels. L'entrée, les résultats intermédiaires et tout opérande enregistré séparément
comptent dans cette limite. Si le ruban ne peut pas stocker une autre opération,
l'interpréteur rejette cette dérivée. Un nouvel enregistrement démarre avec sa propre
capacité.

Pendant l'enregistrement de gradient scalaire `Float`, une méthode source sélectionnée
contribue l'arithmétique exécutée par son corps. Le récepteur et les arguments explicites
conservent leurs connexions de gradient à travers l'appel, tout comme le scalaire renvoyé.
Cela couvre les valeurs directes et les références locales passées à un `self` par valeur.
Les récepteurs par référence dont l'origine sur le ruban de gradient ne peut pas être
récupérée produisent une erreur de gradient non pris en charge. Une règle de dérivation
intégrée pour un nom tel que `sin` s'applique lorsque cette opération intégrée s'exécute.
Une méthode source portant ce nom suit son propre corps.

Ce comportement de l'interpréteur n'établit pas la différenciation tensorielle ou native, et
ne valide pas la transformation compilateur distincte pour les fonctions `@differentiable`.
Voir
[compilation de l'autodiff](/fr/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Attention par produit scalaire mis à l'échelle {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` prend des requêtes de forme
`[B,H,Q,D]`, des clés de forme `[B,H,K,D]` et des valeurs de forme `[B,H,K,V]`. Sa sortie a
la forme `[B,H,Q,V]`. Les trois tenseurs partagent un périphérique. Chaque lot et chaque
tête calcule son propre softmax sur les clés avec un facteur d'échelle de `1 / sqrt(D)`. La
largeur de caractéristiques doit être positive, et une séquence de requêtes non vide
nécessite au moins une clé.

`memory_efficient_attention_pullback(q, k, v, dy)` accepte un cotangent ayant la forme de la
sortie et renvoie les trois gradients d'entrée dans l'ordre requête, clé et valeur. Le
pullback recalcule une ligne de poids d'attention à la fois. Les deux fonctions prennent en
charge les tenseurs CPU `Float` et `Float32` dans l'interpréteur. Appelez directement le
pullback tensoriel pour cette opération.

Pour un lot et une tête, les requêtes `[0, ln(3)]` et les clés `[0, 1]` donnent les
probabilités de ligne `[1/2, 1/2]` et `[1/4, 3/4]`. Avec les valeurs `[[2, -1], [6, 3]]`, la
sortie est `[[4, 1], [5, 2]]`. Un cotangent de sortie de `[[2, -1], [-3, 2]]` donne les
gradients de requête `[1, -0.75]`.

### Valeurs tangentes et coefficients scalaires {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` définit `Differentiable` et `AutodiffScalar`. Tous deux sont
accessibles via `core.math` et `core.math.autodiff`. Appelez `primal.zero_tangent()` pour
obtenir un élément neutre additif. Un vecteur conserve sa longueur, une matrice conserve ses
nombres de lignes et de colonnes, et un tenseur dynamique utilise la forme et le
périphérique du tenseur primal.

`Float`, `Vector<Float>` et `Matrix<Float>` implémentent `Differentiable`. Leurs tangentes
ont le même type que le primal. `scale_tangent` multiplie chaque élément par le coefficient
fourni et renvoie la tangente mise à l'échelle. Les tenseurs dynamiques implémentent le
protocole pour les éléments satisfaisant `AutodiffScalar`, qui étend `RealField` avec
`from_float(value: Float) -> Self`.

La conversion `Float` préserve le coefficient. La conversion `Float32` arrondit vers
binary32. Par exemple, 16777217 se convertit en 16777216 en `Float32` et reste 16777217 en
`Float`. Ces conversions permettent aux règles tensorielles d'exprimer une constante dans le
type d'élément. L'implémentation scalaire autonome de `Differentiable` concerne `Float`. Les
enregistrements définis par l'utilisateur peuvent implémenter le protocole directement.
`@derive(Differentiable)` signale l'avertissement `W0507` car le compilateur ne dispose pas
de générateur pour ce protocole.

---

## Couche 7 — Réseaux de neurones {#layer-7-neural-networks}

Choisissez un contrat de passe avant selon les dépendances dont la couche a besoin.
`Module<In, Out>` possède un `forward(&self, input: In) -> Out` sans contexte.
`StochasticModule<In, Out>` déclare `using [Random, ComputeDevice]` sur la même opération.
Importez `Random` depuis `core.context.random` et `ComputeDevice` depuis `core.math.gpu`.
Les deux protocoles exposent `parameters()` et `parameters_mut()` pour emprunter les poids
tensoriels.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` et les couches de normalisation implémentent
`Module`. Leurs constructeurs peuvent exiger un périphérique ou une initialisation aléatoire
même lorsque leur passe avant est sans contexte. `Dropout`, `MultiHeadAttention`,
`FeedForward` et `TransformerBlock` implémentent `StochasticModule`. Les blocs d'attention
et de transformeur prennent `AttentionInput(input, mask)`. Pour un modèle à espace d'états
contenant de l'attention, utilisez la contrainte stochastique lors de l'appel à `Jamba`,
`JambaLayer` ou `MoETransformerBlock`.

`Dropout.new(p)` accepte `0 ≤ p < 1` et démarre en mode entraînement. `eval()` le bascule en
inférence. L'inférence et l'entraînement avec `p == 0` renvoient l'entrée inchangée et
n'effectuent aucun tirage aléatoire. Avec un `p` positif, l'opération avant échantillonne un
masque et met à l'échelle les éléments conservés par `1 / (1 - p)`. Un appel à un
fournisseur `Random` injecté implémenté avec des méthodes d'enregistrement ordinaires peut
également échouer à l'exécution lors de la sélection de la méthode du fournisseur.

Utilisez `Parameterized.params()` et `params_mut()` pour les enregistrements de paramètres
dotés d'un état de gradient. `Parameter.from_tensor(data)` prend un tenseur flottant
existant. `Parameter.new(shape)` crée des zéros et exige `ComputeDevice`. Un optimiseur
reçoit les références de paramètres mutables dans `step` et `zero_grad`. `SGD.simple(lr)` et
`AdamW.new(lr, weight_decay)` prennent tous deux en charge la lecture et la modification du
taux d'apprentissage via `Optimizer`.

`core.math.simple.train` accepte un modèle implémentant à la fois
`Trainable<SimpleTensor, SimpleTensor>` et `Parameterized`. Implémentez `zero_grad` pour
remettre à zéro les gradients du modèle et `backward` pour accumuler la dérivée fournie dans
ses paramètres. Chaque lot non vide fournit un indice de classe entier par ligne de logits.
La boucle d'entraînement remet à zéro les gradients, exécute les passes avant et arrière du
modèle, puis passe `params_mut()` à `AdamW.step`. L'optimiseur conserve ses moments entre
les époques lors d'un même appel à `train`. Une époque vide laisse les poids inchangés.

Par exemple, considérez un modèle à deux classes qui ajoute un biais par classe à des
entrées nulles. Initialisez les deux biais à `1.0` et entraînez sur la classe `1`, une fois
par époque. Sur l'interpréteur VBC CPU, deux époques au taux d'apprentissage intégré `0.001`
et à la décroissance des poids `0.01` donnent des biais d'environ `0.9979800363` et
`1.0019799639`. La perte signalée passe de `0.6931` à `0.6921`.

En mode entraînement, `BatchNorm.new(channels).forward(input)` conserve l'axe 1 pour les
canaux et calcule la moyenne et la variance de population de chaque canal sur le lot et tous
les axes spatiaux. La sortie a la même forme que l'entrée. Avec l'échelle initiale à un et
le décalage à zéro, un canal avec une entrée constante produit des zéros.

| Opération | Entrées |
| --- | --- |
| `Linear.new` | Largeur d'entrée, largeur de sortie, drapeau de biais |
| `Embedding.new` | Taille du vocabulaire, largeur d'enchâssement (embedding) |
| `Conv2d.new` | Canaux d'entrée, canaux de sortie, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Tranche de forme / largeur / nombre de caractéristiques |
| `MultiHeadAttention.new` | Largeur d'enchâssement, nombre de têtes, probabilité de dropout |
| `FeedForward.new` | Largeur, largeur cachée, probabilité de dropout, activation |
| `TransformerBlock.new` | Largeur, nombre de têtes, largeur cachée, probabilité de dropout |
| `RoPE.new` | Largeur paire positive et base de fréquence positive |
| `SGD.new` | Taux d'apprentissage, momentum, décroissance des poids |
| `CosineScheduler.new` | Taux initial, taux minimal, pas d'échauffement, total des pas |
| `LinearWarmup` | `target_lr` et `warmup_steps` |
| `cross_entropy_loss` | Logits flottants `[batch, classes]` et indices de classes entiers `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tenseurs de prédiction et de cible |
| `clip_grad_norm` | Liste mutable de paramètres et norme maximale positive ou nulle |

Les fonctions d'activation incluent `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis` et
`softplus`.

---

## Couche 8 — SSM et calcul distribué {#layer-8-ssm-distributed}

### `math.ssm` — modèles à espace d'états {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Dans l'interpréteur de bytecode, `DataParallel<M, I, O>.new(model, devices)` configure un
`Module<DynTensor<I>, DynTensor<O>>` clonable pour traiter un lot de lignes. `I` et `O`
valent `Float` par défaut. Passez une tranche non vide d'entrées `Device.CPU`. Sur une seule
entrée CPU, `forward` appelle le modèle d'origine une fois. Avec plusieurs entrées, il
parcourt les fragments non vides dans l'ordre en donnant à chacun un clone du modèle. Les
tailles des fragments diffèrent d'au plus une ligne, les lignes supplémentaires étant
attribuées aux premiers fragments. Par exemple, cinq lignes et deux entrées produisent des
lots de trois et deux. Les sorties sont concaténées le long de l'axe zéro dans l'ordre
d'entrée. Un lot vide passe une fois par le modèle d'origine.

`parameters()` et `parameters_mut()` exposent les poids du modèle d'origine. Les
modifications qui y sont apportées sont visibles par les clones créés lors du `forward`
suivant. Les entrées GPU sont rejetées lors de la construction de l'enveloppe. Sur macOS, la
compilation native d'une passe avant multi-répliques peut s'arrêter avant l'exécution
lorsque le compilateur ne parvient pas à déterminer le stockage d'un tableau compacté à
travers les branches.

`ProcessGroup.world()` lit les variables `WORLD_SIZE` et `RANK` du worker lancé, ou
`OMPI_COMM_WORLD_SIZE` et `OMPI_COMM_WORLD_RANK` d'Open MPI. Chaque paire doit être fournie
conjointement. Si les deux paires existent, leurs tailles et rangs doivent concorder. Sans
aucune des deux paires, un processus a le rang zéro dans un monde de taille un.
`ProcessGroup.from_ranks(ranks)` prend une liste ordonnée non vide de rangs mondiaux
distincts. Son `rank()` est la position de l'appelant dans cette liste. Un appelant
extérieur au groupe ne peut pas participer.
[Environnement Worker](https://docs.pytorch.org/docs/stable/elastic/run.html) ·
[Environnement Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

Dans un groupe singleton, les réductions préservent les valeurs fournies. `all_gather` et
`gather` ajoutent un axe de tête de longueur un. `broadcast` et `gather` identifient leur
source ou destination par rang mondial. Une collective qui exige un second processus signale
que le transport inter-processus est indisponible.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)` découpe les
caractéristiques de sortie à travers le groupe. Avec le rassemblement désactivé, chaque rang
renvoie ses propres colonnes de sortie.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)` découpe les
caractéristiques d'entrée. Les deux constructeurs exigent `Random` et `ComputeDevice`, et le
nombre de caractéristiques partitionné doit être divisible exactement par la taille du
groupe. `with_bias()` ajoute un biais entraînable initialisé à zéro. `parameters_mut()`
expose la matrice de poids locale suivie de son biais optionnel.

`RowParallelLinear.local_contribution(input)` calcule le produit local avant sommation ou
ajout du biais. Pour une entrée complète `[1, 2, 3, 4]` et des lignes de poids locales
`[1, 2]` et `[3, 4]`, les deux contributions sont `5` et `25`. Avec `input_is_parallel`
activé, ne passez que les caractéristiques d'entrée de ce rang. Une passe avant `forward`
parallèle sur les lignes complète somme les contributions et ajoute le biais une seule fois.
Elle exige la collective de groupe, tout comme une passe avant `forward` parallèle sur les
colonnes avec rassemblement.

`DistributedDataParallel` prend un modèle et un groupe de processus.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` prend une liste ordonnée
d'étapes unaires `CheckpointSegment<T>` et leurs rangs mondiaux. Pour la planification
locale `OneFOneBSchedule`, `forward_backward_1f1b(inputs, &objective)` exécute chaque
micro-lot à travers chaque étape, applique l'objectif scalaire, puis appelle le `pullback`
de chaque étape dans l'ordre inverse. Un placement distant échoue avant l'exécution de la
première étape. Les autres variantes de planification n'ont pas d'exécuteur.

L'objectif est un `CheckpointSegment<T>` unaire dont la sortie comporte un seul élément. Son
pullback reçoit une graine de `1 / num_microbatches`. Le `PipelineStep<T>` renvoyé expose la
perte moyenne via `mean_loss()` et un gradient d'entrée par micro-lot, dans l'ordre
d'entrée, via `input_gradients()`. Pour les entrées `2` et `−1`, les étapes `x²` et `3x + 1`
et un objectif carré, la perte moyenne est `92.5` et les gradients d'entrée sont `156` et
`−24`.

`FSDP<M, In, Out>` enveloppe un `Module<In, Out>`. Les types d'entrée et de sortie valent
`DynTensor<Float>` par défaut. Dans un groupe singleton, chaque paramètre et son gradient
conservent leurs formes et valeurs d'origine. Les appels à `parameters_mut()` modifient le
modèle utilisé par le `forward` suivant. `NoShard` et `ShardGradOp` peuvent exécuter une
passe avant répliquée localement. Avec plusieurs participants, `FullShard` exige un échange
de paramètres et `reduce_scatter_grads()` exige un échange de gradients. Demander l'un ou
l'autre échange ou configurer la précision mixte produit une erreur avant un appel au modèle
ou une mise à jour des paramètres.

`ActorMesh.spawn(dims, init, capacity)` crée des acteurs locaux et des boîtes aux lettres
FIFO bornées. Le lanceur prend en charge un seul hôte. Il appelle `init(rank)` une fois par
GPU logique et emplacement de pipeline dans l'ordre des rangs. Par exemple,
`MeshDims.new(1, 2, 2)` crée quatre acteurs de rangs 0 à 3. Utilisez `mesh.state_at(rank)`
pour lire l'état courant d'un acteur.

Appelez `mesh.broadcast(message)` avec un message clonable du type de l'acteur. Sa
`List<Bool>` indique si chaque boîte aux lettres a accepté le message dans l'ordre des
rangs. Une boîte aux lettres pleine ou fermée renvoie `false`. Appeler
`mesh.process_one(rank)` délivre le message le plus ancien à cet acteur et renvoie sa
réponse optionnelle. Une boîte aux lettres vide signale `TryRecvError.Empty` tant qu'elle
est ouverte et `TryRecvError.Disconnected` après fermeture.

`mesh.slice_mesh(selector)` sélectionne des rangs le long des axes hôte, GPU et pipeline.
Deux sélections qui se chevauchent désignent les mêmes acteurs. Passez le maillage d'origine
à la méthode `broadcast`, `process_one` ou `close` d'une sélection. Pour un maillage à deux
GPU et deux emplacements de pipeline, sélectionner le GPU 1 et tous les emplacements de
pipeline cible les rangs 2 et 3.

`RdmaRef<T>.from_local(value, actor)` transfère la propriété de la valeur au transport. Fournissez un `RdmaContext` de confiance avec un identifiant de domaine unique et implémentez `RdmaPayload` pour le type de la valeur. Le jeton de région désigne une génération de l’enregistrement. `fetch` et `write` vérifient le domaine et la validité de l’enregistrement avant le transfert. Une révocation reste possible après `is_valid()`. Le fournisseur doit donc revérifier le propriétaire et la génération au moment de la lecture ou de l’écriture. La bibliothèque standard ne fournit aucun pilote matériel RDMA.

---

## Couche 9 — Agents, RAG, garde-fous {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` prend un message système et fournit le schéma JSON renvoyé par
`T.json_schema()`. Implémentez `JsonSchemaType` et
`TryFrom<JsonValue, Error = AgentParseError>` sur le type de résultat. Les exemples passés à
`add_example` utilisent `core.encoding.json.JsonValue`. `parse_response` accepte un document
JSON complet ou une réponse JSON entre blocs délimités, rejette les clés d'objet dupliquées
et propage l'erreur de conversion du type de résultat. Une erreur de syntaxe porte son
décalage en octets dans la réponse.

`FunctionCall.parse_arguments<T>()` lit un document JSON complet depuis l'appel. Implémentez
`TryFrom<JsonValue, Error = AgentParseError>` sur `T` pour valider les arguments décodés. Le
texte en queue, les blocs Markdown délimités et les valeurs rejetées par la conversion
renvoient une erreur.

`PromptTemplate<Params>` utilise les valeurs textuelles fournies par `Params.to_map()`. Pour
un modèle tel que `é {name}, {name}`, le rendu avec le nom `Ada` produit `é Ada, Ada`. Le
rendu préserve les espaces réservés inconnus et les accolades à l'intérieur des valeurs de
remplacement. Utilisez `validate(&params)` pour vérifier que chaque espace réservé dispose
d'une valeur fournie.

`Agent.think(&mut self, observation: Text)` renvoie une réponse `Text`.
`Agent.act(&mut self, action: Text)` renvoie `Result<JsonValue, Error>`. Sa valeur de succès
utilise `core.encoding.json.JsonValue`. Les deux méthodes reçoivent une requête possédée,
qu'un agent à état peut sauvegarder après le retour d'un appel.

Enregistrez un `Tool` avec `LLMAgent.with_tool(tool)` ou `ReActAgent.with_tool(tool)` et
utilisez l'agent renvoyé. `Tool.execute` reçoit une `Map<Text, JsonValue>` partagée et
renvoie `Result<JsonValue, Error>`. Un outil qui additionne le nombre de caractères d'une
étiquette à un nombre reçoit le texte `é,к` et l'entier `7` depuis
`score(label="é,к", count=7)`, et peut renvoyer `JsonValue.JsonInt(10)`. La forme JSON
`{"name":"score","arguments":{"label":"x","count":3}}` passe les mêmes types d'arguments. Un
outil inconnu ou un argument nommé mal formé renvoie une erreur.

Un appel d'outil réussi ajoute son résultat JSON à la conversation. Une exécution ReAct
présente ce résultat au modèle comme sa prochaine observation, ou présente l'erreur
lorsqu'un outil échoue. Une réponse finale met fin à la boucle. L'épuisement de
`with_max_iterations(n)` renvoie une erreur. Remplacer un outil sous le même nom préserve
l'outil dans tout autre agent qui le possède encore. Des appels directs consécutifs à `act`
sur le même `LLMAgent` enregistré peuvent signaler un diagnostic de référence stockée lors
de la vérification des types.

Un `LLMAgent` inclut le prompt système et les tours précédents lorsqu'il génère une réponse.
`generate(&prompt)` lit l'historique de conversation. `think(observation)` enregistre
également le message utilisateur et la réponse de l'assistant comme un seul tour. Appeler
`reset()` efface les tours et préserve le prompt système.

`with_max_tokens(n)` limite chaque réponse à `n` jetons générés. Un budget nul ignore
l'appel au modèle. Avec un budget positif, le tokeniseur doit fournir un préfixe non vide.
Le modèle reçoit le préfixe complet à chaque étape et fournit des logits de forme
`[1, prefix length, vocabulary]`. La génération s'arrête avant d'ajouter EOS (identifiant de
jeton 2) à la réponse.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` accepte des implémentations
distinctes de `Guardrail`. Par exemple, un `LengthGuardrail.max_only(3).with_truncation()`
en entrée passe `"écl"` à l'agent pour l'observation `"éclair"`. La règle de sortie vérifie
la réponse de `think`. Une action bloquée renvoie une erreur avant que `act` n'atteigne
l'agent sous-jacent.

`GuardedAgent<A>` utilise `GuardrailChain` par défaut pour les deux types de politique. Une
chaîne qui possède des règles hétérogènes lève une erreur d'exécution
lorsqu'elle libère une règle effacée. Des appels mutables répétés sur un agent utilisant ces
chaînes peuvent également produire un diagnostic de référence stockée lors de la
vérification des types. Les types de règles concrets préservent leurs informations de
possession.

`LlmTokenizer.encode(&text)` renvoie une `List<U32>`, et `decode(tokens)` prend un `&[U32]`.
Pour alimenter un modèle en identifiants de jetons, construisez un tenseur CPU avec
`DynTensor.from_indices(values, shape)`. Les valeurs d'entrée sont un `&[USize]` en ordre
ligne par ligne et leur nombre doit être égal au produit des dimensions. `to_indices()`
renvoie les valeurs entières exactes en ordre ligne par ligne.

`SpeculativeDecoder.new(draft, target, k)` prend deux modèles causaux implémentant
`Module<DynTensor<USize>, DynTensor<Float>>`. Passez un tenseur CPU de jetons non vide de
forme `[1, length]` à `generate_step(&ids)`. Chaque modèle reçoit un préfixe complet et
renvoie des logits de forme `[1, prefix length, vocabulary]`. Le modèle brouillon propose
`k` jetons gloutons. Un seul appel au modèle cible vérifie les propositions par rapport aux
prédictions des positions d'entrée précédentes.

Le résultat est une paire contenant la `List<U32>` émise et sa longueur. Au premier
désaccord, la liste se termine par la correction du modèle cible. Si toutes les propositions
correspondent, la liste inclut un jeton cible supplémentaire. Un budget de zéro appelle le
modèle cible une fois et renvoie un jeton.

`ContinuousBatcher.new(model, max_batch_size)` accepte une taille de lot positive. Soumettez
les identifiants de jetons et un budget de génération avec `add_request` et conservez
l'identifiant de requête renvoyé. Chaque `step()` admet les requêtes en file d'attente dans
l'ordre d'arrivée, effectue un appel au modèle pour les requêtes actives qui ont besoin de
jetons et renvoie les paires `(id, tokens)` terminées. Une requête se termine à son budget
de jetons ou sur EOS (identifiant de jeton 2). Une requête à budget nul renvoie une liste
vide. Un budget positif exige un préfixe non vide.

Le modèle reçoit un tenseur CPU complété à droite (right-padded) de forme `[batch, time]` et
renvoie des logits de forme `[batch, time, vocabulary]`. L'ordonnanceur prélève chaque
prédiction au dernier jeton de cette requête. Un pas ne contenant que des requêtes à budget
nul ignore l'appel au modèle.

Dans l'interpréteur, `sample_top_p(logits, p)` traite les éléments d'un `DynTensor<Float>`
non vide comme une unique distribution. Il trie les probabilités des jetons de la plus
élevée à la plus faible, conserve le préfixe le plus court dont les probabilités totalisent
au moins `p` et échantillonne au sein de ce préfixe. Le `U32` renvoyé est l'indice dans
l'ordre logique ligne par ligne. À masse de probabilité nulle, l'échantillonneur sélectionne
le jeton le plus probable. Un tenseur vide ou un `p` hors de `[0, 1]` lève une erreur. Le
backend natif abaisse cette opération en argmax pour tout `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` construit une couche d'inférence à partir d'un
`Linear` et préserve son biais optionnel. Chaque ligne de sortie de la matrice de poids
obtient sa propre échelle et son propre point zéro. Les deux largeurs de code prises en
charge, 4 et 8 bits, utilisent un stockage en octets signés. Sur l'interpréteur, `forward`
accepte un vecteur d'entrée ou un lot de vecteurs dont la dernière dimension est la largeur
d'entrée.

`CallableTool<Params, Output>` analyse un document JSON et appelle la fonction fournie
lorsque `Params.try_from` accepte sa valeur. Implémentez `JsonSchemaType` et
`TryFrom<JsonValue, Error = AgentParseError>` sur le type de paramètre, et `Into<JsonValue>`
sur le type de sortie. Par exemple, un outil qui double un entier positif ou nul renvoie
`JsonValue.JsonInt(14)` pour le texte d'argument `7`. Un JSON mal formé et les valeurs
rejetées par le type de paramètre produisent une erreur.

`FunctionCallingAgent.with_tool(tool)` enregistre un `ExecutableTool`. Son schéma fournit le
nom, la description et le schéma de paramètres envoyés au modèle.
`generate_with_tools(messages)` accepte une réponse du modèle comportant un tableau
`tool_calls`. Chaque entrée fournit un identifiant, un nom et une valeur d'argument JSON.
Par exemple, cette réponse appelle deux outils arithmétiques dans l'ordre.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Lorsque `offset` ajoute trois et `scale` multiplie par trois, l'entrée suivante du modèle
contient `5` sous `first` et `12` sous `second`. Les erreurs d'outil portent également leur
identifiant d'appel. Le modèle peut ensuite renvoyer son texte final. Un lot qui dépasse le
budget restant n'exécute aucun appel. Un argument manquant ou un lot vide renvoie une
erreur. `ToolChoice.Required` exige un appel initial, `Specific(name)` vérifie tout le lot
par rapport à ce nom et `None` ignore la distribution aux outils.

`FunctionCallResult.success(id, value).to_message_content()` renvoie
`MessageContent.FunctionResultContent`. Son champ public `name` contient l'identifiant
d'appel et son champ public `content` contient le texte JSON du résultat.

`MemoryStore.new(model, dimension)` prend un modèle d'enchâssement qui renvoie un vecteur
fini et non nul de la dimension spécifiée pour chaque texte. `add(content, metadata)` stocke
une entrée. `add_batch(contents, metadata_list)` associe chaque texte à la table de
métadonnées située à la même position et exige des listes de même longueur.

`retrieve(&query, k)` renvoie jusqu'à `k` paires de texte et de similarité cosinus,
ordonnées par score avec les entrées les plus anciennes en premier en cas d'égalité. Un
magasin vide ou une limite nulle renvoie une liste vide sans invoquer le modèle.
`remove(predicate)` supprime chaque entrée dont les métadonnées satisfont le prédicat.

### `math.guardrails` {#math-guardrails}

Utilisez `ClassificationResult.new()` pour créer un résultat vide. Appelez
`set_score(label, score)` pour enregistrer ou remplacer un indice de confiance compris entre
0 et 1 inclus. `get(&label)` renvoie `Maybe<Float>`. Une étiquette manquante renvoie
`Maybe.None`. Un score de zéro renvoie `Maybe.Some(0.0)`.
`exceeds_threshold(&label, threshold)` accepte l'égalité et renvoie `false` pour une
étiquette manquante.

| API | Rôle |
|---|---|
| `ContentClassifier.new(model)` | Enveloppe un modèle avec les seuils de catégories par défaut. |
| `Guardrail` | Protocole de vérification des textes en entrée et en sortie. |
| `PIIFilter.with_patterns(patterns, replacement)` | Utilise les motifs d'occultation et le texte de remplacement fournis par l'appelant. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Vérifie les scores thématiques par rapport aux listes configurées. |
| `GuardrailChain.new(mode)` | Assemble des contrôles d'entrée et de sortie sous un `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Attache des contrôles distincts à l'entrée et à la sortie de l'agent. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight vaut 0.5 par défaut
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` accepte une tranche empruntée de documents. Un appelant peut construire
une `List<Document>` locale et passer sa tranche à un magasin générique. Un magasin qui
conserve des documents au-delà de l'appel doit posséder les données qu'il retient.
L'implémentation HNSW clone les documents qui possèdent des enchâssements.

`TextChunker.chunk` mesure la taille et le chevauchement en valeurs scalaires Unicode. Le
séparateur compte dans la taille cible. Avec une cible de quatre, un chevauchement de un et
`|` comme séparateur, `A𝄞|λ|界` produit `A𝄞|λ` et `λ|界`. Les paragraphes restent intacts, de
sorte qu'un fragment peut dépasser la cible.

`TextChunker.chunk_with_metadata(&text, &metadata)` renvoie une liste de documents. Chaque
document possède une table de métadonnées contenant les entrées fournies, le `chunk_index`
indexé à partir de zéro et le décompte `total_chunks`. Un texte `source` fournit le préfixe
d'identifiant de document. Par exemple, une source `manual` donne `manual_0` et `manual_1`.
Une source manquante ou d'un autre type donne le préfixe `doc`. La table d'entrée conserve
son contenu d'origine.

`Document.clone()` donne à la copie sa propre table de métadonnées. Vous pouvez remplacer ou
ajouter une entrée de métadonnées sur la copie tandis que le document d'origine conserve ses
entrées.

`HNSWIndex.search(&query, k)` classe les voisins par distance euclidienne et renvoie jusqu'à
`k` paires d'identifiant de document et de score de similarité. Le score vaut
`1 / (1 + distance)`, de sorte que les voisins les plus proches apparaissent en premier. Une
recherche avec `k = 0` renvoie une liste vide.

---

## Mathématiques pures {#pure-mathematics}

Interfaces, modèles exécutables et hypothèses mathématiques explicites utilisés par le
système de vérification et `theory_interop`. La prise en charge varie selon la branche : un
protocole déclaré, une vérification booléenne de loi et une preuve vérifiée par le noyau
offrent des garanties différentes.

- **`algebra`** — groupes, anneaux, corps, treillis, modules.
- **`graph`** — structures de graphes catégoriques, simpliciales et spectrales.
  `graph.dijkstra` calcule les poids minimaux depuis un sommet dans un graphe orienté à
  poids d'arêtes positifs ou nuls. La `Map` renvoyée attribue zéro au sommet de départ, même
  s'il est absent du graphe, et omet les autres sommets inatteignables. Les arêtes
  parallèles et les arêtes de poids nul participent au même calcul de chemin. L'interpréteur
  exécute l'algorithme sur `AdjacencyList`. Sur macOS, la compilation native s'arrête
  lors de la résolution de l'itérateur d'intervalle entier dans le balayage de
  distance minimale.
- **`category`** — catégories, foncteurs, transformations naturelles, adjonctions, monades,
  limites, colimites.
- **`topology`** — topologie générale, variétés, homologie.
- **`analysis`** (et `analysis_axioms`) — analyse réelle, analyse fonctionnelle, théorie de la mesure.
- **`logic`** — propositions-comme-types, termes de preuve, décidabilité.
- **`hott`** — HoTT cubique : `I`, `HottPath`, `refl`, `transport`, `hcomp`, `Equiv`,
  `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`, `Quotient`, ainsi que les
  porteurs concrets `PathInt` (`refl_int`, `path_trans`, `path_inv`, `path_is_refl`). Un
  fournisseur de quotient `Q` utilise une relation `R` implémentant `QuotientRelation<A>`.
  Pour une paire ordonnée `(a, b)`, `R.at(a, b)` donne le type de son témoin. Étant donné un
  témoin de ce type, `Q.relate(a, b, witness)` renvoie un chemin de `Q.class(a)` à `Q.class(b)`.
- **`hott_theorems`** — théorèmes prouvés de HoTT sur le transport, le groupoïde de chemins,
  `ap` et `PathInt` concret (voir ci-dessous).
- **`cubical`** — opérations sur l'intervalle, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`, `InfSheaf`,
  `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — opérades, opérades `E_n`, ∞-opérades.
- **`number_theory`** (et `number_theory_axioms`) — entiers naturels de Peano,
  nombres premiers, divisibilité, arithmétique modulaire.
- **`coding`** — code binaire de Hamming `[7, 4, 3]` et plan de Fano `PG(2, 2)`
  (voir ci-dessous).

### Théorèmes de théorie des types homotopiques (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` prouve les propriétés de transport, de groupoïde de
chemins, de fonctorialité et de chemins d'entiers au-dessus des primitives de
`core.math.hott` sans aucune déclaration `axiom` :

| Groupe | Tactique de décharge | Théorèmes prouvés |
| --- | --- | --- |
| Lemmes de transport (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Structure de groupoïde des types (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Fonctorialité de `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Lois concrètes de `PathInt` et d'égalité | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Codage algébrique (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implémente le code de Hamming binaire parfait `[7, 4, 3]` sur
`F_2` par pure arithmétique bit à bit, ainsi que sa strate de poids 3 — le plan
de Fano à sept droites `PG(2, 2)`. Les mots sont des masques de bits `Int` où la
coordonnée `j ∈ 1..=7` correspond au bit `j - 1` et où la colonne `j` de la
matrice de contrôle de parité `H` vaut `binary(j)`, de sorte que le syndrome
d'une erreur sur un seul bit à la coordonnée `j` est égal à `j`.

| Élément | Signature / Valeur | Sémantique |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Masques des lignes de contrôle de parité du code de Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Population count SWAR sans boucle (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Poids modulo 2 (`0` ou `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` sur les mots de code, ou coordonnée `1..=7` de l'unique erreur sur un bit la plus proche |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` ssi `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Corrige toute erreur sur un bit (identité sur les mots de code) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Encodeur systématique plaçant `d0..d3` aux coordonnées `3, 5, 6, 7` et les bits de parité en `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Extrait le quartet de données de 4 bits (`0..15`) d'un mot de code |
| `hamming_codewords` | `fn() -> List<Int>` | Tous les 16 mots de code par ordre croissant |
| `fano_lines` | `fn() -> List<Int>` | Sept droites de Fano de `PG(2, 2)` sous forme de masques de mots de code de poids 3 sur 7 bits |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Sept droites de Fano sous forme de sous-ensembles de 3 points `{p, (p + 1) % 7, (p + 3) % 7}` de `{0..6}` |

Théorèmes prouvés (`proof by auto`) dans `core.math.coding` :
`hamming7_perfect_tiling` (les boules de rayon 1 autour des 16 mots de code
pavent de façon unique les 128 mots de 7 bits) et `hamming7_weight_census`
(distribution exacte des poids `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // corrompre la coordonnée 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Modèles catégoriques et témoins de lois {#categorical-models-and-law-evidence}

Un `InfinityCategory` déclare son type d'objets `Object`, son type de flèches `Arrow` et les
opérations pures d'extrémités `source` et `target`. Pour `p: &F` avec `F: InfPresheaf<C>`,
`p.sections(c)` est le type des sections de ce préfaisceau en l'objet `c`. La restriction le
long de `f: C.Arrow` prend une section de type `p.sections(C.target(f))` et en renvoie une
de type `p.sections(C.source(f))`. Une section provenant d'un autre préfaisceau ou d'une
autre extrémité nécessite un témoin que les deux types concordent.

Un site associe une catégorie à une topologie sur cette catégorie. Étant donné `category: C`
et `topology: J`, où `J: GrothendieckTopology<C>`, `Site.new(category, topology)` construit
un `Site<C, J>`. Ses méthodes `category()` et `topology()` empruntent les valeurs fournies.
Par exemple, sur une catégorie à un objet et sa flèche identité, la topologie la plus
grossière exige que le crible contienne l'identité. La topologie dans laquelle tout crible
recouvre accepte également le crible vide.

Le modèle terminal `point_simplicial_set()` implémente `InfinityTopos` avec un objet et une
flèche, tous deux de type `()`. Sa présentation par préfaisceau utilise la catégorie vide.
En chaque degré, l'unique famille vide de composantes correspond au simplexe constant au
sommet zéro. Prendre une face ou une dégénérescence rejette un simplexe à un sommet
différent. Sur ce modèle, `is_presentable()` renvoie `true`, et `is_cocartesian_closed()`
vérifie les deux composées d'évaluation et de transposition sur la flèche unique. Les deux
méthodes renvoient `Bool`.
[Modèle ponctuel terminal](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Un modèle `SheafInfinityTopos<C>` déclare sa `Topology`, un type de faisceautisation pour
chaque préfaisceau et un type de faisceau représentable pour son plongement de Yoneda. Pour
un `site: Site<C, X.Topology>`, `construct_sheaf_topos<C, X>(site)` appelle
`X.from_site(site)` et renvoie le modèle `X` choisi par l'appelant.
[Déclarations de faisceaux et sites](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Pour des morphismes géométriques `f: X → Y` et `g: Y → Z`, `compose_geometric(f, g)` renvoie
un morphisme de `X` vers `Z`. Appeler `apply_direct_image(&simplex)` applique les actions
directes de `f` puis de `g`. Appeler `apply_inverse_image(&simplex)` applique les actions
inverses de `g` puis de `f`. Les deux catégories intermédiaires doivent concorder.
`id_geometric<X>()` fournit les actions identités qui préservent le simplexe d'entrée. La
bibliothèque stocke les déclarations d'adjonction et d'exactitude à gauche sous forme de
booléens. L'évaluation d'une application simpliciale vérifie son action sur cette entrée.
[Déclarations de morphismes géométriques](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
expose `Category<Obj, Mor>` avec des porteurs explicites d'objets et de morphismes. `Mor`
est un type plat : `source` et `target` sont des opérations, et non des indices qui
restreignent quels objets un morphisme relie. `compose(f, g)` signifie **g après f**. Sa
signature n'impose pas `target(f) == source(g)` ; un modèle général doit traiter cette
condition de domaine explicitement.

Les méthodes `left_identity`, `right_identity` et `associativity` renvoient `Bool`. Ce sont
des requêtes diagnostiques. La conformité au protocole et un retour à `true` n'établissent
pas les lois catégoriques universelles et ne fournissent pas de valeurs de preuve du noyau.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
fournit `TerminalCategory`, qui implémente `Category<(), ()>`. Elle possède un objet et une
flèche, de sorte que toute paire de flèches est composable. Ses opérations d'identité, de
composition, de source et de cible sont exécutables ; les requêtes de lois comparent les
expressions construites à partir de ces opérations. La vérification des sources, un
consommateur générique de catégories ainsi que la sérialisation/exécution VBC exercent ce
modèle concret. Il ne s'agit pas d'une implémentation de Set, Cat ou Top, et le module ne
fournit aucun témoin universel d'accessibilité ou de construction de Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
conserve les porteurs dans `AccessibleCategory<Obj, Mor, kappa>` et
`LambdaPresentable<Obj, Mor, C, lambda>`, où `C` doit implémenter `Category<Obj, Mor>`.
L'opération `underlying_object` d'un objet présentable renvoie `Obj`. Ces interfaces
énoncent des exigences de modèle ; leurs requêtes booléennes ne sont pas des preuves de
régularité, de présentabilité ou d'accessibilité. Les déclarations écrites comme `axiom`
restent des hypothèses explicites.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
stocke des présentations finies. Construire `FiniteCategory` ou ajouter une entrée de table
ne certifie pas ses lois. Ses API de consultation d'identité et de composition renvoient un
`Text` vide pour les entrées manquantes, de sorte que les appelants ne doivent pas
interpréter une entrée manquante comme une identité ou une composée établie.

Le
[vérificateur natif de catégories finies](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
distinct valide un instantané de présentation finie. Il exige une identité pour chaque objet
et une composée pour chaque paire composable, vérifie les extrémités et contrôle les
équations d'identité et d'associativité. Il revérifie également les entrées de table
stockées, y compris celles affectées par le remplacement d'un morphisme. Ce vérificateur
n'est pas invoqué automatiquement par l'API de présentation Verum, et le succès pour un
modèle fini énuméré ne prouve pas une assertion portant sur une catégorie infinie.

### Fondations des ∞-topos {#topos-foundations}

Le module racine `core.math` réexporte `OrthomodularLattice` depuis `core.math.algebra`,
`MeasurableSpace` depuis `core.math.analysis` et `SymmetricMonoidalCategory` depuis
`core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, mesure, commutateur.
- **`giry`** — `ProbabilityMeasure`, monade de Giry, `LlmOracle`. Utilisez
  `FunctorProposal.new(name, log_prob)` pour fournir des scores dans l'ordre du vocabulaire.
  La méthode `softmax_probs(&proposals)` de l'oracle renvoie une probabilité par proposition
  dans le même ordre. À la température 2, des scores de `2 * ln(3)`, zéro et l'infini
  négatif donnent des probabilités de 0.75, 0.25 et zéro. L'infini négatif masque une
  proposition. Une liste vide produit une liste vide. Une liste non vide doit contenir un
  score fini. La méthode rejette NaN et l'infini positif, et l'oracle exige une température
  finie et positive.
- **`epistemic`** — graphes finis d'assertions et couverture de statut.
  `Theory.is_covered_by(&witnesses)` accepte une liste de tables associant des identifiants
  d'assertions à `EpistemicStatus`. Chaque assertion cible doit figurer dans au moins une
  table à un statut au moins égal au sien. Différentes tables peuvent attester différentes
  assertions. Une cible vide est couverte par la famille vide. Une assertion cible rétractée
  nécessite toujours un témoin sous son propre identifiant.
  [Déclarations de théorie et de statut](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — structure cohésive : Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — convolution de Day finie, unité de Yoneda et `CognitiveExtension`.
- **`sdg`** — géométrie différentielle synthétique : `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), ainsi que les enveloppes
  modales `ImModality` / `RhModality`.

#### Espérances et entropie relative {#expectations-and-relative-entropy}

Un `MeasuredSpace` fournit `integrate_reference`, qui intègre une observable scalaire par
rapport à sa mesure de référence. Utilisez `Shared.new(space)` une seule fois et passez des
clones de ce descripteur aux densités sur la même mesure de référence.
`ProbabilityMeasure.new(density, reference)` exige une densité de type
`fn(Float) -> NonNegative`, où `NonNegative` provient de `core.math.constants`. Le
constructeur vérifie que la masse intégrée diffère de un d'au plus `1e-12`.
`measure.expect(&observable)` pondère l'observable par la densité. Les points de densité
nulle contribuent zéro, même lorsque l'observable y est infinie.

Par exemple, attribuez aux points 0 et 1 les poids de référence 2 et 1. Les densités
`p = (1/8, 3/4)` et `q = (1/4, 1/2)` donnent alors les probabilités `(1/4, 3/4)` et
`(1/2, 1/2)`. La moyenne de `p` est 0.75. Avec des logarithmes naturels,
`kl_divergence(&p, &q)` vaut environ 0.130812 et l'inverse vaut environ 0.143841. Un
ensemble de masse `p` positive où `q` s'annule donne l'infini positif.
`RadonNikodym.new(q, p)` donne la densité de `p` par rapport à `q`, ici 0.5 au point 0 et
1.5 au point 1. Le constructeur rejette une masse `p` positive sur un ensemble
`q`-négligeable. Sa dérivée prend la valeur zéro sur les points négligeables communs.

Une mesure de Dirac évalue l'observable en son point. Construisez-en une avec
`giry_unit(reference, point)`, ou utilisez `measure.into_giry()` pour une densité.
`giry_map(mu, f, target)` calcule les espérances en composant l'observable avec `f`.
`giry_bind(mu, kernel)` intègre l'espérance conditionnelle du noyau par rapport à `mu`.
Construisez le noyau avec `MarkovKernel.new(source, target, conditional)`, en utilisant la
même source partagée que `mu`. Pour composer deux noyaux, partagez la première cible avec la
seconde source.

`core.math.quantum_logic.axiom_antitone(a, b)` et `axiom_orthomodular_law(a, b)` acceptent
un `OrthomodularLattice` muni de `PartialEq`. Les deux dérivent l'ordre à partir de
`a.meet(b).eq(a)`. Lorsque `a ≤ b`, la première vérifie `b⊥ ≤ a⊥` et la seconde vérifie
`a ∨ (a⊥ ∧ b) = b`. Les deux implications sont vraies lorsque `a ≤ b` est faux. `Bool2` et
`Pow2` dans `core.math.examples` fournissent cette égalité.

Dans `core.math.day_convolution`, `Presheaf<C>` porte le descripteur d'ensemble de sections,
la restriction et les fonctions de fonctorialité pour une catégorie de base
`C: Category<Int, Int>`. Appelez `day_conv(base, f, g)` pour apparier deux préfaisceaux sur
cette catégorie. Les cinq arguments de `convolve` sont la convolution empruntée, un témoin
emprunté implémentant `SmcFull<C>`, l'objet cible et deux fonctions qui énumèrent les
sections de `f` et `g` en un objet. Pour chaque flèche de `a ⊗ b` vers la cible, le résultat
contient un `FactorizationTriple` par paire de sections. Ses champs publics sont `obj_a`,
`obj_b`, `mor`, `fa` et `gb`. Cette liste est la présentation libre de la cofin. Le calcul
de la cofin elle-même exige le passage au quotient par réindexation le long des morphismes.
[Déclarations de convolution de Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` prend un modèle implémentant `CohesiveStructure<H>` et rassemble
son topos de base, quatre foncteurs, trois modalités composées et trois témoins d'adjonction
dans un enregistrement `CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` prend un
modèle `DifferentiallyCohesive<H>` et inclut ses trois modalités infinitésimales et deux
adjonctions supplémentaires dans `DifferentiallyCohesiveData<H>`. Les deux exigent
`H: InfinityTopos`. Le modèle fournit des fonctions synchrones sur des descripteurs d'objets
entiers.

`composed_apply<H>(&modality, &handle)` applique la fonction intérieure une fois et passe
son résultat à la fonction extérieure. La modalité conserve son topos ambiant déclaré `H`.
Lorsque la fonction intérieure ajoute quatre et que la fonction extérieure triple le
résultat, la modalité de forme composée associe le descripteur `5` à `27`.
[Déclarations cohésives](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Construire des objets transformés et prouver les lois de cohésion pour une charge utile
exige un modèle ambiant concret et des applications de comparaison vérifiées. Les enveloppes
modales dans `sdg` exposent leurs valeurs sous-jacentes.
[Déclarations SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Recouvrements de Čech finis {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)` renvoie
`Result<CechNerve, CechNerveError>`. Au niveau `k`, une composante consiste en `k + 1`
positions ordonnées dans le recouvrement. L'index représente les niveaux 0 à 5 et accepte au
plus `MAX_CECH_COMPONENTS` (1 000 000) composantes sur l'ensemble des niveaux demandés. Il
vérifie le décompte avant d'allouer sa copie du recouvrement. Il calcule les n-uplets
individuels à la demande.

`component_count(level)` donne le nombre de n-uplets. `component(level, ordinal)` renvoie
les descripteurs de leurs membres dans l'ordre lexicographique des positions.
`face(level, ordinal, position)` supprime une position, et
`degeneracy(level, ordinal, position)` la répète. Ces opérations renvoient `Maybe`. Des
descripteurs égaux à des positions différentes conservent des ordinaux distincts. Pour un
recouvrement `[1001, -12]`, l'ordinal 2 au niveau 1 désigne `[-12, 1001]`. Ses faces ont les
ordinaux 0 et 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` vérifie une section
entière globale proposée d'un préfaisceau fini à valeurs dans les ensembles. Fournissez une
implémentation de `CechRestrictions` dont `to_member` restreint le candidat à un membre du
recouvrement. Ses méthodes `from_first` et `from_second` restreignent les deux sections
locales au même chevauchement ordonné. Un recouvrement non vide exige le niveau 1. La
vérification compare exactement toutes les sections locales et chaque chevauchement ordonné.
Un échec identifie la donnée manquante ou le premier désaccord. Un succès vérifie ce
candidat. L'existence d'une section pour toute famille compatible, l'unicité et la descente
supérieure exigent des témoins mathématiques supplémentaires.

Les appelants fournissent d'abord les applications de restriction et traitent le
`Result` renvoyé par `compute_cech_nerve` avant de vérifier le candidat.
[Déclarations de Čech fini](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Divers {#miscellaneous}

- **`complex`** — nombres complexes (`Complex<T>`).
- **`category_finite`** — présentations de catégories finies : objets, morphismes, tables
  d'identité et de composition.
- **`bitvec`** — vecteurs de bits à largeur fixe pour le matériel vérifié et la cryptographie.
- **`observational`** — théorie des types observationnelle (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — implémentations de référence détaillées couvrant les couches d'algèbre, de
  catégories, simpliciale et de topologie.
- **`internal`** — `core.math.bytecode.FunctionBody` génère du code VBC sans branchement pour l’arithmétique scalaire, le comptage de bits et la lecture des métadonnées de tenseurs. `core.math.mlir.MLIRBuilder` génère du MLIR pour les opérations scalaires. `emit` déduit le type du résultat et `emit_typed` vérifie le type demandé. Avant d’ajouter une instruction, chaque constructeur vérifie le type des opérandes et s’assure qu’ils lui appartiennent. `finish` renvoie les octets ou le texte du module sans exécuter le code généré.

  Dans `core.math.internal`, `ffi_symbol` recherche la paire exacte de noms de bibliothèque et de symbole parmi les entrées `FFIExport` fournies. La fonction renvoie une erreur si elle ne trouve aucune correspondance ou en trouve plusieurs. `ffi_call_raw` vérifie le nombre d’arguments avant d’appeler l’adaptateur enregistré. Celui-ci accepte de zéro à trois arguments `USize` et renvoie une valeur `USize`. La recherche ne charge aucune bibliothèque et n’interprète aucun entier comme une adresse de fonction.

  `copy_bytes` et `fill_bytes` vérifient toute la plage avant la première écriture. Si les plages se chevauchent dans une même tranche mutable d’octets, utilisez `copy_bytes_within`. `compare_bytes` compare les octets comme des entiers non signés, y compris les octets nuls. En cas de plage invalide, ces fonctions renvoient `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` renvoie un `IntegerValue`. Les entiers signés représentables sur 48 bits tiennent directement dans un mot VBC. Pour les autres valeurs, `IntegerValue` possède un `I64`. `to_int()` restitue le nombre d’origine. Un indice dans une table de la machine virtuelle ne peut pas servir de mot VBC contenant directement l’entier.

- **`simple` / `advanced`** — API de commodité / API fine.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` emprunte une plage
  d'une `List<Byte>` existante. Elle renvoie `Maybe.Some(workspace)` lorsque la plage tient
  dans la liste initialisée et que ses octets occupent des adresses consécutives. Une plage
  vide est valide. Les positions hors limites et les portées non vides d'emplacements
  d'octets de taille mot renvoient `Maybe.None`. L'espace de travail utilise le stockage
  adressable sur l'hôte fourni.

  `workspace.alloc(size, alignment)` renvoie une tranche mutable d'exactement `size` octets.
  L'alignement est une puissance de deux positive mesurée à l'adresse de stockage réelle, y
  compris la position de départ d'une sous-tranche. Un espace insuffisant et un alignement
  invalide renvoient `Maybe.None` et préservent le curseur. Une requête de zéro octet peut
  consommer du remplissage d'alignement. Un stockage vide sans adresse d'octet prend en
  charge l'alignement un. `capacity()` rapporte la longueur d'origine, `used()` inclut le
  remplissage et `remaining()` rapporte l'espace encore disponible. Après la dernière
  utilisation d'une tranche renvoyée, `reset()` rend tout le tampon de nouveau disponible et
  préserve son contenu.

  Pour effectuer des réservations successives, passez l'espace de travail à une fonction
  prenant `&mut Workspace`. Un second `alloc` direct sur un espace de travail local extrait
  de `Maybe.Some` peut signaler `E312` même après la dernière utilisation de la première
  tranche.
- **`tactics`** — bibliothèque de tactiques pour l'automatisation des preuves.

---

## Paquets fondationnels et de cadres formels {#foundational-and-framework-packages}

En parallèle des couches de calcul scientifique et de mathématiques pures,
`core.math` héberge quatre sous-répertoires ainsi qu'un ensemble de modules MSFS
et Diakrisis de premier niveau prenant en charge la méta-classification formelle,
l'audit des frontières de preuve et l'interopérabilité entre cadres formels.

:::info{title="Distinguer les théorèmes prouvés des axiomes @framework"}
Les modules de cette branche combinent deux types distincts de déclarations :

- **Les déclarations `theorem` prouvées** sont déchargées par la pile de
  vérification de Verum (`proof by auto`, `proof by cubical`, etc.) et
  n'introduisent aucune hypothèse externe supplémentaire au-delà des symboles
  qu'elles citent.
- **Les déclarations `axiom` `@framework(<corpus>, "<citation>")`** sont des
  postulats explicites de frontière de confiance citant des résultats issus de la
  littérature mathématique externe. Chaque dépendance transitive envers un
  axiome `@framework` est consignée dans les certificats de preuve et énumérée
  par `verum audit --framework-axioms`.
:::

### Sous-répertoires sous `core/math/` {#subdirectories-under-core-math}

| Sous-répertoire | Anneau | Contenu | Théorèmes prouvés vs axiomes `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Anneau 5 (`frameworks.msfs.key_symbols` en Anneau 2) | Paquets de citations externes : `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (méta-classificateur), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts` ; sous-répertoires imbriqués `owl2_fs/` (sémantique directe OWL 2 du W3C à travers `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`) ; et catalogue d'exécution `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Presque exclusivement des axiomes `@framework` associés à des assistants de registre purs à l'exécution (`registry.vr`). |
| `foundations/` | Anneau 5 | `self_recognition` — miroir paramétré par témoins des règles du noyau Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Axiomes `@framework(diakrisis, ...)` uniquement (aucune déclaration `theorem` prouvée). |
| `rich_s/` | Anneau 2 | Porteurs raisonnables de métathéorie riche `(R1)`–`(R5)` (`conditions` : `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), membres canoniques (`examples` : ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic) et contre-témoins d'indépendance (`non_examples`). | Axiomes `@framework(msfs, ...)` uniquement. |
| `s_definable/` | Anneau 2 | Classe `S_S` des structures S-définissables (`class_s_s` : `SSMembership`, `RefinedSSMembership`), axiomes et porteur du Lemme 3.4 (`axioms`, `lemma_3_4` : `FormallySDefinable`) et `theorems`. | Mixte : `class_s_s` et `axioms` déclarent des axiomes `@framework(msfs, ...)` ; `lemma_3_4.vr` réexporte ces axiomes et prouve `msfs_lemma_3_4_outputs_in_s_s_global` ; `theorems.vr` prouve `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` et `msfs_refined_ss_depth_nonneg`. |

### Modules Diakrisis et MSFS de premier niveau {#top-level-diakrisis-and-msfs-modules}

| Module | Anneau | Types clés et porteurs exécutables | Frontière `theorem` prouvé vs `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Anneau 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, témoins constructifs (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Axiomes `@framework(msfs, ...)` uniquement (Proposition 2.2 / 2.3 et réfutation `L_Abs = ∅`) |
| `core.math.stack_model` | Anneau 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Axiomes `@framework(diakrisis, ...)` uniquement (ascension d'univers `κ_1 → κ_2`, réflexion de Drake, non-représentabilité, borne serrée à 2 inaccessibles) |
| `core.math.meta_cls` et `core.math.meta_cls_theorems` | Anneau 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Scindé : `meta_cls.vr` déclare les axiomes d'étape `@framework(msfs, ...)` ; `meta_cls_theorems.vr` prouve `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` et `msfs_theorem_9_6_meta_classification_stabilization_full` comme `theorem`s sur ces témoins |
| `core.math.syn_mod_axioms` et `core.math.syn_mod` | Anneau 2 | Porteurs catégoriques `Syn(F)` / `Mod(F)` et pont d'accessibilité | Scindé : `syn_mod_axioms.vr` déclare des axiomes `@framework(msfs, ...)` ; `syn_mod.vr` prouve `msfs_definition_3_3_o2_via_accessibility` et `syn_mod_lemma_3_4_steps_2_3` comme `theorem`s |
| `core.math.absolute_layer` | Anneau 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Axiomes `@framework(msfs, ...)` uniquement (Définition 4.4 et ponts d'étape AFN-T) |
| `core.math.dual_absolute_layer` et `core.math.dual_absolute_layer_theorems` | Anneau 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` et protocoles d'étape de témoin | Scindé : `dual_absolute_layer.vr` déclare des axiomes `@framework(msfs, ...)` ; `dual_absolute_layer_theorems.vr` prouve `msfs_theorem_10_4_ac_oc_morita_duality_full` comme `theorem` |
| `core.math.diakrisis_primitive` | Anneau 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` prouvé (`diakrisis_refined_t_alpha_rank_nonneg`) ; zéro déclaration `axiom` |
| `core.math.open_question` | Anneau 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` prouvé (`open_question_status_dichotomy`) ; zéro déclaration `axiom` |

---

## Voir aussi {#see-also}

- **[simd](/fr/docs/stdlib/simd)** — vecteurs SIMD utilisés sous le capot par `math.tensor`.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — primitives brutes CPU/GPU.
- **[theory_interop](/fr/docs/stdlib/theory-interop)** — registre de théories, traduction, audit de cohérence et coordonnées MSFS consommant `math.infinity_topos`, `math.kan_extension` et `math.giry`.
- **[action](/fr/docs/stdlib/action)** — actes côté DC et catalogue de monades de Kleisli associés à `core.math`.
- **[architecture](/fr/docs/stdlib/architecture)** — fondation `@arch_module` et annotations de strates MSFS.
- **[proof](/fr/docs/stdlib/proof)** — certificats de preuve vérifiant les obligations des modules mathématiques.
- **[Vérification → cubique et HoTT](/fr/docs/verification/cubical-hott)** — types de chemins cubiques modélisés par `math.hott` et `math.hott_theorems`.
- **[Vérification → axiomes de cadres](/fr/docs/verification/framework-axioms)** — audit des postulats `@framework` dans `core.math.frameworks`.
