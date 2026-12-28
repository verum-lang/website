---
sidebar_position: 8
title: Mapa de crates
description: "Documentación de Verum: Mapa de crates."
locale: "es"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/es/docs/architecture/crate-map"
---

# Mapa de crates {#crate-map}

Cada crate del espacio de trabajo del compilador de Verum —los 43 miembros
declarados en el `Cargo.toml` raíz— con su función y sus puntos de entrada
representativos. El espacio de trabajo es un único espacio de trabajo de Cargo
ubicado en la raíz del repositorio; la partición `Capa 0 → Capa 4` siguiente
refleja el orden de dependencias de compilación y no la disposición de
directorios.

## Inicio rápido {#quick-start}

Ejecute un pequeño módulo que ejercite toda la pila de crates del compilador — desde `verum_lexer` y `verum_fast_parser` hasta `verum_vbc`, pasando por `verum_types`:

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

## Capa 0 — Fundamentos {#layer-0-foundation}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_common` | Primitivas compartidas de tipos semánticos (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), constantes canónicas de disposición CBGR y desplazamientos de cabecera de asignación; todo otro crate del compilador depende de él. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Jerarquía de errores centralizada: un único `VerumError` accesible desde todos los crates, de modo que los errores entre crates se componen sin encapsulación dinámica de errores. | `error.rs`, `unified.rs`, `context.rs` |

