---
sidebar_position: 3
title: text
description: "Text, Char, Format-Strings, Regex, Tagged Literals, Case-Folding, TextBuilder, numerische Textdarstellungen."
status: partial
status_detail: "Die Text- und Zeichen-APIs weisen eine teilweise Interpreter- und Nativ-Abdeckung auf. Die abgedeckten Modulkontrollen umfassen Kern-Text, Zeichen, Case-Folding, den Builder, Formatierung, reguläre Ausdrücke, Tagged Literals, Bytes, Copy-on-Write und Speicher. Bei der numerischen Formatierung und prozessübergreifend geteilten Regressionsfällen bestehen weiterhin Einschränkungen. Slice-Aufrufe außerhalb des gültigen Bereichs klammern stillschweigend, anstatt den deklarierten Bereichsvertrag durchzusetzen; siehe den Abschnitt Slicing."
status_defects:
  - area: "Text"
    summary: "Zwei Pins bleiben bestehen, und beide treten nur auf, wenn mehrere Tests sich einen Prozess teilen: Sortieren über einen Vergleich, der Less zurückgibt, und ein Fold, der einen formatierten String aufbaut. Keiner der beiden Fehler lässt sich in einem eigenständigen Programm reproduzieren."
  - area: "Char"
    summary: "Zwei Probes bleiben für einen ASCII-Vergleich ohne Berücksichtigung der Groß-/Kleinschreibung und für eine Klassifizierung nach allgemeiner Kategorie bestehen."
  - area: "Numerik"
    summary: "`decimal` ist das schwächste Modul im Baum — die Negation auf einem Integer-Empfänger wird nicht dispatcht, und die nachfolgenden Fehler ergeben sich daraus. `bigint` ist vollständig."
locale: "de"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/de/docs/stdlib/text"
---

# `core.text` — UTF-8-Text, Char, Formatierung, Regex {#core-text-utf-8-text-char-formatting-regex}

