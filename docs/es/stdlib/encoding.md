---
sidebar_position: 34
title: encoding
description: "Codificación y serialización de datos (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hexadecimal, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Varint es estable bajo el intérprete; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack y der tienen cobertura parcial en el intérprete; pem sigue sin verificar y la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/es/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Anillo 2 (`data`) — Codificación y serialización de datos en Verum puro**

`core.encoding` proporciona codificadores, decodificadores y utilidades de
canonización en Verum puro para formatos de cable textuales, binarios y
criptográficos sin dependencias FFI en C. Todos los decodificadores imponen
límites explícitos de anidamiento, longitud o tamaño para proteger frente a
entradas adversarias.

## Elección de un formato {#choosing-a-format}

| Necesidad | Submódulo | Notas |
|------|-----------|-------|
| Configuración legible por humanos, APIs REST, registros | `core.encoding.json` | Analizador estricto RFC 8259 con `parse_strict` y `decode_bytes_strict` acotados |
| Intercambio agnóstico de formato entre códecs | `core.encoding.value` | ADT universal `Value` con conversiones explícitas con pérdida o sin pérdida |
| JSON determinista para firmas o resúmenes hash | `core.encoding.jcs` | Ordenamiento de claves UTF-16 RFC 8785 y emisión compacta |
| Direccionamiento o parcheo de subárboles JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Punteros RFC 6901 y aplicación atómica de parches RFC 6902 |
| Cargas útiles binarias JSONB de cable en PostgreSQL | `core.encoding.jsonb` | Envoltorio JSON UTF-8 con prefijo de versión (`0x01`); distinto del JSONB de SQLite |
| Almacenes documentales, ObjectIds, documentos binarios tipados | `core.encoding.bson` | BSON v1.1 con codificadores en orden de inserción y canónico |
| Binario compacto autodescriptivo, COSE, WebAuthn | `core.encoding.cbor` | Decodificación definida/indefinida RFC 8949 y codificación determinista §4.2 |
| Alternativa binaria compacta a JSON (RPC, cachés) | `core.encoding.msgpack` | Tipos de cable completos de MessagePack incluido `Ext` |
| Transporte seguro para URL o estándar de bytes a texto | `core.encoding.base64`, `core.encoding.hex` | Reciben y devuelven `Text` / `&Text` |
| Secretos TOTP, DNSSEC NSEC3, IDs Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Reciben y devuelven `&[Byte]` / `List<Byte>` |
| Certificados X.509, claves, estructuras PKIX | `core.encoding.pem`, `core.encoding.der` | Entramado PEM RFC 7468 y cursor/codificadores estrictos DER X.690 |
| Entramado compacto de enteros en el cable | `core.encoding.varint` | Varints de 1–9 bytes de SQLite y varints de 1/2/4/8 bytes de QUIC |

**LEB128** (varints little-endian de Protocol Buffers) reside junto a su
formato de cable en `core.protobuf.wire` en lugar de duplicarse aquí.

## Inicio rápido {#quick-start}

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

## Submódulos {#submodules}

