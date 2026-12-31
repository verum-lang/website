---
sidebar_position: 34
title: encoding
description: Data encoding and serialization (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)
status: partial
status_detail: "Varint is stable under the interpreter; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack, and der carry partial interpreter coverage; pem remains unverified and native AOT parity is tracked separately."
---

# `core.encoding`

**Ring 2 (`data`) — Pure-Verum data encoding and serialization**

`core.encoding` provides pure-Verum encoders, decoders, and canonicalization
utilities for textual, binary, and cryptographic wire formats without C FFI
dependencies. All decoders enforce explicit nesting, length, or size bounds to
guard against adversarial inputs.

## Choosing a format {#choosing-a-format}

| Need | Submodule | Notes |
|------|-----------|-------|
| Human-readable config, REST APIs, logs | `core.encoding.json` | Strict RFC 8259 parser with bounded `parse_strict` and `decode_bytes_strict` |
| Format-agnostic interchange across codecs | `core.encoding.value` | Universal `Value` ADT with explicit lossy/lossless conversions |
| Deterministic JSON for signatures or hashing | `core.encoding.jcs` | RFC 8785 UTF-16 key ordering and compact emission |
| Addressing or patching JSON sub-trees | `core.encoding.json_pointer`, `core.encoding.json_patch` | RFC 6901 pointers and atomic RFC 6902 patch application |
| PostgreSQL binary JSONB wire payloads | `core.encoding.jsonb` | Version-prefixed UTF-8 JSON envelope (`0x01`); distinct from SQLite JSONB |
| Document stores, ObjectIds, typed binary docs | `core.encoding.bson` | BSON v1.1 with insertion-order and canonical encoders |
| Compact self-describing binary, COSE, WebAuthn | `core.encoding.cbor` | RFC 8949 definite/indefinite decode and deterministic §4.2 encode |
| Compact binary JSON alternative (RPC, caches) | `core.encoding.msgpack` | Full MessagePack wire types including `Ext` |
| URL-safe or standard byte-to-text transport | `core.encoding.base64`, `core.encoding.hex` | Take and return `Text` / `&Text` |
| TOTP secrets, DNSSEC NSEC3, Bitcoin/IPFS IDs | `core.encoding.base32`, `core.encoding.base58` | Take and return `&[Byte]` / `List<Byte>` |
| X.509 certificates, keys, PKIX structures | `core.encoding.pem`, `core.encoding.der` | RFC 7468 PEM framing and strict X.690 DER cursor/encoders |
| Compact integer wire framing | `core.encoding.varint` | SQLite 1–9 byte varints and QUIC 1/2/4/8-byte varints |

**LEB128** (Protocol Buffers little-endian varints) lives alongside its wire
format in `core.protobuf.wire` rather than being duplicated here.

## Quick start {#quick-start}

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

## Submodules