> **Status-Legende.** Siehe [Status-Badge-System der Standardbibliothek](/de/docs/stdlib/overview#stdlib-status-badge-system).
>
> Der Empfänger `Text` ist nach `Int` der am häufigsten verwendete Typ in der
> Standardbibliothek, sodass sich jeder Defekt in `Text` breit auswirkt. Die
> Konformitätssuite unter `core-tests/text/` fixiert jedes öffentliche
> API-Verhalten mit `@test`, jedes algebraische Gesetz mit `@property`/erschöpfenden
> Sweeps, jede standardbibliothekübergreifende Integration mit `@test` und jeden
> aktiven Defekt mit einem per `@ignore` markierten Regressionstest. Sobald ein
> Defekt behoben ist, sollte das Entfernen von `@ignore` den Test sofort grün
> werden lassen.

`Text` ist Verums String-Typ: UTF-8, in-place veränderbar über `&mut`, mit
Small-String-Speicherung für kurze Werte. Seine Quellfelder sind
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Die Laufzeit verfolgt zudem die
Speichereigentümerschaft; die Kapazität allein identifiziert weder den Allokator
noch erlaubt sie die Freigabe des Puffers. Diese Felder definieren kein
portables externes ABI.

| Datei | Inhalt | Status |
|---|---|---|
| [`text.vr`](#text) | `Text` + API-Oberfläche mit über 100 Methoden | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + Klassifizierung, Konvertierung, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `Alignment`, `Sign`, `DebugStruct`/`Tuple`/`List`/`Map`, `Write`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 7 Operationen auf der reinen Verum-Engine (`regex_engine.vr`), stufenunabhängig | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Laufzeit-Validatoren `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite NOCASE) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — inkrementeller String-Aufbau | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Status-Vokabular — dasselbe, das auch `core-tests/` verwendet. Beachten Sie, dass die obigen Zeilen keinen Link zu einem Konformitätsordner enthalten; anders als auf den übrigen Standardbibliotheks-Seiten lässt sich hier also nichts anhand des eigenen Protokolls der Suite überprüfen:

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** voraussetzt, plus die Abdeckungsschwelle, die das Konformitätsinventar für seine Bestnote festlegt: algebraische Gesetze durch Property-Tests abgesichert, standardbibliothekübergreifende Integration verifiziert und die Audit-Befunde des Moduls umgesetzt oder weitergeleitet. Ein **stable**-Modul steigt zu **complete** auf, wenn dies erreicht ist — die beiden Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode ist konformitätsgetestet. Algebraische Gesetze sind durch erschöpfende oder großflächige Property-Tests abgesichert. Standardbibliothekübergreifende Integration ist verifiziert. Interpreter und AOT stimmen bei jedem Test überein. Sicher für den Einsatz in der Produktion. |
| **partial** | Eine Teilmenge der öffentlichen API ist konformitätsgetestet und stabil. Der Rest wird in `regression_test.vr` über per `@ignore` markierte Tests abgedeckt, die genau die Defekte fixieren, welche die volle Abdeckung blockieren. Die nicht ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Offene Defekte“ dokumentiert. |
| **regression-only** | Das Modul wird durch vorgelagerte Defekte auf Standardbibliotheks- oder Sprachebene blockiert. Tests der öffentlichen API bestehen noch nicht — es existieren nur per `@ignore` markierte Regressionstests, um die Fehlerbilder festzuhalten. Bis zur Hochstufung in der Produktion vermeiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul wurde noch nicht durch die Konformitätssuite `core-tests/` geleitet. Die aktuelle Seite ist eine Best-Effort-Momentaufnahme des Quellcodes; sie kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde gegen dieses Modul nicht ausgeführt, sodass kein Eintrag in seiner Zeile ein Messwert ist. Zu unterscheiden von **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit der Lebendigkeitsprüfung, die ein Ergebnis verlangt, wurde keines aufgezeichnet. |

`Text` implementiert: `Clone`, `Drop`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&str>`, `From<Char>`,
`FromStr` (und `FromStr` für jeden primitiven Typ über `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Konstruktion {#construction}

```verum
let s: Text = "hello";                 // statisches Literal (cap = 0)
let s2 = Text.new();                   // leer
let s3 = Text.with_capacity(64);       // vorab allokieren; len() == 0
let s4 = Text.try_with_capacity(1024); // fehlbares Gegenstück
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // Alias für from_utf8 (Kompatibilitätsalias)
let s6 = Text.from_utf8_lossy(bytes);  // ersetzt fehlerhaftes UTF-8 durch U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD bei ungepaarten Surrogaten
let s9 = Text.from_char('A');          // Einzelzeichen-Text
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
Bytes aus. Reservekapazität und das abschließende NUL-Terminierungszeichen liegen
außerhalb dieser Ansicht.

#### Kapazitätsverfolgung {#capacity-tracking}

`capacity()` ist die Anzahl der Bytes, die der aktuelle Speicher aufnehmen kann.
Ein fester Textwert meldet seine Bytelänge. `Text.with_capacity(n)` erzeugt
leeren Text mit Platz für mindestens `n` Bytes, wenn `n` positiv ist.
Nichtpositive Anforderungen erzeugen leeren Text mit Kapazität null.

Das Anhängen über die reservierte Kapazität hinaus vergrößert denselben
Textwert. Beispielsweise hinterlässt das Einfügen der Bytes für `a` und `b` in
`Text.with_capacity(1)` den Wert gleich `"ab"` mit einer Bytelänge von zwei.

`Text.try_with_capacity(n)` meldet Allokationsfehler über `AllocError`. Wenn das
Hinzufügen des Terminators überlaufen würde, gibt es vor der Allokation
`AllocError.CapacityOverflow { requested: n }` zurück. `Text.with_capacity(n)`
löst bei einem Allokationsfehler eine Panic aus.

Eine besessene Kopie bewahrt die initialisierten Bytes. Reservekapazität gehört
zum jeweiligen Puffer. Verwenden Sie `reserve` auf der Kopie, wenn sie Platz für
weitere Bytes benötigt.

Natives Kopieren setzt ein lebendiges, gültiges `Text`-Record und einen gültigen
Hintergrundpuffer voraus; beliebige unsichere Zeiger werden dabei nicht validiert.
Besessene lokale Variablen und Parameter verwenden typisierte Bereinigung, wobei
die Speichereigentümerschaft von der allokierenden Operation bereitgestellt wird.
Zuweisungen an besessene lokale Variablen und Record-Felder geben ihren vorherigen
Speicher frei; gepoolte Literal-Bytes bleiben gemeinsam genutzt. Die vollständige
Freigabe über alle Container und Ausnahmepfade hinweg ist noch unverifiziert. Siehe
[Kopieren besessener Werte](../language/references.md#copying-owned-values).

### Indizierung (byte- und zeichenbasiert) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // Rohbyte
s.char_at(byte_idx)  -> Maybe<Char>            // Char ab byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ter Unicode-Skalar
s.byte_index_of_char(n) -> Maybe<Int>          // Byte-Offset des n-ten Chars
s.is_char_boundary(idx) -> Bool                // sicherer Byte-Trennpunkt
```

`Text` ist **nicht** zeichenindiziert — `s[i]` wäre über UTF-8 mehrdeutig und
wird bewusst nicht bereitgestellt.

### Iteration {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (getrennt an '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — siehe unten
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — siehe unten
s.to_chars()     -> List<Char>     // Kurzform zum Sammeln in eine Liste, MATERIALISIERT
```

Die Liste enthält ein Element pro Unicode-Skalarwert in Quellreihenfolge.
Beispielsweise liefert `"Aλ🙂".to_chars()` das Ergebnis `['A', 'λ', '🙂']`. Leerer Text
ergibt eine leere Liste.

:::danger{title="`matches` und `match_indices` liefern auf Stufe 0 LEER zurück"}
Geprüft, und es handelt sich um ein falsches Ergebnis statt eines Absturzes:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // läuft nullmal
```

Führt man den Iterator von Hand aus, gibt bereits das erste `next()` den Wert
`Maybe.None` zurück, während die beiden Schritte seines Rumpfs — `slice` und
anschließend `find` — beide erfolgreich sind, wenn sie direkt an der Aufrufstelle
im selben Programm geschrieben werden. Ein Aufrufer, der Vorkommen zählt, erhält
also null und läuft weiter.

Verwenden Sie `find` in einer Schleife und rücken Sie nach jedem Treffer vor,
bis dies behoben ist.
:::

`lines`, `matches` und `match_indices` liefern BESESSENEN `Text`, nicht `&Text` —
`Lines.next` gibt `Maybe<Text>` zurück. Jede Zeile ist eine neue Allokation,
sodass das Aufteilen einer großen Datei in Zeilen die Datei erneut kostet. Der
Empfänger ist `&self` und bleibt für die Lebensdauer des Iterators ausgeliehen;
es sind die ELEMENTE, die besessen sind.

Alle vier Iteratortypen implementieren `Iterator`, `IntoIterator` und
`FusedIterator`.

### Slicing {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // Byte-Bereich
s.substring(start_char, end_char) -> Text      // Zeichen-Bereich
s.split_at(mid: Int) -> (Text, Text)           // Byte-Aufteilung
```

:::warning

**Bekannte Einschränkung:** `slice` setzt bei der Interpretation seinen eigenen
Bereichsvertrag nicht durch. Der deklarierte Rumpf behauptet zwar —
`assert(end >= start && end <= len, "slice end out of bounds")` — aber der
Interpreter klammert stattdessen stillschweigend:

```verum
fn main() {
    let s: Text = "hello";
    print(f"1..3  -> {s.slice(1, 3)}");
    print(f"1..99 -> {s.slice(1, 99)}");
    print(f"9..99 -> {s.slice(9, 99)}");
    print(f"3..1  -> {s.slice(3, 1)}");
}
```

```text
1..3  -> el
1..99 -> ello
9..99 ->
3..1  ->
```

Die letzten drei liegen alle außerhalb des gültigen Bereichs, und keiner von
ihnen meldet dies. Prüfen Sie Indizes selbst gegen `s.len()`, anstatt sich
darauf zu verlassen, dass die Zusicherung einen Fehler abfängt — ein Slice, der
stillschweigend weniger zurückgibt als angefordert, ist das zu erwartende
Fehlerbild, keine Panic.

:::

### Prädikate {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // jeder Char erfüllt is_numeric
s.is_alphabetic() -> Bool              // jeder Char erfüllt is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // jeder Char erfüllt is_whitespace; "" → false
s.is_blank() -> Bool                   // leer oder nur Whitespace
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Suchen {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // erster Byte-Index (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // letzter Byte-Index
s.find_char(ch: Char) -> Maybe<Int>            // erstes Byte des Chars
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

> **`rsplit`-Reihenfolgevertrag.**
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]` und
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` — die branchenübliche
> Rechts-zuerst-Reihenfolge. Fixiert durch
> `core-tests/text/text/regression_test.vr::regression_z_rsplit*`.

### Trimmen & Entfernen von Rändern {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) bei Treffer, sonst None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest bei Treffer, sonst self
s.remove_suffix(suffix: &Text) -> Text
```

### Groß-/Kleinschreibungskonvertierung {#case-conversion}

```verum
s.to_uppercase() -> Text                       // vollständiges Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // Alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // schneller; nur ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // erstes Zeichen groß
s.to_title_case() -> Text                      // jedes Wort groß
s.swapcase() -> Text                           // Groß↔Klein tauschen
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // in-place, &mut self
s.make_ascii_lowercase()
```

> **In-place-Groß-/Kleinschreibungskonvertierung.** `make_ascii_*` ist als
> Neuaufbau-und-Zuweisung (`*self = self.to_ascii_*()`) implementiert, was für
> jede `Text`-Form korrekt ist (SSO-Inline-Wert, statisches Literal, Heap-Record).
> Die Testabdeckung unterscheidet jede Repräsentation über
> `regression_z_make_ascii_*` (ein Guard pro Repräsentationsklasse).

### Ersetzen {#replacement}

`Text.replace` sucht von links nach rechts und springt über jeden Treffer
hinweg. Beispielsweise liefert `"ababa".replace(&"aba", &"X")` das Ergebnis
`"Xba"`. Ein leeres Muster erhält die Eingabe unverändert. Lehnt der Allokator
die Größe des Ersatztextes ab, löst der Aufruf eine Allokations-Panic aus.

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
Jede Füllposition nimmt einen vollständigen `Char` auf. Das Auffüllen von `é7`
auf der linken Seite auf eine Breite von vier mit `界` ergibt `界界é7`.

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
s.reverse() -> Text                            // nach Unicode-Skalar
```

### Parsen & Konvertierung {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // Panic bei ungültiger Eingabe
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // konsumiert self
s.encode_utf16() -> List<Int>
```

`parse_float()` akzeptiert eine vollständige vorzeichenbehaftete Dezimalzahl mit
optionalem Dezimalpunkt und Exponenten. Es rundet auf den nächstgelegenen
binary64-Wert und wählt bei exakt in der Mitte liegenden Werten die gerade
Signifikande. Beispielsweise wird `"0.75"` exakt dargestellt, und `"5e-324"`
rundet auf die kleinste positive subnormale Zahl. Werte jenseits der
Überlaufschwelle runden auf vorzeichenbehaftete Unendlichkeit.

`to_float()` liest nach führendem Whitespace ein Dezimalpräfix. Beispielsweise
liefert `"  +.75tail".to_float()` den Wert `0.75`. Dieselbe Eingabe erzeugt bei
`parse_float()` einen `ParseError`.

`FromStr` ist für jeden primitiven Typ implementiert: `Int`, `Int8`, `Int16`,
`Int32`, `Int64`, `Int128`, `UInt8`, `UInt16`, `UInt32`, `UInt64`,
`UInt128`, `ISize`, `USize`, `Float`, `Float32`, `Float64`, `Bool`,
`Text` selbst.

### Aufbauen (inkrementell) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // über AddAssign

// Für intensive Verkettung: TextBuilder bevorzugen (siehe unten)
```

### Fallstricke {#pitfalls}

- **Byte-Index ≠ Char-Index** — `s.find("…") -> Maybe<Int>` liefert einen
  Byte-Offset. Das Slicen nach einem Zeichen-Offset erfordert
  `byte_index_of_char` oder `char_indices()`.
- **Literal-Speicher ist gemeinsam genutzt** — `truncate` erzeugt vor dem
  Kürzen eines durch ein Literal hinterlegten Werts besessenen Speicher. Es
  wahrt UTF-8-Zeichengrenzen und weist negative Längen zurück. `clear` nutzt
  dieselbe Kürzungsoperation.
- **Einfügen / Entfernen am Ende eines veränderlichen Text löst `&mut Char`-Deref aus** —
  siehe `core-tests/text/char/audit.md §A` für die aktive Defektklasse.

### Fehlertypen {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // implementiert Display, Debug, Eq
public type Utf16Error is { index: Int };             // implementiert Display, Debug, Eq
public type ParseError is { message: Text };          // implementiert Display, Debug, Eq
```

---

## `Char` {#char}

`Char` ist ein Unicode-Skalarwert (bis `U+10FFFF`, ohne Surrogate).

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
c.encode_utf16(buf: &mut [Int])  -> Int     // gibt geschriebene Code-Einheiten zurück
```

### Unicode-Kategorien {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` gibt eine der 30 von Unicode 17.0 definierten
Kategorien zurück. Beispielsweise ist `'ǅ'` ein Titlecase-Buchstabe
(`GeneralCategory.Lt`) und `'Ⅻ'` ein Buchstabenzahlzeichen
(`GeneralCategory.Nl`). Die Kategorie `Cs` beschreibt Surrogat-Codepunkte, die
außerhalb des Bereichs gültiger `Char`-Werte liegen.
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

Gruppenprädikate: `is_letter()`, `is_mark()`, `is_number()`,
`is_punctuation()`, `is_symbol()`, `is_separator()`, `is_other()`.
Implementiert `Debug`.

### `CharPattern` — Prädikats-Trait {#charpattern-predicate-trait}

`CharPattern` wird von `Char` (trifft auf sich selbst zu), `fn(Char) -> Bool`
(beliebiges Prädikat), `AnyChar` (erstellt über `char_any_of(&[c1, c2, ...])`)
und `CharRange` (erstellt über `char_range(start, end)`) implementiert.

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // Alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Verwendet von Text.trim_matches, Text.split usw.
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
```

---

## Format-Strings — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug-Format
let hex = f"{byte:02X}";                 // 2-stelliges Großbuchstaben-Hex
let pct = f"{ratio:.2%}";                // Prozentwert mit 2 Nachkommastellen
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
| `#` | Alternativform (`0x` für Hex, `0b` für Binär, ...) |
| `0` | Zahlen mit Nullen auffüllen |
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

## Formatierung & `Write` {#formatting-write}

### `Write`-Protokoll {#write-protocol}

Wohin die Formatierung schreibt.

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // Standardimplementierung
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // Standardimplementierung
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` & `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` implementiert `Eq`, `Display`, `Debug`. `WriteError`
implementiert `Eq`, `Display`, `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // Standard: Left
public type Sign is Minus | Plus | Space;                 // Standard: Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    fill: Char,
    align: TextAlignment,
    sign: Sign,
    width: Maybe<Int>,
    precision: Maybe<Int>,
    alternate: Bool,
    format_type: Maybe<Char>,
};
```

| Operation | Ergebnis |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Linksbündige Ausrichtung, Auffüllen mit Leerzeichen, Minuszeichen für negative Zahlen und dezimale Ganzzahlausgabe. |
| `spec.with_width(w)` | Setzt die minimale Feldbreite. |
| `spec.with_precision(p)` | Setzt die Genauigkeit. |
| `spec.with_align(a)` | Wählt linke, rechte oder zentrierte Ausrichtung. |
| `spec.with_fill(c)` | Wählt das Füllzeichen. |
| `spec.zero_padded()` | Wählt rechte Ausrichtung und Auffüllen mit Nullen. |
| `spec.with_type(t)` | Wählt die Ganzzahlbasis mit `'b'`, `'o'`, `'x'` oder `'X'`. |
| `spec.alternate_form()` | Schließt das Basis-Präfix ein, auch für null. |

Jeder Builder gibt die aktualisierte Spezifikation zurück. Beispielsweise
schreibt ein Formatter mit `FormatSpec.new().with_type('x').alternate_form()`
für null `0x0` und für `Int.MIN` `-0x8000000000000000`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Der Empfänger in jeder `Display`- / `Debug`-Implementierung. Implementiert `Write`.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### Debug-Hilfstypen {#debug-helpers}

Ein Builder leiht sein Ziel aus, bis die Formatierung abgeschlossen ist.
Verwenden Sie `field` für ein Struct oder Tupel, `entry` für eine Liste oder
Map und `finish()`, um die Darstellung zu schreiben. Die Reihenfolge der
Elemente entspricht der Reihenfolge, in der Sie die Werte hinzugefügt haben.

| Builder | Elemente | Beispielausgabe |
|---|---|---|
| `DebugStruct` | Benannte Felder | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Positionale Felder | `Pair(12, 7)` |
| `DebugList` | Werte | `[start, a, bc]` |
| `DebugMap` | Schlüssel-/Wertpaare | `{left: 1, right: 2}` |

Beispielsweise kann eine Funktion einen veränderlichen Tupel-Builder entgegennehmen
und beide Koordinaten über ihre `Debug`-Implementierungen formatieren.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Erstellen Sie den Builder mit `let mut fields = out.debug_tuple("Pair")` und
übergeben Sie dann `&mut fields` sowie die beiden Koordinaten an `pair_fields`.

`DebugList.entries` akzeptiert einen `Iterator`, dessen Elemente `Debug`
implementieren. Map-Builder formatieren jeden Schlüssel vor seinem Wert. Gibt ein
Element einen `FormatError` zurück, bewahrt der Builder diesen Fehler,
überspringt nachfolgende Elemente und gibt ihn aus `finish()` zurück. Das Ziel
behält seinen vorherigen Text. Bei Erfolg wendet der Ziel-Formatter seine
aktive Formatspezifikation auf jede geschriebene Komponente an.

### Ausgabe-Funktionen (erfordern `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // rein (pure)
format_display<T: Display>(value: &T) -> Text         // rein (pure)
dbg<T: Debug>(value: T) -> T                          // schreibt auf stderr, reicht Wert durch
```

`FormatResult` ist `Result<(), FormatError>` — der kanonische Rückgabetyp von
`Display.fmt` und `Debug.fmt_debug`.

---

## Regex {#regex}

`Regex.new(pattern)` kompiliert ein Muster einmalig. Es gibt
`Result<Regex, RegexError>` zurück. Ein Parse-Fehler meldet den Byte-Offset, an
dem das Parsen gestoppt wurde. Bewahren Sie den `Regex`-Wert auf, um mehrere
Texte zu durchsuchen oder mehrere Operationen auf denselben Text anzuwenden.

| Methode | Ergebnis | Bedeutung |
|---------|----------|-----------|
| `is_match(text)` | `Bool` | Ob ein Treffer existiert |
| `find(text)` | `Maybe<Text>` | Erster Treffer |
| `find_all(text)` | `List<Text>` | Alle nicht-überlappenden Treffer |
| `replace(text, replacement)` | `Text` | Ersten Treffer ersetzen |
| `replace_all(text, replacement)` | `Text` | Jeden Treffer ersetzen |
| `split(text)` | `List<Text>` | Textsegmente zwischen Treffern |
| `captures(text)` | `Maybe<List<Text>>` | Gesamttreffer gefolgt von nummerierten Gruppen |
| `as_str()` | `Text` | Ursprüngliches Muster |

### Engine {#engine}

Alle sieben Suchoperationen leihen dasselbe kompilierte Programm aus. Der
[Matcher ist in Verum geschrieben](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Der Matcher unterstützt die folgenden Konstrukte.

| Funktion | Hinweise |
|----------|----------|
| Literale, `\.` `\$` `\\` `\n` `\t` `\r` | maskierte Literale |
| `[a-z]`, `[^…]` | Bereiche + Maskierungen innerhalb von Zeichenklassen |
| `\d \w \s` / `\D \W \S` | ASCII-Semantik (v1) |
| `.` | jedes Byte außer `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | gierig, über BELIEBIGES Atom inkl. Gruppen |
| `(…)` | positionale Captures; Gruppenquantifizierer erfassen die letzte Wiederholung |
| `a\|b` (oberste Ebene und gruppiert) | Alternation von links nach rechts |
| `^` `$` | Anker |

Der Matcher verwendet Backtracking. Mehrdeutige Wiederholungen können
exponentielle Laufzeit in der Länge der Eingabe benötigen.

### Ersetzungssyntax {#replacement-syntax}

Beide Ersetzungsmethoden interpretieren `$0` als den gesamten Treffer, `$1`, `$2`
und folgende Nummern als Capture-Gruppen sowie `$$` als ein literales
Dollarzeichen. Sie konsumieren alle aufeinanderfolgenden Dezimalziffern einer
Gruppennummer. Eine fehlende oder nicht beteiligte Gruppe liefert einen leeren
String. Ein Dollarzeichen gefolgt von gewöhnlichem Text, wie etwa `$x`, bleibt
literal.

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

Validatoren zur Kompilier- und Laufzeit für Tagged String Literals.
Erkannte Tags (jedes kompiliert zu einer Laufzeitprüfung
`validate_<tag>(literal_text)`; Panic bei `false`):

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

Diese Validatoren sind **strukturelle Formprüfungen**, keine vollständigen
Parser — sie weisen offensichtlich fehlerhafte Eingaben ab, garantieren aber
keine syntaktische Gültigkeit. Für eine vollständige Validierung leiten Sie den
Wert durch einen dafür vorgesehenen Parser (`json.parse(&t)`, `sql.parse(&t)`, ...).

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

let s = b.build();                       // klont den Puffer (Builder wiederverwendbar)
let s2 = b.into_text();                  // konsumiert den Builder
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_line(text: &Text)                   // hängt text + '\n' an
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // klonen
b.into_text() -> Text                      // konsumieren
b.clone()     -> TextBuilder
```

Implementiert `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Case-gefalteter Vergleich {#case-folded-comparison}

ASCII-Teilmengen-Case-Folding — entspricht der dokumentierten
`NOCASE`-Kollationssemantik von SQLite. Nicht-ASCII-Bytes werden unverändert
durchgereicht; für vollständiges Unicode-Case-Folding (`CaseFolding.txt`,
Status = C+S+T) binden Sie das Paket `cog.verum.collation-icu` ein.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Folding
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// Vergleich — allokiert nicht; byteweise ohne Groß-/Kleinschreibung
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Funktion | Verhalten |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; sonst Identität |
| `fold_byte_ascii(b)` | Byte-Variante — Aufrufer hat ASCII vorab geprüft (`b < 0x80`) |
| `fold_text_ascii(s)` | ASCII-Kleinschreibung über den ganzen String; Nicht-ASCII unangetastet |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexikographisch über gefaltete Bytes |
| `equal_ascii_nocase(a, b)` | Boolesche Gleichheit, früher Abbruch |

Verwendet von `core.database.sqlite.native.l2_record.collation.NOCASE`, also
der Kollation, die der native SQLite-Port standardmäßig bereitstellt.

---

## Numerische Textdarstellungen {#numeric-text-representations}

Fünf Untermodule unter `core.text.numeric`:

| Modul | Typ | Zweck |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | Festkommazahl (Skala 0..=18, i64-Koeffizient). PG-`NUMERIC`-Codec. Finanz-Workloads. |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | Vorzeichenbehaftete Ganzzahl beliebiger Genauigkeit (Basis-`10^9`-Chunks, Little-Endian). |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | Schwestertyp von `Decimal` mit `BigInt`-Koeffizient. Skala bis zu 1024. |
| `rational` | `Rational { num: BigInt, den: BigInt }` | Exakte rationale Arithmetik in kanonischer gekürzter Form (euklidischer ggT). |
| `modular` | (freie Funktionen) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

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

`DecimalError` ist eines von:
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
Die Multiplikation erfolgt klassisch in O(N×M); die Division nutzt Knuths Algorithmus D.

### `BigDecimal` {#bigdecimal}

Dieselbe API-Oberfläche wie `Decimal`, jedoch mit `BigInt`-Koeffizient. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Exakte rationale Arithmetik. Immer kanonisch (ggT-gekürzt). Die API umfasst
`add` / `sub` / `mul` / `div` / `inv` sowie `parse_rational`.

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
  einem Wert kodieren. Größere Werte nutzen einen Deskriptor und Byte-Speicher.
  Nativer Speicher hat eine eigene Repräsentation; keines der beiden Layouts ist
  ein portables ABI auf Quellebene.
- **UTF-8-Dekodierung.** Im Fehlerfall gibt `from_utf8` einen `Utf8Error` zurück,
  dessen `valid_up_to()` die Länge des gültigen Präfixes in Bytes liefert.
  `from_utf8_lossy` gibt ein `U+FFFD` für jeden maximalen Teilabschnitt einer
  fehlerhaften Sequenz aus. Beispielsweise dekodiert `E2 82 41` zu `�A` und
  `FF FF` zu `��`. Die öffentliche Methode `push_byte` erwartet vom Aufrufer,
  dass gültiges UTF-8 erhalten bleibt. Verwenden Sie für beliebige Eingaben eine
  Byte-Sammlung.
  [Unicode-Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs. `Text`**: `&Text` ist die ausgeliehene Form (günstig zu übergeben);
  `Text` ist besessen. Protokolle wie `AsRef<Text>` ermöglichen es den meisten
  APIs, beides anzunehmen.
- **Verkettungskosten**: `s + &t` allokiert einen neuen `Text`. Für umfangreichen
  Aufbau verwenden Sie `TextBuilder`.

## Beispiel — Worthäufigkeitszähler {#example-word-frequency-counter}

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

## Konformität & Defekte {#conformance-defects}

Die Suite `core-tests/text/` fixiert den Vertrag; jedes Untermodul besitzt eine
eigene `audit.md`, die offene Defekte + Drift-Flächen katalogisiert.

| Untermodul | Status | Was es blockiert | Audit |
|---|---|---|---|
| `text/text` | **partial** | §Y bleibt auf Stufe 1 offen. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | Zwei kleinere `@ignore`-Pins — der Rest von §B und die Probe §D. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | Grün außerhalb der vorgelagerten `Text.eq`-Kaskade. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | Das Audit beschreibt den §H-Workaround; der zugehörige Codegen-Regressionstest bleibt mit `@ignore` markiert. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | §A `Int.neg`-Dispatch, danach die §B- / §C-Kaskade. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | Konstruktoren und Vorzeichen-Guards halten; add / mul kaskadieren vom BigInt-Abschluss. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | Kaskadierend vom BigInt-Abschluss. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | Außerhalb der transitiven §A-Blockade. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### Offene Defekte mit der größten Hebelwirkung {#highest-leverage-open-defects}

Das Beheben des AOT-Mount-Scope-Defekts würde sich kaskadierend auf die
verbleibenden Testlücken im AOT-Pfad auswirken:

| ID | Fläche | Geschätzter Aufwand | Entblockte Tests |
|---|---|---|---:|
| §Y | AOT-Typprüfer beachtet Mount-gescopte Namen, sodass `core.text.ParseError` in Benutzercode Vorrang vor `core.cli.error.ParseError` hat | mittel (`crates/verum_types/src/infer/modules.rs`) | 1 + unbekannte weitere (AOT-Pfad) |
| §H | Grundlegendes Auto-Deref für `(&Primitive).value_self_method()` in `compile_method_call` (Workaround in stdlib gelandet; Codegen-Fix mit `@ignore` als `regression_h_ref_int_to_hex_auto_deref_pinned` markiert) | sitzungsübergreifendes VBC-Codegen | 1 (und beseitigt die Pflicht zur Let-Binding-Deref-Disziplin in der gesamten stdlib) |

Die Interpreter-Kontrollen und verbleibenden Backend-Einschränkungen sind in
[`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md)
festgehalten. Konsultieren Sie §Y für die AOT-Mount-Scope-Hypothese und
[`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md)
§H für den Referenz-Auto-Dereferenzierungs-Defekt. Die Bibliothek nutzt für
Letzteren einen lokalen Let-Binding-Workaround; das schließt das Compiler-Problem
nicht.

#### Formatierungsvertrag {#formatting-contract}

Jede freie Funktion der Standardbibliothek der Form `public fn f(value: &Primitive)`,
die eine Value-Self-Methode auf `value` aufruft, MUSS die Dereferenzierung über
eine lokale Bindung materialisieren:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materialisiert in ein frisches Int-Register
    v.to_hex()
}
```

Die bloße Form `value.to_hex()` übergibt stillschweigend die CBGR-Zeigerbits als
`self: Int`-Argument (der Dispatcher behandelt das Referenzregister als
Wertregister) und erzeugt Datenmüll — `format_hex(&255)` gab `"-6c00000002"`
statt `"ff"` zurück. Die Kurzform `(*value).to_hex()` wird vom aktuellen
Stufe-0-Codegen wieder in den Dispatch auf dem bloßen Empfänger gefaltet und
überlebt NICHT. Ein Geschwistermuster ist bereits durch `format_lower_exp` /
`format_upper_exp` etabliert (die `float_to_exp(*value, 6, false)` verwenden).

#### Durch den §B-Abschluss fixierte Architekturregel {#architectural-rule-pinned-by-the-b-close}

Jeder primitive Typ, der per NaN-Boxing auf einen `Value` fremder Art abbildet
(`Char → Int`, `Byte → Int`, `Float32 → Float`, …), MUSS für jede
`&mut`-Argument-Methode, deren Intrinsic-Opcode-Lowering an regulären
benutzerseitigen Methodenaufrufstellen NICHT greift, einen `CallM`-Pfad-Intercept
registriert haben. Die Intrinsic-Pfade `CharSubOpcode` / `ByteSubOpcode` / …
decken die inline-gelowerte Aufrufform (`@intrinsic("…")`-Deklarationen) ab, aber
ein gewöhnliches benutzerseitiges `ch.encode_utf8(...)` wird zu `CallM`
gelowert, das über die Laufzeitart des Empfängers geschlüsselt wird — und die
Laufzeitart von `Char` ist `Int`. Ohne Intercept stürzt jeder solche Aufruf mit
„method '…' not found on receiver of runtime kind 'Int'“ ab. Pin: Suchen Sie per
grep nach jedem `<Foreign>SubOpcode::<Method>`-Arm in
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` und stellen Sie
sicher, dass sein Gegenstück in der Intercept-Kette
`method_dispatch::handle_call_method` sitzt.

## Siehe auch {#see-also}

- [`base`](/de/docs/stdlib/base) — Protokolle `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/de/docs/stdlib/io) — `Read` / `Write` für streambasierte Text-E/A.
- [`collections`](/de/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Sprache → Verfeinerungstypen](/de/docs/language/refinement-types) — z. B. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
