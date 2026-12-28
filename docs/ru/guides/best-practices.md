---
sidebar_position: 3
title: Лучшие практики
description: Паттерны, к которым приходят стандартная библиотека и промышленный код на Verum.
locale: "ru"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/ru/docs/guides/best-practices"
---

# Лучшие практики {#best-practices}

Идиомы и принципы организации кода, к которым приходят опытные разработчики.
Коротко, по делу и с обоснованием.

## Быстрый старт {#quick-start}

Смоделируйте граничные инварианты с помощью компактного уточнения
(`PositiveLimit`), верните типизированную сумму доменных ошибок
(`ParseFailure`) и обработайте ошибки явно без паники:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## От задачи к идиоме Verum {#problem-to-idiom}

| Задача | Идиоматичная конструкция Verum | Где изучить подробнее |
|---|---|---|
| Обеспечить доменные инварианты на границах | Типы-уточнения (`Int { self > 0 }`) + ньютайпы | [Рецепты → Уточнения](/ru/docs/cookbook/refinements) |
| Чисто пробрасывать типизированные ошибки | `Result<T, E>` + `?` + `throws(...)` | [Язык → Обработка ошибок](/ru/docs/language/error-handling) |
| Внедрять подменяемые БД / логгер / часы | `context` + `using [...]` + `provide` | [Язык → Система контекстов](/ru/docs/language/context-system) |
| Запускать конкурентные задачи с гарантированной очисткой | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/ru/docs/stdlib/async) |
| Безопасно разделять состояние без времён жизни | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Рецепты → Ссылки](/ru/docs/cookbook/references) |
| Систематически проверять законы и граничные случаи | `@test`, `@test_case`, `@property` в `tests/` | [Инструменты → Тестирование](/ru/docs/tooling/testing) |
| Исчерпывающе доказывать критические инварианты | `requires` / `ensures` / `invariant` + `verum verify` | [Верификация → Контракты](/ru/docs/verification/contracts) |

## Сначала моделируйте предметную область, затем данные {#model-your-domain-then-your-data}

Verum предоставляет типы-уточнения, суммы типов, записи и ньютайпы (newtypes).
При проектировании новой предметной области используйте их именно в таком порядке.

1. **Типы-уточнения** фиксируют инварианты:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Суммы типов** описывают альтернативы, которые должны обрабатываться исчерпывающе:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Записи** объединяют именованные поля:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Ньютайпы** различают структурно идентичные примитивы:
   `type UserId is (Int) { self > 0 };`.

Не берите обычный `Int` или `Text` там, где уместен ньютайп.

## Сделайте недопустимые состояния непредставимыми {#make-invalid-states-unrepresentable}

Компилятор способен предотвратить только те ошибки, которые выражены в типах. Заменяйте
защитные проверки во время выполнения кодированием на уровне типов:

```verum
// Слабо — каждый вызывающий должен не забыть проверить
fn process(user: User, is_authenticated: Bool) { ... }

// Надёжно — сам тип гарантирует, что проверка выполнена
fn process(user: AuthenticatedUser) { ... }
```

## Держите уточнения компактными {#keep-refinements-small}

Короткий разрешимый предикат стоит SMT-решателю миллисекунды; сложный предикат с
кванторами, манипуляциями со строками и перекрёстными ссылками на параметры может
занимать секунды. Если уточнение разрастается, вынесите его в именованный чистый
вспомогательный предикат — он позволяет переиспользовать фрагменты доказательств
и ускоряет работу решателя.

## Начинайте с `@verify(static)`, повышайте уровень там, где это оправдано {#start-with-verify-static-upgrade-where-it-pays}

Профили `application` и `systems` по умолчанию используют `@verify(runtime)`
(а параметр `[verify].default_strategy` при вызове `verum verify` по умолчанию
имеет значение `"formal"`), поэтому явно указывайте `@verify(static)` там, где
нужны быстрые проверки потока данных и CBGR на этапе компиляции без SMT.
Используйте `@verify(formal)` на функциях, где контракты действительно рассуждают
о значениях, и применяйте `@verify(thorough)` для критичного к безопасности кода:
криптографии, инвариантов протоколов и ядер.

## Предпочитайте структурированную конкурентность {#prefer-structured-concurrency}

Любой `spawn`, который должен завершиться до возврата из вызывающей функции,
принадлежит блоку `nursery`. Фоновые задачи без ожидания результата (публикация
метрик, долгоживущие циклы) должны находиться под управлением `Supervisor`.
Обычный `spawn` подходит лишь для очень коротких задач формата «запустить и забыть».

## Делайте контексты частью сигнатуры типа {#make-contexts-part-of-the-type-signature}

Если ваша функция использует `Database`, укажите это явно: `using [Database]`.
Не прячьте зависимость за «глобальной конфигурацией». Компилятор распространяет
объявление через `spawn` и `.await`; тесты могут передать мок через `provide`
без каких-либо фреймворков для мокинга.

