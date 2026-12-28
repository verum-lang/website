---
sidebar_position: 33
title: Aktive Muster
description: "Benutzerdefinierte Muster im F#-Stil — total, partiell und parametrisiert."
locale: "de"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/de/docs/language/active-patterns"
---

# Aktive Muster {#active-patterns}

Ein **aktives Muster** (Active Pattern) ist ein benutzerdefinierter Match-Zweig. Es sieht aus wie ein Konstruktormuster und verhält sich auch so, aber die Match-Logik ist ein gewöhnlicher Funktionsrumpf — das bedeutet, der Matcher kann die Eingabe berechnen, parsen oder untersuchen, bevor er entscheidet, ob (und wie) sie passt.

Diese Seite dokumentiert:

- Wie man ein aktives Muster **deklariert** (`pattern …`).
- Wie man eines in `match`-Zweigen **verwendet**.
- Den Unterschied zwischen **totalen** und **partiellen** Mustern.
- Muster-Kombinatoren (`&`, `|`).

## Schnellstart {#quick-start}

Führen Sie noch heute einen totalen Summentyp-Klassifikator aus, um benutzerdefinierte Mustersichten sauber in ausführbarem Verum zu modellieren:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Ein erstes Beispiel {#a-first-example}

Das idiomatische F#-Muster für „gerade Zahlen“:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

Die Deklaration `pattern Even(n: Int) -> Bool = n % 2 == 0;` liest sich:
*„`Even` ist ein Muster, das ein `Int` entgegennimmt und passt, wenn `n % 2 == 0` gilt.“*

Im Match-Zweig enthält `Even()` keine Klammerargumente, weil `n` selbst der Match-Gegenstand ist. Die leeren Klammern signalisieren, dass es sich um ein **totales** Muster handelt — es gelangt stets zu einer Ja/Nein-Entscheidung und extrahiert keine Teilwerte.

## Deklarationsgrammatik {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* Parameter für das Muster *)
pattern_params      = [ param , { ',' , param } ] ;  (* der/die Match-Gegenstand/Gegenstände *)
```

Der **Ergebnistyp** des Musters bestimmt seine Kategorie:

| Ergebnistyp  | Art      | Bedeutung                                          |
|--------------|----------|----------------------------------------------------|
| `Bool`       | Total    | Passt der Gegenstand? Keine Extraktion.            |
| `Maybe<T>`   | Partiell | Wenn der Gegenstand passt, extrahiere ein `T`.     |

## Totale Muster {#total-patterns}

Geben `Bool` zurück. Verwenden Sie sie, um eine Bedingung als Muster zu prüfen:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Kombiniert mit dem Muster-UND `&` lassen sie sich zusammensetzen:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` passt, wenn **beide** Muster passen. Im Gegensatz zu `|` (Oder-Muster) führt `&` keine Verzweigung ein; es leitet denselben Gegenstand nacheinander durch zwei Bedingungen.

## Parametrisierte Muster {#parameterised-patterns}

Ein Muster kann zusätzlich zum Match-Gegenstand **Musterparameter** entgegennehmen — Werte, die an der Match-Stelle übergeben werden. Die Grammatik verwendet zwei geklammerte Gruppen:

```verum
//                      Musterparameter        Match-Gegenstand
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

Die **erste** geklammerte Gruppe enthält die Musterparameter; die **zweite** ist der Match-Gegenstand. Totale parametrisierte Muster verwenden in Match-Zweigen immer doppelte Klammern: `InRange(0, 100)()`.

:::caution{title="Musterparameter werden geparst, sind aber noch nicht durch die Typprüfung verdrahtet"}

Der Parser akzeptiert die parametrisierte Syntax mit zwei Gruppen (`pattern Name(p: T)(subject: U)`), verwirft derzeit jedoch die erste Parametergruppe beim Konstruieren von `PatternDecl`, und `verum_types` registriert nur die Parameter des Match-Gegenstands. Bis die Parameterbindung durch Prüfung und Lowering verdrahtet ist, verwenden Sie unparametrisierte totale oder partielle aktive Muster oder `match`-`if`-Guards für wertparametrisierte Prädikate.

:::

## Partielle Muster {#partial-patterns}

Ein Muster, das `Maybe<T>` zurückgibt, ist **partiell**: Bei einem Treffer liefert es ein `T`, das der Match-Zweig binden kann:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Die zweiten Klammern `(n)` enthalten ein **Bindungsmuster** — ein gewöhnliches Muster, das alles bindet, was das partielle Muster extrahiert hat.

Parametrisierte partielle Muster funktionieren genauso:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Oder die schlanke Form ohne Parameter:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Muster in verschachtelten Positionen verwenden {#using-patterns-in-nested-positions}

Aktive Muster können **überall dort stehen, wo ein Muster zulässig ist** — nicht nur auf oberster Ebene in `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Sie lassen sich mit Destrukturierung, `let else`, `if let`-Ketten und Stream-Mustern kombinieren.

## Zusammenspiel mit Guards {#interaction-with-guards}

Aktive Muster ersetzen die meisten Anwendungen von `if`-Guards in Match-Zweigen. Beide Formen sind austauschbar, drücken aber unterschiedliche Absichten aus:

```verum
// Guard-Form: Die Bedingung ist ad hoc und lokal auf diesen Zweig beschränkt.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Form mit aktivem Muster: Die Bedingung ist benannt, wiederverwendbar und kompositorisch.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Bevorzugen Sie aktive Muster, wenn die Bedingung wiederverwendbar ist oder an mehreren Stellen vorkommt; bevorzugen Sie Guards für einmalige Prüfungen.

## Sichtbarkeit {#visibility}

Ein `public pattern` wird wie jedes andere Top-Level-Element exportiert. Private Muster sind modul-lokal. Aktive Muster sind stets Top-Level-Deklarationen — `implement`-Blöcke lassen Funktionen, assoziierte Typen, Konstanten und Beweisklauseln zu, jedoch keine `pattern`-Elemente —, sodass ein einem generischen Typ zugeordnetes Muster seine eigenen Typparameter deklariert:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Generische Muster {#generic-patterns}

Muster können über den Typ ihres Gegenstands generisch sein:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Typparameter werden mit der gewöhnlichen generischen Syntax (spitze Klammern) deklariert.

## Vollständigkeit {#exhaustiveness}

Aktive Muster sind für die Vollständigkeitsprüfung **opak** — der Compiler kann im Allgemeinen nicht beweisen, dass eine Menge aktiver Muster alle Fälle abdeckt. Sie **müssen** einen Auffangzweig `_ =>` angeben, wenn aktive Muster die einzigen Alternativen sind:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // erforderlich, obwohl Even & Odd logisch alle Int abdecken
}
```

Der `unreachable()`-Rumpf wird wegoptimiert, wenn der Solver innerhalb einer `@verify(formal)`-Funktion beweisen kann, dass die Zweige vollständig sind — siehe [Proof-DSL](/de/docs/language/proof-dsl).

## Spickzettel für Deklarationen {#declaration-cheatsheet}

| Form                                 | Deklaration                                                               | Verwendung an der Match-Stelle |
|--------------------------------------|---------------------------------------------------------------------------|--------------------------------|
| Total, ohne Parameter                | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                       |
| Total, mit Parametern                | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`            |
| Partiell, ohne Parameter             | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`                   |
| Partiell, mit Parametern             | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`           |
| Generisch partiell                   | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`                   |

## Grammatik {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* total, ohne Parameter *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* partiell, ohne Parameter *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* mit Parametern *)
```

## Siehe auch {#see-also}

- **[Muster](/de/docs/language/patterns)** — die vollständige Mustergrammatik.
- **[Destrukturierung](/de/docs/language/destructuring)** — Musterformen in Bindungen.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — `rx#"..."`, die natürliche Eingabe für `RegexMatch`.
