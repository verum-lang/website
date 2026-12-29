---
sidebar_position: 1
title: meta
description: "Metaprogramación en tiempo de compilación: contextos de capacidades, flujos de tokens, cuasi-citación, reflexión, atributos, rangos, metaprogramación de tácticas e higiene."
status: partial
status_detail: "La conformidad del intérprete cubre superficies de datos puras en todo core.meta: attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene y oracle cuentan con cobertura partial; mod, reflection y tactic permanecen en regression-only. Los despachadores de contextos proporcionados por el compilador se ejecutan dentro del evaluador meta en tiempo de compilación del compilador y no como bibliotecas de tiempo de ejecución independientes."
locale: "es"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/es/docs/stdlib/meta"
---

# `core.meta` — Metaprogramación en tiempo de compilación {#core-meta-compile-time-metaprogramming}

`core.meta` es la superficie de la biblioteca estándar de Verum para la
metaprogramación en tiempo de compilación. Reside en el **Anillo 4 (`language-services`)**
de la arquitectura de capas de la biblioteca estándar (`core/rings.toml`), se
ejecuta exclusivamente en tiempo de compilación con cero sobrecarga en tiempo de
ejecución y funciona de forma idéntica en todos los perfiles de ejecución, incluidos
`@cfg(runtime = "embedded")` y `@cfg(runtime = "no_runtime")`.

Use `core.meta` cuando necesite generación de código en tiempo de compilación,
macros `@derive`, introspección de tipos o disposición en memoria, incrustación
de recursos en tiempo de compilación, transformaciones de AST, diagnósticos en
tiempo de compilación, metaprogramación multietapa de N niveles o
metaprogramación de tácticas. Recurrir primero a genéricos y protocolos ordinarios
cuando baste el polimorfismo paramétrico; use `core.context` para la inyección de
dependencias en tiempo de ejecución.

## Inicio rápido {#quick-start}

Inspeccione ubicaciones de código fuente puras y flujos de tokens sin requerir expansión de macros en tiempo de compilación:

```verum
mount core.meta.span.{SourceLocation};
mount core.meta.token.{TokenStream};

fn main() {
    let loc = SourceLocation.new("src/main.vr", 12, 5, 180);
    assert_eq(loc.display(), "src/main.vr:12:5");
    let ts = TokenStream.empty();
    assert(ts.is_empty());
    assert_eq(ts.len(), 0);
    print(f"meta ok: loc={loc.display()}, tokens={ts.len()}\n");
}
```

## Arquitectura y jerarquía de contextos {#architecture-and-context-hierarchy}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    META PROGRAMMING ARCHITECTURE                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  CAPABILITY CONTEXTS (compiler-provided, 0 ns runtime overhead)         │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ BuildAssets │ │ TypeInfo │ │ AstAccess │ │ CompileDiag │ │Hygiene │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ MetaRuntime │ │MacroState│ │ StageInfo │ │ CodeSearch  │ │ Schema │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐            │
│  │ ProjectInfo │ │SourceMap │ │ DepGraph  │ │  MetaBench  │            │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘            │
│                                  │                                      │
│                                  ▼                                      │
│  TOKEN & AST PIPELINE                                                   │
│  TokenStream ──► parse_*() ──► AST Nodes ──► to_tokens() ──► Output    │
│  quote { ... } ($ident, ${expr}, $[for ...]) ──► TokenStream            │
└─────────────────────────────────────────────────────────────────────────┘
```

Las capacidades meta están estratificadas desde el cómputo puro hasta las
herramientas completas de compilación:

- **Nivel 0 — Cómputo puro**: aritmética, `Text`, colecciones, flujo de control
  y coincidencia de patrones dentro de `meta fn` no requieren ningún contexto.
- **Nivel 1 — Introspección de tipos**: `TypeInfo` inspecciona campos, variantes,
  genéricos, protocolos, disposición en memoria, semántica de propiedad y métodos.
- **Nivel 2 — Sintaxis e higiene**: `AstAccess`, `Hygiene`, `TokenStream` y
  `quote { ... }` analizan, transforman, formatean y emiten código Verum de forma higiénica.
- **Nivel 3 — Recursos de compilación y diagnósticos**: `BuildAssets` carga archivos
  de proyecto en solo lectura; `CompileDiag` emite errores, advertencias, notas y
  sugerencias de corrección estructuradas.
- **Nivel 4 — Entorno meta, etapas y herramientas**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`
  y `MetaBench` dan soporte a memorización, programación multietapa de N niveles,
  búsqueda en la base de código, validación de esquemas y perfilado en tiempo de compilación.