## Capa 1 — Análisis sintáctico {#layer-1-parsing}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_lexer`        | Escáner nativo escrito a mano sin dependencias externas y con marcos de pila acotados O(1), además de análisis léxico de trivia sin pérdidas para herramientas de IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Analizador sintáctico principal por descenso recursivo: directo a AST sin sobrecarga de árbol sin pérdidas. Es el analizador activo utilizado por la canalización de compilación. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | El analizador sintáctico del IDE: sin pérdidas (`syntax_bridge::LosslessParser`) e incremental (`IncrementalDocument`). No está en la ruta de compilación —`verum_fast_parser` se encarga de la compilación—, pero lo utiliza `verum_lsp` para formateo, diagnósticos y tokens semánticos, así como `vtest` y las pruebas de integración. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Definiciones de nodos del AST, registro de metafunciones (`meta_fn.rs`) y codificación estructural de definiciones fuente. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Crate de macros procedimentales (`#[derive(DefinitionNode)]`) que genera codificadores de campos superficiales y estructuralmente acotados para la identidad de definiciones de `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Infraestructura de árboles de sintaxis sin pérdidas (rojo-verde) utilizada por el formateador, el IDE y las herramientas de edición estructurada. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Capa 1.5 — Tipos de protocolos compartidos {#layer-1-5-shared-protocol-types}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_protocol_types` | **Solo definiciones de tipos** fundacionales para protocolos / GAT / predicados CBGR / retículo de especialización, sin lógica de verificación. Se sitúa entre `verum_ast` y los crates de tipos/SMT para que tanto `verum_types` como `verum_smt` puedan depender de él sin circularidad. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Capa 2 — Sistema de tipos y verificación {#layer-2-type-system-verification}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_types`        | Inferencia de tipos, unificación, tipos de refinamiento, tipos dependientes, tipos cúbicos, coherencia de protocolos, exhaustividad, resolución de contextos, propiedades computacionales, inferencia de *kinds*, varianza, seguimiento de uso QTT e indexación fragmentada de metadatos `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Conjunto de análisis de referencias de tres niveles (CBGR — referencias generacionales basadas en capacidades). Todos los análisis en tiempo de compilación que deciden si una referencia `&T` puede promoverse del Nivel 0 (predeterminado, comprobado en tiempo de ejecución) al Nivel 1 (demostrado seguro). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Capa SMT enrutada por capacidades: ejecutor de cartera sobre un *trait* adaptable de solucionadores acoplables, almacén de certificados, puente de reproducción de pruebas, backends de refinamiento / dependientes / exhaustividad, tácticas cúbicas y puente del núcleo de separación. La interfaz del backend es independiente del solucionador; los adaptadores concretos residen tras banderas de características (*feature flags*). | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Lógica de Hoare, VCGen, niveles de verificación gradual, evaluación de tácticas, verificador dependiente, reproducción de certificados y punto de entrada de recomprobación del núcleo. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Comprobador nativo de términos de prueba portátil, con `#![forbid(unsafe_code)]` y sin dependencias del compilador ni de solucionadores SMT. Posee los comprobadores duales de certificados de sustitución (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) para `verum-native/1` (y `verum-native-funext/1`), admisión de reproducción acotada y aislamiento mediante proceso trabajador, exportación a Lean y el binario independiente `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Núcleo confiable de pruebas de estilo LCF.** Reexporta los comprobadores duales de sustitución + NbE de `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) y proporciona el comprobador de elevación meta de universos, árboles de prueba, registro de axiomas, batería de reglas canónicas, registro diferencial de núcleos, despacho de intrínsecos, comprobación de tipos arquitectónica ATS-V, lógica de separación y exportadores de esquemas de solidez que emiten el catálogo abstracto de 38 reglas de solidez del núcleo para Lean, Coq, Isabelle (fragmento estructural) y Agda (inventario) — distinto de `verum export`, que rechaza la exportación de teoremas a asistentes de demostración externos a prueba de fallos con el código de salida `106`. Presupuesto de auditoría: un único revisor en una sola sesión. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Verificación de pruebas en código fuente fuera de proceso y elaboración con alcance (binario `verum-source-replay`). Elabora código fuente exacto de Verum a través de `verum_fast_parser` en juicios nativos portátiles de `verum_proof` y ejecuta la reproducción no confiable dentro de un proceso trabajador anfitrión con recursos acotados. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | IR tipada de la canalización —el contrato estable entre `verum_ast` y `verum_kernel`—, extraída para que las etapas de verificación compartan una única IR en lugar de volver a derivar hechos a partir de nodos AST sin procesar. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Formateo de errores, intervalos (*spans*), etiquetas, marcos de código y renderizadores enriquecidos de diagnósticos. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Resolución de módulos, cargador paralelo, comprobador de coherencia, resolvedor de `cog`, manejo de montaje de archivos, propagación de información de refinamiento, y tablas de visibilidad y exportación. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Capa 3 — Ejecución (VBC-first) {#layer-3-execution-vbc-first}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_vbc`     | Verum Bytecode: conjunto de instrucciones, serializador/deserializador, formato de archivo (`.vbca`), intérprete (Nivel 0), generación de código VBC a partir de fuente/IR tipada, monomorfizador, registro de intrínsecos, serialización y trampolines FFI, enlazador en memoria y comprobaciones CBGR en tiempo de ejecución. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Backends de LLVM (CPU, Nivel 1 AOT) y MLIR (GPU, `@device(gpu)`). Reduce VBC directamente a LLVM IR (más módulos intrínsecos `.ll` incrustados — cero capas intermedias en C/C++) o a dialectos MLIR de GPU; la parte LLVM cubre selección por tripleta de destino, registro de llamadas al sistema, IR de registros/SIMD/MMIO/interrupciones y auxiliares IR de ejecución; la parte MLIR cubre emisión binaria AOT para GPU, conexión de dialectos y JIT experimental. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Capa 4 — Orquestación y herramientas {#layer-4-orchestration-tools}

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `verum_compiler`    | Orquestación de la canalización de compilación: fases, derivaciones, higiene, cargador de contexto de archivo, arranque de stdlib incrustada, carga lateral de metadatos `VRMETA2`, almacenamiento direccionado por contenido, compilador incremental, ruta de módulo único, canalización por etapas, motor de *lint*, consulta semántica, especificación de destino, configuración del enlazador y sistema de perfiles. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Binario independiente que genera `target/precompiled-stdlib/runtime.vbca` y su compañero de metadatos `VRMETA2`. Invocado por `verum_compiler/build.rs` cuando la suma de comprobación BLAKE3 del archivo en caché está obsoleta. Se mantiene fuera de `verum_cli` para evitar el problema circular de una CLI que necesite un archivo incrustado para poder compilarse. | `main.rs` |
| `verum_lsp`         | Implementación del Language Server Protocol (LSP 3.17): autocompletado, diagnósticos, información al pasar el cursor, acciones de código, tokens semánticos, validación de refinamientos, sugerencias de exhaustividad, sugerencias CBGR, valores en línea, jerarquía de tipos, índice del espacio de trabajo y análisis sintáctico en modo script. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Servidor de Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Anfitrión de Verum Studio, análisis de proyectos, operaciones de agentes revisadas, integración de pruebas en código fuente fuera de proceso e interfaz web del espacio de trabajo. | `src/`, `ui/` |
| `verum_cli`         | Interfaz de línea de comandos (binario `verum`). Alberga todos los subcomandos: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Conjunto de pruebas de integración de extremo a extremo para todo el espacio de trabajo. | `lib.rs` |
| `verum_test_support` | Auxiliares compartidos sobre los que se construyen los conjuntos de pruebas, de modo que las fijaciones y los bancos de temporización se escriben una vez y no por crate. | `lib.rs` |

