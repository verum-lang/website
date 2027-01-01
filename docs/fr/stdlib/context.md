---
sidebar_position: 1
title: context
description: "Portées, fournisseurs, couches, 10 contextes standard, propagation asynchrone — le versant d'exécution de using / provide."
status: partial
status_detail: "La conformité dans l’interpréteur couvre core.context.{scope,error,provider,random,standard,mod} (avec certains cas de provider et mod vérifiés sur les deux niveaux) ; la composition de couches est abaissée par le compilateur et testée dans la suite de conformité du langage."
locale: "fr"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/fr/docs/stdlib/context"
---

# `core.context` — Primitives d'injection de dépendances {#core-context-dependency-injection-primitives}

Le versant d'exécution du système de contextes au niveau du langage. Les
utilisateurs interagissent via `using [...]` et `provide ... = ... in { ... }` ;
les types présentés ici sont ceux vers lesquels le compilateur abaisse ces
constructions, accompagnés d'une API typée pour construire des fournisseurs,
des couches et des portées.

Le module chapeau (`core.context`, Anneau 3) réexporte les portées, les fournisseurs, les erreurs de contexte et les types de contextes standard. La composition des couches est gérée par le compilateur.

### Découpage en anneaux : Anneau 0.5 vs Anneau 3 {#ring-layering-ring-0-5-vs-ring-3}

La bibliothèque standard sépare le contrat `Random` sans dépendances des autres contextes standard afin que les modules d’anneaux inférieurs puissent exiger de l’aléatoire sans créer de dépendance ascendante :

| Module | Anneau | Dépendances | Contenu |
|---|---|---|---|
| `core.context.random` | **Anneau 0.5 (`contract`)** | Types fondamentaux uniquement (`Int`, `Float`, `Bool`, `List<Byte>`) | Contrat de contexte `Random`. Permet aux modules de l’anneau 2 (tels que `core.math`) de déclarer `using [Random]`. |
| `core.context` / `core.context.standard` | **Anneau 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, les 9 contextes standard dépendant de la plateforme, ainsi qu’une réexportation de `Random` depuis `core.context.random`. |

Voir **[Langage → système de contextes](/fr/docs/language/context-system)**
pour le guide orienté utilisateur. Pour les méta-contextes à la compilation,
voir **[stdlib → meta](/fr/docs/stdlib/meta)**.

## Statut du module {#module-status}

La prise en charge des contextes est partielle. Une fonction de rappel avec
portée s'exécute de manière synchrone. Le compilateur peut rejeter une fonction
de rappel s'il ne peut pas établir que chaque appel et chaque nettoyage dans son
corps se termine sans suspendre. Cela inclut certains chemins de signalement
d'erreurs.

Un fournisseur peut également être rejeté si le compilateur ne peut pas établir
la durée de vie des références stockées après une écriture. Conservez les
lectures via `get_ref()` à l'intérieur de la durée de vie de la valeur en cache
courante.

## Démarrage rapide {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Deux niveaux d'injection de dépendances {#two-levels-of-di}

| Niveau | Résolution | Surcoût | Cas d'usage |
|---|---|---|---|
| **Statique** (`@injectable` / `inject`) | à la compilation | 0 ns | singletons, backends bien connus |
| **Dynamique** (`context Name` / `provide` / `using`) | emplacements locaux à la tâche | ~2–30 ns | à portée de requête, liaison tardive, simulable en test |

### Choisir l’injection de dépendances statique ou dynamique {#choosing-di-mode}

