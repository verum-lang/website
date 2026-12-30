---
sidebar_position: 1
title: Счётчик
description: "«Hello world» архитектуры TEA — интерактивный счётчик с инкрементом."
locale: "ru"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "a970e3a6f63a2fc7"
slug: "/ru/docs/stdlib/term/examples/counter"
status: partial
status_detail: "Пошаговый пример с использованием core.term.app и core.term.widget; core-tests/term/app/command стабилен, а 18 из 19 наборов виджетов проходят в интерпретаторе, тогда как выполнение цикла событий в живом TTY требует отдельной валидации."
---

# Счётчик {#counter}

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

## На что обратить внимание {#what-to-notice}

* **`run(model)`** выполняет всю последовательность запуска — инициализацию
  терминала, цикл отрисовки/команд/событий с бюджетом кадра 16 мс, вызов
  `on_quit()` и восстановление терминала при завершении.
* **`update` чиста.** Обновление поля и возврат `none()` позволяют легко
  тестировать каждый переход изолированно.
* **И `Esc`, и `q` завершают приложение**, поскольку `handle_event` отображает
  их в `Msg.Quit`, что возвращает `quit()` (`Command.Quit`) и корректно
  завершает работу. `Ctrl+C` дополнительно перехватывается средой выполнения
  безусловно.
* **Устойчивость к изменению размера.** `view` запрашивает `f.size()` на каждом
  кадре; при изменении размеров терминала строка подсказки автоматически
  центрируется заново.

## Добавление сохранения состояния {#adding-persistence}

Используйте `core.io.file.{read_to_string, write}`, чтобы загрузить сохранённое
значение в `init` (через `Command.Async` с `AppFuture<Msg>`) и записать его
обратно в `on_quit`:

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

// Внутри implement Model for Counter:
fn init(&self) -> Command<Msg> {
    Command.Async(Heap.new(LoadCounter { path: "counter.txt" }) as Heap<dyn AppFuture<Msg>>)
}

fn on_quit(&mut self) {
    let _ = write(&"counter.txt", &f"{self.count}");
}
```

Добавьте `Loaded(Int)` в `Msg` и присвойте `self.count = n` в `update`.
