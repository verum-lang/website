---
sidebar_position: 1
title: Метапрограммирование
description: 'Система метапрограммирования Verum — единый язык для времени компиляции и времени выполнения, объединяющий атрибуты, derive-макросы, макросы, квазицитирование (quote), обработчики литералов и рефлексию времени компиляции.'
locale: "ru"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/ru/docs/language/meta/overview"
---

# Метапрограммирование {#metaprogramming}

Метапрограммирование в Verum — это не отдельный диалект. **Язык, который вы
используете во время компиляции, — это тот же язык, который вы используете во
время выполнения**, с той же системой типов, разрешением модулей, системой
контекстов и инструментарием — выполняемый на более раннем этапе. В синтаксисе
нет разделения на `macro_rules!` и процедурные макросы и нигде не используется
суффикс `!`.

Эта страница служит картой подсистемы. Каждая синтаксическая форма времени
компиляции в Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`,
`sql#"..."`, `f"..."`, `meta fn` и `quote { ... }` — обрабатывается через
описанные здесь механизмы.

Вычисление времени компиляции поддерживает подмножество форм выражений; принятие
синтаксиса парсером само по себе не означает поддержку вычислителем. Круглые
скобки сохраняют вычисление. Неподдерживаемое вычисление порождает диагностику,
а не неявное цитирование: используйте `quote { ... }`, когда результатом должен
быть синтаксис, а не вычисленное значение. Метаобъявления с неинстанцированными
обобщёнными параметрами не выполняются лишь потому, что у них нет параметров
значений.

## Быстрый старт {#quick-start}

Вычислите функцию `@const` во время компиляции для заполнения элемента `const`
и получите метаданные исходного файла времени компиляции с помощью `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Что даёт Verum времени компиляции {#what-compile-time-verum-gives-you}

Четыре возможности в порядке возрастания выразительности:

1. **Вычисление времени компиляции** — `@const`, свёртка констант и чистые
   вычисления во время компиляции. Значения вычисляются при компиляции и
   подставляются в результат.
2. **Генерация кода** — derive-макросы (`@derive`), пользовательские
   derive-макросы (`@derive_macro`), преобразования атрибутов, функциоподобные
   `meta fn` и декларативные правила `meta`.
3. **Рефлексия времени компиляции** — инспекция типов, полей, вариантов,
   протоколов, атрибутов, метаданных проекта и зависимостей модулей через
   типизированные метаконтексты.
4. **Расширение литералов** — тегированные литералы (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) и обработчики безопасной интерполяции
   (`@interpolation_handler`).

Все четыре возможности выполняются в детерминированной изолированной песочнице
времени компиляции с явными требованиями к возможностям, объявляемыми через то
же предложение `using [...]`, что и для контекстов времени выполнения.

## Ментальная модель на одной схеме {#mental-model-in-one-picture}

```text
исходный код (.vr)
    │
    │  проход 1: разбор каждого файла, регистрация элементов и метаобработчиков
    ▼
метареестр     ────────┐
    │                  │
    │  проход 2:       │  обработчики запускаются с:
    │  раскрытие       │  • полными метаданными типов
    │  макросов        │  • потоком токенов / входом AST
    │                  │  • контекстом гигиены
    │  ◄───────────────┘
    ▼
раскрытое AST
    │
    │  проход 3: проверка типов, CBGR, система контекстов, верификация
    ▼
