---
title: Kodierung
description: Datenkodierung und Serialisierung (JSON, CBOR, MessagePack, Base64/abgedeckte Teilmenge, Hex, PEM, JCS, JSON Pointer, Varint, DER)
status: regression-only
locale: "de"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/de/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Schicht 4.7 — Datenkodierung und Serialisierung**

Encoder und Decoder in reinem Verum für jedes Wire-Format, zu dem
Produktionscode typischerweise greift. Das Modul deckt textuelle
Kodierungen (JSON, Base64/32/58, Hex, PEM), binäre Wire-Formate (CBOR,
MessagePack, DER, Varint) sowie die für Interoperabilität entscheidenden
„kanonischen“ / „Pointer“-Unterformate darauf ab.

## Untermodule {#submodules}

| Untermodul | Zweck | Referenz |
|------------|-------|----------|
| `encoding.json` | JSON-Parsing in `JsonValue` und Serialisierung | RFC 8259 |
| `encoding.value` | Konvertierung zwischen JSON und dem gemeinsamen `Value`-Typ | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (signaturdeterministisch) | RFC 8785 |
| `encoding.json_pointer` | Pfadsyntax zum Nachschlagen von JSON-Teilwerten | RFC 6901 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Binärer MessagePack-Encoder/-Decoder | spec.md |
| `encoding.base64` | Base64 (+ URL-sichere Variante) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (Groß-/Kleinschreibung ignoriert, Prüfung der Trailing-Bits) | RFC 4648 §6 |
| `encoding.base58` | Base58 im Bitcoin-Stil + Base58Check | Satoshi |
| `encoding.hex` | Kleinbuchstaben-Hex-Encoder + -Decoder | RFC 4648 §8 |
| `encoding.pem` | Textueller PEM-Umschlag für DER-Blobs | RFC 7468 |
| `encoding.varint` | 1–9-Byte-Varints im SQLite-Stil | sqlite.org |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

