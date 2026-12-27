---
sidebar_position: 3
title: Depuis Go
description: Pour les développeurs Go — correspondance des idiomes vers Verum.
locale: "fr"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/fr/docs/migrating/from-go"
---

# Migrer depuis Go {#migrating-from-go}

Go et Verum partagent le goût des cœurs minimalistes et des dépendances explicites.
Verum va plus loin sur le plan du système de types (les génériques sont de première classe,
les types somme sont natifs, les erreurs sont des valeurs, en mieux).

:::tip{title="Les 5 premières erreurs de compilation que rencontrent les développeurs Go"}
1. **Littéraux de chaîne vs `&Text` (`E400`) :** `"hello"` est de type `Text` ; passez `&"hello"` lorsqu'une fonction attend `&Text`.
2. **Aucune valeur nulle implicite ni `nil` :** initialisez explicitement chaque champ d'enregistrement et modélisez les valeurs absentes avec `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Mots courts réservés (`E071`) :** des noms comme `view`, `checked`, `is` et `match` ne peuvent pas être utilisés comme identifiants de variables locales.
4. **Signatures explicites d'erreurs et de dépendances :** propagez les erreurs avec `?` sur `Result<T, E>` et déclarez les dépendances d'exécution via `using [Logger, Database]` plutôt que par des globales cachées.
5. **Tests et vérification :** placez les fonctions `@test` dans `tests/*.vr` (`verum test`), et exécutez `verum verify` pour prouver les raffinements et les clauses de contrat.
:::

## Démarrage rapide {#quick-start}

Exécutez cet exemple pour comparer les types somme, `Result<T, E>` et le `match` exhaustif de Verum aux retours `(T, error)` de Go :

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Référence rapide {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (type nommé) | `type MyInt is (Int);` (newtype) |
| `[]T`, tranche | `List<T>` — dynamique ; `&[T]` tranche empruntée |
| `[N]T`, tableau | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (avec tampon) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (sans tampon) | le plus proche est `bounded<T>(1)` — la capacité doit être positive |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (expression mot-clé) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | annulation de tâches via `nursery` |
| `defer` | `defer` (identique) ; + `errdefer` pour le nettoyage en cas d'erreur uniquement |
| `panic` / `recover` | `panic` / bloc `recover` dans `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | opérateur `?` |
| `errors.Is` / `errors.As` | filtrage par motif sur les types somme d'erreurs |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | littéral de formatage `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | chemin de module déterminé par la structure des répertoires |
| `unsafe.Pointer` | `&unsafe T` ou `*const Byte` |

---

## Structures et interfaces {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**`implement` explicite** — Verum ne satisfait pas automatiquement les interfaces par
la seule forme de l'ensemble de méthodes. Cela évite les fautes de frappe, documente l'intention et rend
l'outillage nettement plus rapide.

---

## Types somme (ce qui manque à Go) {#sum-types-the-thing-go-lacks}

En Go, les unions étiquetées sont simulées avec des interfaces ou des charges utiles `interface{}`.
En Verum, elles sont de première classe :

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

Le filtrage est **exhaustif** — le compilateur rejette tout `match` non exhaustif.

---

## Goroutines → tâches {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` renvoie un `JoinHandle<T>` (comme un canal Go borné de 1
valeur) sur lequel vous pouvez faire `.await` — récupérant à la fois la valeur et les informations de panique.

### Concurrence structurée {#structured-concurrency}

C'est la plus grande amélioration. `go f()` en Go a une sémantique
« fire-and-forget » ; `nursery` en Verum délimite la durée de vie des tâches :

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garanti : chaque tâche lancée est terminée à ce point.
}
```

Aucune « plomberie de contexte » — l'annulation se propage automatiquement
dans toute la portée de la nursery.

---

## Canaux {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Contrairement à Go, la forme bloquante et la forme suspensive sont des MÉTHODES DIFFÉRENTES —
rien n'est implicitement asynchrone. `send` / `recv` bloquent le thread de la même manière qu'une
opération sur un canal Go bloque une goroutine ; `send_async(v).await` et
`recv_fut().await` sont les formes qui cèdent plutôt la main à l'exécuteur :

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Les constructeurs :

- MPSC — `bounded<T>(N)` borné, `channel<T>()` non borné. Tous deux renvoient
  `(Sender<T>, Receiver<T>)` ; `bounded_channel` et
  `unbounded_channel` sont des alias.
- Diffusion (fan-out) — `broadcast_channel<T>(N)` donne
  `(BroadcastSender<T>, BroadcastReceiver<T>)` ; `tx.subscribe()` délivre
  d'autres récepteurs.
- Usage unique — `oneshot<T>()` donne
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Les erreurs sont des valeurs {#errors-are-values}

Fini `err != nil`. Utilisez `Result<T, E>` :

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file est libéré automatiquement (ce qui le ferme) à la fin de la portée.
```

L'opérateur `?` fait le travail. Pour le nettoyage de ressources qui ne doit pas s'exécuter en cas
d'erreur : `defer`. Nettoyage en cas d'erreur uniquement : `errdefer`.

---

## Types d'erreurs {#error-types}

