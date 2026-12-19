---
title: encoding
description: "Datenkodierung und Serialisierung (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, Hex, PEM, JCS, JSON Pointer, JSON Patch, Varint, DER)"
status: regression-only
locale: "de"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/de/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Schicht 4.7 — Datenkodierung und Serialisierung**

Reine Verum-Encoder und -Decoder für jedes Wire-Format, zu dem
Produktivcode typischerweise greift. Das Modul deckt textuelle Kodierungen
(JSON, Base64/32/58, Hex, PEM), binäre Wire-Formate (CBOR,
MessagePack, DER, Varint) sowie die darauf aufbauenden, für die
Interoperabilität entscheidenden „kanonischen“ / „Pointer“-Unterformate ab.

## Untermodule {#submodules}

| Untermodul | Zweck | Referenz |
|-----------|---------|-----------|
| `encoding.json` | JSON-Parsing in `JsonValue` und Serialisierung | RFC 8259 |
| `encoding.jsonb` | Binärer JSON-Umschlag mit Versionspräfix | `core.encoding.jsonb` |
| `encoding.value` | Konvertierung zwischen JSON und dem gemeinsamen `Value`-Typ | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (signatur-deterministisch) | RFC 8785 |
| `encoding.json_pointer` | Pfadsyntax für das Nachschlagen von JSON-Unterwerten | RFC 6901 |
| `encoding.json_patch` | JSON-Patch-Dokumenttransformationen | RFC 6902 |
| `encoding.bson` | Binärer JSON-Dokument-Codec | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Binärer MessagePack-Encoder/-Decoder | spec.md |
| `encoding.base64` | Base64 (+ URL-sichere Variante) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (Groß-/Kleinschreibung ignoriert, Prüfung der Restbits) | RFC 4648 §6 |
| `encoding.base58` | Base58 im Bitcoin-Stil + Base58Check | Satoshi |
| `encoding.hex` | Hex-Encoder in Kleinbuchstaben + Decoder | RFC 4648 §8 |
| `encoding.pem` | Textueller PEM-Umschlag für DER-Blobs | RFC 7468 |
| `encoding.varint` | 1–9-Byte-Varints nach SQLite-Art und 1/2/4/8-Byte-QUIC-Varints | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128** (nach Protocol-Buffers-Art, Little-Endian) liegt bei seinem
Wire-Format unter `core.protobuf.wire`, anstatt hier dupliziert zu werden.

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

