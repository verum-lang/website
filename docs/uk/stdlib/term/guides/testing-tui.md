---
sidebar_position: 5
title: Тестування TUI-застосунків
description: Модульні тести для update, знімкові тести для view та інтеграційні тести з віртуальним терміналом.
locale: "uk"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/uk/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Посібник із тестування моделей core.term та знімків стану Buffer; core-tests/term/app/command має статус stable, а core-tests/term/app/accessibility має статус complete, тоді як набори рендерингу Layer 3 та повного циклу застосунків залишаються зі статусом unverified в INVENTORY.md."
---

# Тестування TUI-застосунків {#testing-tui-applications}

Оскільки архітектура Elm уречевлює дії середовища виконання з побічними ефектами як значення `Command`, а
`view` є чистою функцією, TUI-застосунки на Verum надзвичайно зручні для
тестування. Увесь стек охоплюють три рівні тестів:

## Швидкий старт {#quick-start}

Виконайте детермінований перехід моделі безпосередньо в `main()` без запуску термінального бекенда:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Модульне тестування `update` {#1-unit-test-update}

Дві моделі нижче — ВАШІ, а не бібліотечні: TUI-моделлю є будь-який
запис, для якого ви реалізували `update`. Обидві моделі — і `CounterModel`,
і `DataModel` — наведено тут повністю, щоб кожен тестовий блок на цій
сторінці був самодостатнім:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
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
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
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

:::caution{title="Каркас віртуального термінала відсутній"}
`core.term` надає сім підмодулів (`raw`, `event`, `style`, `render`, `layout`,
`widget` та `app`). Він не містить модуля `core.term.testing`, каркаса
віртуального термінала чи асинхронного виконавця з фіктивним годинником.
:::

Щоб тестувати багатокрокові цикли подія → `Msg` → рендеринг у пам’яті, створюйте
значення `Event` напряму через `KeyEvent.press` (або декодуйте сирі послідовності
байтів через `InputParser` із `core.term.event`), передавайте їх до
`handle_event` та `update` і відмальовуйте отриману модель у `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Детермінована асинхронність {#deterministic-async}

Оскільки `core.term.app` не надає ручного виконавця або виконавця з фіктивним
годинником, тестуйте асинхронну та часову поведінку, перевіряючи значення
`Command`, які повертає `update` (`Command.Async`, `Command.Tick`,
`Command.Batch`, `Command.Sequence`), і тестуючи базовий `AppFuture<Msg>` або
допоміжні функції безпосередньо.

## Що тестувати, а що пропускати {#what-to-test-what-to-skip}

Тестуйте:

* Кожен перехід `Msg` → стан в `update` (штатний шлях + граничні випадки).
* `view` для кожної значущої форми моделі (порожня, завантаження, помилка, заповнена).
* Маршрутизацію команд: переконайтеся, що `task(...)` (`Command.Async`) та інші
  конструктори команд із `core.term.app.command` повертаються з правильних `Msg`.
* Диспетчери клавіш: зіставлення вхідних `Event` / `KeyEvent` із `Msg` через
  `handle_event`.

Не тестуйте:

* Сам цикл подій середовища виконання (покладайтеся на фреймворк).
* Точний побайтовий вивід керівних послідовностей (алгоритм порівняння
  кадрів може змінюватися).
* Поведінку, що залежить від часу, з реальними годинниками. Перевіряйте
  `Command`, яку повертає ваш `update` (`Command.Async`, `Command.Tick`), а
  очікування залиште середовищу виконання. Така перевірка є чистою й виявляє
  помилковий перехід без затримок сну.

## Знімки в CI {#ci-snapshots}

Зберігайте знімки буфера в Git. Коли рендеринг змінюється навмисно,
оновлюйте збережений буфер вручну — прапорця автоматичного оновлення
знімків сьогодні немає — і diff у PR зробить зміну зручною для
порядкового рецензування.