Zwei verwandte Varint-Kodierungen liegen in der Stdlib direkt bei den
Wire-Formaten, die sie benötigen, und werden hier nicht dupliziert:
**LEB128** liegt unter `core.protobuf.wire` (Protocol-Buffers-Stil,
Little-Endian) und **QUIC-Varint** liegt unter `core.net.http3.frame`
(1/2/4/8-Byte-Längenpräfix, RFC 9000 §16).

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implementiert `PartialEq`. Arrays werden Element für Element
in Reihenfolge verglichen. Objekte vergleichen ihre Schlüssel und die
zugehörigen Werte unabhängig von der Einfügereihenfolge. Zeichenketten
werden anhand ihres Unicode-Inhalts verglichen. Die JSON-Patch-Operation
`test` verwendet denselben Vergleich. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` und `JsonFloat` gelten als gleich, wenn sie dieselbe Zahl
darstellen. Zum Beispiel unterscheidet sich die Ganzzahl
`9007199254740993` vom `binary64`-Wert `9007199254740992.0`. Ein direkt
konstruiertes `JsonFloat(Float.nan())` ist ungleich zu sich selbst, auch
innerhalb eines Arrays oder Objekts. Generischer Code, der JSON-Werte
vergleicht, kann `PartialEq` voraussetzen.

`parse` liest ein vollständiges Dokument und lehnt nachfolgenden Inhalt,
Kommentare, abschließende Kommas und einfach angeführte Zeichenketten ab.
Wiederholte Objektschlüssel behalten den letzten Wert. `decode` ist ein
Alias für `parse`; `encode` ist ein Alias für `stringify`.

`parse_strict` ergänzt ein vom Aufrufer vorgegebenes Byte-Limit und lehnt
wiederholte dekodierte Schlüssel mit `DuplicateKey` ab, einschließlich
Schreibweisen wie `"name"` und `"\u006eame"` im selben Objekt. Diese Regel
gilt auch für verschachtelte Objekte; derselbe Schlüssel in getrennten
Objekten ist erlaubt. Das Limit zählt die gesamte UTF-8-Quelle
einschließlich Leerzeichen und Escape-Sequenzen, bevor JSON-Zeichenketten
oder -Container konstruiert werden. Ein zu großes Dokument gibt
`DocumentTooLarge` zurück; ein negatives Limit gibt `InvalidLimit` zurück.
Ein Limit von null lässt kein nichtleeres Dokument zu.

Beide Voll-Dokument-Parser behalten die Verschachtelungs-, Zeichenketten-
und Sammlungs-Limits des Parsers bei. `parse_value` liest einen Wert
und erlaubt nachfolgenden Inhalt, gibt jedoch weder die verbleibende
Eingabe noch einen Offset zurück. Es ist kein inkrementeller Event-Parser.

Das Parsen erzeugt einen besessenen Wertbaum. Zeichenketten verwenden
`Text`-Speicher; Arrays und Objekte verwenden `List`- und `Map`-Speicher.
Der Parser bietet keine Zero-Allocation-Garantie. Sein Ergebnis ist immer
`JsonValue`: eine Record-Annotation oder `@derive(Deserialize)` ändert
den Rückgabetyp des Parsers nicht. Siehe das
[JSON-Kochbuch](/de/docs/cookbook/json) für explizite Feldvalidierung.

`decode_bytes` konstruiert Text mit `Text.from_utf8_lossy`, bevor
`parse` aufgerufen wird. Wenn ungültiges UTF-8 abgelehnt werden muss,
validieren Sie die Bytes mit `Text.from_utf8` und behandeln diesen Fehler,
bevor Sie `parse_strict` aufrufen.

`stringify` erstellt eine kompakte Ausgabe in einem `Text`;
`stringify_pretty` verwendet eine feste Einrückung von zwei Leerzeichen.
Beide akzeptieren weder eine Writer-Senke noch Formatierungsoptionen.
Objektmitglieder folgen der Iterationsreihenfolge der Map ohne kanonische
Schlüsselsortierung. Prüfen Sie Gleitkommawerte vor der Serialisierung
auf Endlichkeit; der Serialisierer gibt `Text` ohne Validierungsfehler-Ergebnis
zurück.

`JsonError` stellt `kind`, `message`, `line`, `column` und `byte_offset`
bereit. Zeilen und Spalten des Parsers beginnen bei eins. Eine Spalte
zählt UTF-8-Bytes seit Beginn ihrer Zeile. Der Byte-Offset beginnt bei
null und zählt ab dem Beginn der gesamten Eingabe. Eine Diagnose für
einen doppelten Schlüssel verweist auf das öffnende Anführungszeichen des
wiederholten Schlüssels. Ein Fehler am Ende der Eingabe kann einen Offset
gleich der Eingabelänge haben.

Aufrufer können diese Diagnose-Records konstruieren und aktualisieren.
Feldvalidierungen auf Anwendungsebene können eigene Diagnosen für ihre
Regeln verwenden. Die öffentlichen Signaturen und das Parser-Verhalten
sind in [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)
definiert.

## `value` {#value}

`from_json(&json)` konvertiert JSON-Objekte in `VMap`-Einträge in der
Iterationsreihenfolge der Quell-Map. Verschachtelte Objekte und Arrays
behalten ihren Inhalt. `to_json(&value)` gibt ein `Result` zurück und
meldet einen Konvertierungsfehler für Bytes, UUIDs, `decimal128`-Werte,
Zeitstempel und Erweiterungswerte.

Wenn eine `VMap` einen Objektnamen wiederholt, gibt `to_json`
`CeDuplicateMapKey(name)` zurück. Die JSONB-Funktion `encode_value`
trägt diesen Fehler in `JbeBadValue`. `to_json_lossy` behält für jeden
wiederholten Namen den letzten Wert. `to_json_lossy(&value)` stellt
Zeitstempel als ganzzahlige Millisekunden dar. Binärdaten schreibt es als
Kleinbuchstaben-Hexadezimal mit dem Präfix `bytes:`, `uuid:`, `decimal:`
oder `ext(tag):`. Zum Beispiel erzeugen die Bytes
`[0_u8, 15_u8, 160_u8, 255_u8]` die JSON-Zeichenkette `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-sicheres Alphabet
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Der Standard-Encoder gibt `=`-Padding aus. Die URL-sichere Variante
verwendet `-_` statt `+/` und lässt Padding weg (webtauglich).

### Kanonizität {#canonicality}

Beide Decoder erzwingen die Trailing-Bits-Regel nach RFC 4648 §3.5:
ungenutzte niederwertige Bits des letzten Zeichens müssen null sein.
Beide lehnen außerdem nicht-kanonische Padding-Formen ab — mehrere
verschiedene Eingaben, die zu denselben Bytes dekodiert werden, bilden
eine Manipulationsfläche für Gleichheitsprüfungen bei JWT /
Capability-Tokens, weshalb die Decoder nicht-kanonisches Padding als
`Base64Error.InvalidPadding` behandeln:

