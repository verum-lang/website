---
sidebar_position: 10
title: "id — eindeutige Bezeichner"
description: "Generatoren, Parser und Auswahlhilfen für UUID (v4 und v7), ULID, NanoID und 64-Bit-Snowflake-Bezeichner."
status: partial
status_detail: "Parsing-, Layout-, Protokollimplementierungs- (Eq/Ord/Clone/Display/Debug) und Generator-Suiten für UUID, ULID, NanoID und Snowflake verfügen über partielle Interpreter-Abdeckung in core-tests/base/{uuid,ulid,nanoid,snowflake} sowie allen Suiten unter core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; native AOT-Parität bleibt nachverfolgt."
locale: "de"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/de/docs/stdlib/id"
---

# `core.id` — Eindeutige Bezeichner {#core-id-unique-identifiers}

`core.id` stellt vier Bezeichner-Generatoren auf **Ring 2 (data)** bereit:
RFC-9562-UUIDs (`uuid`), Crockford-Base32-ULIDs (`ulid`), URL-sichere NanoIDs
(`nanoid`) und 64-Bit-Snowflake-IDs (`snowflake`).

`core.id` besitzt **keine Wurzel-Re-Exporte** — binden Sie stets aus dem
jeweiligen Submodul ein (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid`
oder `core.id.snowflake`).

## Auswahl eines Bezeichnerformats {#choosing-an-identifier-format}

| Modul | Größe | Kanonischer Text | Zeitlich geordnet | Entropiequelle | Koordination | Am besten geeignet für |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 Bit | 36 Zeichen (`8-4-4-4-12` Hex) | Nein | OS-CSPRNG (122 Bit) | Keine | Systemübergreifende Interoperabilität, bei der die Erstellungszeit verborgen bleiben muss. |
| `core.id.uuid` (v7) | 128 Bit | 36 Zeichen (`8-4-4-4-12` Hex) | Ja (ms + 12-Bit-Atomzähler) | OS-CSPRNG (62 Bit) | Keine | Primärschlüssel relationaler Datenbanken (B-Baum-Lokalität) und RFC-9562-Interoperabilität. |
| `core.id.ulid` | 128 Bit | 26 Zeichen (Crockford Base32) | Ja (48-Bit ms) | OS-CSPRNG (80 Bit) | Keine | Kompakte, URL-sichere, kopierfreundliche zeitsortierte Schlüssel. |
| `core.id.nanoid` | Konfigurierbar (~126 Bit Standard) | 21 Zeichen (`A-Za-z0-9_-` Standard) | Nein | OS-CSPRNG (Rejection-Sampling) | Keine | Kurze URL-Slugs, öffentliche Ressourcen-Tokens, eigene Alphabete. |
| `core.id.snowflake` | 64 Bit | Vorzeichenlose 64-Bit-Ganzzahl | Ja (41-Bit ms + 12-Bit Sequenz) | **Keine** (Uhr + Worker + Sequenz) | Eindeutige `worker_id` (`0..=1023`) je Knoten | Kompakte 8-Byte-Ganzzahl-Primärschlüssel und Partitionsschlüssel in geshardeten Flotten. |

## Schnellstart {#quick-start}

Erzeugen Sie monotone RFC-9562-UUIDv7-Bezeichner und führen Sie einen Roundtrip über kanonische Textdarstellungen zusammen mit deterministischen Crockford-Base32-ULIDs aus:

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

## `core.id.uuid` — RFC-9562-UUIDs {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` erzeugt, formatiert, parst und ordnet 128-Bit-UUIDs. `Uuid`
speichert privat zwei 64-Bit-Hälften und implementiert `Clone`, `PartialEq`,
`Eq`, `Ord` (lexikografisch über 16 Big-Endian-Bytes in
Netzwerk-Byte-Reihenfolge), `Display` (kanonisches kleingeschriebenes
`8-4-4-4-12`-Hex) sowie `Debug`.

- **Version 4 (`Uuid.new_v4` / `v4`):** 122 Bit OS-CSPRNG-Entropie plus
  RFC-9562-Version (`0b0100`) und Varianten-Bits (`0b10`).
- **Version 7 (`Uuid.new_v7` / `v7`):** 48-Bit-Unix-Millisekunden-Zeitstempel
  (aus `SystemTime.now()`), 4-Bit-Version (`0b0111`), ein **prozessweiter
  atomarer monotoner 12-Bit-Zähler** (`rand_a`, gemäß RFC 9562 §6.2 Method 1),
  2-Bit-Variante (`0b10`) und 62 CSPRNG-Zufallsbits (`rand_b`). IDs, die
  innerhalb derselben Millisekunde erzeugt werden, bewahren die
  Erzeugungsreihenfolge; springt die Echtzeituhr zurück, bleibt die
  gespeicherte Millisekunde konstant und erhöht den Zähler, bis die Uhr
  aufholt. Bei >4.096 v7-IDs innerhalb einer Millisekunde liest der Generator
  die Uhr erneut und wartet auf die nächste Millisekunde, statt `rand_b`-Bits
  zu verbrauchen.

### UUID-API-Referenz {#uuid-api-reference}

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Erzeugt eine zufällige v4-UUID über `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Erzeugt eine zeitlich geordnete, innerhalb einer Millisekunde monotone v7-UUID. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Gibt die vollständig mit Nullen gefüllte Nil-UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9) zurück. |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Gibt die vollständig mit Einsen gefüllte Max-UUID (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10) zurück. |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Prüft, ob alle 128 Bits null (`nil`) oder eins (`max`) sind. |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Konstruiert aus 16 Big-Endian-Bytes. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Parst kanonisches 36-stelliges Hex mit Bindestrichen (Groß- oder Kleinschreibung). Verlangt `-` an den Byte-Offsets 8, 13, 18 und 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Extrahiert das 4-Bit-Versions-Nibble (`0..=15`; `4` für v4, `7` für v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serialisiert in 16 Big-Endian-Bytes. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formatiert als kanonisches kleingeschriebenes `8-4-4-4-12`-Hex mit Bindestrichen. |
| `UuidError` | `{ position: Int, message: Text }` (private Felder) | Parse-Fehler mit `Display`, `Debug`, `PartialEq` und `Eq`. |

### UUID-Beispiel {#uuid-example}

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

    // Lexikografische Byte-Ordnung: 0x7f... sortiert vor 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford-Base32-ULIDs {#core-id-ulid-crockford-base32-ulids}

Eine ULID packt einen 48-Bit-Unix-Millisekunden-Zeitstempel gefolgt von 80 Bit
OS-CSPRNG-Zufall in 128 Bit, dargestellt als 26 großgeschriebene
Crockford-Base32-Zeichen (`0-9`, `A-Z` ohne `I`, `L`, `O`, `U`).

`Ulid.parse` und `parse` akzeptieren Crockford-Base32-Eingaben unabhängig von
der Groß-/Kleinschreibung und bilden die Aliase `I`/`L` auf `1` sowie `O` auf
`0` ab. Die führende Ziffer muss auf `0..=7` dekodieren; Werte `8..=31`
überschreiten 128 Bit und liefern gemäß der
[ULID-Spezifikation](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)
`UlidError.Overflow`.

### ULID-API-Referenz {#ulid-api-reference}

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Kanonisches 32-Byte-Crockford-Base32-Alphabet. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Erzeugt eine frische ULID aus `SystemTime.now()` und 10 OS-CSPRNG-Bytes. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Dekodiert einen 26-stelligen Crockford-Base32-String. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Konstruiert aus einem expliziten 48-Bit-Zeitstempel und 10-Byte-Zufalls-Payload. Gerät in Panic, wenn `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Deterministischer Testkonstruktor, der die 8 Little-Endian-Bytes von `rand_seed` in die ersten 8 Zufallsbytes legt (letzte 2 Bytes null). |
| `from_parts` *(freie Funktion)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias auf Modulebene für `Ulid.from_parts_seeded` (klemmt negative Eingaben auf `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Gibt die vollständig mit Nullen gefüllte Nil-ULID (`00000000000000000000000000`) zurück. |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Gibt genau dann `true` zurück, wenn alle 128 Bits null sind. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Konstruiert aus 16 Big-Endian-Bytes (6-Byte-Zeitstempel + 10-Byte-Zufall). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serialisiert in 16 Big-Endian-Bytes. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Extrahiert den 48-Bit-Unix-Millisekunden-Zeitstempel. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formatiert als 26 großgeschriebene Crockford-Base32-Zeichen (auch von `Display` verwendet). |
| `UlidError` | `InvalidLength(Int)` oder `InvalidCharacter(Byte)` oder `Overflow` | Parse-Fehler mit `Display`, `Debug`, `PartialEq` und `Eq`. |

`Ulid` implementiert `Clone`, `PartialEq`, `Eq`, `Ord` (lexikografische
128-Bit-Big-Endian-Ordnung passend zu Crockford Base32), `Display` und `Debug`.

:::caution{title="Ulid.from_parts vs. freie Funktion from_parts"}
Die statische Methode `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])`
übernimmt ein explizites 10-Byte-Zufallsarray, während die freie Funktion
`core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` an
`Ulid.from_parts_seeded` weiterleitet.
:::

### ULID-Beispiel {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Deterministisches Test-Fixture über die geseedete freie Funktion:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — Kompakte URL-sichere IDs {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` erzeugt kurze zufällige Zeichenketten mithilfe von
unverzerrtem Rejection-Sampling mit Zweierpotenz-Bitmaske über OS-CSPRNG-Bytes
(`core.sys.common.random_bytes`). Das standardmäßige 21-stellige URL-sichere
Alphabet (`A-Z`, `a-z`, `0-9`, `_`, `-`) bietet 126 Bit Entropie.

