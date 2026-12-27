---
title: JSON 파싱 및 검증
description: 런타임 텍스트를 JsonValue로 파싱하고, 애플리케이션 필드를 검증하며, JSON 출력을 생성합니다.
locale: "ko"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/ko/docs/cookbook/json"
---

# JSON 파싱 및 검증 {#parse-and-validate-json}

`core.encoding.json`은 런타임 텍스트를 null, 불리언, 숫자, 문자열, 배열, 객체로 이루어진 명시적 트리인 `JsonValue`로 파싱합니다. 필요한 필드를 직접 확인하여 이 트리를 애플리케이션 레코드로 디코딩하십시오.

`parse`와 `parse_strict`는 제네릭 역직렬화기(deserializer)가 아닙니다. 타입 매개변수를 받지 않으며, 타입 애노테이션만으로 레코드를 반환하지도 않습니다. `Serialize`와 `Deserialize` 프로토콜은 별도의 직렬화 인터페이스를 정의하며, 이를 파생(`derive`)하더라도 `json.parse(&text)`가 레코드 변환으로 바뀌지는 않습니다.

## 빠른 시작 {#quick-start}

바이트 크기 제한을 두고 JSON을 엄격하게 파싱한 뒤, `stringify`로 왕복 직렬화를 확인하고 중복 객체 키가 거부되는지 검증합니다:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## 문서 파싱하기 {#parse-a-document}

입력 계약상 문서 크기 제한과 중복 객체 키 거부가 필요할 때는 `parse_strict`를 사용하십시오:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

크기 제한은 공백과 이스케이프 시퀀스를 포함한 전체 UTF-8 소스의 바이트 수를 기준으로 계산합니다. 파서는 JSON 문자열과 컨테이너를 구성하기 전에 크기 초과 문서를 거부합니다. 단, 입력 계층이 `Text`를 전달하기 전에 수행하는 할당까지 제한하지는 않습니다.

중복 검사는 각 객체 내부에서 디코딩된 키를 비교합니다. 예를 들어 `{"name": 1, "\u006eame": 2}`는 거부되지만, 형제 관계에 있는 두 객체가 같은 키를 가지는 것은 허용됩니다. 중첩 객체 역시 검사됩니다. 두 전체 문서 진입점(`parse`, `parse_strict`) 모두 후행 내용, 주석, 후행 쉼표(trailing comma)를 거부합니다.

호환성 진입점인 `parse(source: &Text)`는 호출자가 지정하는 문서 바이트 상한이 없으며, 중복 키가 있으면 마지막 값을 유지합니다. `decode`도 동일한 방식으로 동작합니다. 이러한 모든 진입점은 구현체가 정한 중첩 깊이, 문자열 및 컬렉션 제한을 유지합니다.

`&[Byte]`로 들어오는 유선 입력에 크기 제한을 적용하려면 `decode_bytes_strict(bytes, max_bytes)`를 사용하십시오. 이 함수는 잘못된 UTF-8을 원래 바이트 위치에서 거부하고, `max_bytes`를 강제하며, 디코딩된 객체 키의 중복을 거부합니다. 또는 `parse_strict`를 호출하기 전에 `Text.from_utf8(bytes)`로 UTF-8을 먼저 검증할 수도 있습니다. 반면 `decode_bytes`는 손실(lossy) UTF-8 변환과 호환성 파서를 사용합니다.

## 타입이 지정된 레코드 명시적으로 디코딩하기 {#decode-a-typed-record-explicitly}

다음 디코더는 `host`가 문자열이고 `port`가 1 이상 65535 이하의 정수여야 함을 요구합니다. 문법 오류와 스키마 오류를 분리하여 다룹니다. 이 예제에서는 추가 객체 필드를 무시하므로, 입력 계약에서 이를 금지한다면 허용 키 검사를 추가하십시오.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

예를 들어 `{"host":"localhost","port":8080}`은 예상한 형태에 맞습니다. `{"host":"localhost","port":"8080"}`은 정수 검사에서 실패하며, `port`가 누락되면 다른 스키마 오류를 생성합니다. 범위 검사는 `parse_config`의 책임이며, JSON 파서는 애플리케이션의 포트 규칙을 알지 못합니다.

기본값, 키 이름 변경, 중첩 레코드, 알 수 없는 필드 처리 방식은 디코더에서 직접 결정하십시오. JSON 파싱에 성공했다고 해서 이러한 정책이 자동으로 적용되지는 않습니다.

## 동적 값 읽기 {#read-dynamic-values}

값의 형태가 런타임에 결정된다면 `JsonValue` 그대로 유지하십시오. 접근자(accessor)는 `Maybe`를 반환(그리고 `is_null()`은 `Bool` 반환)하므로 누락된 값이나 잘못된 종류의 값을 명시적으로 처리할 수 있습니다:

| 접근자 | 결과 |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; 정수 배리언트만 해당 |
| `as_float()` | `Maybe<Float>`; 정수 배리언트도 변환함 |
| `as_string()` | `Maybe<Text>`; 문자열 페이로드를 복제함 |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

가변 접근자인 `as_array_mut()`와 `as_object_mut()`, 그리고 `Map<Text, JsonValue>`의 별칭인 `JsonMap`도 함께 내보내집니다.

