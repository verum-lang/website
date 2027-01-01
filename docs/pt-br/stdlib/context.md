---
sidebar_position: 1
title: contexto
description: "Escopos, provedores, camadas, 10 contextos padrão, propagação assíncrona — o lado de tempo de execução de using / provide."
status: partial
status_detail: "A conformidade do interpretador cobre core.context.{scope,error,provider,random,standard,mod} (com casos selecionados de provider e mod verificados em dois níveis); a composição de camadas é rebaixada pelo compilador e testada na suíte de conformidade da linguagem."
locale: "pt-br"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/pt-br/docs/stdlib/context"
---

# `core.context` — Primitivas de injeção de dependência {#core-context-dependency-injection-primitives}

O lado de tempo de execução do sistema de contextos em nível de linguagem.
Os usuários interagem por meio de `using [...]` e
`provide ... = ... in { ... }`; os tipos aqui definidos são aqueles para os
quais o compilador rebaixa essas construções, além de uma API tipada para
construir provedores, camadas e escopos.

O módulo guarda-chuva (`core.context`, Anel 3) reexporta escopos,
provedores, erros de contexto e os tipos de contexto padrão. A composição de
camadas é tratada pelo compilador.

### Camadas de anéis: Anel 0.5 vs Anel 3 {#ring-layering-ring-0-5-vs-ring-3}

A biblioteca padrão separa o contrato `Random` sem dependências dos
demais contextos padrão para que módulos de anéis inferiores possam exigir
aleatoriedade sem criar uma dependência ascendente:

| Módulo | Anel | Dependências | Conteúdo |
|---|---|---|---|
| `core.context.random` | **Anel 0.5 (`contract`)** | Apenas tipos fundamentais (`Int`, `Float`, `Bool`, `List<Byte>`) | Contrato de contexto `Random`. Permite que módulos do Anel 2 (como `core.math`) declarem `using [Random]`. |
| `core.context` / `core.context.standard` | **Anel 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, os 9 contextos padrão cientes da plataforma e uma reexportação de `Random` a partir de `core.context.random`. |

Veja **[Linguagem → sistema de contextos](/pt-br/docs/language/context-system)**
para o guia voltado ao usuário. Para metacontextos em tempo de compilação,
veja **[stdlib → meta](/pt-br/docs/stdlib/meta)**.

## Status do módulo {#module-status}

O suporte a contextos é parcial. Um callback com escopo é executado de forma
síncrona. O compilador pode rejeitar um callback se não conseguir estabelecer
que toda chamada e limpeza em seu corpo termina sem suspender. Isso inclui
alguns caminhos de relato de erros.

Um provedor também pode ser rejeitado se o compilador não conseguir
estabelecer o tempo de vida das referências armazenadas após uma escrita.
Mantenha as leituras por meio de `get_ref()` dentro do tempo de vida do
valor em cache atual.

## Início rápido {#quick-start}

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

## Dois níveis de DI {#two-levels-of-di}

| Nível | Resolução | Sobrecarga | Caso de uso |
|---|---|---|---|
| **Estático** (`@injectable` / `inject`) | tempo de compilação | 0 ns | singletons, backends conhecidos |
| **Dinâmico** (`context Name` / `provide` / `using`) | slots locais à tarefa | ~2–30 ns | escopo de requisição, vinculação tardia, mockável em testes |

### Escolhendo DI estática vs dinâmica {#choosing-di-mode}

- Recorra a **`context` + `using [...]` + `provide` dinâmicos** sempre que testes substituírem dependências por fakes/mocks, quando o estado tiver escopo por requisição/tarefa ou quando o código de biblioteca precisar permanecer desacoplado de implementações concretas.
- Recorra a **`@injectable` + `inject` estáticos** para singletons em todo o processo (pools de conexão, snapshots de configuração, registros de métricas) em que a resolução em tempo de compilação e a sobrecarga de 0 ns importam mais do que a substituição por requisição.
- Para a mecânica de slots locais à thread / tarefa por baixo de `using [...]`, consulte [`core.runtime.ctx_bridge`](./runtime.md).

### Estático — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — resolvido em tempo de compilação
}
```

### Dinâmico — `provide` / `using` {#dynamic-provide-using}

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

## Escopos (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // uma instância por programa
    | Request       // uma instância por árvore de tarefas
    | Transient;    // nova instância por ponto de injeção
```

