---
sidebar_position: 1
title: De Rust
description: Mapeamento conceito a conceito para desenvolvedores Rust migrando para Verum.
locale: "pt-br"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/pt-br/docs/migrating/from-rust"
---

# Migrando de Rust {#migrating-from-rust}

Verum parecerá familiar para desenvolvedores Rust. O mapeamento geral
abaixo coloca você para escrever código rapidamente; sutilezas são
sinalizadas com **Diferenças**.

:::tip{title="Os 5 primeiros erros de compilação que desenvolvedores Rust encontram"}
1. **Literal de string para `&Text` (`E400`):** `"hello"` tem tipo possuído `Text`; passe `&"hello"` onde uma função esperar `&Text`.
2. **Macros do Rust com `!`:** não existe sintaxe de macro com `!` — escreva `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` e `@derive(...)`.
3. **Palavras curtas reservadas/não vinculáveis (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` não podem ser usadas como nomes de variáveis.
4. **Caminhos usam `.` e não `::`:** escreva `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (nunca `::` em código Verum).
5. **Contratos não falham com `verum check`:** `verum check` faz apenas verificação de tipos; execute `verum verify` para invocar o resolvedor SMT em `requires`/`ensures`/refinamentos.
:::

## Início rápido {#quick-start}

Execute este exemplo compacto para experimentar os equivalentes diretos em Verum para `struct`, `impl`, `Vec`, `String` e `Option` de Rust:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Referência rápida {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (igual) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (contagem de referências atômica; sem `Rc` não atômico separado) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — função + literal de formato |
| `format!("x = {}", x)` | `f"x = {x}"` — literal, sem macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operador, sem macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (igual) |
| operador `?` | operador `?` (igual) |
| `async fn f() -> T` | `async fn f() -> T` (igual) |
| `.await` | `.await` (igual) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (submódulo; `module a.b;` pontuado declara o caminho de módulo do arquivo atual) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` é um sinônimo aceito), `public(cog)`, `public(super)` |
| (sem equivalente) | `public(in path)` — restringe a uma subárvore nomeada |
| (sem equivalente) | `protected` — limitado ao módulo definidor pelo verificador de acesso |
| `unsafe { ... }` | `unsafe { ... }` (igual) |
| `&T` | `&T` (mas verificado por CBGR) |
| `&'a T` | `&T` — CBGR verifica a desreferência; `'a` é analisado sintaticamente, mas descartado |
| (sem equivalente) | `&checked T` — referência de custo zero provada segura |
| (sem equivalente) | `&unsafe T` — referência de custo zero não verificada |
| `*const T`, `*mut T` | `*const T`, `*mut T` (igual) |

Grafias de visibilidade não implicam regras de acesso idênticas às de
Rust. `public(super)` (`pub(super)`) concede acesso apenas ao módulo pai
imediato. `internal` é distinto de `public(cog)` e permanece limitado ao
módulo definidor; `protected` não concede acesso a tipos implementadores
ou submódulos através da verificação de acesso. Caminhos de importação de
código-fonte e carregamento de projeto também diferem na forma como
preservam declarações restritas. Veja
[Módulos → visibilidade](/pt-br/docs/language/modules#visibility) antes de
depender desses modificadores como fronteira de importação.

---

## Posse e empréstimo {#ownership-borrowing}

Mesmo modelo central. Diferenças:

**Sem anotações de tempo de vida em assinaturas.** A verificação de
geração em tempo de execução do CBGR absorve o que a análise de tempo de
vida de Rust rastreava estaticamente. A sintaxe ainda é aceita —
`fn f<'a>(x: &'a T)` é analisado sintaticamente — mas uma anotação de
tempo de vida é descartada e não restringe nada, portanto não serve como
válvula de escape para um caso que o CBGR não consiga expressar. Use
`&checked T` quando quiser que o compilador recuse código que precisaria
de uma verificação em tempo de execução.

**Três níveis de referência.** `&T` é verificada por CBGR (orçamento de
projeto < 15 ns, tipicamente na casa de poucos nanossegundos por desreferência —
uma única comparação local de linha de cache de geração+época). A análise de escape
promove a maioria dos `&T` para `&checked T` (custo zero) em tempo de
compilação. Use `&checked T` **explicitamente** quando quiser que o
compilador recuse código que de outra forma forçaria uma verificação em
tempo de execução. `&unsafe T` é para FFI e primitivas.

**Sem "brigar com o borrow checker".** A maior parte do que um
desenvolvedor Rust precisava reestruturar por causa de tempos de vida,
Verum aceita diretamente — a um pequeno custo em tempo de execução que
a análise de escape frequentemente elimina.

---

## Enums → tipos soma {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

A construção é `Shape.Circle { radius: 1.0 }` (com o ponto) —
construtores de variantes são colocados no espaço de nomes sob o tipo.

---

## Traits → protocolos {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Tipos associados são `type Item;`
(igual). Métodos padrão são fornecidos no corpo do protocolo.

**Extensão de protocolo**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Coerência**: mesma "regra do órfão" que Rust — pelo menos um entre o
protocolo ou o tipo deve pertencer ao cog que fornece a implementação.
Implementações sobrepostas sem `@specialize` são erros rígidos
(`error<E405>`) sob a coerência padrão `strict`, enquanto
implementações órfãs não sobrepostas atualmente emitem um aviso `[coherence]`
em vez de falhar a compilação. Trate esse aviso como um erro que
você deve resolver (use um wrapper newtype ao fazer ponte entre tipos e
protocolos estrangeiros).

---

## Tratamento de erros {#error-handling}

- `Result<T, E>` — API idêntica (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API idêntica.
- Tipos soma de erro no estilo `thiserror`: implemente `Display` (e `Debug`)
  explicitamente no seu tipo soma (no caminho comum de compilação, as
  derivações embutidas expandem `Clone`, `Hash`, `PartialEq`, `Eq`, além de
  `Ord`/`Default` em registros; `@derive(Debug, Display, Error)` atualmente
  emite `W0507`).
- `anyhow::Error`: use `core.base.result.Error` (também exportado como
  `core.base.Error` — um tipo genérico leve que carrega `message: Text`)
  além dos seus próprios erros tipados onde importar.

**`throws(E)`**: para funções que podem lançar um tipo de erro específico —
como em Swift 6. `throw E` internamente, `?` para propagar.

**`try { } recover { } finally { }`**: tratamento estruturado de erros.
Como um bloco `match`, porém no nível de instrução, com limpeza garantida.

---

## Iteradores {#iterators}

Mesmo modelo mental. Toda coleção possui `.iter()`, `.iter_mut()`,
`.into_iter()`. Todos os combinadores (`map`, `filter`, `fold`, etc.)
estão lá. Veja [stdlib → base → Iterator](/pt-br/docs/stdlib/base#iterator-and-adapters).

---

## Macros {#macros}

Sem `!`. Tudo usa `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // chamada de função + literal de formato
let s = f"hi {x}";             // Text via literal de formato
let xs = [1, 2, 3];            // literal de lista, sem macro algum
@derive(Clone)
type Foo is { ... };            // atributo
```

**Escrevendo sua própria macro procedural**: `meta fn` + `quote { ... }`.
Veja [metaprogramação](/pt-br/docs/language/meta/overview).

---

## Async {#async}

- `async fn`, `.await`, `Future<Output = T>` — igual.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — sem macro, expressão de palavra-chave.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (ou `channel<T>()` para ilimitado).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` integrado —
  concorrência totalmente estruturada.
- Sem encaixotamento `Pin<Box<Future>>` para async-trait — protocolos
  suportam métodos assíncronos nativamente.

---

## Sem std / embarcado {#no-std-embedded}

`Verum.toml` (também aceita `verum.toml`):

```toml
[language]
profile = "systems"          # permite unsafe + ponteiros brutos

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # ou use @cfg(runtime = "embedded") no código
```

Em vez de `#![no_std]`, declare o perfil `systems` e controle código
que requer alocador com `@cfg(runtime = "embedded")`. A biblioteca padrão
de Verum é unificada sob `core`; quando a configuração de runtime
embarcado está ativa, camadas de runtime dependentes de SO são omitidas e
o código embarcado visa armazenamento em pilha ou com alocador
personalizado.

---

## Unsafe {#unsafe}

Blocos `unsafe { ... }`, `unsafe fn`, blocos `extern "C"` — mesmo
formato. Adicional: `&unsafe T` como um nível de referência explícito
(você não precisa envolver em um bloco `unsafe` para guardar uma; você
precisa de `unsafe` para desreferenciar).

---

## Verificação — a novidade {#verification-the-new-part}

Esta é a razão de existir de Verum. Não há equivalente em Rust.

**Tipos de refinamento**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

O sistema de tipos rejeita chamadores que não consigam provar `b != 0`.
O motor de verificação formal prova isso onde consegue; a análise de
fluxo estreita tipos através do fluxo de controle; onde quer que o
compilador não consiga provar, você obtém um diagnóstico detalhado com
um contraexemplo.

**Contratos**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // verificado estaticamente
{ ... }
```

Evolua em estágios:
1. Comece com `@verify(runtime)` — refinamentos como asserções.
2. Adicione tipos de refinamento onde a invariante importar.
3. Atualize para `@verify(formal)` — o motor de verificação formal prova as obrigações.
4. Escale para `@verify(thorough)` para verificações obrigatórias de invariante/enquadramento/terminação, `@verify(reliable)` para validação cruzada independente com motor duplo, ou `@verify(certified)` para certificados de prova exportáveis verificados pelo núcleo.

Veja [verificação gradual](/pt-br/docs/verification/gradual-verification).

---

## Ferramental {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (conjunto de flags compatível com libtest; veja abaixo) |
| `cargo bench` | `verum bench` (amostragem por orçamento de tempo, linhas de base) |
| macro `proptest!` | atributo `@property fn(args)` — integrado, sem crate |
| `cargo-llvm-cov` | `verum test --coverage` (instrumenta contadores de função; exportação em disco / `llvm-cov` ainda não implementada) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (também aceita `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (também aceita `verum.lock`) |
| `rustup` | desnecessário — `verum` é um único binário autocontido |

---

## Testes {#testing}

A superfície de testes de Verum é integrada ao binário `verum` — sem
crates separados de `proptest`, `criterion` ou `insta` para instalar
(`verum test --coverage` também adiciona instrumentação básica de contadores
de função, embora a exportação em disco/`llvm-cov` ainda não esteja
implementada). O mapeamento mental tem formato próximo ao libtest, com
testes de propriedade nativos:

```rust
// Rust — crates separados
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — integrado
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Diferenças notáveis:

- **Sem `#[cfg(test)]`** — testes vivem sob `tests/`, nunca inline. A
  estrutura por arquivo substitui o boilerplate de `mod tests`.
- **Sem bloco `proptest!`** — `@property` é um atributo comum em uma
  função comum. Tipos de refinamento alimentam o gerador, eliminando a
  maior parte do boilerplate de `Strategy`.
- **Banco de regressão integrado** — sementes que falharam persistem em
  `target/test/pbt-regressions.json` e são reproduzidas primeiro; faça
  commit dele para cobertura permanente de CI. Sem arquivo separado como
  `proptest-regressions/`.
- **Linhas de base integradas** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` acompanham o binário.
  Formatos de saída cobrem `table`, `json`, `csv` e `markdown`.
- **Formatos de saída**: `--format pretty | terse | json | junit | tap | sarif`.
  Sem necessidade de adaptadores `cargo2junit` ou `tap-junit`.

A referência completa está em **[Ferramental → Testes](/pt-br/docs/tooling/testing)**;
o passo a passo em **[Tutoriais → Passo a passo de testes](/pt-br/docs/tutorials/testing-walkthrough)**
espelha o ciclo de desenvolvimento orientado a testes que um desenvolvedor
Rust esperaria.

---

## Primeiros obstáculos comuns {#common-first-pain-points}

1. **"Por que não há tempos de vida?"** — o CBGR trata a maioria dos
   casos em tempo de execução. Use `&checked T` quando quiser que o
   compilador garanta overhead zero.
2. **"Por que o construtor usa um ponto?"** — Variantes e funções
   associadas ficam no espaço de nomes sob o tipo (`Shape.Circle { ... }`,
   `List.new()`). Consistente em registros, tipos soma e protocolos.
3. **"Onde está o `cargo add`?"** — `verum deps add <dep>`. Os verbos de
   dependência vivem sob `deps` (`add` / `remove` / `update` / `list`) e
   os verbos de registro sob `package` (`publish` / `search` / `install`).
4. **"Como faço `Box<dyn Trait>`?"** — `Heap<dyn Protocol>`.
5. **"Onde está `mem::replace` / `mem::take`?"** — `core.base.memory.replace`
   (também `core.intrinsics.memory.replace`) substitui um valor no lugar e
   retorna o anterior; `core.base.memory.take` substitui um valor `Default`
   por `T.default()` e retorna o anterior. `Maybe<T>` também fornece
   `take(&mut self) -> Maybe<T>`. (Note que `List.take(n)` não tem
   relação — ele retorna os primeiros `n` elementos.)
6. **"Por que `f"{x}"` em vez de `format!("{x}")`?"** — strings de formato
   são literais, não macros. O compilador as valida.

---

## Veja também {#see-also}

- **[Tour pela linguagem](/pt-br/docs/getting-started/tour)** — curso intensivo de 10 minutos.
- **[Princípios de Engenharia](/pt-br/docs/foundations/principles)** — por que Verum fez
  escolhas de design diferentes.
- **[Espectro de verificação](/pt-br/docs/verification/gradual-verification)**
  — o recurso que Rust não possui.
