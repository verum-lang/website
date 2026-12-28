---
sidebar_position: 14
title: "Système de contextes"
description: "Documentation de Verum : Système de contextes."
locale: "fr"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/fr/docs/language/context-system"
---

# Système de contextes {#context-system}

Le système de contextes remplace l'état ambiant — variables globales, variables locales au fil d'exécution, singletons, injection de dépendances « magique » — par des capacités typées et explicitement déclarées.

## Deux niveaux {#two-levels}

Verum propose deux mécanismes d'injection de dépendances complémentaires.

:::info{title="Quels contextes existent déjà"}
Un contexte doit être **déclaré** avant que `using [...]` ne l'accepte — sinon vous obtenez `error<E605>: undefined context`.

Les dix contextes que vous utiliserez dans le code courant sont `Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` (tous dans `core/context/standard.vr`) et `Random` (`core/context/random.vr`). Voir [stdlib → context](/fr/docs/stdlib/context#the-10-standard-contexts).

**D'autres contextes sont disponibles.** Listez leurs déclarations avec :

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Trente-quatre déclarations réparties dans dix fichiers. En plus des dix contextes d'exécution standard (dont `context type Logger is protocol` dans `core/base/log.vr` aux côtés de `context Logger` dans `core/context/standard.vr`) : quatorze contextes de compilation dans `core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`, `SourceMap` — trois pour la différentiation automatique (`AutodiffContext`, `GradientTape`, `GradientAccumulation`), deux pour le calcul distribué (`RdmaContext`, `Supervision`), ainsi que `PrecisionMode`, `ComputeDevice`, `AllocationContext` et `Benchmark`. Ne déclarez les vôtres qu'après avoir consulté cette liste.

Tous les autres noms que vous rencontrerez dans ces pages — `IO`, `Http`, `Store`, `Network` et consorts — sont des contextes **que l'exemple déclare pour lui-même**. Ils sont illustratifs et non fournis : écrire `using [Http]` sans un `context Http { ... }` dans la portée est une erreur. En déclarer un tient en une seule ligne :

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Notez également que `IO` est un nom de contexte dans ces exemples, et non la propriété computationnelle `IO`. Les propriétés (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) sont inférées par le compilateur et n'apparaissent jamais dans une clause `using`.
:::

### Niveau 1 : `@injectable` statique {#level-1-static-injectable}

Injection de dépendances à la compilation sans aucun surcoût à l'exécution.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

L'expression `inject Logger` est résolue à la compilation. Le compilateur parcourt le graphe d'injecteurs, assemble les instances singleton / par requête / transitoires selon la portée, et transmet à `process` la référence `&Logger` déjà construite.

### Niveau 2 : `provide` / `using` dynamique {#level-2-dynamic-provide-using}

Une fonction déclare ses dépendances à l'exécution avec `using`. Un appelant sélectionne l'implémentation avec `provide`. Pour un protocole de contexte, la valeur fournie doit implémenter ce protocole. Un fournisseur générique peut établir cela grâce à sa contrainte déclarée.

Un contexte peut déclarer une opération avec `unsafe fn`. L'appeler ou la prendre comme valeur de fonction exige un bloc `unsafe` ou un corps de fonction `unsafe`. Fournir le contexte avec `provide` maintient cette exigence en vigueur. Les opérations sûres sur le même fournisseur restent appelables depuis du code sûr.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Ici, l'appel interne lit depuis `Mirror`. À la sortie de ce bloc, l'appel suivant lit de nouveau depuis le `Local` externe. Fournir un nombre ou un type doté d'une méthode `read` sans rapport produit une erreur de compilation au niveau de `provide Store`.

Un contexte simple tel que `context Storage { fn read(key: Int) -> Int; }` utilise les méthodes accessibles du fournisseur concret. Le compilateur vérifie chaque méthode requise par rapport aux arguments de type de ce fournisseur, aux permissions du récepteur, aux types de paramètres et de résultat, ainsi qu'aux dépendances déclarées.

Les appels via un alias de contexte utilisent les méthodes sélectionnées au niveau de `provide`. Dans cet exemple, `lookup()` renvoie `12` avant le bloc interne, `22` à l'intérieur et `12` de nouveau après. `scoped_reads()` renvoie `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Un fournisseur peut être une instanciation concrète d'un type générique. Une méthode qui introduit son propre paramètre de type, telle que `echo<T>(value: T) -> T`, peut passer la vérification du code source et échouer à la validation du bytecode lorsqu'elle est installée dans un contexte simple.

Les fournisseurs ont une portée lexicale. `provide Context = value;` dure jusqu'à la fin du bloc englobant ; `provide Context = value in { ... }` ne dure que pour ce corps. Un fournisseur imbriqué masque la valeur externe, qui est restaurée à la sortie, y compris lors d'un retour anticipé. Les fournisseurs en double dans la même portée et les noms de contextes non déclarés sont rejetés.

Une fonction nommée imbriquée déclare ses propres dépendances avec `using [...]` ou installe des fournisseurs dans son propre corps. Un fournisseur actif là où cette fonction est déclarée ne fait pas partie de son contrat. Les appels utilisent le fournisseur actif au site d'appel.

## Choisir entre les deux {#choosing-between-the-two}

| Utiliser `@injectable` statique | Utiliser `provide`/`using` dynamique |
|---------------------------------|--------------------------------------|
| Singletons / backends bien connus | Portée par requête ou sélection à l'exécution |
| Surcoût nul requis | Liaison tardive flexible acceptable |
| Protocoles avec une seule instance sensée | Protocoles avec plusieurs instances viables |

Vous pouvez les combiner. Un contexte `Database` peut être fourni dynamiquement par requête ; un contexte `Metrics` peut être un singleton à la compilation.

## Syntaxe de la clause de contexte {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // contextes requis
fn f_neg() using [A, !Network] { /* ... */ }       // A requis, Network interdit
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // conditionnel
fn f_tr()  using [A.readonly()] { /* ... */ }      // capacité transformée
fn f_als() using [A as primary] { /* ... */ }      // aliasé
fn f_nam() using [db: Database] { /* ... */ }      // nommé (liaison d'identifiant)
```

La grammaire complète autorise cinq types d'éléments dans une liste de contextes :

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OU  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Contextes négatifs {#negative-contexts}

`!Ctx` signifie « cette fonction ne peut pas utiliser `Ctx`, et rien de ce qu'elle appelle non plus ». Une fonction qui déclare `using [!Ctx]` et en appelle une autre dont la clause `using` inclut `Ctx` enfreint le contrat, et le compilateur le signale :

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Ce que le compilateur fait de cela"}
C'est une **erreur**, et la compilation échoue. `[context] unresolved_policy` dans `Verum.toml` (ou le nom historique en minuscules `verum.toml`) contrôle la sévérité :

| `unresolved_policy` | code de sortie | diagnostic | message |
|---|---|---|---|
| absent (par défaut) | non nul | erreur | affiché |
| `"error"` | non nul | erreur | affiché |
| `"warn"` | 0 | avertissement | affiché |
| `"allow"` | 0 | aucun | silencieux |

L'exclusion désigne également un vrai contexte : `using [!Databse]` produit `error<E605>: undefined context`, et non une opération sans effet silencieuse, afin qu'une faute de frappe ne puisse pas être prise pour une garantie.
:::

Les contextes négatifs excluent des contextes d'exécution déclarés (comme `Network` ou `Database`) ; ils ne constituent **pas** un substitut à la pureté à la compilation. Marquez les fonctions sans effets de bord avec `pure fn` (une propriété de calcul à la compilation), et utilisez les groupes de contextes négatifs pour interdire des dépendances d'exécution injectées spécifiques :

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Groupes de contextes {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Les groupes ne sont que des listes nommées. Ils se composent.

### Contextes transformés {#transformed-contexts}

Une entrée `using` peut appeler des méthodes sur le contexte, et le corps de la fonction voit alors le RÉSULTAT de ces appels plutôt que le contexte tel qu'il a été fourni :

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Chaque segment est une méthode ordinaire sur le contexte, et c'est littéralement ainsi qu'il s'abaisse : le compilateur récupère le contexte fourni, appelle la méthode nommée dessus, et installe le résultat comme contexte pour le corps. Les segments s'enchaînent de gauche à droite :

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Il n'existe pas de liste fixe de noms de transformations — tout ce que le contexte déclare peut être utilisé. Ce que signifie une transformation dépend donc du contexte qui la déclare : `readonly()` ci-dessus renvoie un `Store` dont le `write` est sans effet ou déclenche une panique, et le langage ne fait pas appliquer cette promesse pour vous.

:::info{title="Les méthodes de contexte sont vérifiées à la compilation"}
Appeler une méthode que le contexte ne déclare pas est refusé à la compilation avec `error<E606>` :

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Contextes nommés et aliasés {#named-and-aliased-contexts}

Une exigence écrite sous la forme `Database as db` ou `db: Database` lie le nom local `db`. Les appels via ce nom utilisent le fournisseur enregistré pour la déclaration de contexte sélectionnée.

Deux alias d'une même déclaration pointent vers le même emplacement à l'exécution. Pour fournir simultanément des fournisseurs indépendants, déclarez un contexte pour chaque rôle. Un `provide` imbriqué pour la même déclaration remplace temporairement son fournisseur et restaure la liaison externe à la sortie de la portée.

### Contextes conditionnels (indicateurs de fonctionnalités) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

À l'intérieur de `using [...]`, `cfg.<flag>` est une condition de compilation
adossée à `[features]` dans `Verum.toml` ; à l'intérieur des corps de fonctions,
utilisez `@cfg(feature = "...")` (voir
[Attributs → Compilation conditionnelle](/fr/docs/language/attributes#conditional-compilation-cfg)).
Compiler avec `--features analytics_enabled` active la capacité
conditionnelle ; sans cela, le contexte n'est ni requis ni émis.

La condition peut aussi être :

- `identifier` — une constante à la compilation.
- `cfg.identifier` — une fonctionnalité de compilation.
- `platform.linux`, `platform.windows`, etc. — la plateforme cible.
- `T: Bound` — une condition de contrainte de type.
- Toute combinaison booléenne de ces formes avec `&&`, `||`, `!`, `(…)`.

## Propagation à travers les frontières asynchrones {#propagation-across-async-boundaries}

Les piles de contextes sont **locales à la tâche**. La concurrence asynchrone et structurée les préserve :

- **`spawn`** clone la pile de contextes du parent.
- **`.await`** préserve la pile à travers la suspension.
- **`for await`** dans un générateur préserve les piles à chaque production (`yield`).
- **`nursery`** hérite des piles dans les tâches enfants.
- **L'envoi/réception sur canal (`send`/`recv`)** ne propage *pas* les contextes — les canaux sont des tuyaux de données, pas des tuyaux de capacités.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // hérite de Database + Logger
        primary_flow(req).await
    }
}
```

## Protocoles de contexte {#context-protocols}

Un `context protocol` est à la fois un protocole (des types l'implémentent) et un contexte (des fonctions le demandent). C'est ce double rôle qui permet à `Logger` d'apparaître aussi bien dans `implement Logger for Console {}` que dans `using [Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

La forme équivalente de définition de type est `context type Clock is protocol { ... };`. Les deux formes préservent les mêmes paramètres génériques, types associés, contraintes et contrats de méthodes de contexte. Un simple enregistrement de contexte n'est pas un protocole et ne peut pas figurer comme protocole dans une déclaration `implement` ; inversement, un simple protocole de contrainte déclaré sans `context` ne peut pas être demandé dans une clause `using [...]`. Les méthodes de protocole de contexte peuvent également être liées comme valeurs de méthode autant qu'appelées directement.

Un `mount` renommé conserve l'identité du protocole sélectionné. Les appels via sa liaison `using` vérifient les types d'arguments et de résultat déclarés, y compris tout contexte supplémentaire requis par la méthode. Importer un type n'importe pas non plus les types ou contextes utilisés par ses champs ; importez explicitement avec `mount` chaque nom que vous utilisez dans votre propre code source.

## Méta-contextes — le miroir à la compilation {#meta-contexts-the-compile-time-mirror}

Le système de contextes s'étend à la programmation à la compilation : les fonctions `meta fn` déclarent leurs capacités avec la **même syntaxe `using [...]`** que les fonctions d'exécution, mais les contextes sont fournis par le compilateur et s'exécutent à la compilation sans aucun coût à l'exécution.

```verum
// Contexte d'exécution — fournisseur explicite au site d'appel
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Méta-contexte — le fournisseur est le compilateur, implicite
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Quatorze contextes propres à la méta-programmation sont livrés avec le langage : `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`. Les groupes composites comme `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` reflètent le motif `using WebRequest = [...]` des contextes d'exécution. Consultez **[stdlib → meta](/fr/docs/stdlib/meta)** pour la surface complète de l'API.

## Où les contextes sont effacés {#where-contexts-are-erased}

Les contextes fournis statiquement (via `@injectable` avec résolution à la compilation, ou `provide` dans un graphe d'appels monomorphe) sont **entièrement effacés** — le code généré appelle directement la fonction concrète.

Les contextes fournis dynamiquement coûtent un chargement de pointeur depuis le stockage local à la tâche par accès (~5–30 ns).

## Ce que les contextes ne sont *pas* : une alternative délibérée aux effets algébriques {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Le système de contextes de Verum est une **injection de dépendances basée sur les capacités**, et non un système d'effets algébriques. Cette distinction relève d'un choix de conception délibéré et mérite d'être expliquée, car les deux mécanismes sont souvent confondus.

### La tradition des systèmes d'effets {#the-effect-system-tradition}

Dans des langages comme **Koka**, **Effekt**, **Eff**, **Frank** et **OCaml 5**, toute interaction avec le monde extérieur (journalisation, E/S, non-déterminisme, état mutable, exceptions) est modélisée comme une *opération d'effet* qu'un *gestionnaire* englobant interprète. Les gestionnaires peuvent reprendre le calcul suspendu avec une valeur, l'interrompre, l'exécuter plusieurs fois (ce qui permet la recherche non déterministe), ou se composer avec d'autres gestionnaires pour empiler des interprétations. Cela réunit l'injection de dépendances, la gestion des exceptions, les coroutines, les générateurs, l'état transactionnel et la programmation logique en un seul mécanisme élégant.

```koka
// Koka — Logger comme effet algébrique
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // ceci peut suspendre !
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // le gestionnaire choisit quoi faire
  }
  greet("world")
}
```

### Pourquoi Verum ne fait pas cela {#why-verum-does-not-do-this}

Les opérations d'effets ne sont pas des appels de fonction ordinaires. Une opération peut en principe capturer sa propre continuation, de sorte que chaque site d'appel doit être compilé comme si un changement de pile pouvait se produire. La transformation par passage de preuves de Koka, le style par passage de capacités d'Effekt et le moteur d'exécution à fibres d'OCaml 5 réduisent tous ce coût, mais le prix de la machinerie complète des effets est payé même par les opérations qui ne reprennent jamais réellement.

L'observation empirique qui a guidé la conception de Verum : dans le code réel, **l'écrasante majorité des opérations « à effets » relèvent de la simple injection de dépendances.** « Donne-moi un `Logger`. » « Donne-moi une `Database`. » « Donne-moi une `Clock`. » Ces appels ne veulent pas capturer leur continuation. Ils veulent une distribution via table virtuelle (vtable) et un moyen d'être simulés dans les tests.

### Le compromis que fait Verum {#the-tradeoff-verum-makes}

Le système de contextes de Verum répond à ce cas courant par un mécanisme que tout programmeur système comprend déjà :

| Dimension                 | Effets algébriques (Koka, Effekt, OCaml 5)    | Contextes Verum (`using [...]`)                          |
|---------------------------|-----------------------------------------------|----------------------------------------------------------|
| **Puissance**             | Les gestionnaires peuvent `resume`, `abort`, multi-shot | Simple appel virtuel ; aucune reprise          |
| **Compilation**           | Passage de preuves / CPS / changement de pile par fibres | Appel via vtable sur le stockage local à la tâche |
| **Coût par appel**        | Des dizaines de nanosecondes même pour des ops triviales | ~5–30 ns dynamique, nul lorsque monomorphisé   |
| **Modèle de coût**        | Toute opération à effet peut suspendre        | Coût d'un appel de fonction, indépendant du nombre d'ops |
| **Tests**                 | Remplacer le gestionnaire                     | Remplacer le fournisseur (`provide X = mock`)            |
| **Interaction async**     | Les effets englobent l'async                  | L'async est orthogonal aux contextes, composition propre |
| **Modèle mental**         | Apprendre l'algèbre des gestionnaires / monades libres | « C'est de l'injection de dépendances intégrée au langage » |

Pour les **5 % de cas** où la réinterprétation *est* l'objectif — recherche non déterministe, programmation probabiliste, analyseurs à retour arrière, recherche de preuves — Verum propose la méta-programmation, les combinateurs de tactiques et des continuations explicites (`async`/`await`, générateurs de style coroutine). Aucun d'eux n'impose un coût à l'exécution à toutes les fonctions du programme.

### Ce que cela signifie en pratique {#what-this-means-in-practice}

- **Un appel `Logger.info` est un appel via vtable**, pas un point de suspension.
- **Les fournisseurs de contextes se composent par portée lexicale**, pas par empilement de gestionnaires.
- **Ajouter un contexte à la signature d'une fonction ne change pas son ABI** au-delà de l'ajout d'une exigence de capacité ; le chemin de code généré conserve la même forme.
- **L'injection de dépendances à la compilation et à l'exécution partagent une même surface** — `using [...]` pour les deux. Les systèmes d'effets n'unifient pas ainsi la méta-programmation à la compilation et l'injection à l'exécution.

Si vous venez de Koka ou d'OCaml 5, l'ajustement mental est le suivant : **les contextes de Verum en font moins par conception.** Vous perdez `resume`. Vous gagnez un modèle de coût qui reste plat à mesure que votre programme grandit, la possibilité de transmettre une pile de contextes à un `spawn` et de la voir fonctionner immédiatement, ainsi que toute l'algèbre de l'injection de dépendances sans le cérémonial des frameworks que doivent superposer les langages dépourvus de mécanisme d'injection natif.

## Grammaire {#grammar}

D'après la [référence de grammaire](/fr/docs/reference/grammar-ebnf) :

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Exemple commenté — câbler un service web {#worked-example-wiring-a-web-service}

Un point d'entrée de haut niveau typique installe chaque contexte une seule fois. Celui-ci est une esquisse structurelle, et non un programme autonome : `ConsoleLogger`, `PrometheusMetrics`, `HttpServer`, `Request`/`Response` et `ok_response` sont fournis par l'application — `core` livre `PgConfig`, `PgAdapter`, `LogLevel` et `SystemClock` (via `core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