`JsonValue` implementiert `PartialEq`. Arrays vergleichen Element für Element in
ihrer Reihenfolge. Objekte vergleichen ihre Schlüssel und zugehörigen Werte,
unabhängig von der Einfügereihenfolge. Zeichenketten vergleichen anhand ihres
Unicode-Inhalts. Die `test`-Operation von JSON Patch verwendet denselben
Vergleich. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` und `JsonFloat` gelten als gleich, wenn sie dieselbe Zahl
repräsentieren. Zum Beispiel unterscheidet sich die Ganzzahl `9007199254740993`
vom binary64-Wert `9007199254740992.0`. Ein direkt konstruiertes
`JsonFloat(Float.nan())` ist ungleich zu sich selbst, auch innerhalb eines Arrays
oder Objekts. Generischer Code, der JSON-Werte vergleicht, kann `PartialEq`
voraussetzen.

`parse` liest ein vollständiges Dokument und weist nachfolgenden Inhalt,
Kommentare, abschließende Kommata und einfach angeführte Zeichenketten ab. Bei
wiederholten Objektschlüsseln bleibt der letzte Wert erhalten. `decode` ist ein
Alias für `parse`; `encode` ist ein Alias für `stringify`.

`parse_strict` fügt ein vom Aufrufer vorgegebenes Byte-Limit hinzu und weist
wiederholte dekodierte Schlüssel mit `DuplicateKey` ab, einschließlich
Schreibweisen wie `"name"` und `"\u006eame"` im selben Objekt. Diese Regel gilt
auch für verschachtelte Objekte; derselbe Schlüssel in getrennten Objekten ist
zulässig. Das Limit zählt den gesamten UTF-8-Quelltext einschließlich Leerraum
und Escape-Sequenzen, bevor JSON-Zeichenketten oder -Container konstruiert
werden. Ein zu großes Dokument liefert `DocumentTooLarge`; ein negatives Limit
liefert `InvalidLimit`. Ein Limit von null lässt kein nicht-leeres Dokument zu.

Beide Gesamtdokument-Parser behalten die Verschachtelungs-, Zeichenketten- und
Sammlungsgrenzen des Parsers bei. `parse_value` liest einen einzelnen Wert und
erlaubt nachfolgenden Inhalt, gibt aber weder die verbleibende Eingabe noch
einen Offset zurück. Es handelt sich nicht um einen inkrementellen Event-Parser.

Das Parsing erzeugt einen besitzenden Wertbaum. Zeichenketten verwenden
`Text`-Speicher; Arrays und Objekte verwenden `List`- und `Map`-Speicher. Der
Parser bietet keine Zero-Allocation-Garantie. Sein Ergebnis ist immer
`JsonValue`: Eine Record-Annotation oder `@derive(Deserialize)` ändert den
Rückgabetyp des Parsers nicht. Siehe das
[JSON-Kochbuch](/de/docs/cookbook/json) für explizite Feldvalidierung.

`decode_bytes` konstruiert Text mittels `Text.from_utf8_lossy`, bevor `parse`
aufgerufen wird. Wenn ungültiges UTF-8 abgewiesen werden muss, validieren Sie die
Bytes mit `Text.from_utf8` und behandeln Sie diesen Fehler vor dem Aufruf von
`parse_strict`.

`stringify` erstellt eine kompakte Ausgabe in einem `Text`; `stringify_pretty`
verwendet eine feste Einrückung von zwei Leerzeichen. Beide akzeptieren weder
einen Writer-Sink noch Formatierungsoptionen. Objektmitglieder folgen der
Iterationsreihenfolge der Map ohne kanonische Schlüsselsortierung. Prüfen Sie
Gleitkommawerte vor der Serialisierung auf Endlichkeit; der Serializer gibt
`Text` zurück, ohne ein Validierungsfehler-Result.

`JsonError` stellt `kind`, `message`, `line`, `column` und `byte_offset` bereit.
Zeilen und Spalten des Parsers beginnen bei eins. Eine Spalte zählt UTF-8-Bytes
seit Beginn ihrer Zeile. Der Byte-Offset beginnt bei null und zählt ab dem
Anfang der gesamten Eingabe. Eine Diagnose für doppelte Schlüssel zeigt auf das
öffnende Anführungszeichen des wiederholten Schlüssels. Ein Fehler am Ende der
Eingabe kann einen Offset gleich der Eingabelänge haben.

Aufrufer können diese Diagnose-Records konstruieren und aktualisieren. Die
Feldvalidierung auf Anwendungsebene kann für eigene Regeln getrennte Diagnosen
verwenden. Die öffentlichen Signaturen und das Parser-Verhalten sind in
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)
definiert.

## `value` {#value}

`from_json(&json)` konvertiert JSON-Objekte in `VMap`-Einträge in der
Iterationsreihenfolge der Quell-Map. Verschachtelte Objekte und Arrays behalten
ihren Inhalt bei. `to_json(&value)` gibt ein `Result` zurück und meldet einen
Konvertierungsfehler für Bytes, UUIDs, Decimal128-Werte, Zeitstempel und
Erweiterungswerte.

Wenn eine `VMap` einen Objektnamen wiederholt, gibt `to_json`
`CeDuplicateMapKey(name)` zurück. Die JSONB-Funktion `encode_value` transportiert
diesen Fehler in `JbeBadValue`. `to_json_lossy` behält für jeden wiederholten
Namen den letzten Wert bei. `to_json_lossy(&value)` stellt Zeitstempel als
ganzzahlige Millisekunden dar. Binärdaten werden als kleingeschriebenes
Hexadezimalformat mit dem Präfix `bytes:`, `uuid:`, `decimal:` oder `ext(tag):`
ausgegeben. Beispielsweise erzeugen die Bytes `[0_u8, 15_u8, 160_u8, 255_u8]`
die JSON-Zeichenkette `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-sicheres Alphabet
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Der Standard-Encoder gibt `=`-Padding aus. Die URL-sichere Variante verwendet
`-_` statt `+/` und lässt das Padding weg (webfreundlich).

### Kanonizität {#canonicality}

