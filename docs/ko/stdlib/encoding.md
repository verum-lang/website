---
title: encoding
description: "데이터 인코딩 및 직렬화 (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "ko"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/ko/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**계층 4.7 — 데이터 인코딩 및 직렬화**

프로덕션 코드에서 일반적으로 사용하는 모든 전송 형식(wire format)을 위한 순수 Verum 인코더 및 디코더입니다. 이 모듈은 텍스트 인코딩(JSON, Base64/32/58, hex, PEM), 바이너리 전송 형식(CBOR, MessagePack, DER, varint), 그리고 그 위에 계층화되는 상호운용성에 핵심적인 "정규(canonical)" / "포인터(pointer)" 하위 형식을 다룹니다.

## 하위 모듈 {#submodules}

| 하위 모듈 | 용도 | 참조 규격 |
|-----------|------|-----------|
| `encoding.json` | `JsonValue`로의 JSON 파싱 및 직렬화 | RFC 8259 |
| `encoding.jsonb` | 버전 접두사가 붙은 바이너리 JSON 엔벨로프 | `core.encoding.jsonb` |
| `encoding.value` | JSON과 공유 `Value` 타입 간의 변환 | `core.encoding.value` |
| `encoding.jcs` | JSON 정규화 스킴(서명 결정론적) | RFC 8785 |
| `encoding.json_pointer` | JSON 하위 값 조회를 위한 경로 문법 | RFC 6901 |
| `encoding.json_patch` | JSON Patch 문서 변환 | RFC 6902 |
| `encoding.bson` | 바이너리 JSON 문서 코덱 | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | MessagePack 바이너리 인코더/디코더 | spec.md |
| `encoding.base64` | Base64 (+ URL 안전 배리언트) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (대소문자 구분 없음, 후행 비트 검증) | RFC 4648 §6 |
| `encoding.base58` | 비트코인 방식 Base58 + Base58Check | Satoshi |
| `encoding.hex` | 소문자 16진수 인코더 + 디코더 | RFC 4648 §8 |
| `encoding.pem` | DER 블롭용 PEM 텍스트 엔벨로프 | RFC 7468 |
| `encoding.varint` | SQLite 1–9바이트 varint 및 QUIC 1/2/4/8바이트 varint | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128**(Protocol Buffers 방식, 리틀 엔디안)은 여기에 중복 정의하지 않고 해당 전송 형식과 함께 `core.protobuf.wire`에 위치합니다.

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

