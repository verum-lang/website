---
sidebar_position: 1
title: Руководства
description: Многошаговые практические руководства. Путь от нуля до работающей программы.
slug: "/ru/docs/tutorials"
locale: "ru"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Руководства {#tutorials}

Подробные пошаговые руководства по сборке проектов. Каждое руководство даёт работающую программу и последовательно раскрывает целостный срез языка. Читать их можно **в любом порядке** — в каждом указаны необходимые предварительные знания и глубоко разобрана одна концептуальная область.

**Предварительные требования для всех руководств**:
[Установка](/ru/docs/getting-started/installation) и
[Обзор языка](/ru/docs/getting-started/tour).

Ищете короткие фрагменты кода под конкретные задачи?
Смотрите **[Рецепты](/ru/docs/cookbook)**.

## Быстрый старт {#quick-start}

Проверьте свой инструментарий на 15-строчной программе, прежде чем переходить к любому из направлений ниже:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Выбор направления {#picking-a-track}

| Если вы хотите изучить…                                  | Начните с                                                                  |
|----------------------------------------------------------|----------------------------------------------------------------------------|
| Язык целиком на примере небольшого проекта                        | **[Типизированная CLI-утилита](/ru/docs/tutorials/cli-tool)**                         |
| Модульные тесты, `@test_case`, тестирование свойств и бенчмарки   | **[Пошаговое руководство по тестированию](/ru/docs/tutorials/testing-walkthrough)**   |
| Типы-уточнения и формальную верификацию                           | **[Типы-уточнения](/ru/docs/tutorials/refinement-types)**                             |
| Сопоставление с образцом, `match`, активные образцы      | **[Сопоставление с образцом](/ru/docs/tutorials/pattern-matching)**        |
| Протоколы и обобщённое программирование                  | **[Протоколы](/ru/docs/tutorials/protocols)**                              |
| Внедрение контекстов (DI)                                | **[Система контекстов](/ru/docs/tutorials/context-system)**                |
| Асинхронный рантайм, `nursery`, `select`                 | **[Асинхронный конвейер](/ru/docs/tutorials/async-pipeline)**              |
| Модель памяти и трёхуровневую систему ссылок             | **[Безопасность памяти](/ru/docs/tutorials/memory-safety)**                |
| Построение нетривиальной программы (парсер, ML)          | **[Парсер](/ru/docs/tutorials/parser)** / **[Небольшая нейросеть](/ru/docs/tutorials/small-nn)** |

## Для начинающих {#for-beginners}

### [Создание типизированной CLI-утилиты](/ru/docs/tutorials/cli-tool) — 30 мин {#build-a-typed-cli-tool-30-min}

Создайте `wordcount` — консольную утилиту для подсчёта строк, слов и байтов с флагами, форматами вывода text/JSON/CSV, модульными тестами и бенчмарком.

- **Чему учит**: `Result`, проброс ошибок через `?`, аргументы командной строки (`core.base.env`), файловый ввод-вывод (`core.io.fs`, `Path`), форматные строки, модульные тесты в `tests/` и `@bench`.
- **Предполагает**: не требуется предварительной подготовки.
- **См. также**: [cookbook/cli-tool](/ru/docs/cookbook/cli-tool),
  [cookbook/file-io](/ru/docs/cookbook/file-io),
  [language/error-handling](/ru/docs/language/error-handling).

### [Пошаговое руководство по тестированию](/ru/docs/tutorials/testing-walkthrough) — 30 мин {#testing-walkthrough-30-min}

Создайте небольшую библиотеку текстовых утилит и вырастите её набор тестов от одного `@test` до таблиц `@test_case`, сжатия и фиксации регрессий `@property`, форматов CI и базовых линий `@bench`.

- **Чему учит**: `@test`, `@test_case`, `@property`, встроенное сжатие, `pbt-regressions.json`, `--interp` и `--aot`, вывод JUnit / SARIF / TAP и базовые линии `verum bench`.
- **Предполагает**: не требуется предварительной подготовки.
- **См. также**: [tooling/testing](/ru/docs/tooling/testing),
  [tooling/property-testing](/ru/docs/tooling/property-testing),
  [guides/testing-best-practices](/ru/docs/guides/testing-best-practices).

### [Сопоставление с образцом](/ru/docs/tutorials/pattern-matching) — 30 мин {#pattern-matching-30-min}

Пройдите по всем формам сопоставления с образцом, написав мини-интерпретатор Scheme: лексер, парсер и вычислитель.

- **Чему учит**: `match`, образцы для записей, деструктуризация вариантов, ограничители (`if` / `where`), образцы `or` и `and`, проверки типов через `is`.
- **Предполагает**: не требуется предварительной подготовки.
- **См. также**: [language/patterns](/ru/docs/language/patterns),
  [language/active-patterns](/ru/docs/language/active-patterns),
  [language/destructuring](/ru/docs/language/destructuring).

## Для теории типов {#for-type-theory}

### [Типы-уточнения](/ru/docs/tutorials/refinement-types) — 45 мин {#refinement-types-45-min}

Реализуйте кольцевой буфер, чьи инварианты — непустота, ограниченность и упорядоченность — проверяются SMT-решателем на этапе компиляции, а не во время выполнения.

- **Чему учит**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`, `invariant` / `decreases` для циклов.
- **Предполагает**: базовое знакомство с `match`.
- **См. также**: [language/refinement-types](/ru/docs/language/refinement-types),
  [verification/smt-routing](/ru/docs/verification/smt-routing),
  [cookbook/refinements](/ru/docs/cookbook/refinements).

### [Протоколы](/ru/docs/tutorials/protocols) — 45 мин {#protocols-45-min}

Создайте небольшой фреймворк сериализации: определите протокол `Serialize`, реализуйте его для базовых типов и настройте автоматический вывод для пользовательских типов.

- **Чему учит**: `type X is protocol { ... }`, `implement ... for ...`, ассоциированные типы, ограничения обобщений, расширение протоколов через `extends`, `@derive`.
- **Предполагает**: обобщения (generics).
- **См. также**: [language/protocols](/ru/docs/language/protocols),
  [language/generics](/ru/docs/language/generics),
  [cookbook/write-a-derive](/ru/docs/cookbook/write-a-derive).

## Для приложений {#for-applications}

### [Создание верифицированного HTTP-сервиса](/ru/docs/tutorials/http-service) — 60 мин {#build-a-verified-http-service-60-min}

Компактный сокращатель URL с маршрутами на типах-уточнениях, хранилищем через контексты и структурированным параллелизмом.

- **Чему учит**: маршрутизация, типы-уточнения, `nursery`, ограничение числа обработчиков через `Semaphore`, тестирование с подставляемыми заглушками, `@verify(formal)` с инвариантами циклов.
- **Предполагает**: руководство по CLI (для понимания структуры проекта).
- **См. также**: [cookbook/http-server](/ru/docs/cookbook/http-server),
  [language/async-concurrency](/ru/docs/language/async-concurrency).

### [Создание верифицированного HTTP/3-сервиса](/ru/docs/tutorials/h3-service) — 75 мин {#build-a-verified-http-3-service-75-min}

Создайте `tickr` — HTTP/3-сервис потоковой передачи событий поверх QUIC и TLS 1.3 с темами на типах-уточнениях и рассылкой, ограниченной `nursery`.

- **Чему учит**: настройка сертификата TLS 1.3, `H3Server`, QUIC-слушатели, темы подписки на типах-уточнениях, потоковая передача Server-Sent Events и наблюдаемость.
- **Предполагает**: руководство по HTTP-сервису или рецепт HTTP/3-сервера.
- **См. также**: [cookbook/h3-server](/ru/docs/cookbook/h3-server),
  [cookbook/refinements](/ru/docs/cookbook/refinements).

### [Система контекстов](/ru/docs/tutorials/context-system) — 30 мин {#context-system-30-min}

Возьмите готовую функцию с неявным глобальным состоянием и пошагово переведите её на полностью явные зависимости через `using [...]`.

- **Чему учит**: `context`, `provide`, условные контексты (`if cfg.feature`), именованные и псевдонимизированные контексты, негативные контексты для доказательств чистоты.
- **Предполагает**: руководство по CLI.
- **См. также**: [language/context-system](/ru/docs/language/context-system),
  [`stdlib/context`](/ru/docs/stdlib/context).

## Для библиотек {#for-libraries}

### [Написание парсера с нуля](/ru/docs/tutorials/parser) — 45 мин {#write-a-parser-from-scratch-45-min}

Комбинаторный разбор для небольшого арифметического DSL.

- **Чему учит**: функциональные типы, успех и неудача на основе `Maybe`, композиция комбинаторов, рекурсивное AST на базе `Heap<T>`, тестирование свойств.
- **Предполагает**: обобщения, образцы.
- **См. также**: [cookbook/regex](/ru/docs/cookbook/regex),
  [language/functions](/ru/docs/language/functions).

## Для системного программирования {#for-systems}

### [Верифицированная структура данных](/ru/docs/tutorials/verified-data-structure) — 60 мин {#a-verified-data-structure-60-min}

Реализуйте отсортированный список и докажите инвариант сортировки с помощью `@verify(formal)`.

- **Чему учит**: рефлексия уточнений, инварианты, отражённые предикаты, инварианты циклов, `decreases` для доказательства завершаемости.
- **Предполагает**: руководство по типам-уточнениям.
- **См. также**: [language/refinement-types](/ru/docs/language/refinement-types),
  [language/proof-dsl](/ru/docs/language/proof-dsl),
  [cookbook/calc-proofs](/ru/docs/cookbook/calc-proofs).

### [Безопасность памяти](/ru/docs/tutorials/memory-safety) — 45 мин {#memory-safety-45-min}

Реализуйте самоссылающуюся структуру данных (двусвязный список) тремя способами: через `&T` (Уровень 0 по умолчанию), через `&checked T` там, где это допускает анализ ускользания, и через `&unsafe T`, где обязательство доказательства безопасности лежит на вас.

- **Чему учит**: трёхуровневая модель ссылок, CBGR (ссылки с поколениями и возможностями), теги поколений, `ThinRef` / `FatRef`, безопасная внутренняя изменяемость через `Cell` / `RefCell`, анализ ускользания, когда Уровень 1 назначается автоматически.
- **Предполагает**: не требуется предварительной подготовки (но материал по модели владения довольно плотный).
- **См. также**: [language/memory-model](/ru/docs/language/memory-model),
  [language/references](/ru/docs/language/references),
  [language/cbgr](/ru/docs/language/cbgr),
  [cookbook/arenas](/ru/docs/cookbook/arenas).

## Для конкурентности {#for-concurrency}

### [Асинхронный конвейер с обратным давлением](/ru/docs/tutorials/async-pipeline) — 55 мин {#an-async-pipeline-with-backpressure-55-min}

Схема fan-out/fan-in с ограниченными каналами, логикой повторных попыток и корректным завершением по сигналу остановки.

- **Чему учит**: каналы, `select`, `Semaphore`, паттерн супервизора, обработка сигналов, контракты стадий на типах-уточнениях, структурированная отмена, обработчики таймаутов в `nursery`.
- **Предполагает**: руководство по системе контекстов.
- **См. также**: [language/async-concurrency](/ru/docs/language/async-concurrency),
  [cookbook/channels](/ru/docs/cookbook/channels),
  [cookbook/scheduler](/ru/docs/cookbook/scheduler),
  [cookbook/resilience](/ru/docs/cookbook/resilience).

## Для ML и численных расчётов {#for-ml-numerics}

### [Обучение небольшой нейросети](/ru/docs/tutorials/small-nn) — 45 мин {#train-a-small-neural-net-45-min}

Классификатор MNIST на базе `math.nn` с автоматическим дифференцированием.

- **Чему учит**: тензоры, статические формы, `autodiff.value_and_grad`, `nn.Linear`, `AdamW`, цикл обучения, верификация форм с помощью зависимых типов.
- **Предполагает**: знакомство с типами-уточнениями полезно, но не обязательно.
- **См. также**: [`stdlib/math`](/ru/docs/stdlib/math),
  [cookbook/shape-safe](/ru/docs/cookbook/shape-safe).

## Что изучать после руководств? {#what-s-next-after-tutorials}

- **[Рецепты](/ru/docs/cookbook)** — короткие тематические рецепты для типовых задач.
- **[Справочник языка](/ru/docs/language/overview)** — нормативные описания каждой конструкции языка.
- **[Стандартная библиотека](/ru/docs/stdlib/overview)** — полный каталог API.
- **[Архитектура](/ru/docs/architecture/overview)** — как устроены и взаимодействуют компилятор, VBC (байткод Verum), уровни выполнения и SMT-бэкенды.
