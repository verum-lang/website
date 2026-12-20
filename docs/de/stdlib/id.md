---
sidebar_position: 10
title: "id — eindeutige Bezeichner"
description: "UUID, ULID, NanoID und Snowflake. Keine Sprachprimitive — sie lesen eine Uhr und beziehen Entropie."
status: partial
locale: "de"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/de/docs/stdlib/id"
---

# `core.id` — eindeutige Bezeichner {#core-id-unique-identifiers}

Generatoren für Bezeichner, die nicht kollidieren dürfen.

Sie lagen in `core/base/`, bis das Ring-Gesetz der Standardbibliothek die Konsequenz aufzeigte: `base` ist Ring 0, das eigene Vokabular der Sprache, und diese Module binden `core.time.system_time` (Ring 2) ein. `core.base.snowflake` behauptete damit implizit, eine Snowflake-ID sei ein Primitiv der SPRACHE, neben `Maybe` und `Result`. Das ist sie nicht — sie ist ein Zeitstempel, eine Maschinen-ID und eine Sequenznummer.

| Modul | Struktur |
|---|---|
| `core.id.uuid` | RFC-9562-UUIDs |
| `core.id.ulid` | lexikografisch sortierbar, mit Zeitstempel-Präfix (Crockford-Base32) |
| `core.id.nanoid` | kurz, URL-sicher, reine Entropie — 21 Zeichen, 126 Bit |
| `core.id.snowflake` | 64-Bit: Zeitstempel + Maschine + Sequenz |

## NanoID-Alphabete {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` akzeptiert ein UTF-8-Byte-Slice mit bis zu 256 Symbolen. Jedes ausgewählte Symbol ist ein vollständiger Unicode-Skalarwert. Mit dem Alphabet `é` und einer angeforderten Länge von vier lautet das Ergebnis `éééé`. Ein fehlerhaftes oder zu großes Alphabet löst eine Panic aus, bevor der Generator Entropie anfordert. Ein leeres Alphabet oder eine nicht-positive angeforderte Länge gibt einen leeren Text zurück.

## ULID-Textformat {#ulid-text-format}

`Ulid.parse` und `parse` lesen dieselben 26 Crockford-Base32-Ziffern. Beide akzeptieren Kleinbuchstaben sowie die Aliase I und L für 1 und O für 0. Die erste Ziffer muss auf einen Wert von 0 bis 7 dekodieren. Ein größerer Wert gibt `UlidError.Overflow` zurück. Der Formatter gibt Großbuchstaben-Ziffern mit dem Zeitstempel gefolgt von allen zehn Entropie-Bytes in Network-Order aus. [ULID-Spezifikation](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID-Sortierreihenfolge {#uuid-ordering}

`Uuid` implementiert `Clone`, `Eq` und `Ord`. Der Vergleich prüft die 16 Network-Order-Bytes lexikografisch. Beispielsweise sortiert `7fffffff-ffff-ffff-ffff-ffffffffffff` vor `80000000-0000-0000-0000-000000000000`. Dieselbe Reihenfolge gilt, wenn UUIDs Quellen in einem MySQL-GTID-Set identifizieren.

## Snowflake-Dekodierung {#snowflake-decoding}

`parse(id, epoch_ms)` dekodiert eine 64-Bit-Snowflake-Kennung in einen `SnowflakeParts`-Wert, dessen Felder privat sind. Aufrufer lesen die dekodierten Komponenten über die öffentlichen Nur-Lese-Zugriffsmethoden `parts.timestamp_ms()`, `parts.worker_id()` und `parts.sequence()`; direkte Feldlese- oder Schreibzugriffe scheitern an der Sichtbarkeitsprüfung (`E202`). `SnowflakeParts` implementiert `PartialEq`, `Eq` und `Debug`.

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

## Ein Bezeichner ist kein Geheimnis {#an-identifier-is-not-a-secret}

Alle vier beziehen ihre Zufallszahlen aus [`core.random.secure`](/de/docs/stdlib/random), daher ist die Entropie belastbar. Das ist jedoch eine Eigenschaft des GENERATORS, nicht des Formats: `ulid` und `snowflake` betten konstruktionsbedingt einen Zeitstempel ein und verraten jedem Inhaber ihre Erzeugungszeit. Wenn Sie einen Wert benötigen, den ein Beobachter nicht korrelieren kann, trägt `nanoid` keine Struktur — oder Sie ziehen die Bytes selbst.

Keines dieser Formate ist ein Hash. Für Inhaltsadressierung siehe [`core.hash.crypto`](/de/docs/stdlib/hash); für einen schlüsselbasierten Tag siehe [`core.mac`](/de/docs/stdlib/mac).

## Status je Modul {#per-module-status}

| Datei | Status | Details |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` und `Uuid.from_bytes` sind stabil. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` und `generate()` lesen die Systemuhr sowie zehn Bytes Betriebssystem-Entropie. Ein Entropiefehler stoppt die Erzeugung. Der Interpreter unterstützt Erzeugung, Formatierung, Parsen und explizite Konstruktion aus Einzelteilen. Die native Kompilierung des Arguments mit fester Array-Größe in `Ulid.from_parts` erfordert Unterstützung für dessen Argument-Speicherung. [ULID-Konformitätstests](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) decken das Standard-URL-sichere Alphabet und die Standardlänge ab. Der benutzerdefinierte Generator prüft sein UTF-8-Alphabet und wählt ein Zeichen pro Ausgabeposition aus. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — Unit-, Property-, Integrations- und Regressions-Suites bestehen sowohl im Interpreter als auch unter nativem AOT. Abgedeckt sind die Validierung in `Snowflake.new`, die Layout-Konstanten, die `SnowflakeError`-Varianten samt Gleichheit, die Parse-then-Build-Identität sowie die Nur-Lese-Zugriffsmethoden und Gleichheit von `SnowflakeParts`. |