`JsonValue`는 `PartialEq`를 구현합니다. 배열은 순서대로 요소를 하나씩 비교합니다. 객체는 삽입 순서와 무관하게 키와 대응하는 값을 비교합니다. 문자열은 유니코드 내용으로 비교합니다. JSON Patch `test` 연산도 동일한 비교 방식을 사용합니다. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt`와 `JsonFloat`는 동일한 수를 나타낼 때 동등한 것으로 비교됩니다. 예를 들어 정수 `9007199254740993`은 binary64 값 `9007199254740992.0`과 다릅니다. 직접 생성한 `JsonFloat(Float.nan())`은 배열이나 객체 내부에 있는 경우를 포함해 자기 자신과도 같지 않게 비교됩니다. JSON 값을 비교하는 제네릭 코드는 `PartialEq`를 요구할 수 있습니다.

`parse`는 완전한 문서를 읽으며 후행 콘텐츠, 주석, 후행 쉼표(trailing comma) 및 작은따옴표 문자열을 거부합니다. 객체 키가 중복되면 마지막 값을 유지합니다. `decode`는 `parse`의 별칭이며, `encode`는 `stringify`의 별칭입니다.

`parse_strict`는 호출자가 지정한 바이트 제한을 추가하고, 동일한 객체 내에 `"name"`과 `"\u006eame"` 같은 표기가 함께 있는 경우를 포함하여 디코딩된 키가 중복되면 `DuplicateKey` 오류로 거부합니다. 이 규칙은 중첩 객체에도 적용되며, 서로 다른 객체에 같은 키가 있는 것은 허용됩니다. 바이트 제한은 JSON 문자열이나 컨테이너를 생성하기 전에 공백과 이스케이프를 포함한 전체 UTF-8 소스를 기준으로 계산합니다. 제한을 초과한 문서는 `DocumentTooLarge`를 반환하고, 음수 제한은 `InvalidLimit`을 반환합니다. 제한이 0이면 비어 있지 않은 어떠한 문서도 허용하지 않습니다.

두 전체 문서 파서 모두 파서의 중첩 깊이, 문자열 길이 및 컬렉션 크기 제한을 유지합니다. `parse_value`는 값 하나를 읽고 후행 콘텐츠를 허용하지만, 남은 입력이나 오프셋을 반환하지 않습니다. 이 함수는 증분 이벤트 파서(incremental event parser)가 아닙니다.

파싱은 소유된 값 트리를 생성합니다. 문자열은 `Text` 저장소를 사용하고, 배열과 객체는 `List` 및 `Map` 저장소를 사용합니다. 파서는 무할당(zero-allocation) 보장을 제공하지 않습니다. 반환 결과는 항상 `JsonValue`이며, 레코드 어노테이션이나 `@derive(Deserialize)`를 사용해도 파서의 반환 타입은 바뀌지 않습니다. 명시적 필드 검증 방법은 [JSON 쿡북](/ko/docs/cookbook/json)을 참조하십시오.

`decode_bytes`는 `parse`를 호출하기 전에 `Text.from_utf8_lossy`로 텍스트를 구성합니다. 잘못된 UTF-8을 거부해야 하는 경우에는 `parse_strict`를 호출하기 전에 `Text.from_utf8`로 바이트를 검증하고 해당 오류를 처리하십시오.

`stringify`는 `Text`에 간결한 출력을 생성하며, `stringify_pretty`는 고정된 두 칸 들여쓰기를 사용합니다. 두 함수 모두 출력 싱크(writer sink)나 포맷팅 옵션을 받지 않습니다. 객체 멤버는 정규 키 정렬 없이 맵 반복 순서를 따릅니다. 직렬화하기 전에 부동소수점 값이 유한한지 확인하십시오. 직렬화기는 검증 오류 결과 없이 `Text`를 반환합니다.

`JsonError`는 `kind`, `message`, `line`, `column`, `byte_offset`을 노출합니다. 파서의 줄 번호와 열 번호는 1부터 시작합니다. 열 번호는 해당 줄의 시작부터 센 UTF-8 바이트 수를 셉니다. 바이트 오프셋은 0부터 시작하며 전체 입력의 시작부터 셉니다. 중복 키 진단은 반복된 키의 여는 따옴표를 가리킵니다. 입력 끝에서 발생한 오류의 오프셋은 입력 길이와 같을 수 있습니다.

호출자는 이러한 진단 레코드를 생성하고 갱신할 수 있습니다. 애플리케이션 수준의 필드 검증은 자체 규칙을 위해 별도의 진단을 사용할 수 있습니다. 공개 시그니처와 파서 동작은 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)에 정의되어 있습니다.

## `value` {#value}

`from_json(&json)`은 원본 맵의 반복 순서대로 JSON 객체를 `VMap` 항목으로 변환합니다. 중첩된 객체와 배열은 내용을 그대로 유지합니다. `to_json(&value)`는 `Result`를 반환하며 바이트, UUID, decimal128 값, 타임스탬프 및 확장 값에 대해서는 변환 오류를 보고합니다.

`VMap`에 객체 이름이 중복되면 `to_json`은 `CeDuplicateMapKey(name)`을 반환합니다. JSONB의 `encode_value` 함수는 이 오류를 `JbeBadValue`에 담아 전달합니다. `to_json_lossy`는 중복된 각 이름에 대해 마지막 값을 유지합니다. `to_json_lossy(&value)`는 타임스탬프를 정수 밀리초로 표현합니다. 바이너리 데이터는 `bytes:`, `uuid:`, `decimal:` 또는 `ext(tag):` 접두사가 붙은 소문자 16진수 문자열로 기록합니다. 예를 들어 바이트 `[0_u8, 15_u8, 160_u8, 255_u8]`은 JSON 문자열 `"bytes:000fa0ff"`가 됩니다.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL-safe 알파벳
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

기본 인코더는 `=` 패딩을 출력합니다. URL 안전 배리언트는 `+/` 대신 `-_`를 사용하며 패딩을 생략합니다(웹 친화적).

### 정규성 {#canonicality}

두 디코더 모두 RFC 4648 §3.5의 후행 비트 규칙을 적용합니다. 마지막 문자의 사용되지 않는 하위 비트는 반드시 0이어야 합니다. 또한 두 디코더 모두 비정규 패딩 형태를 거부합니다. 서로 다른 여러 입력이 동일한 바이트로 디코딩되는 것은 JWT / 권한 토큰(capability-token) 동등성 검사에서 변조(malleability) 공격 표면이 되므로, 디코더는 비정규 패딩을 `Base64Error.InvalidPadding`으로 처리합니다.

| `n % 4` | 표준 `decode` | URL 안전 `decode_url` |
|---------|-------------------|------------------------|
| 0 | 허용 (완전한 블록) | 허용 |
| 1 | `InvalidLength` | `InvalidLength` (불완전한 꼬리) |
| 2 | `==` 필요 (`AABB==`); `AA` 거부 | `AA` (패딩 없음) **또는** `AA==` 허용; `AA=` (중간 형태) 거부 |
| 3 | `=` 필요 (`AAA=`); `AAA` 거부 | `AAA` (패딩 없음) **또는** `AAA=` 허용; `AAA==` 거부 |

잘못된 패딩 형태(`AA=` 또는 `AAA==` 등)를 가진 URL 안전 입력은 `InvalidPadding`으로 거부됩니다.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 소문자
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

대소문자를 구분하지 않는 디코더와 소문자 인코더(RFC 4648 §8 준수)입니다.

## `varint` — SQLite 방식 {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite 파일 형식 전반에서 사용되는 빅 엔디안 1–9바이트 형식입니다([sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)의 "Varint" 항목 참조). 바이트 1–8은 7개의 데이터 비트와 MSB의 연속 비트를 담고, 바이트 9(존재하는 경우)는 연속 비트 없이 나머지 8비트를 담습니다. 부호 있는 i64 전체 범위를 포괄하며, 먼저 지그재그(zig-zag) 인코딩을 수행하는 LEB128과 달리 음수는 최상위 비트가 항상 설정되므로 9바이트 형식을 사용합니다.

오류 (`VarintErrorKind`):

| 종류 | 발생 조건 |
|------|------|
| `Truncated` | 입력 버퍼가 varint 도중 또는 9번째 바이트 이전에 끝남 |
| `Overflow` | 향후 확장을 위해 예약됨; 어떠한 i64 입력도 이를 유발하지 않음 |

## `jcs` — JSON 정규화 스킴 (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str`는 고유한 JSON 멤버 이름을 요구합니다. 한 표기가 유니코드 이스케이프를 사용하더라도 중복된 키는 거부됩니다. 정규화된 객체는 중첩 객체를 포함해 멤버 이름을 UTF-16 코드 단위 기준으로 정렬합니다.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

