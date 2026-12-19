---
sidebar_position: 12
title: Пошаговое руководство по тестированию
description: "Документация Verum: пошаговое руководство по тестированию."
locale: "ru"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "1f0f236a473554a3"
slug: "/ru/docs/tutorials/testing-walkthrough"
---

# Пошаговое руководство по тестированию — от нуля до зрелого набора тестов {#testing-walkthrough-from-zero-to-a-mature-suite}

Практическое руководство: мы создадим небольшой cog со строковыми утилитами и
вырастим его набор тестов от одной тривиальной проверки до тестов на основе свойств,
параметризованных сценариев, фиксации регрессий, бенчмарков и отчётов для
CI. Каждый фрагмент компилируется поставляемым бинарником `verum` —
никакого гипотетического синтаксиса.

Если вам нужен справочник вместо пошагового пути, переходите к **[Инструментарий
→ Тестирование](/ru/docs/tooling/testing)**.

## Подготовка {#setup}

```bash
verum new tx --profile application
cd tx
```

Мы создадим крошечную библиотеку для работы с текстом: `reverse`, `is_palindrome`,
`title_case`. Замените `src/lib.vr` (или создайте его) следующим кодом:

```verum
// src/lib.vr
module tx;

public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push(cl); }
        }
    }
    out
}
```

Нам понадобится минимальная функция `main`, чтобы `verum build` был доволен:

```verum
// src/main.vr
fn main() {
    print("tx — text utilities\n");
}
```

## Шаг 1 — Первый `@test` {#step-1-the-first-test}

Создайте `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Запустите его:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, parallel=false)
test reverse.reverse_hello ... ok (210ms)

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total; finished in 220ms
```

Две вещи, которые полезно знать:

- Исполнитель тестов нашёл `reverse_hello` благодаря атрибуту `@test`
  и назвал его `reverse.reverse_hello` (файл.функция).
- `(210ms)` — это **полное время, включая AOT-компиляцию**. Для быстрых
  итераций во время разработки используйте `--interp`:

```bash
$ verum test --interp
test reverse.reverse_hello ... ok (0.21ms)
```

На два порядка быстрее на маленьком тесте — имейте это в виду
при разработке.

## Шаг 2 — Много вариантов с `@test_case` {#step-2-many-cases-with-testcase}

Мы могли бы написать `reverse_world`, `reverse_empty` и т.д. как отдельные
функции. Но лучше: сложить атрибуты `@test_case` над одной функцией и дать
исполнителю развернуть их автоматически.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Каждый вариант получает собственное имя теста:

```text
test reverse.reverse_table[0] ... ok
test reverse.reverse_table[1] ... ok
test reverse.reverse_table[2] ... ok
test reverse.reverse_table[3] ... ok
test reverse.reverse_table[4] ... ok
```

Если 3-я строка упадёт, вы увидите `reverse_table[3] ... FAILED` — даже
не нужно читать детали сбоя, чтобы понять, какой именно случай сломан. Сравните с
антипаттерном одного большого цикла `for`: первый сбой прерывает
цикл и скрывает все последующие строки.

Фильтрация одной строки работает так, как и ожидается:

```bash
verum test --filter "reverse_table\[3\]" --exact
```

## Шаг 3 — Первый тест свойств {#step-3-the-first-property-test}

Мы замечаем, что `reverse(reverse(x)) == x` *для любого `Text`*. Это
свойство — пусть тестовый каркас прогонит 100 случайных входов:

```verum
mount tx.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse.reverse_is_involutive ... ok (0.94ms)
```

Сотня входов менее чем за миллисекунду. Каркас выбрал случайные
строки из генератора `Text` (смесь печатных символов ASCII и экзотики Unicode
— эмодзи, комбинирующихся диакритических знаков, BMP).