```go
// Go : typé par chaîne ou type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum : filtrage par motif sur le type somme d'erreurs
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Génériques {#generics}

Les génériques de Go (1.18+) sont proches de ceux de Verum. Différences :

- Syntaxe des contraintes : `T Comparable` → `T: Eq + Ord`.
- Contraintes négatives : `T: Send + !Sync` — aucun équivalent en Go.
- Types de rang supérieur (higher-kinded) : `<F<_>: Functor>` — aucun équivalent en Go.
- Types associés : de première classe en Verum.

---

## Paquets {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implicite — déterminé par le répertoire |
| `import "foo/bar"` | `mount foo.bar` |
| fonctions `init()` | Fonction d'initialisation explicite appelée depuis `main()` (ou `OnceLock<T>` paresseux) |
| `go.mod` | `Verum.toml` (accepte aussi `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / résolution du fichier de verrouillage lors de `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Les cogs (les paquets de Verum) suivent la règle de l'orphelin : une implémentation
doit résider dans le cog qui définit soit le protocole, soit le type qui
l'implémente. Utilisez des enveloppes newtype pour la colle inter-cogs. Les
implémentations qui se chevauchent sans `@specialize` sont rejetées avec
`error<E405>` en mode de cohérence `strict` par défaut ; les implémentations
orphelines sans chevauchement émettent actuellement un avertissement `[coherence]`.

---

## Pas de `nil` {#no-nil}

`nil` n'existe pas. Utilisez `Maybe<T>` pour les valeurs optionnelles :

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Aucun déréférencement de pointeur `nil` par construction.

---

## Performances {#performance}

- **Les références CBGR (budget de conception < 15 ns, généralement quelques
  nanosecondes par vérification)** coûtent à peu près autant qu'une vérification
  de bornes en Go — bien moins cher qu'une incrémentation de compteur de références.
  L'analyse d'échappement élimine entièrement la vérification pour les références
  pouvant être promues en `&checked T`.
- **Binaires natifs via LLVM** avec optimisation agressive — visant la parité
  avec le C natif.
- **Pas de ramasse-miettes.** Gestion mémoire via RAII + CBGR. Aucune pause de GC.
- **`Mutex<T>` repose sur l'OS (futex)** : `core.sync.mutex.Mutex<T>` bloque
  le thread système en cas de contention, avec un faible surcoût sans contention
  et sans attente active. Évitez de conserver un verrou `Mutex<T>` à travers un
  point `.await` ; utilisez des canaux asynchrones (`bounded<T>` / `channel<T>`)
  pour une coordination non bloquante entre tâches.

---

## Outillage {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Prévention statique des courses de données via CBGR, l'exclusivité de `&mut` et `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (suite de linters) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (mesure des phases du compilateur et modèle de coût CBGR statique) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (intégré) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instrumente les compteurs de fonctions ; export de fichier pas encore implémenté) |
| `delve` (débogueur) | `verum dap` (serveur DAP) |

---

## Tests {#testing}

Les primitives de test de Verum vivent dans des attributs, pas dans des conventions de
nommage :

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Les tests basés sur les propriétés sont de première classe — sans code répétitif de `testing/quick`, sans
import de `gopter` :

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Différences notables :

- **Pas de paramètre `t *testing.T`** — les assertions paniquent, l'exécuteur
  intercepte la panique. Le modèle suit la forme de libtest, pas celle de `testing.T`.
- **`@test_case(args…)` plutôt que des boucles tabulées** — chaque ligne
  devient sa propre entrée de test (`name[0]`, `name[1]`, …) afin qu'un échec
  pointe sur le cas exact.
- **Les tests vivent sous `tests/`**, pas à côté du code de production avec un
  suffixe `_test.go`.
- **Sortie CI** : `verum test --format junit | tap | sarif | json`
  est fourni intégré. Pas d'adaptateur de type `gotestsum`.

La référence complète se trouve dans **[Outillage → Tests](/fr/docs/tooling/testing)** ;
le guide pratique **[Tutoriels → Prise en main des tests](/fr/docs/tutorials/testing-walkthrough)**
reprend la boucle pilotée par les tests qu'attend un développeur Go.

---

## Premiers points de friction courants {#common-first-pain-points}

1. **« Pourquoi des protocoles et pas du duck typing ? »** — les blocs `implement` explicites
   rendent l'intention claire et attrapent les fautes de frappe.
2. **« Où est `context.Context` ? »** — utilisez le système de contextes de Verum :
   `using [Logger, Database, Clock]` dans la signature, `provide` chez
   l'appelant. Aucune plomberie.
3. **« Où est `error` comme seconde valeur de retour ? »** — `Result<T, E>`
   est une valeur de retour unique ; `?` assure la propagation d'erreur.
4. **« Pourquoi `Sender<T>` est-il clonable ? »** — les canaux Verum sont MPSC
   (producteurs multiples, consommateur unique) ; clonez l'émetteur, conservez le
   récepteur. Les canaux Go sont MPMC par défaut (un compromis différent).

---

## Voir aussi {#see-also}

- **[Tour d'horizon du langage](/fr/docs/getting-started/tour)**
- **[Types de raffinement](/fr/docs/language/refinement-types)** — des types qui
  assurent la modélisation métier pour vous.
- **[Concurrence structurée](/fr/docs/language/async-concurrency#nursery-structured-concurrency)**
  — ce que Go ajoute via des propositions expérimentales ; Verum l'offre déjà.