서명 워크플로에서 요구하는 결정론적 JSON 직렬화로, 서명자와 검증자가 동일한 입력을 생성하도록 맵 키 삽입 순서와 무관하게 바이트 단위로 동일한 출력을 만듭니다.

| 규칙 | §   | 효과 |
| ---- | --- | ------ |
| UTF-16 코드 단위 기준 키 정렬 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 공백 없음 | 3.2.4 | 압축(compact) 형태 |
| 정수 값 부동소수점 축소 | 3.2.2.1 | `1.0` → `1` |
| 최소 문자열 이스케이프 | 3.2.1 | `"`, `\`, U+0000..U+001F만 이스케이프 |

JWS-on-JSON, W3C Verifiable Credentials, DID, Matrix 룸 이벤트, 서명된 빌드 매니페스트에서 사용됩니다.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

보조 평면(astral-plane) 문자(U+10000 이상)는 비교 전에 UTF-16 서로게이트 쌍(surrogate pair)으로 디코딩되므로, 정렬 순서가 다른 JCS 구현체에서 사용하는 `JSON.stringify(sorted)` 형식과 일치합니다. `NaN` / ±Inf 값은 JSON으로 표현할 수 없으므로 `UnsupportedValue`를 반환합니다.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

JSON 문서 내부의 특정 하위 값을 참조하기 위한 경로 문법입니다. JSON Patch(RFC 6902), OpenAPI `$ref`, JSON Schema 순회, 그리고 CRDT 연산 변환(operational transform)의 기반 구성 요소입니다.

| 토큰 | 예제 | 의미 |
| ----- | ------- | ------- |
| `""` | 루트 | 전체 문서 |
| `"/foo"` | `document["foo"]` | 이름 기반 속성 |
| `"/foo/0"` | `document["foo"][0]` | 배열 인덱스 |
| `"/a~1b"` | `document["a/b"]` | `/` 이스케이프 |
| `"/m~0n"` | `document["m~n"]` | `~` 이스케이프 |

프로그래밍 방식 구성을 위한 빌더 API:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()`는 디코딩된 값이 `Int` 범위에 들어맞을 때 두 CBOR 정수 주 타입(major type) 모두에 대해 `Maybe.Some(Int)`를 반환합니다. 다른 값 타입이나 범위를 벗어난 정수는 `Maybe.None`을 반환합니다. 페이로드가 0인 음의 정수는 −1을 나타냅니다.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

