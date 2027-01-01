---
sidebar_position: 1
title: Genel bakış
description: "Verum TUI çerçevesi — ham terminalden uygulama çalışma zamanına kadar yedi katman."
locale: "tr"
canonicalId: "stdlib/term/overview"
canonicalSha256: "a289fa7745a6780b"
slug: "/tr/docs/stdlib/term/overview"
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/term genelinde geçer: raw/capabilities ve app/accessibility complete durumundadır, app/command stable durumundadır; raw/{clipboard, escape, mod}, tüm style/* alt modülleri, tüm event/* alt modülleri (keys, mouse, parser, source, stream, types), tüm layout/* alt modülleri, render/{buffer, cell, frame, viewport}, app/{prompt, subscription} ve bileşen paketleri (kısmi widget/canvas kapsamı dahil) partial kapsama sahiptir; render/{diff, graphics} doğrulanmamış durumdadır."
---

# `core.term` — Terminal / TUI çerçevesi {#core-term-terminal-tui-framework}

Verum'un TUI çerçevesi yedi katmanlı bir yığındır. Her katman kendi içinde
bütündür: bir kabuk için ham kipi, betikli çıktı için işleme motorunu veya
etkileşimli bir uygulama için eksiksiz uygulama çerçevesini kullanın.

```mermaid
flowchart TB
    L6["Katman 6 — Uygulama çerçevesi<br/>Model · Update · View · Subscriptions · Commands"]
    L5["Katman 5 — Bileşen kütüphanesi<br/>Block · Paragraph · SelectableList · Table · Tree · Canvas · …"]
    L4["Katman 4 — Yerleşim motoru<br/>Rect · Constraint · Flex · Grid · Responsive"]
    L3["Katman 3 — İşleme motoru<br/>Cell · Buffer · Frame · Diff · Viewport"]
    L2["Katman 2 — Stil ve renk<br/>Color · Rgb · Hsl · Style · Theme · Modifier"]
    L1["Katman 1 — Olay sistemi<br/>Event · Key · Mouse · Resize · Paste · Focus"]
    L0["Katman 0 — Ham terminal G/Ç<br/>termios / WinCon · kaçış dizileri · yetenekler"]
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Üretim düzeyinde olmasını sağlayan özellikler {#what-makes-it-production-grade}

| Alan | Verum `core.term` |
|---|---|
| **Asenkron** | `Command.Async(Heap<dyn AppFuture<Msg>>)` ve `Subscription` (`Interval`, `Every`, `Once`, `StreamSub`, `Batch`), terminal girdisinin yanında uygulama döngüsü içinde işbirlikçi biçimde adımlanır. |
| **İptal** | `Command.Quit` veya `Ctrl+C` üzerine etkin komut ve abonelik planlarının yoklanması durdurulur, `model.on_quit()` çalışır, `Terminal.restore()` imleci, alternatif ekranı ve ham kipi geri yükler ve döngü döndüğünde bekleyen planlar düşürülür. |
| **Unicode** | Grafem kümesi imleci ve genişliği (UAX #11 / UAX #29 / UTS #51 yaklaşımı) — CJK geniş karakterlerini, birleştirici işaretleri, ZWJ dizilerini, VS15/VS16 sunum geçersiz kılmalarını ve bölgesel gösterge bayraklarını işler. |
| **Yerleşim** | `TermLayout` (`LayoutConstraint`), CSS Flexbox Level 1 (`FlexLayout`) ve CSS Grid Level 1 (`GridLayout`) ile kısayollar ve genişlik kırılma noktaları. |
| **Stil** | CIELAB-algısal uyarlanabilir renk indirgeme; TrueColor → 256 → 16 algılanabilir kayma olmadan. |
| **Grafikler** | Kitty, Sixel, iTerm2 ve Braille geri dönüşü — `TermCapabilities` üzerinden otomatik algılanır. |
| **Fark işleme (Diff)** | Çift ara bellekli, satır düzeyinde hızlı atlama yolu, imleç hareketi en aza indirme, eşzamanlı çıktı (Mode 2026). |
| **Fare / yapıştırma / odak** | SGR genişletilmiş fare, odak olayları (Mode 1004), OSC 52 yapıştırma kod çözmesi ve `RawTerminal.set_bracketed_paste(Bool)` (Mode 2004 anahtarı; CSI `200~`/`201~` çerçevelemesi henüz `InputParser` tarafından ayrıştırılmamaktadır). |
| **Pano** | `core.term.raw.clipboard` içine yerleşik OSC 52 okuma ve yazma. |
| **Erişilebilirlik** | OSC 133 anlamsal bölgeler (`Prompt` / `CommandInput` / `CommandOutput` / `CommandEnd` / `Region` / `Live`). |

## Bir terminal katmanı seçme {#choosing-a-terminal-layer}

| Gereksinim | Katman ve modül | Temel API |
| --- | --- | --- |
| Elm tarzı durum döngüsü ve asenkron komutlarla tam etkileşimli TUI uygulaması | Katman 6 — `core.term.app` | `Model`, `Command`, `Subscription`, `run`, `none`, `quit` |
| Yeniden kullanılabilir kullanıcı arayüzü bileşenleri (kenarlıklar, paragraflar, tablolar, listeler, ağaçlar, sekmeler) | Katman 5 — `core.term.widget` | `Widget`, `Block`, `Paragraph`, `Table`, `SelectableList`, `Tree` |
| Duyarlı kutu, Flexbox ve Grid alan bölme | Katman 4 — `core.term.layout` | `Rect`, `TermLayout`, `LayoutConstraint`, `FlexLayout`, `GridLayout` |
| Başsız / ekran dışı hücre arabellekleri ve fark tabanlı işleme | Katman 3 — `core.term.render` | `Cell`, `Buffer`, `Frame`, `Viewport` |
| Algısal renk indirgeme, temalar ve OSC-8 köprü korumaları | Katman 2 — `core.term.style` | `Color`, `Rgb`, `Hsl`, `Style`, `Theme`, `is_safe_uri_for_osc` |
| Klavye, SGR fare, odak ve yapıştırma olayı ayrıştırma | Katman 1 — `core.term.event` | `Event`, `KeyEvent`, `KeyCode`, `MouseEvent`, `InputParser` |
| Ham TTY denetimi, ANSI/OSC kaçış oluşturucuları, pano, yetenek yoklamaları | Katman 0 — `core.term.raw` | `RawTerminal`, `EscapeWriter`, `TermCapabilities`, `build_csi`, `build_osc` |

## Hızlı başlangıç {#quick-start}

### Saf ekran dışı bileşen işleme (TTY olmadan çalıştırılabilir) {#pure-term-render}

Sıfır terminal G/Ç ile bellek içi bir `Buffer` içine kenarlıklı bir `Block` bileşeni işleyin:

```verum
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.widget.{Widget, Block, Borders};

fn main() {
    let area = Rect.new(0, 0, 24, 5);
    let mut buf = Buffer.new(area.width(), area.height());
    let block = Block.new().title("Verum TUI").borders(Borders.ALL);
    block.render(area, &mut buf);

    assert_eq(buf.width(), 24);
    assert_eq(buf.height(), 5);
}
```

### Etkileşimli Elm mimarili uygulama {#interactive-term-app}

```verum
mount core.io.IoResult;
mount core.term.*;

type Counter is {
    counter: Int,
};

type Msg is Increment | Decrement | Quit;

implement Model for Counter {
    type Msg = Msg;

    fn init(@noescape &self) -> Command<Msg> { none() }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.counter = self.counter + 1; none() }
            Msg.Decrement => { self.counter = self.counter - 1; none() }
            Msg.Quit      => quit(),
        }
    }

    fn view(&self, frame: &mut Frame) {
        let title = f"Counter: {self.counter} — press ↑/↓ / q to quit";
        let block = Block.new().title(title).borders(Borders.ALL);
        frame.render_widget(&block, frame.size());
    }

    fn handle_event(&self, event: Event) -> Maybe<Msg> {
        match event {
            Event.Key(ke) => {
                let k: KeyEvent = ke;
                match k.code() {
                    KeyCode.Up                         => Maybe.Some(Msg.Increment),
                    KeyCode.Down                       => Maybe.Some(Msg.Decrement),
                    KeyCode.Char('q') | KeyCode.Escape => Maybe.Some(Msg.Quit),
                    _ => Maybe.None,
                }
            }
            _ => Maybe.None,
        }
    }
}

fn main() -> IoResult<()> {
    run(Counter { counter: 0 })
}
```

## Okuma haritası {#reading-map}

* **Kavramlar** — [mimari](./concepts/architecture.md), [Elm kalıbı](./concepts/elm-pattern.md), [olay döngüsü](./concepts/event-loop.md), [işleme](./concepts/rendering.md), [yerleşim](./concepts/layout-system.md).
* **Bileşenler** — asgari örneklerle [her yerleşik bileşenin dizini](./widgets/overview.md).
* **Kılavuzlar** — [asenkron komutlar ve abonelikler](./guides/async-commands.md), [stil ve temalar](./guides/styling-theming.md), [yerleşim tarifleri](./guides/layout-guide.md).
* **Örnekler** — [sayaç](./examples/counter.md), [TODO uygulaması](./examples/todo-app.md), [pano](./examples/dashboard.md).
* **Başvuru** — [başvuru bölümünde](./reference/api-widgets.md) katmanlara göre düzenlenmiş tam API yüzeyi.
* **Karşılaştırmalar** — [`core.term`'in Ratatui, Textual, Ink ve Bubble Tea ile karşılaştırması](./comparisons.md).
