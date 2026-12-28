---
sidebar_position: 2
title: "Pipeline de compilação"
description: "Fases ponta a ponta do compilador VBC-first de Verum — análise sintática direta para AST, registro de metadados, verificação, análise semântica, rebaixamento para VBC, monomorfização, execução e vinculação."
locale: "pt-br"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/pt-br/docs/architecture/compilation-pipeline"
---

# Pipeline de compilação {#compilation-pipeline}

O compilador possui uma **arquitetura VBC-first**: todo programa é
rebaixado para bytecode VBC (Verum Bytecode), e o VBC é interpretado
(Nível 0) ou compilado para código nativo via LLVM (Nível 1). A
orquestração reside em `verum_compiler::pipeline::CompilationPipeline`.

## Início rápido {#quick-start}

Compile e execute um módulo de arquivo único com um tipo de refinamento para que cada estágio do pipeline — análise sintática, resolução, verificação de tipos, verificação formal, rebaixamento para VBC e execução — rode de ponta a ponta:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Depuração por fase {#debugging-by-phase}

| Sintoma de falha | Fase do pipeline | Crate responsável | Comando / flag de diagnóstico |
|---|---|---|---|
| Erro de sintaxe / token inesperado / palavra reservada (`E071`) | Fase 1 (Léxica & Sintática) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` desconhecida, avaliação meta ou literal marcado | Fases 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Falha de refinamento / `requires` / `ensures` (`E500`) | Fase 3a (Verificação) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Incompatibilidade de tipos (`E400`), protocolo (`E405`) ou empréstimo (`E312`) | Fase 4 (Semântica) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Erro de escape `&checked T` (`E310`) ou verificação CBGR inesperada | Fase 4 (Escape CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Contexto indefinido (`E605`) ou rejeição de `Send`/`Sync` | Fases 4b–4c | `verum_types` | `verum check` |
| Rebaixamento para VBC / armadilha do interpretador ou geração LLVM AOT | Fases 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Visão geral {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Código-fonte (.vr)"]]

    subgraph FE["FRONTEND · fases 0–4"]
        direction TB
        F0["0 · preparação da stdlib<br/><i>VBC embarcado, em cache entre compilações</i>"]
        F1["1 · análise léxica → análise sintática<br/><i>verum_fast_parser</i>"]
        F2["2 · registro de meta + registro de AST"]
        F29["2.9 · barreira de segurança<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · expansão de macros + processamento de literais"]
        F3A["3a · verificação de contratos (SMT)"]
        F3B["3b · reverificação da barreira de segurança"]
        F4["4 · análise semântica<br/><i>inferência de tipos · CBGR</i>"]
        F4A["4a · compilação de autodiff"]
        F4B["4b · validação do sistema de contextos"]
        F4C["4c · validação Send/Sync"]
        F4D["4d · análise de dependências"]
        F4E["4e · validação da fronteira FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · fases 5–7"]
        direction TB
        B5["5 · geração de código VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorfização de VBC"]
        B7{{"7 · execução (dois modos)"}}
        B7A["Interpretador<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → nativo<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · vinculação final (apenas AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Executável (AOT) / resultado interpretado"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Mapa de fases {#phase-map}

| # | Fase | Paralela? | Arquivos principais |
|---|---|---|---|
| 0   | Preparação da stdlib                       | uma vez por compilação | `phases/phase0_stdlib.rs` |
| 1   | Análise léxica e sintática                 | por arquivo            | `verum_lexer`, `verum_fast_parser` |
| 2   | Registro de meta e registro de AST         | sequencial             | `phases/meta_registry_phase.rs` |
| 2.9 | Barreira de segurança                      | por módulo             | `phases/safety_gate.rs` — rejeita `unsafe` / `@ffi` com base na configuração `[safety]` |
| 3   | Expansão de macros e processamento de literais | sequencial         | `phases/macro_expansion.rs` |
| 3a  | Verificação de contratos (SMT)             | por obrigação          | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Reverificação da barreira de segurança     | por módulo             | Mesma barreira que a 2.9, reexecutada em `phase_type_check` para defesa em profundidade |
| 4   | Análise semântica (tipos + CBGR)           | por módulo             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Verificação de tipos arquiteturais   | por módulo             | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — verifica declarações `@arch_module(...)` via `verum_kernel::arch_phase` |
| 4a  | Compilação de autodiff                     | por `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Validação do sistema de contextos          | por função             | `phases/context_validation.rs` — controlada por `[context].enabled` |
| 4c  | Validação Send/Sync                        | por módulo             | `phases/send_sync_validation.rs` |
| 4d  | Análise de dependências                    | por módulo             | `phases/dependency_analysis.rs` — imposição de perfil de destino (`no_std` / `no_alloc`) |
| 4e  | Validação da fronteira FFI                 | por módulo             | `phases/ffi_boundary.rs` — controlada por `[safety].ffi` |
| 4f  | Detecção de ponto de entrada               | uma vez por compilação | `phases/entry_detection.rs` — seleciona `fn main` ou o wrapper de script |
| 4g  | Registro de contratos verificados          | uma vez por compilação | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` para o lado de provas) |
| 4h  | Verificação de quitação de pontes          | por ponte              | `phases/bridge_discharge_check.rs` — quita axiomas IOU de Diakrisis |
| 5   | Geração de código VBC                      | por função             | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Construção de CFG                          | por função             | `phases/cfg_constructor.rs` (apenas trilha de verificação) |
| 5b  | Expansão de delegados                      | por função             | `phases/delegate_expansion.rs` (trilha de compilação) |
| 6   | Monomorfização de VBC                      | por especialização     | `phases/vbc_mono.rs` |
| 6a  | Otimização (trilha de verificação)         | por função             | `phases/optimization.rs` sobre MIR de `phases/mir_lowering.rs` — eliminação de limites / eliminação de CBGR / obrigações SMT-VC ficam aqui, NÃO no caminho principal |
| 6b  | Fase de verificação                        | por obrigação          | `phases/verification_phase.rs` — conduz o gradiente de verificação gradual + despacho do roteador de capacidades |
| 7   | Execução — Nível 0 (interpretação)         | por alvo               | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Execução — Nível 1 (AOT)                   | por alvo               | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Vinculação final                           | sequencial             | `phases/linking.rs` + LLD embarcado |

:::note{title="MIR *não* está no pipeline principal"}
O compilador contém infraestrutura de MIR, mas ela é usada apenas pelos
subsistemas de **verificação** e **otimização avançada** (geração de
obrigações SMT, eliminação de verificações de limites guiada por
refinamentos). O caminho principal de compilação segue
**TypedAST → VBC → execução**, nunca passando por MIR.
:::

## Fase 0 — Preparação da stdlib {#phase-0-stdlib-preparation}

A compilação normal utiliza metadados embarcados da biblioteca padrão
para verificação de tipos e um arquivo VBC pré-compilado para geração
de código. Registros completos de módulos baseados em arquivo podem ser
reutilizados dentro do processo do compilador; um registro restrito a
um único fecho de importação não é armazenado em cache como completo.

Uma árvore de código-fonte da biblioteca padrão explicitamente
selecionada é analisada sintaticamente e registrada na sessão de
compilação atual, preservando as identidades dos seus arquivos-fonte.
`verum check` carrega declarações da biblioteca padrão e verifica tipos
sem gerar nem executar VBC.

## Fase 1 — Análise léxica e sintática {#phase-1-lexical-parsing}

- Tokenização via `verum_lexer` (scanner nativo escrito à mão sem
  dependências externas, com quadros de pilha limitados em O(1)).
- Análise sintática preditiva descendente recursiva via
  `verum_fast_parser` diretamente para a AST do compilador
  (`verum_ast::Module`).
- Descoberta de pontos de entrada (`main`, `@test`, `@bench`).

A análise sintática em nível de arquivo é paralelizada entre núcleos.

:::note{title="AST do caminho de compilação vs. árvore sintática sem perdas da IDE"}
`verum_fast_parser` analisa diretamente para a AST do compilador e
**não** constrói uma árvore sintática red-green sem perdas. Árvores
red-green incrementais e sem perdas (`verum_parser` / `verum_syntax`,
via `LosslessParser` e `IncrementalDocument`) são exclusivas da IDE/LSP
(`verum_lsp`) e não fazem parte do pipeline de compilação.
:::

## Fase 2 — Registro de meta e registro de AST {#phase-2-meta-registry-ast-registration}

Registra cada `@derive`, tratador de literal marcado, atributo `@verify`
e `meta fn` definida pelo usuário em um `MetaRegistry` global. Isso
torna a Fase 3 independente de ordem — uma macro pode se referir a um
tipo definido mais adiante no mesmo arquivo.

Metafunções `@name(...)` embutidas em posição de expressão são validadas
contra o registro único e autoritativo `verum_ast::meta_fn`, que
registra a aridade de cada nome, a expectativa de argumento por posição e
o estado de implementação. O analisador sintático (`verum_fast_parser`),
o verificador de tipos (`verum_types`) e o gerador de código VBC
(`verum_vbc`) consultam todos essa mesma tabela; atributos de declaração
são validados separadamente. Uma metafunção reservada cujo estado é
`Unimplemented` é recusada no local da chamada em vez de ser tipada ou
rebaixada silenciosamente.

## Fase 3 — Expansão de macros e processamento de literais {#phase-3-macro-expansion-literal-processing}

- Macros procedurais (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` e `@interpolation_handler`).
- Análise de literais marcados (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). No
  pipeline padrão da CLI, `json#` e `sh#` recebem verificações estruturais em
  tempo de análise sintática e `sh#` é rebaixado com escape automático de
  argumentos de shell; outros marcadores exigem tratadores explícitos em tempo
  de compilação ou analisadores em nível de biblioteca em vez de rejeição
  automática no pipeline (veja **[literais marcados](/pt-br/docs/language/tagged-literals)**).
