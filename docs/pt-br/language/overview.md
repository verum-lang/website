---
sidebar_position: 1
title: Visão geral da linguagem
description: "O mapa da superfície da linguagem Verum — estrutura léxica, tipos, memória, contextos, propriedades computacionais, metaprogramação e provas."
locale: "pt-br"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/pt-br/docs/language/overview"
---

# Referência da Linguagem — Visão Geral {#language-reference-overview}

Esta seção é a **descrição normativa** da superfície da linguagem
Verum. Onde esta seção e a [referência da gramática](/pt-br/docs/reference/grammar-ebnf)
divergirem, a gramática prevalece — tudo o que é documentado aqui corresponde a uma
produção na gramática.

Se você é novo no Verum, leia
**[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)**
para um mapa lado a lado de 5 minutos das principais mudanças de paradigma, ou faça o
**[Primeiros Passos → Tour](/pt-br/docs/getting-started/tour)** prático. Volte
aqui sempre que quiser as regras exatas por trás de um recurso.

## As sete camadas concêntricas da linguagem {#the-seven-concentric-layers-of-the-language}

A sintaxe concreta do Verum empilha-se em **sete** camadas conceituais (Camada 0
até Camada 6). Cada camada é ortogonal, e cada camada adiciona um
tipo preciso de significado.

