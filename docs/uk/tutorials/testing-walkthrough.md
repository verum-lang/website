---
sidebar_position: 12
title: Покроковий вступ до тестування
description: "Документація Verum: покроковий вступ до тестування."
locale: "uk"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/uk/docs/tutorials/testing-walkthrough"
---

# Покроковий вступ до тестування — від нуля до зрілого набору тестів {#testing-walkthrough-from-zero-to-a-mature-suite}

Практичний посібник: ми створимо невеликий ког для роботи з текстом і виростимо його набір тестів від одного тривіального твердження до тестів на основі властивостей, параметризованих випадків, фіксації регресій, бенчмарків та виводу для CI. Кожен фрагмент компілюється поставленим бінарним файлом `verum` — жодного гіпотетичного синтаксису.

Якщо вам потрібен довідник замість покрокової історії, перейдіть до **[Інструментарій → Тестування](/uk/docs/tooling/testing)**.

## Швидкий старт {#quick-start}

Запустіть автономну перевірку текстової утиліти, яка демонструє як конкретні
твердження, так і властивість ідемпотентності, перш ніж розгортати повноцінний
проєкт `verum test`:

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

## Налаштування {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Ми напишемо невеличку бібліотеку для обробки тексту: `reverse`, `is_palindrome`, `title_case`. Замініть `src/lib.vr` на:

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

Зверніть увагу на тонку помилку, приховану в `title_case`: ми спробували пропустити переведення у верхній регістр символів, які вже є великими, через що вони потрапляють у гілку `else` і натомість перетворюються на малі. На кроці 4 тестування на основі властивостей автоматично знайде й стисне цю помилку.

Видаліть згенерований `tests/lib_test.vr` перед додаванням наших тестових файлів.

## Крок 1 — перший `@test` {#step-1-the-first-test}