La forme multi-`provide` prend des liaisons séparées par des virgules et un bloc OBLIGATOIRE — les liaisons sont dans la portée pour ce bloc et rien d'autre. Une liaison unique peut utiliser `provide X = v;` pour s'appliquer jusqu'à la fin de la portée englobante, ou `provide X = v { ... }`.

La fonction `handle` déclare dans sa signature chaque capacité dont elle a besoin. Appeler une opération de contexte ou une fonction exigeant un contexte sans déclarer la capacité requise (ni la fournir via `provide`) est refusé avec `error<E613>: context 'Database' used but not declared in function signature`.

L'obligation se propage. Appeler `handle(req)` depuis une fonction qui ne déclare aucun contexte est refusé :

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Déclarer un *autre* contexte n'y satisfait pas non plus — la vérification compare les noms, et non la simple présence d'une clause `using`. Ainsi, une exigence ne peut pas se perdre en enveloppant l'appel dans une fonction, ce que doit garantir « aucun état caché » pour avoir de la valeur.

Les tests remplacent par un simulacre (mock) :

```verum
@test
async fn test_handler() {
    // Plusieurs contextes à la fois : liaisons séparées par des virgules, UN SEUL bloc.
    // `in` délimite une liaison UNIQUE et ne s'enchaîne pas.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Lesquels de ces quatre sont fournis, et lesquels vous écrivez"}
`core/` fournit les contextes d'exécution standard — `Logger`, `Clock`, `Database`, `Metrics` et cinq autres dans `core/context/standard.vr`, plus `Random` dans `core/context/random.vr` (avec 24 autres contextes métier et méta dans le reste de `core/`) — ainsi que l'un des simulacres de test ci-dessus : `NullLogger` (`core/base/log.vr`). Les trois autres sont à définir par vos soins selon le schéma de votre application :

```verum
// Les trois que l'exemple substitue sont déclarés par le test, pas par core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Aucun framework de simulation. Aucun conteneur d'injection. Les contextes sont
des interfaces de capacités déclarées (et non des types de valeur ordinaires) ;
`provide` lie une implémentation concrète pour une portée lexicale, et le
compilateur vérifie le reste.

Implémentation complète dans [Tutoriel sur le service HTTP](/fr/docs/tutorials/http-service).

## Voir aussi {#see-also}

- **[Stdlib → context](/fr/docs/stdlib/context)** — les types `Provider`, `Scope` et `ContextError`.
- **[Asynchrone et concurrence](/fr/docs/language/async-concurrency)** — comment les contextes circulent entre les tâches.
- **[Architecture → environnement d'exécution (θ+)](/fr/docs/architecture/execution-environment)** — comment le contexte interagit avec la mémoire / la récupération / la concurrence.
- **[Architecture → niveaux d'exécution](/fr/docs/architecture/runtime-tiers)** — comment l'environnement d'exécution implémente le stockage local aux tâches.
- **[Tutoriel sur le service HTTP](/fr/docs/tutorials/http-service)** — injection de contextes de bout en bout et tests avec simulacres dans un service HTTP.
- **[Livre de recettes → état partagé](/fr/docs/cookbook/shared-state)** — quand un contexte enveloppé dans un `Mutex` est la bonne forme.
