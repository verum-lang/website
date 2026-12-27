---
sidebar_position: 1
title: meta
description: Metaprogramação em tempo de compilação — contextos de capacidade, fluxos de tokens, quasiquotação, reflexão, atributos, spans, metaprogramação de táticas e higiene.
status: partial
status_detail: "A conformidade no interpretador cobre as superfícies de dados puras em core.meta (partial em attribute, quote, span, token e contexts; regression-only em mod, reflection, tactic, oracle, diakrisis_attrs e framework_hygiene). Os despachantes de contexto fornecidos pelo compilador executam dentro do avaliador meta em tempo de compilação do compilador, e não em bibliotecas autônomas de runtime."
locale: "pt-br"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/pt-br/docs/stdlib/meta"
---

# `core.meta` — Metaprogramação em tempo de compilação {#core-meta-compile-time-metaprogramming}

`core.meta` é a superfície da biblioteca padrão do Verum para metaprogramação
em tempo de compilação. Ele reside no **Ring 4 (`language-services`)** da arquitetura
em camadas da biblioteca padrão (`core/rings.toml`), executa exclusivamente em
tempo de compilação com pegada zero em runtime e funciona de forma idêntica em todos os
perfis de runtime — incluindo `@cfg(runtime = "embedded")` e
`@cfg(runtime = "no_runtime")`.

Use `core.meta` quando precisar de geração de código em tempo de compilação, macros `@derive`,
introspecção de tipos ou layout, incorporação de ativos em tempo de compilação, transformações de AST,
diagnósticos em tempo de compilação, metaprogramação em estágios de N níveis ou metaprogramação
de táticas. Recorra primeiro a genéricos e protocolos comuns quando o polimorfismo
paramétrico bastar; use `core.context` para injeção de dependência em tempo de execução.

## Início rápido {#quick-start}

Inspecione localizações de código-fonte puras e fluxos de tokens sem exigir expansão de macros em tempo de compilação:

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

## Arquitetura e hierarquia de contextos {#architecture-and-context-hierarchy}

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

As capacidades meta são estratificadas desde computação pura até ferramental completo
em tempo de compilação:

- **Nível 0 — Computação pura**: aritmética, `Text`, coleções, fluxo de controle
  e correspondência de padrões dentro de `meta fn` não exigem nenhum contexto.
- **Nível 1 — Introspecção de tipos**: `TypeInfo` inspeciona campos, variantes,
  genéricos, protocolos, layout de memória, semântica de posse e métodos.
- **Nível 2 — Sintaxe e higiene**: `AstAccess`, `Hygiene`, `TokenStream` e
  `quote { ... }` analisam, transformam, formatam e emitem código Verum de forma higiênica.
- **Nível 3 — Recursos de compilação e diagnósticos**: `BuildAssets` carrega arquivos
  do projeto somente leitura; `CompileDiag` emite erros, avisos, notas e sugestões
  estruturadas de correção.
