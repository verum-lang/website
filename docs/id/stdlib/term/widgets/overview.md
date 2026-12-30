---
sidebar_position: 1
title: "Katalog widget"
description: "Sekilas tentang setiap widget bawaan, disertai contoh minimal untuk masing-masing."
locale: "id"
canonicalId: "stdlib/term/widgets/overview"
canonicalSha256: "24daee6c05b0ee70"
slug: "/id/docs/stdlib/term/widgets/overview"
status: partial
status_detail: "Katalog 19 widget bawaan di core.term.widget; 18 dari 19 suite widget lulus di bawah interpreter dalam core-tests/term/widget/*, sementara widget/canvas masih belum terverifikasi dan paritas AOT native dilacak secara terpisah."
---

# Katalog widget {#widget-catalogue}

`core.term.widget` menyediakan sembilan belas widget yang dapat dikomposisikan. Delapan belas di antaranya mengimplementasikan
`Widget` (tanpa status) atau `StatefulWidget` (dengan tipe `State` terkait);
`TermSplit` menghitung persegi panjang panel melalui `layout` dan menggambar pembaginya melalui
`render_divider`. Empat tipe juga memiliki alias ekspor ulang yang lebih pendek dalam
`core.term.widget` dan `core.term`: `TextSpan` (`Span`), `TableRow` (`Row`),
`TermGauge` (`Gauge`), dan `TermSplit` (`Split`).

## Mulai cepat {#quick-start}

Gabungkan bingkai `Block` membulat dan `Paragraph` bergaya lalu render keduanya ke dalam `Buffer` headless:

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

## Kontainer & pembingkaian {#containers-framing}

### `Block` {#block}
Batas + judul + jarak dalam, widget pembingkaian universal.

```verum
Block.new()
    .title(" Logs ")
    .borders(Borders.ALL)
    .border_type(BorderType.Rounded)
    .style(Style.new().fg(Color.Cyan))
```

Untuk batas khusus, teruskan `BorderType.Custom { chars }` ke
`border_type`. Bangun `chars` sebagai rekaman `BorderChars` dengan sebuah glif untuk setiap
tepi (`top`, `bottom`, `left`, `right`) dan setiap sudut (`top_left`,
`top_right`, `bottom_left`, `bottom_right`).

### `Split` {#split}
Dua panel dengan pembagi interaktif (horizontal atau vertikal). Pengukuran berada pada
`SplitState` (`SplitState.ratio` atau `SplitState.fixed`).

```verum
let state = SplitState.ratio(0.3);
let (left, div, right) = TermSplit.horizontal().layout(area, &state);
TermSplit.horizontal().render_divider(div, buf, &state);
```

## Teks {#text}

### `Paragraph` {#paragraph}
Teks multibaris bergaya dengan `NoWrap`, `CharWrap`, atau `WordWrap`.

```verum
Paragraph.new()
    .text([Line.raw("First line"), Line.styled("Second", Style.new().bold())])
    .wrap(Wrap.WordWrap)          // NoWrap | WordWrap | CharWrap
    .alignment(Alignment.Center)
```

## Daftar & tabel {#lists-tables}

Di dalam `Model.view(&self, frame: &mut Frame)`, render widget berstatus dengan `frame.render_stateful_widget(widget, area, &mut state)` (atau render langsung ke `&mut Buffer` mandiri dalam pengujian unit dan pipeline kustom, atau pinjam `frame.buffer_mut()` untuk pembantu seperti `TermSplit.render_divider`).

### `SelectableList` {#selectablelist}
Daftar pilihan tunggal yang dapat digulir. `new` dan `highlight_symbol` menerima nilai milik sendiri
(`List<Line>` dan `Text`).

```verum
SelectableList.new(items)
    .block(Block.new().title("Files"))
    .highlight_style(Style.new().reversed())
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

### `Table` {#table}
Baris terstruktur dengan lebar `LayoutConstraint` per kolom. Lebar tersebut merupakan
argumen konstruktor — tidak ada pembangun `.widths(…)` — dan tipe barisnya
adalah `TableRow` (diekspor ulang sebagai `Row`).

```verum
Table.new(rows, [LayoutConstraint.Percentage(40),
                 LayoutConstraint.Percentage(60)])
    .header(TableRow.new(["Name", "Value"]))
    .highlight_spacing(HighlightSpacing.WhenSelected)
    .render(area, &mut buf, &mut state);
