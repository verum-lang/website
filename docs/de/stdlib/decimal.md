---
sidebar_position: 17
title: "core.text.numeric.decimal — Festkomma-Dezimalarithmetik"
description: "Grundlegender Decimal-Typ mit fester Genauigkeit für Geld-, Finanz- und verlustfreie numerische Arbeitslasten. Parsen / Formatieren / Addieren / Subtrahieren / Multiplizieren / Dividieren / Vergleichen mit kaufmännischer Rundungssemantik (Banker's Rounding)."
status: undocumented
slug: "/de/docs/stdlib/decimal"
locale: "de"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` ist ein grundlegender Stdlib-Typ für Anwendungsfälle, in denen
binäre Gleitkommazahlen (`Float = f64`) ungeeignet sind: Geldbeträge,
Finanzberechnungen, Messwerte wissenschaftlicher Instrumente und
Parameterbindung für PostgreSQL `NUMERIC`. Werte werden exakt dargestellt
als

```text
value = coefficient × 10^(-scale)
```

Die Implementierung ist **reine Stdlib** — keine neuen AST-Knoten, keine
neuen Compiler-Intrinsics. Jede Operation wird auf Überlauf geprüft und
liefert bei Nichtdarstellbarkeit des Ergebnisses eine präzise
`DecimalError`-Variante.

## Wann Decimal verwenden {#when-to-use-decimal}

| Anwendungsfall                        | Verwenden      | Grund |
|---------------------------------------|----------------|-------|
| Geld (USD, EUR, JPY, …)               | `Decimal`      | Gleitkomma-Rundung verursacht bei Skalierung reale Geldverluste. |
| PG `NUMERIC`-Parameterbindung         | `Decimal`      | Binäre Kodierung überbrückt nun über `encode_numeric_from_decimal`. |
| Wissenschaftliche Messwerte mit bekannter Skala | `Decimal` | Exakte Bewahrung der Auflösung des Instruments. |
| Statistik, schnelle Schleifen, ML     | `Float`        | Decimal ist pro Operation langsamer; nur einsetzen, wenn Korrektheit es erfordert. |
| Sub-Nanosekunden-Zeitstempel          | `Int` ns       | Zeit darf nicht gerundet werden. |

## Typoberfläche {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // vorzeichenbehaftetes i64; Vorzeichen des Werts folgt dem Vorzeichen von coefficient
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // kaufmännisches Runden (Banker's Rounding; IEEE-754-Standard, eliminiert +0,5-Bias)
    | HalfUp      // Hälften weg von null
    | HalfDown    // Hälften hin zu null
    | Truncate;   // bedingungsloses Abschneiden hin zu null
```

`MAX_SCALE = 18` — die größte Skala, die in einen `i64`-Koeffizienten
mit mindestens einer signifikanten Ziffer passt. Eine Konstruktion darüber
hinaus liefert `ScaleOutOfRange { scale }`.

## Konstruktoren {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` und `one` sind kanonisch: `(coefficient: 0, scale: 0)` und
`(coefficient: 1, scale: 0)`. `from_int` kann nicht fehlschlagen.
`from_parts` lehnt `scale ∉ [0, 18]` ab.

## Exakte Komponenten und Konvertierungen {#exact-components-and-conversions}

`coefficient()` gibt die vorzeichenbehaftete Ganzzahl zurück und `scale()` gibt die Anzahl der Nachkommastellen einschließlich nachfolgender Nullen zurück. Zum Beispiel sind die Komponenten von `-12.340` gleich `-12340` und `3`. Beide Methoden leihen die Dezimalzahl aus. Ein festes `Decimal` gibt einen `Int`-Koeffizienten zurück, und ein `BigDecimal` gibt ein geteiltes `&BigInt` zurück.

`BigDecimal.from_decimal(&value)` bewahrt beide Komponenten. In der Gegenrichtung gibt `try_to_decimal()` `Maybe.Some` zurück, wenn der Koeffizient in `Int` passt und die Skala in `0..=18` liegt. Es gibt `Maybe.None` bei einem größeren Koeffizienten oder einer größeren Skala zurück, einschließlich Null bei Skala 19. `Rational.from_decimal` und `Rational.from_bigdecimal` konstruieren den gekürzten Bruch exakt. Zum Beispiel ergibt `-12.340` den Bruch `-617/50`.

## Prädikate {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Arithmetik {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` gleichen Skalen über die 19-elementige `POW10`-Tabelle an
und addieren bzw. subtrahieren Koeffizienten dann mit `checked_add` /
`checked_sub`. `mul` verwendet für das Koeffizientenprodukt vor der
erneuten Verengung einen `i128`-Zwischenwert.