Группируйте часто используемые наборы в `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Предпочитайте `&T`, затем `&checked T`, затем `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **По умолчанию используйте `&T`.** Анализ ускользания продвигает большинство таких ссылок автоматически.
- **Запрашивайте `&checked T` явно**, когда важна даже проверка CBGR длительностью `< 15 нс`
  и вы хотите, чтобы компилятор доказал возможность пропустить её.
- **Прибегайте к `&unsafe T` только** для FFI или примитивов, обязательно сопровождая
  комментарием `// SAFETY: ...`.

## Возвращайте `Result<T, E>`, пробрасывайте ошибки через `?` {#return-result-propagate-with}

Не паникуйте при восстановимых ошибках. Библиотеку, которая паникует на неверных
входных данных, гораздо сложнее комбинировать с другим кодом, чем ту, что возвращает `Result`.

## Используйте типизированные суммы типов ошибок на границах библиотек {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Вызывающие смогут точно сопоставлять варианты через `match`; изменения ниже по стеку
не сломают обработку ошибок в точках вызова.

## Используйте `Maybe` вместо сигнальных значений {#embrace-maybe-over-sentinel-values}

`Maybe.None` яснее, чем `-1`, `""` или `List.new()` в роли значений-заглушек.
Компилятор принуждает обработать отсутствие значения, тогда как сигнальные значения со временем приводят к ошибкам.

## Пишите короткие функции; безжалостно выделяйте подзадачи {#keep-functions-short-extract-ruthlessly}

Подробные сигнатуры типов в Verum делают длинные функции неудобными. Это
особенность языка — она подталкивает к созданию небольших компонуемых модулей.
Стремитесь к функциям с очевидными контрактами; пусть система типов документирует их сама.

## Предпочитайте итераторы циклам по индексам {#prefer-iterators-to-index-based-loops}

```verum
// Не рекомендуется
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Рекомендуется
for x in xs.iter() {
    process(x);
}
```

Итераторы легко комбинируются, безопасны по границам и позволяют переходить к
параллельным или ленивым вариантам без переписывания логики.

## Организуйте наборы `@test` в каталоге `tests/` {#write-test-near-the-code-under-test}

`verum test` рекурсивно обнаруживает функции верхнего уровня с атрибутами `@test`,
`@test_case` и `@property` в файлах `.vr` внутри `tests/` (встроенные модули
`@cfg(test)` внутри `src/` командой `verum test` не обнаруживаются). Повторяйте
структуру модулей `src/` внутри `tests/` — например, `src/date.vr` в паре с
`tests/date_test.vr`, — чтобы модульные тесты оставались легко находимыми и не
смешивали тестовые вспомогательные функции с рабочим исходным кодом.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Тесты свойств для всего алгебраического {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

В раннер тестов Verum встроено тестирование на основе свойств. Используйте
его для инвариантов структур данных, обратимости парсеров и всего остального,
чья спецификация выражается математическим тождеством.

## Сосредотачивайте обвязки `@bench` на измерениях {#keep-bench-harnesses-focused}

`verum bench` обнаруживает функции `@bench` без аргументов в каталогах
`benches/`, `tests/` и `src/` (размещение в `benches/` отделяет настройку
бенчмарков от библиотечного кода):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Запускайте через `verum bench`. Делайте бенчмарки осмысленными: не сравнивайте
код с тяжёлым конструированием объектов, если только не измеряете именно его.

## Документация — первоклассный результат работы {#documentation-is-a-first-class-deliverable}

Ставьте `///` перед каждым `public`-элементом. Добавляйте короткий пример, если
сигнатура не объясняет всё сама по себе. Генератор документации (`verum doc`)
извлекает их в удобный сайт с навигацией.

## Организация кога (`cog`) {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # реэкспорт публичного API
│   ├── types.vr           # базовые типы
│   ├── parser.vr          # одна концепция на файл
│   ├── serde.vr
│   └── internal/          # непубличные вспомогательные модули
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Именование элементов — в порядке приоритета {#naming-surface-in-order}

1. **Существительные** — `User`, `Request`, `Connection`.
2. **Прилагательные** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Глаголы** — `process`, `validate`, `connect`.
4. **Наречия** (редко) — `eagerly_collect`, `lazily_map`. Только когда есть
   дешёвый и дорогой варианты и оба стоит сохранить.

## Не перегружайте параметризацией {#don-t-over-parameterise}

Функция, принимающая `Collection<Display + Hash + Ord>`, скорее всего, делает
слишком много. Отдавайте предпочтение конкретным типам, пока полиморфизм не начнёт
себя окупать. Вводите обобщения, когда появляются как минимум две конкретные точки вызова.

## Оптимизируйте после профилирования {#optimise-after-profiling}

`verum profile` и `verum bench` — ваши источники истины. Не занимайтесь ручной
оптимизацией до замеров — анализ ускользания CBGR удивительно эффективен, а LLVM
ещё эффективнее. Их сочетание часто превосходит код, написанный вручную «для скорости».

## См. также {#see-also}

- **[Руководство по стилю](/ru/docs/guides/style-guide)** — правила более низкого уровня.
- **[Паттерны уточнений](/ru/docs/cookbook/refinements)**.
- **[Nursery](/ru/docs/cookbook/nursery)**.
