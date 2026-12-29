---
sidebar_position: 1
title: meta
description: "Метапрограмування під час компіляції — контексти повноважень, потоки токенів, квазіцитування, рефлексія, атрибути, діапазони коду, метапрограмування тактик та гігієна."
status: partial
status_detail: "Тести відповідності інтерпретатора охоплюють чисті інтерфейси даних у core.meta: attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene та oracle мають часткове покриття (partial); mod, reflection і tactic залишаються зі статусом regression-only. Диспетчери контекстів, що надаються компілятором, виконуються всередині компіляторного мета-обчислювача часу компіляції, а не в окремих бібліотеках часу виконання."
locale: "uk"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/uk/docs/stdlib/meta"
---

# `core.meta` — метапрограмування під час компіляції {#core-meta-compile-time-metaprogramming}

`core.meta` — це інтерфейс стандартної бібліотеки Verum для
метапрограмування під час компіляції. Він розміщується у **Кільці 4 (`language-services`)**
шарової архітектури стандартної бібліотеки (`core/rings.toml`), виконується
виключно під час компіляції з нульовим слідом у часі виконання та працює однаково
в усіх профілях виконання — зокрема за `@cfg(runtime = "embedded")` і
`@cfg(runtime = "no_runtime")`.

Використовуйте `core.meta`, коли потрібна кодогенерація під час компіляції,
макроси `@derive`, інтроспекція типів чи компонування пам'яті, вбудовування
ресурсів на етапі збирання, перетворення AST, діагностика часу компіляції,
N-рівневе багатоетапне метапрограмування або метапрограмування тактик.
Спершу звертайтеся до звичайних узагальнень і протоколів, якщо достатньо
параметричного поліморфізму; для впровадження залежностей під час виконання
використовуйте `core.context`.

## Швидкий старт {#quick-start}

Інспектуйте чисті позиції в початковому коді та потоки токенів без розгортання макросів під час компіляції:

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

## Архітектура та ієрархія контекстів {#architecture-and-context-hierarchy}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    АРХІТЕКТУРА МЕТАПРОГРАМУВАННЯ                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  КОНТЕКСТИ ПОВНОВАЖЕНЬ (надаються компілятором, 0 нс у часі виконання) │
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
│  КОНВЕЄР ТОКЕНІВ ТА AST                                                 │
│  TokenStream ──► parse_*() ──► AST Nodes ──► to_tokens() ──► Output    │
│  quote { ... } ($ident, ${expr}, $[for ...]) ──► TokenStream            │
└─────────────────────────────────────────────────────────────────────────┘
```

Мета-можливості стратифіковано від чистих обчислень до повноцінного
інструментарію етапу збирання:

- **Рівень 0 — Чисті обчислення**: арифметика, `Text`, колекції, потік
  керування та зіставлення зі зразком усередині `meta fn` не потребують жодного контексту.
- **Рівень 1 — Інтроспекція типів**: `TypeInfo` інспектує поля, варіанти,
  узагальнені параметри, протоколи, компонування пам'яті, семантику володіння та методи.
- **Рівень 2 — Синтаксис і гігієна**: `AstAccess`, `Hygiene`, `TokenStream` і
  `quote { ... }` розбирають, перетворюють, форматують і гігієнічно генерують код Verum.
- **Рівень 3 — Ресурси збирання та діагностика**: `BuildAssets` завантажує файли
  проєкту в режимі лише для читання; `CompileDiag` виводить помилки, попередження,
  примітки та структуровані пропозиції виправлень.
- **Рівень 4 — Мета-середовище, етапування та інструменти**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`
  і `MetaBench` підтримують мемоїзацію, N-рівневе етапування, пошук кодовою базою,
  валідацію за схемами та профілювання часу компіляції.

### Вибір метаконтексту {#choosing-a-meta-context}

