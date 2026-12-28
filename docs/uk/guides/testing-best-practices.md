---
sidebar_position: 7
title: "Найкращі практики тестування"
description: "Документація Verum: найкращі практики тестування."
locale: "uk"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/uk/docs/guides/testing-best-practices"
---

# Найкращі практики тестування {#testing-best-practices}

Вичерпний посібник зі створення підтримуваних, швидких і *надійних*
наборів тестів у Verum. Кожна рекомендація тут відповідає запускачу тестів —
усі показані в прикладах атрибути, твердження та прапорці CLI підтримуються
командами `verum test` і `verum bench`.

:::tip{title="Ґрунтується на запускачі тестів verum"}
Усі виклики тверджень (assertions), атрибути та прапорці CLI, наведені нижче,
відповідають реалізації запускача в `test.rs`, `property.rs` і `bench.rs`, а також
`core/base/panic.vr`. Контекстні моки використовують стандартні прив'язки `provide`
із користувацькими фейковими реалізаціями.
:::

Щодо користувацького інтерфейсу (команди, формати виводу, база регресій)
див. **[Інструментарій → Тестування](/uk/docs/tooling/testing)** та **[Інструментарій →
Властивісне тестування](/uk/docs/tooling/property-testing)**. Ця сторінка присвячена тому,
*як користуватися ними ефективно*.

## Швидкий старт {#quick-start}