- **Nível 4 — Meta runtime, staging e ferramental**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`
  e `MetaBench` dão suporte a memoização, staging em N níveis, busca na base de código,
  validação de esquemas e perfilamento em tempo de compilação.

### Escolhendo um contexto meta {#choosing-a-meta-context}

| Tarefa dentro de uma `meta fn` | Contexto (`core.meta.contexts`) | Operações típicas |
|---|---|---|
| Inspecionar campos de struct, variantes de enum ou layout | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Analisar ou percorrer sintaxe de entrada | `AstAccess` | Analisar fluxos de tokens em handles opacos de AST |
| Gerar identificadores locais sem colisão | `Hygiene` | `Hygiene.gensym("guard")` |
| Emitir erros, avisos ou dicas de correção em tempo de compilação | `CompileDiag` | Diagnósticos estruturados ancorados em `MetaSpan` |
| Incorporar ou validar arquivos e esquemas em tempo de compilação | `BuildAssets`, `Schema`, `ProjectInfo` | Carregamento de ativos somente leitura e consultas ao manifesto |
| Persistir estado entre avaliações em estágios | `MacroState`, `StageInfo`, `MetaRuntime` | Memoização e controle de staging em N níveis |

### Isomorfismo com contextos de runtime {#isomorphism-with-runtime-contexts}

Contextos meta compartilham a mesma sintaxe `using` e disciplina algébrica dos
contextos de runtime em `core.context`, mas são fornecidos implicitamente pelo compilador:

| Aspecto | Contextos de runtime (`core.context`) | Contextos meta (`core.meta.contexts`) |
|---|---|---|
| Declaração | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Provedor | `provide C = value` explícito | Fornecido implicitamente pelo compilador |
| Sobrecarga | Busca de slot em runtime (~2–30 ns) | Sobrecarga zero em runtime (tempo de compilação) |
| Grupos de contextos | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Limites negativos | `using [!Database]` | `using [!BuildAssets]` |
| Pureza implícita | Opcional (`pure fn`) | Sempre puro (`meta fn` é implicitamente pura) |

:::note{title="Caminhos de importação: reexportações da raiz vs. contextos"}
`core.meta` reexporta os tipos de dados centrais (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, registros de reflexão,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
registros de diagnóstico/busca/benchmark e símbolos de `framework_hygiene`) na
raiz do módulo agregador.

Os **14 contextos de capacidade** e os **15 grupos de contextos `using`** **não** são
reexportados na raiz agregadora. Importe-os explicitamente a partir de
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Grupos de contextos como `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
são declarados em `core.meta.contexts`; liste os contextos constituintes explicitamente nas
cláusulas `mount` e `using [...]` ao escrever meta-funções entre módulos.

Submódulos especializados (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) são importados por caminho qualificado.
:::

## Início rápido: escrevendo uma macro `@derive` {#quick-start-writing-a-derive-macro}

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

