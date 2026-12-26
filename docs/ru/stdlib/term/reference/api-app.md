---
sidebar_position: 2
title: "Справочник API — фреймворк приложений"
description: "Протокол Model, команды Command, подписки Subscription, функции run и run_async, интерактивные запросы ввода и маркеры доступности OSC 133."
status: unverified
status_detail: "Model, Command, Subscription, run, run_async, интерактивные запросы ввода и вспомогательные функции доступности OSC 133 реализованы в core.term.app; набор core-tests/term/app/prompt в настоящее время имеет статус unverified в реестре соответствия."
locale: "ru"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "78e4803247645bc4"
slug: "/ru/docs/stdlib/term/reference/api-app"
---

# Справочник API — фреймворк приложений {#api-reference-application-framework}

Все типы и функции Уровня 6 находятся в `core.term.app` (реализованы в подмодулях `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Протокол `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { Command.Noop }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `AppMessage<Msg>` {#appmessage}

Внутренний конверт сообщений, доставляемый циклу среды выполнения
(пользовательские реализации `Model` видят только `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Свободные функции-конструкторы (реэкспортируются в core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Комбинаторы
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // разветвление; поглощает Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // последовательно; разворачивает Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Свободные функции-конструкторы, реэкспортируемые в `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Псевдонимы конструкторов подписок в `core.term.app`"}
В `core.term.app.subscription` определены `none`, `from_stream` и `batch`. Зонтичный модуль `core.term.app` реэкспортирует их как **`sub_none`**, **`sub_from_stream`** и **`sub_batch`**, чтобы они не конфликтовали с `core.term.app.command.{none, batch}`.
:::

## Точки входа {#entry-points}

```verum
/// Синхронный запуск — управляет асинхронной средой выполнения внутри.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Асинхронный запуск — интегрируется с футурами вызывающего кода через select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Интерактивные запросы ввода {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Интерактивный запрос ввода отрисовывает кадр перед чтением событий клавиатуры из стандартного ввода и восстанавливает состояние терминала при выходе. Ошибки настройки, отрисовки, ввода и восстановления терминала передаются через `IoResult`.

- `select` и `multi_select` возвращают индексы с нуля; пустой список вариантов немедленно возвращает `Maybe.None` или пустой список без открытия терминала. Нажатие Escape отменяет выбор с тем же пустым результатом.
- В `confirm` клавиши Enter, Escape, `n` и `N` отвечают `false`; `y` и `Y` отвечают `true`.
- `input` и `password` используют приближение границ графем (перемещают и удаляют базовый символ вместе с его комбинируемым знаком и отображают один символ маски на кластер в `password`). Enter подтверждает ввод; Escape возвращает пустой текст.
- Поскольку Escape, аккорды с Alt и последовательности стрелок начинаются с общего ведущего байта `0x1B`, считыватель запросов ждёт следующий байт до 30 мс, прежде чем интерпретировать одиночный Escape как отмену.

## Доступность (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` реэкспортирует `SemanticZone`, `Politeness` и `write_semantic_zone`. Четыре вспомогательные функции `mark_*` импортируются напрямую из `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Эти функции выводят последовательности OSC 133, используемые оболочками и эмуляторами терминала (iTerm2, WezTerm, Ghostty, Kitty) для перехода по приглашениям ввода, выделения вывода команд и навигации с помощью программ чтения экрана.
