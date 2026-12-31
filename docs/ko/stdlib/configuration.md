---
sidebar_position: 11
title: "구성 (configuration)"
description: "형식 비의존적 구성 하위 시스템 — ConfigValue 허브, FormatRegistry, TOML 1.0 및 JSON 어댑터, 기능 검사 기반 형식 간 변환, ConfigError 분류 체계를 다룹니다."
status: partial
status_detail: "인터프리터 적합성 테스트가 core-tests/configuration/{error,format,value,merge,convert,toml,json} 전반에서 통과하며, 형식 ID, ConfigError 라우팅, ConfigValue Clone/Debug/Eq, 오버레이 병합, 기능 검사 기반 변환 및 TOML 1.0 / JSON 왕복을 다룹니다. 인터프리터 하에서의 FormatRegistry shared-dyn 정리 및 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/ko/docs/stdlib/configuration"
---

# `core.configuration` — 범용 구성 하위 시스템 {#core-configuration-universal-configuration-subsystem}

`core.configuration`은 공유 `ConfigValue` 표현을 통해 여러 형식에 걸쳐 구성
문서를 파싱, 직렬화 및 변환하기 위한 통합 표면을 **Ring 2(data)** 수준에서
제공합니다. 내장 어댑터는 **TOML 1.0**(`core.configuration.toml`)과
**JSON**(`core.configuration.json`)을 다루며, 사용자 지정 형식은 `ConfigFormat`
프로토콜을 통해 동일한 `FormatRegistry`에 플러그인 형태로 연결할 수 있습니다.

**`core.configuration` 대 `core.encoding` 선택 기준:**

- 사람이 작성하는 구성 파일(매니페스트, 서비스 설정, TOML 문서), 경로/확장자/MIME 기반 형식 자동 감지, 그리고 명시적 손실 정책을 갖춘 기능 검사 기반 형식 간 변환에는 `core.configuration`을 사용하십시오.
- 구성 허브 추상화 없이 와이어 형식의 기계 간 데이터 교환(JSON, Base64, 16진수, varint, JSON Pointer)을 직접 다루려면 [`core.encoding`](/ko/docs/stdlib/encoding)을 직접 사용하십시오.

## 빠른 시작 {#quick-start}

### 순수 TOML 파싱 및 형식 식별자 헬퍼 (디스크 I/O 없이 실행 가능) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### 파일 경로로부터 형식 자동 감지 {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // builtin_registry()를 통해 파일 이름 확장자로부터 형식을 자동 감지합니다.
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // builtin_registry()를 통해 파싱된 ConfigValue를 JSON으로 직렬화합니다.
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## 구성 API 선택하기 {#choosing-a-configuration-api}

| 요구 사항 | API | 비고 |
| --- | --- | --- |
| TOML 1.0을 직접 파싱하거나 포매팅 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | 레지스트리 조회 오버헤드 없이 직접 `TomlValue` / `TomlError` 표면을 제공 |
| 파일 이름으로부터 구성 형식 자동 감지 | `load_text_for_path(text, &filename)` | `builtin_registry()`를 통해 `.toml`과 `.json`을 `ConfigValue`로 라우팅 |
| 명시적 형식 식별자로 파싱 또는 덤프 | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | 파일 확장자에 의존하지 않는 결정론적 형식 선택 |
| 충실도 검사와 함께 형식 간 문서 변환 | `convert(text, &src_id, &dst_id, policy)` | `LossPolicy`를 적용하며 대상 형식에 원본 타입이 없을 경우 `ConversionWarning`을 보고 |
| 기본값 위에 환경별 재정의 계층화 | `merge_values` / `merge_tables` (`core.configuration.value`) | `ConfigValue` 테이블에 대한 재귀적 심층 오버레이 병합 |
| 와이어 형식의 기계 간 데이터 교환(JSON, Base64, 16진수, varint) | [`core.encoding`](/ko/docs/stdlib/encoding) | 구성 허브나 오버레이 추상화가 없는 저수준 코덱 |

## 모듈 구조 {#module-layout}

