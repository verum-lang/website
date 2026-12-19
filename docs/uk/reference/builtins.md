---
sidebar_position: 8
title: Вбудовані функції
description: Повний реєстр функцій, що надаються компілятором — `print`, `assert`, `panic`, `join` та інші.
locale: "uk"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/uk/docs/reference/builtins"
---

# Вбудовані функції {#built-in-functions}

Невеликий набір функцій **надається самим компілятором**, а не
стандартною бібліотекою. Вони записуються як звичайні виклики функцій —
у Verum немає макросів із суфіксом `!`, як у Rust — однак їхня
реалізація жорстко вбудована в компілятор.

Ця сторінка є авторитетним реєстром, організованим за категоріями.

Посилання на граматику:

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## Введення-виведення {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

Записує свої аргументи до стандартного виведення, розділяючи їх пробілами,
та додає символ нового рядка наприкінці. Приймає довільну кількість значень,
що реалізують `Display`.

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   (форматний рядок)
```

`print` є **вбудованою функцією** — функціям, що її викликають, **не** потрібна
клауза `using [...]`. Стандартне виведення належить до невеликого набору
вбудованих ефектів (`print`, `eprint`, `println`, `assert`, `panic`,
`unreachable`, `todo`, `unimplemented`), які обходять механізм користувацьких
контекстів. Контексти, оголошені користувачем (`Logger`, `Database`, `Clock`, ...),
усе ще вимагають явного оголошення `using [...]`.

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

Ідентична `print`, але записує у стандартний потік помилок.

```verum
eprint(f"Error: could not open {path}");
```

## Перевірки тверджень {#assertions}

Перевірки тверджень (assertions) — це перевірки часу виконання, що викликають
`panic` у разі невдачі. У режимах `@verify(static)` або `@verify(formal)`
рушій SMT також перевіряє їх під час компіляції — хибне твердження з
доведеним контрприкладом стає помилкою компіляції.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

Викликає паніку, якщо `condition` не дорівнює `true`.

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

Обидві перевірки обчислюють спочатку лівий операнд, а потім правий, кожен по одному разу.
Вони використовують ту саму операцію рівності, що й `left == right`. `assert_eq` зазнає
невдачі, коли операнди відрізняються. `assert_ne` зазнає невдачі, коли вони виявляються рівними.
Передайте рядковий літерал третім аргументом, щоб уточнити повідомлення про порушене очікування.
Із двома аргументами повідомлення про помилку має вигляд `assertion failed: left != right`
або `assertion failed: left == right` відповідно.

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

Те саме, що й `assert`, але **вилучається у релізних збірках** (`verum build
--release`). Використовуйте для дорогих інваріантів на гарячих шляхах виконання.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## Керування потоком виконання {#control-flow}

Ці функції повертають **тип never** (`!`). Компілятор вважає
виклики цих функцій такими, що розходяться (diverging) — жоден подальший
код у цій області видимості не є досяжним.

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

Завершує поточну задачу або процес із повідомленням про помилку. У потоці
виконує розмотування стека (якщо розмотування увімкнено) і поширюється до
`nursery`; у `#[no_std]` аварійно перериває виконання.

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

Викликає паніку з повідомленням «unreachable code reached». Використовуйте
у гілках `match`, які вичерпують вхідні дані, але компілятор не може довести
їхню вичерпність, або в точках, де інваріанти гарантують неможливість виконання.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

Викликає паніку з повідомленням «not yet implemented». Семантично еквівалентна
`todo()`; використовуйте `unimplemented`, коли плануєте залишити тіло
нереалізованим (наприклад, заглушку інтерфейсу, яку має заповнити користувач).

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

Викликає паніку з повідомленням «todo». Використовуйте під час розроблення для
залишення тимчасових заглушок. Інструмент `verum lint` повідомляє про виклики `todo()` як про попередження.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## Асинхронні примітиви {#async-primitives}

Усі асинхронні вбудовані функції вимагають контексту асинхронного середовища виконання; див.
[асинхронність та конкурентність](/uk/docs/language/async-concurrency).

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// …до 8 аргументів
```

Виконує всі футури конкурентно. Повертає їхні результати у вигляді кортежу,
щойно всі вони завершаться. Якщо будь-яка футура запанікує, решта скасовуються,
а паніка піднімається знову.

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// …до 8 аргументів
```