### Elección de un contexto meta {#choosing-a-meta-context}

| Tarea dentro de una `meta fn` | Contexto (`core.meta.contexts`) | Operaciones típicas |
|---|---|---|
| Inspeccionar campos de registro, variantes de enumerado o disposición en memoria | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Analizar o recorrer sintaxis entrante | `AstAccess` | Analizar flujos de tokens en manejadores opacos de AST |
| Generar identificadores locales sin colisiones | `Hygiene` | `Hygiene.gensym("guard")` |
| Emitir errores, advertencias o sugerencias de corrección en tiempo de compilación | `CompileDiag` | Diagnósticos estructurados anclados a `MetaSpan` |
| Incrustar o validar archivos y esquemas en tiempo de compilación | `BuildAssets`, `Schema`, `ProjectInfo` | Carga de recursos en solo lectura y consultas del manifiesto |
| Persistir estado entre evaluaciones por etapas | `MacroState`, `StageInfo`, `MetaRuntime` | Memorización y control de programación multietapa de N niveles |

### Isomorfismo con los contextos en tiempo de ejecución {#isomorphism-with-runtime-contexts}

Los contextos meta comparten la misma sintaxis `using` y disciplina algebraica que
los contextos en tiempo de ejecución de `core.context`, pero son suministrados
implícitamente por el compilador:

| Aspecto | Contextos en tiempo de ejecución (`core.context`) | Contextos meta (`core.meta.contexts`) |
|---|---|---|
| Declaración | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Proveedor | Explícito `provide C = value` | Suministrado implícitamente por el compilador |
| Sobrecarga | Búsqueda de ranura en tiempo de ejecución (~2–30 ns) | Cero sobrecarga en tiempo de ejecución (tiempo de compilación) |
| Grupos de contextos | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Restricciones negativas | `using [!Database]` | `using [!BuildAssets]` |
| Pureza implícita | Opcional (`pure fn`) | Siempre puro (`meta fn` es implícitamente puro) |

:::note{title="Rutas de importación: reexportaciones del paraguas frente a contextos"}
`core.meta` reexporta en la raíz del paraguas los tipos de datos principales (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, los registros de reflexión,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
los registros de diagnóstico/búsqueda/benchmark y los símbolos de `framework_hygiene`).

Los **14 contextos de capacidades** y los **15 grupos de contextos `using`** **no**
se reexportan en la raíz del paraguas. Impórtelos explícitamente desde
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Los grupos de contextos como `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
se declaran en `core.meta.contexts`; enumere los contextos constituyentes de forma explícita en
las cláusulas `mount` y `using [...]` cuando escriba funciones meta entre módulos.

Los submódulos especializados (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) se importan mediante su ruta cualificada.
:::

## Inicio rápido: escribir una macro `@derive` {#quick-start-writing-a-derive-macro}

```verum
mount core.meta.{TokenStream, TypeKind};
mount core.meta.token.Token;
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};