COSE(RFC 9052), CWT(RFC 8392), WebAuthn 증명(attestation), IoT / CoAP 페이로드, 그리고 Verum 자체 표준 라이브러리 디스크 캐시 헤더에서 사용되는 간결한 자기 서술적(self-describing) 바이너리 형식입니다.

지원 타입: 부호 없는/음의 정수, 바이트 문자열, 텍스트 문자열, 배열, 맵, 태그 지정 값, bool/null/undefined, 반정밀도/단정밀도/배정밀도 부동소수점. 디코더는 확정 길이(definite-length)와 비확정 길이(indefinite-length) 형식을 모두 허용하며, 인코더는 (§4.1 권고에 따라) 확정 길이 형식만 출력합니다. f16/f32 페이로드는 부동소수점 캐스트 내장 연산(intrinsic)에 의존하지 않고 비트 단위로 정확한 수동 변환을 통해 f64로 확장됩니다.

잘못된 형식의 텍스트 문자열은 `CborError.InvalidUtf8`을 반환합니다. 비확정 길이 텍스트 문자열의 모든 청크는 완전한 유니코드 스칼라를 포함해야 합니다. 하나의 스칼라 바이트를 청크 사이에 분할하는 경우에도 이 오류가 반환됩니다.

`encode_canonical`은 결정론적 서명을 위해(COSE에서 요구하는 형식) 인코딩된 바이트 사전식 순서(byte-lex order)로 맵 키를 정렬합니다.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Redis RESP3, Pinterest MySQL 어댑터, PyPy, Erlang / Ruby / Python msgpack 라이브러리에서 사용하는 JSON의 바이너리 대안입니다. 전체 타입을 지원합니다: nil / bool / int (가장 작은 컨테이너 인코딩을 사용하는 u64 / i64 범위) / float32 / float64 / str / bin / array / map / ext. 인코더는 각 값에 대해 가장 간결한 전송 형식을 자동으로 선택하며, 디코더는 모든 고정 길이 및 8/16/32 길이 배리언트를 처리합니다.

중첩 깊이는 `MAX_MSGPACK_NESTING = 128`로 제한되며, 비정상적인 입력은 스택 오버플로를 일으키는 대신 `NestingTooDeep`을 반환합니다. 완전한 값 뒤에 후행 바이트가 남아 있으면 조용히 부분 파싱하지 않고 `TrailingBytes`를 반환합니다.

