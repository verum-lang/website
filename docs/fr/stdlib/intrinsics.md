---
sidebar_position: 5
title: intrinsics
description: "Plus de 700 intrinsèques du compilateur — arithmétique, opérations bit à bit, flottants, mémoire, atomiques, tenseurs, GPU, environnement d'exécution, bas niveau."
status: partial
locale: "fr"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "8e42afac8db60021"
slug: "/fr/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrinsèques du compilateur {#core-intrinsics-compiler-intrinsics}

La passerelle fournie par le compilateur entre le code Verum et les opérations
du processeur ou de l'environnement d'exécution. Les modules de plus haut niveau
de la bibliothèque standard encapsulent ces primitives derrière des API sûres ;
cette page recense la surface brute destinée aux auteurs de l'environnement
d'exécution, aux développeurs de pilotes et aux spécialistes de la micro-optimisation.

**~700 intrinsèques publics** répartis dans 26 fichiers, regroupés par catégorie.

| Catégorie | Fichier | Nombre approximatif |
|---|---|---|
| [Arithmétique](#arithmetic) | `arithmetic.vr` | 100+ |
| [Opérations bit à bit](#bitwise) | `bitwise.vr` | 40+ |
| [Flottants](#float) | `float.vr` | 100+ |
| [Atomiques](#atomic) | `atomic.vr` | 80+ |
| [Mémoire](#memory) | `memory.vr` | 50+ |
| [Informations de type](#type-info) | `type_info.vr` | 10 |
| [Conversion](#conversion) | `conversion.vr` | 40+ |
| [Contrôle](#control) | `control.vr` | 20 |
| [Plateforme](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [Tenseurs](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [Environnement d'exécution](#runtime) | `runtime/*.vr` | 80+ |
| [Bas niveau](#low-level) | `lowlevel/*.vr` | 90+ |

Annotations que vous rencontrerez :
- `@vbc_direct_lowering` — VBC (Verum Bytecode) dispose d'un opcode dédié.
- `@llvm_only` — disponible uniquement lors de l'abaissement vers LLVM (absent de
  l'interpréteur VBC).
- `@requires_runtime` — nécessite une fonctionnalité spécifique de l'environnement
  d'exécution (threads, etc.).
- `@inline(always)` — le compilateur procède toujours à l'inlining.
- `@target_feature("…")` — requiert une fonctionnalité matérielle spécifique du processeur.

---

## Clés d'intrinsèques non implémentées {#unimplemented-intrinsic-keys}

Une fonction déclarée avec une clé `@intrinsic` non enregistrée déclenche un piège
(trap) lors de son appel. Par exemple, la dérivation d'une clé publique Ed25519
requiert `verum.ed25519.keygen`. Le diagnostic nomme la clé manquante. La
multiplication scalaire X25519 dispose d'une opération VBC enregistrée.

Les familles suivantes comportent encore des opérations sans implémentation
enregistrée. Les décomptes renvoient aux clés distinctes dans l'arbre des sources.
La sélection de la cible peut exclure une déclaration d'une compilation donnée.

| Famille | Clés | Code affecté |
|---|---|---|
| `verum.crypto.*` | 54 | Backends accélérés de condensats et de chiffrement |
| `verum.libm_deterministic.*` | 34 | Opérations flottantes reproductibles |
| `verum.quic.*` | 17 | Transport QUIC |
| `verum.tls.*` | 17 | Couche d'enregistrements TLS |
| `verum.k8s.*` | 12 | Client Kubernetes |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | Chargement de programmes eBPF |
| `verum.spiffe.*` | 11 | Identité SPIFFE |
| `verum.h3.*` | 10 | Client et serveur HTTP/3 |
| `verum.pq.*` | 9 | Signatures post-quantiques et encapsulation de clés |
| `verum.vault.*` | 9 | Secrets Vault |

Le [rapport du précompilateur](/fr/docs/tooling/cli) identifie les modules et
opérations affectés dans une compilation donnée. Une API déclarée peut tout de
même échouer à l'appel.

## État de conformité par sous-module {#conformance-status-by-submodule}

Les statuts suivent la [convention de statut](./status-convention.md) ; les constats
détaillés par module se trouvent dans `core-tests/intrinsics/<module>/audit.md`.
« Deux niveaux » signifie que la suite passe sous `verum test --interp` ET `--aot`.

| Sous-module | Statut | État |
|---|---|---|
| `arithmetic` | ⚠️ partiel | Pour l'addition, la soustraction et la multiplication entières, les fonctions génériques vérifiées et saturantes utilisent l'intervalle déclaré des opérandes. Les autres familles d'opérations nécessitent une validation distincte. |
| `bitwise` | ✅ complet | Deux niveaux au vert (127/127). |
| `float` | ⚠️ partiel | Interp 85 actifs ; 7 blocages (`roundeven/rint/nearbyint`, `minimum/maximum`, `is_subnormal`/classification de signe nécessitent des opcodes) ; groupe libm AOT ouvert (`fneg`/`fms`, `hypot`/`cbrt`/`expm1`/`log1p`/`powi`). |
| `memory` | ⚠️ partiel | Les opérations au niveau valeur et la passerelle de pointeurs bruts sont couvertes. `memcpy`, `memmove`, `memset`, `memcmp` et `secure_zero` acceptent soit une adresse entière soit un pointeur, et `ptr_is_aligned_to` est disponible. |
| `atomic` | ⚠️ partiel | Interp 30/30 ; AOT 25/30 (tuple `(observed, succeeded)` du compare-and-swap sous AOT — ATOMIC-CAS-AOT). |
| `type_info` | partiel | Les propriétés de type préservent les témoins de déclaration dans les deux niveaux d'exécution. `needs_drop<T>()` lit le plan de destruction déclaré ; les témoins incomplets sont refusés. |
| `conversion` | ⚠️ partiel | Les résultats d'octets selon l'endianness présentent des échecs de représentation dans l'interpréteur et en AOT ; voir [limitations des conversions d'octets](#byte-conversion-limitations). La réinterprétation de bits Float32 comporte également une limitation AOT. |
| `control` | ⚠️ partiel | Deux niveaux 36/36 ; 1 blocage (étiquetage erroné du résultat générique `expect<T>` sous arithmétique). |
| `platform` | ✅ complet | Deux niveaux au vert. |
| `tensor` | ⚠️ partiel | Toute la surface s'exécute sous l'interpréteur avec de véritables noyaux CPU, et sa suite de conformité passe sans aucun test ignoré. Le format filaire utilisé par chaque intrinsèque tensoriel — `[dst][mode?][arg-registers]` — constitue désormais une autorité unique partagée par l'émetteur et l'interpréteur ; un audit précédent avait révélé qu'environ trente des soixante-dix opérations en avaient divergé, raison pour laquelle les tables d'opérations de cette page sont vérifiées par rapport aux énumérations plutôt que maintenues manuellement. **Compilation anticipée (AOT) :** les opérations centrales (`new`, `fill`, `from_slice`, accès aux éléments, `binop`, `unop`, `matmul`, `reduce`, `reshape`, `transpose`, `softmax`, `clone`) se compilent en code réel ; toute autre opération lève une erreur d'exécution qui se nomme elle-même plutôt que d'échouer à l'édition de liens. |
| `simd` / `gpu` | ❔ non documenté | Aucune des deux surfaces n'est encore documentée. `simd` attend la résolution d'un défaut de résolution de noms rendant la recherche d'intrinsèques non déterministe, ainsi que l'atterrissage des opérations splat et reduce ; `gpu` attend une correction de la forme de ses opérandes et sa première suite de conformité. Considérez les deux comme indisponibles plutôt que comme non testés. |
| `lowlevel/*` | ⚠️ partiel | Fichiers d'architecture (x86_64/aarch64/kernel/mmio) en audit uniquement (privilégiés/`@llvm_only`). La surface multiplateforme du module chapeau (`CpuCapabilities`, `detect_capabilities()`, constantes de largeur SIMD) est couverte par la suite ; **CFG-CONST-SELECT-1** épinglé (`@cfg` sur les éléments `const` prend la branche de repli — `MAX_SIMD_WIDTH` = 128 sur aarch64). |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ partiel | Suites complètes, interp au vert ; voir les audits pour les reliquats AOT par module. |
| `runtime/sync` | ⚠️ partiel | Les contrôles d'interpréteur et les vérifications AOT ciblées sous `--exact` couvrent les signatures déclarées de niveau de référence et de mutabilité. |
| `runtime/os` | ⚠️ partiel | Unitaire + intégration + **lois de propriété** (identité aller-retour sur un domaine UTF-8, algèbre de positionnement, cycle de vie de suppression) — 9/9 interp. |
| `runtime/io` | ⚠️ partiel | Unitaire + **lois de propriété d'algèbre du moteur** (sondes de dérive sans descripteur de fichier) — 6/6 interp. La surface d'enregistrement relève des suites réseau. |
| `runtime/tls` | ⚠️ partiel | L'algèbre des emplacements et le comportement d'emplacement absent disposent de contrôles de régression : la lecture d'un emplacement absent renvoie un pointeur nul. |
| `runtime/scripting` | ⚠️ partiel | Les contrôles d'interpréteur couvrent la classification des issues, `last_error_kind` persistant, les variables globales, le carburant du bac à sable et le marshaling de `List`. L'AOT signale un type d'issue en échec 4 car il ne possède pas de point d'accroche compilateur. |
| `runtime/async_ops` / `runtime/syscall` | ❔ non documenté | Exceptions délibérées en audit uniquement : la surface asynchrone est testée pour la conformité dans `core-tests/async/intrinsics/` ; les appels système bruts sont un piège de portabilité (numéros spécifiques à chaque plateforme). |
| `mod` chapeaux | ⚠️ partiel | Listes explicites de réexportation épinglées au vert. **UMBRELLA-REEXPORT-RESOLVE-1** : les réexportations par joker via des montages à accolades de modules chapeaux se résolvent de manière NON DÉTERMINISTE à chaque exécution (index de noms par parcours de table) — blocs d'acceptation validés dans les suites. |

Classes transverses ouvertes : MEM-PTR-DEREF-TIER0-1,
UMBRELLA-REEXPORT-RESOLVE-1, ARCHIVE-GENERIC-BODY-NIL-1 (corps génériques archivés
contre jumeaux locaux — corrigé par SERIALIZE-STUB-IDENTITY-1/v20 pour la
batterie arithmétique ; balayage plus large en attente), LITERAL-SIZED-ALIAS-COERCE-1
(littéraux `Int` nus contre paramètres `USize`/`ISize` de fonctions libres archivées),
CFG-CONST-SELECT-1, INTERP-SWEEP-ISOLATION-1 (pollution inter-tests avec
threads=16).

---

## Arithmétique {#arithmetic}

Arithmétique générique sur `T: Numeric`. Plusieurs variantes couvrent les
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
checked_rem / checked_neg / checked_shl / checked_shr

// Signalement de débordement — renvoie (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Modulaires — arithmétique modulaire, sans débordement
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### État de conformité — arithmétique ⚠️ partiel {#conformance-status-arithmetic-partial}

Suite : `core-tests/intrinsics/arithmetic/`
(unitaire + propriétés + intégration + régression + `audit.md`).
**106 tests actifs AU VERT sous `--interp` ; 42 marqueurs `@ignore`.**

**Vérifiés (interp) :** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum` ; `checked_add/sub/mul/div` (+ `_u64`) ;
`add_overflow` `sub_overflow` `mul_overflow` **et les alias
`overflowing_add/sub/mul`** ; `wrapping_add/sub/mul/neg/shl/shr`
(Int) ainsi que les variantes à largeur explicite `wrapping_*_u8/_i8/_u32` ;
`saturating_mul/neg/abs` et `saturating_*_u8/_u16/_u32/_i32` ;
`ilog2`. La suite arithmétique exerce également `min`, `max` et `clamp` sur de
petits entiers. Ces fonctions libres génériques utilisent `minnum` et `maxnum`
flottants dans leurs définitions sources. Pour un ordre entier exact, utilisez
les méthodes sur récepteur `x.min(y)`, `x.max(y)` et `x.clamp(lo, hi)`.

**Abaissement arithmétique :**

- **Encapsuleurs de comparaison `eq/ne/lt/le/gt/ge`** — `emit_intrinsic_direct_opcode`
  n'avait aucune branche pour les DirectOpcodes `EqI/NeI/LtI/LeI/GtI/GeI`, si bien
  que ces encapsuleurs renvoyant `Bool` basculaient vers un repli `LoadNil` (bouchon nil).
  Désormais ils émettent `CmpI`. AU VERT.
- **`overflowing_add/sub/mul`** — ajout des alias manquants dans le registre (ils
  n'avaient aucune entrée et s'abaissaient silencieusement en `nil`). AU VERT.
- **Largeur de `checked_neg` / `checked_abs`** — les formes génériques émettent
  maintenant les octets `width=64, signed=1` que lisent les gestionnaires
  `CheckedNeg`/`CheckedAbs` de l'interpréteur (correct pour AOT + `@intrinsic`
  direct + nouvel encapsuleur utilisateur). Encore bloqué sous l'encapsuleur de
  la bibliothèque standard par la collision de noms ci-dessous.

**Résolution de noms montés :**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` — collision de noms
  nus CORRIGÉE.** Ils se résolvaient vers les surcharges non montées
  `core.math.checked.*` (renvoyant `CheckedResult`/`nil`) au lieu des versions
  d'intrinsèques explicitement montées, car la résolution classait les candidats
  par type d'argument et qu'un argument `Int` typé (`Int.MAX`) correspondait à la
  signature concrète `Int64`. Un `mount X.{name}` explicite détient désormais le
  nom nu. L'émission des octets de largeur `SaturatingNeg`/`SaturatingAbs` a
  également été corrigée (mise au jour dès que la collision a cessé de la masquer).

**Défauts ouverts (épinglés `@ignore`) :**

- **(B) Entrées de registre manquantes — `is_power_of_two`, `checked_rem`.**
  Aucune entrée `lookup_intrinsic` → le corps archivé est un bouchon `LoadNil`.
- **(D) Routage d'appels imbriqués — `mul(a, add(b,c))`.** L'intrinsèque externe
  est mal évalué comme celui interne (`a + b + c` au lieu de `a·(b+c)`).
- **`ARITH-MISSING-INTRINSICS-1`.** `overflowing_neg/shl/shr`,
  `wrapping_div/rem/abs`, `wrapping_next_power_of_two`, `widening_mul[_signed]`,
  `carrying_add`, `borrowing_sub`, `checked_shl/shr`,
  `checked_next_power_of_two`, `ilog10`, `leading_sign_bits`, `saturating_div`
  n'ont pas encore d'implémentation dans le registre ou le routage.

Tant que (A)–(D) ne sont pas corrigés, privilégiez les formes d'opérateurs
(`==`, `<`, `+`, `*`, …) et les intrinsèques à largeur explicite
(`saturating_add_u32`, …) plutôt que les fonctions libres génériques.

---

## Opérations bit à bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // décalage en entonnoir (funnel shift)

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

### État de conformité — opérations bit à bit ✅ complet {#conformance-status-bitwise-complete}

Suite : `core-tests/intrinsics/bitwise/`
(unitaire + propriétés + intégration + régression + `audit.md`).
**Les deux niveaux AU VERT via `verum test` : interp 127/127, AOT 127/127 ; 0 `@ignore`.**
Chaque fonction publique est exercée ; les lois de l'algèbre booléenne
(commutativité, associativité, De Morgan, distributivité, idempotence) et les
invariants de manipulation de bits (involutions, préservation du `popcnt`,
inversion de rotation) sont épinglés par la suite de propriétés.

**Abaissement bit à bit** (registre, génération de code, interpréteur et LLVM) :

- **`bitnot` / `lshr` / `ashr` renvoyaient `nil`.** Le registre ne contenait que
  les noms sémantiques des *encapsuleurs* (`bitand` …) ; les noms autoritaires
  des corps `@intrinsic` (`and`/`or`/`xor`/`not`) ainsi que les décalages à
  droite logique et arithmétique n'étaient pas enregistrés. Désormais
  `and`/`or`/`xor`/`not` → `Band`/`Bor`/`Bxor`/`Bnot`, `lshr` → `Ushr`,
  `ashr` → `Shr` ; la branche d'émission manquante `Ushr` a été ajoutée.
- **`clz_u32`/`ctz_u32` ignoraient la largeur** (`clz_u32(1)` valait `63` au lieu
  de `31`). Nouvelles séquences en ligne respectant la largeur.
- **`byte_swap_bits` n'était pas enregistré.** Nouvelle séquence en ligne
  `bswap ∘ bitreverse`.

**Niveau 1 (AOT) :** la suite bit à bit passe **127/127 sous `verum test --aot`**.
Cela a nécessité un correctif systémique du compilateur (`SYSTEMIC-AOT-EAGER-CORE-1`) :
le harnais de test écrit son fichier fusionné à l'intérieur du cog `core`, et
`load_project_modules` chargeait prématurément l'*ensemble* de la caisse `core`
comme un projet — entraînant des modules inaccessibles de la bibliothèque standard
dans la génération de code natif et interrompant l'exécution sur des fonctions
feuilles non définies. En mode de compilation `Normal`, le cog `core` de la
bibliothèque standard est désormais servi exclusivement depuis l'archive
précompilée embarquée et n'est jamais compilé prématurément comme projet, ce qui
débloque l'AOT pour **chaque** suite `core-tests`.

---

## Flottants {#float}

```verum
// Élémentaires
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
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

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

Modèle d'exécution : les flottants VBC sont au format IEEE **f64** (`Float32`
s'élargit en f64 à l'exécution) ; les formes génériques sont naturellement en f64
et `_f32`/`_f64` portent leur largeur. La plupart des fonctions sont routées via
un opcode `MathExtended` (~2 ns).

### État de conformité — flottants ⚠️ partiel {#conformance-status-float-partial}

Suite : `core-tests/intrinsics/float/`
(unitaire + propriétés + intégration + régression + `audit.md`).
**Au vert sous l'interpréteur (quelques épingles `@ignore`) ; le chemin AOT présente une traîne d'échecs.**

**Correctifs intégrés :**

- **`trunc` renvoyait son entrée inchangée** — le `trunc<T>` flottant partageait
  le nom nu `@intrinsic("trunc")` avec `conversion.itrunc` entier (qui est un
  `Mov` sans opération à largeur i64/f64). Redirigé le `trunc` flottant vers son
  `trunc_f64` dédié (arrondi vers zéro).
- **`fneg` → `nil` (et valeurs aberrantes pour `fms`)** — `fneg` n'avait aucune
  entrée dans le registre ; mis en alias vers le `neg` polymorphe (`PolyNeg`,
  sensible aux flottants). Clôt `fneg` + `fms`.
- **`epsilon`/`min_positive`/`max_float` → `nil`** — utilisaient des noms
  `@intrinsic` non enregistrés ; désormais de simples littéraux IEEE-754.

**Ouverts — interp (nécessitent de nouveaux opcodes) :**

- `FLOAT-ROUNDMODES-1` — `roundeven`/`rint`/`nearbyint` (arrondi au pair le plus proche).
- `FLOAT-MINMAX-1` — `minimum`/`maximum` (IEEE 754-2019, propagation de NaN).
- `FLOAT-CLASSIFY-1` — `is_subnormal`/`is_sign_negative`/`is_sign_positive`.

**Ouverts — AOT uniquement (`FLOAT-AOT-LIBM-1`, interp au vert) :** `fneg`/`fms`
(le chemin AOT `PolyNeg` ne nie pas les flottants) et les fonctions adossées à
libm `hypot`/`cbrt`/`expm1`/`log1p`/`powi` (abaissement AOT).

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

Les encapsuleurs génériques ne sont pas pleinement qualifiés pour un usage à
l'exécution. Leurs alias VBC actuels sélectionnent des opérations 64 bits même
pour un type plus étroit ; utilisez les primitives explicites à largeur dédiée
pour ce type de stockage. Les fonctions génériques de transfert peuvent également
être rejetées avec `E312` pendant que le vérificateur établit la provenance des
références stockées. Ces limitations résident dans le chemin des encapsuleurs
génériques, indépendamment de la requête de capacité de la cible. Voir
l'[implémentation du routage des intrinsèques](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitives VBC directes à largeur explicite {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Taille d'entier (largeur de pointeur de la plateforme) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` renvoie une paire `(observed_value, succeeded)` : en cas de succès
`observed == expected` et la nouvelle valeur est installée ; en cas d'échec
`observed` est la valeur courante et la cellule reste intacte. Les constantes
`ORDERING_*` forment l'échelle de force `UInt8` (`Relaxed`=0 … `SeqCst`=4) que
consomment les intrinsèques typés par largeur ; le type algébrique `MemoryOrder`
constitue la surface typée au-dessus d'elles.

### État de conformité — atomiques ⚠️ partiel {#conformance-status-atomic-partial}

Suite : `core-tests/intrinsics/atomic/`
(unitaire + propriétés + intégration + régression + `audit.md`).
**Au vert sous l'interpréteur ; environ la moitié de la suite échoue en AOT.**

Un test de conformité mono-thread épingle la **sémantique de valeur** de chaque
opération (résultat read-modify-write + valeur précédente renvoyée) sur une
cellule atomique active, et non l'ordonnancement inter-threads. **Aucun correctif
d'intrinsèque atomique n'était nécessaire** — toute la surface opérationnelle
(load/store, `fetch_add/sub/and/or/xor`, `exchange`, compare-and-swap, barrières)
est correcte sous interp.

**Ouvert — AOT uniquement (`ATOMIC-AOT-RAWPTR-1`) :** les 14 tests opérationnels
pilotent les opérations atomiques via un pointeur brut `List.as_mut_ptr()` ; ce
chemin AOT de pointeur brut / tampon `List` échoue (même `store`/`load`), il
relève donc de la même famille que le défaut AOT sur les tableaux d'octets, et non
des opérations atomiques elles-mêmes. Le type algébrique `MemoryOrder` + les
constantes ORDERING + les barrières passent sur les deux niveaux. La sémantique
d'ordonnancement inter-threads relève d'une suite de concurrence (hors périmètre ici).

---

## Mémoire {#memory}

```verum
// En bloc
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// Typées
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // comportement indéfini (UB) si chevauchement
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // fuite volontaire, sans destructeur (drop)
transmute<S, D>(value: S) -> D                    // réinterprétation des bits

// Pointeur
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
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
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// Initialisation brute
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Opérations sur registre unique depuis core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Opérations en bloc unsafe depuis core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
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
`zeroed<T>()` renvoient `T` directement. Initialisez le stockage issu de
`uninit<T>()` avant de le lire ou de le détruire. N'utilisez le résultat de
`zeroed<T>()` comme valeur que lorsque le motif de bits tout à zéro est valide
pour `T`.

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
naturel de `T`. L'appelant a tout de même besoin d'une région active, lisible ou
inscriptible couvrant la valeur complète. Une valeur lue depuis le stockage doit
avoir une représentation valide pour son type déclaré. Appelez `volatile_copy` et
`volatile_set` dans un bloc `unsafe`. Le compteur est exprimé en éléments.
Fournissez un entier concret de largeur 8, 16, 32 ou 64 bits, `Float32`,
`Float64`, `Bool` ou `Char`. Un paramètre de type ouvert ou un type enregistrement
de même taille ne peut pas établir le type d'élément.

Pour un compteur non nul, fournissez des pointeurs alignés et suffisamment
d'espace inscriptible à la destination. Une copie requiert également des éléments
sources initialisés et lisibles. Les plages qui se chevauchent sont autorisées.
Une auto-copie exécute tout de même chaque lecture et écriture volatile. Un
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

### État de conformité — conversion ⚠️ partiel {#conformance-status-conversion-partial}

Suite : `core-tests/intrinsics/conversion/`
(unitaire + propriétés + intégration + régression + `audit.md`).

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
unreachable() -> !                   // indication de comportement indéfini (UB)
debugtrap()                          // point d'arrêt
nop()                                 // espace réservé sans opération
assume(cond: Bool)                    // indication pour l'optimiseur
likely(cond: Bool) -> Bool            // indication de prédiction de branchement
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // immédiat ; sans déroulement de pile
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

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

### État de conformité — contrôle ✅ surface de valeurs (deux niveaux) {#conformance-status-control-value-surface-both-tiers}

**Au vert à la fois sur l'interpréteur et en AOT** (une épingle `@ignore`), via
`core-tests/intrinsics/control/` (`verum test`).

Les intrinsèques d'**indication de branchement** sont sémantiquement transparents —
ils orientent l'optimiseur mais doivent renvoyer leur opérande principal
inchangé : `likely(c)` / `unlikely(c)` renvoient `c`, et `expect<T>(v, hint)`
renvoie `v` (l'indication est purement consultative).

**Correctif intégré (`CONTROL-EXPECT-NIL`) :** `likely` / `unlikely` / `expect`
s'abaissent tous vers `@intrinsic("expect", value, hint)`, qui n'avait **aucune
entrée dans le registre** — si bien que le nom se résolvait vers `LoadNil` et
que chaque appel d'indication de branchement renvoyait `nil`. `expect` a été
enregistré avec la séquence en ligne d'identité `Mov` du premier argument (elle
renvoie la valeur et ignore l'opérande d'indication). Corrigé sur les deux niveaux.

Vérifié au vert : identité des indications de branchement (Int / Bool / Text),
appels sans opération `nop()` / `assume(true)` / `debug_assert(true)`,
`random_float()` ∈ `[0.0, 1.0)`, `random_u64()` non constant, et indications
intégrées dans un flot de contrôle réaliste (une boucle chaude `likely`, une
branche rare `unlikely`) calculant des résultats identiques à la forme sans
indication.

**Reliquat connu (`@ignore`) :** la forme générique `expect<T>` renvoie la valeur
avec une représentation mal étiquetée (encapsulée) — correcte pour comparer /
afficher / affecter, mais **l'arithmétique sur le résultat produit des valeurs
aberrantes** (`acc + expect(i*i, 0)`) ; les formes non génériques `likely` /
`unlikely` ne sont pas affectées.

Les tests de charge utile de panique couvrent l'achèvement normal du rappel et
la récupération d'une panique localisée dans l'interpréteur, y compris
l'exécution depuis du bytecode sérialisé. La suite de conformité de contrôle
recense la couverture restante pour les opérations divergentes et de préchargement.
[Audit de conformité du module control](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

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

Primitives au niveau des voies. L'API de plus haut niveau se trouve dans [`simd`](/fr/docs/stdlib/simd).

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## Tenseurs {#tensor}

Calcul tensoriel à l'exécution sur des **descripteurs opaques** (`Int` en
surface en attendant l'atterrissage du type de descripteur dédié). Sous-tend
`math.tensor` et la pile de différenciation automatique. L'interpréteur exécute
de véritables noyaux CPU (`interpreter/tensor.rs` ; SVD/QR/eig/einsum/conv2d
inclus) ; le Niveau 1 abaisse vers des corps IR `verum_tensor_*`.

**Contrat filaire.** Chaque intrinsèque tensoriel émet `TensorExtended` avec les
opérandes `[dst][mode?][arg-registers…]` — toutes les valeurs arrivent dans des
registres, jamais comme immédiats en ligne, et l'enveloppe d'octets d'opérandes
(et non les lectures de la branche) fait avancer le flux d'instructions. C'est
l'autorité unique partagée par l'émetteur, les branches de l'interpréteur et
l'abaissement AOT.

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
les deux sens, y compris pour les tenseurs F32 et entiers.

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
`tensor_cumulative` : 0 sum · 1 prod.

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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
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

### Contrats à sortie unique (en attendant la surface multi-sorties) {#single-output-contracts-until-the-multi-output-surface-lands}

La surface `.vr` renvoie UN seul descripteur, si bien que chaque décomposition
renvoie son **facteur principal** documenté : `tensor_qr → Q`,
`tensor_svd → valeurs singulières`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → valeurs propres`, `tensor_topk → valeurs`,
`tensor_split`/`split_at → List de descripteurs`. La surface multi-facteurs
complète est encore en cours de complétion.

### Contrat par niveau d'exécution {#tier-contract}

* **Interpréteur (Niveau 0)** — surface complète, véritables noyaux ;
  conformité : `core-tests/intrinsics/tensor`.
* **AOT (Niveau 1)** — le groupe central (`new`/`fill`/`from_slice`/
  accès aux éléments/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) possède de véritables corps IR ; toute autre
  opération s'abaisse actuellement vers une **panique d'exécution explicite**
  nommant l'opération (`"<op>: no Tier-1 lowering yet"`) plutôt que vers un
  symbole externe déclaré mais non défini, de sorte qu'une opération non prise en
  charge échoue à l'endroit où vous l'avez appelée au lieu d'échouer à l'édition
  de liens. Les variantes `reduce` et `softmax` respectant `axis` figurent parmi
  celles qui ne sont pas encore abaissées.

### Défauts ouverts {#open-defects}

| Limitation | Ce que cela signifie pour vous |
|---|---|
| Le broadcasting ne renvoie rien pour une tuile de ligne contre une matrice | Étendez l'opérande explicitement avant l'opération. |
| `det` et `trace` répondent via le mauvais canal de valeur | Leurs résultats ne sont pas exploitables ; calculez à partir d'une factorisation à la place. |
| La réduction et le softmax ignorent `axis` lorsqu'ils sont compilés en AOT | Ils réduisent sur l'ensemble du tenseur. Sous l'interpréteur `axis` est respecté. |
| Un descripteur de tenseur ne porte pas d'en-tête | Il s'affiche comme du bruit dans une f-string, et les tenseurs ne sont pas récupérés — une boucle longue entraîne une croissance mémoire. |
| L'accès aux éléments ignore les pas (strides) d'une vue | Lisez via le tenseur de base plutôt qu'à travers une vue. |

---

## GPU {#gpu}

Intrinsics d'orchestration utilisés par `math.gpu` et `@kernel`.

```verum
// Gestion des périphériques
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// Allocation
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// Transferts
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// Flux et événements
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// Lancement de noyaux
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// API Graphe (capture + rejeu)
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// Énumération
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// Profilage
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## Environnement d'exécution {#runtime}

Intrinsèques annotés `@requires_runtime`. Voir [`runtime`](/fr/docs/stdlib/runtime)
pour les variantes configurées.

### Asynchrone (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Ce module déclare l'ABI brute de l'environnement d'exécution. Ses descripteurs
opaques n'implémentent pas `Future`, et une déclaration seule n'établit pas la
prise en charge par le backend.

La fonction typée d'interrogation ponctuelle est
`core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>`.
Elle invoque une fois l'implémentation `Future.poll` sélectionnée avec un waker
sans effet, renvoyant `Some(value)` pour `Poll.Ready(value)` et `None` pour
`Poll.Pending`. Elle ne pilote pas d'exécuteur et ne planifie pas de réveils
ultérieurs.

Les opérations brutes `@intrinsic("future_poll_sync")` et
`@intrinsic("exec_with_recovery")` n'ont pas d'implémentation. Les appels à ces
déclarations sont rejetés par la VM ; l'abaissement AOT rejette les déclarations
non prises en charge atteignables. Ni un résultat en attente ni une récupération
réussie ne peuvent être inférés depuis ces opérations brutes. Utilisez
l'interface typée `Future` pour l'interrogation ; les API de récupération
nécessitent leur propre implémentation et validation.

Les autres déclarations brutes incluent `spawn_with_env`, `executor_spawn`,
`executor_block_on`, `default_executor`, `spawn_supervised` et
`supervisor_set_parent`. Leurs contrats utilisent les types de descripteurs
`Raw*` déclarés dans le module. Voir [async](/fr/docs/stdlib/async) et
[runtime](/fr/docs/stdlib/runtime) pour les API typées et leurs limitations.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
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
les décalages sont exprimés en OCTETS.

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // sans chevauchement
memmove(dst: Int, src: Int, n: Int) -> Int     // sûr en cas de chevauchement
memset(dst: Int, value: Int, n: Int) -> Int    // remplit avec value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // jusqu'au premier NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Conformité : `core-tests/intrinsics/runtime/mem_raw/` (lois de chevauchement
dans les deux sens, `strlen` au premier NUL, adressage à l'octet, vérification
croisée du boutisme de la plateforme), pilotée sur des blocs `cbgr_allocate`
actifs sur les deux niveaux.

### Synchronisation (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validation — sans piège (renvoie le verdict ; les pièges de style ChkRef
// sont les vérifications sur site de déréférencement, pas cette API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// Passerelle publique d'allocation — API de pointeur utilisateur sur le modèle
// AllocationHeader de 32 octets (size@0, align@4, generation@8, epoch@12,
// flags@20). Les deux niveaux partagent l'agencement : AOT via l'environnement
// d'exécution verum_cbgr_*, l'interpréteur via une implémentation identique au bit près.
// L'alignement est respecté jusqu'à 32 (puissance de deux) ; 0 = échec.
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // sans effet sur 0
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // préserve min(old,new)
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
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` et `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` détenu |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` et `(Char, Int)` pour une tranche d'octets |
| `char_encode_utf8(ch, buf)` | Nombre d'octets UTF-8 écrits dans la tranche d'octets mutable |


### Mode d'exécution (`runtime/mode.vr`) {#execution-mode-runtime-mode-vr}

```verum
is_interpreted() -> Bool       // true lors de l'exécution sous l'interpréteur VBC
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` est le niveau de sécurité CBGR (références générationnelles à
capacités) de la *référence courante*, et non le mode d'exécution du processus.
Le mode d'exécution prend toujours l'une des deux valeurs — Verum ne dispose pas
de JIT.

---

## Bas niveau (`@llvm_only`) {#low-level}

Intrinsèques matériels directs. **Non** disponibles dans l'interpréteur VBC.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr` (x86_64 uniquement) {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// Manipulation de bits
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Cryptographie
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// Privilégiées
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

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

// Produit scalaire (dot-product)
vdotq_s32(a, b) / vdotq_u32(a, b)

// Cryptographie
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atomiques LSE
ldadd_i64 / swp_i64 / cas_i64

// Registres système
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// Barrières mémoire
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache
dc_cvac / dc_civac / ic_ivau

// Indications
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Points d'entrée de démarrage
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prologues / épilogues d'interruption
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## Références croisées {#cross-references}

- **[simd](/fr/docs/stdlib/simd)** — encapsuleurs de haut niveau autour des intrinsèques SIMD.
- **[math](/fr/docs/stdlib/math)** — couches libm, tenseurs et GPU bâties sur ces intrinsèques.
- **[mem](/fr/docs/stdlib/mem)** — CBGR (références générationnelles à capacités) utilise les intrinsèques atomiques et mémoire.
- **[sys](/fr/docs/stdlib/sys)** — les intrinsèques d'appels système pilotent les opérations de la plateforme.
- **[Langage → attributs](/fr/docs/language/attributes)** — `@llvm_only`, `@requires_runtime`, `@target_feature`.