`div` führt klassische schriftliche Division auf den `i64`-Koeffizienten
aus, iteriert `precision + 1` Divisionsschritte (das +1 ist die
Rundungsziffer), verfolgt ein Sticky-Bit über den Rest nach der Schleife
und wendet die Rundungsstrategie auf das Tupel `(round_digit, sticky)`
an. Division ist **vorzeichenbewusst**: `(-7) / 2` ergibt mit HalfEven `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semantik der Rundungsmodi {#rounding-mode-semantics}

Für den kanonischen Grenzfall `5/2 = 2.5`:

| Modus       | Ergebnis | Hinweise |
|-------------|----------|----------|
| `HalfEven`  | `2`      | letzte darstellbare Ziffer gerade (2 gerade, 3 ungerade → 2) |
| `HalfUp`    | `3`      | rundet Hälften weg von null |
| `HalfDown`  | `2`      | rundet Hälften hin zu null |
| `Truncate`  | `2`      | verwirft Rundungsziffer |

`HalfEven` ist der Standard für `div_round`, da es den systematischen
+0,5-Bias eliminiert, den einfaches `HalfUp` über viele Operationen hinweg
einführt.

## Vergleich {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` nutzt einen schnellen Vorzeichenpfad: unterschiedliche Vorzeichen
entscheiden die Ordnung, ohne Koeffizienten anzufassen. Gleichvorzeichnige
Werte gleichen Skalen an und vergleichen Koeffizienten direkt. Im
entarteten Fall, in dem die Skalenangleichung selbst überlaufen würde, fällt
`compare` auf den Vergleich des formatierten Texts zurück — langsam, aber
immer korrekt.

## Parsen und Formatieren {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` akzeptiert die kanonische Dezimalgrammatik:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Keine wissenschaftliche Notation in V0 — das Parsen von Exponenten ist
eine V1-Erweiterung. Nachfolgende Nullen im Nachkommateil bleiben
**erhalten**: `parse_decimal("1.50")` erzeugt `(coefficient: 150, scale: 2)`,
`to_text` gibt `"1.50"` aus.

`to_text` ist byte-exakt relativ zum kanonischen Textformat.
Round-Trip-Eigenschaft:
`parse_decimal(d.to_text()) = Ok(d)` für jedes wohlgeformte `Decimal d`.

## Integration mit PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Der PG-Wire-Codec unter `core.db.postgres.codec` stellt zwei Encoder
bereit, die beide über `Decimal` vermitteln:

```verum
// Ganzzahl-Schnellpfad (keine Decimal-Allokation, V0).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Decimal-gestützter Encoder (V1; Nicht-Ganzzahl-Werte).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Komfort-Wrapper: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Vor V1 fiel die Bindung von Nicht-Ganzzahl-`NUMERIC`-Parametern auf den
`FmtText`-Modus zurück. Nach V1 nimmt jede `NUMERIC`-Bindung den binären
Pfad mit voller PG-seitiger Genauigkeit.

## V0-Grenzen und V1-Erweiterungen {#v0-boundaries-and-v1-follow-ups}

| Bereich                      | V0                                      | V1-Plan |
|------------------------------|-----------------------------------------|---------|
| Koeffizienten-Präzision      | `Int` (i64, ~18 signifikante Stellen)   | BigInt-Koeffizient |
| Skalenbereich                | `[0, 18]`                               | Gemeinsam mit BigInt nachgeführt |
| Wissenschaftliche Notation   | **außerhalb des Umfangs**               | `1.5e3` → Decimal |
| Quadratwurzel, Transzendente | **außerhalb des Umfangs**               | Benötigt Zwischenwert mit erweiterter Präzision |
| Division                     | **ausgeliefert** (HalfEven-Standard)    | — |
| Kaufmännisches Runden        | **ausgeliefert** (`RoundingMode.HalfEven`) | — |

## Tests {#testing}

Die umfassende funktionale Test-Fixture liegt unter
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Sie prüft:

- Jeden Konstruktor + jeden Fehlerpfad.
- Skalenangleichung bei Add / Sub / Mul + Überlauferkennung.
- Alle vier Rundungsmodi am kanonischen `5/2`-Grenzfall.
- Vorzeichenfortpflanzung einschließlich `i64::MIN`-Sättigung.
- Round-Trip-Genauigkeit beim Parsen / Formatieren einschließlich Erhalt
  nachfolgender Nullen.

## Querverweise {#cross-references}

- [PostgreSQL-Wire-Codec](./database-postgres.md) — der primäre
  V1-Konsument.
- [`stdlib/text`](./text.md) — Hilfsfunktionen zum Parsen von Text.
- [`stdlib/math`](./math.md) — für Gleitkomma-Gegenstücke.