Если нужна более глубокая проверка:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) { … }
```

## Шаг 4 — Поиск ошибки с помощью PBT {#step-4-find-a-bug-with-pbt}

Теперь `is_palindrome` и `title_case`. Добавьте:

```verum
mount tx.{is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Запустите:

```bash
$ verum test --interp
running 7 tests (tier=interpret, parallel=false)
test reverse.reverse_hello                    ... ok
test reverse.reverse_table[0]                 ... ok
test reverse.reverse_table[1]                 ... ok
test reverse.reverse_table[2]                 ... ok
test reverse.reverse_table[3]                 ... ok
test reverse.reverse_table[4]                 ... ok
test reverse.reverse_is_involutive            ... ok
test props.palindrome_after_reverse           ... ok
test props.title_case_idempotent              ... FAILED (3ms)

failures:

  --- props.title_case_idempotent ---
  property failed after 7 iterations
    seed: 0xa1b2c3d4e5f6a7b8
    original: ("É̀😀a")           ← случайный Unicode выявил ошибку
    shrunk: ("É̀")                ← сжато до двух кодовых точек с комбинирующимся знаком
    error: AssertionFailed { message: "assertion failed", pc: 73 }
    replay: verum test --filter 'props.title_case_idempotent' \
            -Z test.property_seed=0xa1b2c3d4e5f6a7b8

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Тестовый каркас:

1. Генерировал случайные строки, пока одна не нарушила свойство (итерация 7).
2. Сжал (shrink) вход до крайнего случая смены регистра из 2 кодовых точек.
3. Сохранил зерно (seed) в `target/test/pbt-regressions.json`.
4. Вывел однострочную команду для воспроизведения.

Посмотрите на сохранённое зерно:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0xa1b2c3d4e5f6a7b8",
      "first_seen": "2026-04-25T08:11:33Z",
      "shrunk_input": "(\"É̀\")"
    }
  ]
}
```

Закоммитьте этот файл. С этого момента каждый прогон в CI **сначала воспроизводит
это зерно**; если ошибка когда-либо вернётся, ваш набор тестов поймает её мгновенно.

## Шаг 5 — Исправьте ошибку и проследите за очисткой БД {#step-5-fix-the-bug-watch-the-db-prune}

Сжатый вход указал нам на вызов `to_lowercase().next()` —
`É̀` (E с грависом + комбинирующийся гравис сверху) состоит из двух кодовых точек, но
`to_lowercase()` возвращает итератор, который может выдать больше одного
символа. Исправление:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push_char(c);
            start_of_word = true;
        } else if start_of_word {
            for cu in c.to_uppercase() { out.push_char(cu); }
            start_of_word = false;
        } else {
            for cl in c.to_lowercase() { out.push_char(cl); }
        }
    }
    out
}
```

Перезапустите:

```bash
$ verum test --interp --filter title_case
test props.title_case_idempotent ... ok (1ms)
```

Зерно из БД регрессий было воспроизведено первым (по-прежнему привязанное к ошибочному
входу), исправление его прошло, и запись была **удалена автоматически**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

БД хранит только *падающие в данный момент* зёрна. Исправление ошибок не
требует ручного обслуживания.

## Шаг 6 — Ограниченные генераторы на базе типов-уточнений {#step-6-bounded-refinement-driven-generators}

Добавьте тест, проверяющий сохранение длины:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Это уже лаконично. Но предположим, вам нужно протестировать функцию, которая
*требует* малых входных значений. Типы-уточнения напрямую питают генератор:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // … ручная оптимизация для малых n; границы проверяются типом
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Генератор читает `Int{ it >= 1 && it <= 64 }` и порождает значения внутри
этих границ; механизм сжатия тоже остаётся внутри границ. Никакого шаблонного кода.

## Шаг 7 — Фиксация регрессии с помощью `seed` {#step-7-locking-down-a-regression-with-seed}

Предположим, ошибка с `title_case` вернулась после рефакторинга. После исправления вы
хотите навсегда запечь *точный* исторический вход в набор тестов:

```verum
// регрессионный тест для issue #1234 — комбинирующиеся знаки в title_case
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_for_combining_marks(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Когда задан `seed`, каркас выполняет *ровно одну итерацию* на этом
зерне. По сути это `@test` с задокументированным историческим входом.

## Шаг 8 — Осознанный выбор уровня выполнения {#step-8-pick-a-tier-on-purpose}

Уровень по умолчанию — AOT. Используйте `--interp` для быстрой обратной связи при разработке,
а `--aot` — для сборок, которые запускает CI:

```bash
verum test --interp                       # цикл разработки
verum test --interp --filter title_case   # фокус на одной области
verum test --aot                          # проверка перед слиянием
verum test --aot --coverage               # генерация файлов profraw
```

Тесты свойств **всегда** выполняются через интерпретатор независимо от
`--tier` — см. **[Инструментарий → Тестирование свойств](/ru/docs/tooling/property-testing#how-a-property-is-run)**.

## Шаг 9 — Интеграция в CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Для Code Scanning (сбои отображаются прямо в diff-ах PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Для инфраструктуры, поддерживающей TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Не забудьте закоммитить `target/test/pbt-regressions.json` —
это небольшой JSON-файл, который навсегда фиксирует в наборе тестов
каждый исторический сбой PBT.

## Шаг 10 — Написание бенчмарка {#step-10-write-a-benchmark}

Чтобы измерить стоимость `reverse`, прогоняйте её многократно на одном и том же входе
и сравнивайте результаты между изменениями.

```verum
// benches/reverse_bench.vr
mount tx.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Сохраните базовую линию (baseline) перед оптимизацией:

```bash
verum bench --aot --save-baseline pre-opt
```

После внесения изменений сравните с ней:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Каркас помечает регрессию только тогда, когда изменение превышает 5 % И
95 %-е доверительные интервалы текущего прогона и базовой линии не пересекаются — должны
выполняться оба условия, чтобы единичные шумные запуски не давали ложных тревог.

## Шаг 11 — Отладка конкретного сбоя {#step-11-debugging-a-specific-failure}

Зерно, печатаемое при каждом сбое, делает отладку однострочной командой:

```bash
verum test --filter 'props.title_case_idempotent' \
  -Z test.property_seed=0xa1b2c3d4e5f6a7b8
```

Продвиньтесь дальше в интерактивном интерпретаторе — выводите промежуточные
значения, сужайте область поиска:

```verum
@property(seed = 0xa1b2c3d4e5f6a7b8)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}\n");          // одна итерация → безопасно печатать
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}\n");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` позволяет выводу `print` попадать прямо в терминал.

