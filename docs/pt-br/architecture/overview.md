---
sidebar_position: 1
title: Visão geral da arquitetura
description: "A arquitetura em camadas do compilador Verum — orientada a VBC (VBC-first), SMT com roteamento por capacidades e os dois sentidos de \"nível\" mantidos separados."
locale: "pt-br"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/pt-br/docs/architecture/overview"
---

# Visão geral da arquitetura {#architecture-overview}

O Verum é um compilador **orientado a VBC (VBC-first)**: todo programa é
abaixado para Verum Bytecode, e o VBC é executado por meio de **dois
níveis de execução em produção** — o **interpretador VBC de Nível 0** ou
o **código nativo LLVM AOT de Nível 1**. Um caminho complementar **MLIR AOT**
compila antecipadamente kernels `@device(gpu)` em binários de GPU
embutidos no executável final. Pontos de entrada experimentais de JIT
(`execute_llvm_jit` e `run_mlir_jit` em `verum_compiler::pipeline`,
controlados por `CompilationMode::Jit` e `CompilationMode::MlirJit`) existem
para desenvolvimento interativo e recarga a quente (*hot-reload*), mas o
JIT não é um nível de execução em produção.

**"Nível" (*tier*) significa duas coisas diferentes nesta base de código,
e confundi-las é o erro de leitura mais comum desta página.** Os níveis
de execução são o Nível 0 (interpretador VBC) e o Nível 1 (compilador
nativo LLVM AOT). Os níveis de CBGR são os três tipos de referência —
`&T` (verificado em tempo de execução), `&checked T` e `&unsafe T` (custo
zero de verificação de desreferência sob AOT) — e são o que
`CbgrTier::Tier0/1/2` nomeia em `verum_vbc`. O compilador é um workspace
Rust com 43 membros organizado em cinco camadas, além de uma fina
Camada 1.5 de definições compartilhadas de tipos de protocolo para
quebrar o que de outra forma seria uma dependência circular entre o
sistema de tipos e o backend SMT.

## Início rápido {#quick-start}

