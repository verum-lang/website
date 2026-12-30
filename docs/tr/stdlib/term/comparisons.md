---
sidebar_position: 6
title: Karşılaştırma
description: "core.term modülünün Ratatui, Textual, Ink ve Bubble Tea ile karşılaştırması."
status: partial
status_detail: "core.term mimarisine karşılaştırmalı genel bakış; core-tests/term içindeki 33 paketten 30'u yorumlayıcı altında geçer (raw/capabilities ve app/accessibility complete, app/command stable, 19 bileşenden 18'i partial), render/{diff, graphics} ve widget/canvas ise doğrulanmamış durumdadır."
locale: "tr"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/tr/docs/stdlib/term/comparisons"
---

# Diğer TUI çatılarıyla karşılaştırma {#comparison-with-other-tui-frameworks}

Verum'un TUI yığını, Verum'un eşzamansız çalışma zamanı, CBGR bellek modeli
ve protokol sistemiyle doğrudan tümleşirken yerleşik uçbirim çatılarından
yararlanır.

## Hızlı başlangıç {#quick-start}

Canlı bir TTY bağlamadan başsız bir `Buffer` anlık görüntüsüyle birlikte en küçük TEA `update` geçişini deneyin:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Bir bakışta {#at-a-glance}

| Özellik | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Mimari | TEA — Elm | Doğrudan mod (Immediate) | Reaktif / CSS | React + hooks | TEA — Elm |
| Çizim (Rendering) | Çift arabellek + fark (diff) + satır atlama + senkronize çıktı | Çift arabellek + fark | Fark + kirli bölgeler | VDOM farkı | Çift arabellek + fark |
| Yerleşim (Layout) | Kısıt + **Flex** + **Grid** | Yalnızca Kısıt | CSS Grid / Flex | Yoga flex | Lip Gloss ile elle |
| Bileşenler (Widgets) | 19 yerleşik | ~20 | ~40 | Ink UI üzerinden ~15 | Bubbles seti (~15) |
| Eşzamansız (Async) | Doğal `task(future)` | Kendinizin bağladığı `tokio` | `async def`, doğal | async/await | `tea.Cmd` = `func() Msg` |
| Abonelikler | Birinci sınıf `Subscription` | Elle | CSS izleyicileri, reaktif | `useEffect` | `tea.Sub` (yerini `Cmd` aldı) |
| İptal | Yapısal, otomatik | Elle | Otomatik | Elle | Elle |
| Unicode | Grafem farkındalıklı; ZWJ emoji, bayraklar | `unicode-width` üzerinden | Tam | Tam | `runewidth` |
| Fare | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafikler | Kitty + Sixel + iTerm2 + Braille geri dönüşü | Üçüncü parti üzerinden | Sınırlı | Yok | Yok |
| Pano | Yerleşik OSC 52 | Üçüncü parti üzerinden | `pyperclip` üzerinden | `clipboardy` | `clipboard-go` |
| Erişilebilirlik | OSC 133 bölgeleri | Hayır | Kısmi | Hayır | Hayır |
| Renk profili | Otomatik algılama + CIELAB alt örnekleme | Otomatik algılama (RGB) | CSS değişkenleri | Yalnızca Truecolor | Otomatik algılama |
| Test etme | Saf `update`, anlık görüntü `Buffer` | Sahte uçbirim | `pytest` anlık görüntüleri | `ink-testing-library` | Model testi |

## Verum'un daha iyi yaptığı noktalar {#what-verum-does-better}

- **Kutudan çıktığı haliyle grafikler.** Kitty + Sixel + iTerm2 + Braille geri dönüşü `TermCapabilities` üzerinden otomatik olarak seçilir.
- **Yapısal eşzamansız çalışma.** `task(fut)`, `Subscription` planlarının yanında UI döngüsü içinde işbirlikçi biçimde adımlanan `AppFuture<Msg>` değerlerini kabul eder; çıkışta bekleyen planların yoklanması durdurulur ve planlar temiz bir şekilde düşürülür.
- **Algısal renk uyarlaması.** CIELAB mesafesi, safça RGB mesafesinin saptığı 16 renkli kabuklarda aslına sadık geri dönüş sağlar.
- **Tam Flex + Grid.** `TermLayout` kısıtlarının yanı sıra Verum, `Fr` birimleri ve `MinMax` ile CSS Flexbox Level 1 (`FlexLayout`) ve CSS Grid Level 1 (`GridLayout`) sunar.
- **Uçtan uca güçlü tipleme.** `Command<Msg>` ve `Subscription<Msg>`, tipsiz yükler yerine uygulamanızın `Msg` türüyle parametrelendirilir.

## Textual'ın daha fazlasını sunduğu noktalar {#what-textual-does-better-today}

- **Bildirimsel CSS.** Textual'ın TCSS'si adanmış bir uçbirim biçimlendirme dilidir. Verum'un `Theme` + `Style` oluşturucusu aynı biçimlendirmeyi kodda açıkça sağlar — bkz. [tema kılavuzu](./guides/styling-theming.md).
- **Daha geniş yerleşik bileşen kataloğu.** Textual 40+ bileşen sunar. Verum 19 yerleşik bileşen sunar; ek bileşikler (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) mevcut `Widget` / `StatefulWidget` ilkelerinden bileştirilebilir.
- **Web dağıtımı.** Textual uygulamaları `textual serve` ile bir tarayıcıda çalışabilir. WASM + xterm.js üzerinden Verum TUI'leri için web dağıtımı uygulanmamıştır.

## Ink / React tarzının daha iyi yaptığı noktalar {#what-ink-react-style-does-better}

- **Bileşen yeniden kullanımı.** React kancaları (hooks) bileşen başına durumu bileşenler arasında paylaşmayı hafif kılar. Verum'un ilişkili bir `State` türüne sahip `StatefulWidget` yapısı açık ve statik tiplidir ancak daha ayrıntılıdır.

## Geçiş notları {#migration-notes}

- **Ratatui'den.** Çizim katmanı (`Buffer`, `Frame`, `Widget`) yakından eşlenir (`Cell`, `set_string`, `set_style`, `get_mut`); Katman 6 ise doğrudan bir olay döngüsü yerine TEA (`Model` / `update` / `view`) kullanır.
- **Bubble Tea'den.** Elm mimarisi birebir eşlenir: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Textual'dan.** Reaktif öznitelikler `update` içinde açık `Msg` geçişlerine dönüşür. CSS kuralları çizim zamanında `Theme` + `Style` olur. Zamanlayıcı izleyicileri `core.term.app` içindeki `interval(period, || Msg.Tick)` gibi serbest işlev aboneliklerine dönüşür.

### Verum'da en küçük TEA modeli {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
