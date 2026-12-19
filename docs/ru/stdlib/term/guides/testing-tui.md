---
sidebar_position: 5
title: Тестирование TUI-приложений
description: "Модульные тесты для `update`, тесты снимков для `view` и интеграционные тесты с виртуальным терминалом."
locale: "ru"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/ru/docs/stdlib/term/guides/testing-tui"
---

# Тестирование TUI-приложений {#testing-tui-applications}

Поскольку архитектура Elm материализует все эффекты в виде значений `Command`, а
`view` является чистой функцией, TUI-приложения на Verum исключительно удобны для
тестирования. Весь стек покрывается тремя уровнями тестов:

## 1. Модульное тестирование `update` {#1-unit-test-update}

Две модели ниже принадлежат ВАМ, а не библиотеке — модель TUI может быть
любой записью, для которой реализован ваш метод `update`. `CounterModel`
вводится на странице о модели; `DataModel` — вторая модель, используемая в этом
файле, и она приведена здесь полностью, чтобы блок кода был самодостаточным:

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
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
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

:::caution{title="Не поставляется"}
Ничего из этого раздела не существует. `VirtualTerminal`, `ManualRuntime`,
`type_keys`, `expect_row`, `run_one_frame` и `block_on_with_fake_clock`
отсутствуют в `core/`. Поиск по исходному коду для этой предполагаемой тестовой
поверхности даёт:

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

Приведённая ниже форма показывает, как могла бы выглядеть такая тестовая оснастка;
на сегодняшний день всё сводится к уровням 1 и 2, и они покрывают больше, чем кажется
на первый взгляд, поскольку `update` — чистая функция, а `view` рендерит в
принадлежащий вам `Buffer`.
:::

Для тестов, которым нужны реальные полные циклы «событие → Msg → рендеринг»,
используйте фиктивный (mock) терминал:

```verum
// ТОЛЬКО НАБРОСОК ФОРМЫ — ни одного из этих имён не существует; см. предупреждение выше.
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

Такой `VirtualTerminal` ВЛАДЕЛ БЫ размещённым в памяти `EscapeWriter`, фиктивным
`EventStream` и `Buffer`, чтобы подача событий и запуск тиков детерминированно
воспроизводили реальный цикл терминала. На сегодняшний день модуля
`core.term.testing` не существует — весь `core/term` состоит из `app`,
`event`, `layout`, `raw`, `render`, `style` и `widget`.

### Детерминированная асинхронность {#deterministic-async}

Для тестов `Command.Async` замените исполнитель среды выполнения на ручной:

```verum
// ТОЛЬКО НАБРОСОК ФОРМЫ — `ManualRuntime` и `block_on_with_fake_clock` также
// не существуют.
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

Такой `ManualRuntime` НИКОГДА не планировал бы реальные таймеры, а `sleep(d)`
ВОЗВРАЩАЛ бы управление мгновенно, продвигая симулированные часы на `d`. Время
глагола здесь важно: на сегодняшний день в `core/` ничего подобного нет.

## Что тестировать, а что пропускать {#what-to-test-what-to-skip}

Тестируйте:

* Каждый переход `Msg` → состояние в `update` (штатный сценарий и граничные случаи).
* `view` для каждой значимой формы модели (пустая, загрузка, ошибка, заполненная).
* Маршрутизацию команд: убедитесь, что `Command.task` возвращается из нужных
  `Msg` и с правильными входными данными.
* Диспетчеры клавиш: отображение комбинаций клавиш в `Msg`.

Не тестируйте:

* Сам цикл событий среды выполнения (доверяйте фреймворку).
* Точный побайтовый вывод escape-последовательностей (алгоритм diff может измениться).
* Поведение, зависящее от времени, с реальными часами. Под рукой нет фиктивных
  часов — `ManualRuntime` является лишь формой, описанной выше, а не типом,
  на который можно сослаться, — поэтому проверяйте `Command`, который
  ВОЗВРАЩАЕТ ваш `update` (`Command.Async`, `Command.Tick`), а ожидание оставьте
  среде выполнения. Эта проверка чистая, и именно она отлавливает неверный
  переход; тест, который действительно вызывает sleep, ничего дополнительного не поймает.

## Снимки в CI {#ci-snapshots}

Храните снимки буфера в git. Когда рендеринг изменяется намеренно,
перегенерируйте сохранённый буфер вручную — флага автоматического обновления
снимков сейчас нет, — и diff в PR сделает изменение удобным для построчного ревью.
