---
sidebar_position: 1
title: "Metaprogramação"
description: "O sistema de metaprogramação de Verum — uma única linguagem usada em tempo de compilação e em tempo de execução, unificando atributos, derives, macros, quotes, manipuladores de literais e reflexão em tempo de compilação."
locale: "pt-br"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/pt-br/docs/language/meta/overview"
---

# Metaprogramação {#metaprogramming}

A metaprogramação em Verum não é um dialeto separado. **A linguagem que você
usa em tempo de compilação é a mesma linguagem que você usa em tempo de
execução**, com o mesmo sistema de tipos, resolução de módulos, contextos e
ferramentas — executada em um estágio anterior. Não há divisão entre
`macro_rules!` e macros procedurais, nem sufixo `!` em lugar algum da sintaxe.

Esta página é o mapa do subsistema. Toda forma de superfície em tempo de
compilação em Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`,
`sql#"..."`, `f"..."`, `meta fn` e `quote { ... }` — resolve-se por meio da
maquinaria descrita aqui.

A avaliação em tempo de compilação oferece suporte a um subconjunto das formas
de expressão; aceitar a sintaxe não estabelece suporte do avaliador.
Parênteses preservam a computação. Uma avaliação não suportada produz um
diagnóstico em vez de um quotation implícito: use `quote { ... }` quando o
resultado dever ser sintaxe em vez de um valor avaliado. Declarações meta com
parâmetros genéricos não instanciados não são executadas meramente por não
terem parâmetros de valor.

## Início rápido {#quick-start}

Avalie uma função `@const` em tempo de compilação para preencher um item
`const` e inspecionar metadados de origem em tempo de compilação com `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## O que o Verum em tempo de compilação oferece {#what-compile-time-verum-gives-you}

Quatro capacidades, em ordem crescente de expressividade:

1. **Avaliação em tempo de compilação** — `@const`, dobramento de constantes
   (*constant folding*) e computação pura em tempo de compilação. Valores
   computados durante a compilação e incorporados diretamente na saída.
2. **Geração de código** — derives (`@derive`), macros de derive personalizadas
   (`@derive_macro`), transformações de atributos, `meta fn`s semelhantes a
   funções e regras declarativas `meta`.
3. **Reflexão em tempo de compilação** — inspecione tipos, campos, variantes,
   protocolos, atributos, metadados de projeto e dependências de módulos por
   meio de contextos meta tipados.
4. **Extensão de literais** — literais marcados (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) e manipuladores seguros de interpolação
   (`@interpolation_handler`).

Todas as quatro executam em um ambiente determinístico e em sandbox de tempo de
compilação, com requisitos de capacidade explícitos declarados pela mesma
cláusula `using [...]` usada para contextos de tempo de execução.

## Modelo mental em uma imagem {#mental-model-in-one-picture}

```text
código-fonte (.vr)
    │
    │  passo 1: analisa cada arquivo, registra itens e manipuladores meta
    ▼
registro meta  ────────┐
    │                  │
    │  passo 2:        │  manipuladores executam com:
    │  expande macros  │  • metadados completos de tipo
    │                  │  • entrada de fluxo de tokens / AST
    │  ◄──────────────┘  • contexto de higiene
    ▼
AST expandida
    │
    │  passo 3: verificação de tipos, CBGR, contextos, verificação
    ▼
