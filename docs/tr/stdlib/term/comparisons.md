---
sidebar_position: 6
title: Karşılaştırma
description: "core.term modülünün Ratatui, Textual, Ink ve Bubble Tea ile karşılaştırması."
locale: "tr"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/tr/docs/stdlib/term/comparisons"
---

# Diğer TUI çatılarıyla karşılaştırma {#comparison-with-other-tui-frameworks}

Verum'un TUI yığını, olgun seçeneklerin bulunduğu bir alana sonradan katılmıştır.
Bu seçeneklerin tümünden serbestçe esinlenir ve birkaç bilinçli tasarım tercihiyle
onlardan ayrılır.

## Bir bakışta {#at-a-glance}

| Özellik | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Mimari | TEA — Elm | Doğrudan mod (Immediate) | Reaktif / CSS | React + hooks | TEA — Elm |
| Çizim (Rendering) | Çift arabellek + fark (diff) + satır atlama + senkronize çıktı | Çift arabellek + fark | Fark + kirli bölgeler | VDOM farkı | Çift arabellek + fark |
| Yerleşim (Layout) | Kısıt + **Flex** + **Grid** | Yalnızca Kısıt | CSS Grid / Flex | Yoga flex | Lip Gloss ile elle |
| Bileşenler (Widgets) | 20 yerleşik | ~20 | ~40 | Ink UI üzerinden ~15 | Bubbles seti (~15) |
| Eşzamansız (Async) | Doğal `task(future)` | Kendinizin bağladığı `tokio` | `async def`, doğal | async/await | `tea.Cmd` = `func() Msg` |
| Abonelikler | Birinci sınıf `Subscription` | Elle | CSS izleyicileri, reaktif | `useEffect` | `tea.Sub` (yerini `Cmd` aldı) |
| İptal | Yapısal, otomatik | Elle | Otomatik | Elle | Elle |
| Unicode | Grafem farkındalıklı; ZWJ emoji, bayraklar | `unicode-width` üzerinden | Tam | Tam | `runewidth` |
| Fare | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafikler | Kitty + Sixel + iTerm2 + Braille geri dönüşü | Üçüncü parti üzerinden | Sınırlı | Yok | Yok |
| Pano | Yerleşik OSC 52 | Üçüncü parti üzerinden | `pyperclip` üzerinden | `clipboardy` | `clipboard-go` |
| Erişilebilirlik | OSC 133 bölgeleri | Yok | Kısmi | Yok | Yok |
| Renk profili | Otomatik algılama + CIELAB alt örnekleme | Otomatik algılama (basit) | CSS değişkenleri | Yalnızca Truecolor | Otomatik algılama |
| Test | Saf `update`, anlık görüntü `Buffer` | Sahte (mock) terminal | `pytest` anlık görüntüleri | `ink-testing-library` | Model testi |

## Verum'un daha iyi yaptığı noktalar {#what-verum-does-better}

* **Kutudan çıktığı haliyle grafikler.** Kitty + Sixel + iTerm + Braille geri
  dönüşü tek bir işlev çağrısıdır (`create_graphics_renderer(caps, writer)`).
* **Yapısal eşzamansızlık (async).** `task(future)` doğrudan `core.async`
  altyapısını destekleyen aynı çalışma zamanı üzerinde başlatılır; iptal
  otomatik olarak bağlanır.
* **Algısal renk uyarlaması.** CIELAB uzaklığı, 16 renkli kabuklarda doğru
  geri dönüş rengini verir; basit RGB uzaklığı (Ratatui, Bubble Tea) bunu
  sağlamaz.
* **Tam Flex + Grid.** Ratatui yalnızca `Constraint` sunar; Verum ise CSS
  Flex Seviye 1 ile birlikte `fr` birimleri ve `minmax()` destekli CSS Grid
  Seviye 1 içerir.
* **Uçtan uca güçlü tür güvenliği.** Verum'un `Command<Msg>` türü
  parametrelidir; Bubble Tea'deki karşılığı ise `interface{}` yükleri taşıyan
  `func() tea.Msg` şeklindedir.

## Textual'ın bugün daha fazlasını sunduğu alanlar {#what-textual-does-better-today}

* **Bildirimsel CSS.** Textual'ın TCSS'i terminale özel bir stil dilidir.
  Verum'un `Theme` + `Style` oluşturucusu onun ifade gücüne ulaşır, ancak
  statik temalar için daha açık kod gerektirir — bkz.
  [tema rehberi](./guides/styling-theming.md).
* **40+ bileşen (widget).** Textual'ın bileşen kütüphanesi sektördeki en
  geniş kütüphanedir. Verum 20 adet üretime hazır bileşenle gelir; eksik
  olanların çoğu (`DataTable`, `Switch`, `TabbedContent`, `Markdown`,
  `DirectoryTree`) mevcut ilkelerden 200 satırdan kısa sürede oluşturulabilir.
* **Web dağıtımı.** Textual uygulamaları `textual serve` aracılığıyla
  tarayıcıda çalıştırılabilir. Verum TUI uygulamalarının WASM + xterm.js
  üzerinden tarayıcıya dağıtımı henüz uygulanmamıştır.

## Ink/React tarzının daha iyi yaptığı noktalar {#what-ink-react-style-does-better}

* **Bileşen yeniden kullanımı.** React hook'ları, bileşen başına durumu
  bileşenler arasında paylaşmayı zahmetsiz hale getirir. Verum'un ilişkili
  bir `State` türüne sahip `StatefulWidget` yaklaşımı eşdeğerdir ancak daha
  fazla şablon kod gerektirir.

## Geçiş notları {#migration-notes}

* **Ratatui'den.** Çizim (rendering) katmanı (`Buffer`, `Frame`, `Widget`)
  neredeyse 1'e 1 aynıdır — `Cell`, `set_string`, `set_style`, `get_mut` — bu
  nedenle bileşenleri taşımak büyük ölçüde bir sözdizimi alıştırmasıdır.
  `app` katmanı farklıdır (doğrudan mod yerine TEA); ancak Ratatui
  uygulamanızda `tokio` + bir durum makinesi kullandıysanız zaten TEA'ya
  yarı yarıya yaklaşmışsınız demektir.
* **Bubble Tea'den.** Elm mimarisi birebir eşlenir.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. En büyük fark: Verum
  komutları `interface{}` değil, `Msg` ile türlendirilmiştir.
* **Textual'dan.** Reaktif öznitelikler `update` içinde açık `Msg`
  geçişlerine dönüşür. CSS kuralları çizim zamanında `Theme` + `Style`
  haline gelir. Zamanlayıcı izleyicileri `Subscription.interval` olur.
