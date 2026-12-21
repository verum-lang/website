---
title: "core.compress — Komprimierungs-Codecs"
description: "Gzip-, rohe DEFLATE-, zlib-, LZ4-, Brotli- und Zstd-Komprimierung, begrenzte Dekodierung und Codec-Auswahl."
status: regression-only
locale: "de"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/de/docs/stdlib/compress"
---

# `core.compress` — Komprimierungs-Codecs {#core-compress-compression-codecs}

Gzip, rohes DEFLATE, zlib, LZ4, Brotli und Zstd stellen Encoder und begrenzte
Decoder bereit, die in Verum geschrieben sind. `Identity` kopiert Bytes ohne
Komprimierung.

## Ein Gzip-Member dekodieren {#decode-one-gzip-member}

Dieses vollständige Programm dekodiert ein festes Gzip-Member und verifiziert
dessen Ausgabe. Führen Sie es in einem Projekt mit `verum run --tier interpret`
aus.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Ein vollständiges Gzip-Member mit den UTF-8-Bytes von "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

Das Beispiel verifiziert die Interpreter-Ausführung. Es belegt keine native
AOT-Unterstützung für jede Komprimierungsoperation.

## Dekodierungsvertrag {#decoding-contract}

Die folgenden Dekodierungsmethoden nehmen `input: &[Byte]`, ein positives
`max_output_bytes: Int` und `out: &mut List<Byte>` entgegen. Sie geben
`Result<Int, CompressError>` mit der Anzahl der im Erfolgsfall angehängten
Bytes zurück.

| Methode | Akzeptierte Eingabe |
|---|---|
| `Gzip.decode` | Ein oder mehrere aufeinanderfolgende vollständige Gzip-Members. |
| `Gzip.decode_single` | Genau ein vollständiges Gzip-Member. |
| `Deflate.decode` | Ein vollständiger roher DEFLATE-Stream ohne Container. |
| `Zlib.decode` | Ein einzelner zlib-Stream mit gültigem Fenster, Header und Adler-32-Prüfsumme. |
| `Lz4.decode` | Vollständige LZ4-Frames, einschließlich überspringbarer Frames und abhängiger Blöcke. |
| `Lz4.decode_raw` | Ein einzelner roher LZ4-Block. |
| `Brotli.decode` | Genau ein vollständiger Brotli-Stream. |
| `Zstd.decode` | Vollständige Zstandard-Frames, einschließlich verketteter und überspringbarer Frames. |
| `Zstd.decode_with_dict` | Zstandard-Frames mit gemeinsamem Verlaufspräfix oder trainiertem Wörterbuch. |

Das Limit gilt für die Summe der Bytes, die über alle Members oder Frames
hinweg angehängt werden. Bereits vorhandene Ausgabebytes bleiben erhalten. Ein
Fehlschlag lässt `out` unverändert, auch wenn ein späteres Member fehlschlägt,
nachdem ein früheres Member korrekt dekodiert wurde. Der Decoder stellt seine
Ausgabe bereit, bevor er sie anhängt; budgetieren Sie Speicher daher sowohl für
den dekodierten Puffer als auch für das Ziel, statt die API als
Streaming-Reader zu behandeln.

Die Gzip-Dekodierung validiert Header, optionale Headerfelder, die
Header-CRC sofern vorhanden, die Payload-CRC32 und ISIZE. DEFLATE unterstützt
gespeicherte, Fixed-Huffman- und Dynamic-Huffman-Blöcke. Ungültige Codebäume,
reservierte Symbole, unmögliche Rückwärtsreferenzen und abgeschnittene Eingaben
werden zurückgewiesen. Nachlaufende Bytes, einschließlich Null-Padding, werden
zurückgewiesen; `decode_single` weist außerdem ein zweites Gzip-Member zurück.
CRC- und Längenprüfungen erkennen Beschädigungen. Sie authentifizieren den
Absender nicht.

## Brotli-Streams {#brotli-streams}

Verwenden Sie `Algorithm.Brotli` für HTTP-Inhalte, die mit `br` kodiert sind.
Der Decoder nutzt das
[statische RFC-7932-Wörterbuch](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)
automatisch. Rückwärtsreferenzen können innerhalb des Stream-Fensters
Meta-Block-Grenzen überschreiten. Bytes, die sich bereits in `out` befinden,
gelangen niemals in diesen Verlauf.