| `n % 4` | Standard `decode` | URL-sicher `decode_url` |
|---------|-------------------|-------------------------|
| 0 | akzeptiert (voller Block) | akzeptiert |
| 1 | `InvalidLength` | `InvalidLength` (überhängendes Ende) |
| 2 | erfordert `==` (`AABB==`); lehnt `AA` ab | akzeptiert `AA` (ohne Padding) **oder** `AA==`; lehnt `AA=` (Zwischenform) ab |
| 3 | erfordert `=` (`AAA=`); lehnt `AAA` ab | akzeptiert `AAA` (ohne Padding) **oder** `AAA=`; lehnt `AAA==` ab |

URL-sichere Eingaben, die Formen mischen (z. B. `AA`, `AA=`, `AA==`, die
alle zum selben Byte dekodieren), werden nun mit `InvalidPadding`
abgelehnt, sobald irgendein Padding vorhanden ist — zuvor akzeptierte der
URL-sichere Decoder alle drei.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // Kleinbuchstaben
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decoder unabhängig von Groß-/Kleinschreibung, Kleinbuchstaben-Encoder
(entspricht RFC 4648 §8).

## `varint` — SQLite-Stil {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-Endian-Form mit 1–9 Bytes, wie sie im gesamten SQLite-Dateiformat
verwendet wird (siehe
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
unter „Varint“). Die Bytes 1–8 tragen 7 Datenbits + ein Fortsetzungsbit im
MSB; Byte 9 (falls vorhanden) enthält die verbleibenden 8 Bits ohne
Fortsetzungsbit. Der vollständige vorzeichenbehaftete `i64`-Bereich wird
abgedeckt — negative Werte verwenden die 9-Byte-Form, da ihr oberstes Bit
immer gesetzt ist, anders als LEB128, das zuerst ein Zig-Zag durchführt.

Fehler (`VarintErrorKind`):

| Art | Wann |
|-----|------|
| `Truncated` | Eingabepuffer endet mitten im Varint oder vor Byte 9 |
| `Overflow` | Reserviert für zukünftige Erweiterungen; keine `i64`-Eingabe löst ihn aus |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` erfordert eindeutige JSON-Mitgliedsnamen. Ein
wiederholter Schlüssel wird auch dann abgelehnt, wenn eine Schreibweise
eine Unicode-Escape-Sequenz verwendet. Kanonische Objekte sortieren ihre
Mitgliedsnamen nach UTF-16-Codeeinheiten, einschließlich verschachtelter
Objekte.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Die deterministische JSON-Serialisierung, die Signatur-Workflows
benötigen — byte-identische Ausgabe unabhängig von der Einfügereihenfolge
der Map-Schlüssel, sodass Signierer und Prüfer dieselbe Eingabe erzeugen.

| Regel | §   | Wirkung |
| ----- | --- | ------- |
| Schlüssel nach UTF-16-Codeeinheit sortiert | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Keine Leerzeichen | 3.2.4 | kompakte Form |
| Ganzzahlwertige Floats fallen zusammen | 3.2.2.1 | `1.0` → `1` |
| Minimale String-Escapes | 3.2.1 | nur `"`, `\`, U+0000..U+001F |

Verwendet von JWS-on-JSON, W3C Verifiable Credentials, DIDs,
Matrix-Raumereignissen und signierten Build-Manifesten.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Zeichen der Astralebene (U+10000+) werden vor dem Vergleich in
UTF-16-Surrogatpaare dekodiert, sodass die Sortierreihenfolge der von
anderen JCS-Implementierungen verwendeten `JSON.stringify(sorted)`-Form
entspricht. `NaN`- / ±Inf-Werte geben `UnsupportedValue` zurück — JSON
kann sie nicht darstellen.


## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Pfadsyntax zur Referenzierung eines bestimmten Teilwerts innerhalb eines
JSON-Dokuments. Der Baustein hinter JSON Patch (RFC 6902), OpenAPI
`$ref`, JSON-Schema-Traversierung und operationalen CRDT-Transformationen.