| Módulo | Papel | Itens principais |
|---|---|---|
| `core.meta` | Reexportações agregadas, saídas, erros e limites padrão | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Contextos de capacidade fornecidos pelo compilador, grupos de contextos e handles de AST | 14 contextos, 15 grupos `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Fluxos de tokens, árvores de tokens balanceadas e primitivas léxicas | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Internos de quasiquotação e construtores programáticos de sintaxe | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Introspecção de tipo e layout em tempo de compilação com custo zero | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Metadados de atributos e analisadores de `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Spans de código-fonte, locais de higiene e diagnósticos multi-span | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Atributos consultivos de classificação fundacional | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Regras de higiene em tempo de compilação (R1–R3) para `@framework` e `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Álgebra abstrata de metaprogramação de táticas | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Superfície experimental de oráculo de sugestão de provas | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Contextos de capacidade (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Todos os 14 contextos são anotados com `@compiler_provided`. Solicite apenas o
contexto ou grupo de contextos mais restrito exigido por uma metafunção para que
chamadores e ferramentas possam auditar sua pegada em tempo de compilação.

### Contextos centrais e de geração de código {#core-and-code-generation-contexts}

| Contexto | Finalidade | Operações principais |
|---|---|---|
| `BuildAssets` | Carregamento em cache e somente leitura de ativos do projeto (sem travessia `..`, sem escritas, sem rede) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Reflexão em tempo de compilação de tipos, protocolos, layout, posse e métodos | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Análise sintática, análise com recuperação, visitantes de AST, formatação legível e acesso à entrada da macro | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Emissão de erros, avisos, notas, mensagens de ajuda e diagnósticos estruturados do compilador | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Fachada unificada de higiene sobre locais de span, símbolos únicos e IDs de invocação | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Contextos de runtime, cache e staging {#runtime-caching-and-staging-contexts}

| Contexto | Finalidade | Operações principais |
|---|---|---|
| `MetaRuntime` | Identidade de crate/módulo, perfil de runtime, limites de recursos, configuração de `Verum.toml` e ambiente de compilação | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Cache por compilação, memoização, contadores de invocação e registro de dependências incrementais | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Consultas de metaprogramação em estágios de N níveis, validação de coerência, limites de estágio e rastreamento de geração | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Contextos de análise, ferramental e validação {#analysis-tooling-and-validation-contexts}

| Contexto | Finalidade | Operações principais |
|---|---|---|
| `CodeSearch` | Busca em toda a base de código por funções, tipos, usos, padrões de AST e grafos de módulos | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Metadados do pacote, dependências, recursos no estilo Cargo, triple/arquitetura/endianness do alvo e caminhos de compilação | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Rastreamento de escopos gerados e mapeamento de spans gerados de volta aos spans de origem | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Validação estrutural de saídas `TokenStream` geradas contra esquemas declarativos | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Consultas de dependência entre módulos, detecção de ciclos, ordem topológica/de compilação e SCCs | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Medição de tempo em compilação, rastreamento de uso de memória e contadores (relatados via `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Regra de coerência de estágios {#stage-coherence-rule}

Na metaprogramação em estágios de N níveis, o Estágio `0` é código em tempo de execução,
o Estágio `1` é uma `meta fn` padrão e o Estágio `N` é declarado como `meta(N) fn`. Todo
bloco `quote { ... }` rebaixa o estágio em **exatamente um**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

O compilador rejeita níveis de estágio inválidos (`E1001`), chamadas a uma função de
estágio superior a partir de um estágio inferior (`E1002`), incompatibilidades de estágio
em `quote` (`E1003`), retorno de valores de runtime através de fronteiras de estágio (`E1004`)
e dependências circulares de estágio (`E1005`).

### Tipos auxiliares de AST e utilitários {#supporting-ast-and-utility-types}

`core.meta.contexts` também define handles de AST opacos ao compilador (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), portadores de análise com recuperação
(`ParseResult<T>`, `MetaParseError` — reexportado como `ParseError` na raiz),
opções de formatação (`FormatOptions` com `default()` / `compact()` e
`BraceStyle.{SameLine, NextLine, Adaptive}`), diagnósticos estruturados
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`) e registros de busca,
esquema, staging e benchmark (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Grupos de contextos (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Todos os 15 grupos `using` são definidos em `core.meta.contexts`:

| Grupo | Contextos incluídos | Uso típico |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Macros higiênicas cotidianas e geração de código |
| `MetaFull` | Todos os 14 contextos meta | Metaprogramas abrangentes (use com moderação) |
| `MetaTypes` | `TypeInfo` | Introspecção pura de tipos com autoridade mínima |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Transformações puras de sintaxe sem E/S ou cache |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Lógica rica em tempo de compilação garantidamente livre de E/S de arquivos (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros `@derive` com memoização e higiene |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros de atributo que também leem arquivos do projeto |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Geradores de código multiestágio `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Geração de registros e análise baseada em padrões na base de código |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Geração de código condicional ao alvo ou a recursos |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Geradores de código que emitem mapas precisos de spans do gerador para a origem |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Geradores de código que validam tokens emitidos contra esquemas |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Verificações de arquitetura e detecção de ciclos na compilação |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Macros instrumentadas perfiladas com `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Suíte completa de análise, validação e perfilamento |

---

## Fluxos de tokens (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` representa código-fonte balanceado como uma sequência de nós `TokenTree`
acompanhada de um `MetaSpan` de cobertura. Implementa `Clone`, `Add` (concatenação
de fluxos via `+`), `Debug` e `Display`.

### Tipos centrais {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // agrupamento sem caracteres visíveis

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // seguido imediatamente por outro token de pontuação (ex.: `->`, `&&`)
    | Alone;        // separado do próximo token

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API de `TokenStream`, `Token` e `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Tipo | Construtores e métodos |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrínseca), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Inspeção de `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Edições em `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (suporta palavras-chave reservadas centrais `let`, `fn`, `is` e palavras-chave contextuais como `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implementa `Display`, `Debug`, `PartialEq`, `Eq` por mensagem) |