| Camada | Nome                                    | Formas representativas                                               |
|--------|-----------------------------------------|----------------------------------------------------------------------|
| **6**  | DSL de Provas                           | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`             |
| **5**  | Meta                                    | `meta fn`, `quote { … }`, macros com `@`, `@cfg`, emendas (*splices*) |
| **4**  | Contextos, Propriedades e Capacidades   | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3**  | Memória                                 | cópia por valor padrão, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2**  | Tipos                                   | refinamento, dependentes, protocolo, HKT, genéricos                  |
| **1**  | Expressões                              | fluxo de controle, correspondência de padrões, closures, compreensões |
| **0**  | Léxica                                  | literais, identificadores, operadores, 3 palavras-chave reservadas principais |

```mermaid
flowchart BT
    L0["Camada 0 — Léxica<br/><i>literais · identificadores · 3 palavras-chave reservadas principais</i>"]
    L1["Camada 1 — Expressões<br/><i>fluxo de controle · correspondência de padrões · closures</i>"]
    L2["Camada 2 — Tipos<br/><i>refinamento · dependentes · protocolo · HKT</i>"]
    L3["Camada 3 — Memória<br/><i>cópia por valor · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Camada 4 — Contextos, Propriedades e Capacidades<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Camada 5 — Meta<br/><i>meta fn · quote · macros com @ · @cfg</i>"]
    L6["Camada 6 — DSL de Provas<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Você pode escrever código Verum produtivo em qualquer camada. As camadas 0–1 oferecem uma
linguagem de sistemas limpa, orientada a expressões, com cópia por valor por padrão e sem
brigas com o verificador de empréstimos no primeiro dia. Adicione a Camada 2 para invariantes mais fortes,
a Camada 3 para controle de referências a custo zero e recursos `affine`/`linear`,
e a Camada 4 para injeção de dependência explícita em tempo de execução (`using [...]`)
e atenuação de capacidades (`with [...]`). As camadas 5–6 são opcionais — você
paga apenas pelo que usa.

## Escolhendo a abstração certa {#choosing-the-right-abstraction}

| Necessidade | Construto | Exemplo de sintaxe |
|---|---|---|
| Campos de dados nomeados (struct) | Tipo registro | `type User is { id: Int, name: Text };` |
| Conjunto fechado de alternativas (enum / ADT) | Tipo soma | `type State is Idle \| Running(Int);` |
| Invólucro de domínio distinto sem custo adicional | Newtype | `type UserId is (Int);` |
| Valor restringido por um predicado | Tipo de refinamento | `type Port is Int { self >= 1 && self <= 65535 };` |
| Recurso que não pode ser duplicado ou descartado silenciosamente | Tipo `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Contrato polimórfico de comportamento | Protocolo | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Injeção de dependência em tempo de execução (simulável, com escopo) | Contexto + `using` / `provide` | `fn load() using [Database, Logger]` |
| Atenuação de método/autoridade em tempo de compilação | Restrição de capacidade | `conn: Connection with [Read]` |

:::info{title="Contextos vs. Propriedades Computacionais (sem efeitos algébricos)"}
O Verum separa intencionalmente a **injeção de dependência em tempo de execução** do
**rastreamento de efeitos colaterais em tempo de compilação**, e **não** utiliza efeitos
algébricos:

| Mecanismo | Sintaxe | O que modela | Fase |
|-----------|---------|--------------|------|
| **Sistema de Contextos** | `context`, `provide`, `using [...]` | Dependências intercambiáveis em tempo de execução (`Database`, `Logger`, `FileSystem`, `Clock`) | Tempo de execução (DI explícita) |
| **Propriedades Computacionais** | Inferidas automaticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); verificadas por `pure fn` | Efeitos colaterais observados no corpo de uma função e em seus chamados | Tempo de compilação (`0 ns`) |

Nunca confunda os dois: `using [...]` lista *quais serviços precisam ser
fornecidos em tempo de execução*, enquanto as propriedades computacionais descrevem *quais
operações o compilador infere que uma função executa*.
:::

## Páginas nesta seção {#pages-in-this-section}

### Estrutura léxica e sintática {#lexical-syntactic-structure}

- **[Sintaxe](/pt-br/docs/language/syntax)** — a forma léxica e sintática
  de um programa Verum: palavras-chave, literais, operadores, caminhos, contratos
  e itens de nível superior.
- **[Literais Etiquetados](/pt-br/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` e outras etiquetas com validação gramatical em tempo de compilação.

### O sistema de tipos {#the-type-system}

- **[Tipos](/pt-br/docs/language/types)** — gramática unificada `type ... is`:
  primitivos, registros, variantes, tuplas, arrays, fatias (*slices*), funções,
  genéricos e tipos de capacidade.
- **[Tipos de Refinamento](/pt-br/docs/language/refinement-types)** — subtipagem
  por predicado, verificada por SMT em tempo de compilação.
- **[Tipos Dependentes](/pt-br/docs/language/dependent-types)** — tipos Σ,
  parâmetros dependentes de função, tipos de caminho cúbicos e famílias de tipos
  indexadas por valor.
- **[Linearidade](/pt-br/docs/language/linearity)** — tipos `linear` e `affine`
  para recursos de uso exatamente único e no máximo único, impostos em
  tempo de compilação com custo zero em tempo de execução.
- **[Universos](/pt-br/docs/language/universes)** — a hierarquia `Type(n)` / `Prop`,
  irrelevância de provas, polimorfismo de universos e aritmética de
  níveis (`max`).
- **[Polimorfismo de Linhas](/pt-br/docs/language/row-polymorphism)** — tipos registro
  abertos `{ x: Int | r }` e limites atuais da implementação.
- **[Tipos de Tensores](/pt-br/docs/language/tensor-types)** — tensores de CPU
  tipados por formato (`tensor<3, 224, 224> Float32`) com verificação de formato
  e broadcast em tempo de compilação, ao lado de `Tensor<Float32>` com formato
  dinâmico em tempo de execução em `core.math.tensor`.
- **[Protocolos](/pt-br/docs/language/protocols)** — as interfaces do Verum:
  métodos, tipos associados, GATs, especialização e restrições negativas.
- **[Genéricos](/pt-br/docs/language/generics)** — parâmetros de tipo, restrições,
  anotações de espécie (*kind*), funções de posto 2, HKT e polimorfismo de universos.
- **[Propriedades de Tipo](/pt-br/docs/language/type-properties)** — metadados de
  tipo em tempo de compilação: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Tipos de Capacidade](/pt-br/docs/language/capability-types)** —
  `Database with [Read]`, atenuação de controle de acesso no nível de tipos.

