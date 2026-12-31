---
sidebar_position: 33
title: script
description: "Встраиваемые скрипты — хост-программа на Verum компилирует и выполняет скрипты Verum во время выполнения, внутри процесса, на том же интерпретаторе VBC с типизированной передачей значений, обратными вызовами хоста, однократно компилируемыми сессиями и общими мирами."
status: partial
status_detail: "Тесты соответствия интерпретатора в core-tests/script/engine покрывают Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval и классификацию ErrorKind, наряду с регрессионными тестами для захватывающих и обобщённых обратных вызовов хоста, идентичности хоста и времени жизни дескриптора Engine; полная изоляция в песочнице и паритет нативного AOT по-прежнему отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/ru/docs/stdlib/script"
---

# `core.script` — Verum как собственный скриптовый язык {#core-script-verum-as-its-own-scripting-language}

**Слой:** Кольцо 4 (`language-services`) · **Подключение:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` позволяет хост-программе на Verum динамически компилировать и
выполнять скрипты Verum во время выполнения, внутри процесса, на том же
интерпретаторе VBC (байткоде Verum), на котором работает сам хост — без
вторичной виртуальной машины. Скаляры (`Nil`, `Bool`, `Int`, `Float`), `Text`,
`List` и `Map` рекурсивно маршалируются на произвольную глубину вложенности
через границу между хостом и скриптом.

Выбирайте `core.script` при встраивании пользовательских плагинов, движков
правил или игровых/рабочих сценариев внутрь хост-процесса Verum. Для
автономных `.vr`-скриптов командной строки, запускаемых напрямую из оболочки,
см. [режим скриптов](/ru/docs/getting-started/script-mode) и
[`core.shell.script`](/ru/docs/stdlib/shell#script).

## Выбор скриптового API {#choosing-a-scripting-api}

| Задача | Что использовать | Основная поверхность |
| --- | --- | --- |
| Однократное динамическое выполнение с глобальными переменными и обратными вызовами хоста | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Выполнение с ограничением ресурсов: лимитами памяти, топлива и настенного времени | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Однократная компиляция (одного или нескольких модулей) и многократный вызов на общей куче | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL или блокнот с состоянием, сохраняющий общие глобальные переменные и кучу между запусками целых скриптов | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Автономные CLI-скрипты `.vr`, запускаемые напрямую из оболочки (без встраивания в хост) | [Режим скриптов](/ru/docs/getting-started/script-mode), [`core.shell.script`](/ru/docs/stdlib/shell#script) | Запуск по шебангу/шапке, `args`, `arg`, `bootstrap`, `script_main` |

## Быстрый старт {#quick-start}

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

## Поверхность публичного API (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` реэкспортирует шесть основных типов из `core.script.engine`:

