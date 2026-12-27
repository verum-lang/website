---
title: "Abgleich mit regulären Ausdrücken"
description: "Reguläre Ausdrücke mit core.text.regex — Abgleich, Suche, Captures, Ersetzung, Teilen und unterstützte Syntax."
locale: "de"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/de/docs/cookbook/regex"
---

# Regex {#regex}

Reguläre Ausdrücke in Verum befinden sich in `core.text.regex`. Erstellen Sie
ein kompiliertes Muster mit `Regex.new(pattern)`, das die Syntax validiert,
einmalig ein wiederverwendbares `RxProg`-Matching-Programm kompiliert und
`Result<Regex, RegexError>` zurückgibt.

:::caution{title="Verwenden Sie Regex.new statt rx#-Literalen in ausführbarem Code"}

Das Tagged-Literal `rx#"..."` wird als `Regex` typgeprüft, wird aber zur
Laufzeit auf eine gewöhnliche `Text`-Konstante abgesenkt, anstatt `Regex.new`
aufzurufen. Ein Aufruf von `.find` auf einem `rx#"..."`-Literal dispatcht daher
zu `Text.find` (und durchsucht das Muster nach dem Eingabetext), und
`.is_match` schlägt zur Laufzeit fehl.

Konstruieren Sie Muster in ausführbarem Code stets mit `Regex.new`:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Für die lexikalische Grammatik von Tagged-Literalen siehe
[language/tagged-literals](/de/docs/language/tagged-literals#pattern-matching).
:::

## Schnellstart {#quick-start}

Kompilieren Sie reguläre Ausdrücke mit `Regex.new` und prüfen Sie Treffer gegen
Eingabe-Strings:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Basis-Abgleich {#basic-match}

`is_match` prüft, ob das Muster irgendwo im Eingabe-`Text` passt. Verankern Sie
mit `^` und `$`, um eine Übereinstimmung über die gesamte Zeichenkette zu
verlangen.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true, wenn line "error" enthält
    let _b = at_start.is_match(line.clone());  // true, wenn line mit "error" beginnt
    let _c = at_end.is_match(line.clone());    // true, wenn line mit "error" endet
    Result.Ok(exact.is_match(line))            // nur true, wenn line gleich "error" ist
}
```

## Find — erster Treffer {#find-first-match}

`find` gibt `Maybe<Text>` mit der ersten passenden Teilzeichenkette zurück oder
`Maybe.None`, wenn kein Treffer existiert:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Captures {#captures}

`captures` wendet das Muster auf `text` an und gibt `Maybe<List<Text>>` für den
ersten Treffer zurück:

- `caps[0]` — der gesamte Treffer.
- `caps[i]` (für `i >= 1`) — die *i*-te positionelle Capture-Gruppe (1-basiert).
- Optionale Gruppen, die nicht am Treffer beteiligt waren, erscheinen als leere
  `Text`-Werte (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // z. B. "2026"
        let month = caps[2];  // z. B. "04"
        let day = caps[3];    // z. B. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Benannte Captures {#named-captures}

Benannte Capture-Gruppen (`(?<name>...)` und `(?P<name>...)`) werden vom
Muster-Parser abgelehnt. Die Engine unterstützt ausschließlich positionelle
Capture-Gruppen, mit Gruppe `0` als dem gesamten Treffer und `1..N` als
geklammerten Gruppen, die über ihren Index aus der von `captures` gelieferten
`List<Text>` gelesen werden.

## Über alle Treffer iterieren {#iterate-all-matches}

`find_all` durchsucht die gesamte Eingabe eager und gibt jeden nicht
überlappenden Treffer als `List<Text>` zurück:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` stellt neun Methoden bereit: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` und `as_str`. Sowohl `find_all`
als auch `split` allokieren eine `List<Text>` eager, und `captures` liefert
Gruppen nur für den ersten Treffer. Um Capture-Gruppen für jeden Treffer zu
extrahieren, rufen Sie `find_all` auf und wenden anschließend `captures` auf
jede gefundene Teilzeichenkette an.

## Ersetzen {#replace}

`replace` ersetzt den ersten Treffer und `replace_all` ersetzt jeden nicht
überlappenden Treffer. Beide nehmen einen Ersatz-`Text` entgegen, der
1-basierte positionelle Rückverweise auf Capture-Gruppen (`$1`, `$2`, …)
unterstützt:

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Eigene Ersetzungslogik {#custom-replacement-logic}

`Regex` bietet ausschließlich zeichenkettenbasierte Ersetzungen (`replace` und
`replace_all`); es gibt keinen Closure-basierten Ersetzungs-Callback. Für
berechnete Ersetzungen pro Treffer iterieren Sie über die von `find_all` (oder
`captures`) gelieferten Treffer und setzen die Ausgabezeichenkette in
Verum-Code zusammen.

## Teilen {#split}

`split` zerlegt die Eingabe an jedem Treffer und gibt eine `List<Text>` zurück:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Eingabezeichenketten validieren {#validating-input-strings}

`Text.matches` iteriert über literale `Text`-Vorkommen, anstatt ein
Regex-Prädikat auszuwerten, und die Verfeinerungsprüfung zur Kompilierzeit
entlädt keine beliebigen Laufzeit-Funktionsaufrufe in Prädikaten. Validieren
Sie strukturierte Zeichenketten an Programmgrenzen, indem Sie mit `Regex.new`
ein `Regex` konstruieren und `is_match` prüfen:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Unterstützte Mustersyntax und Flags {#supported-pattern-syntax-and-flags}

Der Muster-Parser in `core.text.regex_engine` akzeptiert:

- Literale und maskierte Literale (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Zeichenklassen `[a-z]` und negierte Klassen `[^...]` mit Bereichen sowie
  Maskierungen innerhalb der Klasse.
- ASCII-Kurzklassen `\d`, `\w`, `\s` und ihre Negationen `\D`, `\W`, `\S`.
- `.`, das auf jedes Byte außer `\n` passt.
- Gierige Quantoren `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` über beliebigen
  Atomen einschließlich Capture-Gruppen (mit Capture-Semantik der letzten
  Wiederholung und Schutz gegen Wiederholungen der Länge null).
- Alternation `|` auf oberster Ebene und innerhalb von Gruppen (links-zuerst).
- Zeilenanker `^` und `$`.
- Positionelle Capture-Gruppen `(...)`.

Fehlerhafte oder nicht unterstützte Konstrukte liefern `Result.Err(RegexError)`
mit dem Byte-Offset, an dem das Parsing angehalten hat.

:::caution{title="Inline-Flags werden nicht unterstützt"}

Inline-Flag-Direktiven (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) werden von
`Regex.new` abgelehnt:

| Muster | Ergebnis |
|---|---|
| `(?i)hello` | `Result.Err` (abgelehnt) |
| `(?m)^start` | `Result.Err` (abgelehnt) |
| `(?s).` | `Result.Err` (abgelehnt) |
| `(?x)a b` | `Result.Err` (abgelehnt) |
| `(?-u)\d+` | `Result.Err` (abgelehnt) |
| `hello` | `Result.Ok` (passt) |

Für einen Abgleich unabhängig von Groß- und Kleinschreibung normalisieren Sie
die Schreibweise der Eingabe vor dem Abgleich oder führen die Alternativen in
einer Zeichenklasse wie `[Hh]ello` auf.
:::

## Unicode-Unterstützung {#unicode-support}

Die in reinem Verum implementierte Regex-Engine ist **byte-orientiert**, und
ihre Kurzklassen (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) sind **rein
ASCII-basiert**. Unicode-Eigenschaftsklassen (`\p{...}`, `\P{...}`) werden von
`Regex.new` abgelehnt, und `.` passt auf jedes einzelne Byte außer `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Für Nicht-ASCII-Abgleiche verwenden Sie explizite Literale oder normalisieren
bzw. klassifizieren Zeichen vor dem Aufruf der Regex-Engine.

## Nicht-einfangende Gruppen {#non-capturing-groups}

Nicht-einfangende Gruppen `(?:...)` werden vom Muster-Parser abgelehnt.
Verwenden Sie gewöhnliche geklammerte Gruppen `(...)` zum Gruppieren von
Alternationen oder Quantoren, wenn Sie den eingefangenen Wert nicht benötigen:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Lookahead- und Lookbehind-Zusicherungen (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) werden von `Regex.new` abgelehnt. Formulieren Sie den umgebenden
Kontext als Teil des Treffers und extrahieren Sie die innere Capture-Gruppe,
oder teilen Sie die Prüfung in zwei Abgleiche auf.

## Performance-Hinweise {#performance-notes}

- **Einmalige Kompilierung in `Regex.new`.** `Regex.new` parst das Muster
  einmalig in ein internes `RxProg`-Programm; jede Methode leiht `&self.program`
  ohne erneutes Parsen aus. Erstellen Sie `Regex`-Werte einmalig und verwenden
  Sie sie für wiederholte Suchvorgänge wieder.
- **Backtracking-Komplexität.** Die Engine ist ein Backtracking-Matcher mit
  exponentieller Worst-Case-Laufzeit bei Mustern mit verschachtelten oder
  mehrdeutigen Quantoren. Vermeiden Sie die Ausführung nicht
  vertrauenswürdiger Muster oder verschachtelter Quantoren über nicht
  vertrauenswürdiger Eingabe.
- **Byte-orientierter ASCII-Abgleich.** Kurzklassen gleichen ASCII-Bytebereiche
  ab.
- **Literale `Text`-Operationen bevorzugen.** Wenn Sie eine feste
  Teilzeichenkette oder ein Präfix prüfen, bevorzugen Sie `Text.contains`,
  `Text.starts_with` oder `Text.ends_with` gegenüber dem Konstruieren eines
  regulären Ausdrucks.

## Fallstricke {#pitfalls}

### Maskierung von Metazeichen {#metacharacter-escaping}

Innerhalb gewöhnlicher Zeichenkettenliterale (`"..."`) folgen Backslashes den
Zeichenketten-Escape-Regeln, sodass Regex-Escapes verdoppelte Backslashes
erfordern (`"\\d+"`, `"\\s+"`, `"\\."`).

### Verankerung {#anchoring}

- `Regex.new("\\d+")` findet Ziffern **überall** in der Zeichenkette.
- `Regex.new("^\\d+$")` passt **nur**, wenn die gesamte Zeichenkette aus
  Ziffern besteht.
- `Regex.new("^\\d+")` passt nur, wenn Ziffern am Anfang stehen.

### Strukturierte Formate {#structured-formats}

Parsen Sie kein verschachteltes HTML, JSON oder SQL mit regulären Ausdrücken.
Verwenden Sie dedizierte Parser oder die strukturierten Decoder der
Standardbibliothek für rekursive Grammatiken.

### Gierige Quantoren {#greedy-quantifiers}

Quantoren (`*`, `+`, `?`, `{m,n}`) sind gierig — `"<.+>"` passt in `"<a><b>"`
vom ersten `<` bis zum letzten `>`. Schränken Sie stattdessen die
Zeichenklasse ein, etwa mit `"<[^>]+>"`.

## Siehe auch {#see-also}

- **[language/tagged-literals](/de/docs/language/tagged-literals)** —
  lexikalische Syntax von Tagged-Literalen einschließlich `rx#`.
- **[`stdlib/text`](/de/docs/stdlib/text)** — `Text`-Operationen und `Regex`.
- **[Validierung](/de/docs/cookbook/validation)** — Muster für die Validierung
  an Programmgrenzen.
- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — Verfeinerungstypen
  für validierte Domänenwerte.
