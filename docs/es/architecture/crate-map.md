---
sidebar_position: 8
title: Mapa de crates
description: "Documentación de Verum: Mapa de crates."
locale: "es"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/es/docs/architecture/crate-map"
---

# Mapa de crates {#crate-map}

Todos los crates del espacio de trabajo del compilador de Verum — 39 miembros en el momento de redactar este documento, todos nombrados a continuación — con su propósito y puntos de entrada representativos. El espacio de trabajo es un único espacio de trabajo de Cargo bajo `crates/`; la partición `Capa 0 → Capa 4` refleja el orden de dependencias de compilación, no la organización de directorios.

## Capa 0 — Base {#layer-0-foundation}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_common` | Primitivas compartidas de tipos semánticos (`List`, `Text`, `Map`, `Maybe`, …), constantes de disposición de montículo, desplazamientos de encabezado de asignación — del que dependen todos los demás crates. | `core.rs`, `layout.rs` |
| `verum_error`  | Jerarquía de errores centralizada: un único `VerumError` accesible desde todos los crates, de modo que los errores entre crates se componen sin `Box<dyn Error>`. | `error.rs` |

## Capa 1 — Análisis sintáctico {#layer-1-parsing}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_lexer`        | Tokenización mediante `logos`. | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | Analizador sintáctico principal de descenso recursivo — directo a AST, sin sobrecarga sin pérdidas. El analizador activo utilizado por todas las tuberías. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | El analizador sintáctico del IDE: sin pérdidas (`syntax_bridge::LosslessParser`) e incremental (`IncrementalDocument`). NO está en la ruta de compilación — esa corresponde a `verum_fast_parser` — pero tampoco es código heredado: `verum_lsp` construye sobre él el formateo, los diagnósticos y los tokens semánticos, y `verum_types` y `verum_vbc` también dependen de él. 11.7k líneas. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | Definiciones de nodos del AST. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | Infraestructura de árbol sintáctico sin pérdidas (rojo–verde) usada por el formateador, el IDE y las herramientas de edición estructurada. | `lib.rs` |

## Capa 1.5 — Tipos de protocolo compartidos {#layer-1-5-shared-protocol-types}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_protocol_types` | Únicamente **definiciones de tipos** fundacionales de protocolo / GAT / predicado CBGR / retícula de especialización, sin lógica de verificación. Se sitúa entre `verum_ast` y los crates de tipos/SMT para que tanto `verum_types` como `verum_smt` puedan depender de él sin circularidad. | `lib.rs` |