| Submódulo | Propósito | Especificación |
|-----------|-----------|----------------|
| `encoding.json` | Análisis de JSON en `JsonValue` y serialización | RFC 8259 |
| `encoding.value` | ADT universal sin esquema `Value` y conversiones JSON | `core.encoding.value` |
| `encoding.jsonb` | Envoltorio JSONB binario con prefijo de versión de PostgreSQL | Cable PostgreSQL v1 |
| `encoding.jcs` | JSON Canonicalization Scheme (determinista para firma) | RFC 8785 |
| `encoding.json_pointer` | Sintaxis de ruta para búsqueda de subvalores JSON | RFC 6901 |
| `encoding.json_patch` | Transformaciones atómicas de documentos JSON Patch | RFC 6902 |
| `encoding.bson` | Códec de documentos Binary JSON con codificación canónica | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Codificador y decodificador binario MessagePack | Especificación MessagePack |
| `encoding.base64` | Códecs Base64 estándar y seguro para URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Códecs Base32 Standard y ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 y Base58Check al estilo Bitcoin (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Codificador y decodificador hexadecimal minúsculas/mayúsculas (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Envoltorio textual PEM para blobs DER | RFC 7468 |
| `encoding.varint` | Varints de 1–9 bytes de SQLite y varints de 1/2/4/8 bytes de QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Lector y codificadores ASN.1 Distinguished Encoding Rules | X.690 |

El módulo paraguas `core.encoding` reexporta tipos fundamentales y definiciones
de errores de los submódulos, incluidos `JsonValue`, `JsonError`,
`JsonErrorKind`, `parse`, `parse_value`, `stringify`, `stringify_pretty`,
`Value`, `ConvertError`, `JsonbValue`, `JsonbError`, `JSONB_VERSION_1`,
`BsonValue`, `BsonDocument`, `BsonDocumentBuilder`, `BsonObjectId`,
`BsonBinary`, `BsonRegex`, `BsonTimestamp`, `BsonError`, `CborValue`,
`CborError`, `MAX_CBOR_NESTING`, `Base64Error`, `Base64ErrorKind`,
`Base32Error`, `Base58Error`, `HexError`, `HexErrorKind`, `VarintError`,
`VarintErrorKind`, `QUIC_VARINT_MAX`, `DerReader`, `DerError`, `DerErrorKind`,
`Tag`, `TagClass`, `BitString` y `Time` (reexportación de `DerTime`).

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

### Funciones, descriptores de acceso y constructores {#functions-accessors-and-builders}

| Elemento | Firma | Notas |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Documento completo; rechaza tokens finales; prevalece la última clave duplicada |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Impone límite en bytes antes de asignar memoria y rechaza claves decodificadas duplicadas (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Conversión UTF-8 con pérdida mediante `Text.from_utf8_lossy`, luego `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Rechaza UTF-8 inválido (`InvalidUnicode` en la posición exacta en bytes), impone `max_bytes` y rechaza claves duplicadas |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Analiza un valor JSON inicial e ignora la entrada restante |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Serialización compacta en orden de iteración del mapa |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serialización con sangría de dos espacios |
| Descriptores de `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Devuelven `Bool` o `Maybe<...>` para extracción tipada |
| Constructores | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Constructores mediante funciones libres para `JsonValue` |

### Semántica y límites integrados {#semantics-and-built-in-limits}

`JsonValue` implementa `PartialEq` y deriva `Clone` (`CborValue`,
`Base32Alphabet` y `DerTime` también derivan `Clone`, y cada tipo de error de
`core.encoding` implementa `Display`, `Debug`, `PartialEq` y `Eq`). Los arreglos se comparan elemento por
elemento en orden; los objetos comparan claves y sus valores correspondientes sin
importar el orden de inserción; las cadenas se comparan por su contenido Unicode.
`JsonInt` y `JsonFloat` se comparan como iguales cuando representan exactamente el
mismo número matemático (`9007199254740993` difiere de `9007199254740992.0`). Un
`JsonFloat(Float.nan())` construido directamente se compara como desigual a sí
mismo, incluso dentro de arreglos u objetos.

Todos los puntos de entrada del analizador imponen techos internos de seguridad:
profundidad de anidamiento 256 (`DepthLimit`), longitud de cadena individual
32 MiB (`StringTooLong`), longitud de arreglo 1.000.000 elementos
(`ArrayTooLarge`) y tamaño de objeto 1.000.000 claves (`ObjectTooLarge`).
`parse_strict` y `decode_bytes_strict` rechazan además límites negativos
(`InvalidLimit`), entradas que excedan `max_bytes` (`DocumentTooLarge`) y claves
repetidas incluso cuando se escriben de forma distinta mediante escapes Unicode
(como `"name"` y `"\u006eame"`).

`JsonError` registra `line` indexado desde 1, `column` de byte UTF-8 indexado
desde 1 y `byte_offset` indexado desde 0. El análisis construye un árbol de
valores en propiedad (`Text`, `List`, `Map`) y siempre produce `JsonValue`;
consulte el [recetario JSON](/es/docs/cookbook/json) para validación explícita de
campos. Valide que los flotantes sean finitos antes de llamar a `stringify` o
`stringify_pretty`.

## `value` {#value}

`core.encoding.value` define el ADT universal sin esquema `Value` compartido
entre codificadores para que las canalizaciones de transformación y validación no
se aten a una única representación de cable.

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

| Elemento | Firma | Comportamiento |
|------|-----------|----------------|
| Constructores | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Construyen variantes `Value` directamente |
| Constructores validados | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Exigen exactamente 16 bytes; devuelven `Maybe.None` en caso contrario |
| Inspección | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | La comprobación escalar es falsa para `VArray` y `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Igualdad estructural; los flotantes se comparan por patrón de bits IEEE-754 (`to_bits()`) y `VMap` se compara en orden de entrada |
| `from_json` | `fn(&JsonValue) -> Value` | Conversión sin pérdida; las entradas de `JsonObject` conservan el orden de iteración del mapa origen |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Rechaza claves `VMap` repetidas (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) y `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Conserva la última clave de mapa repetida; asigna `VTimestamp` a `JsonInt` milisegundos y renderiza variantes binarias como cadenas hexadecimales en minúsculas con prefijo `bytes:`, `uuid:`, `decimal:` o `ext(tag):` |

Por ejemplo, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` se convierte en
`JsonString("bytes:000fa0ff")` bajo `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implementa el envoltorio binario JSONB de cable de
**PostgreSQL**: un prefijo de versión de 1 byte (`0x01`) seguido de texto JSON
UTF-8. Lo consume directamente `core.database.postgres.wire.codec`.

:::note{title="JSONB de PostgreSQL frente a JSONB de SQLite"}
JSONB de PostgreSQL y JSONB de SQLite comparten un nombre, no un formato de
cable. El JSONB binario de SQLite utiliza cabeceras de *nibble* etiquetadas sin
prefijo de versión y reside en
`core.database.sqlite.native.jsonb_binary_format`. Use `core.encoding.jsonb`
únicamente para la disposición de cable con prefijo de versión de PostgreSQL.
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

| Elemento | Firma | Comportamiento |
|------|-----------|----------------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Envuelve texto con `JSONB_VERSION_1` |
| Métodos de `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Accede a los campos del envoltorio o analiza la carga útil |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Antepone `0x01` sin volver a analizar ni reformatear el texto JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Valida el byte de versión (`1`) y UTF-8; difiere el análisis JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Ida y vuelta directa con `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Ida y vuelta mediante `core.encoding.value.Value`; expone `ConvertError` dentro de `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — Esquema de canonización JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` produce JSON determinista para firma criptográfica
(JWS-on-JSON, W3C Verifiable Credentials, DIDs, eventos Matrix y manifiestos de
compilación firmados). `canonicalize` emite directamente la secuencia canónica de
bytes UTF-8; `canonicalize_value` envuelve los bytes como `Text`;
`canonicalize_str` ejecuta `parse_strict` (rechazando claves duplicadas incluso
entre grafías de escapes Unicode) antes de canonizar.

| Regla | RFC 8785 | Efecto |
|------|----------|--------|
| Claves de objeto ordenadas por unidades de código UTF-16 | §3.2.3 | `{"b":1,"a":2}` pasa a `{"a":2,"b":1}` (`merge sort` `O(n log n)`) |
| Sin espacios en blanco entre tokens | §3.2.4 | Salida compacta |
| Los flotantes de valor entero en rango entero seguro colapsan | §3.2.2.1 | `1.0` pasa a `1` |
| Escapes mínimos de cadena | §3.2.1 | Escapa solo `"`, `\` y caracteres de control U+0000..U+001F |

Los puntos de código del plano astral (U+10000+) se expanden a pares
sustitutos UTF-16 antes de comparar claves para que el ordenamiento coincida con
el ordenamiento estándar UTF-16 de ECMAScript. Los flotantes no finitos (`NaN`,
±Inf) devuelven `JcsError.UnsupportedValue`.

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

| Sintaxis de token | Significado |
|--------------|-------------|
| `""` | Raíz del documento |
| `"/foo"` | Propiedad `"foo"` |
| `"/foo/0"` | Índice `0` del arreglo `"foo"` |
| `"/a~1b"` | Propiedad `"a/b"` (`~1` desescapa a `/`) |
| `"/m~0n"` | Propiedad `"m~n"` (`~0` desescapa a `~`) |

`JsonPointer` proporciona métodos inmutables de construcción e inspección:
`root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`,
`depth(&self) -> Int`, `push(&self, token: Text) -> JsonPointer` y
`parent(&self) -> JsonPointer`.

Conforme a RFC 6901 §4, los tokens de índice de arreglo prohíben ceros a la
izquierda (salvo `"0"` mismo), rechazan `"-"` en lectura (`resolve` devuelve
`Maybe.None`) y protegen contra desbordamiento entero de 64 bits. Los punteros
mayores que `MAX_JSON_POINTER_BYTES` (64 KiB) devuelven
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

`core.encoding.json_patch` analiza y aplica atómicamente arreglos de parches RFC
6902 utilizando punteros JSON RFC 6901.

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

| Operación | Campos requeridos | Comportamiento |
|-----------|-----------------|----------------|
| `add` | `path`, `value` | Establece miembro de objeto, reemplaza la raíz `""` o escribe/añade al final (`"-"`) un elemento de arreglo |
| `remove` | `path` | Elimina una clave de objeto o elemento de arreglo existente; falla con `TargetNotFound` si no existe |
| `replace` | `path`, `value` | Reemplaza un destino existente; falla con `TargetNotFound` si no existe |
| `move` | `from`, `path` | Lee y elimina `from`, luego escribe en `path` |
| `copy` | `from`, `path` | Lee `from` y escribe una copia en `path` |
| `test` | `path`, `value` | Comprueba igualdad usando `PartialEq` de `JsonValue`; falla con `TestFailed` si no coincide |

**Atomicidad (RFC 6902 §5):** `apply` realiza un clonado profundo de `doc`
antes de ejecutar la secuencia de operaciones. Si cualquier operación devuelve un
error, `*doc` se restaura a la instantánea previa al parche para que los
llamadores observen mutación únicamente cuando todo el parche tiene éxito.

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

## `bson` — Binary JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` implementa el códec binario de documentos BSON v1.1 en
Verum puro, con soporte para todos los tipos de elementos canónicos, entramado
little-endian, construcción fluida de documentos y codificación determinista con
claves ordenadas para hashing de contenido.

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

### Funciones y tipos {#functions-and-types}

| Elemento | Firma / Métodos | Notas |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Conserva el orden de inserción de los campos |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Ordena las claves del documento lexicográficamente por bytes UTF-8 en crudo para hashing determinista por contenido |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Devuelve `BsonV_Document(Heap<BsonDocument>)`; rechaza bytes finales (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Igualdad estructural; los flotantes se comparan por `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId de 12 bytes; los primeros 4 bytes son segundos de época en big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Lista de campos sensible al orden |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, ayudantes tipados `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` y `build(self) -> BsonDocument` | Ensamblado fluido de documentos |
| Constantes de cable | Etiquetas de tipo `BSON_DOUBLE` (`0x01`) hasta `BSON_MAX_KEY` (`0x7F`) y `BSON_MIN_KEY` (`0xFF`); subtipos binarios `BSON_BIN_GENERIC` (`0x00`) hasta `BSON_BIN_SENSITIVE` (`0x08`) | Coinciden con la especificación de cable BSON v1.1 |

Las etiquetas de cable obsoletas (`0x06` Undefined, `0x0C` DBPointer, `0x0E`
Symbol, `0x0F` Code-with-scope) se aceptan en `decode` y se asignan a sus
reemplazos modernos (`BsonV_Null`, `BsonV_String` o `BsonV_Code` descartando el
ámbito); recodificar siempre emite la etiqueta de reemplazo canónica.
`BsonDocument.equals` es sensible al orden; para equivalencia independiente del
orden de claves, compare los bytes producidos por `encode_canonical`.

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

Formato binario compacto y autodescriptivo utilizado por COSE (RFC 9052), CWT
(RFC 8392), atestación WebAuthn y cargas útiles CoAP. `from_signed(v)` codifica
valores no negativos como `CborUint` (mayor 0) y valores negativos como
`CborNint((-1 - v) as UInt64)` (mayor 1), donde la carga útil `0` representa
`-1`.

`CborValue` expone descriptores de acceso de lectura que devuelven `Maybe`:

| Método | Tipo de retorno | Notas |
|--------|-----------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Maneja tanto `CborUint` como `CborNint` cuando el valor cabe en `Int` con signo |
| `as_text(&self)` | `Maybe<Text>` | Clona `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Extrae las entradas de `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Extrae los elementos de `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Clona `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Extrae `CborBool` |

El decodificador acepta formas de longitud definida e indefinida; el codificador
siempre emite codificación de longitud definida conforme a RFC 8949 §4.1. Las
cargas útiles de precisión media (`f16`) y precisión simple (`f32`) se amplían a
`CborF64` mediante conversión exacta de bits. Las cadenas de texto UTF-8
malformadas —incluidos fragmentos de longitud indefinida que dividen un escalar
Unicode multibyte entre fronteras de fragmento— devuelven
`CborError.InvalidUtf8`. `encode_canonical` ordena las claves de mapa por orden
de bytes codificados conforme a RFC 8949 §4.2 para firma determinista.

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

El codificador selecciona automáticamente la representación en cable más pequeña
para cada entero y contenedor. El decodificador maneja cada variante de longitud
fija, de 8 bits, 16 bits y 32 bits, valida UTF-8 estrictamente en `Str`
(`InvalidUtf8`) mientras preserva secuencias arbitrarias de bytes en `Bin` y
`Ext`, y rechaza bytes finales tras el valor raíz (`TrailingBytes`). Los seis
límites `MAX_MSGPACK_*` acotan la asignación de memoria y la profundidad de
recursión sobre entradas no confiables.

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

`encode` utiliza el alfabeto estándar `+`/`/` con relleno `=`. `encode_url` (y
su alias explícito `encode_url_no_pad`) utiliza el alfabeto seguro para URL
`-`/`_` sin relleno, coincidiendo con las convenciones JOSE/JWT.
`decode_url_no_pad` es un alias de `decode_url`.

### Canonicidad {#canonicality}

Ambos decodificadores aplican RFC 4648 §3.5: los bits finales no significativos
en el último carácter deben ser cero (en caso contrario
`Base64ErrorKind.InvalidPadding`). Ambos también rechazan formas de relleno no
canónicas para que cadenas codificadas distintas no puedan producir alias de la
misma carga útil de bytes en comprobaciones de tokens o huellas digitales:

| `n % 4` | `decode` estándar | `decode_url` seguro para URL |
|---------|-------------------|------------------------------|
| 0 | Aceptado (valida conteo de relleno 0, 1 o 2 y coincidencia del grupo final) | Aceptado (mismas reglas si `=` está presente) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (carácter suelto) |
| 2 | Exige `==` (`AABB==`); rechaza `AA` (`InvalidLength`) | Acepta `AA` (sin relleno) o `AA==`; rechaza `AA=` (`InvalidLength`) |
| 3 | Exige `=` (`AAA=`); rechaza `AAA` (`InvalidLength`) | Acepta `AAA` (sin relleno) o `AAA=`; rechaza `AAA==` (`InvalidLength`) |

Un relleno malformado dentro de una cadena múltiplo de 4 (como más de dos
caracteres `=`, `A===` o bits finales distintos de cero) informa
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API sobre porciones de bytes (&[Byte] / List<Byte>)"}
A diferencia de `core.encoding.base64` y `core.encoding.hex` —que codifican a
`Text` y decodifican desde `&Text`—, **`core.encoding.base32` y
`core.encoding.base58` operan sobre `&[Byte]` y devuelven `List<Byte>`**.
Convierta con `.as_bytes()` o `Text.from_utf8(...)` al interoperar con `Text`.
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

El alfabeto `Standard` (`A-Z`, `2-7`) se utiliza en secretos TOTP/HOTP y
direcciones onion v3. El alfabeto `ExtendedHex` (`0-9`, `A-V`) preserva el orden
de ordenación byte a byte y se utiliza en nombres de propietarios con hash
DNSSEC NSEC3. Los codificadores emiten mayúsculas con relleno `=` hasta un
múltiplo de 8 bytes; los decodificadores son insensibles a mayúsculas.

### Canonicidad {#canonicality-1}

Los bits bajos sin usar en el quinteto final deben ser cero
(`Base32Error.TrailingBits`). Solo se aceptan los conteos de relleno canónicos
RFC 4648 `{0, 1, 3, 4, 6}`; los conteos no canónicos fallan con
`Base32Error.InvalidLength(pad)`:

| `pad` | Válido | Bytes codificados |
|-------|--------|-------------------|
| 0 | Sí | 5 (bloque completo) |
| 1 | Sí | 4 |
| 2 | No | No canónico |
| 3 | Sí | 3 |
| 4 | Sí | 2 |
| 5 | No | No canónico |
| 6 | Sí | 1 |
| 7, 8 | No | No canónico |

`decode_no_pad` y `decode_hex_no_pad` ignoran espacios en blanco ASCII y aceptan
entradas sin relleno (como secretos QR de autenticadores) antes de aplicar las
mismas comprobaciones de canonicidad y bits finales.

## `base58` — Base58 al estilo Bitcoin y Base58Check {#base58-bitcoin-style-base58-and-base58check}

Al igual que `base32`, `core.encoding.base58` opera sobre entradas `&[Byte]` y
devuelve salidas `List<Byte>` en lugar de `Text`.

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

El alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` omite
`0`, `O`, `I` y `l` para evitar errores de transcripción visual. Los bytes
`0x00` iniciales se corresponden uno a uno con bytes `'1'` iniciales.
`encode_check` / `decode_check` añaden y verifican una suma de verificación final
doble-SHA-256 de 4 bytes.

Dado que la conversión en base 58 emplea aritmética de enteros grandes con
complejidad de decodificación `O(N^2)`, `decode` impone
`MAX_BASE58_INPUT_BYTES` (64 KiB) y rechaza entradas mayores con
`Base58Error.InputTooLong`. Use `base64` para cargas útiles binarias masivas.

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

`encode` emite dígitos en minúsculas (`0-9`, `a-f`); `encode_upper` emite
mayúsculas (`0-9`, `A-F`). `decode` acepta ambas grafías y rechaza entradas de
longitud impar con `HexError { kind: HexErrorKind.InvalidLength, position, message }`
y caracteres inválidos con `HexErrorKind.InvalidChar`.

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

`encode_block` y `encode_bundle` emiten envoltorios canónicos
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` con Base64 ajustado a 64
caracteres. `decode_all` valida cada bloque en orden y omite el texto de
preámbulo entre bloques conforme a RFC 7468 §2 (devolviendo una `List` vacía
cuando no hay ningún bloque). `decode_one` valida todo el paquete y devuelve su
primer bloque (o `PemError.NoBlockFound`). Para transmisión incremental sin
explorar el resto de un paquete, construya un `PemReader` con
`PemReader.new(&text)?` y llame a `reader.next_block()` hasta obtener
`Maybe.None`.

## `varint` — varints de SQLite y QUIC {#varint-sqlite-and-quic-varints}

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

### Varints de 1–9 bytes de SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Codificación big-endian de 1–9 bytes utilizada por el formato de archivo de
SQLite: los bytes 1–8 portan 7 bits de datos más un bit MSB de continuación, y el
byte 9 (cuando se alcanza) porta 8 bits de datos sin bit de continuación. Se
cubre todo el rango con signo `Int64`; los valores negativos utilizan siempre la
forma de 9 bytes porque el bit 63 está activo.

### Varints de 1/2/4/8 bytes de QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Los dos bits superiores del primer byte seleccionan el ancho en el cable: `00` =
1 byte (6 bits, `< 64`), `01` = 2 bytes (14 bits, `< 16,384`), `10` = 4 bytes
(30 bits, `< 1,073,741,824`) y `11` = 8 bytes (62 bits, hasta
`QUIC_VARINT_MAX = 2^62 - 1`). Los codificadores emiten la forma más corta; los
decodificadores aceptan cualquier ancho válido según RFC 9000 §16.

:::warning{title="Convención de retorno en tupla y comportamiento de desbordamiento"}
- `sqlite_decode(buf, start)` devuelve `(value, bytes_consumed)` (1..9),
  mientras que `quic_decode(buf, start)` devuelve `(value, next_pos)`
  (`start + len`). Tanto `sqlite_skip` como `quic_skip` devuelven la siguiente
  posición del cursor `start + len`.
- `quic_encode_into` y `quic_encode` **entran en pánico** si
  `value > QUIC_VARINT_MAX`. En fronteras de protocolo no confiables, utilice
  `quic_try_encode_into`, que devuelve
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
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

Las constantes universales de etiqueta cubren el conjunto X.509/PKIX:
`TAG_BOOLEAN` (`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`),
`TAG_OCTET_STRING` (`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`),
`TAG_UTF8_STRING` (`0x0C`), `TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`),
`TAG_PRINTABLE_STRING` (`0x13`), `TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING`
(`0x16`), `TAG_UTC_TIME` (`0x17`), `TAG_GENERALIZED_TIME` (`0x18`),
`TAG_VISIBLE_STRING` (`0x1A`), `TAG_UNIVERSAL_STRING` (`0x1C`) y `TAG_BMP_STRING`
(`0x1E`).

### `DerReader` y codificadores {#derreader-and-encoders}

| Categoría | API | Notas |
|----------|-----|-------|
| Construcción y cursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` copia la entrada en una `List<Byte>` en propiedad |
| Inspección y rango | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspecciona los siguientes elementos o extrae bytes TBS en crudo sin avanzar |
| Entramado | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` devuelven sublectores acotados |
| Primitivas | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Comprobaciones estrictas DER (booleano canónico `0x00`/`0xFF`, enteros mínimos, bits sin usar válidos `0..=7`) |
| Cadenas y tiempo | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` devuelve segundos de época UTC `Int64` con signo (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Codificadores | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Emiten elementos TLV DER canónicos |

`BitString.into_parts(self)` consume la cadena de bits y devuelve
`(List<Byte>, UInt8)` con los octetos de carga útil y el conteo de bits finales
sin usar. Los llamadores de X.509 pueden inspeccionar ventanas de validez
mediante `CertValidity.unix_bounds()` en `core.security.x509`.

## Véase también {#see-also}

- [`core.hash`](/es/docs/stdlib/hash) — resúmenes criptográficos y no criptográficos emparejados con JCS, Base58Check y canonización BSON
- [`core.security.auth-primitives`](/es/docs/stdlib/security/auth-primitives) — JWT (Base64 seguro para URL + JSON) y COSE (codificación canónica CBOR)
- [`core.database.postgres`](/es/docs/stdlib/database-postgres) — controlador PostgreSQL que utiliza `core.encoding.jsonb`
- [Recetario JSON](/es/docs/cookbook/json) — validación de esquemas y patrones de extracción tipada sobre `JsonValue`
