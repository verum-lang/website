---
sidebar_position: 9
title: "Sistema de Contextos (DI)"
description: Refatore uma função cheia de variáveis globais em código limpo, testável e orientado a contextos.
locale: "pt-br"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/pt-br/docs/tutorials/context-system"
---

# Tutorial: Sistema de Contextos {#tutorial-context-system}

O sistema de contextos de Verum substitui estado global ambiente, variáveis locais de thread (thread-locals) e frameworks de injeção de dependência por um mecanismo **tipado, explícito e verificado em tempo de compilação**.

Este tutorial parte de uma função escrita no estilo de "variáveis globais implícitas" e a refatora passo a passo. Ao final, você terá uma função limpa cujas dependências estão todas na assinatura — e testes que não precisam de nenhum framework de mocking.

**Tempo: 30 minutos.**

**Pré-requisitos:** [Olá, Mundo](/pt-br/docs/getting-started/hello-world).

## O ponto de partida — uma bagunça conhecida {#the-starting-point-a-familiar-mess}

```verum
// CÓDIGO RUIM — apenas ilustrativo

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // globais implícitas:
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

- **`static mut`** — estado implícito, oculto da assinatura, hostil a testes.
- **`unsafe`** para acessá-lo — o compilador não faz ideia do que está acontecendo.
- **`.unwrap()`** — se as variáveis globais não estiverem inicializadas, a função entra em pânico em tempo de execução.
- **Testar exige reinicializar o estado global** — todo teste pode sobrescrever o estado de outro.

Vamos corrigir isso.

## Passo 1 — Defina os tipos de domínio e as dependências {#step-1-define-the-domain-types-and-dependencies}

Comece com os registros de domínio e erros compartilhados pela aplicação:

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

Agora declare `Logger` e `Database` como protocolos de contexto para que a aplicação possa fornecer uma implementação concreta de cada um (a forma equivalente `context type Logger is protocol { ... };` tem semântica idêntica). Observe que `core.context.standard` já oferece contextos de uso geral `Logger` e `Database`; aqui definimos protocolos de contexto específicos do domínio adaptados a registros `Order`.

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

Cada declaração define para uma implementação seu contrato de métodos e fornece aos chamadores um nome a ser solicitado com `using`. Em `provide`, o compilador verifica se o valor fornecido implementa o protocolo selecionado.

## Passo 2 — Declare as dependências na assinatura {#step-2-declare-the-dependencies-in-the-signature}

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

Sem globais. Sem `unsafe`. Sem `.unwrap()`. A assinatura da função agora diz toda a verdade sobre o que a função precisa.

## Passo 3 — Implemente os contextos {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` é síncrono e retorna um `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Acesse o `Mutex` interno por meio de `Shared.get()`.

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

Duas implementações concretas — uma que registra logs no console e outra que armazena pedidos em memória. Você pode implementar `Logger` com a mesma facilidade para um registrador em arquivo, um manipulador de syslog ou um coletor que descarta a saída.

## Passo 4 — Forneça os contextos no ponto de entrada {#step-4-provide-at-the-entry-point}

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

A forma multicontexto `provide A = x, B = y { ... }` recebe associações separadas por vírgula e um bloco obrigatório. Para um único contexto, você pode escrever `provide Logger = logger;` (ativo até o final do bloco envolvente), `provide Logger = logger { ... }` ou `provide Logger = logger in { ... }`. Dentro do escopo, qualquer função que declare `using [Context]` resolve o valor fornecido.

## Passo 5 — Testes, sem framework de mocking {#step-5-tests-no-mocking-framework}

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

Sem `when(x).thenReturn(y)`. Sem `@MockBean`. Sem hierarquia de herança de fixtures de teste. Apenas valores comuns e `provide`.

## Passo 6 — Avançado: contextos negativos para provas de pureza {#step-6-advanced-negative-contexts-for-purity-proofs}

Funções podem **declarar quais contextos declarados se recusam** a usar com `!`:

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

Se `sum` chamar qualquer função cuja cláusula `using` inclua `IO`, o compilador a rejeitará. Todo nome excluído deve se referir a um contexto declarado no escopo (um nome não declarado é rejeitado com `error<E605>: undefined context`), de modo que um erro de digitação não pode parecer silenciosamente uma garantia. Observe que `IO` acima é um contexto declarado pela aplicação — propriedades computacionais inferidas pelo compilador (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) são rastreadas separadamente e nunca aparecem em `using`.

## Passo 7 — Avançado: contextos condicionais {#step-7-advanced-conditional-contexts}

Recursos opcionais por meio de flags em tempo de compilação:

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

Compile sem `--features cache` e o requisito de `Cache` desaparece; compile com `--features cache` e os chamadores precisarão fornecer um `Cache`.

## Passo 8 — Escolha identidades de contexto {#step-8-choose-context-identities}

Suponha que um pedido precise ser gravado em um banco de dados primário e em uma réplica em uma única operação. Dê a cada papel sua própria declaração de contexto e exija ambos na assinatura da operação. O provedor pode conectar cada papel a um banco de dados diferente.

Use um alias como `Database as db` (ou `db: Database`) para escolher o nome local de uma dependência. Dois aliases da mesma declaração compartilham um único slot em tempo de execução.

## O que você aprendeu {#what-you-learned}

- Como **extrair estado implícito** para contextos tipados.
- Como `using [...]` torna as dependências parte da assinatura.
- Como `provide` injeta implementações concretas.
- Como o sistema de contextos torna os **testes simples** — basta fornecer valores diferentes.
- Como contextos negativos (`!IO`) excluem contextos específicos em tempo de compilação.
- Como contextos condicionais (`X if cfg.flag`) oferecem DI por feature flag.
- Quando dependências independentes precisam de declarações de contexto separadas.

## Para onde ir a seguir {#where-to-go-next}

- **[language/context-system](/pt-br/docs/language/context-system)** — a referência normativa.
- **[language/capability-types](/pt-br/docs/language/capability-types)** — atenuação de capacidades em nível de tipo `Database with [Read]`.
- **[`stdlib/context`](/pt-br/docs/stdlib/context)** — os tipos `Provider`, `Scope` e `ContextError`.
- **[tutorials/async-pipeline](/pt-br/docs/tutorials/async-pipeline)** — propagação de contextos através de fronteiras assíncronas.
- **[tutorials/http-service](/pt-br/docs/tutorials/http-service)** — um serviço real construído com foco em contextos.
