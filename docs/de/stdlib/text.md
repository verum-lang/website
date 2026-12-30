---
sidebar_position: 3
title: text
description: "Text, Char, Format-Strings, Regex, Tagged Literals, Case-Folding, TextBuilder und numerische Textdarstellungen."
status: partial
status_detail: "Die Text- und Zeichen-APIs verfügen über eine teilweise Interpreter- und Native-Abdeckung. Zu den abgedeckten Modulbereichen gehören Kerntext, Zeichen, Case-Folding, der Builder, Formatierung, reguläre Ausdrücke, Tagged Literals, Bytes, Copy-on-Write und Speicherverwaltung. Numerische Formatierung und prozessübergreifende Regressionsfälle weisen weiterhin Einschränkungen auf."
status_defects:
  - area: "Text"
    summary: "Zwei eingegrenzte Defekte verbleiben, und beide treten nur auf, wenn sich mehrere Tests einen Prozess teilen: das Sortieren über einen Vergleich, der Less zurückgibt, sowie ein Fold, der einen formatierten String aufbaut. Keiner von beiden lässt sich in einem eigenständigen Programm reproduzieren."
  - area: "Char"
    summary: "Zwei Prüfungen bleiben für einen ASCII-Vergleich ohne Beachtung der Groß-/Kleinschreibung sowie für eine Klassifizierung der allgemeinen Kategorie bestehen."
  - area: "Numerik"
    summary: "decimal ist das schwächste Modul im Baum — die Negation auf einem Ganzzahl-Empfänger wird nicht dispatcht, und die nachgelagerten Fehler ergeben sich daraus. bigint ist vollständig."
locale: "de"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/de/docs/stdlib/text"
---

# `core.text` — UTF-8-Text, Char, Formatierung, Regex {#core-text-utf-8-text-char-formatting-regex}

