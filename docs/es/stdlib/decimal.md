---
sidebar_position: 17
title: "core.text.numeric.decimal — aritmética decimal de precisión fija"
description: "Tipo fundamental Decimal de precisión fija para cargas de trabajo monetarias, financieras y numéricas sin pérdida. Análisis, renderizado, suma, resta, multiplicación, división y comparación con semántica de redondeo bancario."
status: undocumented
slug: "/es/docs/stdlib/decimal"
locale: "es"
canonicalId: "stdlib/decimal"
canonicalSha256: "ee5e03876dc8249d"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` es un tipo fundamental de la biblioteca estándar para casos de uso en los que
el punto flotante binario (`Float = f64`) resulta inadecuado: importes monetarios,
cálculos financieros, lecturas de instrumentos científicos y enlace de parámetros
`NUMERIC` de PostgreSQL. Los valores se representan exactamente como

```text
value = coefficient × 10^(-scale)
```

La implementación pertenece **íntegramente a la biblioteca estándar**: sin nuevos nodos del AST ni
nuevos intrínsecos del compilador. Cada operación verifica el desbordamiento y devuelve
una variante precisa de `DecimalError` cuando la representación no puede albergar el resultado.

## Cuándo usar Decimal {#when-to-use-decimal}

| Carga de trabajo                       | Usar           | Motivo |
|----------------------------------------|----------------|--------|
| Dinero (USD, EUR, JPY, …)              | `Decimal`      | El redondeo en punto flotante produce pérdidas monetarias reales a escala. |
| Enlace de parámetros `NUMERIC` de PG   | `Decimal`      | La codificación binaria ahora enlaza a través de `encode_numeric_from_decimal`. |
| Lecturas científicas con escala conocida | `Decimal`    | Preservación exacta de la resolución del instrumento. |
| Estadística, bucles rápidos, ML        | `Float`        | `Decimal` es más lento por operación; úselo solo cuando la exactitud lo requiera. |
| Marcas de tiempo subnanosegundo        | `Int` ns       | El tiempo no debe redondearse. |

## Superficie de tipos {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 con signo; el signo del valor sigue al signo del coeficiente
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
      HalfEven    // redondeo bancario (predeterminado en IEEE 754; elimina el sesgo +0.5)
    | HalfUp      // mitades alejándose de cero
    | HalfDown    // mitades hacia cero
    | Truncate;   // truncamiento incondicional hacia cero
```

`MAX_SCALE = 18` — la mayor escala que cabe dentro de un coeficiente `i64`
con al menos un dígito significativo. La construcción por encima de este límite
devuelve `ScaleOutOfRange { scale }`.

## Constructores {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` y `one` son canónicos: `(coefficient: 0, scale: 0)` y
`(coefficient: 1, scale: 0)`. `from_int` no puede fallar.
`from_parts` rechaza `scale ∉ [0, 18]`.

## Componentes exactos y conversiones {#exact-components-and-conversions}

`coefficient()` devuelve el entero con signo y `scale()` devuelve el número de posiciones decimales, incluidos los ceros finales. Por ejemplo, los componentes de `-12.340` son `-12340` y `3`. Ambos métodos toman prestado el decimal. Un `Decimal` fijo devuelve un coeficiente `Int`, y un `BigDecimal` devuelve una referencia compartida `&BigInt`.

`BigDecimal.from_decimal(&value)` conserva ambos componentes. En sentido inverso, `try_to_decimal()` devuelve `Maybe.Some` cuando el coeficiente cabe en `Int` y la escala está en `0..=18`. Devuelve `Maybe.None` para un coeficiente o escala mayor, incluido el cero con escala 19. `Rational.from_decimal` y `Rational.from_bigdecimal` construyen la fracción reducida exacta. Por ejemplo, `-12.340` produce `-617/50`.

## Predicados {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Aritmética {#arithmetic}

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

`add` / `sub` alinean las escalas mediante la tabla `POW10` de 19 entradas y luego
suman o restan los coeficientes con `checked_add` / `checked_sub`. `mul` utiliza un
valor intermedio `i128` para el producto de los coeficientes antes de reducirlo de nuevo.

