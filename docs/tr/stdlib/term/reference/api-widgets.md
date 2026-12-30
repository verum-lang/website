---
sidebar_position: 1
title: "API referansı — bileşenler"
description: "core.term.widget içindeki her bileşen (widget) için eksiksiz imza referansı."
locale: "tr"
canonicalId: "stdlib/term/reference/api-widgets"
canonicalSha256: "8cef2bd2f2e751ec"
slug: "/tr/docs/stdlib/term/reference/api-widgets"
status: partial
status_detail: "19 yerleşik widget'tan 18'i core-tests/term/widget/{barchart, block, dialog, dropdown, gauge, input, list, menu, notification, paragraph, scrollbar, sparkline, spinner, split, table, tabs, textarea, tree} içinde yorumlayıcı altında geçer; widget/canvas doğrulanmamış durumdadır ve yerel AOT denkliği ayrı olarak izlenir."
---

# API referansı — bileşenler {#api-reference-widgets}

19 bileşen (widget) yapısının tamamı ve bunların durum türleri
`core.term.widget` içinde yer alır ve hem `core.term.widget.*` hem de kök
modül `core.term.*` üzerinden yeniden dışa aktarılır. Dört tür, kendi yaprak
alt modüllerinde tam adlarını korurken bu yeniden dışa aktarımlarda daha kısa
takma adlar kullanır: `TextSpan` (`Span`), `TableRow` (`Row`), `TermGauge`
(`Gauge`) ve `TermSplit` (`Split`). Aşağıda başvurulan eşlikçi yapılandırma
türleri (`BorderChars`, `ScrollbarOrientation`, `CanvasMode`, `Marker`,
`Shape`, `SparkDirection`, `BarSet`, `Pos`), `core.term` yerine
`core.term.widget` üzerinden dışa aktarılır. `core.term.app` ise bileşenler
yerine uygulama çerçevesini (`Model`, `Command`, `Subscription`, istemler,
erişilebilirlik) dışa aktarır. Bu sayfa yoğun bir başvuru kaynağıdır;
rehberli açıklamalar için [bileşen kataloğuna](../widgets/overview.md)
bakın.

## Hızlı başlangıç {#quick-start}

Bir `Block` iç dikdörtgenini hesaplayın ve çerçeveli bir `Paragraph` bileşenini ekran dışı bir `Buffer` içine çizin:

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

## Protokoller {#protocols}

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

`Block`, `Widget` ve `Styled` protokollerini uygular. Kurucu yöntemler `self`
değerini değer olarak tüketir ve `Block` döndürür; `inner` ise `&self`
ödünç alır.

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

| Yöntem | Etki |
| --- | --- |
| `Block.new() -> Block` | `Borders.NONE`, `BorderType.Rounded`, `Alignment.Left` ve `Margin.ZERO` ile bir blok oluşturur |
| `.title(self, title: Text) -> Block` | Üst kenarlık başlığını ayarlar |
| `.title_alignment(self, align: Alignment) -> Block` | Başlığı hizalar (`Left`, `Center`, `Right`) |
| `.borders(self, borders: Borders) -> Block` | Kenarlık kenarlarını seçer (`NONE`, `TOP`, `RIGHT`, `BOTTOM`, `LEFT`, `ALL` veya `.union(other)`) |
| `.border_type(self, bt: BorderType) -> Block` | Kenarlık çizgi gliflerini seçer (`None`, `Plain`, `Rounded`, `Double`, `Thick` veya `Custom`) |
| `.border_style(self, style: Style) -> Block` | Kenarlık gliflerine ve başlığa uygulanan stili ayarlar |
| `.style(self, style: Style) -> Block` | Arka plan/içerik dolgu stilini ayarlar (`Styled`) |
| `.padding(self, padding: Margin) -> Block` | İç içeriği bir `Margin` ile içeri çeker |
| `.inner(&self, area: Rect) -> Rect` | Kenarlıklar ve iç boşluktan sonra kalan iç alanı hesaplar |

## `Paragraph` {#paragraph}