байткод VBC → интерпретатор / AOT
```

Многопроходная архитектура решает проблему «курицы и яйца»: макросам нужны
объявления для инспекции, тогда как проверке типов нужны уже раскрытые макросы.
Регистрируя объявления во всех модулях до раскрытия, оба прохода видят
согласованную программу. См. [Модель компиляции](./compilation-model).

## Поверхностные формы с первого взгляда {#the-surface-forms-at-a-glance}

### Атрибуты — аннотации времени компиляции {#attributes-compile-time-annotations}

Каждая конструкция с префиксом `@` в позиции объявления является атрибутом,
проверяемым по реестру атрибутов компилятора:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — синтезирует `implement P for T`. Список derive-макросов,
  раскрываемых на обычном пути компиляции исходного кода, см. в
  [Derive-макросы](./derives).
- `@verify(strategy)` — выбирает стратегию верификации для элемента.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  управляет размещением типа в памяти.
- `@cfg(predicate)` — условная компиляция для элементов, методов, полей,
  вариантов и блоков.
- `@differentiable(wrt = "...")` — автоматическое дифференцирование.
- `@specialize` — специализация реализации протокола.

Полный список см. в разделах [Атрибуты](/ru/docs/language/attributes) и
[Реестр атрибутов](/ru/docs/reference/attribute-registry).

### `meta fn` — функция времени компиляции {#meta-fn-the-compile-time-function}

`meta fn` — это чистая функция времени компиляции. Она использует обычный
синтаксис Verum для параметров, ограничений обобщений, уточнений и метаконтекстов
`using [...]` и обычно возвращает `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

`meta fn` выполняется на этапе 1 (во время компиляции) внутри
[метапесочницы](./compilation-model#the-meta-sandbox).

### `quote { ... }` — структурированное построение кода {#quote-structured-code-construction}

`quote { ... }` строит `TokenStream` непосредственно из синтаксиса Verum, где
операторы сплайсинга подставляют значения времени компиляции:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` выполняет сплайсинг значения в цитируемый синтаксис. О программном
  конструировании из имён, литералов и потоков см.
  [Построение потоков токенов](./quote-and-hygiene#building-token-streams).
- `$var` — краткая запись для `${var}` на идентификаторе.
- `$[for x in xs { ... }]` повторяет шаблон токенов по последовательности.
- `$(stage N){ expr }` вычисляет `expr` на этапе `N` и выполняет сплайсинг
  результата.
- `$$var` пересекает границу этапа внутри вложенных цитирований (см.
  [Поэтапное цитирование](./staging)).
- `lift(value)` поднимает значение времени компиляции в токены на текущем этапе.

Полный справочник: [Квазицитирование и гигиена](./quote-and-hygiene).

### Потоки токенов и рефлексия {#token-streams-and-reflection}

Когда метафункции требуется напрямую инспектировать токены или метаданные типов,
она использует `TokenStream` / `TokenTree` / `Token` из `core.meta.token`,
непрозрачные дескрипторы AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
`Pattern`, `Statement`, `MetaBlock`) через `AstAccess` и записи рефлексии
(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) из
`core.meta.reflection`. См. [API потоков токенов](./token-api).

### Обработчики литералов {#literal-handlers}

Тегированные литералы (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`,
`sh#"..."`) назначают номинальные типы предметной области в `verum_types` и
сочетаются с парсерами времени компиляции в `LiteralRegistry` (вызываемом на
фазе `MacroExpansionPhase` в `verum_compiler::api::compile_with_config`). В
стандартном CLI-конвейере `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) валидация содержимого через `LiteralRegistry` не запускается —
`json#` и `sh#` проходят базовые структурные проверки на этапе разбора, а
`sh#` напрямую понижается в `ShellCommand.new(...)`. Пользовательские
обработчики объявляются с помощью `@tagged_literal("tag")` и
`@interpolation_handler("name")`. См.
[Тегированные литералы](/ru/docs/language/tagged-literals) и
[Обработчики литералов](./literal-handlers).

### Четыре вида макросов {#the-four-macro-kinds}

Verum организует генерацию синтаксиса времени компиляции в четыре
поверхностные формы (см. [Виды макросов](./macro-kinds)):

- **Derive** — `@derive(P)` на объявлении типа; порождает блоки `implement`.
- **Атрибутивный** — `@name(args)` на элементе; инспектирует или преобразует
  объявления.
- **Функциоподобный** — `@name(args)` / `@name[...]` / `@name{...}` в позиции
  выражения или инструкции, с префиксом `@` (никогда `!`).
- **Декларативный** — переписывание по правилам `meta name(x: expr) { pattern => expr }`
  (`grammar/verum.ebnf` `meta_def`).

## Четырнадцать контекстов времени компиляции {#the-fourteen-compile-time-contexts}