### Exemplo: encapsular e inspecionar tokens {#example-wrapping-and-inspecting-tokens}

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

## Quasiquotação e construtores de sintaxe (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Sintaxe de interpolação de `quote { ... }` {#quote-interpolation-syntax}

O analisador faz o parse de `quote { ... }` diretamente para `ExprKind::Quote` e o meta-avaliador expande as inserções durante a avaliação em tempo de compilação para um `TokenStream`. Observe que inserir um valor `Text` emite um token literal de string; envolva nomes de identificadores com `Token.ident(...)` ao inserir em posições de tipo ou nome de campo.

| Sintaxe | Significado | Exemplo |
|---|---|---|
| `$ident` | Interpola uma variável no escopo | `let $name = 0;` |
| `${expr}` | Avalia uma metaexpressão e insere seus tokens | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Repete tokens cotados sobre um iterador | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Inserção multiestágio direcionada a níveis de quote envolventes (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protocolo `ToTokens` {#totokens-protocol}

Definido em `core.meta.contexts`, `ToTokens` marca tipos que se convertem em um
`TokenStream` em tempo de compilação:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Existem implementações integradas para `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` e `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` e auxiliares {#quotebuilder-groupbuilder-and-helpers}

Quando a estrutura sintática é determinada dinamicamente, `core.meta.quote` oferece uma
API de construtor fluente e funções auxiliares livres:

| Item | Operações |
|---|---|
| Construtores de `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Tokens e literais de `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Grupos de `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (retornam `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Emenda e modelos de `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (usa `AstAccess`), `join<T: ToTokens>(items, sep)` (usa `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Funções livres | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Exemplo: construir uma definição de registro dinamicamente {#example-building-a-record-definition-dynamically}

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

## Reflexão em tempo de compilação (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` define os registros de metadados retornados por `TypeInfo`. Toda
reflexão é resolvida em tempo de compilação com custo zero em tempo de execução.

### `TypeKind` {#typekind}

`TypeKind` possui 17 variantes: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` e `Unknown`. Auxiliares:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` e `name() -> Text`.

### Registros de metadados de reflexão {#reflection-metadata-records}

| Tipo | Campos e métodos principais |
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

### Exemplo: auditar preenchimento e posse em tempo de compilação {#example-auditing-padding-and-ownership-at-compile-time}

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

## Atributos e predicados `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` representa qualquer anotação `@name`, `@name = value` ou `@name(args...)`
anexada a um item, campo, variante, parâmetro ou módulo.

| Tipo | Variantes / métodos principais |
|---|---|
| `Attribute` | Construtores `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; acessores `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; verificações `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; construtores `ident`, `string`, `int`, `bool`; verificações `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; métodos `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrínseca) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Ler um predicado de configuração {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` aceita um atributo `cfg`
com um argumento. Um identificador posicional representa uma flag. Uma string nomeada
representa uma chave e seu valor. Para `@cfg(target_os = "linux")`, chamar
`as_key_value()` no predicado analisado retorna `Maybe.Some` contendo
o par `("target_os", "linux")`. Os campos permanecem privados. Flags e
predicados compostos retornam `Maybe.None` a partir desse acessor.

Ao construir metadados programaticamente, use `AttributeArg.named` com um
`MetaAttributeValue.string` para uma condição nomeada. Um identificador nomeado
não pode substituir uma string. Um filho malformado invalida toda a expressão
`all`, `any` ou `not`. O leitor de metadados aceita no máximo
**128 nós de predicado** ao longo de qualquer caminho, contando a raiz.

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

## Spans e localizações de código-fonte (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Spans de código-fonte são chamados de `MetaSpan` em todo o `core.meta` (distintos dos
spans de rastreamento em `core.tracing`). Cada `MetaSpan` carrega um ID de origem opaco, um
ID de contexto de higiene e `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Tipo | Construtores e métodos |
|---|---|
| `MetaSpan` | Locais de higiene (intrínsecas do compilador): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inspeção: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; transformações: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predicados: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protocolos: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implementa `IntoIterator` produzindo `(MetaSpan, Maybe<Text>)` com o span primário primeiro) |

- Use `call_site()` para diagnósticos voltados ao usuário e código gerado que deva
  ser resolvido no escopo do chamador.
- Use `def_site()` para vinculações auxiliares internas que não devam colidir com
  identificadores do chamador.
- Use `mixed_site()` quando uma vinculação deva resolver nomes internos da macro a partir de
  `def_site()` enquanto relata diagnósticos em `call_site()`.

---

## Saídas, erros e limites de recursos (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protocolo `MetaOutput` {#metaoutput-protocol}

Tipos que implementam `MetaOutput` podem ser retornados de pontos de entrada `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Saídas integradas do compilador são `TokenStream` (emite código), `()` (metafunções
de diagnóstico ou apenas de efeito colateral) e `Result<T, E>` onde `T: MetaOutput`.

### `MetaError` e `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` carrega falhas estruturadas em
tempo de compilação em todas as 13 variantes de `MetaError`. Chamar
`err.message() -> Text` formata uma string de diagnóstico legível por humanos.

| Variante | Campos | Significado |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | O caminho solicitado em `BuildAssets` não existe |
| `AssetReadError` | `{ path: Text, reason: Text }` | O ativo não pôde ser lido ou decodificado como UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Erro de sintaxe durante a manipulação de AST |
| `ParseFailed` | `(List<ParseError>)` | O analisador com recuperação coletou um ou mais erros de análise |
| `TypeError` | `{ expected: Text, found: Text }` | Incompatibilidade de tipo na reflexão ou avaliação meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | A pilha de chamadas meta excedeu o limite de recursão configurado |
| `IterationLimit` | `{ count: Int, limit: Int }` | O laço meta excedeu o orçamento de iterações configurado |
| `MemoryLimit` | `{ used: Int, limit: Int }` | O avaliador meta excedeu seu orçamento de memória |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | A execução meta excedeu o tempo limite de relógio |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | A operação não é suportada no contexto ativo |
| `CacheError` | `{ key: Text, reason: Text }` | Falha de serialização ou busca no cache de `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | A busca reflexiva de método falhou |
| `Other` | `{ message: Text }` | Erro meta não classificado |

### Limites padrão de recursos e constantes de versão {#default-resource-limits-and-version-constants}

| Constante | Tipo | Valor padrão |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 segundos) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Submódulos meta especializados {#specialized-meta-submodules}

### Atributos consultivos de classificação fundacional (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Este módulo analisa cinco atributos consultivos por meio de funções Verum comuns
sem estender a gramática central. Cada função `parse_*` valida um
`&Attribute` e retorna `Maybe<T>` em caso de correspondência ou `Maybe.None` em entrada
malformada.

:::note{title="Classificadores consultivos vs. propriedades computacionais"}
O Verum rastreia efeitos colaterais em tempo de compilação por meio de **propriedades computacionais**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — o Verum não possui efeitos algébricos.
O atributo `@effect(<kind>)` analisado por `core.meta.diakrisis_attrs` é um
classificador consultivo fundacional (metadados de categoria de Kleisli) que não
altera o despacho do compilador.
:::

| Sintaxe do atributo | Analisador e tipo de retorno | Argumentos aceitos |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Um identificador posicional analisado sem distinção entre maiúsculas e minúsculas por `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Um argumento posicional produzindo `InfinityLevel`: inteiro não negativo `Finite(n)`, `omega` (`Omega`) ou `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Argumentos nomeados independentes de ordem: `epsilon` (string) e `depth` (`Int` não negativo) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Zero argumentos |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Zero argumentos (padrão `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), um `Int` posicional não negativo ou nomeado `bound = <int>` |

### Higiene de framework e promulgação (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Impõe regras estruturais de higiene sobre declarações `@framework(...)` e
`@enact(epsilon = "...")`. Reexportado em `core.meta.*`.

| Regra | Função | Severidade | Política |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Rejeita nomes de axiomas públicos iniciados por prefixos de marca de corpus (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, sem distinção de maiúsculas/minúsculas); citações de corpus pertencem a `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Aceita nomes primitivos (`ε_*`, `epsilon_*`) ou strings ordinais sobre dígitos, `+`, `ω`, `Ω`, `·`, `²` sem operadores iniciais/finais/adjacentes e apenas `Ω` isolado |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Permite no máximo um candidato a metaclassificador em um `MetaClassifierTally` (`meta_classifier_tally_new()`); dois ou mais emitem um erro |

Ponto de entrada em lote: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Tipos de apoio:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Metaprogramação de táticas (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Distinto de `core.meta.quote` (que opera sobre fluxos de tokens da AST do compilador),
`core.meta.tactic` define uma álgebra abstrata de termos de metaprogramação `MetaTerm`
para modelar e normalizar combinadores de táticas como dados do Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Categoria | Funções |
|---|---|
| Construtores inteligentes | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predicados | `is_meta_value(t)` (`true` para `Quote` e `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalização | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` na cabeça), `meta_normalise(t)` (β-cancelamento idempotente de baixo para cima e eliminação de `Seq` quando `first` reduz a um valor) |

O despacho externo do elaborador `Custom` e o cache de objetivos `Reflect` são realizados
pelo núcleo do analisador e permanecem não avaliados neste módulo de superfície pura.

### Oráculo experimental de provas (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Experimental — gerador de candidatos não confiável"}
`core.meta.oracle` é experimental e controlado por feature flag. O oráculo externo
**nunca é confiável**: todo termo de prova candidato que ele sugere deve passar pelo
verificador de tipos do Verum e pelo pipeline de verificação SMT antes da aceitação.
:::

| Item | Descrição |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Predefinições e constantes | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0,7, 4 candidatos, 5 s), `aggressive_oracle_config()` (0,4, 16 candidatos, 30 s) |
| Tipos de resposta | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Auxiliares de filtragem | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Status de conformidade {#conformance-status}

| Submódulo | Status | Suíte de conformidade e escopo |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — variantes de `MetaError`, constantes de limites padrão, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, construtores de conveniência |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — tipos de dados e enums de diagnóstico/busca (os despachantes de contexto são fornecidos pelo compilador) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — enums de dados de reflexão, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — todos os cinco analisadores de atributos consultivos e caminhos de rejeição |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — regras R1–R3 e executor em lote |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — construtores de `MetaTerm`, β-cancelamento e normalização |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` e filtros de confiança |

## Veja também {#see-also}

- **[Linguagem → visão geral de metaprogramação](/pt-br/docs/language/meta/overview)** — guia do usuário para `meta fn` e avaliação em tempo de compilação.
- **[Linguagem → quote e higiene](/pt-br/docs/language/meta/quote-and-hygiene)** — semântica de higiene e padrões de quasiquotação.
- **[Linguagem → staging](/pt-br/docs/language/meta/staging)** — metaprogramação em estágios de N níveis e coerência de estágios.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — atributos `@` integrados e avaliação de `@cfg`.
- **[Referência → metafunções](/pt-br/docs/reference/meta-functions)** — registro canônico de metafunções `@name(...)` em posição de expressão.
- **[Referência → táticas](/pt-br/docs/reference/tactics)** — táticas registradas visadas por `MetaTerm.Custom`.
- **[Stdlib → proof](/pt-br/docs/stdlib/proof)** — pacotes com prova, reflexão de refinamentos e combinadores de táticas.
- **[Stdlib → context](/pt-br/docs/stdlib/context)** — contextos de injeção de dependência em runtime.