| 파일 | 내용 |
| --- | --- |
| `mod.vr` | 루트 재내보내기, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | `ConfigValue` 14-배리언트 ADT, 술어(`is_*`), 접근자(`as_*`), `type_name`, 생성자 및 재귀 오버레이 병합(`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, 조회 및 감지 헬퍼. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` 및 정규 `format_id_*` 헬퍼. |
| `toml.vr` | TOML 1.0 파서(`parse`, `parse_table`), 직렬화기(`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | `json_to_config_value`, `json_from_config_value`, `from_json_error` 및 `register_json_format`을 갖춘 `core.encoding.json` 기반 JSON 어댑터(`JsonFormat`, `json_format`). |

## 최상위 진입점 (`core.configuration`) {#top-level-entry-points-core-configuration}

모듈 루트는 첫 접근 시 TOML 및 JSON 어댑터를 등록하여 공개하는 지연 초기화
싱글톤 레지스트리(`builtin_registry()`)를 유지합니다.

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | TOML과 JSON이 미리 채워진 공유 레지스트리를 반환합니다. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | `format_id`에 등록된 어댑터를 사용해 `text`를 파싱합니다. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | `filename`의 확장자로부터 형식을 자동 감지하여 `text`를 파싱합니다. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | `format_id`에 등록된 어댑터를 사용해 `value`를 직렬화합니다. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `src_id`로 파싱하고 `policy`에 따라 기능 검사를 적용한 뒤 `dst_id`로 직렬화합니다. |

## `ConfigValue` — 범용 값 허브 {#configvalue-universal-value-hub}

`ConfigValue`는 `Clone`(재귀 깊은 복사), `Debug`, 구조적 `PartialEq` 및 `Eq`를 구현합니다.
모든 형식 어댑터는 텍스트를 `ConfigValue`로 파싱하고 지원되는 배리언트를 다시
텍스트로 직렬화합니다.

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

### 술어, 접근자 및 생성자 {#predicates-accessors-and-constructors}

아래의 모든 함수는 `core.configuration.value`에 정의되어 있으며 `core.configuration`에서 재내보내기됩니다:

| 그룹 | 함수 | 비고 |
| --- | --- | --- |
| 술어 (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number`는 `ConfigInt` 또는 `ConfigFloat`와 일치하고, `is_datetime`은 네 가지 시간 배리언트 모두와 일치합니다. |
| 값 접근자 | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float`는 `ConfigInt`를 `Float`로 확장 변환(widen)하기도 합니다. |
| 차용 접근자 | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | 복제 없이 페이로드를 차용합니다. |
| 진단 | `type_name(&ConfigValue) -> Text` | `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` 또는 `"tagged:<tag>"`를 반환합니다. |
| 생성자 | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | 프로그래밍 방식 구성을 위한 간결한 값 빌더입니다. |
| 오버레이 병합 | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | 불변 재귀 병합: 중첩된 `ConfigTable` 항목은 키별로 병합하고, `overlay`의 스칼라와 배열은 `base`를 대체합니다. |

## `ConfigFormat`, `FormatCapabilities` 및 `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat` 프로토콜 및 `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat`은 `FormatRegistry` 내부에서 어댑터를 스레드 간에 안전하게
공유할 수 있도록 `Send + Sync`를 확장합니다:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions`는 공개 필드 `payload: ConfigValue`를 가집니다.
`empty_options()`는 빈 테이블을 생성하며, 구성 가능한 옵션이 없는 어댑터는
`options.require_empty(format_id)`를 호출하여 비어 있지 않은 페이로드에 대해
`ConfigErrorKind.UnsupportedFeature`를 반환합니다.

### `FormatCapabilities` {#formatcapabilities}

`FormatCapabilities`의 모든 필드는 공개 `Bool`입니다. `default_capabilities()`는
`has_null`, `has_heterogeneous_arrays` 및 `single_root`를 활성화하고 나머지 모든
필드를 `false`로 설정합니다:

| 필드 | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry`는 `RwLock` 아래에 `Shared<dyn ConfigFormat>` 항목들을 저장합니다.
조회는 `Shared` 핸들을 복제하고 어댑터 코드를 실행하기 전에 읽기 락을 해제합니다.
확장자, 경로 및 MIME 조회는 ASCII 대소문자를 구분하지 않습니다.

| 함수 | 시그니처 | 설명 |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | 비어 있는 비공개 레지스트리를 생성합니다. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | 어댑터를 등록합니다. 중복된 `format_id`는 거부합니다. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | 정확한 `FormatId`로 조회합니다. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 선행 점(`.`) 없이 확장자를 대소문자 구분 없이 일치시킵니다. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 마지막 경로 세그먼트의 확장자를 추출하여 일치시킵니다. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | 등록된 MIME 타입을 대소문자 구분 없이 일치시킵니다. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | 등록된 모든 `FormatId` 값의 스냅샷을 반환합니다. |

:::note{title="인터프리터 소멸자 주의 사항"}
인터프리터 환경에서는 성공적인 레지스트리 조회 및 어댑터 호출 이후 마지막
`Shared<dyn ConfigFormat>` 소유자를 소멸할 때 현재 정리 오류가 보고됩니다.
:::

## 형식 간 변환 및 `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert`는 파싱, 기능 검사, 강제 변환 및 직렬화를 합성합니다:

| 항목 | 시그니처 / 필드 | 설명 |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | 대상 형식에서 지원되지 않는 기능을 실패 처리(`ConfigErrorKind.LossyConversion`)할지, 조용히 강제 변환할지, 아니면 구조화된 경고와 함께 강제 변환할지 선택합니다. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | 강제 변환된 값 하나와 점/인덱스 경로(루트는 `""`)를 설명합니다. |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | 대상 텍스트와 수집된 경고 목록입니다(`Reject` 및 `Accept`에서는 비어 있음). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | 손실될 모든 값에 대해 `"<path>: <feature>"` 항목(루트에서는 `"<root>: <feature>"`, `ConfigLocalDate`/`ConfigLocalTime`에 대해서는 `"local-date-or-time"`, `ConfigTagged` 페이로드 내부로는 재귀하지 않음)을 반환하는 모의 순회(dry-run) 함수입니다. 빈 리스트는 무손실을 의미합니다. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `policy`에 따라 `value`를 `dst.capabilities()`로 강제 변환하고 문자열화합니다. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | `src`로 `source`를 파싱한 뒤 `dst`로 `convert_value_to_text`를 실행합니다. |

`policy`가 `Accept` 또는 `AcceptWithWarnings`일 때, 대상의 `FormatCapabilities`에
없는 기능은 다음과 같이 강제 변환됩니다:

| 원본 배리언트 | 검사되는 대상 기능 | 강제 변환된 표현 |
| --- | --- | --- |
| `ConfigNull` | `has_null` | 빈 문자열 `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | 표준 패딩 Base64 문자열 (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 문자열 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 문자열 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | 간결한 기간 텍스트 (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, 음수 기간의 경우 선행 `"-"` 포함; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(항상 손실 발생)* | 태그를 제거하고 `payload`를 재귀적으로 강제 변환 (`coerced_to: "untagged-payload"`). |
| 이종 타입 `ConfigArray` | `has_heterogeneous_arrays` | 문자열화된 원소 값들의 배열(null은 `""`, 불리언은 `"true"`/`"false"`, 정수/부동소수는 십진 텍스트, 문자열은 원시 텍스트, 바이트는 Base64, 시간 값은 RFC 3339, 기간은 간결한 텍스트, 태그 값은 태그 없는 페이로드, 중첩 배열은 `[a, b]`, 중첩 테이블은 `{k=v}`; `coerced_to: "string-array"`). |

## 내장 형식 어댑터 {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml`은 내장 리소스 상한(깊이 128, 문자열 32 MiB, 배열
1,000,000개 원소, 테이블 1,000,000개 키)을 갖춘 엄격한
[TOML 1.0.0](https://toml.io/en/v1.0.0) 파서 및 직렬화기를 구현합니다.

- **`TomlValue` (10개 배리언트):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` 및 `TomlErrorKind`:** `TomlError`는 `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)`(1부터 시작하는 줄 및 UTF-8 바이트 열), 그리고 `message(&self) -> &Text`를 노출하며 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다. `TomlErrorKind`는 16개 배리언트를 가집니다(`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| 함수 | 시그니처 | 설명 |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | TOML 문서를 `TomlValue.TomlTable`로 파싱합니다. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | 루트 테이블 맵으로 직접 파싱합니다. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | 간결한 인라인 표현을 생성합니다. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | 테이블 배열의 원소 순서를 보존하면서 정렬된 키/하위 테이블을 갖춘 여러 줄 테이블 레이아웃을 생성합니다. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | `ConfigValue`로 무손실 임베딩합니다. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | 부분 역변환입니다. `ConfigNull`, `ConfigBytes`, `ConfigDuration` 및 `ConfigTagged`를 `UnsupportedFeature`로 거부합니다. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` 어댑터입니다(`format_id = "toml"`, 확장자 `"toml"`, MIME `"application/toml"` 및 `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | `reg`에 `TomlFormat`을 등록합니다. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json`은 `core.encoding.json`을 `ConfigFormat`
어댑터(`format_id = "json"`, 확장자 `"json"`, MIME `"application/json"`)로
감쌉니다. `core.configuration.toml`과 달리 변환 헬퍼에 `json_` 접두사가 붙습니다:

| 함수 | 시그니처 | 설명 |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | JSON `ConfigFormat` 어댑터를 생성합니다. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | `JsonInt`, `JsonFloat`, `JsonNull`, 배열 및 객체를 보존하는 무손실 임베딩입니다. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | 비유한 부동소수점(`InvalidNumber`)과 바이트, 날짜/시간, 기간, 태그 값 등 비-JSON 배리언트(`UnsupportedFeature`)를 거부합니다. |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | 줄, 열, 바이트 오프셋 및 메시지를 보존하면서 `JsonError`를 변환합니다. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | `registry`에 `JsonFormat`을 등록합니다. |

## 오류 분류 체계 {#error-taxonomy}

`ConfigError`는 발생한 `format_id`, 구조화된 `kind`, 소스 좌표(`line`과 `column`은
UTF-8 바이트 열 기준 1부터 시작, `byte_offset`은 0부터 시작), 사람이 읽을 수 있는
`message`, 그리고 선택적 문서 `path`를 포함합니다:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError`는 `path`를 `Maybe.None`으로 설정합니다.
- `with_path(err: ConfigError, path: Text) -> ConfigError`는 다른 모든 필드를 보존하면서 `Maybe.Some(path)`를 첨부합니다.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory`는 모든 종류를 5단계 `ConfigErrorCategory`(`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`)에 매핑합니다. `ConfigError`, `ConfigErrorKind` 및 `ConfigErrorCategory`는 모두 `Display`, `Debug`, `PartialEq`, `Eq` 및 `Clone`을 구현합니다.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text`는 정규 배리언트 이름을 반환합니다. `config_error_kind_name`은 **`core.configuration.error`**에 위치하며 `core.configuration` 루트에서는 재내보내기되지 **않는다**는 점에 유의하십시오.

### `FormatId` 및 정규 헬퍼 {#formatid-and-canonical-helpers}

`FormatId`는 1–32개의 ASCII 바이트를 허용하는 정제된 `Text`입니다. 첫 번째 바이트는
소문자 `a`–`z`여야 하며, 나머지 바이트는 `a`–`z`, `0`–`9`, `_` 또는 `-`일 수 있습니다.
기반 `Text` 캐리어 위에서 `PartialEq`, `Eq`, `Clone`, `Hash` 및 `Debug`를 직접
구현합니다.

`core.configuration.error`(루트에서 재내보내기됨)는 13개의 정규 `FormatId`
팩토리를 정의합니다: `format_id_toml`, `format_id_json`, `format_id_yaml`,
`format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`,
`format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`,
`format_id_cue`, `format_id_dhall`. 내장 어댑터는 TOML과 JSON만 제공되며, 나머지
식별자는 `FormatRegistry`에 등록되는 사용자 지정 어댑터용으로 예약되어 있습니다.

### `ConfigErrorKind` 배리언트 {#configerrorkind-variants}

| 그룹 | `ConfigErrorCategory` | 배리언트 |
| --- | --- | --- |
| 구문(Syntactic) | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| 구조(Structural) | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| 의미 / 스키마 | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| 리소스 제한 | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| 변환 | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## TOML ↔ JSON 활용 예제 {#worked-toml-json-examples}

### 직접 어댑터 조합 (무손실 부분집합) {#direct-adapter-composition-lossless-subset}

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

### 경고를 포함한 기능 검사 기반 변환 {#capability-checked-conversion-with-warnings}

TOML 문서에(JSON에는 없는) 네이티브 날짜/시간이 포함되어 있을 때,
`LossPolicy.AcceptWithWarnings`는 이를 RFC 3339 문자열로 강제 변환하고 정확한
문서 경로를 보고합니다:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### 구성 및 환경 변수 중첩 적용 {#layering-configuration-and-environment-variables}

입력을 변경하지 않고 기본값, 파일 설정 및 환경 변수 재정의를 중첩 적용하려면 `merge_values` / `merge_tables`를 사용하십시오(`core.configuration`에는 내장 타입 지정 스키마 바인더나 템플릿 보간기가 포함되어 있지 않습니다):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` 및 `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) 및 [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` 술어, 접근자, 재귀적 `Clone`/`Debug`/`Eq` 및 `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) 및 [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — 프로토콜 옵션 및 기능이 인터프리터에서 커버됨; `Shared<dyn ConfigFormat>` 정리는 별도로 추적됨. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` 검증, 강제 변환 및 중첩 경로 진단. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 파서, 서식 라이터, 테이블 경로 및 매니페스트 픽스처. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON 어댑터 왕복 및 오류 변환. |

## 참고 항목 {#see-also}

- [`core.encoding`](/ko/docs/stdlib/encoding) — 기반 JSON 및 Base64 코덱.
- [`core.time`](/ko/docs/stdlib/time) — `ConfigValue`에 임베딩되는 `Rfc3339Time` 및 `Duration` 캐리어.
- [`core.cog`](/ko/docs/stdlib/cog) — `core.configuration.toml`로 파싱되는 패키지 매니페스트.
- [`core.base`](/ko/docs/stdlib/base) — 프로세스 환경 오버레이를 위한 `core.base.env.vars()`.
