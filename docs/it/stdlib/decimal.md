---
sidebar_position: 17
title: "core.text.numeric.decimal — aritmetica decimale a precisione fissa"
description: "Tipo Decimal fondamentale a precisione fissa per carichi di lavoro monetari, finanziari e numerici senza perdita di precisione. Parsing / rendering / add / sub / mul / div / confronto con semantica di arrotondamento bancario."
status: partial
slug: "/it/docs/stdlib/decimal"
locale: "it"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` è un tipo fondamentale della stdlib per i casi d'uso in cui
il float binario (`Float = f64`) è inadatto: importi monetari,
calcoli finanziari, letture di strumenti scientifici e
binding di parametri `NUMERIC` di PostgreSQL. I valori sono rappresentati
esattamente come

```text
value = coefficient × 10^(-scale)
```

L'implementazione è **puro stdlib** — nessun nuovo nodo AST, nessun
nuovo intrinseco del compilatore. Ogni operazione è verificata rispetto
all'overflow e restituisce una variante precisa di `DecimalError` quando la
rappresentazione non può contenere il risultato.

## Quando usare Decimal {#when-to-use-decimal}

| Carico di lavoro                       | Usa            | Motivo |
|----------------------------------------|----------------|--------|
| Denaro (USD, EUR, JPY, …)              | `Decimal`      | L'arrotondamento float produce perdite di denaro reali su larga scala. |
| Binding di parametri PG `NUMERIC`      | `Decimal`      | La codifica binaria ora passa attraverso `encode_numeric_from_decimal`. |
| Letture scientifiche con scala nota    | `Decimal`      | Conservazione esatta della risoluzione dello strumento. |
| Statistica, cicli veloci, ML           | `Float`        | Decimal è più lento per singola operazione; usalo solo quando la correttezza lo richiede. |
| Timestamp sub-nanosecondo              | `Int` ns       | Il tempo non dovrebbe arrotondare. |

## Superficie dei tipi {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 con segno; il segno del valore segue il segno del coefficiente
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
      HalfEven    // arrotondamento bancario (predefinito IEEE 754; elimina il bias +0.5)
    | HalfUp      // metà lontano da zero
    | HalfDown    // metà verso zero
    | Truncate;   // troncamento incondizionato verso zero
```

`MAX_SCALE = 18` — la scala più grande che rientra in un coefficiente `i64`
con almeno una cifra significativa. La costruzione
oltre questo limite genera `ScaleOutOfRange { scale }`.

## Costruttori {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` e `one` sono canonici: `(coefficient: 0, scale: 0)` e
`(coefficient: 1, scale: 0)`. `from_int` non può fallire.
`from_parts` rifiuta `scale ∉ [0, 18]`.

## Componenti esatti e conversioni {#exact-components-and-conversions}

`coefficient()` restituisce l'intero con segno e `scale()` restituisce il numero di cifre decimali, inclusi gli zeri finali. Ad esempio, i componenti di `-12.340` sono `-12340` e `3`. Entrambi i metodi prendono in prestito il decimale. Un `Decimal` fisso restituisce un coefficiente `Int`, mentre un `BigDecimal` restituisce un `&BigInt` condiviso.

`BigDecimal.from_decimal(&value)` preserva entrambi i componenti. Nella direzione opposta, `try_to_decimal()` restituisce `Maybe.Some` quando il coefficiente rientra in `Int` e la scala è in `0..=18`. Restituisce `Maybe.None` per un coefficiente o una scala maggiore, incluso lo zero alla scala 19. `Rational.from_decimal` e `Rational.from_bigdecimal` costruiscono esattamente la frazione ridotta. Ad esempio, `-12.340` produce `-617/50`.

## Predicati {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Aritmetica {#arithmetic}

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

`add` / `sub` allineano le scale tramite la tabella `POW10` a 19 voci, poi
sommano o sottraggono i coefficienti con `checked_add` /
`checked_sub`. `mul` usa un valore intermedio `i128` per il
prodotto dei coefficienti prima di restringere nuovamente il tipo.

