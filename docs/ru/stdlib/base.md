---
sidebar_position: 1
title: base
description: "Прелюдия Verum — Maybe, Result, Iterator, протоколы операторов, panic, env, ячейки."
status: partial
status_detail: "Наборы тестов соответствия в интерпретаторе проходят по подмодулям core.base (при этом base/env и base/coercion отмечены как complete, а базовые типы как partial в INVENTORY.md); паритет нативного AOT и остаточные граничные случаи для iterator/data/display отслеживаются по каждому подмодулю."
locale: "ru"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/ru/docs/stdlib/base"
---

# `core.base` — Базовые типы и протоколы {#core-base-foundational-types-and-protocols}

`core.base` предоставляет базовый словарь языка, протоколы операторов и возможностей, модель итерации, ячейки внутренней мутабельности, умные указатели, вспомогательные средства паники и утверждений, доступ к окружению, динамические данные JSON, контракты сериализации, логирование, версионирование, сопоставление с шаблоном, комбинаторы повторных попыток и алгоритмы вычисления расстояния между строками.

### Выбор базового примитива {#choosing-a-core-primitive}

| Задача | Тип / Подмодуль | Почему |
|---|---|---|
| Опциональное значение | `Maybe<T>` (`core.prelude`) | Явное наличие (`Some(v)`) или отсутствие (`None`) без нулевых указателей |
| Восстановимая ошибка | `Result<T, E>` (`core.prelude`) | Типизированное распространение ошибок с помощью `?` и `try { ... } recover` |
| Блок в куче с одним владельцем или разделяемый дескриптор | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Детерминированное владение в куче или совместное владение с подсчётом ссылок |
| Однопоточная внутренняя мутабельность | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Контролируемая мутация или ленивая однократная инициализация |
| Динамическое дерево значений JSON | `Data`, `parse_json`, `to_json` (`core.base.data`) | Разбор, построение и обход путей JSON без схемы |
| Повторные попытки, логирование, semver, glob-шаблоны, нечёткий поиск | `core.base.{retry, log, semver, glob, string_distance}` | Утилиты Кольца 2, подключаемые явно через `mount` при необходимости |

## Быстрый старт {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List и assert входят в core.prelude;
    // подмодули более высоких колец, такие как core.base.semver, подключаются явно.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Многокольцевая структура и `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` охватывает четыре кольца зависимостей в `core/rings.toml`:

| Кольцо | Слой | Модули `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (протоколы сериализации без внешних зависимостей) |
| **1** | `platform` | `base.env` (аргументы процесса, переменные окружения, запросы к ОС) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Что core.prelude импортирует автоматически"}
`core.prelude` (определённая встроенно в `core/mod.vr`) **строго курируется** в соответствии с Законом о включении в язык (Language Inclusion Law) — это **не** маска каталога `core.base.*`. Она автоматически вводит в область видимости только то, что требуется грамматике, проверщику типов и `@derive(...)`: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, основные протоколы/диапазоны/конструкторы `iterator` (без имён всех структур адаптеров), `panic`, `memory`, `cell`, `primitives`, `coercion`, а также `Text`, `List`, `Map` и `Set` из их определяющих модулей Кольца 0. Подмодули вне Кольца 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) подключаются явно через `mount` в месте использования.
:::

### Шпаргалка по комбинаторам `Result` и `Maybe` {#result-maybe-cheat-sheet}

| Операция | `Maybe<T>` | `Result<T, E>` | Назначение |
|---|---|---|---|
| Преобразовать внутреннее значение | `m.map(f)` | `r.map(f)` | Применить `f` к `Some`/`Ok`, оставив `None`/`Err` без изменений |
| Преобразовать значение ошибки | — | `r.map_err(f)` | Преобразовать тип ошибки `E` в `E2` |
| Цепочка шагов, способных завершиться неудачей | `m.and_then(f)` | `r.and_then(f)` | `flat_map`, возвращающий другой `Maybe`/`Result` |
| Восстановление с запасным вариантом | `m.or_else(f)` | `r.or_else(f)` | Вычислить замену `Maybe`/`Result` при `None`/`Err` |
| Извлечь со значением по умолчанию | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Получить `T` без паники |
| Мост `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Преобразование между отсутствующим значением и типизированной ошибкой |
| Распространение с ранним выходом | `m?` | `r?` | Пробросить `None` или `Err(e)` во внешнюю функцию |
| Восстановление в области видимости | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Обработать структурированные ошибки в пределах блока |

### Индекс подмодулей {#submodule-index}

