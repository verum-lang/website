---
sidebar_position: 34
title: encoding
description: "Codifica e serializzazione dei dati in puro Verum (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)."
status: partial
status_detail: "Varint è stabile sotto l'interprete; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack e der dispongono di copertura parziale nell'interprete; pem resta non verificato e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/it/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Anello 2 (`data`) — Codifica e serializzazione dei dati in puro Verum**

`core.encoding` fornisce encoder, decoder e utilità di canonicalizzazione in puro
Verum per formati di trasporto testuali, binari e crittografici senza dipendenze
FFI da C. Tutti i decoder applicano limiti espliciti di annidamento, lunghezza o
dimensione per proteggere da input malevoli.

## Scelta del formato {#choosing-a-format}

| Esigenza | Sottomodulo | Note |
|------|-----------|-------|
| Configurazioni leggibili, API REST, log | `core.encoding.json` | Parser RFC 8259 rigoroso con `parse_strict` e `decode_bytes_strict` limitati |
| Interscambio agnostico rispetto al formato tra codec | `core.encoding.value` | ADT universale `Value` con conversioni esplicite con perdita/senza perdita |
| JSON deterministico per firme o hashing | `core.encoding.jcs` | Ordinamento delle chiavi UTF-16 RFC 8785 ed emissione compatta |
| Indirizzamento o patching di sottoalberi JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Puntatori RFC 6901 e applicazione atomica di patch RFC 6902 |
| Payload wire JSONB binari di PostgreSQL | `core.encoding.jsonb` | Busta JSON UTF-8 con prefisso di versione (`0x01`); distinta da JSONB di SQLite |
| Document store, ObjectId, documenti binari tipizzati | `core.encoding.bson` | BSON v1.1 con encoder in ordine di inserimento e canonico |
| Formato binario compatto autodescrittivo, COSE, WebAuthn | `core.encoding.cbor` | Decodifica RFC 8949 definita/indefinita e codifica deterministica §4.2 |
| Alternativa binaria compatta a JSON (RPC, cache) | `core.encoding.msgpack` | Tutti i tipi wire MessagePack incluso `Ext` |
| Trasporto byte-to-testo standard o URL-safe | `core.encoding.base64`, `core.encoding.hex` | Accettano e restituiscono `Text` / `&Text` |
| Segreti TOTP, DNSSEC NSEC3, ID Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Accettano e restituiscono `&[Byte]` / `List<Byte>` |
| Certificati X.509, chiavi, strutture PKIX | `core.encoding.pem`, `core.encoding.der` | Framing PEM RFC 7468 e cursore/encoder DER X.690 rigorosi |
| Framing compatto di interi su rete | `core.encoding.varint` | Varint SQLite da 1–9 byte e varint QUIC da 1/2/4/8 byte |

**LEB128** (varint little-endian di Protocol Buffers) risiede accanto al proprio
formato wire in `core.protobuf.wire` anziché essere duplicato qui.

## Avvio rapido {#quick-start}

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

## Sottomoduli {#submodules}