Подібна до `join`, але достроково завершується при першому `Err`. Усі елементи
кортежу повинні мати однаковий тип помилки.

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

Виконує змінну кількість футур з однаковим типом результату. Повертає всі
результати як `List<T>`. Будь-яка паніка поширюється назовні.

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

Завершується, коли завершується **перша** футура. Повертає результат,
індекс футури-переможця та решту (ще не опитаних) футур.

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` досі живі — відкиньте їх або очікуйте повторно.
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

Обгортає синхронне значення у `Future<T>`, яка готова негайно.
Корисно для заглушок і потоку керування, що очікує футуру.

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

Закріплює значення за його поточною адресою в пам'яті, щоб самореферентні
футури можна було безпечно опитувати. Більшість користувачів стикаються з `pin` лише
через розгортання `async` — ручне використання потрібне рідко.

## Системні інтринсики та інтринсики часу {#time-system-intrinsics}

З модуля `core.intrinsics.runtime.time` — автоматично монтується у кожному когу.
Це прямі обгортки над годинниками ОС; вартість — один системний виклик або
один виклик `mach_absolute_time` / `QueryPerformanceCounter` на відповідній платформі.

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

Наносекунди від непрозорої, монотонно зростальної точки відліку
(завантаження ядра в Linux; `mach_absolute_time` у macOS). Повернене
значення не прив'язане до епохи Unix — використовуйте його лише для *різниць*.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

Нечутливий до коригувань системного годинника (стрибки NTP, літній час, ручне налаштування).
Єдиний правильний вибір для бенчмаркінгу, тайм-аутів і обмеження частоти запитів.

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Наносекунди від епохи Unix (1970-01-01T00:00:00Z UTC). Використовуйте для
міток часу та журналів; **не** для вимірювання інтервалів — цей годинник
може йти назад.

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Цілі секунди від епохи Unix. Ті самі застереження, що й для
`realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

Кількість логічних CPU, як її бачить ядро ОС. Використовуйте для визначення
розміру пулів потоків або розгалуження черг задач. Збігається зі значенням,
яке асинхронний планувальник обирає автоматично при `async_worker_threads = 0`.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

Блокує поточний потік (або задачу, якщо викликано з `async` fn) щонайменше
на вказану тривалість. Точність залежить від ОС — у Linux `sleep_ns` зводиться
до `nanosleep`; у macOS — до `mach_wait_until`.

Використовуйте в асинхронному коді ощадливо — надавайте перевагу скасовуваним
затримкам з асинхронного середовища виконання (`time.sleep(...).await`).

## Форматні рядки (`f"..."`) {#format-strings-f}

Це не функція, але вона тісно пов'язана з `print`. `f"..."` — це літерал,
у якому підстановки `{expr}` перевіряються системою типів. Граматику див.
у [Тегованих літералах](/uk/docs/language/tagged-literals).

Специфікації форматування використовують двокрапку як роздільник:

```verum
f"{value:04}"                 // доповнити нулями до ширини 4
f"{price:.2}"                 // 2 знаки після коми
f"{p:>10}"                    // вирівнювання праворуч, ширина 10
f"{msg:^.20}"                 // по центру, обрізати до 20
f"{bytes:#x}"                 // шістнадцятковий формат з префіксом 0x
f"{value:?}"                  // налагоджувальне подання
```

Мінімова специфікацій форматування:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## Що *не* є вбудованою функцією {#what-is-not-a-built-in}

Декілька конструкцій виглядають як вбудовані функції, але є елементами стандартної бібліотеки або граматики:

- `select { … }` — вираз, а не виклик. Див.
  [асинхронність та конкурентність](/uk/docs/language/async-concurrency).
- `nursery { … }` — вираз з опціями та обробниками.
- `format` — такої функції не існує; використовуйте `f"..."`.
- `matches!` — Verum використовує оператор `is`: `value is Some(x)`.
- `vec!` / `list!` / `hashmap!` — використовуйте синтаксис літералів
  (`[1, 2]`, `{k: v, ...}`) або конструктори (`Set.from(...)`,
  `Map.from(...)`).

## Див. також {#see-also}

- **[Метафункції](/uk/docs/reference/meta-functions)** — аналоги часу компіляції
  з префіксом `@` (`@const`, `@cfg`, `@stringify`).
- **[Асинхронність та конкурентність](/uk/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`.
- **[Теговані літерали](/uk/docs/language/tagged-literals)** — `f"..."`.
