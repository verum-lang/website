---
sidebar_position: 34
title: encoding
description: "Encodage et sérialisation de données (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "varint est stable sous l'interpréteur ; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack et der disposent d'une couverture partielle dans l'interpréteur ; pem reste non vérifié et la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/fr/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Anneau 2 (`data`) — Encodage et sérialisation de données en pur Verum**

`core.encoding` fournit des encodeurs, des décodeurs et des utilitaires de
canonicalisation en pur Verum pour les formats textuels, binaires et
cryptographiques filaires, sans dépendances FFI C. Tous les décodeurs appliquent
des bornes explicites d’imbrication, de longueur ou de taille afin de se prémunir
contre les entrées adverses.

## Choisir un format {#choosing-a-format}

| Besoin | Sous-module | Notes |
|------|-----------|-------|
| Configuration lisible par l’humain, API REST, journaux | `core.encoding.json` | Analyseur strict RFC 8259 avec `parse_strict` et `decode_bytes_strict` bornés |
| Échange indépendant du format entre codecs | `core.encoding.value` | ADT universel `Value` avec conversions explicites avec ou sans perte |
| JSON déterministe pour signatures ou hachages | `core.encoding.jcs` | Tri des clés UTF-16 RFC 8785 et émission compacte |
| Adressage ou modification de sous-arbres JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Pointeurs RFC 6901 et application atomique de correctifs RFC 6902 |
| Charges utiles binaires JSONB PostgreSQL | `core.encoding.jsonb` | Enveloppe JSON UTF-8 préfixée par version (`0x01`) ; distincte du JSONB SQLite |
| Bases documentaires, ObjectIds, documents binaires typés | `core.encoding.bson` | BSON v1.1 avec encodeurs conservant l’ordre d’insertion et canonique |
| Binaire compact auto-descriptif, COSE, WebAuthn | `core.encoding.cbor` | Décodage à longueur définie/indéfinie RFC 8949 et encodage déterministe §4.2 |
| Alternative binaire compacte à JSON (RPC, caches) | `core.encoding.msgpack` | Tous les types filaires MessagePack, y compris `Ext` |
| Transport d’octets vers texte standard ou sûr pour URL | `core.encoding.base64`, `core.encoding.hex` | Prennent et retournent `Text` / `&Text` |
| Secrets TOTP, DNSSEC NSEC3, identifiants Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Prennent et retournent `&[Byte]` / `List<Byte>` |
| Certificats X.509, clés, structures PKIX | `core.encoding.pem`, `core.encoding.der` | Encadrement PEM RFC 7468 et curseur/encodeurs DER stricts X.690 |
| Encodage compact d’entiers sur le fil | `core.encoding.varint` | Varints SQLite de 1 à 9 octets et varints QUIC de 1/2/4/8 octets |

**LEB128** (varints petit-boutistes Protocol Buffers) réside aux côtés de son
format filaire dans `core.protobuf.wire` plutôt que d’être dupliqué ici.

## Démarrage rapide {#quick-start}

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

## Sous-modules {#submodules}

