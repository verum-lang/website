---
sidebar_position: 2
title: "Шаблон Elm"
description: "Model / update / view / subscriptions у Verum з повною асинхронною інтеграцією."
locale: "uk"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/uk/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Концептуальний посібник з архітектури Model / Command / Subscription у core.term.app; core-tests/term/app/command має статус stable, а core-tests/term/app/accessibility має статус complete, тоді як повний цикл подій і запити залишаються зі статусом unverified в INVENTORY.md."
---

# Шаблон Elm у Verum {#the-elm-pattern-in-verum}

TUI-фреймворк Verum побудовано навколо архітектури Elm (The Elm Architecture, TEA): чистої функції переходу стану, чистої функції подання та матеріалізованого опису дій середовища виконання з побічними ефектами (команд), які має виконати середовище виконання — на відміну від обчислювальних властивостей часу компіляції у Verum. TEA — це не просто стилістичний вибір: саме завдяки їй фреймворк без додаткових зусиль забезпечує структуровану конкурентність, детерміноване тестування та безпечне скасування.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Клавіатура / Миша / Зміна розміру"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("Новий стан")]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["Рендеринг"]
    end
```

## Швидкий старт {#quick-start}

Керуйте чистим автоматом станів TEA `update` безпосередньо в `main()` та перевіряйте повернуті значення `Command`:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## Протокол `Model` {#the-model-protocol}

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

Обов'язковими є лише `update` та `view`. Інші методи мають розумні реалізації за замовчуванням.

### `init` {#init}

Повертає першу команду `Command`, яку буде диспетчеризовано під час запуску. Використовуйте її для завантаження збереженого стану, прогрівання кешів або реєстрації одноразового початкового тіку.

### `update` {#update}

Повинна бути **чистою**. Отримавши `Msg`, оновлює `self` і повертає `Command` з описом того, *що середовище виконання має зробити далі*. Не виконуйте тут операції вводу-виводу; матеріалізуйте їх як `Command.Async(future)` або `Command.Tick(duration, thunk)`.

### `view` {#view}

Повинна бути **чистою** та **детермінованою** відносно `self`. Викликається щонайбільше один раз на кадр; жодних мутацій поза межами переданого `Frame`.

### `handle_event` {#handleevent}

Перетворює низькорівневу подію `Event` на високорівневе повідомлення `Msg`. Поверніть `None`, щоб проігнорувати подію. Цей метод також підходить для фільтрації подій, які вас не цікавлять — наприклад, повернення `None` для `Event.Mouse(_)`, якщо ваш застосунок підтримує лише клавіатуру.

### `subscriptions` {#subscriptions}

Декларативно описує джерела повідомлень, які середовище виконання має опитувати на кожному кадрі: таймери (`interval`, `every`, `once`) і власні адаптери `AppStream<Msg>` (`sub_from_stream`). Цикл відстежує активні підписки всередині своєї кооперативної черги `AppPlan` і автоматично вивільняє їх при виході.

### `on_quit` {#onquit}

Викликається після завершення циклу подій і до відновлення стану термінала. Використовуйте цей метод для скидання стану на диск, запису підсумкового журналу тощо.

## Команди — вихідні дії середовища виконання {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // синхронне замикання (thunk)
    | Async(Heap<dyn AppFuture<Msg>>)         // асинхронний future
    | Batch(List<Command<Msg>>)                     // паралельне розгалуження
    | Sequence(List<Command<Msg>>)                  // послідовний ланцюжок
    | Tick(Duration, fn() -> Msg)                   // відкладене замикання
    | Quit;                                         // вихід із середовища виконання
```

### Конструктори {#builders}

| Фабрика | Приклад |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | запускає обидві команди паралельно |
| `sequence([a, b])` | `a` завершується до початку `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | одноразовий таймер |
| `quit()` | коректне завершення роботи |

### Комбінатори {#combinators}

`Command` надає DSL в аплікативному стилі:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // паралельне розгалуження
    .then(perform(|| Msg.Ready));       // послідовне виконання
```

`and` поглинає `Noop` і вирівнює вкладені `Batch`; `then` вирівнює вкладені `Sequence`. Обидва комбінатори зберігають семантику впорядкування.

## Підписки — вхідні потоки {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Для тіку анімації кожні 60 мс передайте функцію зворотного виклику типу `fn() -> Msg` до `interval(Duration.from_millis(60), on_tick)`. Щоб поєднати годинник і спостерігач файлової системи, передайте власний потік спостерігача до підписки.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Модель виконання {#execution-model}

Як `run(model)`, так і `run_async(model)` керують тим самим кооперативним `run_loop(model)` (`core/term/app/app.vr`). Цикл ініціалізує активну чергу `List<AppPlan<M.Msg>>` результатами `model.init()` та `model.subscriptions()`, а потім повторює:

```mermaid
flowchart LR
    R["Рендеринг кадру"] --> S["Крок AppPlans<br/>≤64 кроки / план"]
    S --> U["model.update → черга AppPlan"]
    U --> P["Опитування подій<br/>бюджет 16 мс"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

Кожен активний `AppPlan` опитується з `noop_context()` щонайбільше 64 кроки за один тік (що запобігає голодуванню рендерингу через потік повідомлень), а термінальне введення опитується з бюджетом кадру 16 мс (≈ 60 FPS).

При виході — через `Command.Quit`, `Ctrl+C`, EOF вводу або помилку термінального вводу-виводу — середовище виконання:

1. завершує цикл тіків і припиняє опитування активних вузлів `AppPlan`;
2. викликає `model.on_quit()`;
3. відновлює стан термінала (вихід з альтернативного екрана, вимкнення режиму raw, показ курсора);
4. вивільняє решту вузлів `AppPlan` під час повернення з циклу та передає `IoResult<()>` стороні виклику.

## Тестування `update` {#testing-update}

Оскільки `update` є чистою функцією, модульне тестування надзвичайно просте:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Функцію `view` так само легко тестувати за допомогою фіктивних `Frame`/`Buffer`. Тестування за знімками (snapshot testing) порівнює отриманий `Buffer.to_lines()` зі збереженим еталонним виводом — див. [посібник із тестування](../guides/testing-tui.md).