`Paragraph`, `Widget` ve `Styled` protokollerini uygular. `TextSpan`,
`core.term.widget` ve `core.term` üzerinden `Span` olarak yeniden dışa aktarılır.

```verum
public type Wrap is
    | NoWrap
    | WordWrap
    | CharWrap;
```

| Yöntem | Etki |
| --- | --- |
| `Paragraph.new() -> Paragraph` | Boş bir paragraf oluşturur (`Wrap.NoWrap`, `Alignment.Left`, kaydırma `(0, 0)`) |
| `.text(self, text: List<Line>) -> Paragraph` | Görüntülenen satırları ayarlar |
| `.wrap(self, wrap: Wrap) -> Paragraph` | Satır kaydırma kipini seçer (`NoWrap`, `WordWrap`, `CharWrap`) |
| `.alignment(self, alignment: Alignment) -> Paragraph` | Yatay satır hizalamasını ayarlar |
| `.block(self, block: Block) -> Paragraph` | Paragrafı bir `Block` içine sarar |
| `.style(self, style: Style) -> Paragraph` | Temel stili ayarlar (`Styled`) |
| `.scroll(self, scroll: (Int, Int)) -> Paragraph` | Hücre/satır cinsinden `(horizontal_offset, vertical_offset)` değerini ayarlar |

Stilli metin parçalarından bir satırı `Line.from(spans)`, `Line.raw(text)`
veya `Line.styled(text, style)` ile oluşturun ya da iki `TextSpan` değerini
`first.then(second)` ile zincirleyin. Parçaları ve satırları incelemek için
aşağıdaki yöntemleri kullanın:

| Yöntem | Sonuç |
| --- | --- |
| `TextSpan.raw(content: Text) -> TextSpan` | Stilsiz bir parça oluşturur |
| `TextSpan.styled(content: Text, style: Style) -> TextSpan` | Stilli bir parça oluşturur |
| `span.content(&self) -> &Text` | Parçanın `Text` değerine paylaşımlı referans |
| `span.style(&self) -> Style` | Parçanın `Style` kopyası |
| `span.width(&self) -> Int` | Terminal sütunları cinsinden görüntüleme genişliği |
| `line.spans(&self) -> &[TextSpan]` | Görüntüleme sırasıyla parçaların salt okunur dilimi |
| `line.width(&self) -> Int` | Tüm parçalar genelindeki toplam görüntüleme genişliği |

## `SelectableList` {#selectablelist}

`SelectableList`, `Styled` protokolünü ve `type State = ListState` ile
`StatefulWidget` protokolünü uygular. Hem `new` hem de `highlight_symbol`
sahiplenilmiş değerler alır (`List<Line>` ve `Text`).

```verum
public type ListState is {
    public selected: Maybe<Int>,
    public offset: Int,
};
```

| Yöntem | Etki |
| --- | --- |
| `SelectableList.new(items: List<Line>) -> SelectableList` | Sahiplenilmiş `Line` öğelerinden bir liste oluşturur (varsayılan sembol `">> "`) |
| `.block(self, block: Block) -> SelectableList` | Listeyi bir `Block` içine sarar |
| `.style(self, style: Style) -> SelectableList` | Temel stili ayarlar (`Styled`) |
| `.highlight_style(self, style: Style) -> SelectableList` | Seçili satırın stilini ayarlar |
| `.highlight_symbol(self, symbol: Text) -> SelectableList` | Seçili satırın önüne çizilen ön eki ayarlar |
| `ListState.new() -> ListState` | `0` kaydırma konumuyla seçimsiz durum oluşturur |
| `ListState.with_selected(idx: Int) -> ListState` | `idx` öğesi seçili durum oluşturur |
| `state.next(&mut self, total: Int)` | Seçimi bir ilerletir, `total - 1` konumundan `0` konumuna sarar |
| `state.previous(&mut self, total: Int)` | Seçimi bir yukarı taşır, `0` konumundan `total - 1` konumuna sarar |
| `state.unselect(&mut self)` | `selected` değerini `Maybe.None` olarak temizler |

## `Table` {#table}

