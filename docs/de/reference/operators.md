---
sidebar_position: 3
title: Operatoren
description: Vollständige Operatortabelle — Präzedenz, Assoziativität, Überladungsprotokoll.
locale: "de"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/de/docs/reference/operators"
---

# Operatoren {#operators}

Jeder Operator in Verum, nach Kategorie geordnet, mit Präzedenz, Assoziativität
und dem Protokoll, das Sie überladen, um sein Verhalten anzupassen.

## Schnellstart {#quick-start}

Erproben Sie arithmetische Präzedenz, Bitmasken, Null-Koaleszenz (`??`) und
inklusive Bereiche (`..=`) in einem ausführbaren Beispiel:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Präzedenztabelle {#precedence-table}

Von der **stärksten** (zuerst ausgewerteten) bis zur **schwächsten** Bindung.

| Präs. | Operatoren                                                       | Assoziativität | Überladungsprotokoll      |
|------:|------------------------------------------------------------------|----------------|---------------------------|
| 1     | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | links          | `Index`, `IndexMut`       |
| 2     | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | Präfix | `Neg`, `Not`, `Deref` |
| 3     | `as` (Cast)                                                      | links          | — (vom Compiler geprüfter Cast) |
| 4     | `**` (Exponent)                                                  | rechts         | — (eingebaute numerische Operation) |
| 5     | `*`, `/`, `%`                                                    | links          | `Mul`, `Div`, `Rem`       |
| 6     | `+`, `-`                                                         | links          | `Add`, `Sub`              |
| 7     | `<<`, `>>`                                                       | links          | `Shl`, `Shr`              |
| 8     | `&` (bitweises UND)                                              | links          | `BitAnd`                  |
| 9     | `^` (bitweises XOR)                                              | links          | `BitXor`                  |
| 10    | `\|` (bitweises ODER)                                            | links          | `BitOr`                   |
| 11    | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | links          | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12    | `&&` (logisches UND)                                             | links          | Kurzschlussauswertung     |
| 13    | `\|\|` (logisches ODER)                                          | links          | Kurzschlussauswertung     |
| 14    | `..`, `..=` (Bereich)                                            | links          | —                         |
| 15    | `??` (Null-Koaleszenz), `->` / `implies`, `=>`, `<->` (Implikation / Bikonditional) | rechts | —               |
| 16    | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | rechts       | `AddAssign`, `SubAssign`, … |
| 17    | `\|>` (Pipe)                                                     | links          | —                         |

**Niedrigere Zahl = stärkere Bindung.** `a + b * c` wird als
`a + (b * c)` geparst, da `*` (5) stärker bindet als `+` (6).

**Bereiche binden stärker als `??` und die Implikation, während sich `??` und die
Implikationsoperatoren Ebene 15 teilen**: `..` / `..=` ist linksassoziativ
auf Ebene 14, und `??`, `->` / `implies`, `=>` sowie `<->` teilen sich alle
die rechtsassoziative Ebene 15 (`a ?? b implies c` gruppiert als
`a ?? (b implies c)`, `a ?? b ?? c` gruppiert als `a ?? (b ?? c)`, und
`P implies Q implies R` gruppiert als `P implies (Q implies R)`). Das Wort
`iff` wird nur als Schrittrelation innerhalb von `calc { ... }`-Beweisketten
akzeptiert, nicht als allgemeiner Ausdrucksoperator.

**Die drei bitweisen Operatoren liegen auf drei Ebenen, nicht auf einer** — `&`
bindet stärker als `^`, dieses stärker als `|`, wie in C. So entspricht `a | b & c`
dem Ausdruck `a | (b & c)`, und `diff | a ^ b` akkumuliert `a ^ b` in `diff`,
statt ein XOR über `diff | a` zu bilden.

**Vergleiche bilden eine einzige linksassoziative Ebene**, sodass `a == b < c`
als `(a == b) < c` gruppiert wird. Verkettete Vergleiche werden geparst und dann
vom Typprüfer abgewiesen (ein `Bool` wird mit einer Zahl verglichen); schreiben Sie
stattdessen `a < b && b < c`. `is` und `in` liegen ebenfalls auf dieser Ebene.

**Eine Zuweisung erfasst die gesamte rechte Seite**: `x = a ?? b` ist
`x = (a ?? b)`. Nur die Pipeline `|>` (Ebene 17) bindet schwächer, sodass `x = a |> f`
als `(x = a) |> f` gruppiert wird — setzen Sie Klammern, wenn Sie den Wert
weiterleiten wollten: `x = (a |> f)`.

**Ein Präfixoperator bindet stärker als `as`**: `-a as Int` ist
`(-a) as Int`, und `-2 ** 2` ist `(-2) ** 2`.

## Überladbare Operatoren {#overloadable-operators}

Implementieren Sie das aufgeführte Protokoll, damit ein Operator für Ihren Typ funktioniert.

| Operator       | Protokoll                | Methodensignatur                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (entsprechend für `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Für `T: Neg<Output = Int>` liefert `-value` einen `Int`, selbst wenn `value`
ein Record vom Typ `T` ist. Eine geerbte `Neg`-Schranke liefert denselben Ergebnistyp.
Ein separates Protokoll auf `T` kann sein eigenes `Output` deklarieren.

Importierte nominale Binäroperatoren (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-` und
`Ord.cmp` — einschließlich einfacher und angewandter Summentyp-Konstruktoren wie
`Device.CPU == Device.CPU`, `GPUBackend.Metal` und generischer Varianten-Wrapper)
werden sowohl auf Tier 0 als auch im Tier-1-AOT über den kanonischen deklarierenden
nominalen Eigentümer des Operanden aufgelöst. Ein gleichnamiger Typ in einem
anderen Modul kann die Operator-Implementierung eines Geschwistermoduls nicht
kapern.

## Aufrufbare Schranken {#closure-protocols}

Verum definiert **keine** Rust-artigen Protokolle `Fn` / `FnMut` / `FnOnce`.
Stattdessen schränken Funktionen höherer Ordnung aufrufbare Werte direkt
über die Funktionstyp-Syntax ein:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Funktionstypen lassen sich zudem mit `async fn(...) -> ...`,
`using [...]`-Kontextklauseln und polymorphen Bindern vom Rang 2
(`fn<R>(...) -> ...`) kombinieren.

## Nicht überladbare Operatoren {#non-overloadable-operators}

Diese Operatoren besitzen eine feste Semantik:

| Operator  | Bedeutung                                               |
|-----------|---------------------------------------------------------|
| `&&`      | Logisches UND, Kurzschlussauswertung (rechte Seite übersprungen, falls links falsch). |
| `\|\|`    | Logisches ODER, Kurzschlussauswertung.                  |
| `**`      | Exponentiation (eingebaute numerische Operation; rechtsassoziativ). |
| `=`       | Zuweisung.                                              |
| `..`      | Exklusiver Bereich.                                     |
| `..=`     | Inklusiver Bereich.                                     |
| `?`       | `Result.Err` / `Maybe.None` propagieren.                |
| `.await`  | Future-Aussetzung.                                      |
| `is`      | Mustertest (`value is Pattern`, `x is Type`).           |
| `as`      | Typumwandlung (`x as Int`, `&x as *mut T`).             |
| `\|>`     | Pipe — `a \|> f(args)` entsugart zu `f(a, args)`.       |
| `??`      | Null-Koaleszenz — `a ?? b` = `a.unwrap_or(b)`.          |
| `.`       | Feld- / Methodenzugriff.                                |
| `?.`      | Optionale Verkettung — `a?.b` = `a.and_then(\|x\| x.b)`.|
| `..`      | Rest / Record-Update (in Mustern und Record-Ausdrücken).|
| `@`       | Musteralias-Bindung; `x @ Pattern` bindet `x` *und* prüft.|
| `->`      | Funktionstyp- / Rückgabetyp-Pfeil.                      |
| `=>`      | Match-Zweig-Pfeil / Closure / Lambda.                   |

## Bereichsoperatoren {#range-operators}

Beide begrenzten Operatoren konstruieren ein `core.base.iterator.Range<T>`. Der Wert
hält fest, ob die Iteration die Obergrenze einschließt. Eine Funktion, die
`Range<Int>` akzeptiert, kann beide Schreibweisen entgegennehmen.

| Ausdruck   | Erzeugte Werte |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | Leer           |

In einem Slice-Index können Sie jede der beiden Grenzen weglassen. Zum Beispiel leiht
`&bytes[1..]` das Suffix ab Offset 1 und `&bytes[0..=1]` die ersten beiden
Bytes. Das Iterieren über einen Bereich erfordert eine Iterator-Implementierung für
dessen Elementtyp.

## Unäre Referenzoperatoren {#unary-reference-operators}

```verum
&x              // Stufe 0 verwaltet (CBGR < 15 ns Zielbudget)
&checked x      // Stufe 1 vom Compiler bewiesen (0 ns)
&unsafe x       // Stufe 2 vom Programmierer bewiesen (0 ns), erfordert `unsafe`-Block
&mut x          // veränderliche Referenz
&checked mut x
&unsafe mut x
*x              // Dereferenzierung — sicher für &T/&checked T; unsicher für &unsafe T und rohe Zeiger
```

Siehe [language/references](/de/docs/language/references).

## Zusammengesetzte Zuweisung {#compound-assignment}

`a += b` ist syntaktischer Zucker für `a = a + b`, aber der Compiler ruft das
`AddAssign`-Protokoll auf, sofern implementiert, und vermeidet so eine temporäre Kopie:

```verum
let mut total = 10;
total += 4;                     // entsugart zu total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implementiert AddAssign<Text>
```

Jeder binäre Arithmetik-/Bitoperator besitzt ein `*Assign`-Gegenstück.

## Der `is`-Operator {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // Mustertest, bindet x
while result is Pending()    { poll(); }             // Schleifenbedingung
if x is not None             { use(x); }             // Negation
```

`is` hat dieselbe Präzedenz wie `==`/`<`/`>` (Ebene 11). Er ist ein
Muster-**Test**; durch das Muster eingeführte Bindungen sind außerhalb des
Testausdrucks dort sichtbar, wo sie erreichbar sind.

:::note{title="is akzeptiert keinen Guard, und der Typtest ist ein Muster"}

**Ein Guard nach dem Muster ist ein Parse-Fehler.** Es gibt kein `is P if cond`;
ein Mustertest mit Guard muss als `match` mit einem Guard-Zweig geschrieben werden.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Der Typtest ist ein MUSTER, kein Ausdruck.** `let flag = value is Int;`
wird abgewiesen — „Pattern 'Int' is not a defined constant“ —, weil die Grammatik
`x is Type` unter Mustern einordnet. In Musterposition funktioniert es:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Der Typtest vergleicht den Laufzeittyp des Werts mit dem deklarierten Typ.
Er vergleicht keinen Typnamen-String-Index mit einem Variantentag.

Siehe [language/patterns](/de/docs/language/patterns) und
[language/active-patterns](/de/docs/language/active-patterns).

:::

## Der `as`-Operator {#the-as-operator}

`as` führt eine **vom Compiler geprüfte Umwandlung** zwischen kompatiblen
Primitiv-, Numerik-, Zeichen-, Wahrheitswert-, Zeiger-, Referenz- und
Protokollobjekttypen durch:

```verum
let n: Int = 3.7 as Int;        // schneidet gegen null auf 3 ab (mit Abschneidewarnung)
let code: Int = 'A' as Int;     // Unicode-Skalarwert (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` delegiert **nicht** an die Protokolle `From` / `Into` und kann
kein `Text` parsen (`"42" as Int` ist ein Typfehler). Verwenden Sie zum
Parsen von Text `Text.parse_int()` oder `FromStr.from_str` (zum Beispiel
`"42".parse_int()` oder `Int.from_str(&"42")`). Für benutzerdefinierte
Typumwandlungen rufen Sie `From.from(...)`, `.into()`,
`TryFrom.try_from(...)` oder `.try_into()` auf.

## Pipe `|>` und Methoden-Pipe `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// äquivalent zu:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Für gewöhnliche Funktionen:

```verum
value |> transform(extra_arg)
// entsugart zu:
transform(value, extra_arg)
```

Die Methoden-Pipe-Form (`|> .method(args)`) ist Zucker auf Grammatikebene
für verkettbare Pipelines; siehe
[language/syntax](/de/docs/language/syntax).

## Optionale Verkettung `?.` {#optional-chaining}

*Äquivalent zu:*

| | |
|---|---|
| `user?.address?.city?.name` | gibt `Maybe.None` zurück, wenn ein beliebiger Schritt None ist |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Jedes `?.method()` bricht bei `Maybe.None` kurzschlüssig ab; der Ergebnistyp ist
`Maybe<Final>`.

## Null-Koaleszenz `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred und default sind Maybe<Text>; "anonymous" ist der letzte Rückfallwert
```

`a ?? b` gibt `a.unwrap()` zurück, wenn `a.is_some()` gilt, sonst `b`. Verkettet
rechtsassoziativ (`a ?? b ?? c` gruppiert als `a ?? (b ?? c)`).

## Fehlerpropagierung `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propagiert IoError → Error
    let cfg  = parse(&text)?;                        // propagiert ParseError → Error
    Result.Ok(cfg)
}
```

`?` ist ein Postfix-Operator. Bei `Result.Ok(v)` wertet er zu `v` aus; bei
`Result.Err(e)` kehrt er vorzeitig mit `Result.Err(From.from(e))` zurück,
was den inneren Fehlertyp über `From` konvertiert.

Funktioniert auch auf `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None wird propagiert
    Maybe.Some(*head * 2)
}
```

## Präzedenzbeispiele {#precedence-examples}

```verum
a + b * c == b * c + a          // geparst als: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // geparst als: let v = (x ?? y) |> .foo();
a && b || c                     // geparst als: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // geparst als: match (x is Some(v) && v > 0)
-x.y                             // geparst als: -(x.y)
```

Bei mehrdeutig wirkendem Code sollten Sie Klammern setzen.

## Siehe auch {#see-also}

- **[Syntax](/de/docs/language/syntax)** — wie sich Operatoren in die
  Grammatik einfügen.
- **[Protokolle](/de/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Muster](/de/docs/language/patterns)** — der `is`-Mustertest.
- **[Fehlerbehandlung](/de/docs/language/error-handling)** — `?` im
  Kontext.
- **[Referenzen](/de/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.