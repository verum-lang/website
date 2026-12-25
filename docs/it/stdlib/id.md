---
sidebar_position: 10
title: "id — identificatori univoci"
description: "UUID, ULID, NanoID e Snowflake. Non sono primitive del linguaggio: leggono un orologio e attingono entropia."
status: partial
locale: "it"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/it/docs/stdlib/id"
---

# `core.id` — identificatori univoci {#core-id-unique-identifiers}

Generatori per identificatori che non devono collidere.

Risiedevano in `core/base/` finché la legge degli anelli della stdlib non ne
ha misurato la conseguenza: `base` è l'anello 0, il vocabolario stesso del
linguaggio, mentre questi moduli montano `core.time.system_time` (anello 2).
`core.base.snowflake` pretendeva che un ID Snowflake fosse una primitiva del
LINGUAGGIO, accanto a `Maybe` e `Result`. Non lo è: è un timestamp, un
identificatore di macchina e un numero di sequenza.

| modulo | forma |
|---|---|
| `core.id.uuid` | UUID secondo RFC 9562 |
| `core.id.ulid` | ordinabili lessicograficamente, con prefisso timestamp (Crockford base32) |
| `core.id.nanoid` | brevi, URL-safe, sola entropia — 21 caratteri, 126 bit |
| `core.id.snowflake` | 64 bit: timestamp + macchina + sequenza |

## Alfabeti NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` accetta una slice di byte UTF-8 con fino a 256 simboli. Ogni simbolo campionato è un intero scalare Unicode. Con l'alfabeto `é` e una lunghezza richiesta di quattro, il risultato è `éééé`. Un alfabeto malformato o troppo grande provoca un panic prima che il generatore richieda entropia. Un alfabeto vuoto o una lunghezza richiesta non positiva restituiscono testo vuoto.

## Formato testuale ULID {#ulid-text-format}

`Ulid.parse` e `parse` leggono le stesse 26 cifre Crockford Base32. Entrambi accettano input in minuscolo e gli alias I e L per 1 e O per 0. La prima cifra deve decodificarsi da 0 a 7. Un valore maggiore restituisce `UlidError.Overflow`. Il formattatore emette cifre maiuscole con il timestamp seguito da tutti e dieci i byte di entropia in ordine di rete. [Specifica ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Ordinamento degli UUID {#uuid-ordering}

`Uuid` implementa `Clone`, `Eq` e `Ord`. Il confronto esamina lessicograficamente i 16 byte in ordine di rete. Ad esempio, `7fffffff-ffff-ffff-ffff-ffffffffffff` precede `80000000-0000-0000-0000-000000000000`. Lo stesso ordinamento si applica quando gli UUID identificano le sorgenti in un set GTID di MySQL.

## Decodifica Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` decodifica un identificatore Snowflake a 64 bit in un valore `SnowflakeParts` i cui campi sono privati. I chiamanti ispezionano i componenti decodificati tramite gli accessor pubblici in sola lettura `parts.timestamp_ms()`, `parts.worker_id()` e `parts.sequence()`; letture dirette dei campi o mutazioni falliscono la verifica di visibilità (`E202`). `SnowflakeParts` implementa `PartialEq`, `Eq` e `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Un identificatore non è un segreto {#an-identifier-is-not-a-secret}

Tutti e quattro attingono da [`core.random.secure`](/it/docs/stdlib/random), quindi
l'entropia è solida. Questa è una proprietà del GENERATORE, non del formato:
`ulid` e `snowflake` incorporano un timestamp per progettazione e rivelano
l'istante di creazione a chiunque ne possieda uno. Se serve un valore che
un osservatore non possa correlare, `nanoid` non porta struttura — oppure
estrai direttamente i byte.

Nessuno di questi è un hash. Per l'indirizzamento basato sul contenuto vedi
[`core.hash.crypto`](/it/docs/stdlib/hash); per un tag con chiave vedi
[`core.mac`](/it/docs/stdlib/mac).

## Stato per modulo {#per-module-status}

| file | stato | dettaglio |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` e `Uuid.from_bytes` sono stabili. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` e `generate()` leggono l'orologio di sistema e dieci byte di entropia dal sistema operativo. Un errore dell'entropia arresta la generazione. L'interprete supporta generazione, formattazione, parsing e costruzione esplicita dalle parti. La compilazione nativa dell'argomento ad array fisso in `Ulid.from_parts` richiede supporto per l'allocazione dell'argomento. [Test di conformità ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | I [test NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) coprono l'alfabeto URL-safe e la lunghezza predefiniti. Il generatore personalizzato verifica il proprio alfabeto UTF-8 e campiona un carattere per ciascuna posizione di output. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — le suite unit, di proprietà, di integrazione e di regressione passano sia sotto l'interprete sia in AOT nativo. Il comportamento coperto include la validazione di `Snowflake.new`, le costanti di layout, le varianti `SnowflakeError` e la loro uguaglianza, l'identità parse-then-build e gli accessor in sola lettura e l'uguaglianza di `SnowflakeParts`. |
