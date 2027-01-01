---
sidebar_position: 18
title: "Money — valore monetario consapevole della valuta"
description: "Descrittori Currency ISO 4217 e valori Money basati su BigDecimal con aritmetica controllata per valuta, arrotondamento esplicito e suddivisione con conservazione del resto."
status: partial
status_detail: "core-tests/money/currency e core-tests/money/money offrono copertura nell'interprete sui descrittori Currency ISO 4217, sull'ADT MoneyError e sui costruttori Money basati su BigDecimal, sull'aritmetica controllata per valuta, sull'arrotondamento esplicito, sulla suddivisione con conservazione del resto, sui confronti e sulla formattazione ISO; la parità AOT nativa richiede una validazione separata."
slug: "/it/docs/stdlib/money"
locale: "it"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Valori monetari consapevoli della valuta {#core-money-currency-aware-monetary-values}

`core.money` fornisce aritmetica finanziaria esatta ed etichettata per valuta
nell'**Anello 5 (domain)**. Ogni valore `Money` abbina un importo `BigDecimal`
a precisione arbitraria a un descrittore `Currency` ISO 4217, garantendo che la
scala decimale coincida sempre con la precisione dell'unità minore della valuta
(ad esempio, `2` cifre decimali per `USD`, `0` per `JPY` e `3` per `BHD`).

Importa i tipi e i costruttori predefiniti delle valute direttamente dalla
radice del modulo (`mount core.money.{Money, MoneyError, Currency, usd, eur};`)
oppure dai sottomoduli definitori `core.money.currency` e `core.money.money`.

## Scegliere un'API monetaria o numerica {#choosing-a-monetary-or-numeric-api}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Importi contabili esatti, prezzi, fatture e saldi con valuta e scala dell'unità minore imposte | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (riesportato in `core.money`) |
| Metadati delle valute ISO 4217 e 25 factory predefinite a zero/due/tre cifre decimali | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, ecc. | `core.money.currency` (riesportato in `core.money`) |
| Scalatura di imposte/tassi con arrotondamento esplicito e suddivisione dei conti con conservazione del resto | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Tassi adimensionali, percentuali, punti base e formule intermedie a precisione arbitraria | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Calcolo in virgola mobile scientifico o geometrico non finanziario | `Float` / `Float32` | `core.base` / `core.math` |

## Avvio rapido {#quick-start}

Questo esempio calcola il subtotale di una fattura, applica un'imposta sulle
vendite dell'8,25% con arrotondamento bancario (`RoundingMode.HalfEven`) e
suddivide il totale finale tra tre paganti senza perdere né creare un centesimo:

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

    // 108.25 USD = 10825 centesimi = 3 * 3608 + 1 centesimo di resto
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

## Struttura del modulo {#module-layout}

| Modulo | Esportazioni |
| --- | --- |
| `core.money` | Riesportazioni alla radice di `Currency`, tutte le 25 factory predefinite di valute ISO 4217, `Money` e `MoneyError`. |
| `core.money.currency` | Tipo descrittore `Currency`, metodi inerenti, implementazioni di protocolli e le 25 factory predefinite delle valute. |
| `core.money.money` | Tipo valore `Money`, costruttori, predicati, aritmetica, suddivisione equa, confronti, rendering e `MoneyError`. |

## `Currency` {#currency}

`Currency` memorizza un codice di valuta e la relativa precisione decimale
dell'unità minore in campi privati. La clonazione è economica perché `Text` usa
il conteggio dei riferimenti. `Currency` implementa `Clone`, `Display` (rende
solo il codice ISO come `"USD"`), `Debug`, `PartialEq` ed `Eq`.

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Costruisce un descrittore di valuta personalizzato. Il chiamante è responsabile della validità del codice ISO e della precisione dell'unità minore. |
| `code` | `fn code(&self) -> &Text` | Prende in prestito il codice di valuta ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Restituisce la precisione decimale (numero di cifre frazionarie in un'unità minore). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Confronta due valute solo per codice ISO (corrisponde a `PartialEq` / `==`). |

### Factory ISO 4217 predefinite {#predefined-iso-4217-factories}

Tutte le 25 funzioni factory a zero argomenti restituiscono un valore `Currency`
e sono riesportate in `core.money`:

| Unità minori | Costruttori |
| --- | --- |
| `0` (nessuna sottounità frazionaria) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (centesimi / standard) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millime) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` memorizza privatamente il proprio importo `BigDecimal` e la `Currency` e
preserva l'invariante `money.amount().scale() == money.currency().minor_units()`
in ogni costruttore e operazione. L'uso di `BigDecimal` anziché `Decimal` a
larghezza fissa da 64 bit evita overflow silenziosi su grandi registri contabili o
prodotti intermedi ad alta precisione.

### Costruttori e accessor {#constructors-and-accessors}

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Avvolge un `BigDecimal` esistente. Rifiuta qualsiasi mancata corrispondenza di scala con `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Costruisce un importo esatto da un conteggio intero con segno di unità minori. Rifiuta scale esterne all'intervallo `0..=1024` di `BigDecimal` tramite `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Costruisce un importo zero alla scala `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Prende in prestito l'esatto importo `BigDecimal` sottostante. |
| `currency` | `fn currency(&self) -> &Currency` | Prende in prestito il descrittore `Currency` associato. |

### Predicati, operazioni sul segno e rendering {#predicates-sign-operations-and-rendering}

Queste operazioni non falliscono mai e preservano valuta e scala:

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` sse l'importo è uguale a zero. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` sse l'importo è strettamente minore di zero. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` sse l'importo è strettamente maggiore di zero. |
| `abs` | `fn abs(&self) -> Money` | Restituisce la grandezza non negativa nella stessa valuta. |
| `neg` | `fn neg(&self) -> Money` | Restituisce l'importo negato nella stessa valuta. |
| `to_text` | `fn to_text(&self) -> Text` | Formatta come `"<amount> <ISO_CODE>"` (ad esempio, `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), mantenendo gli zeri frazionari finali. |

### Aritmetica e suddivisione equa {#arithmetic-and-fair-splitting}

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Somma esatta `self + other`. Fallisce con `CurrencyMismatch` o `ScaleMismatch` se le valute non concordano. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Differenza esatta `self - other`. Stesso contratto di concordanza delle valute di `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Moltiplica per uno scalare `BigDecimal` adimensionale e arrotonda a `currency.minor_units()` usando `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Divide per uno scalare `BigDecimal` adimensionale, arrotondando a `currency.minor_units()`. Un divisore zero produce `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Partiziona in `n` quote la cui somma esatta è uguale a `self`. Un `n` non positivo produce `MoneyError.InvalidSplit`. |

### Confronti {#comparisons}

Tutte le operazioni di confronto convalidano l'accordo delle valute e
restituiscono `Result` affinché i confronti tra valute diverse non vengano mai
ordinati silenziosamente:

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | Confronto a tre vie (`Less`, `Equal`, `Greater`) all'interno di una singola valuta. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Controllo di uguaglianza (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strettamente minore di. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Strettamente maggiore di. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Minore o uguale a. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Maggiore o uguale a. |

## Suddivisione equa del resto {#fair-remainder-splitting}

`split(n)` converte l'importo nel suo conteggio intero con segno di unità minori
$M$, calcola il quoziente $q = M / n$ e il resto $r = M \bmod n$ mediante
divisione troncata e distribuisce le $|r|$ unità minori residue una per quota tra
i primi $|r|$ elementi:

- Per importi positivi, le prime $r$ quote ricevono $q + 1$ unità minori e le
  rimanenti $n - r$ quote ricevono $q$.
- Per importi negativi, le prime $|r|$ quote ricevono $q - 1$ unità minori
  (un'unità più lontano da zero) e le rimanenti $n - |r|$ quote ricevono $q$.

La somma delle quote restituite è sempre identica al valore `Money` originale,
senza alcuna deriva da arrotondamento.

## Tassonomia degli errori {#error-taxonomy}

`MoneyError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

| Variante | Campi pubblici | Quando viene restituita |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` o qualsiasi confronto riceve operandi con codici di valuta ISO diversi. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` riceve un `BigDecimal` la cui scala differisce da `currency.minor_units()`, oppure due operandi condividono un codice ISO ma hanno `minor_units` personalizzati diversi. |
| `DivByZero` | *(nessuno)* | `div_scalar` riceve un `divisor` zero. |
| `InvalidSplit` | `reason: Text` | `split(n)` riceve `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Un'operazione `BigDecimal` sottostante fallisce (come `BigDecimalError.ScaleOutOfRange` per una valuta personalizzata fuori da `0..=1024`). |

:::note{title="Uguaglianza su MoneyError.Underlying"}
Sebbene `BigDecimalError` implementi `PartialEq` ed `Eq`, l'implementazione di
`PartialEq` per `MoneyError` confronta attualmente due varianti qualsiasi
`MoneyError.Underlying` come uguali senza ispezionare il rispettivo payload
`source` incapsulato. Esegui il match direttamente su
`MoneyError.Underlying { source }` (e confronta i valori `source` con `==`)
quando devi distinguere le cause `BigDecimalError`.
:::

## Sicurezza, precisione e semantica della memoria {#safety-precision-and-memory-semantics}

- **Precisione illimitata:** `Money` memorizza un `BigDecimal` basato su
  `BigInt` anziché un intero a larghezza fissa da 64 bit. Grandi somme di
  tesoreria e prodotti scalari ad alta precisione non vanno mai in wraparound
  silenzioso né perdono cifre significative. Quando si trasferiscono piccoli
  importi in aritmetica a larghezza fissa su percorsi caldi, ispeziona
  `money.amount().try_to_decimal()`.
- **Invariante di scala:** ogni costruttore e operazione `Money` garantisce
  `money.amount().scale() == money.currency().minor_units()`. Sia `mul_scalar`
  sia `div_scalar` richiedono un `RoundingMode` esplicito (`HalfEven`, `HalfUp`,
  `HalfDown` o `Truncate`) affinché la politica di arrotondamento sia sempre
  visibile nel punto di chiamata.
- **Ispezione a zero copie:** `amount()`, `currency()` e `Currency.code()`
  restituiscono prestiti controllati da CBGR (`&BigDecimal`, `&Currency`,
  `&Text`) senza clonare i buffer sottostanti. Clonare una `Currency`
  incrementa soltanto il contatore dei riferimenti del suo codice `Text`.

### Conversione esplicita tra valute e gestione degli errori {#explicit-currency-conversion-and-error-handling}

Poiché `add`, `sub` e i confronti rifiutano valute discordanti, la conversione
tra valute diverse viene eseguita esplicitamente con un tasso di cambio fornito
dal chiamante:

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

## Insidie e limitazioni attuali {#pitfalls-and-current-limitations}

:::warning{title="Controlli cross-valuta e su scale personalizzate"}
`Currency.eq` (e `==`) confronta solo i codici ISO, mentre le operazioni su
`Money` verificano **sia** il codice ISO sia `minor_units()`. Due descrittori
personalizzati come `Currency.new("USD", 2)` e `Currency.new("USD", 4)`
risultano uguali come valori `Currency`, ma sommare valori `Money` costruiti da
essi restituisce `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Implementazioni di protocolli su `Money`:** `Money` non implementa
  attualmente `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` o `Debug`. Usa
  `a.eq(&b)?`, `a.compare(&b)?` e `a.to_text()` anziché `==`, `<` o
  l'interpolazione diretta di formato.
- **Nessuna conversione FX integrata:** l'aritmetica cross-valuta viene sempre
  rifiutata. Per convertire valute, moltiplica per un tasso di cambio
  `BigDecimal` esplicito e costruisci un nuovo valore `Money` nella valuta
  target alla relativa scala dell'unità minore.
- **Nessuna ricerca ISO 4217 a runtime né formattazione locale:** esistono solo
  i 25 costruttori predefiniti e `Currency.new`; `to_text()` emette sempre
  `"<amount> <ISO_CODE>"` senza simboli di valuta né raggruppamenti locali.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **non documentato** | Solo riesportazioni dalla radice. |
| `currency.vr` | **parziale** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — le factory ISO 4217 predefinite, `Currency.new`, `Currency.eq` e le leggi di proprietà passano sotto l'interprete. |
| `money.vr` | **parziale** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — copre l'ADT `MoneyError`; la copertura dell'aritmetica `Money` dipende dalla stabilizzazione di `BigDecimal`. |

## Vedi anche {#see-also}

- [Aritmetica decimale e conversioni esatte](./decimal.md) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` e `RoundingMode`.
- [Elaborazione del testo](./text.md) — primitive di formattazione e parsing di `Text`.