Створіть `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Запустіть:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Дві речі, які варто знати:

- Запускач знайшов `reverse_hello` завдяки атрибуту `@test` і назвав його `reverse::reverse_hello` (`файл::функція`).
- Типовий рівень AOT компілює нативний виконуваний файл для кожного тестового файлу. Для швидких ітерацій у циклі розробки використовуйте `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Крок 2 — багато випадків із `@test_case` {#step-2-many-cases-with-testcase}

Ми могли б написати `reverse_world`, `reverse_empty`, … як окремі функції. Краще: нанизати `@test_case` на одну функцію і дозволити запускачу розгорнути їх.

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

Кожен випадок отримує власну назву тесту:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Якщо падає рядок 3, ви бачите `reverse::reverse_table[3] ... FAILED` — не потрібно вчитуватися в повідомлення про помилку, щоб зрозуміти, який рядок зламався. Порівняйте це з антипатерном одного великого циклу `for`: перша невдача зупиняє цикл і приховує всі наступні рядки.

Фільтрація одного рядка працює за точним збігом рядків:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Крок 3 — перший тест властивостей {#step-3-the-first-property-test}

Ми помічаємо, що `reverse(reverse(x)) == x` *для кожного Text*. Це властивість — нехай система тестування прожене випадкові вхідні значення (256 за замовчуванням, налаштовується через `[test].proptest_cases` у `verum.toml`):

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

Система тестування генерує випадкові рядки з генератора `Text` (друковані символи ASCII, а також багатобайтові кодові точки Unicode).

Якщо хочете ретельнішої перевірки:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Крок 4 — пошук помилки за допомогою PBT {#step-4-find-a-bug-with-pbt}

Тепер протестуйте `is_palindrome` і `title_case`. Створіть `tests/props.vr`:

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

Запустіть:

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

Система тестування:

1. Генерувала випадкові рядки, доки один не зламав властивість (ітерація 4).
2. Стиснула 16-символьний проблемний вхід до одного символу `("c")`.
3. Зберегла початкове число (seed) у `target/test/pbt-regressions.json`.
4. Надрукувала однорядкову команду для відтворення.

Перегляньте збережений seed:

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

Закомітьте цей файл. Відтепер кожен запуск CI **відтворюватиме цей seed першим**; якщо помилка колись повернеться, ваш набір тестів спіймає її миттєво.

## Крок 5 — виправлення помилки та очищення бази регресій {#step-5-fix-the-bug-watch-the-db-prune}

Стиснутий вхід `("c")` одразу викриває хибу: перший прохід перетворює `"c"` на `"C"`, а на другому проході умова `start_of_word && !c.is_uppercase()` дорівнює `false`, тому гілка `else` повертає `"C"` назад у малу літеру `"c"`. Виправте `title_case` у `src/lib.vr`:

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

Перезапустіть:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Seed із бази регресій було відтворено першим (він усе ще прив'язаний до seed, на якому стався збій), виправлення його пройшло, і запис **автоматично видалено**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

База зберігає лише ті seed, які *падають зараз*. Виправлення помилок не потребують жодного ручного обслуговування.

## Крок 6 — обмежені генератори на основі типів-уточнень {#step-6-bounded-refinement-driven-generators}

Додайте тест зі збереженням довжини:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Це вже лаконічно. Але припустімо, ви хочете протестувати функцію, яка *вимагає* малих вхідних значень. Типи-уточнення живлять генератор:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Налаштовано вручну для малих n; межі перевірено типом.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Генератор зчитує `Int{ it >= 1 && it <= 64 }` і видає значення в цих межах; стискач (shrinker) також залишається в цих межах. Нуль шаблонного коду.

## Крок 7 — фіксація регресії через `seed` {#step-7-locking-down-a-regression-with-seed}

Припустімо, помилка з `title_case` повернулася під час рефакторингу. Після виправлення ви хочете назавжди вшити *точний* історичний `seed` у набір тестів:

```verum
// Регресійний тест — великі початкові літери слів у title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Коли задано `seed`, система запускає *рівно одну ітерацію* на цьому seed. Фактично це `@test` із задокументованим історичним входом.

## Крок 8 — свідомий вибір рівня виконання {#step-8-pick-a-tier-on-purpose}

Рівень за замовчуванням — AOT. Використовуйте `--interp` для швидкого зворотного зв'язку під час розробки, а `--aot` — для збирання, яке виконує CI:

```bash
verum test --interp                       # цикл розробки
verum test --interp --filter title_case   # фокус на одній ділянці
verum test --aot                          # перевірка перед злиттям
verum test --aot --coverage               # інструментування лічильників входу для кожної функції
```

`--coverage` інструментує тестові бінарні файли AOT лічильниками входу в кожну функцію та звітує, скільки функцій було інструментовано (експорт у зовнішні формати на кшталт `.profraw` / `llvm-cov` ще не реалізовано). Тести властивостей **завжди** виконуються через інтерпретатор незалежно від `--tier` — дивіться **[Інструментарій → Тестування властивостей](/uk/docs/tooling/property-testing#how-a-property-is-run)**.

## Крок 9 — інтеграція в CI {#step-9-wire-it-into-ci}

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

Для Code Scanning (збої відображаються безпосередньо в дифах PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Для інфраструктури з підтримкою TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Не забудьте закомітити `target/test/pbt-regressions.json` — це невеликий JSON-файл, який назавжди фіксує кожен історичний збій PBT у наборі тестів.

## Крок 10 — написання бенчмарку {#step-10-write-a-benchmark}

Щоб виміряти вартість `reverse`, запустіть її багаторазово на тому самому вході й порівняйте результати між змінами. `verum bench` багаторазово викликає кожну функцію `@bench` без аргументів на етапах прогріву та вимірювання:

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

Збережіть базову лінію перед оптимізацією:

```bash
verum bench --aot --save-baseline pre-opt
```

Після зміни порівняйте з нею:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Система сигналізує про регресію лише тоді, коли зміна перевищує 5 % І 95 %-ві довірчі інтервали поточного та базового вимірювань не перетинаються — мають виконуватися обидві умови, щоб поодинокі шумні запуски не давали хибних тривог.

## Крок 11 — налагодження конкретного збою {#step-11-debugging-a-specific-failure}

Значення `seed`, що друкується при кожному збої, перетворює налагодження на один рядок:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Підіть далі з інтерактивним інтерпретатором — надрукуйте проміжні значення, звузьте проблему:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // одна ітерація -> безпечно друкувати
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` дозволяє виводу потрапляти у ваш термінал.

## Крок 12 — шпаргалка команд {#step-12-summary-of-muscle-memory}

| Задача | Команда |
|------|---------|
| Швидкий локальний зворотний зв'язок | `verum test --interp` |
| Лише один тест | `verum test --interp --filter foo` |
| Відтворення одного збою властивості | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Перед злиттям | `verum test --aot` |
| Перелік знайдених тестів | `verum test --list` |
| Запустити лише ігноровані | `verum test --ignored` |
| Усі разом із ігнорованими | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Покриття | `verum test --aot --coverage` |
| Зберегти базову лінію бенчмарку | `verum bench --aot --save-baseline main` |
| Порівняти з базовою лінією | `verum bench --aot --baseline main` |

## Що далі {#what-next}

- **[Інструментарій → Тестування](/uk/docs/tooling/testing)** — повний довідник.
- **[Інструментарій → Тестування властивостей](/uk/docs/tooling/property-testing)** — глибокий розбір генераторів і стискачів.
- **[Посібники → Найкращі практики тестування](/uk/docs/guides/testing-best-practices)** — угоди проєктування, антипатерни.
- **[Довідник → Команди CLI](/uk/docs/reference/cli-commands#verum-test)** — кожен прапорець.
- **[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry#testing)** — кожен атрибут.