`div` esegue la divisione in colonna classica sui coefficienti `i64`,
iterando `precision + 1` passi di divisione in colonna (il `+1` è la
cifra di arrotondamento), traccia un bit sticky attraverso il resto
post-ciclo e applica la politica di arrotondamento sulla
tupla `(round_digit, sticky)`. La divisione è **consapevole del segno**:
`(-7) / 2` con `HalfEven` produce `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Semantica della modalità di arrotondamento {#rounding-mode-semantics}

Per il caso canonico di parità `5/2 = 2.5`:

| Modalità    | Risultato | Note |
|-------------|-----------|------|
| `HalfEven`  | `2`       | ultima cifra rappresentabile pari (2 pari, 3 dispari → 2) |
| `HalfUp`    | `3`       | arrotonda le metà lontano da zero |
| `HalfDown`  | `2`       | arrotonda le metà verso zero |
| `Truncate`  | `2`       | scarta la cifra di arrotondamento |

`HalfEven` è l'impostazione predefinita per `div_round` perché elimina
il bias sistematico di +0.5 che il semplice `HalfUp` introduce su
molte operazioni.

## Confronto {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` segue un percorso rapido basato sul segno: segni diversi decidono l'ordinamento
senza toccare i coefficienti. Valori con lo stesso segno allineano le scale
e confrontano direttamente i coefficienti. Nel caso degenere
in cui l'allineamento delle scale stesso causerebbe overflow, `compare` ricorre
al confronto del testo renderizzato — lento ma sempre corretto.

## Parsing e rendering {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` accetta la grammatica decimale canonica:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

La notazione scientifica non è attualmente accettata da `parse_decimal`.
Gli zeri finali nella parte frazionaria vengono **preservati**:
`parse_decimal("1.50")` produce `(coefficient: 150, scale: 2)`, e
`to_text` emette `"1.50"`.

`to_text` è esatto al byte rispetto al formato testuale canonico.
Proprietà di andata e ritorno:
`parse_decimal(d.to_text()) = Ok(d)` per ogni `Decimal d`
ben formato.

## Integrazione con `NUMERIC` di PostgreSQL {#integration-with-postgresql-numeric}

Il codec di rete PG in `core.db.postgres.codec` espone due
codificatori che passano entrambi attraverso `Decimal`:

```verum
// Percorso rapido intero (nessuna allocazione di Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Codificatore supportato da Decimal (valori non interi).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Wrapper di comodità: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Ogni binding di parametri `NUMERIC` utilizza il percorso binario di rete con piena
fedeltà lato PostgreSQL.

## Limiti attuali {#v0-boundaries-and-v1-follow-ups}

| Superficie | Comportamento attuale | Note |
|---|---|---|
| Precisione del coefficiente | `Int` (i64, ~18 cifre significative) | I coefficienti `BigInt` a precisione arbitraria non sono implementati |
| Intervallo di scala | `[0, 18]` | Limitato dall'intervallo del coefficiente a 64 bit |
| Parsing della notazione scientifica | Non supportato | Usare la forma decimale (es. `"1500"` anziché `"1.5e3"`) |
| Radice quadrata, trascendenti | Non supportati | Richiede una rappresentazione intermedia a precisione estesa |
| Divisione | Supportata (predefinito `RoundingMode.HalfEven`) | Modalità di arrotondamento esplicite tramite `div_rounded` |
| Arrotondamento bancario | Supportato (`RoundingMode.HalfEven`) | Modalità predefinita per la gestione dei pareggi |

## Test {#testing}

La fixture di test funzionale esaustiva si trova in
`vcs/specs/L2-standard/text/numeric_decimal.vr`. Esercita:

- Ogni costruttore + ogni percorso di errore.
- Allineamento della scala per add / sub / mul + rilevamento dell'overflow.
- Tutte e quattro le modalità di arrotondamento sul caso canonico di parità `5/2`.
- Propagazione del segno inclusa la saturazione di `i64::MIN`.
- Fedeltà di andata e ritorno tra parsing e rendering inclusa la conservazione
  degli zeri finali.

## Riferimenti incrociati {#cross-references}

- [Codec di rete PostgreSQL](./database-postgres.md) — il
  consumatore primario della V1.
- [`stdlib/text`](./text.md) — utilità di parsing del testo.
- [`stdlib/math`](./math.md) — per le controparti in virgola mobile.