Beide Decoder erzwingen die Restbit-Regel aus RFC 4648 §3.5: ungenutzte
niederwertige Bits des letzten Zeichens müssen null sein. Beide weisen außerdem
nicht-kanonische Padding-Formen ab — mehrere unterschiedliche Eingaben, die zu
denselben Bytes dekodieren, bilden eine Malleability-Angriffsfläche für
Gleichheitsprüfungen von JWTs / Capability-Tokens, weshalb die Decoder
nicht-kanonisches Padding als `Base64Error.InvalidPadding` behandeln:

| `n % 4` | Standard-`decode` | URL-sicheres `decode_url` |
|---------|-------------------|------------------------|
| 0 | akzeptiert (voller Block) | akzeptiert |
| 1 | `InvalidLength` | `InvalidLength` (überhängendes Ende) |
| 2 | erfordert `==` (`AABB==`); weist `AA` ab | akzeptiert `AA` (kein Pad) **oder** `AA==`; weist `AA=` (Mischform) ab |
| 3 | erfordert `=` (`AAA=`); weist `AAA` ab | akzeptiert `AAA` (kein Pad) **oder** `AAA=`; weist `AAA==` ab |

URL-sichere Eingaben mit fehlerhaften Padding-Formen (wie `AA=` oder `AAA==`)
werden mit `InvalidPadding` abgewiesen.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // Kleinbuchstaben
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decoder ohne Unterscheidung zwischen Groß- und Kleinschreibung,
Kleinbuchstaben-Encoder (entspricht RFC 4648 §8).

