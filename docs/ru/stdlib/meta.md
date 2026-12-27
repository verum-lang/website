---
sidebar_position: 1
title: meta
description: "Метапрограммирование на этапе компиляции — контексты возможностей, потоки токенов, квазицитирование, рефлексия, атрибуты, диапазоны исходного кода, метапрограммирование тактик и гигиена."
status: partial
status_detail: "Тесты соответствия в интерпретаторе покрывают чистые структуры данных во всех модулях core.meta (частичное покрытие для attribute, quote, span, token и contexts; только регрессионные тесты для mod, reflection, tactic, oracle, diakrisis_attrs и framework_hygiene). Контекстные диспетчеры, предоставляемые компилятором, выполняются внутри метавычислителя компилятора на этапе компиляции, а не в автономных библиотеках времени выполнения."
locale: "ru"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/ru/docs/stdlib/meta"
---

# `core.meta` — метапрограммирование на этапе компиляции {#core-meta-compile-time-metaprogramming}

`core.meta` — это интерфейс стандартной библиотеки Verum для метапрограммирования
на этапе компиляции. Он расположен в **Кольце 4 (`language-services`)**
многослойной архитектуры стандартной библиотеки (`core/rings.toml`), выполняется
исключительно на этапе компиляции с нулевыми накладными расходами во время выполнения
и работает одинаково во всех профилях среды выполнения — включая
`@cfg(runtime = "embedded")` и `@cfg(runtime = "no_runtime")`.

Используйте `core.meta`, когда вам нужна кодогенерация на этапе компиляции,
макросы `@derive`, интроспекция типов или компоновки памяти, встраивание
ресурсов на этапе сборки, преобразования AST, диагностика компиляции,
N-уровневое поэтапное метапрограммирование (staged metaprogramming) или
метапрограммирование тактик. Если достаточен параметрический полиморфизм, сначала
выбирайте обычные обобщения (generics) и протоколы; для внедрения зависимостей
во время выполнения используйте `core.context`.

## Быстрый старт {#quick-start}

Инспектируйте чистые позиции исходного кода и потоки токенов без необходимости макрораскрытия на этапе компиляции:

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

## Архитектура и иерархия контекстов {#architecture-and-context-hierarchy}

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

Мета-возможности стратифицированы от чистых вычислений до полноценного
инструментария времени сборки:

- **Уровень 0 — Чистые вычисления**: арифметика, `Text`, коллекции, поток
  управления и сопоставление с образцом внутри `meta fn` не требуют контекстов.
- **Уровень 1 — Интроспекция типов**: `TypeInfo` инспектирует поля, варианты,
  обобщения, протоколы, компоновку памяти, семантику владения и методы.
- **Уровень 2 — Синтаксис и гигиена**: `AstAccess`, `Hygiene`, `TokenStream` и
  `quote { ... }` разбирают, преобразуют, форматируют и гигиенически порождают
  код Verum.
- **Уровень 3 — Ресурсы сборки и диагностика**: `BuildAssets` загружает файлы
  проекта в режиме только для чтения; `CompileDiag` выдаёт ошибки,
  предупреждения, примечания и структурированные предложения по исправлению.
- **Уровень 4 — Мета-среда выполнения, поэтапная генерация и инструментарий**:
  `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`,
  `SourceMap`, `Schema`, `DepGraph` и `MetaBench` поддерживают мемоизацию,
  N-уровневую поэтапную генерацию, поиск по кодовой базе, валидацию по схемам
  и профилирование времени компиляции.

### Выбор метаконтекста {#choosing-a-meta-context}

| Задача внутри `meta fn` | Контекст (`core.meta.contexts`) | Типичные операции |
|---|---|---|
| Инспекция полей структуры, вариантов перечисления или компоновки | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Разбор или обход входящего синтаксиса | `AstAccess` | Разбор потоков токенов в непрозрачные дескрипторы AST |
| Генерация неконфликтующих локальных идентификаторов | `Hygiene` | `Hygiene.gensym("guard")` |
| Выдача ошибок, предупреждений или подсказок по исправлению на этапе компиляции | `CompileDiag` | Структурированная диагностика, привязанная к `MetaSpan` |
| Встраивание или валидация файлов и схем времени сборки | `BuildAssets`, `Schema`, `ProjectInfo` | Загрузка ресурсов только для чтения и запросы к манифесту |
| Сохранение состояния между поэтапными вычислениями | `MacroState`, `StageInfo`, `MetaRuntime` | Мемоизация и управление N-уровневой поэтапной генерацией |

