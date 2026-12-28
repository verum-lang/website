---
title: Elm döngüsüyle basit bir TUI
description: "Model / update / view — core.term ile etkileşimli bir sayaç."
locale: "tr"
canonicalId: "cookbook/tui"
canonicalSha256: "511ceb411801ab4b"
slug: "/tr/docs/cookbook/tui"
---

# En küçük TUI {#a-minimal-tui}

Verum'un `core.term` modülü Elm mimarisini izler: bir **Model** durumu
tutar, **`update(&mut self, msg)`** durumu günceller ve bir `Command`
döndürür, **`view(&self, frame)`** ise modeli bir `Frame` içine işler.

### Tüm program {#the-whole-program}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is { count: Int };

type Msg is
    | Increment
    | Decrement
    | Reset
    | Quit;

implement Counter {
    fn new() -> Counter { Counter { count: 0 } }
}

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Reset     => { self.count = 0;  none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, f: &mut Frame) {
        let area = f.size();
        let color = if self.count >= 0 { Color.Green } else { Color.Red };

        let block = Block.new()
            .title(" counter ")
            .borders(Borders.ALL)
            .border_type(BorderType.Rounded)
            .border_style(Style.new().fg(Color.Cyan));

        let body = Paragraph.new()
            .block(block)
            .text([Line.raw(f"Count: {self.count}")])
            .alignment(Alignment.Center)
            .style(Style.new().fg(color).bold());

        f.render_widget(&body, area);
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Char('+') | KeyCode.Up        => Maybe.Some(Msg.Increment),
                    KeyCode.Char('-') | KeyCode.Down      => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('r') | KeyCode.Char('R') => Maybe.Some(Msg.Reset),
                    KeyCode.Char('q') | KeyCode.Escape    => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter.new())
}
```

Çalıştırın:

```bash
$ verum run --release
```

Şunu görürsünüz:

```text
╭──────────── counter ────────────╮
│                                 │
│            Count: 0             │
│                                 │
╰─────────────────────────────────╯
```

Sayacı değiştirmek için **Yukarı** / **Aşağı** (veya `+` / `-`),
sıfırlamak için **R**, çıkmak için **Q** / **Esc** (veya **Ctrl+C**)
tuşlarına basın. Bir TUI'yi `async` bir giriş noktasından yürütürken
`run_async(model).await` kullanın.

### Üç parça {#the-three-pieces}

**1. Model + `Msg`**. `Counter` kaydı ve `Msg` toplam türü her durum
geçişini sayar. `Model`, `type Msg;` bildirimini yapar.

**2. `update`**. Durum geçişi: `self`'i değiştirir ve herhangi bir yan
etkiyi açıklayan bir `Command<Msg>` döndürür. `none()` `Command.Noop`
döndürür; `quit()` temiz bir çıkış için `Command.Quit` döndürür.

**3. `view`**. Saf işleme (rendering) fonksiyonu: durum → çizilmiş `Frame`.
Durumsuz araçlar `f.render_widget(&widget, area)` üzerinden işlenir ve
alanlar `core.term.layout` ile bölünür.

Uçbirim girdisi (klavye, fare, yeniden boyutlandırma, yapıştırma, odak)
`handle_event(&self, event: Event) -> Maybe<Self.Msg>` üzerinden gelir.
Zaman tabanlı ve akış tabanlı kaynaklar ise
`core.term.app.subscription.{interval, every, once, from_stream, batch}`
(`core.term.app` üzerinden `interval`, `every`, `once`, `sub_from_stream`
ve `sub_batch` olarak yeniden dışa aktarılır) ile
`subscriptions(&self) -> Subscription<Self.Msg>` kullanır.

### Araçları katmanlama {#layering-widgets}

```verum
mount core.term.layout.{LayoutConstraint, TermLayout};

fn view(&self, f: &mut Frame) {
    let chunks = TermLayout.vertical()
        .constraints([
            LayoutConstraint.Length(3),     // üstbilgi
            LayoutConstraint.Fill(1),       // gövde
            LayoutConstraint.Length(1),       // durum
        ])
        .split(f.size());

    render_header(f, chunks[0]);
    render_body(f, chunks[1], self);
    render_status(f, chunks[2], self);
}
```

### Kaydırılabilir liste {#scrollable-list}

`SelectableList`, `StatefulWidget` protokolünü (`render(self, area: Rect, buf: &mut Buffer, state: &mut ListState)`)
gerçekler ve sahipli bir `List<Line>` alır. `Frame`'in iç arabelleği
özel (private) olduğundan, durumlu araçları `render` metodu `buf: &mut Buffer`
alan bir `Widget` bağdaştırıcısına sarın, ardından `f.render_widget(&adapter, area)`
çağrısı yapın:

```verum
mount core.term.*;
mount core.term.app.none;
mount core.term.widget.protocol.{StatefulWidget, Widget};

type ListView is { items: List<Text>, selected: Int };

