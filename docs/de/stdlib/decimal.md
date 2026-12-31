---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational & Modular"
description: "Exakte numerische Arithmetik in der Standardbibliothek: Festkomma-Decimal, BigInt und BigDecimal beliebiger Genauigkeit, kanonische Rational-Brüche sowie Primitive der modularen Zahlentheorie."
status: partial
status_detail: "Die Interpreter-Konformität deckt alle fünf Submodule ab: bigint, rational und modular sind stabil; decimal und bigdecimal sind partiell (mit Interpreter- und nativer Regressionsabdeckung für bigdecimal)."
slug: "/de/docs/stdlib/decimal"
locale: "de"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — Exakte numerische Arithmetik {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` ist Verums Familie für exakte Numerik in Ring 2 (`data` in
`core/rings.toml`) für Arbeitslasten, bei denen binäre IEEE-754-Gleitkommazahlen
(`Float`) Darstellungsfehler einführen. Alle fünf Submodule sind in reinem Verum
ohne Compiler-Intrinsics oder AST-Erweiterungen implementiert, und ihre
Kernelemente werden über `core.text.numeric` re-exportiert:

- **`Decimal`** (`core.text.numeric.decimal`) — Dezimalzahl fester Genauigkeit
  mit 64-Bit-Koeffizient ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), ohne Heap-Allokation.
- **`BigInt`** (`core.text.numeric.bigint`) — vorzeichenbehaftete Ganzzahl
  beliebiger Genauigkeit in Little-Endian-Speicherung zur Basis $10^9$ mit
  Division nach Knuths Algorithmus D und vorzeichenloser Byte-Serialisierung.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — Dezimalzahl beliebiger
  Genauigkeit auf Basis eines `BigInt`-Koeffizienten
  ($0 \le \text{scale} \le 1024$), verwendet für PostgreSQL `NUMERIC`, MySQL
  `DECIMAL` und `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — exakt gekürzte Brüche
  `numerator / denominator` über `BigInt`, bei denen Division niemals
  Genauigkeit verliert ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — zahlentheoretische Primitive
  über `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonelli-Shanks), Miller-Rabin `is_probable_prime` sowie Chinesischer
  Restsatz (`crt`, `crt2`).

## Den passenden numerischen Typ wählen {#choosing-the-right-numeric-type}

| Arbeitslast | Empfohlener Typ | Warum |
|---|---|---|
| Schnelle exakte Dezimalzahlen bis ca. 18 signifikante Stellen | `core.text.numeric.Decimal` | Allokationsfreier 64-Bit-`Int`-Koeffizient mit Überlaufprüfung und explizitem `RoundingMode` |
| Ganzzahlen beliebiger Genauigkeit, große Zähler, Zahlentheorie | `core.text.numeric.BigInt` | Unbegrenzte vorzeichenbehaftete Ganzzahl in Basis-$10^9$-Blöcken mit `div_rem` und Byte-Konvertierung |
| Hochpräzise Dezimalzahlen, verkettete Finanzmultiplikatoren, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Unbegrenzter `BigInt`-Koeffizient mit Skalierung bis `1024`; kein Überlauf von Zwischenkoeffizienten |
| Verlustfreie Division, exakte Abstimmungsverhältnisse | `core.text.numeric.Rational` | Kanonischer gekürzter `BigInt`-Bruch; Rundung erst bei der Ausgabe über `to_bigdecimal` |
| Währungssichere Geldbeträge | [`core.money.Money`](./money.md) | Koppelt `BigDecimal` mit einer ISO-4217-`Currency`, erzwingt die Untereinheiten-Skalierung und lehnt Währungskonflikte ab |
| Modulare Arithmetik, Primalität, CRT, modulare Quadratwurzeln | `core.text.numeric.modular` | Reine `BigInt`-Implementierungen von `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Vorzeichenlose Multi-Precision-RSA- / Public-Key-Byte-Limbs | `core.math.big_uint.BigUint` | Vorzeichenlose Limbs zur Basis $2^{32}$, optimiert für RFC-8017-Byte-Layouts und modulare Exponentiation |
| Wissenschaftliche Schleifen, ML-Tensoren, Statistik | `Float` | Hardware-IEEE-754-`f64`-Durchsatz, wenn binäre Rundung akzeptabel ist |
| Zeitstempel, Byte-Offsets, exakte Zähler | `Int` | Exakte 64-Bit-Ganzzahl ohne Rundung oder Heap-Allokation |

## Schnellstart {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Festkomma-Decimal mit kaufmännischer Rundung (Banker's Rounding)
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Verlustfreie Rational-Arithmetik
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal beliebiger Genauigkeit -> exaktes Rational -> gerundetes BigDecimal
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Modulare Arithmetik über BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Festkomma-Dezimalzahl (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` speichert einen exakten Basis-10-Wert $\text{coefficient} \times 10^{-\text{scale}}$
in zwei 64-Bit-Ganzzahlen. Jede Operation prüft auf Überlauf und
Skalierungsgrenzen und liefert `Result<Decimal, DecimalError>`.

### Typen und Konstanten {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // vorzeichenbehaftete 64-Bit-Ganzzahl; trägt das Vorzeichen
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // Banker's Rounding (IEEE-754-Standard; vermeidet +0,5-Verzerrung)
    | HalfUp      // Hälften weg von null
    | HalfDown    // Hälften hin zu null
    | Truncate;   // bedingungsloses Abschneiden gegen null
```

- `Decimal` implementiert `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord` (`Display` schreibt `to_text()`, `Debug` schreibt `Decimal(<value>)`, und Gleichheit/Ordnung vergleichen numerisch über `compare`).
- `RoundingMode` implementiert `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` und `Eq`.
- `DecimalError` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

### Konstruktoren, Komponenten und Prädikate {#constructors-components-and-predicates}

| Methode | Signatur | Hinweise |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Kanonisches `(0, 0)` und `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Unfehlbares `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Lehnt `scale < 0` oder `scale > 18` mit `ScaleOutOfRange` ab |
| `coefficient` / `scale` | `fn(&self) -> Int` | Exakter vorzeichenbehafteter Koeffizient und Anzahl der Nachkommastellen (einschließlich erhaltener nachgestellter Nullen, z. B. `-12.340` → `-12340` und `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Vorzeichenklassifikation |
| `abs` / `neg` | `fn(&self) -> Decimal` | Betrag und Vorzeichennegation (unter Beibehaltung von `scale`) |

### Arithmetik und Rundung {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` und `sub` gleichen den Operanden mit der kleineren Skalierung über eine
  19-Einträge-Lookup-Tabelle für $10^k$ an und führen geprüfte
  64-Bit-Arithmetik aus; bei Überschreitung des vorzeichenbehafteten
  64-Bit-Bereichs durch Angleichung oder Addition liefern sie
  `DecimalError.Overflow`.
- `mul` addiert die Skalierungen (lehnt `scale > 18` mit `ScaleOutOfRange` ab)
  und prüft auf Überlauf der vorzeichenbehafteten 64-Bit-Multiplikation (lehnt
  `Int64.MIN * k` für `k` außerhalb von `{0, 1}` ab).
- `div` gleicht Operandenskalierungen an, extrahiert `precision + 1` Stellen
  mittels schriftlicher Division samt Sticky-Bit für jeden verbleibenden Rest
  und rundet gemäß `mode`. Die Division berücksichtigt das Vorzeichen
  (`(-7) / 2` mit `precision = 1` ergibt `-3.5`).
- `div_round` verwendet standardmäßig `RoundingMode.HalfEven`; `div_trunc`
  berechnet den ganzzahligen Quotienten bei `scale = 0` mit
  `RoundingMode.Truncate`.

Für die kanonische Mitte `5 / 2 = 2.5` bei `precision = 0`:

| Modus | Ergebnis | Regel für Gleichstand |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Rundet exakte Hälften zur geraden letzten Ziffer (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Rundet Hälften weg von null |
| `RoundingMode.HalfDown` | `2` | Rundet Hälften hin zu null (rundet nur auf, wenn das Sticky-Bit gesetzt ist) |
| `RoundingMode.Truncate` | `2` | Verwirft die Rundungsziffer bedingungslos |

### Vergleich, Parsing und Darstellung {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` nutzt einen Fast-Path bei unterschiedlichen Vorzeichen und gleicht
  bei gleichem Vorzeichen die Skalierungen an; würde die Angleichung selbst
  überlaufen, erfolgt ein Rückgriff auf einen Textvergleich.
- `parse_decimal` akzeptiert optionalen führenden/nachgestellten ASCII-Whitespace
  (`' '`, `'\t'`, `'\n'`, `'\r'`), optionales `+` oder `-`, Ganzzahlziffern sowie
  einen optionalen `.` mit Nachkommastellen. Es lässt `Int64.MIN` durch
  Akkumulation in Richtung der negativen Grenze zu, bewahrt nachgestellte
  Nachkomma-Nullen (`"1.50"` → `coefficient: 150, scale: 2`) und lehnt
  wissenschaftliche Notation (`e`/`E`) mit `ParseInvalidShape` ab.
- `to_text` durchläuft für jedes gültige `Decimal` einen exakten Round-Trip:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Ganzzahlen beliebiger Genauigkeit (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` repräsentiert beliebig große vorzeichenbehaftete Ganzzahlen als
Vorzeichenflag plus einer Little-Endian-`List<Int>` von Basis-$10^9$-Blöcken
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Über jeden
öffentlichen Einstiegspunkt hinweg gelten kanonische Invarianten: keine
führenden Null-Blöcke, jeder Block in `[0, 999_999_999]`, und null wird als
`sign = false`, `digits = []` dargestellt.

### Typen und Fehleroberfläche {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // genau dann true, wenn negativ; null hat immer sign = false
    public digits: List<Int>,  // Little-Endian-Blöcke zur Basis 10^9
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implementiert `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord` (`Display` schreibt `to_text()`, `Debug` schreibt `BigInt(<value>)`, und Gleichheit/Ordnung delegieren an `compare`).
- `BigIntError` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

### API-Zusammenfassung {#api-summary}

| Kategorie | Signaturen | Hinweise |
|---|---|---|
| Konstruktoren | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` erlaubt führenden/nachgestellten ASCII-Whitespace und optionales `+`/`-`; lehnt Dezimalpunkte und Exponenten ab |
| Prädikate & unär | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` prüft nur den niedrigstwertigen Block ($10^9$ ist gerade) |
| Arithmetik | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Schulbuch-Multiplikation in `O(N·M)`; Einzelblock-Fast-Path oder Knuth-Algorithmus D für Mehrblock-Division. `div_rem` verwendet zur-Null-abgeschnittene Vorzeichenkonvention (`rem` trägt das Vorzeichen von `self`) |
| Vergleich | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Vorzeichen-Fast-Path, danach Blockanzahl- und Betragsvergleich |
| Skalar- & Textkonvertierung | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` gibt genau dann `Maybe.Some(n)` zurück, wenn der Wert in ein vorzeichenbehaftetes 64-Bit-`Int` passt (einschließlich `Int64.MIN`) |
| Vorzeichenlose Byte-Interop | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Arbeitet auf dem Betrag (Vorzeichen wird ignoriert); `0` kodiert zu einer leeren Liste; gepaddete Encoder liefern eine leere Liste, wenn `byte_length() > length` ist |

### Beispiel {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Dezimalzahlen beliebiger Genauigkeit (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` koppelt einen `BigInt`-Koeffizienten mit einer ganzzahligen
Skalierung bis `MAX_SCALE_BIG = 1024`. Es teilt exakt die Semantik und den
`RoundingMode` von `Decimal` ohne die 64-Bit-Grenze für den Koeffizienten und
verhindert so Zwischenkoeffizienten-Überläufe in verketteten Finanz- oder
Datenbankberechnungen.

### Typen und Konstanten {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Beachten Sie, dass `BigDecimalError` keine `Overflow`-Variante besitzt, da der
`BigInt`-Koeffizient unbegrenzt ist; `mul` und `div` liefern lediglich
`ScaleOutOfRange`, wenn die resultierende Skalierung `MAX_SCALE_BIG`
überschreitet.

- `BigDecimal` implementiert `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord` (`Display` schreibt `to_text()`, `Debug` schreibt `BigDecimal(<value>)`, und Gleichheit/Ordnung vergleichen numerisch über Skalierungen hinweg via `compare`).
- `BigDecimalError` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

### API-Zusammenfassung {#api-summary-1}

| Kategorie | Signaturen | Hinweise |
|---|---|---|
| Konstruktoren | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` bewahrt sowohl Koeffizienten als auch Skalierung verlustfrei |
| Komponenten & Prädikate | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Entleiht den exakten `&BigInt`-Koeffizienten ohne Einengung |
| Arithmetik | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Alle geben `Result<BigDecimal, BigDecimalError>` zurück; `div` behandelt das Vorzeichen exakter Quotienten auch bei null verbliebenen Stellen |
| Vergleich & Konvertierung | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` liefert genau dann `Maybe.Some`, wenn `coefficient` in `Int` passt und `scale` in `0..=18` liegt (liefert `Maybe.None` für Null bei Skalierung `19`) |

---

## Exakte rationale Zahlen (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` repräsentiert exakte rationale Zahlen als kanonische gekürzte Brüche
`numerator / denominator` über `BigInt`:

- `denominator > 0` gilt immer (das Vorzeichen liegt in `numerator`).
- `gcd(|numerator|, denominator) == 1` nach jeder Operation.
- Null ist kanonisch `0 / 1`.

### Typen und Fehleroberfläche {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` implementiert `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` und `Ord` (`Display` schreibt `to_text()`, `Debug` schreibt `Rational(<value>)`, und Gleichheit/Ordnung delegieren an `compare`).
- `RationalError` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

### API-Zusammenfassung {#api-summary-2}

| Kategorie | Signaturen | Hinweise |
|---|---|---|
| Konstruktoren | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` akzeptiert Bruchform (`"3/4"`, `"-22/7"`), Ganzzahlform (`"-7"`) oder Dezimalform (`"-12.340"` → `-617/50`); lehnt `"x/0"` mit `DenominatorIsZero` ab |
| Prädikate & unär | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` liefert bei `0` den Fehler `DenominatorIsZero` |
| Exakte Arithmetik | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Alle vier Operationen sind exakt und werden automatisch mittels Euklidischem ggT gekürzt |
| Vergleich, Darstellung & Rundung | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` gibt `"num"` aus, wenn `denominator == 1`, sonst `"num/den"`; `to_bigdecimal` legt sich an der Grenze auf eine endliche Skalierung fest |

### Exakte typübergreifende Konvertierungen {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` bewahrt exakt
  Koeffizienten und Skalierung.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` ist genau dann erfolgreich,
  wenn der Koeffizient in `Int` passt und `scale` in `0..=18` liegt.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` und
  `Rational.from_bigdecimal(&bd)` konstruieren den gekürzten Bruch exakt
  (beispielsweise wird `-12.340` zu `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` rundet den
  exakten Bruch auf die gewünschte Dezimalskalierung.

---

## Modulare Arithmetik und Zahlentheorie (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` stellt zahlentheoretische Algorithmen über `BigInt`
unter Verwendung der mathematischen euklidischen Reduktion in `[0, m)`
(nicht-negative Reste) bereit.

### Fehlertaxonomie {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` implementiert `Clone`, `Display`, `Debug`, `PartialEq` und `Eq`.

### Funktionen {#functions}

| Funktion | Signatur | Semantik & Fehlerbedingungen |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Nicht-negativer euklidischer größter gemeinsamer Teiler; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Nicht-negatives kleinstes gemeinsames Vielfaches `\|a * b\| / gcd(a, b)`; liefert `0`, falls ein Operand `0` ist |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Iterativer erweiterter euklidischer Algorithmus, liefert `(g, s, t)` mit `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Square-and-Multiply $base^{exp} \bmod m$; `m == 1` liefert `0`, `exp == 0` liefert `1` (für `m > 1`); lehnt `m == 0` (`ZeroModulus`) und `exp < 0` (`NegativeExponent`) ab |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Eindeutiges $x \in [0, m)$ mit $a \cdot x \equiv 1 \pmod m$ über `ext_gcd`; lehnt `m == 0` (`ZeroModulus`) oder $\gcd(a, m) \ne 1$ (`NoInverse`) ab |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Modulare Quadratwurzel nach Tonelli-Shanks ($x^2 \equiv a \pmod p$ für ungerade Primzahl `p`) mit geschlossenem Fast-Path für $p \equiv 3 \pmod 4$. Lehnt $p < 3$ oder gerades `p` (`NotPrime`) sowie Nicht-Reste gemäß Eulerschem Kriterium (`NotQuadraticResidue`) ab. Der Aufrufer muss sicherstellen, dass `p` prim ist |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Deterministischer Miller-Rabin-Primalitätstest über vom Aufrufer übergebene Zeugen (Zeugen außerhalb von `[2, n - 2]` werden übersprungen). Die Verwendung von `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` ist deterministisch für $n < 3.317.044.064.679.887.385.961.981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Konstruktiver Chinesischer Restsatz, liefert das eindeutige $x \in [0, \prod m_i)$; lehnt Längenabweichung (`LengthMismatch`), leere Listen (`EmptyInput`), Modul null (`ZeroModulus`) oder nicht teilerfremde Moduln (`NotCoprime`) ab |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Bequemer Wrapper für zwei Moduln über `crt` |

### Beispiel: CRT, Tonelli-Shanks und Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Erweiterte euklidische Identität: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Chinesischer Restsatz: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Modulare Quadratwurzel: r^2 ≡ 10 (mod 13) => r = 6 oder 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Deterministische Miller-Rabin-Prüfung
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Standardprotokoll-Implementierungen {#standard-protocol-implementations}

Jeder numerische Werttyp und Fehlertyp in `core.text.numeric` implementiert
Standardprotokolle für Formatierung, Klonen und Gleichheit (mit `Ord` auf allen
geordneten numerischen Werten und `Copy` auf den auf dem Stack allozierten
Typen):

| Typ | Implementierte Protokolle | Hinweise |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` vergleichen numerisch über Skalierungen hinweg via `compare`; `Display` schreibt `to_text()`, `Debug` schreibt `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` und `Debug` schreiben den Variantennamen (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Heap-gestützte `List<Int>` (nicht `Copy`); `Display` schreibt `to_text()`, `Debug` schreibt `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Gestützt durch `BigInt` (nicht `Copy`); `PartialEq`/`Eq`/`Ord` vergleichen numerisch über Skalierungen hinweg via `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Gestützt durch `BigInt` (nicht `Copy`); `Display` schreibt `to_text()`, `Debug` schreibt `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Strukturelle Gleichheit über Varianten und Felder |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Strukturelle Gleichheit über Varianten und Felder |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Strukturelle Gleichheit über Varianten und Felder |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Strukturelle Gleichheit über Varianten und Felder |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Strukturelle Gleichheit über Varianten und Felder |

---

## Integration mit PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Der binäre PostgreSQL-Wire-Codec unter `core.database.postgres.wire.codec`
überbrückt sowohl `Decimal` als auch `BigDecimal` beliebiger Genauigkeit direkt
zum Basis-10000-`NUMERIC`-Wire-Format von PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Allokationsfreier Ganzzahl-Fast-Path:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Festkomma-Decimal-Encoder (delegiert über BigDecimal an gemeinsamen Basis-10000-Encoder):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// BigDecimal-Encoder beliebiger Genauigkeit (voller PostgreSQL-NUMERIC-Bereich):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Bequemer Text-Encoder (parst über parse_bigdecimal, hebt das 18-Stellen-Limit auf):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Binärer Wire-Decoder in BigDecimal (lehnt PostgreSQL NaN und ±Infinity ab):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Aktuelle Grenzen {#v0-boundaries-and-v1-follow-ups}

| Oberfläche | Aktuelles Verhalten | Hinweise |
|---|---|---|
| Genauigkeit & Skalierung von `Decimal` | 64-Bit-`Int`-Koeffizient (~18 signifikante Stellen), Skalierung `0..=18` | Verwenden Sie `BigDecimal`, wenn Werte den 64-Bit-Bereich oder Skalierung `18` überschreiten |
| Genauigkeit & Skalierung von `BigDecimal` | Unbegrenzter `BigInt`-Koeffizient, Skalierung `0..=1024` (`MAX_SCALE_BIG`) | Begrenzt die Skalierung, um unkontrolliertes Speicherwachstum in Multiplikationsketten zu verhindern |
| Gemischte `Decimal`- / `BigDecimal`-Operationen | Explizite Konvertierung erforderlich | Konvertieren Sie über `BigDecimal.from_decimal(&d)` oder `bd.try_to_decimal()` |
| Division & Rundung | Unterstützt über `div(&other, precision, mode)`, `div_round` (`HalfEven`) und `div_trunc` | Verfügbar sowohl auf `Decimal` als auch auf `BigDecimal`; `Rational.div` ist exakt |
| Parsen wissenschaftlicher Notation | In `parse_decimal` / `parse_bigdecimal` nicht unterstützt | Übergeben Sie die Standard-Dezimalform (z. B. `"1500"` statt `"1.5e3"`) |
| Quadratwurzel & Transzendente | Auf `Decimal` / `BigDecimal` nicht unterstützt | Modulare Quadratwurzel (`mod_sqrt`) wird auf `BigInt` über ungeraden Primzahlen unterstützt |
| `BigInt`-Multiplikation & Byte-Interop | Schulbuch-Multiplikation in `O(N·M)`; Basis-$10^9$-↔-Basis-256-Konvertierung in `O(N^2)` | Verwenden Sie `core.math.big_uint.BigUint` für große vorzeichenlose kryptographische Limbs zur Basis $2^{32}$ |
| `mod_sqrt` & `is_probable_prime` | `mod_sqrt` setzt eine ungerade Primzahl `p` voraus (begrenzt Nicht-Rest-Suche auf `10_000` und Schleifeniterationen auf `1_024`); `is_probable_prime` nimmt explizite Zeugen entgegen | Validieren Sie `p` mit `is_probable_prime`, sofern die Primalität nicht bereits garantiert ist |

## Konformitätsstatus {#conformance-status}

| Submodul | Status | Konformitätssuite |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Siehe auch {#see-also}

- **[Stdlib → money](./money.md)** — währungsbewusstes `Money` auf Basis von `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — binärer `NUMERIC`-Wire-Codec mit `Decimal` und `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, Formatierungs- und Parsing-Hilfsfunktionen.
- **[Stdlib → math](./math.md)** — Gleitkomma-Mathematik und `core.math.big_uint.BigUint`.