| Sottomodulo | Scopo | Specifica |
|-----------|---------|---------------|
| `encoding.json` | Parsing JSON in `JsonValue` e serializzazione | RFC 8259 |
| `encoding.value` | ADT universale senza schema `Value` e conversioni JSON | `core.encoding.value` |
| `encoding.jsonb` | Busta binaria JSONB di PostgreSQL con prefisso di versione | PostgreSQL wire v1 |
| `encoding.jcs` | JSON Canonicalization Scheme (deterministico per firme) | RFC 8785 |
| `encoding.json_pointer` | Sintassi di percorso per la ricerca di sottovalori JSON | RFC 6901 |
| `encoding.json_patch` | Trasformazioni atomiche di documenti JSON Patch | RFC 6902 |
| `encoding.bson` | Codec binario di documenti JSON con codifica canonica | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Encoder e decoder binari MessagePack | Specifica MessagePack |
| `encoding.base64` | Codec Base64 standard e URL-safe (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Codec Base32 Standard ed ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 e Base58Check in stile Bitcoin (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Encoder e decoder esadecimali minuscoli/maiuscoli (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Busta testuale PEM per blob DER | RFC 7468 |
| `encoding.varint` | Varint SQLite da 1–9 byte e varint QUIC da 1/2/4/8 byte | SQLite / RFC 9000 §16 |
| `encoding.der` | Lettore ed encoder ASN.1 Distinguished Encoding Rules | X.690 |

Il modulo ombrello `core.encoding` riesporta tipi fondamentali e definizioni di
errore dai sottomoduli, inclusi `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`,
`parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` e
`Time` (riesportazione di `DerTime`).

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

### Funzioni, accessor e builder {#functions-accessors-and-builders}

| Elemento | Firma | Note |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Documento completo; rifiuta i token finali; vince l'ultima chiave duplicata |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Impone il limite in byte prima dell'allocazione e rifiuta chiavi decodificate duplicate (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Conversione UTF-8 con perdita tramite `Text.from_utf8_lossy`, quindi `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Rifiuta UTF-8 non valido (`InvalidUnicode` alla posizione byte esatta), impone `max_bytes` e rifiuta chiavi duplicate |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Esegue il parsing di un singolo valore JSON iniziale e ignora l'input successivo |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Serializzazione compatta nell'ordine di iterazione della mappa |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serializzazione indentata con due spazi |
| Accessor `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Restituiscono `Bool` o `Maybe<...>` per estrazione tipizzata |
| Builder | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Costruttori come funzioni libere per `JsonValue` |

### Semantica e limiti integrati {#semantics-and-built-in-limits}

`JsonValue` implementa `PartialEq` e deriva `Clone` (`CborValue`,
`Base32Alphabet` e `DerTime` derivano anch'essi `Clone`, e ogni tipo di errore
di `core.encoding` implementa `Display`, `Debug`, `PartialEq` ed `Eq`). Gli array confrontano elemento per elemento
in ordine; gli oggetti confrontano chiavi e valori corrispondenti indipendentemente
dall'ordine di inserimento; le stringhe confrontano per contenuto Unicode.
`JsonInt` e `JsonFloat` risultano uguali quando rappresentano esattamente lo
stesso numero matematico (`9007199254740993` differisce da `9007199254740992.0`).
Un `JsonFloat(Float.nan())` costruito direttamente risulta diverso da se stesso,
anche all'interno di array o oggetti.

Tutti i punti di ingresso del parser applicano limiti interni di sicurezza:
profondità di annidamento 256 (`DepthLimit`), lunghezza singola stringa 32 MiB
(`StringTooLong`), lunghezza array 1.000.000 elementi (`ArrayTooLarge`) e
dimensione oggetto 1.000.000 chiavi (`ObjectTooLarge`). `parse_strict` e
`decode_bytes_strict` rifiutano inoltre limiti negativi (`InvalidLimit`), input
che superano `max_bytes` (`DocumentTooLarge`) e chiavi ripetute anche se
scritte diversamente tramite sequenze di escape Unicode (come `"name"` e `"\u006eame"`).

`JsonError` registra `line` indicizzata da 1, `column` in byte UTF-8
indicizzata da 1 e `byte_offset` indicizzato da 0. Il parsing costruisce un
albero di valori di proprietà (`Text`, `List`, `Map`) e produce sempre `JsonValue`;
consulta il [ricettario JSON](/it/docs/cookbook/json) per la convalida esplicita
dei campi. Verifica la finitezza dei float prima di chiamare `stringify` o
`stringify_pretty`.

## `value` {#value}

`core.encoding.value` definisce l'ADT universale senza schema `Value` condiviso
tra gli encoder in modo che le pipeline di trasformazione e convalida non si
vincolino a una singola rappresentazione wire.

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

| Elemento | Firma | Comportamento |
|------|-----------|----------|
| Costruttori | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Costruiscono direttamente le varianti di `Value` |
| Costruttori convalidati | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Richiedono esattamente 16 byte; altrimenti restituiscono `Maybe.None` |
| Ispezione | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Il controllo scalare è falso per `VArray` e `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Uguaglianza strutturale; i float confrontano per pattern di bit IEEE-754 (`to_bits()`) e `VMap` confronta nell'ordine delle voci |
| `from_json` | `fn(&JsonValue) -> Value` | Conversione senza perdita; le voci di `JsonObject` preservano l'ordine di iterazione della mappa sorgente |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Rifiuta chiavi `VMap` ripetute (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) e `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Mantiene l'ultima chiave ripetuta; mappa `VTimestamp` in `JsonInt` millisecondi e rende le varianti binarie come stringhe esadecimali minuscole con prefisso `bytes:`, `uuid:`, `decimal:` o `ext(tag):` |

Ad esempio, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` diventa
`JsonString("bytes:000fa0ff")` con `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implementa la busta wire JSONB binaria di **PostgreSQL**:
un prefisso di versione di 1 byte (`0x01`) seguito da testo JSON UTF-8. È
consumato direttamente da `core.database.postgres.wire.codec`.

:::note{title="PostgreSQL JSONB vs SQLite JSONB"}
PostgreSQL JSONB e SQLite JSONB condividono il nome, non il formato wire. Il
JSONB binario di SQLite usa intestazioni nibble etichettate senza prefisso di
versione e risiede in `core.database.sqlite.native.jsonb_binary_format`. Usa
`core.encoding.jsonb` solo per il layout wire di PostgreSQL con prefisso di versione.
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

| Elemento | Firma | Comportamento |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Avvolge il testo con `JSONB_VERSION_1` |
| Metodi `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Accedono ai campi della busta o eseguono il parsing del payload |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Antepone `0x01` senza rieseguire il parsing o riformattare il testo JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Convalida il byte di versione (`1`) e UTF-8; differisce il parsing JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Round-trip diretto con `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Round-trip tramite `core.encoding.value.Value`; espone `ConvertError` dentro `JbeBadValue` |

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

`core.encoding.jcs` produce JSON deterministico per la firma crittografica
(JWS-on-JSON, W3C Verifiable Credentials, DID, eventi Matrix e manifest di build
firmati). `canonicalize` emette direttamente la sequenza di byte UTF-8 canonica;
`canonicalize_value` avvolge i byte come `Text`; `canonicalize_str` esegue
`parse_strict` (rifiutando chiavi duplicate anche tra varianti con escape Unicode)
prima della canonicalizzazione.

| Regola | RFC 8785 | Effetto |
|------|----------|--------|
| Chiavi oggetto ordinate per unità di codice UTF-16 | §3.2.3 | `{"b":1,"a":2}` diventa `{"a":2,"b":1}` (merge sort `O(n log n)`) |
| Nessuno spazio bianco tra i token | §3.2.4 | Output compatto |
| I float a valore intero nell'intervallo sicuro degli interi collassano | §3.2.2.1 | `1.0` diventa `1` |
| Escape minimi delle stringhe | §3.2.1 | Esegue l'escape solo di `"`, `\` e dei caratteri di controllo U+0000..U+001F |

I punti di codice del piano astrale (U+10000+) vengono espansi in coppie
surrogate UTF-16 prima del confronto delle chiavi in modo che l'ordinamento
corrisponda all'ordinamento standard UTF-16 di ECMAScript. I float non finiti
(`NaN`, ±Inf) restituiscono `JcsError.UnsupportedValue`.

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

| Sintassi del token | Significato |
|--------------|---------|
| `""` | Radice del documento |
| `"/foo"` | Proprietà `"foo"` |
| `"/foo/0"` | Indice `0` dell'array `"foo"` |
| `"/a~1b"` | Proprietà `"a/b"` (`~1` viene decodificato in `/`) |
| `"/m~0n"` | Proprietà `"m~n"` (`~0` viene decodificato in `~`) |

`JsonPointer` fornisce metodi immutabili di costruzione e ispezione: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` e `parent(&self) -> JsonPointer`.

Secondo RFC 6901 §4, i token di indice d'array vietano gli zeri iniziali (eccetto
`"0"` stesso), rifiutano `"-"` in lettura (`resolve` restituisce `Maybe.None`) e
proteggono dall'overflow di interi a 64 bit. I puntatori più grandi di
`MAX_JSON_POINTER_BYTES` (64 KiB) restituiscono `JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` esegue il parsing e l'applicazione atomica di array di
patch RFC 6902 utilizzando JSON Pointer RFC 6901.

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

| Operazione | Campi richiesti | Comportamento |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Imposta membro dell'oggetto, sostituisce la radice `""` o scrive/aggiunge (`"-"`) un elemento d'array |
| `remove` | `path` | Elimina una chiave d'oggetto o un elemento d'array esistente; fallisce con `TargetNotFound` se assente |
| `replace` | `path`, `value` | Sostituisce un target esistente; fallisce con `TargetNotFound` se assente |
| `move` | `from`, `path` | Legge e rimuove `from`, quindi scrive in `path` |
| `copy` | `from`, `path` | Legge `from` e ne scrive una copia in `path` |
| `test` | `path`, `value` | Verifica l'uguaglianza tramite `PartialEq` di `JsonValue`; fallisce con `TestFailed` in caso di discrepanza |

**Atomicità (RFC 6902 §5):** `apply` esegue una copia profonda di `doc` prima di
eseguire la sequenza di operazioni. Se qualsiasi operazione restituisce un errore,
`*doc` viene ripristinato allo snapshot precedente alla patch, così i chiamanti
osservano la mutazione solo quando l'intera patch ha successo.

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

`core.encoding.bson` implementa il codec binario di documenti BSON v1.1 in puro
Verum, supportando tutti i tipi di elementi canonici, il framing little-endian,
la costruzione fluente dei documenti e la codifica deterministica ordinata per
chiave per il content hashing.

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

### Funzioni e tipi {#functions-and-types}

| Elemento | Firma / Metodi | Note |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Preserva l'ordine di inserimento dei campi |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Ordina lessicograficamente le chiavi del documento per byte UTF-8 raw per hashing deterministico rispetto al contenuto |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Restituisce `BsonV_Document(Heap<BsonDocument>)`; rifiuta i byte finali (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Uguaglianza strutturale; i float confrontano tramite `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId da 12 byte; i primi 4 byte sono secondi d'epoca big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Lista di campi sensibile all'ordine |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, helper tipizzati `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` e `build(self) -> BsonDocument` | Assemblaggio fluente di documenti |
| Costanti wire | Tag di tipo da `BSON_DOUBLE` (`0x01`) a `BSON_MAX_KEY` (`0x7F`) e `BSON_MIN_KEY` (`0xFF`); sottotipi binari da `BSON_BIN_GENERIC` (`0x00`) a `BSON_BIN_SENSITIVE` (`0x08`) | Corrispondono alla specifica wire BSON v1.1 |

I tag wire deprecati (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F`
Code-with-scope) sono accettati in `decode` e mappati su sostituzioni moderne
(`BsonV_Null`, `BsonV_String` o `BsonV_Code` con scope scartato); una nuova
codifica emette sempre il tag sostitutivo canonico. `BsonDocument.equals` è
sensibile all'ordine; per l'equivalenza indipendente dall'ordine delle chiavi,
confronta i byte prodotti da `encode_canonical`.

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

Formato binario compatto e autodescrittivo usato da COSE (RFC 9052), CWT
(RFC 8392), attestazione WebAuthn e payload CoAP. `from_signed(v)` codifica i
valori non negativi come `CborUint` (major 0) e i valori negativi come
`CborNint((-1 - v) as UInt64)` (major 1), dove il payload `0` rappresenta `-1`.

`CborValue` espone accessor di lettura che restituiscono `Maybe`:

| Metodo | Tipo di ritorno | Note |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Gestisce sia `CborUint` sia `CborNint` quando il valore rientra in `Int` con segno |
| `as_text(&self)` | `Maybe<Text>` | Clona `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Estrae le voci di `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Estrae gli elementi di `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Clona `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Estrae `CborBool` |

Il decoder accetta forme a lunghezza definita e indefinita; l'encoder emette
sempre la codifica a lunghezza definita secondo RFC 8949 §4.1. I payload a
mezza precisione (`f16`) e singola precisione (`f32`) vengono estesi a `CborF64`
mediante conversione bit-exact. Le stringhe di testo UTF-8 malformate — inclusi i
chunk a lunghezza indefinita che spezzano uno scalare Unicode multi-byte tra
confini di chunk — restituiscono `CborError.InvalidUtf8`. `encode_canonical`
ordina le chiavi della mappa per ordine di byte codificati secondo RFC 8949 §4.2
per una firma deterministica.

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

L'encoder seleziona automaticamente la rappresentazione wire più compatta per
ciascun intero e contenitore. Il decoder gestisce ogni variante di lunghezza fissa,
a 8 bit, 16 bit e 32 bit, convalida rigorosamente UTF-8 su `Str` (`InvalidUtf8`)
preservando al contempo sequenze arbitrarie di byte in `Bin` ed `Ext`, e rifiuta
i byte finali dopo il valore radice (`TrailingBytes`). Tutti e sei i limiti
`MAX_MSGPACK_*` delimitano l'allocazione di memoria e la profondità di ricorsione
su input non attendibili.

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

`encode` utilizza l'alfabeto standard `+`/`/` con padding `=`. `encode_url` (e
il suo alias esplicito `encode_url_no_pad`) utilizza l'alfabeto URL-safe `-`/`_`
senza padding, conforme alle convenzioni JOSE/JWT. `decode_url_no_pad` è un
alias di `decode_url`.

### Canonicità {#canonicality}

Entrambi i decoder applicano la sezione RFC 4648 §3.5: i bit finali non
significativi nell'ultimo carattere devono essere zero (altrimenti
`Base64ErrorKind.InvalidPadding`). Entrambi rifiutano inoltre le forme di padding
non canoniche affinché stringhe codificate distinte non possano corrispondere allo
stesso payload di byte nei controlli di token o impronte:

| `n % 4` | `decode` standard | `decode_url` URL-safe |
|---------|-------------------|-----------------------|
| 0 | Accettato (convalida conteggio pad 0, 1 o 2 e corrispondenza del gruppo finale) | Accettato (stesse regole se `=` è presente) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (carattere spaiato) |
| 2 | Richiede `==` (`AABB==`); rifiuta `AA` (`InvalidLength`) | Accetta `AA` (senza pad) o `AA==`; rifiuta `AA=` (`InvalidLength`) |
| 3 | Richiede `=` (`AAA=`); rifiuta `AAA` (`InvalidLength`) | Accetta `AAA` (senza pad) o `AAA=`; rifiuta `AAA==` (`InvalidLength`) |

Un padding malformato all'interno di una stringa multipla di 4 (come più di due
caratteri `=`, `A===` o bit finali non nulli) segnala
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API su slice di byte (&[Byte] / List<Byte>)"}
A differenza di `core.encoding.base64` e `core.encoding.hex` — che codificano
in `Text` e decodificano da `&Text` — **`core.encoding.base32` e
`core.encoding.base58` operano su `&[Byte]` e restituiscono `List<Byte>`**.
Converti con `.as_bytes()` o `Text.from_utf8(...)` per interoperare con `Text`.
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

L'alfabeto `Standard` (`A-Z`, `2-7`) è usato per segreti TOTP/HOTP e indirizzi
onion v3. L'alfabeto `ExtendedHex` (`0-9`, `A-V`) preserva l'ordinamento byte
per byte ed è usato dai nomi hashed-owner di DNSSEC NSEC3. Gli encoder emettono
caratteri maiuscoli con padding `=` a multiplo di 8 byte; i decoder non fanno
distinzione tra maiuscole e minuscole.

### Canonicità {#canonicality-1}

I bit bassi inutilizzati nel quintetto finale devono essere zero
(`Base32Error.TrailingBits`). Sono accettati solo i conteggi di pad canonici
RFC 4648 `{0, 1, 3, 4, 6}`; i conteggi non canonici falliscono con
`Base32Error.InvalidLength(pad)`:

| `pad` | Valido | Byte codificati |
|-------|-------|---------------|
| 0 | Sì | 5 (blocco completo) |
| 1 | Sì | 4 |
| 2 | No | Non canonico |
| 3 | Sì | 3 |
| 4 | Sì | 2 |
| 5 | No | Non canonico |
| 6 | Sì | 1 |
| 7, 8 | No | Non canonico |

`decode_no_pad` e `decode_hex_no_pad` ignorano gli spazi bianchi ASCII e
accettano input privi di padding (come i segreti QR degli authenticator) prima
di applicare gli stessi controlli di canonicità e sui bit finali.

## `base58` — Base58 e Base58Check in stile Bitcoin {#base58-bitcoin-style-base58-and-base58check}

Come `base32`, `core.encoding.base58` opera su input `&[Byte]` e restituisce
output `List<Byte>` anziché `Text`.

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

L'alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` omette
`0`, `O`, `I` e `l` per evitare errori visivi di trascrizione. I byte `0x00`
iniziali corrispondono uno a uno ai byte `'1'` iniziali. `encode_check` /
`decode_check` aggiungono e verificano una checksum finale di 4 byte con doppio
SHA-256.

Poiché la conversione in base 58 utilizza aritmetica a grande precisione con
complessità di decodifica `O(N^2)`, `decode` impone `MAX_BASE58_INPUT_BYTES`
(64 KiB) e rifiuta input più grandi con `Base58Error.InputTooLong`. Usa
`base64` per payload binari voluminosi.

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

`encode` emette cifre minuscole (`0-9`, `a-f`); `encode_upper` emette cifre
maiuscole (`0-9`, `A-F`). `decode` accetta entrambe e rifiuta gli input di
lunghezza dispari con `HexError { kind: HexErrorKind.InvalidLength, position, message }`
e i caratteri non validi con `HexErrorKind.InvalidChar`.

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

`encode_block` ed `encode_bundle` emettono buste canoniche `-----BEGIN <LABEL>-----` /
`-----END <LABEL>-----` con Base64 mandato a capo a 64 caratteri.
`decode_all` convalida ogni blocco in ordine e salta il testo di preambolo tra i
blocchi secondo RFC 7468 §2 (restituendo una `List` vuota quando non è presente
alcun blocco). `decode_one` convalida l'intero bundle e restituisce il suo primo
blocco (oppure `PemError.NoBlockFound`). Per uno streaming incrementale senza
scansionare il resto di un bundle, costruisci un `PemReader` con
`PemReader.new(&text)?` e chiama `reader.next_block()` fino a `Maybe.None`.

## `varint` — varint SQLite e QUIC {#varint-sqlite-and-quic-varints}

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

### Varint SQLite da 1–9 byte {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Codifica big-endian da 1–9 byte utilizzata dal formato file di SQLite: i byte
1–8 contengono 7 bit di dati più un bit di continuazione MSB, e il byte 9
(quando raggiunto) contiene 8 bit di dati senza bit di continuazione. È coperto
l'intero intervallo `Int64` con segno; i valori negativi usano sempre la forma
a 9 byte perché il bit 63 è impostato.

### Varint QUIC da 1/2/4/8 byte (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

I due bit superiori del primo byte selezionano la larghezza wire: `00` = 1 byte
(6 bit, `< 64`), `01` = 2 byte (14 bit, `< 16.384`), `10` = 4 byte (30 bit,
`< 1.073.741.824`) e `11` = 8 byte (62 bit, fino a `QUIC_VARINT_MAX = 2^62 - 1`).
Gli encoder emettono la forma più corta; i decoder accettano qualsiasi larghezza
valida secondo RFC 9000 §16.

:::warning{title="Convenzione delle tuple restituite e comportamento su overflow"}
- `sqlite_decode(buf, start)` restituisce `(value, bytes_consumed)` (1..9), mentre
  `quic_decode(buf, start)` restituisce `(value, next_pos)` (`start + len`). Sia
  `sqlite_skip` sia `quic_skip` restituiscono la posizione successiva del cursore `start + len`.
- `quic_encode_into` e `quic_encode` vanno in **panic** se `value > QUIC_VARINT_MAX`.
  Ai confini di protocollo non attendibili, usa `quic_try_encode_into`, che restituisce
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

Le costanti universali dei tag coprono l'insieme X.509/PKIX: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) e `TAG_BMP_STRING` (`0x1E`).

### `DerReader` ed encoder {#derreader-and-encoders}

| Categoria | API | Note |
|----------|-----|-------|
| Costruzione e cursore | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` copia l'input in una `List<Byte>` di proprietà |
| Anteprima e intervallo | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Ispeziona gli elementi successivi o estrae i byte TBS grezzi senza avanzare |
| Framing | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` restituiscono sotto-lettori delimitati |
| Primitive | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Controlli DER rigorosi (booleano canonico `0x00`/`0xFF`, interi minimi, bit inutilizzati validi `0..=7`) |
| Stringhe e tempo | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` restituisce secondi dall'epoca UTC `Int64` con segno (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Encoder | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Emettono elementi TLV DER canonici |

`BitString.into_parts(self)` consuma la stringa di bit e restituisce
`(List<Byte>, UInt8)` contenente gli ottetti di payload e il conteggio dei bit
finali inutilizzati. I chiamanti X.509 possono ispezionare le finestre di
validità tramite `CertValidity.unix_bounds()` in `core.security.x509`.

## Vedi anche {#see-also}

- [`core.hash`](/it/docs/stdlib/hash) — digest crittografici e non crittografici abbinati a JCS, Base58Check e canonicalizzazione BSON
- [`core.security.auth-primitives`](/it/docs/stdlib/security/auth-primitives) — JWT (Base64 URL-safe + JSON) e COSE (codifica canonica CBOR)
- [`core.database.postgres`](/it/docs/stdlib/database-postgres) — driver PostgreSQL che utilizza `core.encoding.jsonb`
- [Ricettario JSON](/it/docs/cookbook/json) — convalida degli schemi e pattern di estrazione tipizzata su `JsonValue`
