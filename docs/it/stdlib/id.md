---
sidebar_position: 10
title: id — identificatori univoci
description: Generatori, parser e guida alla scelta per UUID (v4 e v7), ULID, NanoID e identificatori Snowflake a 64 bit.
status: partial
status_detail: "Le suite di parsing, layout, implementazioni dei protocolli (Eq/Ord/Clone/Display/Debug) e generazione per UUID, ULID, NanoID e Snowflake offrono una copertura parziale dell'interprete in core-tests/base/{uuid,ulid,nanoid,snowflake} e in tutte le suite core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; la parità AOT nativa resta tracciata."
locale: "it"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/it/docs/stdlib/id"
---

# `core.id` — Identificatori univoci {#core-id-unique-identifiers}

`core.id` fornisce quattro generatori di identificatori nell'**Anello 2 (data)**:
UUID secondo RFC 9562 (`uuid`), ULID in Crockford Base32 (`ulid`), NanoID
URL-safe (`nanoid`) e ID Snowflake a 64 bit (`snowflake`).

`core.id` non ha **alcuna riesportazione alla radice** — importa sempre dal
sottomodulo specifico (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` oppure
`core.id.snowflake`).

## Scelta del formato di identificatore {#choosing-an-identifier-format}

| Modulo | Dimensione | Testo canonico | Ordinato nel tempo | Sorgente di entropia | Coordinamento | Ideale per |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bit | 36 car. (`8-4-4-4-12` hex) | No | CSPRNG del SO (122 bit) | Nessuno | Interoperabilità cross-sistema in cui l'istante di creazione deve restare nascosto. |
| `core.id.uuid` (v7) | 128 bit | 36 car. (`8-4-4-4-12` hex) | Sì (ms + contatore atomico a 12 bit) | CSPRNG del SO (62 bit) | Nessuno | Chiavi primarie di database relazionali (località B-tree) e interoperabilità RFC 9562. |
| `core.id.ulid` | 128 bit | 26 car. (Crockford Base32) | Sì (48 bit ms) | CSPRNG del SO (80 bit) | Nessuno | Chiavi compatte, URL-safe, facili da copiare e ordinate nel tempo. |
| `core.id.nanoid` | Configurabile (~126 bit predefiniti) | 21 car. (`A-Za-z0-9_-` predefinito) | No | CSPRNG del SO (campionamento per rigetto) | Nessuno | Slug per URL brevi, token pubblici di risorse, alfabeti personalizzati. |
| `core.id.snowflake` | 64 bit | Intero senza segno a 64 bit | Sì (41 bit ms + 12 bit sequenza) | **Nessuna** (orologio + worker + sequenza) | `worker_id` univoco (`0..=1023`) per nodo | Chiavi primarie intere compatte a 8 byte e chiavi di partizione in flotte con sharding. |

## Avvio rapido {#quick-start}

Genera identificatori UUIDv7 RFC 9562 monotonici ed esegui il round-trip delle rappresentazioni testuali canoniche insieme a ULID deterministici in Crockford Base32:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID secondo RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` genera, formatta, analizza e ordina UUID a 128 bit. `Uuid`
memorizza privatamente due metà a 64 bit e implementa `Clone`, `PartialEq`,
`Eq`, `Ord` (lessicografico sui 16 byte big-endian in ordine di rete),
`Display` (esadecimale minuscolo canonico `8-4-4-4-12`) e `Debug`.

- **Versione 4 (`Uuid.new_v4` / `v4`):** 122 bit di entropia dal CSPRNG del SO
  più i bit di versione (`0b0100`) e variante (`0b10`) della RFC 9562.
- **Versione 7 (`Uuid.new_v7` / `v7`):** timestamp Unix in millisecondi a
  48 bit (da `SystemTime.now()`), versione a 4 bit (`0b0111`), un **contatore
  monotonico atomico a livello di processo a 12 bit** (`rand_a`, secondo
  RFC 9562 §6.2 Metodo 1), variante a 2 bit (`0b10`) e 62 bit casuali dal
  CSPRNG (`rand_b`). Gli ID emessi nello stesso millisecondo preservano
  l'ordine di emissione; se l'orologio di sistema arretra, il millisecondo
  memorizzato resta fermo e avanza il contatore finché l'orologio non lo
  raggiunge. Oltre 4.096 ID v7 nello stesso millisecondo, il generatore rilegge
  l'orologio e attende il millisecondo successivo anziché consumare bit di
  `rand_b`.

### Riferimento API UUID {#uuid-api-reference}

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Genera un UUID v4 casuale utilizzando `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Genera un UUID v7 ordinato nel tempo e monotonico intra-millisecondo. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Restituisce l'UUID nil tutto a zero (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Restituisce l'UUID max tutto a uno (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Verifica se tutti i 128 bit sono zero (`nil`) oppure uno (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Costruisce da 16 byte big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Analizza la forma esadecimale canonica con trattini da 36 caratteri (maiuscola o minuscola). Richiede `-` agli offset di byte 8, 13, 18 e 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Estrae il nibble di versione a 4 bit (`0..=15`; `4` per v4, `7` per v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializza in 16 byte big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formatta come esadecimale minuscolo canonico `8-4-4-4-12` con trattini. |
| `UuidError` | `{ position: Int, message: Text }` (campi privati) | Errore di parsing che implementa `Display`, `Debug`, `PartialEq` ed `Eq`. |

### Esempio UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Ordinamento lessicografico dei byte: 0x7f... precede 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID in Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

Un ULID impacchetta un timestamp Unix in millisecondi a 48 bit seguito da
80 bit di casualità dal CSPRNG del SO in 128 bit, rappresentati come 26
caratteri Crockford Base32 maiuscoli (`0-9`, `A-Z` esclusi `I`, `L`, `O`, `U`).

`Ulid.parse` e `parse` accettano ingressi Crockford Base32 senza distinzione
tra maiuscole e minuscole e mappano gli alias `I`/`L` su `1` e `O` su `0`. La
cifra iniziale deve decodificarsi in `0..=7`; i valori `8..=31` superano i
128 bit e restituiscono `UlidError.Overflow` secondo la
[specifica ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Riferimento API ULID {#ulid-api-reference}

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Alfabeto canonico Crockford Base32 a 32 byte. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Genera un nuovo ULID da `SystemTime.now()` e 10 byte dal CSPRNG del SO. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Decodifica una stringa Crockford Base32 di 26 caratteri. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Costruisce da un timestamp esplicito a 48 bit e da un payload casuale di 10 byte. Va in panic se `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Costruttore deterministico per test che inserisce gli 8 byte little-endian di `rand_seed` nei primi 8 byte casuali (ultimi 2 byte a zero). |
| `from_parts` *(funzione libera)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias a funzione libera per `Ulid.from_parts_seeded` (limita gli ingressi negativi a `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Restituisce l'ULID nil tutto a zero (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Restituisce `true` se e solo se tutti i 128 bit sono zero. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Costruisce da 16 byte big-endian (timestamp di 6 byte + casualità di 10 byte). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializza in 16 byte big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Estrae il timestamp Unix in millisecondi a 48 bit. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formatta come 26 caratteri Crockford Base32 maiuscoli (usato anche da `Display`). |
| `UlidError` | `InvalidLength(Int)` oppure `InvalidCharacter(Byte)` oppure `Overflow` | Errore di parsing che implementa `Display`, `Debug`, `PartialEq` ed `Eq`. |

`Ulid` implementa `Clone`, `PartialEq`, `Eq`, `Ord` (ordinamento lessicografico big-endian a 128 bit coerente con Crockford Base32), `Display` e `Debug`.

:::caution{title="Ulid.from_parts rispetto alla funzione libera from_parts"}
Il metodo statico `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])`
accetta un array casuale esplicito di 10 byte, mentre la funzione libera
`core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` inoltra a
`Ulid.from_parts_seeded`.
:::

### Esempio ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Fixture deterministica di test tramite la funzione libera con seme:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — ID compatti URL-safe {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` genera stringhe casuali brevi utilizzando il campionamento per
rigetto privo di bias con maschera a potenza di due sui byte del CSPRNG del SO
(`core.sys.common.random_bytes`). L'alfabeto URL-safe predefinito di 21
caratteri (`A-Z`, `a-z`, `0-9`, `_`, `-`) fornisce 126 bit di entropia.

