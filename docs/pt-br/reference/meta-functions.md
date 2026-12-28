---
sidebar_position: 9
title: "Metafunções"
description: "O registro completo de funções de tempo de compilação com prefixo @ e primitivas do compilador em posição de expressão."
locale: "pt-br"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/pt-br/docs/reference/meta-functions"
---

# Metafunções {#meta-functions}

Verum usa o prefixo `@` de forma consistente para construtos de tempo de compilação
e intrínsecos do compilador: atributos de declaração (`@derive(Clone)`), macros
definidas pelo usuário (`@sql_query("...")`) e as **metafunções** em posição de
expressão documentadas aqui. Não existe sufixo `!` ao estilo Rust em nenhum lugar
da linguagem.

O compilador valida toda chamada `@name(...)` em posição de expressão contra um
único registro autoritativo (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
compartilhado pelo analisador sintático (`verum_fast_parser`), verificador de tipos
(`verum_types`) e gerador de código VBC (`verum_vbc`).

## Modelo mental e gramática {#mental-model-and-grammar}

A gramática enumera vinte e um nomes centrais de metafunções diretamente sob
`meta_function_name`; as demais formas registradas em posição de expressão chegam
à posição de expressão por meio de `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Um exemplo mínimo combinando configuração em tempo de compilação, conversão de
tokens em texto e operações numéricas polimórficas:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Imposição do registro e diagnósticos {#registry-enforcement-and-diagnostics}

Todo `@name(...)` em posição de expressão é verificado contra
`verum_ast::meta_fn::REGISTRY` (mais o namespace aberto `@builtin_*`) antes que
a inferência de tipos atribua um tipo de resultado. Nada passa silenciosamente para
`Unit` ou `nil`.

| Código | Condição | Exemplo |
|--------|----------|---------|
| `E0410` | Metafunção desconhecida (erro de compilação fatal): `@name` não está em `verum_ast::meta_fn::REGISTRY`, nem em `@builtin_*`, nem é uma declaração `meta` no escopo. Inclui uma sugestão "did you mean" quando dentro da distância de edição 3. | `@zzznotathing(1)` |
| `E0441` | `@name` corresponde a uma macro `meta` declarada no módulo, mas a expansão de macros em nível de expressão ainda não é rebaixada. | `@my_macro(1)` |
| `E0442` | `@name` está registrada com `Status::Unimplemented` (reservada pela linguagem, não há rebaixamento). Recusada pelo nome em vez de retornar `nil`. | `@type_name(Int)` |
| `E0443` | A contagem de argumentos viola o contrato `Arity` registrado (`Exact`, `Range` ou `AtLeast`). | `@abs(1, 2, 3)` ou `@abs()` |
| `E0444` | O tipo de argumento viola o contrato `ArgKind` registrado (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), ou um marcador de tipo cúbico é usado em posição de valor. | `@sqrt("text")` ou `@intrinsic(foo)` |
| `E0445` | Diagnóstico em tempo de compilação gerado pela própria chamada `@error("...")` do programa. | `@error("unsupported target")` |
| `E0446` | Metafunção de aridade não nula nomeada de forma isolada sem parênteses (não pode ser passada como valor de primeira classe; envolva em uma lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="@name isolado vs @name()"}

Metafunções de aridade zero (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) podem ser escritas com ou sem parênteses:
`@file` e `@file()` são idênticos.

Metafunções com aridade exata diferente de zero não podem ser passadas isoladas como
valores de função. Envolva-as em uma lambda:

```verum
// Recusado com E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Válido:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Avaliação em tempo de compilação e intervalos cúbicos {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Aridade:** `AtLeast(1)` (`[Any]`) · **Lista da gramática:** sim · **Status:** Implementada

Força a avaliação em tempo de compilação de uma expressão em contextos onde a
avaliação constante é exigida (por exemplo, tamanhos de arrays ou declarações de constantes).
`@const` exige rebaixamento de valor em tempo de compilação; uma expressão que não possa ser
materializada antes da geração de código VBC é rejeitada.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Primitivas de intervalo cúbico {#cubical-interval-primitives}

Seis operações de intervalo registradas executam no núcleo de tipos cúbico com
operandos `Interval` verificados:

| Função | Aridade | Argumentos | Retorno | Status |
|--------|---------|------------|---------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implementada |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implementada |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implementada |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementada |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementada |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implementada |

- `@builtin_i0` e `@builtin_i1` produzem os extremos de intervalo `0` e `1`.
- `@builtin_interval_rev(i)` calcula a reversão de extremos (`1 - i`).
- `@builtin_interval_meet(i, j)` e `@builtin_interval_join(i, j)` calculam o
  encontro (`i ∧ j`) e a junção (`i ∨ j`) do reticulado de De Morgan.
- `@builtin_interval_eq(i, j)` compara dois termos de intervalo quanto à igualdade.

### `Glue` na face vazia {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` constrói um valor de `Glue<A>(@builtin_i0, family, evidence)`. Passe o extremo primitivo diretamente. Uma variável chamada `i0` não consegue estabelecer que a face é vazia. O compilador verifica `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (onde `core.math.hott.I` é o alias da stdlib para `Interval`) e `base: A`. Não há paredes nessa face, portanto nenhum mapa de equivalência é executado.

Projeções repetidas podem retornar a mesma base. Para preservar a propriedade (ownership), `@builtin_glue_empty` rejeita uma base afim ou um empréstimo exclusivo com `E405`.

`@builtin_unglue(g)` retorna a base global do tipo `A` armazenada no valor verificado `g`. Passar um valor fora de `Glue` gera `E0444`. Essa regra em tempo de execução não constrói grafos em faces não vazias nem admite termos `Glue` não verificados no núcleo.

### O namespace aberto `@builtin_*` {#the-open-builtin-namespace}

O namespace `@builtin_*` inclui as operações de intervalo e `Glue` registradas acima. Para nomes sem uma entrada em `REGISTRY`, o compilador usa a declaração da biblioteca padrão e qualquer regra de tipagem dedicada. As seguintes operações cúbicas têm suas próprias regras.

- `@builtin_hcomp(phi, walls, base)` — composição homogênea sobre uma extensão de
  intervalo `phi: Interval`, família de paredes `Interval -> A` e testemunha base `base: A`
  (3 argumentos).
- `@builtin_path_app(p, i)` — aplica um `Path` cúbico `p` em `i: Interval`
  (2 argumentos).
- `@builtin_transport(p, x)` — transporta `x` ao longo de um caminho de tipos `p`
  (2 argumentos).

Usar um marcador de **tipo** cúbico (como um alvo de alias `@builtin_*` em nível de tipo)
em posição de valor é rejeitado com `E0444`.

## Diagnósticos em tempo de compilação {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Aridade:** `Exact(1)` (`[TextLiteral]`) · **Lista da gramática:** sim · **Status:** Implementada

Emite um erro em tempo de compilação (`E0445`) carregando a mensagem literal e aborta
a compilação. O argumento deve ser um literal de texto (`E0444` caso contrário).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Aridade:** `Exact(1)` (`[TextLiteral]`) · **Lista da gramática:** sim · **Status:** Implementada

Emite um aviso em tempo de compilação carregando a mensagem literal e continua
a compilação, avaliando para `()`. O argumento deve ser um literal de texto.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipulação de tokens {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Aridade:** `Exact(1)` (`[Any]`) · **Lista da gramática:** sim · **Status:** Implementada

Retorna o texto-fonte formatado de `expr` como uma constante `Text` em tempo de compilação
sem avaliar `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Aridade:** `AtLeast(0)` (`[Any]`) · **Lista da gramática:** sim · **Status:** Implementada

Dobra zero ou mais argumentos literais em uma única constante `Text` em tempo de
compilação. `@concat()` com zero argumentos é válido e avalia para a string
vazia `""`. Argumentos não literais são recusados no momento do rebaixamento.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Configuração de compilação {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Aridade:** `Exact(1)` (`[CfgPredicate]`) · **Lista da gramática:** sim · **Status:** Implementada

Avalia um predicado de configuração em tempo de compilação via `CfgEvaluator` e
produz uma constante `Bool`. Formas de predicado suportadas:

- Flag de funcionalidade: `@cfg(feature = "async")`
- SO / arquitetura / largura de ponteiro / endianness de destino: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Família de plataforma / modo: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Combinadores: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Como atributo de declaração ou de bloco, `@cfg` exclui itens, métodos,
casos de variante, campos de payload e blocos de instrução inativos antes da verificação de tipos. Veja
[Atributos](/pt-br/docs/language/attributes#conditional-compilation-cfg) e
[Registro de Atributos](/pt-br/docs/reference/attribute-registry#conditional-compilation).

## Localização no código-fonte {#source-location}

Todas as cinco metafunções de localização no código-fonte recebem zero argumentos (`Exact(0)`), estão
listadas em `meta_function_name` e podem ser escritas de forma isolada (`@file`) ou chamadas
(`@file()`).

:::caution{title="Saída atual de geração de código para @file, @line e @column"}

`@module()` e `@function()` produzem o caminho do módulo envolvente e o nome da
função. `@line()` e `@column()` atualmente avaliam para `0`, e `@file()`
retorna o prefixo do módulo envolvente enquanto posições-fonte por chamada ainda não
são encadeadas na geração de código VBC.

:::

### `@file()` {#file}

Retorna o identificador de arquivo da localização atual no código-fonte como `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Retorna o número da linha no código-fonte como `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Retorna o número da coluna no código-fonte baseado em 1 como `Int`.

### `@module()` {#module}

Retorna o caminho pontilhado do módulo atual como `Text` (por exemplo
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Retorna o nome simples da função envolvente como `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numéricas {#numeric}

Quatorze metafunções numéricas são rebaixadas diretamente para instruções VBC únicas. Elas
entram em posição de expressão por meio de `meta_call`, e cada uma é implementada
com aridade fixa e verificações de argumento numérico.

Cinco são **polimórficas sobre `Numeric`** (`Int` ou `Float`): se todos os argumentos
forem `Int`, o resultado é `Int`; se qualquer argumento for `Float`, o resultado se amplia
para `Float`:

| Função | Aridade | Argumentos | Retorno | Status |
|--------|---------|------------|---------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` ou `Float` | Implementada |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implementada |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implementada |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` ou `Float` | Implementada |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` ou `Float` | Implementada |

Nove recebem **ponto flutuante e retornam `Float`** (argumentos inteiros sofrem coerção):

| Função | Aridade | Argumentos | Retorno | Status |
|--------|---------|------------|---------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implementada |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Recorrência Int polimórfica:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Escapes de backend {#backend-escape-hatches}

Estas formas de baixo nível visam diretamente VBC, assembly em linha, LLVM ou MLIR.
O código de aplicação deve preferir funções normais da biblioteca padrão; estes nomes
existem principalmente para `core/` e código de sistemas de baixo nível.

| Função | Aridade | Argumentos | Retorno | Status | Notas |
|--------|---------|------------|---------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido pelo intrínseco | Implementada | Despacha um intrínseco VBC nomeado. O primeiro argumento deve ser um literal de texto (`E0444` em identificadores isolados). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | inferido pelo contexto | Implementada | Emite um intrínseco VBC por identificador de opcode isolado (usado em `core/math/`). O primeiro argumento deve ser um identificador. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implementada | Instrução de assembly em linha / barreira (ex.: `@asm("lfence")`). Avalia para `()` como no-op no interpretador sequencial do Nível 0; a emissão nativa visa o Nível 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido pelo contexto / `()` | Implementada | Escape hatch de backend LLVM em posição de expressão; avalia para `()` no Nível 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferido pelo contexto / `()` | Implementada | Normalmente escrito como atributo de declaração (`@llvm_only(reason = "...")`); também aceito em posição de expressão com o mesmo rebaixamento de `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Não implementada** (`E0442`) | Reservada; recusada no momento da chamada. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Não implementada** (`E0442`) | Reservada; recusada no momento da chamada. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Não implementada** (`E0442`) | Reservada; recusada no momento da chamada. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Não implementada** (`E0442`) | Reservada; recusada no momento da chamada. |

## Introspecção em tempo de execução {#runtime-introspection}

| Função | Aridade | Argumentos | Retorno | Status | Notas |
|--------|---------|------------|---------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Extrai o índice da tag discriminante de um valor de tipo soma via `GetTag` do VBC. |
| `@has_gpu()` | `Exact(0)` | — | — | **Não implementada** (`E0442`) | Reservada; recusada no momento da chamada. |

## Tratamento de erros e assincronicidade {#error-handling-and-async}

| Função | Aridade | Argumentos | Retorno | Status | Notas |
|--------|---------|------------|---------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementada | Avalia `expr` (invocando uma closure de zero argumentos se fornecida) dentro de uma fronteira `TryBegin`/`TryEnd` do VBC, retornando `Result.Ok(v)` ou `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementada | Captura violações de segurança de memória CBGR de `expr` ou de uma closure de zero argumentos como `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implementada | Executa uma expressão assíncrona de forma síncrona no Nível 0 e produz seu resultado. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implementada | Aceita 1 ou 2 argumentos (usado tanto como modificador de nursery de 1 argumento, como `nursery @timeout(100.ms) { ... }`, quanto na forma de chamada de 2 argumentos); produz o primeiro argumento avaliado. |

## Memória e CBGR {#memory-and-cbgr}

| Função | Aridade | Argumentos | Retorno | Status | Notas |
|--------|---------|------------|---------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implementada | Transfere a propriedade de `val` e suprime seu destrutor. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implementada | Testa a identidade de referência/ponteiro (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Lê a geração CBGR carregada por uma referência. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementada | Lê a geração CBGR armazenada no cabeçalho da alocação. |

## Coleções e desempacotamento {#collections-and-unwrapping}

| Função | Aridade | Argumentos | Retorno | Status | Notas |
|--------|---------|------------|---------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implementada | Extrai o campo de payload 0 de um `Maybe<T>` ou variante com dados; entra em pânico se ausente. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implementada | Aloca uma `List<T>` vazia com uma dica de capacidade opcional. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implementada | Aloca uma `List<Byte>` empacotada por byte vazia (1 byte por elemento; padrão de capacidade 16 quando omitido). |

## Introspecção de tipos {#type-introspection}

:::caution{title="Reservadas e recusadas (E0442)"}

Todas as treze metafunções de introspecção de tipos em posição de expressão abaixo
estão registradas em `verum_ast::meta_fn::REGISTRY` com `Status::Unimplemented`.
Chamar qualquer uma delas em posição de expressão é recusado com `E0442` nomeando a
metafunção em vez de retornar `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Para tamanho, alinhamento, stride, nome de tipo e ID de tipo, use
[Propriedades de Tipo](/pt-br/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). Dentro de declarações `meta fn`, use o
metacontexto `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Todas as formas que recebem tipo passam o tipo como um **argumento posicional** entre
parênteses (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), e não como um
argumento de tipo genérico.

| Função | Aridade | Argumentos | Lista da gramática | Retorno pretendido | Status |
|--------|---------|------------|--------------------|--------------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | sim | `Text` (prefira `T.name`) | **Não implementada** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | sim | `List<(Text, Type)>` | **Não implementada** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | sim | `Type` | **Não implementada** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | sim | `List<(Text, Type)>` | **Não implementada** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | sim | `List<(Text, Type)>` | **Não implementada** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | sim | expressão de campo | **Não implementada** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | sim | `Bool` | **Não implementada** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | sim | `Bool` | **Não implementada** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | sim | `Bool` | **Não implementada** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | sim | `Bool` | **Não implementada** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | não | `Int` (use `T.size`) | **Não implementada** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | não | `Int` (use `T.alignment`) | **Não implementada** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | não | `Int` (use `T.id`) | **Não implementada** (`E0442`) |

### Assinaturas de superfície pretendidas {#intended-surface-signatures}

- **`@type_name(T)`** — nome canônico de `T` como `Text` (por exemplo
  `"cog.models.User"`). Equivalente a `T.name`.
- **`@type_of(expr)`** — valor de tipo em tempo de compilação de `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — descritores de campos de um tipo registro
  em ordem de declaração.
- **`@variants_of(T)`** — descritores de variantes de um tipo soma.
- **`@field_access(instance, "field")`** — acesso a campo em tempo de compilação por nome
  literal de campo.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — predicados de classificação
  `Bool`.
- **`@implements(T, P)`** — teste de conformidade de protocolo `Bool`.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — substituídas pelas propriedades
  de tipo `T.size`, `T.alignment` e `T.id`.

```verum
// Forma de reflexão pretendida dentro de uma meta fn (usando métodos TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Builtins de meta para ativos de compilação e informações do projeto {#build-asset-and-project-info-meta-builtins}

:::caution{title="Fora do registro de expressões @ (E0410 se chamado com @)"}

Os auxiliares de carregamento de ativos e carimbo de versão abaixo são registrados como
builtins do metainterpretador sob `BuildAssets` e `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` e
`project_info.rs`), **não** em `verum_ast::meta_fn::REGISTRY`. Escrever
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()` ou `@project_build_time_ms()` em posição de
expressão comum falha com erro de compilação fatal `E0410`.

Dentro de uma `meta fn`, acesse ativos de compilação e metadados do projeto por meio dos
contextos `BuildAssets` e `ProjectInfo` (`core.meta.contexts`).

:::

### Builtins do sandbox de ativos de compilação (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Todos os caminhos são resolvidos em relação à raiz do projeto e aos diretórios de
ativos configurados:

- Caminhos absolutos (como `/etc/passwd`) são rejeitados antes de qualquer chamada ao
  sistema de arquivos.
- Travessia de caminhos (`..`) falha com um erro de sandbox.
- Links simbólicos que escapam da raiz do projeto falham na verificação de resolução de caminho.
- Os caminhos são literais relativos ao projeto, sem expansão de variáveis de
  ambiente.

| Builtin | Assinatura | Descrição | Status de `@`-expr |
|---------|------------|-----------|--------------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Carrega bytes de arquivo relativos à raiz do projeto | `E0410` como `@embed` (apenas builtin de meta) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Corresponde recursivamente arquivos do projeto em ordem lexicográfica (profundidade máxima de percurso 64; suporta `*`, `?` e `**` isolado) | `E0410` como `@embed_glob` (apenas builtin de meta) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Lê texto UTF-8 relativo à raiz do projeto | apenas builtin de meta |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Analisa um arquivo TOML de tabela raiz em um `Map` em tempo de compilação | apenas builtin de meta |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Analisa um arquivo TOML (`1` arg retorna `Map<Text, Any>`); com `fn_name` (`2` args), invoca a `meta fn` do usuário `fn_name` sobre esse mapa e retorna `Any` (tipicamente `List<Item>`) | `E0410` como `@codegen` (apenas builtin de meta) |
| `asset_exists(path)` | `(Text) -> Bool` | Verifica se um caminho de ativo existe | apenas builtin de meta |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Lista entradas de diretório sob a raiz do projeto | apenas builtin de meta |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Retorna `(size, mtime_ns, is_dir, is_file, is_symlink)` | apenas builtin de meta |

### Builtins de carimbo de versão (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

O pipeline preenche os metadados do projeto (versão do `Verum.toml`, revisão git
e carimbo de data/hora de compilação) no metacontexto. Quando a revisão git
ou a captura do relógio do sistema não estão disponíveis (ou não são preenchidas
no metacontexto), `project_git_revision()` recai para `""` e
`project_build_time_ms()` recai para `0`:

| Builtin | Assinatura | Fallback | Status de `@`-expr |
|---------|------------|----------|--------------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` como `@version_stamp` (apenas builtin de meta) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` como `@project_git_revision` (apenas builtin de meta) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` como `@project_build_time_ms` (apenas builtin de meta) |

## Resumo completo do registro {#complete-registry-summary-all-66-rows-builtin}

Todas as 68 entradas registradas abaixo correspondem literalmente a
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (além do namespace aberto
`@builtin_*`). Linhas marcadas como **Não implementada** são recusadas com
`E0442` no momento da chamada.

| Metafunção | Aridade | Tipos de argumento | Lista da gramática | Retorno | Status |
|------------|---------|--------------------|--------------------|---------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | sim | valor de expr | Implementada |
| `@builtin_i0` | `Exact(0)` | `[]` | não | `Interval` | Implementada |
| `@builtin_i1` | `Exact(0)` | `[]` | não | `Interval` | Implementada |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | não | `Interval` | Implementada |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | não | `Interval` | Implementada |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | não | `Interval` | Implementada |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | não | `Bool` | Implementada |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | não | `Glue<A>(@builtin_i0, family, evidence)` | Implementada |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | não | `A` | Implementada |
| `@builtin_*` (namespace aberto) | definido na declaração | definido na declaração | não | definido na declaração | definido na declaração |
| `@error` | `Exact(1)` | `[TextLiteral]` | sim | `!` (`E0445`) | Implementada |
| `@warning` | `Exact(1)` | `[TextLiteral]` | sim | `()` | Implementada |
| `@stringify` | `Exact(1)` | `[Any]` | sim | `Text` | Implementada |
| `@concat` | `AtLeast(0)` | `[Any]` | sim | `Text` | Implementada |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | sim | `Bool` | Implementada |
| `@file` | `Exact(0)` | `[]` | sim | `Text` | Implementada (prefixo do módulo) |
| `@line` | `Exact(0)` | `[]` | sim | `Int` | Implementada (retorna `0`) |
| `@column` | `Exact(0)` | `[]` | sim | `Int` | Implementada (retorna `0`) |
| `@module` | `Exact(0)` | `[]` | sim | `Text` | Implementada |
| `@function` | `Exact(0)` | `[]` | sim | `Text` | Implementada |
| `@type_name` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | sim | — | Não implementada (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | sim | — | Não implementada (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | sim | — | Não implementada (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | sim | — | Não implementada (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | não | — (use `T.size`) | Não implementada (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | não | — (use `T.alignment`) | Não implementada (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | não | — (use `T.id`) | Não implementada (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | não | definido pelo intrínseco | Implementada |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | não | inferido pelo contexto | Implementada |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | não | — | Não implementada (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | não | — | Não implementada (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | não | — | Não implementada (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | não | `()` | Implementada |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | não | inferido pelo contexto | Implementada |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | não | inferido pelo contexto | Implementada |
| `@with_params` | `AtLeast(1)` | `[Any]` | não | — | Não implementada (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | não | `Int` | Implementada |
| `@has_gpu` | `Exact(0)` | `[]` | não | — | Não implementada (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | não | `Int` ou `Float` | Implementada |
| `@sqrt` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@sin` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@cos` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@tan` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@log` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@exp` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@floor` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@ceil` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@round` | `Exact(1)` | `[Float]` | não | `Float` | Implementada |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | não | `Int` ou `Float` | Implementada |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | não | `Int` ou `Float` | Implementada |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | não | `Int` ou `Float` | Implementada |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | não | `Int` ou `Float` | Implementada |
| `@catch` | `Exact(1)` | `[Any]` | não | `Result<T, E>` | Implementada |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | não | `Result<T, E>` | Implementada |
| `@block_on` | `Exact(1)` | `[Any]` | não | `T` | Implementada |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | não | `T` | Implementada |
| `@forget` | `Exact(1)` | `[Any]` | não | `()` | Implementada |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | não | `Bool` | Implementada |
| `@get_generation` | `Exact(1)` | `[Any]` | não | `Int` | Implementada |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | não | `Int` | Implementada |
| `@unwrap` | `Exact(1)` | `[Any]` | não | `T` | Implementada |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | não | `List<T>` | Implementada |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | não | `List<Byte>` | Implementada |

## Veja também {#see-also}

- **[Atributos](/pt-br/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` e regras de atributos de declaração.
- **[Registro de Atributos](/pt-br/docs/reference/attribute-registry)** — todos os
  atributos de declaração registrados com seus alvos e semântica.
- **[Metaprogramação](/pt-br/docs/language/meta/overview)** — `meta fn`,
  `quote` e macros em estágios.
- **[Funções Embutidas](/pt-br/docs/reference/builtins)** — contrapartes em
  tempo de execução (`print`, `assert`, `panic`).
- **[Propriedades de Tipo](/pt-br/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` e `T.id`.