| Тип | Роль |
| --- | --- |
| `Engine` | `affine` хост-интерфейс компиляции и выполнения (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; освобождается в `Drop`) |
| `Session` | `affine` дескриптор однократной компиляции для одного или нескольких слинкованных скриптов с общей кучей (`call(fn_name)`; освобождается в `Drop`) |
| `World` | `affine` постоянная среда выполнения, чья общая таблица и куча сохраняются между отдельными вызовами `eval` (`new`, `eval(source)`; освобождается в `Drop`) |
| `ScriptValue` | Маршалируемое граничное значение: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Исход выполнения: `Ok(ScriptValue)` или `Err(Text)` |
| `ErrorKind` | Категория сбоя, возвращаемая `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Дескриптор | Модель компиляции | Состояние и время жизни кучи | Глобальные переменные / обратные вызовы хоста | Подходит лучше всего для |
|---|---|---|---|---|
| `Engine` | Компилирует при каждом `eval` / `call` / `call_args` | Свежая куча на каждый вызов; лимиты задаются через `Engine.sandboxed(...)` | Поддерживает глобальные переменные `set_*` и обратные вызовы `register` | Однократного вычисления правил, недоверенных фрагментов и создания дескрипторов `Session` |
| `Session` | Компилирует однократно через `Engine.load` / `link` / `link2`, вызывается многократно через `call(fn_name)` | Общая куча для всех вызовов `call` в сессии | Наследует глобальные переменные и обратные вызовы движка на момент создания | Плагинов на горячем пути, многомодульных скриптов и многократных вызовов обратных функций |
| `World` | Динамически компилирует каждый `eval(source)` относительно существующего мира | Постоянная куча и общая таблица, сохраняемые между вызовами полных скриптов | Самодостаточное постоянное состояние выполнения | Интерактивных REPL, блокнотов с состоянием и инкрементальных рабочих областей скриптов |

### Методы `Engine`, `Session` и `World` {#engine-session-and-world-methods}

| Получатель | Метод | Сигнатура | Поведение |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Создаёт движок с ограничениями по умолчанию (разрешительный режим) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Создаёт движок с ограничением ресурсов (`0` оставляет соответствующий предел неограниченным) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Задаёт глобальную переменную `Int` хоста, доступную через `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Задаёт глобальную переменную `Text` хоста, доступную через `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Задаёт глобальную переменную `Bool` хоста, доступную через `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Задаёт глобальную переменную `Float` хоста, доступную через `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Маршалирует глобальную переменную `List`, доступную через `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Маршалирует глобальную переменную `Map`, доступную через `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Регистрирует обратный вызов хоста, вызываемый через `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Компилирует и запускает `main` в `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Компилирует `source` и вызывает именованную точку входа `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Компилирует `source` и вызывает `fn_name` с позиционными скалярными аргументами |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Однократно компилирует один скрипт в переиспользуемую сессию `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Линкует два скрипта в одну `Session` с общей кучей |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Линкует список скриптов в одну `Session` с общей кучей |
| `Engine` | `stdout` | `fn(&self) -> Text` | Перехваченный `stdout` последнего вызова `eval` или `call` движка |
| `Engine` | `last_error` | `fn(&self) -> Text` | Диагностика компиляции или линковки из последнего неудачного `link` / `link2` |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Структурированная категория последнего сбоя движка |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Вызывает `fn_name` без повторной компиляции, разделяя состояние между вызовами |
| `World` | `new` | `fn() -> World` | Создаёт пустой постоянный мир выполнения |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Компилирует и запускает `main` на постоянной куче и общей таблице мира |

## Развёрнутые примеры {#worked-examples}

### Выполнение в песочнице и структурированная инспекция ошибок {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Ограничить память 4 МиБ, топливо — 50_000 инструкций, настенное время — 250 мс.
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

### Передача типизированных глобальных переменных хоста и перехват `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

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

### Регистрация обратных вызовов хоста (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` принимает `fn(Int) -> Int`. Зарегистрированные
замыкания сохраняют своё захваченное окружение и лексические аргументы-обобщения
(включая вложенные замыкания); регистрация сохраняет значение вызываемого объекта,
а не сводит его к голому идентификатору функции.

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

Обратный вызов привязан к своему исходному интерпретатору хоста и модулю. Чужой
хост, истёкший хост или сброс хоста отзывают эти полномочия, а сбои обратного
вызова распространяются обратно через выполнение скрипта. Операции движка
используют проверяемые дескрипторы во владении интерпретатора с исключительной
арендой выполнения: устаревшие дескрипторы и реентерабельный доступ к активному
движку отклоняются.

### Вызов именованных функций (`call` и `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Передача данных через глобальные переменные хоста + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Передача позиционных скалярных аргументов через call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Однократно компилируемые и мультискриптовые сессии (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` и `call_args` компилируют исходный код при каждом вызове.
Используйте `load`, `link2` или `link` для однократной компиляции в `Session`,
чьи функции разделяют одну кучу между вызовами `Session.call`. Если линковка
завершается ошибкой, проверьте `engine.last_error()` и `engine.last_error_kind()`
для диагностики компиляции и линковки.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Один скрипт, скомпилированный однократно:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Два скрипта, слинкованные в одну общую сессию:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Произвольный список скриптов-плагинов:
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

### Постоянные среды для многократного выполнения (`World.new` и `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` сохраняет общую таблицу ключ/значение и кучу между отдельными вызовами
`World.eval`. Один скрипт записывает значения через `script_set_int` /
`script_set_text` (или `script_set_bool`, `script_set_float`, `script_set_list`,
`script_set_map`), а последующие скрипты читают их обратно через
`script_global_*`:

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

## Интринсики хоста на стороне скрипта (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Скрипты, выполняющиеся внутри `Engine` или `World`, взаимодействуют с хостом или
общим миром через интринсики стороны скрипта, объявленные в
`core.intrinsics.runtime.scripting`:

| Интринсик | Сигнатура | Поведение |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Динамический тег вида глобальной переменной хоста/мира (`0` Nil/отсутствует, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` прочее) |
| `script_global_int` | `fn(name: Text) -> Int` | Читает глобальную переменную `Int` (`0`, если отсутствует или неверного вида) |
| `script_global_text` | `fn(name: Text) -> Text` | Читает глобальную переменную `Text` (`""`, если отсутствует) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Читает глобальную переменную `Bool` (`false`, если отсутствует или неверного вида) |
| `script_global_float` | `fn(name: Text) -> Float` | Читает глобальную переменную `Float` (`0.0`, если отсутствует или неверного вида) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Воссоздаёт `List<T>` хоста/мира в куче скрипта |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Воссоздаёт `Map<K, V>` хоста/мира в куче скрипта |
| `script_set_int` | `fn(name: Text, value: Int)` | Записывает `Int` в таблицу общих глобальных переменных |
| `script_set_text` | `fn(name: Text, value: Text)` | Записывает `Text` в таблицу общих глобальных переменных |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Записывает `Bool` в таблицу общих глобальных переменных |
| `script_set_float` | `fn(name: Text, value: Float)` | Записывает `Float` в таблицу общих глобальных переменных |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Публикует `List<T>` в таблицу общих глобальных переменных |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Публикует `Map<K, V>` в таблицу общих глобальных переменных |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Вызывает зарегистрированный хостом обратный вызов `fn(Int) -> Int` (`0`, если не зарегистрирован) |

## Хук компилятора, нативное поведение и границы значений {#compiler-hook-native-behavior-and-value-boundaries}

### Требование хука компилятора {#compiler-hook-requirement}

`Engine` компилирует строки исходного кода через установленный в хосте хук
компилятора (присутствующий в Verum CLI, REPL и любом хосте, линкующем
`verum_compiler`) и выполняет их в интерпретаторе VBC. Без этого хука
вычисление исходного кода завершается ошибкой `ErrorKind.Unavailable`.

В урезанных нативных исполняемых файлах, использующих низкоуровневый интерфейс
`core.intrinsics.runtime.scripting` напрямую, `script_engine_eval` возвращает
результат (outcome), для которого `script_outcome_is_ok` возвращает `false`, а
`script_engine_last_error_kind` возвращает `4` (`ErrorKind.Unavailable`).
Неудачные результаты остаются доступными для чтения после освобождения движка;
освобождайте каждый результат вызовом `script_outcome_free`, а каждый движок —
вызовом `script_engine_free`. Передача истёкшего дескриптора или дескриптора
неверного вида вызывает ошибку времени выполнения.

### Аффинные дескрипторы и область валидации {#affine-handles-and-validation-scope}

`Engine`, `Session` и `World` объявлены как `affine`, поэтому каждый
единолично владеет своим нативным дескриптором и детерминированно освобождает
его в `Drop`. Реестр проверяемых дескрипторов в настоящее время покрывает
`Engine`; `Session`, `World` и сырые дескрипторы результатов сохраняют пути с
сырыми указателями, требующие дисциплинированного обращения со временем жизни.

### Маршалирование значений и ограничения возможностей {#value-marshaling-and-capability-limits}

- Обратные вызовы хоста выполняются в состоянии своего исходного интерпретатора
  хоста, тогда как выполнение скрипта идёт в собственном состоянии
  интерпретатора; значения, пересекающие границу, маршалируются, а не
  разделяются через сырые указатели между несвязанными интерпретаторами.
- `Engine.call_args` поддерживает самодостаточные скалярные аргументы. Значения
  `Text`, `List` и `Map` передавайте через `set_text`, `set_list` и `set_map`
  (и читайте на стороне скрипта через `script_global_*`).
- Контроль возможностей зависит от точки входа: путь выполнения результатов
  движка устанавливает его политику возможностей (`ScriptCaps`), тогда как
  скомпилированные сессии и вложенные миры наследуют эти полномочия
  неравномерно. Повторное использование интерпретатора само по себе не
  обеспечивает изоляцию в песочнице для недоверенного кода — см.
  [ограничения принудительного контроля скриптов](/ru/docs/getting-started/script-mode#enforcement-limits).
- Регрессионные тесты интерпретатора в
  [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  покрывают обёртку `Engine`, захватывающие и вложенные обобщённые обратные
  вызовы, проверки идентичности хоста, сбои обратных вызовов и устаревшие
  дескрипторы. Они не подтверждают полное соответствие модуля, изоляцию
  недоверенных скриптов или нативный паритет.

## См. также {#see-also}

- [Режим скриптов](/ru/docs/getting-started/script-mode) — автономные `.vr`-скрипты с шебангом, шапкой `// /// script` и контентно-адресуемым кэшированием.
- [`core.shell.script`](/ru/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` и `script_main` для скриптов командной оболочки.
- [`core.cog`](/ru/docs/stdlib/cog) — инспекция архивов `.vbca` и манифестов cog.