## `varint` — nach SQLite-Art {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-Endian-Form mit 1–9 Bytes, wie sie durchgängig im SQLite-Dateiformat
verwendet wird (siehe [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
unter „Varint“). Die Bytes 1–8 tragen 7 Datenbits + ein Fortsetzungsbit im MSB;
Byte 9 (falls vorhanden) enthält die verbleibenden 8 Bits ohne Fortsetzung. Der
vollständige vorzeichenbehaftete `i64`-Bereich wird abgedeckt — negative Werte
verwenden die 9-Byte-Form, da ihr höchstes Bit immer gesetzt ist, anders als
bei LEB128, das zuerst ein Zig-Zag-Encoding durchführt.

Fehler (`VarintErrorKind`):

| Art | Wann |
|------|------|
| `Truncated` | Eingabepuffer endet mitten im Varint oder vor Byte 9 |
| `Overflow` | Reserviert für künftige Erweiterungen; keine `i64`-Eingabe löst dies aus |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` verlangt eindeutige JSON-Mitgliedsnamen. Ein wiederholter
Schlüssel wird abgewiesen, selbst wenn eine Schreibweise ein Unicode-Escape
verwendet. Kanonische Objekte sortieren ihre Mitgliedsnamen nach
UTF-16-Codeeinheiten, einschließlich verschachtelter Objekte.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Die deterministische JSON-Serialisierung, die Signatur-Workflows erfordern —
Byte-identische Ausgabe unabhängig von der Einfügereihenfolge der Map-Schlüssel,
damit Signierer und Verifizierer dieselbe Eingabe erzeugen.

| Regel | §   | Auswirkung |
| ---- | --- | ------ |
| Schlüssel sortiert nach UTF-16-Codeeinheit | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Kein Leerraum | 3.2.4 | Kompaktform |
| Ganzzahlige Floats werden verkürzt | 3.2.2.1 | `1.0` → `1` |
| Minimale String-Escapes | 3.2.1 | nur `"`, `\`, U+0000..U+001F |

Verwendet für JWS-on-JSON, W3C Verifiable Credentials, DIDs,
Matrix-Raumereignisse und signierte Build-Manifeste.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Zeichen der Astral-Ebenen (U+10000+) werden vor dem Vergleich in
UTF-16-Surrogatpaare dekodiert, sodass die Sortierreihenfolge der Form
`JSON.stringify(sorted)` anderer JCS-Implementierungen entspricht.
`NaN`- / ±Inf-Werte liefern `UnsupportedValue` — JSON kann sie nicht darstellen.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Pfadsyntax zur Referenzierung eines bestimmten Unterwerts innerhalb eines
JSON-Dokuments. Der Baustein hinter JSON Patch (RFC 6902), OpenAPI `$ref`,
JSON-Schema-Traversierung und operationalen CRDT-Transformationen.

| Token | Beispiel | Bedeutung |
| ----- | ------- | ------- |
| `""` | Wurzel | gesamtes Dokument |
| `"/foo"` | `document["foo"]` | Eigenschaft nach Name |
| `"/foo/0"` | `document["foo"][0]` | Array-Index |
| `"/a~1b"` | `document["a/b"]` | `/` maskiert |
| `"/m~0n"` | `document["m~n"]` | `~` maskiert |

Builder-API für den programmatischen Aufbau:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` gibt `Maybe.Some(Int)` für beide CBOR-Ganzzahl-Haupttypen
zurück, wenn der dekodierte Wert in `Int` passt. Andere Werttypen und
Ganzzahlen außerhalb des Bereichs geben `Maybe.None` zurück. Eine
Nutzlast von null bei negativen Ganzzahlen repräsentiert −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Kompaktes, selbstbeschreibendes Binärformat, das von COSE (RFC 9052),
CWT (RFC 8392), WebAuthn-Attestierung, IoT-/CoAP-Nutzlasten und Verums
eigenem Stdlib-Disk-Cache-Header verwendet wird.

Typabdeckung: vorzeichenlose/negative Ganzzahlen, Byteketten, Textketten, Arrays,
Maps, getaggte Werte, Bool/Null/Undefined sowie Gleitkommazahlen mit halber,
einfacher und doppelter Genauigkeit. Der Decoder akzeptiert Formen mit
bestimmter und unbestimmter Länge; der Encoder gibt ausschließlich bestimmte
Längen aus (gemäß Empfehlung in §4.1). `f16`/`f32`-Nutzlasten werden über eine
bit-exakte manuelle Konvertierung auf `f64` erweitert — ohne Abhängigkeit von
Float-Cast-Intrinsics.

Eine fehlerhafte Textkette liefert `CborError.InvalidUtf8`. Jeder Chunk einer
Textkette unbestimmter Länge muss vollständige Unicode-Skalarwerte enthalten.
Das Aufteilen der Bytes eines einzelnen Skalarwerts auf mehrere Chunks liefert
ebenfalls diesen Fehler.

`encode_canonical` sortiert Map-Schlüssel in lexikografischer Byte-Reihenfolge
der kodierten Darstellung für deterministisches Signieren (die von COSE
geforderte Form).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Binäre Alternative zu JSON, verwendet von Redis RESP3, Pinterests
MySQL-Adapter, PyPy sowie Erlang- / Ruby- / Python-MsgPack-Bibliotheken.
Vollständige Typabdeckung: nil / bool / int (`u64`- / `i64`-Bereich mit
kleinstmöglicher Container-Kodierung) / float32 / float64 / str / bin / array /
map / ext. Der Encoder wählt automatisch die kompakteste Wire-Form für jeden
Wert; der Decoder verarbeitet jede feste sowie 8-/16-/32-Bit-Längenvariante.

Die Verschachtelung ist bei `MAX_MSGPACK_NESTING = 128` begrenzt; pathologische
Eingaben liefern `NestingTooDeep`, statt den Stack zum Überlaufen zu bringen.
Nachfolgende Bytes hinter einem vollständigen Wert liefern `TrailingBytes` —
kein stilles Teil-Parsing.

Das Dekodieren einer fehlerhaften Zeichenketten-Nutzlast liefert
`MsgPackError.InvalidUtf8`. Binäre Nutzlasten bewahren beliebige Bytes,
einschließlich `0xFF`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 Standard-Alphabet
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex-Alphabet
};
```

Standard-Alphabet `A-Z` + `2-7`, beim Dekodieren unabhängig von Groß-/Kleinschreibung,
mit `=` auf ein Vielfaches von 8 Zeichen aufgefüllt. ExtendedHex-Alphabet
`0-9` + `A-V` (verwendet von NSEC3-Hashed-Owner-Namen — bewahrt die
Sortierreihenfolge der zugrunde liegenden Bytes).

### Kanonizität {#canonicality-1}

Prüfung der Restbits: Ungenutzte niederwertige Bits des letzten Quintetts
MÜSSEN null sein (ungleich null → `TrailingBits`). Darüber hinaus weisen die
Decoder nicht-kanonische Padding-Anzahlen ab. RFC 4648 §6 legt
`pad ∈ {0, 1, 3, 4, 6}` fest (für 5 / 4 / 3 / 2 / 1 kodierte Bytes); andere
Anzahlen würden es einem Angreifer erlauben, mehrere unterschiedliche
Kodierungen desselben TOTP-Geheimnisses bzw. derselben Onion-Adresse durch
Variieren der ungenutzten regulären Zeichen zu fälschen. Die Decoder melden
diese Fälle als `Base32Error.InvalidLength(pad)`:

| Pad | Gültig | Kodierte Bytes |
|-----|--------|----------------|
| 0 | ja | 5 (voller Block) |
| 1 | ja | 4 |
| 2 | **nein** | nicht-kanonisch |
| 3 | ja | 3 |
| 4 | ja | 2 |
| 5 | **nein** | nicht-kanonisch |
| 6 | ja | 1 |
| 7, 8 | **nein** | nicht-kanonisch |

`decode_no_pad` / `decode_hex_no_pad` akzeptieren Eingaben im QR-Code-Stil
ohne Padding — verwendet für das Teilen von TOTP-Geheimnissen (Google
Authenticator). Das synthetisierte Padding fällt stets in die kanonische Menge,
sodass dieselbe Prüfung greift.

## `base58` — nach Bitcoin-Art {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(lässt `0`, `O`, `I`, `l` weg, um Verwechslungen beim Kopieren und Einfügen
zu vermeiden). Führende Null-Bytes werden auf führende `1`-Zeichen abgebildet
(die klassische Bitcoin-Regel). `encode_check` / `decode_check` hängen ein
4-Byte-Doppel-SHA256-Suffix an — ein gekipptes Zeichen hat nur eine
Wahrscheinlichkeit von `2^-32`, die Prüfung zu bestehen.

