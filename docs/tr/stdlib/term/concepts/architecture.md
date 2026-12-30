---
sidebar_position: 1
title: Mimari
description: "Verum TUI çatısının yedi katmanlı mimarisi ve bu şekilde düzenlenmesinin nedenleri."
locale: "tr"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/tr/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "core.term için mimari kavram kılavuzu; Katman 0–6 genelindeki 33 paketten 30'u yorumlayıcı altında geçer (raw/capabilities ve app/accessibility complete, app/command stable, 19 bileşenden 18'i partial), render/{diff, graphics} ve widget/canvas ise doğrulanmamış durumdadır."
---

# Mimari {#architecture}

`core.term` yedi katmana ayrılmıştır. Her katmanın tek bir sorumluluğu vardır
ve yalnızca kendi altındaki katmanlara bağımlıdır; böylece programınızın
ihtiyaç duyduğu tam soyutlama düzeyinden sisteme dahil olabilirsiniz.

```mermaid
flowchart TB
    subgraph L6["Katman 6 — Uygulama çatısı"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Abonelikler (Subscriptions)"]
      S --> M
    end
    subgraph L5["Katman 5 — Bileşenler (Widgets)"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Katman 4 — Yerleşim (Layout)"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Katman 3 — Çizim (Rendering)"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Katman 2 — Stil"]
      Color --> Style --> Theme
    end
    subgraph L1["Katman 1 — Olaylar"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Katman 0 — Ham G/Ç"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Hızlı başlangıç {#quick-start}

Katman 6 olay döngüsünü başlatmadan Katman 2, 3 ve 4'ü (`Style`, `Buffer` ve `Rect`) doğrudan birleştirin:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Tasarım ilkeleri {#design-principles}

1. **Sihir yerine somutlaştırma (reification).** Yan etkiler, çalışma zamanı tarafından yorumlanan değerlerdir (`Command`, `Subscription`) — `update` saf kalır.
2. **Dilin kendi olanaklarını kullanma.** Çatı, ayrı bir çalışma zamanı veya `core.sync` ilkel (primitive) yapılarını içeri çekmeden, doğrudan `core.async` modülünün `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` ve `AsyncIterator` protokollerinin yanı sıra `core.time.Instant` zamanlayıcıları üzerine kuruludur.
3. **Tekparça değil, bileşimsel.** Bileşenler (widget) bir `render` yöntemine sahip düz türlerdir; yerleşimler ise bir `Rect` ile alt kısıtları veya izleri `List<Rect>`'e (veya `GridLayout` için `List<List<Rect>>`'e) eşleyen saf işlevlerdir.
4. **Kalıtım yerine protokoller.** `Widget`, `StatefulWidget`, `Styled`, `Shape` küçük protokollerdir; derin sınıf hiyerarşilerinin yerini bileşim (composition) alır.
5. **Her zaman endüstriyel düzeyde Unicode.** İmleç gezintisi ve görüntüleme genişliği birimi her yerde UTF-8 baytları değil, grafem kümeleridir.

## Katman 0 — Ham G/Ç {#layer-0-raw-i-o}

Modül: `core.term.raw`

| Dosya | Sorumluluk |
|---|---|
| `termios.vr` | `PosixTerminal` — macOS'ta `core.sys.darwin.libsystem`, Linux'ta ise doğrudan `ioctl` (`TCGETS`/`TCSETSF`) sistem çağrıları aracılığıyla POSIX terminal durumunu kaydetme/geri yükleme |
| `wincon.vr` | `WindowsTerminal` — `core.sys.windows.kernel32` üzerinden Windows Console API / Virtual Terminal Processing |
| `escape.vr` | `EscapeWriter`, `ClearMode` — CSI / OSC / DCS yardımcıları ve kaçış dizisi oluşturucuları |
| `screen.vr` | Alternatif ekrana giriş/çıkış, terminal boyutu sorguları (`get_terminal_size`) ve imleç konumu sorgusu (`query_cursor_position`) |
| `cursor.vr` | İmleç hareketi, kaydetme/geri yükleme, görünürlük, şekil (`CursorShape`) ve DSR konum sorgusu |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, ayrıca OSC 11 arka plan sorgusu (`query_background_color`) |
| `clipboard.vr` | OSC 52 ayarlama/okuma (`clipboard_set`, `clipboard_get`) |

Ne `core.term.raw` ne de `core.term.event.source` doğrudan libc bildirir:
Linux'ta terminal modu denetimi, okumalar, yazmalar ve yoklama işlemleri
doğrudan `core.sys.linux.syscall` çağrıları (`ioctl`, `read`, `write`, `ppoll`)
üzerinden yönlendirilir; macOS'ta belgelenmiş `core.sys.darwin.libsystem`
sınırından geçer; Windows'ta ise `core.sys.windows.kernel32` kullanılır. Üretilen
AOT programlarını yöneten platform kuralları için
[katı hedef sınırına](/tr/docs/architecture/no-libc-architecture) bakın.

`RawTerminal`, `Read + Write`'ı genişletir: arka uçlar giden kaçış
dizilerini arabelleğe alır ve ham bayt okumaları ile zaman aşımı destekli
yanıt yardımcılarını (`blocking_read`, `poll_read`, `query_cursor_position`,
`query_background_color`) sunar; bayt akışlarının yapılandırılmış girdi
olaylarına çözümlenmesi ise Katman 1'in görevidir.

## Katman 1 — Olaylar {#layer-1-events}

Modül: `core.term.event`

Sonlu durum makinesi tabanlı bir girdi ayrıştırıcısı (`InputParser`), bayt
akışlarını yapılandırılmış olaylara (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`) çevirir. İki ön yüz
mevcuttur:

