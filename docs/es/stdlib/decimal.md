---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational y Modular"
description: "Aritmética numérica exacta en la biblioteca estándar: Decimal de precisión fija, BigInt y BigDecimal de precisión arbitraria, fracciones canónicas Rational y primitivas de teoría de números modular."
status: partial
status_detail: "La conformidad en el intérprete cubre los cinco submódulos: bigint, rational y modular son estables; decimal y bigdecimal son parciales (con cobertura de regresión en el intérprete y nativo en bigdecimal)."
slug: "/es/docs/stdlib/decimal"
locale: "es"
canonicalId: "stdlib/decimal"
canonicalSha256: "add4bba3430df62d"
---

# `core.text.numeric` — Aritmética numérica exacta {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` es la familia numérica exacta del Anillo 2 (`data` en
`core/rings.toml`) de Verum para cargas de trabajo donde el punto flotante
binario IEEE 754 (`Float`) introduce errores de representación. Los cinco
submódulos están implementados en Verum puro, sin intrínsecos del compilador ni
extensiones del AST, y sus elementos principales se reexportan desde
`core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — decimal de coeficiente de 64 bits de precisión fija ($\text{coefficient} \times 10^{-\text{scale}}$, $0 \le \text{scale} \le 18$), sin asignaciones en montículo.
- **`BigInt`** (`core.text.numeric.bigint`) — entero con signo de precisión arbitraria en almacenamiento little-endian en base $10^9$ con división mediante el Algoritmo D de Knuth y serialización de bytes sin signo.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — decimal de precisión arbitraria respaldado por un coeficiente `BigInt` ($0 \le \text{scale} \le 1024$), utilizado para `NUMERIC` de PostgreSQL, `DECIMAL` de MySQL y `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — fracciones reducidas exactas `numerator / denominator` sobre `BigInt` donde la división nunca pierde precisión ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — primitivas de teoría de números sobre `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt` (Tonelli-Shanks), `is_probable_prime` de Miller-Rabin y el Teorema Chino del Resto (`crt`, `crt2`).

## Elección del tipo numérico adecuado {#choosing-the-right-numeric-type}

| Carga de trabajo | Tipo recomendado | Motivo |
|---|---|---|
| Decimales exactos rápidos hasta ~18 dígitos significativos | `core.text.numeric.Decimal` | Coeficiente `Int` de 64 bits sin asignaciones con comprobación de desbordamiento y `RoundingMode` explícito |
| Enteros de precisión arbitraria, contadores grandes, teoría de números | `core.text.numeric.BigInt` | Entero con signo ilimitado en bloques de base $10^9$ con `div_rem` y conversión de bytes |
| Decimales de alta precisión, multiplicadores financieros encadenados, PostgreSQL `NUMERIC` | `core.text.numeric.BigDecimal` | Coeficiente `BigInt` ilimitado con escala hasta `1024`; sin desbordamiento intermedio del coeficiente |
| División sin pérdida, razones exactas de conciliación | `core.text.numeric.Rational` | Fracción `BigInt` reducida canónica; difiere el redondeo hasta la presentación mediante `to_bigdecimal` |
| Importes monetarios seguros por divisa | [`core.money.Money`](/es/docs/stdlib/money) | Empareja `BigDecimal` con una `Currency` ISO 4217, imponiendo la escala en unidades menores y rechazando discrepancias de divisa |
| Aritmética modular, primalidad, CRT, raíces cuadradas modulares | `core.text.numeric.modular` | Implementaciones en `BigInt` puro de `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Extremidades de bytes sin signo de multiprecisión RSA / clave pública | `core.math.big_uint.BigUint` | Extremidades sin signo en base $2^{32}$ optimizadas para disposiciones de bytes RFC 8017 y exponenciación modular |
| Bucles científicos, tensores de ML, estadística | `Float` | Rendimiento IEEE 754 `f64` en hardware cuando el redondeo binario es aceptable |
| Marcas de tiempo, desplazamientos en bytes, contadores exactos | `Int` | Entero exacto de 64 bits sin redondeo ni asignación en montículo |

## Inicio rápido {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal de precisión fija con redondeo bancario
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Aritmética Rational sin pérdida
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal de precisión arbitraria -> Rational exacto -> BigDecimal redondeado
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Aritmética modular sobre BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Decimal de precisión fija (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` almacena un valor exacto en base 10 $\text{coefficient} \times 10^{-\text{scale}}$
en dos enteros de 64 bits. Cada operación comprueba el desbordamiento y los
límites de escala y devuelve `Result<Decimal, DecimalError>`.