| Файл | Кольцо | Содержимое |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Протоколы операторов, сравнения, форматирования, числовых, атомарных и иных возможностей (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, ленивые адаптеры, диапазоны и трансдьюсеры (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, вспомогательные средства сырых указателей и аллокации |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Собственные константы и методы для `Int`, `Float`, `Bool`, `Char`, `Byte` и примитивов фиксированной разрядности |
| `coercion.vr` | 0 | Маркерные протоколы приведения в унификаторе (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Аргументы процесса, переменные окружения (`var`, `set_var`, `VarError`), код завершения, запросы к платформе и стандартные расположения |
| `data.vr` | 2 | Дерево динамических JSON-подобных значений `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, контекстный протокол `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Парсер и компаратор приоритета версий Semantic Versioning 2.0.0 `SemVer` |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, сопоставление диапазонов с поддержкой предрелизов |
| `glob.vr` | 2 | Сопоставление шаблонов в стиле оболочки (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Анализ корекурсивной продуктивности и бисимуляции (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(идентификаторы)* | 2 | Генераторы уникальных идентификаторов (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) находятся в [`core.id`](/ru/docs/stdlib/id). |

## Статус модулей {#module-status}

Каждый модуль `core.base.*` имеет явный статус соответствия, показывающий, что проверено, а что остаётся частичным. Статус представляет собой таблицу истинности по поверхности публичного API модуля, проверяемой в `core-tests/base/<module>/` как под `verum test --interp` (интерпретатор VBC (байткода Verum) Уровня 0), так и под `verum test --aot` (LLVM AOT Уровня 1). Один и тот же исходный файл ОБЯЗАН проходить оба режима — расхождение между интерпретатором и AOT само по себе является ошибкой теста (см. [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests) для описания контракта обнаружения тестов).

| Статус | Значение |
|---|---|
| **complete** | Всё, что требует **stable**, плюс порог покрытия, установленный инвентарём соответствия для высшей оценки: алгебраические законы закреплены property-тестами, межмодульная интеграция со стандартной библиотекой верифицирована, а результаты аудита модуля исправлены или распределены по задачам. Модуль **stable** переходит в **complete** после выполнения этих условий — эти два статуса не синонимы. |
| **stable** | Каждый публичный метод проверен тестами соответствия под `--interp` и `--aot`. Алгебраические законы закреплены исчерпывающими или крупнодоменными property-тестами. Межмодульная интеграция со стандартной библиотекой верифицирована. Безопасно использовать в продакшене. |
| **partial** | Подмножество публичного API прошло тесты соответствия и стабильно. Остальное зафиксировано в `regression_test.vr` через тесты с `@ignore`, закрепляющие конкретные дефекты, которые блокируют покрытие. Неигнорируемая часть API безопасна; всё остальное задокументировано по каждому модулю в разделе «Open defects» (открытые дефекты). |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки / уровня языка (переназначение идентификаторов функций, диспетчеризация методов по умолчанию из архива, отслеживание поколений CBGR для возвращаемого `&Text` и т. д.). Тесты публичного API не проходят — существуют только регрессионные тесты с `@ignore`, фиксирующие форму ошибок. Избегайте использования в продакшене до повышения статуса. |
| **undocumented** | Документация в этом справочнике является авторитетной, но модуль не проведён через набор тестов соответствия `core-tests/`. Эта страница представляет собой снимок исходного кода по принципу «наилучшего приближения»; она может расходиться с поведением во время выполнения. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одна запись в этой строке не является измерением. Отличие от **undocumented**: модуль ВКЛЮЧЁН в `core-tests/`, но с момента проверки живучести, которая начала требовать записи результата, ни один результат зафиксирован не был. |

| Модуль | Статус | Набор тестов соответствия |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — модульный, property- и интеграционный наборы проходят под `--interp`. `Maybe<T>` реализует `Deref`, а голое `None` разрешается по ожидаемому типу, а не по первому зарегистрированному родителю. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — модульный, property-, интеграционный наборы, а также наборы для `try`-блоков и `Try`-протокола проходят под `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — диспетчер встраивает `Int.cmp`, `Float.cmp` (NaN сравнивается как Equal), `Bool.cmp` (false &lt; true) и `Text.cmp`. Сравнения через ссылку — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — проходят тем же путём, что и сравнения значений. `f"{x}"` маршрутизируется через пользовательскую реализацию `implement Display for T`, когда она существует. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — модульный, property-, интеграционный и протоколо-независимый наборы проходят под `--interp`, охватывая `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` и от `Add` до `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — базовый, property-, интеграционный, протоколо-независимый и регрессионный наборы проходят под `--interp`; модульный набор сохраняет задокументированный список отложенных случаев. **Трансдьюсеры работают сквозным образом:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` и `.compose2` работают через `.transduce(…)`, а `.take`, `.drop`, `.drop_while` и `.dedupe` — через `.transduce_stateful(…)`. `Range.reduce_with` работает напрямую; **ограничение:** `reduce_with` для межмодульных получателей `Iterator` (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) требует промежуточного адаптера (например, `.map`, `.take`, `.rev` или `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` и `LazyCell` проходят под `--interp`. Разыменование стража `RefCell` (`*rc.borrow()`) и `LazyCell` (`*cell`) возвращает внутреннее значение напрямую; вызов методов внутреннего значения через страж `Ref` / `RefMut` требует явного разыменования `*`. |
| `memory.vr`          | **partial** | Интерпретатор и нативный бэкенд проверяют конструирование `Heap<T>`, заимствование и мутацию полезной нагрузки, прямую передачу владения и уничтожение. [Тесты жизненного цикла Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Набор тестов соответствия памяти](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая `panic`, `abort`, `exit`, `unreachable`, `todo`, семейство `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` и `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая аргументы процесса (`args`, `arg`, `args_count`), переменные окружения (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), вспомогательные функции кода завершения и стандартные каталоги (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая семивариантный АТД `Data` (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` и обход путей. Разрешение методов на возвращаемом значении цепочки `.new().set(...).build()` остаётся частичным; при необходимости связывайте построенное значение `Data` с типизированной локальной переменной. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая фабрики `SerdeError`, `SerdeResult<T>` и протоколы `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Полные циклы сериализации форматов проверяются в `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, сравнение на равенство и форматирование проходят; форматирование полезных нагрузок вариантов и диспетчеризация форматеров `Display`/`Debug` через `f"{...}"` остаются частичными. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая `LogLevel` (`Trace`..`Error`), конструкторы `level_*()`, `LogRecord`, `LogRecordBuilder` и `NullLogger`. Прямой доступ к полям возвращаемого значения цепочки `LogRecordBuilder.new()...build()` остаётся частичным; сначала связывайте построенную запись с типизированной локальной переменной. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая `CorecursiveCall`, `ProductivityResult`, `Observation` и `ObservationTrace`. Прямой доступ к вложенному полю через `t.steps[i].payload` требует сначала связать `t.steps[i]` с типизированной локальной переменной. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, семейства `wrapping_*` и `saturating_*`, а также числовые константы (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) проходят. Метод, вызванный на приведённом получателе, `(n as Byte).count_ones()`, сохраняет семантику типа приведения. **Ограничения:** паритет преобразования порядка байтов в AOT регулируется [ограничениями преобразования байтов](/ru/docs/stdlib/intrinsics#byte-conversion-limitations); распространение ширины через `saturating_add` для целых фиксированной ширины и свёртка приведений через `let` остаются частичными. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая `compile`, `compile_with` и `GlobPattern.matches_path` для `*`, `**`, `?`, символьных классов (`[abc]`, `[a-z]`, `[!abc]`), экранирования и режимов чувствительности к регистру. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — модульный, property- и интеграционный наборы проходят под `--interp`, охватывая маркерные протоколы `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` и `BytewiseFfi`, а также решётку приведения числовых типов и типов-обёрток. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — модульный, property-, интеграционный, прелюдийный и регрессионный наборы проходят под `--interp`, охватывая реэкспорты прелюдии (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), псевдонимы типов (`Byte`, `Bytes`, `TextResult`), константы версий и доступность `Eq`/`Ord`/`Clone`. Известные ограничения: включающий диапазон `(1..=10).sum()` и семантика сброса `take(&mut x)` остаются частичными. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — модульный, property-, интеграционный и регрессионный наборы проходят под `--interp`, охватывая полное и ограниченное расстояние Левенштейна, сходство Джаро и Джаро — Винклера, а также `closest_text` / `closest_n`. Прямой доступ к компонентам кортежа через `List<(Text, Int)>[i].0` требует предварительной деструктуризации через типизированную локальную переменную. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Сравнение версий](#semver-semantic-versioning-2-0-0) и доступ к их компонентам только для чтения. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Требования к версиям](#version-requirements) для публикации и расширенные выражения. `SemVerConstraint.Comparator` сохраняет сведения о пропущенных компонентах. |
| `retry.vr`           | **partial** | [Тесты соответствия retry](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Вспомогательные функции повторных попыток возвращают первый успех или ошибку той попытки, которая остановила операцию. Типы ошибок могут использоваться без реализации `Clone`. |

Таблица статусов отражает текущее покрытие соответствия во время выполнения, тогда как метаданные исходного кода каждого модуля (`lifecycle: Lifecycle.Definition`) фиксируют его жизненный цикл объявления в стандартной библиотеке. Ориентируйтесь на таблицу выше для оценки текущего покрытия бэкендов.

## Повторные попытки с задержкой (`core.base.retry`) {#retry-behavior}

Кольцо 2 (`data`). Подключается явно через `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // индекс попытки с 0
}
```

| Вариант | Формула задержки (миллисекунды) |
|---|---|
| `None` / `Immediate` | `0` (без ожидания между попытками) |
| `Linear { delay_ms }` | Константа `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | экспоненциальная задержка `2.0^attempt` с коэффициентом джиттера `0.5`, ограниченная `max_ms` |

### `RetryOptions<E>` и комбинаторы {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

Аргумент `max_attempts` включает первый вызов и должен быть не меньше единицы (проверяется утверждением на входе). `retry_with_strategy` вызывает `should_retry` со ссылкой на текущую ошибку, когда доступна ещё одна попытка. Ложный результат немедленно возвращает эту ошибку без ожидания. Истинный результат приостанавливается на `delay_for_attempt(attempt)` миллисекунд (начиная с индекса попытки `0`) и вызывает операцию снова. При последней неудачной попытке вспомогательная функция возвращает ошибку этой попытки напрямую; типу `E` не требуется реализация `Clone`.

Нативная компиляция операции повторной попытки может завершиться сбоем, если компилятор теряет соглашение о вызовах обратного вызова при специализации.

## Трассы наблюдений {#observation-traces}

`ObservationTrace.prefix(n)` возвращает владеющую трассу, содержащую до первых `n` наблюдений. Каждое выбранное наблюдение имеет собственную метку и текст полезной нагрузки. Исходную трассу можно читать повторно или вывести из области видимости, пока префикс продолжает использоваться. Префикс нулевой длины не содержит наблюдений.

## Поверхность диспетчеризации методов {#method-dispatch-surface}

Поток диспетчеризации методов в интерпретаторе объединяет несколько механизмов — каждый обеспечивает отдельный класс поведения, на которое опирается пользовательский код. Понимание того, какой механизм срабатывает в конкретной точке вызова, помогает сузить диагностику «method not found» («метод не найден»).

| Уровень | Что диспетчеризует | Пример |
|---|---|---|
| **Объявленное числовое тело** | Точно разрешённый числовой метод с исходным телом сохраняет контракт своего объявления до примитивной диспетчеризации по ширине. | `USize` и `UInt64` могут объявлять разные возвращаемые типы для одного и того же имени метода. |
| **Встраивание Уровня 0** | Встроенные примитивные методы (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...), обрабатываемые интерпретатором, когда ни одно выбранное числовое исходное тело не имеет приоритета. | `42.cmp(&43) == Less` |
| **Квалифицированный поиск по типу получателя** | `<TypeName>.<method>` по таблице функций; использует TypeId заголовка кучи получателя для восстановления имени типа. | `MyError.message(&err)` |
| **Откат встроенного TypeId → каноническое имя** | Когда получатель несёт жёстко заданный встроенный TypeId (Range/List/Map/Set/Maybe/Result/...), но в `self.types` нет `TypeDescriptor`, диспетчер сопоставляет TypeId каноническому имени (`Range` для `TypeId(517)` и т. п.) и повторяет поиск. | `range.collect()`, где `range` имеет `TypeId` диапазона |
| **Переопределение типа получателя (несоответствие квалификации)** | Когда кодогенерация порождает `T.method`, но во время выполнения получатель фактически имеет другой тип (дрейф псевдонимов/вывода типов), диспетчер повторяет поиск с `<actual>.<bare>`. | `r.is_err()`, сгенерированный как `Text.is_err` на получателе `Result` |
| **Откат к методу по умолчанию протокола** | Обходит `TypeDescriptor.protocols` получателя; для каждой реализации пробует тело по умолчанию протокола (`<ProtocolName>.<method>`). | `err.message()` на пользовательском `MyError`, который делает `implement ErrorProtocol` без переопределения `message` |
| **Авторазыменование по протоколу Deref** | Когда диспетчеризация метода на получателе в куче не удаётся, обходит цепочку Deref (с ограниченной глубиной 4), вызывая `deref()` для разворачивания внутренних значений, а затем повторяет диспетчеризацию по квалифицированному имени. | `refmut.push(item)` на `RefMut<List<T>>` |
| **Перезапись `.into()` с учётом целевого типа** | На этапе кодогенерации `let x: T = expr.into()` переписывается в `T.from(expr)`, если `T.from` существует в таблице функций. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Уникальное совпадение по голому суффиксу** | Крайнее средство, когда метод с голым именем уникален в таблице функций (единственная функция, оканчивающаяся на `.<name>`); пропускается при неоднозначности. | неквалифицированный `it.next()`, разрешающийся в единственный `*.next` |

Разрядность хранения числового типа не выбирает объявление его метода. Например, `USize.to_be_bytes` объявляет `List<Byte>`, тогда как `UInt64.to_be_bytes` объявляет `[Byte; 8]`. Предварительное объявление без исходного тела сохраняет существующий встроенный откат. Эти правила объявлений сохраняют контракт возвращаемого значения каждого выбранного вызова. Проверки LLVM/JIT для исходного кода и декодированного байткода охватывают как расширяемые списки, так и упакованные фиксированные массивы; обычная поддержка AOT остаётся подчинена [ограничениям преобразования байтов](/ru/docs/stdlib/intrinsics#byte-conversion-limitations).

Таблица подытоживает механизмы диспетчеризации; их порядок также зависит от получателя и вызова, выбранного компилятором. Методы по умолчанию протоколов и перенаправление Deref обрабатывают неразрешённые вызовы. Диагностика «method not found» может указывать на то, что требуемый модуль не загружен, реализация протокола отсутствует или имя вызова расходится с архивированным объявлением.

---

## `Maybe<T>` — опциональное значение {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Эквивалент `Option` в Verum. Используется везде, где значение может отсутствовать.

### Конструирование {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // или "42".try_to_int()
```

### Инспекция {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // требует T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Извлечение {#unwrapping}

```verum
m.unwrap()                 // паникует, если None
m.expect("must exist")     // паникует с сообщением
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // требует T: Default
```

Если `Maybe<&T>` содержит ссылку, `expect` возвращает эту ссылку. Время её жизни определяется хранимым значением; `expect` помечает параметр сообщения как `@noescape msg: &Text`, поэтому локальный `Text` с текстом ошибки может выйти из области видимости до того, как вызывающая сторона воспользуется возвращённой ссылкой.

### Преобразование {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | монадическое связывание (также доступен псевдоним `flat_map`) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Отсутствие любого из слоёв даёт `None`. |

### Комбинирование {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // исключающее ИЛИ: Some/None или None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Взаимодействие с Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Мутация {#mutating}

```verum
m.take()                       // -> Maybe<T>, оставляет *self = None
m.replace(value)               // -> Maybe<T>, устанавливает *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Сохранённая ссылка сохраняет свой исходный объект-адресат после `take()`. Если вы поместите аффинный ресурс обратно в слот, уничтожение `Maybe` вызовет деструктор этого ресурса один раз.

### Итерация {#iteration}

```verum
for x in m.iter() { ... }       // 0 или 1 элемент
for x in m.iter_mut() { ... }
```

### Вспомогательные функции уровня модуля {#module-level-helpers}

`collect_maybe` потребляет `ConsumingIterator<Item = Maybe<T>>`. Она возвращает `None` на первом отсутствующем элементе. Пустой курсор возвращает `Some` с пустым списком. `flatten_maybe_iter` потребляет такой же курсор до исчерпания, пропускает отсутствующие элементы и сохраняет порядок присутствующих значений. Передайте `items.into_iter()`, чтобы передать список любой из этих функций.

`flatten_maybe(&items)` заимствует `List<Maybe<T>>` и клонирует каждый присутствующий элемент в выходной список. Требует `T: Clone`.

### Оператор `?` {#operator}

Вне локального `try` оператор `?` распространяет `None` из ближайшей функции или замыкания, возвращающих `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // досрочно возвращает None
    Maybe.Some(text.slice(0, space))
}
```

### Подводный камень — случайное проглатывание {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` отбрасывает информацию о том, что значение отсутствовало. Когда отсутствие может указывать на ошибку в программе, предпочитайте `expect` (с точным сообщением), чтобы паника несла диагностическую ценность.

---

## `Result<T, E>` — значение с возможной ошибкой {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Канонический тип ошибки. По соглашению `E` является специализированным суммарным типом ошибки (`type ParseError is …`) или, для быстрого кода, `Text`.

### Конструирование {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Инспекция {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Преобразование {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Извлечение {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; паникует при Err |
| `r.unwrap_err()` | T: Debug; паникует при Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; не связывает возвращённые заимствования с `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; не связывает возвращённые заимствования с `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Трансформация {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap на Ok (псевдоним: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap на Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Оба слоя вложенного `Result` должны использовать один и тот же тип ошибки для вызова `flatten()`. Ошибка из любого слоя проходит насквозь без изменений.

### Заимствование и инспекция {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // сквозной проход с побочным эффектом на Ok
r.inspect_err(|e| log(e))  // сквозной проход с побочным эффектом на Err
```

### Итерация {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 элементов на Err, 1 на Ok
for v in r.iter_mut() { ... }
```

### `Error` (лёгкая универсальная ошибка) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Реализует `Debug + Display + Describable + Eq + Clone`. Полезна до введения типизированной иерархии ошибок. Замените её специализированным типом-суммой ошибки (`type MyError is | NotFound | Timeout(Duration)`), как только режимы отказов стабилизируются.

### Оператор `?` {#operator-1}

В функции или замыкании, возвращающем `Result<_, E>`, оператор `?` извлекает значение `Ok` либо, вне локального `try`, досрочно возвращает ошибку. Операнд с типом ошибки `F` требует `E: From<F>`, когда необходимо преобразование; возвращаемая ошибка равна `E.from(error)`. Подсказки типов для полей записи и других выражений не меняют тип возвращаемого значения объемлющего вызываемого объекта.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Подводный камень — `unwrap` в библиотеках {#pitfall-unwrap-in-libraries}

`unwrap` подходит для тестов и прототипов. В библиотечном коде предпочитайте `?` и позволяйте вызывающей стороне принимать решение. `expect("invariant: …")` допустим, когда вы можете чётко сформулировать, почему паника — единственная разумная реакция.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Результат `cmp`. Примитивы полного порядка.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // лексикографическая цепочка
o.then_with(|| compute())   // ленивая цепочка
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // разбор из -1/0/1
```

Идиома лексикографического сравнения:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` и `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Протокол, стоящий за `?`. Вы редко пишете его напрямую, но он обеспечивает работу пользовательских типов с ранним возвратом:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` отделяет успешный результат от остатка ошибки (residual). Для раннего возврата тип возвращаемого значения ближайшей объемлющей функции или замыкания должен предоставлять соответствующее преобразование `FromResidual`. Реализация `Try` только для операнда такого преобразования не даёт.

Стандартная библиотека объявляет эти преобразования ошибок в [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) и [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Операнд | Тип возврата вызываемого объекта | Распространяемый сбой | Требуемое ограничение |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; ошибка отбрасывается | — |

Блок `try` в том же вызываемом объекте задаёт локальную границу восстановления. Вложенные замыкания сохраняют собственный тип возвращаемого значения и обработчики; они не наследуют область восстановления объемлющего вызываемого объекта. См. [вложенные вызываемые объекты и восстановление](/ru/docs/language/error-handling#nested-callables-and-recovery).
`Never` (псевдоним `!`) — это нижний тип (bottom type); он может быть приведён к любому типу. Возвращается функциями `panic`, `exit`, бесконечными циклами и т. д.

---

## Протоколы операторов {#operator-protocols}

Реализация этих протоколов позволяет вашему типу работать с соответствующим синтаксисом. Из `protocols.vr`:

| Протокол | Синтаксис | Методы |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (маркерный) | расширяет `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (сортируемый) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | хеширование | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | неявное копирование | расширяет `Clone`; только маркер |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | выход из области видимости | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | арифметика | аналогично |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | побитовые | аналогично |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | составное присваивание на месте |
| `Length` | `len(x)`, `is_empty(x)` | протокол длины контейнера + UFCS-помощники |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | авторазыменование | `deref(&self) -> &Self.Target` |
| `DerefMut` | мутабельное авторазыменование | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | варианты с возможной ошибкой | с ассоциированным типом `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | заимствование ключа хеша | `borrow(&self) -> &B` |

Присваивание вида `target = source.clone()` проверяет, можно ли отбросить предыдущее значение. Чтобы сохранить владение этим значением, вызовите `core.base.memory.replace(&mut target, replacement)` и используйте результат; прямые вызовы `@intrinsic("replace", slot, replacement)` применяют те же проверки происхождения записи в слот, исключительного изменяемого слота, типизации замены, заимствований вызова, аффинного потребления и происхождения старого значения. Для существующего буфера `Text` вызов `target.clone_from(&source)` повторно использует его аллокацию, если ёмкость достаточна.

Клонирование `TypeId` сохраняет полный 64-битный идентификатор. Оно также удовлетворяет ограничению `Clone` для элементов `List<TypeId>`. Кортежи арности 2, 3 и 4 — `(A, B)`, `(A, B, C)` и `(A, B, C, D)` — реализуют `PartialEq`, `Eq` и `Clone` всякий раз, когда их реализуют все типы компонентов.

### Числовые протоколы {#numeric-protocols}

| Протокол | Родители | Значение |
|---|---|---|
| `Zero` | — | Аддитивная единица: `zero()` и `is_zero()` |
| `One` | — | Мультипликативная единица: `one()` и `is_one()` |
| `Numeric` | `Copy + Sized` | Примитивная целочисленная и вещественная арифметика |
| `SignedNumeric` | `Numeric` | Знаковая арифметика |
| `Integer` | `Numeric` | Целочисленная арифметика, включая 128-битные целые |
| `SignedInteger` | `Integer` | Знаковая целочисленная арифметика |
| `Atomic` | `Copy + Sized` | Представления, допустимые в атомарных операциях |

`Integer` не подразумевает `Atomic`. Обобщённые атомарные арифметические и побитовые операции требуют обоих ограничений: `T: Atomic + Integer`. Поддержка целевой архитектуры остаётся отдельной проверкой: используйте `target_has_atomic<T>()` для выбранной цели выполнения.

### Протоколы возможностей {#capability-protocols}

| Протокол | Значение |
|---|---|
| `Sized` | Явная возможность фиксированного размещения в памяти |
| `Send` | Безопасно перемещать между потоками |
| `Sync` | Безопасно разделять `&Self` между потоками |
| `Unpin` | Не закреплён структурно в памяти |
| `Any` | Идентификация типа во время выполнения через `type_id(&self) -> TypeId` |

`Send` и `Sync` выводятся автоматически; отказаться от них в обобщённых ограничениях можно через `!Send` / `!Sync` (`fn f<T: Send + !Sync>(x: T)`).

Реализации `Sized` объявляются вместе с примитивными типами. Тип-запись не приобретает этот протокол только потому, что её поля имеют известные размеры.

### Протоколы ошибок {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Реализации, предоставляемые стандартной библиотекой {#implementations-the-stdlib-provides}

| Протокол | Для каких типов |
|---|---|
| `Numeric` | все примитивные целые + все `Float*` |
| `Integer` | все примитивные целые |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8-, 16-, 32- и 64-битные примитивные целые, их псевдонимы и `Bool`; исключает 128-битные целые |
| `Hasher` | `DefaultHasher` (на базе FxHash, ядро на `wrapping_mul`) |

Пользовательский `Hasher` реализует `write_byte` для обновления своего состояния и `finish` для чтения хеша. Реализация по умолчанию `write` обрабатывает срез байтов по порядку. Реализация по умолчанию `write_int` подаёт все восемь байтов в порядке little-endian. Пакетная реализация может специализировать `write`, сохраняя результат последовательных вызовов `write_byte`.

### Тройка Display + Debug + Eq — контракт типов ошибок {#the-display-debug-eq-triple-error-type-contract}

Каждый публичный тип стандартной библиотеки, чьё имя оканчивается на `Error` (и каждый тип конечного автомата / статуса / результата, чьи значения пересекают границы модулей), реализует **все три** протокола: `Display`, `Debug` и `Eq`. Этот контракт соблюдается примерно для 280 типов ошибок стандартной библиотеки в модулях async, base, collections, compress, database/{common,sqlite,mysql, postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta, net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}, runtime, security, sys/{common,linux,darwin,windows,signal}, text, time.

Зачем нужны все три:

  * **`Display`** — сообщение для пользователя, направляемое через `print(...)`, `panic(...)`, отрисовщик ошибок, строки логов, тела ошибок сетевых протоколов. Сообщение в нижнем регистре или стиле предложения; без имён внутренних символов, например `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — полезная нагрузка структурированного лога, направляемая через `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, сериализаторы снимков, дампы в стиле gdb. Символьное представление, воспроизводящее исходный конструктор, например `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — дисциплина проверки по образцу: `assert_eq(err, ExpectedKind)` в тестах, `if err == NetworkError.Timeout { … }` в логике повторных попыток, `Set<MyError>` в сценариях дедупликации.

Рецепт по форме типа ошибки (четыре канонических шаблона):

```verum
// Шаблон 1 — Все варианты единичные (без полезной нагрузки). Вспомогательная
// функция tag-int позволяет избежать путаницы path-типов при парном сопоставлении
// для типов с одним вариантом.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Шаблон 2 — Смешанные единичные варианты и варианты с полезной нагрузкой.
// Прямое парное сопоставление с переименованием полей в ветках с нагрузкой;
// общий случай для разных вариантов.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Шаблон 3 — Единичный тип с единственным вариантом. Тривиальный Eq; намеренно
// избегает формы `(SoleVariant, SoleVariant) => true`, которую проверщик типов
// трактует как поиск path-типа по голому имени варианта.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Шаблон 4 — Ошибка в форме записи с несколькими полями. Сравнение каждого поля;
// структурное равенство.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Когда **не** следует добавлять `Eq`:

  * Ошибка оборачивает объект протокола (`Heap<dyn Error>`, `List<Heap<dyn Error>>`). Протокол `Error` намеренно не расширяет `Eq` — сравнение двух объектов протокола через текст `.message()` стало бы утечкой оракула под видом структурного равенства. Отложите реализацию `Eq`, оставив встроенный комментарий с обоснованием.

  * Ошибка несёт полезную нагрузку типа `Span` (или любой другой тип, чья реализация `Eq` нестабильна / зависит от позиции), и структурное сравнение `Span` приводило бы к ложным несовпадениям при повторном разборе. Сравнивайте только содержательные поля и задокументируйте исключение.

---

## `Iterator` и адаптеры {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... более 60 методов по умолчанию
}
```

### Потребляющие методы (терминальные) {#consuming-methods-terminal}

Реализация по умолчанию `collect<C>()` потребляет курсор и вызывает выбранную реализацию `C.from_iter`. Двусторонняя очередь (`Deque`) сохраняет порядок, в котором курсор выдаёт элементы. Например, сбор `12`, `40` и `21` в `Deque<Int>` даст эти значения в том же порядке. Коллекция ссылок может пережить свой курсор, если исходные адресаты остаются живы. Фабрика, сохраняющая элемент, не может вернуть ссылку на поле потреблённого курсора. Фабрика, игнорирующая курсор, может вернуть собственную пустую коллекцию.

`last()` потребляет свой курсор. Пустой курсор возвращает `Maybe.None`. Для списка вида `[8, 13]` вызов `list.iter().last()` возвращает ссылку на последний элемент, `13`. Список должен оставаться живым, пока используется эта ссылка. Пользовательский курсор аналогично может вернуть ссылку, полученную от вызывающей стороны. Ссылка в хранилище, принадлежащее потреблённому курсору, не может пережить этот вызов. Обобщённая функция может пробрасывать эту операцию через границу модуля. Вызывающая сторона должна сохранять живым хранилище, предоставившее последний элемент.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Реализация по умолчанию `fold(initial, step)` возвращает `initial` для пустого курсора. Для каждого элемента она вызывает `step` с текущим аккумулятором и элементом, затем передаёт возвращённое значение в следующий вызов. Следовательно, `fold` может вернуть ссылку из начального аккумулятора, элемента или захваченных замыканием значений. Хранилище, предоставляющее эту ссылку, должно оставаться живым, пока используется результат.

Для курсора типа `OneItem`, выдающего ссылку, предоставленную вызывающей стороной, такая свёртка выбирает последний элемент.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Реализация по умолчанию `reduce(step)` вызывает `next()` один раз. Если курсор пуст, результат — `Maybe.None`. Иначе она передаёт первый элемент и `step` в `fold` курсора и возвращает `Maybe.Some` от результата. Курсор, реализующий собственный `fold`, управляет тем, как объединяются оставшиеся элементы.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Реализация по умолчанию `try_fold(initial, step)` возвращает `Result.Ok(initial)` для пустого курсора. Успешный шаг даёт следующий аккумулятор. При первом `Result.Err` метод немедленно возвращает эту ошибку, не запрашивая следующий элемент. Ошибка может нести ссылку из элемента, если её адресат переживает возвращаемый результат.

Реализация по умолчанию `partition(predicate)` создаёт два аккумулятора через `Default.default()`. Первый аккумулятор получает элементы, удовлетворяющие предикату. Второй получает остальные элементы. Каждый принятый элемент добавляется через `extend_one`.

Реализация по умолчанию `unzip()` создаёт два аккумулятора через `Default.default()`. Для каждой пары она вызывает `extend_one` на левом аккумуляторе с первым значением и на правом аккумуляторе со вторым. Оба аккумулятора получают свои элементы в порядке курсора.

Свободная функция `unzip(cursor)` возвращает два списка. Она напрямую опрашивает курсор и перемещает каждый компонент в соответствующий список во входном порядке. Вызов `cursor.unzip()` использует реализацию, выбранную для этого курсора. Для владеющего курсора списка по парам вида `(Int, &Int)` первый список содержит целые числа, а второй — исходные ссылки. Их адресаты должны оставаться живыми, пока эти ссылки используются.

Реализация по умолчанию `try_collect()` вызывает `extend_one` для каждого элемента `Result.Ok` и возвращает аккумулятор в `Result.Ok`, когда курсор исчерпан. Сбор останавливается на первой ошибке. Её значение возвращается в `Result.Err`.

Реализация по умолчанию `sum()` начинается с `Self.Item.zero()` и складывает каждый элемент по порядку. Реализация по умолчанию `product()` начинается с `Self.Item.one()` и перемножает каждый элемент по порядку. Пустой курсор возвращает соответствующую единицу. Оба метода вызывают `next()` напрямую, включая курсоры, переопределяющие `fold`.

Методы по умолчанию `sum_by(map)` и `product_by(map)` вызывают `map` по одному разу с разделяемой ссылкой на каждый элемент в порядке курсора. Они начинаются с аддитивной или мультипликативной единицы результирующего типа. Для курсора, выдающего `4, 3, 2, 1`, приведённый ниже преобразователь даёт сумму `14` и произведение `120`. Пустой целочисленный курсор даёт `0` и `1` соответственно.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Преобразователь может пробросить ссылку, уже хранящуюся в элементе, если её адресат переживает результат. Ссылка на собственное поле временного элемента не может ускользнуть из вызова. Пользовательский тип-запись аккумулятора, несущий разделяемую ссылку, может вызвать типизированную ошибку разрушения в интерпретаторе во время `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> любой C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (останавливается при первом false)
.any(|x| pred(x))        // -> Bool (останавливается при первом true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Предикат, переданный в `try_find`, заимствует каждый элемент по одному разу во входном порядке. Истинный результат возвращает `Result.Ok(Maybe.Some(item))`. Когда курсор исчерпан, результат равен `Result.Ok(Maybe.None)`. Первая ошибка останавливает поиск. Ошибка может нести ссылку, уже хранящуюся в элементе, пока жива её цель. Компилятор отклоняет ошибку, заимствующую встроенное поле временного элемента, даже если вызывающая сторона читает ошибку немедленно.

Методы поиска одного экстремума возвращают первый элемент с победившим значением или ключом. Пустой курсор возвращает `Maybe.None`. Курсор из одного элемента возвращает этот элемент без вызова компаратора или функции ключа. Для каждого последующего элемента `min_by` и `max_by` передают кандидата первым аргументом, а текущего победителя — вторым. Ключевые методы вычисляют ключ каждого из этих двух элементов для сравнения.

Например, рассмотрим пять записей с ключами `2, 1, 4, 1, 4` в указанном порядке. При обычном порядке этих ключей `min()` возвращает вторую запись, а `max()` — третью. Компаратор, упорядочивающий ключи от большего к меньшему, меняет эти результаты на противоположные. На этих пяти записях компаратор запускается четыре раза.

Курсор может выдавать запись, содержащую ссылку на внешние данные. Метод экстремума может вернуть эту запись, если адресат переживает результат. Проверщик типов отклоняет возврат элемента, заимствующего поле самого потреблённого курсора.

`List<Int>.iter()` выдаёт `&Int`, поэтому функция ключа для такого курсора получает `&&Int`. Разыменуйте дважды, чтобы сравнить целые числа. На списке ниже `low` равен `1`, а `high` равен `3`.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Компаратор для того же курсора принимает два аргумента `&&Int`. Например, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` сравнивает лежащие в основе целые числа и возвращает ссылку внутрь `l`. Список должен пережить эту ссылку.

На двустороннем итераторе `items.rev().fold(initial, combine)` вызывает `items.rfold(initial, combine)`. В обратном направлении `items.rev().rfold(initial, combine)` вызывает `items.fold(initial, combine)`. Обратный итератор передаёт начальное значение и обратный вызов выбранному методу. Для итератора по цифрам `1, 2, 3` со свёртками по умолчанию свёртка обратного итератора с начальным значением `0` и обратным вызовом `|acc, digit| acc * 10 + digit` даёт `321`.

Методы по умолчанию `is_sorted()`, `is_sorted_by(compare)` и `is_sorted_by_key(key)` останавливаются на первой паре с нарушенным порядком. Пустой итератор считается отсортированным. Компаратор получает более ранний элемент первым. Функция ключа запускается для обоих элементов каждой соседней пары, поэтому для входа `1, 3, 2` она видит `1, 3, 3, 2`. Метод по умолчанию `is_partitioned(predicate)` останавливается на первом подходящем элементе, следующем за неподходящим.

Метод по умолчанию `min_max_by_key(f)` сравнивает закэшированные ключи через их метод `Ord.cmp`. При равных ключах сохраняется первый элемент во входном порядке. Для непустого курсора он вызывает `f` дважды на первом элементе и по одному разу на каждом последующем. Пустой курсор не делает вызовов `f`. Любая ссылка в закэшированном ключе должна оставаться действительной, пока курсор продвигается. Для записи с полями `score: &Int` и `serial: Int` ключ, содержащий `reading.score`, сохраняет исходную ссылку. Поиск отклоняет ключ, содержащий `&reading.serial`, поскольку может удерживать этот ключ после уничтожения элемента.

Метод по умолчанию `min_max()` находит оба экстремума за один проход. Для целых чисел `7, 2, 6, 9, 1, 4` он возвращает `Maybe.Some((1, 9))`. Курсор, содержащий только `7`, возвращает `Maybe.Some((7, 7))`, а пустой курсор возвращает `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Методы-адаптеры (ленивые — возвращают новые итераторы) {#adapter-methods-lazy-return-new-iterators}

Конструирование цикла вызывает `clone()` курсора и сохраняет исходный курсор рядом с копией. Курсор может копировать ссылку на внешние данные. Если его `clone` берёт адрес встроенного поля исходного курсора, компилятор отклоняет конструирование. Обобщённый шаг перезапуска не проходит строгую проверку типов при замене активного курсора.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — внешние элементы реализуют IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — выдаёт (Int, Item)
.peekable()                   // PeekableIter — добавляет .peek()
.dedup()                      // DedupIter — удаляет подряд идущие равные
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — сквозной проход с побочным эффектом
.fuse()                       // FuseIter — None остаётся None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — неперекрывающиеся группы до n элементов
.windows(n)                   // WindowsIter — скользящее окно
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — выдаёт (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — останавливается на None
.by_ref()                     // ByRef — итерация без потребления
```

`take_while` отбрасывает первый элемент, не прошедший предикат, и на этом завершается. Он также завершается, если его источник возвращает `Maybe.None`. `skip_while` выдаёт первый элемент, не прошедший предикат, и каждый последующий элемент. Временное завершение во время пропуска оставляет предикат активным.

`successors(first, f)` выдаёт элементы, начиная с `first`. На каждом шаге он вызывает `f` один раз с разделяемой ссылкой на текущий элемент, сохраняет преемника и выдаёт текущий элемент по значению. Пустое начальное значение не порождает элементов. Последующие опросы исчерпанного курсора не вызывают обратный вызов. Уничтожение частично потреблённого курсора уничтожает его ожидающий элемент. Преемник может нести ссылку, уже сохранённую в его предшественнике, пока цель жива.

`dedup()` выдаёт первый элемент каждой серии подряд идущих равных элементов. Он сохраняет клон для сравнения и уничтожает каждый пропущенный элемент. После выдачи элемента нижняя граница размера равна нулю, поскольку каждый оставшийся элемент может оказаться равен сохранённому.

`pairwise()` опрашивает свой источник один раз при конструировании. Каждая пара содержит сохранённый предыдущий элемент и следующий элемент из источника. Курсор сохраняет клон этого следующего элемента для следующей пары. Пустые и одноэлементные источники не порождают пар.

`map_while(f)` завершается при первом пустом результате от источника или обратного вызова. Последующие опросы остаются пустыми и больше никогда не вызывают ни источник, ни обратный вызов.

Когда `chain` достигает конца своего первого курсора при движении вперёд, он уничтожает этот курсор и продолжает со вторым. С конца он сначала опрашивает второй курсор. `fuse` уничтожает свой внутренний курсор при первом пустом опросе с любого конца. Последующие опросы остаются пустыми.

`peekable().peek()` заимствует следующий элемент, а `peek_mut()` позволяет вызывающей стороне изменить его. Повторные вызовы `peek` переиспользуют тот же элемент. Следующий вызов `next()` забирает закэшированный элемент с его текущим значением. Пустой опрос также кэшируется. После того как `next()` доставит этот пустой результат, следующий опрос возобновляет работу нижележащего курсора. Уничтожение адаптера уничтожает любой элемент, всё ещё находящийся в его кэше.

`chunks(n)` перемещает подряд идущие элементы в списки длиной до `n` элементов. Финальная неполная группа выдаётся один раз. После того как источник впервые возвращает `Maybe.None`, курсор остаётся исчерпанным. Размер должен быть положительным.

Используйте `windows(n)` для чтения перекрывающихся групп по `n` элементов из курсора, чей тип элементов реализует `Clone`. Каждое полное окно клонирует свои элементы в новый список. После первого окна каждый новый элемент источника сдвигает окно на одну позицию. Источник короче окна возвращает `Maybe.None`.

`zip_longest(other)` опрашивает два курсора независимо. Как только одна из сторон заканчивается, её место в каждой последующей паре занимает `Maybe.None`. Сцепленный курсор заканчивается, когда завершаются обе стороны.

`step_by(n)` выдаёт первый элемент и уничтожает элементы, которые пропускает между выдачами. `inspect(f)` передаёт каждый выданный элемент во временное заимствование обратному вызову один раз в том порядке, в котором его читает вызывающая сторона. Вызывающая сторона получает тот же элемент после возврата из обратного вызова.

`cloned()` вызывает `Clone.clone` элемента по одному разу для каждой ссылки, выданной с любого конца. Пустой опрос пропускает клонирование. `cycle()` сохраняет клон своего начального курсора. Когда текущий курсор заканчивается, он уничтожает этот курсор и один раз опрашивает свежий клон. Если этот опрос пуст, вызов возвращает `Maybe.None`.

`enumerate().next_back()` считывает точную длину внутреннего курсора перед опросом с конца, включая случай пустого курсора. Чтение с конца сохраняет те же нуль-базированные индексы, что и чтение с начала.

`scan(state, f)` вызывает `f`, когда внутренний курсор выдаёт элемент. Обратный вызов может изменять сохранённое состояние и возвращать `Maybe.None`. Последующий опрос продолжается с обновлённого состояния.

`filter(predicate)` проверяет элементы, пока не найдёт подходящий для выдачи. Предикат получает разделяемую ссылку на каждый посещённый элемент. На двустороннем курсоре `next_back()` проверяет элементы в обратном порядке.

Когда внутренний курсор является двусторонним и имеет точный размер, `take(n).next_back()` выдаёт последний оставшийся элемент среди первых `n` элементов. Перед возвратом он уничтожает все элементы за пределами этого префикса. Если `skip(n)` встречает `Maybe.None` во время пропуска, этот опрос засчитывается в счёт `n`. Последующий вызов продолжает с оставшимся числом пропусков.

`flat_map(f)` читает каждый курсор, возвращённый `f`, по порядку. Обратный вызов запускается по одному разу для каждого достигнутого внешнего элемента. Он читает следующий внешний элемент после того, как текущий внутренний курсор впервые возвращает `Maybe.None`. Если внешний курсор предохранён (`fused`), результирующий курсор также предохранён.

`flatten()` вызывает `into_iter()` на каждом внешнем элементе и выдаёт внутренние элементы по порядку. Первое `Maybe.None` от внутреннего курсора завершает этот курсор. Предохранённый внешний курсор делает выровненный курсор предохранённым, даже если его внутренние курсоры могут возобновляться после `Maybe.None`.

Курсор, возвращаемый `intersperse(separator)`, клонирует сохранённый разделитель по одному разу между каждой парой последовательных элементов. `intersperse_with(make_separator)` вызывает переданную фабрику в тех же позициях. Пустые и одноэлементные входы обходятся без разделителя. Оба адаптера считывают следующий элемент перед выдачей разделителя и сохраняют этот элемент для следующего вызова.

`interleave` читает из первого курсора, затем из второго, чередуя их, пока оба выдают элементы. Когда один курсор исчерпан, второй поставляет оставшиеся элементы. Два предохранённых курсора с одинаковым типом элементов дают предохранённый курсор. Например, чередование `1, 2, 3` с `7` даёт `1, 7, 2, 3`.

### Идиоматичные цепочки {#idiomatic-chains}

```verum
// сумма квадратов нечётных чисел в диапазоне 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// первое простое число > 1000
let p = count_from(1001).find(|n| is_prime(n));

// удалить подряд идущие дубликаты в отсортированном списке и соединить запятыми
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// построить Map<Int, List<Text>>, сгруппированный по длине
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Трансдьюсеры (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Трансдьюсеры компонуют преобразования последовательностей независимо от лежащего в основе источника или аккумулятора, выполняясь за один проход с помощью полиморфных функций шага 2-го ранга (`fn<R>(...)`). Все четыре типа — а также конструкторы `Continue` и `Reduced` — реэкспортируются из `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Методы: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* полиморфное преобразование шага 2-го ранга */ };
public type StatefulTransducer<A, B, S> is { /* начальное состояние + преобразование 2-го ранга с состоянием */ };
```

#### Фабрики трансдьюсеров без состояния и с состоянием (модуль `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Фабрика | Тип результата | Поведение |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Оборачивает пользовательское преобразование шага 2-го ранга. |
| `Transducer.identity()` | `Transducer<A, A>` | Передаёт все элементы без изменений. |
| `Transducer.map(f)` | `Transducer<A, B>` | Применяет `f: fn(A) -> B` к каждому элементу. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Оставляет элементы, для которых `pred(&item)` равно `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Преобразует через `f: fn(A) -> Maybe<B>` и отбрасывает `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Передаёт элементы, пока выполняется `pred(&item)`, затем сигнализирует `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Вызывает `f(&item)`, не изменяя поток. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Компонует `first: Transducer<A, B>`, затем `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Сворачивает `List<Transducer<A, A>>` слева направо. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Выдаёт не более `n` элементов, затем останавливается досрочно. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Пропускает первые `n` элементов. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Пропускает начальные элементы, удовлетворяющие `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Удаляет подряд идущие дубликаты (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Сопоставляет каждому элементу его нуль-базированный индекс. |

Пользовательские трансдьюсеры с состоянием можно создавать через `StatefulTransducer.new(initial, transform)` и распаковывать с помощью `into_parts()`. Выполнение трансдьюсеров через `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (завершается досрочно на `ReduceResult.Reduced`; учтите, что межмодульные получатели `Iterator` в настоящее время требуют промежуточного адаптера перед вызовом `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Подводный камень — повторное использование потреблённого итератора {#pitfall-re-using-a-consumed-iterator}

Итераторы одноразовые, если только они не реализуют `Clone`. Используйте `.by_ref()`, когда хотите потребить только часть итератора и продолжить итерацию позже.

### Конструкторы итераторов и обратный адаптер {#iterator-constructors-and-reverse-adapter}

`core.base` реэкспортирует автономные конструкторы и типы итераторов из
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` и
двусторонний обратный адаптер `Rev`.

---

## Ячейки (внутренняя мутабельность) {#cells-interior-mutability}

### `Cell<T>` — на основе копирования, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // требует T: Clone
c.replace(100);      // возвращает старое значение
c.take();            // возвращает значение, оставляет Default (T: Default)
c.update(|v| v + 1); // применяет функцию на месте
```

### `RefCell<T>` — с проверкой заимствований во время выполнения, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // паникует при любом активном заимствовании
    w.push(1);
}
{
    let r = rc.borrow();           // паникует при активном мутабельном заимствовании
    print(f"{r.len()}");
}

// Варианты без паники:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — однократная запись {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — ленивое вычисление {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // вычисляет при первом вызове, кэширует
```

### Реализации протоколов {#protocol-implementations}

| Тип | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (внутренняя мутабельность) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (внутренняя мутабельность) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | да | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` и `RefCell` намеренно **не реализуют `Hash`** — внутренняя мутабельность позволила бы хранимому значению (а следовательно, и хешу) меняться между вставкой и поиском в `Map<Cell<T>, V>`, нарушая инвариант отображения. `OnceCell<T>` допускает лишь однократную запись: после успешного `set()` как `Eq`, так и `Hash` всегда видят одно и то же значение, поэтому инвариант `Hash–Eq` сохраняется и `Map<OnceCell<T>, V>` корректен.

`Display` для `Cell` / `OnceCell` прозрачно делегирует реализации `Display` внутреннего значения; обёртка невидима при пользовательском выводе. `Display` для `RefCell` делает то же самое, когда нет активного мутабельного заимствования, и иначе использует маркер-заглушку `<borrowed>` (поскольку выдача разделяемого заимствования для `fmt` одновременно с мутабельным заимствованием нарушила бы динамическую проверку заимствований; печать заглушки предпочтительнее паники внутри механизма форматирования).

Потокобезопасные аналоги см. в [`core.sync`](/ru/docs/stdlib/sync) (`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Тип | Семантика |
|---|---|
| `Heap<T>` | уникальная аллокация в куче; отслеживается CBGR (ссылки с поколениями и возможностями) |
| `Shared<T>` | атомарный подсчёт ссылок; `Send + Sync`, если `T: Send + Sync` |
| `Weak<T>` | невладеющая ссылка на `Shared<T>` (разрывает циклы) |
| `Cow<T>` | копирование при записи — заимствованная `&T` до вызова `.to_mut()` |
| `Pin<T>` | оборачивает значение и предоставляет разделяемый доступ к нему |
| `ManuallyDrop<T>` | оборачивает `T` для предотвращения автоматического уничтожения |
| `MaybeUninit<T>` | оборачивает потенциально неинициализированную память; безопасная инициализация |

### `Heap<T>` {#heap}

`Heap<T>` владеет одной аллокацией. Передача владельца по значению передаёт владение. Чтобы заимствовать полезную нагрузку, `as_ref()` и `as_mut()` сравнивают сохранённые у владельца поколение и эпоху с заголовком аллокации. Несовпадение вызывает панику.

**Конструирование**

```verum
Heap.new(value: T) -> Heap<T>                          // паникует при нехватке памяти (OOM)
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // битовый шаблон 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // без паники
```

`Heap.new_default()` и реализация `Default` для `Heap<T>` выделяют память для значения, возвращаемого `T.default()`. Тип-запись может задавать собственные начальные значения полей через свою реализацию `Default`.

**Разыменование (с проверкой CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // неявное разыменование через протокол Deref — та же проверка CBGR
```

**Извлечение или передача полезной нагрузки**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` перемещает значение наружу и освобождает аллокацию. `into_raw()` сохраняет аллокацию живой и передаёт ответственность за неё вызывающей стороне. Чтобы вернуть владение, вызовите `Heap.from_raw(p)` один раз внутри блока `unsafe` с указателем, возвращённым `into_raw()`. `leak()` потребляет владельца и возвращает мутабельную ссылку. Аллокация остаётся живой после выхода владельца из области видимости.

**Интроспекция CBGR**

Используйте следующие методы для инспекции владельца и заголовка его аллокации.

```verum
h.generation()         -> UInt32     // кэшированное значение с момента конструирования
h.epoch()              -> UInt16     // кэшированное значение с момента конструирования
h.is_valid()           -> Bool       // и поколение, и эпоха совпадают с заголовком
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // атомарное повторное чтение заголовка (Acquire)
h.current_epoch()      -> UInt16     // повторное чтение эпохи из заголовка
h.header_epoch()       -> UInt32     // псевдоним current_epoch (в форме UInt32)
h.capabilities()       -> UInt16     // биты возможностей заголовка
h.header_size()        -> Int        // размер заголовка CBGR в байтах (32)
```

`generation()` и `epoch()` читают значения, сохранённые у владельца. `header_generation()` и `current_epoch()` читают соответствующие значения из заголовка аллокации с упорядочением acquire.

**Реализации протоколов**

| Протокол | Ограничение | Поведение |
|---|---|---|
| `Deref` / `DerefMut` | всегда | `*h` вызывает `as_ref` / `as_mut` (с проверкой CBGR) |
| `Drop` | всегда | При неактивном домене указателей опасности идёт по быстрому пути напрямую к уничтожению полезной нагрузки и `cbgr_dealloc`; иначе делегирует в `core.mem.hazard.retire_cbgr_with_drop`, немедленно отзывая поколение и откладывая уничтожение и освобождение, пока любой `HazardGuard` / `ThinRefGuard<T>` удерживает блок. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — независимая аллокация |
| `Debug` | `T: Debug` | оборачивает как `Heap(<inner>)` |
| `Display` | `T: Display` | прозрачный — делегирует `T.fmt`, обёртка невидима |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` и `Weak<T>` {#shared-and-weak}

```verum
// `new` — единственная ассоциированная функция здесь; остальные — МЕТОДЫ.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Копирование слабого дескриптора по значению и явный `clone()` добавляют по одному слабому наблюдателю. Сохранение дескриптора в запись даёт этой записи собственного наблюдателя. После уничтожения последнего сильного владельца существующие наблюдатели всё ещё можно копировать, а их вызовы `upgrade()` возвращают `Maybe.None`.

`Weak<T>` обладает **`Eq`** и **`Hash`**, основанными на идентичности — два `Weak<T>` равны тогда и только тогда, когда они созданы из одной и той же аллокации `Shared<T>` (совпадают `pointer + generation + epoch`). Это единственное корректное равенство для слабых дескрипторов: сравнение внутренних значений потребовало бы `upgrade`, а затем разыменования, но `upgrade` может завершиться неудачей прямо посреди сравнения, если другой поток уничтожит последний `Shared`, что нарушило бы транзитивность. Равенство по идентичности позволяет работать `Map<Weak<T>, V>` (кэши для разрыва циклов, реестры наблюдателей со слабыми ключами). `Debug` для `Weak<T>` выводит `Weak { gen: N, epoch: M, alive }` или `… dropped }` для посмертных дампов без утечки сырых указателей.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // клонирует, если Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) владеет своей полезной нагрузкой в аллокации `Heap<T>` по стабильному адресу при перемещениях обёртки. Разделяемый доступ через `get_ref()` / `as_ref()` оставляет полезную нагрузку на месте для любого `T`.

`pin.set(value)` требует `T: Unpin`. Он сохраняет замену и возвращает предыдущее значение. Вызывающая сторона получает владение этим значением и обязана потребить его, если `T` линеен. Вызов `pin.into_inner()` извлекает полезную нагрузку (также требует `T: Unpin`).

### Вспомогательные функции для сырых указателей и памяти {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // утечки памяти
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // обмен значений на месте
copy(dst, src, count)                          // безопасное при перекрытии копирование
copy_nonoverlapping(dst, src, count)           // неперекрывающееся копирование
memcmp(a, b, count)                            // сырое побайтовое сравнение
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // аллокация с возможным отказом
try_realloc(ptr, old_layout, new_size)
```

### Реализации протоколов — Display прозрачен, Debug оборачивает {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Типы умных указателей в `core.base.memory` следуют намеренной асимметрии между **Display** и **Debug**:

| Тип | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — невидимая обёртка | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — невидимая обёртка | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — невидимая | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Обоснование**:

  * `Display` предназначен для **пользовательского вывода** — `print(x)`, `f"…{x}…"`, тел ошибок сетевых протоколов, строк логов. Указатели-обёртки на этом уровне концептуально невидимы: `print(Heap.new(42))` должен выдавать `42`, а не `Heap(42)`.

  * `Debug` предназначен для **полезной нагрузки структурированного лога** — `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, дампов в стиле gdb, сериализаторов снимков. Здесь сама обёртка ЯВЛЯЕТСЯ информацией: отличие `Heap("hello")` от сырого `"hello"` позволяет при разборе инцидента различить «владеемое значение в куче» и значение на стеке.

Такое разделение согласуется с более общим [контрактом тройки Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract) выше — каждый публичный тип указателя стандартной библиотеки предоставляет `Display + Debug + Eq + Hash + Clone + Default + Ord` (при наличии соответствующих ограничений на внутренний тип).

Полный перечень примитивов памяти см. в [`mem`](/ru/docs/stdlib/mem).

---

## `panic` и утверждения {#panic-and-assertions}

### Вызов паники {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // немедленно; без раскрутки стека
exit(code) -> !
```

### Утверждения {#assertions}

Базовые утверждения — включены всегда, вызывают панику при нарушении:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Расширенные утверждения (добавлены для тестирования эталонного качества — см. **[Инструменты → Тестирование](/ru/docs/tooling/testing)**):

```verum
// Сравнение Float с допуском — используйте ВМЕСТО assert_eq для любого значения
// типа Float; прямое равенство IEEE-754 почти никогда не является тем, что нужно
// после арифметических операций.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Проверка на включительный диапазон: падает, если v < lo или v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Проверка сортировки по возрастанию для &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Проверка вхождения. Линейный проход O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Ожидает панику в замыкании. Проходит тогда и только тогда, когда оно паникует;
// проваливает утверждение, если замыкание завершается штатно. Реализовано через
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Варианты только для отладки — удаляются в релизных сборках:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Маркеры {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Перехват паники {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Используйте `catch_unwind_async`, когда обратный вызов ожидает асинхронную операцию (`await`). Нормальный возврат даёт `Result.Ok(value)`. Паника, раскручивающаяся через этот обратный вызов, даёт то же сообщение и исходную позицию, что и синхронная операция.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Вспомогательные средства времени компиляции {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

При включённой раскрутке стека `catch_unwind` возвращает `Result.Err(PanicInfo)`, если обратный вызов вызывает панику. Для паники, вызванной через `panic_at`, `info.location()` возвращает зафиксированные файл, строку и столбец в `Maybe.Some`. Для `panic(message)` возвращается `Maybe.None`. `resume_unwind` сохраняет исходное сообщение и позицию.

Небезопасная функция [`core.sys.init.set_panic_handler`](./sys.md#initialization) устанавливает обратный вызов, который выполняется один раз при начале паники. Он получает сообщение, файл, строку и столбец через `&SysInitPanicInfo`. Компилятор должен быть способен доказать, что и сам вызов, и очистка любых захваченных значений завершаются без приостановки. Обработчик по умолчанию записывает сведения о панике в стандартный поток ошибок.

### `dbg` — печать и сквозная передача {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — окружение процесса {#env-process-environment}

### Аргументы командной строки {#cli-arguments}

`args()` возвращает имя программы, за которым следуют её аргументы, в виде `List<Text>`. В интерпретаторе нулевой индекс — путь к входному файлу. В нативном исполняемом файле это имя программы, переданное операционной системой. Пустые аргументы и литеральные значения `--`, переданные программе, занимают по одной позиции.

`args_count()` возвращает количество записей. `arg(i)` читает одну запись как `Maybe<Text>` и возвращает `Maybe.None` для индекса за пределами списка. `args_os()` возвращает итератор `Args` по тем же записям в виде текста. На границе с ОС некорректный UTF-8 декорируется стандартным символом замены.

### Переменные окружения {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // итератор по (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` — это `NotPresent | NotUnicode(List<Byte>)`.

`vars()` делает снимок окружения процесса. Каждая пара содержит имя и его значение, включая пустое значение или любые символы `=` внутри значения. Изменения, внесённые после вызова, видны новому итератору.

### Стандартные расположения {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME или USERPROFILE
user() -> Maybe<Text>           // USER или USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL или COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP или /tmp
```

### Информация о платформе {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" или "windows"
```

### Завершение процесса {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Утилиты для путей {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // разбивает строку в формате PATH
```

---

## `Data` — динамически типизированное значение {#data-dynamic-typed-value}

Когда вы действительно не знаете схему заранее (например, при чтении произвольной конфигурации JSON), `Data` служит JSON-подобным динамическим значением:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Конструирование и разбор {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Предикаты типов и аксессоры {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Доступ к объектам и массивам {#object-and-array-access}

Объект использует ключ `Text`, а массив — индекс `Int`. Квадратные скобки выбирают сохранённое значение `Data`, поэтому выражения вида `root["items"][0]` могут переходить по вложенным значениям. Отсутствующий ключ, выход индекса за границы или неподходящий вид контейнера вызывают панику.

На macOS нативный код может аварийно завершиться при конструировании объекта `Data`, содержащего массив и второе поле, ещё до первого обращения. Интерпретатор способен сконструировать и проиндексировать этот же объект.

| Операция | Результат |
|---|---|
| `value.get(key)`, `value.at(index)` | Разделяемая ссылка в `Maybe.Some`, если слот существует. |
| `value.get_mut(key)`, `value.at_mut(index)` | Мутабельная ссылка в `Maybe.Some`. Запись через неё обновляет контейнер. |
| `value.keys()`, `value.values()` | Опциональный список ключей или значений объекта. |

Опциональные операции поиска возвращают `Maybe.None` при отсутствии ключа, отрицательном или выходящем за границы индексе, либо при другом виде контейнера. Слот, содержащий `Data.Null`, всё равно даёт `Maybe.Some`.

### Слияние и текстовый вывод {#merging-and-text-output}

`value.merge(&other)` и `value.deep_merge(&other)` объединяют значения. `value.to_json()` формирует JSON, а `value.to_json_pretty()` добавляет отступы. Ключи объектов и текстовые значения заключаются в кавычки и экранируются. `value.to_string()` возвращает исходные символы текстового значения и использует компактную форму JSON для остальных вариантов.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Для типизированных схем предпочитайте специализированные типы-записи с `@derive(Serialize, Deserialize)` — см. [`serde.vr`](#serialisation-serialize-deserialize) ниже.

---

## Сериализация — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Формат задаётся реализацией парных протоколов `Serializer` / `Deserializer` (по одному для каждого формата: JSON, TOML, YAML, …). Большинство пользовательских типов просто используют `@derive(Serialize, Deserialize)` и поручают драйверу формата в [`core.encoding`](/ru/docs/stdlib/encoding) или [`core.configuration`](/ru/docs/stdlib/configuration) управлять сериализацией.

Вспомогательные строители:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Драйвер формата заимствует свой активный сериализатор при начале записи. |
| `RecordSerializer.serialize_field(name, &value)` | Записывает имя поля, затем просит значение сериализовать само себя в тот же формат. |
| `RecordSerializer.end()` | Потребляет писатель и возвращает результат вызова `serialize_none()` формата. |

Ошибка имени останавливает запись поля до того, как формат получит его значение. Ошибка значения возвращается вызывающей стороне после того, как имя было записано. Формат, хранящий только скалярные счётчики, может завершить тот же писатель вызовом `end()` после успешной записи поля или после обработки ошибки поля. Если формат сохраняет ссылку на значение поля, это значение должно жить, пока формат его использует.

`SerdeError` — общая ошибка: конструкторы включают `unexpected_type(expected, found)`, `missing_field(name)`, `unknown_field(name)`.

---

## `error` — трассировки стека и цепочки {#error-backtraces-and-chains}

`StackFrame` предоставляет имя функции, имя файла, строку и столбец. Читайте кадры `Backtrace` через `frames()` в порядке от самого внутреннего к самому внешнему.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Метод | Результат |
|---|---|
| `Backtrace.capture()` | Захватывает текущий стек вызовов VBC в интерпретаторе. Нативный код возвращает пустую трассировку. |
| `Backtrace.from_frames(frames)` | Сохраняет переданные кадры по порядку. |
| `bt.frames()` | Заимствует список кадров. |
| `bt.is_empty()`, `bt.len()` | Сообщают, пуст ли список и сколько кадров он содержит. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Отрисовка цепочек {#chain-rendering}

`format_error_chain(&error)` возвращает первое описание, за которым следует по одной строке, начинающейся с `caused by: `, для каждого источника. `ErrorChain.new(&error)` реализует как `Iterator`, так и `IntoIterator` и выдаёт те же описания по порядку, поэтому его можно использовать напрямую в цикле `for cause in ErrorChain.new(&error)` или продвигать вручную с помощью `next()`. Как только итератор вернул `Maybe.None`, последующие вызовы возвращают `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — протокол структурированного логирования {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* непрозрачный */ };
```

### Конструкторы уровней (свободные функции) {#level-constructors-free-functions}

Для точек импорта `mount`, предпочитающих стиль свободных функций вместо `LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

Сам `LogLevel` реализует `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Display`, `Debug`, `Default` (по умолчанию `Info`); основные аксессоры — `severity()` → `0..4` и `name()` → `"TRACE".."ERROR"`.

### Конструирование `LogRecord` {#logrecord-construction}

*Цепочечные методы-строители (каждый возвращает новую запись):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | канонический с 3 аргументами |
| `LogRecord.simple(level, message)` | сокращённый, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — императивный строитель {#logrecordbuilder-imperative-builder}

Для мест, где запись собирается по разным веткам потока управления (например, при условном добавлении полей перед финализацией):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Значения по умолчанию: `Info` / пустое сообщение / без полей / без исходной позиции.

### Логирование с провайдером {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` и `error` перенаправляют свой уровень и сообщение логгеру в текущей области видимости. Объявляйте `using [Logger]` на функциях, которые используют эти операции, и предоставляйте бэкенд через `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` отбрасывает сообщения. Чтобы подключить бэкенд приложения, реализуйте `Logger.log` и `Logger.is_enabled` для его типа. Вложенный `provide Logger` выбирает внутренний бэкенд для этого блока и восстанавливает внешний бэкенд при выходе из блока. [Провайдеры контекстов](./context.md)

---

## `coinductive` — анализ продуктивности и бисимуляции {#coinductive-productivity-bisimulation-analysis}

Используйте `corec_call`, чтобы зафиксировать рекурсивный вызов и глубину его защищённости (guard depth). `check_productivity` сообщает имена незащищённых вызовов. Для наблюдаемого поведения постройте трассу из помеченных наблюдений с помощью `trace`.

`bisimilar_up_to(left, right, depth)` сравнивает метки и полезные нагрузки по порядку. `Distinct.divergence_at` — это нуль-базированный индекс первого различающегося наблюдения, включая наблюдение, присутствующее только на одной стороне. `Bisimilar.observed_depth` подсчитывает, сколько наблюдений совпали в пределах запрошенной границы. Граница, равная нулю, не инспектирует ни одну из трасс.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Маркерные протоколы приведения (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Кольцо 0 (`primitive`, реэкспортируется из `core.prelude`). Модуль `core.base.coercion` заменяет жёстко зашитые списки имён типов в проверщике типов пустыми маркерными протоколами, к которым типы подключаются через блоки `implement`.

| Протокол | Правило приведения в унификаторе | Типичные реализаторы |
|---|---|---|
| `IntCoercible` | Двунаправленное приведение `Self ↔ Int` в контекстах арифметики, сравнения и индексации (преобразование во время выполнения по-прежнему зависит от `Cast` / `From<Int>`). | Дескрипторы FFI, `FileDesc`, `Duration`, битовые флаги |
| `TensorLike` | Двунаправленное приведение `Float ↔ Tensor<Float>` в математических выражениях. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Только декларативный маркер** — не читается унификатором; документирует поддержку индексации `[i: Int]` для читателей. | `List<T>`, срезы, `Range` |
| `RangeLike` | Допускает интервальные значения там, где ожидается форма диапазона среза `(Maybe<USize>, Maybe<USize>)`. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Двунаправленное приведение `[Byte]` ↔ упакованная FFI-запись через границы ОС/ABI. | `Sockaddr`, `SockaddrIn`, платформенные записи `sockaddr` |
| `SizedNumeric` | Перекрёстное приведение между числовыми типами фиксированной ширины и скалярными обёртками; **отличается от `Numeric`** (не требует арифметических методов). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Допускает литералы массивов фиксированного размера `[T; N]` там, где ожидается упорядоченный однопараметрический контейнер `C<T>`. | `List<T>` (**не** реализуйте для неупорядоченных множеств и отображений) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Методы примитивов (`primitives.vr`) {#primitive-methods-primitives-vr}

Собственные методы встроенных числовых, логических и символьных типов (`core/base/primitives.vr`). Избранные основные возможности — полную матрицу типов фиксированной разрядности (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) см. в исходном коде.

Для знаковых и беззнаковых целочисленных получателей `x.min(y)` и `x.max(y)` выбирают меньший или больший операнд, используя целочисленный порядок получателя. При `lo <= hi` вызов `x.clamp(lo, hi)` возвращает `lo` ниже интервала, `hi` выше него и `x` внутри него. Все три метода сохраняют полную разрядность целого числа, в том числе для `Int128` и `UInt128`.

Числовой метод `value.format_width(width, fill)` формирует десятичный текст по умолчанию и дополняет его слева. Знак учитывается в ширине. Например, ширина `4` с символом-заполнителем `.` отображает `-7` как `..-7`. Ширина, не превышающая длину числа, сохраняет все цифры.

Числовые методы `to_ne_bytes` и `from_ne_bytes` используют порядок байтов целевой архитектуры компиляции. Каждое значение занимает всю свою ширину хранения. Например, `Int` даёт восьмиэлементный `List<Byte>`, а `UInt128` — 16-элементный `List<Byte>`. Эти списки имеют независимое владение и мутабельны. `Int32`, `UInt32` и типы с плавающей точкой используют фиксированные массивы байтов. `ISize` и `USize` используют `List<Byte>`, длина которого соответствует ширине указателя цели в байтах. Список, переданный в `from_ne_bytes`, должен содержать ровно столько байтов, сколько требует тип получателя.

### `Int` (64-битное знаковое) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Используйте `n.unsigned_abs()`, когда модуль числа должен помещаться для любого `Int`. Его результат типа `UInt64` точно представляет модуль `Int.MIN` как `9223372036854775808_u64`. Для разбора текста по основанию 10 используйте `text.parse_int()` (в `core.text`) или `FromStr`.

### `Float` (64-битное IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

Для разбора десятичного текста в `Float` используйте `text.parse_float()` (в `core.text`) или `FromStr`.

`Float32` использует точность IEEE 754 binary32. Приведение из `Float`, литерал с суффиксом `_f32` и литерал, присвоенный связыванию типа `Float32`, — все округляются до этой точности. Например, `16777217.0 as Float32` при расширении обратно даёт `16777216.0`. `Float32.to_bits()` возвращает `UInt32`. Представление `1.0_f32` равно `0x3f800000`, а `1e-40` является денормализованным (subnormal) в binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 или 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` реализует `Display`, `Debug` и `ToString` (выдаёт `"true"` / `"false"`). Для разбора логического значения из текста вызывайте `text.parse_bool()` (в `core.text`).

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Дополнительная классификация Unicode (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, вспомогательные функции ASCII и `CharPattern`) находится в [`core.text`](/ru/docs/stdlib/text#char).

### `Byte` (псевдоним для `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Поскольку `Byte` является псевдонимом типа для `UInt8`, каждая константа `UInt8` (`MIN = 0`, `MAX = 255`, `BITS = 8`) и каждый числовой/побитовый метод (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix` и т. д.) также доступны. Преобразуйте из `Int` с помощью явного приведения (`n as Byte`) или проверяемого `TryFrom`.

---

## Версионирование, сопоставление с шаблоном и расстояние между строками {#ids-and-versioning}

:::info{title="Уникальные идентификаторы находятся в core.id"}
Генераторы UUID (RFC 9562 v4/v7), ULID, NanoID и Snowflake ID принадлежат Кольцу 2 [`core.id`](/ru/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Семантическое версионирование 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` предоставляет публичные поля (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) наряду с методами доступа
`major()`, `minor()`, `patch()` (возвращают `UInt64`) и `prerelease_identifiers()`
(возвращает `&List<Text>`, пустой для релиза). `SemVer.parse` разбирает полную
строку версии. `SemVer` реализует `Display` (включая метаданные сборки), `Debug`
(`SemVer(...)`), `Eq`, `Ord`, `Clone` и `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

Метод `cmp` сравнивает по порядку major, minor и patch. При их равенстве предрелиз
предшествует выпуску. Идентификаторы предрелиза сравниваются по порядку, числовые
идут перед буквенно-цифровыми. При совпадающем префиксе первым идёт более короткий
список. Метаданные сборки на приоритет не влияют.

`compare_prerelease` сравнивает только предрелизную часть с уже разобранным списком
`&List<Text>` и возвращает `Ordering` без проверки идентификаторов. Числовые
идентификаторы предрелиза могут выходить за пределы `UInt64`.

### Требования к версиям {#version-requirements}

Для [публикуемых зависимостей](/ru/docs/reference/verum-toml#version-requirements)
используйте `core.base.semver_constraint.parse_cargo`. Функция `parse_extended` и её
псевдоним `parse` также допускают альтернативы через `||` и разделение сравнений
пробелами или табуляцией. В каждой альтернативе допустимо до 32 сравнений. Диапазоны
через дефис и группировка скобками не поддерживаются.

Оба парсера возвращают `Result<SemVerConstraint, SemVerConstraintError>`. Числовые
компоненты версии должны помещаться в `UInt64`. В них и в числовых идентификаторах
предрелиза запрещены ведущие нули. Суффиксы предрелиза и сборки требуют полной
версии `major.minor.patch`.

`matches_default` допускает предрелиз, только если в подходящей альтернативе явно
указан предрелиз с теми же major, minor и patch. `matches_allow_prerelease` снимает
это условие, сохраняя все сравнения. Метаданные сборки на результат не влияют.

### `glob` — сопоставление шаблонов в стиле оболочки {#glob-shell-style-pattern-matching}

Кольцо 2 (`data`). Подключается через `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * не пересекает /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Функция / Тип | Сигнатура / Варианты |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (с учётом регистра) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (однократная компиляция + сопоставление; возвращает `false` при некорректном шаблоне) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Форма | Сопоставляется с |
| ---- | ------- |
| `*` | последовательность символов, не являющихся разделителями |
| `**` | любое число сегментов пути |
| `?` | один символ, не являющийся разделителем |
| `[abc]` / `[a-z]` / `[!abc]` | класс / диапазон / отрицание (также допускается `^`) |
| `\c` | литерал `c` |

`**` следует `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — стандартному соглашению `.gitignore` и манифестов рабочих пространств. Сопоставление выполняется итеративно над одной строкой логических значений с временем `O(|pattern| * |path|)` в худшем случае и без рекурсивного возврата.

### `string_distance` — расстояния Левенштейна и Джаро — Винклера (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Кольцо 2 (`data`). Вспомогательные функции побайтового редакционного расстояния и сходства для подсказок при опечатках, нечёткого поиска и связывания записей. Подключается через `mount core.base.string_distance;`.

| Функция | Сигнатура | Примечания |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Точное редакционное расстояние (вставка/удаление/замена); время `O(m * n)`, память `O(min(m, n))` за счёт скользящей строки. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Завершается досрочно с `Maybe.None`, как только все ячейки строки превышают `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Сходство Джаро в `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Джаро с надбавкой за общий префикс до 4 байт (`0.1 * prefix * (1 - jaro)`), когда базовое сходство не меньше `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Возвращает `(best_index, distance)` в пределах `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Удобная обёртка над `levenshtein` для `Text`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Удобная обёртка над `jaro` для `Text`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Удобная обёртка над `jaro_winkler` для `Text`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Возвращает клон ближайшего кандидата в пределах `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Первые `n` пар `(candidate, distance)`, отсортированные по возрастанию расстояния (при равенстве сохраняется исходный порядок). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Корневые псевдонимы результатов и константы версии {#root-result-aliases-and-version-constants}

`core.base` также экспортирует удобные псевдонимы результатов `TextResult<T>`
(`Result<T, Text>`) и `StdResult<T>` (`Result<T, Error>`), а также
константы версии стандартной библиотеки `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` и `VERSION_PATCH` /
`PATCH_VERSION`.

---

## См. также {#see-also}

- **[collections](/ru/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/ru/docs/stdlib/text)** — `Text` (строка UTF-8), `Char`, форматер, регулярные выражения, тегированные литералы.
- **[mem](/ru/docs/stdlib/mem)** — аллокатор CBGR и реализация под `Heap` / `Shared`.
- **[sync](/ru/docs/stdlib/sync)** — потокобезопасные аналоги `Cell`, атомарные операции, `Mutex`, `RwLock`.
- **[Язык → шаблоны](/ru/docs/language/patterns)** — синтаксис шаблонов, используемый с `Maybe` / `Result`.
- **[Язык → обработка ошибок](/ru/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
