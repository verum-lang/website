---
sidebar_position: 3
title: text
description: "Text, Char, biçim dizgileri, düzenli ifadeler, etiketli sabitler, büyük/küçük harf katlama, TextBuilder, sayısal metin gösterimleri."
status: partial
status_detail: "Metin ve karakter API'leri kısmi yorumlayıcı ve yerel kapsamına sahiptir. Kapsanan modül kontrolleri çekirdek metin, karakterler, büyük/küçük harf katlama, oluşturucu (builder), biçimlendirme, düzenli ifadeler, etiketli sabitler, baytlar, yazma-anında-kopyalama (copy-on-write) ve depolamayı içerir. Sayısal biçimlendirme ve süreçler arası paylaşılan gerileme (regression) durumlarında kısıtlamalar sürmektedir."
status_defects:
  - area: "metin"
    summary: "İki sabitleme (pin) kalmıştır ve ikisi de yalnızca birden fazla test aynı süreci paylaştığında ortaya çıkar: Less yanıtı veren bir karşılaştırma üzerinden sıralama ve biçimlendirilmiş bir dizgi oluşturan bir katlama (fold). İkisi de tek başına çalışan bir programda yeniden üretilemez."
  - area: "karakter"
    summary: "Büyük/küçük harfe duyarsız bir ASCII karşılaştırması ve bir genel kategori sınıflandırması için iki yoklama (probe) korunmaktadır."
  - area: "sayısal"
    summary: "decimal ağaçtaki en zayıf modüldür — bir tam sayı alıcısı üzerindeki negasyon dağıtılmaz ve bunun ardından gelen hatalar bundan kaynaklanır. bigint tamdır."
locale: "tr"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/tr/docs/stdlib/text"
---

# `core.text` — UTF-8 metin, Char, biçimlendirme, düzenli ifadeler {#core-text-utf-8-text-char-formatting-regex}

