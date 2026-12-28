---
sidebar_position: 12
title: Правила линтера
description: "Документация Verum: Правила линтера."
locale: "ru"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/ru/docs/reference/lint-rules"
---

# Каталог правил линтера {#lint-rules-catalogue}

Сгруппированные здесь правила линтера делятся на четыре категории — **безопасность** (safety),
**верификация** (verification), **производительность** (performance) и **стиль** (style) — каждая со своим
значением при выборе пресета:

- Пресет `strict` повышает каждое предупреждение из категорий **безопасности** и **верификации**
  до *error*. Его используют CI-фильтры, которым нужен жёсткий барьер «ни одного пропуска».
- Пресет `relaxed` понижает предупреждения до *info*, а сообщения info — до
  *hint*. Удобный для IDE режим подсказок, который никогда не ломает сборку.
- Пресет `recommended` (по умолчанию) оставляет каждое правило со встроенным
  уровнем серьёзности. Золотая середина.

У каждого правила есть стабильное имя в kebab-case. Именно это имя вы передаёте
в `[lint.severity]`, в атрибуты `@allow / @deny / @warn` и в
фильтр `--severity` — линтер никогда не заставляет записывать
одно и то же двумя разными способами.

Чтобы просмотреть или вывести правила прямо из бинарного файла, не покидая
терминал:

```bash
verum lint --list-rules                # список по алфавиту с категориями
verum lint --explain unused-import     # полная документация и пример одного правила
```