- Optez pour **`context` dynamique + `using [...]` + `provide`** dès que les tests remplacent l’implémentation par des simulacres (*fakes*/*mocks*), lorsque l’état est rattaché à une requête ou une tâche, ou lorsque le code de bibliothèque doit rester découplé des implémentations concrètes.
- Optez pour **`@injectable` statique + `inject`** pour les singletons à l’échelle du processus (pools de connexions, instantanés de configuration, registres de métriques) où la résolution à la compilation et un surcoût de 0 ns comptent davantage que la substitution par requête.
- Pour les mécanismes d’emplacements locaux au thread et à la tâche sous-jacents à `using [...]`, voir [`core.runtime.ctx_bridge`](./runtime.md).

### Statique — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — résolu à la compilation
}
```

### Dynamique — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Portées (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // une instance par programme
    | Request       // une instance par arbre de tâches
    | Transient;    // nouvelle instance par site d'injection
```

### Règles de hiérarchie des portées {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>durée de vie la plus longue · un par programme</i>"]
    R["<b>Request</b><br/><i>un par arbre de tâches</i>"]
    T["<b>Transient</b><br/><i>nouveau par site d'injection</i>"]
    S --> R --> T
```

Une portée ne peut dépendre que de portées de durée de vie égale ou supérieure :

| Portée dépendante | Peut dépendre de |
|-----------------|---------------|
| `Singleton` | `Singleton` uniquement |
| `Request` | `Singleton`, `Request` |
| `Transient` | toutes |

Enfreindre cette règle est une erreur à la compilation. `ScopeViolation`
ci-dessous est une variante de `ContextError` à l'exécution, distincte des codes
de diagnostic du compilateur.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Enregistrement de suivi de profondeur à l'exécution pour l'imbrication lexicale
// `provide ... in { ... }`. `root()` est à la profondeur 0 ; `enter()` renvoie une
// NOUVELLE portée à depth+1 (sans muter le récepteur).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // depth 0, parent 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // profondeur parente (pour le nettoyage LIFO)
}
```

---

## Type d'erreur (`error.vr`) {#error-type-error-vr}

Les cinq variantes ont des champs publics. Appelez `message()` pour obtenir
une description d'une erreur. `ContextError` implémente `Display`, `Debug`,
`PartialEq` et `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` est le type d'erreur **à l'exécution** (renvoyé/propagé lorsqu'un
contexte ne peut pas être résolu ou fourni) :

| Variante | Cas d'occurrence |
|---|---|
| `NotFound` | contexte absent de l'environnement courant |
| `NotProvided` | `using [X]` déclaré mais aucun `provide X` n'a atteint cet appel |
| `TypeMismatch` | le type de la valeur fournie ne correspond pas au type de contexte déclaré |
| `CircularDependency` | le graphe de dépendances entre fournisseurs contient un cycle |
| `ScopeViolation` | une portée plus longue dépend d'une portée plus courte |

Celles-ci sont distinctes des codes de diagnostic **à la compilation** que le
vérificateur de types émet pour l'analyse statique `@injectable` / `using` (dans
`crates/verum_types`) : **E611** (directe) et **E609** (transitive) pour les
violations de *contexte négatif* `!Ctx`, **E608** (un contexte exclu est
utilisé) et **E808** (double `provide` pour le même contexte dans une seule
portée). Ces codes sont ceux de `crates/verum_error/src/registry.rs`, qui fait
autorité. Il n'existe pas de correspondance 1:1 entre les variantes de
`ContextError` à l'exécution et ces codes à la compilation — ils vivent à des
couches différentes.

---

## Fournisseurs (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — fabrique paresseuse avec mise en cache {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // créer à partir d'une fabrique
    fn of(value: T) -> Self;              // créer à partir d'une valeur précalculée
    fn get(@noescape &mut self) -> T;     // résoudre (paresseux ; met le résultat en cache)
    fn get_ref(&mut self) -> &T;          // résoudre + emprunter sans cloner
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Composition fonctorielle / monadique (stricte : résout self, puis applique f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — alias de compatibilité {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` est un alias de type public pour `Provider<T>` réexporté à la fois depuis `core.context.provider` et depuis le module chapeau `core.context`. Il expose exactement la même API de fabrique, de mise en cache et de réinitialisation que `Provider<T>`.

`reset()` marque le fournisseur comme non résolu. Pour `Provider.new(factory)`,
il libère la valeur mise en cache et la lecture suivante appelle de nouveau la
fabrique. Pour `Provider.of(value)`, il conserve la valeur fournie et la
lecture suivante la marque à nouveau comme résolue. `get()` renvoie un clone
détenu en propre. Une valeur empruntée via `get_ref()` doit avoir fini d'être
utilisée avant que le fournisseur puisse être réinitialisé.

`map` / `flat_map` sont **stricts** (*eager*) : ils résolvent `self` (en
exécutant sa fabrique) et appliquent `f` immédiatement, renvoyant un
`Provider<U>` déjà résolu. Une variante paresseuse qui diffère `f` jusqu'au
premier accès au fournisseur dérivé nécessite des fermetures capturant
l'environnement et n'est pas disponible.

### `ScopedProvider<T>` — fournit et nettoie dans une portée {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // installe la valeur pour la durée de body
    // Corps faillible : l'emplacement est dépilé AVANT que le Result soit renvoyé,
    // de sorte que le nettoyage a lieu sur Ok comme sur Err (sûr pour propager avec `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Utilisez `ScopedProvider.new` pour construire une liaison. Les exécutions
imbriquées masquent temporairement la valeur englobante dans le même
emplacement. Le parent redevient visible lorsque la fonction de rappel
retourne, produit une erreur ou déroule la pile. Le pont d'emplacements
transporte un mot machine. Utilisez des charges utiles entières et récupérez
chaque valeur avec le type utilisé pour la fournir. Le transfert général de
propriété d'objets via cette interface n'est pas pris en charge.

### Accesseurs d'exécution {#runtime-accessors}

Voici ce que le compilateur émet pour des appels tels que `Logger.info(...)`
dans `using [Logger]` :

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // lecture d'emplacement en O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

Le pont de contextes du langage utilise des emplacements d'exécution. Les
applications qui construisent explicitement un
`core.runtime.env.CapabilityContext` disposent de leur propre table de liaisons.

---

## `Layer` — câblage déclaratif (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Les couches regroupent plusieurs liaisons `provide` pour un assemblage modulaire
de l'application. Le compilateur résout les dépendances inter-couches et génère
un ordre d'initialisation optimal.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Les noms de couches appartiennent à l'application, les contextes à la bibliothèque"}
`core/context/standard.vr` déclare neuf contextes — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — et
`layer` est une vraie syntaxe (`grammar/verum.ebnf`, `layer_def`). Ce que
l'exemple y lie vous appartient : `QueryExecutor`, `Migrations`,
`PrometheusMetrics` et `ConsoleLogger` ne sont pas dans `core/`, et une couche
est précisément l'endroit où nommer les vôtres.

```verum
// Déclarés par l'application, pas par core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Composez avec `+` (de gauche à droite ; le compilateur résout l'ordre des
dépendances et détecte les cycles à la compilation) :

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // déploie chaque `provide` dans l'ordre des dépendances
    run_server();
}
```

:::note{title="Module purement documentaire"}
`core/context/layer.vr` ne livre **aucun type Verum** — `layer { … }` et
`layer A = B + C;` sont des constructions du *compilateur* (grammaire
`layer_def` / `layer_expr`), abaissées dans `crates/verum_compiler`. Il n'y a
pas de type constructeur `Layer.new().with_singleton(...).run(...)` à
l'exécution dans la bibliothèque standard ; aucun constructeur `Layer` au niveau des
valeurs n'est fourni actuellement (voir
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## Les 10 contextes standard {#the-10-standard-contexts}

Tous les dix sont déclarés en tant que contextes injectables purs
(`public context Name { ... }`, sans paramètre `self` — distincts des
déclarations `context protocol` à double nature). Chacun suit le même schéma :
déclarez avec `using [Name]`, fournissez avec `provide Name = impl`.

Neuf sont déclarés dans `core/context/standard.vr` ; `Random` réside dans
`core/context/random.vr`.

### `Logger` — journalisation structurée (9 méthodes) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` est la sévérité de journalisation du système de contextes
(`Trace | Debug | Info | Warn | Error | Fatal`, implémentant `PartialEq`,
`Eq`, `Ord`, `Clone`, `Copy`, `Debug` et `Display`) — distincte de
`core.base.log.LogLevel` (qui n'a pas `Fatal`). La duplication est
intentionnelle : publics différents, ensembles de variantes différents.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // inverse de severity()
}
```

`from_severity` effectue un aller-retour exact avec `severity()` sur `0..=5`
(`from_severity(l.severity()) == Some(l)`), et renvoie `Maybe.None` pour tout
ordinal hors plage — pratique pour sérialiser un niveau sous forme d'ordinal
(par exemple une étiquette Prometheus).

`ContextLogRecord` porte les métadonnées structurées pour `Logger.log_record` et implémente `Debug` et `Display` :

| Champ | Type | Description |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Niveau de sévérité (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Message de journal lisible par l’humain. |
| `target` | `public target: Text` | Étiquette de cible du sous-système ou du module. |
| `timestamp` | `public timestamp: SystemTime` | Horodatage d’horloge murale de l’enregistrement. |
| `fields` | `public fields: List<(Text, Text)>` | Paires clé–valeur ordonnées attachées à l’entrée de journal. |

### `Database` — accès relationnel (6 méthodes) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` et `QueryResult` transportent les résultats de requêtes tabulaires (tous deux implémentent `Debug` et `Display`) :

| Type | Membre | Signature / Type | Description |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Noms des colonnes dans l’ordre du résultat. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Valeurs des cellules (`Maybe.None` représente SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Emprunte la valeur de la première colonne correspondant à `column`, ou `Maybe.None` si elle est absente ou `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Emprunte la valeur à `index`, ou `Maybe.None` si hors limites ou `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Lignes matérialisées renvoyées par `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Nombre de lignes modifiées par l’instruction. |

### `Auth` — authentification et autorisation (4 méthodes) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` décrit le principal authentifié (implémente `Debug` et `Display`) :

| Membre | Signature / Type | Description |
|---|---|---|
| `id` | `public id: Text` | Identifiant stable du principal. |
| `name` | `public name: Text` | Nom d’affichage de l’utilisateur authentifié. |
| `roles` | `public roles: List<Text>` | Rôles d’autorisation attribués. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Renvoie `true` si `roles` contient `role`. |

### `Config` — configuration applicative (5 méthodes) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — mise en cache clé-valeur (5 méthodes) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — compteurs, jauges, histogrammes (5 méthodes) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — traçage distribué (5 méthodes) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — temps testable (3 méthodes) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Simulable : dans les tests, `provide Clock = FakeClock.at(epoch())`.

### `Random` — aléatoire testable (5 méthodes, Anneau 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Défini dans `core.context.random` (Anneau 0.5) afin que les bibliothèques numériques d’anneaux inférieurs puissent dépendre de `Random` sans importer `core.time` ni `core.io` ; réexporté par `core.context.standard` et `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — opérations sur fichiers testables (8 méthodes) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Règles de propagation asynchrone {#async-propagation-rules}

Lorsqu'une tâche est engendrée ou suspendue, qu'advient-il de sa pile de
contextes ?

| Événement | Comportement |
|---|---|
| `spawn task` | l'enfant clone la pile de contextes du parent |
| `.await` | pile de contextes préservée au travers de la suspension |
| `yield` / reprise de générateur | pile instantanée capturée au yield, restaurée à la reprise |
| `send` / `recv` sur canal | **aucune** propagation — les canaux sont des tuyaux de données |
| `nursery { spawn ... }` | chaque enfant hérite de la pile de la pépinière (*nursery*) |
| `provide X = v in { ... }` | `v` installé pour le bloc, délié à la sortie |

Implémenté dans `runtime.ctx_bridge` via `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Contextes négatifs et transformés {#negative-and-transformed-contexts}

Formes avancées de `using [...]` :

```verum
// Négatif — interdire explicitement les E/S dans cette portée
fn pure_compute() using [!IO] { ... }

// Transformé — atténuer les capacités
fn audit() using [Database.readonly()] { ... }

// Conditionnel — demandé uniquement si un drapeau cfg est activé
fn optionally_log() using [Logger if cfg.debug] { ... }

// Aliasé — plusieurs contextes du même type
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Les contextes négatifs sont appliqués à la compilation : une fonction qui
déclare `using [!IO]` ne peut appeler transitivement aucune fonction dont la
clause `using` inclut `IO`. Les violations produisent **E611** (directe) ou
**E609** (transitive).

---

## Fonctionnement interne de `CapabilityContext` {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` détient une table pour les emplacements
numérotés et une seconde table indexée par `TypeId`. Chaque entrée emprunte un
`CapabilityLoan` typé. Le détenteur et sa valeur d'origine doivent rester
vivants tout au long de toutes les lectures.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Sémantique de bifurcation (*fork*) {#fork-semantics}

`parent.fork()` copie les deux tables. L'appel à `provide(&loan)` sur l'enfant
renvoie un enfant muni de la nouvelle liaison. `get<T>()` lit une entrée
dynamique typée, et `get_slot<T>(slot)` lit une entrée installée avec
`set_slot`. Un type demandé incompatible produit `Maybe.None`. Le parent
conserve ses propres liaisons. Un [exemple concret](/fr/docs/stdlib/runtime#execution-environment-runtime-env)
lit deux quotas différents à travers le parent et l'enfant.

---

## Références croisées {#cross-references}

- **[Langage → système de contextes](/fr/docs/language/context-system)** — surface au niveau utilisateur.
- **[Langage → système de contextes → méta-contextes](/fr/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — miroir à la compilation.
- **[Stdlib → meta](/fr/docs/stdlib/meta)** — les 14 méta-contextes de capacité.
- **[Stdlib → runtime](/fr/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Architecture → environnement d'exécution](/fr/docs/architecture/execution-environment)** — comment les quatre piliers se composent.
