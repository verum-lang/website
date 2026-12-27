---
sidebar_position: 5
title: "Quoting Multiestágio"
description: "Metaprogramação estagiada de N níveis em Verum — meta(N), quote(M), lift entre estágios, $(stage N){ ... } e escapes $$."
locale: "pt-br"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/pt-br/docs/language/meta/staging"
---

# Quoting multiestágio {#multi-stage-quoting}

Na metaprogramação de estágio único, uma `meta fn` executa no **estágio 1** e
produz código para o **estágio 0** (tempo de execução). Verum generaliza isso
para **quoting de N estágios**: uma função de estágio 2 gera funções meta de
estágio 1, uma função de estágio 3 gera funções de estágio 2, e assim por
diante.

## Início rápido {#quick-start}

Separe o estagiamento em tempo de compilação (`@const fn` avaliada em
constantes `const`) da execução em tempo de execução no estágio 0 em
`fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Estágios e aritmética de estágios {#stages-and-stage-arithmetic}

| Estágio | Sintaxe | Gera |
|:-------:|---------|------|
| 0 | `fn` (tempo de execução) | Executa em tempo de execução |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` ou `quote(0) { ... }` → código de estágio 0 |
| 2 | `meta(2) fn` | `quote { ... }` ou `quote(1) { ... }` → código `meta fn` de estágio 1 |
| 3 | `meta(3) fn` | `quote { ... }` ou `quote(2) { ... }` → código `meta(2) fn` de estágio 2 |

O invariante fundamental de coerência de estágio (`grammar/verum.ebnf`
`meta_modifier` e `quote_expr`, imposto pelo código de erro **`M405`**):

> Dentro de uma função no estágio `N`, `quote { ... }` simples direciona para
> o estágio `N - 1`. Um `quote(M) { ... }` explícito **deve satisfazer `M < N`**.

Escrever `quote(2) { ... }` diretamente dentro de uma `meta(2) fn` é um erro de
estágio (`M405: Quote stage 2 >= current stage 2`); uma função de estágio 2
coloca entre quote código de **estágio 1** com `quote(1) { ... }` (ou `quote { ... }`
simples), e dentro dessa `meta fn` de estágio 1 gerada, `quote(0) { ... }` (ou
`quote { ... }` simples) coloca entre quote código de **estágio 0**.

## Quando o multiestágio vale a pena {#when-multi-stage-is-worth-it}

A maior parte do código em tempo de compilação precisa apenas do estágio 1.
Recorra a `meta(2)` quando tiver um problema genuíno de geração em dois níveis:

- **Bibliotecas geradoras de macros** — uma biblioteca gera derives ou codecs
  especializados de estágio 1 adaptados a um esquema ou protocolo fornecido pelo
  usuário.
- **Especialização estagiada** — o estágio 2 emite um gerador de estágio 1
  especializado para dimensões ou layouts fixos, que o estágio 1 então expande
  em kernels de tempo de execução.
- **Geradores de táticas** — o estágio 2 produz táticas de prova reutilizáveis
  de estágio 1.

## Declarando uma função de estágio 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Estágio 2 gera código de Estágio 1 com quote(1) (ou quote simples):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Estágio 1 gera código de tempo de execução de Estágio 0 com quote(0) (ou quote simples):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Lendo de fora para dentro:

1. `meta(2) fn generator_for<T>` executa no estágio 2.
2. `quote(1) { ... }` rebaixa o estágio de 2 para 1, produzindo os tokens de
   uma `meta fn inner()` de estágio 1.
3. Dentro de `inner()`, `quote(0) { ... }` rebaixa o estágio de 1 para 0,
   produzindo uma função de tempo de execução.

## Referências entre estágios {#cross-stage-references}

Uma vinculação criada no estágio `N` **não é implicitamente visível** dentro de
um bloco entre quote direcionado ao estágio `N - 1` ou inferior; você deve
cruzar a fronteira de estágio explicitamente. Três mecanismos tratam disso:

