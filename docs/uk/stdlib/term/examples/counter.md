---
sidebar_position: 1
title: "Лічильник"
description: "«Hello world» архітектури TEA — лічильник з інкрементом у 40 рядках."
locale: "uk"
canonicalId: "stdlib/term/examples/counter"
canonicalSha256: "255fc6619c1bae96"
slug: "/uk/docs/stdlib/term/examples/counter"
---

# Лічильник {#counter}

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

## На що звернути увагу {#what-to-notice}

* **`run(model)`** — це вся послідовність запуску: ініціалізація термінала, цикл подій, асинхронне середовище виконання та відновлення при виході вже включені.
* **`update` є чистою.** Інкремент поля та повернення `none()` роблять кожен перехід ізольовано тестованим.
* **І `Esc`, і `q` завершують роботу**, оскільки `handle_event` повертає `Quit`, що відображається на `quit()` і коректно завершує програму.
* **Безпечний щодо зміни розміру.** `view` зчитує `f.size()` на кожному кадрі; зміна розміру термінала не порушує відображення, а лише перецентровує рядок підказки.

## Додавання збереження стану {#adding-persistence}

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

Додайте `Loaded(Int)` до `Msg` та обробіть його в `update`.