О настройке см. **[Справочник → Конфигурация линтера](/ru/docs/reference/lint-configuration)**.
Об использовании CLI см. **[Справочник → Команды CLI → `verum lint`](/ru/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Шаблон документации правила"}
Каждая запись о правиле ниже следует одной и той же структуре:

- Заголовок `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Однострочное резюме, описывающее тип ошибки, которую ловит правило.
- Пример **срабатывания** — минимальный фрагмент кода, вызывающий правило.
- Пример **отсутствия срабатывания**, показывающий исправленный вариант.
- Параметры конфигурации (когда они есть у правила) в секции `[lint.<section>]`.
- Перекрёстные ссылки на связанные правила.

При создании собственного правила следуйте тому же шаблону — сгенерированная
страница документации будет выглядеть так же, как остальной каталог.
:::

## Верификация {#verification}

Уникально для Verum. Эти правила охватывают типы-уточнения, формальную верификацию
и пробелы в корректности доказательств, которые не способен выразить ни один другой линтер,
поскольку ни в одном другом языке нет этого уровня.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Функция с параметрами или возвращаемым значением типа-уточнения не имеет аннотации
`@verify`. Типы-уточнения описывают обязательство; функция,
которая никогда не доказывает его, перекладывает работу на время выполнения.

```verum
// срабатывает
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// заглушает линтер — теперь обязательство проверяется формально.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — на основе AST {#redundant-refinement-hint-ast-driven}

Предикат уточнения, который всегда вычисляется в `true`, ничего не добавляет
к базовому типу без уточнения — уберите `{ … }` для упрощения.

```verum
// срабатывает (предикат всегда истинен)
type Always is Int{ true };

// без срабатывания — ограничение осмысленно
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — на основе AST {#empty-refinement-bound-error-ast-driven}

Граница уточнения, у которой **нет ни одного значения** — тип никогда не сможет иметь
экземпляра. Почти всегда это ошибка копирования. Диагностика выводит
пустой диапазон:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Публичная функция принимает или возвращает сырой параметр `Int` / `Text`
без уточнения. Система типов не может выразить ограничения использования,
поэтому любой вызывающий код может передать что угодно; ошибки отлавливаются
только во время выполнения. Отключено по умолчанию; включается так:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// срабатывает (сырые параметры Int)
public fn add(a: Int, b: Int) -> Int { a + b }

// без срабатывания — ограничения использования явны на уровне типов
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Функция использует типы-уточнения в любой позиции сигнатуры, но не имеет
`@verify(...)`. В этом случае обязательство уровня типов проверяется только во
время выполнения, сводя на нет ценность статической верификации уточнений.
Включается так:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// срабатывает
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// без срабатывания — есть @verify (любая стратегия)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Каждая публичная функция должна объявлять свою стратегию верификации —
`runtime`, `static`, `formal` и т. д. По умолчанию уровень `hint`, поскольку не
каждый проект требует формальной верификации каждой публичной функции. Включается так:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Для критичных к безопасности кодовых баз это превращает «забыли @verify» в
ошибку сборки.

## Безопасность {#safety}

### `parse-error` — *error* {#parse-error-error}

Метаправило. Выводит сбои парсера как структурированную диагностику, чтобы
пользователь знал, что AST-половина конвейера линтера была пропущена для
этого файла. Правила текстового сканирования выше всё ещё отработали; проходы на основе AST
(уточнения / способности / контексты / линейность / кросс-файловый анализ)
НЕ запускались, так как им нужен разобранный `Module`.

По одной проблеме на ошибку парсера (парсер может сообщить небольшой список,
если способен восстановиться). Диагностика содержит собственный span и сообщение
парсера; поле `suggestion`, если присутствует, содержит подсказку восстановления от парсера.

```text
// срабатывает — незакрытая фигурная скобка
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// без срабатывания — синтаксис корректен
fn main() { let x = 1; }
```

Это правило всегда включено. Его нельзя подавить через
`[lint.severity]` или `@allow`, поскольку потеря покрытия AST никогда не бывает
осознанным выбором пользователя — она всегда означает сломанный файл. Исправьте
ошибку разбора, чтобы убрать предупреждение.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Функция использует контекст (например, `Logger.info(...)`) без
соответствующего объявления `using [Logger]` в области видимости. Во время выполнения это
привело бы к панике отсутствующего контекста; правило отлавливает это на этапе линтинга.

```verum
// срабатывает — Database не объявлен
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// без срабатывания
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Переменная `mut` захватывается замыканием `spawn`. Это риск гонки
данных — родительская и порождённая задачи могут одновременно писать в одну и ту же память.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // срабатывает
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Проброс ошибки без контекста — `?` повторно пробрасывает внутреннюю ошибку,
не сообщая, *что именно пыталась сделать программа*. Добавьте `.context("…")`, чтобы
итоговое сообщение позволяло принять меры.

```verum
let bytes = fs.read("config.json")?;            // срабатывает
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Результат функции, возвращающей `Result<T, E>` (или любой тип `@must_use`),
отбрасывается без проверки. Ошибки бесследно исчезают.

```verum
// срабатывает — ошибка отброшена
write_to_disk(&buf);

// без срабатывания — явная обработка
let _ = write_to_disk(&buf);          // намеренное отбрасывание
write_to_disk(&buf)?;                 // проброс
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Тип, определяющий методы ручного освобождения ресурсов (`close()` или
`free()`), не имеет реализации автоматического деструктора. Расчёт на то,
что вызывающий код не забудет явно вызвать `close()`, приводит к утечке
ресурсов при ранних возвратах или на путях обработки ошибок.

Протокол деструктора стандартной библиотеки Verum в `core.base.protocols`
— это `Drop` (`fn drop(&mut self)`), который среда выполнения вызывает
автоматически при выходе владеемого значения из области видимости:

```verum
// срабатывает — ручной close() без протокола деструктора
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// идиоматическая очистка RAII с использованием core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Текущая проверка текстовым сканированием"}
Проход текстового сканирования `missing-cleanup` в настоящее время проверяет
наличие заголовка `implement Cleanup for <Type>`, а не `implement Drop for <Type>`.
Если ресурсный тип реализует `Drop` и всё равно вызывает срабатывание
`missing-cleanup`, подавите предупреждение на объявлении с помощью
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Блокирующий вызов (`recv`, `await`, `join`) без таймаута. Зависший
удалённый узел может заблокировать вызывающую сторону навсегда; укажите крайний срок.

```verum
let v = rx.recv();                              // срабатывает — блокируется навсегда
let v = timeout(5.secs(), rx.recv_fut()).await; // без срабатывания
```

Метода `recv_with_timeout` не существует. `Receiver` предоставляет синхронные
`recv` / `try_recv` и ожидаемый `recv_fut()`; ограничение по времени задаётся
обобщённым комбинатором `timeout(duration, future)` из
`core.async.timer`. (`send_timeout` действительно существует и является асимметричной
половиной — его собственный doc-комментарий упоминает `recv_timeout`, который так и не был
написан.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Публичная функция раскрывает `&unsafe T` в своём API. Небезопасный уровень имеет
нулевые накладные расходы, но требует ручного доказательства безопасности в каждой точке вызова;
исключение его из публичных интерфейсов заставляет доказательство жить в
коде автора реализации, а не у каждого потребителя.

```verum
// срабатывает
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// без срабатывания — оберните небезопасную внутреннюю часть за проверяемым интерфейсом
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Уровень является частью ССЫЛКИ, а не методом приведения: `&unsafe x`,
    // никогда не `x.as_unsafe()` — такого метода нигде нет, и в
    // грамматике его тоже нет.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Функция объявляет блоки `unsafe { ... }`, но не имеет атрибута
`@cap(...)`. Система способностей Verum делает каждое
ослабление безопасности явным на уровне типов; это правило превращает данное
соглашение в статическую проверку. (Примечание: атрибут `@cap(...)` в настоящее время
не зарегистрирован в валидаторе атрибутов компилятора и выдаёт `W0400`; см.
[реестр атрибутов](/ru/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // срабатывает

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // без срабатывания
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Та же идея для объявлений FFI. Элементы с аннотацией `@ffi(...)` или
`@extern(...)` также должны объявлять `@cap(...)`, чтобы способность
на границе с внешним кодом оставалась отслеживаемой.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // срабатывает

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // без срабатывания
```

### `forbidden-context` — *error* {#forbidden-context-error}

Функция использует контекст (`using [X]`), который запрещён для пути её модуля
в секции проекта `[lint.context_policy.modules]`. По умолчанию выключено;
включается объявлением правил:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Побеждает наиболее конкретное совпадение (`"core.math.*"` приоритетнее `"core.*"`).
Диагностика указывает путь модуля, запрещённый контекст, сработавший
glob-шаблон и причину:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Производительность {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Запись размером ≥ 256 байт (по умолчанию) передаётся по значению, а не по
ссылке, копируя множество байтов при каждом вызове.

```verum
fn render(scene: Scene) { … }         // срабатывает (Scene велик)
fn render(scene: &Scene) { … }        // без срабатывания
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Узкий цикл с множеством разыменований ссылок под управлением CBGR. Каждое
разыменование имеет целевые накладные расходы `< 15 ns`; повышение уровня до
`&checked` (безопасность доказана компилятором) снижает их до 0 нс.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // срабатывает — &data под управлением CBGR
}
// после повышения уровня:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` без ограничения ёмкости может расти вплоть до исчерпания памяти (OOM) при
неравномерной нагрузке в продакшене. Укажите предел явно.

```verum
let (tx, rx) = unbounded_channel();              // срабатывает
let (tx, rx) = bounded(1024);       // без срабатывания
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

Вызов `.clone()` для значения, которое больше не используется после этой точки — перемещение
было бы бесплатным. Часто остаётся после рефакторинга заимствований.

```verum
// срабатывает — `name` потребляется при последнем использовании, клонирование не нужно
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// без срабатывания — вариант с перемещением короче на несколько символов и быстрее
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` автоматически удаляет завершающий вызов `.clone()`; полезная нагрузка
`fix.edits` содержит точный диапазон байтов для действий кода (code actions) в LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Обеспечивает соблюдение помодульных бюджетов стоимости разыменования CBGR,
объявленных в `[lint.cbgr_budgets]`. Управляемая ссылка CBGR (`&` / `&mut`)
внутри модуля, чей бюджет `max_check_ns` ниже фактической стоимости одного
разыменования, вызывает срабатывание этого правила; повысьте горячие ссылки
до `&checked` (доказано компилятором, 0 нс) или `&unsafe` (ручное
доказательство безопасности, 0 нс).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # необязательный JSON профиля

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = управляемые ссылки запрещены
```

Разрешение выбирает наиболее конкретный шаблон модуля и при отсутствии
совпадений использует `default_check_ns`. Когда `measurements` указывает на
читаемый JSON-профиль, соответствующий приведённой ниже схеме, зафиксированное
для модуля значение `deref_ns_p99` сравнивается с `max_check_ns` (правило
срабатывает при `max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Если параметр `measurements` опущен, файл отсутствует или не поддаётся разбору,
применяется статическая оценка в 15 нс на одно разыменование (при ошибке
разбора указанного файла выводится предупреждение в stderr): любой модуль с
бюджетом ниже 15 нс помечает каждую управляемую ссылку `&` / `&mut` статически.

## Стиль {#style}

### `unused-import` — *warn* {#unused-import-warn}

Инструкция `mount`, чьи импорты нигде в файле не используются. Работает на основе
AST, если файл успешно разбирается; в противном случае переключается на текстовое сканирование.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Конструкции в стиле Rust или другой устаревший синтаксис, который не компилируется в корректный
код Verum либо ранее был допустим и удалён. Диагностика выводит
правильную замену:

| Конструкция в стиле Rust | Verum |
|--------------------------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| разделитель пути `::` | `.` |

Для `Box::new(x)` примените предложенное изменение вручную. Другие находки,
такие как `Vec<T>`, имеют правки, которые `verum lint --fix` может применить автоматически.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Ветвь `match` с пустым телом или телом, состоящим только из `()`. Либо удалите
ветвь (позвольте универсальному шаблону `_` обработать этот случай), либо добавьте тело.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Комментарий `TODO` / `FIXME` / `HACK` в промышленном коде (т. е. не в
`tests/` / `benches/`). Настраивайте серьёзность или подавляйте по путям через
`[lint.severity]` или `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Выражение `match` с единственной ветвью, отличной от `_`. Запись `if let` короче и
понятнее.

```verum
// срабатывает
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// предпочтительно
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Сложное выражение (цепочка вызовов методов, обобщённый вызов) без
явной аннотации типа. Аннотации делают выведенный тип
наглядным для читателей.

### `shadow-binding` — *info* {#shadow-binding-info}

Связывание `let` затеняет связывание из внешней области видимости. Подавляйте
локально через `@allow("shadow-binding")` или настройте серьёзность в
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // срабатывает
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Идентификатор не соответствует соглашению `[lint.naming]` проекта.
Для каждой конструкции: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Распознаваемые значения:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # исключения для FFI / соглашений
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // срабатывает (fn должен быть в snake_case)
type bad_type is Int;    // срабатывает (type должен быть в PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Длина строки исходного кода превышает `[lint.style].max_line_length` символов.
Считаются *символы* UTF-8, а не байты. По умолчанию 100; задайте 0, чтобы отключить.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Тело функции превышает `[lint.style].max_fn_lines`. Длина вычисляется
по исходному диапазону элемента — от ключевого слова `fn` до закрывающей фигурной скобки.
По умолчанию 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Функция объявляет больше параметров, чем `[lint.style].max_fn_params`.
По умолчанию 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Выражение `match` содержит больше ветвей, чем `[lint.style].max_match_arms`.
Выполняет обход AST, поэтому вложенные `match` проверяются независимо. По умолчанию 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Публичная функция или тип не имеет doc-комментария `///`. Обнаружение сканирует
строки исходного кода непосредственно над элементом, пропуская пустые строки
и `@`-атрибуты, пока не встретит `///` (без срабатывания) или что-либо иное
(срабатывает).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // срабатывает

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // без срабатывания
```

### `architecture-violation` — *error* {#architecture-violation-error}

Директива `mount` пересекает границу слоя (отсутствует в `allow_imports`) или
совпадает с явным запретом. Отключено по умолчанию; включается объявлением слоёв
и/или запретов:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Разрешение слоёв: наиболее конкретное совпадение префикса верхних сегментов.
Разрешение запретов: ключ вроде `"core.crypto"` охватывает `core.crypto` и
каждый вложенный путь под ним (`core.crypto.sign`, …); glob-шаблоны
также работают (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Метаправило, охватывающее каждую пользовательскую запись в `[[lint.custom]]`,
которая использует блок `[lint.custom.ast_match]` вместо регулярного выражения
`pattern`. Каждое пользовательское правило выдаёт диагностики под собственным `name` и
участвует в стандартном потоке уровней серьёзности (`[lint.severity]`,
переопределения по файлам, `@allow(...)` в исходнике, фильтр `--severity`).

Механизм сопоставления AST предоставляет четыре формы — исчерпывающее покрытие
шаблонов, которые большинство команд хотят выражать без написания прохода на Rust:

| `kind` | Селекторы | На что срабатывает |
|--------|-----------|--------------------|
| `method_call` | `method = "<name>"` | вызовы `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | свободные вызовы по точечному пути (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | элементы, помеченные `@attr` |
| `unsafe_block` | (нет) | каждый блок `unsafe { … }` |

Рабочий пример:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Правила по AST-шаблонам строго точнее regex-правил — они
обходят разобранный модуль через `verum_ast.Visitor`, поэтому не
срабатывают на текст внутри строковых литералов или комментариев. Полная схема
документирована в разделе
[`[[lint.custom]]` · Правила по AST-шаблонам](/ru/docs/reference/lint-configuration#ast-pattern-rules).

## Кросс-файловые правила {#cross-file-rules}

Эти правила работают на собранном корпусе, а не по одному файлу за раз.
Они выполняются на этапе после агрегации, когда уже прошли все пофайловые
проходы, поэтому видят полный граф `mount` + полный набор
публичных символов + исходный код каждого файла. Полезны для правил, которым
нужен обзор всего проекта: обнаружение циклов, поиск мёртвого кода,
согласованность публичного API.

### `circular-import` — *error* {#circular-import-error}

Обход в глубину (DFS) по графу `mount`; сообщает о каждом цикле один раз на его входном
узле, с полной цепочкой в сообщении (`a → b → c → a`).
Срабатывает только на циклах, полностью находящихся внутри корпуса — `mount-cycle-via-stdlib`
отлавливает более сложный вариант, где цикл маскируется через
реэкспорт стандартной библиотеки.

```verum
// срабатывает — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a зависит от b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // а b зависит от a — цикл
public fn from_b() { a.from_a(); }
```

Стандартное исправление: вынести общие типы в третий листовой модуль,
который смогут импортировать оба модуля.

### `orphan-module` — *hint* {#orphan-module-hint}

Файл `.vr` в `src/`, который не монтируется ни одним другим файлом. Пропускает
соглашения о точках входа (`main.vr` / `lib.vr` / `mod.vr`) и любой
файл, чьё точечное имя имеет уже смонтированный префикс —
`mount foo` неявно покрывает `foo.bar`.

### `dead-module` — *hint* {#dead-module-hint}

Файл недостижим ни из одной точки входа по графу `mount`.
Отличается от `orphan-module`: orphan-module означает *«его никто не монтирует»*;
dead-module означает *«ни одна цепочка mount от точки входа до него не доходит»* —
файл может быть смонтирован и при этом недостижим, если сама цепочка мертва.

### `unused-public` — *hint* — подключаемое {#unused-public-hint-opt-in}

Публичный символ, имя которого не встречается как отдельный идентификатор
ни в одном другом файле. Эвристика — квалифицированные переименования и рефлексивное
использование выходят за рамки; отключено по умолчанию во избежание ложных жалоб в
библиотечных проектах, потребители которых находятся вне рабочего пространства. Включается
через:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Непубличный символ без вызывающих мест в собственном файле. Дополняет
`unused-public`; вместе они покрывают мёртвый код по обе стороны
границы видимости. Пропускает `main` / `init` / `_start` —
точки входа времени выполнения вызываются извне.

```verum
// срабатывает — helper приватен и никогда не вызывается
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// без срабатывания — main вызывает helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Используйте `@allow("unused-private")` на объявлении, когда символ
намеренно сохранён для будущего использования; правило замолчит
для этого конкретного элемента, не отключаясь во всём файле.

### `inconsistent-public-doc` — *hint* — подключаемое {#inconsistent-public-doc-hint-opt-in}

Модуль экспортирует K публичных символов, из них M имеют doc-комментарии
`///`. Срабатывает при 0 < M < K — в случае непоследовательности. Крайние случаи
«всё или ничего» не трогаются (некоторым модулям документация обоснованно не нужна;
это решение пользователя). Включается через:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Файл пользовательского корпуса монтирует путь стандартной библиотеки (`core.X`
или устаревший `stdlib.X`), чей первый сегмент после префикса пересекается с
пользовательским пространством имён верхнего уровня. Отлавливает круговой цикл,
который упускает `circular-import`, поскольку стандартная библиотека с точки
зрения линтера является чёрным ящиком. Ложные срабатывания редки, но возможны —
подавляйте через `@allow("mount-cycle-via-stdlib")`, если этот путь является
законной переадресацией другого имени.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Сигнатура публичного символа упоминает `&unsafe` или `unsafe fn`.
Отлавливает непреднамеренную утечку небезопасной поверхности на границе
публичного API проекта. Сканирование сигнатуры выполняется на текстовом уровне по
исходному коду объявления; доля ложных срабатываний низка, поскольку
эти токены практически никогда не встречаются в безопасном коде.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Проход верификации на основе AST (`BoolEqInConjunctionPass` в
`lint_engine.rs`), который отмечает проверки равенства булевым значениям внутри
логических конъюнкций (например, `flag == true && ...` или `a == false && ...`),
где прямой булев предикат или отрицание яснее и избавляет от избыточного
кодирования SMT.

## Перекрёстный справочник серьёзности и категорий {#severity-category-cross-reference}

| Правило | Кат. | По умолч. | Реализация |
|---------|------|-----------|------------|
| `missing-context-decl` | safety | error | text-scan |
| `deprecated-syntax` | style | error | text-scan + autofix |
| `mutable-capture-in-spawn` | safety | error | text-scan |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | text-scan |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | text-scan |
| `missing-error-context` | safety | warn | text-scan |
| `large-copy` | performance | warn | text-scan |
| `unused-result` | safety | warn | text-scan |
| `missing-cleanup` | safety | warn | text-scan |
| `unbounded-channel` | performance | warn | text-scan |
| `missing-timeout` | safety | warn | text-scan |
| `redundant-clone` | performance | warn | text-scan |
| `empty-match-arm` | style | warn | text-scan |
| `todo-in-code` | style | warn | text-scan |
| `unsafe-ref-in-public` | safety | warn | text-scan |
| `cbgr-hotspot` | performance | info | text-scan |
| `single-variant-match` | style | hint | text-scan |
| `missing-type-annotation` | style | hint | text-scan |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (корпус) |
| `orphan-module` | style | hint | **AST** (корпус) |
| `unused-public` | style | hint | **AST** (корпус, подключаемое) |
| `unused-private` | style | hint | **AST** (корпус) |
| `dead-module` | style | hint | **AST** (корпус) |
| `inconsistent-public-doc` | style | hint | **AST** (корпус, подключаемое) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (корпус) |
| `pub-exports-unsafe` | safety | warn | text-scan |
| `parse-error` | safety | error | метаправило парсера |
| `custom-ast-rule` | style | warn | **AST** (пользовательские) |
| `shadow-binding` | style | info | text-scan |

Правила на основе AST (построенные на `verum_ast.Visitor`) имеют ноль ложных срабатываний
по своему профилю — `redundant-refinement` невозможно обмануть конструкцией
`{ true }` внутри строкового литерала или комментария, в отличие от правила
текстового сканирования. Два движка дополняют друг друга: правила AST читают
*структуру*, правила текстового сканирования читают *строки*, и каждый является подходящим
инструментом для своего типа свидетельств.

## Внутренние семейства линтера компилятора {#compiler-internal-lint-families}

Приведённые выше автономные правила `verum lint` используют идентификаторы в
**kebab-case** и перечисляются командой `verum lint --list-rules`. Отдельный
набор внутренних правил компилятора (определённый в `verum_compiler::lint`)
срабатывает во время компиляции (`verum build`) для выявления расхождений в
подсистемах интринсиков, поэтапных мета-вычислений и стандартной библиотеки.
В них используются идентификаторы в **snake_case** и коды `Wxxxx` / `Exxxx` из
трёх диапазонов:

* `09xx` — диагностики вызова интринсиков (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — диагностики поэтапного мета-вычисления (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — риски использования API стандартной библиотеки (`W0505` / `E0500`).

При выполнении `verum build` флаги `-D <name>`, `-W <name>`, `-A <name>` и
`-F <name>` настраивают сборочные правила линтера, принимаемые структурой
`verum_compiler::lint::LintConfig` (все правила `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity` и
`warnings`). Эти внутренние семейства компилятора отделены от каталога
`verum lint` и не выводятся в `verum lint --list-rules`.

### `intrinsic_*` — диагностики вызова интринсиков {#intrinsic-intrinsic-call-diagnostics}

Срабатывает, когда на функцию с аннотацией `@intrinsic("name")` ссылаются
способом, не соответствующим форме в реестре.

| Правило                      | По умолч. | Код Warn / Error  | На что срабатывает                                                                  |
|------------------------------|-----------|-------------------|-------------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn      | `W0901` / `E0901` | Ссылка на `@intrinsic("name")`, запись которого отсутствует в реестре.             |
| `intrinsic_arg_count`        | error     | `W0900` / `E0902` | Неверное количество аргументов в точке вызова зарегистрированного интринсика.        |
| `intrinsic_arg_type`         | error     | `W0900` / `E0903` | Неверный тип аргумента — проверка типов интринсика отклонила форму вызова.          |
| `intrinsic_protocol_bound`   | error     | `W0900` / `E0904` | Тип аргумента не удовлетворяет ограничению протокола интринсика (напр., `Add` для `+`). |
| `intrinsic_platform`         | error     | `W0900` / `E0905` | Интринсик недоступен на текущей целевой платформе.                                  |
| `intrinsic_const_eval`       | error     | `W0900` / `E0906` | Вызов интринсика, вычисленный на этапе `@const`, разошёлся или вернул типизированную ошибку. |
| `intrinsic_deprecated`       | warn      | `W0902` / `E0900` | Ссылка на зарегистрированный, но устаревший интринсик; предлагает замену.          |
| `intrinsic_unstable`         | warn      | `W0903` / `E0900` | Ссылка на нестабильный интринсик; перевод в allow отключает предупреждение.         |

### Диагностики поэтапного мета-вычисления (staged-meta) {#staged-meta-diagnostics}

Срабатывает в вычислителе staged-meta (проходы вычисления времени `meta fn` / `meta(N)` / `@const` /
`@derive` / `@cfg`) при нарушении дисциплины стадий.

| Правило                 | По умолч. | Код Warn / Error  | На что срабатывает                                                                                      |
|-------------------------|-----------|-------------------|---------------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error     | `W1000` / `E1001` | `quote { ... }` в функции `meta` / `meta(N)` порождает код для неверной стадии (стадия N должна порождать стадию N−1). |
| `cross_stage_call`      | error     | `W1000` / `E1002` | Функция `meta` более высокой стадии напрямую вызывает функцию более низкой стадии вместо генерации кода, вызывающего её. |
| `stage_overflow`        | error     | `W1000` / `E1003` | Функция объявляет стадию, превышающую `max_stage_level`, заданный в `Verum.toml`.                      |
| `cyclic_stage`          | error     | `W1000` / `E1004` | Граф вызовов стадий между функциями `meta` содержит цикл (не завершится на этапе компиляции).         |
| `invalid_stage_escape`  | error     | `W1000` / `E1005` | Межстадийная подстановка `$(stage N){ expr }` (или `lift(expr)`) указывает недопустимую или несвязанную стадию. |
| `unused_stage`          | warn      | `W1001` / `E1000` | Функция `meta(N)` определена, но ни разу не вызывается во время компиляции.                             |
| `stage_downgrade`       | warn      | `W1002` / `E1000` | Функция `meta(N)` порождает код только для стадии N−2 или ниже и может быть понижена до более низкой стадии. |

### Риски API стандартной библиотеки {#stdlib-api-hazards}

| Правило           | По умолч. | Код Warn / Error  | На что срабатывает                                                                                              |
|-------------------|-----------|-------------------|-----------------------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn      | `W0505` / `E0500` | Используется `Map.get(key)` там, где рекомендуемой идиомой является `Map.get_or(key, default)` или сопоставление с образцом возвращаемого `Maybe`. |

## Как управлять серьёзностью правил {#how-to-control-rule-severity}

Три способа — от самого точечного к самому общему:

```toml
# 1. Для каждого правила по имени (наиболее точно)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Через пресет
[lint]
extends = "strict"           # повышает предупреждения safety/verification до ошибок

# 3. По категории — неявно через таблицу пресетов выше.
```

Плюс управление в точке вызова прямо в исходном коде — имена правил в
kebab-case необходимо заключать в кавычки как строковые литералы (без кавычек
`unused-import` разбирается как вычитание). При перекрытии побеждает наиболее
конкретный диапазон исходного кода, причём `@allow` подавляет совпадающие
диагностики ещё до поиска уровня серьёзности в конфигурации:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* вернуть этот тип под более строгую проверку */ };
```

Имя правила, передаваемое в `@allow` / `@deny` / `@warn`, — это тот же
идентификатор в kebab-case, который выводит `verum lint --list-rules`.

## См. также {#see-also}

- **[Справочник → Конфигурация линтера](/ru/docs/reference/lint-configuration)** — полная схема.
- **[Справочник → Команды CLI → `verum lint`](/ru/docs/reference/cli-commands#verum-lint)** — флаги.
- **[Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