### `lift(expr)` — eleva um valor para tokens {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` avalia `expr` no estágio atual e incorpora seu valor como um
literal de token na saída entre quote (açúcar sintático para
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // vinculação de estágio 1
    quote(0) {
        let y: Int = lift(x);    // gravado como literal 42 no código de estágio 0
    }
}
```

### `$(stage N){ expr }` — escape explícito de estágio {#stage-n-expr-explicit-stage-escape}

Avalia `expr` no estágio `N` e faz splice do resultado no quote envolvente:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Profundidade de splice multiestágio (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

O número de caracteres `$` iniciais seleciona quantos níveis de quote acima um
splice lê:

- `$var` — faz splice a partir do produtor do quote envolvente (estágio `N - 1`
  dentro de um gerador de estágio `N`, ou estágio 1 dentro de um quote de estágio 0).
- `$$var` — faz splice a partir de um nível de quote mais externo (estágio 2
  em um quote de estágio 0 aninhado dentro de um quote de estágio 1).
- `$$$var` — faz splice a partir de dois níveis mais externos (estágio 3 no
  estágio 0).

A mesma regra se aplica a splices de expressão (`${expr}`, `$${expr}`) e
repetições (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // inserido verbatim por splice do estágio 2 no estágio 0
            }
        }
    }
}
```

Escrever `$body` no `quote(0)` interno procuraria uma vinculação de estágio 1
chamada `body` em vez do parâmetro de estágio 2.

## Erros de incompatibilidade de estágio {#stage-mismatch-errors}

O compilador rastreia o estágio de cada função, quote e vinculação, gerando
erros estruturados da série `M` e avisos de lint `W10xx` em caso de violações:

| Código | Causa | Correção |
|--------|-------|----------|
| `M006` | Nível de estágio inválido em `meta(N)` ou `quote(M)` | Use um nível de estágio inteiro não negativo válido |
| `M007` | Violação de coerência de estágio | Mantenha chamadas entre estágios ordenadas do estágio mais alto para o mais baixo |
| `M405` | `QuoteStageError`: `quote(target)` tem `target >= current` | Garanta `target < current` (ex.: `quote(1)` dentro de `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: valor não pode ser elevado para tokens | Extraia uma representação elevável (primitivo, `Text`, `TokenStream`, `List`) antes de chamar `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint de estágio: incompatibilidade de estágio de quote, estágio não utilizado ou rebaixamento de estágio | Alinhe as anotações de estágio com o aninhamento real dos quotes |

## Limites de `lift` {#lift-limits}

Valores com uma representação canônica de token em tempo de compilação podem
ser elevados (primitivos como `Int`, `Float`, `Bool`, `Char`, `Text`,
`TokenStream`, `Token` e `List` de valores eleváveis). Valores sem uma
representação no código-fonte não podem ser elevados e falham com **`M406`**:

- Ponteiros de função ou closures.
- Referências (`&T`, `&checked T`, `&unsafe T`).
- Handles opacos de tempo de execução (sockets, descritores de arquivo, mutexes).

Extraia metadados serializáveis (nomes, contagens, constantes primitivas) antes
de chamar `lift(...)`.

## Estagiamento e higiene {#staging-and-hygiene}

Cada estágio mantém seu próprio conjunto de escopos de higiene. Use
`Hygiene.stage_unique_ident(base)` (ou `StageInfo.stage_unique_ident(base)`)
ao gerar identificadores que devem permanecer distintos através de estágios
aninhados:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // vinculação distinta gerada no estágio 2
                let $inner_name = 2;   // vinculação distinta gerada no estágio 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Depurando código multiestágio {#debugging-multi-stage-code}

1. **Contexto `StageInfo` (`core.meta.contexts.StageInfo`)** — consulte o estado
   do estágio diretamente dentro de uma `meta fn` e registre-o via
   `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Limites por estágio: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnósticos de incompatibilidade de estágio** — relatam o span infrator
   junto com o estágio atual, o estágio alvo e a dica corretiva na mensagem de
   diagnóstico.

## Exemplo prático — especialização estagiada de kernels {#practical-example-staged-kernel-specialisation}

Um gerador de estágio 2 aceita dimensões de tensor em tempo de compilação e
emite uma função meta de estágio 1 adaptada a esse formato, que por sua vez
emite uma função de tempo de execução de estágio 0 com o tamanho de bloco
(*tile*) computado incorporado diretamente:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Veja também {#see-also}

- **[Modelo de compilação](./compilation-model)** — pipeline multipasso e
  garantias da sandbox.
- **[Quote e higiene](./quote-and-hygiene)** — quoting de estágio único e
  higiene por conjuntos de escopos.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` e `StageInfo`.
- **[Diagnósticos](./error-codes)** — `M006`, `M007`, `M405`, `M406` e
  `W1000`–`W1002`.