### Organização de código {#code-organisation}

- **[Funções](/pt-br/docs/language/functions)** — definições, modificadores
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), propriedades
  computacionais, geradores (`fn*`), `throws(...)`, `using [...]` e
  cláusulas de contrato (`requires`, `ensures`, `where ensures`).
- **[Padrões](/pt-br/docs/language/patterns)** — a gramática completa de padrões:
  literais, curingas, variantes, registros, fatias, intervalos, testes de tipo
  `is`, padrões ou/e e padrões com guarda.
- **[Padrões Ativos](/pt-br/docs/language/active-patterns)** — verificadores de padrão
  definidos pelo usuário: total `Even()`, parametrizado `InRange(0, 100)()`,
  parcial `ParseInt()(n)`.
- **[Desestruturação](/pt-br/docs/language/destructuring)** — padrões à
  esquerda de `let`, atribuição e parâmetros; cadeias de `let else` e `if let`.
- **[Compreensões](/pt-br/docs/language/comprehensions)** — compreensões de lista,
  fluxo (*stream*), mapa, conjunto e gerador com sintaxe unificada de cláusulas.
- **[Quantificadores](/pt-br/docs/language/quantifiers)** — expressões `forall` e `exists`
  para especificações e provas.
- **[Copadrões e Coindução](/pt-br/docs/language/copatterns)** — funções `cofix`,
  dados infinitos por meio de observações e produtividade.

### Memória {#memory}

- **[Modelo de Memória](/pt-br/docs/language/memory-model)** — cópia por valor por
  padrão, `Heap<T>` / `Shared<T>`, posse `affine` / `linear`,
  profundidade de cópia de valor e arquitetura do alocador.
- **[Referências](/pt-br/docs/language/references)** — o sistema de referências em
  três níveis `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/pt-br/docs/language/cbgr)** — Referências Geracionais Baseadas em Capacidades:
  o mecanismo de tempo de execução por trás do Nível 0.

### Módulos e contextos {#modules-contexts}

- **[Módulos](/pt-br/docs/language/modules)** — `mount`, níveis de visibilidade,
  coerência e cogs.
- **[Sistema de Contextos](/pt-br/docs/language/context-system)** — injeção de dependência
  com `context`, `provide`, `layer` e `using [...]`: contextos negativos,
  condicionais, transformados e com alias; grupos de contextos.

### Computação {#computation}

- **[Assincronia e Concorrência](/pt-br/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, combinadores de fluxo e concorrência estruturada.
- **[Tratamento de Erros](/pt-br/docs/language/error-handling)** — `Result<T, E>`,
  `throws(...)` tipado, `try` / `recover` / `finally`, `defer` /
  `errdefer` e `let else`.
- **[Metaprogramação](/pt-br/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, emenda em N estágios, árvores de tokens e macros definidas
  pelo usuário com prefixo `@`.
- **[DSL de Provas](/pt-br/docs/language/proof-dsl)** — teoremas, lemas,
  táticas, provas calculacionais e `by auto` / `by smt`.

### Fronteiras {#boundaries}

- **[Atributos](/pt-br/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` e o vocabulário completo de atributos.
- **[FFI](/pt-br/docs/language/ffi)** — blocos `extern "C"` e fronteiras `ffi { ... }`
  com contratos de acesso à memória (`memory_effects`), segurança de
  threads, protocolos de erro e posse.

## Relacionando páginas à gramática {#relating-pages-to-grammar}

Cada página desta seção corresponde a produções na
[referência da gramática](/pt-br/docs/reference/grammar-ebnf):