잘못된 형식의 문자열 페이로드를 디코딩하면 `MsgPackError.InvalidUtf8`을 반환합니다. 바이너리 페이로드는 `0xFF`를 포함해 임의의 바이트를 그대로 보존합니다.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 표준 알파벳
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex 알파벳
};
```

표준 알파벳은 `A-Z` + `2-7`이며 디코딩 시 대소문자를 구분하지 않고 8자의 배수가 되도록 `=`로 패딩합니다. ExtendedHex 알파벳은 `0-9` + `A-V`입니다(NSEC3 해시된 소유자 이름에서 사용되며 기반 바이트와의 정렬 순서를 보존합니다).

### 정규성 {#canonicality-1}

후행 비트 검증: 마지막 5비트 그룹(quintet)의 사용되지 않는 하위 비트는 반드시 0이어야 합니다(0이 아니면 `TrailingBits`). 이에 더해 디코더는 비정규 패딩 개수를 거부합니다. RFC 4648 §6은 `pad ∈ {0, 1, 3, 4, 6}`(각각 5 / 4 / 3 / 2 / 1바이트 인코딩)으로 고정하고 있으며, 그 외의 패딩 개수는 공격자가 사용되지 않는 실제 문자를 조작해 동일한 TOTP 비밀 키 또는 onion 주소의 서로 다른 여러 인코딩을 위조할 수 있게 만듭니다. 디코더는 이러한 경우를 `Base32Error.InvalidLength(pad)`로 보고합니다.

| pad | 유효 여부 | 인코딩된 바이트 수 |
|-----|-------|---------------|
| 0 | 예 | 5 (완전한 블록) |
| 1 | 예 | 4 |
| 2 | **아니오** | 비정규 |
| 3 | 예 | 3 |
| 4 | 예 | 2 |
| 5 | **아니오** | 비정규 |
| 6 | 예 | 1 |
| 7, 8 | **아니오** | 비정규 |

`decode_no_pad` / `decode_hex_no_pad`는 TOTP 비밀 키 공유(Google Authenticator)에 사용되는 패딩 생략 QR 코드 형식의 입력을 허용합니다. 합성된 패딩은 항상 정규 집합에 속하므로 동일한 검증 게이트가 적용됩니다.

## `base58` — 비트코인 방식 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

알파벳 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`(복사-붙여넣기 시 사람의 혼동을 피하기 위해 `0`, `O`, `I`, `l`을 제외함)를 사용합니다. 앞쪽의 0바이트는 선행 `1`로 매핑됩니다(고전적인 비트코인 규칙). `encode_check` / `decode_check`는 4바이트 이중 SHA256 접미사를 추가하므로 한 글자가 뒤집혀도 통과할 확률은 2^-32입니다.

비트코인 레거시 주소(P2PKH / P2SH), Solana 공개 키, Stellar StrKey, IPFS v0 CID, Monero 서브어드레스에서 사용됩니다.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem`은 레이블이 지정된 블록을 인코딩하고 디코딩합니다. 각 `PemBlock`은 레이블과 디코딩된 바이트를 노출합니다. `encode_block`과 `encode_bundle`은 Base64를 64자 단위로 줄바꿈합니다.

`decode_all`은 번들을 검증하고 입력 순서대로 모든 블록을 반환합니다. `decode_one` 역시 번들을 검증하며 첫 번째 블록을 반환합니다. 증분 읽기를 위해서는 `PemReader.new(&text)`로 `PemReader`를 생성하십시오. `next_block()`을 호출할 때마다 블록, 입력의 끝 또는 `PemError`가 반환됩니다. 이 판독기는 서문(preamble) 텍스트를 건너뛰고 각 블록을 읽으면서 일치하는 레이블, Base64 데이터 및 크기 제한을 검사합니다.

## `der` {#der}

`DerReader.peek_tag()`는 다음 ASN.1 태그를 반환하고 커서 위치를 유지합니다. `read_tag_length()`는 태그와 페이로드 길이를 반환하고 첫 번째 페이로드 바이트로 전진합니다. `Tag` 리터럴에는 세 개의 공개 필드가 있습니다. `class_`는 `TagClass`를 담고, `constructed`는 constructed 비트이며, `number`는 디코딩된 `UInt32` 태그 번호입니다.

`DerReader.new(input)`은 입력 슬라이스를 소유된 바이트 리스트로 복사합니다. 판독기의 현재 바이트 오프셋을 확인하려면 `position()`을 사용하십시오. 다른 모듈의 파서는 `kind`, `position`, `message`로 `DerError` 레코드를 생성할 수 있으며, 디코더가 오류를 반환할 때 이 필드들을 읽을 수 있습니다.

`read_utc_time()`과 `read_generalized_time()`은 그레고리력 날짜, 시각 및 마지막 UTC 마커를 검사합니다. 파싱된 `DerTime`은 `unix_seconds()`를 노출합니다. UTCTime의 연도 50부터 99까지는 1950–1999년을 가리키고, 00부터 49까지는 2000–2049년을 가리킵니다. 1970년 이전 날짜는 음수 유닉스 타임스탬프를 생성합니다. X.509 호출자는 `CertValidity.unix_bounds()`를 사용하여 양쪽 포함 끝점(inclusive endpoint)을 읽을 수 있습니다.

`DerReader.skip_element()`는 완전한 하나의 태그, 길이 및 페이로드를 소비합니다. 잘린 요소는 `DerError`를 반환합니다. 디코딩된 `BitString`에는 바이트와 마지막 바이트의 사용되지 않은 비트 수를 반환하는 `into_parts()` 메서드가 있습니다.

## 예제 — JSON 왕복 변환 {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## 예제 — 베어러 토큰 인코딩 {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
