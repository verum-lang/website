---
sidebar_position: 1
title: Tutoriais
description: Construções guiadas em múltiplas etapas. Vá do zero a um programa funcional.
slug: "/pt-br/docs/tutorials"
locale: "pt-br"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutoriais {#tutorials}

Construções mais longas, passo a passo. Cada tutorial produz um programa
executável e ensina uma fatia coerente da linguagem. Eles foram projetados
para serem lidos **em qualquer ordem** — cada um lista seus pré-requisitos
e cobre bem uma fatia conceitual.

**Pré-requisitos para todos os tutoriais**:
[Instalação](/pt-br/docs/getting-started/installation) e
[Tour pela linguagem](/pt-br/docs/getting-started/tour).

Procurando trechos curtos orientados a tarefas?
Veja o **[Livro de receitas](/pt-br/docs/cookbook)**.

## Início rápido {#quick-start}

Verifique sua cadeia de ferramentas com um programa de 15 linhas antes de iniciar qualquer trilha abaixo:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Escolhendo uma trilha {#picking-a-track}

| Se você quer aprender…                                              | Comece com                                                            |
|----------------------------------------------------------------------|-----------------------------------------------------------------------|
| A linguagem de ponta a ponta por meio de um pequeno projeto          | **[Ferramenta CLI tipada](/pt-br/docs/tutorials/cli-tool)**           |
| Testes unitários, `@test_case`, testes de propriedade e benchmarks   | **[Guia prático de testes](/pt-br/docs/tutorials/testing-walkthrough)** |
| Tipos de refinamento e verificação formal                            | **[Tipos de refinamento](/pt-br/docs/tutorials/refinement-types)**    |
| Correspondência de padrões, `match`, padrões ativos                  | **[Correspondência de padrões](/pt-br/docs/tutorials/pattern-matching)** |
| Protocolos e programação genérica semelhante a traits                | **[Protocolos](/pt-br/docs/tutorials/protocols)**                     |
| Injeção de contexto (DI)                                             | **[Sistema de contextos](/pt-br/docs/tutorials/context-system)**      |
| Runtime assíncrono, nursery, select                                  | **[Pipeline assíncrono](/pt-br/docs/tutorials/async-pipeline)**       |
| Modelo de memória e o sistema de referências em três níveis          | **[Segurança de memória](/pt-br/docs/tutorials/memory-safety)**       |
| Construção de um programa não trivial (parser, ML)                   | **[Parser](/pt-br/docs/tutorials/parser)** / **[Pequena rede neural](/pt-br/docs/tutorials/small-nn)** |

## Para iniciantes {#for-beginners}

### [Construa uma ferramenta CLI tipada](/pt-br/docs/tutorials/cli-tool) — 30 min {#build-a-typed-cli-tool-30-min}

Construa o `wordcount`, um contador de linhas, palavras e bytes em linha de
comando com flags, formatos de saída texto/JSON/CSV, testes unitários e um
benchmark.

- **Ensina**: `Result`, propagação de erros `?`, argumentos de linha de
  comando (`core.base.env`), E/S de arquivos (`core.io.fs`, `Path`), strings
  de formatação, testes unitários em `tests/` e `@bench`.
- **Pressupõe**: nenhum.
- **Veja também**: [cookbook/cli-tool](/pt-br/docs/cookbook/cli-tool),
  [cookbook/file-io](/pt-br/docs/cookbook/file-io),
  [language/error-handling](/pt-br/docs/language/error-handling).

### [Guia prático de testes](/pt-br/docs/tutorials/testing-walkthrough) — 30 min {#testing-walkthrough-30-min}

Construa uma pequena biblioteca de utilitários de texto e evolua sua suíte
de um único `@test` até tabelas `@test_case`, redução (shrinking) e
travamento de regressões com `@property`, formatos de CI e linhas de base
`@bench`.

- **Ensina**: `@test`, `@test_case`, `@property`, redução integrada,
  `pbt-regressions.json`, `--interp` vs `--aot`, saída JUnit / SARIF /
  TAP e linhas de base `verum bench`.
- **Pressupõe**: nenhum.
- **Veja também**: [tooling/testing](/pt-br/docs/tooling/testing),
  [tooling/property-testing](/pt-br/docs/tooling/property-testing),
  [guides/testing-best-practices](/pt-br/docs/guides/testing-best-practices).

### [Correspondência de padrões](/pt-br/docs/tutorials/pattern-matching) — 30 min {#pattern-matching-30-min}

Percorra cada forma de correspondência de padrões escrevendo um pequeno
interpretador de Scheme: análise léxica, parsing e avaliação.

- **Ensina**: `match`, padrões de registro, desestruturação de variantes,
  guardas (`if` / `where`), padrões `or` e `and`, testes de tipo `is`.
- **Pressupõe**: nenhum.
- **Veja também**: [language/patterns](/pt-br/docs/language/patterns),
  [language/active-patterns](/pt-br/docs/language/active-patterns),
  [language/destructuring](/pt-br/docs/language/destructuring).

## Para teoria dos tipos {#for-type-theory}

### [Tipos de refinamento](/pt-br/docs/tutorials/refinement-types) — 45 min {#refinement-types-45-min}

Implemente um buffer circular cujos invariantes — não vazio, limitado,
ordenado — são verificados pelo solucionador SMT em tempo de compilação,
não em tempo de execução.

- **Ensina**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` em laços.
- **Pressupõe**: familiaridade básica com `match`.
- **Veja também**: [language/refinement-types](/pt-br/docs/language/refinement-types),
  [verification/smt-routing](/pt-br/docs/verification/smt-routing),
  [cookbook/refinements](/pt-br/docs/cookbook/refinements).

### [Protocolos](/pt-br/docs/tutorials/protocols) — 45 min {#protocols-45-min}

Construa um pequeno framework de serialização: defina um protocolo
`Serialize`, implemente-o para tipos fundamentais e derive-o para tipos
do usuário.

- **Ensina**: `type X is protocol { ... }`, `implement ... for ...`,
  tipos associados, restrições genéricas, extensão de protocolo via
  `extends`, `@derive`.
- **Pressupõe**: genéricos.
- **Veja também**: [language/protocols](/pt-br/docs/language/protocols),
  [language/generics](/pt-br/docs/language/generics),
  [cookbook/write-a-derive](/pt-br/docs/cookbook/write-a-derive).

## Para aplicações {#for-applications}

### [Construa um serviço HTTP verificado](/pt-br/docs/tutorials/http-service) — 60 min {#build-a-verified-http-service-60-min}

Um pequeno encurtador de URLs com rotas com tipos de refinamento,
armazenamento injetado via contexto e concorrência estruturada.

- **Ensina**: roteamento, refinamentos, `nursery`, workers limitados por
  `Semaphore`, testes com mocks fornecidos, `@verify(formal)` com
  invariantes de laço.
- **Pressupõe**: tutorial de CLI (para estrutura de projeto).
- **Veja também**: [cookbook/http-server](/pt-br/docs/cookbook/http-server),
  [language/async-concurrency](/pt-br/docs/language/async-concurrency).

### [Construa um serviço HTTP/3 verificado](/pt-br/docs/tutorials/h3-service) — 75 min {#build-a-verified-http-3-service-75-min}

Construa o `tickr`, um serviço HTTP/3 de streaming de eventos sobre QUIC e
TLS 1.3 com tópicos com tipos de refinamento e fan-out limitado por
`nursery`.

- **Ensina**: configuração de certificado TLS 1.3, `H3Server`, listeners
  QUIC, tópicos de assinatura com tipos de refinamento, streaming
  Server-Sent Events e observabilidade.
- **Pressupõe**: tutorial de serviço HTTP ou receita de servidor HTTP/3.
- **Veja também**: [cookbook/h3-server](/pt-br/docs/cookbook/h3-server),
  [cookbook/refinements](/pt-br/docs/cookbook/refinements).

### [Sistema de contextos](/pt-br/docs/tutorials/context-system) — 30 min {#context-system-30-min}

Pegue uma função existente e refatore-a progressivamente de estado global
implícito para `using [...]` totalmente explícito.

- **Ensina**: `context`, `provide`, contextos condicionais
  (`if cfg.feature`), contextos nomeados/com alias, contextos negativos
  para provas de pureza.
- **Pressupõe**: tutorial de CLI.
- **Veja também**: [language/context-system](/pt-br/docs/language/context-system),
  [`stdlib/context`](/pt-br/docs/stdlib/context).

## Para bibliotecas {#for-libraries}

### [Escreva um parser do zero](/pt-br/docs/tutorials/parser) — 45 min {#write-a-parser-from-scratch-45-min}

Parsing no estilo de combinadores para uma pequena DSL aritmética.

- **Ensina**: tipos de função, sucesso/falha baseados em `Maybe`,
  composição de combinadores, AST recursiva com `Heap<T>`, testes de
  propriedade.
- **Pressupõe**: genéricos, padrões.
- **Veja também**: [cookbook/regex](/pt-br/docs/cookbook/regex),
  [language/functions](/pt-br/docs/language/functions).

## Para sistemas {#for-systems}

### [Uma estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure) — 60 min {#a-verified-data-structure-60-min}

Implemente uma lista ordenada e prove o invariante de ordenação com
`@verify(formal)`.

- **Ensina**: reflexão de refinamentos, invariantes, predicados
  refletidos, invariantes de laço, `decreases` para terminação.
- **Pressupõe**: tutorial de tipos de refinamento.
- **Veja também**: [language/refinement-types](/pt-br/docs/language/refinement-types),
  [language/proof-dsl](/pt-br/docs/language/proof-dsl),
  [cookbook/calc-proofs](/pt-br/docs/cookbook/calc-proofs).

### [Segurança de memória](/pt-br/docs/tutorials/memory-safety) — 45 min {#memory-safety-45-min}

Construa uma estrutura de dados autorreferencial (uma lista duplamente
encadeada) três vezes: com `&T` (padrão Nível 0), com `&checked T` onde a
análise de escape admite, e com `&unsafe T` onde você mesmo escreve a
obrigação de prova.

- **Ensina**: o modelo de referências em três níveis, CBGR (referências
  geracionais baseadas em capacidades), tags de geração,
  `ThinRef` / `FatRef`, mutabilidade interior segura via
  `Cell` / `RefCell`, análise de escape, quando o Nível 1 é automático.
- **Pressupõe**: nenhum (mas a explicação sobre propriedade é densa).
- **Veja também**: [language/memory-model](/pt-br/docs/language/memory-model),
  [language/references](/pt-br/docs/language/references),
  [language/cbgr](/pt-br/docs/language/cbgr),
  [cookbook/arenas](/pt-br/docs/cookbook/arenas).

## Para concorrência {#for-concurrency}

### [Um pipeline assíncrono com contrapressão](/pt-br/docs/tutorials/async-pipeline) — 55 min {#an-async-pipeline-with-backpressure-55-min}

Fan-out-fan-in com canais limitados, lógica de nova tentativa e
desligamento gracioso sob sinal de encerramento.

- **Ensina**: canais, `select`, `Semaphore`, padrão supervisor,
  tratamento de sinais, contratos de estágio com tipos de refinamento,
  cancelamento estruturado, tratadores de timeout em `nursery`.
- **Pressupõe**: tutorial do sistema de contextos.
- **Veja também**: [language/async-concurrency](/pt-br/docs/language/async-concurrency),
  [cookbook/channels](/pt-br/docs/cookbook/channels),
  [cookbook/scheduler](/pt-br/docs/cookbook/scheduler),
  [cookbook/resilience](/pt-br/docs/cookbook/resilience).

## Para ML / numérica {#for-ml-numerics}

### [Treine uma pequena rede neural](/pt-br/docs/tutorials/small-nn) — 45 min {#train-a-small-neural-net-45-min}

Classificador MNIST usando `math.nn` com diferenciação automática.

- **Ensina**: tensores, formas estáticas, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, laço de treinamento, verificação de formas via
  tipos dependentes.
- **Pressupõe**: tipos de refinamento são úteis, mas não obrigatórios.
- **Veja também**: [`stdlib/math`](/pt-br/docs/stdlib/math),
  [cookbook/shape-safe](/pt-br/docs/cookbook/shape-safe).

## O que vem depois dos tutoriais? {#what-s-next-after-tutorials}

- **[Livro de receitas](/pt-br/docs/cookbook)** — receitas curtas e focadas
  para tarefas comuns.
- **[Referência da linguagem](/pt-br/docs/language/overview)** — descrições
  normativas de cada recurso.
- **[Biblioteca padrão](/pt-br/docs/stdlib/overview)** — o catálogo completo
  de APIs.
- **[Arquitetura](/pt-br/docs/architecture/overview)** — como o compilador,
  o VBC (Verum Bytecode), os níveis de runtime e os backends SMT se
  encaixam.
