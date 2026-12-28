---
sidebar_position: 8
title: Funções Integradas
description: Registro oficial das funções integradas fornecidas pelo compilador do Verum, tipos primitivos e construções da linguagem sem macros.
locale: "pt-br"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/pt-br/docs/reference/builtins"
---

# Funções Integradas {#built-in-functions}

O Verum **não tem macros com sufixo `!`**. Operações cotidianas como `print`,
`assert`, `panic` e `join` são chamadas com sintaxe comum de chamada de função;
a interpolação de strings usa literais `f"..."`, testes de padrão usam o
operador `is`, e a metaprogramação em tempo de compilação usa o prefixo `@`
(`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Referência da gramática (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## E/S {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Formata `value` e o grava na saída padrão seguido por uma quebra de linha. Use
um literal de formatação `f"..."` ao imprimir múltiplos valores ou campos
formatados:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` é uma função integrada do compilador com a **Propriedade Computacional**
`IO` em tempo de compilação (portanto, chamá-la dentro de uma `pure fn` é
rejeitado em tempo de compilação). Ela **não** exige uma cláusula `using [...]`
de Contexto em tempo de execução — Contextos declarados pelo usuário (`Logger`,
`Database`, `Clock`, …) continuam explícitos via `using [...]` e `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Grava `value` na saída de erro padrão. Assim como `print`, carrega a
Propriedade Computacional `IO` e não exige cláusula `using [...]` de Contexto.

```verum
eprint(f"Error: could not open {path}");
```

Para manipuladores de fluxo de mais baixo nível (`stdout()`, `stderr()`,
`stdin()`, `read_line()`), importe `core.io.stdio` via `mount`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formata `value` usando sua implementação de `Debug`, grava-o na saída de erro
padrão seguido por uma quebra de linha e retorna `value` inalterado para que
possa ser inserido diretamente em uma expressão. Exportada de `core.base.panic`
e incluída em `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Asserções {#assertions}

Asserções verificam invariantes em tempo de execução e chamam `panic` em caso
de falha. Sob `@verify(static)` ou `@verify(formal)`, o verificador também as
checa estaticamente para que um contraexemplo provável seja capturado em tempo
de compilação.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Entra em pânico a menos que `condition` seja `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Ambas as asserções avaliam `left`, depois `right`, uma vez cada, usando a mesma
comparação de igualdade de `left == right`. `assert_eq` entra em pânico quando
diferem; `assert_ne` entra em pânico quando são iguais. Passe um terceiro
argumento `Text` para substituir a mensagem de falha padrão.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Idêntica a `assert` em compilações de depuração e **completamente elidida em
compilações de lançamento** (`verum build --release`) — a própria condição não
é avaliada quando asserções de depuração estão desabilitadas. Use para
verificações de invariantes custosas em caminhos quentes.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

O módulo `core.base.panic` (reexportado em `core.prelude`) também fornece
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` e `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Avalia `condition` em tempo de compilação (dobramento de literais, aritmética,
comparações, `offset_of(T, field)` e propriedades de tipo como `T.size`,
`T.alignment` e `T.stride`). Não emite código em tempo de execução em caso de
sucesso e falha a compilação se a condição for `false` ou não puder ser
dobrada em tempo de compilação.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Fluxo de controle {#control-flow}

Funções integradas de fluxo de controle retornam o **tipo nunca** (`!`) e
carregam a Propriedade Computacional `Divergent`. O compilador trata qualquer
código após uma chamada como inalcançável.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Encerra a tarefa ou o processo atual com uma mensagem de erro (formatada via
`f"..."` quando necessário). Em um runtime hospedado com *unwinding*
habilitado, pânicos propagam-se para a fronteira envolvente do `nursery` ou
`catch_unwind`; em configurações bare-metal (`@cfg(runtime = "embedded")` ou
`@cfg(runtime = "no_runtime")`), `panic` invoca o manipulador de pânico
embarcado ou aborta.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Marca um ramo que os invariantes do programa garantem não poder executar,
entrando em pânico se alcançado em tempo de execução.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Entra em pânico com `"not implemented"` (ou a mensagem fornecida). Use para
esboços (*stubs*) de protocolo ou interface deixados intencionalmente sem
implementação.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Entra em pânico com a mensagem padrão `"not yet implemented"` (ou a mensagem
fornecida). Use como marcador temporário de ramo inacabado durante o
desenvolvimento; `verum lint` sinaliza chamadas `todo()` remanescentes.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Primitivas assíncronas {#async-primitives}

Combinadores assíncronos exigem um contexto de execução assíncrona; veja
[Assincronismo e Concorrência](/pt-br/docs/language/async-concurrency). A
gramática define seis nomes assíncronos integrados (`join`, `try_join`,
`join_all`, `select_any`, `ready`, `pin`), respaldados pelo compilador e por
`core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// A função integrada do compilador suporta 2+ futuros; core.async também exporta join3, join4, join_all (join5 fica em core.async.select).
```

`join(...)` é uma função integrada **variádica** tratada pelo compilador: ela
aceita dois ou mais futuros, sonda-os concorrentemente e resolve para uma tupla
de suas saídas com aridade correspondente assim que todos os futuros forem
concluídos (distinta dos auxiliares de aridade fixa `join3` e `join4`
reexportados por `core.async`, e de `join5` em `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Como `join`, mas interrompe em curto-circuito no primeiro `Result.Err`.
`core.async.select` também fornece `try_join3` e `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Executa uma lista dinâmica de futuros homogêneos concorrentemente e retorna suas
saídas na ordem de entrada como uma `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

Na gramática, `select_any` reserva o nome da chamada de corrida dinâmica; em
`core.async`, a corrida dinâmica sobre uma lista de futuros é fornecida por
`select_all` (ao lado de `select_either` e `race` para dois futuros, e da
expressão integrada `select { ... }` para ramos heterogêneos):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` retorna `{ value, index, remaining }`, onde `remaining`
contém os futuros não concluídos. Uma lista vazia produz
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Envolve um valor síncrono em um `Future<Output = T>` que resolve imediatamente
em sua primeira sondagem (exportado de `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Tipo de prelúdio em core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Fixa um valor em um endereço estável para que futuros autorreferenciais e
geradores possam ser sondados com segurança. `Pin<T>` reside em
`core.base.memory` (incluído em `core.prelude`); construa um valor fixado com
`Pin.new(value)`.

---

## Tipos primitivos e prelúdio {#primitive-types-and-prelude}

### Tipos primitivos da gramática {#grammar-primitive-types}

A gramática (`grammar/verum.ebnf`) e o parser definem diretamente os seguintes
tipos integrados:

| Tipo | Significado |
|---|---|
| `Int` | Inteiro com sinal de 64 bits padrão (`Int64`). |
| `Float` | Número de ponto flutuante IEEE 754 de 64 bits padrão (`Float64`). |
| `Bool` | Booleano (`true` / `false`). |
| `Char` | Valor escalar Unicode (`'a'`, `'λ'`). |
| `Text` | Tipo de texto semântico UTF-8 próprio (*owned*). |
| `()` | Tipo unitário (valor único `()`). |
| `!` | Tipo nunca / fundo (*bottom*) (expressões divergentes; subtipo de todos os tipos). |
| `unknown` | Tipo topo (*top*) (supertipo de todos os tipos; requer estreitamento via `is` ou `match`). |
| `Interval` | Tipo de intervalo cúbico com extremidades `i0` e `i1`. |
| `Prop` | Universo de proposições irrelevantes quanto à prova (`Prop : Type(1)`). |

### Tipos numéricos de largura fixa (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Além de `Int` e `Float`, `core.base.primitives` (incluído em `core.prelude`)
fornece tipos inteiros e de ponto flutuante de largura explícita:

- **Inteiros com sinal**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Inteiros sem sinal**: `UInt8` (com apelido `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Ponto flutuante IEEE 754**: `Float32`, `Float64`

### Prelúdio selecionado (`core.prelude` em `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Todo módulo Verum importa automaticamente `core.prelude`, que contém apenas os
nomes dos quais a própria linguagem depende:

- **Portadores centrais**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Coleções semânticas e texto**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Memória e células**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Protocolos centrais e iteração**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Auxiliares de pânico e asserção**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Todo o restante — E/S de sistema de arquivos, primitivas de sincronização,
matemática, rede, tempo e contextos padrão — é importado explicitamente via
`mount`.

---

## Intrínsecas de tempo e sistema {#time-system-intrinsics}

Declaradas em `core.intrinsics.runtime.time` (e reexportadas por
`core.intrinsics`). Importe-as explicitamente via `mount` onde necessário:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Elas abaixam diretamente para primitivas de relógio do sistema operacional sem
dependências de libc no Linux (VDSO `clock_gettime`), macOS (`libSystem`
`mach_absolute_time` / `gettimeofday`) e Windows (`kernel32`
`QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanossegundos de um relógio opaco e monotonicamente crescente. Use apenas para
diferenças de tempo decorrido — imune a ajustes do relógio de parede (saltos de
NTP, horário de verão):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanossegundos desde a época Unix (`1970-01-01T00:00:00Z` UTC). Use para carimbos
de data/hora e registros; não use para medir intervalos porque o relógio de
parede pode retroceder.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Segundos inteiros desde a época Unix. Mesmas ressalvas de `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Número de CPUs lógicas reportadas pelo sistema operacional. Útil ao dimensionar
*pools* de trabalhadores.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Bloqueia a thread atual do sistema operacional por pelo menos a duração
solicitada. Dentro de funções `async`, prefira temporizadores canceláveis de
`core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) para que a
thread do executor não seja bloqueada.

---

## Strings de formatação (`f"..."`) {#format-strings-f}

O Verum fornece literais de formatação de primeira classe `f"..."` (e
multilinha bruta `f"""..."""`) cujas interpolações `{expr}` são analisadas
sintaticamente e verificadas em tipo diretamente. Veja
[Literais Marcados](/pt-br/docs/language/tagged-literals) para a sintaxe
completa de literais.

Especificações de formatação seguem dois pontos dentro de `{...}`:

```verum
f"{value:04}"                 // preenche com zeros até largura 4
f"{price:.2}"                 // 2 casas decimais
f"{p:>10}"                    // alinha à direita, largura 10
f"{msg:^.20}"                 // centraliza, trunca em 20
f"{bytes:#x}"                 // hexadecimal com prefixo 0x
f"{value:?}"                  // forma de depuração
```

Minilinguagem de especificação de formato:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Construções da linguagem sem macros {#macro-less-language-constructs}

Várias construções que são macros em outras linguagens são formas nativas da
gramática ou funções em tempo de compilação com prefixo `@` no Verum:

| Necessidade | Sintaxe Verum | Tipo |
|---|---|---|
| String formatada | `f"x = {x}, y = {y}"` | Literal de string de formatação |
| Predicado de padrão | `value is Some(x)` | Expressão de comparação `is` |
| Multiplexação assíncrona | `select { a = f1.await => ..., b = f2.await => ... }` | Expressão `select` |
| Concorrência estruturada | `nursery { spawn task_a(); spawn task_b(); }` | Expressão `nursery` |
| Literais de array / coleção | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literais e construtores |
| Funções meta em tempo de compilação | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Funções meta com prefixo `@` (`verum_ast::meta_fn::REGISTRY`) |
| Propriedades de layout e identidade em tempo de compilação | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Propriedades de tipo |

Chamadas `@name(...)` em posição de expressão são validadas contra
`verum_ast::meta_fn::REGISTRY` (além do espaço de nomes aberto `@builtin_*`).
Nomes de reflexão reservados com `Status::Unimplemented` (como `@type_name`,
`@type_fields`, `@type_of` e `@size_of`) são rejeitados com `E0442` em vez de
retornarem `nil` silenciosamente; use propriedades de tipo (`T.name`, `T.size`,
`T.alignment`, `T.id`) em seu lugar.

---

## Veja também {#see-also}

- **[Funções Meta](/pt-br/docs/reference/meta-functions)** — as contrapartes
  em tempo de compilação com prefixo `@` (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@file`, `@line`) e a tabela de status completa de
  `meta_fn::REGISTRY`.
- **[Assincronismo e Concorrência](/pt-br/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` e `core.async`.
- **[Literais Marcados](/pt-br/docs/language/tagged-literals)** — `f"..."` e
  literais marcados (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Gramática (EBNF)](/pt-br/docs/reference/grammar-ebnf)** — especificação
  completa da sintaxe.
