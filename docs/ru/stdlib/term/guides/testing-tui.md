---
sidebar_position: 5
title: Тестирование TUI-приложений
description: "Модульные тесты для update, тесты снимков для view и интеграционные тесты с виртуальным терминалом."
locale: "ru"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/ru/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Руководство по тестированию моделей core.term и снимков Buffer; core-tests/term/app/command стабилен и core-tests/term/app/accessibility имеет полный охват, тогда как наборы тестов рендеринга Layer 3 и полного цикла приложения остаются непроверенными в INVENTORY.md."
---

# Тестирование TUI-приложений {#testing-tui-applications}

Поскольку архитектура Elm материализует побочные действия среды выполнения в виде значений `Command`, а
`view` является чистой функцией, TUI-приложения на Verum исключительно удобны для
тестирования. Весь стек покрывается тремя уровнями тестов:

## Быстрый старт {#quick-start}

Выполните детерминированный переход модели напрямую в `main()` без запуска бэкенда терминала:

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

## 1. Модульное тестирование `update` {#1-unit-test-update}

Две модели ниже принадлежат ВАМ, а не библиотеке — модель TUI может быть
любой записью, для которой реализован ваш метод `update`. Обе модели —
`CounterModel` и `DataModel` — приведены здесь полностью, чтобы каждый
блок тестов на этой странице был самодостаточным:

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
        Command.Async(_) => {}       // хорошо — мы запросили задачу
        _ => panic("expected Async"),
    }
}
```

Поскольку `update` является чистой функцией, вы можете прогонять целые пользовательские
сценарии через список сообщений `Msg` и проверять итоговое состояние модели —
без использования моков.

## 2. Тестирование снимков (snapshot) для `view` {#2-snapshot-test-view}

Выполните рендеринг в буфер фиксированного размера и сравните его строковую проекцию:

У `Frame` нет публичного конструктора — тест не может создать его напрямую, —
поэтому тест снимков спускается на уровень ниже, к `Buffer`, в который виджет
выполняет рендеринг. Точкой стыковки служит `Widget.render(area, buf)`:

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

`Buffer` также предоставляет методы `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` и `reset`.

:::caution{title="Помощника для снимков нет"}
`snapshot_assert` и `core.test.snapshot` не существуют — каталога `core/test/`
нет. Сравнивайте со строковыми литералами, как показано выше, или записывайте файл
самостоятельно; в библиотеке нет встроенного механизма записи и последующего сравнения diff.
:::

## 3. Интеграционные тесты с виртуальным терминалом {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Оснастка виртуального терминала отсутствует"}
`core.term` предоставляет семь подмодулей (`raw`, `event`, `style`, `render`,
`layout`, `widget` и `app`). Он не поставляет модуль `core.term.testing`,
оснастку виртуального терминала или асинхронный исполнитель с фиктивными часами.
:::

Чтобы протестировать многошаговые циклы «событие → `Msg` → рендеринг» в памяти,
создавайте значения `Event` напрямую с помощью `KeyEvent.press` (или декодируйте
сырые последовательности байтов через `InputParser` из `core.term.event`),
передавайте их в `handle_event` и `update`, а полученную модель рендерите в
`Buffer`:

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

### Детерминированная асинхронность {#deterministic-async}

Поскольку `core.term.app` не предоставляет ручного исполнителя или исполнителя с
фиктивными часами, тестируйте асинхронное и привязанное ко времени поведение,
проверяя значения `Command`, возвращаемые из `update` (`Command.Async`,
`Command.Tick`, `Command.Batch`, `Command.Sequence`), и тестируя лежащий в их
основе `AppFuture<Msg>` или вспомогательные функции напрямую.

## Что тестировать, а что пропускать {#what-to-test-what-to-skip}

Тестируйте:

* Каждый переход `Msg` → состояние в `update` (штатный сценарий и граничные случаи).
* `view` для каждой значимой формы модели (пустая, загрузка, ошибка, заполненная).
* Маршрутизацию команд: убедитесь, что `task(...)` (`Command.Async`) и другие
  конструкторы команд из `core.term.app.command` возвращаются из нужных `Msg`.
* Диспетчеры клавиш: отображение входных `Event` / `KeyEvent` в `Msg` через
  `handle_event`.

Не тестируйте:

* Сам цикл событий среды выполнения (доверяйте фреймворку).
* Точный побайтовый вывод escape-последовательностей (алгоритм diff может измениться).
* Поведение, зависящее от времени, с реальными часами. Проверяйте `Command`,
  возвращаемый вашим `update` (`Command.Async`, `Command.Tick`), а ожидание
  оставьте среде выполнения. Эта проверка чистая, и она отлавливает неверный
  переход без вызова sleep.

## Снимки в CI {#ci-snapshots}

Храните снимки буфера в git. Когда рендеринг изменяется намеренно,
перегенерируйте сохранённый буфер вручную — флага автоматического обновления
снимков сейчас нет, — и diff в PR сделает изменение удобным для построчного ревью.