### Riferimento API NanoID {#nanoid-api-reference}

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Lunghezza predefinita (21 caratteri = 126 bit su 64 simboli). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Alfabeto URL-safe predefinito (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias di riferimento a `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Genera un ID URL-safe di 21 caratteri. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Genera un ID URL-safe di `n` caratteri. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Campiona uniformemente `n` scalari Unicode da un `alphabet` UTF-8 di al massimo 256 scalari (massimo 1024 byte grezzi). |

**Regole di validazione dell'alfabeto:**

- Un `alphabet` vuoto o `n <= 0` restituisce un `Text` vuoto senza richiedere entropia.
- UTF-8 non valido, lunghezze grezze in byte superiori a `1024` o più di `256` scalari Unicode causano un panic prima di richiedere entropia.
- Ciascuna posizione campionata emette un intero scalare Unicode; ad esempio, `generate_with_alphabet("é".as_bytes(), 4)` restituisce `"éééé"`.

### Esempio NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — ID a 64 bit ordinati nel tempo {#core-id-snowflake-64-bit-time-ordered-ids}

Un ID Snowflake impacchetta tre campi senza segno in un intero positivo a
64 bit utilizzando **zero entropia casuale**:

```text
bit 63      : 0 (sempre non negativo se letto come Int64 con segno)
bits 62..22 : offset in millisecondi a 41 bit dall'epoch_ms configurato (~69,7 anni)
bits 21..12 : worker_id a 10 bit (0..=1023)
bits 11..0  : sequenza per millisecondo a 12 bit (0..=4095)
```

Se l'orologio di sistema arretra (`now_ms < last_ts_ms`), `next_id` restituisce
`SnowflakeError.ClockRegressed(delta_ms)` anziché emettere un ID non monotono.
Se l'orologio di sistema precede l'epoca configurata (`now_ms < epoch_ms`),
`next_id` restituisce `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Quando tutti
i 4.096 slot di sequenza in un millisecondo sono esauriti, `next_id` esegue un
ciclo di attesa attiva fino al tick del millisecondo successivo.

### Riferimento API Snowflake {#snowflake-api-reference}

| Elemento | Firma / Valore | Descrizione |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Larghezza in bit per i campi ID worker e sequenza. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Limiti superiori inclusivi per ID worker e sequenza per ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Offset di scorrimento dei bit all'interno dell'ID a 64 bit. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Epoca predefinita di Twitter (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Costruisce un generatore con epoca personalizzata; rifiuta `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Costruisce utilizzando `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Emette il successivo ID a 64 bit strettamente crescente. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Legge l'ID worker o l'epoca associati al generatore. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Scompone un ID a 64 bit in timestamp, ID worker e sequenza. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Vista decodificata in sola lettura (campi privati; implementa `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` oppure `ClockRegressed(UInt64)` oppure `ClockBeforeEpoch(UInt64)` | Tipo di errore che implementa `Display`, `Debug`, `PartialEq` ed `Eq`. |

### Esempio Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Confine di sicurezza: un identificatore non è un segreto {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Sorgenti di entropia e fuga di informazioni"}
- `uuid`, `ulid` e `nanoid` attingono i propri byte casuali direttamente dal CSPRNG del SO tramite `core.sys.common.random_bytes` e **vanno in panic** se l'entropia del kernel non è disponibile, anziché emettere identificatori a entropia nulla.
- `snowflake` attinge **zero entropia casuale** — la sua uscita è interamente determinata dall'ora di sistema, dall'ID worker e dal numero di sequenza.
- `uuid` v7, `ulid` e `snowflake` incorporano per costruzione i timestamp di creazione; chiunque ne detenga uno può leggere quando è stato emesso (e, per `snowflake`, dedurre la topologia dei worker e il tasso di emissione).
- Non utilizzare alcun formato di `core.id` come chiave crittografica, MAC o segreto per il ripristino delle password. Usa [`core.random.secure`](/it/docs/stdlib/random) per il materiale segreto, [`core.hash`](/it/docs/stdlib/hash) per l'indirizzamento per contenuto e [`core.mac`](/it/docs/stdlib/mac) per i tag autenticati.
:::

## Stato per singolo modulo {#per-module-status}

| File | Stato | Note |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) e [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, ordinamento e generazione v4/v7 coperti sotto l'interprete. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) e [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — l'interprete copre generazione, formattazione, parsing, `nil`/`from_bytes`/`to_bytes` e `Clone`/`Eq`/`Ord`/`Display`/`Debug`; la parità AOT nativa per gli argomenti array fissi resta tracciata. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — copre l'alfabeto URL-safe predefinito, la lunghezza personalizzata e la validazione dell'alfabeto UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — suite unit, property, integration e regression coprono la validazione di `Snowflake.new`, le costanti di layout, `SnowflakeError`, l'identità parse/build e gli accessor di `SnowflakeParts`. |

## Vedi anche {#see-also}

- [`core.random`](/it/docs/stdlib/random) — byte CSPRNG del SO (`secure`) rispetto ai PRNG riproducibili (`deterministic`).
- [`core.hash`](/it/docs/stdlib/hash) — hashing crittografico e veloce per l'indirizzamento per contenuto.
- [`core.mac`](/it/docs/stdlib/mac) — codici di autenticazione dei messaggi con chiave.
- [`core.time`](/it/docs/stdlib/time) — tempo dell'orologio di sistema `SystemTime` e `Instant` monotonico.
