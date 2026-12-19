---
sidebar_position: 2
title: "Справочник API — фреймворк приложений"
description: "Протокол Model, команды Command, подписки Subscription и точки входа run / run_async."
locale: "ru"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/ru/docs/stdlib/term/reference/api-app"
---

# Справочник API — фреймворк приложений {#api-reference-application-framework}

Все символы находятся в модуле `core.term.app`; большинство из них реэкспортируется из
`core.term.app.*`.

## Протокол `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// конструкторы
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// комбинаторы
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // параллельное объединение (fan-out); поглощает Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // последовательное выполнение; разворачивает Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Точки входа {#entry-points}

```verum
/// Синхронная точка входа — внутри блокируется на асинхронной среде выполнения.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Асинхронная точка входа — интегрируется с пользовательскими Future через select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Интерактивные запросы (Prompts) {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Интерактивный запрос отрисовывает кадр перед чтением следующего события клавиши из
стандартного ввода. При завершении он пытается восстановить состояние терминала.
Ошибки настройки, отрисовки и ввода распространяются через `IoResult`. Если ответ
был принят или отменён, ошибка восстановления терминала возвращается вызывающей стороне.

Обе функции выбора возвращают индексы с нулевой индексацией. Пустой список вариантов
немедленно возвращает `Maybe.None` или пустой список. Клавиша Escape возвращает те же
значения. В `confirm` клавиши Enter, Escape и `n` дают ответ `false`, а `y` — `true`.
Обе буквы также принимаются в верхнем регистре.

`input` и `password` используют приближение границ графем из текстового виджета.
Например, они перемещают и удаляют букву вместе с её комбинируемым диакритическим знаком,
а `password` отображает один символ маски для такой пары. Enter возвращает отредактированный
текст, а событие Escape возвращает пустой текст.

Терминал может отправлять один и тот же начальный байт для Escape, Alt и клавиш со
стрелками. Читатель событий ожидает следующий байт до 30 миллисекунд. Одиночное
нажатие Escape отменяет запрос по истечении этого интервала.

## Доступность {#accessibility}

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
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Эти функции отправляют последовательности OSC 133; поддерживающие их терминалы и оболочки
(`iTerm`, `WezTerm`, `Ghostty`, `Kitty`) используют их для семантики истории прокрутки
и интеграции с программами экранного доступа.
