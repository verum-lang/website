---
sidebar_position: 35
title: "core.compress — Komprimierungs-Codecs"
description: "Gzip-, rohes DEFLATE-, zlib-, Brotli-, Zstd- (mit Wörterbüchern) und LZ4-Codecs in reinem Verum mit begrenzter Dekodierung, Schutz vor Dekompressionsbomben und Laufzeit-Algorithmusauswahl."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für mod_gzip, mod_lz4, mod_brotli und mod_zstd (stable) und decken die übergeordnete Dispatch-Oberfläche von Algorithm und CompressError in core-tests/compress/mod (partial) ab; volle native AOT-Parität wird weiterhin verfolgt."
locale: "de"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/de/docs/stdlib/compress"
---

# `core.compress` — Komprimierungs-Codecs {#core-compress-compression-codecs}

`core.compress` stellt One-Shot-Encoder und begrenzte Decoder in reinem Verum in
**Ring 5 (domain)** bereit und deckt **Gzip** (RFC 1952), **rohes DEFLATE**
(RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard**
(RFC 8878, einschließlich roher und trainierter Wörterbücher), **LZ4** (gerahmte
und rohe Blöcke) sowie **Identity** (unveränderte Durchleitung) ab.

Jeder Decoder erzwingt eine explizite positive Obergrenze `max_output_bytes`, um
Dekompressionsbomben zu stoppen, und bereitet dekodierte Bytes transaktional
auf, sodass jeder Fehler den Zielpuffer des Aufrufers unberührt lässt.

## Einen Komprimierungs-Codec wählen {#choosing-a-compression-codec}

| Codec / API | Modul | Am besten geeignet für | Hinweise |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Allgemeiner Speicher, RPC und kleine wiederholte Nutzlasten | Hohe Kompressionsrate und Geschwindigkeit; unterstützt rohe und trainierte Wörterbücher (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Ultraschnelle Caches, WAL-Frames und Echtzeit-Pipelines | Gerahmt (`encode`/`decode` mit XXH32) oder rohe Blöcke (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Statische HTTP-/Web-Assets (`Content-Encoding: br`) | Höchste Text-/HTML-/JS-Kompressionsrate |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Legacy-HTTP (`gzip`), `.tar.gz`-Archive und universelle Interoperabilität | RFC-1952-Gzip (`Gzip`), RFC-1950-zlib und rohes RFC-1951-DEFLATE |
| **Dynamischer Dispatch** | `core.compress.Algorithm` | Aushandlung von `Content-Encoding`-Headern zur Laufzeit | `Algorithm.from_content_encoding` + übergeordnetes `encode`/`decode` (einschließlich `Identity`) |

## Schnellstart {#quick-start}

### Ein Gzip-Member dekodieren {#decode-a-gzip-member}

Dieses vollständige Programm dekodiert ein festes Gzip-Member und verifiziert
die Ausgabe (ausführen mit `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Ein vollständiges Gzip-Member mit den UTF-8-Bytes von "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Laufzeit-Dispatch über `Content-Encoding` und Zstd-Wörterbücher {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4-Frames vs. rohe Blöcke {#lz4-frames-vs-raw-blocks}

Verwenden Sie `Lz4.encode` / `Lz4.decode` für selbstbeschreibende gerahmte
Streams mit Block- und Inhalts-XXH32-Prüfsummen, oder `Lz4.encode_raw` /
`Lz4.decode_raw`, wenn ein umschließender Container bereits Framing und
Integritätsprüfungen bereitstellt:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Einen Codec wählen {#choosing-a-codec}

| Codec | Integritätsprüfung | Wörterbücher | Typische Anwendungsfälle |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (plus optionales Header-CRC-16) | Nein | HTTP `Content-Encoding: gzip`, `.tar.gz`-Archive, Interoperabilität mit portablen Werkzeugen. |
| `Deflate` | Keine | Nein | Rohe RFC-1951-Streams in übergeordneten Containern (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Abgelehnt (`DictionaryMismatch`) | PNG-`IDAT`-Streams und nach RFC 1950 gerahmte Nutzlasten. |
| `Brotli` | Bitstream-Validierung | Eingebettetes statisches RFC-7932-Wörterbuch | HTTP `Content-Encoding: br` für HTML-, CSS-, JavaScript- und JSON-Ressourcen. |
| `Zstd` | Optionales XXH64 (beim Dekodieren verifiziert) | Rohes Verlaufspräfix oder trainiertes RFC-8878-Wörterbuch | `.tar.zst`-Bündel, RPC-Nutzlasten, Datenbankseiten, Wörterbücher für kleine Nachrichten. |
| `Lz4` | XXH32 (gerahmter Modus) / Keine (Rohmodus) | Abgelehnt (`DictionaryMismatch`) | Latenzkritische Pipelines, IPC-/RDMA-Puffer, Log-Blöcke. |
| `Identity` | Keine | Nein | Durchleitungs-Fallback bei der Aushandlung mit demselben `max_output_bytes`-Schutz. |

## Modulaufbau {#module-layout}

| Modul | Exporte | Prüfsumme / Framing |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, `Codec`-Protokoll, freie Funktionen `encode` und `decode`. | Laufzeit-Dispatcher über alle Codecs + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Gemeinsamer DEFLATE-Codec; CRC-32 + ISIZE für gzip, Adler-32 für zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | RFC-7932-Bitstream + eingebettetes statisches Wörterbuch. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | RFC-8878-Frames, Prüfung der XXH64-Inhaltsprüfsumme, rohe & trainierte Wörterbücher. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | LZ4-Standard-/Skippable-Frames (XXH32-Block- & Inhaltsprüfsummen) + rohe Blöcke. |

## `Algorithm` und HTTP-Aushandlung {#algorithm-and-http-negotiation}

`Algorithm` besitzt sieben Varianten und implementiert `Display`, `Debug`,
`PartialEq` und `Eq`:

| Variante | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Hinweise |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Erkennt `"gzip"` (ASCII unabhängig von Groß-/Kleinschreibung) | RFC-1952-Container um DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Erkennt `"deflate"` | Rohes RFC-1951-DEFLATE (ohne Wrapper). |
| `Algorithm.Zlib` | `"deflate"` | *(explizit `Algorithm.Zlib` wählen)* | RFC-1950-zlib-Container; teilt das HTTP-Token mit `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Erkennt `"br"` | Dichter textoptimierter Codec gemäß RFC 7932. |
| `Algorithm.Zstd` | `"zstd"` | Erkennt `"zstd"` | Codec mit einstellbarem Verhältnis von Geschwindigkeit/Rate gemäß RFC 8878. |
| `Algorithm.Lz4` | `"lz4"` | Erkennt `"lz4"` | Hochgeschwindigkeits-Frame-/Block-Codec. |
| `Algorithm.Identity` | `"identity"` | Erkennt `"identity"` | Unveränderte Durchleitung. |

Unbekannte Tokens liefern `Maybe.None`. Da das HTTP-Token `"deflate"`
mehrdeutig ist, bildet `from_content_encoding` es auf rohes `Algorithm.Deflate`
ab; wählen Sie `Algorithm.Zlib` explizit, wenn die Gegenstelle zlib-Framing
verwendet.

## `Codec`-Protokoll vs. Unit-Codec-Structs {#codec-protocol-vs-unit-codec-structs}

`core.compress` definiert ein One-Shot-`Codec`-Protokoll neben freien
Funktionen für die Laufzeitauswahl:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Inhärente Methoden auf eingebauten Unit-Codec-Structs"}
Die eingebauten Codec-Unit-Typen (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`,
`Lz4`) stellen `ALGORITHM`, `encode`, `decode` und codec-spezifische
Erweiterungen als inhärente Elemente statt über `implement Codec for ...`-Blöcke
bereit. Rufen Sie sie direkt auf (etwa `Gzip.encode(...)`), wenn der
Algorithmus statisch bekannt ist, oder verwenden Sie `core.compress.encode(algo, ...)`
und `core.compress.decode(algo, ...)` für die Auswahl zur Laufzeit.
:::

## Codec-Methoden und Kompressionsstufen {#codec-methods-and-compression-levels}

Alle Encoder geben `Result<Int, CompressError>` mit der Anzahl der an `out`
angehängten Bytes zurück. Alle Decoder akzeptieren `input: &[Byte]`, ein
positives `max_output_bytes: Int` und `out: &mut List<Byte>` und geben die
Anzahl der angehängten dekodierten Bytes zurück.

| Codec | Methoden | Stufen (Standard / Fallback außerhalb des Bereichs) | Dekodierverhalten |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` gespeichert, `1..=9` Suchtiefe (Standard & Fallback `6`). | `decode` liest 1+ aufeinanderfolgende vollständige Gzip-Members; `decode_single` akzeptiert genau ein Member. Prüft Header-CRC16 (falls vorhanden), Nutzlast-CRC-32 und ISIZE. Lehnt nachgestellte Bytes einschließlich Null-Padding ab. |
| `Deflate` | `encode`, `decode` | `0` gespeichert, `1..=9` Suchtiefe (Standard & Fallback `6`). | Dekodiert einen vollständigen rohen DEFLATE-Stream (gespeicherte, Fixed-Huffman- und Dynamic-Huffman-Blöcke); lehnt nachgestellte Bytes ab. |
| `Zlib` | `encode`, `decode` | `0` gespeichert, `1..=9` Suchtiefe (Standard & Fallback `6`). | Dekodiert einen zlib-Stream und prüft CMF/FLG-Prüfbits sowie Adler-32-Trailer. Streams mit voreingestelltem Wörterbuch schlagen mit `DictionaryMismatch` fehl. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (Standard & Fallback `4`); `window_bits` `10..=24` (Standard & Fallback `22`). | Dekodiert einen vollständigen RFC-7932-Stream mit dem eingebetteten statischen Wörterbuch; lehnt Padding-Bits ungleich null am Ende sowie nachgestellte Bytes ab. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` und negative Fast-Stufen `-131072..=-1` (Standard, `0` & Fallback `3`). | Dekodiert verkettete Standard- und Skippable-Frames und verifiziert deklarierte Inhaltsgröße sowie XXH64-Prüfsumme, sofern vorhanden. Der Encoder schreibt höchstens einen Match pro komprimiertem Block und lässt die optionale Prüfsumme weg. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (Standard & Fallback `1`). | `encode` schreibt unabhängige 64-KiB-Blöcke mit Block- & Inhalts-XXH32-Prüfsummen. `decode` liest Standard- und Skippable-Frames (einschließlich abhängiger Blöcke); voreingestellte Wörterbuch-IDs schlagen mit `DictionaryMismatch` fehl. `encode_raw`/`decode_raw` arbeiten auf einem einzelnen ungerahmten Block. |

### Zstandard-Wörterbücher {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` und
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` akzeptieren entweder
ein trainiertes [RFC-8878-Wörterbuch](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(mit Magic `0xec30a437`, einer Wörterbuch-ID ungleich null, Entropietabellen
und Repeat-Offsets) oder ein rohes Verlaufspräfix:

- Trainierte Wörterbücher betten ihre ID in den Frame-Header ein; eine fehlende
  oder abweichende ID erzeugt `CompressError.DictionaryMismatch`.
- Rohe Präfixe tragen keine ID; Aufrufer müssen beim Kodieren und Dekodieren
  exakt denselben Byte-Slice übergeben.

## Schutz vor Dekompressionsbomben und transaktionale Semantik {#decompression-bomb-protection-and-transactional-semantics}

Jeder Decoder erzwingt drei Sicherheitsinvarianten:

1. **Verpflichtende positive Obergrenze:** `max_output_bytes <= 0` schlägt
   sofort mit `CompressError.OutputTooLarge { limit: max_output_bytes }` fehl.
   Die Grenze deckelt die gesamten über alle verketteten Members oder Frames
   angehängten Bytes.
2. **Transaktionale Ausgabe:** Decoder sammeln dekodierte Bytes in einem
   internen Puffer und hängen erst an `out` an, nachdem alle Framing-,
   Prüfsummen- und Nachlaufbyte-Prüfungen erfolgreich waren. Jeder Fehlschlag —
   auch bei einem zweiten Member nach einem erfolgreichen ersten — lässt die
   bestehenden Bytes in `out` unberührt.
3. **Isolierter Verlauf:** Bereits vor dem Aufruf in `out` vorhandene Bytes
   sind für LZ77-Rückwärtsreferenzen niemals sichtbar.

:::caution{title="Speicherbudgetierung und geschichtete Grenzen"}
Da Decoder die dekodierte Ausgabe vor dem Anhängen an `out` zwischenspeichern,
beträgt der Spitzenbedarf während der Dekodierung bis zum Doppelten der
dekodierten Nutzlastgröße. Begrenzen Sie vor dem Dekodieren stets die Größe
der komprimierten Eingabe, wählen Sie ein realistisches `max_output_bytes` und
lassen Sie bei komprimierten Archiven wie `.tar.gz` auf die Dekompression den
[strikten Tar-Reader](/de/docs/stdlib/archive#strict-complete-stream-reading)
samt seinen eigenen `TarReadLimits` folgen. Prüfsummen (CRC-32, Adler-32,
XXH32, XXH64) erkennen lediglich Datenverfälschung; sie authentifizieren keinen
nicht vertrauenswürdigen Absender.
:::

## Fehlertaxonomie {#error-taxonomy}

`CompressError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`:

| Variante | Öffentliche Felder / Nutzlast | Wann zurückgegeben |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Ungültiges Magic, fehlerhafter Header/Baum/Rückverweis, abgeschnittene Eingabe, Prüfsummenfehler, Padding ungleich null oder nachgestellte Bytes. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, Expansion über `max_output_bytes` hinaus oder Überlauf der Ausgabelistengröße. |
| `DictionaryMismatch` | *(keine)* | Fehlende/abweichende Zstd-Wörterbuch-ID oder gesetztes Preset-Dictionary-Flag in einem zlib- oder LZ4-Stream. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Deklarierter Fehler für einen nicht verfügbaren Algorithmus. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Deklarierter Fehler für unzureichenden Ausgabepuffer fester Größe. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Deklarierter Fehler für eine ungültige Encoder-Stufe. |
| `IoFailure` | `(Text)` | E/A-Fehler oder Größenbegrenzungs-Überlauf (beispielsweise Größenprüfungen in `Zstd.encode`). |

## Aktuelle Einschränkungen {#current-limitations}

- **Diagnose bei nativem AOT-Quellbuild von Brotli:** Unter dem Interpreter
  kodiert und dekodiert `Brotli` Referenz-Streams sauber. Das Kompilieren von
  `br_compressed` in `core/compress/mod_brotli.vr` über das LLVM-Backend kann
  `Unproven native array storage` melden; führen Sie betroffene Projekte mit
  `verum run --tier interpret` aus.
- **Gepufferte One-Shot-API:** Streaming-Adapter für `Read`/`Write` stehen
  noch nicht bereit; die Codecs arbeiten auf vollständigen In-Memory-Slices und
  `List<Byte>`-Puffern.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm`-Tokens, Groß-/Kleinschreibungs-unabhängiges Parsing und `CompressError`-Abdeckung. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — rohes DEFLATE, Multi-Member-Gzip, CRC-/ISIZE-Fehler und zlib unter dem Interpreter. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — rohe Blöcke, gerahmte Streams, Grenzen, fehlerhafte Offsets und XXH32-Prüfsummen unter dem Interpreter. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — Transformationen des statischen Wörterbuchs, Blockkontexte, Dekodiergrenzen und fehlerhafte Streams unter dem Interpreter. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — Prüfsummen, rohe/trainierte Wörterbücher, verkettete Frames, Huffman-/FSE-Dekodierung und Grenzen unter dem Interpreter. |

## Siehe auch {#see-also}

- [`core.archive`](/de/docs/stdlib/archive) — Tar-Paketierung auf Basis von `core.compress`.
- [`core.encoding`](/de/docs/stdlib/encoding) — JSON-, Base64-, Hex- und Varint-Codecs.
- [`core.net`](/de/docs/stdlib/net) — HTTP-`Content-Encoding`-Transportintegration.