| Sous-module | Rôle | Spécification |
|-----------|---------|---------------|
| `encoding.json` | Analyse JSON vers `JsonValue` et sérialisation | RFC 8259 |
| `encoding.value` | ADT universel sans schéma `Value` et conversions JSON | `core.encoding.value` |
| `encoding.jsonb` | Enveloppe JSONB binaire préfixée par version PostgreSQL | Protocole filaire PostgreSQL v1 |
| `encoding.jcs` | JSON Canonicalization Scheme (déterministe pour la signature) | RFC 8785 |
| `encoding.json_pointer` | Syntaxe de chemin pour la recherche de sous-valeurs JSON | RFC 6901 |
| `encoding.json_patch` | Transformations atomiques de documents JSON Patch | RFC 6902 |
| `encoding.bson` | Codec de documents JSON binaires avec encodage canonique | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Encodeur et décodeur binaire MessagePack | Spécification MessagePack |
| `encoding.base64` | Codecs Base64 standard et sûr pour URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Codecs Base32 Standard et ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 de style Bitcoin et Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Encodeur et décodeur hexadécimal minuscules/majuscules (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Enveloppe textuelle PEM pour charges utiles DER | RFC 7468 |
| `encoding.varint` | Varints SQLite de 1 à 9 octets et varints QUIC de 1/2/4/8 octets | SQLite / RFC 9000 §16 |
| `encoding.der` | Lecteur et encodeurs ASN.1 Distinguished Encoding Rules | X.690 |

Le module chapeau `core.encoding` réexporte les types principaux et les
définitions d’erreurs des sous-modules, notamment `JsonValue`, `JsonError`,
`JsonErrorKind`, `parse`, `parse_value`, `stringify`, `stringify_pretty`,
`Value`, `ConvertError`, `JsonbValue`, `JsonbError`, `JSONB_VERSION_1`,
`BsonValue`, `BsonDocument`, `BsonDocumentBuilder`, `BsonObjectId`,
`BsonBinary`, `BsonRegex`, `BsonTimestamp`, `BsonError`, `CborValue`,
`CborError`, `MAX_CBOR_NESTING`, `Base64Error`, `Base64ErrorKind`,
`Base32Error`, `Base58Error`, `HexError`, `HexErrorKind`, `VarintError`,
`VarintErrorKind`, `QUIC_VARINT_MAX`, `DerReader`, `DerError`, `DerErrorKind`,
`Tag`, `TagClass`, `BitString` et `Time` (réexportation de `DerTime`).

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

### Fonctions, accesseurs et constructeurs {#functions-accessors-and-builders}

| Élément | Signature | Notes |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Document complet ; rejette les jetons en queue ; la dernière clé dupliquée l’emporte |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Impose la limite d’octets avant l’allocation et rejette les clés décodées en double (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Conversion UTF-8 avec remplacement via `Text.from_utf8_lossy`, puis `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Rejette l’UTF-8 invalide (`InvalidUnicode` à la position exacte en octets), impose `max_bytes` et rejette les clés en double |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Analyse une valeur JSON en tête et ignore l’entrée restante |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Sérialisation compacte dans l’ordre d’itération de la table associative |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Sérialisation indentée par deux espaces |
| Accesseurs de `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Retournent `Bool` ou `Maybe<...>` pour une extraction typée |
| Constructeurs | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Fonctions libres de construction pour `JsonValue` |

### Sémantique et limites intégrées {#semantics-and-built-in-limits}

`JsonValue` implémente `PartialEq` et dérive `Clone` (`CborValue`,
`Base32Alphabet` et `DerTime` dérivent également `Clone`, et chaque type d’erreur de
`core.encoding` implémente `Display`, `Debug`, `PartialEq` et `Eq`). Les tableaux se comparent élément par élément
dans l’ordre ; les objets comparent les clés et les valeurs correspondantes
indépendamment de l’ordre d’insertion ; les chaînes se comparent selon leur
contenu Unicode. `JsonInt` et `JsonFloat` sont égaux lorsqu’ils représentent
exactement le même nombre mathématique (`9007199254740993` diffère de
`9007199254740992.0`). Une valeur `JsonFloat(Float.nan())` construite directement
est différente d’elle-même, y compris à l’intérieur de tableaux ou d’objets.

Tous les points d’entrée de l’analyseur imposent des plafonds internes de
sûreté : profondeur d’imbrication de 256 (`DepthLimit`), longueur d’une chaîne
individuelle de 32 Mio (`StringTooLong`), longueur de tableau de 1 000 000
éléments (`ArrayTooLarge`) et taille d’objet de 1 000 000 clés
(`ObjectTooLarge`). `parse_strict` et `decode_bytes_strict` rejettent en outre
les limites négatives (`InvalidLimit`), les entrées dépassant `max_bytes`
(`DocumentTooLarge`) et les clés répétées même orthographiées différemment par
échappements Unicode (tels que `"name"` et `"\u006eame"`).

`JsonError` enregistre `line` (indexé à partir de 1), `column` en octets UTF-8
(indexé à partir de 1) et `byte_offset` (indexé à partir de 0). L’analyse
construit un arbre de valeurs possédé (`Text`, `List`, `Map`) et produit
toujours `JsonValue` ; consultez le [livre de recettes JSON](/fr/docs/cookbook/json)
pour la validation explicite de champs. Vérifiez que les flottants sont finis
avant d’appeler `stringify` ou `stringify_pretty`.

## `value` {#value}

`core.encoding.value` définit l’ADT universel sans schéma `Value` partagé entre
les encodeurs afin que les pipelines de transformation et de validation ne
dépendent pas d’une représentation filaire unique.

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

| Élément | Signature | Comportement |
|------|-----------|----------|
| Constructeurs | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Construisent directement les variantes de `Value` |
| Constructeurs validés | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Exigent exactement 16 octets ; retournent `Maybe.None` sinon |
| Inspection | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Le test scalaire est faux pour `VArray` et `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Égalité structurelle ; les flottants se comparent selon leur motif binaire IEEE-754 (`to_bits()`) et `VMap` se compare dans l’ordre des entrées |
| `from_json` | `fn(&JsonValue) -> Value` | Conversion sans perte ; les entrées de `JsonObject` conservent l’ordre d’itération de la table source |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Rejette les clés `VMap` répétées (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) et `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Conserve la dernière clé répétée ; convertit `VTimestamp` en millisecondes `JsonInt` et rend les variantes binaires sous forme de chaînes hexadécimales minuscules préfixées par `bytes:`, `uuid:`, `decimal:` ou `ext(tag):` |

Par exemple, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` devient
`JsonString("bytes:000fa0ff")` avec `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implémente l’enveloppe filaire binaire JSONB de
**PostgreSQL** : un préfixe de version d’un octet (`0x01`) suivi du texte JSON
UTF-8. Elle est consommée directement par `core.database.postgres.wire.codec`.

:::note{title="JSONB PostgreSQL vs JSONB SQLite"}
Le JSONB de PostgreSQL et le JSONB de SQLite partagent un nom, pas un format
filaire. Le JSONB binaire de SQLite utilise des en-têtes à quartets étiquetés
sans préfixe de version et réside dans
`core.database.sqlite.native.jsonb_binary_format`. N’utilisez
`core.encoding.jsonb` que pour le format filaire PostgreSQL préfixé par version.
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

| Élément | Signature | Comportement |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Encapsule le texte avec `JSONB_VERSION_1` |
| Méthodes de `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Accèdent aux champs de l’enveloppe ou analysent la charge utile |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Ajoute `0x01` en tête sans ré-analyser ni reformater le texte JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Valide l’octet de version (`1`) et l’UTF-8 ; diffère l’analyse JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Aller-retour direct avec `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Aller-retour via `core.encoding.value.Value` ; remonte `ConvertError` dans `JbeBadValue` |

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

`core.encoding.jcs` produit un JSON déterministe pour la signature
cryptographique (JWS-on-JSON, W3C Verifiable Credentials, DID, événements Matrix
et manifestes de compilation signés). `canonicalize` émet directement la séquence
d’octets UTF-8 canonique ; `canonicalize_value` encapsule les octets sous forme
de `Text` ; `canonicalize_str` exécute `parse_strict` (en rejetant les clés en
double même à travers des échappements Unicode) avant de canonicaliser.

| Règle | RFC 8785 | Effet |
|------|----------|--------|
| Clés d’objet triées par unités de code UTF-16 | §3.2.3 | `{"b":1,"a":2}` devient `{"a":2,"b":1}` (tri fusion en `O(n log n)`) |
| Aucun espace blanc entre jetons | §3.2.4 | Sortie compacte |
| Réduction des flottants à valeur entière dans la plage sûre | §3.2.2.1 | `1.0` devient `1` |
| Échappements minimaux dans les chaînes | §3.2.1 | N’échappe que `"`, `\` et les caractères de contrôle U+0000..U+001F |

Les points de code hors plan de base (U+10000+) sont développés en paires de
substituts UTF-16 avant la comparaison des clés afin que le tri corresponde à
l’ordre UTF-16 standard d’ECMAScript. Les flottants non finis (`NaN`, ±Inf)
retournent `JcsError.UnsupportedValue`.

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

| Syntaxe du jeton | Signification |
|--------------|---------|
| `""` | Racine du document |
| `"/foo"` | Propriété `"foo"` |
| `"/foo/0"` | Indice `0` du tableau `"foo"` |
| `"/a~1b"` | Propriété `"a/b"` (`~1` se décode en `/`) |
| `"/m~0n"` | Propriété `"m~n"` (`~0` se décode en `~`) |

`JsonPointer` fournit des méthodes de construction et d’inspection immuables :
`root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`,
`depth(&self) -> Int`, `push(&self, token: Text) -> JsonPointer` et
`parent(&self) -> JsonPointer`.

Conformément à la RFC 6901 §4, les jetons d’indice de tableau interdisent les
zéros en tête (sauf `"0"` lui-même), refusent `"-"` en lecture (`resolve`
retourne `Maybe.None`) et protègent contre le dépassement d’entier 64 bits. Les
pointeurs dépassant `MAX_JSON_POINTER_BYTES` (64 Kio) retournent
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

`core.encoding.json_patch` analyse et applique de manière atomique les tableaux
de correctifs RFC 6902 à l’aide des pointeurs JSON RFC 6901.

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

| Opération | Champs requis | Comportement |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Définit un membre d’objet, remplace la racine `""`, ou écrit/ajoute (`"-"`) un élément de tableau |
| `remove` | `path` | Supprime une clé d’objet ou un élément de tableau existant ; échoue avec `TargetNotFound` si absent |
| `replace` | `path`, `value` | Remplace une cible existante ; échoue avec `TargetNotFound` si absente |
| `move` | `from`, `path` | Lit et supprime `from`, puis écrit dans `path` |
| `copy` | `from`, `path` | Lit `from` et en écrit une copie dans `path` |
| `test` | `path`, `value` | Vérifie l’égalité via `PartialEq` de `JsonValue` ; échoue avec `TestFailed` en cas de divergence |

**Atomicité (RFC 6902 §5) :** `apply` clone en profondeur `doc` avant d’exécuter
la séquence d’opérations. Si une opération quelconque retourne une erreur, `*doc`
est restauré à l’instantané préalable au correctif afin que les appelants
n’observent de mutation que lorsque l’intégralité du correctif réussit.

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

`core.encoding.bson` implémente le codec de documents binaires BSON v1.1 en pur
Verum, prenant en charge tous les types d’éléments canoniques, l’encadrement
petit-boutiste, la construction fluide de documents et l’encodage déterministe
trié par clés pour le hachage par contenu.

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

### Fonctions et types {#functions-and-types}

| Élément | Signature / Méthodes | Notes |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Préserve l’ordre d’insertion des champs |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Trie lexicographiquement les clés du document selon les octets UTF-8 bruts pour un hachage déterministe du contenu |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Retourne `BsonV_Document(Heap<BsonDocument>)` ; rejette les octets en queue (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Égalité structurelle ; les flottants se comparent selon `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId de 12 octets ; les 4 premiers octets sont les secondes d’époque grand-boutistes |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Liste de champs sensible à l’ordre |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, assistants typés `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key`, et `build(self) -> BsonDocument` | Assemblage fluide de documents |
| Constantes filaires | Étiquettes de type `BSON_DOUBLE` (`0x01`) à `BSON_MAX_KEY` (`0x7F`) et `BSON_MIN_KEY` (`0xFF`) ; sous-types binaires `BSON_BIN_GENERIC` (`0x00`) à `BSON_BIN_SENSITIVE` (`0x08`) | Conformes à la spécification filaire BSON v1.1 |

Les étiquettes filaires obsolètes (`0x06` Undefined, `0x0C` DBPointer, `0x0E`
Symbol, `0x0F` Code-with-scope) sont acceptées par `decode` et converties en
équivalents modernes (`BsonV_Null`, `BsonV_String` ou `BsonV_Code` en
abandonnant la portée) ; le ré-encodage émet toujours l’étiquette de remplacement
canonique. `BsonDocument.equals` est sensible à l’ordre ; pour une équivalence
indépendante de l’ordre des clés, comparez les octets produits par
`encode_canonical`.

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

Format binaire compact auto-descriptif utilisé par COSE (RFC 9052), CWT
(RFC 8392), l’attestation WebAuthn et les charges utiles CoAP. `from_signed(v)`
encode les valeurs positives ou nulles en `CborUint` (type majeur 0) et les
valeurs négatives en `CborNint((-1 - v) as UInt64)` (type majeur 1), où la
charge `0` représente `-1`.

`CborValue` expose des accesseurs de lecture retournant `Maybe` :

| Méthode | Type de retour | Notes |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Gère à la fois `CborUint` et `CborNint` lorsque la valeur tient dans un `Int` signé |
| `as_text(&self)` | `Maybe<Text>` | Clone `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Extrait les entrées de `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Extrait les éléments de `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Clone `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Extrait `CborBool` |

Le décodeur accepte les formes à longueur définie et indéfinie ; l’encodeur
émet toujours l’encodage à longueur définie conformément à la RFC 8949 §4.1. Les
charges utiles demi-précision (`f16`) et simple précision (`f32`) sont élargies
en `CborF64` par conversion exacte bit à bit. Les chaînes de texte UTF-8 mal
formées — y compris les fragments à longueur indéfinie qui coupent un scalaire
Unicode multi-octets entre deux blocs — retournent `CborError.InvalidUtf8`.
`encode_canonical` trie les clés de table associative selon l’ordre des octets
encodés conformément à la RFC 8949 §4.2 pour une signature déterministe.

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

L’encodeur sélectionne automatiquement la plus petite représentation filaire pour
chaque entier et conteneur. Le décodeur gère toutes les variantes de longueur
fixe, 8 bits, 16 bits et 32 bits, valide strictement l’UTF-8 sur `Str`
(`InvalidUtf8`) tout en préservant des séquences d’octets arbitraires dans `Bin`
et `Ext`, et rejette les octets en queue après la valeur racine
(`TrailingBytes`). Les six limites `MAX_MSGPACK_*` bornent l’allocation mémoire
et la profondeur de récursion sur des entrées non fiables.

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

`encode` utilise l’alphabet standard `+`/`/` avec remplissage `=`. `encode_url`
(et son alias explicite `encode_url_no_pad`) utilise l’alphabet sûr pour URL
`-`/`_` sans remplissage, conformément aux conventions JOSE/JWT.
`decode_url_no_pad` est un alias de `decode_url`.

### Canonicité {#canonicality}

Les deux décodeurs appliquent la RFC 4648 §3.5 : les bits finaux non
significatifs du dernier caractère doivent être nuls (sinon
`Base64ErrorKind.InvalidPadding`). Tous deux rejettent également les formes de
remplissage non canoniques afin que des chaînes encodées distinctes ne puissent
pas désigner la même charge d’octets dans les vérifications de jetons ou
d’empreintes :

| `n % 4` | `decode` standard | `decode_url` sûr pour URL |
|---------|-------------------|-----------------------|
| 0 | Accepté (valide un remplissage de 0, 1 ou 2 `=` et le groupe final) | Accepté (mêmes règles si `=` présent) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (caractère orphelin) |
| 2 | Exige `==` (`AABB==`) ; rejette `AA` (`InvalidLength`) | Accepte `AA` (sans remplissage) ou `AA==` ; rejette `AA=` (`InvalidLength`) |
| 3 | Exige `=` (`AAA=`) ; rejette `AAA` (`InvalidLength`) | Accepte `AAA` (sans remplissage) ou `AAA=` ; rejette `AAA==` (`InvalidLength`) |

Un remplissage mal formé dans une chaîne de longueur multiple de 4 (tel que
plus de deux caractères `=`, `A===` ou des bits finaux non nuls) signale
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API sur tranches d'octets (&[Byte] / List<Byte>)"}
Contrairement à `core.encoding.base64` et `core.encoding.hex` — qui encodent
vers `Text` et décodent depuis `&Text` — **`core.encoding.base32` et
`core.encoding.base58` opèrent sur `&[Byte]` et retournent `List<Byte>`**.
Convertissez avec `.as_bytes()` ou `Text.from_utf8(...)` pour interopérer avec
`Text`.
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

L’alphabet `Standard` (`A-Z`, `2-7`) est utilisé pour les secrets TOTP/HOTP et
les adresses onion v3. L’alphabet `ExtendedHex` (`0-9`, `A-V`) préserve l’ordre
de tri octet par octet et est utilisé par les noms de propriétaires hachés
DNSSEC NSEC3. Les encodeurs émettent en majuscules avec remplissage `=` jusqu’à
un multiple de 8 octets ; les décodeurs sont insensibles à la casse.

### Canonicité {#canonicality-1}

Les bits de poids faible inutilisés du dernier quintet doivent être nuls
(`Base32Error.TrailingBits`). Seuls les nombres de caractères de remplissage
canoniques RFC 4648 `{0, 1, 3, 4, 6}` sont acceptés ; les nombres non
canoniques échouent avec `Base32Error.InvalidLength(pad)` :

| `pad` | Valide | Octets encodés |
|-------|-------|---------------|
| 0 | Oui | 5 (bloc complet) |
| 1 | Oui | 4 |
| 2 | Non | Non canonique |
| 3 | Oui | 3 |
| 4 | Oui | 2 |
| 5 | Non | Non canonique |
| 6 | Oui | 1 |
| 7, 8 | Non | Non canonique |

`decode_no_pad` et `decode_hex_no_pad` ignorent les espaces blancs ASCII et
acceptent les entrées sans remplissage (telles que les secrets QR
d’authentificateur) avant d’appliquer les mêmes contrôles de canonicité et de
bits finaux.

## `base58` — Base58 de style Bitcoin et Base58Check {#base58-bitcoin-style-base58-and-base58check}

Comme `base32`, `core.encoding.base58` opère sur des entrées `&[Byte]` et
retourne des sorties `List<Byte>` plutôt que `Text`.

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

L’alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` omet
`0`, `O`, `I` et `l` pour éviter les erreurs de transcription visuelle. Les
octets `0x00` en tête correspondent un à un à des octets `'1'` en tête.
`encode_check` / `decode_check` ajoutent et vérifient une somme de contrôle de
queue double-SHA-256 de 4 octets.

Parce que la conversion en base 58 utilise une arithmétique en grands entiers
avec une complexité de décodage en `O(N^2)`, `decode` applique
`MAX_BASE58_INPUT_BYTES` (64 Kio) et rejette les entrées plus grandes avec
`Base58Error.InputTooLong`. Utilisez `base64` pour les charges binaires
volumineuses.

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

`encode` émet des chiffres minuscules (`0-9`, `a-f`) ; `encode_upper` émet des
majuscules (`0-9`, `A-F`). `decode` accepte les deux casses et rejette les
entrées de longueur impaire avec
`HexError { kind: HexErrorKind.InvalidLength, position, message }` ainsi que les
caractères invalides avec `HexErrorKind.InvalidChar`.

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

`encode_block` et `encode_bundle` émettent des enveloppes canoniques
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` avec Base64 replié à 64
caractères. `decode_all` valide chaque bloc dans l’ordre et ignore le texte
d’introduction entre blocs conformément à la RFC 7468 §2 (retournant une `List`
vide lorsqu’aucun bloc n’est présent). `decode_one` valide l’ensemble du lot et
retourne son premier bloc (ou `PemError.NoBlockFound`). Pour une lecture en flux
incrémentale sans balayer le reste d’un lot, construisez un `PemReader` avec
`PemReader.new(&text)?` et appelez `reader.next_block()` jusqu’à `Maybe.None`.

## `varint` — varints SQLite et QUIC {#varint-sqlite-and-quic-varints}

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

### Varints SQLite de 1 à 9 octets {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Encodage grand-boutiste de 1 à 9 octets utilisé par le format de fichier SQLite :
les octets 1 à 8 portent 7 bits de données plus un bit de continuation de poids
fort, et l’octet 9 (lorsqu’il est atteint) porte 8 bits de données sans bit de
continuation. Toute la plage signée `Int64` est couverte ; les valeurs négatives
utilisent toujours la forme à 9 octets car le bit 63 est à 1.

### Varints QUIC de 1/2/4/8 octets (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Les deux bits de poids fort du premier octet sélectionnent la largeur filaire :
`00` = 1 octet (6 bits, `< 64`), `01` = 2 octets (14 bits, `< 16,384`),
`10` = 4 octets (30 bits, `< 1,073,741,824`) et `11` = 8 octets (62 bits,
jusqu’à `QUIC_VARINT_MAX = 2^62 - 1`). Les encodeurs émettent la forme la plus
courte ; les décodeurs acceptent toute largeur RFC 9000 §16 valide.

:::warning{title="Convention de retour par tuple et comportement en cas de dépassement"}
- `sqlite_decode(buf, start)` retourne `(value, bytes_consumed)` (1..9), tandis
  que `quic_decode(buf, start)` retourne `(value, next_pos)` (`start + len`).
  `sqlite_skip` et `quic_skip` retournent tous deux la position suivante du
  curseur `start + len`.
- `quic_encode_into` et `quic_encode` **paniquent** si
  `value > QUIC_VARINT_MAX`. Aux frontières de protocole non fiables, utilisez
  `quic_try_encode_into`, qui retourne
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

Les constantes d’étiquettes universelles couvrent l’ensemble X.509/PKIX :
`TAG_BOOLEAN` (`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`),
`TAG_OCTET_STRING` (`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`),
`TAG_UTF8_STRING` (`0x0C`), `TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`),
`TAG_PRINTABLE_STRING` (`0x13`), `TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING`
(`0x16`), `TAG_UTC_TIME` (`0x17`), `TAG_GENERALIZED_TIME` (`0x18`),
`TAG_VISIBLE_STRING` (`0x1A`), `TAG_UNIVERSAL_STRING` (`0x1C`) et
`TAG_BMP_STRING` (`0x1E`).

### `DerReader` et encodeurs {#derreader-and-encoders}

| Catégorie | API | Notes |
|----------|-----|-------|
| Construction et curseur | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` copie l’entrée dans un `List<Byte>` possédé |
| Aperçu et étendue | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspectent les éléments à venir ou extraient les octets TBS bruts sans avancer |
| Encadrement | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` retournent des sous-lecteurs bornés |
| Primitives | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Contrôles DER stricts (booléen canonique `0x00`/`0xFF`, entiers minimaux, bits inutilisés valides `0..=7`) |
| Chaînes et temps | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` retourne des secondes d’époque UTC signées `Int64` (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Encodeurs | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Émettent des éléments TLV DER canoniques |

`BitString.into_parts(self)` consomme la chaîne de bits et retourne
`(List<Byte>, UInt8)` contenant les octets de charge utile et le nombre de bits
inutilisés en queue. Les appelants X.509 peuvent inspecter les fenêtres de
validité via `CertValidity.unix_bounds()` dans `core.security.x509`.

## Voir aussi {#see-also}

- [`core.hash`](/fr/docs/stdlib/hash) — empreintes cryptographiques et non cryptographiques associées à JCS, Base58Check et à la canonicalisation BSON
- [`core.security.auth-primitives`](/fr/docs/stdlib/security/auth-primitives) — JWT (Base64 sûr pour URL + JSON) et COSE (encodage canonique CBOR)
- [`core.database.postgres`](/fr/docs/stdlib/database-postgres) — pilote PostgreSQL utilisant `core.encoding.jsonb`
- [Livre de recettes JSON](/fr/docs/cookbook/json) — validation de schéma et motifs d’extraction typée sur `JsonValue`
