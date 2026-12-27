---
sidebar_position: 3
title: De Go
description: Para desenvolvedores Go — mapeando expressões idiomáticas para Verum.
locale: "pt-br"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/pt-br/docs/migrating/from-go"
---

# Migrando de Go {#migrating-from-go}

Go e Verum compartilham o apreço por núcleos enxutos e dependências
explícitas. Verum vai além no eixo do sistema de tipos (genéricos são
de primeira classe, tipos soma são reais, erros são valores, mas
melhores).

:::tip{title="Os 5 primeiros erros de compilação que desenvolvedores Go encontram"}
1. **Literais de string vs `&Text` (`E400`):** `"hello"` tem tipo `Text`; passe `&"hello"` quando uma função esperar `&Text`.
2. **Sem valores zero implícitos nem `nil`:** inicialize cada campo de registro explicitamente e modele valores ausentes com `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Palavras curtas reservadas (`E071`):** nomes como `view`, `checked`, `is` e `match` não podem ser usados como identificadores de variáveis locais.
4. **Assinaturas explícitas de erro e dependência:** propague erros com `?` em `Result<T, E>` e declare dependências de runtime via `using [Logger, Database]` em vez de globais ocultos.
5. **Testes e verificação:** coloque funções `@test` em `tests/*.vr` (`verum test`) e execute `verum verify` para provar cláusulas de refinamento e contrato.
:::

## Início rápido {#quick-start}

Execute este exemplo para comparar os tipos soma do Verum, `Result<T, E>` e `match` exaustivo com os retornos `(T, error)` de Go:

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

## Referência rápida {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (tipo nomeado) | `type MyInt is (Int);` (newtype) |
| `[]T`, fatia (slice) | `List<T>` — dinâmica; `&[T]` fatia emprestada |
| `[N]T`, array | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (com buffer) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (sem buffer) | o mais próximo é `bounded<T>(1)` — a capacidade deve ser positiva |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (expressão de palavra-chave) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | cancelamento de tarefa via `nursery` |
| `defer` | `defer` (igual); + `errdefer` para limpeza apenas em erro |
| `panic` / `recover` | bloco `panic` / `recover` dentro de `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | operador `?` |
| `errors.Is` / `errors.As` | casamento de padrões em tipos soma de erro |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | literal de formato `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | caminho de módulo determinado pela estrutura de diretórios |
| `unsafe.Pointer` | `&unsafe T` ou `*const Byte` |

---

## Structs e interfaces {#structs-interfaces}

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

**`implement` explícito** — Verum não satisfaz interfaces
automaticamente pelo formato do conjunto de métodos. Isso captura
erros de digitação, documenta a intenção e torna o ferramental
dramaticamente mais rápido.

---

## Tipos soma (o que falta no Go) {#sum-types-the-thing-go-lacks}

Em Go, uniões etiquetadas são simuladas com interfaces ou cargas úteis
`interface{}`. Em Verum, elas são de primeira classe:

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

`match` é **exaustivo** — o compilador rejeita um `match` não exaustivo.

---

## Goroutines → tarefas {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` retorna um `JoinHandle<T>` (como um canal Go com buffer de 1
valor) no qual você pode aplicar `.await` — recuperando tanto o valor
quanto informações de pânico.

### Concorrência estruturada {#structured-concurrency}

Esta é a maior evolução. O `go f()` de Go tem semântica
"disparar e esquecer" (fire-and-forget); `nursery` de Verum delimita o
tempo de vida das tarefas:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garantido: toda tarefa iniciada já concluiu neste ponto.
}
```

Sem "encanamento de contexto" — o cancelamento se propaga pelo escopo
de `nursery` automaticamente.

---

## Canais {#channels}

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

Diferente de Go, a forma bloqueante e a forma suspensiva são MÉTODOS
DIFERENTES — nada é implicitamente assíncrono. `send` / `recv` bloqueiam
a thread da mesma forma que uma operação de canal Go bloqueia uma
goroutine; `send_async(v).await` e `recv_fut().await` são as formas que
cedem controle ao executor em vez disso:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Os construtores:

- MPSC — `bounded<T>(N)` limitado, `channel<T>()` ilimitado. Ambos
  devolvem `(Sender<T>, Receiver<T>)`; `bounded_channel` e
  `unbounded_channel` são sinônimos.
- Fan-out — `broadcast_channel<T>(N)` entrega
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` fornece
  receptores adicionais.
- Uso único — `oneshot<T>()` entrega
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

## Erros são valores {#errors-are-values}

Sem `err != nil`. Use `Result<T, E>`:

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
// file é descartado automaticamente (o que o fecha) ao fim do escopo.
```

O `?` faz o trabalho. Para limpeza de recursos que não deve executar em
erro: `defer`. Limpeza apenas em caso de erro: `errdefer`.

---

## Tipos de erro {#error-types}

```go
// Go: tipado por string ou type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: casamento de padrões no tipo soma de erro
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Genéricos {#generics}

Os genéricos de Go (1.18+) são próximos aos de Verum. Diferenças:

- Sintaxe de restrição: `T Comparable` → `T: Eq + Ord`.
- Restrições negativas: `T: Send + !Sync` — sem equivalente em Go.
- De ordem superior (higher-kinded): `<F<_>: Functor>` — sem equivalente em Go.
- Tipos associados: de primeira classe em Verum.

---

## Pacotes {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implícito — determinado pelo diretório |
| `import "foo/bar"` | `mount foo.bar` |
| funções `init()` | Função init explícita chamada de `main()` (ou `OnceLock<T>` preguiçoso) |
| `go.mod` | `Verum.toml` (também aceita `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / resolução de arquivo de trava em `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cogs (os pacotes de Verum) seguem a regra do órfão: uma implementação
deve residir no cog que define o protocolo ou o tipo implementador. Use
invólucros newtype para cola entre cogs. Implementações sobrepostas sem
`@specialize` são rejeitadas com `error<E405>` sob coerência `strict`
padrão; implementações órfãs não sobrepostas atualmente emitem um aviso
`[coherence]`.

---

## Sem `nil` {#no-nil}

`nil` não existe. Use `Maybe<T>` para valores opcionais:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Sem desreferências de ponteiro `nil` por construção.

---

## Desempenho {#performance}

- **Referências CBGR (< 15 ns de orçamento de projeto, tipicamente poucos
  nanosegundos por verificação)** têm aproximadamente o custo de uma
  verificação de limites em Go — muito mais baratas que um incremento de
  contagem de referências. A análise de escape elimina a verificação
  completamente para referências que podem ser promovidas a `&checked T`.
- **Binários nativos via LLVM** com otimização agressiva — mirando
  paridade com C nativo.
- **Sem GC.** Gerenciamento de memória via RAII + CBGR. Sem pausas de GC.
- **`Mutex<T>` é suportado pelo SO (futex)**: `core.sync.mutex.Mutex<T>`
  bloqueia a thread do SO em contenção, com baixo overhead sem contenção
  e sem espera ativa (busy-spinning). Evite manter um guarda de `Mutex<T>`
  entre pontos `.await`; use canais assíncronos (`bounded<T>` / `channel<T>`)
  para coordenação não bloqueante de tarefas.

---

## Ferramental {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Prevenção estática de condições de corrida de dados via CBGR, exclusividade de `&mut` e `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (suíte de linter) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (temporização de fases do compilador e modelo de custo estático de CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (integrado) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instrumenta contadores de função; exportação de arquivo ainda não implementada) |
| `delve` (depurador) | `verum dap` (servidor DAP) |

---

## Testes {#testing}

As primitivas de teste de Verum vivem em atributos, não em convenções
de nomenclatura:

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

Testes de propriedade são de primeira classe — sem boilerplate de
`testing/quick`, sem import de `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Diferenças notáveis:

- **Sem parâmetro `t *testing.T`** — asserções entram em pânico, o
  executor captura o pânico. O modelo tem formato de libtest, não de
  `testing.T`.
- **`@test_case(args…)` em vez de laços baseados em tabela** — cada
  linha torna-se sua própria entrada de teste (`name[0]`, `name[1]`, …)
  para que uma falha aponte para o caso exato.
- **Testes vivem sob `tests/`**, não ao lado do código de produção com
  um sufixo `_test.go`.
- **Saída de CI**: `verum test --format junit | tap | sarif | json`
  já vem integrado. Sem adaptador no estilo `gotestsum`.

A referência completa está em **[Ferramental → Testes](/pt-br/docs/tooling/testing)**;
o passo a passo em **[Tutoriais → Passo a passo de testes](/pt-br/docs/tutorials/testing-walkthrough)**
espelha o ciclo orientado a testes que um desenvolvedor Go esperaria.

---

## Primeiros obstáculos comuns {#common-first-pain-points}

1. **"Por que protocolos e não duck typing?"** — blocos `implement`
   explícitos deixam a intenção clara e capturam erros de digitação.
2. **"Onde está o `context.Context`?"** — use o sistema de contextos de
   Verum: `using [Logger, Database, Clock]` na assinatura, `provide` no
   chamador. Sem encanamento manual.
3. **"Onde está o `error` como segundo valor de retorno?"** —
   `Result<T, E>` é um único valor de retorno; `?` é o encanamento de
   erros.
4. **"Por que `Sender<T>` é clonável?"** — canais em Verum são MPSC
   (múltiplos produtores, consumidor único); clone o transmissor,
   mantenha o receptor. Os canais de Go são MPMC por padrão (uma escolha
   de projeto diferente).

---

## Veja também {#see-also}

- **[Tour pela linguagem](/pt-br/docs/getting-started/tour)**
- **[Tipos de refinamento](/pt-br/docs/language/refinement-types)** — tipos
  que fazem a modelagem de domínio para você.
- **[Concorrência estruturada](/pt-br/docs/language/async-concurrency#nursery-structured-concurrency)**
  — a parte que Go está adicionando por meio de propostas experimentais;
  Verum já tem agora.