### Regras de hierarquia de escopos {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>vida mais longa · um por programa</i>"]
    R["<b>Request</b><br/><i>um por árvore de tarefas</i>"]
    T["<b>Transient</b><br/><i>novo por ponto de injeção</i>"]
    S --> R --> T
```

Um escopo só pode depender de escopos de tempo de vida igual ou mais
longo:

| Escopo dependente | Pode depender de |
|-----------------|---------------|
| `Singleton` | Apenas `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | qualquer um |

Violar essa regra é um erro em tempo de compilação. `ScopeViolation` acima
é uma variante de `ContextError` em tempo de execução, separada dos códigos
de diagnóstico do compilador.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Registro de rastreamento de profundidade em tempo de execução para o aninhamento léxico
// de `provide ... in { ... }`. `root()` tem profundidade 0; `enter()` retorna um NOVO
// escopo em depth+1 (ele não muta o receptor).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // profundidade 0, pai 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // profundidade do pai (para limpeza LIFO)
}
```

---

## Tipo de erro (`error.vr`) {#error-type-error-vr}

As cinco variantes têm campos públicos. Chame `message()` para obter uma
descrição de um erro. `ContextError` implementa `Display`, `Debug`, `PartialEq` e `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` é o tipo de erro em **tempo de execução** (retornado/propagado
quando um contexto não pode ser resolvido ou fornecido):

| Variante | Quando |
|---|---|
| `NotFound` | contexto não está presente no ambiente atual |
| `NotProvided` | `using [X]` declarado, mas nenhum `provide X` alcançou esta chamada |
| `TypeMismatch` | o tipo do valor fornecido não corresponde ao tipo de contexto declarado |
| `CircularDependency` | o grafo de dependências entre provedores possui um ciclo |
| `ScopeViolation` | um escopo de vida mais longa depende de um escopo de vida mais curta |

Essas variantes são distintas dos códigos de diagnóstico em **tempo de
compilação** que o verificador de tipos emite para a análise estática de
`@injectable` / `using` (em `crates/verum_types`): **E611** (direto) e
**E609** (transitivo) para violações de *contexto negativo* `!Ctx`,
**E608** (um contexto excluído é utilizado) e **E808** (`provide` duplicado
para o mesmo contexto em um escopo). Os códigos são os que constam em
`crates/verum_error/src/registry.rs`, que é a fonte autoritativa. Não há
mapeamento 1-para-1 entre as variantes `ContextError` em tempo de execução e
esses códigos de tempo de compilação — eles operam em camadas diferentes.

---

## Provedores (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — fábrica preguiçosa com cache {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // cria a partir de uma fábrica
    fn of(value: T) -> Self;              // cria a partir de um valor pré-computado
    fn get(@noescape &mut self) -> T;     // resolve (preguiçoso; armazena o resultado em cache)
    fn get_ref(&mut self) -> &T;          // resolve + empresta sem clonar
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Composição de functor / mônada (ansiosa: resolve self, depois aplica f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — alias de compatibilidade {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` é um alias de tipo público para `Provider<T>` reexportado tanto de `core.context.provider` quanto do guarda-chuva `core.context`. Ele expõe exatamente a mesma API de fábrica, cache e redefinição que `Provider<T>`.

`reset()` marca o provedor como não resolvido. Para `Provider.new(factory)`,
ele libera o valor em cache e a próxima leitura chama a fábrica novamente.
Para `Provider.of(value)`, ele mantém o valor fornecido e a próxima leitura o
marca como resolvido novamente. `get()` retorna um clone com propriedade. Um
valor emprestado por meio de `get_ref()` deve terminar de ser usado antes que
o provedor possa ser redefinido.

`map` / `flat_map` são **ansiosos** (eager): eles resolvem `self` (executando
sua fábrica) e aplicam `f` imediatamente, retornando um `Provider<U>` já
resolvido. Uma variante preguiçosa que adia `f` até o primeiro acesso ao
provedor derivado exige closures com captura de ambiente e não está disponível.

### `ScopedProvider<T>` — fornece e limpa em um escopo {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // instala o valor pela duração de body
    // Corpo falível: o slot é desempilhado ANTES do retorno do Result,
    // portanto a limpeza ocorre tanto em Ok quanto em Err (seguro para propagar com `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Use `ScopedProvider.new` para construir uma vinculação. Execuções aninhadas