| Recurso                               | Página                      | Seção da gramática e produções |
|---------------------------------------|-----------------------------|--------------------------------|
| Camada léxica                         | Sintaxe, Literais Etiquetados | §1 (gramática léxica) |
| Tipos centrais                        | Tipos                       | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Predicados de refinamento             | Tipos de Refinamento        | §2.3 (`type_refinement`) |
| Tipos Σ, parâmetros dependentes, caminhos | Tipos Dependentes       | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linearidade (`linear`, `affine`)      | Linearidade                 | §2.3 (`linearity_qualifier`) |
| Hierarquia de universos               | Universos                   | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polimorfismo de linhas                | Polimorfismo de Linhas      | §2.8 (`record_type`) |
| Tipos e literais de tensores          | Tipos de Tensores           | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protocolos                            | Protocolos                  | §2.3 (`protocol_def`), §2.5, §2.18 |
| Genéricos, restrições                 | Genéricos                   | §2.4, §2.4.1–2.4.8 |
| `T with [Read]`                       | Tipos de Capacidade         | §2.8 (`capability_type`) |
| Funções                               | Funções                     | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Gramática de padrões                  | Padrões                     | §2.14 |
| Padrões ativos                        | Padrões Ativos              | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists`                   | Quantificadores             | §2.19.9 |
| Compreensões e fluxos                 | Compreensões                | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Copadrões                             | Copadrões                   | §2.4 (`copattern_body`) |
| Referências em três níveis            | Referências, CBGR           | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Módulos e visibilidade                | Módulos                     | §2.1, §2.2 |
| Sistema de contextos                  | Sistema de Contextos        | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Assincronia, nursery, select          | Assincronia e Concorrência  | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally`         | Tratamento de Erros         | §2.12.1, §2.13 |
| `meta fn`, `quote`, emendas           | Metaprogramação             | §2.4, §2.12.0.1, §2.16 |
| Teoremas, táticas, calc               | DSL de Provas               | §2.19 |
| `@derive`, `@verify`, etc.            | Atributos                   | §2.1 (`attribute_item`) |
| FFI                                   | FFI                         | §2.7 (`ffi_declaration`, `extern_block`) |

## Vocabulário central {#core-vocabulary}

| Termo                         | Significado |
|-------------------------------|-------------|
| **Item**                      | Declaração de nível superior: função, tipo, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` ou item com atributo. |
| **Refinamento**               | Um predicado anexado a um tipo (`Int { self >= 0 }`). Todo valor do tipo deve satisfazê-lo; verificado estaticamente por SMT quando verificado. |
| **Protocolo**                 | Uma interface: um conjunto de assinaturas de métodos, tipos associados, constantes e axiomas. Implementado com `implement ... for ...`. |
| **Contexto**                  | Uma dependência tipada em tempo de execução declarada via `context` e injetada via `provide` / `using [...]`. Explícita; sem globais ocultas. |
| **Propriedade computacional** | Uma classificação de efeitos colaterais inferida em tempo de compilação (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) rastreada a custo de `0 ns` em tempo de execução. Distinta do Sistema de Contextos. |
| **Capacidade**                | Uma permissão em nível de tipo (`Database with [Read, Write]`) que restringe quais métodos podem ser chamados em um valor por meio de atenuação monotônica. |
| **Cog**                       | Um pacote — uma unidade distribuível de código Verum com um manifesto `verum.toml`. |
| **Nível (Tier)**              | Um nível no modelo de referências em três níveis: `&T` (Nível 0), `&checked T` (Nível 1), `&unsafe T` (Nível 2). |
| **CBGR**                      | Referências Geracionais Baseadas em Capacidades (*Capability-Based Generational References*) — o mecanismo padrão de segurança de memória do Verum (orçamento-alvo de verificação `< 15 ns`; elidido para `0 ns` quando a análise de escape promove para `&checked T`). |
| **VBC**                       | Verum Bytecode — a IR unificada da linguagem, interpretada diretamente ou rebaixada para código de máquina nativo via LLVM. |
| **Estágio**                   | Camada de metaprogramação: `0` = tempo de execução, `1` = `meta fn`, `N` = `meta(N) fn`. Cada `quote` tem como alvo o estágio `N − 1`. |
| **Axioma de framework**       | Um resultado externo postulado via `@framework(identifier, "citation")`. Todo uso aparece em `verum audit --framework-axioms` — sem axiomas ocultos. |
| **Núcleo (Kernel)**           | `verum_kernel` — o verificador de provas confiável no estilo LCF. Toda tática, backend SMT e passo de elaboração produz um termo de prova que o núcleo reverifica. **O único verificador na base de computação confiável do Verum** além do conjunto de ferramentas do hospedeiro e dos axiomas de framework registrados. |
| **TCB**                       | Base de Computação Confiável (*Trusted Computing Base*) — o conjunto de componentes cujos erros poderiam aceitar teoremas falsos: conjunto de ferramentas do hospedeiro + `verum_kernel` + axiomas de framework registrados (enumeráveis via `verum audit --framework-axioms`). |

## Convenções de leitura {#reading-conventions}

- Blocos delimitados `verum` são ilustrativos — alguns omitem declarações
  ao redor ou cláusulas de contexto por brevidade. Exemplos completos são
  marcados com `// complete`.
