---
sidebar_position: 18
title: "Money — valor monetario consciente de divisa"
description: "Descriptores de divisa ISO 4217 Currency y valores Money respaldados por BigDecimal con aritmética verificada por divisa, redondeo explícito y reparto con preservación del resto."
status: partial
status_detail: "core-tests/money/currency y core-tests/money/money cuentan con cobertura en el intérprete sobre los descriptores de divisa ISO 4217 Currency, el ADT MoneyError y los constructores de Money respaldados por BigDecimal, la aritmética verificada por divisa, el redondeo explícito, el reparto con preservación del resto, las comparaciones y el formato ISO; la paridad con AOT nativo requiere validación por separado."
slug: "/es/docs/stdlib/money"
locale: "es"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Valores monetarios conscientes de divisa {#core-money-currency-aware-monetary-values}

`core.money` proporciona aritmética financiera exacta etiquetada por divisa en el
**Anillo 5 (`domain`)**. Cada valor `Money` empareja un importe `BigDecimal` de
precisión arbitraria con un descriptor `Currency` ISO 4217, garantizando que la
escala decimal coincida siempre con la precisión en unidades menores de la divisa
(por ejemplo, `2` decimales para `USD`, `0` para `JPY` y `3` para `BHD`).

Importe los tipos y constructores de divisas predefinidas directamente desde la
raíz del módulo (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) o
desde los submódulos definitorios `core.money.currency` y `core.money.money`.

## Cómo elegir una API monetaria o numérica {#choosing-a-monetary-or-numeric-api}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Importes contables exactos, precios, facturas y saldos con control estricto de divisa y escala en unidades menores | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (reexportado en `core.money`) |
| Metadatos de divisas ISO 4217 y 25 factorías predefinidas de cero, dos y tres decimales | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, etc. | `core.money.currency` (reexportado en `core.money`) |
| Escalado por impuestos o tasas con redondeo explícito y reparto de importes con preservación del resto | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Tasas adimensionales, porcentajes, puntos básicos y fórmulas intermedias de precisión arbitraria | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Cálculo científico o geométrico no financiero en coma flotante | `Float` / `Float32` | `core.base` / `core.math` |

## Inicio rápido {#quick-start}

Este ejemplo calcula el subtotal de una factura, aplica un impuesto sobre las
ventas del 8,25 % con redondeo bancario (`RoundingMode.HalfEven`) y reparte el
total final entre tres pagadores sin perder ni inventar un centavo:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 centavos = 3 * 3608 + 1 centavo de resto
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Disposición de módulos {#module-layout}

| Módulo | Exportaciones |
| --- | --- |
| `core.money` | Reexportaciones en la raíz de `Currency`, las 25 factorías predefinidas ISO 4217, `Money` y `MoneyError`. |
| `core.money.currency` | Tipo descriptor `Currency`, métodos inherentes, implementaciones de protocolos y las 25 factorías de divisas predefinidas. |
| `core.money.money` | Tipo de valor `Money`, constructores, predicados, aritmética, reparto equitativo, comparaciones, formato y `MoneyError`. |

## `Currency` {#currency}

`Currency` almacena un código de divisa y su precisión decimal en unidades menores
en campos privados. Clonar resulta económico porque `Text` utiliza conteo de
referencias. `Currency` implementa `Clone`, `Display` (renderiza únicamente el
código ISO, como `"USD"`), `Debug`, `PartialEq` y `Eq`.

| Método | Firma | Descripción |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Construye un descriptor de divisa personalizado. El llamador es responsable de la validez del código ISO y la precisión en unidades menores. |
| `code` | `fn code(&self) -> &Text` | Toma prestado el código de divisa ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Devuelve la precisión decimal (número de dígitos fraccionarios en una unidad menor). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Compara dos divisas únicamente por el código ISO (coincide con `PartialEq` / `==`). |

### Factorías ISO 4217 predefinidas {#predefined-iso-4217-factories}

Las 25 funciones factoría sin argumentos devuelven un valor `Currency` y se
reexportan en `core.money`:

| Unidades menores | Constructores |
| --- | --- |
| `0` (sin subunidad fraccionaria) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (centavos / estándar) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / milésimas) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` almacena de forma privada su importe `BigDecimal` y su `Currency`, y
preserva el invariante `money.amount().scale() == money.currency().minor_units()`
en todos los constructores y operaciones. Usar `BigDecimal` en lugar de `Decimal`
de ancho fijo de 64 bits evita desbordamientos silenciosos en libros contables
grandes o productos intermedios de alta precisión.

### Constructores y descriptores de acceso {#constructors-and-accessors}

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Envuelve un `BigDecimal` existente. Rechaza cualquier discrepancia de escala con `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Construye un importe exacto a partir de un conteo entero con signo de unidades menores. Rechaza escalas fuera del rango `0..=1024` de `BigDecimal` mediante `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Construye un importe cero con la escala `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Toma prestado el importe `BigDecimal` subyacente exacto. |
| `currency` | `fn currency(&self) -> &Currency` | Toma prestado el descriptor `Currency` asociado. |

### Predicados, operaciones de signo y representación en texto {#predicates-sign-operations-and-rendering}

Estas operaciones nunca fallan y preservan la divisa y la escala:

| Método | Firma | Descripción |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` si y solo si el importe es igual a cero. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` si y solo si el importe es estrictamente menor que cero. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` si y solo si el importe es estrictamente mayor que cero. |
| `abs` | `fn abs(&self) -> Money` | Devuelve la magnitud no negativa en la misma divisa. |
| `neg` | `fn neg(&self) -> Money` | Devuelve el importe con el signo invertido en la misma divisa. |
| `to_text` | `fn to_text(&self) -> Text` | Formatea como `"<amount> <ISO_CODE>"` (por ejemplo, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), conservando los ceros fraccionarios finales. |

### Aritmética y reparto equitativo {#arithmetic-and-fair-splitting}

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Suma exacta `self + other`. Falla con `CurrencyMismatch` o `ScaleMismatch` si las divisas no coinciden. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Diferencia exacta `self - other`. Mismo contrato de coincidencia de divisa que `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Multiplica por un escalar adimensional `BigDecimal` y redondea de vuelta a `currency.minor_units()` usando `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Divide por un escalar adimensional `BigDecimal`, redondeando a `currency.minor_units()`. Un divisor cero produce `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Particiona en `n` cuotas cuya suma exacta es igual a `self`. Un `n` no positivo produce `MoneyError.InvalidSplit`. |

### Comparaciones {#comparisons}

Todas las operaciones de comparación validan la concordancia de divisa y
devuelven `Result` para que las comparaciones entre divisas distintas nunca se
ordenen silenciosamente:

| Método | Firma | Descripción |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Comparación de tres vías (`Less`, `Equal`, `Greater`) dentro de una misma divisa. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Comprobación de igualdad (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Estrictamente menor que. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Estrictamente mayor que. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Menor o igual que. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Mayor o igual que. |

## Reparto equitativo de restos {#fair-remainder-splitting}

`split(n)` convierte el importe a su conteo entero con signo de unidades menores
$M$, calcula el cociente $q = M / n$ y el resto $r = M \bmod n$ mediante división
truncada y distribuye las $|r|$ unidades menores sobrantes a razón de una por
cuota entre los primeros $|r|$ elementos:

- Para importes positivos, las primeras $r$ cuotas reciben $q + 1$ unidades menores y las $n - r$ restantes reciben $q$.
- Para importes negativos, las primeras $|r|$ cuotas reciben $q - 1$ unidades menores (una unidad más alejada de cero) y las $n - |r|$ restantes reciben $q$.

La suma de las cuotas devueltas es siempre idéntica al valor `Money` original,
sin deriva por redondeo.

## Taxonomía de errores {#error-taxonomy}

`MoneyError` implementa `Display`, `Debug`, `PartialEq` y `Eq`:

| Variante | Campos públicos | Cuándo se devuelve |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` o cualquier comparación recibe operandos con distintos códigos de divisa ISO. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` recibe un `BigDecimal` cuya escala difiere de `currency.minor_units()`, o dos operandos comparten un código ISO pero llevan distintos `minor_units` personalizados. |
| `DivByZero` | *(ninguno)* | `div_scalar` recibe un `divisor` igual a cero. |
| `InvalidSplit` | `reason: Text` | `split(n)` recibe `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Falla una operación subyacente sobre `BigDecimal` (como `BigDecimalError.ScaleOutOfRange` para una divisa personalizada fuera de `0..=1024`). |

:::note{title="Igualdad en MoneyError.Underlying"}
Aunque `BigDecimalError` implementa `PartialEq` y `Eq`, la implementación de
`PartialEq` de `MoneyError` compara actualmente dos variantes
`MoneyError.Underlying` cualesquiera como iguales sin inspeccionar su carga
útil `source` envuelta. Haz coincidencia de patrones directamente sobre
`MoneyError.Underlying { source }` (y compara los valores `source` con `==`)
cuando necesites distinguir causas de `BigDecimalError`.
:::

## Seguridad, precisión y semántica de memoria {#safety-precision-and-memory-semantics}

- **Precisión ilimitada:** `Money` almacena un `BigDecimal` respaldado por `BigInt` en lugar de un entero de ancho fijo de 64 bits. Las grandes sumas de tesorería y los productos escalares de alta precisión nunca se desbordan silenciosamente ni pierden dígitos significativos. Al llevar importes pequeños a aritmética de ancho fijo en rutas críticas, inspeccione `money.amount().try_to_decimal()`.
- **Invariante de escala:** Todo constructor y operación de `Money` garantiza `money.amount().scale() == money.currency().minor_units()`. Tanto `mul_scalar` como `div_scalar` exigen un `RoundingMode` explícito (`HalfEven`, `HalfUp`, `HalfDown` o `Truncate`) para que la política de redondeo sea siempre visible en el punto de llamada.
- **Inspección sin copias:** `amount()`, `currency()` y `Currency.code()` devuelven préstamos verificados por CBGR (`&BigDecimal`, `&Currency`, `&Text`) sin clonar los búferes subyacentes. Clonar un `Currency` solo incrementa el conteo de referencias de su `Text` de código.

### Conversión explícita de divisas y manejo de errores {#explicit-currency-conversion-and-error-handling}

Dado que `add`, `sub` y las comparaciones rechazan divisas distintas, la
conversión entre divisas se realiza explícitamente con un tipo de cambio
suministrado por el llamador:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Errores frecuentes y limitaciones actuales {#pitfalls-and-current-limitations}

:::warning{title="Comprobaciones entre divisas y escalas personalizadas"}
`Currency.eq` (y `==`) compara únicamente los códigos ISO, mientras que las
operaciones de `Money` verifican **tanto** el código ISO como `minor_units()`. Dos
descriptores personalizados como `Currency.new("USD", 2)` y
`Currency.new("USD", 4)` se comparan como iguales en tanto que valores
`Currency`, pero sumar valores `Money` construidos a partir de ellos devuelve
`MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implementaciones de protocolos en `Money`:** `Money` no implementa actualmente `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` ni `Debug`. Utilice `a.eq(&b)?`, `a.compare(&b)?` y `a.to_text()` en lugar de `==`, `<` o interpolación de formato directa.
- **Sin conversión FX integrada:** La aritmética entre divisas distintas siempre se rechaza. Para convertir divisas, multiplique por un tipo de cambio `BigDecimal` explícito y construya un nuevo valor `Money` en la divisa destino con su escala de unidades menores.
- **Sin búsqueda ISO 4217 en tiempo de ejecución ni formato regional:** Solo existen los 25 constructores predefinidos y `Currency.new`; `to_text()` siempre emite `"<amount> <ISO_CODE>"` sin símbolos monetarios ni agrupación regional.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Solo reexportaciones en la raíz. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — las factorías predefinidas ISO 4217, `Currency.new`, `Currency.eq` y las leyes de propiedades pasan bajo el intérprete. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — cubre el ADT `MoneyError`; la cobertura aritmética de `Money` depende de la estabilización de `BigDecimal`. |

## Véase también {#see-also}

- [Aritmética decimal y conversiones exactas](/es/docs/stdlib/decimal) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` y `RoundingMode`.
- [Procesamiento de texto](/es/docs/stdlib/text) — primitivas de formato y análisis de `Text`.
