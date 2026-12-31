---
sidebar_position: 33
title: script
description: "Вбудоване скриптування — хост-програма на Verum компілює та виконує скрипти Verum під час виконання, у тому самому процесі, на тому самому інтерпретаторі VBC, з типізованим маршалінгом значень, хост-колбеками, одноразово скомпільованими сесіями та спільними світами."
status: partial
status_detail: "Тести відповідності інтерпретатора в core-tests/script/engine охоплюють Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval і класифікацію ErrorKind, поряд із регресійними тестами для хост-колбеків із захопленим оточенням та узагальнених хост-колбеків, ідентичності хоста й часу життя дескриптора Engine; повна ізоляція в пісочниці й паритет нативного AOT і надалі відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/uk/docs/stdlib/script"
---

# `core.script` — Verum як власна скриптова мова {#core-script-verum-as-its-own-scripting-language}

**Рівень:** Кільце 4 (`language-services`) · **Підключення:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` дає змогу хост-програмі на Verum динамічно компілювати й виконувати скрипти Verum під час виконання, у тому самому процесі, на тому самому інтерпретаторі VBC, на якому виконується сам хост — без жодної вторинної ВМ. Скаляри (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` та `Map` рекурсивно маршалюються на довільну глибину вкладення через межу хост/скрипт.

