---
sidebar_position: 12
title: Правила лінтера
description: "Документація Verum: правила лінтера."
locale: "uk"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/uk/docs/reference/lint-rules"
---

# Каталог правил лінтера {#lint-rules-catalogue}

Зібрані тут правила лінтера поділяються на чотири категорії — **безпека**
(`safety`), **верифікація** (`verification`), **продуктивність** (`performance`)
та **стиль** (`style`) — і кожна з них має чітке значення під час вибору пресета:

- Пресет `strict` підвищує кожне попередження категорій **безпека** та
  **верифікація** до рівня *помилки* (`error`). Саме його використовують
  бар'єри CI, де потрібна жорстка політика «жодних пропусків».
- Пресет `relaxed` знижує попередження до *info*, а інформаційні повідомлення —
  до *hint*. Це зручний для IDE режим підказок, який ніколи не зриває збірку.
- Пресет `recommended` (типовий) залишає кожне правило з його вбудованим
  рівнем серйозності. Це збалансований середній варіант.

Кожне правило має стабільну назву у форматі kebab-case. Саме цю назву ви
передаєте до `[lint.severity]`, до атрибутів `@allow / @deny / @warn` і до
фільтра `--severity` — лінтер ніколи не змушує записувати одне й те саме
двома різними способами.

Щоб переглянути або вивести правила безпосередньо з бінарного файлу, не
виходячи з термінала:

```bash
verum lint --list-rules                # алфавітний список із категоріями
verum lint --explain unused-import     # повна документація та приклад одного правила
```

