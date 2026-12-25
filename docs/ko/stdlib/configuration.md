---
sidebar_position: 11
title: "구성 (configuration)"
description: "형식 비의존적 구성 하위 시스템 — ConfigValue 모델, FormatRegistry, TOML 및 JSON 어댑터, 기능 검사 기반 형식 간 변환, ConfigError 분류 체계를 다룹니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/ko/docs/stdlib/configuration"
---

# `core.configuration` — 범용 구성 하위 시스템 {#core-configuration-universal-configuration-subsystem}

공유 `ConfigValue` 표현을 통해 등록된 형식 전반에 걸쳐 구성 문서를 파싱, 직렬화 및 변환하기 위한 통합 표면입니다.

## 아키텍처 요약 {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — 진입점: load_text, dump_text, convert, registry          │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — 형식 프로토콜 + 레지스트리, 변환, 오류 분류 체계         │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — 내장 형식 어댑터 (TOML 및 JSON)                         │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — 값 (ConfigValue ADT — 범용 허브)                        │
└───────────────────────────────────────────────────────────────────┘
```

모든 구성 형식은 `ConfigFormat`을 구현하여 텍스트를 `ConfigValue`로 파싱하고 `ConfigValue`를 다시 텍스트로 직렬화합니다. 임의의 두 형식 간 변환은 `ConfigValue`를 거쳐 합성되며 대상 형식이 선언한 `FormatCapabilities`에 대해 검증됩니다.

## 구성 {#layout}

| 파일 | 내용 |
|---|---|
| `mod.vr` | 재내보내기, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | `ConfigValue` ADT, 술어(`is_*`), 접근자(`as_*`), `type_name`, 생성자 헬퍼 |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | TOML 1.0 파서(`parse`, `parse_table`), 라이터(`stringify`, `stringify_pretty`) 및 `TomlFormat` 어댑터 |
| `json.vr` | `core.encoding.json` 기반 JSON 어댑터(`JsonFormat`) (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — 범주적 허브 {#configvalue-the-categorical-hub}

```verum
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