bytecode VBC → interpretador / AOT
```

A arquitetura multipasso resolve o problema do ovo e da galinha: as macros
precisam de declarações para inspecionar, enquanto a verificação de tipos
precisa que as macros sejam expandidas antes. Ao registrar as declarações em
todos os módulos antes da expansão, ambos os passos enxergam um programa
coerente. Veja [Modelo de compilação](./compilation-model).

## As formas de superfície, em resumo {#the-surface-forms-at-a-glance}

### Atributos — anotações em tempo de compilação {#attributes-compile-time-annotations}

Toda construção prefixada por `@` em posição de declaração é um atributo
validado contra o registro de atributos do compilador:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — sintetiza `implement P for T`. Veja [Derives](./derives) para
  os derives expandidos no caminho comum do código-fonte.
- `@verify(strategy)` — seleciona a estratégia de verificação para o item.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  controla o layout de memória do tipo.
- `@cfg(predicate)` — compilação condicional em itens, métodos, campos,
  variantes e blocos.
- `@differentiable(wrt = "...")` — diferenciação automática.
- `@specialize` — especialização de implementação de protocolo.

Veja [Atributos](/pt-br/docs/language/attributes) e
[Registro de Atributos](/pt-br/docs/reference/attribute-registry) para a lista
completa.

### `meta fn` — a função em tempo de compilação {#meta-fn-the-compile-time-function}

Uma `meta fn` é uma função pura em tempo de compilação. Ela usa a sintaxe
comum de Verum para parâmetros, restrições genéricas, refinamentos e contextos
meta `using [...]`, e tipicamente retorna um `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Uma `meta fn` executa no estágio 1 (tempo de compilação) dentro da
[sandbox meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — construção estruturada de código {#quote-structured-code-construction}

`quote { ... }` constrói um `TokenStream` diretamente a partir da sintaxe de
Verum, com operadores de splice trazendo valores de tempo de compilação:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` insere por splice um valor na sintaxe entre quote. Para
  construção programática a partir de nomes, literais e fluxos, veja
  [Construindo fluxos de tokens](./quote-and-hygiene#building-token-streams).
- `$var` é um atalho para `${var}` em um identificador.
- `$[for x in xs { ... }]` repete um template de tokens sobre uma sequência.
- `$(stage N){ expr }` avalia `expr` no estágio `N` e insere o resultado por splice.
- `$$var` cruza uma fronteira de estágio dentro de quotes aninhados (veja
  [Estagiamento](./staging)).
- `lift(value)` eleva um valor de tempo de compilação para tokens no estágio atual.

Referência completa: [Quote e higiene](./quote-and-hygiene).

### Fluxos de tokens e reflexão {#token-streams-and-reflection}

Quando uma função meta precisa inspecionar tokens ou metadados de tipo
diretamente, ela usa `TokenStream` / `TokenTree` / `Token` de
`core.meta.token`, handles opacos de AST (`MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, `Statement`, `MetaBlock`) por meio de `AstAccess`, e
registros de reflexão (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
`ProtocolInfo`, `TypeKind`) de `core.meta.reflection`. Veja
[API de fluxo de tokens](./token-api).

### Manipuladores de literais {#literal-handlers}

Literais marcados (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`,
`sh#"..."`) atribuem tipos de domínio nominais em `verum_types` e fazem par
com analisadores em tempo de compilação no `LiteralRegistry` (invocado durante
`MacroExpansionPhase` em `verum_compiler::api::compile_with_config`). No
`CompilationPipeline` padrão da CLI (`verum check`, `verum run`,
`verum build`), a validação de conteúdo do `LiteralRegistry` não é executada —
`json#` e `sh#` recebem verificações estruturais básicas em tempo de análise
sintática e `sh#` é rebaixado diretamente para `ShellCommand.new(...)`.
Manipuladores definidos pelo usuário são declarados com
`@tagged_literal("tag")` e `@interpolation_handler("name")`. Veja
[Literais marcados](/pt-br/docs/language/tagged-literals) e
[Manipuladores de literais](./literal-handlers).

### Os quatro tipos de macros {#the-four-macro-kinds}

Verum organiza a geração de sintaxe em tempo de compilação em quatro formas de
superfície (veja [Tipos de macros](./macro-kinds)):

- **Derive** — `@derive(P)` em uma declaração de tipo; emite blocos `implement`.
- **Atributo** — `@name(args)` em um item; inspeciona ou transforma declarações.
- **Semelhante a função** — `@name(args)` / `@name[...]` / `@name{...}` em
  posição de expressão ou instrução, usando o prefixo `@` (nunca `!`).
- **Declarativa** — reescrita baseada em regras `meta name(x: expr) { pattern => expr }`
  (`grammar/verum.ebnf` `meta_def`).

## Os quatorze contextos em tempo de compilação {#the-fourteen-compile-time-contexts}

Toda função meta declara suas capacidades em tempo de compilação com
`using [...]`. Quatorze contextos meta estão definidos em `core.meta.contexts`:

| Contexto | Papel principal |
|----------|-----------------|
| `TypeInfo` | Reflexão de tipos — nomes, campos, variantes, genéricos, protocolos, layout |
| `AstAccess` | Análise de fluxos de tokens em handles de AST, visitação de AST, formatação, spans |
| `CompileDiag` | Erros, avisos, notas, ajuda e construtores estruturados de diagnósticos |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Leituras de arquivos com escopo do projeto (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Configuração de compilação, versão do compilador, limites ativos de recursos da sandbox |
| `MacroState` | Cache entre invocações (`cache_get`, `cache_set`, `memo`) e rastreamento de dependências |
| `SourceMap` | Rastreamento de proveniência e mapeamento de spans para código gerado |
| `StageInfo` | Estágio atual, estágio alvo de quote, cadeia de geração, limites por estágio |
| `ProjectInfo` | Metadados do manifesto do cog, dependências, recursos habilitados, target triple |
| `CodeSearch` | Consultas na base de código para funções, tipos, usos e módulos |
| `Schema` | Validação estrutural de `TokenStream`s gerados |
| `DepGraph` | Grafo de dependências de módulos, detecção de ciclos, ordem topológica |
| `MetaBench` | Temporização em tempo de compilação, uso de memória e contadores |

Grupos de contextos padrão (também em `core.meta.contexts`) agrupam
subconjuntos comuns:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
e `MetaFull`. Os detalhes completos da API estão em
**[stdlib → meta](/pt-br/docs/stdlib/meta)**.

## Higiene, em uma frase {#hygiene-in-one-sentence}

Identificadores introduzidos dentro de um `quote { ... }` não podem capturar
acidentalmente vinculações do chamador, e identificadores inseridos por splice
em um quote mantêm suas marcas de escopo originais. Veja
[Quote e higiene](./quote-and-hygiene).

## Estagiamento, em um parágrafo {#staging-in-one-paragraph}

Uma `meta fn` comum executa no estágio 1; `quote { ... }` ou `quote(0) { ... }`
dentro dela gera código de tempo de execução do estágio 0. Quando você precisa
de uma função em tempo de compilação que gera outra função em tempo de
compilação, escreva `meta(2) fn` com `quote(1) { ... }` (o estágio alvo é
sempre estritamente menor que o estágio atual). Valores entre estágios usam
`lift(value)` ou `$(stage N){ expr }`. Veja [Estagiamento](./staging).

## A sandbox meta, em um parágrafo {#the-meta-sandbox-in-one-paragraph}

Toda `meta fn` executa em uma sandbox determinística que proíbe E/S de rede,
relógios, aleatoriedade, criação de processos, código `unsafe` e variáveis
globais mutáveis. O único acesso ao sistema de arquivos permitido é o
carregamento somente leitura com escopo do projeto por meio de `BuildAssets`.
Isso mantém a compilação uma função pura de suas entradas, permitindo builds
reprodutíveis e cache incremental. Veja
[Modelo de compilação → sandbox](./compilation-model#the-meta-sandbox).

## Quando recorrer a cada ferramenta {#when-to-reach-for-what}

| Problema | Ferramenta |
|----------|------------|
| Adicionar `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` ou `Default` | `@derive(...)` |
| Definir um manipulador de derive personalizado | `@derive_macro("Name")` em uma `meta fn` |
| Avaliar inline em tempo de compilação para uma constante | `@const(expr)` ou uma `meta fn` |
| Escrever um literal tipado por domínio de SQL, regex, JSON, URI ou shell | Literal marcado integrado (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Adicionar um literal marcado específico de domínio | `@tagged_literal("tag")` em uma `meta fn` |
| Escapar valores interpolados automaticamente | `@interpolation_handler("name")` em uma `meta fn` |
| Fazer correspondência de padrões sintáticos em sintaxe mais simples | `meta name(params) { pattern => expr }` declarativa |
| Gerar código a partir de um arquivo de esquema do projeto | `meta fn` com `using [BuildAssets, Schema, CompileDiag]` |
| Produzir uma `meta fn` de estágio 1 a partir de um gerador de estágio 2 | `meta(2) fn` retornando `quote(1) { ... }` |

## Um pequeno exemplo completo {#a-complete-small-example}

Um manipulador de derive personalizado que sintetiza `to_url_query()` e
`from_url_query()` para um tipo registro usando `TypeInfo`, `Hygiene` e
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` e `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) residem em `core.net.url` (`parse_query_map` é um auxiliar local
da aplicação que divide pares `k=v&...` em um `Map<Text, Text>`). Observe que
`$[for item in list { ... }]` recebe um identificador de lista simples (não
`list.iter()`) e expande árvores de tokens brutas de `quote` — calcule
identificadores de estágio 1 (`Token.ident`, `lift`) antes de `quote` e faça a
emenda dos fluxos de tokens resultantes na repetição.

:::note{title="Status atual de expansão para derives definidos pelo usuário"}

`@derive_macro("Name")` registra manipuladores no `MetaRegistry` do compilador
durante o Passo 1. No caminho comum de compilação do código-fonte, os derives
integrados (`Clone`, `PartialEq`, `Eq`, `Hash`, além de `Ord` e `Default` em
builds de projeto) expandem diretamente, enquanto nomes de derive não
aplicados produzem `W0507`. Veja
[Implementações derivadas de protocolos](./derives).

:::

## Observabilidade {#observability}

- Os diagnósticos de `CompileDiag` fluem pelo pipeline padrão do compilador
  (`verum build`, `verum check`, LSP e CI).
- Métricas de temporização e memória em tempo de compilação ficam disponíveis
  programaticamente por meio do contexto `MetaBench`.
- Flags dedicadas de despejo de expansão de macros na CLI (`expand-macros`,
  `--show-expansions`) não estão implementadas atualmente em `verum build` ou
  `verum check`.

## Leitura adicional {#further-reading}

O restante do guia de metaprogramação:

- **[Modelo de compilação](./compilation-model)** — pipeline multipasso, sandbox,
  garantias de determinismo e limites de recursos.
- **[Tipos de macros](./macro-kinds)** — formas de derive, atributo,
  semelhante a função e declarativa.
- **[Quote e higiene](./quote-and-hygiene)** — `quote { ... }`, operadores de
  splice, `QuoteBuilder` e higiene por conjuntos de escopos.
- **[Estagiamento](./staging)** — `meta(N)` e `quote(M)` multiestágio, `lift`,
  `$(stage N){ ... }` e escapes `$$`.
- **[API de fluxo de tokens](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` e `core.meta.reflection`.
- **[Derives](./derives)** — derives incluídos e semântica exata do código gerado.
- **[Manipuladores de literais](./literal-handlers)** — literais marcados
  integrados, `@tagged_literal` e `@interpolation_handler`.
- **[Diagnósticos](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` e avisos do `MetaLinter`.

E nas seções relacionadas:

- **[Atributos](/pt-br/docs/language/attributes)** — guia de uso para
  atributos de declaração.
- **[Referência → funções meta](/pt-br/docs/reference/meta-functions)** — o
  registro completo das funções `@name(...)` em posição de expressão.
- **[Referência → registro de atributos](/pt-br/docs/reference/attribute-registry)** —
  cada atributo de declaração registrado com alvos e semântica.
- **[stdlib → meta](/pt-br/docs/stdlib/meta)** — superfície da API de cada
  contexto meta.
- **[Cookbook → escrever um derive](/pt-br/docs/cookbook/write-a-derive)** —
  passo a passo orientado a tarefas.
- **[DSL de Provas](/pt-br/docs/language/proof-dsl)** — integração de táticas e
  provas.