```

### `Tree<T>` {#tree}
Item bersarang dengan perluas/ciutkan, penghubung, dan pemilihan berbasis jalur.

```verum
Tree.new(items)
    .highlight_style(Style.new().bg(Color.Blue).fg(Color.White))
    .highlight_symbol("> ")
    .render(area, &mut buf, &mut state);
```

## Masukan {#input}

### `TextInput` {#textinput}
Editor satu baris dengan pemilihan, urungkan/ulangi, papan klip, kursor grafem, dan
pengikatan tombol Emacs.

```verum
TextInput.new()
    .block(Block.new().title("Search"))
    .placeholder("type here…")
    .render(area, &mut buf, &mut state);
```

### `TextArea` {#textarea}
Editor multibaris dengan penyimpanan larik baris, nomor baris, dan ekspansi tab.

```verum
TextArea.new()
    .line_numbers(true)
    .wrap(WrapMode.NoWrap)
    .render(area, &mut buf, &mut state);
```

### `Dropdown<T>` {#dropdown}
Widget pilihan dengan pencarian inkremental opsional.

```verum
Dropdown.new(items, |x| x.name.clone())
    .searchable(true)
    .max_visible(8)
    .render(area, &mut buf, &mut state);
```

### `Menu` {#menu}
Menu vertikal dengan submenu, pintasan, item nonaktif, dan pemisah.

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
Jendela modal dengan tombol.

```verum
Dialog.new("Save changes?")
    .buttons([DialogButton.new("Save"), DialogButton.new("Discard"), DialogButton.new("Cancel")])
```

## Progres & umpan balik {#progress-feedback}

### `Gauge` {#gauge}
Bilah progres halus (8 tingkat subsel ▏▎▍▌▋▊▉█). `TermGauge` diekspor ulang sebagai
`Gauge` dan menerima `.percent(Int)` maupun `.ratio(Float)`.

```verum
TermGauge.new().percent(state.progress).style(Style.new().fg(Color.Green))
```

### `Spinner` {#spinner}
Animasi berbasis bingkai (`dots`, `line`, `moon`, `earth`, `arrows`, `blocks`, serta
`SpinnerFrames.dots_pulse()` melalui `Spinner.new`).

```verum
Spinner.dots().label_text("Loading…").render(area, &mut buf, &mut state);
```

### `Notification` {#notification}
Notifikasi toast dengan tingkat keparahan `NotificationLevel` (`Info`, `Warning`, `Error`, `Success`).

```verum
Notification.success("Saved!").title("IO").width(40).render(area, buf);
```

### `Scrollbar` {#scrollbar}
Indikator gulir tipis (vertikal atau horizontal).

```verum
// Orientasi menentukan konstruktor; tidak ada `Scrollbar.new`, dan
// `ScrollbarOrientation` memiliki dua varian — Vertical dan Horizontal.
Scrollbar.vertical()
    .render(area, &mut buf, &mut state);
```

## Bagan {#charts}

### `Sparkline` {#sparkline}
Bagan batang ringkas menggunakan blok Unicode 8 tingkat.

```verum
Sparkline.new(data).bar_style(Style.new().fg(Color.Yellow))
```

### `BarChart` {#barchart}
Batang berkelompok dengan label dan nilai per batang, vertikal atau horizontal.

```verum
BarChart.new(groups).bar_width(4).group_gap(2).direction(Direction.Vertical)
```

### `Canvas` {#canvas}
Satu sel Braille menampung 2×4 titik, satu sel setengah-blok menampung 1×2 piksel, dan satu
sel blok menampung satu piksel. Kedua ujung setiap rentang koordinat dunia
terlihat. Nilai x minimum dipetakan ke piksel paling kiri dan nilai y minimum dipetakan ke
piksel paling bawah. Garis mencakup kedua titik ujungnya.

```verum
let node = Heap.new(LineShape.new(-2.0, 10.0, 2.0, 20.0, Color.Green));
Canvas.new().mode(CanvasMode.Block).x_bounds(-2.0, 2.0).y_bounds(10.0, 20.0)
    .paint(node as Heap<dyn Shape>)
```

Di interpreter VBC, pelepasan kanvas yang memiliki sebuah bentuk dapat melaporkan
`typed destruction lacks a concrete owned declaration` saat bentuk tersebut
dijatuhkan.

## Navigasi {#navigation}

### `Tabs` {#tabs}
Bilah tab satu baris dengan pemisah.

```verum
Tabs.new(["Overview", "Metrics", "Logs"]).select(1).divider(" | ")
```

---

Untuk tanda tangan lengkap konstruktor, pembangun, dan metode status di setiap widget,
lihat [Referensi API — widget](../reference/api-widgets).