### Tipos y constantes {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // entero con signo de 64 bits; porta el signo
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
    | HalfEven    // redondeo bancario (predeterminado IEEE 754; elimina el sesgo +0.5)
    | HalfUp      // mitades alejándose de cero
    | HalfDown    // mitades hacia cero
    | Truncate;   // truncamiento incondicional hacia cero
```

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord` (`Display` escribe `to_text()`, `Debug` escribe `Decimal(<value>)` y la igualdad/ordenación comparan numéricamente mediante `compare`).
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` y `Eq`.
- `DecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

### Constructores, componentes y predicados {#constructors-components-and-predicates}

| Método | Firma | Notas |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | `(0, 0)` y `(1, 0)` canónicos |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | `(n, 0)` infalible |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Rechaza `scale < 0` o `scale > 18` con `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Coeficiente exacto con signo y conteo de dígitos fraccionarios (incluidos ceros finales conservados, p. ej. `-12.340` → `-12340` y `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Clasificación de signo |
| `abs` / `neg` | `fn(&self) -> Decimal` | Magnitud y negación de signo (preservando la escala) |

### Aritmética y redondeo {#arithmetic-and-rounding}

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

- `add` y `sub` alinean el operando de menor escala mediante una tabla de consulta $10^k$ de 19 entradas y realizan aritmética de 64 bits verificada, devolviendo `DecimalError.Overflow` si la alineación o la suma supera el rango con signo de 64 bits.
- `mul` suma las escalas (rechazando `scale > 18` con `ScaleOutOfRange`) y comprueba el desbordamiento de multiplicación con signo de 64 bits (rechazando `Int64.MIN * k` para `k` fuera de `{0, 1}`).
- `div` alinea las escalas de los operandos, extrae `precision + 1` dígitos de división larga con un bit pegajoso (*sticky bit*) para cualquier residuo restante y redondea según `mode`. La división tiene en cuenta el signo (`(-7) / 2` con `precision = 1` produce `-3.5`).
- `div_round` usa por defecto `RoundingMode.HalfEven`; `div_trunc` calcula el cociente entero con `scale = 0` y `RoundingMode.Truncate`.

Para el empate canónico `5 / 2 = 2.5` con `precision = 0`:

| Modo | Resultado | Regla de desempate |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Redondea los empates exactos hacia el dígito final par (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Redondea las mitades alejándose de cero |
| `RoundingMode.HalfDown` | `2` | Redondea las mitades hacia cero (sube solo cuando el bit pegajoso está activo) |
| `RoundingMode.Truncate` | `2` | Descarta el dígito de redondeo incondicionalmente |

### Comparación, análisis y representación en texto {#comparison-parsing-and-rendering}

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

- `compare` sigue una ruta rápida por signo cuando los signos difieren y alinea escalas cuando coinciden, recurriendo a la comparación textual si la propia alineación de escalas desbordara.
- `parse_decimal` admite espacios en blanco ASCII iniciales/finales opcionales (`' '`, `'\t'`, `'\n'`, `'\r'`), `+` o `-` opcional, dígitos enteros y un `.` opcional con dígitos fraccionarios. Admite `Int64.MIN` acumulando hacia el límite negativo, preserva ceros fraccionarios finales (`"1.50"` → `coefficient: 150, scale: 2`) y rechaza la notación científica (`e`/`E`) con `ParseInvalidShape`.
- `to_text` realiza ida y vuelta exacta para todo `Decimal` válido: `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Enteros de precisión arbitraria (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` representa enteros con signo arbitrariamente grandes como un indicador
de signo más una `List<Int>` en orden little-endian de bloques en base $10^9$
(`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Los invariantes
canónicos se cumplen en todo punto de entrada público: sin bloques iniciales en
cero, cada bloque en `[0, 999_999_999]`, y el cero representado como
`sign = false`, `digits = []`.

### Tipos y superficie de errores {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true si y solo si es negativo; cero siempre tiene sign = false
    public digits: List<Int>,  // bloques en base 10^9 little-endian
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord` (`Display` escribe `to_text()`, `Debug` escribe `BigInt(<value>)` y la igualdad/ordenación delegan en `compare`).
- `BigIntError` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

### Resumen de API {#api-summary}

| Categoría | Firmas | Notas |
|---|---|---|
| Constructores | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` permite espacios en blanco ASCII iniciales/finales y `+`/`-` opcional; rechaza puntos decimales y exponentes |
| Predicados y unarios | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` inspecciona únicamente el bloque menos significativo ($10^9$ es par) |
| Aritmética | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Multiplicación clásica `O(N·M)`; ruta rápida de un bloque o Algoritmo D de Knuth para división multibloque. `div_rem` usa convención de signo truncada hacia cero (`rem` toma el signo de `self`) |
| Comparación | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Ruta rápida de signo, luego comparación por número de bloques y magnitud |
| Conversión escalar y de texto | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` devuelve `Maybe.Some(n)` si y solo si el valor cabe en `Int` con signo de 64 bits (incluido `Int64.MIN`) |
| Interoperabilidad con bytes sin signo | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Opera sobre la magnitud (ignora el signo); `0` se codifica como lista vacía; los codificadores con relleno devuelven una lista vacía si `byte_length() > length` |

### Ejemplo {#example}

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

## Decimales de precisión arbitraria (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` empareja un coeficiente `BigInt` con una escala entera de hasta
`MAX_SCALE_BIG = 1024`. Comparte la semántica exacta y `RoundingMode` de
`Decimal` sin el techo de coeficiente de 64 bits, eliminando el desbordamiento
intermedio de coeficientes en cálculos financieros o de bases de datos
encadenados.

### Tipos y constantes {#types-and-constants-1}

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

Observe que `BigDecimalError` no tiene variante `Overflow` porque el
coeficiente `BigInt` es ilimitado; `mul` y `div` solo devuelven `ScaleOutOfRange`
cuando la escala resultante excede `MAX_SCALE_BIG`.

- `BigDecimal` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord` (`Display` escribe `to_text()`, `Debug` escribe `BigDecimal(<value>)` y la igualdad/ordenación comparan numéricamente entre escalas mediante `compare`).
- `BigDecimalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

### Resumen de API {#api-summary-1}

| Categoría | Firmas | Notas |
|---|---|---|
| Constructores | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` preserva tanto el coeficiente como la escala sin pérdida |
| Componentes y predicados | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Toma prestado el `&BigInt` exacto del coeficiente sin estrecharlo |
| Aritmética | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Todas devuelven `Result<BigDecimal, BigDecimalError>`; `div` maneja el signo del cociente exacto incluso cuando los dígitos retenidos son cero |
| Comparación y conversión | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` devuelve `Maybe.Some` si y solo si `coefficient` cabe en `Int` y `scale` está en `0..=18` (devolviendo `Maybe.None` para cero con escala `19`) |

---

## Racionales exactos (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` representa números racionales exactos como fracciones canónicas
reducidas `numerator / denominator` sobre `BigInt`:

- `denominator > 0` siempre (el signo reside en `numerator`).
- `gcd(|numerator|, denominator) == 1` tras cada operación.
- El cero es canónicamente `0 / 1`.

### Tipos y superficie de errores {#types-and-error-surface-1}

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

- `Rational` implementa `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord` (`Display` escribe `to_text()`, `Debug` escribe `Rational(<value>)` y la igualdad/ordenación delegan en `compare`).
- `RationalError` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

### Resumen de API {#api-summary-2}

| Categoría | Firmas | Notas |
|---|---|---|
| Constructores | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` acepta forma con barra (`"3/4"`, `"-22/7"`), forma entera (`"-7"`) o forma decimal (`"-12.340"` → `-617/50`); rechaza `"x/0"` con `DenominatorIsZero` |
| Predicados y unarios | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` falla con `DenominatorIsZero` sobre `0` |
| Aritmética exacta | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Las cuatro operaciones son exactas y se autorreducen mediante MCD euclidiano |
| Comparación, formato y redondeo | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` renderiza `"num"` cuando `denominator == 1`, si no `"num/den"`; `to_bigdecimal` fija una escala finita en el límite |

### Conversiones exactas entre tipos {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` preserva el coeficiente y la escala exactos.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` tiene éxito si y solo si el coeficiente cabe en `Int` y `scale` está en `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` y `Rational.from_bigdecimal(&bd)` construyen la fracción reducida exacta (por ejemplo, `-12.340` pasa a `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` redondea la fracción exacta a la escala decimal solicitada.

---

## Aritmética modular y teoría de números (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` proporciona algoritmos de teoría de números sobre
`BigInt` utilizando reducción euclidiana matemática en `[0, m)` (residuos no
negativos).

### Taxonomía de errores {#error-taxonomy}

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

`ModularError` implementa `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

### Funciones {#functions}

| Función | Firma | Semántica y condiciones de error |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Máximo común divisor euclidiano no negativo; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Mínimo común múltiplo no negativo `\|a * b\| / gcd(a, b)`; devuelve `0` si cualquier operando es `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Algoritmo extendido de Euclides iterativo que devuelve `(g, s, t)` tal que `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Exponenciación binaria $base^{exp} \bmod m$; `m == 1` produce `0`, `exp == 0` produce `1` (para `m > 1`); rechaza `m == 0` (`ZeroModulus`) y `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Único $x \in [0, m)$ con $a \cdot x \equiv 1 \pmod m$ mediante `ext_gcd`; rechaza `m == 0` (`ZeroModulus`) o $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Raíz cuadrada modular de Tonelli-Shanks ($x^2 \equiv a \pmod p$ para primo impar `p`), con ruta rápida cerrada para $p \equiv 3 \pmod 4$. Rechaza $p < 3$ o `p` par (`NotPrime`) y no residuos mediante el criterio de Euler (`NotQuadraticResidue`). El llamador debe asegurar que `p` sea primo |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Prueba determinista de primalidad de Miller-Rabin sobre testigos suministrados por el llamador (los testigos fuera de `[2, n - 2]` se omiten). Usar `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` es determinista para $n < 3\,317\,044\,064\,679\,887\,385\,961\,981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Teorema Chino del Resto constructivo que devuelve el único $x \in [0, \prod m_i)$; rechaza discrepancia de longitud (`LengthMismatch`), listas vacías (`EmptyInput`), módulo cero (`ZeroModulus`) o módulos no coprimos (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Envoltorio cómodo para dos módulos sobre `crt` |

### Ejemplo: CRT, Tonelli-Shanks y Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Identidad extendida de Euclides: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Teorema Chino del Resto: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Raíz cuadrada modular: r^2 ≡ 10 (mod 13) => r = 6 o 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Comprobación determinista de Miller-Rabin
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Implementaciones de protocolos estándar {#standard-protocol-implementations}

Cada tipo de valor numérico y tipo de error en `core.text.numeric` implementa los protocolos estándar de formato, clonación e igualdad (con `Ord` en todos los valores numéricos ordenados y `Copy` en los tipos alojados en pila):

| Tipo | Protocolos implementados | Notas |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` comparan numéricamente entre escalas mediante `compare`; `Display` escribe `to_text()`, `Debug` escribe `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` y `Debug` escriben el nombre de la variante (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Respaldado por `List<Int>` en montículo (no es `Copy`); `Display` escribe `to_text()`, `Debug` escribe `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Respaldado por `BigInt` (no es `Copy`); `PartialEq`/`Eq`/`Ord` comparan numéricamente entre escalas mediante `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Respaldado por `BigInt` (no es `Copy`); `Display` escribe `to_text()`, `Debug` escribe `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdad estructural entre variantes y campos |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdad estructural entre variantes y campos |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdad estructural entre variantes y campos |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdad estructural entre variantes y campos |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Igualdad estructural entre variantes y campos |

---

## Integración con `NUMERIC` de PostgreSQL {#integration-with-postgresql-numeric}

El códec binario de cable de PostgreSQL en `core.database.postgres.wire.codec`
conecta tanto `Decimal` como `BigDecimal` de precisión arbitraria directamente
con el formato de cable `NUMERIC` en base 10000 de PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Ruta rápida de enteros sin asignaciones:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Codificador Decimal de precisión fija (delega a través de BigDecimal en el codificador compartido en base 10000):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Codificador BigDecimal de precisión arbitraria (rango completo de NUMERIC en PostgreSQL):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Codificador textual cómodo (analiza mediante parse_bigdecimal, eliminando el límite de 18 dígitos):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Decodificador binario de cable hacia BigDecimal (rechaza NaN y ±Infinity de PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Límites actuales {#v0-boundaries-and-v1-follow-ups}

| Superficie | Comportamiento actual | Notas |
|---|---|---|
| Precisión y escala de `Decimal` | Coeficiente `Int` de 64 bits (~18 dígitos significativos), escala `0..=18` | Use `BigDecimal` cuando los valores superen el rango de 64 bits o la escala `18` |
| Precisión y escala de `BigDecimal` | Coeficiente `BigInt` ilimitado, escala `0..=1024` (`MAX_SCALE_BIG`) | Acota la escala para evitar crecimiento descontrolado de memoria en cadenas de multiplicaciones |
| Operaciones mixtas `Decimal` / `BigDecimal` | Requieren conversión explícita | Convierta mediante `BigDecimal.from_decimal(&d)` o `bd.try_to_decimal()` |
| División y redondeo | Soportados mediante `div(&other, precision, mode)`, `div_round` (`HalfEven`) y `div_trunc` | Disponibles tanto en `Decimal` como en `BigDecimal`; `Rational.div` es exacta |
| Análisis de notación científica | No soportado en `parse_decimal` / `parse_bigdecimal` | Suministre forma decimal estándar (p. ej., `"1500"` en lugar de `"1.5e3"`) |
| Raíz cuadrada y trascendentes | No soportadas en `Decimal` / `BigDecimal` | La raíz cuadrada modular (`mod_sqrt`) está soportada en `BigInt` sobre primos impares |
| Multiplicación de `BigInt` e interoperabilidad de bytes | Multiplicación clásica `O(N·M)`; conversión `O(N^2)` base $10^9$ ↔ base 256 | Use `core.math.big_uint.BigUint` para extremidades criptográficas grandes sin signo en base $2^{32}$ |
| `mod_sqrt` e `is_probable_prime` | `mod_sqrt` asume `p` primo impar (limita la búsqueda de no residuo a `10_000` y las iteraciones del bucle a `1_024`); `is_probable_prime` toma testigos explícitos | Valide `p` con `is_probable_prime` cuando la primalidad no esté ya garantizada |

## Estado de conformidad {#conformance-status}

| Submódulo | Estado | Suite de conformidad |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Véase también {#see-also}

- **[Stdlib → money](/es/docs/stdlib/money)** — `Money` consciente de divisa construido sobre `BigDecimal`.
- **[Stdlib → PostgreSQL](/es/docs/stdlib/database-postgres)** — códec de cable binario `NUMERIC` que usa `Decimal` y `BigDecimal`.
- **[Stdlib → text](/es/docs/stdlib/text)** — `Text`, utilidades de formato y análisis.
- **[Stdlib → math](/es/docs/stdlib/math)** — matemáticas en punto flotante y `core.math.big_uint.BigUint`.