## Ejecutores de conformidad (`vcs/`) {#conformance-runners-vcs}

Cinco miembros del espacio de trabajo residen fuera de `crates/`. Forman parte de la
compilación del espacio de trabajo de Cargo y no de un repositorio independiente.

| Crate | Propósito | Archivos clave |
|-------|-----------|----------------|
| `vtest`  | El ejecutor del conjunto de conformidad. Lee las directivas `@test:` / `@level:` / `@tier:` al principio de cada especificación `.vr` y ejecuta la fase que cada una indica —análisis sintáctico, comprobación de tipos, verificación, compilación, ejecución o una comparación diferencial entre niveles—. | `vcs/runner/vtest` |
| `vbench` | Ejecutor de pruebas de rendimiento para el nivel `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (binario `vfuzz`) | Banco de *fuzzing* basado en propiedades sobre el corpus de conformidad. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Importa un grafo de teorías de Isabelle, para la ruta de comprobación cruzada con demostradores externos. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Banco diferencial que compara los motores de meta-ejecución en tiempo de compilación sobre la misma entrada. | `vcs/differential/meta_engines` |

## Enlaces externos {#external-bindings}

El subespacio de trabajo `crates/llvm/` contiene los enlaces internos a LLVM/MLIR:
Verum **no** utiliza `inkwell` ni `melior`; la superficie de LLVM/MLIR se mantiene
en el propio árbol para que el compilador pueda fijar exactamente la API de LLVM 23.1.8
de la que depende.

| Crate | Propósito |
|-------|-----------|
| `verum_llvm_sys`      | Enlaces FFI de bajo nivel a LLVM y LLD, compilados desde fuentes locales. |
| `verum_llvm`          | Envoltorio seguro en Rust sobre `verum_llvm_sys` con control granular de optimización. |
| `verum_llvm_derive`   | Macros procedimentales para `verum_llvm`. |
| `verum_mlir_sys`      | Enlaces FFI de bajo nivel a la API C de MLIR. |
| `verum_mlir`          | Enlaces seguros en Rust sobre `verum_mlir_sys`. |
| `verum_mlir_macro`    | Macros procedimentales para `verum_mlir`. |
| `verum_tblgen`        | Enlaces seguros en Rust a TableGen. |

Dos miembros adicionales del espacio de trabajo (`crates/cvc5-sys` y
`crates/z3-src`, elevando el total del espacio de trabajo a 43 miembros junto
con los 41 crates listados en las tablas anteriores) proporcionan enlaces internos
a solucionadores SMT consumidos exclusivamente por `verum_smt`. La capa pública
de verificación sigue siendo independiente del solucionador y no vincula la
semántica del lenguaje a ningún proveedor externo de solucionadores.

## Orden de compilación {#build-order}

`cargo` resuelve automáticamente el DAG de dependencias; el orden
conceptual es:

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
13. verum_stdlib_precompiler  (herramienta en tiempo de compilación, invocada por verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

El subespacio de trabajo LLVM/MLIR bajo `crates/llvm/` se compila en su
propio orden interno (`*_sys` → `*_derive` / `*_macro` → envoltorios seguros)
y es consumido por `verum_codegen` (y `verum_mlir` por `verum_vbc`).

## Véase también {#see-also}

- **[Visión general de la arquitectura](/es/docs/architecture/overview)** — cómo se
  componen los crates en la canalización de cinco capas.
- **[Canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — fases en orden de ejecución.
- **[Núcleo confiable](/es/docs/architecture/trusted-kernel)** —
  qué está y qué no está en la TCB, y cómo `verum_proof` y `verum_kernel`
  mantienen pequeño el núcleo de comprobación mientras exportan el catálogo
  abstracto de 38 reglas de solidez del núcleo para Lean, Coq, Isabelle
  (fragmento estructural) y Agda (inventario) (distinto de `verum export`, que
  rechaza la exportación de teoremas a asistentes de demostración externos con el
  código de salida `106`).
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** —
  el conjunto de análisis dentro de `verum_cbgr`.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** —
  el formato y el intérprete en el corazón de `verum_vbc`.
