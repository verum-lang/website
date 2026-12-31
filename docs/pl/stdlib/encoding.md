---
sidebar_position: 34
title: encoding
description: "Kodowanie i serializacja danych (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Moduł varint jest stabilny w interpreterze; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack oraz der mają częściowe pokrycie w interpreterze; pem pozostaje niezweryfikowany, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/pl/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Pierścień 2 (`data`) — Kodowanie i serializacja danych w czystym Verum**

Moduł `core.encoding` dostarcza napisane w czystym języku Verum kodery, dekodery
oraz narzędzia kanonizacji dla tekstowych, binarnych i kryptograficznych formatów
przewodowych bez zależności od FFI języka C. Wszystkie dekodery wymuszają jawne
limity zagnieżdżenia, długości lub rozmiaru w celu ochrony przed złośliwymi danymi
wejściowymi.

## Wybór formatu {#choosing-a-format}

| Zastosowanie | Podmoduł | Uwagi |
|------|-----------|-------|
| Czytelna konfiguracja, interfejsy REST API, logi | `core.encoding.json` | Ścisły parser RFC 8259 z ograniczonymi funkcjami `parse_strict` i `decode_bytes_strict` |
| Niezależna od formatu wymiana między kodekami | `core.encoding.value` | Uniwersalny typ ADT `Value` z jawnymi konwersjami stratnymi i bezstratnymi |
| Deterministyczny JSON do podpisów lub skrótów | `core.encoding.jcs` | Sortowanie kluczy według UTF-16 i zwarta emisja zgodnie z RFC 8785 |
| Adresowanie lub łatanie poddrzew JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Wskaźniki RFC 6901 i atomowe nakładanie łat RFC 6902 |
| Binarne ładunki przewodowe JSONB PostgreSQL | `core.encoding.jsonb` | Koperta JSON UTF-8 z prefiksem wersji (`0x01`); odmienna od JSONB w SQLite |
| Bazy dokumentowe, ObjectId, typowane dokumenty binarne | `core.encoding.bson` | BSON v1.1 z koderem zachowującym kolejność wstawiania i koderem kanonicznym |
| Zwarty, samoopisowy format binarny, COSE, WebAuthn | `core.encoding.cbor` | Dekodowanie form określonych/nieokreślonych RFC 8949 i deterministyczne kodowanie §4.2 |
| Zwarty binarny odpowiednik JSON (RPC, pamięci podręczne) | `core.encoding.msgpack` | Pełne typy przewodowe MessagePack, w tym `Ext` |
| Bezpieczny dla URL lub standardowy transport bajt-tekst | `core.encoding.base64`, `core.encoding.hex` | Przyjmują i zwracają `Text` / `&Text` |
| Sekrety TOTP, DNSSEC NSEC3, identyfikatory Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Przyjmują i zwracają `&[Byte]` / `List<Byte>` |
| Certyfikaty X.509, klucze, struktury PKIX | `core.encoding.pem`, `core.encoding.der` | Ramkowanie PEM RFC 7468 oraz ścisły kursor/kodery DER X.690 |
| Zwarte ramkowanie liczb całkowitych | `core.encoding.varint` | 1–9-bajtowe liczby varint SQLite oraz 1/2/4/8-bajtowe liczby varint QUIC |

**LEB128** (liczby varint little-endian formatu Protocol Buffers) znajduje się
wraz ze swoim formatem przewodowym w `core.protobuf.wire`, zamiast być tu powielane.

## Szybki start {#quick-start}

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

## Podmoduły {#submodules}

