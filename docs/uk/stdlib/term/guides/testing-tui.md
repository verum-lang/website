---
sidebar_position: 5
title: Тестування TUI-застосунків
description: Модульні тести для `update`, знімкові тести для `view` та інтеграційні тести з віртуальним терміналом.
locale: "uk"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/uk/docs/stdlib/term/guides/testing-tui"
---

# Тестування TUI-застосунків {#testing-tui-applications}

Оскільки архітектура Elm уречевлює всі ефекти як значення `Command`, а
`view` є чистою функцією, TUI-застосунки на Verum надзвичайно зручні для
тестування. Увесь стек охоплюють три рівні тестів:

## 1. Модульне тестування `update` {#1-unit-test-update}

Дві моделі нижче — ВАШІ, а не бібліотечні: TUI-моделлю є будь-який
запис, для якого ви реалізували `update`. `CounterModel` представлено на
сторінці про модель; `DataModel` — це друга модель, яку використовує цей
файл, і її наведено тут повністю, щоб блок був самодостатнім:

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // добре — ми запитали асинхронне завдання
        _ => panic("expected Async"),
    }
}
```

Оскільки `update` є чистою функцією, ви можете проводити цілі сценарії
користувача за допомогою списку значень `Msg` і перевіряти кінцевий стан
моделі — без жодного мокування.

## 2. Знімкове тестування `view` {#2-snapshot-test-view}

Виконайте рендеринг у буфер фіксованого розміру та порівняйте його рядкову
проєкцію:

`Frame` не має публічного конструктора — тест не може створити його
екземпляр — тому знімковий тест спускається на один рівень нижче, до
`Buffer`, у який відмальовується віджет. Точкою стику є `Widget.render(area, buf)`:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
}
```

`Buffer` також містить методи `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` та `reset`.

:::caution{title="Допоміжної функції для знімків немає"}
`snapshot_assert` та `core.test.snapshot` не існують — каталогу
`core/test/` немає. Порівнюйте з літералами, як показано вище, або
записуйте файл самостійно; у бібліотеці немає готового механізму
запису й подальшого порівняння.
:::

## 3. Інтеграційні тести з віртуальним терміналом {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Ще не реалізовано"}
Усе описане в цьому розділі наразі не існує. `VirtualTerminal`,
`ManualRuntime`, `type_keys`, `expect_row`, `run_one_frame` та
`block_on_with_fake_clock` відсутні в `core/`. Пошук у початковому коді
для цієї запропонованої тестової поверхні дає нуль результатів:

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

Наведена нижче форма показує, як виглядав би такий тестовий каркас;
сьогодні всю картину складають рівні 1 і 2, і вони охоплюють значно
більше, ніж здається на перший погляд, оскільки `update` є чистою
функцією, а `view` рендерить у `Buffer`, яким ви володієте.
:::

Для тестів, яким потрібні реальні повні цикли подія → Msg → рендеринг,
керуйте імітованим терміналом:

```verum
// ЛИШЕ СХЕМА — жодне з цих імен не існує; див. застереження вище.
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

Такий `VirtualTerminal` володів БИ розташованим у пам'яті `EscapeWriter`,
фіктивним `EventStream` та `Buffer`, щоб подача подій і виконання тиків
детерміновано відтворювали реальний цикл термінала. Сьогодні модуля
`core.term.testing` не існує — увесь `core/term` складається з `app`,
`event`, `layout`, `raw`, `render`, `style` та `widget`.

### Детермінована асинхронність {#deterministic-async}

Для тестування `Command.Async` замініть виконавець середовища виконання
ручним:

```verum
// ЛИШЕ СХЕМА — `ManualRuntime` і `block_on_with_fake_clock` також не
// існують.
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

Такий `ManualRuntime` ніколи БИ не планував реальних таймерів, а
`sleep(d)` повертав БИ керування миттєво зі зсувом симульованого
годинника на `d`. Умовний спосіб тут принциповий: сьогодні в `core/`
нічого подібного немає.

## Що тестувати, а що пропускати {#what-to-test-what-to-skip}

Тестуйте:

* Кожен перехід `Msg` → стан в `update` (штатний шлях + граничні випадки).
* `view` для кожної значущої форми моделі (порожня, завантаження, помилка, заповнена).
* Маршрутизацію команд: переконайтеся, що `Command.task` повертається з
  правильних повідомлень `Msg` і з правильними вхідними даними.
* Диспетчери клавіш: зіставлення комбінацій клавіш із `Msg`.

Не тестуйте:

* Сам цикл подій середовища виконання (покладайтеся на фреймворк).
* Точний побайтовий вивід керівних послідовностей (алгоритм порівняння
  кадрів може змінюватися).
* Поведінку, що залежить від часу, з реальними годинниками. Фіктивного
  годинника немає — `ManualRuntime` є лише схемою, окресленою вище, а
  не типом, на який можна послатися — тож перевіряйте `Command`, яку
  ПОВЕРТАЄ ваш `update` (`Command.Async`, `Command.Tick`), а саме очікування
  залиште середовищу виконання. Така перевірка є чистою, і саме вона
  виявляє помилковий перехід; тест, який справді спить, не виявить
  нічого додаткового.

## Знімки в CI {#ci-snapshots}

Зберігайте знімки буфера в Git. Коли рендеринг змінюється навмисно,
оновлюйте збережений буфер вручну — прапорця автоматичного оновлення
знімків сьогодні немає — і diff у PR зробить зміну зручною для
порядкового рецензування.
