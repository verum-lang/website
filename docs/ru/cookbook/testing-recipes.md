---
sidebar_position: 35
title: "Рецепты тестирования"
description: "Документация Verum: Рецепты тестирования."
locale: "ru"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/ru/docs/cookbook/testing-recipes"
---

# Рецепты тестирования {#testing-recipes}

Короткие, готовые к копированию фрагменты для самых частых паттернов тестирования. Более подробное изложение см. в разделе **[Руководства → Лучшие практики тестирования](/ru/docs/guides/testing-best-practices)**.

## Быстрый старт {#quick-start}

Проверьте инвариант обратимости кодирования и декодирования с помощью
встроенных функций Verum `assert`, `assert_eq` и `assert_ne` (без макросуффикса `!`):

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

## Шпаргалка по атрибутам и утверждениям {#testing-cheat-sheet}

| Конструкция | Назначение |
|---|---|
| `@test` | Модульный или интеграционный тест в `tests/*.vr` |
| `@test_case(a, b, expected)` | Параметризованная строка табличного теста |
| `@property` | Случайный property-тест (по умолчанию `256` прогонов + минимизация примера) |
| `@should_panic` / `@ignore("reason")` | Проверка ожидаемой паники / временно отключённый тест |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Встроенные утверждения (без суффикса `!`) |
| `assert_approx_eq(left, right, eps)` | Позиционное утверждение с допуском для чисел с плавающей точкой |

## Свойство обратимости (encode → decode = тождество) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Используйте это для каждого сериализатора: JSON, BSON, Protobuf, ваших собственных бинарных форматов. Тестовая оснастка бесплатно подбросит отрицательные числа, `MAX`, `MIN` и граничные случаи.

## Алгебраические законы {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Алгебраические тождества — самые дешёвые property-тесты в мире, и они мгновенно ловят регрессии при рефакторинге.

## Дифференциальное тестирование с эталонной моделью {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — доверенный эталон (сортирует на месте)
    assert_eq(mine, expected);
}
```

Сверяйте свой код с медленным, но очевидным эталоном. Расхождение — это ошибка; свойство покрывает всё пространство входных данных.

## Ограниченные входные данные на основе типов-уточнений {#bounded-refinement-driven-inputs}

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

Генератор читает тип-уточнение и остаётся в пределах `[0, 8192]`; минимизатор (shrinker) тоже соблюдает эту границу. Вспомогательная функция вроде `gen_len_in_range(...)` не нужна.

## Идемпотентность {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Всё, что должно сходиться к канонической форме: приведение регистра, нормализация URL, канонизация JSON, упрощение AST.

## Взаимно обратные пары {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — цикл туда и обратно через AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Всякий раз, когда у вас есть `f` и `f_inv`, свойство `f_inv(f(x)) == x` (или `f(f_inv(y)) == y`) даёт бесплатное покрытие.

## Асинхронный тест с таймаутом {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Исполнитель тестов обрабатывает `async fn` автоматически; настройка `[test].timeout_secs` в манифесте задаёт внешний предел.

## Мокированный контекст (DI) {#mocked-context-di}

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

Блоки `provide Ctx = value { ... }` ограничивают область действия моков; боевые зависимости восстанавливаются при выходе. Всё, что в продакшене использует `using [X]`, становится подменяемым в тестах.

## Тестирование пути с паникой {#testing-a-panic-path}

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

    // Обратная полярность в том же тесте: допустимое снятие НЕ должно
    // перехватываться как ошибка. Односторонняя проверка точно так же
    // пройдёт для `catch_unwind`, который всегда возвращает `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` возвращает `Result<T, PanicInfo>` — никогда `Result<T, Text>` —
чтобы вы могли проинспектировать перехваченный `PanicInfo` и проверить как
паникующий, так и непаникующий пути. Для простых проверок с возвращаемым типом
`Unit`, которым нужно лишь подтвердить факт паники,
`core.base.panic.assert_panics(f)` делегирует напрямую в `catch_unwind(f)` и
завершается ошибкой, если `f` возвращается штатно.

:::caution{title="Два подводных камня при перехвате паник"}
**Ловушка времени выполнения — это не паника.** `catch_unwind(|| { let _ = 10 / 0; })`
НЕ возвращает `Err` — деление на ноль аварийно завершает выполнение с
`Division by zero` до начала раскрутки стека. Перехватить можно только явный
`panic(…)` (и построенные на нём вспомогательные утверждения, включая `assert`
и `unreachable`).

**Тело замыкания, заканчивающееся инструкцией.** Для обобщённой
`catch_unwind<T, F: fn() -> T>` замыкание, тело которого заканчивается точкой с
запятой (`|| { something_bad(); }`), может не вывести `T = Unit`. Завершайте
блок явным `()` или пишите тело в виде выражения — `|| something_bad()`.
:::

## Параметризованная регрессия {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // исторический баг с Unicode
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Добавляйте строку каждый раз, когда обнаруживается ошибка; `[6]` становится исторической записью.

## Снимки через stdout {#snapshot-via-stdout}

Захватывайте отформатированный вывод и сравнивайте его с эталонным (golden) файлом, зафиксированным в репозитории. Это полезно для любого кода, чей контракт — *«выдать именно этот текст»*: форматировщики ошибок, кодогенерация, pretty-принтеры, экраны справки CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Обновляйте эталон, когда вывод меняется намеренно: `file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Изоляция нестабильного теста {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* сетевой вызов */ }
```

```bash
verum test                          # пропускает его
verum test --include-ignored        # запускает вручную
verum test --ignored                # только нестабильные / отложенные тесты
```

Не удаляйте нестабильные тесты — они единственный сигнал того, что что-то не так. Помечайте их и исправляйте позже.

## Проверка регрессии бенчмарков в CI {#bench-regression-check-in-ci}

```bash
# до изменения: зафиксировать текущие показатели (записывает target/bench/main.json)
verum bench --aot --save-baseline main

# после изменения: вывести сравнительную таблицу с проверкой значимости
verum bench --aot --baseline main --noise-threshold 5.0

# машиночитаемый JSON (verum-bench/v1) для CI-проверки против target/bench/main.json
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

Регрессия = медиана стала медленнее больше чем на порог И 95 % доверительные интервалы не пересекаются. Оба условия должны выполняться одновременно.

## Смотрите также {#see-also}

- **[Руководства → Лучшие практики тестирования](/ru/docs/guides/testing-best-practices)** — правила проектирования и антипаттерны.
- **[Учебники → Прохождение тестирования](/ru/docs/tutorials/testing-walkthrough)** — полный путь разработчика.
- **[Инструментарий → Property-тестирование](/ru/docs/tooling/property-testing)** — справочник по генераторам и минимизаторам.
- **[Книга рецептов → Предикаты, пригодные для отражения](/ru/docs/cookbook/logic-functions)** — доказательства инвариантов против PBT.