Налаштування описані в розділі **[Довідник → Конфігурація лінтера](/uk/docs/reference/lint-configuration)**.
Використання CLI описане в розділі **[Довідник → Команди CLI → `verum lint`](/uk/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Шаблон опису правила"}
Кожен запис правила нижче дотримується однакової структури:

- Заголовок `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Однорядковий підсумок із описом шаблону помилки, яку виявляє правило.
- Приклад **спрацювання** (`fires`) — найменший фрагмент коду, що викликає правило.
- Приклад **мовчання** (`silent`) — виправлена форма коду.
- Параметри конфігурації (якщо вони є для правила) у секції `[lint.<section>]`.
- Перехресні посилання на пов'язані правила.

Коли ви створюєте власне правило, дотримуйтеся цього ж шаблону — згенерована
сторінка документації читатиметься так само, як і решта каталогу.
:::

## Верифікація {#verification}

Унікально для Verum. Ці правила охоплюють типи-уточнення, формальну
верифікацію та прогалини коректності доведень, які жоден інший лінтер не
здатен виразити, бо жодна інша мова не має цього рівня.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Функція з параметрами або значенням, що повертається, які мають типи-уточнення,
не містить анотації `@verify`. Типи-уточнення описують зобов'язання; функція,
яка ніколи його не доводить, перекладає цю роботу на час виконання.

```verum
// спрацьовує
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// приглушує лінт — тепер зобов'язання перевіряється формально.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — на основі AST {#redundant-refinement-hint-ast-driven}

Предикат уточнення, який завжди обчислюється в `true`, нічого не додає до
базового типу без уточнень — приберіть `{ … }`, щоб спростити запис.

```verum
// спрацьовує (предикат завжди істинний)
type Always is Int{ true };

// без спрацювання — обмеження має сенс
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — на основі AST {#empty-refinement-bound-error-ast-driven}

Межа уточнення, що **не має жодного значення** — тип ніколи не може мати
значення. Майже завжди це помилка копіювання. Діагностика виводить порожній
діапазон:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Публічна функція приймає або повертає сирий параметр типу `Int` / `Text` без
уточнення. Система типів не може виразити обмеження використання, тож кожен
викликач може передати будь-що; помилки виявляються лише під час виконання.
Типово вимкнено; увімкніть за допомогою:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// спрацьовує (сирі параметри Int)
public fn add(a: Int, b: Int) -> Int { a + b }

// без спрацювання — умови використання явні на рівні типів
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Функція використовує типи-уточнення в будь-якій позиції сигнатури, але не
має `@verify(...)`. Через це зобов'язання рівня типів перевіряється лише під
час виконання, що нівелює цінність статичної верифікації уточнень. Увімкніть
за допомогою:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// спрацьовує
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// без спрацювання — має @verify (будь-яка стратегія)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Кожна публічна функція має оголошувати свою стратегію верифікації —
`runtime`, `static`, `formal` тощо. Типовий рівень — `hint`, оскільки не
кожний проєкт хоче формально верифікувати кожну публічну функцію. Увімкніть
за допомогою:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Для критичних щодо безпеки кодових баз це перетворює «ви забули `@verify`»
на помилку збірки.

## Безпека {#safety}

### `parse-error` — *error* {#parse-error-error}

Метаправило. Виводить помилки парсера у вигляді структурованої діагностики,
щоб користувач знав, що AST-частину конвеєра лінтера було пропущено для цього
файлу. Правила текстового сканування вище все одно відпрацювали; натомість
проходи на основі AST (уточнення / повноваження / контексти / лінійність /
міжфайловий аналіз) НЕ виконалися, бо їм потрібен розібраний `Module`.

По одному зауваженню на кожну помилку парсера (парсер може повідомити
невеликий список, якщо здатен відновитися). Діагностика містить власні
діапазон і повідомлення парсера; поле `suggestion`, коли воно присутнє,
містить підказку відновлення від парсера.

```text
// спрацьовує — незбалансована дужка
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// без спрацювання — коректний синтаксис
fn main() { let x = 1; }
```

Це правило увімкнене завжди. Його неможливо приглушити через `[lint.severity]`
або `@allow`, адже втрата покриття AST ніколи не є вибором користувача — вона
завжди свідчить про зламаний файл. Виправте помилку розбору, щоб прибрати її.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Функція використовує контекст (напр., `Logger.info(...)`) без відповідного
оголошення `using [Logger]` в області видимості. Час виконання завершився б
панікою через відсутній контекст; це правило перехоплює проблему на етапі
лінту.

```verum
// спрацьовує — Database не оголошено
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// без спрацювання
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Змінна з модифікатором `mut` захоплюється замиканням `spawn`. Це ризик стану
гонитви (data race) — і батьківське завдання, і породжене завдання можуть
одночасно записувати в ту саму пам'ять.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // спрацьовує
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Поширення помилки без контексту — `?` повторно прокидає внутрішню помилку,
не повідомляючи, *що саме намагалися виконати*. Додайте `.context("…")`, щоб
результуюче повідомлення було інформативним.

```verum
let bytes = fs.read("config.json")?;            // спрацьовує
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Результат функції, що повертає `Result<T, E>` (або будь-який тип із `@must_use`),
відкидається без перевірки. Помилки зникають непомітно.

```verum
// спрацьовує — помилка ігнорується
write_to_disk(&buf);

// без спрацювання — явна обробка
let _ = write_to_disk(&buf);          // навмисне відкидання
write_to_disk(&buf)?;                 // поширення
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Тип, що визначає методи ручного звільнення ресурсів (`close()` або `free()`),
не має автоматичної реалізації деструктора. Покладання на те, що викликачі
пам'ятатимуть про явний виклик `close()`, призводить до витоку ресурсів на
ранніх поверненнях або шляхах помилок.

Стандартний протокол деструктора у Verum у `core.base.protocols` — це
`Drop` (`fn drop(&mut self)`), який середовище виконання викликає автоматично,
коли значення у власності виходить з області видимості:

```verum
// спрацьовує — ручне close() без протоколу деструктора
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// ідіоматичне очищення RAII за допомогою core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Поточна перевірка текстовим скануванням"}
Прохід текстового сканування `missing-cleanup` наразі перевіряє заголовок
`implement Cleanup for <Type>`, а не `implement Drop for <Type>`.
Якщо ресурсний тип реалізує `Drop` і все одно викликає `missing-cleanup`,
приглушіть його в оголошенні за допомогою
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Блокувальний виклик (`recv`, `await`, `join`) без тайм-ауту. Завислий
співрозмовник може назавжди заблокувати викликача; укажіть граничний термін.

```verum
let v = rx.recv();                              // спрацьовує — блокується назавжди
let v = timeout(5.secs(), rx.recv_fut()).await; // без спрацювання
```

Методу `recv_with_timeout` не існує. `Receiver` надає синхронні
`recv` / `try_recv` та очікуваний `recv_fut()`; граничний термін задає
узагальнений комбінатор `timeout(duration, future)` з `core.async.timer`.
(`send_timeout` справді існує і є асиметричною половиною — його власний
документаційний коментар згадує `recv_timeout`, який так і не був написаний.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Публічна функція відкриває `&unsafe T` у своєму API. Небезпечний рівень (Рівень 2)
має нульові накладні витрати, але вимагає ручного доведення безпеки в кожній
точці виклику; виключення його з публічних інтерфейсів змушує тримати доведення
в коді розробника реалізації, а не в коді кожного споживача.

```verum
// спрацьовує
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// без спрацювання — сховайте небезпечну внутрішню частину за перевіреним інтерфейсом
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Рівень є частиною ПОСИЛАННЯ, а не методом приведення: `&unsafe x`,
    // ніколи не `x.as_unsafe()` — який ніде не оголошений і відсутній
    // у граматиці.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Функція оголошує блоки `unsafe { ... }`, але не має атрибута `@cap(...)`.
Система повноважень Verum робить кожне послаблення безпеки явним на рівні
типів; це правило перетворює таку домовленість на статичну перевірку.
(Примітка: `@cap(...)` наразі не зареєстрований у валідаторі атрибутів
компілятора і видає `W0400`; див.
[реєстр атрибутів](/uk/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // спрацьовує

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // без спрацювання
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Та сама ідея для оголошень FFI. Елементи, анотовані `@ffi(...)` або
`@extern(...)`, також повинні оголошувати `@cap(...)`, щоб повноваження на
межі із зовнішнім кодом залишалися відстежуваними.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // спрацьовує

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // без спрацювання
```

### `forbidden-context` — *error* {#forbidden-context-error}

Функція використовує контекст (`using [X]`), який налаштування проєкту
`[lint.context_policy.modules]` забороняють для її модульного шляху. Типово
вимкнено; вмикається оголошенням правил:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Перемагає найконкретніший збіг (`"core.math.*"` переважає над `"core.*"`).
Діагностика вказує модульний шлях, заборонений контекст, спрацьований
glob-шаблон і причину:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Продуктивність {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Запис розміром ≥ 256 байтів (типово) передається за значенням, а не за
посиланням, що спричиняє копіювання багатьох байтів під час кожного виклику.

```verum
fn render(scene: Scene) { … }         // спрацьовує (Scene завеликий)
fn render(scene: &Scene) { … }        // без спрацювання
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Щільний цикл із багатьма розіменуваннями посилань під керуванням CBGR
(посилань із поколіннями та повноваженнями). Кожне розіменування має цільові
накладні витрати `< 15 ns`; підвищення до `&checked` (безпека якого доведена
компілятором) зменшує їх до 0 нс.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // спрацьовує — &data є керованим
}
// після підвищення рівня:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` без обмеження місткості може зростати до вичерпання пам'яті
(OOM) за нерівномірного навантаження в продакшні. Явно задавайте межу.

```verum
let (tx, rx) = unbounded_channel();               // спрацьовує
let (tx, rx) = bounded(1024);       // без спрацювання
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` на значенні, яке більше не використовується після цієї точки —
переміщення (move) було б безкоштовним. Часто виникає після рефакторингу
запозичень.

```verum
// спрацьовує — `name` споживається в останньому використанні, clone не потрібен
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// без спрацювання — варіант із переміщенням коротший і швидший
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` автоматично прибирає кінцевий `.clone()`; корисне навантаження
`fix.edits` містить точний байтовий діапазон для дій коду (code actions) LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Забезпечує дотримання помодульних бюджетів вартості розіменування CBGR,
оголошених у `[lint.cbgr_budgets]`. Кероване посилання CBGR (`&` / `&mut`)
усередині модуля, чий бюджет `max_check_ns` нижчий за ефективну вартість одного
розіменування, активує це правило; підвищуйте рівень гарячих посилань до
`&checked` (доведено компілятором, 0 нс) або `&unsafe` (ручне доведення безпеки, 0 нс).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # необов'язковий JSON профілю

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = керовані посилання заборонені
```

Розв'язання обирає найконкретніший шаблон модуля й інакше переходить до
`default_check_ns`. Коли `measurements` вказує на придатний для читання файл
профілю JSON, що відповідає наведеній нижче схемі, зафіксоване для модуля
значення `deref_ns_p99` порівнюється з `max_check_ns` (правило спрацьовує,
коли `max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Якщо параметр `measurements` не задано, файл відсутній або його не вдалося
розібрати, перевірка використовує статичну оцінку 15 нс на розіменування
(виводячи попередження у `stderr`, якщо налаштований файл не вдалося розібрати):
будь-який модуль із бюджетом нижче 15 нс позначає кожне кероване посилання
`&` / `&mut` статично.

## Стиль {#style}

### `unused-import` — *warn* {#unused-import-warn}

Інструкція `mount`, імпорти якої ніколи не використовуються у файлі. Працює
на основі AST, коли файл успішно розбирається; інакше переходить на
текстове сканування.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Рустизми або інший застарілий синтаксис, що не компілюється в коректний
Verum або колись був допустимий і згодом видалений. Діагностика виводить
правильну заміну:

| Рустизм | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| розділювач шляху `::` | `.` |

Для `Box::new(x)` застосуйте запропоновану зміну вручну. Інші знахідки,
такі як `Vec<T>`, мають правки, які `verum lint --fix` може застосувати
автоматично.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Гілка `match` із порожнім тілом або тілом, що містить лише `()`. Або видаліть
цю гілку (нехай її обробить універсальна гілка `_`), або додайте тіло.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Коментар `TODO` / `FIXME` / `HACK` у продакшн-коді (тобто не в `tests/` /
`benches/`). Налаштовуйте серйозність або приглушуйте для окремих шляхів через
`[lint.severity]` або `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

`match` із єдиною гілкою, відмінною від `_`. Конструкція `if let` коротша
й зрозуміліша.

```verum
// спрацьовує
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// рекомендовано
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Складний вираз (ланцюжок викликів методів, узагальнений виклик) без явної
анотації типу. Анотації роблять виведений тип видимим для читачів.

### `shadow-binding` — *info* {#shadow-binding-info}

Зв'язування `let` затінює зв'язування із зовнішньої області видимості.
Приглушуйте локально за допомогою `@allow("shadow-binding")` або змінюйте
серйозність у `[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // спрацьовує
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Ідентифікатор не відповідає правилу іменування проєкту в `[lint.naming]`.
Для кожної конструкції: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Розпізнавані значення:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # винятки для FFI / конвенцій
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // спрацьовує (fn має бути у snake_case)
type bad_type is Int;    // спрацьовує (type має бути у PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Рядок вихідного коду перевищує `[lint.style].max_line_length` символів.
Рахуються *символи* UTF-8, а не байти. Типово 100; вкажіть 0, щоб вимкнути.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Тіло функції перевищує `[lint.style].max_fn_lines`. Довжина обчислюється за
діапазоном елемента у вихідному коді — від ключового слова `fn` до закривної
фігурної дужки. Типово 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Функція оголошує більше параметрів, ніж `[lint.style].max_fn_params`.
Типово 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Вираз `match` має більше гілок, ніж `[lint.style].max_match_arms`. Обходить
AST, тож вкладені `match` перевіряються окремо. Типово 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Публічна функція або тип не мають документаційного коментаря `///`.
Виявлення сканує рядки коду безпосередньо над елементом, пропускаючи порожні
рядки та `@`-атрибути, доки не зустріне `///` (правило мовчить) або будь-що
інше (правило спрацьовує).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // спрацьовує

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // без спрацювання
```

### `architecture-violation` — *error* {#architecture-violation-error}

Інструкція `mount` перетинає межу шару (не входить до `allow_imports`) або
збігається з явною забороною. Типово вимкнено; вмикається оголошенням шарів
та/або заборон:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Розв'язання шарів: збіг за найконкретнішим префіксом верхніх сегментів.
Розв'язання заборон: ключ на зразок `"core.crypto"` охоплює `core.crypto` та
кожен вкладений шлях під ним (`core.crypto.sign`, …); glob-шаблони також
працюють (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Метаправило, що охоплює кожен створений користувачем запис у `[[lint.custom]]`,
який використовує блок `[lint.custom.ast_match]` замість регулярного виразу
`pattern`. Кожне правило користувача видає діагностику під власним `name` і
бере участь у стандартному потоці серйозності (`[lint.severity]`, пофайлові
перевизначення, вбудований у код `@allow(...)`, фільтр `--severity`).

Зіставляч AST надає чотири форми — вичерпне покриття шаблонів, які більшість
команд хочуть виражати без написання проходу на Rust:

| `kind` | Селектори | Спрацьовує на |
|--------|-----------|---------------|
| `method_call` | `method = "<name>"` | виклики `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | вільні виклики за крапковим шляхом (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | елементи, анотовані `@attr` |
| `unsafe_block` | (немає) | кожен блок `unsafe { … }` |

Робочий приклад:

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

Правила на основі AST-шаблонів значно точніші за regex-правила — вони
обходять розібраний модуль через `verum_ast.Visitor`, тому не спрацьовують на
тексті всередині рядкових літералів чи коментарів. Повну схему задокументовано
в розділі
[`[[lint.custom]]` · Правила на основі AST-шаблонів](/uk/docs/reference/lint-configuration#ast-pattern-rules).

## Міжфайлові правила {#cross-file-rules}

Ці правила працюють із зібраним корпусом коду, а не з одним файлом за раз.
Вони виконуються на етапі постагрегації після завершення всіх пофайлових
проходів, тож бачать повний граф `mount`, повний набір публічних символів і
вихідний код кожного файлу. Корисно для правил, яким потрібен огляд усього
проєкту: виявлення циклів, пошук мертвого коду, узгодженість публічного API.

### `circular-import` — *error* {#circular-import-error}

Пошук у глибину (DFS) по графу `mount`; повідомляє про кожен цикл один раз у
його точці входу разом із повним ланцюжком у повідомленні (`a → b → c → a`).
Спрацьовує лише на циклах, що повністю містяться в корпусі — складніший
випадок, коли цикл проходить крізь реекспорт стандартної бібліотеки,
відловлює правило `mount-cycle-via-stdlib`.

```verum
// спрацьовує — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a залежить від b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // а b залежить від a — цикл
public fn from_b() { a.from_a(); }
```

Стандартне виправлення: винести спільні типи в третій листовий модуль, який
можуть монтувати обидва модулі.

### `orphan-module` — *hint* {#orphan-module-hint}

Файл `.vr` у каталозі `src/`, який не монтує жоден інший файл. Пропускає
традиційні точки входу (`main.vr` / `lib.vr` / `mod.vr`) і будь-який файл,
чиє крапкове ім'я має префікс, який уже змонтовано — `mount foo` неявно
охоплює `foo.bar`.

### `dead-module` — *hint* {#dead-module-hint}

Файл недосяжний із жодної точки входу вздовж графа `mount`. Відрізняється від
`orphan-module`: `orphan-module` означає *«ніхто його не монтує»*;
`dead-module` — *«жоден ланцюжок `mount` від точки входу до нього не веде»* —
файл може бути змонтованим і водночас недосяжним, якщо мертвим є сам ланцюжок.

### `unused-public` — *hint* — опціонально {#unused-public-hint-opt-in}

Публічний символ, ім'я якого не трапляється як окремий ідентифікатор у жодному
іншому файлі. Евристика — кваліфіковані перейменування та рефлексивне
використання залишаються поза межами аналізу; типово вимкнено, щоб уникнути
зайвих попереджень у бібліотечних проєктах, споживачі яких живуть поза межами
робочого простору. Вмикається так:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Непублічний символ без жодного виклику у власному файлі. Доповнює
`unused-public`; разом вони покривають мертвий код по обидва боки межі
видимості. Пропускає `main` / `init` / `_start` — на точки входу часу
виконання посилаються ззовні.

```verum
// спрацьовує — helper є приватним і ніколи не викликається
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// без спрацювання — main викликає helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Додайте `@allow("unused-private")` до оголошення, коли символ навмисно
зберігається для майбутнього використання; правило замовкне для цього
конкретного елемента, не вимикаючись для всього файлу.

### `inconsistent-public-doc` — *hint* — опціонально {#inconsistent-public-doc-hint-opt-in}

Модуль експортує K публічних символів, M із них мають документаційні
коментарі `///`. Спрацьовує, коли 0 < M < K — випадок непослідовності.
Варіанти «усі» або «жодного» не зачіпаються (деяким модулям документація
обґрунтовано не потрібна; це рішення користувача). Вмикається так:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Файл користувацького корпусу монтує шлях стандартної бібліотеки (`core.X`, або
застарілий `stdlib.X`), перший сегмент якого після префікса перетинається з
простором імен користувача верхнього рівня. Відловлює круговий цикл, який
пропускає `circular-import`, оскільки стандартна бібліотека з погляду лінтера є
«чорною скринькою». Хибні спрацювання трапляються рідко, але можливі —
приглушуйте за допомогою `@allow("mount-cycle-via-stdlib")`, коли шлях є
законним перенаправленням іншого імені.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

У сигнатурі публічного символу згадується `&unsafe` або `unsafe fn`. Відловлює
ненавмисний витік `unsafe`-поверхні на межі публічного API проєкту.
Сканування сигнатури відбувається на рівні тексту вихідного коду оголошення;
рівень хибних спрацювань низький, бо ці токени практично ніколи не з'являються
в безпечному коді.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Прохід верифікації на основі AST (`BoolEqInConjunctionPass` у
`lint_engine.rs`), який позначає перевірки булевої рівності всередині
логічних кон'юнкцій (наприклад, `flag == true && ...` або `a == false && ...`),
де прямий булевий предикат або заперечення зрозуміліші й дозволяють уникнути
надлишкового кодування в SMT.

## Зведена таблиця серйозності та категорій {#severity-category-cross-reference}

| Правило | Кат. | Типово | Реалізація |
|---------|------|--------|------------|
| `missing-context-decl` | safety | error | текстове сканування |
| `deprecated-syntax` | style | error | текстове сканування + автовиправлення |
| `mutable-capture-in-spawn` | safety | error | текстове сканування |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | текстове сканування |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | текстове сканування |
| `missing-error-context` | safety | warn | текстове сканування |
| `large-copy` | performance | warn | текстове сканування |
| `unused-result` | safety | warn | текстове сканування |
| `missing-cleanup` | safety | warn | текстове сканування |
| `unbounded-channel` | performance | warn | текстове сканування |
| `missing-timeout` | safety | warn | текстове сканування |
| `redundant-clone` | performance | warn | текстове сканування |
| `empty-match-arm` | style | warn | текстове сканування |
| `todo-in-code` | style | warn | текстове сканування |
| `unsafe-ref-in-public` | safety | warn | текстове сканування |
| `cbgr-hotspot` | performance | info | текстове сканування |
| `single-variant-match` | style | hint | текстове сканування |
| `missing-type-annotation` | style | hint | текстове сканування |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST** |
| `verify-implied-by-refinement` | verification | warn | **AST** |
| `public-must-have-verify` | verification | hint | **AST** |
| `unsafe-without-capability` | safety | warn | **AST** |
| `ffi-without-capability` | safety | warn | **AST** |
| `forbidden-context` | safety | error | **AST** |
| `architecture-violation` | style | error | **AST** |
| `cbgr-budget-exceeded` | performance | warn | **AST** |
| `naming-convention` | style | warn | **AST** |
| `max-line-length` | style | hint | **AST** |
| `max-fn-lines` | style | hint | **AST** |
| `max-fn-params` | style | hint | **AST** |
| `max-match-arms` | style | hint | **AST** |
| `public-must-have-doc` | style | hint | **AST** |
| `circular-import` | style | error | **AST** (корпус) |
| `orphan-module` | style | hint | **AST** (корпус) |
| `unused-public` | style | hint | **AST** (корпус, опціонально) |
| `unused-private` | style | hint | **AST** (корпус) |
| `dead-module` | style | hint | **AST** (корпус) |
| `inconsistent-public-doc` | style | hint | **AST** (корпус, опціонально) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (корпус) |
| `pub-exports-unsafe` | safety | warn | текстове сканування |
| `parse-error` | safety | error | метаправило парсера |
| `custom-ast-rule` | style | warn | **AST** (користувацьке) |
| `shadow-binding` | style | info | текстове сканування |

Правила на основі AST (побудовані на `verum_ast.Visitor`) мають нульовий
рівень хибних спрацювань у своїй зоні відповідальності — `redundant-refinement`
неможливо ввести в оману конструкцією `{ true }` усередині рядкового літерала
або коментаря, як це могло б статися з правилом текстового сканування. Обидва
рушії доповнюють один одного: AST-правила читають *структуру*, правила
текстового сканування читають *рядки*, і кожен є правильним інструментом для
свого виду свідчень.

## Внутрішні сімейства лінтів компілятора {#compiler-internal-lint-families}

Наведені вище правила автономного `verum lint` використовують ідентифікатори у
форматі **kebab-case** і перелічуються командою `verum lint --list-rules`.
Окремий набір внутрішніх лінтів компілятора (визначений у `verum_compiler::lint`)
спрацьовує під час компіляції (`verum build`), щоб виявляти розходження в
підсистемах інтринзиків, стадійного метапрограмування (`staged-meta`) та
стандартної бібліотеки. Вони використовують ідентифікатори у форматі
**snake_case** і коди `Wxxxx` / `Exxxx` із трьох діапазонів:

* `09xx` — діагностика викликів інтринзиків (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — діагностика обчислень стадійного метапрограмування (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — ризики API стандартної бібліотеки (`W0505` / `E0500`).

Під час `verum build` прапорці `-D <name>`, `-W <name>`, `-A <name>` та
`-F <name>` налаштовують лінти збірки, які приймає
`verum_compiler::lint::LintConfig` (усі правила `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity` та
`warnings`). Ці внутрішні сімейства компілятора відрізняються від каталогу
`verum lint` і не відображаються у `verum lint --list-rules`.

### `intrinsic_*` — діагностика викликів інтринзиків {#intrinsic-intrinsic-call-diagnostics}

Спрацьовує, коли посилання на функцію, анотовану `@intrinsic("name")`, не
відповідає формі, зафіксованій у реєстрі.

| Правило                      | Типово | Код Warn / Error  | Спрацьовує на                                                             |
|------------------------------|--------|-------------------|---------------------------------------------------------------------------|
| `missing_intrinsic`          | warn   | `W0901` / `E0901` | Посилання на `@intrinsic("name")`, запис якого відсутній у реєстрі.       |
| `intrinsic_arg_count`        | error  | `W0900` / `E0902` | Неправильна кількість аргументів у точці виклику зареєстрованого інтринзика. |
| `intrinsic_arg_type`         | error  | `W0900` / `E0903` | Неправильний тип аргументу — перевірка типів інтринзика відхилила форму виклику. |
| `intrinsic_protocol_bound`   | error  | `W0900` / `E0904` | Тип аргументу не задовольняє обмеження протоколу інтринзика (напр., `Add` для `+`). |
| `intrinsic_platform`         | error  | `W0900` / `E0905` | Інтринзик недоступний на поточній цільовій платформі.                     |
| `intrinsic_const_eval`       | error  | `W0900` / `E0906` | Виклик інтринзика, обчислений під час `@const`, розійшовся або видав типізовану помилку. |
| `intrinsic_deprecated`       | warn   | `W0902` / `E0900` | Посилання на зареєстрований, але застарілий інтринзик; пропонує заміну.   |
| `intrinsic_unstable`         | warn   | `W0903` / `E0900` | Посилання на нестабільний інтринзик; дозвіл через `allow` вимикає попередження. |

### Діагностика стадійного метапрограмування {#staged-meta-diagnostics}

Спрацьовує в обчислювачі стадійного метапрограмування (проходи обчислення під
час `meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`), коли порушено
стадійну дисципліну.

| Правило                 | Типово | Код Warn / Error  | Спрацьовує на                                                                                     |
|-------------------------|--------|-------------------|---------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error  | `W1000` / `E1001` | `quote { ... }` у функції `meta` / `meta(N)` генерує код не для тієї стадії (Стадія N має генерувати Стадію N−1). |
| `cross_stage_call`      | error  | `W1000` / `E1002` | Функція `meta` вищої стадії безпосередньо викликає функцію нижчої стадії замість генерації коду, що її викликає. |
| `stage_overflow`        | error  | `W1000` / `E1003` | Функція оголошує стадію, що перевищує `max_stage_level`, налаштований у `Verum.toml`.            |
| `cyclic_stage`          | error  | `W1000` / `E1004` | Граф стадійних викликів між функціями `meta` містить цикл (не завершився б під час компіляції).  |
| `invalid_stage_escape`  | error  | `W1000` / `E1005` | Стадійний вихід `$(stage N){ expr }` (або `lift(expr)`) вказує на некоректну або незв'язану стадію. |
| `unused_stage`          | warn   | `W1001` / `E1000` | Функція `meta(N)` визначена, але жодного разу не викликається під час компіляції.                |
| `stage_downgrade`       | warn   | `W1002` / `E1000` | Функція `meta(N)` генерує код лише для Стадії N−2 або нижчої і може бути знижена до нижчої стадії. |

### Ризики API стандартної бібліотеки {#stdlib-api-hazards}

| Правило           | Типово | Код Warn / Error  | Спрацьовує на                                                                                               |
|-------------------|--------|-------------------|-------------------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn   | `W0505` / `E0500` | Використано `Map.get(key)` там, де рекомендованою ідіомою є `Map.get_or(key, default)` або зіставлення зі зразком на поверненому `Maybe`. |

## Як керувати серйозністю правил {#how-to-control-rule-severity}

Три способи — від найточнішого до найзагальнішого:

```toml
# 1. Для окремого правила, за назвою (найточніше)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. За пресетом
[lint]
extends = "strict"           # підвищує попередження безпеки/верифікації до помилок

# 3. За категорією — неявно через таблицю пресетів вище.
```

А також керування в місці виклику безпосередньо у вихідному коді — назви правил
у форматі kebab-case мають бути взяті в лапки як рядкові літерали (без лапок
`unused-import` розбирається як віднімання). При накладанні перемагає
найконкретніший діапазон вихідного коду, і `@allow` приглушує відповідну
діагностику до виконання пошуку серйозності в конфігурації:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* повернути цьому типу суворішу перевірку */ };
```

Назва правила, що передається в `@allow` / `@deny` / `@warn`, є тим самим
ідентифікатором у форматі kebab-case, який виводить `verum lint --list-rules`.

## Див. також {#see-also}

- **[Довідник → Конфігурація лінтера](/uk/docs/reference/lint-configuration)** — повна схема.
- **[Довідник → Команди CLI → `verum lint`](/uk/docs/reference/cli-commands#verum-lint)** — прапорці.
- **[Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