> **Statuslegende.** Siehe [Status-Badge-System der Standardbibliothek](/de/docs/stdlib/overview#stdlib-status-badge-system).
>
> Der Typ `Text` ist nach `Int` der am häufigsten verwendete Empfänger in der Standardbibliothek,
> sodass sich jeder Defekt in `Text` weitreichend auswirkt. Die Konformitäts-Suite unter
> `core-tests/text/` fixiert jedes Verhalten der öffentlichen API mit `@test`, jedes
> algebraische Gesetz mit `@property`/erschöpfenden Durchläufen, jede modulübergreifende
> Integration in der Standardbibliothek mit `@test` und jeden aktiven Defekt mit einem per `@ignore`
> markierten Regressionstest. Sobald ein Defekt behoben ist, sollte das Entfernen von `@ignore`
> den Test unmittelbar grün werden lassen.

`Text` ist der UTF-8-String-Typ von Verum: über `&mut` direkt am Speicherort
veränderbar, mit Small-String-Speicherung für kurze Werte. Seine Quellfelder
sind `{ptr: &unsafe Byte, len: Int, cap: Int}`. Die Laufzeitumgebung verfolgt
zusätzlich die Speichereigentümerschaft; die Kapazität allein identifiziert
weder den Allokator noch erlaubt sie die Freigabe des Puffers. Diese Felder
definieren kein portables externes ABI.

- **Ring-Platzierung (`core/rings.toml`):** `text.text`, `text.char` und `text.binary64` (IEEE-754-Dezimal-zu-Binary64-Parsing) liegen in **Ring 0 (`primitive`)**, und `Text` wird automatisch über `core.prelude` re-exportiert. Das Umbrella-Modul `core.text` sowie `format`, `regex`, `builder`, `case_fold`, `tagged_literals` und `numeric` liegen in **Ring 2 (`data`)**.
- **Mount-Pfad:** `Text` steht ohne Mount zur Verfügung; binden Sie zusätzliche Hilfsfunktionen aus `core.text.{...}`, `core.text.prelude.*` oder bestimmten Untermodulen (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`) ein.

### Eine Text-API wählen {#choosing-a-text-api}

| Bedarf | API / Submodul | Warum |
|---|---|---|
| Allgemeine UTF-8-Strings | `Text` (`core.prelude`) | In-Place-Mutation über `&mut`, Small-String-Speicherung, vollständiges UTF-8-Slicing und Iteratoren |
| Inkrementeller Aufbau in Schleifen | `TextBuilder` (`core.text.builder`) | Vorab allozierter Puffer, der quadratische Reallokationen beim Anhängen vermeidet |
| Musterabgleich und Extraktion | `Regex` (`core.text.regex`) | Rein in Verum implementierte, stufenunabhängige Engine für reguläre Ausdrücke |
| Interpolation und benutzerdefinierte Formatierung | `f"..."` / `core.text.format` | Format-Literale zur Kompilierzeit plus `Formatter`, Basiskonvertierung sowie `Display`/`Debug`-Helfer |
| ASCII-Vergleich ohne Beachtung der Groß-/Kleinschreibung | `core.text.case_fold` | SQLite-kompatibles ASCII-`NOCASE`-Case-Folding und Vergleiche |
| Numerische Strings beliebiger Genauigkeit | `core.text.numeric.{bigint, decimal, rational}` | Exakte Ganzzahlen (`BigInt`), Dezimalzahlen (`Decimal`, `BigDecimal`) und rationale Zahlen |

## Schnellstart {#quick-start}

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

### Konvertierungen auf einen Blick {#text-conversions}

| Von → Nach | Idiomatischer Ausdruck | Hinweise |
|---|---|---|
| `Text` → `&Text` | `&s` (oder `&"literal"`) | Zero-Copy-Borrow; erforderlich für `&Text`-Parameter |
| `Text` → `&[Byte]` | `s.as_bytes()` | UTF-8-Byte-Slice ohne Allokation |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Validiert UTF-8 |
| Wiederholte Konkatenation → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Vermeidet quadratische Reallokationen in Schleifen |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Geprüftes Parsing mit Rückgabe von `Result` |
| Ganzzahlen / Dezimalzahlen beliebiger Genauigkeit | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) und `Decimal` |

| Datei | Inhalt | Status |
|---|---|---|
| [`text.vr`](#text) | `Text`-UTF-8-API, Iteratoren (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char`-Klassifizierung, UTF-16-Kodierung, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — sieben Operationen auf der reinen Verum-Engine (`regex_engine.vr`), stufenunabhängig | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` Laufzeit-Validatoren | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (nur ASCII, SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — inkrementeller String-Aufbau | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Statusvokabular — geteilt mit dem Konformitätsinventar (`core-tests/INVENTORY.md`); jede Modulzeile oben sowie unter [Konformität & bekannte Einschränkungen](#conformance-defects) verlinkt direkt auf ihren Konformitätssuiten-Ordner:

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, plus die Abdeckungsschwelle, die das Konformitätsinventar für seine höchste Stufe festlegt: algebraische Gesetze durch Property-Tests abgesichert, modulübergreifende Standardbibliothek-Integration verifiziert und die Audit-Befunde des Moduls umgesetzt oder weitergeleitet. Ein **stable**-Modul steigt zu **complete** auf, sobald diese Punkte erfüllt sind — beide Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode ist konformitätsgetestet. Algebraische Gesetze sind durch erschöpfende oder großflächige Property-Tests abgesichert. Die modulübergreifende Integration in der Standardbibliothek ist verifiziert. Interpreter und AOT stimmen bei jedem Test überein. Sicher für den Produktiveinsatz. |
| **partial** | Eine Teilmenge der öffentlichen API ist konformitätsgetestet und stabil. Der Rest wird in `regression_test.vr` über per `@ignore` markierte Tests geprüft, die genau die Defekte fixieren, die eine vollständige Abdeckung blockieren. Die nicht ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Konformität & bekannte Einschränkungen“ dokumentiert. |
| **regression-only** | Das Modul wird durch vorgelagerte Defekte auf Ebene der Standardbibliothek oder Sprache blockiert. Tests der öffentlichen API laufen noch nicht durch — es existieren nur `@ignore`-Regressionstests, um die Fehlerbilder festzuhalten. Bis zur Hochstufung in der Produktion meiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul wurde noch nicht durch die Konformitäts-Suite `core-tests/` geführt. Die aktuelle Seite ist eine Best-Effort-Momentaufnahme des Quellcodes und kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitäts-Suite wurde für dieses Modul nicht ausgeführt, daher stellt kein Eintrag in seiner Zeile einen Messwert dar. Unterschied zu **undocumented**: Das Modul IST in `core-tests/` eingebunden, es wurde jedoch seit der Liveness-Prüfung, die ein solches Ergebnis verlangt, kein Resultat aufgezeichnet. |

`Text` implementiert: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (sowie `FromStr` für jeden primitiven Typ über `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Konstruktion {#construction}

```verum
let s: Text = "hello";                 // statisches Literal (cap = 0)
let s2 = Text.new();                   // leer
let s3 = Text.with_capacity(64);       // vorallokiert; len() == 0
let s4 = Text.try_with_capacity(1024); // fehlbares Gegenstück
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // Alias für from_utf8 (Kompatibilitätsalias)
let s6 = Text.from_utf8_lossy(bytes);  // ersetzt fehlerhaftes UTF-8 durch U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD bei ungepaarten Surrogaten
let s9 = Text.from_char('A');          // Text mit einem einzelnen Zeichen
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // Format-Literal
```

### Länge & Kapazität {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` zählt initialisierte UTF-8-Bytes einschließlich eingebetteter NUL-Bytes.
`char_count()` zählt Unicode-Skalarwerte. `as_bytes()` leiht die initialisierten
Bytes aus. Reservekapazität und das abschließende NUL-Terminator-Byte liegen außerhalb dieser Sicht.

#### Kapazitätsverfolgung {#capacity-tracking}

`capacity()` ist die Anzahl an Bytes, die der aktuelle Speicherbereich aufnehmen kann. Ein fester Textwert
meldet seine Byte-Länge. `Text.with_capacity(n)` erzeugt einen leeren Text
mit Platz für mindestens `n` Bytes, wenn `n` positiv ist. Nicht-positive Angaben
erzeugen einen leeren Text mit Kapazität null.

Das Anhängen über die reservierte Kapazität hinaus vergrößert denselben Textwert. Beispielsweise
hinterlässt das Anfügen der Bytes für `a` und `b` an `Text.with_capacity(1)` einen
Wert gleich `"ab"` mit einer Byte-Länge von zwei.

`Text.try_with_capacity(n)` meldet Allokationsfehler über `AllocError`.
Wenn das Hinzufügen des Terminators überlaufen würde, gibt sie vor der Allokation
`AllocError.CapacityOverflow { requested: n }` zurück.
`Text.with_capacity(n)` panikt bei einem Allokationsfehler.

Eine besessene Kopie bewahrt die initialisierten Bytes. Reservekapazität gehört zum
jeweiligen Puffer. Verwenden Sie `reserve` auf der Kopie, wenn sie Platz für weitere Bytes benötigt.

Natives Kopieren setzt einen lebendigen, gültigen `Text`-Record und einen gültigen Hintergrundpuffer voraus; es
validiert keine beliebigen `unsafe`-Zeiger. Besessene lokale Variablen und Parameter
verwenden typisierte Bereinigung, wobei die Speichereigentümerschaft von der allokierenden Operation bereitgestellt wird.
Zuweisungen an besessene lokale Variablen und Record-Felder geben ihren vorherigen Speicher frei; gepoolte Literal-Bytes
bleiben gemeinsam genutzt. Die vollständige Freigabe über alle Container und Ausnahmepfade hinweg
ist noch nicht verifiziert. Siehe
[Besessene Werte kopieren](../language/references.md#copying-owned-values).

### Indizierung (byte- und zeichenbasiert) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // rohes Byte
s.char_at(byte_idx)  -> Maybe<Char>            // Zeichen ab byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ter Unicode-Skalarwert
s.byte_index_of_char(n) -> Maybe<Int>          // Byte-Offset des n-ten Zeichens
s.is_char_boundary(idx) -> Bool                // sicherer Byte-Trennzeitpunkt
```

`Text` ist **nicht** zeichenindiziert — `s[i]` wäre bei UTF-8 mehrdeutig
und wird bewusst nicht angeboten.

### Iteration {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (trennt bei '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — siehe unten
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — siehe unten
s.to_chars()     -> List<Char>     // Kurzform zum Einsammeln in eine Liste, MATERIALISIERT
```

Die Liste enthält ein Element pro Unicode-Skalarwert in Quellreihenfolge. Beispielsweise liefert `"Aλ🙂".to_chars()` das Ergebnis `['A', 'λ', '🙂']`. Leerer Text erzeugt eine leere Liste.

:::danger{title="matches und match_indices liefern auf Stufe 0 LEER"}
Geprüft — und es handelt sich um ein falsches Ergebnis statt um einen Absturz:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // läuft nullmal durch
```

Beim manuellen Durchschalten des Iterators zeigt sich, dass bereits das erste `next()` mit
`Maybe.None` antwortet, während die beiden Einzelschritte seines Rumpfes — `slice` und danach
`find` — beide erfolgreich sind, wenn sie direkt an der Aufrufstelle im selben
Programm geschrieben werden. Ein Aufrufer, der Treffer zählt, erhält daher null und läuft weiter.

Verwenden Sie `find` in einer Schleife und rücken Sie nach jedem Treffer vor, bis der Fehler behoben ist.
:::

`lines`, `matches` und `match_indices` liefern BESESSENEN `Text`, nicht `&Text` —
`Lines.next` gibt `Maybe<Text>` zurück. Jede Zeile ist eine neue Allokation, sodass
das Zerlegen einer großen Datei in Zeilen den Speicherbedarf der Datei erneut verursacht. Der
Empfänger ist `&self` und bleibt für die Lebensdauer des Iterators ausgeliehen;
besessen sind die ELEMENTE.

Die vier Kern-Iteratortypen (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implementieren `Iterator`, `IntoIterator` und `FusedIterator`; `TextMatches`
und `TextMatchIndices` implementieren `Iterator` und `IntoIterator`.

### Slicing {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // Byte-Bereich
s.substring(start_byte, end_byte) -> Text      // Byte-Bereich (delegiert an slice)
s.split_at(mid: Int) -> (Text, Text)           // Byte-Aufteilung
```

`slice(start_byte, end_byte)` validiert sowohl den Byte-Bereich (`0 <= start <= end <= s.len()`) als auch die UTF-8-Zeichengrenzen an beiden Endpunkten und löst eine Panic aus, wenn einer der Indizes außerhalb des gültigen Bereichs liegt oder in einen Mehrbyte-Codepunkt fällt:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Prädikate {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // jedes Zeichen is_numeric
s.is_alphabetic() -> Bool              // jedes Zeichen is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // jedes Zeichen is_whitespace; "" → false
s.is_blank() -> Bool                   // leer oder nur Whitespace
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Suchen {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // erster Byte-Index (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // letzter Byte-Index
s.find_char(ch: Char) -> Maybe<Int>            // erstes Byte des Zeichens
s.index_of(needle: &Text) -> Maybe<Int>        // Alias für find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // nicht-überlappende Anzahl
s.count_matches(pattern: &Text) -> Int         // Alias für count
```

### Aufteilen {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // Teile RECHTS-ZUERST
s.rsplitn(n: Int, sep: &Text) -> List<Text> // rechts-zuerst; ungeteilter
                                            //   Rest ist das LETZTE Element
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // Trennzeichen beibehalten
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // Alias für split_whitespace
s.lines() -> Lines
```

> **Reihenfolgevertrag von `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` und
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — die branchenübliche
> Rechts-zuerst-Reihenfolge, fixiert durch die `regression_z_rsplit*`-Kontrollen
> in `core-tests/text/text/regression_test.vr`.

### Trimmen & Entfernen {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // einzelnes Char ohne Allokation eines 1-Zeichen-Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(Rest) bei Treffer, sonst None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // Rest bei Treffer, sonst self
s.remove_suffix(suffix: &Text) -> Text
```

### Groß-/Kleinschreibung {#case-conversion}

```verum
s.to_uppercase() -> Text                       // vollständiges Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // Alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // schneller; nur ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // erstes Zeichen groß
s.to_title_case() -> Text                      // jedes Wort großgeschrieben
s.swapcase() -> Text                           // groß↔klein
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // in-place, &mut self
s.make_ascii_lowercase()
```

> **In-place-Umwandlung der Groß-/Kleinschreibung.** `make_ascii_*` ist als
> Neuaufbau mit Zuweisung (`*self = self.to_ascii_*()`) implementiert, was für
> jede `Text`-Form korrekt ist (SSO-Inline-Wert, statisches Literal, Heap-Record).
> Die Testabdeckung unterscheidet jede Repräsentation über
> `regression_z_make_ascii_*` (ein Guard pro Repräsentationsklasse).

### Ersetzen {#replacement}

`Text.replace` sucht von links nach rechts und springt über jeden Treffer hinweg.
Beispielsweise gibt `"ababa".replace(&"aba", &"X")` das Ergebnis `"Xba"` zurück. Ein leeres
Muster lässt die Eingabe unverändert. Lehnt der Allokator die Größe des
Ersetzungstextes ab, löst der Aufruf eine Allokations-Panic aus.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // alle Treffer
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutation (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Hängt vorzeichenbehaftete Dezimalziffern an den aktuellen Puffer an. |
| `s.push_byte(b: Byte)` | setzt gültigen UTF-8-Kontext voraus |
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

### Auffüllen & Zentrieren {#padding-centering}

`pad_left`, `pad_right` und `pad_center` messen die Breite in Unicode-Skalarwerten.
Jede Füllposition nimmt ein vollständiges `Char` auf. Das linksseitige Auffüllen von `é7` auf
eine Breite von vier mit `界` ergibt `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // rechtsbündig, links auffüllen
s.pad_right(width: Int, fill: Char) -> Text    // linksbündig, rechts auffüllen
s.pad_start(width: Int, fill: Char) -> Text    // Alias für pad_left
s.pad_end(width: Int, fill: Char) -> Text      // Alias für pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // numerisch mit Nullen auffüllen
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size Leerzeichen
```

### Verketten / Verbinden / Wiederholen / Umkehren {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // nach Unicode-Skalarwerten
```

### Parsen & Konvertierung {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panikt bei ungültiger Eingabe
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // konsumiert
s.encode_utf16() -> List<Int>
```

`parse_float()` akzeptiert eine vollständige vorzeichenbehaftete Dezimalzahl mit optionalem Dezimalpunkt und
Exponenten. Sie rundet auf den nächstgelegenen `binary64`-Wert und wählt bei exaktem Mittelpunkt
den geraden Signifikanden. Beispielsweise wird `"0.75"` exakt dargestellt,
und `"5e-324"` rundet auf die kleinste positive subnormale Zahl. Werte
oberhalb der Überlaufschwelle runden auf vorzeichenbehaftetes Unendlich.

`to_float()` liest ein Dezimalpräfix nach führendem Whitespace. Beispielsweise
gibt `"  +.75tail".to_float()` den Wert `0.75` zurück. Dieselbe Eingabe liefert mit
`parse_float()` einen `ParseError`.

`FromStr` ist für `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` sowie `Text` selbst implementiert (`Int64`/`ISize`, `USize` und `Float64`
erben `FromStr` über ihre Protokollkohärenz-Aliase `Int`,
`UInt64` und `Float`).

### Inkrementeller Aufbau {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // über AddAssign

// Bei starker Verkettung: TextBuilder bevorzugen (siehe unten)
```

### Fallstricke {#pitfalls}

- **Byte-Index ≠ Zeichenindex** — `s.find(&"…") -> Maybe<Int>` liefert einen
  Byte-Offset. Das Slicen nach einem Zeichen-Offset erfordert `byte_index_of_char`
  oder `char_indices()`.
- **Literal-Speicher wird gemeinsam genutzt** — `truncate` legt besessenen Speicher an, bevor
  ein durch ein Literal gestützter Wert verkürzt wird. Es bewahrt UTF-8-Zeichengrenzen
  und lehnt negative Längen ab. `clear` nutzt dieselbe Kürzungsoperation.
- **Einfügen / Entfernen auf veränderbarem `Text`** — Zeichen-Einfüge- und
  Entfernungsmethoden, die eine `&mut Char`-Dereferenzierung erfordern, haben
  bekannte Einschränkungen auf manchen Dispatch-Pfaden; bevorzugen Sie beim
  schrittweisen Aufbau von Zeichenketten `TextBuilder` oder Slice-basierte
  Konstruktion.

### Fehlertypen {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implementiert Display, Debug, Eq
public type Utf16Error is { index: Int };              // implementiert Display, Debug, Eq
public type ParseError is { public message: Text };    // implementiert Display, Debug, Eq
```

---

## `Char` {#char}

`Char` ist ein Unicode-Skalarwert (bis `U+10FFFF`, ohne
Surrogate).

### ASCII-Klassifizierung {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode-Klassifizierung {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Konvertierung {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // vollständiges Unicode
c.make_ascii_uppercase()                                        // &mut self, in-place
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8- / UTF-16-Kodierung {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 oder 4
c.len_utf16() -> Int                 // 1 oder 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // gibt geschriebene Bytes zurück
c.encode_utf16(buf: &mut [Int])  -> Int     // gibt geschriebene Code-Units zurück
```

### Unicode-Kategorien {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` gibt eine der 30 von Unicode 17.0 definierten Kategorien zurück.
Beispielsweise ist `'ǅ'` ein Titlecase-Buchstabe (`GeneralCategory.Lt`) und `'Ⅻ'` eine
Buchstabenzahl (`GeneralCategory.Nl`). Die Kategorie `Cs` beschreibt Surrogat-Codepunkte,
die außerhalb des Bereichs gültiger `Char`-Werte liegen.
[Unicode-General_Category-Daten](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Buchstabe
    | Mn | Mc | Me                                // Markierung
    | Nd | Nl | No                                // Zahl
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Zeichensetzung
    | Sm | Sc | Sk | So                           // Symbol
    | Zs | Zl | Zp                                // Trennzeichen
    | Cc | Cf | Cs | Co | Cn;                     // Sonstiges
```

Gruppenprädikate (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implementiert `Debug`.

### `CharPattern` — Zeichenprädikat-Protokoll {#charpattern-character-predicate-protocol}

`CharPattern` wird implementiert von `Char` (passt auf sich selbst), `fn(Char) -> Bool`
(beliebiges Prädikat), `AnyChar` (erstellt über `char_any_of(&[c1, c2, ...])`)
sowie `CharRange` (erstellt über `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // Alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Einzelne Zeichen mit CharPattern prüfen:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches nimmt &Text; verwenden Sie trim_matches_char für ein einzelnes Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Format-Strings — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug-Format
let hex = f"{byte:02X}";                 // 2-stelliges Hex in Großbuchstaben
let pct = f"{ratio:.2%}";                // Prozentangabe mit 2 Nachkommastellen
let pad = f"{name:>20}";                 // rechtsbündig, Breite 20
let lz  = f"{n:05}";                     // mit Nullen aufgefüllt, Breite 5
```

### Grammatik der Formatspezifizierer {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Feld | Werte |
|---|---|
| `fill` | beliebiges Zeichen (Standard: Leerzeichen) |
| `align` | `<` links, `>` rechts, `^` zentriert |
| `sign` | `+` immer, `-` nur negativ (Standard), Leerzeichen für führendes Leerzeichen |
| `#` | alternative Form (`0x` für Hex, `0b` für Binär, …) |
| `0` | numerische Werte mit Nullen auffüllen |
| `width` | Ganzzahl; oder `*`, um aus dem nächsten Argument zu lesen |
| `precision` | Ganzzahl; steuert Nachkommastellen / Kürzung von Strings |
| `type` | `?` Debug, `x`/`X` Hex, `o` Oktal, `b` Binär, `e`/`E` wissenschaftlich, `%` Prozent |

### Beispiele {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // auf 5 Zeichen kürzen
```

---

## Formatierung {#formatting-write}

:::note{title="Byte-Senken-Protokoll Write"}
`core.text.format` definiert kein eigenes `Write`-Protokoll — [`core.io.protocols.Write`](/de/docs/stdlib/io) ist das einzige Byte-Senken-Protokoll in der gesamten Standardbibliothek. `core.text.format` stellt `WriteError` / `WriteErrorKind` bereit, re-exportiert die kanonischen Formatierungstypen aus `core.base.protocols` und definiert spezialisierte numerische Formatierungsprotokolle sowie Ausgabe-Hilfsfunktionen.
:::

### `WriteError` & `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` und `WriteError.buffer_full()` sind öffentliche Konstruktoren.
`WriteErrorKind` und `WriteError` implementieren beide `PartialEq`, `Eq`, `Display` und `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // Standard Left
public type Sign is Minus | Plus | Space;                 // Standard Minus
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

| Operation | Ergebnis |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Linksbündig, Leerzeichen-Füllung, Minuszeichen für negative Zahlen und dezimale Ganzzahlausgabe. |
| `spec.with_width(w)` | Setzt die minimale Feldbreite. |
| `spec.with_precision(p)` | Setzt die Genauigkeit. |
| `spec.with_align(a)` | Wählt linksbündige, rechtsbündige oder zentrierte Ausrichtung. |
| `spec.with_fill(c)` | Wählt das Füllzeichen. |
| `spec.zero_padded()` | Wählt rechtsbündige Ausrichtung und Nullen als Füllzeichen. |
| `spec.with_type(t)` | Wählt die Ganzzahlbasis über `'b'`, `'o'`, `'x'` oder `'X'`. |
| `spec.alternate_form()` | Fügt das Basispräfix hinzu, auch bei Null. |

Jeder Builder gibt die aktualisierte Spezifikation zurück. Beispielsweise schreibt ein Formatierer mit
`FormatSpec.new().with_type('x').alternate_form()` für Null `0x0` und für `Int.MIN`
`-0x8000000000000000`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Der Empfänger in jeder `Display`- / `Debug`-Implementierung (`TextFormatter` ist ein Alias für `Formatter`, definiert in `core.base.protocols` und re-exportiert durch `core.text.format`). `Formatter` stellt inhärente Schreibmethoden (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), Zugriffe auf die Spezifikation (`width`, `precision`, `align`, `fill`, `alternate`) sowie strukturierte Debug-Builder (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`) bereit.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Spezialisierte Formatierungsprotokolle {#specialized-formatting-protocols}

`core.text.format` definiert sechs spezialisierte Formatierungsprotokolle für alternative numerische Darstellungen:

| Protokoll | Formatspezifikator | Methode | Eingebaute Impl |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Komfortfunktionen zur Formatierung in `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // dezimal; behandelt Int.MIN sicher
int_to_text_radix(n: Int, radix: Int) -> Text    // Basis 2..=36, Kleinbuchstaben
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // Standardpräzision 6
format_upper_exp(value: &Float) -> Text          // Standardpräzision 6
```

### Debug-Hilfstypen {#debug-helpers}

Ein Builder leiht sein Ziel aus, bis die Formatierung abgeschlossen ist. Verwenden Sie `field` für
einen Struct oder ein Tupel, `entry` für eine Liste oder Map und `finish()`, um die
Darstellung auszugeben. Die Reihenfolge der Elemente entspricht der Reihenfolge, in der Sie die Werte hinzugefügt haben.

| Builder | Elemente | Beispielausgabe |
|---|---|---|
| `DebugStruct` | Benannte Felder | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Positionale Felder | `Pair(12, 7)` |
| `DebugList` | Werte | `[start, a, bc]` |
| `DebugMap` | Schlüssel-/Wert-Paare | `{left: 1, right: 2}` |

Beispielsweise kann eine Funktion einen veränderbaren Tupel-Builder entgegennehmen und beide
Koordinaten über deren `Debug`-Implementierungen formatieren.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Erstellen Sie den Builder mit `let mut fields = out.debug_tuple("Pair")` und übergeben Sie dann
`&mut fields` sowie die beiden Koordinaten an `pair_fields`.

`DebugList.entries` akzeptiert einen `Iterator`, dessen Elementtyp `Debug` implementiert.
Map-Builder formatieren jeden Schlüssel vor seinem Wert. Wenn ein Element einen
`FormatError` zurückgibt, bewahrt der Builder diesen Fehler auf, überspringt nachfolgende Elemente
und gibt ihn aus `finish()` zurück. Das Ziel behält seinen vorherigen Text.
Bei Erfolg wendet der Ziel-Formatierer seine aktive Formatspezifikation
auf jede geschriebene Komponente an.

### Ausgabefunktionen (erfordern `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // rein
format_debug_text(s: &Text) -> Text                   // rein; Text in Anführungszeichen/maskiert
format_display<T: Display>(value: &T) -> Text         // rein
dbg<T: Debug>(value: T) -> T                          // gibt auf stderr aus, reicht den Wert durch
```

`FmtResult` ist `Result<(), FormatError>` — der kanonische Rückgabetyp von
`Display.fmt` und `Debug.fmt_debug`.

### Modulkonstanten und `core.text.prelude` {#module-constants-and-core-text-prelude}

Definiert in `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // Inline-Byte-Kapazität für kurze Strings
public const MAX_UTF8_BYTES: Int = 4;               // maximale UTF-8-Bytes pro Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Für Dateien mit umfangreicher Formatierung und stdout-/stderr-Ausgabe holt `mount core.text.prelude.*;` in einem einzigen Mount `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` und `FormatSpec` in den Gültigkeitsbereich.

---

## Regex {#regex}

`Regex.new(pattern)` kompiliert ein Muster einmalig. Sie gibt `Result<Regex, RegexError>` zurück. Ein Parse-Fehler meldet den Byte-Offset, an dem das Parsen angehalten wurde. Behalten Sie den `Regex`-Wert, um mehrere Texte zu durchsuchen oder mehrere Operationen auf demselben Text anzuwenden.

| Methode | Ergebnis | Bedeutung |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Ob ein Treffer existiert |
| `find(text)` | `Maybe<Text>` | Erster Treffer |
| `find_all(text)` | `List<Text>` | Alle nicht-überlappenden Treffer |
| `replace(text, replacement)` | `Text` | Ersten Treffer ersetzen |
| `replace_all(text, replacement)` | `Text` | Jeden Treffer ersetzen |
| `split(text)` | `List<Text>` | Textsegmente zwischen Treffern |
| `captures(text)` | `Maybe<List<Text>>` | Gesamttreffer gefolgt von nummerierten Captures |
| `as_str()` | `Text` | Ursprüngliches Muster |

### Engine {#engine}

Alle sieben Matching-Operationen leihen dasselbe kompilierte Programm aus. Der [Matcher ist in Verum geschrieben](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Der Matcher unterstützt die folgenden Konstrukte.

| Funktion | Hinweise |
|---------|-------|
| Literale, `\.` `\$` `\\` `\n` `\t` `\r` | maskierte Literale |
| `[a-z]`, `[^…]` | Bereiche + Maskierungen innerhalb von Zeichenklassen |
| `\d \w \s` / `\D \W \S` | ASCII-Semantik |
| `.` | beliebiges Byte außer `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | gierig, über JEDES Atom inkl. Gruppen |
| `(…)` | positionale Captures; Gruppenquantifizierer verwenden das Capture der letzten Wiederholung |
| `a\|b` (oberste Ebene und gruppiert) | Alternation nach „leftmost-first“ |
| `^` `$` | Anker |

Der Matcher verwendet Backtracking. Mehrdeutige Wiederholungen können exponentielle Laufzeit in der Länge der Eingabe benötigen.

### Ersetzungssyntax {#replacement-syntax}

Beide Ersetzungsmethoden interpretieren `$0` als Gesamttreffer, `$1`, `$2` und nachfolgende Nummern als Capture-Gruppen und `$$` als ein literales Dollarzeichen. Sie verarbeiten alle aufeinanderfolgenden Dezimalziffern einer Gruppennummer. Eine fehlende oder nicht beteiligte Gruppe liefert einen leeren String. Ein Dollarzeichen gefolgt von gewöhnlichem Text, wie `$x`, bleibt wörtlich erhalten.

### Capture-Gruppen {#capture-groups}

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

Eine Gruppe, die nicht beteiligt war, liefert einen leeren String.

---

## Tagged Literals {#tagged-literals}

Compilezeit- und Laufzeit-Validatoren für getaggte String-Literale.
Erkannte Tags (jedes wird zu einer Laufzeitprüfung `validate_<tag>(literal_text)`
kompiliert; Panic bei `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (standardmäßig maskiert)
url#"https://example.com/search?q=${q}"        // → Url (URL-kodiert)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Laufzeit-Validatoren {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // muss mit { } / [ ] / " " beginnen
public fn validate_sql(s: Text)  -> Bool   // muss mit SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH beginnen (Groß-/Kleinschreibung ignoriert);
public fn validate_uri(s: Text)  -> Bool   // muss :// enthalten;
```

Diese Validatoren sind **Prüfungen der strukturellen Form**, keine vollständigen Parser —
sie weisen offensichtlich fehlerhafte Eingaben ab, garantieren aber keine
syntaktische Gültigkeit. Für eine vollständige Validierung leiten Sie den Wert durch einen
spezialisierten Parser (`json.parse(&t)`, `sql.parse(&t)`, …).

Unbekannte Tags werden über `@meta_macro` benutzerdefiniert — siehe
[Metaprogrammierung](/de/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Inkrementeller Textaufbau ohne wiederholte Allokation. Gestützt durch einen
einzelnen wachsenden `Text`-Puffer; amortisiert O(1) pro Byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // hängt '\n' an

let s = b.build();                       // klont den Puffer (Builder bleibt wiederverwendbar)
let s2 = b.into_text();                  // konsumiert den Builder
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // hängt Text + '\n' an
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // klonen
b.into_text() -> Text                      // konsumieren
b.clone()     -> TextBuilder
```

Implementiert `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Case-Folding-Vergleich {#case-folded-comparison}

Case-Folding für die ASCII-Teilmenge — entspricht der dokumentierten `NOCASE`-Kollationssemantik
von SQLite. Nicht-ASCII-Bytes werden unverändert durchgereicht; für vollständiges
Unicode-Case-Folding (`CaseFolding.txt`, Status = C+S+T) binden Sie optional
das Paket `cog.verum.collation-icu` ein.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Folding
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Vergleich — allokiert nicht; byteweise ohne Beachtung der Groß-/Kleinschreibung
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Funktion | Verhalten |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; sonst Identität |
| `fold_byte_ascii(b)` | Byte-Variante — Aufrufer hat ASCII vorab geprüft (`b < 0x80`) |
| `fold_text_ascii(s)` | ASCII-Kleinschreibung für den gesamten String; Nicht-ASCII unangetastet |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexikografisch über gefaltete Bytes |
| `equal_ascii_nocase(a, b)` | Boolesche Gleichheit, vorzeitiger Abbruch |

Verwendet von `core.database.sqlite.native.l2_record.collation.NOCASE`,
welches die Kollation ist, die der native SQLite-Port standardmäßig bereitstellt.

---

## Numerische Textdarstellungen {#numeric-text-representations}

Fünf Untermodule unter `core.text.numeric` (siehe [`core.text.numeric`](./decimal.md) für die vollständige Referenz):

| Modul | Typ | Zweck |
|---|---|---|
| `decimal` | `Decimal` *(private `coefficient`, `scale`)* | Festkommazahl (Skala 0..=18, vorzeichenbehafteter 64-Bit-`Int`-Koeffizient). PG-`NUMERIC`-Codec. Finanz-Workloads. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Vorzeichenbehaftete Ganzzahl beliebiger Genauigkeit (Blöcke zur Basis `10^9`, Little-Endian). |
| `bigdecimal` | `BigDecimal` *(private `coefficient`, `scale`)* | Schwestertyp zu `Decimal` mit `BigInt`-Koeffizient. Skala bis 1024. |
| `rational` | `Rational` *(private `numerator`, `denominator`)* | Exakte rationale Arithmetik in kanonischer gekürzter Form (euklidischer ggT). |
| `modular` | (freie Funktionen) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Abdeckung der Standardprotokolle in `core.text.numeric`:

- `Decimal` implementiert `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord`.
- `RoundingMode` implementiert `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` und `Eq`.
- `BigInt`, `BigDecimal` und `Rational` implementieren jeweils `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord`.
- Alle fünf Fehlertypen (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implementieren `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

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

`MAX_SCALE = 18`. `RoundingMode` ist `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` ist eine der Varianten:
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

Konstanten: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Die Multiplikation arbeitet klassisch mit O(N×M); die Division verwendet Knuth-Algorithmus D.

### `BigDecimal` {#bigdecimal}

Gleiche Oberfläche wie `Decimal`, jedoch mit `BigInt`-Koeffizient. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Exakte rationale Arithmetik. Immer kanonisch (ggT-gekürzt). Die API umfasst
`add` / `sub` / `mul` / `div` / `reciprocal` sowie `parse_rational`.

### `modular` {#modular}

Zahlentheoretische freie Funktionen über `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) mit a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Implementierungshinweise {#implementation-notes}

- **Speicherung**: Der Interpreter kann bis zu sechs UTF-8-Bytes direkt in
  einem Wert kodieren. Größere Werte verwenden einen Deskriptor und Byte-Speicher. Native Speicherung
  hat eine separate Repräsentation; keines der beiden Layouts ist ein portables ABI auf Quellebene.
- **UTF-8-Dekodierung.** Im Fehlerfall gibt `from_utf8` einen `Utf8Error` zurück, dessen
  `valid_up_to()` die Länge des gültigen Präfixes in Bytes liefert.
  `from_utf8_lossy` gibt ein `U+FFFD` für jeden maximalen Teilabschnitt einer fehlerhaften
  Sequenz aus. Beispielsweise dekodiert `E2 82 41` zu `�A`, und `FF FF` dekodiert zu
  `��`. Die öffentliche Methode `push_byte` erwartet, dass der Aufrufer gültiges
  UTF-8 bewahrt. Verwenden Sie für beliebige Eingaben eine Byte-Sammlung.
  [Unicode-Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs. `Text`**: `&Text` ist die ausgeliehene Form (günstig zu übergeben);
  `Text` ist besessen. Protokolle wie `AsRef<Text>` erlauben es den meisten APIs, beide entgegenzunehmen.
- **Verkettungskosten**: `s + &t` allokiert einen neuen `Text`. Für intensives
  Zusammensetzen verwenden Sie `TextBuilder`.

## Beispiel — Wortfrequenz-Zähler {#example-word-frequency-counter}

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

## Konformität & bekannte Einschränkungen {#conformance-defects}

Die Suite `core-tests/text/` sichert den Vertrag für jedes Untermodul ab:

| Untermodul | Status | Konformitätssuite & aktuelle Hinweise |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — die mount-gebundene Namensdisambiguierung zwischen `core.text.ParseError` und `core.cli.error.ParseError` bleibt im AOT-Benutzercode eingeschränkt. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — grundlegende Unicode-Klassifikation und -Kodierung bestehen unter dem Interpreter; kleinere Randfall-Regressionen werden weiter verfolgt. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — ASCII-Case-Folding (SQLite-`NOCASE`-Semantik; Nicht-ASCII-Bytes werden unverändert durchgereicht) besteht unter dem Interpreter. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — inkrementeller Textaufbau besteht unter dem Interpreter. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — verwendet explizite lokale Dereferenzierungsbindungen für `&Primitive`-Formatierungshelfer (siehe unten). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — Regex-Kompilierung, Suche, Captures, Splitting und Ersetzung in reinem Verum bestehen unter dem Interpreter. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — strukturelle Validatoren für JSON-, SQL- und URI-Tagged-Literals bestehen unter dem Interpreter. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — arithmetische Negation und abhängige Operationen bleiben teilweise. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — Ganzzahlarithmetik beliebiger Genauigkeit besteht unter dem Interpreter. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — Konstruktoren und Vorzeichen-Guards bestehen; Addition und Multiplikation bleiben teilweise. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — exakte gekürzte rationale Arithmetik besteht unter dem Interpreter. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — ggT, modulare Exponentiation/Inverse/Quadratwurzel, Primalität und CRT bestehen unter dem Interpreter. |

### Wesentliche Compiler- und Laufzeit-Einschränkungen {#highest-leverage-open-defects}

Zwei Compiler-Einschränkungen betreffen nachgelagerte Benutzer von `core.text`:

| Bereich | Aktuelle Einschränkung |
|---|---|
| Mount-gebundene Namensauflösung in AOT | In nativen AOT-Builds kann ein unqualifiziertes `ParseError` im Benutzercode zwischen `core.text.ParseError` und `core.cli.error.ParseError` kollidieren; qualifizieren Sie den Pfad explizit, wenn beide Module eingebunden sind. |
| Automatische Referenz-Dereferenzierung auf Primitiven | Der direkte Aufruf einer Value-Receiver-Methode auf einem `&Primitive`-Parameter (`value.to_hex()`) kann Referenz-Bits statt des dereferenzierten Skalars übergeben; `core.text.format` vermeidet dies durch explizite lokale Dereferenzierungsbindungen. |

#### Formatierungsvertrag {#formatting-contract}

Freie Funktionen der Standardbibliothek der Form `public fn f(value: &Primitive)`,
die eine Value-Self-Methode auf `value` aufrufen, materialisieren die
Dereferenzierung über eine lokale Bindung:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materialisiert in ein frisches Int-Register
    v.to_hex()
}
```

Der direkte Aufruf `value.to_hex()` übergibt das CBGR-Referenzregister statt
des dereferenzierten `Int`-Werts, und `(*value).to_hex()` wird im Interpreter
wieder auf dieselbe Dispatch-Form zurückgefaltet. Das Materialisieren von
`let v: Int = *value;` stellt sicher, dass der Skalarwert sauber übergeben wird
(dasselbe Muster wie in `format_lower_exp` und `format_upper_exp` über
`float_to_exp(*value, 6, false)`).

#### Methodendispatsch-Vertrag für Primitive {#architectural-rule-pinned-by-the-b-close}

Primitive Typen, die dieselbe zugrunde liegende NaN-boxed-Laufzeitart teilen
(`Char → Int`, `Byte → Int`, `Float32 → Float`), erfordern explizite
Methodendispatsch-Handler für Methoden mit `&mut`-Argument, deren
`@intrinsic("...")`-Lowering an gewöhnlichen benutzerseitigen Aufrufstellen
nicht greift (wie `ch.encode_utf8(...)`), da der dynamische Methodendispatsch
nach der Laufzeitart des Empfängers geschlüsselt ist.

## Siehe auch {#see-also}

- [`base`](/de/docs/stdlib/base) — `Display`-, `Debug`-, `FromStr`- und `ToString`-Protokolle.
- [`io`](/de/docs/stdlib/io) — `Read` / `Write` für streambasierte Text-E/A.
- [`collections`](/de/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Sprache → Verfeinerungstypen](/de/docs/language/refinement-types) — z. B. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
