---
sidebar_position: 1
title: base
description: "Прелюдія Verum — Maybe, Result, Iterator, протоколи операторів, panic, env, комірки."
status: partial
locale: "uk"
canonicalId: "stdlib/base"
canonicalSha256: "c6bdfcb18e1bb275"
slug: "/uk/docs/stdlib/base"
---

# `core.base` — Базові типи та протоколи {#core-base-foundational-types-and-protocols}

Усе в `core.base` завантажується прелюдією — вам не потрібно
використовувати `mount` для цього модуля. Він містить типи та протоколи,
на які покладається кожен інший модуль.

На цій сторінці перелічено **кожен** публічний елемент.

| Файл | Що в ньому |
|---|---|
| `maybe.vr` | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe` |
| `result.vr` | `Result<T,E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | `Ordering` |
| `ops.vr` | `ControlFlow<B,C>`, `Try`, `FromResidual`, `Never`, `Drop` |
| `protocols.vr` | протоколи операторів та можливостей (Eq, Ord, Hash, Clone, Copy, Default, Debug, Display, Send, Sync, Add..Shr, From/Into, Deref/AsRef, Numeric, …) |
| `iterator.vr` | протокол `Iterator` + 30+ адаптерів |
| `cell.vr` | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut` |
| `memory.vr` | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<P>`, `ManuallyDrop<T>`, `MaybeUninit<T>` |
| `panic.vr` | `panic`, `assert`, `unreachable`, `todo`, `catch_unwind`, `PanicInfo` |
| *(uuid, ulid, nanoid, snowflake)* | **перенесено** | Генератори ідентифікаторів тепер живуть у [`core.id`](/uk/docs/stdlib/id). Вони зчитують настінний годинник і черпають ентропію, тож не є примітивами мови — наявність `core.base.snowflake` стверджувала, ніби Snowflake ID належить стояти поруч із `Maybe` та `Result`. |
| `env.vr`             | **partial** | Аргументи процесу, змінні середовища, статус виходу та стандартні розташування. [Тести відповідності середовища](https://github.com/verum-lang/verum/tree/main/core-tests/base/env). |
| `data.vr` | `Data` (динамічне JSON-подібне значення), `parse_json` |
| `serde.vr` | `Serialize`, `Deserialize`, `Serializer`, `Deserializer` |
| `error.vr` | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain` |
| `log.vr` | `LogLevel`, `Logger`, `LogRecord`, `trace`/`debug`/`info`/`warn`/`error` |
| `coinductive.vr` | коіндуктивний аналіз (`CorecursiveCall`, `check_productivity`, `bisimilar_up_to`) |
| `primitives.vr` | власні методи для `Int`, `Float`, `Bool`, `Char`, `Byte` |

## Статус модулів {#module-status}

Кожен модуль `core.base.*` має явний статус відповідності, щоб ви знали,
на що можна покластися вже сьогодні, а що ще перебуває в роботі. Статус
є таблицею істинності для поверхні публічного API модуля під час виконання
`core-tests/base/<module>/` як під `verum test --interp` (інтерпретатор
VBC Рівня 0), так і під `verum test --aot` (нативний AOT LLVM Рівня 2).
Один і той самий початковий файл ПОВИНЕН проходити обидва режими — розбіжність
між інтерпретатором та AOT сама собою є провалом тесту (див.
[`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
щодо контракту виявлення тестів).

| Статус | Значення |
|---|---|
| **complete** | Усе, чого вимагає **stable**, плюс поріг покриття, встановлений реєстром відповідності для найвищої оцінки: алгебраїчні закони зафіксовані тестами властивостей, міжмодульну інтеграцію зі стандартною бібліотекою перевірено, а висновки аудиту модуля впроваджено або маршрутизовано. Модуль зі статусом **stable** переходить у **complete** після виконання цих вимог — ці два статуси не є синонімами. |
| **stable** | Кожен публічний метод перевірено на відповідність під `--interp` і `--aot`. Алгебраїчні закони зафіксовано вичерпними тестами властивостей або тестами на великих доменах. Міжмодульну інтеграцію зі стандартною бібліотекою перевірено. Безпечно покладатися у виробничому середовищі. |
| **partial** | Підмножина публічного API перевірена на відповідність і стабільна. Решта перевіряється в `regression_test.vr` через тести з `@ignore`, які фіксують конкретні дефекти, що блокують покриття. Непроігнорована поверхня API безпечна; усе інше задокументовано для кожного модуля в розділі «Відкриті дефекти». |
| **regression-only** | Модуль заблокований висхідними дефектами стандартної бібліотеки / рівня мови (перепризначення ідентифікаторів функцій, диспетчеризація стандартних методів з архіву, відстеження поколінь CBGR для повернутого `&Text`, …). Тести публічного API ще не проходять — існують лише регресійні тести з `@ignore` для фіксації форми помилок. Уникайте у виробництві до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не пройшов через набір тестів відповідності `core-tests/`. Поточна сторінка є знімком початкового коду за найкращою оцінкою; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тому жоден запис у цьому рядку не є вимірюванням. На відміну від **undocumented**: модуль Є підключеним до `core-tests/`, але жодного результату не зафіксовано від часу перевірки активності, яка почала його вимагати. |

