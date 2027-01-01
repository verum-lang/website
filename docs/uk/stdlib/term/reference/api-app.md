---
sidebar_position: 2
title: "Довідник API — фреймворк застосунків"
description: "Model, Command, Subscription, run, run_async, інтерактивні запити (prompts) та маркери доступності OSC 133."
status: partial
status_detail: "core-tests/term/app/accessibility має статус complete, а core-tests/term/app/command має статус stable під інтерпретатором; core-tests/term/app/{app, prompt, subscription} мають часткове покриття під інтерпретатором, тоді як виконання живого циклу подій TTY і паритет із нативним AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/uk/docs/stdlib/term/reference/api-app"
---

# Довідник API — фреймворк застосунків {#api-reference-application-framework}

Усі типи й функції Рівня 6 містяться в `core.term.app` (реалізовані у `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Швидкий старт {#quick-start}

Створюйте та поєднуйте типізовані значення `Command<Msg>` і `Subscription<Msg>` за допомогою `none()`, `quit()`, `.and(...)`, `interval(...)` та `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Протокол `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

## `AppMessage<Msg>`

Внутрішня оболонка повідомлення, яка передається в цикл середовища виконання
(користувацькі реалізації `Model` спостерігають лише `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Вільні функції-конструктори (реекспортовані з core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Комбінатори
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // розгалуження; поглинає Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // послідовно; вирівнює Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Вільні функції-конструктори, реекспортовані з `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Псевдоніми конструкторів підписок у core.term.app"}
`core.term.app.subscription` визначає `none`, `from_stream` і `batch`. Парасольковий модуль `core.term.app` реекспортує їх як **`sub_none`**, **`sub_from_stream`** і **`sub_batch`**, щоб вони не конфліктували з `core.term.app.command.{none, batch}`.
:::

## Точки входу {#entry-points}

```verum
/// Синхронний вхід — виконує кооперативний цикл опитування `AppPlan`
/// (`noop_context()`) разом із синхронним вводом `EventStream`.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Асинхронний вхід — обгортка `async fn`, що делегує виконання тому самому
/// синхронному циклу опитування (наразі блокує потік виклику без передачі керування).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Інтерактивні запити (`Prompts`) {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Інтерактивний запит рендерить кадр перед читанням подій клавіш зі стандартного вводу й відновлює термінал при виході. Помилки налаштування, малювання, вводу та відновлення термінала поширюються через `IoResult`.

- `select` і `multi_select` повертають індекси з нульовою нумерацією; порожні списки варіантів негайно повертають `Maybe.None` або порожній список без відкриття термінала. Натискання Escape скасовує вибір із таким самим порожнім результатом.
- У `confirm` клавіші Enter, Escape, `n` і `N` відповідають `false`; `y` і `Y` відповідають `true`.
- `input` і `password` використовують наближення до меж графем (переміщують і видаляють базовий символ разом із комбінованим діакритичним знаком та показують один гліф-маску на кластер у `password`). Enter підтверджує; Escape повертає порожній текст.
- Оскільки Escape, акорди Alt і послідовності стрілок поділяють початковий байт `0x1B`, читач запитів чекає до 30 мс на наступний байт, перш ніж трактувати голий Escape як скасування.

## Доступність (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` реекспортує `SemanticZone`, `Politeness` і `write_semantic_zone`. Чотири зручні допоміжні функції `mark_*` монтуються безпосередньо з `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Вони генерують послідовності OSC 133, які використовуються оболонками й емуляторами термінала (iTerm2, WezTerm, Ghostty, Kitty) для переходу між запрошеннями, виділення виводу команд і навігації читачів екрана.
