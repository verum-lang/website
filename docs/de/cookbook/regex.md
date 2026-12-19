---
title: "Abgleich mit regulären Ausdrücken"
description: "Zur Kompilierzeit geprüfte Regex – Abgleich, Captures, Ersetzung, Iteration, Flags, Unicode."
locale: "de"
canonicalId: "cookbook/regex"
canonicalSha256: "b86931339ec79336"
slug: "/de/docs/cookbook/regex"
---

# Regex {#regex}

:::danger{title="rx#&quot;...&quot; funktioniert heute nicht — verwenden Sie Regex.new"}

Geprüft mit beiden Schreibweisen desselben Musters in einem Programm:

```verum
Regex.new("abc")?.find("xabcy")     // Some(abc)   korrekt
rx#"abc".find("xabcy")              // None        FALSCH, und stillschweigend
rx#"abc".is_match("xabcy")          // stürzt ab: Nullzeiger-Dereferenzierung
```

Das Literal wird als `Regex` typgeprüft und ist zur Laufzeit ein
einfaches `Text`, sodass `.find` zu `Text.find` aufgelöst wird und das
MUSTER nach dem SUBJEKT durchsucht. Verräterisch ist, dass das
Vertauschen der beiden dazu führt, dass es „funktioniert“:
`rx#"xabcy".find("abc")` liefert `Some(1)`, byte-identisch mit
`"xabcy".find("abc")` auf einer gewöhnlichen Zeichenkette.

**Beim üblichen Aufruf bleibt der Fehler stumm.** Ein Muster, das gegen
eine Eingabe getestet wird, die NICHT passen soll, liefert aus dem
falschen Grund das richtige Ergebnis; der Fehler tritt erst bei einer
Eingabe auf, die passen sollte.

Bis dies behoben ist, erstellen Sie reguläre Ausdrücke über den
Konstruktor, der ein `Result` zurückgibt:

```verum
mount core.text.regex.{Regex};

match Regex.new("^[^@\s]+@[^@\s]+\.[^@\s]+$") {
    Result.Ok(rx)  => { if rx.is_match(input) { print("valid"); } }
    Result.Err(e)  => { print("bad pattern"); }
}
```

Jeder `rx#`-Block auf dieser Seite ist in der vorgesehenen Syntax
geschrieben und bleibt so erhalten; lesen Sie diese als die von der API
angestrebte Form und greifen Sie in ausführbarem Code zu `Regex.new`.
:::

Alle regulären Ausdrücke in Verum sollen hinter dem Tagged-Literal `rx#`
stehen, das das Muster zur **Kompilierzeit** validiert. Ein ungültiger
regulärer Ausdruck ist ein Kompilierfehler, keine Laufzeitausnahme.