| Submodule | Purpose | Specification |
|-----------|---------|---------------|
| `encoding.json` | JSON parsing into `JsonValue` and serialization | RFC 8259 |
| `encoding.value` | Universal schema-less `Value` ADT and JSON conversions | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL version-prefixed binary JSONB envelope | PostgreSQL wire v1 |
| `encoding.jcs` | JSON Canonicalization Scheme (signing-deterministic) | RFC 8785 |
| `encoding.json_pointer` | Path syntax for JSON sub-value lookup | RFC 6901 |
| `encoding.json_patch` | Atomic JSON Patch document transformations | RFC 6902 |
| `encoding.bson` | Binary JSON document codec with canonical encoding | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | MessagePack binary encoder and decoder | MessagePack spec |
| `encoding.base64` | Base64 standard and URL-safe codecs (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard and ExtendedHex codecs (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Bitcoin-style Base58 and Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Lowercase/uppercase hex encoder and decoder (`Text`) | RFC 4648 §8 |
| `encoding.pem` | PEM textual envelope for DER blobs | RFC 7468 |
| `encoding.varint` | SQLite 1–9 byte varints and QUIC 1/2/4/8-byte varints | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules reader and encoders | X.690 |

The umbrella `core.encoding` re-exports core types and error definitions across
submodules, including `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`,
`parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString`, and
`Time` (re-export of `DerTime`).

## `json`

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

### Functions, accessors, and builders

| Item | Signature | Notes |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Full document; rejects trailing tokens; last duplicate key wins |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Enforces byte limit before allocation and rejects duplicate decoded keys (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Lossy UTF-8 conversion via `Text.from_utf8_lossy`, then `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Rejects invalid UTF-8 (`InvalidUnicode` at exact byte position), enforces `max_bytes`, and rejects duplicate keys |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Parses one leading JSON value and ignores trailing input |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Compact serialization in map iteration order |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Two-space indented serialization |
| `JsonValue` accessors | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Return `Bool` or `Maybe<...>` for typed extraction |
| Builders | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Free-function constructors for `JsonValue` |

### Semantics and built-in limits

`JsonValue` implements `PartialEq` and derives `Clone` (`CborValue`,
`Base32Alphabet`, and `DerTime` also derive `Clone`, and every `core.encoding`
error type implements `Display`, `Debug`, `PartialEq`, and `Eq`). Arrays compare element by element in order;
objects compare keys and corresponding values regardless of insertion order;
strings compare by Unicode content. `JsonInt` and `JsonFloat` compare equal
when they represent the exact same mathematical number (`9007199254740993`
differs from `9007199254740992.0`). A directly constructed
`JsonFloat(Float.nan())` compares unequal to itself, including inside arrays or
objects.

All parser entry points enforce internal safety ceilings: nesting depth 256
(`DepthLimit`), single string length 32 MiB (`StringTooLong`), array length
1,000,000 items (`ArrayTooLarge`), and object size 1,000,000 keys
(`ObjectTooLarge`). `parse_strict` and `decode_bytes_strict` additionally
reject negative limits (`InvalidLimit`), inputs exceeding `max_bytes`
(`DocumentTooLarge`), and repeated keys even when spelled differently via
Unicode escapes (such as `"name"` and `"\u006eame"`).

`JsonError` records 1-indexed `line`, 1-indexed UTF-8 byte `column`, and
0-indexed `byte_offset`. Parsing builds an owned value tree (`Text`, `List`,
`Map`) and always produces `JsonValue`; see the
[JSON cookbook](/docs/cookbook/json) for explicit field validation. Validate
floats for finiteness before calling `stringify` or `stringify_pretty`.

## `value`

`core.encoding.value` defines the universal schema-less `Value` ADT shared
across encoders so transformation and validation pipelines do not commit to a
single wire representation.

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

| Item | Signature | Behavior |
|------|-----------|----------|
| Constructors | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Construct `Value` variants directly |
| Validated constructors | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Require exactly 16 bytes; return `Maybe.None` otherwise |
| Inspection | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Scalar check is false for `VArray` and `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Structural equality; floats compare by IEEE-754 bit pattern (`to_bits()`) and `VMap` compares in entry order |
| `from_json` | `fn(&JsonValue) -> Value` | Lossless conversion; `JsonObject` entries preserve source map iteration order |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Rejects repeated `VMap` keys (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`), and `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Keeps last repeated map key; maps `VTimestamp` to `JsonInt` milliseconds and renders binary variants as lowercase hex strings prefixed with `bytes:`, `uuid:`, `decimal:`, or `ext(tag):` |

For example, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` becomes
`JsonString("bytes:000fa0ff")` under `to_json_lossy`.

## `jsonb`

`core.encoding.jsonb` implements the **PostgreSQL** binary JSONB wire envelope:
a 1-byte version prefix (`0x01`) followed by UTF-8 JSON text. It is consumed
directly by `core.database.postgres.wire.codec`.

:::note{title="PostgreSQL JSONB vs SQLite JSONB"}
PostgreSQL JSONB and SQLite JSONB share a name, not a wire format. SQLite's
binary JSONB uses tagged nibble headers with no version prefix and lives in
`core.database.sqlite.native.jsonb_binary_format`. Use `core.encoding.jsonb`
only for the PostgreSQL version-prefixed wire layout.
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

| Item | Signature | Behavior |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Wraps text with `JSONB_VERSION_1` |
| `JsonbValue` methods | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Access envelope fields or parse payload |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Prepends `0x01` without re-parsing or reformatting the JSON text |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Validates version byte (`1`) and UTF-8; defers JSON parsing |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Round-trip directly with `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Round-trip via `core.encoding.value.Value`; surfaces `ConvertError` inside `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON Canonicalization Scheme (RFC 8785)

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` produces deterministic JSON for cryptographic signing
(JWS-on-JSON, W3C Verifiable Credentials, DIDs, Matrix events, and signed build
manifests). `canonicalize` emits the canonical UTF-8 byte sequence directly;
`canonicalize_value` wraps the bytes as `Text`; `canonicalize_str` runs
`parse_strict` (rejecting duplicate keys even across Unicode escape spellings)
before canonicalizing.

| Rule | RFC 8785 | Effect |
|------|----------|--------|
| Object keys sorted by UTF-16 code units | §3.2.3 | `{"b":1,"a":2}` becomes `{"a":2,"b":1}` (`O(n log n)` merge sort) |
| No inter-token whitespace | §3.2.4 | Compact output |
| Integer-valued floats in safe integer range collapse | §3.2.2.1 | `1.0` becomes `1` |
| Minimal string escapes | §3.2.1 | Escapes only `"`, `\`, and control characters U+0000..U+001F |

Astral-plane code points (U+10000+) are expanded to UTF-16 surrogate pairs
before key comparison so ordering matches standard ECMAScript UTF-16 sorting.
Non-finite floats (`NaN`, ±Inf) return `JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901)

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

| Token syntax | Meaning |
|--------------|---------|
| `""` | Root of the document |
| `"/foo"` | Property `"foo"` |
| `"/foo/0"` | Index `0` of array `"foo"` |
| `"/a~1b"` | Property `"a/b"` (`~1` unescapes to `/`) |
| `"/m~0n"` | Property `"m~n"` (`~0` unescapes to `~`) |

`JsonPointer` provides immutable construction and inspection methods: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer`, and `parent(&self) -> JsonPointer`.

Per RFC 6901 §4, array index tokens forbid leading zeros (except `"0"` itself),
refuse `"-"` on read (`resolve` returns `Maybe.None`), and guard against 64-bit
integer overflow. Pointers larger than `MAX_JSON_POINTER_BYTES` (64 KiB) return
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902)

`core.encoding.json_patch` parses and atomically applies RFC 6902 patch arrays
using RFC 6901 JSON Pointers.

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

| Operation | Required fields | Behavior |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Sets object member, replaces root `""`, or writes/appends (`"-"`) an array element |
| `remove` | `path` | Deletes an existing object key or array element; fails with `TargetNotFound` if absent |
| `replace` | `path`, `value` | Replaces an existing target; fails with `TargetNotFound` if absent |
| `move` | `from`, `path` | Reads and removes `from`, then writes to `path` |
| `copy` | `from`, `path` | Reads `from` and writes a copy to `path` |
| `test` | `path`, `value` | Checks equality using `JsonValue` `PartialEq`; fails with `TestFailed` on mismatch |

**Atomicity (RFC 6902 §5):** `apply` deep-clones `doc` before executing the
sequence of operations. If any operation returns an error, `*doc` is restored
to the pre-patch snapshot so callers observe mutation only when the entire
patch succeeds.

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

## `bson` — Binary JSON (BSON v1.1)

`core.encoding.bson` implements the BSON v1.1 binary document codec in pure
Verum, supporting all canonical element types, little-endian framing, fluent
document construction, and deterministic key-sorted encoding for content
hashing.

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

### Functions and types

| Item | Signature / Methods | Notes |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Preserves field insertion order |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Sorts document keys lexicographically by raw UTF-8 bytes for content-deterministic hashing |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Returns `BsonV_Document(Heap<BsonDocument>)`; rejects trailing bytes (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Structural equality; floats compare by `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12-byte ObjectId; first 4 bytes are big-endian epoch seconds |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Order-sensitive field list |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, typed helpers `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key`, and `build(self) -> BsonDocument` | Fluent document assembly |
| Wire constants | Type tags `BSON_DOUBLE` (`0x01`) through `BSON_MAX_KEY` (`0x7F`) and `BSON_MIN_KEY` (`0xFF`); binary subtypes `BSON_BIN_GENERIC` (`0x00`) through `BSON_BIN_SENSITIVE` (`0x08`) | Match BSON v1.1 wire spec |

Deprecated wire tags (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F`
Code-with-scope) are accepted on `decode` and mapped to modern replacements
(`BsonV_Null`, `BsonV_String`, or `BsonV_Code` with scope dropped); re-encoding
always emits the canonical replacement tag. `BsonDocument.equals` is
order-sensitive; for key-order-independent equivalence, compare bytes produced
by `encode_canonical`.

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

## `cbor` — Concise Binary Object Representation (RFC 8949)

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

Compact self-describing binary format used by COSE (RFC 9052), CWT (RFC 8392),
WebAuthn attestation, and CoAP payloads. `from_signed(v)` encodes non-negative
values as `CborUint` (major 0) and negative values as `CborNint((-1 - v) as
UInt64)` (major 1), where payload `0` represents `-1`.

`CborValue` exposes `Maybe`-returning read accessors:

| Method | Return type | Notes |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Handles both `CborUint` and `CborNint` when the value fits in signed `Int` |
| `as_text(&self)` | `Maybe<Text>` | Clones `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Extracts `CborMap` entries |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Extracts `CborArray` items |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Clones `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Extracts `CborBool` |

The decoder accepts definite and indefinite-length forms; the encoder always
emits definite-length encoding per RFC 8949 §4.1. Half-precision (`f16`) and
single-precision (`f32`) payloads widen to `CborF64` via bit-exact conversion.
Malformed UTF-8 text strings — including indefinite-length chunks that split a
multi-byte Unicode scalar across chunk boundaries — return
`CborError.InvalidUtf8`. `encode_canonical` sorts map keys by encoded byte
order per RFC 8949 §4.2 for deterministic signing.

## `msgpack` — MessagePack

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

The encoder automatically selects the smallest wire representation for each
integer and container. The decoder handles every fixed, 8-bit, 16-bit, and
32-bit length variant, validates UTF-8 strictly on `Str` (`InvalidUtf8`) while
preserving arbitrary byte sequences in `Bin` and `Ext`, and rejects trailing
bytes after the root value (`TrailingBytes`). All six `MAX_MSGPACK_*` limits
bound memory allocation and recursion depth on untrusted inputs.

## `base64` — RFC 4648 §4 / §5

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

`encode` uses the standard `+`/`/` alphabet with `=` padding. `encode_url` (and
its explicit alias `encode_url_no_pad`) uses the URL-safe `-`/`_` alphabet
without padding, matching JOSE/JWT conventions. `decode_url_no_pad` is an alias
for `decode_url`.

### Canonicality

Both decoders enforce RFC 4648 §3.5: non-significant trailing bits in the final
character must be zero (otherwise `Base64ErrorKind.InvalidPadding`). Both also
reject non-canonical padding shapes so distinct encoded strings cannot alias
the same byte payload in token or fingerprint checks:

| `n % 4` | Standard `decode` | URL-safe `decode_url` |
|---------|-------------------|-----------------------|
| 0 | Accepted (validates pad count 0, 1, or 2 and trailing group match) | Accepted (same rules if `=` present) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (dangling character) |
| 2 | Requires `==` (`AABB==`); rejects `AA` (`InvalidLength`) | Accepts `AA` (no pad) or `AA==`; rejects `AA=` (`InvalidLength`) |
| 3 | Requires `=` (`AAA=`); rejects `AAA` (`InvalidLength`) | Accepts `AAA` (no pad) or `AAA=`; rejects `AAA==` (`InvalidLength`) |

Malformatted padding inside a multiple-of-4 string (such as more than two `=`
characters, `A===`, or non-zero trailing bits) reports
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7

:::note{title="Byte-slice API (&[Byte] / List<Byte>)"}
Unlike `core.encoding.base64` and `core.encoding.hex` — which encode to `Text`
and decode from `&Text` — **`core.encoding.base32` and `core.encoding.base58`
operate on `&[Byte]` and return `List<Byte>`**. Convert with `.as_bytes()` or
`Text.from_utf8(...)` when interoperating with `Text`.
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

The `Standard` alphabet (`A-Z`, `2-7`) is used by TOTP/HOTP secrets and onion
v3 addresses. The `ExtendedHex` alphabet (`0-9`, `A-V`) preserves bytewise sort
order and is used by DNSSEC NSEC3 hashed-owner names. Encoders emit uppercase
with `=` padding to a multiple of 8 bytes; decoders are case-insensitive.

### Canonicality

Unused low bits in the final quintet must be zero (`Base32Error.TrailingBits`).
Only RFC 4648 canonical pad counts `{0, 1, 3, 4, 6}` are accepted; non-canonical
counts fail with `Base32Error.InvalidLength(pad)`:

| `pad` | Valid | Bytes encoded |
|-------|-------|---------------|
| 0 | Yes | 5 (full block) |
| 1 | Yes | 4 |
| 2 | No | Non-canonical |
| 3 | Yes | 3 |
| 4 | Yes | 2 |
| 5 | No | Non-canonical |
| 6 | Yes | 1 |
| 7, 8 | No | Non-canonical |

`decode_no_pad` and `decode_hex_no_pad` ignore ASCII whitespace and accept
unpadded inputs (such as authenticator QR secrets) before applying the same
canonicality and trailing-bits checks.

## `base58` — Bitcoin-style Base58 and Base58Check

Like `base32`, `core.encoding.base58` operates on `&[Byte]` inputs and returns
`List<Byte>` outputs rather than `Text`.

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

The alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` omits
`0`, `O`, `I`, and `l` to avoid visual transcription errors. Leading `0x00`
bytes map one-to-one to leading `'1'` bytes. `encode_check` / `decode_check`
append and verify a 4-byte double-SHA-256 tail checksum.

Because radix-58 conversion uses big-integer arithmetic with `O(N^2)` decode
complexity, `decode` enforces `MAX_BASE58_INPUT_BYTES` (64 KiB) and rejects
larger inputs with `Base58Error.InputTooLong`. Use `base64` for bulk binary
payloads.

## `hex` — RFC 4648 §8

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

`encode` emits lowercase digits (`0-9`, `a-f`); `encode_upper` emits uppercase
(`0-9`, `A-F`). `decode` accepts both cases and rejects odd-length inputs with
`HexError { kind: HexErrorKind.InvalidLength, position, message }` and invalid
characters with `HexErrorKind.InvalidChar`.

## `pem` — RFC 7468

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

`encode_block` and `encode_bundle` emit canonical `-----BEGIN <LABEL>-----` /
`-----END <LABEL>-----` envelopes with Base64 wrapped at 64 characters.
`decode_all` validates every block in order and skips inter-block preamble text
per RFC 7468 §2 (returning an empty `List` when no block is present).
`decode_one` validates the whole bundle and returns its first block (or
`PemError.NoBlockFound`). For incremental streaming without scanning the rest
of a bundle, construct a `PemReader` with `PemReader.new(&text)?` and call
`reader.next_block()` until `Maybe.None`.

## `varint` — SQLite and QUIC varints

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

### SQLite 1–9 byte varints

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Big-endian 1–9 byte encoding used by the SQLite file format: bytes 1–8 carry 7
data bits plus an MSB continuation bit, and byte 9 (when reached) carries 8
data bits with no continuation bit. The full signed `Int64` range is covered;
negative values always use the 9-byte form because bit 63 is set.

### QUIC 1/2/4/8-byte varints (RFC 9000 §16)

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

The top two bits of the first byte select the wire width: `00` = 1 byte
(6-bit, `< 64`), `01` = 2 bytes (14-bit, `< 16,384`), `10` = 4 bytes (30-bit,
`< 1,073,741,824`), and `11` = 8 bytes (62-bit, up to `QUIC_VARINT_MAX = 2^62 - 1`).
Encoders emit the shortest form; decoders accept any valid RFC 9000 §16 width.

:::warning{title="Tuple return convention and overflow behavior"}
- `sqlite_decode(buf, start)` returns `(value, bytes_consumed)` (1..9), while
  `quic_decode(buf, start)` returns `(value, next_pos)` (`start + len`). Both
  `sqlite_skip` and `quic_skip` return the next cursor position `start + len`.
- `quic_encode_into` and `quic_encode` **panic** if `value > QUIC_VARINT_MAX`.
  At untrusted protocol boundaries, use `quic_try_encode_into`, which returns
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690)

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

Universal tag constants cover the X.509/PKIX set: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`), and `TAG_BMP_STRING` (`0x1E`).

### `DerReader` and encoders

| Category | API | Notes |
|----------|-----|-------|
| Construction & cursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` copies input into an owned `List<Byte>` |
| Peek & span | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspect upcoming elements or extract raw TBS bytes without advancing |
| Framing | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` return bounded sub-readers |
| Primitives | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Strict DER checks (canonical boolean `0x00`/`0xFF`, minimal integers, valid unused bits `0..=7`) |
| Strings & time | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` returns signed `Int64` UTC epoch seconds (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Encoders | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Emit canonical DER TLV elements |

`BitString.into_parts(self)` consumes the bit string and returns
`(List<Byte>, UInt8)` containing the payload octets and trailing unused-bit
count. X.509 callers can inspect validity windows via
`CertValidity.unix_bounds()` in `core.security.x509`.

## See also

- [`core.hash`](/docs/stdlib/hash) — cryptographic and non-cryptographic digests paired with JCS, Base58Check, and BSON canonicalization
- [`core.security.auth-primitives`](/docs/stdlib/security/auth-primitives) — JWT (URL-safe Base64 + JSON) and COSE (CBOR canonical encoding)
- [`core.database.postgres`](/docs/stdlib/database-postgres) — PostgreSQL driver using `core.encoding.jsonb`
- [JSON cookbook](/docs/cookbook/json) — schema validation and typed extraction patterns over `JsonValue`
