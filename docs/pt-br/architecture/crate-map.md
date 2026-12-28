---
sidebar_position: 8
title: "Mapa de crates"
description: "Documentação de Verum: Mapa de crates."
locale: "pt-br"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/pt-br/docs/architecture/crate-map"
---

# Mapa de crates {#crate-map}

Cada crate no workspace do compilador Verum — todos os 43 membros
declarados no `Cargo.toml` raiz — com seu papel e pontos de entrada
representativos. O workspace é um único workspace Cargo enraizado no
repositório; a partição `Camada 0 → Camada 4` abaixo reflete a ordem de
dependências de compilação, e não o layout de diretórios.

## Início rápido {#quick-start}

Execute um pequeno módulo que exercita toda a pilha de crates do compilador — de `verum_lexer` e `verum_fast_parser` passando por `verum_types` até `verum_vbc`:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Camada 0 — Fundação {#layer-0-foundation}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_common` | Primitivas compartilhadas de tipos semânticos (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), constantes canônicas de layout de CBGR e deslocamentos de cabeçalho de alocação — usadas como dependência por todas as demais crates do compilador. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Hierarquia centralizada de erros: um único `VerumError` acessível a partir de toda crate, de modo que erros entre crates se compõem sem boxing dinâmico de erros. | `error.rs`, `unified.rs`, `context.rs` |

## Camada 1 — Análise sintática {#layer-1-parsing}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_lexer`        | Scanner nativo escrito à mão sem dependências externas, com quadros de pilha limitados em O(1), além de análise léxica de trivia sem perdas para ferramentas de IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Analisador sintático principal descendente recursivo — direto para AST sem sobrecarga de árvore sem perdas. O analisador ativo usado pelo pipeline de compilação. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | O analisador da IDE: sem perdas (`syntax_bridge::LosslessParser`) e incremental (`IncrementalDocument`). Não está no caminho de compilação — `verum_fast_parser` é responsável pela compilação — mas é usado por `verum_lsp` para formatação, diagnósticos e tokens semânticos, bem como por `vtest` e testes de integração. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Definições de nós da AST, registro de metafunções (`meta_fn.rs`) e codificação estrutural de definições de fonte. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate de macro procedural (`#[derive(DefinitionNode)]`) que gera codificadores de campo rasos e estruturalmente limitados para identidade de definição de `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infraestrutura de árvore sintática sem perdas (red–green) usada pelo formatador, pela IDE e por ferramentas de edição estruturada. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Camada 1.5 — Tipos de protocolo compartilhados {#layer-1-5-shared-protocol-types}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_protocol_types` | **Apenas definições de tipos** fundamentais para protocolo / GAT / predicado de CBGR / reticulado de especialização, sem lógica de verificação. Fica entre `verum_ast` e as crates de tipos/SMT para que `verum_types` e `verum_smt` possam depender dela sem circularidade. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Camada 2 — Sistema de tipos e verificação {#layer-2-type-system-verification}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_types`        | Inferência de tipos, unificação, tipos de refinamento, tipos dependentes, tipos cúbicos, coerência de protocolos, exaustividade, resolução de contextos, propriedades computacionais, inferência de kinds, variância, rastreamento de uso QTT e indexação fragmentada de metadados `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Suíte de análise de referências em três níveis (CBGR — referências geracionais baseadas em capacidades). Todas as análises em tempo de compilação que decidem se uma referência `&T` pode ser promovida do Nível 0 (padrão, verificado em tempo de execução) para o Nível 1 (comprovadamente segura). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Camada SMT roteada por capacidades: executor em portfólio sobre um trait conectável de adaptador de resolvedor, repositório de certificados, ponte de reprodução de provas, backends de refinamento / dependentes / exaustividade, táticas cúbicas e ponte para núcleo de separação. A interface de backend é agnóstica a resolvedores; adaptadores concretos ficam atrás de feature flags. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Lógica de Hoare, VCGen, níveis de verificação gradual, avaliação de táticas, verificador dependente, reprodução de certificados, ponto de entrada de reverificação no núcleo. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Verificador portátil de termos de prova nativos em `#![forbid(unsafe_code)]`, sem dependências do compilador ou de resolvedores SMT. Detém os verificadores de certificados duais por substituição (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) de `verum-native/1` (e `verum-native-funext/1`), admissão de reprodução limitada e isolamento em processo trabalhador, exportação para Lean e o binário autônomo `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Núcleo confiável de provas no estilo LCF.** Reexporta os verificadores duais por substituição + NbE de `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) e fornece o verificador meta de elevação de universo, árvores de prova, registro de axiomas, bateria canônica de regras, registro diferencial de núcleos, despacho de intrínsecos, verificação arquitetural de tipos ATS-V, lógica de separação e exportadores de esquemas de solidez que emitem o catálogo abstrato de esquemas de solidez do núcleo de 38 regras para Lean, Coq, Isabelle (fragmento estrutural) e Agda (inventário) — distinto de `verum export`, que recusa a exportação de teoremas para provadores externos com código de saída `106`. Orçamento de auditoria: um único revisor em uma sessão. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Verificação de provas de código-fonte fora do processo e elaboração com escopo (binário `verum-source-replay`). Elabora código-fonte Verum exato através de `verum_fast_parser` para julgamentos nativos portáteis de `verum_proof` e executa reprodução não confiável dentro de um processo trabalhador do host com limites de recursos. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR tipada do pipeline — o contrato estável entre `verum_ast` e `verum_kernel`, extraído para que os estágios de verificação compartilhem uma única IR em vez de rederivar fatos a partir de nós brutos da AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formatação de erros, spans, rótulos, quadros de código e renderizadores ricos de diagnósticos. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Resolução de módulos, carregador paralelo, verificador de coerência, resolvedor de cog, tratamento de montagem de arquivos, propagação de informações de refinamento, tabelas de visibilidade e exportação. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Camada 3 — Execução (VBC-first) {#layer-3-execution-vbc-first}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_vbc`     | Bytecode Verum: conjunto de instruções, serializador/desserializador, formato de arquivo (`.vbca`), interpretador (Nível 0), geração de código VBC a partir de fonte/IR tipada, monomorfizador, registro de intrínsecos, marshalling/trampolins FFI, vinculador em memória, verificações de CBGR em tempo de execução. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends LLVM (CPU, Nível 1 AOT) e MLIR (GPU, `@device(gpu)`). Rebaixa VBC diretamente para LLVM IR (além de módulos intrínsecos `.ll` embarcados — zero shims em C/C++) ou dialetos MLIR de GPU; o lado LLVM cobre seleção por triple de destino, registro de syscalls, IR de registradores/SIMD/MMIO/interrupções e auxiliares de runtime em IR; o lado MLIR cobre emissão de binários GPU AOT, encanamento de dialetos e JIT experimental. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Camada 4 — Orquestração e ferramentas {#layer-4-orchestration-tools}

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `verum_compiler`    | Orquestração do pipeline de compilação: fases, derives, higiene, carregador de contexto de arquivo, bootstrap da stdlib embarcada, carregamento do arquivo lateral de metadados `VRMETA2`, armazenamento endereçado por conteúdo, compilador incremental, caminho de módulo único, pipeline em estágios, motor de lint, consulta semântica, especificação de alvo, configuração de vinculador e sistema de perfis. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binário autônomo que produz `target/precompiled-stdlib/runtime.vbca` e seu companheiro de metadados `VRMETA2`. Invocado por `verum_compiler/build.rs` quando a soma de verificação BLAKE3 do arquivo em cache está desatualizada. Fica fora de `verum_cli` para evitar a dependência circular de uma CLI que precisa de um arquivo embarcado para ser compilada. | `main.rs` |
| `verum_lsp`         | Implementação do Language Server Protocol (LSP 3.17): autocompletar, diagnósticos, hover, ações de código, tokens semânticos, validação de refinamentos, dicas de exaustividade, dicas de CBGR, valores em linha, hierarquia de tipos, índice do workspace e análise de modo script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Servidor do Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Hospedeiro do Studio, análise de projeto, operações revisadas de agentes, integração de provas de código-fonte fora do processo e interface de workspace no navegador. | `src/`, `ui/` |
| `verum_cli`         | Frontend de linha de comando (binário `verum`). Abriga cada subcomando: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Suíte de testes de integração ponta a ponta de todo o workspace. | `lib.rs` |
| `verum_test_support` | Auxiliares compartilhados sobre os quais as suítes de teste são construídas, para que fixtures e harnesses de temporização sejam escritos uma única vez, em vez de por crate. | `lib.rs` |

## Executores de conformidade (`vcs/`) {#conformance-runners-vcs}

Cinco membros do workspace vivem fora de `crates/`. Eles fazem parte da
compilação do workspace Cargo, em vez de um repositório separado.

| Crate | Propósito | Arquivos principais |
|-------|-----------|---------------------|
| `vtest`  | O executor da suíte de conformidade. Lê as diretivas `@test:` / `@level:` / `@tier:` no topo de cada especificação `.vr` e executa a fase que cada uma nomeia — análise sintática, verificação de tipos, verificação, compilação, execução ou diferencial entre níveis. | `vcs/runner/vtest` |
| `vbench` | Executor de benchmarks para o nível `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (binário `vfuzz`) | Harness de fuzzing baseado em propriedades sobre o corpus de conformidade. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importa um grafo de teorias do Isabelle, para o caminho de verificação cruzada com provador externo. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Harness diferencial que compara os motores de metaexecução em tempo de compilação sobre a mesma entrada. | `vcs/differential/meta_engines` |

## Ligações externas {#external-bindings}

O sub-workspace `crates/llvm/` contém as ligações LLVM/MLIR em árvore —
Verum **não** usa `inkwell` nem `melior`; a superfície LLVM/MLIR é
mantida em árvore para que o compilador possa fixar exatamente a API
LLVM 23.1.8 na qual se apoia.

| Crate | Propósito |
|-------|-----------|
| `verum_llvm_sys`      | Ligações FFI de baixo nível para LLVM e LLD, compiladas a partir de fontes locais. |
| `verum_llvm`          | Invólucro Rust seguro sobre `verum_llvm_sys` com controle refinado de otimização. |
| `verum_llvm_derive`   | Macros procedurais para `verum_llvm`. |
| `verum_mlir_sys`      | Ligações FFI de baixo nível para a API C do MLIR. |
| `verum_mlir`          | Ligações Rust seguras sobre `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macros procedurais para `verum_mlir`. |
| `verum_tblgen`        | Ligações Rust seguras para TableGen. |

Dois membros adicionais do workspace (`crates/cvc5-sys` e
`crates/z3-src`, elevando o total do workspace para 43 membros ao lado
dos 41 crates listados nas tabelas acima) fornecem ligações internas de
resolvedores SMT consumidas exclusivamente por `verum_smt`. A camada pública
de verificação permanece agnóstica a resolvedores e não vincula a semântica
da linguagem a nenhum fornecedor de resolvedor externo.

## Ordem de compilação {#build-order}

O `cargo` resolve o DAG de dependências automaticamente; a ordem
conceitual é:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (ferramenta de tempo de compilação, invocada por verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

O sub-workspace LLVM/MLIR em `crates/llvm/` é compilado em sua própria
ordem interna (`*_sys` → `*_derive` / `*_macro` → invólucros seguros) e
é consumido por `verum_codegen` (e `verum_mlir` por `verum_vbc`).

## Veja também {#see-also}

- **[Visão geral da arquitetura](/pt-br/docs/architecture/overview)** —
  como as crates se compõem no pipeline de cinco camadas.
- **[Pipeline de compilação](/pt-br/docs/architecture/compilation-pipeline)**
  — fases em ordem de execução.
- **[Núcleo confiável](/pt-br/docs/architecture/trusted-kernel)** — o que
  está e o que não está na TCB, e como `verum_proof` e `verum_kernel`
  mantêm o núcleo de verificação pequeno enquanto exportam o catálogo abstrato
  de esquemas de solidez do núcleo de 38 regras para Lean, Coq, Isabelle
  (fragmento estrutural) e Agda (inventário) (distinto de `verum export`, que
  recusa a exportação de teoremas para provadores externos com código de saída `106`).
- **[Detalhes internos de CBGR](/pt-br/docs/architecture/cbgr-internals)**
  — a suíte de análises dentro de `verum_cbgr`.
- **[Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — o formato
  e o interpretador no coração de `verum_vbc`.
