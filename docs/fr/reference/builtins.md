---
sidebar_position: 8
title: Fonctions intégrées
description: Le registre complet des fonctions fournies par le compilateur — `print`, `assert`, `panic`, `join` et leurs équivalents.
locale: "fr"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/fr/docs/reference/builtins"
---

# Fonctions intégrées {#built-in-functions}

Un petit ensemble de fonctions est **fourni par le compilateur** plutôt que par
la bibliothèque standard. Elles s’écrivent comme des appels de fonction ordinaires —
Verum ne possède pas de macros à suffixe `!` comme Rust — mais leur implémentation est
câblée en dur dans le compilateur.

Cette page constitue le registre de référence, organisé par catégorie.

Référence grammaticale :

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## Entrées / Sorties {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

Écrit ses arguments sur la sortie standard, séparés par des espaces, suivis
d’un retour à la ligne. Accepte un nombre quelconque de valeurs implémentant `Display`.

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   (chaîne formatée)
```

`print` est une **fonction intégrée** — les fonctions qui l’appellent n’ont **pas** besoin d’une
clause `using [...]`. La sortie standard fait partie d’un petit ensemble d’effets
intégrés (`print`, `eprint`, `println`, `assert`, `panic`,
`unreachable`, `todo`, `unimplemented`) qui contournent le mécanisme des contextes
utilisateur. Les contextes déclarés par l’utilisateur (Logger, Database, Clock, ...)
nécessitent toujours leur déclaration explicite `using [...]`.

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

Identique à `print`, mais écrit sur la sortie d’erreur standard.

```verum
eprint(f"Error: could not open {path}");
```

## Assertions {#assertions}

Les assertions sont des vérifications à l’exécution qui appellent `panic` en cas d’échec. Sous
`@verify(static)` ou `@verify(formal)`, le moteur SMT les vérifie également
au moment de la compilation — une assertion qui échoue avec un contre-exemple
prouvable constitue une erreur de compilation.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

Déclenche un `panic` si `condition` n’est pas `true`.

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

Les deux assertions évaluent l’opérande gauche, puis l’opérande droit, chacun une seule fois.
Elles utilisent la même opération d’égalité que `left == right`. `assert_eq` échoue
lorsque les opérandes diffèrent. `assert_ne` échoue lorsqu’ils sont égaux.
Passez un littéral de chaîne en troisième argument pour identifier l’attente non satisfaite.
Avec deux arguments, le message d’échec est respectivement `assertion failed: left != right`
ou `assertion failed: left == right`.

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

Identique à `assert`, mais **supprimée dans les compilations release** (`verum build
--release`). À utiliser pour les invariants coûteux sur les chemins critiques.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## Contrôle de flux {#control-flow}

Ces fonctions retournent le **type never** (`!`). Le compilateur traite
leurs appelants comme divergents — plus aucun code n’est atteignable ensuite dans la portée.

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

Termine la tâche ou le processus courant avec un message d’erreur. Dans un
fil d’exécution (*thread*), déroule la pile (si le déroulement est activé) et propage vers la
nurserie ; en mode `#[no_std]`, interrompt immédiatement (*abort*).

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

Déclenche un `panic` avec un message « unreachable code reached ». À utiliser dans les branches de `match`
qui épuisent l’entrée sans que le compilateur puisse en prouver l’exhaustivité,
ou aux points où les invariants garantissent l’inaccessibilité.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

Déclenche un `panic` avec « not yet implemented ». Sémantiquement équivalent à
`todo()` ; utilisez `unimplemented` lorsque vous prévoyez de laisser le corps
non implémenté (par ex. un stub d’interface que l’utilisateur doit remplir).

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

Déclenche un `panic` avec « todo ». À utiliser pendant le développement pour laisser des emplacements réservés.
L’outil `verum lint` signale les appels à `todo()` comme des avertissements.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## Primitives asynchrones {#async-primitives}

Toutes les fonctions asynchrones intégrées nécessitent un contexte d’exécution asynchrone ; voir
[Concurrence asynchrone](/fr/docs/language/async-concurrency).

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// …jusqu’à 8 arguments
```

Exécute toutes les futures de manière concurrente. Retourne leurs résultats sous forme de tuple une fois
toutes terminées. Si l’une des futures déclenche un `panic`, les autres sont annulées et
le `panic` est relancé.

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// …jusqu’à 8 arguments
```

Comme `join`, mais court-circuite dès la première valeur `Err`. Tous les éléments du tuple
doivent avoir le même type d’erreur.

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