`core.base.data.parse_json(input: Text)`는 `Result<Data, DataError>`를 반환하는 별개의 파서입니다. `Data`와 `JsonValue`는 서로 다른 배리언트와 접근자를 가집니다. JSON 파서는 `Data.try_into<User>()` 같은 레코드 변환을 제공하지 않으므로, 위의 명시적 디코딩 방식이나 별도로 구현한 역직렬화기를 사용하십시오.

## JSON 출력 생성하기 {#build-json-output}

`JsonValue`를 구성한 뒤 `stringify`, `encode`(`stringify`의 별칭), 또는 `stringify_pretty`에 전달하십시오. 위의 `ServerConfig` 예제를 이어서 보면 다음과 같습니다:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

빌더 함수 `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`, `json_array`, `json_object`는 각각 대응하는 값 배리언트를 감쌉니다. `json_number`는 부동소수점 빌더의 또 다른 이름입니다.

두 직렬화기 모두 완성된 `Text`를 반환합니다. 보기 좋은 출력(pretty printing)은 고정된 2칸 들여쓰기를 사용하며, writer sink나 서식 옵션 매개변수는 없습니다. 반환된 텍스트는 선택한 I/O API를 통해 출력하십시오.

## 파서 오류 처리하기 {#handle-parser-errors}

`JsonError`는 레코드입니다. 진단을 위해 `line`, `column`, `byte_offset`, `message` 필드를 읽거나, 특정 정책에 따라 `kind`를 매칭하십시오. 줄과 열 위치는 1부터 시작하며(열은 소스 바이트 수를 셈), `byte_offset`은 입력의 시작부터 0부터 계산됩니다.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

엄격 파서는 공통 문법 및 제한 오류에 다음 오류 종류를 추가합니다:

| 종류 | 의미 |
|---|---|
| `DuplicateKey` | 동일한 객체 내에서 디코딩된 객체 키가 반복됨 |
| `DocumentTooLarge` | 소스 바이트 길이가 `max_bytes`를 초과함 |
| `InvalidLimit` | `max_bytes`가 음수임 |

빈 문서는 여전히 파싱에 실패합니다. 0 바이트 제한에서는 비어 있지 않은 어떤 JSON 문서도 허용되지 않습니다. 위의 `ConfigError.Schema`처럼 누락된 애플리케이션 필드 같은 스키마 오류는 디코더가 처리하며, `JsonErrorKind` 배리언트가 아닙니다.

## JSON Lines 처리하기 {#process-json-lines}

파싱은 전체 값 트리를 한 번에 구성합니다. 이 모듈에는 JSON 이벤트 파서나 스트리밍 직렬화기가 없습니다. JSON Lines의 경우 입력 계층에서 각 완성된 줄을 프레이밍하고 길이를 제한한 뒤, 한 번에 한 줄씩 파싱하십시오:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

빈 줄은 파일 형식에 맞게 처리하십시오. 수락된 각 줄은 `JsonValue`를 생성하며, 이후 레코드 디코더를 적용합니다. 한 줄씩 파싱하면 파서에 전달되는 문서 크기를 제한할 수 있지만, 입력 리더 역시 자체적인 줄 길이 제한을 두어야 합니다.

`parse_value`는 앞부분의 값 뒤에 추가 입력이 이어지는 형태를 허용합니다. 하지만 결과에 소비된 바이트 수나 커서가 포함되지 않으므로, 증분 스트림 프레이밍을 제공하지는 않습니다.

## 표현 세부 사항 {#representation-details}

- **메모리:** 파싱된 문자열은 `Text` 저장소를 소유하며, 배열과 객체는 `List`와 `Map` 저장소를 소유합니다. 무할당(zero-allocation) 파싱이라고 가정하지 마십시오.
- **숫자:** `JsonInt`는 `Int`를 저장하며, 소수점/지수 표기 형식은 `JsonFloat`를 사용합니다. `Int` 범위를 벗어나는 정수 토큰은 부동소수점으로 폴백되며 정밀도를 잃을 수 있습니다. 정확한 수치 요구사항은 명시적으로 검증하십시오.
- **부동소수점 출력:** JSON에는 `NaN`이나 무한대 값이 없습니다. 직렬화 전에 유한성(finiteness)을 검증하십시오. `stringify`는 이러한 값에 대해서도 오류 결과 없이 `Text`를 반환합니다.
- **객체 순서:** 직렬화는 맵 순회 순서를 따르며 키를 정렬하지 않습니다. 서명 등을 위한 정규(canonical) JSON으로 일반 `stringify` 출력을 사용하지 마십시오.

이러한 런타임 API는
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)에 정의되어 있습니다.
[태그 리터럴](/ko/docs/language/tagged-literals)은 별도의 컴파일러 경로를 사용하므로, 런타임 `Text`를 파싱할 때는 그 검증이 실행되지 않습니다.

## 관련 문서 {#see-also}

- [인코딩 레퍼런스](/ko/docs/stdlib/encoding) — JSON 값, 진입점 및 기타 데이터 형식.
- [Base 라이브러리](/ko/docs/stdlib/base) — 별도의 `Data`, `Serialize`, `Deserialize` 인터페이스.
- [텍스트 헬퍼](/ko/docs/stdlib/text) — 텍스트 및 UTF-8 변환.