### NanoID-API-Referenz {#nanoid-api-reference}

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Standardlänge (21 Zeichen = 126 Bit über 64 Symbole). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Standardmäßiges URL-sicheres Alphabet (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Referenz-Alias auf `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Erzeugt eine 21-stellige URL-sichere ID. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Erzeugt eine `n`-stellige URL-sichere ID. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Zieht `n` Unicode-Skalarwerte gleichverteilt aus einem UTF-8-`alphabet` mit bis zu 256 Skalarwerten (höchstens 1024 Rohbytes). |

**Regeln zur Alphabet-Validierung:**

- Ein leeres `alphabet` oder `n <= 0` liefert leeren `Text`, ohne Entropie
  anzufordern.
- Ungültiges UTF-8, Rohbyte-Längen über `1024` oder mehr als `256`
  Unicode-Skalarwerte lösen eine Panic aus, bevor Entropie angefordert wird.
- Jede gezogene Position gibt einen vollständigen Unicode-Skalarwert aus;
  zum Beispiel liefert `generate_with_alphabet("é".as_bytes(), 4)` den Wert
  `"éééé"`.

### NanoID-Beispiel {#nanoid-example}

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

## `core.id.snowflake` — 64-Bit zeitlich geordnete IDs {#core-id-snowflake-64-bit-time-ordered-ids}

Eine Snowflake-ID packt drei vorzeichenlose Felder ohne **jegliche
zufällige Entropie** in eine positive 64-Bit-Ganzzahl:

```text
Bit 63      : 0 (als vorzeichenbehaftetes Int64 stets nicht-negativ)
Bits 62..22 : 41-Bit-Millisekunden-Offset seit konfigurierter epoch_ms (~69,7 Jahre)
Bits 21..12 : 10-Bit worker_id (0..=1023)
Bits 11..0  : 12-Bit-Sequenz pro Millisekunde (0..=4095)
```

Läuft die Systemuhr rückwärts (`now_ms < last_ts_ms`), gibt `next_id`
`SnowflakeError.ClockRegressed(delta_ms)` zurück, statt eine nicht-monotone ID
auszugeben. Liegt die Systemuhr vor der konfigurierten Epoche
(`now_ms < epoch_ms`), gibt `next_id` `SnowflakeError.ClockBeforeEpoch(delta_ms)`
zurück. Sind alle 4.096 Sequenz-Slots innerhalb einer Millisekunde verbraucht,
wartet `next_id` per Busy-Spin bis zum nächsten Millisekunden-Tick.

### Snowflake-API-Referenz {#snowflake-api-reference}

| Element | Signatur / Wert | Beschreibung |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Bitbreiten für Worker-ID- und Sequenzfeld. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Inklusive Obergrenzen für Worker-ID und Pro-ms-Sequenz. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Bit-Shift-Offsets innerhalb der 64-Bit-ID. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Standard-Twitter-Epoche (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Erstellt einen Generator mit benutzerdefinierter Epoche; lehnt `worker_id > 1023` ab. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Konstruiert unter Verwendung von `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Gibt die nächste streng steigende 64-Bit-ID aus. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Liest die gebundene Worker-ID oder Epoche des Generators aus. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Zerlegt eine 64-Bit-ID in Zeitstempel, Worker-ID und Sequenz. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Schreibgeschützte dekodierte Ansicht (private Felder; implementiert `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` oder `ClockRegressed(UInt64)` oder `ClockBeforeEpoch(UInt64)` | Fehlertyp mit `Display`, `Debug`, `PartialEq` und `Eq`. |

### Snowflake-Beispiel {#snowflake-example}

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

## Sicherheitsgrenze: Ein Bezeichner ist kein Geheimnis {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Entropiequellen und Informationspreisgabe"}
- `uuid`, `ulid` und `nanoid` beziehen ihre Zufallsbytes direkt aus dem
  OS-CSPRNG über `core.sys.common.random_bytes` und **geraten in Panic**, wenn
  Kernel-Entropie nicht verfügbar ist, statt Bezeichner ohne Entropie
  auszugeben.
- `snowflake` bezieht **null zufällige Entropie** — seine Ausgabe ist
  vollständig durch Echtzeit, Worker-ID und Sequenznummer bestimmt.
- `uuid` v7, `ulid` und `snowflake` betten bauartbedingt Erstellungszeitstempel
  ein; jeder, der eine solche ID besitzt, kann ablesen, wann sie ausgestellt
  wurde (und bei `snowflake` Rückschlüsse auf Worker-Topologie und
  Ausstellungsrate ziehen).
- Verwenden Sie kein `core.id`-Format als kryptografischen Schlüssel, MAC oder
  Passwort-Reset-Geheimnis. Nutzen Sie [`core.random.secure`](/de/docs/stdlib/random)
  für geheimes Schlüsselmaterial, [`core.hash`](/de/docs/stdlib/hash) für
  Inhaltsadressierung und [`core.mac`](/de/docs/stdlib/mac) für authentifizierte Tags.
:::

## Status pro Modul {#per-module-status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) und [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, Ordnung und v4-/v7-Erzeugung unter dem Interpreter abgedeckt. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) und [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — der Interpreter deckt Erzeugung, Formatierung, Parsing, `nil`/`from_bytes`/`to_bytes` sowie `Clone`/`Eq`/`Ord`/`Display`/`Debug` ab; native AOT-Parität für Festgrößen-Array-Argumente bleibt nachverfolgt. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — deckt das standardmäßige URL-sichere Alphabet, benutzerdefinierte Längen und die UTF-8-Alphabet-Validierung ab. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — Unit-, Property-, Integrations- und Regressionssuiten decken die `Snowflake.new`-Validierung, Layout-Konstanten, `SnowflakeError`, Parse-/Build-Identität sowie `SnowflakeParts`-Zugriffsfunktionen ab. |

## Siehe auch {#see-also}

- [`core.random`](/de/docs/stdlib/random) — OS-CSPRNG-Bytes (`secure`) vs. reproduzierbare PRNGs (`deterministic`).
- [`core.hash`](/de/docs/stdlib/hash) — kryptografisches und schnelles Hashing für Inhaltsadressierung.
- [`core.mac`](/de/docs/stdlib/mac) — schlüsselbasierte Nachrichtenauthentifizierungscodes.
- [`core.time`](/de/docs/stdlib/time) — Echtzeit `SystemTime` und monotones `Instant`.