Каждая метафункция объявляет свои возможности времени компиляции через
`using [...]`. В `core.meta.contexts` определены четырнадцать метаконтекстов:

| Контекст | Основная роль |
|----------|---------------|
| `TypeInfo` | Рефлексия типов — имена, поля, варианты, обобщения, протоколы, размещение в памяти |
| `AstAccess` | Разбор потоков токенов в дескрипторы AST, обход AST, форматирование, диапазоны |
| `CompileDiag` | Ошибки, предупреждения, примечания, подсказки и структурированные построители диагностики |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Чтение файлов в пределах проекта (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Конфигурация сборки, версия компилятора, активные ограничения ресурсов песочницы |
| `MacroState` | Межвызовное кэширование (`cache_get`, `cache_set`, `memo`) и отслеживание зависимостей |
| `SourceMap` | Отслеживание происхождения и сопоставление диапазонов для сгенерированного кода |
| `StageInfo` | Текущий этап, целевой этап цитирования, цепочка генерации, поэтапные лимиты |
| `ProjectInfo` | Метаданные манифеста кога (`cog`), зависимости, включённые фичи, целевой триплет |
| `CodeSearch` | Запросы по кодовой базе: функции, типы, использования и модули |
| `Schema` | Структурная валидация сгенерированных `TokenStream` |
| `DepGraph` | Граф зависимостей модулей, обнаружение циклов, топологический порядок |
| `MetaBench` | Замеры времени компиляции, использования памяти и счётчики |

Стандартные группы контекстов (также в `core.meta.contexts`) объединяют частые
подмножества:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
и `MetaFull`. Подробности API находятся в **[stdlib → meta](/ru/docs/stdlib/meta)**.

## Гигиена в одном предложении {#hygiene-in-one-sentence}

Идентификаторы, введённые внутри `quote { ... }`, не могут случайно захватить
связывания вызывающего кода, а идентификаторы, подставленные в цитату через
сплайсинг, сохраняют свои исходные метки области видимости. См.
[Квазицитирование и гигиена](./quote-and-hygiene).

## Поэтапное выполнение в одном абзаце {#staging-in-one-paragraph}

Обычная `meta fn` выполняется на этапе 1; `quote { ... }` или `quote(0) { ... }`
внутри неё порождает код времени выполнения этапа 0. Когда нужна функция
времени компиляции, порождающая другую функцию времени компиляции, пишите
`meta(2) fn` с `quote(1) { ... }` (целевой этап всегда строго меньше текущего).
Межэтапные значения передаются через `lift(value)` или `$(stage N){ expr }`.
См. [Поэтапное цитирование](./staging).

## Метапесочница в одном абзаце {#the-meta-sandbox-in-one-paragraph}

Каждая `meta fn` выполняется в детерминированной песочнице, запрещающей сетевой
ввод-вывод, часы, случайность, порождение процессов, код `unsafe` и изменяемые
глобальные переменные. Единственный разрешённый доступ к файловой системе —
чтение файлов только для чтения в пределах проекта через `BuildAssets`. Это
сохраняет компиляцию чистой функцией её входных данных, обеспечивая
воспроизводимые сборки и инкрементальное кэширование. См.
[Модель компиляции → песочница](./compilation-model#the-meta-sandbox).

## Что выбрать для задачи {#when-to-reach-for-what}

| Задача | Инструмент |
|--------|------------|
| Добавить `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` или `Default` | `@derive(...)` |
| Определить пользовательский обработчик derive | `@derive_macro("Name")` на `meta fn` |
| Встроить вычисление времени компиляции в константу | `@const(expr)` или `meta fn` |
| Записать типизированный по предметной области литерал SQL, regex, JSON, URI или оболочки | Встроенный тегированный литерал (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Добавить предметно-ориентированный тегированный литерал | `@tagged_literal("tag")` на `meta fn` |
| Автоматически экранировать интерполированные значения | `@interpolation_handler("name")` на `meta fn` |
| Преобразовать синтаксис по образцу в более простой синтаксис | Декларативное `meta name(params) { pattern => expr }` |
| Сгенерировать код из файла схемы проекта | `meta fn` с `using [BuildAssets, Schema, CompileDiag]` |
| Породить `meta fn` этапа 1 из генератора этапа 2 | `meta(2) fn`, возвращающая `quote(1) { ... }` |

## Небольшой законченный пример {#a-complete-small-example}

Пользовательский обработчик derive, синтезирующий `to_url_query()` и
`from_url_query()` для типа-записи с использованием `TypeInfo`, `Hygiene` и
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` и `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) находятся в `core.net.url` (`parse_query_map` — локальный
вспомогательный обработчик приложения, разбивающий пары `k=v&...` в
`Map<Text, Text>`). Обратите внимание, что `$[for item in list { ... }]`
принимает простой идентификатор списка (а не `list.iter()`) и раскрывает сырые
закавыченные деревья токенов — вычисляйте идентификаторы этапа 1 (`Token.ident`,
`lift`) до `quote` и подставляйте результирующие потоки токенов в конструкцию
повторения.

:::note{title="Текущий статус раскрытия пользовательских derive-макросов"}

`@derive_macro("Name")` регистрирует обработчики в `MetaRegistry` компилятора на
проходе 1. На обычном пути компиляции исходного кода встроенные derive-макросы
(`Clone`, `PartialEq`, `Eq`, `Hash`, а также `Ord` и `Default` в сборках
проектов) раскрываются напрямую, тогда как неприменённые имена derive выдают
`W0507`. См. [Выведенные реализации протоколов](./derives).

:::

## Наблюдаемость {#observability}

- Диагностика `CompileDiag` проходит через стандартный конвейер компилятора
  (`verum build`, `verum check`, LSP и CI).
- Метрики времени компиляции и использования памяти доступны программно через
  контекст `MetaBench`.
- Выделенные флаги CLI для дампа раскрытия макросов (`expand-macros`,
  `--show-expansions`) в настоящее время не реализованы в `verum build` или
  `verum check`.

## Дополнительное чтение {#further-reading}

Остальные разделы руководства по метапрограммированию:

- **[Модель компиляции](./compilation-model)** — многопроходный конвейер,
  песочница, гарантии детерминизма и ограничения ресурсов.
- **[Виды макросов](./macro-kinds)** — derive, атрибутивные, функциоподобные и
  декларативные формы.
- **[Квазицитирование и гигиена](./quote-and-hygiene)** — `quote { ... }`,
  операторы сплайсинга, `QuoteBuilder` и гигиена множеств областей видимости.
- **[Поэтапное цитирование](./staging)** — многоэтапные `meta(N)` и `quote(M)`,
  `lift`, `$(stage N){ ... }` и экранирование `$$`.
- **[API потоков токенов](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` и `core.meta.reflection`.
- **[Derive-макросы](./derives)** — поставляемые derive-макросы и точная
  семантика генерируемого кода.
- **[Обработчики литералов](./literal-handlers)** — встроенные тегированные
  литералы, `@tagged_literal` и `@interpolation_handler`.
- **[Диагностика](./error-codes)** — коды ошибок `M0xx`–`M6xx`, `E0410`,
  `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002` и рекомендации
  `MetaLinter`.

И в смежных разделах:

- **[Атрибуты](/ru/docs/language/attributes)** — руководство по использованию
  атрибутов объявлений.
- **[Справочник → метафункции](/ru/docs/reference/meta-functions)** — полный
  реестр функций `@name(...)` в позиции выражения.
- **[Справочник → реестр атрибутов](/ru/docs/reference/attribute-registry)** —
  каждый зарегистрированный атрибут объявления с целевыми конструкциями и
  семантикой.
- **[stdlib → meta](/ru/docs/stdlib/meta)** — поверхность API каждого
  метаконтекста.
- **[Книга рецептов → написание derive](/ru/docs/cookbook/write-a-derive)** —
  практическое пошаговое руководство.
- **[DSL доказательств](/ru/docs/language/proof-dsl)** — интеграция тактик и
  доказательств.