Sütun genişlikleri bir kurucu argümanıdır — `.widths(...)` oluşturucu yöntemi
yoktur. `TableRow`, `core.term.widget` ve `core.term` üzerinden `Row` olarak
yeniden dışa aktarılır; `TableRow.new` hücre `Text` değerlerini alır ve
`TableCell` ayrı ayrı stillendirilmiş bir hücreyi temsil eder. `Table`,
`type State = TableState` ile `StatefulWidget` protokolünü uygular.

```verum
public type HighlightSpacing is Always | WhenSelected | Never;

public type TableState is {
    selected: Maybe<Int>,
    offset: Int,
};
```

| Yöntem | Etki |
| --- | --- |
| `Table.new(rows: List<TableRow>, widths: List<LayoutConstraint>) -> Table` | Satır listesi ve sütun kısıtlamalarıyla bir tablo oluşturur |
| `.header(self, row: TableRow) -> Table` | İsteğe bağlı başlık satırını ayarlar |
| `.footer(self, row: TableRow) -> Table` | İsteğe bağlı alt bilgi satırını ayarlar |
| `.block(self, block: Block) -> Table` | Tabloyu bir `Block` içine sarar |
| `.style(self, style: Style) -> Table` | Temel tablo stilini ayarlar |
| `.highlight_style(self, style: Style) -> Table` | Seçili satıra uygulanan stili ayarlar |
| `.highlight_symbol(self, sym: Text) -> Table` | Seçili satır için ön eki ayarlar |
| `.highlight_spacing(self, hs: HighlightSpacing) -> Table` | Vurgu sütunu ayırmayı denetler |
| `.column_spacing(self, spacing: Int) -> Table` | Sütunlar arasındaki hücre boşluğunu ayarlar (varsayılan `1`) |
| `TableRow.new(cells: List<Text>) -> TableRow` | Metin dizgelerinden stilsiz bir satır oluşturur |
| `TableRow.styled(cells: List<Text>, style: Style) -> TableRow` | Tekdüze stillendirilmiş bir satır oluşturur |
| `row.height(self, h: Int) -> TableRow` | Satır yüksekliğini satır cinsinden ayarlar (varsayılan `1`) |
| `row.style(self, s: Style) -> TableRow` | Satır stilini ayarlar |
| `row.bottom_margin(self, m: Int) -> TableRow` | Satırın altındaki boşluğu ayarlar (varsayılan `0`) |
| `TableCell.raw(text: Text) -> TableCell` | Düz bir hücre oluşturur |
| `TableCell.styled(text: Text, style: Style) -> TableCell` | Stilli bir hücre oluşturur |
| `TableCell.from_line(line: Line) -> TableCell` | Mevcut bir `Line` değerinden hücre oluşturur |
| `TableState.new() -> TableState` | Seçimsiz tablo durumu oluşturur |
| `TableState.with_selected(idx: Int) -> TableState` | `idx` satırı seçili tablo durumu oluşturur |
| `state.select(&mut self, index: Maybe<Int>)` | Seçili satırı ayarlar veya temizler |
| `state.next(&mut self, total: Int)` | Aşağı taşır, `total - 1` değerinde sınırlar |
| `state.previous(&mut self)` | Yukarı taşır, `0` değerinde sınırlar |
| `state.first(&mut self)` | `0` numaralı satıra atlar |
| `state.last(&mut self, total: Int)` | `(total - 1).max(0)` satırına atlar |

## `TextInput` {#textinput}

`TextInput`, `Styled` protokolünü ve `type State = TextInputState` ile
`StatefulWidget` protokolünü uygular. Hem `TextInputState.new()` hem de
`TextInputState.with_value(value)` ilişkili kuruculardır.