`div` ejecuta la división larga clásica sobre los coeficientes `i64`,
iterando `precision + 1` pasos de división larga (el +1 corresponde al dígito de
redondeo), rastrea un bit adhesivo (*sticky bit*) a través del resto posterior al
bucle y aplica la política de redondeo sobre la tupla `(round_digit, sticky)`.
La división tiene **en cuenta el signo**: `(-7) / 2` con `HalfEven` produce `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semántica de los modos de redondeo {#rounding-mode-semantics}

Para el empate canónico `5/2 = 2.5`:

| Modo        | Resultado | Notas |
|-------------|-----------|-------|
| `HalfEven`  | `2`       | último dígito representable par (2 par, 3 impar → 2) |
| `HalfUp`    | `3`       | redondea las mitades alejándose de cero |
| `HalfDown`  | `2`       | redondea las mitades hacia cero |
| `Truncate`  | `2`       | descarta el dígito de redondeo |

`HalfEven` es el modo predeterminado para `div_round` porque elimina el
sesgo sistemático de +0.5 que introduce el `HalfUp` simple a lo largo de
muchas operaciones.

## Comparación {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` sigue una ruta rápida por signo: signos distintos deciden el orden
sin tocar los coeficientes. Los valores del mismo signo alinean sus escalas
y comparan los coeficientes directamente. En el caso degenerado en que la
propia alineación de escalas produciría desbordamiento, `compare` recurre
a comparar el texto renderizado: más lento, pero siempre correcto.

## Análisis y renderizado {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` acepta la gramática decimal canónica:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

No hay notación científica en V0 — el análisis exponencial está previsto como
continuación en V1. Los ceros finales en la parte fraccionaria se **conservan**:
`parse_decimal("1.50")` produce `(coefficient: 150, scale: 2)` y `to_text` emite `"1.50"`.

`to_text` es exacto byte a byte respecto al formato textual canónico.
Propiedad de ida y vuelta (*round-trip*):
`parse_decimal(d.to_text()) = Ok(d)` para todo `Decimal d` bien formado.

## Integración con `NUMERIC` de PostgreSQL {#integration-with-postgresql-numeric}

El códec de cable de PG en `core.db.postgres.codec` expone dos
codificadores que enlazan a través de `Decimal`:

```verum
// Ruta rápida para enteros (sin asignación de Decimal, V0).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Codificador respaldado por Decimal (V1; valores no enteros).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Envoltorio de conveniencia: Text → Decimal → codificar.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Antes de V1, el enlace de parámetros `NUMERIC` no enteros recurría al modo
`FmtText`. A partir de V1, todo enlace `NUMERIC` toma la ruta binaria con
fidelidad total en el lado de PG.

## Límites de V0 y planes para V1 {#v0-boundaries-and-v1-follow-ups}

| Superficie                   | V0                                  | Plan V1 |
|------------------------------|-------------------------------------|---------|
| Precisión del coeficiente    | `Int` (i64, ~18 dígitos sig.)       | Coeficiente `BigInt` |
| Rango de escala              | `[0, 18]`                           | Seguimiento conjunto con `BigInt` |
| Análisis de notación científica | **fuera de alcance**             | `1.5e3` → `Decimal` |
| Raíz cuadrada, trascendentes | **fuera de alcance**                | Requiere intermedios de precisión extendida |
| División                     | **incluida** (`HalfEven` por defecto) | — |
| Redondeo bancario            | **incluido** (`RoundingMode.HalfEven`) | — |

## Pruebas {#testing}

El conjunto exhaustivo de pruebas funcionales se encuentra en
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Ejercita:

- Cada constructor y cada ruta de error.
- Alineación de escalas y detección de desbordamiento en suma, resta y multiplicación.
- Los cuatro modos de redondeo sobre el empate canónico `5/2`.
- Propagación de signo, incluida la saturación de `i64::MIN`.
- Fidelidad de ida y vuelta en análisis y renderizado, incluida la preservación de ceros finales.

## Referencias cruzadas {#cross-references}

- [Códec de cable de PostgreSQL](./database-postgres.md): el consumidor
  principal de V1.
- [`stdlib/text`](./text.md): utilidades de análisis de texto.
- [`stdlib/math`](./math.md): para los equivalentes en punto flotante.
