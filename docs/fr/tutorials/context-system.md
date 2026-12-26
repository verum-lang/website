---
sidebar_position: 9
title: "Système de contextes (DI)"
description: "Refactoriser une fonction encombrée de variables globales en un code propre, testable et piloté par les contextes."
locale: "fr"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/fr/docs/tutorials/context-system"
---

# Tutoriel : le système de contextes {#tutorial-context-system}

Le système de contextes de Verum remplace l'état global ambiant, les variables
locales par thread et les frameworks d'injection de dépendances par un mécanisme
**typé, explicite et vérifié à la compilation**.

Ce tutoriel part d'une fonction écrite dans le style « globales implicites » et
la refactorise étape par étape. À la fin, vous disposerez d'une fonction propre
dont toutes les dépendances figurent dans la signature — ainsi que de tests qui
n'ont besoin d'aucun framework de mocking.

**Durée : 30 minutes.**

**Prérequis :** [Hello, World](/fr/docs/getting-started/hello-world).

## Le point de départ — un désordre familier {#the-starting-point-a-familiar-mess}

```verum
// MAUVAIS CODE — à titre illustratif uniquement

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // globales implicites :
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Problèmes :

- **`static mut`** — état implicite, caché de la signature, hostile aux tests.
- **`unsafe`** pour y accéder — le compilateur n'a aucune idée de ce qui se
  passe.
- **`.unwrap()`** — si les globales ne sont pas initialisées, la fonction
  panique à l'exécution.
- **Les tests nécessitent une réinitialisation globale** — chaque test risque
  d'écraser l'état des autres.

Corrigeons cela.

## Étape 1 — Définir les types du domaine et les dépendances {#step-1-define-the-domain-types-and-dependencies}

Commencez par les enregistrements et erreurs du domaine partagés dans toute l'application :

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

Déclarez maintenant `Logger` et `Database` comme protocoles de contexte afin que
l'application puisse fournir une implémentation concrète de chacun (la forme
équivalente `context type Logger is protocol { ... };` possède une sémantique
identique). Notez que `core.context.standard` fournit des contextes génériques
`Logger` et `Database` ; ici, nous définissons des protocoles de contexte
propres au domaine, adaptés aux enregistrements `Order`.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Chaque déclaration fixe le contrat de méthodes d'une implémentation et donne aux
appelants un nom à demander avec `using`. Au point `provide`, le compilateur
vérifie que la valeur fournie implémente bien le protocole sélectionné.

## Étape 2 — Déclarer les dépendances dans la signature {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Plus de globales. Plus de `unsafe`. Plus de `.unwrap()`. La signature de la
fonction dit désormais toute la vérité sur ce dont elle a besoin.

## Étape 3 — Implémenter les contextes {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` est synchrone et retourne un
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Accédez au `Mutex` interne
via `Shared.get()`.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Deux implémentations concrètes — l'une qui journalise sur la console, l'autre
qui stocke les commandes en mémoire. Vous pouvez tout aussi facilement
implémenter `Logger` pour un journal fichier, un gestionnaire syslog ou un puits
qui ignore la sortie.

## Étape 4 — Fournir les implémentations au point d'entrée {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

La forme multi-contexte `provide A = x, B = y { ... }` accepte des liaisons
séparées par des virgules et un bloc obligatoire. Pour un contexte unique, vous
pouvez écrire `provide Logger = logger;` (actif jusqu'à la fin du bloc
englobant), `provide Logger = logger { ... }` ou
`provide Logger = logger in { ... }`. À l'intérieur de cette portée, toute
fonction qui déclare `using [Context]` résout la valeur fournie.

## Étape 5 — Des tests sans framework de mocking {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

Pas de `when(x).thenReturn(y)`. Pas de `@MockBean`. Pas de hiérarchie
d'héritage de fixtures de test. Uniquement des valeurs ordinaires et `provide`.

## Étape 6 — Avancé : contextes négatifs pour les preuves de pureté {#step-6-advanced-negative-contexts-for-purity-proofs}

Les fonctions peuvent **déclarer quels contextes déclarés elles refusent**
d'utiliser à l'aide de `!` :

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

Si `sum` appelle une fonction dont la clause `using` inclut `IO`, le compilateur
la rejette. Chaque nom exclu doit désigner un contexte déclaré dans la portée
(un nom non déclaré est rejeté avec `error<E605>: undefined context`), si bien
qu'une faute de frappe ne peut pas passer silencieusement pour une garantie.
Notez que `IO` ci-dessus est un contexte déclaré par l'application — les
propriétés computationnelles inférées par le compilateur (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) sont suivies séparément et n'apparaissent jamais dans
`using`.

## Étape 7 — Avancé : contextes conditionnels {#step-7-advanced-conditional-contexts}

Activez des fonctionnalités optionnelles au moyen d'indicateurs de compilation :

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

Compilez sans `--features cache` et l'exigence `Cache` disparaît ; compilez avec
`--features cache` et les appelants doivent fournir un `Cache`.

## Étape 8 — Choisir les identités de contexte {#step-8-choose-context-identities}

Supposons qu'une commande doive être écrite dans une base de données primaire et
dans un réplica au cours d'une même opération. Donnez à chaque rôle sa propre
déclaration de contexte et exigez les deux dans la signature de l'opération. Le
fournisseur pourra ainsi connecter chaque rôle à une base de données différente.

Utilisez un alias tel que `Database as db` (ou `db: Database`) pour choisir le
nom local d'une dépendance. Deux alias d'une même déclaration partagent un unique
emplacement à l'exécution.

## Ce que vous avez appris {#what-you-learned}

- Comment **extraire l'état implicite** dans des contextes typés.
- Comment `using [...]` intègre les dépendances à la signature.
- Comment `provide` injecte des implémentations concrètes.
- Comment le système de contextes rend les **tests simples et directs** — il
  suffit de fournir d'autres valeurs.
- Comment les contextes négatifs (`!IO`) excluent certains contextes à la
  compilation.
- Comment les contextes conditionnels (`X if cfg.flag`) offrent une injection de
  dépendances pilotée par indicateurs de fonctionnalité.
- Quand des dépendances indépendantes nécessitent des déclarations de contexte
  distinctes.

## Pour aller plus loin {#where-to-go-next}

- **[language/context-system](/fr/docs/language/context-system)** — la référence
  normative.
- **[language/capability-types](/fr/docs/language/capability-types)** —
  l'atténuation des capacités au niveau des types avec `Database with [Read]`.
- **[`stdlib/context`](/fr/docs/stdlib/context)** — les types `Provider`,
  `Scope` et `ContextError`.
- **[tutorials/async-pipeline](/fr/docs/tutorials/async-pipeline)** — la
  propagation des contextes à travers les frontières asynchrones.
- **[tutorials/http-service](/fr/docs/tutorials/http-service)** — un véritable
  service conçu autour des contextes.