Exécute un nombre variable de futures ayant le même type de résultat. Retourne tous les
résultats sous forme de `List<T>`. Tout `panic` est propagé.

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

Se termine dès que la **première** future s’achève. Retourne le résultat, l’indice
de la future gagnante et les futures restantes (non interrogées).

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` est toujours vivant — abandonnez-le ou attendez-le à nouveau.
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

Enveloppe une valeur synchrone dans une `Future<T>` immédiatement prête.
Utile pour les stubs et les structures de contrôle attendant une future.

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

Épingle une valeur à son emplacement mémoire courant afin que les futures autoréférentielles
puissent être interrogées en toute sécurité. La plupart des utilisateurs ne rencontrent `pin` qu’à travers
l’expansion `async` — son utilisation manuelle est rarement nécessaire.

## Intrinsèques temps et système {#time-system-intrinsics}

Issus de `core.intrinsics.runtime.time` — montés automatiquement dans chaque cog.
Ce sont des enveloppes directes au-dessus des horloges du système d’exploitation ; leur coût correspond à un appel système ou à un
seul appel `mach_absolute_time` / `QueryPerformanceCounter` sur la
plateforme concernée.

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

Nanosecondes écoulées depuis un point de référence opaque et strictement monotone
(démarrage du noyau sous Linux ; `mach_absolute_time` sous macOS). La valeur retournée
n’a pas de signification relative à l’époque Unix — utilisez-la uniquement pour des *différences*.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

Insensible aux ajustements de l’horloge murale (sauts NTP, changement d’heure, réglage manuel). Le seul
choix correct pour les benchmarks, les délais d’expiration (*timeouts*) et la limitation de débit.

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Nanosecondes depuis l’époque Unix (1970-01-01T00:00:00Z UTC). À utiliser pour les
horodatages et les journaux ; **pas** pour mesurer des intervalles — l’horloge peut
reculer.

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Secondes entières depuis l’époque Unix. Mêmes réserves que pour
`realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

Nombre de processeurs logiques tel que le noyau le voit. À utiliser pour dimensionner les pools de threads
ou la distribution de files de travail. Correspond à ce que l’ordonnanceur asynchrone choisit
automatiquement lorsque `async_worker_threads = 0`.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

Bloque le fil d’exécution courant (ou la tâche, lorsqu’elle est appelée depuis une fonction `async`)
pendant au moins la durée indiquée. La précision dépend du système d’exploitation — sous Linux
`sleep_ns` se résout en `nanosleep` ; sous macOS en `mach_wait_until`.

À utiliser avec parcimonie dans le code asynchrone — préférez les pauses annulables exposées par
le moteur d’exécution asynchrone (`time.sleep(...).await`).

## Chaînes formatées (`f"..."`) {#format-strings-f}

Ce n’est pas une fonction, mais un mécanisme étroitement couplé à `print`. `f"..."` est un littéral
dont les expressions interpolées `{expr}` sont vérifiées par le système de types. Voir
[Littéraux étiquetés](/fr/docs/language/tagged-literals) pour la grammaire.

Les spécifications de format utilisent le séparateur deux-points :

```verum
f"{value:04}"                 // rembourrage par des zéros sur une largeur de 4
f"{price:.2}"                 // 2 décimales
f"{p:>10}"                    // alignement à droite, largeur 10
f"{msg:^.20}"                 // centrage, troncature à 20 caractères
f"{bytes:#x}"                 // hexadécimal avec préfixe 0x
f"{value:?}"                  // format de débogage
```

Mini-langage des spécifications de format :

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## Ce qui n’est *pas* une fonction intégrée {#what-is-not-a-built-in}

Quelques éléments ressemblent à des fonctions intégrées mais sont en réalité des constructions de la bibliothèque standard ou de la grammaire :

- `select { … }` — une expression, et non un appel. Voir
  [Concurrence asynchrone](/fr/docs/language/async-concurrency).
- `nursery { … }` — une expression dotée d’options et de gestionnaires.
- `format` — aucune fonction de ce nom ; utilisez `f"..."`.
- `matches!` — Verum utilise l’opérateur `is` : `value is Some(x)`.
- `vec!` / `list!` / `hashmap!` — utilisez la syntaxe littérale
  (`[1, 2]`, `{k: v, ...}`) ou des constructeurs (`Set.from(...)`,
  `Map.from(...)`).

## Voir aussi {#see-also}

- **[Méta-fonctions](/fr/docs/reference/meta-functions)** — les équivalents au moment de la compilation
  à préfixe `@` (`@const`, `@cfg`, `@stringify`).
- **[Concurrence asynchrone](/fr/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`.
- **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** — `f"..."`.