> **Durum açıklaması.** Bkz. [standart kütüphane durum rozeti sistemi](/tr/docs/stdlib/overview#stdlib-status-badge-system).
>
> `Text` alıcısı, `Int`'ten sonra standart kütüphanede en çok kullanılan
> türdür; bu nedenle `Text`'teki herhangi bir hata geniş bir alana yayılır.
> `core-tests/text/` altındaki uyumluluk paketi her genel API davranışını
> `@test` ile, her cebirsel yasayı `@property`/kapsamlı taramalarla, her
> standart kütüphane içi entegrasyonu `@test` ile ve her etkin hatayı
> `@ignore` işaretli bir gerileme (regression) testiyle sabitler. Bir hata
> kapatıldığında `@ignore` işaretinin kaldırılması testi doğrudan yeşile
> döndürmelidir.

`Text`, Verum'un UTF-8 dizgi türüdür: `&mut` üzerinden yerinde
değiştirilebilir ve kısa değerler için küçük-dizgi (small-string) depolamasına
sahiptir. Kaynak alanları `{ptr: &unsafe Byte, len: Int, cap: Int}` biçimindedir.
Çalışma zamanı ayrıca depolama sahipliğini de izler; kapasite tek başına
ayırıcıyı (allocator) tanımlamaz ve arabelleğin serbest bırakılmasına izin
vermez. Bu alanlar taşınabilir bir harici ABI tanımlamaz.

- **Halka yerleşimi (`core/rings.toml`):** `text.text`, `text.char` ve `text.binary64` (IEEE 754 ondalık-binary64 ayrıştırması) **Ring 0 (`primitive`)** katmanında yer alır ve `Text`, `core.prelude` tarafından otomatik olarak yeniden dışa aktarılır. `core.text` şemsiyesi ile `format`, `regex`, `builder`, `case_fold`, `tagged_literals` ve `numeric` **Ring 2 (`data`)** katmanındadır.
- **Bağlama (mount) yolu:** `Text` herhangi bir `mount` olmadan kullanılabilir; ek yardımcıları `core.text.{...}`, `core.text.prelude.*` veya belirli alt modüllerden (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`) bağlayın.

### Metin API'si seçimi {#choosing-a-text-api}

| İhtiyaç | API / Alt modül | Neden |
|---|---|---|
| Genel UTF-8 dizgileri | `Text` (`core.prelude`) | Yerinde `&mut` değişiklik, küçük-dizgi (small-string) depolaması, tam UTF-8 dilimleme ve yineleyiciler |
| Döngülerde artımlı birleştirme | `TextBuilder` (`core.text.builder`) | Ekleme sırasında karesel yeniden ayırmaları önleyen önceden ayrılmış arabellek |
| Örüntü eşleme ve çıkarım | `Regex` (`core.text.regex`) | Katmandan bağımsız, saf Verum düzenli ifade motoru |
| Araya ekleme ve özel biçimlendirme | `f"..."` / `core.text.format` | Derleme zamanı biçim sabitleri ile `Formatter`, taban dönüşümü ve `Display`/`Debug` yardımcıları |
| Büyük/küçük harfe duyarsız ASCII karşılaştırma | `core.text.case_fold` | SQLite uyumlu ASCII `NOCASE` katlama ve karşılaştırma |
| Keyfi duyarlıklı sayısal dizgiler | `core.text.numeric.{bigint, decimal, rational}` | Kesin tamsayılar (`BigInt`), ondalıklar (`Decimal`, `BigDecimal`) ve rasyonel sayılar |

## Hızlı başlangıç {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Bir bakışta dönüşümler {#text-conversions}

| Kaynak → Hedef | Deyimsel ifade | Notlar |
|---|---|---|
| `Text` → `&Text` | `&s` (veya `&"literal"`) | Sıfır kopyalamalı ödünç alma; `&Text` parametreleri için gereklidir |
| `Text` → `&[Byte]` | `s.as_bytes()` | Ayırma yapmadan UTF-8 bayt dilimi |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | UTF-8 doğrulaması yapar |
| Yinelenen birleştirme → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Döngülerde karesel yeniden ayırmaları önler |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | `Result` döndüren denetimli ayrıştırma |
| Keyfi duyarlıklı tamsayılar / ondalıklar | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) ve `Decimal` |

| Dosya | İçeriği | Durum |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API'si, yineleyiciler (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **kısmi** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` sınıflandırması, UTF-16 kodlaması, `CharPattern`, `GeneralCategory` | **kısmi** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **kararlı** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — saf-Verum motoru (`regex_engine.vr`) üzerinde yedi işlem, katmandan bağımsız | **kararlı** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` çalışma zamanı doğrulayıcıları | **kararlı** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (yalnızca ASCII SQLite `NOCASE`) | **kararlı** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — artımlı dizgi oluşturma | **kararlı** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **kararlı / kısmi** (`BigInt`, `modular`, `Rational` kararlı; `Decimal`, `BigDecimal` kısmi) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Durum sözlüğü — uyumluluk envanteri (`core-tests/INVENTORY.md`) ile paylaşılır; yukarıdaki ve [Uyumluluk ve bilinen kısıtlamalar](#conformance-defects) bölümündeki her modül satırı doğrudan kendi uyumluluk paketi klasörüne bağlanır:

| Durum | Anlamı |
|---|---|
| **tamamlanmış** | **Kararlı** durumunun gerektirdiği her şeye ek olarak uyumluluk envanterinin en üst düzey için belirlediği kapsam çıtası: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış standart kütüphane içi entegrasyon ve modülün denetim bulgularının uygulanması veya yönlendirilmesi. **Kararlı** bir modül, bunlar tamamlandığında **tamamlanmış** düzeyine yükselir — ikisi eş anlamlı değildir. |
| **kararlı** | Her genel yöntem uyumluluk testinden geçmiştir. Cebirsel yasalar kapsamlı veya geniş alanlı özellik testleriyle sabitlenmiştir. Standart kütüphane içi entegrasyon doğrulanmıştır. Yorumlayıcı ve AOT her testte mutabıktır. Üretim ortamında güvenle kullanılabilir. |
| **kısmi** | Genel API'nin bir alt kümesi uyumluluk testinden geçmiş ve kararlıdır. Kalanı `regression_test.vr` içinde kapsamı engelleyen belirli hataları sabitleyen `@ignore` işaretli testlerle çalıştırılır. Yoksayılmayan API yüzeyi güvenlidir; diğer her şey modül bazında "Uyumluluk ve bilinen kısıtlamalar" altında belgelenir. |
| **yalnızca gerileme** | Modül, yukarı akış standart kütüphane / dil düzeyindeki hatalar tarafından engellenmektedir. Genel API testleri henüz geçmez — yalnızca hata biçimlerini kilitlemek için `@ignore` işaretli gerileme testleri bulunur. Yükseltilinceye kadar üretimde kullanmaktan kaçının. |
| **belgelenmemiş** | Bu başvurudaki belgeler yetkilidir, ancak modül henüz `core-tests/` uyumluluk paketinden geçirilmemiştir. Mevcut sayfa kaynağın en iyi çabayla alınmış bir anlık görüntüsüdür; çalışma zamanı davranışından sapabilir. |
| **doğrulanmamış** | Uyumluluk paketi bu modüle karşı çalıştırılmamıştır; dolayısıyla satırındaki hiçbir veri bir ölçüm değildir. **Belgelenmemiş** durumundan farklıdır: modül `core-tests/` içine yönlendirilmiştir, ancak canlılık denetiminin sonuç istemeye başlamasından bu yana hiçbir sonuç kaydedilmemiştir. |

`Text` şu protokolleri uygular: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (ve `Text` üzerinden her ilkel tür için `FromStr`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Oluşturma {#construction}

```verum
let s: Text = "hello";                 // statik sabit (cap = 0)
let s2 = Text.new();                   // boş
let s3 = Text.with_capacity(64);       // ön bellek ayırma; len() == 0
let s4 = Text.try_with_capacity(1024); // hata döndürebilen karşılığı
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 takma adı (uyumluluk takma adı)
let s6 = Text.from_utf8_lossy(bytes);  // bozuk UTF-8 dizilerini U+FFFD ile değiştirir
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // eşleşmemiş vekil kodlarda U+FFFD
let s9 = Text.from_char('A');          // tek karakterli Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // biçim sabiti
```

### Uzunluk ve Kapasite {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()`, içine gömülü NUL baytları da dahil olmak üzere ilklendirilmiş UTF-8
baytlarını sayar. `char_count()`, Unicode skaler değerlerini sayar. `as_bytes()`,
ilklendirilmiş baytları ödünç alır. Boş kapasite ve sondaki NUL sonlandırıcı bu
görünümün dışındadır.

#### Kapasite takibi {#capacity-tracking}

`capacity()`, mevcut depolamanın tutabileceği bayt sayısıdır. Sabit bir metin
değeri kendi bayt uzunluğunu bildirir. `Text.with_capacity(n)`, `n` pozitif
olduğunda en az `n` bayt için yeri olan boş bir metin üretir. Pozitif olmayan
istekler sıfır kapasiteli boş bir metin üretir.

Ayrılan kapasitenin ötesine ekleme yapmak aynı metin değerini büyütür. Örneğin,
`Text.with_capacity(1)` içine `a` ve `b` baytlarını itmek, değeri `"ab"`ye eşit
ve bayt uzunluğunu iki olarak bırakır.

`Text.try_with_capacity(n)` bellek ayırma hatalarını `AllocError` üzerinden
bildirir. Sonlandırıcının eklenmesi taşmaya yol açacaksa, ayırmadan önce
`AllocError.CapacityOverflow { requested: n }` döndürür.
`Text.with_capacity(n)` ayırma hatasında panikler.

Sahipli bir kopya ilklendirilmiş baytları korur. Boş kapasite söz konusu
arabelleğe aittir. Kopyanın daha fazla bayt için yere gereksinimi olduğunda
üzerinde `reserve` kullanın.

Yerel (native) kopyalama canlı, geçerli bir `Text` kaydı ve destek arabelleği
varsayar; keyfi güvensiz işaretçileri doğrulamaz. Sahipli yerel değişkenler ve
parametreler, ayırma işleminin sağladığı depolama sahipliğiyle tür denetimli
temizlik kullanır. Sahipli yerel değişkenlere ve kayıt alanlarına yapılan
atamalar önceki depolamalarını serbest bırakır; havuzlanmış sabit baytlar
paylaşımlı kalır. Tüm kapsayıcılardaki ve olağandışı çıkışlardaki tam geri
kazanım henüz doğrulanmamıştır. Bkz.
[sahipli değerlerin kopyalanması](../language/references.md#copying-owned-values).

### Dizinleme (bayt ve karakter tabanlı) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // ham bayt
s.char_at(byte_idx)  -> Maybe<Char>            // byte_idx konumunda başlayan karakter
s.nth_char(n)        -> Maybe<Char>            // n. Unicode skaler değeri
s.byte_index_of_char(n) -> Maybe<Int>          // n. karakterin bayt konumu
s.is_char_boundary(idx) -> Bool                // güvenli bayt bölme noktası
```

`Text` karakter dizinli **değildir** — `s[i]` UTF-8 üzerinde belirsiz olacağı
için kasıtlı olarak sağlanmamıştır.

### Yineleme {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> ('\n' üzerinden bölünür)
s.matches(pat)    -> TextMatches       // Iterator<Text>       — aşağıya bakın
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — aşağıya bakın
s.to_chars()     -> List<Char>     // listeye toplama kısayolu, SOMUTLAŞTIRILMIŞ
```

Liste, kaynak sırasıyla her Unicode skaler değeri için bir öğe içerir. Örneğin, `"Aλ🙂".to_chars()` çağrısı `['A', 'λ', '🙂']` verir. Boş metin boş bir liste üretir.

:::danger{title="Katman 0'da matches ve match_indices BOŞ yanıt veriyor"}
Denetlenmiştir ve bu bir çökmeden ziyade yanlış bir yanıttır:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // sıfır kez çalışır
```

Yineleyiciyi elle sürmek, ilk `next()` çağrısının şimdiden `Maybe.None`
yanıtını verdiğini gösterir; oysa gövdesinin gerçekleştirdiği iki adım — `slice`
ve ardından `find` — aynı programda çağrı noktasında yazıldığında ikisi de
başarılı olur. Dolayısıyla eşleşme sayısını sayan bir çağrıcı sıfır alır ve
yoluna devam eder.

Düzeltilene dek her eşleşmenin ötesine ilerleyen bir döngü içinde `find` kullanın.
:::

`lines`, `matches` ve `match_indices` `&Text` değil, SAHİPLİ `Text` üretir —
`Lines.next` `Maybe<Text>` döndürür. Her satır yeni bir bellek ayırmasıdır;
bu nedenle büyük bir dosyayı satırlara bölmek dosyayı yeniden ayırma maliyetine
mal olur. Alıcı `&self` olup yineleyicinin yaşam süresi boyunca ödünç alınmış
kalır; sahipli olanlar ÖĞELERDİR.

Dört temel yineleyici türü (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
`Iterator`, `IntoIterator` ve `FusedIterator` protokollerini uygular;
`TextMatches` ve `TextMatchIndices` ise `Iterator` ve `IntoIterator` uygular.

### Dilimleme {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // bayt aralığı
s.substring(start_byte, end_byte) -> Text      // bayt aralığı (slice'a devreder)
s.split_at(mid: Int) -> (Text, Text)           // bayt bölmesi
```

`slice(start_byte, end_byte)` hem bayt aralığını (`0 <= start <= end <= s.len()`) hem de her iki uç noktada UTF-8 karakter sınırlarını doğrular; dizinlerden biri sınır dışındaysa veya çok baytlı bir kod noktasının içine denk gelirse panikler:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Yüklemler {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // her karakter is_numeric
s.is_alphabetic() -> Bool              // her karakter is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // her karakter is_whitespace; "" → false
s.is_blank() -> Bool                   // boş veya yalnızca boşluk
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Arama {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // ilk bayt dizini (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // son bayt dizini
s.find_char(ch: Char) -> Maybe<Int>            // karakterin ilk baytı
s.index_of(needle: &Text) -> Maybe<Int>        // find takma adı
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // örtüşmeyen sayı
s.count_matches(pattern: &Text) -> Int         // count takma adı
```

### Bölme {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // parçalar EN SAĞDAN BAŞA DOĞRU
s.rsplitn(n: Int, sep: &Text) -> List<Text> // en sağdan başa doğru; bölünmemiş
                                            //   kalan kısım SON öğedir
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // ayırıcıyı koru
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace takma adı
s.lines() -> Lines
```

> **`rsplit` sıra sözleşmesi.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` ve
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — endüstri standardı olan
> en sağdan başa doğru sıralama; `core-tests/text/text/regression_test.vr`
> içindeki `regression_z_rsplit*` kontrolleri tarafından sabitlenmiştir.

### Kırpma ve Soyma {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // 1 karakterlik Text ayırmadan tek Char kırpma
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // eşleşirse Some(rest), aksi halde None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // eşleşirse rest, aksi halde self
s.remove_suffix(suffix: &Text) -> Text
```

### Büyük/Küçük Harf Dönüşümü {#case-conversion}

```verum
s.to_uppercase() -> Text                       // tam Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // takma ad
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // daha hızlı; yalnızca ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // ilk karakter büyük harf
s.to_title_case() -> Text                      // her sözcük büyük harfle
s.swapcase() -> Text                           // büyük↔küçük
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // yerinde, &mut self
s.make_ascii_lowercase()
```

> **Yerinde büyük/küçük harf dönüşümü.** `make_ascii_*`, yeniden kur ve ata
> (`*self = self.to_ascii_*()`) biçiminde uygulanmıştır; bu her `Text` biçimi
> (SSO satır içi değer, statik sabit, yığın kaydı) için doğrudur. Kapsam,
> `regression_z_make_ascii_*` üzerinden her gösterim sınıfını ayırt eder
> (her gösterim sınıfı için bir koruma).

### Değiştirme {#replacement}

`Text.replace` soldan sağa doğru arar ve her eşleşmenin ötesine atlar.
Örneğin, `"ababa".replace(&"aba", &"X")` çağrısı `"Xba"` döndürür. Boş bir
örüntü girdiyi korur. Ayırıcı değiştirme metninin boyutunu reddederse, çağrı
bir bellek ayırma paniği yükseltir.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // tüm eşleşmeler
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Değiştirim (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Mevcut arabelleğe işaretli ondalık basamakları ekler. |
| `s.push_byte(b: Byte)` | geçerli UTF-8 bağlamı varsayar |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Doldurma ve Ortalama {#padding-centering}

`pad_left`, `pad_right` ve `pad_center` genişliği Unicode skaler değerleri
cinsinden ölçer. Her doldurma konumu bir tam `Char` tutar. `é7` değerini
soldan `界` ile dört genişliğe doldurmak `界界é7` üretir.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // sağa hizala, soldan doldur
s.pad_right(width: Int, fill: Char) -> Text    // sola hizala, sağdan doldur
s.pad_start(width: Int, fill: Char) -> Text    // pad_left takma adı
s.pad_end(width: Int, fill: Char) -> Text      // pad_right takma adı
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // sayısal olarak sıfırla doldur
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size boşluk
```

### Birleştirme / Katma / Yineleme / Ters Çevirme {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // Unicode skaler değerine göre
```

### Ayrıştırma ve Dönüştürme {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // geçersizse panikler
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // tüketir
s.encode_utf16() -> List<Int>
```

`parse_float()` isteğe bağlı nokta ve üs içeren tam bir işaretli ondalık sayı
kabul eder. En yakın binary64 değerine yuvarlar ve tam orta noktada çift
anlamlı kısmı (significand) seçer. Örneğin, `"0.75"` tam olarak temsil edilir
ve `"5e-324"` en küçük pozitif normalaltı (subnormal) değere yuvarlanır. Taşma
eşiğinin ötesindeki değerler işaretli sonsuza yuvarlanır.

`to_float()` baştaki boşluklardan sonra bir ondalık önekini okur. Örneğin,
`"  +.75tail".to_float()` çağrısı `0.75` döndürür. Aynı girdi `parse_float()`
ile `ParseError` verir.

`FromStr`; `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` ve `Text`'in kendisi için uygulanmıştır (`Int64`/`ISize`, `USize`
ve `Float64`, protokol tutarlılığı takma adları olan `Int`, `UInt64` ve
`Float` üzerinden `FromStr` uygulamasını devralır).

### Oluşturma (artımlı) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // AddAssign aracılığıyla

// Yoğun birleştirme: TextBuilder tercih edin (aşağıya bakın)
```

### Dikkat Edilecek Noktalar {#pitfalls}

- **bayt dizini ≠ karakter dizini** — `s.find(&"…") -> Maybe<Int>` bir bayt
  konumu döndürür. Karakter konumuna göre dilimlemek `byte_index_of_char`
  veya `char_indices()` gerektirir.
- **Sabit depolaması paylaşılır** — `truncate`, sabit destekli bir değeri
  kısaltmadan önce sahipli depolama oluşturur. UTF-8 karakter sınırlarını korur
  ve negatif uzunlukları reddeder. `clear` aynı kısaltma işlemini kullanır.
- **Değiştirilebilir bir `Text` üzerinde ekleme / çıkarma** — `&mut Char`
  başvuru çözme (dereferencing) içeren karakter ekleme ve kaldırma yöntemleri
  bazı dağıtım yollarında bilinen kısıtlamalara sahiptir; dizgileri artımlı
  olarak oluştururken `TextBuilder` veya dilim tabanlı oluşturmayı tercih edin.

### Hata türleri {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // Display, Debug, Eq uygular
public type Utf16Error is { index: Int };              // Display, Debug, Eq uygular
public type ParseError is { public message: Text };    // Display, Debug, Eq uygular
```

---

## `Char` {#char}

`Char` bir Unicode skaler değeridir (vekil kodlar hariç `U+10FFFF`'e kadar).

### ASCII Sınıflandırması {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode Sınıflandırması {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Dönüştürme {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // tam Unicode
c.make_ascii_uppercase()                                        // &mut self, yerinde
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 Kodlaması {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 veya 4
c.len_utf16() -> Int                 // 1 veya 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // yazılan bayt sayısını döndürür
c.encode_utf16(buf: &mut [Int])  -> Int     // yazılan kod birimi sayısını döndürür
```

### Unicode Kategorileri {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` Unicode 17.0 tarafından tanımlanan 30 kategoriden
birini döndürür. Örneğin, `'ǅ'` bir başlık harfidir (`GeneralCategory.Lt`) ve
`'Ⅻ'` bir harf sayısıdır (`GeneralCategory.Nl`). `Cs` kategorisi, geçerli
`Char` değerleri aralığının dışında kalan vekil kod noktalarını tanımlar.
[Unicode General_Category verisi](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Harf
    | Mn | Mc | Me                                // İşaret
    | Nd | Nl | No                                // Sayı
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Noktalama
    | Sm | Sc | Sk | So                           // Sembol
    | Zs | Zl | Zp                                // Ayırıcı
    | Cc | Cf | Cs | Co | Cn;                     // Diğer
```

Grup yüklemleri (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. `Debug` protokolünü uygular.

### `CharPattern` — karakter yüklem protokolü {#charpattern-character-predicate-protocol}

`CharPattern`, `Char` (kendisiyle eşleşir), `fn(Char) -> Bool` (keyfi yüklem),
`AnyChar` (`char_any_of(&[c1, c2, ...])` ile oluşturulur) ve `CharRange`
(`char_range(start, end)` ile oluşturulur) tarafından uygulanır.

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // takma ad
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// CharPattern ile tek tek karakterleri sınama:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches &Text alır; tek bir Char için trim_matches_char kullanın:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Biçim dizgileri — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug biçimi
let hex = f"{byte:02X}";                 // 2 karakterli büyük harf onaltılık
let pct = f"{ratio:.2%}";                // 2 ondalık basamaklı yüzde
let pad = f"{name:>20}";                 // 20 genişliğe sağa hizalı
let lz  = f"{n:05}";                     // 5 genişliğe sıfır dolgulu
```

### Biçim belirteci dilbilgisi {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Alan | Değerler |
|---|---|
| `fill` | herhangi bir karakter (varsayılan: boşluk) |
| `align` | `<` sol, `>` sağ, `^` orta |
| `sign` | `+` her zaman, `-` yalnızca negatif (varsayılan), baştaki boşluk için boşluk karakteri |
| `#` | alternatif biçim (onaltılık için `0x`, ikili için `0b`, ...) |
| `0` | sayıları sıfırla doldur |
| `width` | tam sayı; veya sonraki argümandan okumak için `*` |
| `precision` | tam sayı; ondalık basamakları / dizgi kısaltmasını denetler |
| `type` | `?` Debug, `x`/`X` onaltılık, `o` sekizli, `b` ikili, `e`/`E` bilimsel, `%` yüzde |

### Örnekler {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // 5 karaktere kısalt
```

---

## Biçimlendirme {#formatting-write}

:::note{title="Bayt alıcısı Write protokolü"}
`core.text.format` ayrı bir `Write` protokolü tanımlamaz — [`core.io.protocols.Write`](/tr/docs/stdlib/io) standart kütüphane genelindeki tek bayt alıcısı protokolüdür. `core.text.format`; `WriteError` / `WriteErrorKind` türlerini sağlar, kurallı biçimlendirme türlerini `core.base.protocols` içinden yeniden dışa aktarır ve özelleşmiş sayısal biçimlendirme protokolleri ile yazdırma yardımcılarını tanımlar.
:::

### `WriteError` ve `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` ve `WriteError.buffer_full()` genel kuruculardır.
`WriteErrorKind` ve `WriteError`, ikisi de `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini uygular.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // varsayılan Left
public type Sign is Minus | Plus | Space;                 // varsayılan Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| İşlem | Sonuç |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Sola hizalama, boşluk dolgusu, negatif sayılar için eksi işareti ve ondalık tam sayı çıktısı. |
| `spec.with_width(w)` | En az alan genişliğini ayarlar. |
| `spec.with_precision(p)` | Duyarlığı (precision) ayarlar. |
| `spec.with_align(a)` | Sol, sağ veya orta hizalamayı seçer. |
| `spec.with_fill(c)` | Dolgu karakterini seçer. |
| `spec.zero_padded()` | Sağa hizalama ve sıfır dolgusu seçer. |
| `spec.with_type(t)` | `'b'`, `'o'`, `'x'` veya `'X'` ile tam sayı tabanını seçer. |
| `spec.alternate_form()` | Sıfır için bile taban önekini dahil eder. |

Her oluşturucu (builder) güncellenmiş belirtimi döndürür. Örneğin,
`FormatSpec.new().with_type('x').alternate_form()` kullanan bir biçimlendirici
sıfır için `0x0` ve `Int.MIN` için `-0x8000000000000000` yazar.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Her `Display` / `Debug` uygulamasındaki alıcı (`TextFormatter`, `core.base.protocols` içinde tanımlanan ve `core.text.format` tarafından yeniden dışa aktarılan `Formatter` için bir takma addır). `Formatter`, kendi yazma yöntemlerini (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), belirtim erişimcilerini (`width`, `precision`, `align`, `fill`, `alternate`) ve yapılandırılmış hata ayıklama oluşturucularını (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`) sağlar.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Özelleşmiş biçimlendirme protokolleri {#specialized-formatting-protocols}

`core.text.format`, alternatif sayısal gösterimler için altı özelleşmiş biçimlendirme protokolü tanımlar:

| Protokol | Biçim belirtimi | Yöntem | Yerleşik uygulama |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

`core.text.format` içindeki kolaylık biçimlendirme işlevleri:

```verum
int_to_text(n: Int) -> Text                      // ondalık; Int.MIN değerini güvenle işler
int_to_text_radix(n: Int, radix: Int) -> Text    // taban 2..=36, küçük harf basamaklar
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // varsayılan duyarlık 6
format_upper_exp(value: &Float) -> Text          // varsayılan duyarlık 6
```

### Hata ayıklama yardımcıları {#debug-helpers}

Bir oluşturucu (builder), biçimlendirme tamamlanana dek hedefini ödünç alır.
Bir yapı veya demet (tuple) için `field`, bir liste veya eşlem (map) için
`entry` ve gösterimi yazmak için `finish()` kullanın. Üye sırası, değerleri
eklediğiniz sıradır.

| Oluşturucu | Üyeler | Örnek çıktı |
|---|---|---|
| `DebugStruct` | Etiketli alanlar | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Konumsal alanlar | `Pair(12, 7)` |
| `DebugList` | Değerler | `[start, a, bc]` |
| `DebugMap` | Anahtar/değer çiftleri | `{left: 1, right: 2}` |

Örneğin, bir işlev değiştirilebilir bir demet oluşturucusu alabilir ve her iki
koordinatı da kendi `Debug` uygulamaları üzerinden biçimlendirebilir.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Oluşturucuyu `let mut fields = out.debug_tuple("Pair")` ile oluşturun, ardından
`&mut fields` ve iki koordinatı `pair_fields` işlevine iletin.

`DebugList.entries`, öğesi `Debug` uygulayan bir `Iterator` kabul eder.
Eşlem oluşturucuları her anahtarı değerinden önce biçimlendirir. Bir üye
`FormatError` döndürdüğünde oluşturucu o hatayı korur, sonraki üyeleri atlar ve
hatayı `finish()` üzerinden döndürür. Hedef önceki metnini korur. Başarılı
olduğunda hedef biçimlendirici yazdığı her bileşene etkin biçim belirtimini
uygular.

### Yazdırma işlevleri (`[IO]` gerektirir) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // saf
format_debug_text(s: &Text) -> Text                   // saf; alıntılanmış/kaçışlanmış Text
format_display<T: Display>(value: &T) -> Text         // saf
dbg<T: Debug>(value: T) -> T                          // stderr'e yazdırır, değeri geçirir
```

`FmtResult`, `Result<(), FormatError>` türüdür — `Display.fmt` ve
`Debug.fmt_debug` yöntemlerinin kurallı dönüş türü.

### Modül sabitleri ve `core.text.prelude` {#module-constants-and-core-text-prelude}

`core/text/mod.vr` içinde tanımlıdır:

```verum
public const SSO_CAPACITY: Int = 23;                // satır içi küçük dizgi bayt kapasitesi
public const MAX_UTF8_BYTES: Int = 4;               // Char başına en fazla UTF-8 baytı
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Yoğun biçimlendirme ve stdout/stderr çıktısı üreten dosyalar için `mount core.text.prelude.*;` tek bir `mount` ile `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` ve `FormatSpec` öğelerini kapsama alır.

---

## Düzenli İfadeler (Regex) {#regex}

`Regex.new(pattern)` bir örüntüyü bir kez derler. `Result<Regex, RegexError>` döndürür. Bir ayrıştırma hatası, ayrıştırmanın durduğu bayt konumunu bildirir. Birden fazla metinde arama yapmak veya aynı metne birkaç işlem uygulamak için `Regex` değerini saklayın.

| Yöntem | Sonuç | Anlamı |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Eşleşme olup olmadığı |
| `find(text)` | `Maybe<Text>` | İlk eşleşme |
| `find_all(text)` | `List<Text>` | Örtüşmeyen tüm eşleşmeler |
| `replace(text, replacement)` | `Text` | İlk eşleşmeyi değiştir |
| `replace_all(text, replacement)` | `Text` | Her eşleşmeyi değiştir |
| `split(text)` | `List<Text>` | Eşleşmeler arasındaki metin parçaları |
| `captures(text)` | `Maybe<List<Text>>` | Tüm eşleşme ve ardından numaralandırılmış yakalamalar |
| `as_str()` | `Text` | Özgün örüntü |

### Motor {#engine}

Yedi eşleştirme işleminin tamamı aynı derlenmiş programı ödünç alır. [Eşleştirici Verum ile yazılmıştır](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Eşleştirici aşağıdaki yapıları destekler.

| Özellik | Notlar |
|---------|-------|
| sabitler, `\.` `\$` `\\` `\n` `\t` `\r` | kaçışlı sabitler |
| `[a-z]`, `[^…]` | aralıklar + sınıf içi kaçışlar |
| `\d \w \s` / `\D \W \S` | ASCII anlambilimi |
| `.` | `\n` dışındaki herhangi bir bayt |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | açgözlü, gruplar dahil HERHANGİ BİR atom üzerinde |
| `(…)` | konumsal yakalamalar; grup niceleyicileri son yineleme yakalamasını kullanır |
| `a\|b` (üst düzey ve gruplanmış) | en soldan ilk seçim (leftmost-first alternation) |
| `^` `$` | konum çapaları |

Eşleştirici geri izleme (backtracking) kullanır. Belirsiz yinelemeler girdi uzunluğuna bağlı olarak üstel zaman alabilir.

### Değiştirme sözdizimi {#replacement-syntax}

Her iki değiştirme yöntemi de `$0` değerini tüm eşleşme, `$1`, `$2` ve sonraki sayıları yakalama grupları, `$$` değerini ise tek bir sabit dolar olarak okur. Bir grup numarasındaki tüm ardışık ondalık basamakları tüketirler. Eksik veya eşleşmeye katılmamış bir grup boş bir dizgi katkısı verir. `$x` gibi sıradan metinle izlenen bir dolar sabit kalır.

### Yakalama grupları {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Eşleşmeye katılmayan bir grup boş bir dizgi katkısı verir.

---

## Etiketli sabitler {#tagged-literals}

Etiketli dizgi sabitleri için derleme zamanı ve çalışma zamanı doğrulayıcıları.
Tanınan etiketler (her biri bir `validate_<tag>(literal_text)` çalışma zamanı
denetimine derlenir; `false` durumunda panikler):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (varsayılan olarak kaçışlı)
url#"https://example.com/search?q=${q}"        // → Url (URL kodlamalı)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Çalışma zamanı doğrulayıcıları {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // { } / [ ] / " " ile başlamalı
public fn validate_sql(s: Text)  -> Bool   // SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH ile başlamalı (büyük/küçük harf duyarsız);
public fn validate_uri(s: Text)  -> Bool   // :// içermeli;
```

Bu doğrulayıcılar tam ayrıştırıcılar değil, **yapısal biçim** denetimleridir —
açıkça bozuk girdileri reddederler ancak sözdizimsel geçerliliği garanti
etmezler. Tam doğrulama için değeri amaca özel bir ayrıştırıcıdan geçirin
(`json.parse(&t)`, `sql.parse(&t)`, ...).

Bilinmeyen etiketler `@meta_macro` aracılığıyla kullanıcı tanımlı hale gelir — bkz.
[üstprogramlama](/tr/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Tekrarlanan bellek ayırma olmadan artımlı metin oluşturma. Büyüyen tek bir
`Text` arabelleği ile desteklenir; bayt başına amortismana tabi O(1).

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // '\n' ekler

let s = b.build();                       // arabelleği klonlar (oluşturucu yeniden kullanılabilir)
let s2 = b.into_text();                  // oluşturucuyu tüketir
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // text + '\n' ekler
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // klonla
b.into_text() -> Text                      // tüket
b.clone()     -> TextBuilder
```

`Debug`, `Display`, `Clone`, `Default`, `Length` protokollerini uygular.

---

## Büyük/küçük harfe duyarsız karşılaştırma {#case-folded-comparison}

ASCII alt kümesi büyük/küçük harf katlama — SQLite'ın belgelenmiş `NOCASE`
harmanlama (collation) anlambilimiyle eşleşir. ASCII olmayan baytlar
değiştirilmeden geçer; tam Unicode büyük/küçük harf katlama (`CaseFolding.txt`,
durum = C+S+T) için `cog.verum.collation-icu` paketini etkinleştirin.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Katlama
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Karşılaştırma — bellek ayırmaz; bayt bazlı büyük/küçük harfe duyarsız
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| İşlev | Davranış |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; aksi halde özdeş |
| `fold_byte_ascii(b)` | Bayt varyantı — çağrıcı ASCII olduğunu önceden doğrulamıştır (`b < 0x80`) |
| `fold_text_ascii(s)` | Tüm dizgi ASCII küçük harf; ASCII olmayanlar dokunulmadan kalır |
| `compare_ascii_nocase(a, b)` | `Ordering` — katlanmış baytlar üzerinde sözlük sırası |
| `equal_ascii_nocase(a, b)` | Boole eşitliği, erken çıkışlı |

Yerel SQLite uyarlamasının hazır olarak sunduğu harmanlama olan
`core.database.sqlite.native.l2_record.collation.NOCASE` tarafından kullanılır.

---

## Sayısal metin gösterimleri {#numeric-text-representations}

`core.text.numeric` altında beş alt modül bulunur (tam başvuru için bkz. [`core.text.numeric`](./decimal.md)):

| Modül | Tür | Amaç |
|---|---|---|
| `decimal` | `Decimal` *(özel `coefficient`, `scale`)* | Sabit duyarlıklı (ölçek 0..=18, 64 bit işaretli `Int` katsayı). PG `NUMERIC` kodeki. Finansal iş yükleri. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Keyfi duyarlıklı işaretli tam sayı (`10^9` tabanlı parçalar, little-endian). |
| `bigdecimal` | `BigDecimal` *(özel `coefficient`, `scale`)* | `BigInt` katsayılı `Decimal` kardeşi. 1024'e kadar ölçek. |
| `rational` | `Rational` *(özel `numerator`, `denominator`)* | Kurallı indirgenmiş biçimde tam rasyonel aritmetik (Öklid EBOB). |
| `modular` | (serbest işlevler) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

`core.text.numeric` genelinde standart protokol kapsamı:

- `Decimal`; `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular.
- `RoundingMode`; `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.
- `BigInt`, `BigDecimal` ve `Rational` her biri `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Ord` uygular.
- Beş hata türünün tamamı (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) `Clone`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode`, `HalfEven | HalfUp | HalfDown | Truncate` değerlerinden biridir.

`DecimalError` şunlardan biridir:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Sabitler: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Çarpma okul yöntemiyle O(N×M); bölme Knuth Algoritma D kullanır.

### `BigDecimal` {#bigdecimal}

`Decimal` ile aynı yüzeye sahiptir ancak `BigInt` katsayısı kullanır. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Tam rasyonel aritmetik. Her zaman kurallıdır (EBOB ile indirgenmiş). API,
`add` / `sub` / `mul` / `div` / `reciprocal` ve `parse_rational` içerir.

### `modular` {#modular}

`BigInt` üzerinde sayı kuramı serbest işlevleri:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // a*x + b*y = g ile (g, x, y)
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Uygulama notları {#implementation-notes}

- **Depolama**: yorumlayıcı, altı adede kadar UTF-8 baytını doğrudan bir
  değer içinde kodlayabilir. Daha büyük değerler bir tanımlayıcı (descriptor)
  ve bayt depolaması kullanır. Yerel depolama ayrı bir gösterime sahiptir;
  iki düzen de taşınabilir bir kaynak düzeyi ABI değildir.
- **UTF-8 kod çözme.** Hata durumunda `from_utf8`, `valid_up_to()` yöntemi
  geçerli önekin bayt cinsinden uzunluğunu veren bir `Utf8Error` döndürür.
  `from_utf8_lossy`, bozuk bir dizinin her en büyük alt parçası için bir
  `U+FFFD` üretir. Örneğin, `E2 82 41` dizisi `�A` olarak, `FF FF` dizisi
  ise `��` olarak çözülür. Genel `push_byte` yöntemi, çağrıcının geçerli
  UTF-8 korumasını bekler. Keyfi girdi için bir bayt koleksiyonu kullanın.
  [Unicode Standardı, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` ve `Text` karşılaştırması**: `&Text` ödünç alınmış biçimdir
  (geçirmesi ucuzdur); `Text` sahipli biçimdir. `AsRef<Text>` gibi protokoller
  çoğu API'nin her ikisini de kabul etmesini sağlar.
- **Birleştirme maliyeti**: `s + &t` yeni bir `Text` ayırır. Yoğun oluşturma
  için `TextBuilder` kullanın.

## Örnek — sözcük sıklığı sayacı {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Uyumluluk ve bilinen kısıtlamalar {#conformance-defects}

`core-tests/text/` paketi sözleşmeyi her alt modül genelinde sabitler:

| Alt modül | Durum | Uyumluluk paketi ve mevcut notlar |
|---|---|---|
| `text/text` | **kısmi** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — `core.text.ParseError` ile `core.cli.error.ParseError` arasındaki `mount` kapsamlı ad belirsizliği giderme, AOT kullanıcı kodunda kısıtlı kalmaktadır. |
| `text/char` | **kısmi** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — temel Unicode sınıflandırma ve kodlama yorumlayıcı altında geçer; küçük uç durum gerilemeleri izlenmeye devam etmektedir. |
| `text/case_fold` | **kararlı** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — yalnızca ASCII büyük/küçük harf katlama (SQLite `NOCASE` anlambilimi; ASCII olmayan baytlar değişmeden geçer) yorumlayıcı altında geçer. |
| `text/builder` | **kararlı** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — artımlı metin oluşturma yorumlayıcı altında geçer. |
| `text/format` | **kararlı** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — `&Primitive` biçimlendirme yardımcıları için açık yerel başvuru çözme bağlamaları kullanır (aşağıya bakın). |
| `text/regex` | **kararlı** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — saf Verum düzenli ifade derlemesi, arama, yakalama, bölme ve değiştirme yorumlayıcı altında geçer. |
| `text/tagged_literals` | **kararlı** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — JSON, SQL ve URI etiketli sabitleri için yapısal doğrulayıcılar yorumlayıcı altında geçer. |
| `text/numeric/decimal` | **kısmi** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — aritmetik negasyon ve bağımlı işlemler kısmi kalmaktadır. |
| `text/numeric/bigint` | **kararlı** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — keyfi duyarlıklı tamsayı aritmetiği yorumlayıcı altında geçer. |
| `text/numeric/bigdecimal` | **kısmi** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — kurucular ve işaret korumaları geçer; toplama ve çarpma kısmi kalmaktadır. |
| `text/numeric/rational` | **kararlı** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — tam indirgenmiş rasyonel aritmetik yorumlayıcı altında geçer. |
| `text/numeric/modular` | **kararlı** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — EBOB, modüler üs alma/ters/karekök, asallık ve CRT yorumlayıcı altında geçer. |

### Temel derleyici ve çalışma zamanı kısıtlamaları {#highest-leverage-open-defects}

Derleyici düzeyindeki iki kısıtlama alt akış `core.text` kullanıcılarını etkiler:

| Alan | Mevcut kısıtlama |
|---|---|
| AOT `mount` kapsamlı ad çözümleme | Yerel AOT derlemelerinde kullanıcı kodundaki nitelenmemiş `ParseError`, `core.text.ParseError` ve `core.cli.error.ParseError` arasında çakışabilir; her iki modül de bağlandığında yolu açıkça niteleyin. |
| İlkel türlerde otomatik başvuru çözme | Doğrudan bir `&Primitive` parametresi üzerinde değer-alıcılı bir yöntem çağırmak (`value.to_hex()`), başvurusu çözülmüş skaler yerine başvuru bitlerini iletebilir; `core.text.format` bunu açık yerel başvuru çözme bağlamalarıyla önler. |

#### Biçimlendirme sözleşmesi {#formatting-contract}

`public fn f(value: &Primitive)` biçimindeki ve `value` üzerinde değer-özlü
(`value-self`) bir yöntem çağıran standart kütüphane serbest işlevleri, başvuru
çözmeyi yerel bir bağlama üzerinden somutlaştırır:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // yeni bir Int yazmacına somutlaştırır
    v.to_hex()
}
```

Doğrudan `value.to_hex()` çağırmak başvurusu çözülmüş `Int` değeri yerine
CBGR başvuru yazmacını iletir ve `(*value).to_hex()` yorumlayıcıda yeniden aynı
dağıtım biçimine katlanır. `let v: Int = *value;` biçiminde somutlaştırmak
skaler değerin temiz bir şekilde iletilmesini sağlar (`format_lower_exp` ve
`format_upper_exp` tarafından `float_to_exp(*value, 6, false)` üzerinden
kullanılan kalıbın aynısı).

#### İlkel yöntem dağıtım sözleşmesi {#architectural-rule-pinned-by-the-b-close}

Temeldeki bir NaN-kutulanmış çalışma zamanı türünü paylaşan ilkel türler
(`Char → Int`, `Byte → Int`, `Float32 → Float`), `@intrinsic("...")`
indirmesi olağan kullanıcı yöntem çağrısı noktalarında tetiklenmeyen `&mut`
argümanlı yöntemler için (`ch.encode_utf8(...)` gibi) açık yöntem dağıtım
işleyicileri gerektirir; çünkü dinamik yöntem dağıtımı alıcının çalışma zamanı
türünü anahtar olarak kullanır.

## Ayrıca bkz. {#see-also}

- [`base`](/tr/docs/stdlib/base) — `Display`, `Debug`, `FromStr`, `ToString` protokolleri.
- [`io`](/tr/docs/stdlib/io) — Akışlı metin G/Ç için `Read` / `Write`.
- [`collections`](/tr/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Dil → iyileştirme türleri](/tr/docs/language/refinement-types) — ör. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
