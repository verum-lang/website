---
sidebar_position: 1
title: "Referensi API — widget"
description: "Referensi tanda tangan lengkap untuk setiap widget dalam core.term.widget."
locale: "id"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/id/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "18 dari 19 widget bawaan lulus di bawah interpreter dalam core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree}; widget/canvas masih belum terverifikasi dan paritas AOT native dilacak secara terpisah."
---

# Referensi API — widget {#api-reference-widgets}

Seluruh 19 struct widget beserta tipe statusnya berada di `core.term.widget` dan
diekspor ulang dari `core.term.widget.*` maupun modul akar
`core.term.*`. Empat tipe menggunakan alias yang lebih pendek dalam ekspor ulang tersebut sembari
tetap mempertahankan nama lengkapnya di submodul daun masing-masing: `TextSpan` (`Span`),
`TableRow` (`Row`), `TermGauge` (`Gauge`), dan `TermSplit` (`Split`).
Tipe konfigurasi pendamping yang dirujuk di bawah ini (`BorderChars`,
`ScrollbarOrientation`, `CanvasMode`, `Marker`, `Shape`, `SparkDirection`,
`BarSet`, `Pos`) diekspor dari `core.term.widget` dan bukan `core.term`.
`core.term.app` mengekspor kerangka kerja aplikasi
(`Model`, `Command`, `Subscription`, prompt, aksesibilitas) dan bukan
widget. Halaman ini merupakan referensi padat; untuk penjelasan terpandu lihat
[katalog widget](../widgets/overview.md).

## Mulai cepat {#quick-start}

Hitung persegi panjang dalam `Block` dan render `Paragraph` berbingkai ke dalam `Buffer` di luar layar:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Style};
mount core.term.widget.{Alignment, Block, Borders, Line, Paragraph, Widget};

fn main() {
    let block = Block.new()
        .title("Status")
        .title_alignment(Alignment.Center)
        .borders(Borders.ALL);
    let inner = block.inner(Rect.new(0, 0, 20, 5));
    assert_eq(inner.width(), 18);
    assert_eq(inner.height(), 3);
    let para = Paragraph.new()
        .text([Line.raw("Ready")])
        .block(block)
        .style(Style.new());
    let mut buf = Buffer.new(20, 5);
    para.render(Rect.new(0, 0, 20, 5), &mut buf);
    assert_eq(buf.width(), 20);
    print(f"term widgets ok: inner={inner.width()}x{inner.height()}");
}
```

## Protokol {#protocols}

```verum
public type Widget is protocol {
    fn render(&self, area: Rect, buf: &mut Buffer);
};

public type StatefulWidget is protocol {
    type State;
    fn render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State);
};

public type Styled is protocol {
    fn style(self, style: Style) -> Self;
};
```

## `Block` {#block}

`Block` mengimplementasikan `Widget` dan `Styled`. Metode pembangun mengonsumsi `self` berdasarkan
nilai dan mengembalikan `Block`; `inner` meminjam `&self`.

```verum
public type BorderType is
    | None
    | Plain
    | Rounded
    | Double
    | Thick
    | Custom { public chars: BorderChars };