| Podmoduł | Przeznaczenie | Specyfikacja |
|-----------|---------|---------------|
| `encoding.json` | Parsowanie JSON do `JsonValue` oraz serializacja | RFC 8259 |
| `encoding.value` | Uniwersalny bezschematowy typ ADT `Value` i konwersje JSON | `core.encoding.value` |
| `encoding.jsonb` | Binarna koperta JSONB PostgreSQL z prefiksem wersji | PostgreSQL wire v1 |
| `encoding.jcs` | Schemat kanonizacji JSON (deterministyczny do podpisywania) | RFC 8785 |
| `encoding.json_pointer` | Składnia ścieżek do wyszukiwania podwartości JSON | RFC 6901 |
| `encoding.json_patch` | Atomowe transformacje dokumentów JSON Patch | RFC 6902 |
| `encoding.bson` | Kodek binarnych dokumentów JSON z kodowaniem kanonicznym | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Binarny koder i dekoder MessagePack | Specyfikacja MessagePack |
| `encoding.base64` | Kodeki Base64 standardowy i bezpieczny dla URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Kodeki Base32 Standard i ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 w stylu Bitcoina oraz Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Koder i dekoder heksadecymalny małymi i wielkimi literami (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Tekstowa koperta PEM dla obiektów DER | RFC 7468 |
| `encoding.varint` | 1–9-bajtowe liczby varint SQLite oraz 1/2/4/8-bajtowe QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Czytnik i kodery ASN.1 Distinguished Encoding Rules | X.690 |

Parasolowy moduł `core.encoding` reeksportuje podstawowe typy i definicje błędów
ze wszystkich podmodułów, w tym: `JsonValue`, `JsonError`, `JsonErrorKind`,
`parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` oraz
`Time` (reeksport `DerTime`).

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

### Funkcje, akcesory i konstruktory {#functions-accessors-and-builders}

| Element | Sygnatura | Uwagi |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Pełny dokument; odrzuca nadmiarowe tokeny; ostatni zduplikowany klucz wygrywa |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Wymusza limit bajtów przed alokacją i odrzuca zduplikowane zdekodowane klucze (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Stratna konwersja UTF-8 przez `Text.from_utf8_lossy`, a następnie `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Odrzuca nieprawidłowy UTF-8 (`InvalidUnicode` na dokładnej pozycji bajtu), wymusza `max_bytes` i odrzuca duplikaty kluczy |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Parsuje jedną wiodącą wartość JSON i ignoruje dalsze dane wejściowe |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Zwarta serializacja w kolejności iteracji mapy |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serializacja z wcięciem dwuspacjowym |
| Akcesory `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Zwracają `Bool` lub `Maybe<...>` do typowanego wydobywania wartości |
| Konstruktory | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Wolne funkcje konstruujące `JsonValue` |

### Semantyka i wbudowane limity {#semantics-and-built-in-limits}

`JsonValue` implementuje `PartialEq` oraz wyprowadza `Clone` (`CborValue`,
`Base32Alphabet` i `DerTime` również wyprowadzają `Clone`, a każdy typ błędu
`core.encoding` implementuje `Display`, `Debug`, `PartialEq` i `Eq`). Tablice są porównywane element po
elemencie w kolejności; obiekty porównują klucze i odpowiadające im wartości
niezależnie od kolejności wstawiania; napisy są porównywane według zawartości
Unicode. `JsonInt` i `JsonFloat` są równe, gdy reprezentują tę samą dokładną
liczbę matematyczną (`9007199254740993` różni się od `9007199254740992.0`).
Bezpośrednio skonstruowana wartość `JsonFloat(Float.nan())` jest nierówna samej
sobie, także wewnątrz tablic lub obiektów.

Wszystkie punkty wejścia parsera egzekwują wewnętrzne limity bezpieczeństwa:
głębokość zagnieżdżenia 256 (`DepthLimit`), długość pojedynczego napisu 32 MiB
(`StringTooLong`), długość tablicy 1 000 000 elementów (`ArrayTooLarge`) oraz
rozmiar obiektu 1 000 000 kluczy (`ObjectTooLarge`). Funkcje `parse_strict`
i `decode_bytes_strict` dodatkowo odrzucają ujemne limity (`InvalidLimit`),
dane przekraczające `max_bytes` (`DocumentTooLarge`) oraz powtórzone klucze,
nawet gdy zapisano je inaczej przy użyciu sekwencji ucieczki Unicode (takich jak
`"name"` i `"\u006eame"`).

`JsonError` rejestruje numer wiersza `line` (od 1), numer kolumny w bajtach
UTF-8 `column` (od 1) oraz przesunięcie bajtowe `byte_offset` (od 0). Parsowanie
buduje własnościowe drzewo wartości (`Text`, `List`, `Map`) i zawsze zwraca
`JsonValue`; zobacz [przepisy JSON](/pl/docs/cookbook/json) w celu jawnej
walidacji pól. Przed wywołaniem `stringify` lub `stringify_pretty` należy
sprawdzić skończoność liczb zmiennoprzecinkowych.

## `value` {#value}

`core.encoding.value` definiuje uniwersalny bezschematowy typ ADT `Value`
współdzielony przez kodery, dzięki czemu potoki transformacji i walidacji nie
muszą wiązać się z jedną reprezentacją przewodową.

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

| Element | Sygnatura | Zachowanie |
|------|-----------|----------|
| Konstruktory | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Konstruują warianty `Value` bezpośrednio |
| Walidowane konstruktory | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Wymagają dokładnie 16 bajtów; w przeciwnym razie zwracają `Maybe.None` |
| Inspekcja | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Sprawdzenie skalarności zwraca `false` dla `VArray` i `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Równość strukturalna; liczby zmiennoprzecinkowe są porównywane po wzorcu bitowym IEEE-754 (`to_bits()`), a `VMap` w kolejności wpisów |
| `from_json` | `fn(&JsonValue) -> Value` | Konwersja bezstratna; wpisy `JsonObject` zachowują kolejność iteracji mapy źródłowej |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Odrzuca powtórzone klucze `VMap` (`CeDuplicateMapKey`), warianty `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) oraz `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Zachowuje ostatni powtórzony klucz mapy; odwzorowuje `VTimestamp` na `JsonInt` w milisekundach oraz renderuje warianty binarne jako napisy heksadecymalne małymi literami z prefiksami `bytes:`, `uuid:`, `decimal:` lub `ext(tag):` |

Przykładowo `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` staje się
`JsonString("bytes:000fa0ff")` pod działaniem `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implementuje binarną kopertę przewodową JSONB systemu
**PostgreSQL**: 1-bajtowy prefiks wersji (`0x01`), po którym następuje tekst
JSON w UTF-8. Jest ona używana bezpośrednio przez `core.database.postgres.wire.codec`.

:::note{title="JSONB w PostgreSQL vs JSONB w SQLite"}
JSONB w PostgreSQL i JSONB w SQLite dzielą nazwę, ale nie format przewodowy.
Binarny format JSONB w SQLite używa oznaczonych nagłówków półbajtowych (nibble)
bez prefiksu wersji i znajduje się w `core.database.sqlite.native.jsonb_binary_format`.
Modułu `core.encoding.jsonb` należy używać wyłącznie do układu przewodowego
PostgreSQL z prefiksem wersji.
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

| Element | Sygnatura | Zachowanie |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Opakowuje tekst z `JSONB_VERSION_1` |
| Metody `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Dostęp do pól koperty lub parsowanie ładunku |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Dopisuje `0x01` na początku bez ponownego parsowania ani formatowania tekstu JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Waliduje bajt wersji (`1`) oraz UTF-8; odracza parsowanie JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Bezpośredni cykl z `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Cykl przez `core.encoding.value.Value`; przekazuje `ConvertError` wewnątrz `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — Schemat kanonizacji JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` generuje deterministyczny JSON do podpisywania kryptograficznego
(JWS-on-JSON, W3C Verifiable Credentials, DID, zdarzenia Matrix i podpisane
manifesty budowania). `canonicalize` emituje bezpośrednio kanoniczną sekwencję
bajtów UTF-8; `canonicalize_value` opakowuje bajty jako `Text`; `canonicalize_str`
uruchamia `parse_strict` (odrzucając duplikaty kluczy nawet przy różnym zapisie
sekwencji ucieczki Unicode) przed kanonizacją.

| Reguła | RFC 8785 | Efekt |
|------|----------|--------|
| Klucze obiektów sortowane według jednostek kodowych UTF-16 | §3.2.3 | `{"b":1,"a":2}` staje się `{"a":2,"b":1}` (sortowanie przez scalanie `O(n log n)`) |
| Brak białych znaków między tokenami | §3.2.4 | Zwarte wyjście |
| Liczby zmiennoprzecinkowe o wartości całkowitej w bezpiecznym zakresie całkowitym ulegają zwinięciu | §3.2.2.1 | `1.0` staje się `1` |
| Minimalne sekwencje ucieczki w napisach | §3.2.1 | Ucieka wyłącznie `"`, `\` oraz znaki sterujące U+0000..U+001F |

Punkty kodowe spoza BMP (U+10000+) są rozwijane do par surogatów UTF-16 przed
porównaniem kluczy, aby kolejność odpowiadała standardowemu sortowaniu UTF-16 w
ECMAScript. Nieskończone liczby zmiennoprzecinkowe (`NaN`, ±Inf) zwracają
`JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — Wskaźnik JSON (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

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

| Składnia tokena | Znaczenie |
|--------------|---------|
| `""` | Korzeń dokumentu |
| `"/foo"` | Właściwość `"foo"` |
| `"/foo/0"` | Indeks `0` tablicy `"foo"` |
| `"/a~1b"` | Właściwość `"a/b"` (`~1` rozwija się do `/`) |
| `"/m~0n"` | Właściwość `"m~n"` (`~0` rozwija się do `~`) |

`JsonPointer` udostępnia niezmienne metody konstruujące i inspekcyjne: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` oraz `parent(&self) -> JsonPointer`.

Zgodnie z RFC 6901 §4 tokeny indeksów tablicowych zabraniają wiodących zer (z
wyjątkiem samego `"0"`), odrzucają `"-"` przy odczycie (`resolve` zwraca
`Maybe.None`) oraz chronią przed 64-bitowym przepełnieniem całkowitoliczbowym.
Wskaźniki większe niż `MAX_JSON_POINTER_BYTES` (64 KiB) zwracają
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — Łata JSON (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` parsuje i atomowo nakłada tablice łat RFC 6902 przy
użyciu wskaźników JSON RFC 6901.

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

| Operacja | Wymagane pola | Zachowanie |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Ustawia składową obiektu, zastępuje korzeń `""` lub zapisuje/dopisuje (`"-"`) element tablicy |
| `remove` | `path` | Usuwa istniejący klucz obiektu lub element tablicy; zwraca `TargetNotFound`, jeśli nie istnieje |
| `replace` | `path`, `value` | Zastępuje istniejący cel; zwraca `TargetNotFound`, jeśli nie istnieje |
| `move` | `from`, `path` | Odczytuje i usuwa `from`, a następnie zapisuje pod `path` |
| `copy` | `from`, `path` | Odczytuje `from` i zapisuje kopię pod `path` |
| `test` | `path`, `value` | Sprawdza równość za pomocą `PartialEq` na `JsonValue`; przy niezgodności zwraca `TestFailed` |

**Atomowość (RFC 6902 §5):** `apply` głęboko klonuje `doc` przed wykonaniem
sekwencji operacji. Jeśli którakolwiek operacja zwróci błąd, `*doc` jest
przywracany do migawki sprzed nałożenia łaty, dzięki czemu wywołujący obserwuje
mutację tylko wtedy, gdy cała łata zakończy się powodzeniem.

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

## `bson` — Binarny JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` implementuje w czystym Verum kodek dokumentów binarnych
BSON v1.1, obsługując wszystkie kanoniczne typy elementów, ramkowanie
little-endian, płynne (fluent) budowanie dokumentów oraz deterministyczne
kodowanie z sortowaniem kluczy na potrzeby wyznaczania skrótów zawartości.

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

### Funkcje i typy {#functions-and-types}

| Element | Sygnatura / Metody | Uwagi |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Zachowuje kolejność wstawiania pól |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Sortuje klucze dokumentu leksykograficznie po surowych bajtach UTF-8 dla deterministycznego haszowania zawartości |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Zwraca `BsonV_Document(Heap<BsonDocument>)`; odrzuca nadmiarowe bajty (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Równość strukturalna; liczby zmiennoprzecinkowe porównuje przez `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12-bajtowy ObjectId; pierwsze 4 bajty to sekundy epoki w kolejności big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Lista pól wrażliwa na kolejność |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, typowane funkcje pomocnicze `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` oraz `build(self) -> BsonDocument` | Płynne składanie dokumentów |
| Stałe przewodowe | Znaczniki typów od `BSON_DOUBLE` (`0x01`) do `BSON_MAX_KEY` (`0x7F`) oraz `BSON_MIN_KEY` (`0xFF`); podtypy binarne od `BSON_BIN_GENERIC` (`0x00`) do `BSON_BIN_SENSITIVE` (`0x08`) | Zgodne ze specyfikacją przewodową BSON v1.1 |

Przestarzałe znaczniki przewodowe (`0x06` Undefined, `0x0C` DBPointer, `0x0E`
Symbol, `0x0F` Code-with-scope) są akceptowane przy `decode` i odwzorowywane na
nowoczesne zamienniki (`BsonV_Null`, `BsonV_String` lub `BsonV_Code` z
pominiętym zakresem); ponowne zakodowanie zawsze emituje kanoniczny znacznik
zastępczy. `BsonDocument.equals` jest wrażliwe na kolejność pól; dla
równoważności niezależnej od kolejności kluczy należy porównywać bajty
wytworzone przez `encode_canonical`.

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

Zwarty, samoopisowy format binarny używany przez COSE (RFC 9052), CWT
(RFC 8392), poświadczenia WebAuthn i ładunki CoAP. `from_signed(v)` koduje
wartości nieujemne jako `CborUint` (typ główny 0), a wartości ujemne jako
`CborNint((-1 - v) as UInt64)` (typ główny 1), gdzie ładunek `0` reprezentuje `-1`.

`CborValue` udostępnia akcesory odczytu zwracające `Maybe`:

| Metoda | Zwracany typ | Uwagi |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Obsługuje zarówno `CborUint`, jak i `CborNint`, gdy wartość mieści się w `Int` ze znakiem |
| `as_text(&self)` | `Maybe<Text>` | Klonuje `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Wydobywa wpisy `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Wydobywa elementy `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Klonuje `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Wydobywa `CborBool` |

Dekoder akceptuje formy o określonej i nieokreślonej długości; koder zawsze
emituje kodowanie o określonej długości zgodnie z RFC 8949 §4.1. Ładunki
półprecyzyjne (`f16`) i pojedynczej precyzji (`f32`) rozszerzają się do
`CborF64` przez dokładną konwersję bitową. Niepoprawne napisy UTF-8 — w tym
fragmenty o nieokreślonej długości rozcinające wielobajtowy skalar Unicode na
granicy porcji — zwracają `CborError.InvalidUtf8`. `encode_canonical` sortuje
klucze mapy według kolejności zakodowanych bajtów zgodnie z RFC 8949 §4.2 dla
deterministycznego podpisywania.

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

Koder automatycznie wybiera najmniejszą reprezentację przewodową dla każdej
liczby całkowitej i kontenera. Dekoder obsługuje każdy wariant długości stałej,
8-bitowej, 16-bitowej i 32-bitowej, ściśle waliduje UTF-8 w `Str`
(`InvalidUtf8`) przy zachowaniu dowolnych sekwencji bajtów w `Bin` oraz `Ext` i
odrzuca nadmiarowe bajty po wartości głównej (`TrailingBytes`). Wszystkie sześć
limitów `MAX_MSGPACK_*` ogranicza alokację pamięci i głębokość rekurencji dla
niezaufanych danych wejściowych.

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

`encode` używa standardowego alfabetu `+`/`/` z dopełnieniem `=`. `encode_url`
(oraz jego jawny alias `encode_url_no_pad`) używa bezpiecznego dla URL alfabetu
`-`/`_` bez dopełnienia, zgodnie z konwencjami JOSE/JWT. `decode_url_no_pad`
jest aliasem dla `decode_url`.

### Kanoniczność {#canonicality}

Oba dekodery wymuszają RFC 4648 §3.5: nieznaczące bity końcowe w ostatnim znaku
muszą wynosić zero (w przeciwnym razie `Base64ErrorKind.InvalidPadding`). Oba
odrzucają również niekanoniczne postacie dopełnienia, aby różne zakodowane
napisy nie mogły wskazywać na ten sam ładunek bajtowy podczas sprawdzania tokenów
lub odcisków palca:

| `n % 4` | Standardowe `decode` | Bezpieczne dla URL `decode_url` |
|---------|-------------------|-----------------------|
| 0 | Akceptowane (waliduje liczbę dopełnień 0, 1 lub 2 oraz dopasowanie grupy końcowej) | Akceptowane (te same reguły, jeśli obecne `=`) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (wiszący znak) |
| 2 | Wymaga `==` (`AABB==`); odrzuca `AA` (`InvalidLength`) | Akceptuje `AA` (bez dopełnienia) lub `AA==`; odrzuca `AA=` (`InvalidLength`) |
| 3 | Wymaga `=` (`AAA=`); odrzuca `AAA` (`InvalidLength`) | Akceptuje `AAA` (bez dopełnienia) lub `AAA=`; odrzuca `AAA==` (`InvalidLength`) |

Nieprawidłowo sformatowane dopełnienie wewnątrz napisu o długości podzielnej
przez 4 (np. więcej niż dwa znaki `=`, `A===` lub niezerowe bity końcowe)
zgłasza `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API na wycinkach bajtów (&[Byte] / List<Byte>)"}
W przeciwieństwie do `core.encoding.base64` i `core.encoding.hex` — które kodują
do `Text` i dekodują z `&Text` — **`core.encoding.base32` i `core.encoding.base58`
operują na `&[Byte]` i zwracają `List<Byte>`**. Przy współpracy z `Text` należy
konwertować za pomocą `.as_bytes()` lub `Text.from_utf8(...)`.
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

Alfabet `Standard` (`A-Z`, `2-7`) jest używany przez sekrety TOTP/HOTP oraz
adresy onion v3. Alfabet `ExtendedHex` (`0-9`, `A-V`) zachowuje bajtową
kolejność sortowania i jest używany w nazwach właścicieli skrótów DNSSEC NSEC3.
Kodery emitują wielkie litery z dopełnieniem `=` do wielokrotności 8 bajtów;
dekodery nie rozróżniają wielkości liter.

### Kanoniczność {#canonicality-1}

Nieużywane młodsze bity w ostatnim kwintecie muszą wynosić zero
(`Base32Error.TrailingBits`). Akceptowane są wyłącznie kanoniczne liczby
dopełnień RFC 4648 `{0, 1, 3, 4, 6}`; niekanoniczne liczby kończą się błędem
`Base32Error.InvalidLength(pad)`:

| `pad` | Poprawne | Zakodowane bajty |
|-------|-------|---------------|
| 0 | Tak | 5 (pełny blok) |
| 1 | Tak | 4 |
| 2 | Nie | Niekanoniczne |
| 3 | Tak | 3 |
| 4 | Tak | 2 |
| 5 | Nie | Niekanoniczne |
| 6 | Tak | 1 |
| 7, 8 | Nie | Niekanoniczne |

Funkcje `decode_no_pad` oraz `decode_hex_no_pad` ignorują białe znaki ASCII i
akceptują wejścia bez dopełnienia (takie jak sekrety QR aplikacji
uwierzytelniających) przed zastosowaniem tych samych sprawdzeń kanoniczności i
bitów końcowych.

## `base58` — Base58 w stylu Bitcoina i Base58Check {#base58-bitcoin-style-base58-and-base58check}

Podobnie jak `base32`, moduł `core.encoding.base58` operuje na wejściach `&[Byte]`
i zwraca wyjścia `List<Byte>` zamiast `Text`.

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

Alfabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` pomija
znaki `0`, `O`, `I` oraz `l`, aby uniknąć wizualnych błędów przepisywania.
Wiodące bajty `0x00` odwzorowują się jeden-do-jednego na wiodące bajty `'1'`.
`encode_check` / `decode_check` dopisują i weryfikują 4-bajtową sumę kontrolną
podwójnego SHA-256 na końcu.

Ponieważ konwersja o podstawie 58 wykorzystuje arytmetykę wielkich liczb ze
złożonością dekodowania `O(N^2)`, funkcja `decode` wymusza limit
`MAX_BASE58_INPUT_BYTES` (64 KiB) i odrzuca większe dane wejściowe błędem
`Base58Error.InputTooLong`. Dla dużych ładunków binarnych należy używać `base64`.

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

`encode` emituje małe cyfry szesnastkowe (`0-9`, `a-f`); `encode_upper` emituje
wielkie (`0-9`, `A-F`). `decode` akceptuje obie wielkości znaków i odrzuca
wejścia o nieparzystej długości błędem `HexError { kind: HexErrorKind.InvalidLength, position, message }`
oraz nieprawidłowe znaki błędem `HexErrorKind.InvalidChar`.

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

`encode_block` i `encode_bundle` emitują kanoniczne koperty
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` z kodem Base64 zawijanym co
64 znaki. `decode_all` waliduje każdy blok po kolei i pomija tekst preambuły
między blokami zgodnie z RFC 7468 §2 (zwracając pustą listę `List`, gdy brak
bloków). `decode_one` waliduje cały pakiet i zwraca jego pierwszy blok (lub
`PemError.NoBlockFound`). Do przyrostowego strumieniowania bez skanowania reszty
pakietu utwórz `PemReader` za pomocą `PemReader.new(&text)?` i wywołuj
`reader.next_block()` aż do `Maybe.None`.

## `varint` — Liczby varint SQLite i QUIC {#varint-sqlite-and-quic-varints}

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

### 1–9-bajtowe liczby varint SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Kodowanie big-endian o długości 1–9 bajtów używane przez format plików SQLite:
bajty 1–8 przenoszą 7 bitów danych oraz najstarszy bit kontynuacji, a bajt 9
(jeśli zostanie osiągnięty) przenosi 8 bitów danych bez bitu kontynuacji. Pokryty
jest pełny zakres typu `Int64` ze znakiem; wartości ujemne zawsze używają
postaci 9-bajtowej, ponieważ ustawiony jest bit 63.

### 1/2/4/8-bajtowe liczby varint QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Dwa najstarsze bity pierwszego bajtu wybierają szerokość przewodową: `00` = 1
bajt (6-bitowa, `< 64`), `01` = 2 bajty (14-bitowa, `< 16,384`), `10` = 4 bajty
(30-bitowa, `< 1,073,741,824`), oraz `11` = 8 bajtów (62-bitowa, aż do
`QUIC_VARINT_MAX = 2^62 - 1`). Kodery emitują najkrótszą postać; dekodery
akceptują dowolną poprawną szerokość RFC 9000 §16.

:::warning{title="Konwencja zwracanej krotki i zachowanie przy przepełnieniu"}
- `sqlite_decode(buf, start)` zwraca `(value, bytes_consumed)` (1..9), natomiast
  `quic_decode(buf, start)` zwraca `(value, next_pos)` (`start + len`). Zarówno
  `sqlite_skip`, jak i `quic_skip` zwracają następną pozycję kursora `start + len`.
- `quic_encode_into` oraz `quic_encode` **panikują**, jeśli `value > QUIC_VARINT_MAX`.
  Na niezaufanych granicach protokołu użyj `quic_try_encode_into`, które zwraca
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — Reguły kodowania wyróżnionego ASN.1 (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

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

Uniwersalne stałe znaczników obejmują zbiór X.509/PKIX: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) oraz `TAG_BMP_STRING` (`0x1E`).

### `DerReader` i kodery {#derreader-and-encoders}

| Kategoria | API | Uwagi |
|----------|-----|-------|
| Konstrukcja i kursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` kopiuje wejście do własnościowej listy `List<Byte>` |
| Podgląd i wycinek | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspekcja nadchodzących elementów lub wydobycie surowych bajtów TBS bez przesuwania kursora |
| Ramkowanie | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` zwracają ograniczone podczytniki |
| Prymitywy | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Ścisłe sprawdzenia DER (kanoniczny boolean `0x00`/`0xFF`, minimalne liczby całkowite, poprawne nieużywane bity `0..=7`) |
| Napisy i czas | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` zwraca sekundy epoki UTC ze znakiem `Int64` (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Kodery | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Emitują kanoniczne elementy TLV DER |

`BitString.into_parts(self)` konsumuje ciąg bitów i zwraca `(List<Byte>, UInt8)`
zawierającą oktety ładunku oraz liczbę nieużywanych bitów końcowych.
Wywołujący X.509 mogą sprawdzać okna ważności przez `CertValidity.unix_bounds()`
w `core.security.x509`.

## Zobacz także {#see-also}

- [`core.hash`](/pl/docs/stdlib/hash) — kryptograficzne i niekryptograficzne skróty łączone z kanonizacją JCS, Base58Check oraz BSON
- [`core.security.auth-primitives`](/pl/docs/stdlib/security/auth-primitives) — JWT (bezpieczne dla URL Base64 + JSON) i COSE (kanoniczne kodowanie CBOR)
- [`core.database.postgres`](/pl/docs/stdlib/database-postgres) — sterownik PostgreSQL wykorzystujący `core.encoding.jsonb`
- [Przepisy JSON](/pl/docs/cookbook/json) — walidacja schematów i wzorce typowanej ekstrakcji nad `JsonValue`