Обирайте `core.script`, коли вбудовуєте надані користувачем плагіни, рушії правил чи ігрові/робочі скрипти всередині хост-процесу Verum. Щодо автономних скриптів `.vr` командного рядка, що запускаються безпосередньо з оболонки, див. [Режим скриптів](/uk/docs/getting-started/script-mode) та [`core.shell.script`](/uk/docs/stdlib/shell#script).

## Вибір скриптового API {#choosing-a-scripting-api}

| Потреба | Використовуйте | Основна поверхня |
| --- | --- | --- |
| Одноразове динамічне обчислення з хостовими глобальними змінними та колбеками | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Обчислення з обмеженням ресурсів: лімітами пам’яті, палива та системного часу | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Одноразова компіляція (одного або кількох модулів) і багаторазові виклики на спільній купі | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL або блокнот зі станом, що зберігає спільні глобальні змінні й купу між запусками цілих скриптів | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Автономні CLI-скрипти `.vr`, що запускаються безпосередньо з оболонки (без вбудовування в хост) | [Режим скриптів](/uk/docs/getting-started/script-mode), [`core.shell.script`](/uk/docs/stdlib/shell#script) | Виконавець із шебангом/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Швидкий старт {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Поверхня публічного API (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` повторно експортує шість основних типів із `core.script.engine`:

| Тип | Роль |
| --- | --- |
| `Engine` | `affine` хостова поверхня компіляції та виконання (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; звільняється в `Drop`) |
| `Session` | `affine` дескриптор одноразової компіляції для одного або кількох скомпонованих скриптів зі спільною купою (`call(fn_name)`; звільняється в `Drop`) |
| `World` | `affine` персистентне середовище обчислень, чия спільна таблиця та купа зберігаються між обчисленнями цілих скриптів (`new`, `eval(source)`; звільняється в `Drop`) |
| `ScriptValue` | Маршальоване межове значення: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Результат виконання: `Ok(ScriptValue)` або `Err(Text)` |
| `ErrorKind` | Категорія збою, яку повертає `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` проти `Session` проти `World` {#engine-vs-session-vs-world}

| Дескриптор | Модель компіляції | Стан і час життя купи | Хостові глобальні змінні / колбеки | Найкраще підходить для |
|---|---|---|---|---|
| `Engine` | Компілює на кожному `eval` / `call` / `call_args` | Свіжа купа на кожен виклик; ліміти задаються через `Engine.sandboxed(...)` | Підтримує `set_*` глобальні змінні та `register` колбеки | Одноразового обчислення правил, недовірених фрагментів і створення дескрипторів `Session` |
| `Session` | Компілюється один раз через `Engine.load` / `link` / `link2`, викликається багато разів через `call(fn_name)` | Спільна купа між усіма викликами `call` у сесії | Успадковує глобальні змінні й колбеки рушія на момент створення | Гарячих циклів плагінів, багатомодульних скриптів і повторних викликів колбеків |
| `World` | Компілює кожен `eval(source)` динамічно відносно наявного світу | Персистентна купа й спільна таблиця, що зберігаються між обчисленнями цілих скриптів | Самодостатній персистентний стан обчислень | Інтерактивних REPL, блокнотів зі станом та інкрементальних скриптових робочих просторів |

### Методи `Engine`, `Session` та `World` {#engine-session-and-world-methods}

| Отримувач | Метод | Сигнатура | Поведінка |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Створює рушій із типовими (дозвільними) лімітами |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Створює рушій з обмеженням ресурсів (`0` залишає відповідний ліміт необмеженим) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Задає хостову глобальну змінну `Int`, доступну через `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Задає хостову глобальну змінну `Text`, доступну через `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Задає хостову глобальну змінну `Bool`, доступну через `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Задає хостову глобальну змінну `Float`, доступну через `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Маршалює глобальний `List`, доступний через `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Маршалює глобальний `Map`, доступний через `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Реєструє хостовий колбек, що викликається через `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Компілює та запускає `main` у `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Компілює `source` та викликає іменовану точку входу `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Компілює `source` та викликає `fn_name` із позиційними скалярними аргументами |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Компілює один скрипт одноразово в багаторазову `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Компонує два скрипти в одну `Session` зі спільною купою |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Компонує список скриптів в одну `Session` зі спільною купою |
| `Engine` | `stdout` | `fn(&self) -> Text` | Захоплений стандартний вивід від останнього `eval` або `call` рушія |
| `Engine` | `last_error` | `fn(&self) -> Text` | Діагностика компіляції/компонування від останнього невдалого `link` / `link2` |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Структурована категорія останнього збою рушія |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Викликає `fn_name` без перекомпіляції, поділяючи стан між викликами |
| `World` | `new` | `fn() -> World` | Створює порожній персистентний світ обчислень |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Компілює та запускає `main` у персистентній купі та спільній таблиці світу |

## Практичні приклади {#worked-examples}

### Виконання в пісочниці та структурована інспекція помилок {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Обмежуємо пам'ять 4 МіБ, паливо 50 000 інструкцій, системний час 250 мс.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Передавання типізованих хостових глобалів і захоплення `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Реєстрація хостових колбеків (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` приймає `fn(Int) -> Int`. Зареєстровані замикання зберігають своє захоплене оточення та лексичні узагальнені аргументи (включно з вкладеними замиканнями); реєстрація зберігає об'єкт, що викликається, а не зводить його до голого ідентифікатора функції.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Колбек прив'язаний до свого вихідного хостового інтерпретатора та модуля. Сторонній хост, прострочений хост або скидання хоста роблять це повноваження недійсним, а збої колбека поширюються назад крізь виконання скрипту. Операції рушія використовують перевірені дескриптори, що належать інтерпретаторові, з ексклюзивною орендою виконання: застарілі дескриптори та повторний вхід (reentrant access) до активного рушія відхиляються.

### Виклик іменованих функцій (`call` і `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Передавання даних через хостові глобали + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Передавання позиційних скалярних аргументів через call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Одноразова компіляція та багатоскриптові сесії (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` і `call_args` компілюють вихідний код на кожному виклику. Використовуйте `load`, `link2` або `link`, щоб скомпілювати одноразово у `Session`, чиї функції поділяють одну купу між викликами `Session.call`. Якщо компонування зазнало невдачі, перевірте `engine.last_error()` та `engine.last_error_kind()` для отримання діагностики компіляції/компонування.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Один скрипт, скомпільований одноразово:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Два скрипти, скомпоновані в одну спільну сесію:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Довільний список скриптів плагінів:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Персистентні багатовикликові середовища (`World.new` і `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` зберігає спільну таблицю ключ/значення та купу між окремими викликами `World.eval`. Один скрипт записує значення через `script_set_int` / `script_set_text` (або `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), а наступні скрипти зчитують їх назад через `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Хостові інтринсики на боці скрипту (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Скрипти, що виконуються всередині `Engine` або `World`, взаємодіють із хостом чи спільним світом через інтринсики на боці скрипту, оголошені в `core.intrinsics.runtime.scripting`:

| Інтринсик | Сигнатура | Поведінка |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Динамічний тег виду хостової/спільної глобальної змінної (`0` Nil/відсутня, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` інше) |
| `script_global_int` | `fn(name: Text) -> Int` | Зчитує глобальну змінну `Int` (`0`, якщо відсутня або невідповідний вид) |
| `script_global_text` | `fn(name: Text) -> Text` | Зчитує глобальну змінну `Text` (`""`, якщо відсутня) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Зчитує глобальну змінну `Bool` (`false`, якщо відсутня або невідповідний вид) |
| `script_global_float` | `fn(name: Text) -> Float` | Зчитує глобальну змінну `Float` (`0.0`, якщо відсутня або невідповідний вид) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Відтворює хостовий/світовий `List<T>` у купі скрипту |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Відтворює хостовий/світовий `Map<K, V>` у купі скрипту |
| `script_set_int` | `fn(name: Text, value: Int)` | Записує `Int` до таблиці спільних глобалів |
| `script_set_text` | `fn(name: Text, value: Text)` | Записує `Text` до таблиці спільних глобалів |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Записує `Bool` до таблиці спільних глобалів |
| `script_set_float` | `fn(name: Text, value: Float)` | Записує `Float` до таблиці спільних глобалів |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Публікує `List<T>` у таблиці спільних глобалів |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Публікує `Map<K, V>` у таблиці спільних глобалів |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Викликає зареєстрований хостом колбек `fn(Int) -> Int` (`0`, якщо не зареєстрований) |

## Компіляторний перехоплювач, нативна поведінка та межі значень {#compiler-hook-native-behavior-and-value-boundaries}

### Вимога компіляторного перехоплювача {#compiler-hook-requirement}

`Engine` компілює рядки вихідного коду через установлений на хості компіляторний перехоплювач (наявний у CLI Verum, REPL та будь-якому хості, що компонує `verum_compiler`) і виконує їх в інтерпретаторі VBC. Без цього перехоплювача обчислення вихідного коду завершується з `ErrorKind.Unavailable`.

У зачищених нативних виконуваних файлах, які напряму використовують низькорівневу поверхню `core.intrinsics.runtime.scripting`, `script_engine_eval` повертає результат, для якого `script_outcome_is_ok` дорівнює `false`, а `script_engine_last_error_kind` повертає `4` (`ErrorKind.Unavailable`). Невдалі результати залишаються доступними для читання після звільнення рушія; звільняйте кожен результат за допомогою `script_outcome_free`, а кожен рушій — за допомогою `script_engine_free`. Передавання простроченого дескриптора або дескриптора неправильного типу спричиняє помилку часу виконання.

### Афінні дескриптори та межі валідації {#affine-handles-and-validation-scope}

`Engine`, `Session` та `World` оголошені як `affine`, тож кожен унікально володіє своїм нативним дескриптором і детерміновано звільняє його в `Drop`. Реєстр перевірених дескрипторів наразі охоплює `Engine`; `Session`, `World` та сирі дескриптори результатів зберігають шляхи із сирими вказівниками, що вимагають дисциплінованого керування часом життя.

### Маршалінг значень і межі повноважень {#value-marshaling-and-capability-limits}

- Хостові колбеки виконуються у стані свого вихідного хостового інтерпретатора, тоді як обчислення скрипту виконується у власному стані інтерпретатора; значення, що перетинають межу, маршалюються замість спільного використання сирих вказівників між непов'язаними інтерпретаторами.
- `Engine.call_args` підтримує самодостатні скалярні аргументи. Значення `Text`, `List` та `Map` передавайте через `set_text`, `set_list` і `set_map` (та зчитуйте на боці скрипту через `script_global_*`).
- Забезпечення повноважень залежить від точки входу: шлях виконання результату рушія встановлює свою політику повноважень (`ScriptCaps`), тоді як скомпільовані сесії та вкладені світи не успадковують це повноваження однорідно. Повторне використання інтерпретатора саме по собі не встановлює ізоляції в пісочниці для недовіреного коду — див. [межі примусового виконання скриптів](/uk/docs/getting-started/script-mode#enforcement-limits).
- Регресійні тести інтерпретатора у [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) покривають обгортку `Engine`, захоплені та вкладені узагальнені колбеки, перевірки ідентичності хоста, збої колбеків і застарілі дескриптори. Вони не доводять повної відповідності модуля, ізоляції недовірених скриптів чи паритету з нативним виконанням.

## Див. також {#see-also}

- [Режим скриптів](/uk/docs/getting-started/script-mode) — автономні скрипти `.vr` із шебангами, метаданими `// /// script` і адресованим за вмістом кешуванням.
- [`core.shell.script`](/uk/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` і `script_main` для скриптів оболонки командного рядка.
- [`core.cog`](/uk/docs/stdlib/cog) — інспектування архівів `.vbca` та маніфести cog.