| Модуль | Статус | Набір відповідності |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — набори модульних тестів, тестів властивостей та інтеграційних тестів зелені під інтерпретатором. `Maybe<T>` реалізує `Deref`, а голе `None` розв'язується відносно очікуваного типу, а не відносно того батьківського типу, який був зареєстрований першим. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — модульні, властивості, інтеграційні, try-блоки та набори try-протоколу всі зелені під інтерпретатором.  |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — диспетчер вбудовує `Int.cmp`, `Float.cmp` (NaN порівнюється як Equal), `Bool.cmp` (false &lt; true) та `Text.cmp`. Порівняння через посилання — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — проходять тим самим шляхом, що й порівняння значень. `f"{x}"` маршрутизується через визначену користувачем реалізацію `implement Display for T`, коли вона існує. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — модульні, властивості, інтеграційні та регресійні набори зелені під інтерпретатором, охоплюючи всю поверхню `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`.  |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — модульні, властивості, інтеграційні та незалежні від протоколів набори зелені під інтерпретатором, охоплюючи протоколи операторів та можливостей: `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` та від `Add` до `Shr`.  |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — базовий, властивостей, інтеграційний, незалежний від протоколів та регресійний набори зелені під інтерпретатором; модульний набір має задокументований хвіст відкладених випадків. **Трансдюсери працюють наскрізно.** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` та `.compose2` коректно виконуються через `.transduce(…)`, а `.take`, `.drop`, `.drop_while` і `.dedupe` — через `.transduce_stateful(…)` — перевірено на `[1, 2, 3, 4]`, де `compose2(map(x*2), filter(>4))` повертає `6 8`. `Range.reduce_with` відповідає коректно. **Відкладено:** `reduce_with` відхиляється для ітератора, чия реалізація `Iterator` міститься в іншому модулі, ніж той, що оголошує протокол — `xs.iter()`, `xs.into_iter()`, `Deque.iter()` та `"ab".chars()` повідомляють про невідповідність типів для поверненого значення ред'юсера, тоді як `(1..4)` і кожен адаптер (`.map`, `.take`, `.rev`, `.filter`) працюють. Додавання будь-якого адаптера поверх відхиленого отримувача усуває проблему. |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — сімейство `Cell` стабільне, а розіменування охоронця `RefCell` повертає значення: `*rc.borrow()` на `RefCell<Int>`, що містить 42, повертає 42. Що ПОКИ не працює — це виклик методу ЧЕРЕЗ охоронець без написання `*`: виклик на кшталт `guard.some_method()` розв'язується відносно типу охоронця, а не типу значення, тому явно пишіть розіменування, доки це не виправлено. `LazyCell` тепер також розіменовується — `*cell` обчислює значення під час першого читання та повертає кешоване значення надалі, викликаючи ініціалізатор рівно один раз — тож `force()`, що повертає за значенням і тому вимагає `T: Clone`, більше не є єдиним способом доступу.  |
| `memory.vr`          | **partial** | Інтерпретатор і нативний бекенд перевіряють конструювання `Heap<T>`, запозичення й мутацію корисного навантаження, передачу сирого володіння та знищення. [Тести життєвого циклу Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Набір відповідності пам'яті](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — набір відповідності зелений під інтерпретатором. 95 модульних + 28 властивостей + 11 інтеграційних + 9 регресійних фіксацій (4 з `@ignore`). Покрито повну поверхню panic / abort / exit / unreachable / todo + сімейство assert (`assert`, `assert_eq`, `assert_ne`, `assert_some`, `assert_none`, `assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, `assert_panics`) + 3-польний запис Location + 2-польний запис PanicInfo + поверхню catch_unwind / CatchResult / PanicHook. Чотири фіксації з `@ignore` для **дефекту м'якої заглушки `Formatter.write_int`**: шлях ціле→байти посилається на `Text.from_utf8_unchecked`, яка була приватною в text.vr:455; виправлення вже підготовлене в коміті ulid (`unsafe fn` → `public unsafe fn`) і активується при наступному оновленні попередньо скомпільованої стандартної бібліотеки. Кожен виклик `loc.fmt_debug(&mut formatter)` / `Display.fmt` зрештою потрапляє в write_int і панікує до того моменту. |
| `env.vr`             | **partial** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — набір відповідності зелений під інтерпретатором. 31 модульний + властивості + інтеграційні + 8 регресійних фіксацій (3 з `@ignore`). Покрито повну поверхню аргументів процесу + змінних середовища + коду виходу + стандартних допоміжних функцій (`args` / `arg` / `args_count` / `args_os` / `var` / `var_opt` / `set_var` / `remove_var` / 2-варіантний `VarError` / `exit` / `exit_success` / `exit_failure` / `home_dir` / `user` / `path` / `temp_dir` / `shell` / `locale`). Три фіксації з `@ignore` для **неузгодженості підключення argv**: `args_count()` повертає > 0, але `arg(0)` повертає None — `init_process_args` не викликається або args_count/arg(i) читають із різних джерел. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — набір відповідності зелений під інтерпретатором. 60+ модульних + властивості + інтеграційні + 10 регресійних фіксацій (2 з `@ignore`). Покрито повний 7-варіантний АТД Data (Null/Bool/Int/Float/Text/Array/Object) + DataBuilder (new / set / push / build) + parse_json + to_json + обхід шляхів. Дві фіксації з `@ignore`: дефект поверненого значення ланцюжкового DataBuilder — `.new().set(...).set(...).build()` із наступним `.len()` маршрутизується неправильно (та сама коренева сім'я, що й base/log §A та base/mod §A — відстеження типу ланцюжкового будівельника крізь повернення `.build()`). |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — набір відповідності зелений під інтерпретатором. 5 модульних + 6 властивостей + 7 інтеграційних + 9 регресійних фіксацій. Покрито повну поверхню фабрик SerdeError (new / unexpected_type / missing_field / unknown_field) + псевдонім SerdeResult<T> + форму протоколів (Serialize / Deserialize / Serializer / Deserializer). Тести зворотного перетворення бекендів у `core-tests/encoding/<backend>/` (cbor / hex / base64 / base32 / json_pointer / varint). |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — 54/89. `StackFrame.new` / Eq / format стабільні; решта провалів охоплюють розбіжність корисного навантаження варіантів + диспетчеризацію форматерів Display/Debug через `f"{...}"`. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — набір відповідності зелений під інтерпретатором. 4 модульних + 10 властивостей + 8 інтеграційних + 9 регресійних фіксацій (1 з `@ignore` для §A). Повний АТД LogLevel (Trace/Debug/Info/Warn/Error із серйозністю 0..=4, канонічними іменами у ВЕРХНЬОМУ РЕГІСТРІ, повним порядком, Default = Info), вільні функції-конструктори level_*(), будівельники LogRecord (.new / .simple / .with_*), текучий ланцюжок LogRecordBuilder, холостий бекенд NullLogger. Одна фіксація з `@ignore` для **дефекту доступу до поля поверненого значення ланцюжкового будівельника**: `let rec = LogRecordBuilder.new().level(L).message(M).field(...).build(); rec.level.name()` неправильно розв'язує зміщення `.level` (той самий корінь індексування полів, що й у випадках індексації нижче, досягнутий через повернене значення ланцюжкового будівельника). Обхідний шлях в integration_test: перевірки лише довжини; задокументовано шаблон із типізованою локальною змінною. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — набір відповідності зелений під інтерпретатором. `core/base/coinductive.vr` розширено ідіоматичними конструкторами та засобами доступу у формі методів (`CorecursiveCall.is_guarded()` / `.new`, `ProductivityResult.is_productive()` / `.is_non_productive()` / `.unguarded_names()`, `Observation.new(label, payload)`, `ObservationTrace.new` / `.from_list` / `.len` / `.is_empty` / `.get(i)` / `.prefix(n)`) — усі адитивні. `integration_test.vr` переписано наскрізно (16 тестів) під фактичний API; `regression_test.vr` НОВИЙ із 6 фіксаціями. Одна фіксація з `@ignore` (`§E`) для дефекту доступу до поля в `t.steps[i].payload` (розв'язувач індексів полів втрачає тип `Observation` через індексацію `List<Observation>[i]`; спершу прив'яжіть типізовану локальну змінну). Поверхня у формі методів залежить від наступного оновлення попередньо скомпільованої стандартної бібліотеки. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, сімейства `wrapping_*` та `saturating_*` стабільні, як і константи — `Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`. Метод, викликаний на отримувачі після приведення типу, `(n as Byte).count_ones()`, зберігає семантику приведеного типу, а не відкочується до `Int`. **Обмеження:** підтримані перевірки порядку байтів в інтерпретаторі не доводять повної підтримки перетворень в AOT; див. [обмеження перетворення байтів](/uk/docs/stdlib/intrinsics#byte-conversion-limitations). Поширення розрядності через `saturating_add` для типізованого за розміром цілого та згортання прив'язаного через `let` приведення також неповні. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — набір відповідності зелений під інтерпретатором. 13 модульних + 5 властивостей + 11 інтеграційних + 8 регресійних фіксацій (0 з `@ignore`). До виправлення integration_test використовував вигаданий API `GlobOptions.new().case_insensitive(true)` і викликав `.matches` на `Result<GlobPattern, _>`; переписано наскрізно з `compile_with(pattern, case_sensitive: Bool)` та `compile(...).unwrap().matches_path(...)`. Покрито повну поверхню POSIX glob: `*` (у межах сегмента) / `**` (між сегментами) / `?` (один символ) / `[abc]` / `[a-z]` / `[!abc]` / `\*` `\?` (екранування) + компіляція з урахуванням або без урахування регістру. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — 1/2. Маркерні протоколи IntCoercible / Indexable / RangeLike / TensorLike / BytewiseFfi завантажуються з .vr; `numeric_field_coercion` заблоковано розбіжністю індексів полів. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — набір відповідності зелений під інтерпретатором. 16 модульних + 9 властивостей + 13 інтеграційних + 9 прелюдії + 14 регресійних фіксацій (2 з `@ignore`). Реекспорти прелюдії (Maybe / Result / Ordering / List / Map / Set / Heap), псевдоніми типів (Byte / Bytes / TextResult), константи VERSION / VERSION_MAJOR / _MINOR / _PATCH та доступність протоколів Eq / Ord / Clone — усе зелене. Дві фіксації з `@ignore`: (a) `(1..=10).sum()` повертає 45 замість 55 — включний діапазон `..=` відкидає верхню межу (дефект або в розцукренні, або в тілі стандартного методу Range.sum()). (b) `take(&mut x)` повертає значення правильно, але не скидає `x` до `T.default()`. Обидва вимагають багатоденних виправлень у стандартній бібліотеці + генераторі коду VBC. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — набір відповідності зелений під інтерпретатором. 27 модульних + 9 властивостей + 11 інтеграційних + 7 регресійних фіксацій. Повний та обмежений Левенштейн (Вагнер–Фішер, ковзне вікно), подібність Джаро та Джаро–Вінклера, API автовиправлення «можливо, ви мали на увазі ...» `closest_text` / `closest_n`. Усі тести без `@ignore` проходять. До виправлення кожен тестовий файл використовував вигаданий API (`&str.chars()`, `StringDistanceOptions`, `"x".bytes()` → `Bytes`, `[].to_bytes()`, 2-аргументний `closest_text`); переписано наскрізно з використанням `Text.as_bytes()` та явного `max_distance`. Одна фіксація з `@ignore` (`§G`) для доступу до полів кортежу через індексацію `List<(Text, Int)>[i].0` / `.1`, що втрачає тип елемента (той самий корінь індексування полів; клонуйте й деструктуруйте через типізовану локальну змінну). |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — модульні, властивості, інтеграційні та регресійні набори зелені під інтерпретатором; поверхня даних — п'ятипольний запис `SemVer`, упорядкування за правилами пріоритету специфікації та чотириваріантний `SemVerError` — покрита повністю.  |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — модульні, властивості, інтеграційні та регресійні набори зелені під інтерпретатором. Покрито всю алгебру обмежень: дев'ятиваріантний `SemVerConstraint` (`Any`, `Empty`, `Eq`, `Gt`, `Gte`, `Lt`, `Lte`, `And`, `Or`), зручні конструктори (`exact`, `caret`, `tilde`, `tilde_major`, `tilde_minor`, `x_range_major`, `x_range_minor`), композицію зі згладжуванням і поглинанням через `and` / `or`, а також `MatchOptions` у строгому режимі та режимі з допуском пререлізів.  |
| `retry.vr`           | **partial** | [Тести відповідності повторних спроб](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Допоміжні функції повторних спроб повертають перший успіх або помилку зі спроби, яка зупинила операцію. Типи помилок можна використовувати без реалізації `Clone`. |

Таблиця статусів відображає істину часу виконання, а не анотацію `lifecycle` у файлі — `lifecycle: Lifecycle.Theorem("v0.1")` є *життєвим циклом специфікації* (тим, що обіцяє контракт), тоді як наведена вище таблиця є *життєвим циклом реалізації* (тим, що середовище виконання надає зараз). Коли ці два джерела розходяться, таблиця є джерелом істини для викликачів.

## Поведінка повторних спроб {#retry-behavior}

Аргумент `max_attempts` включає перший виклик і повинен бути не меншим за одиницю.
`retry_with_strategy` викликає предикат із посиланням на поточну
помилку, коли доступна ще одна спроба. Хибний результат негайно повертає
цю помилку. Істинний результат застосовує налаштовану затримку та викликає
операцію знову. Перша затримка використовує індекс спроби нуль. На фінальній
невдалій спробі допоміжна функція повертає помилку цієї спроби безпосередньо.

Нативна компіляція операції повторної спроби може зазнати невдачі, якщо
компілятор втрачає угоду виклику зворотного виклику під час спеціалізації.

## Траси спостережень {#observation-traces}

`ObservationTrace.prefix(n)` повертає власну трасу, що містить до перших
`n` спостережень. Кожне вибране спостереження має власну мітку та текст
корисного навантаження. Початкову трасу можна читати знову або вона може вийти
з області видимості, доки префікс використовується. Префікс нульової довжини
не містить жодного спостереження.

## Поверхня диспетчеризації методів {#method-dispatch-surface}

Потік диспетчеризації методів інтерпретатора поєднує кілька механізмів —
кожен із них забезпечує певний клас поведінки, на який покладається код
користувача. Розуміння того, який механізм спрацьовує для конкретного місця
виклику, допомагає звузити діагностику помилки «метод не знайдено».

| Рівень | Що диспетчеризує | Приклад |
|---|---|---|
| **Оголошене числове тіло** | Точно розв'язаний числовий метод із тілом у вихідному коді зберігає контракт свого оголошення до диспетчеризації за розрядністю примітиву. | `USize` та `UInt64` можуть оголошувати різні типи повернення для того самого імені методу. |
| **Вбудований Рівень 0** | Вбудовані методи примітивів (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...), які інтерпретатор обробляє, коли жодне вибране числове тіло з вихідного коду не має пріоритету. | `42.cmp(&43) == Less` |
| **Кваліфікований пошук за типом отримувача** | `<TypeName>.<method>` у таблиці функцій; використовує `TypeId` заголовка купи отримувача для відновлення імені типу. | `MyError.message(&err)` |
| **Запасний перехід: вбудований TypeId → канонічне ім'я** | Коли отримувач має жорстко закодований вбудований TypeId (`Range`/`List`/`Map`/`Set`/`Maybe`/`Result`/...), але в `self.types` немає `TypeDescriptor`, диспетчер зіставляє TypeId із канонічним іменем (`Range` для `TypeId(517)` тощо) та повторює пошук. | `range.collect()`, де `range` має `TypeId::RANGE` |
| **Перевизначення типу отримувача (невідповідність кваліфікації)** | Коли генератор коду видає `T.method`, але отримувач під час виконання насправді має інший тип (дрейф псевдонімів/виведення типів), диспетчер повторює пошук із `<actual>.<bare>`. | `r.is_err()`, згенероване як `Text.is_err` на отримувачі `Result` |
| **Запасний перехід до стандартного методу протоколу** | Обходить `TypeDescriptor.protocols` отримувача; для кожної реалізації пробує стандартне тіло протоколу (`<ProtocolName>.<method>`). | `err.message()` для користувацького `MyError`, що має `implement ErrorProtocol` без перевизначення `message` |
| **Авторозіменування через протокол Deref** | Коли диспетчеризація методу на отримувачі в купі не вдається, проходить ланцюжком Deref (обмежена глибина 4), викликаючи `deref()` для розгортання внутрішніх значень, а потім повторює диспетчеризацію за кваліфікованим іменем. | `refmut.push(item)` на `RefMut<List<T>>` |
| **Переписування `.into()` з урахуванням цільового типу** | Під час генерації коду `let x: T = expr.into()` переписується на `T.from(expr)`, якщо `T.from` існує в таблиці функцій. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Унікальний суфікс без кваліфікатора** | Останній засіб, коли некваліфіковане ім'я методу єдине в усій таблиці функцій (єдина функція, що закінчується на `.<name>`); пропускається при неоднозначності. | некваліфіковане `it.next()`, що розв'язується в єдине `*.next` |

Розрядність зберігання числового типу не визначає оголошення його методу.
Наприклад, `USize.to_be_bytes` оголошує `List<Byte>`, тоді як
`UInt64.to_be_bytes` оголошує `[Byte; 8]`. Попереднє оголошення без тіла
у вихідному коді зберігає наявний вбудований запасний механізм. Ці правила
оголошення зберігають контракт повернення кожного вибраного виклику. Перевірки
LLVM/JIT на рівні вихідного коду та декодованого байткоду охоплюють як
розширювані списки, так і упаковані фіксовані масиви; звичайна підтримка AOT
залишається підпорядкованою
[обмеженням перетворення байтів](/uk/docs/stdlib/intrinsics#byte-conversion-limitations).

Таблиця підсумовує механізми диспетчеризації; їхній порядок також залежить
від отримувача та виклику, вибраного компілятором. Стандартні реалізації
протоколів і переадресація через Deref обробляють нерозв'язані виклики.
Діагностика «метод не знайдено» може вказувати на те, що потрібний модуль
не завантажено, відсутня реалізація протоколу або ім'я виклику розходиться
з архівним оголошенням.

---

## `Maybe<T>` — опційне значення {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Еквівалент `Option` у Verum. Використовується всюди, де значення може бути відсутнім.

### Конструювання {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed = "42".parse_int();  // повертає Maybe<Int>
```

### Інспектування {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // вимагає T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Розгортання {#unwrapping}

```verum
m.unwrap()                 // панікує, якщо None
m.expect("must exist")     // панікує з повідомленням
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // вимагає T: Default
```

Якщо `Maybe<&T>` містить посилання, `expect` повертає це посилання.
Його час життя походить від збереженого значення. Повідомлення про помилку може
бути локальним `Text`, який виходить з області видимості до того, як викликач
використає посилання.

### Перетворення {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` |  |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Будь-який відсутній шар дає `None`. |

### Комбінування {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // виключне АБО: Some/None або None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Взаємодія з Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Мутування {#mutating}

```verum
m.take()                       // -> Maybe<T>, залишає *self = None
m.replace(value)               // -> Maybe<T>, встановлює *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Збережене посилання зберігає свій первинний референт після `take()`. Якщо ви поміщаєте афінний ресурс назад у комірку, знищення `Maybe` виконує деструктор цього ресурсу один раз.

### Ітерація {#iteration}

```verum
for x in m.iter() { ... }       // 0 або 1 елемент
for x in m.iter_mut() { ... }
```

### Допоміжні функції рівня модуля {#module-level-helpers}

`collect_maybe` споживає `ConsumingIterator<Item = Maybe<T>>`. Вона повертає
`None` на першому відсутньому елементі. Порожній курсор дає `Some` із порожнім
списком. `flatten_maybe_iter` споживає такий самий курсор до вичерпання,
пропускає відсутні елементи та зберігає порядок наявних значень. Передайте
`items.into_iter()`, щоб передати список будь-якій із цих допоміжних функцій.

`flatten_maybe(&items)` запозичує `List<Maybe<T>>` і клонує кожен наявний
елемент у вихідний список. Вона вимагає `T: Clone`.

### Оператор `?` {#operator}

Поза межами локального `try` оператор `?` поширює `None` із найближчої
функції або замикання, що повертає `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // повертає None достроково
    Maybe.Some(text.slice(0, space))
}
```

### Підводний камінь — випадкове приховування відсутності {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` відкидає інформацію про те, що значення було
відсутнє. Коли відсутність може свідчити про помилку в логіці, віддавайте
перевагу `expect` (із точним повідомленням), щоб паніка несла діагностичну
цінність.

---

## `Result<T, E>` — значення з можливою помилкою {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Канонічний тип помилки. За домовленістю `E` є спеціалізованим переліком
помилок (`type ParseError is …`) або, для швидкого коду, `Text`.

### Конструювання {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Інспектування {#inspecting-1}

```verum
r.is_ok() -> Bool
r.is_err() -> Bool
r.is_ok_and(|v| *v > 0)
r.is_err_and(|e| matches(e, Error.Timeout))
```

### Перетворення {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Розгортання {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; панікує на Err |
| `r.unwrap_err()` | T: Debug; панікує на Ok |
| `r.expect("must succeed")` |  |
| `r.expect_err("must fail")` |  |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Трансформація {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap на Ok
r.or_else(|e| recover(e))              // flatmap на Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Обидва шари вкладеного `Result` повинні використовувати той самий тип помилки для виклику `flatten()`. Помилка з будь-якого шару проходить без змін.

### Запозичення та інспектування {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // прохідне повернення з побічним ефектом на Ok
r.inspect_err(|e| log(e))  // прохідне повернення з побічним ефектом на Err
```

### Ітерація {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 елементів на Err, 1 на Ok
for v in r.iter_mut() { ... }
```

### `Error` (легковаговий універсальний тип) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Реалізує `Debug + Display + Describable + Eq + Clone`. Корисний, коли у вас
ще немає типізованої ієрархії помилок. Замініть на спеціалізований перелік
помилок (`type MyError is | NotFound | Timeout(Duration)`), щойно режими
відмов стабілізуються.

### Оператор `?` {#operator-1}

У функції або замиканні, що повертає `Result<_, E>`, оператор `?` розгортає `Ok`
або, поза локальним `try`, достроково повертає помилку. Операнд із типом помилки
`F` вимагає `E: From<F>`, коли потрібне перетворення; повернена помилка
дорівнює `E.from(error)`. Підказки типу в полях запису та інших виразах
не змінюють тип повернення охоплюваної функції чи замикання.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Підводний камінь — `unwrap` у бібліотеках {#pitfall-unwrap-in-libraries}

`unwrap` цілком доречний у тестах і прототипах. У бібліотечному коді
віддавайте перевагу `?`, даючи змогу викликачеві вирішувати самостійно.
`expect("invariant: …")` прийнятний, коли ви можете чітко пояснити, чому
паніка є єдиною розумною реакцією.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Результат `cmp`. Примітиви повного порядку.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // лексикографічний ланцюжок
o.then_with(|| compute())   // лінивий ланцюжок
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // розбір із -1/0/1
```

Ідіома лексикографічного порівняння:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` та `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Протокол, що стоїть за `?`. Ви рідко пишете його безпосередньо, але він
забезпечує роботу користувацьких типів раннього повернення:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` відокремлює успішний вихід від залишку невдачі.
Для раннього повернення тип повернення найближчої охоплюваної функції або
замикання повинен надавати відповідне перетворення `FromResidual`. Реалізація
`Try` лише для операнда не забезпечує цього перетворення.

Стандартна бібліотека оголошує ці перетворення відмов у
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
та [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Операнд | Тип повернення функції/замикання | Поширена відмова | Обов'язкове обмеження |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; помилка відкидається | — |

`try` у тій самій функції чи замиканні створює локальну межу відновлення.
Вкладені замикання зберігають власний тип повернення й обробники; вони
не успадковують область відновлення охоплюваної функції чи замикання. Див.
[вкладені функції/замикання та відновлення](/uk/docs/language/error-handling#nested-callables-and-recovery).

`Never` (псевдонім `!`) є нижнім типом (bottom type); його можна привести до будь-якого
типу. Повертається функціями `panic`, `exit`, нескінченними циклами тощо.

---

## Протоколи операторів {#operator-protocols}

Реалізація цих протоколів дає вашому типу змогу працювати з відповідним
синтаксисом. Із `protocols.vr`:

| Протокол | Синтаксис | Методи |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (маркер) | розширює `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (сортований) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | гешування | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(&self) -> Self` |
| `Copy` | неявне копіювання | розширює `Clone`; лише маркер |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> FmtResult` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> FmtResult` |
| `Drop` | вихід з області | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | арифметичні | аналогічно |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | побітові | аналогічно |
| `AddAssign`..`ShrAssign` | `a += b` тощо | складене присвоєння на місці |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | авторозіменування | `deref(&self) -> &Self.Target` |
| `DerefMut` | мутабельне авторозіменування | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | варіанти з можливою помилкою | з асоційованим типом `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | запозичення ключа гешу | `borrow(&self) -> &B` |

Присвоєння на кшталт `target = source.clone()` перевіряє, чи можна відкинути попереднє значення. Щоб зберегти володіння цим значенням, викличте `core.base.memory.replace(&mut target, replacement)` і використайте результат. Для наявного буфера `Text` виклик `target.clone_from(&source)` повторно використовує його алокацію, коли ємність достатня.

Клонування `TypeId` зберігає повний 64-бітний ідентифікатор.
Воно також задовольняє обмеження `Clone` на елемент для `List<TypeId>`.

### Числові протоколи {#numeric-protocols}

| Протокол | Батьківські | Значення |
|---|---|---|
| `Zero` | — | Адитивна одиниця: `zero()` та `is_zero()` |
| `One` | — | Мультиплікативна одиниця: `one()` та `is_one()` |
| `Numeric` | `Copy + Sized` | Примітивна цілочисельна та рухомоточкова арифметика |
| `SignedNumeric` | `Numeric` | Знакова арифметика |
| `Integer` | `Numeric` | Цілочисельна арифметика, включно зі 128-бітними цілими |
| `SignedInteger` | `Integer` | Знакова цілочисельна арифметика |
| `Atomic` | `Copy + Sized` | Подання, допустимі для атомарних операцій |

`Integer` не імплікує `Atomic`. Узагальнені атомарні арифметичні та побітові
операції вимагають обох обмежень: `T: Atomic + Integer`. Підтримка цільової
платформи залишається окремою: використовуйте `target_has_atomic<T>()` для
вибраної цільової платформи виконання.

### Протоколи можливостей {#capability-protocols}

| Протокол | Значення |
|---|---|
| `Sized` | Явна можливість фіксованої розмітки |
| `Send` | Безпечно переміщувати між потоками |
| `Sync` | Безпечно спільно використовувати `&Self` між потоками |
| `Unpin` | Не закріплено структурно |
| `Any` | Ідентичність типу під час виконання через `type_id(&self) -> TypeId` |

`Send` і `Sync` виводяться автоматично; відмовитися можна через `!Send` / `!Sync`
в узагальнених обмеженнях (`fn f<T: Send + !Sync>(x: T)`).

Реалізації `Sized` оголошуються поряд із примітивними типами. Запис
не набуває цього протоколу лише через те, що його поля мають відомі розміри.

### Протоколи помилок {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol { fn from_str(s: &Text) -> Result<Self, ParseError>; }
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Реалізації, які надає стандартна бібліотека {#implementations-the-stdlib-provides}

| Протокол | Для |
|---|---|
| `Numeric` | кожне примітивне ціле + кожен `Float*` |
| `Integer` | кожне примітивне ціле |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8-, 16-, 32- та 64-бітні примітивні цілі, їхні псевдоніми та `Bool`; виключає 128-бітні цілі |
| `Hasher` | `DefaultHasher` (на основі FxHash, ядро `wrapping_mul`) |

Користувацький `Hasher` реалізує `write_byte` для оновлення свого стану та `finish`
для зчитування гешу. Стандартний `write` обробляє зріз байтів по порядку.
Стандартний `write_int` подає всі вісім байтів у порядку little-endian. Блокова
реалізація може спеціалізувати `write`, зберігаючи результат послідовних
викликів `write_byte`.

### Трійка Display + Debug + Eq — контракт типів помилок {#the-display-debug-eq-triple-error-type-contract}

Кожен публічний тип стандартної бібліотеки, ім'я якого закінчується на `Error`
(і кожен тип автомата станів / статусу / результату, значення якого перетинають
межі модулів), реалізує **всі три** протоколи: `Display`, `Debug` і `Eq`.
Контракт забезпечується для ~280 типів помилок стандартної бібліотеки, що
охоплюють async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Навіщо всі три:

  * **`Display`** — повідомлення для користувача, що передається через `print(...)`,
    `panic(...)`, рендерер помилок, рядки логів, тіла помилок мережевих
    протоколів. Повідомлення в нижньому регістрі / форматі речення; без
    внутрішніх імен символів, напр., `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — структуроване корисне навантаження логу, що передається через
    `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, серіалізатори
    знімків, зручні для gdb дампи. Подання у формі символу, яке зворотно
    відповідає літеральному конструктору у вихідному коді, напр.,
    `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — дисципліна тестування за зразком: `assert_eq(err, ExpectedKind)`
    у тестах, `if err == NetworkError.Timeout { … }` у логіці повторних спроб,
    `Set<MyError>` у робочих процесах дедуплікації.

Рецепт за формою типу помилки (чотири канонічні шаблони):

```verum
// Шаблон 1 — Усі варіанти без корисного навантаження. Допоміжна функція tag-int
// уникає плутанини path-type, що ламає парний match на типах з одним варіантом.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Шаблон 2 — Змішані одиничні варіанти та варіанти з навантаженням. Пряме зіставлення пар
// із перейменуванням полів у гілках із навантаженням; наскрізна гілка для різних варіантів.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Шаблон 3 — Тип з одним одиничним варіантом. Тривіальний Eq; навмисно
// уникає форми `(SoleVariant, SoleVariant) => true`, яку перевіряльник типів
// читає як пошук path-type для голого імені варіанта.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Шаблон 4 — Помилка у формі запису з кількома полями. Порівнює
// кожне поле; структурна рівність.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Коли **не варто** додавати `Eq`:

  * Помилка обгортає об'єкт протоколу (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Протокол `Error` навмисно не розширює
    `Eq` — порівняння двох об'єктів протоколу за текстом `.message()`
    було б витоком оракула, що маскується під структурну рівність.
    Відкладіть `Eq` з вбудованим коментарем-обґрунтуванням.

  * Помилка містить корисне навантаження типу `Span` (або будь-якого іншого
    типу, чия реалізація `Eq` нестабільна / залежить від позиції), і
    структурне порівняння діапазонів призвело б до хибних негативних
    результатів між повторними розборами. Порівнюйте лише змістовні поля
    й задокументуйте виключення.

---

## `Iterator` та адаптери {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ стандартних методів
}
```

### Споживні методи (термінальні) {#consuming-methods-terminal}

Стандартний `collect<C>()` споживає курсор і викликає вибрану реалізацію `C.from_iter`. Двобічна черга (deque) зберігає порядок, у якому курсор видає свої елементи. Наприклад, збирання 12, 40 і 21 у `Deque<Int>` дає ці значення саме в такому порядку. Колекція посилань може пережити свій курсор, коли первинні референти залишаються живими. Фабрика, яка зберігає елемент, не може повертати посилання на поле спожитого курсора. Фабрика, яка ігнорує курсор, може повернути власну порожню колекцію.

`last()` споживає свій курсор. Порожній курсор повертає `Maybe.None`. Для списку на кшталт `[8, 13]` виклик `list.iter().last()` повертає посилання на останній елемент, 13. Список повинен залишатися живим, доки це посилання використовується. Користувацький курсор так само може повертати посилання, отримане від свого викликача. Посилання на пам'ять, якою володіє спожитий курсор, не може пережити виклик. Узагальнена функція може пересилати цю операцію через межу модуля. Викликач повинен зберігати пам'ять, яка надала останній елемент, живою.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Стандартний `fold(initial, step)` повертає `initial` для порожнього курсора. Для кожного елемента він викликає `step` із поточним акумулятором та елементом, а потім передає повернене значення у наступний виклик. Таким чином, згортка (fold) може повертати посилання з початкового акумулятора, елемента або захоплених значень зворотного виклику. Пам'ять, що надає це посилання, повинна залишатися живою, доки результат використовується.

Для курсора типу `OneItem`, який видає посилання, надане його викликачем, ця згортка вибирає останній елемент.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Стандартний `reduce(step)` викликає `next()` один раз. Якщо курсор порожній, результат — `Maybe.None`. Інакше він передає перший елемент і `step` у `fold` курсора та повертає `Maybe.Some` результату. Курсор, який реалізує власний `fold`, керує тим, як поєднуються решта елементів.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Стандартний `try_fold(initial, step)` повертає `Result.Ok(initial)` для порожнього курсора. Успішний крок надає наступний акумулятор. На першому `Result.Err` метод негайно повертає цю помилку, не запитуючи наступний елемент. Помилка може містити посилання з елемента, коли його референт переживає повернений результат.

Стандартний `partition(predicate)` створює два акумулятори за допомогою `Default.default()`. Перший акумулятор отримує елементи, які задовольняють предикат. Другий отримує решту елементів. Кожен прийнятий елемент додається за допомогою `extend_one`.

Стандартний `unzip()` запускає два акумулятори за допомогою `Default.default()`. Для кожної пари він викликає `extend_one` на лівому акумуляторі з першим значенням і на правому акумуляторі з другим. Обидва акумулятори отримують свої елементи в порядку курсора.

Вільна функція `unzip(cursor)` повертає два списки. Вона опитує курсор безпосередньо й переміщує кожну компоненту у свій список у вхідному порядку. Виклик `cursor.unzip()` використовує реалізацію, вибрану для цього курсора. Для курсора-власника списку над парами на кшталт `(Int, &Int)` перший список містить цілі числа, а другий містить первинні посилання. Їхні референти повинні залишатися живими, доки ці посилання використовуються.

Стандартний `try_collect()` викликає `extend_one` для кожного елемента `Result.Ok` і повертає акумулятор у `Result.Ok`, коли курсор вичерпано. Збирання зупиняється на першій помилці. Її значення повертається в `Result.Err`.

Стандартний `sum()` починає з `Self.Item.zero()` і додає кожен елемент по порядку. Стандартний `product()` починає з `Self.Item.one()` і перемножує кожен елемент по порядку. Порожній курсор повертає відповідний нейтральний елемент. Обидва методи викликають `next()` безпосередньо, зокрема й на курсорах, які перевизначають `fold`.

Стандартні `sum_by(map)` та `product_by(map)` викликають `map` один раз зі спільним посиланням на кожен елемент у порядку курсора. Вони починають з адитивної або мультиплікативної одиниці типу результату. Для курсора, що видає 4, 3, 2, 1, наведений нижче перетворювач дає суму 14 і добуток 120. Порожній цілочисельний курсор дає 0 та 1 відповідно.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Перетворювач може пересилати посилання, вже збережене в елементі, коли його референт переживає результат. Посилання на власне поле тимчасового елемента не може вийти за межі виклику. Користувацький запис-акумулятор, що несе спільне посилання, досі може викликати типізовану помилку знищення в інтерпретаторі під час `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> будь-який C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (скорочене обчислення на false)
.any(|x| pred(x))        // -> Bool (скорочене обчислення на true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Предикат, переданий у `try_find`, запозичує кожен елемент один раз у вхідному порядку. Істинний результат повертає `Result.Ok(Maybe.Some(item))`. Коли курсор вичерпано, результат — `Result.Ok(Maybe.None)`. Перша помилка зупиняє пошук. Помилка може містити посилання, вже збережене в елементі, доки його ціль залишається живою. Компілятор відхиляє помилку, що запозичує вбудоване поле тимчасового елемента, навіть якщо викликач читає помилку негайно.

Методи пошуку одного екстремуму повертають перший елемент із виграшним значенням або ключем. Порожній курсор повертає `Maybe.None`. Одноелементний курсор повертає свій елемент без виклику компаратора або функції ключа. Для кожного наступного елемента `min_by` та `max_by` передають кандидата першим, а поточного переможця другим. Методи з ключем обчислюють ключ кожного з цих двох елементів для порівняння.

Наприклад, розглянемо п'ять записів із ключами 2, 1, 4, 1, 4 у такому порядку. За звичайного впорядкування цих ключів `min()` повертає другий запис, а `max()` повертає третій. Компаратор, який впорядковує ключі від найбільшого до найменшого, обертає ці результати. Компаратор виконується чотири рази для цих п'яти записів.

Курсор може видавати запис, що містить посилання на зовнішні дані. Метод екстремуму може повернути цей запис, коли референт переживає результат. Перевіряльник типів відхиляє повернення елемента, який запозичує поле самого спожитого курсора.

`List<Int>.iter()` видає `&Int`, тому функція ключа для цього курсора отримує `&&Int`. Розіменуйте двічі, щоб порівняти цілі числа. У наведеному нижче списку `low` дорівнює 1, а `high` дорівнює 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Компаратор для того самого курсора приймає два аргументи `&&Int`. Наприклад, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` порівнює базові цілі числа й повертає посилання на елемент у `l`. Список повинен пережити це посилання.

На двобічному ітераторі `items.rev().fold(initial, combine)` викликає `items.rfold(initial, combine)`. У зворотному напрямку `items.rev().rfold(initial, combine)` викликає `items.fold(initial, combine)`. Зворотний ітератор передає початкове значення та зворотний виклик вибраному методу. Для ітератора по цифрах 1, 2, 3 зі стандартними згортками згортання зворотного ітератора з початковим значенням 0 і зворотним викликом `|acc, digit| acc * 10 + digit` дає 321.

Стандартні `is_sorted()`, `is_sorted_by(compare)` та `is_sorted_by_key(key)` зупиняються на першій невпорядкованій парі. Порожній ітератор вважається відсортованим. Компаратор отримує раніший елемент першим. Функція ключа виконується для обох елементів кожної сусідньої пари, тому для входу `1, 3, 2` вона бачить `1, 3, 3, 2`. Стандартний `is_partitioned(predicate)` зупиняється на першому елементі, що задовольняє предикат і йде після елемента, що його не задовольняє.

Стандартний `min_max_by_key(f)` порівнює кешовані ключі через їхній метод `Ord.cmp`. Для рівних ключів зберігається перший елемент у вхідному порядку. Для непорожнього курсора він викликає `f` двічі на першому елементі й один раз на кожному наступному. Порожній курсор не робить жодного виклику `f`. Будь-яке посилання в кешованому ключі має залишатися дійсним під час просування курсора. Для запису з полями `score: &Int` і `serial: Int` ключ, що містить `reading.score`, зберігає первинне посилання. Пошук відхиляє ключ, що містить `&reading.serial`, оскільки він може утримувати цей ключ після знищення елемента.

Стандартний `min_max()` знаходить обидва екстремуми за один прохід. Для цілих 7, 2, 6, 9, 1, 4 він повертає `Maybe.Some((1, 9))`. Курсор, що містить лише 7, повертає `Maybe.Some((7, 7))`, а порожній курсор повертає `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Методи-адаптери (ліниві — повертають нові ітератори) {#adapter-methods-lazy-return-new-iterators}

Побудова циклу викликає `clone()` курсора і зберігає початковий курсор поряд із копією. Курсор може копіювати посилання на зовнішні дані. Якщо його `clone` бере адресу вбудованого поля початкового курсора, компілятор відхиляє побудову. Узагальнений крок перезапуску наразі не проходить суворої перевірки типів, коли замінює активний курсор.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — зовнішні елементи реалізують IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — видає (Int, Item)
.peekable()                   // PeekableIter — додає .peek()
.dedup()                      // DedupIter — видаляє послідовні рівні елементи
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — прохідний виклик із побічним ефектом
.fuse()                       // FuseIter — None залишається None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — неперекривні групи до n елементів
.windows(n)                   // WindowsIter — ковзне вікно
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — видає (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — зупиняється на None
.by_ref()                     // ByRef — ітерування без споживання
```

`take_while` відкидає перший елемент, що не задовольняє його предикат, і завершується на цьому. Він також завершується, якщо його джерело повертає `Maybe.None`. `skip_while` видає перший елемент, що не задовольняє його предикат, і кожен наступний елемент. Тимчасове завершення під час пропускання залишає предикат активним.

`successors(first, f)` видає елементи, починаючи з `first`. На кожному кроці він викликає `f` один раз зі спільним посиланням на поточний елемент, зберігає наступника та видає поточний елемент за значенням. Порожнє початкове значення (seed) не породжує жодних елементів. Наступні опитування вичерпаного курсора не викликають зворотний виклик. Знищення частково спожитого курсора знищує його очікуваний елемент. Наступник може нести посилання, вже збережене в його попереднику, доки ціль жива.

`dedup()` видає перший елемент кожної серії послідовних рівних елементів. Він зберігає клон для порівняння й знищує кожен пропущений елемент. Щойно елемент видано, нижня межа розміру стає нульовою, оскільки кожен решта елемент може дорівнювати збереженому.

`pairwise()` опитує своє джерело один раз під час конструювання. Кожна пара містить збережений попередній елемент і наступний елемент із джерела. Курсор зберігає клон цього наступного елемента для наступної пари. Порожні джерела та джерела з одного елемента не породжують жодної пари.

`map_while(f)` завершується на першому порожньому результаті від джерела або від зворотного виклику. Подальші опитування залишаються порожніми та більше ніколи не викликають джерело або зворотний виклик.

Коли `chain` досягає кінця першого курсора під час руху вперед, він знищує цей курсор і продовжує з другим. Із кінця він опитує спочатку другий курсор. `fuse` знищує свій внутрішній курсор на першому порожньому опитуванні з будь-якого кінця. Подальші опитування залишаються порожніми.

`peekable().peek()` запозичує наступний елемент, а `peek_mut()` дає викликачу змогу його змінити. Повторні перегляди повторно використовують той самий елемент. Наступний виклик `next()` бере кешований елемент із його поточним значенням. Порожнє опитування також кешується. Після того як `next()` доставить цей порожній результат, наступне опитування відновлює базовий курсор. Знищення адаптера знищує будь-який елемент, що ще перебуває в його кеші.

`chunks(n)` переміщує послідовні елементи у списки завдовжки до `n` елементів. Він один раз видає фінальну неповну групу. Після того як джерело вперше поверне `Maybe.None`, курсор залишається вичерпаним. Розмір повинен бути додатним.

Використовуйте `windows(n)`, щоб читати перекривні групи з `n` елементів із курсора, чий тип елемента реалізує `Clone`. Кожне повне вікно клонує свої елементи в новий список. Після першого вікна кожен новий елемент джерела зсуває вікно на одну позицію. Джерело, коротше за вікно, повертає `Maybe.None`.

`zip_longest(other)` опитує два курсори незалежно. Щойно одна сторона завершується, її місце в кожній наступній парі займає `Maybe.None`. Об'єднаний курсор завершується, коли обидві сторони закінчилися.

`step_by(n)` видає перший елемент і знищує елементи, які пропускає між видачами. `inspect(f)` надає кожен виданий елемент у позику зворотному виклику один раз у тому порядку, в якому викликач його читає. Викликач отримує той самий елемент після повернення зі зворотного виклику.

`cloned()` викликає `Clone.clone` елемента один раз для кожного посилання, виданого з будь-якого кінця. Порожнє опитування пропускає клонування. `cycle()` зберігає клон свого початкового курсора. Коли поточний курсор завершується, він знищує цей курсор і один раз опитує свіжий клон. Якщо це опитування порожнє, виклик повертає `Maybe.None`.

`enumerate().next_back()` читає точну довжину внутрішнього курсора перед опитуванням його кінця, включно з порожнім курсором. Читання з кінця зберігають ті самі нуль-базовані індекси, що й читання вперед.

`scan(state, f)` викликає `f`, коли внутрішній курсор видає елемент. Зворотний виклик може змінити збережений стан і повернути `Maybe.None`. Наступне опитування продовжує з оновленого стану.

`filter(predicate)` перевіряє елементи, доки не знайде такий, що підлягає видачі. Предикат отримує спільне посилання на кожен відвіданий елемент. На двобічному курсорі `next_back()` перевіряє елементи у зворотному порядку.

Коли внутрішній курсор є двобічним і має точний розмір, `take(n).next_back()` видає останній елемент, що залишився серед перших `n` елементів. Перед поверненням він знищує будь-які елементи за межами цього префікса. Якщо `skip(n)` натрапляє на `Maybe.None` під час пропускання, це опитування зараховується до `n`. Наступний виклик продовжує з рештою лічильника пропусків.

`flat_map(f)` читає кожен курсор, повернутий `f`, по порядку. Зворотний виклик виконується один раз для кожного досягнутого зовнішнього елемента. Він читає наступний зовнішній елемент після того, як поточний внутрішній курсор вперше поверне `Maybe.None`. Коли зовнішній курсор злитий (`fuse`), результуючий курсор також є злитим.

`flatten()` викликає `into_iter()` на кожному зовнішньому елементі та видає внутрішні елементи по порядку. Перший `Maybe.None` від внутрішнього курсора завершує цей курсор. Злитий зовнішній курсор робить згладжений курсор злитим, навіть коли його внутрішні курсори можуть відновлюватися після `Maybe.None`.

Курсор, повернутий `intersperse(separator)`, клонує свій збережений роздільник один раз між кожною парою послідовних елементів. `intersperse_with(make_separator)` викликає надану фабрику на тих самих позиціях. Порожні та одноелементні входи не використовують роздільник. Обидва адаптери читають наступний елемент перед видачею роздільника і зберігають цей елемент для наступного виклику.

`interleave` читає з першого курсора, потім із другого, чергуючи їх, доки обидва видають елементи. Коли один курсор вичерпано, інший постачає решту елементів. Два злиті курсори з однаковим типом елемента дають злитий курсор. Наприклад, чергування `1, 2, 3` із `7` дає `1, 7, 2, 3`.

### Ідіоматичні ланцюжки {#idiomatic-chains}

```verum
// сума квадратів непарних чисел у 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// перше просте число > 1000
let p = (1001..).find(|n| is_prime(n));

// видалити послідовні дублікати у відсортованому списку та об'єднати комами
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// побудувати Map<Int, List<Text>>, згруповану за довжиною
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Підводний камінь — повторне використання спожитого ітератора {#pitfall-re-using-a-consumed-iterator}

Ітератори одноразові, якщо не реалізують `Clone`. Використовуйте `.by_ref()`,
коли хочете спожити лише частину ітератора й продовжити ітерування
пізніше.

---

## Комірки (внутрішня мутабельність) {#cells-interior-mutability}

### `Cell<T>` — на основі копіювання, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // вимагає T: Clone
c.replace(100);      // повертає старе значення
c.take();            // повертає значення, залишає Default (T: Default)
c.update(|v| v + 1); // застосувати функцію на місці
```

### `RefCell<T>` — перевірка запозичень під час виконання, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // панікує, якщо є активне запозичення
    w.push(1);
}
{
    let r = rc.borrow();           // панікує, якщо є активне мутабельне запозичення
    print(f"{r.len()}");
}

// Варіанти без паніки:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — одноразовий запис {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — ліниве обчислення {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // обчислює при першому виклику, кешує
```

### Реалізації протоколів {#protocol-implementations}

| Тип | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (внутрішня мутабельність) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (внутрішня мутабельність) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | так | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` та `RefCell` навмисно **не реалізують `Hash`** — внутрішня
мутабельність дала б змогу змінити вміст (а отже, й геш) між
вставленням і пошуком у `Map<Cell<T>, V>`, порушуючи інваріант відображення.
Та сама політика, що й для `Cell<T>: !Hash` / `RefCell<T>: !Hash` у Rust.
`OnceCell<T>` записується один раз: щойно `set()` успішний, і `Eq`, і `Hash`
завжди бачать те саме значення, тож інваріант Hash–Eq виконується й
`Map<OnceCell<T>, V>` є коректним.

`Display` для `Cell` / `OnceCell` прозоро делегується `Display` внутрішнього
значення; обгортка невидима для користувацького виведення. `Display` для
`RefCell` робить те саме, коли немає активного мутабельного запозичення, і
відкочується до маркера `<borrowed>` в іншому разі (оскільки видача спільного
запозичення для `fmt` одночасно з мутабельним запозиченням порушила б
динамічну перевірку запозичень; виведення маркера краще, ніж паніка всередині
механізму форматування).

Для потокобезпечних еквівалентів див. [`sync`](/uk/docs/stdlib/sync) (`AtomicCell`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Тип | Семантика |
|---|---|
| `Heap<T>` | унікальна алокація в купі; відстежується CBGR |
| `Shared<T>` | з атомарним підрахунком посилань; `Send + Sync`, якщо `T: Send + Sync` |
| `Weak<T>` | неволодільне посилання на `Shared<T>` (розриває цикли) |
| `Cow<T>` | копіювання при записі (clone-on-write) — запозичене `&T`, доки не викличете `.to_mut()` |
| `Pin<T>` | обгортає значення та надає спільний доступ до нього |
| `ManuallyDrop<T>` | обгортає `T` для запобігання автоматичному знищенню |
| `MaybeUninit<T>` | обгортає потенційно неініціалізовану пам'ять; безпечна ініціалізація |

### `Heap<T>` {#heap}

`Heap<T>` володіє однією алокацією. Передавання власника за значенням передає
володіння. Щоб запозичити корисне навантаження, `as_ref()` та `as_mut()`
порівнюють збережені у власника покоління й епоху із заголовком алокації.
Невідповідність викликає паніку.

**Конструювання**

```verum
Heap.new(value: T) -> Heap<T>                          // панікує при OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // бітовий шаблон 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // без паніки
```

`Heap.new_default()` та реалізація `Default` для `Heap<T>` виділяють пам'ять
під значення, повернуте `T.default()`. Запис може задавати власні початкові
значення полів через свою реалізацію `Default`.

**Розіменування (перевірене CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // неявне розіменування через протокол Deref — та сама перевірка CBGR
```

**Вилучення або передавання корисного навантаження**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` переміщує значення назовні та звільняє алокацію.
`into_raw()` залишає алокацію живою й передає відповідальність за неї
викликачеві. Щоб повернути володіння, викличте `Heap.from_raw(p)` один раз
усередині блоку `unsafe` із вказівником, повернутим `into_raw()`.
`leak()` споживає власника й повертає мутабельне посилання. Алокація
залишається живою після виходу власника з області видимості.

**Інтроспекція CBGR**

Використовуйте наведені нижче методи для інспектування власника та заголовка його алокації.

```verum
h.generation()         -> UInt32     // кешоване значення з моменту конструювання
h.epoch()              -> UInt16     // кешоване значення з моменту конструювання
h.is_valid()           -> Bool       // і gen, і epoch узгоджуються із заголовком
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // повторно читає заголовок атомарно (Acquire)
h.current_epoch()      -> UInt16     // повторно читає епоху із заголовка
h.header_epoch()       -> UInt32     // псевдонім current_epoch (форма UInt32)
h.capabilities()       -> UInt16     // біти повноважень заголовка
h.header_size()        -> Int        // розмір заголовка CBGR у байтах — наразі 32
```

`generation()` та `epoch()` читають значення, збережені у власнику.
`header_generation()` та `current_epoch()` читають відповідні значення
із заголовка алокації з порядком пам'яті acquire.

**Реалізації протоколів**

| Протокол | Обмеження | Поведінка |
|---|---|---|
| `Deref` / `DerefMut` | завжди | `*h` викликає `as_ref` / `as_mut` (перевірено CBGR) |
| `Drop` | завжди | Знищує власне корисне навантаження, потім звільняє його алокацію. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — незалежна алокація |
| `Debug` | `T: Debug` | обгортає як `Heap(<inner>)` |
| `Display` | `T: Display` | прозорий — делегує `T.fmt`, обгортка невидима |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` та `Weak<T>` {#shared-and-weak}

```verum
// `new` — єдина асоційована функція тут; решта — МЕТОДИ.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Копіювання за значенням слабкого дескриптора та явний `clone()` додають по
одному слабкому спостерігачу. Збереження дескриптора в записі надає цьому
запису власного спостерігача. Після знищення останнього сильного власника
наявні спостерігачі все ще можуть копіюватися, а їхні виклики `upgrade()`
повертають `Maybe.None`.

`Weak<T>` має **`Eq`** і **`Hash`** на основі ідентичності — два `Weak<T>`
рівні тоді й лише тоді, коли вони створені з тієї самої алокації `Shared<T>`
(збіг `pointer + generation + epoch`). Це єдина коректна рівність для
слабких дескрипторів: порівняння внутрішніх значень вимагало б
upgrade-потім-deref, але upgrade може зазнати невдачі посеред порівняння,
якщо інший потік знищить останній `Shared`, порушуючи транзитивність.
Рівність за ідентичністю дає змогу працювати `Map<Weak<T>, V>` (кеші для
розривання циклів, реєстри спостерігачів зі слабкими ключами).
`Debug` на `Weak<T>` виводить `Weak { gen: N, epoch: M, alive }` або
`… dropped }` для посмертних дампів без витоку сирих вказівників.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // клонує, якщо Borrowed
```

### `Pin<T>` {#pin}

`pin.set(value)` вимагає `T: Unpin`. Він зберігає заміну та повертає попереднє значення. Викликач бере на себе володіння цим значенням і повинен спожити його, коли `T` є лінійним. Виклик `pin.into_inner()` передає заміну викликачеві.

Корисне навантаження міститься безпосередньо в обгортці. Переміщення обгортки може змінити адресу корисного навантаження.

### Допоміжні функції для сирих вказівників {#raw-pointer-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // витік пам'яті
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
```

### Реалізації протоколів — Display прозорий, Debug обгорнутий {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Розумні вказівники в `core.base.memory` дотримуються навмисної асиметрії
між **Display** та **Debug**:

| Тип | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — невидима обгортка | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — невидима обгортка | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — невидима | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Обґрунтування**:

  * `Display` призначений для **виведення користувачеві** — `print(x)`,
    `f"…{x}…"`, тіл помилок мережевих протоколів, рядків логів. Обгорткові
    вказівники концептуально невидимі на цьому рівні:
    `print(Heap.new(42))` має виводити `42`, а не `Heap(42)`.

  * `Debug` призначений для **структурованого корисного навантаження логу** —
    `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, дампів у
    стилі gdb, серіалізаторів знімків. Тут обгортка Є інформацією:
    знання різниці між `Heap("hello")` та голим `"hello"` відрізняє
    «володіння в купі» від значення на стеку під час аналізу інцидентів.

Цей поділ віддзеркалює угоду Rust `Display for Box<T>` / `Debug for Box<T>`
і узгоджується із ширшим
[контрактом трійки Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
вище — кожен публічний тип вказівника стандартної бібліотеки тепер надає
`Display + Debug + Eq + Hash + Clone + Default + Ord` (за наявності відповідних
обмежень на внутрішній тип).

Щоб дізнатися про повні примітиви пам'яті, див. [`mem`](/uk/docs/stdlib/mem).

---

## `panic` та твердження {#panic-and-assertions}

### Паніка {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // негайно; без розкручування стека
exit(code) -> !
```

### Твердження {#assertions}

Основні твердження — завжди увімкнені, панікують при порушенні:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Розширені твердження (додані для еталонної якості тестування — див.
**[Інструментарій → Тестування](/uk/docs/tooling/testing)**):

```verum
// Порівняння Float із допуском — використовуйте це ЗАМІСТЬ assert_eq
// для будь-якого значення типу Float; пряма рівність IEEE-754 майже ніколи
// не є тим, що вам потрібно після арифметичних операцій.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Перевірка включного діапазону: провалюється, якщо v < lo або v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Перевірка сортування за зростанням для &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Перевірка належності. Лінійний пошук O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Очікує, що замикання викличе паніку. Проходить тоді й лише тоді, коли так і стається;
// провалює твердження, якщо замикання повертається нормально. Реалізовано через catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Варіанти лише для налагодження — видаляються в релізних збірках:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Маркери {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("phase 2") -> !
todo("write me") -> !
```

### Перехоплення панік {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Використовуйте `catch_unwind_async`, коли зворотний виклик очікує (`await`) завершення роботи. Нормальне повернення дає
`Result.Ok(value)`. Паніка, що розкручується крізь цей зворотний виклик, дає те саме
повідомлення й розташування у вихідному коді, що й синхронна операція.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Допоміжні функції часу компіляції {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Коли розкручування стека увімкнено, `catch_unwind` повертає `Result.Err(PanicInfo)`,
якщо зворотний виклик панікує. Для паніки, спричиненої `panic_at`, `info.location()`
повертає зафіксовані файл, рядок і стовпець у `Maybe.Some`. Для `panic(message)`
вона повертає `Maybe.None`. `resume_unwind` зберігає первинне повідомлення та розташування.

Небезпечна (`unsafe`) функція [`core.sys.init.set_panic_handler`](./sys.md#initialization)
встановлює зворотний виклик, який виконується один раз на початку паніки. Він
отримує повідомлення, файл, рядок і стовпець через `&SysInitPanicInfo`. Компілятор
повинен мати змогу довести, що як виклик, так і очищення будь-яких захоплених
значень завершуються без призупинення. Стандартний обробник записує деталі
паніки в стандартний потік помилок.

### `dbg` — виведення та передача далі {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — середовище процесу {#env-process-environment}

### Аргументи командного рядка {#cli-arguments}

`args()` повертає ім'я програми, за яким ідуть її аргументи, у вигляді `List<Text>`.
В інтерпретаторі індекс нуль — це шлях до вхідного файлу. У нативному виконуваному
файлі це ім'я програми, надане операційною системою. Порожні аргументи та
літеральні значення `--`, передані програмі, займають по одній позиції.

`args_count()` повертає кількість записів. `arg(i)` читає один запис як
`Maybe<Text>` і повертає `Maybe.None` для індексу поза межами списку.
`args_os()` ітерує по тих самих записах як по тексту. На межі ОС
некоректний UTF-8 декодується стандартним символом заміни.

### Змінні середовища {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // ітератор по (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` має вигляд `NotPresent | NotUnicode(List<Byte>)`.

`vars()` робить знімок середовища процесу. Кожна пара містить
ім'я та його значення, включно з порожнім значенням або будь-якими символами `=`
усередині значення. Зміни, внесені після виклику, видимі для нового ітератора.

### Стандартні шляхи {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME або USERPROFILE
user() -> Maybe<Text>           // USER або USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL або COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP або /tmp
```

### Інформація про платформу {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" або "windows"
```

### Вихід {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Утиліти для шляхів {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // розбиває рядок формату PATH
```

---

## `Data` — динамічно типізоване значення {#data-dynamic-typed-value}

Коли ви справді не знаєте схему даних (напр., читаєте довільну JSON-конфігурацію),
`Data` є JSON-подібним динамічним значенням:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Конструювання та розбір {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Предикати типів та засоби доступу {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Доступ до об'єктів та масивів {#object-and-array-access}

Об'єкт використовує ключ `Text`, а масив — індекс `Int`. Квадратні дужки
вибирають збережене значення `Data`, тож вирази на кшталт `root["items"][0]`
можуть переходити до вкладених значень. Відсутній ключ, індекс поза межами
або невідповідний тип контейнера спричиняють паніку.

На macOS нативний код може аварійно завершуватися під час конструювання об'єкта
`Data`, що містить масив і друге поле, ще до першого пошуку. Інтерпретатор
може конструювати й індексувати той самий об'єкт.

| Операція | Результат |
|---|---|
| `value.get(key)`, `value.at(index)` | Спільне посилання в `Maybe.Some`, коли комірка існує. |
| `value.get_mut(key)`, `value.at_mut(index)` | Мутабельне посилання в `Maybe.Some`. Запис через нього оновлює контейнер. |
| `value.keys()`, `value.values()` | Опційний список ключів або значень об'єкта. |

Опційні операції пошуку повертають `Maybe.None` для відсутнього ключа,
від'ємного індексу чи індексу поза межами, або іншого виду контейнера.
Комірка, що містить `Data.Null`, усе одно повертає `Maybe.Some`.

### Злиття та текстовий вивід {#merging-and-text-output}

`value.merge(&other)` та `value.deep_merge(&other)` поєднують значення.
`value.to_json()` формує JSON, а `value.to_json_pretty()` додає відступи.
Ключі об'єктів і текстові значення беруться в лапки та екрануються.
`value.to_string()` повертає первинні символи текстового значення, а для
інших варіантів використовує компактну JSON-форму.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Для типізованих схем віддавайте перевагу спеціалізованим типам-записам із
`@derive(Serialize, Deserialize)` — див. [`serde.vr`](#serialisation-serialize-deserialize) нижче.

---

## Серіалізація — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Формат забезпечується реалізацією дуальних протоколів `Serializer` /
`Deserializer` (по одній на формат: JSON, TOML, YAML, …). Більшість
користувацьких типів просто додають `@derive(Serialize, Deserialize)` і
дозволяють зовнішньому `cog` (напр., `toml`, еквівалент `serde_json`)
керувати форматом.

Допоміжні будівельники:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Драйвер формату запозичує свій активний серіалізатор, коли починає запис. |
| `RecordSerializer.serialize_field(name, &value)` | Записує ім'я поля, а потім просить значення серіалізувати себе в той самий формат. |
| `RecordSerializer.end()` | Споживає записувач і повертає вихід методу `serialize_none()` формату. |

Помилка імені зупиняє запис поля до того, як формат отримає його значення.
Помилка значення повертається викликачеві після того, як ім'я вже записано.
Формат, який зберігає лише скалярні лічильники, може завершити той самий
записувач за допомогою `end()` після успішного запису поля або після обробки
помилки поля. Якщо формат утримує посилання на значення поля, це значення
повинно жити стільки, скільки формат його використовує.

`SerdeError` є спільною помилкою: конструктори включають
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — траси стека та ланцюжки {#error-backtraces-and-chains}

`StackFrame` надає ім'я функції, ім'я файлу, рядок і стовпець. Читайте
кадри `Backtrace` через `frames()` у порядку від найвнутрішнішого до найзовнішнішого.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Метод | Результат |
|---|---|
| `Backtrace.capture()` | Захоплює поточний стек викликів VBC в інтерпретаторі. Нативний код повертає порожню трасу. |
| `Backtrace.from_frames(frames)` | Зберігає надані кадри у тому самому порядку. |
| `bt.frames()` | Запозичує список кадрів. |
| `bt.is_empty()`, `bt.len()` | Повідомляють, чи список порожній, і скільки кадрів він містить. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Форматування ланцюжків {#chain-rendering}

`format_error_chain(&error)` повертає перший опис, за яким іде по одному
рядку, що починається з `caused by: `, для кожного джерела. `ErrorChain.new(&error)`
видає ті самі описи по порядку. Кожен виклик `next()` переходить до
наступної причини. Щойно ітератор повертає `Maybe.None`, подальші виклики
повертають `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — протокол структурованого логування {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* непрозорий тип */ };
```

### Конструктори рівнів (вільні функції) {#level-constructors-free-functions}

Для місць імпорту `mount`, де стилю вільних функцій віддається перевага над
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

Сам `LogLevel` реалізує `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (типово `Info`); `severity()` →
`0..4` та `name()` → `"TRACE".."ERROR"` є основними робочими засобами доступу.

### Конструювання `LogRecord` {#logrecord-construction}

*Ланцюжкові методи будівельника (кожен повертає новий запис):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | канонічний 3-аргументний |
| `LogRecord.simple(level, message)` | скорочення, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — імперативний будівельник {#logrecordbuilder-imperative-builder}

Для місць, де запис збирається крізь різні гілки потоку керування
(напр., умовне прикріплення полів перед фіналізацією):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon::disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Типові значення: `Info` / порожнє повідомлення / без полів / без розташування у вихідному коді.

### Логування з постачальником {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` та `error` передають свій рівень і повідомлення
логеру в поточній області видимості. Оголошуйте `using [Logger]` на функціях,
які використовують ці операції, та надавайте бекенд через `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` відкидає повідомлення. Щоб надати бекенд застосунку, реалізуйте
`Logger.log` та `Logger.is_enabled` для його типу. Вкладений `provide Logger`
вибирає внутрішній бекенд для цього блока та відновлює зовнішній бекенд, коли
блок завершується. [Постачальники контекстів](./context.md)

---

## `coinductive` — аналіз продуктивності та бісимуляції {#coinductive-productivity-bisimulation-analysis}

Використовуйте `corec_call`, щоб зафіксувати рекурсивний виклик і глибину його варти. `check_productivity` повідомляє імена незахищених викликів. Для спостережуваної поведінки побудуйте трасу з позначених спостережень за допомогою `trace`.

`bisimilar_up_to(left, right, depth)` порівнює мітки та корисні навантаження по порядку. `Distinct.divergence_at` — це нуль-базований індекс першого відмінного спостереження, включно зі спостереженням, присутнім лише з одного боку. `Bisimilar.observed_depth` підраховує, скільки спостережень збіглися в межах запитаного обмеження. Обмеження нуль не перевіряє жодну з трас.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Примітивні методи (`primitives.vr`) {#primitive-methods-primitives-vr}

Власні методи вбудованих числових / символьних типів. Вибрані
основні моменти — повний перелік дивіться у вихідному коді.

Для знакових і беззнакових цілочисельних отримувачів `x.min(y)` та `x.max(y)`
вибирають менший або більший операнд за цілочисельним порядком отримувача. За
`lo <= hi` виклик `x.clamp(lo, hi)` повертає `lo` нижче інтервалу, `hi` вище
нього та `x` всередині. Усі три методи зберігають повну розрядність цілого,
зокрема для `Int128` та `UInt128`.

Числовий метод `value.format_width(width, fill)` формує типовий десятковий текст і
доповнює його ліворуч. Знак зараховується до ширини. Наприклад, ширина
чотири із символом заповнення `.` перетворює `-7` на `..-7`. Ширина, менша
або рівна довжині числа, зберігає кожну цифру.

Числові методи `to_ne_bytes` та `from_ne_bytes` використовують порядок байтів
цільової платформи компіляції. Кожне значення займає всю свою ширину зберігання.
Наприклад, `Int` дає восьмиелементний `List<Byte>`, а `UInt128` дає
16-елементний `List<Byte>`. Ці списки є незалежно належними та мутабельними.
`Int32`, `UInt32` і типи з рухомою комою використовують фіксовані байтові масиви.
`ISize` та `USize` використовують `List<Byte>`, довжина якого дорівнює ширині
вказівника цільової платформи в байтах. Список, переданий у `from_ne_bytes`,
повинен містити рівно стільки байтів, скільки вимагає тип отримувача.

### `Int` (64-бітний знаковий) {#int-64-bit-signed}

```
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two
arithmetic:   abs, signum, pow(n), min, max, clamp
checked:      checked_add, checked_sub, checked_mul, checked_div, ...
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, ...
saturating:   saturating_add, saturating_sub, saturating_mul
overflowing:  overflowing_add (-> (T, Bool)), ...
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes
conversion:   to_float, to_binary, to_hex, to_octal, to_text, parse_int
euclidean:    div_euclid, rem_euclid
range:        in_range, ilog2, ilog10, abs_diff
```

Використовуйте `n.unsigned_abs()`, коли модуль повинен уміщатися для кожного `Int`.
Його результат типу `UInt64` точно подає модуль `Int.MIN` як
`9223372036854775808_u64`.

### `Float` (64-бітний) {#float-64-bit}

```
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.NAN
              Float.INFINITY  Float.NEG_INFINITY
classify:     is_nan, is_infinite, is_finite, is_normal,
              is_sign_positive, is_sign_negative
arithmetic:   abs, signum, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(n), exp, log, log10, log2
trig:         sin, cos, tan, asin, acos, atan, atan2
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, copysign, fma, hypot
conversion:   to_int, to_bits, from_bits, to_string, parse_float
```

`Float32` використовує точність IEEE 754 binary32. Приведення з `Float`, літерал `f32`
і літерал, присвоєний прив'язці `Float32`, усі округлюються до цієї
точності. Наприклад, `16777217.0 as Float32` розширюється назад до
`16777216.0`. `Float32.to_bits()` повертає `UInt32`. Кодування
`1.0f32` — це `0x3f800000`, а `1e-40` є субнормальним у binary32.

### `Bool` {#bool}

```
.count()                // кількість `true` у зрізі (ідіома розширення)
.to_int()               // 0 або 1
.to_text()              // "true" / "false"
parse_bool(text)
```

### `Char` {#char}

```
classify: is_alphabetic, is_numeric, is_whitespace, is_control,
          is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
encoding: encode_utf8, escape_debug
constants:Char.MIN  Char.MAX  Char.UNICODE_LIMIT
```

### `Byte` {#byte}

```
is_ascii, is_ascii_digit, is_ascii_alphabetic, is_ascii_whitespace
to_int, to_char, to_text
Byte.from_int(n)
```

---

## Ідентифікатори та версіонування {#ids-and-versioning}

### `uuid` — RFC 4122 / 9562 {#uuid-rfc-4122-9562}

```verum
let v4 = Uuid.new_v4();                // 122 випадкові біти
let v7 = Uuid.new_v7();                // 48 бітів unix-ms + 74 випадкові біти
let text: Text = v7.to_text();
let back = Uuid.parse(&text)?;
```

v7 упорядкований за часом — лексикографічне сортування збігається з
хронологічним, що ідеально для первинних ключів БД (без фрагментації B-дерева).
48-бітний префікс мітки часу походить із
`core.time.system_time.SystemTime.now().timestamp_millis()`
(настінний годинник, `clock_gettime(CLOCK_REALTIME)` у Unix); решта
74 випадкові біти надходять із системного CSPRNG через
`core.sys.common.random_bytes`.

### `snowflake` — 64-бітні ідентифікатори Twitter {#snowflake-twitter-64-bit-ids}

```verum
let mut gen = Snowflake.new(DEFAULT_EPOCH_MS, worker_id)?;
let id: UInt64 = gen.next_id()?;

// Декомпозиція.
let parts = snowflake.parse(id, DEFAULT_EPOCH_MS);
// { timestamp_ms, worker_id, sequence }
```

Бітова розмітка: `[ 0 | 41-бітний unix-ms | 10-бітний worker | 12-бітний seq ]`.
Монотонно зростає в межах одного воркера; генератор видає
дві окремі помилки відкату годинника, тож немонотонний настінний годинник
ніколи не породить немонотонні ідентифікатори мовчки:

- `ClockRegressed(delta_ms)` — настінний годинник пішов назад відносно
  останнього виданого цим генератором ідентифікатора.
- `ClockBeforeEpoch(delta_ms)` — настінний годинник **раніший**, ніж
  налаштована епоха (напр., вбудовані системи з ненастроєним RTC, що
  читає 1970 рік проти епохи Twitter 2010 року, або тести з майбутньою
  епохою). До виправлення відповідне віднімання непомітно переповнювало
  `UInt64` донизу, і отримане зсунуте за бітами значення породжувало
  пошкоджені несортовані ідентифікатори без жодної помилки.

Джерелом настінного годинника є `core.time.system_time.SystemTime.now()
.timestamp_millis()` — `clock_gettime(CLOCK_REALTIME)` на
Linux/macOS, `GetSystemTimePreciseAsFileTime` на Windows.

Насичується на 4 млн ідентифікаторів/с на воркер (12-бітна послідовність
обертається щомілісекунди).

Обирайте UUID v4/v7 для міжсистемної сумісності, а Snowflake — для компактних
первинних ключів БД із явним шардуванням воркерів.

### `nanoid` — короткі URL-безпечні ідентифікатори {#nanoid-url-safe-short-ids}

```verum
let id = nanoid.generate();                                 // 21 символ ≈ 126 бітів
let short = nanoid.generate_len(10);
let hex = nanoid.generate_with_alphabet(b"0123456789abcdef", 16);
```

Повністю побайтово сумісний із бібліотеками `nanoid` для JS/Go/Rust/Python.
Відхилювальна вибірка за найменшою маскою степеня двійки, що покриває
алфавіт, усуває зміщення за модулем. Імовірність колізії «дня народження»
≈ 1 на 2.4 × 10¹⁸ ідентифікаторів за типової довжини.

### `semver` — семантичне версіонування 2.0.0 {#semver-semantic-versioning-2-0-0}

```verum
let v = semver.parse(&Text.from("1.0.0-beta.1+build.5"))?;
// v.major = 1, v.pre_release = ["beta", "1"], v.build_meta = ["build", "5"]

let a = semver.parse(&Text.from("1.0.0-alpha"))?;
let b = semver.parse(&Text.from("1.0.0"))?;
assert(semver.cmp(&a, &b) < 0);      // реліз > пререліз (§11.3)
```

Суворий розбирач §9 — початкові нулі в числових ідентифікаторах
відхиляються. Повний порядок §11: major/minor/patch →
пререліз-проти-релізу → числові < буквено-цифрові → менше
ідентифікаторів < більше за рівного спільного префікса. Метадані
збірки ігноруються під час визначення пріоритету (§10).

### `glob` — зіставлення шаблонів у стилі оболонки {#glob-shell-style-pattern-matching}

```verum
glob.matches("src/**/*.rs", "src/foo/bar.rs")    // true
glob.matches("*.rs", "src/lib.rs")               // false — * не перетинає /

let pat = glob.compile("target/**")?;
pat.matches_path("target/debug/verum")           // true
```

| Форма | Зіставляється з |
| ---- | ------- |
| `*` | послідовністю символів, що не є роздільниками |
| `**` | будь-якою кількістю сегментів шляху |
| `?` | одним символом, що не є роздільником |
| `[abc]` / `[a-z]` / `[!abc]` | класом / діапазоном / запереченням |
| `\c` | літералом `c` |

`**` дотримується семантики `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` —
конвенції Bazel / Cargo / Jest / `.gitignore`.

---

## Див. також {#see-also}

- **[collections](/uk/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/uk/docs/stdlib/text)** — `Text` (рядок UTF-8), `Char`, форматер, регулярні вирази, теговані літерали.
- **[mem](/uk/docs/stdlib/mem)** — алокатор CBGR та реалізація під `Heap` / `Shared`.
- **[sync](/uk/docs/stdlib/sync)** — потокобезпечні еквіваленти `Cell`, атомарні типи, `Mutex`, `RwLock`.
- **[Мова → шаблони](/uk/docs/language/patterns)** — синтаксис шаблонів, що використовується з `Maybe` / `Result`.
- **[Мова → обробка помилок](/uk/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.