| Yöntem | Etki |
| --- | --- |
| `TextInput.new() -> TextInput` | Tek satırlık bir metin girdisi oluşturur |
| `.block(self, block: Block) -> TextInput` | Girdiyi bir `Block` içine sarar |
| `.style(self, style: Style) -> TextInput` | Temel stili ayarlar (`Styled`) |
| `.placeholder(self, text: Text) -> TextInput` | Değer boş olduğunda gösterilen metni ayarlar |
| `.placeholder_style(self, style: Style) -> TextInput` | Yer tutucu stilini ayarlar |
| `.cursor_style(self, style: Style) -> TextInput` | İmleç hücresi stilini ayarlar |
| `.selection_style(self, style: Style) -> TextInput` | Seçim vurgusu stilini ayarlar |
| `.mask(self, ch: Char) -> TextInput` | Her grafemi `ch` ile maskeler (ör. parolalar için) |
| `TextInputState.new() -> TextInputState` | Boş düzenleyici durumu oluşturur (varsayılan geri alma sınırı `64`) |
| `TextInputState.with_value(value: Text) -> TextInputState` | `value` ile başlatılmış, imleci sonda olan durum oluşturur |
| `state.history_cap(self, cap: Int) -> TextInputState` | Tutulacak en fazla geri alma anlık görüntüsünü ayarlar (`>= 1` ile sınırlandırılır) |
| `state.has_selection(&self) -> Bool` | Çapa imleçten farklı olduğunda `true` döndürür |
| `state.selection_range(&self) -> (Int, Int)` | Sıralı `(start, end)` bayt konumlarını döndürür |
| `state.selected_text(&self) -> Text` | Seçili alt dizgeyi döndürür (yoksa boş) |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Tüm metni seçer veya seçimi imleçte daraltır |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Düzenleme geçmişinde geri veya ileri gider |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` | İmleç konumuna ekler (etkin seçimi değiştirir) |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | İmleçten önceki veya sonraki bir grafemi (ya da seçimi) siler |
| `state.delete_word_backward(&mut self)` / `.delete_word_forward(&mut self)` | İmleçten önceki veya sonraki sözcüğü siler |
| `state.kill_to_end(&mut self) -> Text` / `.kill_to_start(&mut self) -> Text` | İmleçten satır sonuna veya başına kadar olan kısmı silip döndürür |
| `state.delete_selection(&mut self) -> Text` / `.clear(&mut self)` | Seçimi kaldırır veya tüm arabelleği temizler |
| `state.move_left` / `move_right` / `move_word_left` / `move_word_right` / `move_home` / `move_end(&mut self, extend_selection: Bool)` | İmleci taşır; `extend_selection` `true` olduğunda seçimi genişletir |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Bileşen düzeyinde pano yardımcıları |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Standart Emacs/readline tuş atamalarını yürütür; işlenirse `true` döndürür |

Varsayılan tuş atamaları (`handle_key` aracılığıyla):

| Tuş | Eylem |
|---|---|
| Ctrl+A / Home | Satır başı |
| Ctrl+E / End | Satır sonu |
| Ctrl+B / ← | Bir grafem sola |
| Ctrl+F / → | Bir grafem sağa |
| Alt+B / Ctrl+← | Bir sözcük sola |
| Alt+F / Ctrl+→ | Bir sözcük sağa |
| Ctrl+K | Sona kadar sil |
| Ctrl+U | Başa kadar sil |
| Ctrl+W / Ctrl+Backspace | Önceki sözcüğü sil |
| Alt+D / Ctrl+Delete | Sonraki sözcüğü sil |
| Ctrl+H / Backspace | Geriye doğru sil |
| Ctrl+D / Delete | İleriye doğru sil |
| Ctrl+Z | Geri al |
| Ctrl+Y | Yinele |
| Shift+ok | Seçimi genişlet |

## `TextArea` {#textarea}

`TextArea`, `Styled` protokolünü ve `type State = TextAreaState` ile
`StatefulWidget` protokolünü uygular. `TextAreaState.new()` ve
`TextAreaState.from_text(text)` ilişkili kuruculardır.

```verum
public type WrapMode is NoWrap | CharWrap | WordWrap;

