---
sidebar_position: 9
title: Système de contextes (DI)
description: Refactoriser une fonction pleine de variables globales en code propre, testable et piloté par les contextes.
locale: "fr"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/fr/docs/tutorials/context-system"
---

# Tutoriel : Système de contextes {#tutorial-context-system}

Le système de contextes de Verum remplace la soupe habituelle d’état global,
de variables locales aux threads et de frameworks d’injection de dépendances par
un mécanisme **typé, explicite et vérifié à la compilation**.

Ce tutoriel part d’une fonction écrite dans le style des « variables globales
implicites » et la refactorise étape par étape. À la fin, vous disposerez d’une
fonction propre dont toutes les dépendances figurent dans la signature — et de
tests qui ne nécessitent aucun framework de simulation (mock).

**Durée : 30 minutes.**

**Prérequis :** [Hello, World](/fr/docs/getting-started/hello-world).

## Le point de départ — un fouillis familier {#the-starting-point-a-familiar-mess}

```verum
// MAUVAIS CODE — à titre purement illustratif

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // variables globales implicites :
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Problèmes :

- **`static mut`** — état implicite, caché de la signature, hostile aux tests.
- **`unsafe`** pour y accéder — le compilateur n’a aucune idée de ce qui se passe.
- **`.unwrap()`** — si les variables globales ne sont pas initialisées, la
  fonction panique à l’exécution.
- **Les tests exigent une réinitialisation globale** — chaque test risque
  d’écraser l’état des autres.

Corrigeons cela.

## Étape 1 — Identifier les dépendances {#step-1-identify-the-dependencies}

Déclarez `Logger` et `Database` comme des protocoles de contexte afin que
l’application puisse fournir une implémentation concrète de chacun.

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Chaque déclaration donne à une implémentation son contrat de méthodes et
fournit aux appelants un nom à demander via `using`. Au niveau de `provide`, le
compilateur vérifie que la valeur fournie implémente le protocole sélectionné.

## Étape 2 — Déclarer les dépendances dans la signature {#step-2-declare-the-dependencies-in-the-signature}

```verum
fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order  = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let total  = order.items.iter()
        .map(|i| i.price * i.quantity)
        .sum();
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Plus de variables globales. Plus d’`unsafe`. Plus de `.unwrap()`. La signature de
la fonction dit désormais toute la vérité sur ce dont elle a besoin.

## Étape 3 — Implémenter les contextes {#step-3-implement-the-contexts}

```verum
type ConsoleLogger is { prefix: Text };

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

type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        self.orders.lock().await.get(&id).cloned()
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        self.orders.lock().await.insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Deux implémentations concrètes — l’une qui journalise sur la console, l’autre
qui stocke les commandes en mémoire. Nous pourrions tout aussi facilement
implémenter `Logger` pour un journal sur fichier, un gestionnaire syslog ou
`/dev/null`.

## Étape 4 — Fournir les contextes au point d’entrée {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase {
        orders: Shared.new(Mutex.new(Map.new())),
    };

    provide Logger = logger,
            Database = db {
        seed_test_data();
        match order_total(42) {
            Result.Ok(total)  => print(f"total: {total}"),
            Result.Err(e)     => print(f"error: {e}"),
        }
    }
}
```

`provide Context = value in { ... }` injecte le contexte dans la portée du
bloc. À l’intérieur, toute fonction déclarant `using [Context]` trouve la valeur
fournie.

## Étape 5 — Des tests sans framework de simulation {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        self.messages.lock().await.push(f"INFO: {msg}");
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

    let messages = log.messages.lock().await.clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains(&Text.from("computing total")));
}
```

Pas de `when(x).thenReturn(y)`. Pas de `@MockBean`. Pas d’enfer d’héritage de
fixtures de test. Juste des valeurs ordinaires et `provide`.

## Étape 6 — Avancé : contextes négatifs pour les preuves de pureté {#step-6-advanced-negative-contexts-for-purity-proofs}

Les fonctions pures peuvent **déclarer ce qu’elles refusent** d’utiliser :

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

Un appelant qui fournit `IO` à `sum` est rejeté à la compilation. C’est ainsi
que Verum encode le « code pur » sans faire de la pureté un second système de
types — être pur signifie simplement « absence de IO, State, Random ».

## Étape 7 — Avancé : contextes conditionnels {#step-7-advanced-conditional-contexts}

Fonctionnalités activables via des drapeaux de compilation :

```verum
fn fast_path(x: &Data)
    using [Database,
           Cache if cfg.enable_cache,
           Metrics if cfg.metrics]
{
    if cfg.enable_cache {
        if let Maybe.Some(v) = Cache.get(x.key) { return v; }
    }
    let result = Database.query(x);
    if cfg.metrics {
        Metrics.increment("db_hits");
    }
    result
}
```

Compilez sans `--features cache` et l’exigence `Cache` disparaît ; compilez
avec, et les appelants doivent fournir un `Cache`.

## Étape 8 — Choisir les identités de contexte {#step-8-choose-context-identities}

Supposons qu’une commande doive être écrite dans une base de données principale
et dans une réplique en une seule opération. Donnez à chaque rôle sa propre
déclaration de contexte et exigez les deux dans la signature de l’opération. Le
fournisseur peut connecter chaque rôle à une base de données différente.

Utilisez un alias tel que `Database as db` pour choisir le nom local d’une
dépendance. Deux alias d’une même déclaration partagent un seul emplacement
à l’exécution.

## Ce que vous avez appris {#what-you-learned}

- Comment **extraire l’état implicite** vers des contextes typés.
- Comment `using [...]` intègre les dépendances dans la signature.
- Comment `provide` injecte des implémentations concrètes.
- Comment le système de contextes rend **les tests triviaux** — il suffit de
  fournir d’autres valeurs.
- Comment les contextes négatifs (`!IO`) encodent la pureté.
- Comment les contextes conditionnels (`X if cfg.flag`) assurent une DI pilotée
  par drapeaux de fonctionnalités.
- Quand des dépendances indépendantes nécessitent des déclarations de contexte
  distinctes.

## Pour aller plus loin {#where-to-go-next}

- **[language/context-system](/fr/docs/language/context-system)** — la
  référence normative.
- **[language/capability-types](/fr/docs/language/capability-types)** —
  atténuation de capacités au niveau des types `Database with [Read]`.
- **[`stdlib/context`](/fr/docs/stdlib/context)** — les types `Provider`,
  `Scope` et `ContextError`.
- **[tutorials/async-pipeline](/fr/docs/tutorials/async-pipeline)** —
  propagation de contextes à travers les frontières asynchrones.
- **[tutorials/http-service](/fr/docs/tutorials/http-service)** — un service
  réel conçu d’abord autour des contextes.
