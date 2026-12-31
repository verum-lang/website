---
sidebar_position: 34
title: encoding
description: "데이터 인코딩 및 직렬화 (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Varint는 인터프리터에서 stable 상태이며, hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack 및 der는 부분적인(partial) 인터프리터 커버리지를 갖추고 있습니다. pem은 아직 미검증(unverified) 상태이며 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/ko/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Ring 2 (`data`) — 순수 Verum 데이터 인코딩 및 직렬화**

`core.encoding`은 C FFI 의존성 없이 텍스트, 바이너리 및 암호화 와이어 포맷을 위한 순수 Verum 인코더, 디코더 및 정규화(canonicalization) 유틸리티를 제공합니다. 모든 디코더는 적대적 입력을 방어하기 위해 명시적인 중첩 깊이, 길이 또는 크기 상한을 강제합니다.

## 포맷 선택하기 {#choosing-a-format}

| 용도 | 하위 모듈 | 비고 |
|------|-----------|------|
| 사람이 읽을 수 있는 설정, REST API, 로그 | `core.encoding.json` | 바운드가 적용된 `parse_strict`와 `decode_bytes_strict`를 갖춘 엄격한 RFC 8259 파서 |
| 코덱 간 포맷 비의존적 상호 교환 | `core.encoding.value` | 명시적 손실/무손실 변환을 지원하는 범용 `Value` ADT |
| 서명 또는 해싱을 위한 결정론적 JSON | `core.encoding.jcs` | RFC 8785 UTF-16 키 정렬 및 컴팩트 직렬화 |
| JSON 하위 트리 주소 지정 또는 패치 | `core.encoding.json_pointer`, `core.encoding.json_patch` | RFC 6901 포인터 및 원자적 RFC 6902 패치 적용 |
| PostgreSQL 바이너리 JSONB 와이어 페이로드 | `core.encoding.jsonb` | 버전 접두사 UTF-8 JSON 엔벨로프(`0x01`); SQLite JSONB와 별개 |
| 문서 스토어, ObjectId, 타입 지정 바이너리 문서 | `core.encoding.bson` | 삽입 순서 및 정규(canonical) 인코더를 지원하는 BSON v1.1 |
| 컴팩트한 자기 서술형 바이너리, COSE, WebAuthn | `core.encoding.cbor` | RFC 8949 확정/비확정 길이 디코딩 및 §4.2 결정론적 인코딩 |
| 컴팩트한 바이너리 JSON 대안 (RPC, 캐시) | `core.encoding.msgpack` | `Ext`를 포함한 전체 MessagePack 와이어 타입 지원 |
| URL 안전 또는 표준 바이트-텍스트 전송 | `core.encoding.base64`, `core.encoding.hex` | `Text` / `&Text` 입출력 |
| TOTP 시크릿, DNSSEC NSEC3, Bitcoin/IPFS ID | `core.encoding.base32`, `core.encoding.base58` | `&[Byte]` / `List<Byte>` 입출력 |
| X.509 인증서, 키, PKIX 구조 | `core.encoding.pem`, `core.encoding.der` | RFC 7468 PEM 프레이밍 및 엄격한 X.690 DER 커서/인코더 |
| 컴팩트 정수 와이어 프레이밍 | `core.encoding.varint` | SQLite 1–9바이트 varint 및 QUIC 1/2/4/8바이트 varint |

**LEB128**(Protocol Buffers 리틀 엔디안 varint)은 여기에 중복 정의되지 않고 해당 와이어 포맷과 함께 `core.protobuf.wire`에 위치합니다.

## 빠른 시작 {#quick-start}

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

## 하위 모듈 {#submodules}

