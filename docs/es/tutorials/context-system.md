---
sidebar_position: 9
locale: "es"
title: "Sistema de contextos (DI)"
description: "Refactoriza una función repleta de variables globales en código limpio, comprobable e impulsado por contextos."
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/es/docs/tutorials/context-system"
---

# Tutorial: Sistema de contextos {#tutorial-context-system}

El sistema de contextos de Verum sustituye el estado global ambiental, las
variables locales de hilo y los marcos de inyección de dependencias por un
mecanismo **tipado, explícito y verificado en tiempo de compilación**.

Este tutorial parte de una función escrita con el estilo de «globales
implícitas» y la refactoriza paso a paso. Al final obtendrás una función limpia
cuyas dependencias figuran todas en su firma — junto con pruebas que no
necesitan ningún marco de simulación.

**Duración: 30 minutos.**

**Requisitos previos:** [Hola, mundo](/es/docs/getting-started/hello-world).

## El punto de partida — un desorden conocido {#the-starting-point-a-familiar-mess}

```verum
// CÓDIGO INCORRECTO — solo ilustrativo

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // globales implícitas:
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

Problemas:

- **`static mut`** — estado implícito, oculto en la firma y hostil para las
  pruebas.
- **`unsafe`** para acceder a él — el compilador no tiene idea de lo que ocurre.
- **`.unwrap()`** — si las globales no están inicializadas, la función entra en
  pánico en tiempo de ejecución.
- **Probar exige reiniciar el estado global** — cualquier prueba puede pisar el
  estado de otra.

Vamos a corregirlo.

## Paso 1 — Definir los tipos de dominio y las dependencias {#step-1-define-the-domain-types-and-dependencies}

Comienza con los registros de dominio y los errores compartidos en toda la aplicación:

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

Ahora declara `Logger` y `Database` como protocolos de contexto para que la aplicación
pueda suministrar una implementación concreta de cada uno (la forma equivalente
`context type Logger is protocol { ... };` tiene semántica idéntica). Ten en
cuenta que `core.context.standard` incluye contextos de propósito general
`Logger` y `Database`; aquí definimos protocolos de contexto específicos del
dominio adaptados a registros `Order`.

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

Cada declaración define el contrato de métodos para una implementación y ofrece
a los llamadores un nombre que solicitar mediante `using`. En `provide`, el
compilador verifica que el valor proporcionado implemente el protocolo elegido.

## Paso 2 — Declarar las dependencias en la firma {#step-2-declare-the-dependencies-in-the-signature}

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

Sin globales. Sin `unsafe`. Sin `.unwrap()`. La firma de la función declara
ahora toda la verdad sobre lo que necesita.

## Paso 3 — Implementar los contextos {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` es síncrono y devuelve un
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Accede al `Mutex` interno
mediante `Shared.get()`.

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

Dos implementaciones concretas: una que registra en la consola y otra que guarda
pedidos en memoria. Con la misma facilidad puedes implementar `Logger` para un
registrador en archivo, un manejador de syslog o un sumidero que descarte la
salida.

## Paso 4 — Proveer en el punto de entrada {#step-4-provide-at-the-entry-point}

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

La forma multicontexto `provide A = x, B = y { ... }` recibe enlaces separados
por comas y un bloque obligatorio. Para un solo contexto puedes escribir
`provide Logger = logger;` (activo hasta el final del bloque contenedor),
`provide Logger = logger { ... }` o `provide Logger = logger in { ... }`. Dentro
del ámbito, cualquier función que declare `using [Context]` resuelve el valor
provisto.

## Paso 5 — Pruebas sin marco de simulación {#step-5-tests-no-mocking-framework}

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

Sin `when(x).thenReturn(y)`. Sin `@MockBean`. Sin jerarquías de herencia de
fixtures de prueba. Solo valores ordinarios y `provide`.

## Paso 6 — Avanzado: contextos negativos para pruebas de pureza {#step-6-advanced-negative-contexts-for-purity-proofs}

Las funciones pueden **declarar qué contextos declarados rechazan** utilizar
mediante `!`:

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

Si `sum` llama a cualquier función cuya cláusula `using` incluya `IO`, el
compilador la rechaza. Cada nombre excluido debe referirse a un contexto
declarado dentro del ámbito (un nombre no declarado se rechaza con
`error<E605>: undefined context`), de modo que un error tipográfico no pueda
parecer silenciosamente una garantía. Ten en cuenta que el `IO` anterior es un
contexto declarado por la aplicación: las propiedades computacionales inferidas
por el compilador (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) se rastrean por
separado y nunca aparecen en `using`.

## Paso 7 — Avanzado: contextos condicionales {#step-7-advanced-conditional-contexts}

Capacidades opcionales mediante indicadores de tiempo de compilación:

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

Compila sin `--features cache` y el requisito de `Cache` desaparece; compila con
`--features cache` y los llamadores deberán proveer un `Cache`.

## Paso 8 — Elegir identidades de contexto {#step-8-choose-context-identities}

Supón que un pedido debe escribirse en una base de datos primaria y en una
réplica en una misma operación. Dale a cada rol su propia declaración de
contexto y exige ambos en la firma de la operación. Quien provea los contextos
podrá conectar cada rol a una base de datos distinta.

Usa un alias como `Database as db` (o `db: Database`) para elegir el nombre
local de una dependencia. Dos alias de una misma declaración comparten una única
ranura en tiempo de ejecución.

## Lo que aprendiste {#what-you-learned}

- Cómo **extraer estado implícito** en contextos tipados.
- Cómo `using [...]` hace que las dependencias formen parte de la firma.
- Cómo `provide` inyecta implementaciones concretas.
- Cómo el sistema de contextos simplifica **las pruebas** — basta con proveer
  otros valores.
- Cómo los contextos negativos (`!IO`) excluyen contextos específicos en tiempo
  de compilación.
- Cómo los contextos condicionales (`X if cfg.flag`) ofrecen inyección de
  dependencias controlada por indicadores de característica.
- Cuándo dos dependencias independientes requieren declaraciones de contexto
  separadas.

## Cómo continuar {#where-to-go-next}

- **[language/context-system](/es/docs/language/context-system)** — la
  referencia normativa.
- **[language/capability-types](/es/docs/language/capability-types)** —
  atenuación de capacidades a nivel de tipos con `Database with [Read]`.
- **[`stdlib/context`](/es/docs/stdlib/context)** — los tipos `Provider`,
  `Scope` y `ContextError`.
- **[tutorials/async-pipeline](/es/docs/tutorials/async-pipeline)** —
  propagación de contextos a través de fronteras asíncronas.
- **[tutorials/http-service](/es/docs/tutorials/http-service)** — un servicio
  real construido priorizando contextos.
