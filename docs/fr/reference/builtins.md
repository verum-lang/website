---
sidebar_position: 8
title: Fonctions intégrées
description: Registre de référence des fonctions intégrées fournies par le compilateur, des types primitifs et des constructions sans macros de Verum.
locale: "fr"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/fr/docs/reference/builtins"
---

# Fonctions intégrées {#built-in-functions}

Verum n’a **aucune macro à suffixe `!`**. Les opérations courantes telles que
`print`, `assert`, `panic` et `join` s’appellent avec la syntaxe ordinaire
d’appel de fonction, l’interpolation de chaînes utilise les littéraux `f"..."`,
les tests de motif utilisent l’opérateur `is`, et la métaprogrammation à la
compilation utilise le préfixe `@` (`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Référence grammaticale (`grammar/verum.ebnf`, §2.20) :

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## Entrées/sorties {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Formate `value` et l’écrit sur la sortie standard suivie d’un saut de ligne.
Utilisez un littéral de format `f"..."` pour afficher plusieurs valeurs ou des
champs formatés :

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` est une fonction intégrée du compilateur dotée de la **propriété
computationnelle** `IO` à la compilation (un appel à l’intérieur d’une `pure fn`
est donc rejeté à la compilation). Elle ne nécessite **pas** de clause de
contexte d’exécution `using [...]` — les contextes d’exécution déclarés par
l’utilisateur (`Logger`, `Database`, `Clock`, …) restent explicites via
`using [...]` et `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Écrit `value` sur la sortie d’erreur standard. Comme `print`, elle porte la
propriété computationnelle `IO` et ne requiert aucune clause de contexte
`using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Pour les flux de plus bas niveau (`stdout()`, `stderr()`, `stdin()`,
`read_line()`), montez `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formate `value` à l’aide de son implémentation de `Debug`, l’écrit sur la
sortie d’erreur standard suivie d’un saut de ligne, puis renvoie `value`
inchangé afin qu’il puisse être inséré directement dans une expression. Exporté
depuis `core.base.panic` et inclus dans `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Assertions {#assertions}

Les assertions vérifient des invariants à l’exécution et appellent `panic` en
cas d’échec. Sous `@verify(static)` ou `@verify(formal)`, le vérificateur les
contrôle également de manière statique afin qu’un contre-exemple prouvable soit
détecté à la compilation.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Déclenche une panique sauf si `condition` vaut `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Les deux assertions évaluent `left`, puis `right`, une fois chacun, avec la même
comparaison d’égalité que `left == right`. `assert_eq` panique lorsqu’ils
diffèrent ; `assert_ne` panique lorsqu’ils sont égaux. Passez un troisième
argument `Text` pour remplacer le message d’échec par défaut.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identique à `assert` en compilation debug, et **complètement éliminée en
compilation release** (`verum build --release`) — la condition elle-même n’est
pas évaluée lorsque les assertions de débogage sont désactivées. À utiliser pour
des vérifications d’invariants coûteuses dans les chemins critiques.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Le module `core.base.panic` (réexporté dans `core.prelude`) fournit également
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` et `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Évalue `condition` à la compilation (repliement des littéraux, arithmétique,
comparaisons, `offset_of(T, field)` et propriétés de type telles que `T.size`,
`T.alignment` et `T.stride`). N’émet aucun code d’exécution en cas de succès et
fait échouer la compilation si la condition vaut `false` ou ne peut pas être
repliée à la compilation.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Flux de contrôle {#control-flow}

Les fonctions intégrées de flux de contrôle renvoient le **type never** (`!`) et
portent la propriété computationnelle `Divergent`. Le compilateur considère tout
code suivant un appel comme inatteignable.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Termine la tâche ou le processus courant avec un message d’erreur (formaté via
`f"..."` si besoin). Dans un environnement d’exécution hébergé avec déroulement
activé, les paniques se propagent jusqu’à la frontière `nursery` ou
`catch_unwind` englobante ; en configurations bare-metal
(`@cfg(runtime = "embedded")` ou `@cfg(runtime = "no_runtime")`), `panic`
invoque le gestionnaire de panique embarqué ou interrompt l’exécution.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Marque une branche que les invariants du programme garantissent impossible à
exécuter, et panique si elle est atteinte à l’exécution.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Panique avec `"not implemented"` (ou le message fourni). À utiliser pour les
ébauches de protocole ou d’interface laissées volontairement non implémentées.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Panique avec le message par défaut `"not yet implemented"` (ou le message
fourni). À utiliser comme marqueur de branche inachevée en cours de
développement ; `verum lint` signale les appels `todo()` restants.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Primitives asynchrones {#async-primitives}

Les combinateurs asynchrones nécessitent un contexte d’exécution asynchrone ;
voir [Asynchrone et concurrence](/fr/docs/language/async-concurrency). La
grammaire définit six noms asynchrones intégrés (`join`, `try_join`, `join_all`,
`select_any`, `ready`, `pin`), pris en charge par le compilateur et
`core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// La fonction intégrée du compilateur prend en charge 2+ futures ; core.async exporte aussi join3, join4, join_all (join5 réside dans core.async.select).
```

`join(...)` est une fonction intégrée **variadique** gérée par le compilateur :
elle accepte deux futures ou plus, les interroge de façon concurrente et produit
un tuple de leurs sorties de même arité une fois que chaque future est terminé
(distincte des fonctions auxiliaires à arité fixe `join3` et `join4`
réexportées par `core.async`, et de `join5` dans `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Comme `join`, mais court-circuite dès le premier `Result.Err`.
`core.async.select` fournit également `try_join3` et `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```


### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Exécute de façon concurrente une liste dynamique de futures homogènes et
renvoie leurs sorties dans l’ordre d’entrée sous forme de `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

Dans la grammaire, `select_any` réserve le nom d’appel de course dynamique ;
dans `core.async`, la course dynamique sur une liste de futures est fournie par
`select_all` (aux côtés de `select_either` et `race` pour deux futures, ainsi
que de l’expression intégrée `select { ... }` pour les branches hétérogènes) :

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` renvoie `{ value, index, remaining }`, où `remaining`
contient les futures non terminés. Une liste vide produit
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Enveloppe une valeur synchrone dans un `Future<Output = T>` qui se résout
immédiatement lors de sa première interrogation (exporté depuis `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Type du prélude dans core.base.memory :
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Épingle une valeur à une adresse stable afin que les futures auto-référentiels
et les générateurs puissent être interrogés en toute sûreté. `Pin<T>` réside
dans `core.base.memory` (inclus dans `core.prelude`) ; construisez une valeur
épinglée avec `Pin.new(value)`.

---

## Types primitifs et prélude {#primitive-types-and-prelude}

### Types primitifs de la grammaire {#grammar-primitive-types}

La grammaire (`grammar/verum.ebnf`) et l’analyseur syntaxique définissent
directement les types intégrés suivants :

| Type | Signification |
|---|---|
| `Int` | Entier signé 64 bits par défaut (`Int64`). |
| `Float` | Nombre à virgule flottante IEEE 754 64 bits par défaut (`Float64`). |
| `Bool` | Booléen (`true` / `false`). |
| `Char` | Valeur scalaire Unicode (`'a'`, `'λ'`). |
| `Text` | Type de texte sémantique UTF-8 possédé. |
| `()` | Type unité (valeur unique `()`). |
| `!` | Type never / bottom (expressions divergentes ; sous-type de tous les types). |
| `unknown` | Type sommet (sur-type de tous les types ; requiert un affinement via `is` ou `match`). |
| `Interval` | Type d’intervalle cubique avec extrémités `i0` et `i1`. |
| `Prop` | Univers des propositions à preuve non pertinente (`Prop : Type(1)`). |

### Types numériques à largeur fixe (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

En plus de `Int` et `Float`, `core.base.primitives` (inclus dans
`core.prelude`) fournit des types entiers et flottants à largeur explicite :

- **Entiers signés** : `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Entiers non signés** : `UInt8` (aliasé par `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Flottants IEEE 754** : `Float32`, `Float64`

### Prélude sélectif (`core.prelude` dans `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Chaque module Verum monte automatiquement `core.prelude`, qui contient
uniquement les noms sur lesquels le langage lui-même s’appuie :

- **Porteurs fondamentaux** : `Maybe<T>` (`Some`, `None`), `Result<T, E>`
  (`Ok`, `Err`), `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Collections sémantiques et texte** : `Text`, `List<T>`, `Map<K, V>`,
  `Set<T>`
- **Mémoire et cellules** : `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`,
  `RefCell<T>`, `drop`
- **Protocoles fondamentaux et itération** : `Eq`, `PartialEq`, `Ord`,
  `PartialOrd`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`,
  `Sync`, `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`,
  `range`, `range_inclusive`
- **Auxiliaires de panique et d’assertion** : `panic`, `abort`, `exit`,
  `assert`, `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Tout le reste — entrées/sorties sur le système de fichiers, primitives de
synchronisation, mathématiques, réseau, temps et contextes standard — est monté
explicitement via `mount`.

---

## Intrinsèques de temps et système {#time-system-intrinsics}

Déclarés dans `core.intrinsics.runtime.time` (et réexportés par
`core.intrinsics`). Montez-les explicitement lorsque vous en avez besoin :

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Ils s’abaissent directement vers les primitives d’horloge du système
d’exploitation, sans dépendance à la libc sous Linux (VDSO `clock_gettime`),
macOS (`libSystem` `mach_absolute_time` / `gettimeofday`) et Windows
(`kernel32` `QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanosecondes issues d’une horloge opaque strictement monotone. À utiliser
uniquement pour des différences de temps écoulé — insensible aux ajustements de
l’horloge murale (sauts NTP, changement d’heure) :

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanosecondes écoulées depuis l’époque Unix (`1970-01-01T00:00:00Z` UTC). À
utiliser pour l’horodatage et les journaux ; ne l’utilisez pas pour mesurer des
intervalles car l’horloge murale peut reculer.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Secondes entières depuis l’époque Unix. Mêmes précautions que
`realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Nombre de processeurs logiques signalés par le système d’exploitation. Utile
pour dimensionner des pools de travailleurs.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Bloque le fil d’exécution OS courant pendant au moins la durée demandée. À
l’intérieur des fonctions `async`, préférez les temporisateurs annulables de
`core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) afin de ne pas
bloquer le fil de l’exécuteur.

---

## Chaînes formatées (`f"..."`) {#format-strings-f}

Verum fournit des littéraux de format de première classe `f"..."` (et bruts
multilignes `f"""..."""`) dont les interpolations `{expr}` sont directement
analysées et vérifiées par le typeur. Voir
[Littéraux étiquetés](/fr/docs/language/tagged-literals) pour la syntaxe
complète des littéraux.

Les spécifications de format suivent un deux-points à l’intérieur de `{...}` :

```verum
f"{value:04}"                 // complétion par des zéros sur une largeur de 4
f"{price:.2}"                 // 2 décimales
f"{p:>10}"                    // alignement à droite, largeur 10
f"{msg:^.20}"                 // centré, tronqué à 20
f"{bytes:#x}"                 // hexadécimal avec préfixe 0x
f"{value:?}"                  // forme debug
```

Mini-langage des spécifications de format :

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Constructions du langage sans macros {#macro-less-language-constructs}

Plusieurs constructions qui sont des macros dans d’autres langages sont des
formes grammaticales natives ou des méta-fonctions de compilation préfixées par
`@` en Verum :

| Besoin | Syntaxe Verum | Nature |
|---|---|---|
| Chaîne formatée | `f"x = {x}, y = {y}"` | Littéral de chaîne formatée |
| Prédicat de motif | `value is Some(x)` | Expression de comparaison `is` |
| Multiplexage asynchrone | `select { a = f1.await => ..., b = f2.await => ... }` | Expression `select` |
| Concurrence structurée | `nursery { spawn task_a(); spawn task_b(); }` | Expression `nursery` |
| Littéraux de tableau / collection | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Littéraux et constructeurs |
| Méta-fonctions de compilation | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Méta-fonctions à préfixe `@` (`verum_ast::meta_fn::REGISTRY`) |
| Propriétés de disposition et d’identité à la compilation | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Propriétés de type |

Les appels `@name(...)` en position d’expression sont validés par rapport à
`verum_ast::meta_fn::REGISTRY` (ainsi que l’espace de noms ouvert
`@builtin_*`). Les noms de réflexion réservés portant `Status::Unimplemented`
(tels que `@type_name`, `@type_fields`, `@type_of` et `@size_of`) sont rejetés
avec `E0442` au lieu de renvoyer silencieusement `nil` ; utilisez plutôt les
propriétés de type (`T.name`, `T.size`, `T.alignment`, `T.id`).

---

## Voir aussi {#see-also}

- **[Méta-fonctions](/fr/docs/reference/meta-functions)** — les équivalents à
  la compilation préfixés par `@` (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) ainsi que la table complète de statut `meta_fn::REGISTRY`.
- **[Asynchrone et concurrence](/fr/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` et `core.async`.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `f"..."` et
  littéraux étiquetés (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Grammaire (EBNF)](/fr/docs/reference/grammar-ebnf)** — spécification
  syntaxique complète.