| Задача всередині `meta fn` | Контекст (`core.meta.contexts`) | Типові операції |
|---|---|---|
| Інспектування полів запису, варіантів переліку або компонування | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Розбір або обхід вхідного синтаксису | `AstAccess` | Розбір потоків токенів у непрозорі дескриптори AST |
| Генерація локальних ідентифікаторів без колізій | `Hygiene` | `Hygiene.gensym("guard")` |
| Виведення помилок, попереджень або підказок виправлення під час компіляції | `CompileDiag` | Структурована діагностика, прив'язана до `MetaSpan` |
| Вбудовування або валідація файлів і схем етапу збирання | `BuildAssets`, `Schema`, `ProjectInfo` | Завантаження ресурсів лише для читання та запити до маніфесту |
| Збереження стану між етапами обчислень | `MacroState`, `StageInfo`, `MetaRuntime` | Мемоїзація та керування N-рівневим етапуванням |

### Ізоморфізм із контекстами часу виконання {#isomorphism-with-runtime-contexts}

Мета-контексти поділяють той самий синтаксис `using` і алгебраїчну дисципліну,
що й контексти часу виконання в `core.context`, але неявно надаються компілятором:

| Аспект | Контексти часу виконання (`core.context`) | Мета-контексти (`core.meta.contexts`) |
|---|---|---|
| Оголошення | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Постачальник | Явне `provide C = value` | Неявно надається компілятором |
| Накладні витрати | Пошук у слоті часу виконання (~2–30 нс) | Нульові витрати в часі виконання (під час компіляції) |
| Групи контекстів | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Негативні обмеження | `using [!Database]` | `using [!BuildAssets]` |
| Неявна чистота | За вибором (`pure fn`) | Завжди чисті (`meta fn` неявно є чистою) |

:::note{title="Шляхи монтування: парасолькові реекспорти та контексти"}
`core.meta` реекспортує базові типи даних (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, записи рефлексії,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
записи діагностики/пошуку/бенчмарків і символи `framework_hygiene`) на корені
парасолькового модуля.