| Token | Beispiel | Bedeutung |
| ----- | -------- | --------- |
| `""` | Wurzel | gesamtes Dokument |
| `"/foo"` | `document["foo"]` | Eigenschaft nach Name |
| `"/foo/0"` | `document["foo"][0]` | Array-Index |
| `"/a~1b"` | `document["a/b"]` | `/` maskiert |
| `"/m~0n"` | `document["m~n"]` | `~` maskiert |

Builder-API für die programmatische Konstruktion:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` gibt `Maybe.Some(Int)` für beide CBOR-Ganzzahl-Haupttypen
zurück, sofern der dekodierte Wert in `Int` passt. Andere Werttypen und
Ganzzahlen außerhalb des Bereichs geben `Maybe.None` zurück. Eine
Payload einer negativen Ganzzahl mit Wert null repräsentiert −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Kompaktes, selbstbeschreibendes Binärformat, das von COSE (RFC 9052),
CWT (RFC 8392), WebAuthn-Attestierung, IoT- / CoAP-Nutzlasten und
Verums eigenem Stdlib-Disk-Cache-Header verwendet wird.

Typabdeckung: vorzeichenlose/negative Ganzzahlen, Byte-Strings,
Text-Strings, Arrays, Maps, getaggte Werte, Bool/Null/Undefined sowie
Gleitkommazahlen mit halber/einfacher/doppelter Genauigkeit. Der Decoder
akzeptiert Formen mit fester und unbestimmter Länge; der Encoder gibt
nur Formen mit fester Länge aus (gemäß Empfehlung §4.1). f16/f32-Nutzlasten
werden über bitgenaue manuelle Konvertierung auf f64 erweitert — keine
Abhängigkeit von einem Float-Cast-Intrinsic.

Ein fehlerhafter Text-String gibt `CborError.InvalidUtf8` zurück. Jeder
Chunk eines Text-Strings unbestimmter Länge muss vollständige
Unicode-Skalare enthalten. Das Aufteilen der Bytes eines Skalars auf
mehrere Chunks gibt ebenfalls diesen Fehler zurück.

`encode_canonical` sortiert Map-Schlüssel für deterministisches Signieren
lexikographisch nach ihren kodierten Bytes (die von COSE geforderte Form).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Binäre Alternative zu JSON, verwendet von Redis RESP3, Pinterests
MySQL-Adapter, PyPy sowie Erlang-/Ruby-/Python-Msgpack-Bibliotheken.
Volle Typabdeckung: nil / bool / int (`u64`- / `i64`-Bereich mit
kleinstmöglicher Containerkodierung) / float32 / float64 / str / bin /
array / map / ext. Der Encoder wählt automatisch die kompakteste
Wire-Form für jeden Wert; der Decoder behandelt jede feste sowie
8/16/32-Längenvariante.

Verschachtelung ist durch `MAX_MSGPACK_NESTING = 128` abgesichert;
pathologische Eingaben geben `NestingTooDeep` zurück, statt den Stack
überlaufen zu lassen. Nachfolgende Bytes nach einem vollständigen Wert
geben `TrailingBytes` zurück — kein stilles Teil-Parsing.

Das Dekodieren einer fehlerhaften String-Nutzlast gibt
`MsgPackError.InvalidUtf8` zurück. Binäre Nutzlasten bewahren beliebige
Bytes, einschließlich `0xFF`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 Standard-Alphabet
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex-Alphabet
};
```

Standard-Alphabet `A-Z` + `2-7`, beim Dekodieren unabhängig von
Groß-/Kleinschreibung, mit `=` auf ein Vielfaches von 8 Zeichen
aufgefüllt. Das ExtendedHex-Alphabet `0-9` + `A-V` (verwendet für
gehashte NSEC3-Besitzernamen) bewahrt die Sortierreihenfolge der
zugrundeliegenden Bytes.

### Kanonizität {#canonicality-1}

Trailing-Bits-Validierung: ungenutzte niederwertige Bits des letzten
Quintetts MÜSSEN null sein (ungleich null → `TrailingBits`). Darüber
hinaus lehnen die Decoder nicht-kanonische Padding-Anzahlen ab. RFC 4648
§6 legt `pad ∈ {0, 1, 3, 4, 6}` fest (für 5 / 4 / 3 / 2 / 1 kodierte
Bytes); andere Anzahlen würden es einem Angreifer erlauben, durch
Umschalten der ungenutzten eigentlichen Zeichen mehrere verschiedene
Kodierungen desselben TOTP-Geheimnisses oder derselben Onion-Adresse zu
fälschen. Die Decoder melden solche Fälle als
`Base32Error.InvalidLength(pad)`:

| Padding | Gültig | Kodierte Bytes |
|---------|--------|----------------|
| 0 | ja | 5 (voller Block) |
| 1 | ja | 4 |
| 2 | **nein** | nicht-kanonisch |
| 3 | ja | 3 |
| 4 | ja | 2 |
| 5 | **nein** | nicht-kanonisch |
| 6 | ja | 1 |
| 7, 8 | **nein** | nicht-kanonisch |

`decode_no_pad` / `decode_hex_no_pad` akzeptieren Eingaben im
QR-Code-Stil ohne Padding — verwendet für das Teilen von
TOTP-Geheimnissen (Google Authenticator). Das synthetisierte Padding
landet stets in der kanonischen Menge, sodass dieselbe Prüfung greift.

## `base58` — Bitcoin-Stil {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(lässt `0`, `O`, `I`, `l` weg, um Verwechslungen durch Menschen beim
Kopieren und Einfügen zu vermeiden). Führende Null-Bytes werden auf
führende `1`en abgebildet (die klassische Bitcoin-Regel).
`encode_check` / `decode_check` hängen ein 4-Byte-Double-SHA256-Suffix
an — ein gekipptes Zeichen hat die Wahrscheinlichkeit $2^{-32}$, die
Prüfung zu bestehen.

Verwendet für klassische Bitcoin-Adressen (P2PKH / P2SH), öffentliche
Solana-Schlüssel, Stellar StrKey, IPFS-v0-CIDs und Monero-Unteradressen.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` kodiert und dekodiert beschriftete Blöcke. Jeder
`PemBlock` stellt sein Label und seine dekodierten Bytes bereit.
`encode_block` und `encode_bundle` umbrechen Base64 bei 64 Zeichen.

`decode_all` validiert das Bündel und gibt jeden Block in
Eingabereihenfolge zurück. `decode_one` validiert das Bündel ebenfalls
und gibt seinen ersten Block zurück. Für inkrementelles Lesen erstellen
Sie einen `PemReader` mit `PemReader.new(&text)`. Jeder Aufruf von
`next_block()` liefert einen Block, das Ende der Eingabe oder einen
`PemError`. Der Reader überspringt Präambel-Text und prüft beim Lesen
jedes Blocks übereinstimmende Labels, Base64-Daten und Größenlimits.

## `der` {#der}

`DerReader.peek_tag()` gibt das nächste ASN.1-Tag zurück und behält den
Cursor bei. `read_tag_length()` gibt das Tag sowie die Nutzlastlänge
zurück und rückt bis zum ersten Nutzlast-Byte vor. Ein `Tag`-Literal hat
drei öffentliche Felder. Sein `class_` hält eine `TagClass`,
`constructed` ist das Constructed-Bit, und `number` ist die dekodierte
`UInt32`-Tagnummer.

`DerReader.new(input)` kopiert den Eingabe-Slice in eine besessene
Byte-Liste. Verwenden Sie `position()`, um den aktuellen Byte-Offset des
Readers abzulesen. Ein Parser in einem anderen Modul kann einen
`DerError`-Record mit `kind`, `position` und `message` konstruieren und
diese Felder auslesen, wenn ein Decoder einen Fehler zurückgibt.

`read_utc_time()` und `read_generalized_time()` prüfen das
gregorianische Datum, die Tageszeit und die abschließende UTC-Markierung.
Eine geparste `DerTime` stellt `unix_seconds()` bereit. UTCTime-Jahre
50 bis einschließlich 99 beziehen sich auf 1950–1999, und Jahre 00 bis
einschließlich 49 beziehen sich auf 2000–2049. Daten vor 1970 erzeugen
negative Unix-Zeitstempel. X.509-Aufrufer können
`CertValidity.unix_bounds()` verwenden, um beide inklusiven Endpunkte
auszulesen.

`DerReader.skip_element()` konsumiert ein vollständiges Tag, Länge und
Nutzlast. Ein abgeschnittenes Element gibt einen `DerError` zurück. Ein
dekodierter `BitString` besitzt eine `into_parts()`-Methode, die seine
Bytes und die Anzahl ungenutzter Bits im letzten Byte zurückgibt.

## Beispiel — JSON-Round-Trip {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Beispiel — Bearer-Token-Kodierung {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