implement Widget for ListView {
    fn render(&self, area: Rect, buf: &mut Buffer) {
        let mut lines: List<Line> = List.new();
        for item in &self.items {
            lines.push(Line.raw(item.clone()));
        }
        let mut state = ListState.with_selected(self.selected);
        SelectableList.new(lines)
            .block(Block.new().title("Files").borders(Borders.ALL))
            .highlight_style(Style.new().reversed())
            .highlight_symbol(">> ")
            .render(area, buf, &mut state);
    }
}
```

Seçili dizini modelinizde izleyin (veya doğrudan bir `Buffer`'a işlerken
`ListState.previous(total)` / `ListState.next(total)` kullanın) ve
`Model.view` içinde bağdaştırıcıyı `f.render_widget(&list_view, f.size())`
çağrısına geçirin.

### Async komutlar {#async-commands}

`update` içinden ertelenmiş işi tetiklemek için `AppFuture<Msg>`
gerçekleyen bir türle `Command.Async` (çalışma zamanı döngüsü tarafından
`poll_msg` aracılığıyla işbirlikçi biçimde yoklanır) veya eşzamanlı bir
thunk için `Command.Perform(fn)` döndürün:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.base.memory.Heap;
mount core.io.file.read_to_string;
mount core.term.app.{AppFuture, Command};

type ReadFileJob is { path: Text };

implement AppFuture<Msg> for ReadFileJob {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        let msg = match read_to_string(&self.path) {
            Result.Ok(text) => Msg.Loaded(text),
            Result.Err(e)   => Msg.Error(f"{e}"),
        };
        Poll.Ready(msg)
    }
}

fn load_file(path: Text) -> Command<Msg> {
    Command.Async(Heap.new(ReadFileJob { path: path }) as Heap<dyn AppFuture<Msg>>)
}
```

`poll_msg`, `Poll.Ready(msg)` olarak çözümlendiğinde çalışma zamanı
`msg`'yi tekrar `Model.update`'e yönlendirir.

### Metin girdisi {#text-input}

`TextInputState`, `handle_key(ke: KeyEvent) -> Bool` üzerinden Emacs
tarzı tek satırlık düzenleme, ayrıca `select_all()`, `copy()` ve
`clear()` sağlar. Tuş olaylarını `handle_event`'ten iletin:

```verum
type AppState is { input: TextInputState };

fn handle_event(&self, event: Event) -> Maybe<Msg> {
    match event {
        Event.Key(ke) => Maybe.Some(Msg.InputKey(ke)),
        _ => Maybe.None,
    }
}

fn update(&mut self, msg: Msg) -> Command<Msg> {
    match msg {
        Msg.InputKey(ke) => {
            if ke.is_enter() {
                self.input.select_all();
                let submitted = self.input.copy();
                self.input.clear();
                let _ = submitted;
            } else {
                let _ = self.input.handle_key(ke);
            }
            none()
        }
        _ => none(),
    }
}
```

`SelectableList` gibi `TextInput` da `StatefulWidget` gerçekler ve
bir `&mut Buffer` üzerinde
`TextInput.new().placeholder("type a name").render(area, buf, &mut state)`
ile işlenir.

### Renk temaları {#colour-themes}

`Theme`; `Theme.dark()`, `Theme.light()` ve `Theme.auto_detect(bg_color: Maybe<Rgb>)`
sağlar. `theme.role(&name)` üzerinden rol adına göre anlamsal stilleri
sorgulayın (`surface`, `surface_dim`, `on_surface`, `primary`, `on_primary`,
`secondary`, `on_secondary`, `error`, `warning`, `success`, `info`,
`border`, `border_focused`, `divider`, `text`, `text_dim`, `text_muted`,
`text_highlight`, `selection`, `cursor`; bilinmeyen adlar `Style.new()`
verir).

```verum
let theme = Theme.dark();          // veya Theme.light()
// ya da OSC 11 üzerinden bildirilen bir uçbirim arka plan rengini izleyin
let detected = Theme.auto_detect(Maybe.Some(Rgb.new(12, 12, 16)));

let body = Paragraph.new()
    .text(lines)
    .style(theme.role(&"text"));
f.render_widget(&body, area);

// Bir rolün Style'ını yamalayarak veya geçersiz kılarak tekil araçları özelleştirin
let accent = theme.role(&"primary").fg(Color.TrueColor(Rgb.new(255, 140, 0)));
```

`Theme`'in rol alanları `core.term.style.theme` için özeldir; araç başına
stilleri `Style` oluşturucuları ve `.patch(...)` ile `theme.role(&name)`
üzerinden türeterek özelleştirin.

### Ayrıca bkz. {#see-also}

- **[term](/tr/docs/stdlib/term)** — her araca sahip 7 katmanlı TUI çerçevesi.
- **[Dil → async ve eşzamanlılık](/tr/docs/language/async-concurrency)**
  — `Command.Async` ve `Subscription`'ın üzerine kurulduğu future'lar,
  akışlar ve işbirlikçi zamanlama.
