---
sidebar_position: 10
title: "id — Eindeutige Identifikatoren"
description: "UUID, ULID, NanoID und Snowflake. Keine Primitiven der Sprache — sie lesen eine Uhr aus und beziehen Entropie."
locale: "de"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/de/docs/stdlib/id"
---

# `core.id` — Eindeutige Identifikatoren {#core-id-unique-identifiers}

Generatoren für Identifikatoren, die nicht kollidieren dürfen.

Sie lagen in `core/base/`, bis das Ringgesetz der Standardbibliothek die
Konsequenz zog: `base` ist Ring 0, das eigene Vokabular der Sprache, und diese
Module binden `core.time.system_time` (Ring 2) ein. `core.base.snowflake`
behauptete gewissermaßen, dass eine Snowflake-ID ein Primitiv der SPRACHE sei,
gleichberechtigt neben `Maybe` und `Result`. Das ist sie nicht — sie besteht
aus einem Zeitstempel, einer Maschinen-ID und einer Sequenznummer.

| Modul | Struktur |
|---|---|
| `core.id.uuid` | RFC-9562-UUIDs |
| `core.id.ulid` | lexikografisch sortierbar, mit Zeitstempel-Präfix (Crockford-Base32) |
| `core.id.nanoid` | kurz, URL-sicher, reine Entropie — 21 Zeichen, 126 Bit |
| `core.id.snowflake` | 64-Bit: Zeitstempel + Maschine + Sequenz |

## NanoID-Alphabete {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` akzeptiert ein UTF-8-Byte-Slice mit bis zu 256 Symbolen. Jedes ausgewählte Symbol ist ein vollständiger Unicode-Skalar. Mit dem Alphabet `é` und einer angeforderten Länge von vier lautet das Ergebnis `éééé`. Ein fehlerhaftes oder zu großes Alphabet führt zu einem Panic, bevor der Generator Entropie anfordert. Ein leeres Alphabet oder eine nicht positive angeforderte Länge liefert leeren Text.

## ULID-Textformat {#ulid-text-format}

`Ulid.parse` und `parse` lesen dieselben 26 Crockford-Base32-Ziffern. Beide akzeptieren Kleinbuchstaben sowie die Aliase I und L für 1 und O für 0. Die erste Ziffer muss sich zu einem Wert von 0 bis 7 dekodieren lassen. Ein größerer Wert liefert `UlidError.Overflow`. Der Formatierer gibt Großbuchstaben aus, beginnend mit dem Zeitstempel gefolgt von allen zehn Entropie-Bytes in Network Byte Order. [ULID-Spezifikation](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` implementiert `Clone`, `Eq` und `Ord`. Der Vergleich prüft die 16 Bytes in Network Byte Order lexikografisch. Beispielsweise sortiert `7fffffff-ffff-ffff-ffff-ffffffffffff` vor `80000000-0000-0000-0000-000000000000`. Dieselbe Reihenfolge gilt, wenn UUIDs Quellen in einem MySQL-GTID-Set identifizieren.

## Ein Identifikator ist kein Geheimnis {#an-identifier-is-not-a-secret}

Alle vier beziehen ihre Werte aus [`core.random.secure`](/de/docs/stdlib/random), die
Entropie ist also kryptografisch stark. Das ist eine Eigenschaft des GENERATORS, nicht des
Formats: `ulid` und `snowflake` betten konstruktionsbedingt einen Zeitstempel ein und geben
ihren Erstellungszeitpunkt an jeden preis, der sie besitzt. Wenn Sie einen Wert benötigen, den
ein Beobachter nicht korrelieren kann, trägt `nanoid` keinerlei Struktur — oder Sie ziehen die
Bytes direkt selbst.

Nichts davon ist eine Hash-Funktion. Für inhaltsbasierte Adressierung siehe
[`core.hash.crypto`](/de/docs/stdlib/hash); für ein schlüsselbasiertes Tag siehe
[`core.mac`](/de/docs/stdlib/mac).

## Status pro Modul {#per-module-status}

| Datei | Status | Details |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` und `Uuid.from_bytes` sind stabil.  |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` und `generate()` lesen die Systemuhr und zehn Bytes Betriebssystem-Entropie. Ein Entropiefehler bricht die Erzeugung ab. Der Interpreter unterstützt Erzeugung, Formatierung, Parsing und die explizite Konstruktion aus Einzelteilen. Die native Kompilierung des Arguments mit fester Array-Größe in `Ulid.from_parts` erfordert Unterstützung für dessen Argumentspeicherung. [ULID-Konformitätstests](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) decken das standardmäßige URL-sichere Alphabet und die Standardlänge ab. Der benutzerdefinierte Generator prüft sein UTF-8-Alphabet und wählt ein Zeichen pro Ausgabeposition aus. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — Unit-, Property-, Integrations- und Regressionstests sind unter dem Interpreter grün. Die Datenoberfläche ist vollständig abgedeckt: Validierung von `Snowflake.new`, Layout-Konstanten, die `SnowflakeError`-Varianten und ihre Gleichheit, die Parse-then-Build-Identität, die Konstruktion von `SnowflakeParts` sowie die Akzessoren.  |