- Trechos de gramática (em EBNF) são fragmentos da
  [referência da gramática](/pt-br/docs/reference/grammar-ebnf).
- `→` indica direção de compilação ou avaliação.
- `⊢` indica um julgamento de verificação de tipos.
- Anotações de camada `(layer 2)` indicam em que ponto da pilha de sete
  camadas um recurso reside.

## Três formas de entrar na seção {#three-ways-to-enter-the-section}

- **Leitor orientado a sistemas**: comece com
  **[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)**
  → **[Sintaxe](/pt-br/docs/language/syntax)** → **[Tipos](/pt-br/docs/language/types)**
  → **[Modelo de Memória](/pt-br/docs/language/memory-model)** → **[Referências](/pt-br/docs/language/references)**.
- **Leitor orientado à teoria de tipos**: comece com
  **[Tipos](/pt-br/docs/language/types)** → **[Tipos de Refinamento](/pt-br/docs/language/refinement-types)**
  → **[Tipos Dependentes](/pt-br/docs/language/dependent-types)** → **[DSL de Provas](/pt-br/docs/language/proof-dsl)**.
- **Leitor orientado à concorrência**: comece com
  **[Assincronia e Concorrência](/pt-br/docs/language/async-concurrency)** →
  **[Sistema de Contextos](/pt-br/docs/language/context-system)** →
  **[Copadrões e Coindução](/pt-br/docs/language/copatterns)**.

As páginas fazem referências cruzadas entre si; não há uma ordem linear estrita.

## Um menor programa bem-formado por camada {#a-smallest-well-formed-program-per-layer}

### Camadas 0–1 — expressões e embutidos {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` é uma função embutida que não exige contexto; dependências em tempo de execução
(`Database`, `Logger`, `Clock`, …) são declaradas explicitamente
em cláusulas `using [...]` — veja a Camada 4 abaixo.

### Adicione a Camada 2 — tipos refinados {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Adicione a Camada 3 — referências {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Adicione a Camada 4 — contextos e capacidades {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Aqui `using [FileSystem]` declara a dependência em tempo de execução (Sistema de
Contextos), `throws(IoError)` declara a fronteira tipada de erro, e o
compilador infere separadamente propriedades computacionais em tempo de compilação (`IO`,
`Fallible`) com sobrecarga zero em tempo de execução.

### Adicione a Camada 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Adicione a Camada 6 — prova {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Todo programa — de `print("hi")` a um sistema formalmente verificado — é
a composição de um subconjunto dessas sete camadas. Aprenda-as na
ordem em que seu projeto precisar delas.

## Pronto? {#ready}

Revise o mapa rápido de sintaxe em
**[Modelo Mental e Pedra de Roseta](/pt-br/docs/getting-started/mental-model)**,
ou mergulhe direto em **[Sintaxe](/pt-br/docs/language/syntax)**.