@derive_macro("Debug")
meta fn derive_debug<T>() -> TokenStream using [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene] {
    let kind = TypeInfo.kind_of<T>();
    if !(kind is TypeKind.Struct) {
        CompileDiag.emit_error(
            f"derive_debug only supports record types, found {kind.name()}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let type_name_text = TypeInfo.simple_name_of<T>();
    let type_ident = Token.ident(type_name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement Debug for $type_ident {
            fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(${type_name_text})?;
                f.write_str(" { ")?;
                $[for field in fields {
                    let fname = Token.ident(field.name.clone());
                    f.write_str(${field.name})?;
                    f.write_str(": ")?;
                    f.write_str(f"{self.$fname:?}")?;
                    f.write_str(", ")?;
                }]
                f.write_str("}")
            }
        }
    }
}
```

## Mapa de módulos {#module-map}

| Módulo | Función | Elementos clave |
|---|---|---|
| `core.meta` | Reexportaciones del paraguas, salidas, errores y límites predeterminados | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Contextos de capacidades proporcionados por el compilador, grupos de contextos y manejadores de AST | 14 contextos, 15 grupos `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Flujos de tokens, árboles de tokens equilibrados y primitivas léxicas | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Internos de cuasi-citación y constructores programáticos de sintaxis | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Introspección de tipos y disposición en tiempo de compilación sin sobrecarga | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Metadatos de atributos y analizadores de `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Rangos de código fuente, sitios de higiene y diagnósticos multirrango | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Atributos informativos de clasificación fundacional | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Reglas de higiene en tiempo de compilación (R1–R3) para `@framework` y `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Álgebra abstracta de metaprogramación de tácticas | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Superficie experimental de oráculo de sugerencias de prueba | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Contextos de capacidades (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Los 14 contextos llevan la anotación `@compiler_provided`. Solicite únicamente el
contexto o grupo de contextos más estricto que requiera una función meta para que
quienes la invocan y las herramientas puedan auditar su huella en tiempo de compilación.

### Contextos principales y de generación de código {#core-and-code-generation-contexts}

| Contexto | Propósito | Operaciones clave |
|---|---|---|
| `BuildAssets` | Carga en solo lectura y con caché de recursos del proyecto (sin recorrido de rutas `..`, sin escrituras, sin red) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Reflexión en tiempo de compilación de tipos, protocolos, disposición, propiedad y métodos | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Análisis sintáctico, análisis con recuperación, visitantes de AST, formateo elegante y acceso a entradas de macros | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Emisión de errores, advertencias, notas, mensajes de ayuda y diagnósticos estructurados del compilador | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Fachada unificada de higiene sobre sitios de rango, símbolos únicos e identificadores de invocación | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Contextos de entorno, caché y etapas {#runtime-caching-and-staging-contexts}

| Contexto | Propósito | Operaciones clave |
|---|---|---|
| `MetaRuntime` | Identidad del cog/módulo, perfil de ejecución, límites de recursos, configuración `Verum.toml` y entorno de compilación | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Caché por compilación, memorización, contadores de invocación y registro incremental de dependencias | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Consultas de metaprogramación multietapa de N niveles, validación de coherencia, límites de etapa y rastreo de generación | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Contextos de análisis, herramientas y validación {#analysis-tooling-and-validation-contexts}

| Contexto | Propósito | Operaciones clave |
|---|---|---|
| `CodeSearch` | Búsqueda en toda la base de código de funciones, tipos, usos, patrones AST y grafos de módulos | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Metadatos del paquete, dependencias, características estilo Cargo, triple/arquitectura/endianness de destino y rutas de compilación | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Seguimiento de ámbitos generados y mapeo de rangos generados de vuelta a rangos fuente | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Validación estructural de salidas `TokenStream` generadas frente a esquemas declarativos | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Consultas de dependencias de módulos, detección de ciclos, orden topológico/de compilación y SCCs | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Cronometraje en tiempo de compilación, seguimiento de uso de memoria y contadores (informados mediante `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Regla de coherencia de etapas {#stage-coherence-rule}

En la metaprogramación multietapa de N niveles, la Etapa `0` es código en tiempo
de ejecución, la Etapa `1` es una `meta fn` estándar y la Etapa `N` se declara como
`meta(N) fn`. Cada bloque `quote { ... }` reduce la etapa en **exactamente uno**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

El compilador rechaza niveles de etapa inválidos (`E1001`), llamar a una función de
etapa superior desde una etapa inferior (`E1002`), discrepancias de etapa en
citación (`E1003`), devolver valores en tiempo de ejecución a través de fronteras de
etapa (`E1004`) y dependencias circulares entre etapas (`E1005`).

### Tipos auxiliares de AST y utilidades {#supporting-ast-and-utility-types}

`core.meta.contexts` también define manejadores de AST opacos del compilador (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), portadores de análisis con
recuperación (`ParseResult<T>`, `MetaParseError` — reexportado como `ParseError` en la raíz),
opciones de formateo (`FormatOptions` con `default()` / `compact()` y
`BraceStyle.{SameLine, NextLine, Adaptive}`), diagnósticos estructurados
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`) y registros de búsqueda,
esquemas, etapas y benchmarks (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Grupos de contextos (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Los 15 grupos `using` están definidos en `core.meta.contexts`:

| Grupo | Contextos incluidos | Uso habitual |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Macros higiénicas cotidianas y generación de código |
| `MetaFull` | Los 14 contextos meta | Programas meta integrales (úselos con moderación) |
| `MetaTypes` | `TypeInfo` | Introspección pura de tipos con autoridad mínima |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Transformaciones sintácticas puras sin E/S ni caché |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Lógica rica en tiempo de compilación garantizada sin E/S de archivos (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros `@derive` con memorización e higiene |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros de atributo que también leen archivos del proyecto |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Generadores de código multietapa `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generación de registros y análisis basado en patrones sobre la base de código |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generación de código condicional por destino o característica |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generadores de código que emiten mapas precisos de rango generador-a-fuente |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generadores de código que validan los tokens emitidos frente a esquemas |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Comprobaciones de arquitectura y detección de ciclos en compilación |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Macros instrumentadas perfiladas con `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Suite completa de análisis, validación y perfilado |

---

## Flujos de tokens (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` representa código fuente equilibrado como una secuencia de nodos
`TokenTree` más un `MetaSpan` que los cubre. Implementa `Clone`, `Add` (concatenación
de flujos mediante `+`), `Debug` y `Display`.

### Tipos principales {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // agrupación sin caracteres visibles

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // seguido inmediatamente por otro token de puntuación (p. ej. `->`, `&&`)
    | Alone;        // separado del siguiente token

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API de `TokenStream`, `Token` y `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Tipo | Constructores y métodos |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrínseco), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Inspección de `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Ediciones de `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (admite las palabras clave reservadas principales `let`, `fn`, `is` y palabras clave contextuales como `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implementa `Display`, `Debug`, `PartialEq`, `Eq` por mensaje) |

### Ejemplo: envolver e inspeccionar tokens {#example-wrapping-and-inspecting-tokens}

```verum
mount core.meta.token.{TokenStream, Delimiter, Literal, Spacing};

meta fn make_pair_tokens(lhs: Int, rhs: Int) -> TokenStream {
    let body = TokenStream.literal(Literal.int(lhs))
        .append(TokenStream.punct(',', Spacing.Alone))
        .append(TokenStream.literal(Literal.int(rhs)));
    body.wrap(Delimiter.Parenthesis)
}
```

---

## Cuasi-citación y constructores de sintaxis (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Sintaxis de interpolación `quote { ... }` {#quote-interpolation-syntax}

El analizador sintáctico convierte `quote { ... }` directamente en `ExprKind::Quote` y el evaluador meta expande los empalmes (*splices*) durante la evaluación en tiempo de compilación hacia un `TokenStream`. Tenga en cuenta que empalmar un valor `Text` emite un token de literal de cadena; envuelva los nombres de identificadores con `Token.ident(...)` al empalmar en posiciones de tipo o de nombre de campo.

| Sintaxis | Significado | Ejemplo |
|---|---|---|
| `$ident` | Interpola una variable en ámbito | `let $name = 0;` |
| `${expr}` | Evalúa una expresión meta e inserta sus tokens | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Repite los tokens citados sobre un iterador | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Empalme multietapa dirigido a niveles de citación envolventes (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protocolo `ToTokens` {#totokens-protocol}

Definido en `core.meta.contexts`, `ToTokens` marca tipos que se convierten en un
`TokenStream` en tiempo de compilación:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Existen implementaciones integradas para `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` y `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` y auxiliares {#quotebuilder-groupbuilder-and-helpers}

Cuando la estructura sintáctica se determina dinámicamente, `core.meta.quote` proporciona
una API fluida de construcción y funciones auxiliares libres:

| Elemento | Operaciones |
|---|---|
| Constructores de `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Tokens y literales de `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Grupos de `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (devuelven `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Empalme y plantillas de `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (usa `AstAccess`), `join<T: ToTokens>(items, sep)` (usa `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Funciones libres | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Ejemplo: construir dinámicamente una definición de registro {#example-building-a-record-definition-dynamically}

```verum
mount core.meta.token.TokenStream;
mount core.meta.quote.QuoteBuilder;

meta fn build_record(name: Text, fields: List<(Text, Text)>) -> TokenStream {
    let mut body = QuoteBuilder.new()
        .keyword("type")
        .ident(name)
        .keyword("is")
        .brace_open();

    for (field_name, field_type) in fields {
        body = body.ident(field_name).punct(':').ident(field_type).punct(',');
    }

    body.close().punct(';').build()
}
```

---

## Reflexión en tiempo de compilación (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` define los registros de metadatos devueltos por `TypeInfo`. Toda
la reflexión se resuelve en tiempo de compilación sin coste en tiempo de ejecución.

### `TypeKind` {#typekind}

`TypeKind` tiene 17 variantes: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` y `Unknown`. Auxiliares:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` y `name() -> Text`.

### Registros de metadatos de reflexión {#reflection-metadata-records}

| Tipo | Campos y métodos clave |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; métodos `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; métodos `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; métodos `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; métodos `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; métodos `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; métodos `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; métodos `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; métodos `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; métodos `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; métodos `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; métodos `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; métodos `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Ejemplo: auditar el relleno y la propiedad en tiempo de compilación {#example-auditing-padding-and-ownership-at-compile-time}

```verum
mount core.meta.contexts.{TypeInfo, CompileDiag, Hygiene};

meta fn assert_packed_and_thread_safe<T>() using [TypeInfo, CompileDiag, Hygiene] {
    let ownership = TypeInfo.ownership_of<T>();
    if !ownership.is_thread_safe() {
        CompileDiag.emit_error(
            f"Type '{TypeInfo.name_of<T>()}' must be Send + Sync",
            Hygiene.call_site(),
        );
    }

    for layout in TypeInfo.memory_layout_of<T>() {
        if layout.has_padding() {
            CompileDiag.emit_warning(
                f"Field '{layout.name}' has {layout.padding_before} byte(s) of leading padding at offset {layout.offset}",
                Hygiene.call_site(),
            );
        }
    }
}
```

---

## Atributos y predicados `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` representa cualquier anotación `@name`, `@name = value` o `@name(args...)`
adjunta a un elemento, campo, variante, parámetro o módulo.

| Tipo | Variantes / métodos clave |
|---|---|
| `Attribute` | Constructores `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; descriptores `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; comprobaciones `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; constructores `ident`, `string`, `int`, `bool`; comprobaciones `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; métodos `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrínseco) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Leer un predicado de configuración {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` acepta un atributo `cfg`
con un argumento. Un identificador posicional representa una bandera. Una cadena
con nombre representa una clave y su valor. Para `@cfg(target_os = "linux")`, llamar a
`as_key_value()` sobre el predicado analizado devuelve `Maybe.Some` con el par
`("target_os", "linux")`. Los campos permanecen privados. Las banderas y los
predicados compuestos devuelven `Maybe.None` desde este accesor.

Al construir metadatos programáticamente, use `AttributeArg.named` con un
`MetaAttributeValue.string` para una condición con nombre. Un identificador con nombre
no puede sustituir a una cadena. Un hijo malformado invalida toda la
expresión `all`, `any` o `not`. El lector de metadatos acepta como máximo
**128 nodos de predicado** a lo largo de cualquier camino, contando la raíz.

```verum
mount core.meta.attribute.{Attribute, AttributeArg, MetaAttributeValue, CfgPredicate};

fn read_os_predicate() {
    let arg = AttributeArg.named("target_os", MetaAttributeValue.string("linux"));
    let attr = Attribute.with_args("cfg", [arg]);

    if let Maybe.Some(pred) = CfgPredicate.from_attribute(&attr) {
        assert_eq(pred.as_key_value(), Maybe.Some(("target_os", "linux")));
    }
}
```

---

## Rangos de código fuente y ubicaciones (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Los rangos de código fuente se denominan `MetaSpan` en todo `core.meta` (distintos de
los tramos de rastreo en `core.tracing`). Cada `MetaSpan` transporta un identificador
de fuente opaco, un identificador de contexto de higiene y `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Tipo | Constructores y métodos |
|---|---|
| `MetaSpan` | Sitios de higiene (intrínsecos del compilador): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inspección: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; transformaciones: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predicados: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protocolos: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implementa `IntoIterator` produciendo `(MetaSpan, Maybe<Text>)` con el rango primario primero) |

- Use `call_site()` para diagnósticos orientados al usuario y código generado que deba
  resolverse en el ámbito del invocador.
- Use `def_site()` para enlaces auxiliares internos que no deban colisionar con los
  identificadores del invocador.
- Use `mixed_site()` cuando un enlace deba resolver nombres internos de la macro desde
  `def_site()` mientras informa diagnósticos en `call_site()`.

---

## Salidas, errores y límites de recursos (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protocolo `MetaOutput` {#metaoutput-protocol}

Los tipos que implementan `MetaOutput` pueden devolverse desde puntos de entrada `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Las salidas integradas del compilador son `TokenStream` (emite código), `()` (funciones meta de
diagnóstico o solo con efectos) y `Result<T, E>` donde `T: MetaOutput`.

### `MetaError` y `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` transporta fallos estructurados en
tiempo de compilación en las 13 variantes de `MetaError`. Llamar a
`err.message() -> Text` formatea una cadena de diagnóstico legible por humanos.

| Variante | Campos | Significado |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | La ruta `BuildAssets` solicitada no existe |
| `AssetReadError` | `{ path: Text, reason: Text }` | El recurso no pudo leerse o decodificarse como UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Error sintáctico durante la manipulación de AST |
| `ParseFailed` | `(List<ParseError>)` | El analizador con recuperación recopiló uno o más errores de análisis |
| `TypeError` | `{ expected: Text, found: Text }` | Discrepancia de tipos en reflexión o evaluación meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | La pila de llamadas meta superó el límite de recursión configurado |
| `IterationLimit` | `{ count: Int, limit: Int }` | El bucle meta superó el presupuesto de iteraciones configurado |
| `MemoryLimit` | `{ used: Int, limit: Int }` | El evaluador meta superó su presupuesto de memoria |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | La ejecución meta superó su límite de tiempo real |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | La operación no está soportada en el contexto activo |
| `CacheError` | `{ key: Text, reason: Text }` | Fallo de serialización o búsqueda en caché de `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Falló la búsqueda reflexiva de método |
| `Other` | `{ message: Text }` | Error meta sin clasificar |

### Límites de recursos predeterminados y constantes de versión {#default-resource-limits-and-version-constants}

| Constante | Tipo | Valor predeterminado |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 segundos) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Submódulos meta especializados {#specialized-meta-submodules}

### Atributos fundacionales informativos (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Este módulo analiza cinco atributos informativos mediante funciones ordinarias de Verum
sin ampliar la gramática central. Cada función `parse_*` valida un
`&Attribute` y devuelve `Maybe<T>` en caso de coincidencia o `Maybe.None` ante una
entrada malformada.

:::note{title="Clasificadores informativos frente a propiedades computacionales"}
Verum rastrea los efectos secundarios en tiempo de compilación mediante **propiedades computacionales**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum no tiene efectos algebraicos.
El atributo `@effect(<kind>)` analizado por `core.meta.diakrisis_attrs` es un
clasificador fundacional informativo (metadatos de categoría de Kleisli) que no
altera el despacho del compilador.
:::

| Sintaxis de atributo | Analizador y tipo de retorno | Argumentos aceptados |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Un identificador posicional analizado sin distinguir mayúsculas/minúsculas por `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Un argumento posicional que produce `InfinityLevel`: entero no negativo `Finite(n)`, `omega` (`Omega`), u `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Argumentos con nombre independientes del orden: `epsilon` (cadena) y `depth` (`Int` no negativo) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Cero argumentos |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Cero argumentos (por defecto `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), un `Int` posicional no negativo o con nombre `bound = <int>` |

### Higiene de marcos y promulgación (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Aplica reglas estructurales de higiene sobre declaraciones `@framework(...)` y
`@enact(epsilon = "...")`. Reexportado en `core.meta.*`.

| Regla | Función | Severidad | Política |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Rechaza nombres públicos de axiomas que comiencen por prefijos de marca de corpus (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, sin distinguir mayúsculas); las citas de corpus pertenecen a `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Acepta nombres primitivos (`ε_*`, `epsilon_*`) o cadenas ordinales sobre dígitos, `+`, `ω`, `Ω`, `·`, `²` sin operadores al inicio/final/adyacentes y únicamente `Ω` aislado |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Permite como máximo un candidato a metaclasificador en un `MetaClassifierTally` (`meta_classifier_tally_new()`); dos o más emiten un error |

Punto de entrada por lotes: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Tipos auxiliares:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Metaprogramación de tácticas (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

A diferencia de `core.meta.quote` (que opera sobre flujos de tokens del AST del compilador),
`core.meta.tactic` define un álgebra abstracta de términos de metaprogramación `MetaTerm`
para modelar y normalizar combinadores de tácticas como datos de Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Categoría | Funciones |
|---|---|
| Constructores inteligentes | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predicados | `is_meta_value(t)` (`true` para `Quote` y `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalización | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` en la cabeza), `meta_normalise(t)` (cancelación β idempotente ascendente y eliminación de `Seq` cuando `first` se reduce a un valor) |

El despacho externo del elaborador `Custom` y el almacenamiento en caché de objetivos `Reflect`
los realiza el núcleo del analizador y permanecen sin evaluar en este módulo puro de superficie.

### Oráculo experimental de pruebas (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Experimental — generador de candidatos no confiable"}
`core.meta.oracle` es experimental y está protegido por bandera de característica. El oráculo externo
**nunca es de confianza**: todo término de prueba candidato que sugiera debe pasar por el
comprobador de tipos de Verum y por la canalización de verificación SMT antes de ser aceptado.
:::

| Elemento | Descripción |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Preajustes y constantes | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 candidatos, 5 s), `aggressive_oracle_config()` (0.4, 16 candidatos, 30 s) |
| Tipos de respuesta | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Auxiliares de filtrado | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Estado de conformidad {#conformance-status}

| Submódulo | Estado | Suite de conformidad y alcance |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — variantes de `MetaError`, constantes de límites predeterminados, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, constructores prácticos |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — tipos de datos y enumeraciones de diagnóstico/búsqueda (los despachadores de contexto son proporcionados por el compilador) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — enumeraciones de datos de reflexión, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — los cinco analizadores de atributos informativos y rutas de rechazo |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — reglas R1–R3 y ejecutor por lotes |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — constructores `MetaTerm`, cancelación β y normalización |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` y filtros de confianza |

## Véase también {#see-also}

- **[Lenguaje → visión general de metaprogramación](/es/docs/language/meta/overview)** — guía de usuario de `meta fn` y evaluación en tiempo de compilación.
- **[Lenguaje → quote e higiene](/es/docs/language/meta/quote-and-hygiene)** — semántica de higiene y patrones de citación.
- **[Lenguaje → programación multietapa](/es/docs/language/meta/staging)** — metaprogramación multietapa de N niveles y coherencia de etapas.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — atributos `@` integrados y evaluación de `@cfg`.
- **[Referencia → metafunciones](/es/docs/reference/meta-functions)** — registro canónico de metafunciones `@name(...)` en posición de expresión.
- **[Referencia → tácticas](/es/docs/reference/tactics)** — tácticas registradas a las que apunta `MetaTerm.Custom`.
- **[Stdlib → proof](/es/docs/stdlib/proof)** — paquetes portadores de pruebas, reflexión de refinamientos y combinadores de tácticas.
- **[Stdlib → context](/es/docs/stdlib/context)** — contextos de inyección de dependencias en tiempo de ejecución.