### Изоморфизм с контекстами времени выполнения {#isomorphism-with-runtime-contexts}

Мета-контексты разделяют тот же синтаксис `using` и ту же алгебраическую
дисциплину, что и контексты времени выполнения в `core.context`, но
предоставляются компилятором неявно:

| Аспект | Контексты времени выполнения (`core.context`) | Мета-контексты (`core.meta.contexts`) |
|---|---|---|
| Объявление | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Поставщик | Явный `provide C = value` | Предоставляется компилятором неявно |
| Накладные расходы | Поиск по слоту во время выполнения (~2–30 нс) | Нулевые накладные расходы во время выполнения (этап компиляции) |
| Группы контекстов | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Отрицательные ограничения | `using [!Database]` | `using [!BuildAssets]` |
| Неявная чистота | Явная (`pure fn`) | Всегда чистая (`meta fn` неявно чистая) |

:::note{title="Пути импорта: зонтичные реэкспорты и контексты"}
`core.meta` реэкспортирует базовые типы данных (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, записи рефлексии,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
записи диагностики/поиска/бенчмарков и символы `framework_hygiene`) в корне
зонтичного модуля.

**14 контекстов возможностей** и **15 групп контекстов `using`** **не**
реэкспортируются в корне зонтичного модуля. Импортируйте их явно из
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Группы контекстов, такие как `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
объявляются в `core.meta.contexts`; при написании межмодульных метафункций
перечисляйте составляющие контексты явно в конструкциях `mount` и `using [...]`.

Специализированные подмодули (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) импортируются по полному пути.
:::

## Быстрый старт: написание макроса `@derive` {#quick-start-writing-a-derive-macro}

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

## Карта модулей {#module-map}

| Модуль | Назначение | Ключевые элементы |
|---|---|---|
| `core.meta` | Зонтичные реэкспорты, результаты вывода, ошибки и лимиты по умолчанию | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Контексты возможностей от компилятора, группы контекстов и дескрипторы AST | 14 контекстов, 15 групп `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Потоки токенов, сбалансированные деревья токенов и лексические примитивы | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Внутреннее устройство квазицитирования и программные построители синтаксиса | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Интроспекция типов и компоновки на этапе компиляции с нулевыми накладными расходами | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Метаданные атрибутов и парсеры `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Диапазоны исходного кода, сайты гигиены и многодиапазонная диагностика | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Рекомендательные атрибуты классификации оснований | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Правила гигиены этапа компиляции (R1–R3) для `@framework` и `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Абстрактная алгебра метапрограммирования тактик | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Экспериментальный интерфейс оракула подсказок доказательств | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Контексты возможностей (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Все 14 контекстов аннотированы как `@compiler_provided`. Запрашивайте только
самый узкий контекст или группу контекстов, необходимую мета-функции, чтобы
вызывающий код и инструменты могли проверять её след на этапе сборки.

### Базовые контексты и контексты кодогенерации {#core-and-code-generation-contexts}

| Контекст | Назначение | Ключевые операции |
|---|---|---|
| `BuildAssets` | Кэшируемая загрузка ресурсов проекта только для чтения (без обхода путей `..`, без записи, без сети) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Рефлексия типов, протоколов, компоновки, владения и методов на этапе компиляции | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Разбор, разбор с восстановлением, посетители AST, красивое форматирование (pretty-printing) и доступ к входу макроса | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Вывод ошибок компилятора, предупреждений, примечаний, подсказок и структурированной диагностики | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Единый фасад гигиены над сайтами диапазонов, уникальными символами и идентификаторами вызовов | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Контексты среды выполнения, кэширования и поэтапной генерации {#runtime-caching-and-staging-contexts}

| Контекст | Назначение | Ключевые операции |
|---|---|---|
| `MetaRuntime` | Идентичность пакета/модуля, профиль среды выполнения, лимиты ресурсов, конфигурация `Verum.toml` и окружение сборки | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Кэширование в рамках компиляции, мемоизация, счётчики вызовов и регистрация инкрементальных зависимостей | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Запросы N-уровневого поэтапного метапрограммирования, проверка согласованности, лимиты этапов и трассировка генерации | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Контексты анализа, инструментария и валидации {#analysis-tooling-and-validation-contexts}

| Контекст | Назначение | Ключевые операции |
|---|---|---|
| `CodeSearch` | Поиск по всей кодовой базе: функции, типы, использования, шаблоны AST и графы модулей | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Метаданные пакета, зависимости, фичи в стиле Cargo, целевой трипл/архитектура/порядок байтов и пути сборки | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Отслеживание сгенерированных областей видимости и отображение сгенерированных диапазонов обратно в исходный код | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Структурная валидация порождённых `TokenStream` по декларативным схемам | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Запросы к графу зависимостей модулей, обнаружение циклов, топологический порядок/порядок компиляции и компоненты сильной связности | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Замеры времени компиляции, отслеживание потребления памяти и счётчики (выводятся через `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Правило согласованности этапов {#stage-coherence-rule}

В N-уровневом поэтапном метапрограммировании этап `0` — это код времени
выполнения, этап `1` — обычная функция `meta fn`, а этап `N` объявляется как
`meta(N) fn`. Каждый блок `quote { ... }` понижает этап **ровно на единицу**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Компилятор отклоняет недопустимые уровни этапов (`E1001`), вызов функции более
высокого этапа с более низкого этапа (`E1002`), несовпадение этапов цитирования
(`E1003`), возврат значений времени выполнения через границы этапов (`E1004`) и
циклические зависимости между этапами (`E1005`).

### Вспомогательные типы AST и утилиты {#supporting-ast-and-utility-types}

`core.meta.contexts` также определяет непрозрачные для пользователя дескрипторы
AST (`MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), носители
разбора с восстановлением (`ParseResult<T>`, `MetaParseError` — реэкспортируется
в корне как `ParseError`), параметры форматирования (`FormatOptions` с методами
`default()` / `compact()` и `BraceStyle.{SameLine, NextLine, Adaptive}`),
структурированную диагностику (`DiagnosticBuilder`,
`DiagnosticSeverity.{Error, Warning, Note, Help}`, `SpanLabel`, `Suggestion`,
`SuggestionKind.{Note, Help, Fix}`), а также записи поиска, схем, этапов и
бенчмарков (`AssetMetadata`, `CacheStats`, `StageRecord`, `TraceMarker`,
`InvocationId`, `FunctionSearchResult`, `TypeSearchResult`, `UsageInfo`,
`UsageContext`, `PatternMatch`, `ItemInfo`, `ItemKind`, `DependencyInfo`,
`SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Группы контекстов (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Все 15 групп `using` определены в `core.meta.contexts`:

| Группа | Включённые контексты | Типичное применение |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Повседневные гигиенические макросы и кодогенерация |
| `MetaFull` | Все 14 мета-контекстов | Комплексные мета-программы (используйте экономно) |
| `MetaTypes` | `TypeInfo` | Чистая интроспекция типов с минимальными полномочиями |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Чистые преобразования синтаксиса без ввода-вывода и кэширования |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Богатая логика этапа компиляции с гарантированным отсутствием файлового ввода-вывода (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Макросы `@derive` с мемоизацией и гигиеной |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Макросы атрибутов, также читающие файлы проекта |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Многоэтапные генераторы кода `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генерация реестров и анализ кодовой базы по шаблонам |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Условная кодогенерация по целевой платформе или фичам |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генераторы кода, создающие точные карты соответствия к исходным диапазонам |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Генераторы кода, проверяющие порождённые токены по схемам |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Проверки архитектуры и обнаружение циклов при сборке |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Инструментированные макросы, профилируемые с `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Полный набор инструментов анализа, валидации и профилирования |

---

## Потоки токенов (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` представляет сбалансированный исходный код в виде
последовательности узлов `TokenTree` и охватывающего диапазона `MetaSpan`.
Он реализует `Clone`, `Add` (конкатенация потоков через `+`), `Debug` и `Display`.

### Базовые типы {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // группировка без видимых символов

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // непосредственно следует другой токен пунктуации (например, `->`, `&&`)
    | Alone;        // отделён от следующего токена

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API `TokenStream`, `Token` и `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Тип | Конструкторы и методы |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (интринсик), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Инспекция `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Редактирование `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (поддерживает ключевые слова ядра `let`, `fn`, `is` и контекстные ключевые слова, такие как `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (реализует `Display`, `Debug`, `PartialEq`, `Eq` по сообщению) |

### Пример: оборачивание и инспекция токенов {#example-wrapping-and-inspecting-tokens}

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

## Квазицитирование и построители синтаксиса (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Синтаксис интерполяции `quote { ... }` {#quote-interpolation-syntax}

Парсер разбирает `quote { ... }` непосредственно в `ExprKind::Quote`, а мета-вычислитель разворачивает подстановки во время компиляции в `TokenStream`. Обратите внимание, что подстановка значения `Text` порождает токен строкового литерала; оборачивайте имена идентификаторов в `Token.ident(...)` при подстановке в позиции имени типа или поля.

| Синтаксис | Значение | Пример |
|---|---|---|
| `$ident` | Интерполировать переменную из области видимости | `let $name = 0;` |
| `${expr}` | Вычислить мета-выражение и подставить его токены | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Повторить цитируемые токены по итератору | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Многоэтапная подстановка, адресующая объемлющие уровни цитирования (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Протокол `ToTokens` {#totokens-protocol}

Определённый в `core.meta.contexts`, `ToTokens` помечает типы, которые
преобразуются в `TokenStream` на этапе компиляции:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Встроенные реализации существуют для `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` и `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` и вспомогательные функции {#quotebuilder-groupbuilder-and-helpers}

Когда структура синтаксиса определяется динамически, `core.meta.quote`
предоставляет текучий (fluent) API построителя и свободные вспомогательные функции:

| Элемент | Операции |
|---|---|
| Конструкторы `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Токены и литералы `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Группы `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (возвращают `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Подстановка и шаблоны `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (использует `AstAccess`), `join<T: ToTokens>(items, sep)` (использует `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Свободные функции | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Пример: динамическое построение определения записи {#example-building-a-record-definition-dynamically}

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

## Рефлексия на этапе компиляции (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` определяет записи метаданных, возвращаемые `TypeInfo`.
Вся рефлексия разрешается на этапе компиляции с нулевой стоимостью во время
выполнения.

### `TypeKind` {#typekind}

`TypeKind` содержит 17 вариантов: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` и `Unknown`. Вспомогательные методы:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` и `name() -> Text`.

### Записи метаданных рефлексии {#reflection-metadata-records}

| Тип | Ключевые поля и методы |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; методы `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; методы `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; методы `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; методы `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; методы `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; методы `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; методы `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; методы `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; методы `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; методы `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; методы `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; методы `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Пример: аудит выравнивания и владения на этапе компиляции {#example-auditing-padding-and-ownership-at-compile-time}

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

## Атрибуты и предикаты `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` представляет любую аннотацию `@name`, `@name = value` или
`@name(args...)`, прикреплённую к элементу, полю, варианту, параметру или модулю.

| Тип | Варианты / ключевые методы |
|---|---|
| `Attribute` | Конструкторы `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; аксессоры `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; проверки `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; конструкторы `ident`, `string`, `int`, `bool`; проверки `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; методы `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (интринсик) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Чтение предиката конфигурации {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` принимает атрибут `cfg` с
одним аргументом. Позиционный идентификатор представляет флаг. Именованная
строка представляет ключ и его значение. Для `@cfg(target_os = "linux")` вызов
`as_key_value()` на разобранном предикате возвращает `Maybe.Some` с парой
`("target_os", "linux")`. Поля остаются приватными. Флаги и составные
предикаты возвращают из этого аксессора `Maybe.None`.

При программном конструировании метаданных используйте `AttributeArg.named` со
значением `MetaAttributeValue.string` для именованного условия. Именованный
идентификатор не может заменять строку. Некорректный дочерний элемент делает
недействительным всё выражение `all`, `any` или `not`. Читатель метаданных
принимает не более **128 узлов предиката** вдоль любого пути, включая корень.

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

## Диапазоны и позиции в исходном коде (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Диапазоны исходного кода во всём модуле `core.meta` носят имя `MetaSpan` (в
отличие от спанов трассировки в `core.tracing`). Каждый `MetaSpan` несёт
непрозрачный идентификатор источника, идентификатор контекста гигиены и
`SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Тип | Конструкторы и методы |
|---|---|
| `MetaSpan` | Сайты гигиены (интринсики компилятора): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; инспекция: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; преобразования: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; предикаты: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; протоколы: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (реализует `IntoIterator`, выдающий `(MetaSpan, Maybe<Text>)`, начиная с основного диапазона) |

- Используйте `call_site()` для обращённой к пользователю диагностики и
  порождаемого кода, который должен разрешаться в области видимости вызывающего
  кода.
- Используйте `def_site()` для внутренних вспомогательных привязок, которые не
  должны конфликтовать с идентификаторами вызывающего кода.
- Используйте `mixed_site()`, когда привязка должна разрешать внутренние имена
  макроса из `def_site()`, но сообщать диагностику в `call_site()`.

---

## Вывод, ошибки и лимиты ресурсов (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Протокол `MetaOutput` {#metaoutput-protocol}

Типы, реализующие `MetaOutput`, могут возвращаться из точек входа `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Встроенными выходными типами компилятора являются `TokenStream` (порождает код),
`()` (мета-функции только с диагностикой или побочными эффектами) и
`Result<T, E>`, где `T: MetaOutput`.

### `MetaError` и `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` переносит структурированные
сбои времени компиляции по всем 13 вариантам `MetaError`. Вызов
`err.message() -> Text` форматирует человекочитаемую строку диагностики.

| Вариант | Поля | Значение |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Запрошенный путь `BuildAssets` не существует |
| `AssetReadError` | `{ path: Text, reason: Text }` | Ресурс не удалось прочитать или декодировать как UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Синтаксическая ошибка при манипуляции с AST |
| `ParseFailed` | `(List<ParseError>)` | Парсер с восстановлением собрал одну или несколько ошибок разбора |
| `TypeError` | `{ expected: Text, found: Text }` | Несовпадение типов при рефлексии или мета-вычислении |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Стек мета-вызовов превысил настроенный лимит рекурсии |
| `IterationLimit` | `{ count: Int, limit: Int }` | Мета-цикл превысил настроенный бюджет итераций |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Мета-вычислитель превысил свой бюджет памяти |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Мета-выполнение превысило настенный таймаут |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Операция не поддерживается в активном контексте |
| `CacheError` | `{ key: Text, reason: Text }` | Сбой сериализации или поиска в кэше `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Ошибка рефлексивного поиска метода |
| `Other` | `{ message: Text }` | Неклассифицированная мета-ошибка |

### Лимиты ресурсов и константы версий по умолчанию {#default-resource-limits-and-version-constants}

| Константа | Тип | Значение по умолчанию |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 МиБ) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 секунд) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Специализированные мета-подмодули {#specialized-meta-submodules}

### Рекомендательные атрибуты классификации оснований (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Этот модуль разбирает пять рекомендательных атрибутов с помощью обычных функций
Verum без расширения базовой грамматики. Каждая функция `parse_*` проверяет
`&Attribute` и возвращает `Maybe<T>` при совпадении или `Maybe.None` при
некорректном вводе.

:::note{title="Рекомендательные классификаторы и вычислительные свойства"}
Verum отслеживает побочные эффекты на этапе компиляции с помощью
**вычислительных свойств** (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) —
в Verum нет алгебраических эффектов. Атрибут `@effect(<kind>)`, разбираемый в
`core.meta.diakrisis_attrs`, является рекомендательным классификатором оснований
(метаданными категории Клейсли), не изменяющим диспетчеризацию компилятора.
:::

| Синтаксис атрибута | Парсер и тип возврата | Допустимые аргументы |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Один позиционный идентификатор, разбираемый без учёта регистра функцией `DiakrisisEffectKind.from_ident` (псевдоним `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Один позиционный аргумент, дающий `InfinityLevel`: неотрицательное целое `Finite(n)`, `omega` (`Omega`) или `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Именованные аргументы в произвольном порядке: `epsilon` (строка) и `depth` (неотрицательное `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Ноль аргументов |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Ноль аргументов (по умолчанию `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), одно позиционное неотрицательное `Int` или именованный аргумент `bound = <int>` |

### Гигиена фреймворков и инстанциаций (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Обеспечивает структурные правила гигиены для объявлений `@framework(...)` и
`@enact(epsilon = "...")`. Реэкспортируется в `core.meta.*`.

| Правило | Функция | Серьёзность | Политика |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Отклоняет имена публичных аксиом, начинающиеся с брендовых префиксов корпусов (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, без учёта регистра); ссылки на корпуса должны указываться в `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Принимает имена примитивов (`ε_*`, `epsilon_*`) или ординальные строки из цифр, `+`, `ω`, `Ω`, `·`, `²` без начальных/конечных/смежных операторов и только с отдельно стоящим `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Допускает не более одного кандидата мета-классификатора в `MetaClassifierTally` (`meta_classifier_tally_new()`); два и более вызывают ошибку |

Пакетная точка входа: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Вспомогательные типы:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Метапрограммирование тактик (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

В отличие от `core.meta.quote` (который оперирует потоками токенов AST
компилятора), `core.meta.tactic` определяет абстрактную алгебру термов
метапрограммирования `MetaTerm` для моделирования и нормализации комбинаторов
тактик в виде данных Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Категория | Функции |
|---|---|
| Умные конструкторы | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Предикаты | `is_meta_value(t)` (`true` для `Quote` и `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Нормализация | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` в голове), `meta_normalise(t)` (идемпотентное восходящее β-сокращение и устранение `Seq`, когда `first` редуцируется к значению) |

Диспетчеризация внешнего элаборатора `Custom` и кэширование целей `Reflect`
выполняются ядром анализатора и в этом чистом поверхностном модуле остаются
невычисленными.

### Экспериментальный оракул доказательств (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Экспериментально — недоверенный генератор кандидатов"}
`core.meta.oracle` является экспериментальным и защищён флагом функциональности.
Внешнему оракулу **никогда не доверяют**: каждый предложенный им терм-кандидат
доказательства должен пройти проверку типов Verum и конвейер верификации SMT
перед принятием.
:::

| Элемент | Описание |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Пресеты и константы | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 кандидата, 5 с), `aggressive_oracle_config()` (0.4, 16 кандидатов, 30 с) |
| Типы ответов | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Вспомогательные фильтры | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Статус соответствия {#conformance-status}

| Подмодуль | Статус | Набор соответствия и охват |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — варианты `MetaError`, константы лимитов по умолчанию, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, удобные построители |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — типы данных и перечисления диагностики/поиска (реализации контекстов предоставляются компилятором) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — перечисления данных рефлексии, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — все пять парсеров рекомендательных атрибутов и пути отклонения |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — правила R1–R3 и пакетный запуск |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — конструкторы `MetaTerm`, β-сокращение и нормализация |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` и фильтры по уверенности |

## См. также {#see-also}

- **[Язык → обзор метапрограммирования](/ru/docs/language/meta/overview)** — руководство пользователя по `meta fn` и вычислениям на этапе компиляции.
- **[Язык → quote и гигиена](/ru/docs/language/meta/quote-and-hygiene)** — семантика гигиены и шаблоны цитирования.
- **[Язык → поэтапная генерация](/ru/docs/language/meta/staging)** — N-уровневое поэтапное метапрограммирование и согласованность этапов.
- **[Язык → атрибуты](/ru/docs/language/attributes)** — встроенные `@`-атрибуты и вычисление `@cfg`.
- **[Справочник → мета-функции](/ru/docs/reference/meta-functions)** — канонический реестр мета-функций `@name(...)` в позиции выражения.
- **[Справочник → тактики](/ru/docs/reference/tactics)** — зарегистрированные тактики, на которые нацелен `MetaTerm.Custom`.
- **[Stdlib → proof](/ru/docs/stdlib/proof)** — пакеты с доказательствами, рефлексия уточнений и комбинаторы тактик.
- **[Stdlib → context](/ru/docs/stdlib/context)** — контексты внедрения зависимостей во время выполнения.