Für die vollständige lexikalische Grammatik von `rx#"..."` siehe
[language/tagged-literals](/de/docs/language/tagged-literals#pattern-matching).

## Basis-Abgleich {#basic-match}

```verum
let email = rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$";

if email.is_match(input) {
    print("valid");
}
```

`matches` prüft, ob die **gesamte** Eingabe dem Muster entspricht
(äquivalent zu einem verankerten Abgleich). Für einen Teilabgleich
verwenden Sie `is_match`.

```verum
rx#"error".is_match(line)           // true, wenn die Zeile "error" enthält
rx#"^error".is_match(line)          // nur, wenn die Zeile mit "error" beginnt
rx#"error$".is_match(line)          // nur, wenn die Zeile mit "error" endet
```

## Find — erster Treffer {#find-first-match}

```verum
let date = rx#"(\d{4})-(\d{2})-(\d{2})";

if let Maybe.Some(m) = date.find(&text) {
    print(f"match at {m.start()}..{m.end()}: {m.as_str()}");
}
```

`find` gibt `Maybe<Match>` zurück; `Match` enthält:

- `.start() -> Int` — Byte-Offset des Trefferbeginns.
- `.end() -> Int` — Byte-Offset hinter dem Treffer.
- `.as_str() -> &Text` — die gefundene Teilzeichenkette.
- `.range() -> Range<Int>` — Kurzform für `start()..end()`.

## Captures {#captures}

```verum
if let Maybe.Some(caps) = date.captures(&"Event on 2026-04-15 today") {
    let year  = caps.get(1).unwrap().as_str();      // "2026"
    let month = caps.get(2).unwrap().as_str();      // "04"
    let day   = caps.get(3).unwrap().as_str();      // "15"
}
```

Nummerierte Gruppen:

- `caps.get(0)` — der gesamte Treffer.
- `caps.get(n)` — die *n*-te Capture-Gruppe (1-basiert).
- `caps.len()` — Anzahl der Gruppen + 1 (für den vollständigen Treffer).

## Benannte Captures {#named-captures}

:::danger{title="Vom Parser nicht akzeptiert — verwenden Sie positionelle Gruppen"}

Sowohl `(?P<name>...)` als auch `(?<name>...)` werden zur Kompilierzeit
abgelehnt, während `([0-9]{4})` akzeptiert wird. Die Engine deklariert
ausschließlich positionelle Capture-Gruppen, mit Gruppe 0 als dem
gesamten Treffer.

```verum
// vorgesehen, und heute abgelehnt
let pat = rx#"(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})";

// akzeptiert
let pat = rx#"(\d{4})-(\d{2})-(\d{2})";
```

`captures` liefert die Gruppen der Reihe nach; lesen Sie sie also über
ihre Position aus.
:::

## Über alle Treffer iterieren {#iterate-all-matches}

```verum
// `find_all` liefert eine `List<Text>` EAGER — es gibt kein `find_iter`,
// und die Treffer sind bereits Texte, also ohne `.as_str()`.
let tokens = rx#"\w+";
for m in tokens.find_all(text) {
    print(f"token: {m}");
}

// `captures` liefert `Maybe<List<Text>>` nur für den ERSTEN Treffer —
// Gruppe 0 ist der gesamte Treffer, 1.. sind die Gruppen. Es gibt kein
// `captures_iter` und kein `Captures`-Objekt mit `.get(i)`.
let pairs = rx#"(\w+)\s*=\s*(\w+)";
match pairs.captures(config) {
    Maybe.Some(caps) => apply(caps[1], caps[2]),
    Maybe.None       => {}
}
```

:::caution{title="Keine der beiden ist lazy, und es gibt keine Captures über alle Treffer"}

`Regex` bietet `as_str` / `captures` / `find` / `find_all` / `is_match` /
`new` / `replace` / `replace_all` / `split`. `find_all` baut die gesamte
`List<Text>` vor der Rückgabe auf, allokiert also bei einer großen
Eingabe jeden Treffer unabhängig davon, ob Sie ihn verbrauchen —
dieser Abschnitt behauptete zuvor, beide Formen seien lazy, was ein
Performance-Versprechen für nicht existierende Methoden war.

Um die Captures JEDES Treffers zu durchlaufen, schleifen Sie derzeit
selbst: `find_all` für die Treffertexte, danach `captures` auf jedem
einzelnen.

:::

## Ersetzen {#replace}

```verum
// Erstes Vorkommen ersetzen:
let first = rx#"\bfoo\b".replace(&s, "bar");

// Alle ersetzen:
let all = rx#"\bfoo\b".replace_all(&s, "bar");

// Gruppenreferenzen in der Ersetzung (nummeriert):
let reformat = rx#"(\d{4})-(\d{2})-(\d{2})".replace_all(&text, "$3/$2/$1");

// Benannte Gruppen in der Ersetzung:
let rewritten = rx#"(?<year>\d{4})-(?<month>\d{2})"
    .replace_all(&text, "${month}-${year}");
```

### Mit einer Funktion ersetzen {#replace-with-a-function}

Für Logik bei der Ersetzung:

```verum
let censored = rx#"\b\w{8,}\b".replace_all_with(&text, |m| {
    m.as_str().chars().map(|_| '*').collect<Text>()
});
```

Die Closure erhält jedes `Match` und gibt den Ersatz-`Text` zurück.

## Teilen {#split}

```verum
let sep = rx#"[\s,]+";
let tokens: List<Text> = sep
    .split(&text)
    .filter(|s| !s.is_empty())
    .map(|s| s.to_text())
    .collect();
```

`split` gibt einen Iterator über die durch den regulären Ausdruck
getrennten Teilzeichenketten zurück.

### Mit Limit teilen {#split-with-a-limit}

```verum
let first_three: List<Text> = sep.splitn(&text, 3).collect();
// Höchstens 3 Elemente; sämtlicher verbleibender Text steht im letzten.
```

## Als Typprädikat {#as-a-type-predicate}

Dies ist die vom Entwurf vorgesehene Form und bleibt so notiert:

```verum
type Email  is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type UUIDv4 is Text { self.matches(rx#"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$") };
type Slug   is Text { self.matches(rx#"^[a-z0-9]+(-[a-z0-9]+)*$") };
type Phone  is Text { self.matches(rx#"^\+?\d[\d\s-]{7,}$") };
```

:::warning{title="Nichts davon wird heute erzwungen, und diese Seite behauptete früher das Gegenteil"}

Geprüft, drei unabhängige Gründe, von denen jeder einzelne genügt:

* `Text.matches(&self, pattern: &Text) -> TextMatches` nimmt einen
  **`Text`** entgegen und gibt einen **Iterator** zurück, kein `Bool`.
  Es ist kein Prädikat und nimmt keinen regulären Ausdruck entgegen.
* `rx#"..."` ist zur Laufzeit ein `Text` (siehe den Hinweis ganz oben),
  das Argument ist also ebenfalls kein regulärer Ausdruck.
* Ein Verfeinerungsprädikat, das eine Funktion AUFRUFT, wird vom Solver
  nicht entschieden — es kompiliert mit einer Warnung `W0500`, die
  besagt, dass die Einschränkung nicht durchgesetzt wird. Diese Warnung
  ist das ehrliche Signal; der Typ lässt weiterhin jeden Wert zu.

In der `Slug`-Zeile oben fehlt außerdem `(?:`: nicht-einfangende Gruppen
werden vom Parser der Engine abgelehnt. Eine gewöhnliche `(`-Gruppe
leistet hier dasselbe und wird akzeptiert.

Prüfen Sie den ersten Grund selbst — die Deklaration sagt genau, was
sie annimmt und was sie zurückgibt:

```bash
grep -n 'public fn matches' core/text/text.vr
```

Validieren Sie im Code, bis dies umgesetzt ist — konstruieren Sie den
regulären Ausdruck mit `Regex.new` und prüfen Sie dessen `is_match` an
der Grenze, an der der Wert in Ihr Programm eintritt.
:::

## Flags {#flags}

:::danger{title="Die Engine akzeptiert keinerlei Inline-Flags"}

Jedes der folgenden wird vom Muster-Parser ABGELEHNT — geprüft über
`Regex.new`, mit einem Muster ohne Flags als Kontrolle:

| Ausdruck | Ergebnis |
|---|---|
| `(?i)hello` | zur Kompilierzeit abgelehnt |
| `(?m)^start` | zur Kompilierzeit abgelehnt |
| `(?s).` | zur Kompilierzeit abgelehnt |
| `(?x)…` | zur Kompilierzeit abgelehnt |
| `(?-u)\d+` | zur Kompilierzeit abgelehnt |
| `hello` (Kontrolle) | passt |

Probieren Sie es selbst aus — die Kontrolle in der letzten Zeile
unterscheidet „das Flag wird nicht unterstützt“ von „das Testgerüst ist
defekt“:

```verum
mount core.text.regex.{Regex};

fn probe(pat: Text, subj: Text) {
    match Regex.new(pat) {
        Result.Ok(r)  => { print(f"{pat} -> {r.is_match(subj)}"); }
        Result.Err(_) => { print(f"{pat} -> rejected at compile"); }
    }
}

fn main() {
    probe("(?i)hello", "HELLO");
    probe("hello", "hello");       // die Kontrolle
}
```

Nicht-einfangende Gruppen `(?:…)` werden ebenfalls abgelehnt; eine
einfache `(…)`-Gruppe wird akzeptiert und leistet dieselbe Arbeit, wenn
Sie das Capture nicht benötigen.

Was die Engine laut eigener Deklaration unterstützt: Literale und
maskierte Literale, Zeichenklassen mit Bereichen und Negation, die
gierigen Quantoren `*` `+` `?` `{m}` `{m,}` `{m,n}` über jedem Atom
einschließlich Gruppen, Alternation `|` auf oberster Ebene und in
Gruppen, die Anker `^` und `$` sowie positionelle Capture-Gruppen.
`\d` `\w` `\s` und ihre Negationen sind **ASCII**, und `.` passt auf
jedes Byte außer einem Zeilenumbruch.

Für Groß-/Kleinschreibungs-Unabhängigkeit wandeln Sie das Subjekt vor
dem Abgleich in Kleinbuchstaben um oder schreiben die Alternativen in
die Klasse: `[Hh]ello`.
:::

## Unicode-Unterstützung {#unicode-support}

:::danger{title="Keine vorhanden — die Engine ist byte-orientiert und ihre Klassen sind ASCII"}

Dieser Abschnitt behauptete früher das Gegenteil.

```verum
Regex.new("\\w+")?.is_match("привет")   // false
Regex.new("\\w+")?.is_match("abc")      // true   — die Kontrolle
Regex.new("\\p{L}+")                    // zur Kompilierzeit abgelehnt
```

`\d` `\w` `\s` und ihre Negationen sind ASCII; `.` passt auf jedes Byte
außer einem Zeilenumbruch. Jede `\p{...}`- / `\P{...}`-Form wird vom
Parser abgelehnt, ebenso `(?-u)` — es gibt keinen Unicode-Modus, der
sich abschalten ließe.

Gleichen Sie Nicht-ASCII-Text ab, indem Sie die gewünschten Bytes oder
Zeichen explizit in eine Klasse schreiben oder die Eingabe vor dem
Erreichen des regulären Ausdrucks eingrenzen.
:::

## Nicht-einfangende Gruppen {#non-capturing-groups}

:::danger{title="(?:...) wird vom Parser abgelehnt"}

`(?:abc)+` wird zur Kompilierzeit abgelehnt, während `(abc)+` akzeptiert
wird. Wo Sie das Capture nicht benötigen, verwenden Sie eine gewöhnliche
Gruppe und ignorieren Sie es — Alternation und Quantor verhalten sich
identisch.

```verum
// vorgesehen, und heute abgelehnt
let words = rx#"(?:word1|word2|word3)";

// akzeptiert
let words = rx#"(word1|word2|word3)";
```
:::

## Lookaround {#lookaround}

:::danger{title="Kein Lookaround akzeptiert, und die Linearitätsbehauptung war ebenfalls falsch"}

`(?=...)`, `(?!...)`, `(?<=...)` und `(?<!...)` werden allesamt zur
Kompilierzeit abgelehnt.

Dieser Abschnitt behauptete außerdem, Lookaround „halte die Engine
linear (RE2-Klasse) — katastrophales Backtracking sei unmöglich“. Die
eigene Deklaration der Engine sagt das Gegenteil: Sie ist ein
Backtracking-Matcher mit exponentiellem Worst-Case, wie jeder
Backtracker. Behandeln Sie jedes Muster, das Sie über nicht
vertrauenswürdige Eingaben laufen lassen, entsprechend.

Beide Aussagen sind je ein Befehl:

```bash
# Urteil des Parsers — führen Sie `probe` aus dem Flags-Kasten mit "foo(?=bar)" aus
# eigene Aussage der Engine über ihre Komplexität:
grep -n 'backtrack' core/text/regex_engine.vr
```

Formulieren Sie den umgebenden Kontext als Teil des Treffers und
schneiden Sie ihn danach ab, oder teilen Sie die Entscheidung in zwei
Abgleiche auf.
:::

## Ersetzung in einem Builder {#substitution-in-a-builder}

:::caution{title="Ersetzung per Closure ist nicht verfügbar"}
Es gibt keinen `RegexReplaceBuilder`, kein `with_closure` und kein
`replace_all_with`. `Regex` bietet zwei Ersetzungen und beide erwarten
eine **Zeichenkette** als Ersatz:

```verum
rx.replace(text, replacement)        // erster Treffer
rx.replace_all(text, replacement)    // jeder Treffer
```

Für eine Berechnung pro Treffer iterieren Sie selbst über die Treffer
und bauen die Ausgabe auf — die Engine ruft Ihren Code nicht zurück.
:::

Nützlich für Groß-/Kleinschreibungs-Umwandlungen, umschließendes Markup
oder kontextabhängige Umschreibungen.

## Performance-Hinweise {#performance-notes}

Gegen die eigene Deklaration der Engine sowie gegen `core/text/regex.vr`
geprüft. Drei der fünf Behauptungen, die dieser Abschnitt früher enthielt,
waren falsch — und alle drei lagen in der Richtung, die einen Leser
teuer zu stehen käme.

- **Kompilierung erfolgt pro Aufruf, nicht einmalig.** Jede Methode
  übergibt das rohe Muster an die Engine, die es neu parst. Den
  regulären Ausdruck an `const` oder `static` zu binden, speichert das
  Muster, kein kompiliertes Programm — dieser Abschnitt empfahl das
  früher als Beschleunigung, und es bringt nichts.
- **Es ist ein BACKTRACKER, kein RE2.** Die Engine deklariert
  „worst-case exponential like every backtracker“; der Konformitätskorpus
  und gewöhnliche Validierungsmuster sind annähernd linear, was keine
  Garantie darstellt. **Führen Sie kein Muster aus einer nicht
  vertrauenswürdigen Quelle aus und seien Sie bei verschachtelten
  Quantoren über nicht vertrauenswürdiger Eingabe vorsichtig.**
- **ASCII, nicht Unicode.** Siehe den Abschnitt zur
  Unicode-Unterstützung oben.
- **Literale Abgleiche bevorzugen**: Wenn Sie lediglich „enthält“ oder
  „beginnt mit“ benötigen, greifen Sie zu `Text.contains` /
  `Text.starts_with`. Dieser Rat bleibt bestehen; die früher
  danebenstehende Zahl „10× schneller“ wird zurückgezogen, weil nichts
  im Repository sie misst.

## Fallstricke {#pitfalls}

### Maskierung von Metazeichen {#metacharacter-escaping}

In mehrzeiligen Raw-Literalen (`rx#"""..."""`) müssen Backslashes nicht
verdoppelt werden:

```verum
rx#"""\d+"""                   // passt auf eine oder mehrere Ziffern
rx#"\d+"                        // identisch, einzeilig
```

In einfach gequotetem `rx#"..."` maskieren Backslashes nach den üblichen
Zeichenkettenregeln, sodass `\\d+` nach der Escape-Verarbeitung zu `\d+`
wird. Bevorzugen Sie für komplexe Muster dreifache Anführungszeichen.

### Verankerung {#anchoring}

- `rx#"\d+"` — passt **überall**, wo Ziffern auftreten.
- `rx#"^\d+$"` — passt **nur**, wenn die gesamte Zeichenkette aus
  Ziffern besteht.
- `rx#"^\d+"` — passt nur, wenn Ziffern am Anfang stehen.

Verwenden Sie `matches()` für die gesamte Zeichenkette, `is_match()` für
beliebige Positionen.

### Verwenden Sie keine Regex für HTML-/JSON-/SQL-Parsing {#don-t-use-regex-for-html-json-sql-parsing}

Verwenden Sie stattdessen die Tagged-Literale (`html#`, `json#`,
`sql#`) — sie parsen mit echten Grammatiken, behandeln Verschachtelung
und Kommentare korrekt und bieten typisierten Zugriff. Reguläre
Ausdrücke sind für echt reguläre Muster gedacht.

### `\b` ist Unicode-bewusst {#b-is-unicode-aware}

Standardmäßig verwendet `\b` Unicode-Wortgrenzen; das ist langsamer als
reines ASCII. Verwenden Sie `(?-u)\b`, wenn Ihre Eingabe nachweislich
ASCII ist.

### Standardmäßig gierig {#greedy-by-default}

`rx#"<.+>"` passt auf *so viel wie möglich* — in `<a><b>` passt es auf
die gesamte Zeichenkette. Verwenden Sie `<.+?>` für nicht-gieriges
Verhalten oder `<[^>]+>` für den Ausschluss über eine Zeichenklasse.

## Siehe auch {#see-also}

- **[language/tagged-literals](/de/docs/language/tagged-literals)** —
  die `rx#`-Familie.
- **[`stdlib/text`](/de/docs/stdlib/text)** — `Regex`, `Match`,
  `Captures`, `RegexBuilder`.
- **[Validierung](/de/docs/cookbook/validation)** —
  verfeinerungsbasierte Validierung mit eingebetteten Regex-Prüfungen.
- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)** — Regex in
  Verfeinerungen.