| 하위 모듈 | 용도 | 명세 |
|-----------|------|------|
| `encoding.json` | `JsonValue`로의 JSON 파싱 및 직렬화 | RFC 8259 |
| `encoding.value` | 범용 스키마리스 `Value` ADT 및 JSON 변환 | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL 버전 접두사 바이너리 JSONB 엔벨로프 | PostgreSQL wire v1 |
| `encoding.jcs` | JSON 정규화 체계(서명용 결정론적 직렬화) | RFC 8785 |
| `encoding.json_pointer` | JSON 하위 값 조회를 위한 경로 구문 | RFC 6901 |
| `encoding.json_patch` | 원자적 JSON Patch 문서 변환 | RFC 6902 |
| `encoding.bson` | 정규 인코딩을 지원하는 바이너리 JSON 문서 코덱 | BSON v1.1 |
| `encoding.cbor` | 간결한 바이너리 객체 표현(CBOR) | RFC 8949 |
| `encoding.msgpack` | MessagePack 바이너리 인코더 및 디코더 | MessagePack 명세 |
| `encoding.base64` | Base64 표준 및 URL 안전 코덱 (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard 및 ExtendedHex 코덱 (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Bitcoin 스타일 Base58 및 Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | 소문자/대문자 16진수 인코더 및 디코더 (`Text`) | RFC 4648 §8 |
| `encoding.pem` | DER 블롭을 위한 PEM 텍스트 엔벨로프 | RFC 7468 |
| `encoding.varint` | SQLite 1–9바이트 varint 및 QUIC 1/2/4/8바이트 varint | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 구별 인코딩 규칙(DER) 리더 및 인코더 | X.690 |

엄브렐러 모듈 `core.encoding`은 하위 모듈 전반의 핵심 타입과 오류 정의를 재내보냅니다: `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`, `JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`, `BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`, `BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`, `Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`, `HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`, `DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString`, `Time`(`DerTime`의 별칭 재내보내기).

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

### 함수, 접근자 및 빌더 {#functions-accessors-and-builders}

| 항목 | 시그니처 | 비고 |
|------|----------|------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | 전체 문서 파싱; 후행 토큰 거부; 중복 키는 마지막 값 우선 |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | 할당 전에 바이트 상한을 강제하고 디코딩된 중복 키(`DuplicateKey`) 거부 |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | `Text.from_utf8_lossy`를 통한 손실 UTF-8 변환 후 `parse` 수행 |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | 잘못된 UTF-8 거부(정확한 바이트 위치에서 `InvalidUnicode`), `max_bytes` 강제, 중복 키 거부 |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | 선두의 JSON 값 하나를 파싱하고 후행 입력 무시 |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | 맵 순회 순서에 따른 컴팩트 직렬화 |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | 2칸 들여쓰기 직렬화 |
| `JsonValue` 접근자 | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | 타입 안전 추출을 위해 `Bool` 또는 `Maybe<...>` 반환 |
| 빌더 | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | `JsonValue`용 자유 함수 생성자 |

### 의미론 및 내장 상한 {#semantics-and-built-in-limits}

`JsonValue`는 `PartialEq`를 구현하며 `Clone`을 파생합니다(`CborValue`,
`Base32Alphabet`, `DerTime`도 `Clone`을 파생하며, 모든 `core.encoding`
오류 타입은 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다). 배열은 순서대로 원소별 비교를 수행하고, 객체는 삽입 순서와 무관하게 키와 대응 값을 비교하며, 문자열은 유니코드 내용으로 비교합니다. `JsonInt`와 `JsonFloat`는 정확히 같은 수학적 수를 나타낼 때 동등한 것으로 비교됩니다(`9007199254740993`은 `9007199254740992.0`과 다릅니다). 직접 생성한 `JsonFloat(Float.nan())`은 배열이나 객체 내부에 있더라도 자기 자신과 같지 않은 것으로 비교됩니다.

모든 파서 진입점은 내부 안전 상한을 강제합니다: 중첩 깊이 256(`DepthLimit`), 단일 문자열 길이 32 MiB(`StringTooLong`), 배열 길이 1,000,000개(`ArrayTooLarge`), 객체 크기 1,000,000개 키(`ObjectTooLarge`). `parse_strict`와 `decode_bytes_strict`는 추가로 음수 상한(`InvalidLimit`), `max_bytes`를 초과하는 입력(`DocumentTooLarge`), 그리고 유니코드 이스케이프로 서로 다르게 표기된 경우(예: `"name"`과 `"\u006eame"`)를 포함한 중복 키를 거부합니다.

`JsonError`는 1부터 시작하는 `line`, 1부터 시작하는 UTF-8 바이트 `column`, 그리고 0부터 시작하는 `byte_offset`을 기록합니다. 파싱은 소유된 값 트리(`Text`, `List`, `Map`)를 구축하여 항상 `JsonValue`를 생성합니다. 명시적인 필드 검증은 [JSON 쿡북](/ko/docs/cookbook/json)을 참조하십시오. `stringify`나 `stringify_pretty`를 호출하기 전에 부동소수점 수가 유한한 값인지 검증하십시오.

## `value` {#value}

`core.encoding.value`는 변환 및 검증 파이프라인이 단일 와이어 표현에 종속되지 않도록 인코더 전반에서 공유되는 범용 스키마리스 `Value` ADT를 정의합니다.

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

| 항목 | 시그니처 | 동작 |
|------|----------|------|
| 생성자 | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | `Value` 배리언트를 직접 생성 |
| 검증 생성자 | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | 정확히 16바이트를 요구하며, 그렇지 않으면 `Maybe.None` 반환 |
| 검사 | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | `VArray`와 `VMap`에 대해서는 스칼라 검사가 `false` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | 구조적 동등성; 부동소수점은 IEEE-754 비트 패턴(`to_bits()`)으로 비교하고 `VMap`은 항목 순서대로 비교 |
| `from_json` | `fn(&JsonValue) -> Value` | 무손실 변환; `JsonObject` 항목은 소스 맵의 순회 순서를 보존 |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | 중복 `VMap` 키(`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal`(`CeUnsupportedVariant`), `VExtension`(`CeExtensionUnsupported`) 거부 |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | 중복 맵 키는 마지막 값 유지; `VTimestamp`는 `JsonInt` 밀리초로 매핑하고 바이너리 배리언트는 `bytes:`, `uuid:`, `decimal:`, `ext(tag):` 접두사가 붙은 소문자 16진수 문자열로 렌더링 |

예를 들어, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])`는 `to_json_lossy`에서 `JsonString("bytes:000fa0ff")`가 됩니다.

## `jsonb` {#jsonb}

`core.encoding.jsonb`는 **PostgreSQL** 바이너리 JSONB 와이어 엔벨로프(1바이트 버전 접두사 `0x01` 뒤에 UTF-8 JSON 텍스트가 이어짐)를 구현합니다. 이는 `core.database.postgres.wire.codec`에서 직접 사용됩니다.

:::note{title="PostgreSQL JSONB vs SQLite JSONB"}
PostgreSQL JSONB와 SQLite JSONB는 이름만 공유할 뿐 와이어 포맷은 다릅니다. SQLite의 바이너리 JSONB는 버전 접두사 없이 태그가 지정된 니블(nibble) 헤더를 사용하며 `core.database.sqlite.native.jsonb_binary_format`에 위치합니다. `core.encoding.jsonb`는 PostgreSQL 버전 접두사 와이어 레이아웃에만 사용하십시오.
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

| 항목 | 시그니처 | 동작 |
|------|----------|------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | `JSONB_VERSION_1`로 텍스트를 감쌈 |
| `JsonbValue` 메서드 | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | 엔벨로프 필드 접근 또는 페이로드 파싱 |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | JSON 텍스트를 다시 파싱하거나 재포맷하지 않고 `0x01`을 앞에 붙임 |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | 버전 바이트(`1`)와 UTF-8을 검증하며 JSON 파싱은 지연 |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | `JsonValue`와 직접 왕복 변환 |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | `core.encoding.value.Value`를 통한 왕복 변환; `JbeBadValue` 내부에 `ConvertError` 노출 |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON 정규화 체계 (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs`는 암호화 서명(JWS-on-JSON, W3C Verifiable Credentials, DID, Matrix 이벤트, 서명된 빌드 매니페스트)을 위한 결정론적 JSON을 생성합니다. `canonicalize`는 정규 UTF-8 바이트 시퀀스를 직접 방출하고, `canonicalize_value`는 해당 바이트를 `Text`로 감싸며, `canonicalize_str`은 정규화 전에 `parse_strict`를 실행하여(유니코드 이스케이프 표기 전반에 걸친 중복 키까지 거부) 정규화합니다.

| 규칙 | RFC 8785 | 효과 |
|------|----------|------|
| UTF-16 코드 단위 기준 객체 키 정렬 | §3.2.3 | `{"b":1,"a":2}`가 `{"a":2,"b":1}`이 됨 (`O(n log n)` 병합 정렬) |
| 토큰 간 공백 제거 | §3.2.4 | 컴팩트한 출력 |
| 안전 정수 범위 내의 정수값 부동소수점 축약 | §3.2.2.1 | `1.0`이 `1`이 됨 |
| 최소한의 문자열 이스케이프 | §3.2.1 | `"`, `\`, 그리고 제어 문자 U+0000..U+001F만 이스케이프 |

아스트랄 평면 코드 포인트(U+10000+)는 키 비교 전에 UTF-16 서로게이트 쌍으로 확장되므로 정렬 순서가 표준 ECMAScript UTF-16 정렬과 일치합니다. 유한하지 않은 부동소수점(`NaN`, ±Inf)은 `JcsError.UnsupportedValue`를 반환합니다.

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

| 토큰 구문 | 의미 |
|-----------|------|
| `""` | 문서의 루트 |
| `"/foo"` | 프로퍼티 `"foo"` |
| `"/foo/0"` | 배열 `"foo"`의 인덱스 `0` |
| `"/a~1b"` | 프로퍼티 `"a/b"` (`~1`이 `/`로 언이스케이프됨) |
| `"/m~0n"` | 프로퍼티 `"m~n"` (`~0`이 `~`로 언이스케이프됨) |

`JsonPointer`는 불변 생성 및 검사 메서드를 제공합니다: `root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`, `push(&self, token: Text) -> JsonPointer`, `parent(&self) -> JsonPointer`.

RFC 6901 §4에 따라 배열 인덱스 토큰은 (`"0"` 자체를 제외한) 선행 0을 금지하고, 읽기 시 `"-"`를 거부하며(`resolve`가 `Maybe.None` 반환), 64비트 정수 오버플로를 방지합니다. `MAX_JSON_POINTER_BYTES`(64 KiB)보다 큰 포인터는 `JsonPointerError.PointerTooLong`을 반환합니다.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch`는 RFC 6901 JSON Pointer를 사용하여 RFC 6902 패치 배열을 파싱하고 원자적으로 적용합니다.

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

| 연산 | 필수 필드 | 동작 |
|------|-----------|------|
| `add` | `path`, `value` | 객체 멤버 설정, 루트 `""` 교체, 또는 배열 원소 기록/추가(`"-"`) |
| `remove` | `path` | 기존 객체 키 또는 배열 원소 삭제; 없으면 `TargetNotFound`로 실패 |
| `replace` | `path`, `value` | 기존 대상 교체; 없으면 `TargetNotFound`로 실패 |
| `move` | `from`, `path` | `from`을 읽어 제거한 뒤 `path`에 기록 |
| `copy` | `from`, `path` | `from`을 읽어 복사본을 `path`에 기록 |
| `test` | `path`, `value` | `JsonValue`의 `PartialEq`로 동등성 검사; 불일치 시 `TestFailed`로 실패 |

**원자성 (RFC 6902 §5):** `apply`는 연산 시퀀스를 실행하기 전에 `doc`을 깊은 복사(deep clone)합니다. 어떤 연산이든 오류를 반환하면 `*doc`이 패치 이전 스냅샷으로 복원되므로, 호출자는 전체 패치가 성공할 때만 변경을 관측하게 됩니다.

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

## `bson` — 바이너리 JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson`은 모든 정규 원소 타입, 리틀 엔디안 프레이밍, 유창한(fluent) 문서 구성, 그리고 콘텐츠 해싱을 위한 결정론적 키 정렬 인코딩을 지원하는 BSON v1.1 바이너리 문서 코덱을 순수 Verum으로 구현합니다.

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

### 함수 및 타입 {#functions-and-types}

| 항목 | 시그니처 / 메서드 | 비고 |
|------|-------------------|------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | 필드 삽입 순서를 보존 |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | 콘텐츠 결정론적 해싱을 위해 원시 UTF-8 바이트 사전순으로 문서 키를 정렬 |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | `BsonV_Document(Heap<BsonDocument>)` 반환; 후행 바이트 거부(`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | 구조적 동등성; 부동소수점은 `to_bits()`로 비교 |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12바이트 ObjectId; 처음 4바이트는 빅 엔디안 에포크 초 |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | 순서에 민감한 필드 리스트 |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, 타입별 헬퍼 `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` 및 `build(self) -> BsonDocument` | 유창한 문서 조립 |
| 와이어 상수 | 타입 태그 `BSON_DOUBLE`(`0x01`) ~ `BSON_MAX_KEY`(`0x7F`) 및 `BSON_MIN_KEY`(`0xFF`); 바이너리 서브타입 `BSON_BIN_GENERIC`(`0x00`) ~ `BSON_BIN_SENSITIVE`(`0x08`) | BSON v1.1 와이어 명세와 일치 |

더 이상 사용되지 않는 와이어 태그(`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F` Code-with-scope)는 `decode` 시 수락되어 최신 대체 값(`BsonV_Null`, `BsonV_String`, 또는 스코프가 제거된 `BsonV_Code`)으로 매핑되며, 재인코딩 시에는 항상 정규 대체 태그를 방출합니다. `BsonDocument.equals`는 순서에 민감하므로, 키 순서에 무관한 동등성을 검사하려면 `encode_canonical`이 생성한 바이트를 비교하십시오.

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

COSE(RFC 9052), CWT(RFC 8392), WebAuthn 증명, CoAP 페이로드에서 사용하는 컴팩트한 자기 서술형 바이너리 포맷입니다. `from_signed(v)`는 음이 아닌 값을 `CborUint`(major 0)로, 음수 값을 `CborNint((-1 - v) as UInt64)`(major 1)로 인코딩하며 여기서 페이로드 `0`은 `-1`을 나타냅니다.

`CborValue`는 `Maybe`를 반환하는 읽기 접근자를 노출합니다:

| 메서드 | 반환 타입 | 비고 |
|--------|-----------|------|
| `as_int(&self)` | `Maybe<Int>` | 값이 부호 있는 `Int`에 들어갈 때 `CborUint`와 `CborNint`를 모두 처리 |
| `as_text(&self)` | `Maybe<Text>` | `CborText` 복제 |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | `CborMap` 항목 추출 |
| `as_array(&self)` | `Maybe<List<CborValue>>` | `CborArray` 원소 추출 |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | `CborBytes` 복제 |
| `as_bool(&self)` | `Maybe<Bool>` | `CborBool` 추출 |

디코더는 확정 길이 및 비확정 길이 형식을 모두 수락하며, 인코더는 항상 RFC 8949 §4.1에 따라 확정 길이 인코딩을 방출합니다. 반정밀도(`f16`) 및 단정밀도(`f32`) 페이로드는 비트 정확한 변환을 통해 `CborF64`로 확장됩니다. 멀티바이트 유니코드 스칼라를 청크 경계에 걸쳐 분할하는 비확정 길이 청크를 포함하여 잘못된 형식의 UTF-8 텍스트 문자열은 `CborError.InvalidUtf8`을 반환합니다. `encode_canonical`은 결정론적 서명을 위해 RFC 8949 §4.2에 따라 인코딩된 바이트 순서로 맵 키를 정렬합니다.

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

인코더는 각 정수와 컨테이너에 대해 가장 작은 와이어 표현을 자동으로 선택합니다. 디코더는 모든 고정 길이, 8비트, 16비트, 32비트 길이 배리언트를 처리하며, `Bin`과 `Ext`의 임의 바이트 시퀀스를 보존하는 동시에 `Str`에 대해서는 UTF-8을 엄격하게 검증(`InvalidUtf8`)하고 루트 값 뒤의 후행 바이트를 거부합니다(`TrailingBytes`). 여섯 개의 `MAX_MSGPACK_*` 상한은 신뢰할 수 없는 입력에 대한 메모리 할당과 재귀 깊이를 제한합니다.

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

`encode`는 `=` 패딩을 포함한 표준 `+`/`/` 알파벳을 사용합니다. `encode_url`(및 명시적 별칭 `encode_url_no_pad`)은 JOSE/JWT 규약에 맞춰 패딩 없이 URL 안전 `-`/`_` 알파벳을 사용합니다. `decode_url_no_pad`는 `decode_url`의 별칭입니다.

### 정규성 {#canonicality}

두 디코더 모두 RFC 4648 §3.5를 강제합니다. 즉, 마지막 문자의 유효하지 않은 후행 비트는 0이어야 합니다(그렇지 않으면 `Base64ErrorKind.InvalidPadding`). 또한 토큰이나 지문(fingerprint) 검사에서 서로 다른 인코딩 문자열이 동일한 바이트 페이로드로 별칭화되지 않도록 비정규 패딩 형태도 거부합니다:

| `n % 4` | 표준 `decode` | URL 안전 `decode_url` |
|---------|---------------|-----------------------|
| 0 | 허용 (패딩 개수 0, 1, 2 및 후행 그룹 일치 검증) | 허용 (`=`가 있으면 동일한 규칙 적용) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (남은 단일 문자) |
| 2 | `==` 필수 (`AABB==`); `AA` 거부 (`InvalidLength`) | `AA`(패딩 없음) 또는 `AA==` 허용; `AA=` 거부 (`InvalidLength`) |
| 3 | `=` 필수 (`AAA=`); `AAA` 거부 (`InvalidLength`) | `AAA`(패딩 없음) 또는 `AAA=` 허용; `AAA==` 거부 (`InvalidLength`) |

4의 배수 길이 문자열 내부의 잘못된 패딩(`=` 문자가 두 개를 초과하거나, `A===`이거나, 0이 아닌 후행 비트가 있는 경우)은 `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`를 보고합니다.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="바이트 슬라이스 API (&[Byte] / List<Byte>)"}
`Text`로 인코딩하고 `&Text`로부터 디코딩하는 `core.encoding.base64` 및 `core.encoding.hex`와 달리, **`core.encoding.base32`와 `core.encoding.base58`은 `&[Byte]`에서 동작하며 `List<Byte>`를 반환합니다**. `Text`와 상호 운용할 때는 `.as_bytes()` 또는 `Text.from_utf8(...)`으로 변환하십시오.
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

`Standard` 알파벳(`A-Z`, `2-7`)은 TOTP/HOTP 시크릿과 onion v3 주소에서 사용됩니다. `ExtendedHex` 알파벳(`0-9`, `A-V`)은 바이트 단위 정렬 순서를 보존하며 DNSSEC NSEC3 해시 소유자 이름에서 사용됩니다. 인코더는 8바이트 배수로 `=` 패딩을 붙인 대문자를 방출하며, 디코더는 대소문자를 구분하지 않습니다.

### 정규성 {#canonicality-1}

마지막 5비트 그룹(quintet)의 미사용 하위 비트는 0이어야 합니다(`Base32Error.TrailingBits`). RFC 4648 정규 패딩 개수 `{0, 1, 3, 4, 6}`만 수락되며, 비정규 개수는 `Base32Error.InvalidLength(pad)`로 실패합니다:

| `pad` | 유효 여부 | 인코딩된 바이트 수 |
|-------|-----------|-------------------|
| 0 | 예 | 5 (전체 블록) |
| 1 | 예 | 4 |
| 2 | 아니오 | 비정규 |
| 3 | 예 | 3 |
| 4 | 예 | 2 |
| 5 | 아니오 | 비정규 |
| 6 | 예 | 1 |
| 7, 8 | 아니오 | 비정규 |

`decode_no_pad`와 `decode_hex_no_pad`는 ASCII 공백을 무시하고 패딩 없는 입력(예: 인증 앱 QR 시크릿)을 수락한 뒤 동일한 정규성 및 후행 비트 검사를 적용합니다.

## `base58` — Bitcoin 스타일 Base58 및 Base58Check {#base58-bitcoin-style-base58-and-base58check}

`base32`와 마찬가지로 `core.encoding.base58`은 `Text` 대신 `&[Byte]` 입력을 받아 `List<Byte>` 출력을 반환합니다.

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

알파벳 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`는 시각적 전사 오류를 피하기 위해 `0`, `O`, `I`, `l`을 제외합니다. 선행 `0x00` 바이트는 선행 `'1'` 바이트와 일대일로 매핑됩니다. `encode_check` / `decode_check`는 4바이트 이중 SHA-256 꼬리 체크섬을 추가하고 검증합니다.

58진수 변환은 `O(N^2)` 디코딩 복잡도를 갖는 큰 정수 산술을 사용하므로 `decode`는 `MAX_BASE58_INPUT_BYTES`(64 KiB)를 강제하고 더 큰 입력은 `Base58Error.InputTooLong`으로 거부합니다. 대용량 바이너리 페이로드에는 `base64`를 사용하십시오.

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

`encode`는 소문자 숫자(`0-9`, `a-f`)를, `encode_upper`는 대문자(`0-9`, `A-F`)를 방출합니다. `decode`는 대소문자를 모두 수락하며 홀수 길이 입력은 `HexError { kind: HexErrorKind.InvalidLength, position, message }`로, 유효하지 않은 문자는 `HexErrorKind.InvalidChar`로 거부합니다.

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

`encode_block`과 `encode_bundle`은 Base64가 64자 단위로 줄바꿈된 정규 `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` 엔벨로프를 방출합니다. `decode_all`은 RFC 7468 §2에 따라 블록 사이의 서문 텍스트를 건너뛰고 모든 블록을 순서대로 검증합니다(블록이 없으면 빈 `List` 반환). `decode_one`은 전체 번들을 검증하고 첫 번째 블록(또는 `PemError.NoBlockFound`)을 반환합니다. 번들의 나머지 부분을 스캔하지 않고 점진적으로 스트리밍하려면 `PemReader.new(&text)?`로 `PemReader`를 생성한 뒤 `Maybe.None`이 될 때까지 `reader.next_block()`을 호출하십시오.

## `varint` — SQLite 및 QUIC varint {#varint-sqlite-and-quic-varints}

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

### SQLite 1–9바이트 varint {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite 파일 포맷에서 사용하는 빅 엔디안 1–9바이트 인코딩입니다. 1–8번째 바이트는 7개의 데이터 비트와 MSB 연속 비트를 담고, (도달한 경우) 9번째 바이트는 연속 비트 없이 8개의 데이터 비트를 담습니다. 전체 부호 있는 `Int64` 범위를 다루며, 음수 값은 비트 63이 설정되므로 항상 9바이트 형식을 사용합니다.

### QUIC 1/2/4/8바이트 varint (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

첫 번째 바이트의 상위 두 비트가 와이어 너비를 선택합니다: `00` = 1바이트(6비트, `< 64`), `01` = 2바이트(14비트, `< 16,384`), `10` = 4바이트(30비트, `< 1,073,741,824`), `11` = 8바이트(62비트, 최대 `QUIC_VARINT_MAX = 2^62 - 1`). 인코더는 가장 짧은 형식을 방출하며, 디코더는 유효한 RFC 9000 §16 너비를 모두 수락합니다.

:::warning{title="튜플 반환 규약 및 오버플로 동작"}
- `sqlite_decode(buf, start)`는 `(value, bytes_consumed)`(1..9)를 반환하는 반면, `quic_decode(buf, start)`는 `(value, next_pos)`(`start + len`)를 반환합니다. `sqlite_skip`과 `quic_skip`은 모두 다음 커서 위치 `start + len`을 반환합니다.
- `quic_encode_into`와 `quic_encode`는 `value > QUIC_VARINT_MAX`일 때 **패닉**을 일으킵니다. 신뢰할 수 없는 프로토콜 경계에서는 `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`를 반환하는 `quic_try_encode_into`를 사용하십시오.
:::

## `der` — ASN.1 구별 인코딩 규칙 (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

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

범용 태그 상수는 X.509/PKIX 집합을 다룹니다: `TAG_BOOLEAN`(`0x01`), `TAG_INTEGER`(`0x02`), `TAG_BIT_STRING`(`0x03`), `TAG_OCTET_STRING`(`0x04`), `TAG_NULL`(`0x05`), `TAG_OID`(`0x06`), `TAG_UTF8_STRING`(`0x0C`), `TAG_SEQUENCE`(`0x10`), `TAG_SET`(`0x11`), `TAG_PRINTABLE_STRING`(`0x13`), `TAG_T61_STRING`(`0x14`), `TAG_IA5_STRING`(`0x16`), `TAG_UTC_TIME`(`0x17`), `TAG_GENERALIZED_TIME`(`0x18`), `TAG_VISIBLE_STRING`(`0x1A`), `TAG_UNIVERSAL_STRING`(`0x1C`), `TAG_BMP_STRING`(`0x1E`).

### `DerReader` 및 인코더 {#derreader-and-encoders}

| 범주 | API | 비고 |
|------|-----|------|
| 생성 및 커서 | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new`는 입력을 소유된 `List<Byte>`로 복사 |
| 미리 보기 및 범위 | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | 전진하지 않고 다가올 원소를 검사하거나 원시 TBS 바이트를 추출 |
| 프레이밍 | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit`는 경계가 지정된 하위 리더 반환 |
| 프리미티브 | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | 엄격한 DER 검사(정규 불리언 `0x00`/`0xFF`, 최소 정수, 유효한 미사용 비트 `0..=7`) |
| 문자열 및 시간 | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()`는 부호 있는 `Int64` UTC 에포크 초 반환 (`UTCTime` `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| 인코더 | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | 정규 DER TLV 원소 방출 |

`BitString.into_parts(self)`는 비트 문자열을 소비하고 페이로드 옥텟과 후행 미사용 비트 개수를 담은 `(List<Byte>, UInt8)`을 반환합니다. X.509 호출자는 `core.security.x509`의 `CertValidity.unix_bounds()`를 통해 유효 기간을 검사할 수 있습니다.

## 함께 보기 {#see-also}

- [`core.hash`](/ko/docs/stdlib/hash) — JCS, Base58Check 및 BSON 정규화와 결합되는 암호화 및 비암호화 다이제스트
- [`core.security.auth-primitives`](/ko/docs/stdlib/security/auth-primitives) — JWT (URL 안전 Base64 + JSON) 및 COSE (CBOR 정규 인코딩)
- [`core.database.postgres`](/ko/docs/stdlib/database-postgres) — `core.encoding.jsonb`를 사용하는 PostgreSQL 드라이버
- [JSON 쿡북](/ko/docs/cookbook/json) — `JsonValue` 기반 스키마 검증 및 타입 지정 추출 패턴