## Шаг 12 — Шпаргалка для мышечной памяти {#step-12-summary-of-muscle-memory}

| Задача | Команда |
|--------|---------|
| Быстрая локальная обратная связь | `verum test --interp` |
| Только один тест | `verum test --interp --filter foo` |
| Повтор одного сбоя теста свойств | `verum test --filter foo -Z test.property_seed=0x…` |
| Перед слиянием | `verum test --aot` |
| Список обнаруженных тестов | `verum test --list` |
| Запустить только игнорируемые | `verum test --ignored` |
| Все, включая игнорируемые | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Покрытие | `verum test --aot --coverage` |
| Сохранить baseline бенчмарка | `verum bench --aot --save-baseline main` |
| Сравнить с baseline | `verum bench --aot --baseline main` |

## Что дальше {#what-next}

- **[Инструментарий → Тестирование](/ru/docs/tooling/testing)** — полный справочник.
- **[Инструментарий → Тестирование свойств](/ru/docs/tooling/property-testing)** — подробный разбор генераторов и алгоритмов сжатия.
- **[Руководства → Лучшие практики тестирования](/ru/docs/guides/testing-best-practices)** — соглашения по проектированию, антипаттерны.
- **[Справочник → Команды CLI](/ru/docs/reference/cli-commands#verum-test)** — каждый флаг.
- **[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry#testing)** — каждый атрибут.