Execute um programa curto e autocontido que percorre toda a pilha do compilador — analisador léxico, analisador sintático, verificador de tipos de refinamento, verificação de empréstimo CBGR e execução VBC:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Caminhos de leitura {#reading-paths}

Dependendo do motivo da sua visita:

- **Quer apenas usar Verum?** Pule esta seção. Vá para
  [visão geral da linguagem](/pt-br/docs/language/overview).
- **Tem curiosidade sobre os detalhes internos?** Leia esta página, depois
  [pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline) e,
  em seguida, [bytecode VBC](/pt-br/docs/architecture/vbc-bytecode).
- **Vai contribuir com o compilador?** Leia esta página, depois
  [mapa de crates](/pt-br/docs/architecture/crate-map) e, em seguida, o
  crate cuja área você vai modificar.
- **Está depurando um problema no compilador?** Encontre o crate provável
  no [mapa de crates](/pt-br/docs/architecture/crate-map) e siga a coluna
  `Key files`.
- **Está escrevendo uma ferramenta (fuzzer, linter, tradutor)?** Leia
  [bytecode VBC](/pt-br/docs/architecture/vbc-bytecode) — VBC é a
  representação intermediária estável.

## O panorama geral {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Código-fonte (.vr)"]]

    subgraph L0["Camada 0 — Base"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Camada 1 — Análise sintática"]
        L1A["Caminho de compilação: verum_lexer (scanner nativo) → verum_fast_parser → verum_ast"]
        L1B["Caminho da IDE: verum_parser · verum_syntax (árvore red-green sem perdas)"]
    end

    subgraph L15["Camada 1.5 — Tipos de protocolo compartilhados"]
        L15A["verum_protocol_types<br/>definições de tipos compartilhadas (sem lógica)"]
    end

    subgraph L2["Camada 2 — Sistema de tipos + verificação"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>suíte de análise de referências (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>camada SMT com roteamento por capacidades"]
        L2D["verum_verification<br/>VCGen · Hoare · táticas"]
        L2E["verum_modules<br/>resolvedor · coerência · carregador paralelo"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>verificadores portáteis verum-native/1 · núcleo confiável LCF"]
        L2G["verum_core<br/>IR tipada do pipeline"]
    end

    subgraph L3["Camada 3 — Execução (VBC-first)"]
        L3A["verum_vbc<br/>bytecode · interpretador Nível 0 · codegen"]
        L3B["verum_codegen<br/>Nível 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Camada 4 — Orquestração e ferramentas"]
        L4A["verum_compiler<br/>pipeline · derives · higiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>workspace do Studio · ferramentas de agente"]
        L4D["verum_stdlib_precompiler<br/>arquivo da stdlib em tempo de compilação"]
    end

    OUT[["Executável / resultado interpretado"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR tipada" --> L3
    L3 --> L4 --> OUT
```

## Principais crates em resumo {#key-crates-at-a-glance}

| Crate | Papel |
|-------|-------|
| `verum_common`         | Primitivas de tipos semânticos (`List`, `Text`, `Map`, …) e constantes de layout compartilhadas. |
| `verum_fast_parser`    | Analisador sintático principal por descida recursiva — direto para AST no caminho de compilação. |
| `verum_ast`            | Definições de nós da AST e registro de metafunções. |
| `verum_syntax`         | Árvore red-green sem perdas para o formatador e a IDE (fora do caminho de compilação). |
| `verum_protocol_types` | Definições compartilhadas de tipos de protocolo / GAT / predicado CBGR (sem lógica). |
| `verum_types`          | Inferência, unificação, refinamento, cúbica, dependente, exaustividade e propriedades computacionais. |
| `verum_cbgr`           | Suíte de análise de níveis de referência (escape, NLL, Polonius, points-to, SMT-alias, …). |
| `verum_smt`            | Camada SMT com roteamento por capacidades — executor em portfólio com validação cruzada entre adaptadores de resolvedor. |
| `verum_verification`   | Lógica de Hoare, VCGen, avaliador de táticas, verificador dependente e reprodução de certificados. |
| `verum_proof`          | Verificadores de certificados portáteis `verum-native/1` autônomos `#![forbid(unsafe_code)]` com substituição dupla + NbE. |
| `verum_kernel`         | Núcleo confiável de provas estilo LCF envolvendo `verum_proof`, além de metaverificador, axiomas e exportadores de provadores. |
| `verum_source_proof`   | Elaboração de provas de código-fonte fora de processo e worker limitado de reprodução (`verum-source-replay`). |
| `verum_core`           | IR tipada do pipeline — o contrato estável entre a AST e o núcleo. |
| `verum_modules`        | Resolução de módulos, coerência, carregador paralelo e resolvedor de cogs. |
| `verum_vbc`            | Bytecode, interpretador (Nível 0), geração de código VBC, monomorfização e formato de arquivo. |
| `verum_codegen`        | Backends LLVM AOT (CPU, Nível 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orquestração de fases, derives, higiene, stdlib embutida e compilador incremental. |
| `verum_lsp`            | Servidor LSP 3.17. |
| `verum_dap`            | Servidor do Debug Adapter Protocol. |
| `verum_workbench`      | Host do Studio, análise compartilhada de projetos e operações de agente revisadas. |
| `verum_cli`            | Frontend de linha de comando (binário `verum`). |

A tabela destaca os componentes principais. Os crates de suporte incluem:

- `verum_lexer`, `verum_ast_derive` e `verum_stdlib_precompiler`;
- `verum_error` e `verum_diagnostics` — tipos de erro e diagnóstico;
- `verum_parser` — o analisador sintático incremental e sem perdas da IDE
  consumido por `verum_lsp`, `vtest` e testes de integração (fora do
  caminho de compilação, que passa diretamente por `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- os sete crates internos de binding para LLVM / MLIR sob `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — o projeto não utiliza `inkwell` nem `melior`;
- dois crates internos de binding para resolvedores SMT (`cvc5-sys`, `z3-src`)
  por trás de `verum_smt`;
- os cinco crates executores sob `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Veja **[mapa de crates](/pt-br/docs/architecture/crate-map)** para o mapa
completo dos crates do workspace com arquivos-chave e pontos de entrada.

## Resumo do pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · parse (verum_fast_parser)"]
    P2["2 · registro meta"]
    P3["3 · expansão"]
    P3A["3a · contratos (SMT)"]
    P4["4 · semântica + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contexto"]
    P5["5 · codegen VBC"]
    P6["6 · monomorfização"]
    P7["7 · execução<br/>interp Nível 0 · AOT Nível 1"]
    P75["7.5 · vinculação (somente AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

A MIR **não** faz parte do pipeline principal — ela existe apenas para
servir ao verificador SMT e a passes de otimização avançados. Detalhes
completos das fases:
**[pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**.

## Maturidade das capacidades {#capability-maturity}

### Produção {#production}

- Inferência de tipos bidirecional com estreitamento sensível ao fluxo de dados.
- Tipos de refinamento com descarga via SMT. `@verify(...)` aceita 27
  grafias que se projetam em três níveis — `runtime`, `static` e `proof`.
  `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` e as três variantes `coherent_*` colapsam todos em
  `proof`; a estratégia mais refinada que nomeiam é despachada a jusante
  por `VerifyStrategy`, e não pelo nível (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Tipos dependentes — Π, Σ, tipos de caminho e univalência computacional.
- Normalizador cúbico com primitivas de HoTT e HITs.
- Camada SMT com roteamento por capacidades que classifica obrigações pela
  assinatura de teoria e escolhe o melhor adaptador de resolvedor; obrigações
  marcadas com alta garantia podem ser validadas de forma cruzada
  executando vários adaptadores em paralelo.
- Bytecode VBC com um interpretador de Nível 0 por tabela de despacho.
- Geração de código LLVM AOT de Nível 1 com abaixamento CBGR sensível ao nível
  (`Ref` / `RefChecked` / `RefUnsafe`) e módulos de intrínsecas diretamente
  em LLVM IR / `.ll`, sem nenhum shim em C/C++ escrito pelo projeto.
- Segurança de memória CBGR — uma suíte de análise multimódulo (escape, NLL,
  Polonius, points-to, SMT-alias, propriedade, tempo de vida, concorrência, …)
  que alimenta as decisões de nível por referência.
- Sistema de módulos: sete visibilidades — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` e privado
  por padrão (`verum_ast::decl::Visibility`) — além de coerência
  (órfãos + sobreposição + especialização), ranqueamento de estratégias de
  quebra de ciclos e carregamento paralelo.
- Concorrência estruturada: `async`, `await`, `spawn`, `nursery` e
  executor *work-stealing*.
- Tipos de recurso contabilizados pelo compilador: `type affine T` (no
  máximo uma vez) e `type linear T` (exatamente uma vez). A obrigação de
  uso exatamente único é verificada em cada `return` bem como ao final de um
  corpo; os próprios parâmetros de uma função são isentos, pois um parâmetro
  chega por movimentação (*move*) e o fim de seu escopo é onde ele é destruído.
- Atenuação de capacidades como tipos: `T with [Read, Write]` pode ser passado
  onde `T with [Read]` é exigido, e não o inverso (`error<E411>`). Um `T`
  irrestrito satisfaz qualquer restrição — ele não declara restrição alguma,
  portanto passá-lo já constitui por si só uma atenuação. Observe que a
  palavra "capacidade" (*capability*) aqui é distinta de "SMT com roteamento
  por capacidades", que se refere ao roteamento por teorias do resolvedor SMT.
- Servidor LSP 3.17, servidor de depuração DAP, workspace do Verum Studio e REPL.
- Uma CLI que cobre todo o ciclo de vida do projeto (`build`, `run`, `test`,
  `check`, `lint`, `fmt`, `audit`, `bench`, `doc`, `doctor`, `publish`, …).

### Validado {#validated}

- Caminho MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) acionado por `@device(gpu)`.
- Arquivos VBC portadores de provas com substituição dupla `verum-native/1` +
  reprodução NbE (`verum_proof`). `verum export` suporta `typed-ir` e
  `owl2-fs` e recusa a exportação de teoremas para provadores externos de forma
  *fail-closed* (código de saída `106`), enquanto `verum audit --kernel-soundness`
  e `--external-prover-replay` exportam o catálogo abstrato de esquemas de
  solidez do núcleo de 38 regras para Lean, Coq, Isabelle (fragmento estrutural)
  e Agda (inventário).
- Geração de autodiff (VJP) para funções `@differentiable`.
- Tipos coindutivos com análise de produtividade.

### Experimental {#experimental}

- Modos experimentais de execução JIT (`CompilationMode::Jit` via LLVM
  `ExecutionEngine` e `CompilationMode::MlirJit` via MLIR
  `ExecutionEngine`) para fluxos interativos de recarga a quente — não são
  níveis de execução em produção.
- Caminho de CPU através de MLIR (LLVM continua sendo o backend de CPU em produção).
- Reflexão avançada de refinamento com dicas de instanciação de quantificadores.
- Extensões de lógica de separação em `verum_verification`.

## Invariantes do sistema {#invariants-of-the-system}

Estes invariantes valem em todo caminho de código e em toda fase. Se você
encontrar uma exceção, trata-se quase certamente de um bug:

### 1. VBC é a representação intermediária única {#1-vbc-is-the-single-intermediate}

Todo programa-fonte compila para VBC. Nem o interpretador de Nível 0 nem o
backend LLVM AOT de Nível 1 consomem a AST bruta diretamente para executar um
programa. Contornar o VBC fragmentaria a semântica entre os níveis e é uma
direção de projeto proibida.

### 2. A verificação é monotônica escada acima {#2-verification-is-monotone-up-the-ladder}

Se uma função passa em `@verify(proof)`, ela passa em todos os níveis mais
brandos (`static`, `runtime`). Subir um nível nunca torna uma função
subitamente válida — apenas inválida — de modo que os chamadores podem
confiar nas garantias mais fortes de suas funções chamadas.

Esta é uma propriedade de projeto, não uma reverificação em tempo de execução.
`VerificationLevel` (`Runtime`, `Static`, `Proof`) não deriva `Ord`, e nada
no pipeline reexecuta uma função em um nível mais brando para confirmar a
implicação. Isso se sustenta porque os níveis são aninhados por construção —
as análises mais brandas são obrigações estritamente mais fracas sobre as
mesmas condições de verificação — e todo passe de verificação preserva essa
monotonicidade.

### 3. Rebaixamentos de CBGR são explícitos {#3-cbgr-demotions-are-explicit}

O compilador pode **promover** `&T` para `&checked T` silenciosamente quando
a análise de escape obtém sucesso. Ele nunca pode **rebaixar**
silenciosamente — um `&unsafe T` de Nível 2 sempre exige um bloco `unsafe`
no nível do código-fonte.

Compilar `fn read(r: &unsafe Cell) -> Int { r.n }` e chamá-la como
`read(&unsafe c)` fora de um bloco `unsafe` é rejeitado:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Contextos propagam-se; nunca são ambientais {#4-contexts-propagate-they-are-never-ambient}

A cláusula `using [...]` de uma função é autoritativa. Uma função chamada
não pode adquirir um contexto que o chamador não forneceu. Uma tarefa
criada (*spawned*) herda a pilha de contextos do pai por padrão, enquanto o
encaminhamento explícito (`spawn using [...]`) descarta todo o restante.

### 5. Nenhuma alocação oculta {#5-no-hidden-allocation}

Use `Heap.new(value)` para um proprietário único e `Shared.new(value)` para
um proprietário com contagem de referências. Coleções podem reservar
armazenamento com `with_capacity(n)`. Pools de arena expõem sua própria API
de alocação.

### 6. A exaustividade é verificada onde pode ser decidida {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Um `match` sobre um tipo variante ou um `Bool`, sem guarda em nenhum ramo,
deve cobrir todos os casos; um caso ausente produz `error<E0601>`, e não um
pânico em tempo de execução. Padrões ativos são opacos — um caso curinga
`_ => …` é obrigatório quando eles são as únicas alternativas.

O que deliberadamente não tem exaustividade verificada:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // accepted — an arm carries a guard,
}                            // and Shade.Blue is not covered at all

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // accepted — Int has no finite
}                            // constructor set to be exhaustive over
```

Uma guarda torna a cobertura estática imprecisa (o verificador não consegue
decidir em geral se `Red if n > 0` cobre `Red`), e `Int`, `Float` e `Text`
não possuem um conjunto finito de construtores para enumerar. A verificação
de exaustividade aplica-se especificamente a `match` sem guardas sobre tipos
soma finitos e `Bool`.

### 7. Propriedades computacionais e contextos são visíveis no tipo {#7-computational-properties-and-contexts-are-visible-in-the-type}

O Verum separa dois mecanismos ortogonais e expõe ambos na assinatura de
toda função:

- **Sistema de contextos (injeção de dependências em tempo de execução)** —
  declarado com `context`, instalado com `provide` e requisitado via
  `using [Logger, Database, ...]`. Contextos da biblioteca padrão em
  `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, além do `Random`
  reexportado de `core/context/random.vr`) e contextos definidos pelo usuário
  nunca são ambientais; um local de chamada enxerga na assinatura toda
  dependência de tempo de execução exigida.
- **Propriedades computacionais (rastreamento de efeitos colaterais em tempo
  de compilação)** — `Pure`, `IO`, `Async`, `Fallible` e `Mutates` são
  rastreadas em tempo de compilação com custo zero em tempo de execução
  (`verum_types/src/computational_properties.rs`) e expostas em assinaturas
  como `async fn` e `throws(E)`.

Primitivas integradas como `print`, `assert` e `panic` não exigem uma
cláusula `using [...]`, ao passo que contextos definidos pelo usuário e pela
biblioteca padrão sempre exigem.

### 8. Uma obrigação de recurso é contada, não sugerida {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` é no máximo uma vez e `type linear T` é exatamente uma vez,
e ambos são impostos pelo compilador em vez de um lint. Descartar um valor
`linear` — chegar ao fim de uma função ou a um `return` ainda segurando um —
produz `error<E303>: linear value '...' must be consumed exactly once`. Os
próprios parâmetros de uma função são isentos: um parâmetro chegou por
movimentação e o fim de seu escopo é onde ele é destruído, o que permite
consumidores canônicos como `fn close(h: Handle) { }`.

Consumir um valor em cada ramo de um `match` é aceito porque exatamente um
ramo é executado; consumi-lo em um ramo e usá-lo novamente após o `match`
é rejeitado.

### 9. Uma capacidade pode ser cedida, nunca adquirida {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` pode ser passado onde `T with [Read]` é exigido. O
inverso é `error<E411>`, nomeando o que o valor carrega e o que era exigido.
Um `T` irrestrito satisfaz qualquer restrição — ele não declara restrição
alguma, isto é, direitos plenos, de modo que passá-lo já é em si uma atenuação.

Uma capacidade restringe o que pode ser feito com um valor; ela não altera
o que o valor é, portanto um registro restrito continua sendo um registro e
seus campos permanecem acessíveis — `fn narrow(s: Store with [Read]) -> Int { s.n }`
compila, e chamadores que passam `Store with [Read, Write]` ou um `Store`
irrestrito satisfazem-na perfeitamente.

## Fluxo de dados entre camadas {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC["Código-fonte .vr"]
    RG["Árvore red-green<br/>sintaxe sem perdas (verum_parser · verum_syntax)"]
    AST["Árvore sintática abstrata<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST com nomes resolvidos"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST expandida"]
    VBC["Módulos VBC"]
    OUT["Executável / arquivo .cog"]
    LSP[["verum_lsp · renomeação · formatação ·<br/>edições estruturadas"]]
    CBGR[["Análise CBGR<br/>(paralela)"]]
    MONO[["monomorfização<br/>(paralela)"]]
    T0[["Nível 0: interpretador VBC"]]
    T1[["Nível 1 AOT: LLVM IR → nativo · MLIR → GPU"]]

    SRC -- "parse direto para AST (caminho de compilação)" --> AST
    SRC -. "parse incremental sem perdas (caminho da IDE)" .-> RG
    RG -.-> LSP
    AST -- "resolução + módulos" --> NR
    NR -- "inferência de tipos" --> TA
    TA -.-> CBGR
    TA -- "refinamento + SMT" --> VA
    VA -- "expansão de macros<br/>+ higiene" --> EA
    EA -.-> MONO
    EA -- "abaixamento para VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

O caminho de compilação analisa o código-fonte `.vr` diretamente para a AST
via `verum_lexer` e `verum_fast_parser`, sem alocação de árvore red-green.
A árvore red-green sem perdas (`verum_parser` / `verum_syntax`) executa em
um ramo separado da IDE dedicado a `verum_lsp`, formatação e operações
incrementais de editor. Setas tracejadas dentro do pipeline de compilação
indicam passes paralelos que alimentam o abaixamento.

## Principais decisões de projeto (e por quê) {#key-design-decisions-and-why}

### Por que o VBC como IR estável? {#why-vbc-as-the-stable-ir}

Um bytecode estável oferece:
- Um **abaixamento único** do código-fonte até a execução; sem bifurcação
  entre caminhos interpretados e compilados.
- Uma **superfície de ferramental** para inspetores, desmontadores,
  fuzzers e caches entre cogs.
- **Distribuição portadora de provas** — cogs são distribuídos como arquivos
  `.cog` contendo VBC além de certificados de prova opcionais; validadores
  podem reverificar sem reanalisar o código-fonte Verum.

### Por que SMT com roteamento por capacidades? {#why-capability-routed-smt}

Diferentes implementações de resolvedor possuem pontos fortes distintos —
algumas são mais fortes em aritmética linear e fragmentos livres de
quantificadores, outras em strings, vetores de bits com interpretação, busca
de modelos finitos ou combinações específicas de teorias. O roteador de
capacidades classifica cada obrigação pela sua assinatura de teoria e a
despacha para o adaptador mais adequado a ela. O executor em portfólio
também pode validar de forma cruzada executando vários adaptadores em
paralelo para obrigações de alta garantia. A interface é agnóstica em
relação ao resolvedor, permitindo trocar adaptadores sem tocar no pipeline
de verificação.

### Por que três níveis de CBGR? {#why-three-cbgr-tiers}

Um nível único força uma troca: ou pagar a verificação por desreferência em
toda parte, ou empurrar a segurança manual de tempo de vida para ponteiros
brutos. Três níveis permitem que o compilador promova automaticamente onde
a análise de escape prova segurança, mantenha verificações geracionais em
tempo de execução por padrão onde referências escapam e cobre o custo da
segurança apenas onde ela é necessária.

### Por que um orquestrador de fases unificado em `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

As fases possuem dependências não triviais — o CBGR precisa de tipos, mas
também de tipos estreitados por guardas; a expansão de macros pode produzir
novos tipos que reiniciam a inferência. Um único orquestrador com um DAG
declarativo de fases é mais fácil de raciocinar do que implementações de
fases por crate.

## Documentos nesta seção {#documents-in-this-section}

- **[Pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**
  — fases 0 a 7.5 em detalhes.
- **[Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — mapa de opcodes,
  formato de módulo, interpretador.
- **[Níveis e perfis de execução](/pt-br/docs/architecture/runtime-tiers)** —
  interpretador de Nível 0 vs. AOT de Nível 1, caminho duplo de GPU,
  escalonador assíncrono.
- **[Detalhes internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** —
  layout de cabeçalho, bits de capacidade, opcodes de nível VBC, dialeto MLIR.
- **[Geração de código](/pt-br/docs/architecture/codegen)** — backends LLVM
  AOT (CPU) e MLIR AOT (GPU).
- **[Contratos de intrínsecas e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts)**
  — autoridade de despacho de intrínsecas VBC, abaixamento sem shim em C,
  contratos de referência retornada e buffer de bytes FFI.
- **[Arquitetura em anéis da stdlib](/pt-br/docs/architecture/stdlib-ring-architecture)**
  — anéis em camadas da biblioteca padrão `core/` e fronteiras de dependência.
- **[Arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)**
  — fronteiras de SO do Nível 1 AOT e regras de auditoria de vinculação.
- **[Núcleo confiável](/pt-br/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` e fronteiras de TCB.
- **[Integração SMT](/pt-br/docs/architecture/smt-integration)** — como os
  adaptadores de resolvedor são conectados.
- **[Pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
  — detalhes internos do resolvedor nas Fases 3a + 4.
- **[Compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
  — impressão digital e estratégia de cache.
- **[Ambiente de execução (θ+)](/pt-br/docs/architecture/execution-environment)**
  — memória unificada por tarefa / capacidades / recuperação / concorrência.
- **[Mapa de crates](/pt-br/docs/architecture/crate-map)** — todos os 43
  crates do workspace com arquivos-chave e ordem de compilação.