**14 контекстів повноважень** і **15 груп контекстів `using`** **не**
реекспортуються на корені парасолькового модуля. Монтуйте їх явно з
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Групи контекстів, як-от `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
оголошені в `core.meta.contexts`; під час написання міжмодульних мета-функцій
перелічуйте складові контексти явно у виразах `mount` та `using [...]`.

Спеціалізовані підмодулі (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) монтуються за кваліфікованим шляхом.
:::

## Швидкий старт: написання макросу `@derive` {#quick-start-writing-a-derive-macro}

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

## Карта модулів {#module-map}

| Модуль | Роль | Ключові елементи |
|---|---|---|
| `core.meta` | Парасолькові реекспорти, виходи, помилки та типові ліміти | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Надавані компілятором контексти повноважень, групи контекстів і дескриптори AST | 14 контекстів, 15 груп `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Потоки токенів, збалансовані дерева токенів і лексичні примітиви | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Внутрішні механізми квазіцитування та програмні конструктори синтаксису | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Інтроспекція типів і компонування під час компіляції з нульовими витратами | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Метадані атрибутів і парсери `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Діапазони вихідного коду, точки гігієни та багатодіапазонна діагностика | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Рекомендаційні атрибути фундаментальної класифікації | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Правила гігієни часу компіляції (R1–R3) для `@framework` і `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Абстрактна алгебра метапрограмування тактик | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Експериментальний інтерфейс оракула пропозицій доведень | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Контексти повноважень (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Усі 14 контекстів анотовані `@compiler_provided`. Запитуйте лише найвужчий
контекст або групу контекстів, необхідну мета-функції, щоб викликачі та інструменти
могли аудитувати її слід під час збирання.

### Контексти ядра та кодогенерації {#core-and-code-generation-contexts}

| Контекст | Призначення | Основні операції |
|---|---|---|
| `BuildAssets` | Кешоване читання ресурсів проєкту (без обходу шляхів через `..`, без запису, без мережі) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Рефлексія типів, протоколів, компонування, володіння та методів під час компіляції | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Розбір, відновлювальний розбір, відвідувачі AST, форматоване виведення та доступ до входу макросів | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Виведення помилок компілятора, попереджень, приміток, підказок і структурованої діагностики | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Уніфікований фасад гігієни над точками діапазонів, унікальними символами та ідентифікаторами викликів | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Контексти середовища, кешування та етапування {#runtime-caching-and-staging-contexts}

| Контекст | Призначення | Основні операції |
|---|---|---|
| `MetaRuntime` | Ідентичність пакета/модуля, профіль виконання, ліміти ресурсів, конфігурація `Verum.toml` і середовище збирання | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Кешування в межах компіляції, мемоїзація, лічильники викликів і реєстрація інкрементальних залежностей | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Запити N-рівневого етапного метапрограмування, перевірка когерентності, ліміти етапів і трасування генерації | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Контексти аналізу, інструментів і валідації {#analysis-tooling-and-validation-contexts}

| Контекст | Призначення | Основні операції |
|---|---|---|
| `CodeSearch` | Пошук функцій, типів, використань, шаблонів AST і графів модулів по всій кодовій базі | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Метадані пакета, залежності, фічі в стилі Cargo, цільові triple/архітектура/порядок байтів і шляхи збирання | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Відстеження згенерованих областей видимості та відображення згенерованих діапазонів на вихідні | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Структурна валідація згенерованого `TokenStream` за декларативними схемами | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Запити до залежностей модулів, виявлення циклів, топологічний порядок / порядок компіляції та SCC | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Вимірювання часу під час компіляції, відстеження використання пам'яті та лічильники (звітуються через `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Правило когерентності етапів {#stage-coherence-rule}

У N-рівневому багатоетапному метапрограмуванні етап `0` — це код часу виконання,
етап `1` — звичайна `meta fn`, а етап `N` оголошується як `meta(N) fn`. Кожен
блок `quote { ... }` знижує рівень етапу **рівно на одиницю**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Компілятор відхиляє неприпустимі рівні етапів (`E1001`), виклик функції вищого
етапу з нижчого етапу (`E1002`), невідповідності етапів цитування (`E1003`),
повернення значень часу виконання крізь межі етапів (`E1004`) та циклічні
залежності етапів (`E1005`).

### Допоміжні типи AST та утиліти {#supporting-ast-and-utility-types}

`core.meta.contexts` також визначає непрозорі для компілятора дескриптори AST (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), носії відновлювального розбору
(`ParseResult<T>`, `MetaParseError` — реекспортується на корені як `ParseError`),
параметри форматування (`FormatOptions` із `default()` / `compact()` та
`BraceStyle.{SameLine, NextLine, Adaptive}`), структуровану діагностику
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), а також записи пошуку,
схем, етапування й бенчмарків (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Групи контекстів (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Усі 15 груп `using` визначені в `core.meta.contexts`:

| Група | Включені контексти | Типове застосування |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Повсякденні гігієнічні макроси та кодогенерація |
| `MetaFull` | Усі 14 мета-контекстів | Комплексні мета-програми (використовуйте ощадливо) |
| `MetaTypes` | `TypeInfo` | Чиста інтроспекція типів із мінімальними повноваженнями |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Чисті синтаксичні перетворення без введення-виведення та кешування |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Складна логіка часу компіляції, гарантовано вільна від файлового I/O (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Макроси `@derive` із мемоїзацією та гігієною |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Атрибутні макроси, які також читають файли проєкту |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Багатоетапні генератори коду `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генерація реєстрів та аналіз кодової бази за зразками |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Кодогенерація, залежна від цілі або увімкнених фіч |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генератори коду, що видають точні відображення діапазонів на джерело |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генератори коду, що перевіряють згенеровані токени за схемами |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Архітектурні перевірки та виявлення циклів під час збирання |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Інструментовані макроси, що профілюються через `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Повний набір для аналізу, валідації та профілювання |

---

## Потоки токенів (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` представляє збалансований вихідний код як послідовність вузлів `TokenTree`
разом із охоплювальним `MetaSpan`. Він реалізує `Clone`, `Add` (конкатенацію потоків
через `+`), `Debug` та `Display`.

### Базові типи {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // групування без видимих символів

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // безпосередньо слідує інший токен пунктуації (наприклад `->`, `&&`)
    | Alone;        // відокремлений від наступного токена

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API `TokenStream`, `Token` і `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Тип | Конструктори та методи |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (інтринсик), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Інспекція `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Редагування `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (підтримує базові зарезервовані ключові слова `let`, `fn`, `is` та контекстні ключові слова, такі як `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (реалізує `Display`, `Debug`, `PartialEq`, `Eq` за повідомленням) |

### Приклад: обгортання та інспекція токенів {#example-wrapping-and-inspecting-tokens}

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

## Квазіцитування та конструктори синтаксису (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Синтаксис інтерполяції `quote { ... }` {#quote-interpolation-syntax}

Парсер розбирає `quote { ... }` безпосередньо в `ExprKind::Quote`, а мета-обчислювач розгортає вставки під час обчислення на етапі компіляції в `TokenStream`. Зверніть увагу, що вставлення значення `Text` генерує токен рядкового літерала; обгортайте імена ідентифікаторів за допомогою `Token.ident(...)`, коли вставляєте їх у позиції імен типів або полів.

| Синтаксис | Значення | Приклад |
|---|---|---|
| `$ident` | Інтерполювати змінну з області видимості | `let $name = 0;` |
| `${expr}` | Обчислити мета-вираз і вклеїти його токени | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Повторити цитовані токени по ітератору | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Багаторівнева вставка, що адресує охоплюючі рівні цитування (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Протокол `ToTokens` {#totokens-protocol}

Визначений у `core.meta.contexts`, протокол `ToTokens` позначає типи, які перетворюються на
`TokenStream` під час компіляції:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Вбудовані реалізації існують для `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` і `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` і допоміжні функції {#quotebuilder-groupbuilder-and-helpers}

Коли синтаксична структура визначається динамічно, `core.meta.quote` надає
плавний API конструктора та вільні допоміжні функції:

| Елемент | Операції |
|---|---|
| Конструктори `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Токени та літерали `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Групи `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (повертають `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Вклеювання та шаблони `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (використовує `AstAccess`), `join<T: ToTokens>(items, sep)` (використовує `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Вільні функції | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Приклад: динамічна побудова оголошення запису {#example-building-a-record-definition-dynamically}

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

## Рефлексія часу компіляції (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` визначає записи метаданих, які повертає `TypeInfo`. Уся
рефлексія розв'язується під час компіляції з нульовою вартістю в часі виконання.

### `TypeKind` {#typekind}

`TypeKind` має 17 варіантів: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` та `Unknown`. Допоміжні методи:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` і `name() -> Text`.

### Записи метаданих рефлексії {#reflection-metadata-records}

| Тип | Ключові поля та методи |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; методи `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; методи `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; методи `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; методи `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; методи `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; методи `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; методи `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; методи `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; методи `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; методи `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; методи `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; методи `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Приклад: перевірка вирівнювання (padding) і володіння під час компіляції {#example-auditing-padding-and-ownership-at-compile-time}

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

## Атрибути та предикати `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` представляє будь-яку анотацію `@name`, `@name = value` або `@name(args...)`,
прикріплену до елемента, поля, варіанта, параметра або модуля.

| Тип | Варіанти / основні методи |
|---|---|
| `Attribute` | Конструктори `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; методи доступу `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; перевірки `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; конструктори `ident`, `string`, `int`, `bool`; перевірки `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; методи `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (інтринсик) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Читання предиката конфігурації {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` приймає атрибут `cfg`
з одним аргументом. Позиційний ідентифікатор позначає прапорець. Іменований рядок
позначає ключ і його значення. Для `@cfg(target_os = "linux")` виклик
`as_key_value()` на розібраному предикаті повертає `Maybe.Some` із
парою `("target_os", "linux")`. Поля залишаються приватними. Прапорці та
складені предикати повертають `Maybe.None` із цього методу доступу.

Конструюючи метадані програмно, використовуйте `AttributeArg.named` із
`MetaAttributeValue.string` для іменованої умови. Іменований ідентифікатор
не може замінити рядок. Некоректний дочірній елемент робить недійсним увесь
вираз `all`, `any` або `not`. Читач метаданих приймає щонайбільше
**128 вузлів предиката** уздовж будь-якого шляху, враховуючи корінь.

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

## Діапазони та позиції у вихідному коді (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Діапазони вихідного коду в `core.meta` називаються `MetaSpan` (на відміну від
діапазонів трасування в `core.tracing`). Кожен `MetaSpan` містить непрозорий
ідентифікатор джерела, ідентифікатор контексту гігієни та `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Тип | Конструктори та методи |
|---|---|
| `MetaSpan` | Точки гігієни (інтринсики компілятора): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; інспекція: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; перетворення: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; предикати: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; протоколи: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (реалізує `IntoIterator`, повертаючи `(MetaSpan, Maybe<Text>)`, починаючи з основного діапазону) |

- Використовуйте `call_site()` для діагностики, орієнтованої на користувача, і згенерованого
  коду, що має розв'язуватися в області видимості викликача.
- Використовуйте `def_site()` для внутрішніх допоміжних зв'язувань, які не повинні
  конфліктувати з ідентифікаторами викликача.
- Використовуйте `mixed_site()`, коли зв'язування має розв'язувати внутрішні імена макросу
  з `def_site()`, але повідомляти діагностику в `call_site()`.

---

## Виходи, помилки та ліміти ресурсів (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Протокол `MetaOutput` {#metaoutput-protocol}

Типи, що реалізують `MetaOutput`, можуть повертатися з точок входу `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Вбудованими виходами компілятора є `TokenStream` (генерує код), `()` (діагностичні
мета-функції або мета-функції лише з побічними ефектами) та `Result<T, E>`, де `T: MetaOutput`.

### `MetaError` і `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` передає структуровані
помилки часу компіляції через усі 13 варіантів `MetaError`. Виклик
`err.message() -> Text` форматує людиночитний рядок діагностики.

| Варіант | Поля | Значення |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Запитаний шлях `BuildAssets` не існує |
| `AssetReadError` | `{ path: Text, reason: Text }` | Не вдалося прочитати ресурс або декодувати його як UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Синтаксична помилка під час маніпуляції з AST |
| `ParseFailed` | `(List<ParseError>)` | Відновлювальний парсер зібрав одну або кілька помилок розбору |
| `TypeError` | `{ expected: Text, found: Text }` | Невідповідність типів під час рефлексії або мета-обчислення |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Стек мета-викликів перевищив налаштований ліміт рекурсії |
| `IterationLimit` | `{ count: Int, limit: Int }` | Мета-цикл перевищив налаштований бюджет ітерацій |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Мета-обчислювач перевищив свій бюджет пам'яті |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Мета-виконання перевищило ліміт астрономічного часу |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Операція не підтримується в активному контексті |
| `CacheError` | `{ key: Text, reason: Text }` | Помилка серіалізації або пошуку в кеші `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Рефлексивний пошук методу завершився невдачею |
| `Other` | `{ message: Text }` | Некласифікована мета-помилка |

### Типові ліміти ресурсів і константи версії {#default-resource-limits-and-version-constants}

| Константа | Тип | Типове значення |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 МіБ) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 секунд) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Спеціалізовані мета-підмодулі {#specialized-meta-submodules}

### Рекомендаційні фундаментальні атрибути (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Цей модуль розбирає п'ять рекомендаційних атрибутів звичайними функціями Verum
без розширення базової граматики. Кожна функція `parse_*` перевіряє
`&Attribute` і повертає `Maybe<T>` у разі збігу або `Maybe.None` за некоректних вхідних даних.

:::note{title="Рекомендаційні класифікатори та обчислювальні властивості"}
Verum відстежує побічні ефекти під час компіляції за допомогою **обчислювальних властивостей**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — у Verum немає алгебраїчних ефектів.
Атрибут `@effect(<kind>)`, який розбирає `core.meta.diakrisis_attrs`, є
рекомендаційним фундаментальним класифікатором (метаданими категорії Клейслі), що
не змінює диспетчеризацію компілятора.
:::

| Синтаксис атрибута | Парсер і тип повернення | Прийнятні аргументи |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Один позиційний ідентифікатор, який розбирається без урахування регістру через `DiakrisisEffectKind.from_ident` (псевдонім `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Один позиційний аргумент, що дає `InfinityLevel`: невід'ємне ціле `Finite(n)`, `omega` (`Omega`) або `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Іменовані аргументи в довільному порядку: `epsilon` (рядок) і `depth` (невід'ємне `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Нуль аргументів |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Нуль аргументів (типово `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), одне позиційне невід'ємне `Int` або іменоване `bound = <int>` |

### Гігієна каркасів і впровадження (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Застосовує правила структурної гігієни до оголошень `@framework(...)` та
`@enact(epsilon = "...")`. Реекспортується у `core.meta.*`.

| Правило | Функція | Важливість | Політика |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Відхиляє публічні імена аксіом, що починаються з брендових префіксів корпусів (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_` без урахування регістру); посилання на корпуси належать `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Приймає імена примітивів (`ε_*`, `epsilon_*`) або ординальні рядки над цифрами, `+`, `ω`, `Ω`, `·`, `²` без початкових/кінцевих/сусідніх операторів і лише окремого `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Дозволяє щонайбільше одного кандидата мета-класифікатора в `MetaClassifierTally` (`meta_classifier_tally_new()`); два й більше породжують помилку |

Пакетна точка входу: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Допоміжні типи:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Метапрограмування тактик (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

На відміну від `core.meta.quote` (який працює з потоками токенів AST компілятора),
`core.meta.tactic` визначає абстрактну алгебру термів метапрограмування `MetaTerm`
для моделювання та нормалізації комбінаторів тактик як даних Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Категорія | Функції |
|---|---|
| Розумні конструктори | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Предикати | `is_meta_value(t)` (`true` для `Quote` і `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Нормалізація | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` на вершині), `meta_normalise(t)` (ідемпотентне висхідне β-скорочення та усунення `Seq`, коли `first` зводиться до значення) |

Зовнішня диспетчеризація елабораторів `Custom` і кешування цілей `Reflect` виконуються
ядром аналізатора й залишаються необчисленими в цьому чистому інтерфейсному модулі.

### Експериментальний оракул доведень (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Експериментальний — недовірений генератор кандидатів"}
`core.meta.oracle` є експериментальним і вмикається окремим прапорцем. Зовнішньому оракулу
**ніколи не довіряють**: кожен запропонований ним терм-кандидат доведення має пройти
перевірку типів Verum і конвеєр SMT-верифікації перед прийняттям.
:::

| Елемент | Опис |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Пресети та константи | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 кандидати, 5 с), `aggressive_oracle_config()` (0.4, 16 кандидатів, 30 с) |
| Типи відповідей | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Допоміжні фільтри | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Статус відповідності {#conformance-status}

| Підмодуль | Статус | Набір тестів відповідності та охоплення |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — варіанти `MetaError`, типові константи лімітів, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, зручні конструктори |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — типи даних і переліки діагностики/пошуку (диспетчери контекстів надаються компілятором) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — переліки даних рефлексії, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — усі п'ять парсерів рекомендаційних атрибутів і шляхи відхилення |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — правила R1–R3 і пакетний запуск |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — конструктори `MetaTerm`, β-скорочення та нормалізація |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` і фільтри впевненості |

## Див. також {#see-also}

- **[Мова → огляд метапрограмування](/uk/docs/language/meta/overview)** — посібник користувача з `meta fn` та обчислень під час компіляції.
- **[Мова → quote і гігієна](/uk/docs/language/meta/quote-and-hygiene)** — семантика гігієни та шаблони цитування.
- **[Мова → етапування](/uk/docs/language/meta/staging)** — N-рівневе багатоетапне метапрограмування та когерентність етапів.
- **[Мова → атрибути](/uk/docs/language/attributes)** — вбудовані атрибути `@` та обчислення `@cfg`.
- **[Довідник → мета-функції](/uk/docs/reference/meta-functions)** — канонічний реєстр мета-функцій `@name(...)` у позиції виразу.
- **[Довідник → тактики](/uk/docs/reference/tactics)** — зареєстровані тактики, до яких звертається `MetaTerm.Custom`.
- **[Stdlib → proof](/uk/docs/stdlib/proof)** — пакети доведень, рефлексія уточнень і комбінатори тактик.
- **[Stdlib → context](/uk/docs/stdlib/context)** — контексти впровадження залежностей під час виконання.