- Imposição de higiene para `quote` / splice / `lift` (veja
  **[metaprogramação](/pt-br/docs/language/meta/quote-and-hygiene)**).

Literais de contrato (`contract#"..."`) são analisados aqui e
verificados na Fase 3a.

## Fase 3a — Verificação de contratos {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB obligation  →  solver  →  verified
```

- Coleta obrigações de contrato a partir de literais `contract#`.
- Traduz para SMT-LIB via `verum_smt::expr_to_smtlib`.
- Despacha para um único resolvedor ou para o executor em portfólio,
  conforme o modo `@verify(...)` da função.
- Falha a compilação com um contraexemplo em caso de violação.

Esta fase executa entre a Fase 3 e a Fase 4 porque a prova de um
contrato pode referenciar predicados refletidos registrados na Fase 2,
mas precisa ser quitada antes que o verificador de tipos veja a função
anotada.

## Fase 4 — Análise semântica {#phase-4-semantic-analysis}

A admissão da biblioteca padrão e a API comum do compilador compartilham
um executor ordenado de trabalhadores para verificação de fontes. O
grafo completo de declarações é registrado antes do início da
verificação. Cada proprietário de fonte recebe seu próprio estado de
inferência e de resolvedor; os trabalhadores compartilham o grafo de
declarações, não as vinculações inferidas. Falhas independentes de
módulos são coletadas na ordem das fontes, inclusive quando a
verificação usa vários trabalhadores.

