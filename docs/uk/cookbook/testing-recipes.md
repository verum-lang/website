---
sidebar_position: 35
title: Рецепти тестування
description: "Документація Verum: Рецепти тестування."
locale: "uk"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/uk/docs/cookbook/testing-recipes"
---

# Рецепти тестування {#testing-recipes}

Короткі фрагменти, готові до копіювання, для патернів тестування, які трапляються
найчастіше. Розлогіший виклад див. у **[Посібниках → Найкращі практики
тестування](/uk/docs/guides/testing-best-practices)**.

## Швидкий старт {#quick-start}

Перевірте інваріант кругового перетворення (кодування/декодування) за
допомогою вбудованих у Verum функцій `assert`, `assert_eq` і `assert_ne`
(без макросуфікса `!`):

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Шпаргалка атрибутів та тверджень {#testing-cheat-sheet}

| Конструкція | Призначення |
|---|---|
| `@test` | Модульний або інтеграційний тест, що виявляється в `tests/*.vr` |
| `@test_case(a, b, expected)` | Рядок параметризованого табличного тесту |
| `@property` | Випадковий тест властивостей (типово `256` прогонів + стискання) |
| `@should_panic` / `@ignore("reason")` | Перевірка очікуваної паніки / тимчасово вимкнений тест |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Вбудовані твердження (без суфікса `!`) |
| `assert_approx_eq(left, right, eps)` | Позиційне твердження з допуском для чисел із рухомою комою |

## Властивість кругового перетворення (encode → decode = тотожність) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Використовуйте це для кожного серіалізатора: JSON, BSON, Protobuf, власних двійкових
форматів. Тестовий каркас безкоштовно перевірить від'ємні числа, MAX, MIN та граничні випадки.

## Алгебраїчні закони {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Алгебраїчні тотожності — найдешевші тести властивостей у світі,
і вони миттєво виявляють регресії після рефакторингу.

## Диференціальне тестування з еталонною моделлю {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — довірений еталон (сортує на місці)
    assert_eq(mine, expected);
}
```

Перевіряйте свій код проти повільного, але очевидного еталона. Розбіжність —
це помилка; властивість охоплює весь простір вхідних даних.

## Обмежені входи на основі уточнень {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

Генератор зчитує уточнення і залишається в `[0, 8192]`; засіб стискання (shrinker)
теж дотримується межі. Допоміжна функція `gen_len_in_range(...)` не потрібна.

## Ідемпотентність {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Усе, що має збігатися до канонічної форми: зведення регістру,
нормалізація URL, канонізація JSON, спрощення AST.

## Обернені пари {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — кругове перетворення через AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Коли ви маєте `f` і `f_inv`, властивість `f_inv(f(x)) == x`
(або `f(f_inv(y)) == y`) дає безкоштовне покриття.

## Асинхронний тест із таймаутом {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Виконавець тестів підтримує `async fn` автоматично; налаштування маніфесту `[test].timeout_secs`
служить зовнішнім обмежувачем.

## Підставний контекст (DI) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

Блоки `provide Ctx = value { ... }` обмежують область дії підставних реалізацій; бойове зв'язування
відновлюється при виході. Усе, що в продакшені використовує `using [X]`, стає ін'єктованим у
тестах.

## Тестування шляху паніки {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // Інша полярність, у тому самому тесті: коректне зняття НЕ повинно
    // перехоплюватися. Одностороння перевірка так само пройде проти
    // `catch_unwind`, який завжди відповідає `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` повертає `Result<T, PanicInfo>` — ніколи не `Result<T, Text>` —
тож ви можете оглянути перехоплене `PanicInfo` й перевірити як панічний,
так і непанічний шляхи. Для простих тверджень із типом повернення `Unit`,
яким потрібно лише підтвердити факт паніки, `core.base.panic.assert_panics(f)`
делегує безпосередньо до `catch_unwind(f)` і зазнає невдачі, якщо `f`
повертається нормально.

:::caution{title="Дві пастки під час перехоплення панік"}
**Пастка часу виконання — це не паніка.** `catch_unwind(|| { let _ = 10 / 0; })`
НЕ повертає `Err` — ділення на нуль аварійно завершується з
`Division by zero` ще до початку розкручування стека. Перехопити можна лише явний `panic(…)`
(та допоміжні засоби перевірки, побудовані на ньому, включно з `assert` і
`unreachable`).

**Тіло замикання, що закінчується інструкцією.** Для узагальненого
`catch_unwind<T, F: fn() -> T>` замикання, тіло якого закінчується крапкою з
комою (`|| { something_bad(); }`), може не вивести `T = Unit`. Завершуйте блок
явним `()` або пишіть тіло як вираз — `|| something_bad()`.
:::

## Параметризована регресія {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // історична помилка Unicode
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Додавайте рядок щоразу, коли випливає помилка; `[6]` стає історичним записом.

## Знімок через stdout {#snapshot-via-stdout}

Захопіть відрендерений вивід і порівняйте з еталонним (golden) файлом, закоміченим у
репозиторій. Корисно для будь-якого коду, контракт якого — *«видати саме цей
текст»*: форматери помилок, кодогенерація, pretty-принтери, довідкові екрани CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Оновіть еталон, коли вивід змінено навмисно:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Ізоляція нестабільного тесту {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* мережевий виклик */ }
```

```bash
verum test                          # пропускає його
verum test --include-ignored        # запускає його вручну
verum test --ignored                # лише купа нестабільних / пропущених
```

Не видаляйте нестабільні тести — вони єдиний сигнал, що щось іде
не так. Позначайте їх і виправляйте пізніше.

## Перевірка регресії бенчмарків у CI {#bench-regression-check-in-ci}

```bash
# до змін: зафіксувати поточні числа (записує target/bench/main.json)
verum bench --aot --save-baseline main

# після змін: вивести порівняльну таблицю з перевіркою значущості
verum bench --aot --baseline main --noise-threshold 5.0

# машинозчитуваний JSON (verum-bench/v1) для перевірки CI проти target/bench/main.json
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Регресія = медіана сповільнилася більше ніж на поріг І 95 % довірчі інтервали
не перетинаються. Мають виконуватися обидві умови.

## Дивіться також {#see-also}

- **[Посібники → Найкращі практики тестування](/uk/docs/guides/testing-best-practices)** — правила проєктування й антипатерни.
- **[Навчальні посібники → Проходження тестування](/uk/docs/tutorials/testing-walkthrough)** — повний шлях розробника.
- **[Інструменти → Тестування властивостей](/uk/docs/tooling/property-testing)** — довідник генераторів і засобів стискання.
- **[Кулінарна книга → Предикати, дружні до рефлексії](/uk/docs/cookbook/logic-functions)** — доведення інваріантів проти PBT.