public type Pos is {
    public line: Int,
    public col: Int,
};
// Yöntemler: Pos.new(line: Int, col: Int) -> Pos, eq(&self, other: &Pos) -> Bool, lt(&self, other: &Pos) -> Bool
```

| Yöntem | Etki |
| --- | --- |
| `TextArea.new() -> TextArea` | Çok satırlı bir düzenleyici oluşturur (`WrapMode.NoWrap`, `tab_width: 4`) |
| `.block(self, b: Block) -> TextArea` | Düzenleyiciyi bir `Block` içine sarar |
| `.style(self, st: Style) -> TextArea` | Temel stili ayarlar (`Styled`) |
| `.cursor_style(self, s: Style) -> TextArea` | İmleç hücresi stilini ayarlar |
| `.selection_style(self, s: Style) -> TextArea` | Seçim vurgusu stilini ayarlar |
| `.line_numbers(self, on: Bool) -> TextArea` | Satır numarası oluğunu açıp kapatır |
| `.line_number_style(self, s: Style) -> TextArea` | Oluk stilini ayarlar |
| `.wrap(self, w: WrapMode) -> TextArea` | Görüntüleme kaydırma kipini ayarlar |
| `.tab_width(self, n: Int) -> TextArea` | Sekme başına işlenen boşluk sayısını ayarlar (`>= 1` ile sınırlandırılır) |
| `TextAreaState.new() -> TextAreaState` | Boş tek satırlı durum oluşturur |
| `TextAreaState.from_text(text: &Text) -> TextAreaState` | `text` değerini `'\n'` karakterine göre böler ve imleci sona yerleştirir |
| `state.to_text(&self) -> Text` | Satırları `"\n"` ile birleştirir |
| `state.has_selection(&self) -> Bool` / `.selection_range(&self) -> (Pos, Pos)` | Seçim durumunu ve sıralı `(start, end)` konumlarını sorgular |
| `state.select_all(&mut self)` / `.clear_selection(&mut self)` | Tüm belgeyi seçer veya seçimi daraltır |
| `state.undo(&mut self) -> Bool` / `.redo(&mut self) -> Bool` | Düzenleme geçmişinde adım atar (`64` anlık görüntüyle sınırlıdır) |
| `state.insert_char(&mut self, ch: Char)` / `.insert_text(&mut self, text: &Text)` / `.insert_newline(&mut self)` | İmleç konumuna metin ekler veya satırları böler |
| `state.delete_backward(&mut self)` / `.delete_forward(&mut self)` | Grafemi siler, satırları birleştirir veya seçimi kaldırır |
| `state.move_left` / `move_right` / `move_up` / `move_down` / `move_line_start` / `move_line_end` / `move_document_start` / `move_document_end(&mut self, ext: Bool)` | İsteğe bağlı seçim genişletme ile imleci taşır |
| `state.copy(&self) -> Text` / `.cut(&mut self) -> Text` / `.paste(&mut self, text: &Text)` | Tek veya çok satırda çalışan pano yardımcıları |
| `state.handle_key(&mut self, ke: KeyEvent) -> Bool` | Gezinme, düzenleme, Enter, Tab, Ctrl+A/E/Z/Y ve Ctrl+Home/End tuşlarını işler |

## `Dropdown<T>` {#dropdown}

`Dropdown<T>`, `Styled` protokolünü ve `type State = DropdownState` ile
`StatefulWidget` protokolünü uygular. `DropdownState.new()` ve
`DropdownState.with_selected(idx)` ilişkili kuruculardır.

| Yöntem | Etki |
| --- | --- |
| `Dropdown.new(items: List<T>, label_fn: fn(&T) -> Text) -> Dropdown<T>` | Öğe listesi ve etiket biçimlendirici ile bir seçme bileşeni oluşturur |
| `.placeholder(self, t: Text) -> Dropdown<T>` | Hiçbir öğe seçili olmadığında gösterilen metni ayarlar (varsayılan `"(select)"`) |
| `.closed_block(self, b: Block) -> Dropdown<T>` | Kapalı üst bilginin etrafına isteğe bağlı `Block` ayarlar |
| `.open_block(self, b: Block) -> Dropdown<T>` | Açık açılır listenin etrafına `Block` ayarlar |
| `.style(self, st: Style) -> Dropdown<T>` | Temel stili ayarlar (`Styled`) |
| `.highlight_style(self, s: Style) -> Dropdown<T>` | Vurgulanan açılır liste öğesinin stilini ayarlar |
| `.chevron_style(self, s: Style) -> Dropdown<T>` | Açık/kapalı köşeli ok göstergesinin stilini ayarlar |
| `.placeholder_style(self, s: Style) -> Dropdown<T>` | Yer tutucu stilini ayarlar |
| `.search_style(self, s: Style) -> Dropdown<T>` | Artımlı arama istemi stilini ayarlar |
| `.max_visible(self, n: Int) -> Dropdown<T>` | Görünür açılır liste satır sayısını ayarlar (varsayılan `8`, `>= 1` ile sınırlandırılır) |
| `.searchable(self, on: Bool) -> Dropdown<T>` | Büyük/küçük harfe duyarsız alt dizge filtrelemeyi açıp kapatır |
| `DropdownState.new() -> DropdownState` | Kapalı, seçimsiz açılır liste durumu oluşturur |
| `DropdownState.with_selected(idx: Int) -> DropdownState` | `idx` öğesi önceden seçili kapalı durum oluşturur |
| `state.toggle(&mut self)` / `.close(&mut self)` / `.open_it(&mut self)` | Açılır listeyi açar veya kapatır (kapatmak arama metnini temizler) |
| `state.selected_index(&self) -> Maybe<Int>` | `items` içindeki seçili öğenin dizinini döndürür |
| `state.handle_key<T>(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` | Enter/Space/Escape/oklar/PageUp/PageDown/Home/End tuşlarını ve arama girdisini işler |

## `TermSplit` {#termsplit}

`TermSplit`, `core.term.widget` ve `core.term` üzerinden `Split` olarak yeniden
dışa aktarılır. Doğrudan `Widget` uygulamak yerine `layout` ile bölme
dikdörtgenlerini hesaplar ve `render_divider` ile ayırıcıyı çizer. Bölme
boyutlandırması `SplitState` üzerinde tutulur (`SplitState.ratio` veya
`SplitState.fixed`).

```verum
public type SplitOrientation is Horizontal | Vertical;

public type SplitSize is
    | Ratio(Float)
    | Fixed(Int);
```

| Yöntem | Etki |
| --- | --- |
| `TermSplit.horizontal() -> TermSplit` | Dikey bir ayırıcıyla ayrılmış sol/sağ bölmeler (`min_first: 3`, `min_second: 3`) |
| `TermSplit.vertical() -> TermSplit` | Yatay bir ayırıcıyla ayrılmış üst/alt bölmeler |
| `.divider_style(self, s: Style) -> TermSplit` | Boşta duran ayırıcı stilini ayarlar |
| `.dragging_style(self, s: Style) -> TermSplit` | Sürüklenirkenki ayırıcı stilini ayarlar |
| `.show_divider(self, on: Bool) -> TermSplit` | Ayırıcıyı gösterir veya gizler |
| `.divider_width(self, w: Int) -> TermSplit` | Hücre cinsinden ayırıcı kalınlığını ayarlar (varsayılan `1`, `>= 0` ile sınırlandırılır) |
| `.min_first(self, n: Int) -> TermSplit` | İlk bölmenin en küçük boyutunu ayarlar |
| `.min_second(self, n: Int) -> TermSplit` | İkinci bölmenin en küçük boyutunu ayarlar |
| `.layout(&self, area: Rect, state: &SplitState) -> (Rect, Rect, Rect)` | `(first_pane, divider, second_pane)` dikdörtgenlerini hesaplar |
| `.render_divider(&self, area: Rect, buf: &mut Buffer, state: &SplitState)` | Ayırıcıyı ayırıcı dikdörtgenine çizer |
| `SplitState.ratio(r: Float) -> SplitState` | `[0.0, 1.0]` aralığına sınırlandırılmış ilk bölme oranını başlatır |
| `SplitState.fixed(n: Int) -> SplitState` | Sabit ilk bölme hücre sayısını başlatır (`>= 0`) |
| `state.resize(&mut self, delta: Int, available: Int, min_first: Int, min_second: Int)` | Ayırıcı konumunu sınırlar içinde `delta` hücre kadar ayarlar |
| `state.set_ratio(&mut self, r: Float)` / `.set_fixed(&mut self, n: Int)` | Boyutlandırma kipini ve değerini değiştirir |
| `state.focus_next(&mut self)` | `focused_pane` değerini `0` ile `1` arasında değiştirir |
| `state.handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` | Bölme ekseni boyunca `Ctrl+Arrow` yeniden boyutlandırmasını işler |
| `state.handle_mouse(&mut self, split: &TermSplit, area: Rect, me: MouseEvent) -> Bool` | Ayırıcı üzerindeki sol düğme sürüklemesini izler |

## Diğer bileşenler {#other-widgets}

Kalan bileşenler [bileşen kataloğunda](../widgets/overview.md) örneklerle
belgelenmiştir. Her biri `Widget` veya `StatefulWidget` uygular; kurucuları
ve temel yapılandırma yöntemleri şunlardır:

| Bileşen | Protokol | Kurucular ve notlar |
| --- | --- | --- |
| `TermGauge` (`Gauge` olarak yeniden dışa aktarılır) | `Widget` | `TermGauge.new()` — `.ratio(Float)` veya `.percent(Int)`, `.label(TextSpan)` / `.label_text(Text)`, `.block(Block)`, `.gauge_style(Style)`, `.style(Style)`, `.use_unicode(Bool)` zincirleyin |
| `Tabs` | `Widget` | `Tabs.new(titles: List<Text>)` veya `Tabs.from_lines(titles: List<Line>)` — `.select(Int)`, `.block(Block)`, `.divider(Text)`, `.padding(left: Int, right: Int)` zincirleyin |
| `Scrollbar` | `StatefulWidget` (`ScrollbarState`) | `Scrollbar.vertical()` veya `Scrollbar.horizontal()` (`Scrollbar.new` yoktur); `ScrollbarState.new(content_length: Int, viewport_length: Int)` |
| `Canvas` | `Widget`, `Styled` | `Canvas.new()` — `.mode(CanvasMode)` (`render` tarafından kullanılan dağıtım kipi), `.x_bounds(min: Float, max: Float)`, `.y_bounds(min: Float, max: Float)`, `.paint(shape: Heap<dyn Shape>)` zincirleyin (not: `.marker(Marker)` saklanır ancak şu anda `render` tarafından yoksayılır) |
| `Sparkline` | `Widget` | `Sparkline.new(data: List<Float>)` veya `Sparkline.empty()` — `.data(List<Float>)`, `.max(Float)`, `.direction(SparkDirection)`, `.bar_set(BarSet)` zincirleyin |
| `BarChart` | `Widget` | `BarChart.new(groups: List<BarGroup>)` veya `BarChart.empty()` — `Bar.new(value: Float)`, `BarGroup.new(bars)` / `BarGroup.labeled(label, bars)` |
| `Tree<T>` | `StatefulWidget` (`TreeState`), `Styled` | `Tree.new(items: List<TreeItem<T>>)` — `TreeItem.leaf(text: Line, data: T)` veya `TreeItem.node(text: Line, children: List<TreeItem<T>>, data: T)` |
| `Menu` | `StatefulWidget` (`MenuState`), `Styled` | `Menu.new(items: List<MenuItem>)` — `MenuItem.new(label: Text)` veya `MenuItem.separator()` |
| `Dialog` | `StatefulWidget` (`DialogState`) | `Dialog.new(body: Text)` — `DialogButton.new(label: Text)` veya `DialogButton.styled(label: Text, style: Style, focused_style: Style)` |
| `Spinner` | `StatefulWidget` (`SpinnerState`) | `Spinner.new(frames: SpinnerFrames)` veya `Spinner.dots()`, `.line()`, `.moon()`, `.earth()`, `.arrows()`, `.blocks()` kısayolları |
| `Notification` | `Widget` | `Notification.info(msg: Text)`, `.warning(msg: Text)`, `.error(msg: Text)`, `.success(msg: Text)` (`Notification.new` yoktur) |
