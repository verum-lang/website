---
sidebar_position: 34
title: encoding
description: "Datenkodierung und Serialisierung in reinem Verum (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, Hex, PEM, JCS, JSON Pointer, JSON Patch, Varint, DER)"
status: partial
status_detail: "Varint ist unter dem Interpreter stabil; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack und der verfügen über partielle Interpreter-Abdeckung; pem bleibt unverifiziert und die native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/de/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Ring 2 (`data`) — Datenkodierung und Serialisierung in reinem Verum**

`core.encoding` stellt Encoder, Decoder und Kanonisierungswerkzeuge in reinem
Verum für textuelle, binäre und kryptographische Wire-Formate ohne C-FFI-Abhängigkeiten
bereit. Alle Decoder erzwingen explizite Schachtelungs-, Längen- oder
Größengrenzen zum Schutz vor feindlichen Eingaben.

## Ein Format wählen {#choosing-a-format}

| Bedarf | Submodul | Hinweise |
|------|-----------|-------|
| Menschenlesbare Konfiguration, REST-APIs, Logs | `core.encoding.json` | Strikter RFC-8259-Parser mit begrenztem `parse_strict` und `decode_bytes_strict` |
| Formatunabhängiger Austausch zwischen Codecs | `core.encoding.value` | Universeller `Value`-ADT mit expliziten verlustbehafteten und verlustfreien Konvertierungen |
| Deterministisches JSON für Signaturen oder Hashing | `core.encoding.jcs` | RFC-8785-UTF-16-Schlüsselsortierung und kompakte Ausgabe |
| Adressierung oder Patching von JSON-Teilbäumen | `core.encoding.json_pointer`, `core.encoding.json_patch` | RFC-6901-Pointer und atomare RFC-6902-Patch-Anwendung |
| Binäre PostgreSQL-JSONB-Wire-Nutzlasten | `core.encoding.jsonb` | Versionspräfix-versehener UTF-8-JSON-Umschlag (`0x01`); unterscheidet sich von SQLite-JSONB |
| Dokumentenspeicher, ObjectIds, typisierte Binärdokumente | `core.encoding.bson` | BSON v1.1 mit Einfügereihenfolge- und kanonischen Encodern |
| Kompaktes selbstbeschreibendes Binärformat, COSE, WebAuthn | `core.encoding.cbor` | RFC-8949-Dekodierung (feste/unbestimmte Länge) und deterministische Kodierung gemäß §4.2 |
| Kompakte binäre JSON-Alternative (RPC, Caches) | `core.encoding.msgpack` | Vollständige MessagePack-Wire-Typen einschließlich `Ext` |
| URL-sicherer oder Standard-Byte-zu-Text-Transport | `core.encoding.base64`, `core.encoding.hex` | Akzeptieren und liefern `Text` / `&Text` |
| TOTP-Secrets, DNSSEC NSEC3, Bitcoin-/IPFS-IDs | `core.encoding.base32`, `core.encoding.base58` | Akzeptieren und liefern `&[Byte]` / `List<Byte>` |
| X.509-Zertifikate, Schlüssel, PKIX-Strukturen | `core.encoding.pem`, `core.encoding.der` | RFC-7468-PEM-Framing und strikte X.690-DER-Cursor/Encoder |
| Kompaktes Ganzzahl-Wire-Framing | `core.encoding.varint` | SQLite-1–9-Byte-Varints und QUIC-1/2/4/8-Byte-Varints |

**LEB128** (Little-Endian-Varints für Protocol Buffers) befindet sich direkt bei
seinem Wire-Format in `core.protobuf.wire` und wird hier nicht dupliziert.

## Schnellstart {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Untermodule {#submodules}

