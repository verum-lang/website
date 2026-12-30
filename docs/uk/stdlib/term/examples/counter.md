---
sidebar_position: 1
title: "Лічильник"
description: "«Hello world» архітектури TEA — інтерактивний лічильник з інкрементом."
locale: "uk"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/uk/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Покроковий приклад використання core.term.app та core.term.widget; core-tests/term/app/command має статус stable і 18 із 19 наборів віджетів проходять в інтерпретаторі, тоді як виконання циклу подій у живому TTY потребує окремої валідації."
---

# Лічильник {#counter}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count = self.count + 1; none() }
            Msg.Decrement => { self.count = self.count - 1; none() }
            Msg.Reset     => { self.count = 0;               none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let title = f" Counter: {self.count} ";
        let block = Block.new()
            .title(title)
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded);
        let hint = Paragraph.new()
            .text([Line.raw("↑ increment · ↓ decrement · r reset · q quit")])
            .alignment(Alignment.Center);

        f.render_widget(&block, area);
        f.render_widget(&hint, block.inner(area));
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up    | KeyCode.Char('+') => Maybe.Some(Msg.Increment),
                    KeyCode.Down  | KeyCode.Char('-') => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r')                 => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { count: 0 })
}
```

## На що звернути увагу {#what-to-notice}

* **`run(model)`** виконує всю послідовність запуску — ініціалізацію термінала,
  цикл рендерингу/команд/подій із бюджетом кадру 16 мс, виклик `on_quit()` та
  відновлення термінала при виході.
* **`update` є чистою.** Оновлення поля й повернення `none()` дозволяють
  ізольовано тестувати кожен перехід стану.
* **І `Esc`, і `q` завершують застосунок**, оскільки `handle_event` відображає
  їх у `Msg.Quit`, що повертає `quit()` (`Command.Quit`) і чисто завершує
  роботу. `Ctrl+C` також безумовно перехоплюється середовищем виконання.
* **Стійкість до зміни розміру.** `view` зчитує `f.size()` на кожному кадрі;
  при зміні розмірів термінала рядок підказки автоматично перецентровується.

## Додавання збереження стану {#adding-persistence}

Використовуйте `core.io.file.{read_to_string, write}`, щоб завантажити
збережене значення в `init` (через `Command.Async` із `AppFuture<Msg>`) та
записати його назад в `on_quit`:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.{read_to_string, write};
mount core.term.app.{AppFuture, Command};

type LoadCounter is { path: Text };

implement AppFuture<Msg> for LoadCounter {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let count = match read_to_string(&self.path) {
            Result.Ok(text) => text.trim().parse_int().unwrap_or(0),
            Result.Err(_)   => 0,
        };
        Poll.Ready(Msg.Loaded(count))
    }
}

// Усередині implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Додайте `Loaded(Int)` до `Msg` і присвойте `self.count = n` в `update`.
