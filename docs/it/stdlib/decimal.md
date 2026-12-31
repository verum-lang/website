---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational e Modular"
description: "Aritmetica numerica esatta nella libreria standard: Decimal a precisione fissa, BigInt e BigDecimal a precisione arbitraria, frazioni canoniche Rational e primitive di teoria dei numeri modulari."
status: partial
status_detail: "La conformità sotto interprete copre tutti e cinque i sottomoduli: bigint, rational e modular sono stabili; decimal e bigdecimal sono parziali (con copertura di regressione su interprete e codice nativo per bigdecimal)."
slug: "/it/docs/stdlib/decimal"
locale: "it"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — Aritmetica numerica esatta {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` è la famiglia numerica esatta dell'Anello 2 (`data` in
`core/rings.toml`) di Verum per carichi di lavoro in cui la virgola mobile
binaria IEEE 754 (`Float`) introduce errori di rappresentazione. Tutti e cinque i
sottomoduli sono implementati in puro Verum senza intrinsic del compilatore né
estensioni AST, e i loro elementi principali sono riesportati da `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — decimale a precisione fissa con
  coefficiente a 64 bit ($\text{coefficient} \times 10^{-\text{scale}}$,
  $0 \le \text{scale} \le 18$), zero allocazioni su heap.
- **`BigInt`** (`core.text.numeric.bigint`) — intero con segno a precisione
  arbitraria memorizzato in base-$10^9$ little-endian con divisione secondo
  l'algoritmo D di Knuth e serializzazione in byte senza segno.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — decimale a precisione
  arbitraria basato su un coefficiente `BigInt` ($0 \le \text{scale} \le 1024$),
  usato per PostgreSQL `NUMERIC`, MySQL `DECIMAL` e `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — frazioni ridotte esatte
  `numerator / denominator` su `BigInt` in cui la divisione non perde mai
  precisione ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — primitive di teoria dei numeri
  su `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`
  (Tonelli-Shanks), test di primalità di Miller-Rabin `is_probable_prime` e
  Teorema Cinese dei Resti (`crt`, `crt2`).

## Scelta del tipo numerico adatto {#choosing-the-right-numeric-type}

| Carico di lavoro | Tipo consigliato | Perché |
|---|---|---|
| Decimali esatti veloci entro ~18 cifre significative | `core.text.numeric.Decimal` | Coefficiente `Int` a 64 bit senza allocazioni con controllo di overflow e `RoundingMode` esplicito |
| Interi a precisione arbitraria, contatori grandi, teoria dei numeri | `core.text.numeric.BigInt` | Intero con segno illimitato in blocchi base-$10^9$ con `div_rem` e conversione in byte |
| Decimali ad alta precisione, moltiplicatori finanziari concatenati, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Coefficiente `BigInt` illimitato con scala fino a `1024`; nessun overflow dei coefficienti intermedi |
| Divisione senza perdita, rapporti esatti di riconciliazione | `core.text.numeric.Rational` | Frazione `BigInt` canonica ridotta; rinvia l'arrotondamento alla visualizzazione tramite `to_bigdecimal` |
| Importi monetari consapevoli della valuta | [`core.money.Money`](./money.md) | Abbina `BigDecimal` a una `Currency` ISO 4217, imponendo la scala delle unità minori e rifiutando valute incompatibili |
| Aritmetica modulare, primalità, CRT, radici quadrate modulari | `core.text.numeric.modular` | Implementazioni pure su `BigInt` di `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Limb di byte RSA / chiave pubblica multiprecisione senza segno | `core.math.big_uint.BigUint` | Limb senza segno in base-$2^{32}$ ottimizzati per layout di byte RFC 8017 ed esponenziazione modulare |
| Cicli scientifici, tensori ML, statistiche | `Float` | Throughput hardware IEEE 754 `f64` quando l'arrotondamento binario è accettabile |
| Timestamp, offset in byte, contatori esatti | `Int` | Intero esatto a 64 bit senza arrotondamento né allocazione su heap |

## Avvio rapido {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal a precisione fissa con arrotondamento bancario
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Aritmetica Rational senza perdita
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal a precisione arbitraria -> Rational esatto -> BigDecimal arrotondato
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Aritmetica modulare su BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Decimale a precisione fissa (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` memorizza un valore esatto in base 10 $\text{coefficient} \times 10^{-\text{scale}}$
in due interi a 64 bit. Ogni operazione verifica l'overflow e i limiti di scala
e restituisce `Result<Decimal, DecimalError>`.

### Tipi e costanti {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // intero con segno a 64 bit; porta il segno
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
    | HalfEven    // arrotondamento bancario (predefinito IEEE 754; elimina il bias +0.5)
    | HalfUp      // metà lontano da zero
    | HalfDown    // metà verso zero
    | Truncate;   // troncamento incondizionato verso zero
```

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` scrive `to_text()`, `Debug` scrive `Decimal(<value>)`, e uguaglianza/ordinamento confrontano numericamente tramite `compare`).
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` ed `Eq`.
- `DecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### Costruttori, componenti e predicati {#constructors-components-and-predicates}

| Metodo | Firma | Note |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | `(0, 0)` e `(1, 0)` canonici |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | `(n, 0)` infallibile |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Rifiuta `scale < 0` o `scale > 18` con `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Coefficiente esatto con segno e conteggio delle cifre frazionarie (inclusi gli zeri finali conservati, es. `-12.340` → `-12340` e `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Classificazione del segno |
| `abs` / `neg` | `fn(&self) -> Decimal` | Valore assoluto e negazione del segno (preservando la scala) |

### Aritmetica e arrotondamento {#arithmetic-and-rounding}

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

- `add` e `sub` allineano l'operando con scala minore tramite una tabella di
  ricerca `10^k` a 19 voci ed eseguono aritmetica a 64 bit controllata,
  restituendo `DecimalError.Overflow` se l'allineamento o la somma superano
  l'intervallo con segno a 64 bit.
- `mul` somma le scale (rifiutando `scale > 18` con `ScaleOutOfRange`) e verifica
  l'overflow della moltiplicazione con segno a 64 bit (rifiutando `Int64.MIN * k`
  per `k` fuori da `{0, 1}`).
- `div` allinea le scale degli operandi, estrae `precision + 1` cifre tramite
  divisione lunga con un bit sticky per qualsiasi resto residuo e arrotonda
  secondo `mode`. La divisione tiene conto del segno (`(-7) / 2` con
  `precision = 1` produce `-3.5`).
- `div_round` usa `RoundingMode.HalfEven` come predefinito; `div_trunc` calcola
  il quoziente intero a `scale = 0` con `RoundingMode.Truncate`.

Per il caso canonico di spareggio `5 / 2 = 2.5` a `precision = 0`:

| Modalità | Risultato | Regola di spareggio |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Arrotonda i pareggi esatti verso la cifra finale pari (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Arrotonda le metà lontano da zero |
| `RoundingMode.HalfDown` | `2` | Arrotonda le metà verso zero (arrotonda per eccesso solo quando il bit sticky è impostato) |
| `RoundingMode.Truncate` | `2` | Scarta incondizionatamente la cifra di arrotondamento |

### Confronto, parsing e rappresentazione testuale {#comparison-parsing-and-rendering}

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

- `compare` segue un percorso rapido per segni diversi e allinea le scale per
  segni concordi, ripiegando sul confronto testuale se l'allineamento delle scale
  dovesse andare in overflow.
- `parse_decimal` accetta spazi bianchi ASCII iniziali/finali opzionali
  (`' '`, `'\t'`, `'\n'`, `'\r'`), `+` o `-` opzionali, cifre intere e un `.`
  opzionale con cifre frazionarie. Ammette `Int64.MIN` accumulando verso il
  limite negativo, preserva gli zeri frazionari finali (`"1.50"` →
  `coefficient: 150, scale: 2`) e rifiuta la notazione scientifica (`e`/`E`) con
  `ParseInvalidShape`.
- `to_text` effettua il round-trip su ogni `Decimal` valido:
  `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Interi a precisione arbitraria (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` rappresenta interi con segno arbitrariamente grandi come flag di segno
più una `List<Int>` little-endian di blocchi in base-$10^9$ (`BIGINT_BASE = 1_000_000_000`,
`BIGINT_DIGITS_PER_CHUNK = 9`). Gli invarianti canonici valgono su ogni punto di
ingresso pubblico: nessun blocco iniziale a zero, ogni blocco in `[0, 999_999_999]`
e lo zero è rappresentato come `sign = false`, `digits = []`.

### Tipi e superficie degli errori {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true sse negativo; lo zero ha sempre sign = false
    public digits: List<Int>,  // blocchi base-10^9 little-endian
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` scrive `to_text()`, `Debug` scrive `BigInt(<value>)`, e uguaglianza/ordinamento delegano a `compare`).
- `BigIntError` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### Riepilogo API {#api-summary}

| Categoria | Firme | Note |
|---|---|---|
| Costruttori | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` consente spazi bianchi ASCII iniziali/finali e `+`/`-` opzionale; rifiuta punti decimali ed esponenti |
| Predicati e unari | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` ispeziona solo il blocco meno significativo (`10^9` è pari) |
| Aritmetica | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Moltiplicazione schoolbook `O(N·M)`; percorso rapido a blocco singolo oppure algoritmo D di Knuth per la divisione multi-blocco. `div_rem` usa la convenzione del segno troncato verso zero (`rem` prende il segno di `self`) |
| Confronto | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Percorso rapido sul segno, quindi confronto per numero di blocchi e grandezza |
| Conversione scalare e testo | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` restituisce `Maybe.Some(n)` sse il valore rientra in `Int` con segno a 64 bit (incluso `Int64.MIN`) |
| Interoperabilità byte senza segno | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Opera sulla grandezza (segno ignorato); `0` codifica in una lista vuota; gli encoder con padding restituiscono una lista vuota se `byte_length() > length` |

### Esempio {#example}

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

## Decimali a precisione arbitraria (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` abbina un coefficiente `BigInt` a una scala intera fino a
`MAX_SCALE_BIG = 1024`. Condivide la semantica esatta e `RoundingMode` di
`Decimal` senza il limite del coefficiente a 64 bit, eliminando l'overflow dei
coefficienti intermedi nei calcoli finanziari o di database concatenati.

### Tipi e costanti {#types-and-constants-1}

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

Nota che `BigDecimalError` non ha una variante `Overflow` perché il coefficiente
`BigInt` è illimitato; `mul` e `div` restituiscono `ScaleOutOfRange` soltanto
quando la scala risultante supera `MAX_SCALE_BIG`.

- `BigDecimal` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` scrive `to_text()`, `Debug` scrive `BigDecimal(<value>)`, e uguaglianza/ordinamento confrontano numericamente tra scale tramite `compare`).
- `BigDecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### Riepilogo API {#api-summary-1}

| Categoria | Firme | Note |
|---|---|---|
| Costruttori | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` preserva senza perdita sia il coefficiente sia la scala |
| Componenti e predicati | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Prende in prestito l'esatto `&BigInt` senza restringimento |
| Aritmetica | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Tutte restituiscono `Result<BigDecimal, BigDecimalError>`; `div` gestisce il segno del quoziente esatto anche quando le cifre conservate sono zero |
| Confronto e conversione | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` restituisce `Maybe.Some` sse `coefficient` rientra in `Int` e `scale` è in `0..=18` (restituisce `Maybe.None` per zero a scala `19`) |

---

## Razionali esatti (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` rappresenta numeri razionali esatti come frazioni canoniche ridotte
`numerator / denominator` su `BigInt`:

- `denominator > 0` sempre (il segno risiede in `numerator`).
- `gcd(|numerator|, denominator) == 1` dopo ogni operazione.
- Lo zero è canonicamente `0 / 1`.

### Tipi e superficie degli errori {#types-and-error-surface-1}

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

- `Rational` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` e `Ord` (`Display` scrive `to_text()`, `Debug` scrive `Rational(<value>)`, e uguaglianza/ordinamento delegano a `compare`).
- `RationalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### Riepilogo API {#api-summary-2}

| Categoria | Firme | Note |
|---|---|---|
| Costruttori | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` accetta forma con barra (`"3/4"`, `"-22/7"`), forma intera (`"-7"`) o forma decimale (`"-12.340"` → `-617/50`); rifiuta `"x/0"` con `DenominatorIsZero` |
| Predicati e unari | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` segnala errore `DenominatorIsZero` su `0` |
| Aritmetica esatta | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Tutte e quattro le operazioni sono esatte e autoridotte tramite GCD euclideo |
| Confronto, rendering e arrotondamento | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` rende `"num"` quando `denominator == 1`, altrimenti `"num/den"`; `to_bigdecimal` fissa una scala finita al confine |

### Conversioni esatte tra tipi {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` preserva coefficiente e scala esatti.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` riesce sse il coefficiente rientra in `Int` e `scale` è in `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` e `Rational.from_bigdecimal(&bd)` costruiscono esattamente la frazione ridotta (ad esempio, `-12.340` diventa `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` arrotonda la frazione esatta alla scala decimale richiesta.

---

## Aritmetica modulare e teoria dei numeri (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` fornisce algoritmi di teoria dei numeri su `BigInt`
mediante riduzione euclidea matematica in `[0, m)` (residui non negativi).

### Tassonomia degli errori {#error-taxonomy}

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

`ModularError` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`.

### Funzioni {#functions}

| Funzione | Firma | Semantica e condizioni di errore |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Massimo comun divisore euclideo non negativo; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Minimo comune multiplo non negativo `\|a * b\| / gcd(a, b)`; restituisce `0` se uno degli operandi è `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Algoritmo euclideo esteso iterativo che restituisce `(g, s, t)` tale che `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Elevamento a potenza tramite quadrati ripetuti $base^{exp} \bmod m$; `m == 1` produce `0`, `exp == 0` produce `1` (per `m > 1`); rifiuta `m == 0` (`ZeroModulus`) ed `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Unico $x \in [0, m)$ con $a \cdot x \equiv 1 \pmod m$ tramite `ext_gcd`; rifiuta `m == 0` (`ZeroModulus`) o $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Radice quadrata modulare di Tonelli-Shanks ($x^2 \equiv a \pmod p$ per primo dispari `p`), con percorso rapido in forma chiusa per $p \equiv 3 \pmod 4$. Rifiuta $p < 3$ o `p` pari (`NotPrime`) e non-residui tramite il criterio di Eulero (`NotQuadraticResidue`). Il chiamante deve assicurare che `p` sia primo |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Test di primalità deterministico di Miller-Rabin sui testimoni forniti dal chiamante (i testimoni fuori da `[2, n - 2]` vengono saltati). L'uso di `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` è deterministico per $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Teorema Cinese dei Resti costruttivo che restituisce l'unico $x \in [0, \prod m_i)$; rifiuta lunghezze discordanti (`LengthMismatch`), liste vuote (`EmptyInput`), modulo zero (`ZeroModulus`) o moduli non coprimi (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Wrapper di comodità per due moduli su `crt` |

### Esempio: CRT, Tonelli-Shanks e Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Identità euclidea estesa: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Teorema Cinese dei Resti: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Radice quadrata modulare: r^2 ≡ 10 (mod 13) => r = 6 oppure 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Controllo deterministico di Miller-Rabin
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Implementazioni di protocolli standard {#standard-protocol-implementations}

Ogni tipo di valore numerico e tipo di errore in `core.text.numeric` implementa i protocolli standard di formattazione, clonazione e uguaglianza (con `Ord` su tutti i valori numerici ordinati e `Copy` sui tipi allocati nello stack):

| Tipo | Protocolli implementati | Note |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` confrontano numericamente tra scale tramite `compare`; `Display` scrive `to_text()`, `Debug` scrive `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` e `Debug` scrivono il nome della variante (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Basato su `List<Int>` sullo heap (non `Copy`); `Display` scrive `to_text()`, `Debug` scrive `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Basato su `BigInt` (non `Copy`); `PartialEq`/`Eq`/`Ord` confrontano numericamente tra scale tramite `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Basato su `BigInt` (non `Copy`); `Display` scrive `to_text()`, `Debug` scrive `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Uguaglianza strutturale su varianti e campi |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Uguaglianza strutturale su varianti e campi |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Uguaglianza strutturale su varianti e campi |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Uguaglianza strutturale su varianti e campi |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Uguaglianza strutturale su varianti e campi |

---

## Integrazione con PostgreSQL `NUMERIC` {#integration-with-postgresql-numeric}

Il codec wire binario di PostgreSQL in `core.database.postgres.wire.codec` collega
sia `Decimal` sia `BigDecimal` a precisione arbitraria direttamente al formato
wire `NUMERIC` in base-10000 di PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Percorso rapido intero senza allocazioni:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Encoder Decimal a precisione fissa (delega tramite BigDecimal all'encoder condiviso in base-10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Encoder BigDecimal a precisione arbitraria (intero intervallo NUMERIC di PostgreSQL):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Encoder testuale di comodità (esegue il parsing via parse_bigdecimal, rimuovendo il limite di 18 cifre):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Decoder wire binario in BigDecimal (rifiuta NaN e ±Infinity di PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Confini attuali {#v0-boundaries-and-v1-follow-ups}

| Superficie | Comportamento attuale | Note |
|---|---|---|
| Precisione e scala di `Decimal` | Coefficiente `Int` a 64 bit (~18 cifre significative), scala `0..=18` | Usa `BigDecimal` quando i valori superano l'intervallo a 64 bit o la scala `18` |
| Precisione e scala di `BigDecimal` | Coefficiente `BigInt` illimitato, scala `0..=1024` (`MAX_SCALE_BIG`) | Limita la scala per impedire una crescita incontrollata della memoria nelle catene di moltiplicazioni |
| Operazioni miste `Decimal` / `BigDecimal` | Conversione esplicita richiesta | Converti tramite `BigDecimal.from_decimal(&d)` o `bd.try_to_decimal()` |
| Divisione e arrotondamento | Supportati tramite `div(&other, precision, mode)`, `div_round` (`HalfEven`) e `div_trunc` | Disponibili sia su `Decimal` sia su `BigDecimal`; `Rational.div` è esatta |
| Parsing della notazione scientifica | Non supportato in `parse_decimal` / `parse_bigdecimal` | Fornisci la forma decimale standard (es. `"1500"` invece di `"1.5e3"`) |
| Radice quadrata e trascendenti | Non supportati su `Decimal` / `BigDecimal` | La radice quadrata modulare (`mod_sqrt`) è supportata su `BigInt` su primi dispari |
| Moltiplicazione e interoperabilità byte di `BigInt` | Moltiplicazione schoolbook `O(N·M)`; conversione `O(N^2)` base-$10^9$ ↔ base-256 | Usa `core.math.big_uint.BigUint` per grandi limb crittografici senza segno in base-$2^{32}$ |
| `mod_sqrt` e `is_probable_prime` | `mod_sqrt` assume un primo dispari `p` (limita la ricerca dei non-residui a `10_000` e le iterazioni del ciclo a `1_024`); `is_probable_prime` accetta testimoni espliciti | Convalida `p` con `is_probable_prime` quando la primalità non è già garantita |

## Stato di conformità {#conformance-status}

| Sottomodulo | Stato | Suite di conformità |
|---|---|---|
| `core.text.numeric.decimal` | **parziale** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stabile** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **parziale** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stabile** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stabile** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Vedi anche {#see-also}

- **[Stdlib → money](./money.md)** — `Money` consapevole della valuta costruito su `BigDecimal`.
- **[Stdlib → PostgreSQL](./database-postgres.md)** — codec wire `NUMERIC` binario tramite `Decimal` e `BigDecimal`.
- **[Stdlib → text](./text.md)** — `Text`, formattazione e utilità di parsing.
- **[Stdlib → math](./math.md)** — matematica in virgola mobile e `core.math.big_uint.BigUint`.