sobrepõem temporariamente o valor externo no mesmo slot. O pai volta a ficar
visível quando o callback retorna, produz um erro ou desenrola a pilha. A ponte
de slots transporta uma palavra de máquina. Use cargas úteis inteiras e recupere
cada valor com o tipo usado para fornecê-lo. Transferência geral de propriedade
de objetos por meio dessa interface não é suportada.

### Acessores em tempo de execução {#runtime-accessors}

São eles o que o compilador emite para chamadas como `Logger.info(...)`
dentro de `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // leitura de slot em O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

A ponte de contextos da linguagem usa slots em tempo de execução. Aplicações
que constroem explicitamente um `core.runtime.env.CapabilityContext` possuem
sua própria tabela de vinculações.

---

## `Layer` — conexão declarativa (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Camadas agrupam múltiplas vinculações `provide` para montagem modular da
aplicação. O compilador resolve as dependências entre camadas e gera a ordem
ideal de inicialização.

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

:::note{title="Os nomes das camadas são da aplicação, os contextos são da biblioteca"}
`core/context/standard.vr` declara nove contextos — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — e
`layer` é sintaxe real (`grammar/verum.ebnf`, `layer_def`). O que o exemplo
vincula NELES é seu: `QueryExecutor`, `Migrations`, `PrometheusMetrics` e
`ConsoleLogger` não estão em `core/`, e uma camada é exatamente o lugar para
nomear os seus próprios.

```verum
// Declarados pela aplicação, não pelo core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Componha com `+` (da esquerda para a direita; o compilador resolve a ordem
de dependência e detecta ciclos em tempo de compilação):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // expande cada `provide` na ordem de dependência
    run_server();
}
```

:::note{title="Módulo apenas de documentação"}
`core/context/layer.vr` não distribui **nenhum tipo Verum** — `layer { … }` e
`layer A = B + C;` são construções do *compilador* (gramática `layer_def` /
`layer_expr`), rebaixadas em `crates/verum_compiler`. Não há tipo construtor
`Layer.new().with_singleton(...).run(...)` em tempo de execução na biblioteca
padrão; um construtor `Layer` em nível de valor não é fornecido atualmente (veja
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## Os 10 contextos padrão {#the-10-standard-contexts}

Todos os dez são declarados como contextos injetáveis puros (`public context Name { ... }`, sem um parâmetro `self` — distintos de declarações duais `context protocol`). Cada um segue o mesmo padrão: declare com `using [Name]`, forneça com `provide Name = impl`.

Nove são declarados em `core/context/standard.vr`; `Random` fica em
`core/context/random.vr`.

### `Logger` — registro estruturado de logs (9 métodos) {#logger-structured-logging-9-methods}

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

`ContextLogLevel` é a severidade de log do sistema de contextos (`Trace | Debug |
Info | Warn | Error | Fatal`, implementando `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` e `Display`) — distinta de `core.base.log.LogLevel`
(que não possui `Fatal`). A duplicação é intencional: públicos diferentes,
conjuntos de variantes diferentes.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // inversa de severity()
}
```

`from_severity` faz ida e volta com `severity()` em `0..=5`
(`from_severity(l.severity()) == Some(l)`), e retorna `Maybe.None` para
qualquer ordinal fora do intervalo — útil para serializar um nível como seu
ordinal (por exemplo, um rótulo Prometheus).

`ContextLogRecord` carrega metadados estruturados para `Logger.log_record` e implementa `Debug` e `Display`:

| Campo | Tipo | Descrição |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Nível de severidade (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Mensagem de log legível por humanos. |
| `target` | `public target: Text` | Rótulo de subsistema ou módulo de destino. |
| `timestamp` | `public timestamp: SystemTime` | Carimbo de data/hora de relógio de parede do registro. |
| `fields` | `public fields: List<(Text, Text)>` | Pares chave–valor ordenados anexados à entrada de log. |

### `Database` — acesso relacional (6 métodos) {#database-relational-access-6-methods}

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

`QueryRow` e `QueryResult` transportam resultados tabulares de consultas (ambos implementam `Debug` e `Display`):

| Tipo | Membro | Assinatura / Tipo | Descrição |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Nomes de colunas na ordem do resultado. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Valores das células (`Maybe.None` representa SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Toma emprestado o valor da primeira coluna correspondente a `column`, ou `Maybe.None` se ausente ou `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Toma emprestado o valor em `index`, ou `Maybe.None` se fora dos limites ou `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Linhas materializadas retornadas por `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Número de linhas modificadas pela instrução. |

### `Auth` — autenticação e autorização (4 métodos) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` descreve o titular autenticado (implementa `Debug` e `Display`):

| Membro | Assinatura / Tipo | Descrição |
|---|---|---|
| `id` | `public id: Text` | Identificador estável do titular. |
| `name` | `public name: Text` | Nome de exibição do usuário autenticado. |
| `roles` | `public roles: List<Text>` | Papéis de autorização atribuídos. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Retorna `true` se `roles` contiver `role`. |

### `Config` — configuração da aplicação (5 métodos) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — cache chave-valor (5 métodos) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — contadores, medidores e histogramas (5 métodos) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — rastreamento distribuído (5 métodos) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — tempo testável (3 métodos) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Mockável: em testes, `provide Clock = FakeClock.at(epoch())`.

### `Random` — aleatoriedade testável (5 métodos, Anel 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Definido em `core.context.random` (Anel 0.5) para que bibliotecas numéricas de anéis inferiores possam depender de `Random` sem puxar `core.time` ou `core.io`; reexportado por `core.context.standard` e `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — operações de arquivo testáveis (8 métodos) {#filesystem-testable-file-operations-8-methods}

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

## Regras de propagação assíncrona {#async-propagation-rules}

Quando uma tarefa é gerada ou suspensa, o que acontece com sua pilha de contextos?

| Evento | Comportamento |
|---|---|
| `spawn task` | o filho clona a pilha de contextos do pai |
| `.await` | pilha de contextos preservada durante a suspensão |
| gerador `yield` / retomada | pilha capturada no yield e restaurada na retomada |
| canal `send` / `recv` | **sem** propagação — canais são dutos de dados |
| `nursery { spawn ... }` | cada filho herda a pilha da nursery |
| `provide X = v in { ... }` | `v` instalado durante o bloco, desvinculado na saída |

Implementado em `runtime.ctx_bridge` por meio de `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Contextos negativos e transformados {#negative-and-transformed-contexts}

Formas avançadas de `using [...]`:

```verum
// Negativo — proíbe explicitamente IO neste escopo
fn pure_compute() using [!IO] { ... }

// Transformado — atenua capacidades
fn audit() using [Database.readonly()] { ... }

// Condicional — solicitado apenas se uma flag cfg estiver definida
fn optionally_log() using [Logger if cfg.debug] { ... }

// Com alias — múltiplos contextos do mesmo tipo
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Contextos negativos são impostos em tempo de compilação: uma função que
declara `using [!IO]` não pode chamar transitivamente nenhuma função cuja
cláusula `using` inclua `IO`. Violações produzem **E611** (direta) ou
**E609** (transitiva).

---

## Aspectos internos de CapabilityContext {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` possui uma tabela para slots numerados
e uma segunda tabela indexada por `TypeId`. Cada entrada toma emprestado um
`CapabilityLoan` tipado. O detentor e seu valor original devem permanecer
vivos durante todas as leituras.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Semântica de fork {#fork-semantics}

`parent.fork()` copia ambas as tabelas. Chamar `provide(&loan)` no filho
retorna um filho com a nova vinculação. `get<T>()` lê uma entrada dinâmica
tipada, e `get_slot<T>(slot)` lê uma entrada instalada com `set_slot`.
Um tipo solicitado incompatível produz `Maybe.None`. O pai mantém suas
próprias vinculações. Um [exemplo completo](/pt-br/docs/stdlib/runtime#execution-environment-runtime-env)
lê duas cotas diferentes por meio do pai e do filho.

---

## Referências cruzadas {#cross-references}

- **[Linguagem → sistema de contextos](/pt-br/docs/language/context-system)** — superfície de usuário.
- **[Linguagem → sistema de contextos → metacontextos](/pt-br/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — espelho em tempo de compilação.
- **[Stdlib → meta](/pt-br/docs/stdlib/meta)** — os 14 metacontextos de capacidade.
- **[Stdlib → runtime](/pt-br/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Arquitetura → ambiente de execução](/pt-br/docs/architecture/execution-environment)** — como os quatro pilares se compõem.