Das Limit `max_output_bytes` begrenzt die kombinierte Ausgabe aller
Meta-Blöcke. `Brotli.decode` prüft das abschließende Padding, bevor Bytes
angehängt werden. Abschneiden, von null verschiedene Padding-Bits sowie
nachlaufende Daten, einschließlich eines zweiten Streams, erzeugen
`CorruptInput`. Im Fehlerfall behält `out` seinen ursprünglichen Inhalt.

Der Interpreter kann Streams der Brotli-Referenzwerkzeuge lesen und Streams
schreiben, die diese dekodieren können. Beim Kompilieren des Decoders aus dem
Quellcode kann das LLVM-Backend `Unproven native array storage` für einen
gepackten Array-Lesezugriff in
[`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr)
melden. Falls diese Diagnose auftritt, führen Sie das Projekt mit
`verum run --tier interpret` aus.

## Zstandard-Frames und Wörterbücher {#zstandard-frames-and-dictionaries}

Verwenden Sie `Algorithm.Zstd` für gewöhnliche Frames. Der Decoder akzeptiert
rohe, wiederholte Byte- und komprimierte Blöcke. Er prüft deklarierte
Inhaltsgrößen und verifiziert die unteren 32 Bits der XXH64-Prüfsumme, sofern
vorhanden. Jeder Frame beginnt mit frischem Verlauf. Der vorherige Inhalt
des Ziels kann keine Rückwärtsreferenz bedienen.

Für Wörterbuch-Komprimierung rufen Sie
`Zstd.encode_with_dict(input, dict, level, out)` und
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` auf. Übergeben Sie
auf beiden Seiten dasselbe Byte-Slice als `dict`. Ein trainiertes
[Zstandard-Wörterbuch](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
enthält eine Kennung, Entropietabellen und anfängliche Match-Distanzen. Wenn
ein Frame eine Wörterbuchkennung ungleich null angibt, erzeugt eine fehlende
oder abweichende Kennung `DictionaryMismatch`. Roher Verlauf hat keine Kennung.
Verfolgen Sie das korrekte Präfix separat nach, da der Decoder ein anderes
rohes Präfix nicht zuverlässig erkennen kann.

## Limits und Fehler {#limits-and-errors}

Begrenzen Sie komprimierte Eingaben vor dem Aufruf eines Decoders und wählen
Sie ein realistisches Ausgabebudget für die Anwendung. Ein positives
Expansionslimit ersetzt keine Limits für eingehende Anfragegrößen,
gleichzeitige Anfragen oder das Format innerhalb der dekodierten Bytes. Für ein
Gzip-komprimiertes Tar-Archiv dekodieren Sie zuerst und rufen dann den
[strikten Tar-Reader](/de/docs/stdlib/archive#strict-complete-stream-reading)
mit seiner eigenen Ressourcenrichtlinie auf.

| Fehler | Bedeutung |
|---|---|
| `CorruptInput(Text)` | Ungültiges Framing, Abschneiden, Prüfsumme oder komprimierte Daten. |
| `OutputTooLarge { limit }` | Nichtpositives Ausgabelimit oder Expansion über das Budget hinaus. |
| `UnsupportedAlgorithm(Algorithm)` | Deklarierter Fehler für einen nicht verfügbaren Algorithmus. |
| `BufferTooSmall { need, have }` | Deklarierter Fehler für unzureichenden festen Ausgabespeicher. |
| `InvalidLevel { algo, level }` | Deklarierter Fehler für eine ungültige Encoder-Stufe. |
| `DictionaryMismatch` | Ein inkompatibles oder nicht verfügbares Wörterbuch. |
| `IoFailure(Text)` | Träger für E/A-Fehler oder Größenüberlauf (z. B. Größenprüfungen in `Zstd.encode`). |

Die zlib- und LZ4-Schnittstellen akzeptieren kein voreingestelltes Wörterbuch.
Streams, die eines deklarieren, schlagen mit `DictionaryMismatch` fehl.

## Komprimierungsstufe wählen {#choose-a-compression-level}

Für `Gzip.encode`, `Deflate.encode` und `Zlib.encode` speichert Stufe 0 Blöcke
ohne Komprimierung. Die Stufen 1 bis 9 legen die Suchtiefe für wiederholte
Sequenzen fest. Der Encoder schreibt gespeicherte oder Fixed-Huffman-Blöcke.
Eine Stufe außerhalb des Bereichs wählt 6.

`Lz4.encode` schreibt unabhängige Blöcke bis zu 64 KiB mit Block- und
Inhaltsprüfsummen. Die Stufen 1 bis 12 steuern den Suchaufwand. Andere Werte
wählen Stufe 1. Verwenden Sie `Lz4.encode_raw`, wenn das umgebende Format
bereits Framing liefert und der Reader einen einzelnen Block erwartet.

`Brotli.encode` akzeptiert die Stufen 0 bis 11 und verwendet ein 22-Bit-Fenster.
Höhere Stufen erlauben eine größere Suchtabelle und kürzere Matches. Eine
Stufe außerhalb des Bereichs wählt 4. Verwenden Sie
`Brotli.encode_with(input, level, window_bits, out)`, um das Fenster auf 10
bis 24 Bits zu setzen. Andere Fenstereinstellungen wählen 22.

`Zstd.encode` verwendet rohe Blöcke, Läufe eines wiederholten Bytes und Matches
gegen frühere Bytes. Es schreibt höchstens ein Match pro komprimiertem Block.
Die Stufen 1–5 und 6–22 wählen zwei Suchtabellengrößen. Negative Stufen bis hinab
zu −131072 wählen eine kleinere Tabelle mit einer auf 64 Bytes begrenzten
Suchschrittweite. Stufe 0 und Werte außerhalb dieses Bereichs wählen Stufe 3.
Der Encoder lässt die optionale Inhaltsprüfsumme weg. Stufennummern
implizieren nicht dasselbe Komprimierungsverhältnis wie bei anderen Encodern.

## Modulaufbau {#module-layout}

| Modul | Typen und Operationen |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Gemeinsamer DEFLATE-Encoder und -Decoder mit Gzip- und zlib-Framing. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` und `Brotli.decode`. |
| `core.compress.mod_zstd` | Zstandard-Frames, roher Verlauf und trainierte Wörterbücher. |
| `core.compress.mod_lz4` | LZ4-Frames und rohe Blöcke. |

Die Verum-Implementierungen verwenden CRC32 für Gzip, Adler-32 für zlib,
XXH32 für LZ4 und XXH64 für Zstandard-Frames. Prüfen Sie die Abhängigkeiten
jeder nativen Binärdatei separat.

## Algorithmusauswahl {#algorithm-selection}

`Algorithm` enthält `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` und
`Identity`. `content_encoding()` liefert ein HTTP-Token;
`Algorithm.from_content_encoding(&Text)` parst Tokens ohne Berücksichtigung der
Groß-/Kleinschreibung und gibt bei einem unbekannten Token `Maybe.None` zurück.

| Algorithmus | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

Die Hilfsfunktion bildet das mehrdeutige `deflate`-Token auf rohes `Deflate`
ab. Wenn ein Protokoll zlib-Framing erfordert, wählen Sie explizit
`Algorithm.Zlib`.

## Protokoll und Dispatch {#protocol-and-dispatch}

`Codec` deklariert eine assoziierte Konstante `ALGORITHM` sowie die Methoden
`encode` und `decode`. Das Kodieren nimmt eine Stufe entgegen; das Dekodieren
nimmt ein Ausgabelimit entgegen. Beide akzeptieren ein Byte-Slice und eine
mutable Ausgabeliste und geben die Anzahl der angehängten Bytes über
`Result<Int, CompressError>` zurück. Die eingebauten Codec-Unit-Typen (`Gzip`,
`Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) stellen `ALGORITHM`, `encode` und
`decode` als inhärente Elemente statt über `implement Codec for ...`-Blöcke
bereit.

Übergeben Sie einen `Algorithm` an die freien Funktionen `encode` und `decode`,
um einen Codec zur Laufzeit auszuwählen. Mit `Algorithm.Identity` hängen beide
Funktionen die Eingabebytes an das vorhandene Ziel an. Das Dekodieren erfordert
ein positives Limit. Überschreitet die Eingabe dieses Limit, matchen Sie auf
`CompressError.OutputTooLarge { limit }`, um das übergebene Limit auszulesen.
Das Ziel enthält weiterhin exakt seine vorherigen Bytes.

## Siehe auch {#see-also}

- [Archivpaketierung](/de/docs/stdlib/archive) — benannte Einträge innerhalb dekodierter Bytes.
- [Kodierungsformate](/de/docs/stdlib/encoding) — Datendarstellung, einschließlich JSON und Base64.
- [Netzwerk](/de/docs/stdlib/net) — HTTP-Integrationen und Transport.
- [Decoder-Implementierung](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