public type Alignment is Left | Center | Right;
```

| Metode | Efek |
| --- | --- |
| `Block.new() -> Block` | Membuat blok dengan `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left`, dan `Margin.ZERO` |
| `.title(self, title: Text) -> Block` | Mengatur judul batas atas |
| `.title_alignment(self, align: Alignment) -> Block` | Menyelaraskan judul (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Memilih sisi batas (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL`, atau `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Memilih glif garis batas (`None`, `Plain`, `Rounded`, `Double`, `Thick`, atau `Custom`) |
| `.border_style(self, style: Style) -> Block` | Mengatur gaya yang diterapkan pada glif batas dan judul |
| `.style(self, style: Style) -> Block` | Mengatur gaya pengisian latar belakang/konten (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | Memberi jarak dalam konten dengan `Margin` |
| `.inner(&self, area: Rect) -> Rect` | Menghitung area dalam yang tersisa setelah batas dan jarak dalam |

## `Paragraph` {#paragraph}

`Paragraph` mengimplementasikan `Widget` dan `Styled`. `TextSpan` diekspor ulang sebagai
`Span` dari `core.term.widget` dan `core.term`.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Metode | Efek |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Membuat paragraf kosong (`Wrap.NoWrap`, `Alignment.Left`, gulir `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Mengatur baris yang ditampilkan |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Memilih mode pembungkusan (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Mengatur perataan baris horizontal |
| `.block(self, block: Block) -> Paragraph` | Membungkus paragraf dalam sebuah `Block` |
| `.style(self, style: Style) -> Paragraph` | Mengatur gaya dasar (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Mengatur `(horizontal_offset, vertical_offset)` dalam sel/baris |

Bangun baris dari segmen bergaya dengan `Line.from(spans)`, `Line.raw(text)`, atau
`Line.styled(text, style)`, atau rangkai dua nilai `TextSpan` dengan
`first.then(second)`. Gunakan metode berikut untuk memeriksa span dan baris:

| Metode | Hasil |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Membangun segmen tanpa gaya |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Membangun segmen bergaya |
| `span.content(&self) -> &Text` | Referensi bersama ke `Text` milik segmen |
| `span.style(&self) -> Style` | Salinan `Style` milik segmen |
| `span.width(&self) -> Int` | Lebar tampilan dalam kolom terminal |
| `line.spans(&self) -> &[TextSpan]` | Irisan baca-saja dari segmen dalam urutan tampilan |
| `line.width(&self) -> Int` | Total lebar tampilan di seluruh span |

## `SelectableList` {#selectablelist}

`SelectableList` mengimplementasikan `Styled` dan `StatefulWidget` dengan
`type State = ListState`. Baik `new` maupun `highlight_symbol` menerima nilai milik sendiri
(`List<Line>` dan `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Metode | Efek |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Membuat daftar dari item `Line` milik sendiri (simbol bawaan `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Membungkus daftar dalam sebuah `Block` |
| `.style(self, style: Style) -> SelectableList` | Mengatur gaya dasar (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Mengatur gaya untuk baris yang dipilih |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Mengatur prefiks yang digambar sebelum baris yang dipilih |
| `ListState.new() -> ListState` | Membuat status belum terpilih pada offset `0` |
| `ListState.with_selected(idx: Int) -> ListState` | Membuat status dengan item `idx` terpilih |
| `state.next(&mut self, total: Int)` | Memajukan pilihan satu langkah, melingkar dari `total - 1` ke `0` |
| `state.previous(&mut self, total: Int)` | Memindahkan pilihan ke atas satu langkah, melingkar dari `0` ke `total - 1` |
| `state.unselect(&mut self)` | Mengosongkan `selected` menjadi `Maybe.None` |

## `Table` {#table}

Lebar kolom merupakan argumen konstruktor — tidak ada pembangun `.widths(...)`.
`TableRow` diekspor ulang sebagai `Row` dari `core.term.widget` dan `core.term`;
`TableRow.new` menerima nilai `Text` sel, dan `TableCell` merepresentasikan sel yang
diberi gaya secara individual. `Table` mengimplementasikan `StatefulWidget` dengan
`type State = TableState`.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Metode | Efek |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Membuat tabel dengan daftar baris dan batasan kolom |
| `.header(self, row: TableRow) -> Table` | Mengatur baris header opsional |
| `.footer(self, row: TableRow) -> Table` | Mengatur baris footer opsional |
| `.block(self, block: Block) -> Table` | Membungkus tabel dalam sebuah `Block` |
| `.style(self, style: Style) -> Table` | Mengatur gaya dasar tabel |
| `.highlight_style(self, style: Style) -> Table` | Mengatur gaya yang diterapkan pada baris yang dipilih |
| `.highlight_symbol(self, sym: Text) -> Table` | Mengatur prefiks untuk baris yang dipilih |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Mengontrol reservasi kolom sorotan |
| `.column_spacing(self, spacing: Int) -> Table` | Mengatur celah sel antarkolom (bawaan `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Membangun baris tanpa gaya dari string teks |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Membangun baris bergaya seragam |
| `row.height(self, h: Int) -> TableRow` | Mengatur tinggi baris dalam satuan baris (bawaan `1`) |
| `row.style(self, s: Style) -> TableRow` | Mengatur gaya baris |
| `row.bottom_margin(self, m: Int) -> TableRow` | Mengatur celah di bawah baris (bawaan `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Membuat sel polos |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Membuat sel bergaya |
| `TableCell.from_line(line: Line) -> TableCell` | Membuat sel dari `Line` yang sudah ada |
| `TableState.new() -> TableState` | Membuat status tabel belum terpilih |
| `TableState.with_selected(idx: Int) -> TableState` | Membuat status tabel dengan baris `idx` terpilih |
| `state.select(&mut self, index: Maybe<Int>)` | Mengatur atau menghapus baris yang dipilih |
| `state.next(&mut self, total: Int)` | Bergerak ke bawah, dibatasi pada `total - 1` |
| `state.previous(&mut self)` | Bergerak ke atas, dibatasi pada `0` |
| `state.first(&mut self)` | Melompat ke baris `0` |
| `state.last(&mut self, total: Int)` | Melompat ke baris `(total - 1).max(0)` |

## `TextInput` {#textinput}

`TextInput` mengimplementasikan `Styled` dan `StatefulWidget` dengan
`type State = TextInputState`. Baik `TextInputState.new()` maupun
`TextInputState.with_value(value)` merupakan konstruktor terkait.

| Metode | Efek |
| --- | --- |
| `TextInput.new() -> TextInput` | Membuat input teks satu baris |
| `.block(self, block: Block) -> TextInput` | Membungkus input dalam sebuah `Block` |
| `.style(self, style: Style) -> TextInput` | Mengatur gaya dasar (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Mengatur teks yang ditampilkan saat nilai kosong |
| `.placeholder_style(self, style: Style) -> TextInput` | Mengatur gaya placeholder |
| `.cursor_style(self, style: Style) -> TextInput` | Mengatur gaya sel kursor |
| `.selection_style(self, style: Style) -> TextInput` | Mengatur gaya sorotan pilihan |
| `.mask(self, ch: Char) -> TextInput` | Menutupi setiap grafem dengan `ch` (mis. untuk kata sandi) |
| `TextInputState.new() -> TextInputState` | Membuat status editor kosong (batas urungkan bawaan `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | Membuat status yang diinisialisasi dengan `value`, kursor di akhir |
| `state.history_cap(self, cap: Int) -> TextInputState` | Mengatur maksimum cuplikan urungkan yang disimpan (dibatasi `>= 1`) |
| `state.has_selection(&self) -> Bool` | Mengembalikan `true` bila jangkar berbeda dari kursor |
| `state.selection_range(&self) -> (Int, Int)` | Mengembalikan offset byte terurut `(start, end)` |
| `state.selected_text(&self) -> Text` | Mengembalikan substring terpilih (kosong jika tidak ada) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Memilih seluruh teks atau menciutkan pilihan ke kursor |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Melangkah mundur atau maju dalam riwayat suntingan |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | Menyisipkan pada kursor (menggantikan pilihan aktif jika ada) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Menghapus satu grafem sebelum atau sesudah kursor (atau pilihan) |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | Menghapus kata sebelum atau sesudah kursor |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | Memotong dari kursor ke akhir atau awal baris |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Menghapus pilihan atau mengosongkan seluruh buffer |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | Menggerakkan kursor; memperluas pilihan saat `extend_selection` bernilai `true` |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Pembantu papan klip tingkat widget |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Menyalurkan pengikatan Emacs/readline standar; mengembalikan `true` jika ditangani |

Pengikatan tombol bawaan (melalui `handle_key`):

| Tombol | Aksi |
|---|---|
| Ctrl+A / Home | Awal baris |
| Ctrl+E / End | Akhir baris |
| Ctrl+B / ← | Satu grafem ke kiri |
| Ctrl+F / → | Satu grafem ke kanan |
| Alt+B / Ctrl+← | Satu kata ke kiri |
| Alt+F / Ctrl+→ | Satu kata ke kanan |
| Ctrl+K | Hapus hingga akhir |
| Ctrl+U | Hapus hingga awal |
| Ctrl+W / Ctrl+Backspace | Hapus kata ke belakang |
| Alt+D / Ctrl+Delete | Hapus kata ke depan |
| Ctrl+H / Backspace | Hapus ke belakang |
| Ctrl+D / Delete | Hapus ke depan |
| Ctrl+Z | Urungkan |
| Ctrl+Y | Ulangi |
| Shift+panah | Perluas pilihan |

## `TextArea` {#textarea}

`TextArea` mengimplementasikan `Styled` dan `StatefulWidget` dengan
`type State = TextAreaState`. `TextAreaState.new()` dan
`TextAreaState.from_text(text)` merupakan konstruktor terkait.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Metode: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Metode | Efek |
| --- | --- |
| `TextArea.new() -> TextArea` | Membuat editor multibaris (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Membungkus editor dalam sebuah `Block` |
| `.style(self, st: Style) -> TextArea` | Mengatur gaya dasar (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | Mengatur gaya sel kursor |
| `.selection_style(self, s: Style) -> TextArea` | Mengatur gaya sorotan pilihan |
| `.line_numbers(self, on: Bool) -> TextArea` | Mengaktifkan/menonaktifkan jalur nomor baris |
| `.line_number_style(self, s: Style) -> TextArea` | Mengatur gaya jalur nomor baris |
| `.wrap(self, w: WrapMode) -> TextArea` | Mengatur mode pembungkusan tampilan |
| `.tab_width(self, n: Int) -> TextArea` | Mengatur jumlah spasi yang dirender per tab (dibatasi `>= 1`) |
| `TextAreaState.new() -> TextAreaState` | Membuat status satu baris kosong |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | Memecah `text` pada `'\n'` dan menempatkan kursor di akhir |
| `state.to_text(&self) -> Text` | Menggabungkan baris dengan `"\n"` |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Memeriksa status pilihan dan posisi terurut `(start, end)` |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Memilih seluruh dokumen atau menciutkan pilihan |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Melangkah di riwayat suntingan (dibatasi hingga `64` cuplikan) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | Menyisipkan teks atau memecah baris pada kursor |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Menghapus grafem, menggabungkan baris, atau menghapus pilihan |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | Menggerakkan kursor dengan perluasan pilihan opsional |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Pembantu papan klip untuk satu atau beberapa baris |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Menangani navigasi, penyuntingan, Enter, Tab, Ctrl+A/E/Z/Y, dan Ctrl+Home/End |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>` mengimplementasikan `Styled` dan `StatefulWidget` dengan
`type State = DropdownState`. `DropdownState.new()` dan
`DropdownState.with_selected(idx)` merupakan konstruktor terkait.

| Metode | Efek |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Membuat widget pilihan dengan daftar item dan pemformat label |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Mengatur teks yang ditampilkan bila tidak ada item terpilih (bawaan `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Mengatur `Block` opsional di sekitar header tertutup |
| `.open_block(self, b: Block) -> Dropdown<T>` | Mengatur `Block` di sekitar daftar sembulan terbuka |
| `.style(self, st: Style) -> Dropdown<T>` | Mengatur gaya dasar (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Mengatur gaya item sembulan yang disorot |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Mengatur gaya indikator chevron buka/tutup |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Mengatur gaya placeholder |
| `.search_style(self, s: Style) -> Dropdown<T>` | Mengatur gaya prompt pencarian inkremental |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Mengatur jumlah baris sembulan yang terlihat (bawaan `8`, dibatasi `>= 1`) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Mengaktifkan/menonaktifkan penyaringan substring tanpa peka huruf besar/kecil |
| `DropdownState.new() -> DropdownState` | Membuat status dropdown tertutup dan belum terpilih |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | Membuat status tertutup dengan item `idx` sudah terpilih sebelumnya |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Membuka atau menutup sembulan (menutup akan menghapus teks pencarian) |
| `state.selected_index(&self) -> Maybe<Int>` | Mengembalikan indeks item terpilih di dalam `items` |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Menangani Enter/Space/Escape/panah/PageUp/PageDown/Home/End dan masukan pencarian |

## `TermSplit` {#termsplit}

`TermSplit` diekspor ulang sebagai `Split` dari `core.term.widget` dan `core.term`.
Alih-alih mengimplementasikan `Widget` secara langsung, tipe ini menghitung persegi panjang panel dengan
`layout` dan menggambar pemisah dengan `render_divider`. Pengukuran panel berada di
`SplitState` (`SplitState.ratio` atau `SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Metode | Efek |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Panel kiri/kanan dipisahkan oleh pembagi vertikal (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Panel atas/bawah dipisahkan oleh pembagi horizontal |
| `.divider_style(self, s: Style) -> TermSplit` | Mengatur gaya pembagi saat diam |
| `.dragging_style(self, s: Style) -> TermSplit` | Mengatur gaya pembagi saat diseret |
| `.show_divider(self, on: Bool) -> TermSplit` | Menampilkan atau menyembunyikan pembagi |
| `.divider_width(self, w: Int) -> TermSplit` | Mengatur ketebalan pembagi dalam sel (bawaan `1`, dibatasi `>= 0`) |
| `.min_first(self, n: Int) -> TermSplit` | Mengatur ukuran minimum panel pertama |
| `.min_second(self, n: Int) -> TermSplit` | Mengatur ukuran minimum panel kedua |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | Menghitung persegi panjang `(first_pane, divider, second_pane)` |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Menggambar pembagi ke dalam persegi panjang pembagi |
| `SplitState.ratio(r: Float) -> SplitState` | Menginisialisasi rasio panel pertama yang dibatasi pada `[0.0, 1.0]` |
| `SplitState.fixed(n: Int) -> SplitState` | Menginisialisasi jumlah sel tetap panel pertama (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Menyesuaikan posisi pembagi sebesar `delta` sel dalam batas |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Beralih mode pengukuran dan nilai |
| `state.focus_next(&mut self)` | Mengganti `focused_pane` antara `0` dan `1` |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Menangani pengubahan ukuran `Ctrl+Arrow` sepanjang sumbu pemisah |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Melacak seretan tombol kiri pada pembagi |

## Widget lainnya {#other-widgets}

Widget selebihnya didokumentasikan dengan contoh dalam
[katalog widget](../widgets/overview.md). Masing-masing mengimplementasikan `Widget` atau
`StatefulWidget`; konstruktor dan metode konfigurasi utamanya adalah:

| Widget | Protokol | Konstruktor & catatan |
| --- | --- | --- |
| `TermGauge` (diekspor ulang sebagai `Gauge`) | `Widget` | `TermGauge.new()` — rangkai `.ratio(Float)` atau `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` atau `Tabs.from_lines(titles: List<Line>)` — rangkai `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` atau `Scrollbar.horizontal()` (tidak ada `Scrollbar.new`); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — rangkai `.mode(CanvasMode)` (mode penyaluran yang digunakan oleh `render`), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` (catatan: `.marker(Marker)` disimpan tetapi saat ini diabaikan oleh `render`) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` atau `Sparkline.empty()` — rangkai `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` atau `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` atau `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` atau `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` atau `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` atau singkatan `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (tidak ada `Notification.new`) |
