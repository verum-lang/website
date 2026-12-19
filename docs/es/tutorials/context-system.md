---
sidebar_position: 9
title: Sistema de contextos (DI)
description: Refactorizar una función repleta de variables globales en código limpio, comprobable y basado en contextos.
locale: "es"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/es/docs/tutorials/context-system"
---

# Tutorial: Sistema de contextos {#tutorial-context-system}

El sistema de contextos de Verum sustituye la habitual amalgama de estado global,
variables locales al hilo (*thread-locals*) y marcos de inyección de dependencias por un mecanismo **tipado,
explícito y comprobado en tiempo de compilación**.

Este tutorial parte de una función escrita al estilo de «variables globales
implícitas» y la refactoriza paso a paso. Al final tendrás una función limpia
cuyas dependencias figuran todas en su firma — y pruebas que no necesitan
ningún marco de simulación (*mocking*).

**Tiempo: 30 minutos.**

**Requisitos previos:** [Hola, Mundo](/es/docs/getting-started/hello-world).

## El punto de partida: un desorden familiar {#the-starting-point-a-familiar-mess}

```verum
// CÓDIGO INCORRECTO — solo ilustrativo

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // variables globales implícitas:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Problemas:

- **`static mut`** — estado implícito, oculto en la firma, hostil
  para las pruebas.
- **`unsafe`** para acceder a él — el compilador no tiene idea de lo que ocurre.
- **`.unwrap()`** — si las variables globales no están inicializadas, la función
  entra en pánico en tiempo de ejecución.
- **Las pruebas requieren reiniciar el estado global** — cada prueba podría pisar el estado de otra.

Arreglémoslo.

## Paso 1 — Identificar las dependencias {#step-1-identify-the-dependencies}

Declara `Logger` y `Database` como protocolos de contexto (*context protocols*) para que la aplicación pueda suministrar una implementación concreta de cada uno.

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

Cada declaración proporciona a una implementación su contrato de métodos y da a los
llamadores un nombre que solicitar con `using`. En `provide`, el compilador
comprueba que el valor suministrado implementa el protocolo seleccionado.

## Paso 2 — Declarar las dependencias en la firma {#step-2-declare-the-dependencies-in-the-signature}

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

Sin variables globales. Sin `unsafe`. Sin `.unwrap()`. La firma de la función
ahora dice toda la verdad sobre lo que la función necesita.

## Paso 3 — Implementar los contextos {#step-3-implement-the-contexts}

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

Dos implementaciones concretas: una que registra en consola y otra
que almacena pedidos en memoria. Podríamos implementar igual de fácilmente
`Logger` para un registrador en archivo, un manejador de syslog o `/dev/null`.

## Paso 4 — Proveer en el punto de entrada {#step-4-provide-at-the-entry-point}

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

`provide Context = value in { ... }` inyecta el contexto en el ámbito del
bloque. Dentro, cualquier función que declare `using [Context]`
encuentra el valor provisto.

## Paso 5 — Pruebas, sin marco de simulación {#step-5-tests-no-mocking-framework}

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

Sin `when(x).thenReturn(y)`. Sin `@MockBean`. Sin un infierno de herencia de
*fixtures* de prueba. Solo valores ordinarios y `provide`.

## Paso 6 — Avanzado: contextos negativos para pruebas de pureza {#step-6-advanced-negative-contexts-for-purity-proofs}

Las funciones puras pueden **declarar lo que rechazan** usar:

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

Un llamador que provea `IO` a `sum` es rechazado en tiempo de compilación.
Así es como Verum codifica «código puro» sin convertir la pureza en un
segundo sistema de tipos: puro es simplemente «ausencia de IO, State y Random».

## Paso 7 — Avanzado: contextos condicionales {#step-7-advanced-conditional-contexts}

Funcionalidades opcionales mediante banderas de tiempo de compilación:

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

Compila sin `--features cache` y el requisito `Cache`
desaparece; compila con ella, y los llamadores deberán proveer un `Cache`.

## Paso 8 — Elegir identidades de contexto {#step-8-choose-context-identities}

Supón que un pedido debe escribirse en una base de datos primaria y en una réplica en una sola
operación. Dale a cada rol su propia declaración de contexto y exige ambos en
la firma de la operación. El proveedor puede conectar cada rol a una base de datos
distinta.

Usa un alias como `Database as db` para elegir el nombre local de una
dependencia. Dos alias de la misma declaración comparten una única ranura en tiempo de ejecución.

## Lo que has aprendido {#what-you-learned}

- Cómo **extraer estado implícito** en contextos tipados.
- Cómo `using [...]` hace que las dependencias formen parte de la firma.
- Cómo `provide` inyecta implementaciones concretas.
- Cómo el sistema de contextos vuelve **triviales las pruebas**: basta con proveer
  valores diferentes.
- Cómo los contextos negativos (`!IO`) codifican la pureza.
- Cómo los contextos condicionales (`X if cfg.flag`) ofrecen inyección de dependencias por bandera de funcionalidad.
- Cuándo las dependencias independientes necesitan declaraciones de contexto separadas.

## A dónde ir después {#where-to-go-next}

- **[language/context-system](/es/docs/language/context-system)** — la
  referencia normativa.
- **[language/capability-types](/es/docs/language/capability-types)** —
  atenuación de capacidades a nivel de tipos con `Database with [Read]`.
- **[`stdlib/context`](/es/docs/stdlib/context)** — los tipos `Provider`,
  `Scope` y `ContextError`.
- **[tutorials/async-pipeline](/es/docs/tutorials/async-pipeline)** —
  propagación de contextos a través de fronteras asíncronas.
- **[tutorials/http-service](/es/docs/tutorials/http-service)** — un servicio
  real construido priorizando los contextos.