* `EventStream` — eşzamanlı, engelleyici (`read`) veya zamanlı yoklama (`poll`, `poll_result`).
* `AsyncEventStream` — `AsyncIterator` (`for await` için) ve `Stream` protokollerini uygular; Linux, macOS ve Windows genelinde bir `select` kolu için `next_event()` sağlar.

Fare olayları `parse_sgr_mouse` aracılığıyla SGR Extended (Mod 1006,
`CSI < ... M/m`) biçiminde çözümlenir. `RawTerminal.set_mouse_capture(true)`
normal izlemeyi, her-olayı izlemeyi ve SGR Extended kodlamasını (`?1000h`,
`?1003h`, `?1006h`) etkinleştirir; böylece terminaller fare girdisini SGR
biçiminde raporlar.

## Katman 2 — Stil ve renk {#layer-2-style-color}

Modül: `core.term.style`

`Color`; `Reset`, 16 adlandırılmış temel ANSI rengi (`Black`'ten `White`'a,
artı `DarkGrey` ve `Grey`), `Ansi256(Int)`, `TrueColor(Rgb)` ve `FromHsl(Hsl)`
varyantlarını kapsayan bir toplam türüdür. Hedef terminalin `ColorProfile`
değeri başlangıçta algılanır; `adapt_color()` bir `Color` değerini basit
RGB-Öklid uzaklığı yerine CIELAB (`Lab`, `Rgb.to_lab()` yoluyla) algısal
uzaklığını kullanarak terminalin en iyi yaklaşıklığına indirger ve 16 renkli
kabuklarda görünür parlaklık ile renk tonunu korur.

Temalar birinci sınıf yapılardır: bir `Theme`, ham renkler yerine anlamsal
stil rollerini (`surface`, `surface_dim`, `primary`, `secondary`, `error`,
`warning`, `success`, `info`, `text`, `text_muted`, `selection`, `cursor` ve
kenarlık rolleri) atar; bu sayede bir uygulama her bileşene tek tek
dokunmadan çalışma zamanında temayı değiştirerek koyu↔açık geçişi yapabilir.

## Katman 3 — Çizim (Rendering) {#layer-3-rendering}

Modül: `core.term.render`

Çizim motoru çift arabelleklidir. Her karede:

1. Uygulama, bileşenleri `next: Buffer` içine çizer.
2. `flush_diff(writer, prev, next, profile)` terminali `prev`'den `next`'e geçirmek için en az sayıda kaçış dizisini yayınlar.
3. Arabellekler yer değiştirir; önceki `next`, yeni `prev` olur.

Fark (diff) algoritmasının üç hızlı yolu vardır:

* **Satır düzeyi atlama** — her iki arabellekte de eşit olan bir satır için hiç bayt yayınlanmaz.
* **Doğal ilerleme** — aynı satırdaki ardışık hücreler imleç hareketi gerektirmez.
* **CUF/CUB birleştirme** — herhangi bir yatay imleç sıçraması tek bir `ESC [ n C` / `ESC [ n D` dizisine dönüşür.

Tüm kare Mod 2026 senkronize çıktı (`begin_sync` / `end_sync`) ile sarmalanır;
böylece terminal ya eksiksiz yeni kareyi ya da eksiksiz önceki kareyi
gösterir — asla yarı bölünmüş bir ara durum oluşmaz.

## Katman 4 — Yerleşim (Layout) {#layer-4-layout}

Modül: `core.term.layout`

Her biri farklı bir soruna uygun üç yerleşim motoru:

* **`TermLayout` (`Layout`)** — bir dikdörtgeni `LayoutConstraint` (`Constraint`) kurallarına göre bölen 5 geçişli kısıt çözücüsü: `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. En hızlısıdır.
* **`FlexLayout`** — çok satırlı sarma (`FlexWrap`), `grow`, `shrink` ve `JustifyContent` / `AlignItems` / `AlignContent` hizalama modlarını içeren CSS Flexbox Seviye 1.
* **`GridLayout`** — `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` ve `Auto` (`Fr(1.0)` gibi boyutlandırılır) `GridTrack` varyantlarının yanı sıra sütun ve satır boşluklarını destekleyen CSS Grid Seviye 1.

`TermLayout.split` ve `FlexLayout.compute` bir `List<Rect>` döndürürken,
`GridLayout.compute` ise `cells[row][col]` şeklinde indekslenen iki boyutlu
bir `List<List<Rect>>` döndürür — hangi motorun hesapladığından bağımsız olarak
bileşenler düz `Rect` alanlarını tüketir.

## Katman 5 — Bileşenler (Widgets) {#layer-5-widgets}

Modül: `core.term.widget`

On dokuz yerleşik bileşenden on sekizi ya `Widget` (durumsuz —
`render(&self, area: Rect, buf: &mut Buffer)`) ya da `StatefulWidget` (ilişkili
bir `type State` ve `render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`
ile) protokolünü uygular; `TermSplit` (`core.term.widget.split`) ise doğrudan
`layout(...)` ve `render_divider(...)` işlevlerini sunar. Tam liste için
[bileşen dizinine](../widgets/overview.md) bakın.

## Katman 6 — Uygulama çatısı {#layer-6-app-framework}

Modül: `core.term.app`

Elm Mimarisi: `run` veya `run_async` tarafından sürülen `Model` (`type Msg`,
`update(&mut self, msg) -> Command<Self.Msg>`, `view(&self, frame: &mut Frame)`,
artı isteğe bağlı varsayılanlar `init`, `handle_event`, `subscriptions` ve
`on_quit`). Çalışma zamanı `Command` ve `Subscription` yapılarını değer
olarak yorumlar — etkin `AppPlan` düğümleri `noop_context()` aracılığıyla
kullanıcı arayüzü döngüsünde işbirlikçi biçimde adımlanırken `update` saf kalır.
`core.term.app` ayrıca etkileşimli
istemler (`confirm`, `select`, `input`, `multi_select`, `password`) ve OSC 133
anlamsal bölgeleri (`SemanticZone`, `write_semantic_zone`) sağlar.

Kapsamlı bir inceleme için [Verum'da Elm örüntüsü](./elm-pattern.md) sayfasına bakın.
