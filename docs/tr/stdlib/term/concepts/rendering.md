---
sidebar_position: 4
title: Çizim (Rendering)
description: "Hücreler, arabellekler, fark (diff), senkronize çıktı — bir çerçevenin terminal baytlarına dönüşümü."
locale: "tr"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/tr/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "core.term.render için kavramsal kılavuz; core-tests/term/render/viewport ve ekransız (headless) Buffer bileşen işlemesi yorumlayıcı altında geçer (partial), core-tests/term/render/{diff, graphics} ise doğrulanmamış durumdadır."
---

# Çizim (Rendering) {#rendering}

`Frame`, bir `Buffer` üzerine yalnızca yazılabilir (write-only) bir görünümdür.
`Buffer`, `y * width + x` ile indekslenen düz bir `List<RenderCell>` yapısıdır
(`core.term.render`, `RenderCell` türünü `Cell` olarak da yeniden dışa aktarır).
Her hücre genişletilmiş bir grafem kümesi (UTF-8 metin) ile birlikte kendi
`Style` değerini saklar.

```verum
public type RenderCell is {
    grapheme: Text,    // UAX #29 genişletilmiş kümesi, örn. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // geniş bir kümenin ikinci hücresi
};
```

## Hızlı başlangıç {#quick-start}

Başsız bir `Buffer` ayırın, hücre koordinatlarına stilli metin yazın ve sınırları doğrulayın:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Çift arabellekleme {#double-buffering}

`Terminal` iki arabelleğe sahiptir:

```mermaid
flowchart LR
    V[model.view] -->|yaz| Next[next: Buffer]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T["Terminal baytları"]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev[prev: Buffer]
```

* `model.view(frame)` işlevi `next` arabelleğini doldurur.
* `flush_diff`, `prev` ve `next` üzerinde hücre hücre ilerler ve gerçek
  terminalde `prev → next` geçişini sağlamak için en az sayıda kaçış
  dizisi yayınlar.
* Arabellekler yer değiştirir; eski `next`, yeni `prev` olur.

Doğrudan çizim yapan bir model için, çizim arabelleğini temizlemek ve terminal
yeniden boyutlandırmalarını almak üzere `terminal.begin_frame()?` çağırın.
`terminal.frame_mut()` değerini görünüme geçirin, ardından değişiklikleri
yazmak ve istenen imleç konumunu uygulamak için `terminal.present()?`
çağırın. `terminal.draw(callback)` aynı üç adımı gerçekleştirir.

`terminal.init()?` sonrasında imleci geri yüklemek, alternatif ekrandan çıkmak
ve özgün girdi ayarlarını geri yüklemek için `terminal.restore()` çağırın.
Geri yükleme edinilen her adımı dener ve ilk G/Ç hatasını döndürür. Bir
hatadan sonra yeniden deneyebilirsiniz. Başarılı bir geri yüklemeyi
tekrarlamak terminal çıktısı üretmez.

## Fark (Diff) algoritması {#diff-algorithm}

`flush_diff` üç hızlı yola sahiptir:

| Hızlı yol | Tetikleyici | Yayınlanan baytlar |
|---|---|---|
| **Satır atlama** | Tüm satır `prev` ve `next` içinde eşit | 0 |
| **Doğal ilerleme** | Sonraki hücre `(cursor_x + 1, cursor_y)` | 0 (yalnızca hücre) |
| **Tek CUF/CUB** | Hareket aynı satır içinde yatay | `ESC [ n C` veya `ESC [ n D` |
| Geri dönüş (Fallback) | Diğer tüm hareketler | mutlak `CUP (y;x)` |

Stil geçişleri birleştirilir: aynı stile sahip ardışık hücreler tek bir
SGR dizisini paylaşır. Bir değiştirici *temizlendiğinde* (örneğin kalından
kalın olmayana geçerken), algoritma sıfırlamak için `CSI 0 m` yayınlar ve
ardından hedef stili yeniden kurar — çoğu terminalde tek baytlık bir
"kalınlığı kaldır" SGR dizisi yoktur.

## Senkronize çıktı (Mod 2026) {#synchronized-output-mode-2026}

Tüm kare şu şekilde sarmalanır:

```
ESC [ ? 2026 h   (senkronize güncellemeyi başlat)
 … tüm fark …
ESC [ ? 2026 l   (bitir)
```

Uyumlu terminaller tüm diziyi arabelleğe alır ve ya atomik olarak uygular ya da
eski karede kalır — görüntü yırtılması (tearing) olmaz. Uyumsuz terminaller
DECSET/DECRST özel mod dizisini (`?2026h` / `?2026l`) yok sayar ve sanki yokmuş gibi çizer.

## Hücre genişlikleri (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (`Cell.width()` olarak da erişilebilir), UAX #11 + UTS #51
standardını yaklaşık olarak uygulayan `grapheme_width()` tarafından hesaplanır:

* **0 sütun** — birleştirici işaretler (Mn/Me, pek çok yazı sistemi), ZWJ,
  varyasyon seçiciler, BiDi biçim karakterleri, yumuşak tire.
* **2 sütun** — Doğu Asya Geniş / Tam Genişlik (East Asian Wide / Fullwidth),
  CJK Birleşik İdeograflar, Hangul Heceleri, Extended_Pictographic.
* **emoji sunum geçersiz kılması** — piktografik bir taban + `U+FE0F` (VS16)
  2 sütuna zorlanır; piktografik + `U+FE0E` (VS15) ise 1 sütuna düşer.
* **bayraklar** — kümede bitişik iki Bölgesel Gösterge Sembolü birlikte
  2 sütun olarak çizilir.

Geniş kümeler iki bitişik hücre kaplar; fark çizicisinin (diff renderer)
başıboş bir yarım glif yayınlamaması için ikinci hücre `skip` olarak işaretlenir.

## Görünüm alanı (Viewport) modları {#viewport-modes}

```verum
// `core.term.render` tarafından `Viewport` olarak yeniden dışa aktarılır (`RenderViewport` takma adı)
public type Viewport is
    | Fullscreen                       // tüm terminali devral
    | Inline { public height: Int }    // son `height` satır, üstte geri kaydırma (scrollback)
    | Fixed { public area: Rect };     // gömme için açık dikdörtgen
```

`core.term.render.viewport`, tam ekran, satır içi ve sabit bölge çizim
geometrisini modellemek için `Viewport` (`RenderViewport`) türünü tanımlar.
Şu anda `Terminal.new()` her zaman `Fullscreen` ile başlar ve
`Terminal.enter()` koşulsuz olarak alternatif ekrana girer; satır içi ve sabit
bölge oturumları doğrudan `RawTerminal` ile `Buffer` / `flush_diff` üzerinden
yönetilmelidir.

## Grafik protokolleri {#graphics-protocols}

Modül: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` otomatik olarak seçer:

1. **Kitty grafik protokolü** (base64 APC, tercih edilen)
2. **Sixel** yalnızca RGB24 piksellerini kabul eder. Diğer biçimler, çizici bir denetim dizisi yazmadan önce `IoErrorKind.Unsupported` döndürür.
3. **iTerm2 satır içi görseller** (OSC 1337)
4. **Braille geri dönüşü** (U+2800..U+28FF, her yerde çalışır)

## Başarım ayarları {#performance-knobs}

* **Bellek ayırmalar.** `Buffer.new(w, h)`, `w * h` boyutunda tek bir
  `List<RenderCell>` ayırır; yeniden boyutlandırma nadirdir. Her karede
  tek kullanımlık `Buffer`'lar oluşturmaktan kaçının — çerçevenin
  arabelleğini yerinde (in place) değiştirin.
* **Stil yama sırası.** `buf.set_style(rect, style)` her hücreyi yamalar;
  ikinci geçişi atlamak için hedef stili doğrudan `Buffer.set_string` ve
  `RenderCell.set_char` işlevlerine geçirmeyi tercih edin.
* **Satır atlama duyarlılığı.** Uygulamanız her karede her şeyi birebir
  yeniden çiziyorsa, satır düzeyi hızlı yol hiç bayt yayınlanmamasını ve
  döngünün tüm kare bütçesi boyunca `poll` içinde beklemesini sağlar.