Тримайте модульні перевірки детермінованими й таблично керованими за допомогою
вбудованих у Verum функцій `assert_eq` і `assert_ne`:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Коротко (TL;DR) {#tl-dr}

1. За замовчуванням обирайте `@property` замість `@test` щоразу, коли функція
   приймає типізовані вхідні параметри — генератори на основі уточнень дають покриття безплатно.
2. Одне твердження на тестовий шлях; нехай по-тестова звітність запускача
   сама підкаже, який саме шлях упав.
3. Позначайте повільні тести через `@ignore("…")`, а не коментуйте
   їх — прапорець `--include-ignored` залишає можливість їх запускати.
4. Використовуйте `@test_case` для табличних тестів; утримуйтеся від циклу `for`
   усередині одного тесту — суфікс `[N]` дає точну адресу збою.
5. Порівняння чисел з рухомою комою фіксуйте через `assert_approx_eq`. Завжди.
6. Комітьте `target/test/pbt-regressions.json` — це робить нестабільні збої
   постійними регресійними перевірками, і CI більше не дасть кожному з них повторитися.
7. Рівень за замовчуванням — AOT недарма: `--interp` використовуйте для швидкого
   внутрішнього циклу розробки, а `--aot` — для тієї збірки, яку запускатиме користувач.
8. У CI віддавайте перевагу `--format junit`; для людей — `pretty`/`terse`. JSON потрібен,
   коли ви будуєте власний дашборд.

## Іменування, структура, область дії {#naming-layout-scope}

### Де живуть файли {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # продакшн-код
├── tests/
│   ├── arith.vr         # один файл .vr на одну цілісну область
│   ├── parser.vr
│   └── fixtures/        # еталонні файли, знімки, JSON-фікстури
└── verum.toml
```

`verum test` рекурсивно обходить `tests/*.vr`. Кожен файл розбирається й
компілюється незалежно. Базове ім’я файлу стає міткою модуля
у виводі тестів: `tests/arith.vr` → `arith::test_name`.

### Іменування тестів {#naming-tests}

Обирайте імена, що читаються як твердження *про систему*, а не команди
*для запускача тестів*:

```verum
// добре — читається як твердження
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// уникайте — переповідає очевидне
@test fn test_list() { … }
@test fn check_thing() { … }
```

Групуйте пов’язані твердження в одному файлі. Поодиноке ім’я тесту, загублене
в морі непов’язаних тестів, згодом важко знайти.

### Одна зона відповідальності на файл {#one-concern-per-file}

Якщо `tests/parser.vr` розростається понад ~20 тестів, що охоплюють розрізнені
аспекти (наприклад, лексер + парсер + порівняння AST), розділіть його. Запускач
компілює пофайлово; менші файли швидше перекомпілюються під час правок.

## Твердження (assertions) — обирайте правильне {#assertions-pick-the-right-one}

| Ситуація | Твердження |
|-----------|-----------|
| Булевий предикат | `assert(cond, "msg")` |
| Рівність для типів `Eq` | `assert_eq(left, right)` |
| Нерівність | `assert_ne(a, b)` |
| Порівняння чисел з рухомою комою | `assert_approx_eq(a, b, tol)` |
| Перевірка діапазону | `assert_between(v, lo, hi)` |
| Список у порядку зростання | `assert_is_sorted(&xs)` |
| Належність до колекції | `assert_contains(&xs, &needle)` |
| Очікування паніки | `catch_unwind(\|\| risky())` (з `core.base.panic`) |
| Успіх Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Помилка Optional/Result | `assert_none`, `assert_err` |

Третій рядковий літерал у `assert_eq` або `assert_ne` додає повідомлення про збій, специфічне для цього тесту.

### Порівняння чисел з рухомою комою — помилка, яку ніколи не варто писати {#float-comparison-the-one-bug-to-never-write}

```verum
// Неправильно. 0.1 + 0.2 != 0.3 в IEEE 754. Цей тест падає на реальних CPU.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Правильно.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Допуск за замовчуванням становить `1e-9`; звужуйте або розширюйте його в кожному тесті відповідно до
очікуваної похибки операції.

### Власні повідомлення — кажіть, що саме не так, а не що впало {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// шум — макрос твердження і так скаже мені, що X != Y
assert_eq(a, b, "values not equal");

// сигнал — тепер я знаю, чому це могло статися
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` проти `@property` — дерево рішень {#test-vs-property-a-decision-tree}

```
Чи приймає функція типізовані параметри, що відображаються на генератори PBT
(Bool, Int, уточнений Int, Float, Text, Maybe, Result, List, Ordering, кортежі)?
├── Так
│   ├── Це властивість «для ВСІХ входів із домену X виконується P»?  →  @property
│   ├── Лише кілька конкретних випадків?                             →  @test_case (параметризація)
│   └── Один вручну дібраний випадок?                                →  @test
└── Ні (зміна стану, IO, async, користувацький тип не підтримується PBT)
    └── @test
```

**Приклади:**

```verum
// твердження про всі цілі числа — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// вручну дібрані граничні випадки — @test_case приймає скалярні літерали (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 циклічно згортається до Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// змінює стан, без параметрів — звичайний @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Властивісні тести — проєктування під мінімізацію (shrinking) {#property-tests-designing-for-shrinking}

Запускач мінімізує кожен контрприклад до найменшого. Щоб отримувати корисні
мінімізації, пишіть властивості так, щоб **менші хибні вхідні дані залишалися
валідними**:

```verum
// Добре — кожен Int є валідним входом, вільно мінімізується.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Погано — властивість спрацьовує лише для непорожніх списків; мінімізатор не може
// звести xs до [] через ранній return, тож збій фіксується на
// випадковій довжині, яку викинув ГВЧ, а не на мінімальному контрприкладі.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Добре — сконструюйте непорожній список з окремого головного елемента та хвоста,
// щоб кожен згенерований вхід був валідним, а `tail` вільно мінімізувався до [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Якщо сумніваєтеся, запустіть `verum test --filter your_prop` двічі й подивіться на
сіди (seeds) у базі регресій. Якщо повторні падіння зводяться до
одного й того самого мінімального значення, ваша властивість сформульована добре.

### Вибір `runs` і `seed` {#picking-runs-and-seed}

```verum
// За замовчуванням — виконує `[test].proptest_cases` (типово 256).
@property fn fast(x: Int) { … }
```

Налаштовуйте кількість випадків і детермінований сід (seed) відтворення у `verum.toml`
(`[test].proptest_cases` та `[test].property_seed = "0x..."`) або через
перевизначення CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Потестові іменовані аргументи, як-от `@property(runs = ...)` або
`@property(seed = ...)`, наразі не розбираються обробником аргументів
атрибутів і під час виконання ігноруються.)

## `@test_case` — табличні тести, зроблені правильно {#testcase-table-driven-tests-done-right}

Кожен виклик `@test_case` породжує окремий тест `name[N]`. Запускач
звітує про кожен незалежно — збої вказують на точний рядок.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // юнікод — рахуємо символи, а не байти
@test_case("a\u{0301}", 2)      // складений символ: a + комбінований наголос
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Вивід:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← рядок зі складеним символом
```

**Антипатерн: цикл `for` усередині одного тесту:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Перший же збій перериває цикл; ви не дізнаєтеся про наступні
рядки, доки не виправите перший. З `@test_case` кожен рядок запускається
незалежно, і ви бачите всю картину збоїв за один раз.

## Ігнорування тестів — залишайте слід у документації {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Запустити всі тести включно з проігнорованими:
```bash
verum test --include-ignored
```

Запустити *лише* проігноровані (наприклад, коли розбираєте купу нестабільних тестів):
```bash
verum test --ignored
```

Аргумент `reason` — це необов'язковий пояснювальний текст; завжди вказуйте його,
щоб пропущені тести залишалися самодокументованими.

## Фільтрація, точний збіг і аварійний вихід `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# збіг за підрядком — швидко, але неточно
verum test --filter parser

# точний збіг — коли фільтр занадто широкий
verum test --filter "parser::handles_empty_input" --exact

# негативний фільтр — виключити те, що занадто охоче потрапляє під
# збіг за підрядком. Можна повторювати.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Логіка фільтрації:
1. `--filter` залишає будь-яку назву, що містить рядок (або точно збігається за `--exact`).
2. `--skip <PAT>` прибирає з решти будь-яку назву, що містить `PAT`.
3. `--ignored` / `--include-ignored` додатково уточнюють активний набір.

## Вибір рівня виконання — коли який використовувати {#tier-choice-when-to-use-which}

`verum test --interp` (Рівень 0):

| Використовуйте для | Не використовуйте для |
|------------|------------------|
| Швидкої ітерації у внутрішньому циклі розробки | Інтеграційних тестів, що запускають підпроцеси |
| Відтворення збою `@property` з повною діагностикою | Інструментації покриття (`--coverage` націлено на AOT-збірки) |
| Тестів, які інтенсивно звертаються до примітивів FFI | Фінальної перевірки перед злиттям |

`verum test --aot` (Рівень 1, за замовчуванням):

| Використовуйте для | Не використовуйте для |
|------------|------------------|
| Перевірок (gates) у CI та валідації автономного SDK | Швидкого локального відгуку (розігрів LLVM відчутний) |
| Нативної валідації на рівні релізу | Поодинокого відтворення тесту під час зневадження |
| Реальних перевірок продуктивності | Інтерактивних правок у внутрішньому циклі |

Коли AOT та інтерпретатор розходяться в результатах, сама розбіжність *і є багом*.
Створіть звіт про помилку.

## Паралелізм тестів {#test-parallelism}

У `verum.toml`:

```toml
[test]
parallel     = true        # типово: true (встановіть false для послідовного виконання)
timeout_secs = 60          # типово: 60; 0 = без тайм-ауту на тест
```

Перевизначення кількості потоків через CLI, коли `parallel = true` (типово
`--aot` використовує 2 воркери для обмеження паралельного споживання пам'яті
LLVM, а `--interp` — кількість ядер CPU хоста):

```bash
verum test --test-threads 4    # обмежити 4 воркерами
verum test --test-threads 1    # виконувати послідовно попри [test].parallel
```

Паралельне виконання ввімкнене за замовчуванням (`parallel = true`), тому
тести не повинні ділити змінний глобальний стан. Якщо набір тестів залежить
від спільного зовнішнього стану, встановіть `parallel = false` у `verum.toml`
(або передайте `--test-threads 1`) і задокументуйте причину, щоб
конкурентність можна було одразу виключити під час діагностики збоїв.

### Асинхронні тести {#async-tests}

Зауважте, що згенерована обгортка запускача `verum test` викликає кожну
функцію `@test` синхронно (`public fn {runner}() -> Int { {name}(); 0 }`),
тому керуйте асинхронною логікою явно через синхронну тестову обгортку або
локальний виконавець часу виконання, а не очікуйте, що `@test` автоматично
опитуватиме голу `async fn`, і перевіряйте значення `Result` явно (`@test`,
що повертає `()`, не може поширювати помилки через `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Потрібен фіктивний годинник або суто тестовий контекст? Див. патерни тестування з
фіктивним годинником у **[Книга рецептів → Патерни відмовостійкості](/uk/docs/cookbook/resilience)**.

## Інтеграція із CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Для Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### Класичні / сумісні з TAP системи CI (Jenkins, BuildKite тощо) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Власні дашборди (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Схема JSON стабільна й дотримується формату `verum-pbt-regressions/v1` для
бази регресій та аналогічної схеми результатів бенчмарків. Порівнюйте
між запусками в CI, щоб виявляти регресії до їх потрапляння в основну гілку.

## Покриття коду {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` інструментує AOT-бінарні файли тестів масивом пофункційних
лічильників входів і повідомляє кількість інструментованих функцій. Експорт цих
лічильників у зовнішні формати профілів (такі як `.profraw` / `llvm-cov`) ще не
реалізовано; точний обсяг див. у розділі
**[Інструментарій → Тестування (Покриття)](/uk/docs/tooling/testing#coverage)**.

### Що відстежувати {#what-to-track}

Оцінюючи повноту тестування, надавайте перевагу **покриттю гілок (branch coverage)**
над звичайним покриттям рядків: гілка `match` з єдиним виразом може бути покрита
одним входом і водночас приховувати неперевірену гілку. Для проєктів із
верифікацією поєднуйте тестування гілок із контрактами уточнення та генераторами
`@property`.

## Бенчмаркінг — коли, що і як {#benchmarking-when-what-how}

### Коли варто писати `@bench` {#when-to-write-a-bench}

- Функція гаряча — вона помітна на флеймграфі `--profile` або займає
  відчутну частку у важливому для вас бенчмарку.
- Функція має завідомо погану альтернативу, перевагу над якою ви хочете продемонструвати
  (наприклад, «конкатенація рядків у 5× повільніша за Builder»).
- Ви страхуєтеся від регресій на конкретному гарячому шляху за допомогою
  перевірки базової лінії в CI.

### Коли НЕ варто писати `@bench` {#when-not-to-write-a-bench}

- Функція не є гарячою точкою. Витрати на бенчмарк = лише шум.
- Дисперсія настільки висока, що підсумковий ±CI95 ширший за ту
  регресію, яку ви хочете виявити. Спершу зменште дисперсію.
- Функція виконує I/O або системні виклики — вони повністю перекривають усе, що ми вимірюємо
  в тілі функції. Використовуйте мікробенчмарки для чистих обчислень.

### Конвенції {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // амортизувати накладні витрати на одну ітерацію

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Обирайте `ITERS` так, щоб один виклик `@bench` тривав ~1–10 мс. Надто
короткий прогін потоне в шумі таймера; надто довгий не дасть швидко
ітерувати цикл «правка–бенчмарк».

Для бенчмарків у режимі інтерпретатора (`--interp`) запускач вимикає
обмеження у 100M інструкцій VBC — див. **[Інструментарій → Властивісне
тестування](/uk/docs/tooling/property-testing#gotchas)**.

### Базові лінії (baselines) {#baselines}

```bash
# Зафіксуйте базову лінію, з якою кожен зможе порівнювати результати
verum bench --aot --save-baseline main

# Після вашої зміни порівняйте результати зі збереженою базовою лінією (людиночитний diff;
# зауважте, що `--format json` пригнічує вивід порівняння з базовою лінією, а `BenchResult`
# не містить поля `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Критерій значущості: регресія фіксується лише тоді, коли (a) медіана
зсунулася більше ніж на поріг шуму І (b) 95 % довірчі інтервали поточного
запуску та базової лінії не перетинаються. Мають виконуватися обидві умови.

## Робочий процес із базою регресій {#regression-db-workflow}

Комітьте `target/test/pbt-regressions.json` (це невеликий стабільний JSON).
Запуск у CI на чистому клоні проганяє всі історичні сіди, що падали,
**першими** — ще до генерації нових: ваш набір тестів *пам’ятає* про
минулі баги.

Коли сід із бази регресій проходить (бо баг виправлено),
запис автоматично видаляється. Виправлення бага = на один рядок менше в БД, без ручного догляду.

Якщо БД надмірно розрослася після рефакторингу:
```bash
rm target/test/pbt-regressions.json   # очистити; перегенерується з наступного збою
```

## Моки та фейки {#mocks-and-fakes}

Система контекстів Verum безпосередньо забезпечує впровадження залежностей.
Визначте фейкову реалізацію контексту та прив'яжіть її на час тесту за
допомогою `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// продакшн
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// тест
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Обмежений областю блок `provide Database = fake { ... }` прив'язує фейковий
контекст для свого тіла та відновлює зовнішній провайдер після виходу.
Використовуйте цей шаблон для детермінованих тестів, що задіюють
`using [Logger]`, `using [Clock]`, `using [Random]` і подібні контексти.

## Поширені антипатерни {#common-anti-patterns}

### Тест = продакшн-код, присипаний `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// ПОГАНО — зв’язаність: це дослівне переписування продакшн-коду не спіймає
// той самий клас багів, який є в продакшн-реалізації.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Тест має бути *незалежним* від продакшн-реалізації. Тестуйте відносно
**моделі** — повільної, але очевидної еталонної реалізації, вручну обчисленого
очікуваного результату або математичного інваріанта. Якщо ви ловите себе на тому,
що реалізуєте продакшн-логіку всередині тесту, ви нічого не тестуєте.

### Паузи `sleep` у тестах {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` — це прихована гонитва даних, прив’язана до того, чим саме зараз зайнята
ваша машина. Доведіть систему до відомого стану (примітив синхронізації,
цикл опитування з тайм-аутом, фіктивний годинник) і перевіряйте цей стан.

### Вимкнення нестабільного тесту через видалення {#disabling-a-flaky-test-by-deletion}

Такий тест — це канарейка в шахті. Не вбивайте її. `@ignore("requires external
platform fixture")` зберігає збій видимим у `--list` та в запусках
`--include-ignored`, не ламаючи CI. А потім *виправте баг*.

### Приховування логіки в тестовому помічнику {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 рядків підготовки */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Допоміжні функції — це нормально; помічники, що ховають логіку розгалужень від
тіла тесту — ні. Якщо `make_request` має власне дерево рішень, наведені вище
тести тестують помічника, а не вашу систему.

## Поради щодо продуктивності самого набору тестів {#performance-tips-for-the-test-suite-itself}

- **Компілюйте кожен файл із тестами один раз.** Запускач робить це автоматично;
  не робіть `mount` величезних транзитивних дерев лише заради виклику одного помічника.
- **Перевірки лише для `--release`** належать у `@cfg(debug_assertions)`,
  а не в тести. Зберігайте тести швидкими в режимі розробки.
- **Великі фікстури** зберігайте в `tests/fixtures/` і завантажуйте через
  `fs.read_to_string`. Не вставляйте 10-тисячорядковий JSON-літерал просто у
  тестовий файл — парсер розплачується за це на кожній перекомпіляції.
- **Групуйте пов’язані тести**, щоб файл мав невелику кількість імпортів.
  20 тестів, що ділять один змонтований модуль, компілюються швидше, ніж 20 файлів,
  кожен із яких монтує власну копію.
- **Підбирайте правильний розмір `[test].proptest_cases`.** Типові 256 випадків
  швидкі для циклів розробки; для нічного CI збільшуйте їх через
  `-Z test.proptest_cases=10000`.

## Дивіться також {#see-also}

- **[Інструментарій → Тестування](/uk/docs/tooling/testing)** — довідник на рівні прапорців.
- **[Інструментарій → Властивісне тестування](/uk/docs/tooling/property-testing)** — глибоке занурення у PBT.
- **[Довідник → Команди CLI](/uk/docs/reference/cli-commands#verum-test)** — усі прапорці.
- **[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry#testing)** — усі атрибути.
- **[Довідник → verum.toml](/uk/docs/reference/verum-toml)** — схема `[test]`.
- **[Перехід з Rust → тестування](/uk/docs/migrating/from-rust#testing)** — шпаргалка `cargo test` ↔ `verum test`.