| Untermodul | Zweck | Spezifikation |
|-----------|---------|---------------|
| `encoding.json` | JSON-Parsing in `JsonValue` und Serialisierung | RFC 8259 |
| `encoding.value` | Universeller schemaloser `Value`-ADT und JSON-Konvertierungen | `core.encoding.value` |
| `encoding.jsonb` | Binärer PostgreSQL-JSONB-Umschlag mit Versionspräfix | PostgreSQL Wire v1 |
| `encoding.jcs` | JSON Canonicalization Scheme (signatur-deterministisch) | RFC 8785 |
| `encoding.json_pointer` | Pfadsyntax für das Nachschlagen von JSON-Unterwerten | RFC 6901 |
| `encoding.json_patch` | Atomare JSON-Patch-Dokumenttransformationen | RFC 6902 |
| `encoding.bson` | Binärer JSON-Dokumentcodec mit kanonischer Kodierung | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Binärer MessagePack-Encoder und -Decoder | MessagePack-Spezifikation |
| `encoding.base64` | Base64-Standard- und URL-sichere Codecs (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32-Standard- und ExtendedHex-Codecs (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 im Bitcoin-Stil und Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Hex-Encoder und -Decoder in Klein-/Großschreibung (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Textueller PEM-Umschlag für DER-Blobs | RFC 7468 |
| `encoding.varint` | SQLite-1–9-Byte-Varints und QUIC-1/2/4/8-Byte-Varints | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules Leser und Encoder | X.690 |

Das Dachmodul `core.encoding` re-exportiert Kerntypen und Fehlerdefinitionen aus
den Submodulen, darunter `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`,
`parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` und
`Time` (Re-Export von `DerTime`).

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### Funktionen, Zugriffsmethoden und Builder {#functions-accessors-and-builders}

| Element | Signatur | Hinweise |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Gesamtdokument; lehnt nachfolgende Tokens ab; bei doppelten Schlüsseln gewinnt der letzte |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Erzwingt das Bytelimit vor der Allokation und lehnt doppelt dekodierte Schlüssel ab (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Verlustbehaftete UTF-8-Konvertierung über `Text.from_utf8_lossy`, anschließend `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Lehnt ungültiges UTF-8 ab (`InvalidUnicode` an der exakten Byteposition), erzwingt `max_bytes` und lehnt doppelte Schlüssel ab |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Parst einen führenden JSON-Wert und ignoriert nachfolgende Eingaben |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Kompakte Serialisierung in Iterationsreihenfolge der Map |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serialisierung mit Einrückung um zwei Leerzeichen |
| `JsonValue`-Zugriffsmethoden | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Geben `Bool` oder `Maybe<...>` zur typisierten Extraktion zurück |
| Builder | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Freie Konstruktorfunktionen für `JsonValue` |

### Semantik und eingebaute Grenzen {#semantics-and-built-in-limits}

`JsonValue` implementiert `PartialEq` und leitet `Clone` ab (`CborValue`,
`Base32Alphabet` und `DerTime` leiten ebenfalls `Clone` ab, und jeder Fehlertyp
in `core.encoding` implementiert `Display`, `Debug`, `PartialEq` und `Eq`). Arrays vergleichen Element für Element in
Reihenfolge; Objekte vergleichen Schlüssel und zugehörige Werte unabhängig von
der Einfügereihenfolge; Zeichenketten vergleichen nach Unicode-Inhalt. `JsonInt`
und `JsonFloat` gelten als gleich, wenn sie exakt dieselbe mathematische Zahl
darstellen (`9007199254740993` unterscheidet sich von `9007199254740992.0`).
Ein direkt konstruiertes `JsonFloat(Float.nan())` ist ungleich zu sich selbst,
auch innerhalb von Arrays oder Objekten.

Alle Parser-Einstiegspunkte erzwingen interne Sicherheitsgrenzen:
Schachtelungstiefe 256 (`DepthLimit`), maximale Einzellänge einer Zeichenkette
32 MiB (`StringTooLong`), Array-Länge 1.000.000 Elemente (`ArrayTooLarge`) und
Objektgröße 1.000.000 Schlüssel (`ObjectTooLarge`). `parse_strict` und
`decode_bytes_strict` lehnen zusätzlich negative Limits (`InvalidLimit`),
Eingaben oberhalb von `max_bytes` (`DocumentTooLarge`) sowie wiederholte
Schlüssel ab — selbst wenn diese über Unicode-Escapes unterschiedlich geschrieben
sind (wie `"name"` und `"\u006eame"`).

`JsonError` erfasst 1-basiertes `line`, 1-basierte UTF-8-Byte-`column` und
0-basierten `byte_offset`. Das Parsen erzeugt einen eigenen Wertbaum (`Text`,
`List`, `Map`) und liefert stets `JsonValue`; siehe das
[JSON-Kochbuch](/de/docs/cookbook/json) für explizite Feldvalidierung. Prüfen Sie
Gleitkommazahlen auf Endlichkeit, bevor Sie `stringify` oder `stringify_pretty`
aufrufen.

## `value` {#value}

`core.encoding.value` definiert den universellen, schemalosen `Value`-ADT, der
über alle Encoder hinweg geteilt wird, sodass Transformations- und
Validierungspipelines nicht an eine einzelne Wire-Repräsentation gebunden sind.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Element | Signatur | Verhalten |
|------|-----------|----------|
| Konstruktoren | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Konstruieren `Value`-Varianten direkt |
| Validierte Konstruktoren | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Erfordern exakt 16 Bytes; liefern sonst `Maybe.None` |
| Inspektion | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Skalarprüfung ist für `VArray` und `VMap` falsch |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Strukturelle Gleichheit; Gleitkommazahlen vergleichen nach IEEE-754-Bitmuster (`to_bits()`), und `VMap` vergleicht in Eintragsreihenfolge |
| `from_json` | `fn(&JsonValue) -> Value` | Verlustfreie Konvertierung; `JsonObject`-Einträge bewahren die Iterationsreihenfolge der Quell-Map |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Lehnt doppelte `VMap`-Schlüssel (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) sowie `VExtension` (`CeExtensionUnsupported`) ab |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Behält den letzten doppelten Map-Schlüssel; bildet `VTimestamp` auf `JsonInt`-Millisekunden ab und gibt Binärvarianten als Hex-Strings in Kleinbuchstaben mit Präfix `bytes:`, `uuid:`, `decimal:` oder `ext(tag):` aus |

Beispielsweise wird `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` unter `to_json_lossy`
zu `JsonString("bytes:000fa0ff")`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implementiert den binären **PostgreSQL**-JSONB-Wire-Umschlag:
ein 1-Byte-Versionspräfix (`0x01`), gefolgt von UTF-8-JSON-Text. Er wird direkt
von `core.database.postgres.wire.codec` verwendet.

:::note{title="PostgreSQL JSONB vs. SQLite JSONB"}
PostgreSQL JSONB und SQLite JSONB teilen sich den Namen, nicht das Wire-Format.
SQLites binäres JSONB verwendet getaggte Nibble-Header ohne Versionspräfix und
befindet sich in `core.database.sqlite.native.jsonb_binary_format`. Verwenden Sie
`core.encoding.jsonb` ausschließlich für das PostgreSQL-Wire-Layout mit
Versionspräfix.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Element | Signatur | Verhalten |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Umhüllt Text mit `JSONB_VERSION_1` |
| `JsonbValue`-Methoden | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Greift auf Umschlagfelder zu oder parst die Nutzlast |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Stellt `0x01` voran, ohne den JSON-Text erneut zu parsen oder umzuformatieren |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Validiert Versionsbyte (`1`) und UTF-8; verschiebt das JSON-Parsing |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Direkter Round-Trip mit `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Round-Trip über `core.encoding.value.Value`; reicht `ConvertError` in `JbeBadValue` durch |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` erzeugt deterministisches JSON für kryptographische
Signaturen (JWS-on-JSON, W3C Verifiable Credentials, DIDs, Matrix-Ereignisse und
signierte Build-Manifeste). `canonicalize` gibt direkt die kanonische
UTF-8-Bytesequenz aus; `canonicalize_value` verpackt die Bytes als `Text`;
`canonicalize_str` führt vor der Kanonisierung `parse_strict` aus (lehnt
doppelte Schlüssel auch über unterschiedliche Unicode-Escape-Schreibweisen
hinweg ab).

| Regel | RFC 8785 | Wirkung |
|------|----------|--------|
| Objektschlüssel nach UTF-16-Code-Units sortiert | §3.2.3 | `{"b":1,"a":2}` wird zu `{"a":2,"b":1}` (`O(n log n)`-Mergesort) |
| Keine Leerzeichen zwischen Tokens | §3.2.4 | Kompakte Ausgabe |
| Ganzzahlige Floats im sicheren Ganzzahlbereich fallen zusammen | §3.2.2.1 | `1.0` wird zu `1` |
| Minimale String-Escapes | §3.2.1 | Maskiert nur `"`, `\` und Steuerzeichen U+0000..U+001F |

Codepoints der astralen Ebenen (U+10000+) werden vor dem Schlüsselvergleich zu
UTF-16-Surrogatpaaren expandiert, sodass die Sortierung der standardmäßigen
ECMAScript-UTF-16-Sortierung entspricht. Nicht-endliche Gleitkommazahlen (`NaN`,
±Inf) liefern `JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Token-Syntax | Bedeutung |
|--------------|---------|
| `""` | Wurzel des Dokuments |
| `"/foo"` | Eigenschaft `"foo"` |
| `"/foo/0"` | Index `0` des Arrays `"foo"` |
| `"/a~1b"` | Eigenschaft `"a/b"` (`~1` wird zu `/` aufgelöst) |
| `"/m~0n"` | Eigenschaft `"m~n"` (`~0` wird zu `~` aufgelöst) |

`JsonPointer` bietet unveränderliche Konstruktions- und Inspektionsmethoden:
`root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` und `parent(&self) -> JsonPointer`.

Gemäß RFC 6901 §4 verbieten Array-Index-Tokens führende Nullen (außer `"0"`
selbst), lehnen `"-"` beim Lesen ab (`resolve` gibt `Maybe.None` zurück) und
schützen vor 64-Bit-Ganzzahlüberlauf. Pointer, die größer als
`MAX_JSON_POINTER_BYTES` (64 KiB) sind, liefern
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` parst und wendet RFC-6902-Patch-Arrays atomar unter
Verwendung von RFC-6901-JSON-Pointern an.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| Operation | Erforderliche Felder | Verhalten |
|-----------|----------------------|----------|
| `add` | `path`, `value` | Setzt Objektmitglied, ersetzt Wurzel `""` oder schreibt/hängt (`"-"`) ein Array-Element an |
| `remove` | `path` | Löscht einen vorhandenen Objektschlüssel oder ein Array-Element; schlägt mit `TargetNotFound` fehl, falls nicht vorhanden |
| `replace` | `path`, `value` | Ersetzt ein vorhandenes Ziel; schlägt mit `TargetNotFound` fehl, falls nicht vorhanden |
| `move` | `from`, `path` | Liest und entfernt `from`, schreibt anschließend nach `path` |
| `copy` | `from`, `path` | Liest `from` und schreibt eine Kopie nach `path` |
| `test` | `path`, `value` | Prüft Gleichheit mittels `JsonValue`-`PartialEq`; schlägt bei Abweichung mit `TestFailed` fehl |

**Atomizität (RFC 6902 §5):** `apply` klont `doc` tief, bevor die Abfolge der
Operationen ausgeführt wird. Gibt eine Operation einen Fehler zurück, wird
`*doc` auf den Snapshot vor dem Patch zurückgesetzt, sodass Aufrufer eine
Mutation nur dann beobachten, wenn der gesamte Patch erfolgreich war.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — Binäres JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` implementiert den binären Dokument-Codec BSON v1.1 in
reinem Verum mit Unterstützung aller kanonischen Elementtypen,
Little-Endian-Framing, flüssiger Dokumentkonstruktion und deterministischer,
schlüsselsortierter Kodierung für Inhalts-Hashing.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### Funktionen und Typen {#functions-and-types}

| Element | Signatur / Methoden | Hinweise |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Bewahrt die Einfügereihenfolge der Felder |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Sortiert Dokumentschlüssel lexikographisch nach rohen UTF-8-Bytes für inhaltsdeterministisches Hashing |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Gibt `BsonV_Document(Heap<BsonDocument>)` zurück; lehnt nachfolgende Bytes ab (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Strukturelle Gleichheit; Gleitkommazahlen vergleichen nach `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12-Byte-ObjectId; die ersten 4 Bytes sind Big-Endian-Epochensekunden |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Reihenfolgeabhängige Feldliste |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, typisierte Helfer `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` sowie `build(self) -> BsonDocument` | Flüssiger Dokumentaufbau |
| Wire-Konstanten | Typ-Tags `BSON_DOUBLE` (`0x01`) bis `BSON_MAX_KEY` (`0x7F`) und `BSON_MIN_KEY` (`0xFF`); Binär-Subtypen `BSON_BIN_GENERIC` (`0x00`) bis `BSON_BIN_SENSITIVE` (`0x08`) | Entsprechen der BSON-v1.1-Wire-Spezifikation |

Veraltete Wire-Tags (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F`
Code-with-scope) werden beim `decode` akzeptiert und auf moderne Entsprechungen
abgebildet (`BsonV_Null`, `BsonV_String` oder `BsonV_Code` ohne Scope); beim
erneuten Kodieren wird stets das kanonische Ersatz-Tag ausgegeben.
`BsonDocument.equals` ist reihenfolgeabhängig; für eine von der
Schlüsselreihenfolge unabhängige Äquivalenz vergleichen Sie die von
`encode_canonical` erzeugten Bytes.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

Kompaktes, selbstbeschreibendes Binärformat für COSE (RFC 9052), CWT (RFC 8392),
WebAuthn-Attestation und CoAP-Nutzlasten. `from_signed(v)` kodiert
nicht-negative Werte als `CborUint` (Major 0) und negative Werte als
`CborNint((-1 - v) as UInt64)` (Major 1), wobei Nutzlast `0` für `-1` steht.

`CborValue` stellt `Maybe`-liefernde Lesezugriffe bereit:

| Methode | Rückgabetyp | Hinweise |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Behandelt sowohl `CborUint` als auch `CborNint`, sofern der Wert in ein vorzeichenbehaftetes `Int` passt |
| `as_text(&self)` | `Maybe<Text>` | Klont `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Extrahiert `CborMap`-Einträge |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Extrahiert `CborArray`-Elemente |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Klont `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Extrahiert `CborBool` |

Der Decoder akzeptiert Formen mit fester und unbestimmter Länge; der Encoder
gibt stets Kodierungen fester Länge gemäß RFC 8949 §4.1 aus. Nutzlasten mit
halber (`f16`) und einfacher (`f32`) Genauigkeit werden bitgenau zu `CborF64`
erweitert. Fehlerhafte UTF-8-Textzeichenketten — einschließlich Chunks
unbestimmter Länge, die einen mehrbytigen Unicode-Skalar über Chunk-Grenzen
hinweg aufteilen — liefern `CborError.InvalidUtf8`. `encode_canonical` sortiert
Map-Schlüssel nach der kodierten Byte-Reihenfolge gemäß RFC 8949 §4.2 für
deterministische Signaturen.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

Der Encoder wählt automatisch die kleinste Wire-Repräsentation für jede
Ganzzahl und jeden Container. Der Decoder verarbeitet sämtliche festen, 8-Bit-,
16-Bit- und 32-Bit-Längenvarianten, validiert UTF-8 strikt für `Str`
(`InvalidUtf8`), bewahrt beliebige Bytesequenzen in `Bin` und `Ext` und lehnt
nachfolgende Bytes nach dem Wurzelwert ab (`TrailingBytes`). Alle sechs
`MAX_MSGPACK_*`-Grenzen beschränken Speicherallokation und Rekursionstiefe bei
nicht vertrauenswürdigen Eingaben.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` verwendet das Standard-Alphabet `+`/`/` mit `=`-Padding. `encode_url`
(und sein expliziter Alias `encode_url_no_pad`) verwendet das URL-sichere
`-`/`_`-Alphabet ohne Padding gemäß JOSE/JWT-Konventionen. `decode_url_no_pad`
ist ein Alias für `decode_url`.

### Kanonizität {#canonicality}

Beide Decoder erzwingen RFC 4648 §3.5: nicht signifikante nachgestellte Bits im
letzten Zeichen müssen null sein (andernfalls `Base64ErrorKind.InvalidPadding`).
Beide lehnen zudem nicht-kanonische Padding-Formen ab, sodass verschiedene
kodierte Zeichenketten bei Token- oder Fingerabdruckprüfungen nicht auf
denselben Byte-Payload verweisen können:

| `n % 4` | Standard `decode` | URL-sicher `decode_url` |
|---------|-------------------|-----------------------|
| 0 | Akzeptiert (prüft Padding-Anzahl 0, 1 oder 2 und Übereinstimmung der letzten Gruppe) | Akzeptiert (dieselben Regeln, falls `=` vorhanden) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (überhängendes Zeichen) |
| 2 | Erfordert `==` (`AABB==`); lehnt `AA` ab (`InvalidLength`) | Akzeptiert `AA` (ohne Padding) oder `AA==`; lehnt `AA=` ab (`InvalidLength`) |
| 3 | Erfordert `=` (`AAA=`); lehnt `AAA` ab (`InvalidLength`) | Akzeptiert `AAA` (ohne Padding) oder `AAA=`; lehnt `AAA==` ab (`InvalidLength`) |

Fehlerhaftes Padding innerhalb einer durch 4 teilbaren Zeichenkette (etwa mehr
als zwei `=`-Zeichen, `A===` oder nachgestellte Bits ungleich null) meldet
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="Byte-Slice-API (&[Byte] / List<Byte>)"}
Im Gegensatz zu `core.encoding.base64` und `core.encoding.hex` — die nach `Text`
kodieren und aus `&Text` dekodieren — arbeiten **`core.encoding.base32` und
`core.encoding.base58` auf `&[Byte]` und geben `List<Byte>` zurück**.
Konvertieren Sie für das Zusammenspiel mit `Text` über `.as_bytes()` oder
`Text.from_utf8(...)`.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

Das `Standard`-Alphabet (`A-Z`, `2-7`) wird für TOTP/HOTP-Secrets und
Onion-v3-Adressen verwendet. Das `ExtendedHex`-Alphabet (`0-9`, `A-V`) bewahrt
die byteweise Sortierreihenfolge und kommt bei DNSSEC-NSEC3-Namen zum Einsatz.
Encoder geben Großbuchstaben mit `=`-Padding auf ein Vielfaches von 8 Bytes aus;
Decoder arbeiten unabhängig von Groß- und Kleinschreibung.

### Kanonizität {#canonicality-1}

Ungenutzte niederwertige Bits im letzten Quintett müssen null sein
(`Base32Error.TrailingBits`). Nur die kanonischen RFC-4648-Padding-Anzahlen
`{0, 1, 3, 4, 6}` werden akzeptiert; nicht-kanonische Anzahlen schlagen mit
`Base32Error.InvalidLength(pad)` fehl:

| `pad` | Gültig | Kodierte Bytes |
|-------|-------|---------------|
| 0 | Ja | 5 (voller Block) |
| 1 | Ja | 4 |
| 2 | Nein | Nicht-kanonisch |
| 3 | Ja | 3 |
| 4 | Ja | 2 |
| 5 | Nein | Nicht-kanonisch |
| 6 | Ja | 1 |
| 7, 8 | Nein | Nicht-kanonisch |

`decode_no_pad` und `decode_hex_no_pad` ignorieren ASCII-Whitespace und
akzeptieren Eingaben ohne Padding (wie Authenticator-QR-Secrets), bevor dieselben
Kanonizitäts- und Trailing-Bit-Prüfungen angewendet werden.

## `base58` — Base58 im Bitcoin-Stil und Base58Check {#base58-bitcoin-style-base58-and-base58check}

Wie `base32` arbeitet `core.encoding.base58` auf `&[Byte]`-Eingaben und gibt
`List<Byte>` statt `Text` zurück.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

Das Alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` lässt
`0`, `O`, `I` und `l` aus, um visuelle Verwechslungen bei der Übertragung zu
vermeiden. Führende `0x00`-Bytes werden eins-zu-eins auf führende `'1'`-Bytes
abgebildet. `encode_check` / `decode_check` hängen eine 4-Byte-Doppel-SHA-256-Prüfsumme
an bzw. verifizieren sie.

Da die Basis-58-Konvertierung Großzahl-Arithmetik mit `O(N^2)`-Dekodierkomplexität
verwendet, erzwingt `decode` das Limit `MAX_BASE58_INPUT_BYTES` (64 KiB) und
lehnt größere Eingaben mit `Base58Error.InputTooLong` ab. Verwenden Sie `base64`
für umfangreiche Binärnutzlasten.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` gibt Kleinbuchstaben (`0-9`, `a-f`) aus; `encode_upper` gibt
Großbuchstaben (`0-9`, `A-F`) aus. `decode` akzeptiert beide Schreibweisen und
lehnt Eingaben ungerader Länge mit
`HexError { kind: HexErrorKind.InvalidLength, position, message }` sowie
ungültige Zeichen mit `HexErrorKind.InvalidChar` ab.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` und `encode_bundle` erzeugen kanonische
`-----BEGIN <LABEL>-----`- / `-----END <LABEL>-----`-Umschläge mit auf 64
Zeichen umbrochenem Base64. `decode_all` validiert jeden Block der Reihe nach
und überspringt Präambeltext zwischen den Blöcken gemäß RFC 7468 §2 (und gibt
eine leere `List` zurück, falls kein Block vorhanden ist). `decode_one`
validiert das gesamte Bündel und gibt den ersten Block zurück (oder
`PemError.NoBlockFound`). Für inkrementelles Streaming ohne Scannen des restlichen
Bündels erstellen Sie einen `PemReader` mit `PemReader.new(&text)?` und rufen
`reader.next_block()` bis `Maybe.None` auf.

## `varint` — SQLite- und QUIC-Varints {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### SQLite-1–9-Byte-Varints {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-Endian-Kodierung mit 1–9 Bytes aus dem SQLite-Dateiformat: Die Bytes 1–8
tragen je 7 Datenbits plus ein MSB-Fortsetzungsbit, und Byte 9 (sofern erreicht)
trägt 8 Datenbits ohne Fortsetzungsbit. Der gesamte vorzeichenbehaftete
`Int64`-Bereich wird abgedeckt; negative Werte verwenden stets die 9-Byte-Form,
da Bit 63 gesetzt ist.

### QUIC-1/2/4/8-Byte-Varints (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Die oberen beiden Bits des ersten Bytes wählen die Wire-Breite: `00` = 1 Byte
(6-Bit, `< 64`), `01` = 2 Bytes (14-Bit, `< 16.384`), `10` = 4 Bytes (30-Bit,
`< 1.073.741.824`) und `11` = 8 Bytes (62-Bit, bis `QUIC_VARINT_MAX = 2^62 - 1`).
Encoder geben die kürzeste Form aus; Decoder akzeptieren jede gültige
RFC-9000-§16-Breite.

:::warning{title="Konvention für Tupel-Rückgabewerte und Überlaufverhalten"}
- `sqlite_decode(buf, start)` gibt `(value, bytes_consumed)` (1..9) zurück,
  während `quic_decode(buf, start)` `(value, next_pos)` (`start + len`)
  zurückgibt. Sowohl `sqlite_skip` als auch `quic_skip` liefern die nächste
  Cursor-Position `start + len`.
- `quic_encode_into` und `quic_encode` **brechen mit Panic ab**, wenn
  `value > QUIC_VARINT_MAX` gilt. Verwenden Sie an nicht vertrauenswürdigen
  Protokollgrenzen `quic_try_encode_into`, das
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })` liefert.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

Universelle Tag-Konstanten decken den X.509/PKIX-Satz ab: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) und `TAG_BMP_STRING` (`0x1E`).

### `DerReader` und Encoder {#derreader-and-encoders}

| Kategorie | API | Hinweise |
|----------|-----|-------|
| Konstruktion & Cursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` kopiert die Eingabe in eine eigene `List<Byte>` |
| Peek & Span | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspiziert kommende Elemente oder extrahiert rohe TBS-Bytes ohne Vorrücken |
| Framing | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` liefern begrenzte Unter-Reader |
| Primitive | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Strikte DER-Prüfungen (kanonisches Boolean `0x00`/`0xFF`, minimale Ganzzahlen, gültige ungenutzte Bits `0..=7`) |
| Strings & Zeit | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` liefert vorzeichenbehaftete `Int64`-UTC-Epochensekunden (`UTCTime` `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Encoder | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Geben kanonische DER-TLV-Elemente aus |

`BitString.into_parts(self)` verbraucht den Bit-String und liefert
`(List<Byte>, UInt8)` mit den Nutzlast-Oktetten und der Anzahl nachgestellter
ungenutzter Bits. X.509-Aufrufer können Gültigkeitszeiträume über
`CertValidity.unix_bounds()` in `core.security.x509` inspizieren.

## Siehe auch {#see-also}

- [`core.hash`](/de/docs/stdlib/hash) — kryptographische und nicht-kryptographische Digests kombiniert mit JCS, Base58Check und BSON-Kanonisierung
- [`core.security.auth-primitives`](/de/docs/stdlib/security/auth-primitives) — JWT (URL-sicheres Base64 + JSON) und COSE (kanonische CBOR-Kodierung)
- [`core.database.postgres`](/de/docs/stdlib/database-postgres) — PostgreSQL-Treiber auf Basis von `core.encoding.jsonb`
- [JSON-Kochbuch](/de/docs/cookbook/json) — Schemavalidierung und typisierte Extraktionsmuster über `JsonValue`
