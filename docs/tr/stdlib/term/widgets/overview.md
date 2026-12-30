---
sidebar_position: 1
title: "Bileşen kataloğu"
description: "Her yerleşik bileşene (widget) tek bakışta genel görünüm ve her biri için en küçük örnek."
locale: "tr"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/tr/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "core.term.widget içindeki 19 yerleşik widget'ın kataloğu; 19 widget paketinden 18'i core-tests/term/widget/* içinde yorumlayıcı altında geçer, widget/canvas ise doğrulanmamış durumdadır ve yerel AOT denkliği ayrı olarak izlenir."
---

# Bileşen kataloğu {#widget-catalogue}

`core.term.widget` birleştirilebilir on dokuz bileşen (widget) sunar. On sekizi
`Widget` (durumsuz) veya `StatefulWidget` (ilişkili bir `State` türüyle)
protokolünü uygular; `TermSplit` ise `layout` aracılığıyla bölme
dikdörtgenlerini hesaplar ve `render_divider` aracılığıyla ayırıcısını çizer.
Dört tür ayrıca `core.term.widget` ve `core.term` içinde daha kısa yeniden dışa
aktarım takma adları taşır: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`) ve `TermSplit` (`Split`).

## Hızlı başlangıç {#quick-start}

Yuvarlatılmış bir `Block` çerçevesi ile stilli bir `Paragraph` bileşenini birleştirin ve bunları başsız bir `Buffer` içine çizin:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};
mount core.term.widget.{Block, BorderType, Borders, Line, Paragraph, Widget};

fn main() {
    let panel = Block.new()
        .title(" Logs ")
        .borders(Borders.ALL)
        .border_type(BorderType.Rounded)
        .style(Style.new().fg(Color.Cyan));
    let para = Paragraph.new()
        .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
        .block(panel);
    let mut buf = Buffer.new(30, 6);
    para.render(Rect.new(0, 0, 30, 6), &mut buf);
    assert_eq(buf.height(), 6);
    print("term widget overview ok");
}
```

## Kapsayıcılar ve çerçeveleme {#containers-framing}

### `Block` {#block}
Kenarlık + başlık + iç boşluk; evrensel çerçeveleme bileşeni.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Özel bir kenarlık için `border_type` yöntemine `BorderType.Custom { chars }`
geçirin. `chars` değerini, her kenar (`top`, `bottom`, `left`, `right`) ve
her köşe (`top_left`, `top_right`, `bottom_left`, `bottom_right`) için bir glif
içeren bir `BorderChars` kayıt türü (record) olarak oluşturun.

### `Split` {#split}
Etkileşimli bir ayırıcıya sahip iki bölme (yatay veya dikey). Boyutlandırma
`SplitState` üzerinde tutulur (`SplitState.ratio` veya `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Metin {#text}

### `Paragraph` {#paragraph}
`NoWrap`, `CharWrap` veya `WordWrap` seçenekleriyle stilli çok satırlı metin.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Listeler ve tablolar {#lists-tables}

`Model.view(&self, frame: &mut Frame)` içinde durumlu bileşenleri `frame.render_stateful_widget(widget, area, &mut state)` ile işleyin (veya birim testlerinde ve özel hatlarda doğrudan bağımsız bir `&mut Buffer` içine işleyin ya da `TermSplit.render_divider` gibi yardımcılar için `frame.buffer_mut()` ödünç alın).

### `SelectableList` {#selectablelist}
Kaydırılabilir tekli seçim listesi. `new` ve `highlight_symbol` sahiplenilmiş
değerler alır (`List<Line>` ve `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Sütun başına `LayoutConstraint` genişliklerine sahip yapılandırılmış satırlar.
Genişlikler bir kurucu argümanıdır — `.widths(…)` oluşturucu yöntemi yoktur —
ve satır türü `TableRow` (`Row` olarak yeniden dışa aktarılır) biçimindedir.

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Genişletme/daraltma, bağlayıcılar ve yol tabanlı seçim içeren iç içe öğeler.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Girdi {#input}

### `TextInput` {#textinput}
Seçim, geri al/yinele, pano, grafem imleci ve Emacs tuş atamalarına sahip tek
satırlık düzenleyici.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Satır dizisi depolamalı, satır numaralı ve sekme genişletmeli çok satırlı
düzenleyici.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
İsteğe bağlı artımlı aramaya sahip seçme bileşeni.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Alt menüler, kısayollar, devre dışı öğeler ve ayırıcılar içeren dikey menü.

```verum
Menu.new([
    MenuItem.new("New").shortcut("Ctrl+N"),
    MenuItem.new("Open").shortcut("Ctrl+O"),
    MenuItem.separator(),
    MenuItem.new("Export").submenu([
        MenuItem.new("JSON"),
        MenuItem.new("CSV"),
    ]),
])
```

### `Dialog` {#dialog}
Düğmeli kalıcı (modal) pencere.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## İlerleme ve geri bildirim {#progress-feedback}

### `Gauge` {#gauge}
Akıcı ilerleme çubuğu (8 alt hücre düzeyi ▏▎▍▌▋▊▉█). `TermGauge`, `Gauge`
olarak yeniden dışa aktarılır ve `.percent(Int)` ya da `.ratio(Float)` kabul
eder.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Kare tabanlı animasyon (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`,
ayrıca `Spinner.new` üzerinden `SpinnerFrames.dots_pulse()`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
`NotificationLevel` önem düzeyine sahip bildirim kutusu (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
İnce kaydırma göstergesi (dikey veya yatay).

```verum
// Yönelim kurucuyu seçer; `Scrollbar.new` yoktur ve
// `ScrollbarOrientation` iki varyanta sahiptir — Vertical ve Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Grafikler {#charts}

### `Sparkline` {#sparkline}
8 düzeyli Unicode bloklarını kullanan kompakt çubuk grafik.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Çubuk başına etiketler ve değerler içeren, dikey veya yatay gruplandırılmış
çubuklar.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Bir Braille hücresi 2×4 nokta, bir yarım blok hücresi 1×2 piksel ve bir blok
hücresi tek piksel tutar. Her dünya koordinatı aralığının her iki ucu da
görünürdür. En küçük x en soldaki piksele, en küçük y ise en alttaki piksele
eşlenir. Çizgiler her iki uç noktayı da içerir.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

VBC (Verum bayt kodu) yorumlayıcısında, bir şekle sahip olan bir tuvali
serbest bırakmak, şekil düşürüldüğünde `typed destruction lacks a concrete owned declaration`
hatasını bildirebilir.

## Gezinme {#navigation}

### `Tabs` {#tabs}
Ayırıcılı tek satırlık sekme çubuğu.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Her bileşendeki tüm kurucu, oluşturucu ve durum yöntemi imzaları için
[API referansı — bileşenler](../reference/api-widgets) sayfasına bakın.
