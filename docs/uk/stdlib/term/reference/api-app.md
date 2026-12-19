---
sidebar_position: 2
title: "Довідник API — фреймворк застосунків"
description: "Протокол Model, команди Command, підписки Subscription, а також функції run і run_async."
locale: "uk"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/uk/docs/stdlib/term/reference/api-app"
---

# Довідник API — фреймворк застосунків {#api-reference-application-framework}

Усі символи розміщено в `core.term.app`; більшість із них повторно
експортується з `core.term.app.*`.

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

// конструктори
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// комбінатори
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // паралельне розгалуження; поглинає Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // послідовне виконання; вирівнює Sequence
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

## Точки входу {#entry-points}

```verum
/// Синхронна точка входу — блокується на асинхронному середовищі виконання всередині.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Асинхронна точка входу — інтегрується з користувацькими future через select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Інтерактивні запити {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Інтерактивний запит відмальовує кадр перед читанням наступної події
клавіші зі стандартного вводу. При виході він намагається відновити стан
термінала. Помилки налаштування, відмальовування та вводу поширюються
через `IoResult`. Якщо відповідь було прийнято або скасовано, помилка
відновлення повертається стороні виклику.

Обидві функції вибору повертають індекси з відліком від нуля. Порожній
список варіантів одразу дає `Maybe.None` або порожній список. Клавіша
Escape повертає ті самі значення. У `confirm` клавіші Enter, Escape і `n`
відповідають `false`, тоді як `y` відповідає `true`. Обидві літери також
приймаються у верхньому регістрі.

`input` і `password` використовують апроксимацію графемних меж текстового
віджета. Наприклад, вони переміщують і видаляють літеру разом із її
комбінувальним діакритичним знаком, а `password` відображає для такої
пари один символ маски. Enter повертає відредагований текст, а подія
Escape повертає порожній текст.

Термінал може надсилати той самий початковий байт для Escape, Alt і клавіш
зі стрілками. Зчитувач подій чекає на наступний байт до 30 мілісекунд.
Одиночне натискання Escape скасовує запит після завершення цього
інтервалу.

## Доступність {#accessibility}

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

Вони генерують послідовності OSC 133; сумісні оболонки й термінали
(`iTerm`, `WezTerm`, `Ghostty`, `Kitty`) використовують їх для семантики
прокручування назад та інтеграції з екранними дикторами.