## Capa 2 — Sistema de tipos y verificación {#layer-2-type-system-verification}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_types`        | Inferencia de tipos, unificación, tipos de refinamiento, tipos dependientes, tipos cúbicos, coherencia de protocolos, exhaustividad, resolución de contextos, inferencia de *kinds*, varianza, seguimiento de uso QTT. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Conjunto de análisis de referencias de tres niveles (CBGR — referencias generacionales basadas en capacidades / *Capability/Bounds/Generation/Region*). Todos los análisis en tiempo de compilación que deciden si una referencia `&T` puede promoverse del Nivel 0 (por defecto, comprobada en tiempo de ejecución) al Nivel 1 (seguridad demostrada). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Capa SMT enrutada por capacidades: ejecutor de cartera sobre un rasgo de adaptador de solucionador conectable, almacén de certificados, puente de reproducción de pruebas, backends de refinamiento / dependientes / exhaustividad, tácticas cúbicas, puente del núcleo de separación. La interfaz del backend es independiente del solucionador; los adaptadores concretos viven tras indicadores de características (*feature flags*). | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Lógica de Hoare, VCGen, niveles de verificación gradual, evaluación de tácticas, verificador dependiente, reproducción de certificados, punto de entrada de recomprobación del núcleo. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **Núcleo confiable al estilo LCF — único miembro de la TCB.** Comprobador de términos de prueba (`proof_checker.rs` + variantes NbE / meta), registro de axiomas, registro de citas de marcos IOU, batería de reglas canónicas, despacho de intrínsecos, exportadores de solidez para Lean / Coq / Isabelle / Agda, comprobador diferencial, lógica de separación, primitivas cúbicas. Presupuesto de auditoría: un solo revisor en una sola sesión. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (backends Lean / Coq / Isabelle / Agda + exportación de corpus) |
| `verum_core`         | IR tipada de tubería — el contrato estable entre `verum_ast` y `verum_kernel`. Se extrajo para que las etapas de verificación dejen de volver a derivar los mismos hechos a nivel de IR a partir de nodos AST sin procesar. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formateo de errores, spans, etiquetas, marcos de código. | `diagnostic.rs` |
| `verum_modules`      | Resolución de módulos, cargador paralelo, comprobador de coherencia, resolvedor de cogs, gestión de montajes de archivos, propagación de información de refinamiento, tablas de visibilidad y exportación. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Capa 3 — Ejecución (VBC primero) {#layer-3-execution-vbc-first}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_vbc`     | VBC (Verum Bytecode): conjunto de instrucciones, serializador/deserializador, formato de archivo (`.vbca`), intérprete (Nivel 0), generación de código por destino desde la IR tipada, monomorfizador, tabla de intrínsecos, adaptadores FFI, enlazador en memoria, comprobaciones CBGR en tiempo de ejecución. | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends LLVM (CPU, Nivel 1) y MLIR (GPU, `@device(gpu)`). Reduce VBC hacia cualquiera de las dos rutas; el lado LLVM cubre registro de llamadas al sistema, selección por tripleta objetivo, IR de registros/SIMD/MMIO/interrupciones, auxiliares de tiempo de ejecución en generación de código; el lado MLIR cubre AOT, JIT, fontanería de dialectos, emisión de binarios de GPU. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Capa 4 — Orquestación y herramientas {#layer-4-orchestration-tools}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_compiler`    | Orquestación de la tubería de compilación: fases, derivaciones (`derives`), higiene, cargador de contextos de archivo, arranque de stdlib incrustada, almacenamiento direccionado por contenido, compilador incremental, ruta de módulo único, tubería por etapas, motor de lint, consulta semántica, especificación de destino, configuración del enlazador, sistema de perfiles. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binario independiente que produce `target/precompiled-stdlib/runtime.vbca` y su compañero `core_metadata`. Invocado por `verum_compiler/build.rs` cuando la suma de verificación blake3 del archivo en caché queda obsoleta. Se mantiene fuera de `verum_cli` para evitar la dependencia circular de una CLI que necesita un archivo incrustado para compilarse. | `main.rs` |
| `verum_lsp`         | Implementación del Protocolo de Servidor de Lenguaje (LSP 3.17): autocompletado, diagnósticos, información flotante (*hover*), acciones de código, tokens semánticos, validación de refinamientos, sugerencias de exhaustividad, sugerencias CBGR, valores en línea, jerarquía de tipos, índice del espacio de trabajo, análisis en modo script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Servidor del Protocolo de Adaptador de Depuración (DAP). | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Anfitrión de Verum Studio, análisis de proyectos, operaciones de agente revisadas y espacio de trabajo en navegador. | `src/`, `ui/` |
| `verum_cli`         | Interfaz de línea de comandos (binario `verum`). Alberga todos los subcomandos: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Conjunto de pruebas de integración de extremo a extremo para todo el espacio de trabajo. | — |
| `verum_test_support` | Auxiliares compartidos sobre los que se construyen los conjuntos de pruebas, para que un *fixture* se escriba una sola vez en lugar de por crate. Utilizado por `verum_types`, `verum_smt` y `verum_verification`. | — |

## Ejecutores de conformidad (`vcs/`) {#conformance-runners-vcs}

Cinco miembros del espacio de trabajo viven fuera de `crates/`. Forman parte de la compilación, no son un directorio secundario, razón por la cual aparecen aquí.

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `vtest`  | El ejecutor del conjunto de conformidad. Lee las directivas `@test:` / `@level:` / `@tier:` al principio de cada especificación `.vr` y ejecuta la fase que cada una indica — análisis sintáctico, comprobación de tipos, verificación, compilación, ejecución o diferencial entre niveles. | `vcs/runner/vtest` |
| `vbench` | Ejecutor de benchmarks para el nivel `L4-performance`. | `vcs/runner/vbench` |
| `vfuzz`  | Banco de pruebas de *fuzzing* sobre el mismo corpus. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importa un grafo de teorías de Isabelle para la ruta de comprobación cruzada con demostradores externos. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Banco diferencial que ejecuta más de un motor sobre la misma entrada y compara los resultados. | `vcs/differential/meta_engines` |

## Enlaces externos {#external-bindings}

El subespacio de trabajo `crates/llvm/` contiene los enlaces internos (*in-tree*) de LLVM/MLIR — Verum **no** utiliza `inkwell` ni `melior`; la superficie LLVM/MLIR se mantiene dentro del árbol para que el compilador pueda fijar exactamente la API de LLVM 21.x de la que depende.

| Crate | Propósito |
|-------|-----------|
| `cvc5-sys`            | Enlaces FFI a uno de los backends externos de solucionador SMT, con enlace estático empaquetado opcional. Los adaptadores del lado del solucionador están protegidos por indicadores de características; la capa SMT en sí es independiente del solucionador. |
| `verum_llvm_sys`      | Enlaces FFI de bajo nivel a LLVM y LLD, compilados desde fuentes locales. |
| `verum_llvm`          | Envoltorio seguro en Rust sobre `verum_llvm_sys` con control granular de optimización. |
| `verum_llvm_derive`   | Macros procedurales para `verum_llvm`. |
| `verum_mlir_sys`      | Enlaces FFI de bajo nivel a la API en C de MLIR. |
| `verum_mlir`          | Enlaces seguros en Rust sobre `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macros procedurales para `verum_mlir`. |
| `verum_tblgen`        | Enlaces seguros en Rust a TableGen. |

La versión actual incluye adaptadores de solucionador para dos backends SMT externos en una configuración de cartera; esto es una decisión de implementación, no una garantía del lenguaje — una versión futura pasará a un solucionador integrado en el árbol y el conjunto de adaptadores podrá reducirse en consecuencia.

## Orden de compilación {#build-order}

`cargo` resuelve el DAG de dependencias automáticamente; el orden conceptual es:

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  (herramienta de compilación, invocada por verum_compiler/build.rs)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

El subespacio de trabajo LLVM/MLIR bajo `crates/llvm/` se compila en su propio orden interno (`*_sys` → `*_derive` / `*_macro` → envoltorios seguros) y es consumido por `verum_codegen`. `cvc5-sys` es consumido por `verum_smt` y está controlado por indicadores de características, de modo que una compilación sin el árbol fuente de CVC5 sigue compilando en modo stub.

## Véase también {#see-also}

- **[Visión general de la arquitectura](/es/docs/architecture/overview)** — cómo se componen los crates en la tubería de cinco capas.
- **[Tubería de compilación](/es/docs/architecture/compilation-pipeline)** — fases en orden de ejecución.
- **[Núcleo confiable](/es/docs/architecture/trusted-kernel)** — qué pertenece y qué no a la TCB, y cómo `verum_kernel` se mantiene pequeño a pesar de admitir recomprobación con Lean / Coq / Isabelle / Agda.
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** — el conjunto de análisis dentro de `verum_cbgr`.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — el formato y el intérprete en el corazón de `verum_vbc`.
