---
sidebar_position: 12
title: Пошаговое руководство по тестированию
description: "Документация Verum: пошаговое руководство по тестированию."
locale: "ru"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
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

## Быстрый старт {#quick-start}

Запустите автономную проверку текстовой утилиты, демонстрирующую как конкретные
утверждения, так и свойство идемпотентности, до создания каркаса полноценного
проекта `verum test`:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Подготовка {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Мы создадим крошечную библиотеку для работы с текстом: `reverse`, `is_palindrome`,
`title_case`. Замените `src/lib.vr` следующим кодом:

```verum
// src/lib.vr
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
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Обратите внимание на тонкую ошибку, спрятанную в `title_case`: мы попытались
пропускать перевод в верхний регистр для символов, которые уже заглавные, из-за
чего они попадают в ветку `else` и вместо этого переводятся в нижний регистр. На
шаге 4 тестирование на основе свойств автоматически найдёт и сожмёт этот пример.

Удалите сгенерированный `tests/lib_test.vr` перед добавлением наших тестовых файлов.

## Шаг 1 — Первый `@test` {#step-1-the-first-test}

Создайте `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Запустите его:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Две вещи, которые полезно знать:

- Исполнитель тестов нашёл `reverse_hello` благодаря атрибуту `@test`
  и назвал его `reverse::reverse_hello` (`файл::функция`).
- Уровень AOT по умолчанию компилирует нативный бинарный файл для каждого
  тестового файла. Для быстрых итераций во время разработки используйте `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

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
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Если 3-я строка упадёт, вы увидите `reverse::reverse_table[3] ... FAILED` — даже
не нужно читать детали сбоя, чтобы понять, какой именно случай сломан. Сравните с
антипаттерном одного большого цикла `for`: первый сбой прерывает
цикл и скрывает все последующие строки.

Фильтрация одной строки работает по точному совпадению имени:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Шаг 3 — Первый тест свойств {#step-3-the-first-property-test}

Мы замечаем, что `reverse(reverse(x)) == x` *для любого `Text`*. Это
свойство — пусть тестовый каркас прогонит случайные входные данные (по умолчанию
256, настраивается через `[test].proptest_cases` в `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

Каркас генерирует случайные строки с помощью генератора `Text` (печатные
символы ASCII, а также многобайтовые кодовые точки Unicode).

Если нужна более глубокая проверка:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Шаг 4 — Поиск ошибки с помощью PBT {#step-4-find-a-bug-with-pbt}

Теперь протестируем `is_palindrome` и `title_case`. Создайте `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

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
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Тестовый каркас:

1. Генерировал случайные строки, пока одна не нарушила свойство (итерация 4).
2. Сжал (shrink) 16-символьный ошибочный вход до одного символа `("c")`.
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
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Закоммитьте этот файл. С этого момента каждый прогон в CI **сначала воспроизводит
это зерно**; если ошибка когда-либо вернётся, ваш набор тестов поймает её мгновенно.

## Шаг 5 — Исправьте ошибку и проследите за очисткой БД {#step-5-fix-the-bug-watch-the-db-prune}

Сжатый вход `("c")` сразу выявляет дефект: первый проход превращает `"c"` в
`"C"`, а на втором проходе условие `start_of_word && !c.is_uppercase()`
оказывается `false`, поэтому ветка `else` снова переводит `"C"` в нижний регистр
`"c"`. Исправьте `title_case` в `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Перезапустите:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Зерно из БД регрессий было воспроизведено первым (по-прежнему привязанное к
ошибочному зерну), исправление его прошло, и запись была **удалена автоматически**:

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
    // Ручная оптимизация для малых n; границы проверяются типом.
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
хотите навсегда запечь *точное* историческое зерно в набор тестов:

```verum
// Регрессионный тест — заглавные начальные символы слов в title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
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
verum test --aot --coverage               # инструментирование счётчиков входа в каждую функцию
```

`--coverage` инструментирует бинарные файлы AOT-тестов счётчиками входа для
каждой функции и сообщает, сколько функций было инструментировано (экспорт во
внешние форматы, такие как `.profraw` / `llvm-cov`, пока не реализован).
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
и сравнивайте результаты между изменениями. `verum bench` многократно вызывает каждую
функцию `@bench` без аргументов на этапах прогрева и измерения:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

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
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Продвиньтесь дальше в интерактивном интерпретаторе — выводите промежуточные
значения, сужайте область поиска:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // одна итерация -> безопасно печатать
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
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
| Повтор одного сбоя теста свойств | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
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