`core.configuration.value`는 타입 술어(`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), `Maybe`를 반환하는 접근자(`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` 및 단축 생성자(`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`)도 제공합니다.

`FormatRegistry`는 등록된 각 어댑터를 `Shared<dyn ConfigFormat>` 뒤에 보관합니다. `get_format`은 등록된 식별자를 조회하여 동일한 어댑터에 대한 핸들을 반환합니다. 경로, 확장자 및 MIME 탐지(`detect_by_path`, `detect_by_extension`, `detect_by_mime`)는 대소문자를 구분하지 않고 비교하며 레지스트리 읽기 잠금을 해제한 후 어댑터를 호출합니다. 누락된 식별자, 확장자 또는 MIME 타입은 `Maybe.None`을 반환합니다. 동일한 식별자를 두 번 등록하면 `Result.Err`를 반환합니다.

현재 인터프리터에서는 조회와 어댑터 호출이 성공한 뒤 등록된 `dyn ConfigFormat`의 마지막 공유 소유자가 소멸될 때 오류가 보고됩니다.

어댑터는 소스 텍스트를 `ConfigValue`로 파싱하고 지원되는 값을 다시 텍스트로 직렬화합니다. 호출자는 한 어댑터가 생성한 값을 다른 어댑터로 전달할 수 있습니다.

## 형식 프로토콜과 옵션 {#format-protocol-and-options}

`ConfigFormat`은 `Send + Sync`를 확장하며 `format_id()`, `display_name()`, `extensions()` 및 `mime_types()`를 통해 어댑터를 식별합니다. `parse` 및 `stringify` 메서드는 텍스트와 `ConfigValue` 사이를 변환합니다. 이에 대응하는 `parse_with_options` 및 `stringify_with_options` 메서드는 `&ConfigFormatOptions` 인수를 받습니다.

`ConfigFormatOptions.payload`는 공개 `ConfigValue`입니다. `empty_options()`는 빈 테이블을 생성합니다. 이 기본값만 허용하는 어댑터는 `options.require_empty(format_id)`를 호출합니다. 비어 있지 않은 테이블이나 다른 모든 값은 해당 형식 식별자, 0으로 설정된 소스 좌표 및 `Maybe.None` 경로와 함께 `ConfigErrorKind.UnsupportedFeature`를 반환합니다.

`capabilities()`는 호출자가 변환 전에 검사할 수 있는 공개 필드를 가진 `FormatCapabilities`를 반환합니다. `default_capabilities()`는 `has_null`, `has_heterogeneous_arrays` 및 `single_root`를 `true`로 설정합니다. 주석 보존, 바이트, 오프셋 및 로컬 날짜/시간, 기간(durations), 참조 및 키 순서 보존은 기본적으로 `false`입니다. 각 어댑터는 자신의 코덱이 지원하는 기능을 제공합니다.

TOML 어댑터(`toml_format()`)는 `has_heterogeneous_arrays`를 `true`로 보고합니다. 예를 들어 `parse_table`은 `items = [1, true, "two"]`를 순서대로 정수, 불리언, 문자열로 읽습니다. TOML 테이블은 `Map`을 사용하므로 `preserves_key_order`는 `false`입니다. TOML 라이터는 테이블 이름과 키를 정렬된 순서로 출력하며 테이블 배열을 포함한 배열 엔트리의 순서를 보존합니다.

JSON 어댑터(`json_format()`)는 정수, 부동소수점 값, 문자열, 불리언, null, 배열 및 객체를 보존합니다. 라이터는 유한하지 않은 부동소수점에 대해 `ConfigErrorKind.InvalidNumber`를 반환하고, 바이트, 날짜 및 기간 같은 값에 대해서는 `ConfigErrorKind.UnsupportedFeature`를 반환합니다. 형식이 잘못된 문서는 JSON 파서의 줄, 열 및 바이트 오프셋 정보를 포함합니다.

형식 간 변환을 위해 `convert_value_to_text` 및 `convert_text`는 대상 형식이 선언한 기능을 적용합니다(`validate_conversion(value, dst_caps)`는 출력을 작성하지 않고 손실될 기능을 보고합니다). `LossPolicy.AcceptWithWarnings`를 사용하면 JSON으로 변환되는 바이트 값이 표준 패딩 Base64 알파벳 문자열이 됩니다. 반환된 `ConvertedDocument`는 `text`와 `warnings`를 노출합니다. 각 `ConversionWarning`은 원래 `feature`, 변환된 `coerced_to` 표현 및 소스 문서의 `path`를 식별합니다. 대상이 값을 직접 표현할 수 없을 때 `ConfigErrorKind.LossyConversion` 오류를 반환하려면 `LossPolicy.Reject`를 사용하고, 경고 없이 강제 변환하려면 `LossPolicy.Accept`를 사용하시기 바랍니다.

## 최상위 진입점 {#top-level-entry-points}

`core.configuration`은 TOML 및 JSON 어댑터로 미리 채워진 지연 초기화 내장 레지스트리(`builtin_registry()`)와 함께 네 가지 편의 함수를 내보냅니다.

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

`ConfigFormat`을 구현하는 사용자 지정 어댑터는 `registry_new()`로 생성한 비공개 레지스트리에 추가하거나 `register_format`을 통해 `builtin_registry()`에 추가할 수 있습니다.

## 오류 분류 체계 {#error-taxonomy}

`ConfigError`는 오류를 보고한 형식, 구조화된 종류 및 메시지를 전달합니다. 호출자는 각 필드를 직접 읽을 수 있습니다. 소스에 위치가 있는 오류의 경우 `line`과 `column`은 1부터 시작합니다. 열은 줄 시작 부분부터 UTF-8 바이트 수를 셉니다. `byte_offset`은 문서 시작 부분부터 0을 기준으로 바이트 수를 셉니다.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err`는 `path`가 `Maybe.None`으로 설정된 오류를 생성합니다. `with_path(error, path)`는 해당 문서 경로가 설정된 오류를 반환하며 형식, 종류, 소스 위치 및 메시지를 보존합니다. `config_error_kind_name(&kind)`는 정규 배리언트 이름을 반환하며, `category(&kind)`는 각 `ConfigErrorKind`를 5단계 `ConfigErrorCategory`(`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`)로 매핑합니다.

`core.configuration.error`는 정규 `FormatId` 헬퍼(`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`)를 제공합니다. TOML과 JSON만 내장 어댑터가 제공되며, 나머지 식별자는 사용자 지정 어댑터나 외부 어댑터에서 사용할 수 있습니다. `core.configuration.json.from_json_error`는 보고된 좌표와 메시지를 보존하면서 `JsonError`를 `ConfigError`로 변환합니다.

`FormatId`는 1–32개의 ASCII 바이트를 허용합니다. 첫 바이트는 소문자 `a`–`z`여야 하며, 나머지는 소문자, 숫자, `_` 또는 `-`일 수 있습니다. 이는 명시적 `PartialEq`, `Eq`, `Clone`, `Hash` 및 `Debug` 구현을 갖춘 정제된 `Text`입니다. 비교와 해싱은 읽기 전용 대여를 통해 기본 텍스트를 참조하므로, 동일한 식별자는 텍스트 전달자와 동일한 해시를 가집니다. 허용된 ASCII 알파벳에 이스케이프가 필요한 문자가 없기 때문에 Debug 포맷팅은 검증된 식별자를 큰따옴표로 직접 감쌉니다.

`kind`는 구체적인 실패 원인을 식별합니다.

| 그룹 | 종류 |
|---|---|
| 구문(Syntactic) | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 구조(Structural) | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| 리소스 제한(Resource limits) | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 의미 / 스키마(Semantic / schema) | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| 변환(Conversion) | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## 조합 예제 {#composition-example}

이 함수는 JSON과 호환되는 값을 포함하는 TOML 문서를 변환합니다. 예를 들어 `answer = 42`는 `{"answer":42}`를 생성합니다. 두 연산 중 하나가 실패하면 호출자는 파싱 또는 직렬화 오류를 받습니다.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

프로세스 환경의 스냅샷을 읽으려면 `core.base.env.vars()`를 사용합니다. 각 반복은 이름과 값을 포함하는 `(Text, Text)` 쌍을 산출합니다.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // 병합 전략에 따라 자체 오버레이에 반영합니다
}
```

`core.configuration`에는 내장된 타입 지정 스키마 로더, 재귀적 오버레이 병합기 또는 환경 변수 보간기가 없습니다. 애플리케이션 코드는 `ConfigValue`, `ConfigFormat` 및 `core.base.env.vars()`를 사용하여 기본값, 파싱된 문서 및 환경 오버레이를 직접 조립합니다.
