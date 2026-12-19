---
sidebar_position: 1
title: Счётчик
description: «Hello world» архитектуры TEA — инкрементируемый счётчик в 40 строках.
locale: "ru"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/ru/docs/stdlib/term/examples/counter"
---

# Счётчик {#counter}

```verum
mount core.term.app.*;
mount core.term.widget.*;

type Model is { count: Int };

type Msg is Increment | Decrement | Reset | Quit;

implement Model for Model {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Increment => { self.count = self.count + 1; none() }
            Decrement => { self.count = self.count - 1; none() }
            Reset     => { self.count = 0;               none() }
            Quit      => quit(),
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

        block.render(area, f.buffer);
        hint.render(block.inner(area), f.buffer);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => match ke.code() {
                KeyCode.Up    | KeyCode.Char('+') => Some(Msg.Increment),
                KeyCode.Down  | KeyCode.Char('-') => Some(Msg.Decrement),
                KeyCode.Char('r')                 => Some(Msg.Reset),
                KeyCode.Char('q') | KeyCode.Escape   => Some(Msg.Quit),
                _ => None,
            },
            _ => None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Model { count: 0 })
}
```

## На что обратить внимание {#what-to-notice}

* **`run(model)`** — это вся последовательность запуска: инициализация терминала, цикл событий, асинхронная среда выполнения и восстановление состояния при выходе уже включены.
* **`update` является чистым.** Увеличение поля и возврат `none()` позволяют тестировать каждый переход изолированно.
* **И `Esc`, и `q` выходят из программы**, поскольку `handle_event` возвращает `Quit`, который отображается в `quit()` и чисто завершает работу.
* **Безопасность при изменении размера.** `view` считывает `f.size()` на каждом кадре; изменение размера терминала не приводит ни к каким видимым сбоям, кроме перецентровки строки подсказки.

## Добавление сохранения состояния {#adding-persistence}

```verum
fn init(&self) -> Command<Msg> {
    perform(|| match fs.read_text("counter.txt") {
        Ok(t) => Msg.Loaded(t.parse<Int>().unwrap_or(0)),
        Err(_) => Msg.Loaded(0),
    })
}

fn on_quit(&mut self) {
    let _ = fs.write_text("counter.txt", &f"{self.count}");
}
```

Добавьте `Loaded(Int)` в `Msg` и обработайте его в `update`.