Chamadores embarcadores configuram `CommonPipelineConfig.source_threads`
com um limite de trabalhadores diferente de zero. Seu padrão é um,
permitindo que uma aplicação hospedeira coordene requisições
concorrentes de compilação. A produção da biblioteca padrão usa
`verum stdlib precompile --threads N`. Esses controles paralelizam a
verificação das fontes; o rebaixamento para VBC e a publicação do
arquivo permanecem sequenciais. Os rastros dos trabalhadores preservam o
assinante de tracing do chamador e nomeiam o módulo fonte.

- **Inferência bidirecional** (`verum_types::infer`).
- **Tipos de refinamento** — estreitados por análise de fluxo quando
  possível; predicados não resolvidos tornam-se obrigações SMT nesta
  fase. O `DependentVerifier` executa aqui, como uma subetapa da análise
  semântica, não como uma fase posterior separada.
- **Cláusulas de contexto** — `using [...]` resolvido; subtipagem de
  capacidades verificada.
- **Análise de CBGR** — toda `&T` recebe uma anotação de nível
  (gerenciada / verificada / insegura) por meio da suíte multimódulo de
  análise de referências documentada em
  **[detalhes internos de CBGR](/pt-br/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Ponte cúbica** — valores `Type.Eq` traduzidos via
  `verum_types::cubical_bridge` para termos cúbicos antes da unificação.

Os resultados de verificação que alimentam fases posteriores são
produzidos aqui como a **subetapa de refinamento / DependentVerifier da
Fase 4**, que, junto com a subetapa de contratos da Fase 3a, cobre tudo o
que se pede à camada SMT para quitar. Veja
**[pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
para os detalhes internos do lado do resolvedor.

## Fase 4a — Compilação de autodiff {#phase-4a-autodiff-compilation}

A [fase de autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
lê módulos AST de entrada, constrói grafos de computação para funções
`@differentiable` suportadas e emite funções derivadas como declarações
AST. Essa transformação do compilador é separada do registro em tempo
de execução de aritmética escalar pelo interpretador e do rebaixamento
MLIR para GPU.

Veja [diferenciação automática](/pt-br/docs/stdlib/math#layer-6-automatic-differentiation)
para a API e [gradientes escalares no interpretador](/pt-br/docs/stdlib/math#scalar-gradients-in-the-interpreter)
para o comportamento limitado de chamadas. Um resultado de gradiente no
interpretador não valida derivadas companheiras geradas nem a
diferenciação nativa.

## Fase 4b — Validação do sistema de contextos {#phase-4b-context-system-validation}

Valida que toda cláusula `using [...]` possua um `provide` correspondente
em todo caminho de chamada, impõe atenuação de capacidades e rejeita
contextos de runtime proibidos declarados via restrições negativas `!Context`
(como `!Network` ou `!Database`; a pureza em tempo de compilação é verificada
separadamente por meio das propriedades computacionais de `pure fn`).

Também executa a imposição de Send/Sync para valores que atravessam
`spawn`.

Contratos `extern "C"` / `ffi { ... }` são validados aqui — contratos de
fronteira (`memory_effects`, `errors_via`, `@ownership`) devem ser
consistentes com a assinatura declarada.

As Fases 4a e 4b executam em paralelo após a verificação central de tipos
da Fase 4.

## Fase 5 — Geração de código VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` rebaixa TypedAST para bytecode VBC função por
função. Toda função do programa — incluindo a stdlib — termina como VBC.

- **Opcodes**: o conjunto de instruções VBC (veja [bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)).
- **Opcodes de CBGR**: o rebaixamento consciente de nível emite `Ref` /
  `RefMut` para referências de Nível 0, `RefChecked` para o Nível 1
  (comprovadamente seguras pelo compilador) e `RefUnsafe` para o
  Nível 2.
- **Apagamento cúbico**: termos de caminho, transporte e univalência
  são rebaixados para identidade / no-op (o apagamento de provas é
  habilitado por padrão via `[codegen] proof_erasure = true`).

## Fase 6 — Monomorfização de VBC {#phase-6-vbc-monomorphization}

Funções genéricas são especializadas por tipos concretos de argumento.
Instanciações duplicadas são deduplicadas via hash estrutural, e o
cache de monomorfização (`[codegen] monomorphization_cache = true`)
reutiliza especializações entre compilações incrementais.

## Fase 7 — Execução (modelo em dois níveis) {#phase-7-execution-two-tier-model}

### Nível 0 — interpretação {#tier-0-interpretation}

`phase_interpret` executa o VBC diretamente com verificações completas
de segurança. Usado por `verum run app.vr` em arquivo único,
`verum run --interp`, `verum test --interp`, `verum bench --interp`,
testes `@property` por padrão, execução no Studio e avaliação de `meta fn`
dentro das Fases 2–4.

### Nível 1 — AOT {#tier-1-aot}

`run_native_compilation` rebaixa VBC → LLVM IR via
`verum_codegen::llvm::VbcToLlvmLowering`, executa o pipeline de
otimização do LLVM, emite arquivos objeto e repassa para a **vinculação
da Fase 7.5** abaixo. Acionado por `verum build`, `verum run --aot`,
execuções padrão de `verum test` e `verum bench`, ou
`[codegen] tier = "aot"` em `Verum.toml` (o padrão para execução de
projetos; defina `[codegen] tier = "interpret"` ou passe `--interp` para
executar um projeto pelo interpretador; flags explícitas da CLI
sobrepõem as configurações do manifesto).

:::note{title="Barreira de trabalhadores antes do LLVM"}
O LLVM inicializa seu registro de passes de backend de forma preguiçosa
por meio de estáticas locais a funções. Para manter essa inicialização
livre de condições de corrida no pool paralelo de fases, o pipeline
inicializa o alvo na thread principal antes que qualquer trabalhador seja
criado e, em seguida, emite uma barreira fan-out / fan-in imediatamente
antes do codegen, garantindo que todos os trabalhadores tenham concluído
sua fase anterior quando o LLVM for acessado. Isso mantém compilações AOT
repetidas determinísticas em todo host suportado.
:::

### Caminho duplo: GPU via MLIR {#dual-path-gpu-via-mlir}

Funções anotadas com `@device(GPU)` (ou selecionadas automaticamente
quando operações tensoriais excedem um limiar de custo) passam por
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC → `verum.tensor` →
`linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal. **MLIR é usado apenas
para GPU** — código de CPU sempre passa pelo LLVM.

## Fase 7.5 — Vinculação final (apenas AOT) {#phase-7-5-final-linking-aot-only}

Verum inclui **LLD embarcado** e também possui caminhos de vinculação via
driver de compilador. As dependências finais dependem do caminho
selecionado e das entradas do alvo.

- **Contrato AOT sem libc**: intrínsecos de runtime emitidos devem usar
  chamadas de sistema diretas no Linux/FreeBSD, libSystem no macOS e
  kernel32/ntdll no Windows, sem glibc, musl ou uma CRT do Windows. Os
  caminhos atuais de runtime e vinculador nem todos satisfazem esse
  requisito; audite a saída real. Veja
  **[arquitetura sem libc](/pt-br/docs/architecture/no-libc-architecture)**.
- **Variantes de LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF
  (Windows).
- **LTO**: thin por padrão (configurável em `[linker]` / `[lto]`).
- **Alvos**: x86_64, aarch64, riscv64, wasm32, além de perfis
  embarcados como `thumbv7em` e `riscv32imac`.

## Estratégia de paralelização {#parallelisation-strategy}

| Fase   | Trabalho                       | Granularidade                           |
|--------|--------------------------------|-----------------------------------------|
| 0      | stdlib                         | uma vez por compilação                  |
| 1      | análise sintática              | por arquivo                             |
| 2      | registro de meta               | sequencial                              |
| 3      | expansão                       | sequencial                              |
| 3a     | verificação de contratos       | por obrigação (pool SMT)                |
| 4      | semântica + CBGR               | por módulo                              |
| 4a     | autodiff                       | por função `@differentiable`            |
| 4b     | contexto / ffi / Send-Sync     | por função                              |
| 5      | codegen VBC                    | por função                              |
| 6      | monomorfização                 | por especialização                      |
| 7      | execução (interp ou AOT)       | por alvo                                |
| 7.5    | vinculação                     | sequencial (LTO exige o programa inteiro) |

```mermaid
flowchart TD
    P0["Fase 0 · stdlib<br/><i>uma vez</i>"]
    P1["Fase 1 · análise sintática<br/><i>por arquivo</i>"]
    P2["Fase 2 · registro de meta<br/><i>sequencial</i>"]
    P3["Fase 3 · expansão<br/><i>sequencial</i>"]
    P3A["Fase 3a · verificação de contratos<br/><i>por obrigação, pool SMT</i>"]
    P4["Fase 4 · semântica + CBGR<br/><i>por módulo</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contexto / ffi / Send-Sync"]
    P5["Fase 5 · codegen VBC<br/><i>por função</i>"]
    P6["Fase 6 · monomorfização<br/><i>por especialização</i>"]
    P7["Fase 7 · execução<br/><i>por alvo</i>"]
    P75["Fase 7.5 · vinculação<br/><i>sequencial, programa inteiro</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilação incremental {#incremental-compilation}

Veja **[compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
para os limites de cache, chaves de invalidação e comandos de inspeção.
Cada estágio usa seu próprio diretório de cache e verificação de validade,
em vez de um único cache unificado:

- **Cache de bytecode de script** (`~/.verum/script-cache/`, gerenciado
  por `verum cache`): indexado pelo resumo de conteúdo do binário do
  compilador, bytes do código-fonte, fecho de dependências, flags de
  compilação e esquema de bytecode.
- **Cache de objetos AOT nativos** (`target/aot-object-cache/`):
  indexado pelo resumo de conteúdo do binário do compilador, conteúdo do
  código-fonte, entradas da biblioteca padrão, alvo e configuração de
  rebaixamento; ignorado para projetos multimódulo mesclados, LTO ou
  emissão de IR ao vivo.
- **Cache de verificação SMT** (`.verum/verify-cache`, além de
  `target/.verum_cache/closure-hashes/` para `--closure-cache`): indexado pela
  impressão digital canônica da obrigação SMT-LIB e pela tupla de versão
  do resolvedor.
- **Cache local ao projeto da stdlib** (`target/.verum-cache/core/`):
  armazena em cache metadados locais da biblioteca padrão ao compilar
  contra entradas da stdlib em árvore de código-fonte; compilações
  normais embarcam o arquivo pré-compilado.
- **Cache de resumos do linter** (`target/lint-cache/`): indexado por
  `LintConfig` e hash da versão do compilador mais o caminho e os bytes
  de cada arquivo-fonte.

## Diagnósticos do pipeline {#pipeline-diagnostics}

Formato ilustrativo da saída de `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Partida a frio — a parte que não é o seu programa {#cold-start-the-part-that-is-not-your-program}

Os números por fase acima representam o custo do *seu código*.
Separadamente deles, toda invocação paga um valor fixo para disponibilizar
a biblioteca padrão: o compilador distribui um arquivo de bytecode
pré-compilado com seus metadados de verificação de tipos e seu índice de
grafo de chamadas, e eles são carregados antes de o seu código-fonte ser
examinado.

Esse piso é o motivo pelo qual um programa de quatro linhas não compila
no tempo equivalente a quatro linhas, e pelo qual a taxa de vazão
(LOC/segundo em um módulo grande) e o tempo de relógio de um programa
pequeno são duas medições distintas. Cite ambas e meça-as separadamente:
vazão em uma entrada grande, partida a frio em um `main` vazio.

O que move esse piso, na ordem que importa:

* **O que o seu programa nomeia.** O carregador percorre o grafo de
  chamadas a partir dos nomes que o seu módulo referencia e decodifica
  apenas as entradas do arquivo que alcança. Um programa que não toca em
  nada carrega um punhado de entradas; um que constrói uma `List`
  carrega mais; `mount core.*` carrega muito
  (veja [módulos](/pt-br/docs/language/modules)).
* **O índice do grafo de chamadas é pré-computado** em tempo de
  construção e lido como bytes, portanto não é reconstruído a cada
  invocação.
* **Os metadados de verificação de tipos são decodificados no primeiro
  uso**, não por arquivo.

Se você estiver investigando uma compilação lenta, separe as duas coisas
antes de otimizar: compile um `main` vazio para ver o piso e, depois,
o seu módulo real. Se o vazio representar a maior parte do tempo, a
correção não está no seu código.

### Migalhas em caso de falha {#breadcrumbs-on-failure}

Toda fase empilha uma migalha RAII (`verum_error::breadcrumb`) para que,
caso o pipeline entre em pânico ou sofra um sinal fatal, o relatório
emitido em `~/.verum/crashes/` nomeie a última fase que estava em
execução e seu contexto específico (arquivo sendo compilado, nome do
módulo etc.). Veja **[Ferramentas → Diagnósticos de falhas](/pt-br/docs/tooling/diagnostics)**
para o layout do relatório e o fluxo de trabalho `verum diagnose`.

## Veja também {#see-also}

- **[Pipeline de verificação](/pt-br/docs/architecture/verification-pipeline)**
  — os detalhes internos de SMT das Fases 3a / 4.
- **[Compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
  — geração de impressões digitais, estratégia de cache e desempenho.
- **[Ambiente de execução (θ+)](/pt-br/docs/architecture/execution-environment)**
  — como memória / capacidades / recuperação / concorrência se unificam
  em tempo de execução.
- **[Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — saída da
  Fase 5.
- **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)** — o
  modelo de Nível 0 / Nível 1 no qual a Fase 7 executa.
- **[Codegen](/pt-br/docs/architecture/codegen)** — os detalhes de LLVM /
  MLIR por trás do modo AOT da Fase 7.