Verwendet für klassische Bitcoin-Adressen (P2PKH / P2SH), öffentliche
Solana-Schlüssel, Stellar StrKey, IPFS-v0-CIDs und Monero-Unteradressen.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` kodiert und dekodiert beschriftete Blöcke. Jeder
`PemBlock` stellt sein Label und die dekodierten Bytes bereit. `encode_block`
und `encode_bundle` brechen Base64 bei 64 Zeichen um.

`decode_all` validiert das Bundle und gibt alle Blöcke in Eingabereihenfolge
zurück. `decode_one` validiert das Bundle ebenfalls und gibt dessen ersten Block
zurück. Für inkrementelles Lesen erstellen Sie einen `PemReader` mit
`PemReader.new(&text)`. Jeder Aufruf von `next_block()` liefert einen Block, das
Eingabeende oder einen `PemError`. Der Reader überspringt Präambel-Text und
prüft beim Lesen jedes Blocks auf übereinstimmende Labels, Base64-Daten und
Größenbegrenzungen.

## `der` {#der}

`DerReader.peek_tag()` gibt das nächste ASN.1-Tag zurück und behält den Cursor
bei. `read_tag_length()` gibt Tag und Nutzlastlänge zurück und rückt bis zum
ersten Nutzlast-Byte vor. Ein `Tag`-Literal hat drei öffentliche Felder: `class_`
hält eine `TagClass`, `constructed` ist das Constructed-Bit, und `number` ist
die dekodierte `UInt32`-Tag-Nummer.

`DerReader.new(input)` kopiert das Eingabe-Slice in eine besitzende Byte-Liste.
Verwenden Sie `position()`, um den aktuellen Byte-Offset des Readers
abzufragen. Ein Parser in einem anderen Modul kann einen `DerError`-Record mit
`kind`, `position` und `message` konstruieren und diese Felder auslesen, wenn
ein Decoder einen Fehler zurückgibt.

`read_utc_time()` und `read_generalized_time()` prüfen das gregorianische
Datum, die Tageszeit und die abschließende UTC-Markierung. Ein geparstes
`DerTime` stellt `unix_seconds()` bereit. UTCTime-Jahre von 50 bis 99 beziehen
sich auf 1950–1999, und die Jahre 00 bis 49 beziehen sich auf 2000–2049. Daten
vor 1970 ergeben negative Unix-Zeitstempel. X.509-Aufrufer können
`CertValidity.unix_bounds()` nutzen, um beide inklusiven Endpunkte zu lesen.

`DerReader.skip_element()` konsumiert ein vollständiges Tag samt Länge und
Nutzlast. Ein abgeschnittenes Element gibt einen `DerError` zurück. Ein
dekodiertes `BitString` besitzt eine `into_parts()`-Methode, die dessen Bytes
sowie die Anzahl ungenutzter Bits im letzten Byte zurückgibt.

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
