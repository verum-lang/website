---
sidebar_position: 36
title: "core.protobuf — Protocol Buffers 와이어 포맷 코덱"
description: "varint, ZigZag, 고정 너비 및 유계 길이 구분 프리미티브를 갖춘 저수준 Protocol Buffers 와이어 포맷 인코더 및 스트리밍 ProtobufCursor 디코더."
status: partial
status_detail: "인터프리터에서 core-tests/protobuf/wire는 stable 상태이며 core-tests/protobuf/error는 partial 커버리지를 가집니다. 전체 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/ko/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 와이어 포맷 코덱 {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf`는 **Ring 5 (domain)**에서 [Protocol Buffers 와이어 포맷](https://protobuf.dev/programming-guides/encoding/)을
위한 저수준 인코더 및 스트리밍 디코더를 제공합니다. 코드 생성을 끌어들이지 않고도
gRPC/Connect 엔벨로프를 구축하거나, 외부 protobuf 서비스와 상호 운용하거나, 커스텀
바이너리 프로토콜을 프레이밍하는 데 필요한 와이어 프리미티브를 제공합니다.

스키마 주도 `.proto` 코드 생성은 의도적으로 이 모듈 밖에 두었습니다 — `core.protobuf`를
일반 Verum 타입과 직접 조합하여 사용하십시오.

## 빠른 시작: 메시지 인코딩 및 디코딩 {#quick-start}

이 예제는 varint, ZigZag 부호 있는 정수, 문자열 및 fixed64 필드를 포함하는 메시지를
인코딩한 다음, 알 수 없는 필드를 건너뛰면서 `Cursor`(`ProtobufCursor`의 재내보내기 별칭)로
디코딩합니다:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## protobuf 와이어 프리미티브 선택하기 {#choosing-a-protobuf-primitive}

| 요구 사항 | 와이어 프리미티브 | 비고 |
| --- | --- | --- |
| 음이 아닌 정수, 불리언 및 열거형(`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | 간결한 base-128 varint(1–10바이트); 음수가 빈번한 경우에는 지양 |
| 음수 값이 흔한 부호 있는 정수(`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | ZigZag 인코딩을 적용해 `-1`, `-2` 등이 10바이트 대신 1바이트로 인코딩됨 |
| 고정 너비 32/64비트 해시, 비트셋 또는 IEEE 부동소수점 | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | 고정 4바이트 또는 8바이트 리틀 엔디언 레이아웃(`WireType.Fixed32` / `WireType.Fixed64`) |
| UTF-8 문자열, 바이트 블롭, 내장 메시지 또는 packed 반복 필드 | `write_string` / `write_bytes` (`WireType.LengthDelim`) | 길이 접두사가 붙은 페이로드이며 디코딩 시 `MAX_LENGTH_DELIM`으로 크기가 제한됨 |
| 알 수 없는 필드를 포함하는 전방 호환 디코딩 | `cursor.skip(wire_type)` | 인식되지 않은 필드 번호를 건너뛰며, 지원 중단된 proto2 그룹은 `UnsupportedGroup`으로 거부 |
| 사람이 읽을 수 있는 구성 파일 또는 JSON/Base64/16진수 페이로드 | [`core.configuration`](/ko/docs/stdlib/configuration) / [`core.encoding`](/ko/docs/stdlib/encoding) | 바이너리 와이어 간결성보다 스키마 없는 가독성이 중요할 때는 텍스트/구성 코덱을 우선 선택 |

## 모듈 구성 {#module-layout}

| 모듈 | 내보내기 항목 |
| --- | --- |
| `core.protobuf` | 루트 재내보내기: `WireType`, `Cursor` (`ProtobufCursor` 별칭), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** 및 모든 인코더/디코더 함수의 정의 모듈. |
| `core.protobuf.error` | `ProtobufError` 및 `DecodeResult<T> is Result<T, ProtobufError>`. |

## 와이어 타입 및 태그 {#wire-types-and-tags}

`WireType`은 네 가지 활성 protobuf 와이어 타입을 모델링하며 지원 중단된 proto2 그룹 태그(`3` 및 `4`)를 명시적으로 거부합니다:

| 와이어 값 | `WireType` 배리언트 | Protobuf 필드 타입 |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, 내장 메시지, packed 반복 필드 |
| `3`, `4` | *(거부됨)* | 지원 중단된 proto2 그룹 시작/끝 — `WireType.from_u8`이 `ProtobufError.UnsupportedGroup`을 반환 |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(거부됨)* | `WireType.from_u8`이 `ProtobufError.InvalidWireType(b)`를 반환 |

메서드 및 태그 헬퍼:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — `(field_number << 3) | wire_type.to_u8()` 계산
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — `tag_value`를 varint로 방출

필드 번호 `0`은 protobuf 명세에 의해 예약되어 있으며, `read_tag`는 이를 `ProtobufError.InvalidFieldNumber(0)`으로 거부합니다.

## 인코더 API {#encoder-api}

모든 인코더는 `out: &mut List<Byte>`에 리틀 엔디안 바이트를 추가합니다:

| 함수 | 시그니처 | 와이어 인코딩 |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Base-128 부호 없는 varint (1–10바이트). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32비트 ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64비트 ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4바이트 리틀 엔디안 정수. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8바이트 리틀 엔디안 정수. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | `@intrinsic("f32_to_bits", value as Float32)`를 통한 IEEE 754 `f32` 비트 패턴 + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | `@intrinsic("f64_to_bits", value)`를 통한 IEEE 754 `f64` 비트 패턴 + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` 또는 `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint 바이트 길이 + 원시 UTF-8 바이트. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint 바이트 길이 + 원시 바이트. |

순수 ZigZag 변환 헬퍼도 내보내집니다:

- `encode_zigzag_32(n: Int32) -> UInt32` 및 `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` 및 `decode_zigzag_64(n: UInt64) -> Int64`

## 무상태 디코더 함수 {#stateless-decoder-functions}

각 저수준 디코더는 `buf: &[Byte]`와 바이트 오프셋 `pos: Int`를 받아 디코딩된 값과
갱신된 커서 위치를 담은 `Result<(T, Int), ProtobufError>`를 반환합니다:

| 함수 | 시그니처 | 검증 |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 10바이트로 제한되며, 비표준 인코딩이 `UInt64` 값을 별칭화하지 못하도록 10번째 바이트의 오버플로 비트(`(b & 0x7F) > 1`)를 `ProtobufError.VarintOverflow`로 거부합니다. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32비트 ZigZag 디코딩. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64비트 ZigZag 디코딩. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4바이트 리틀 엔디안 읽기; 남은 바이트가 4바이트 미만이면 `UnexpectedEof`. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8바이트 리틀 엔디안 읽기; 남은 바이트가 8바이트 미만이면 `UnexpectedEof`. |

:::note{title="read_float32 / read_float64 헬퍼는 아직 제공되지 않음"}
`core.protobuf.wire`는 `write_float32`와 `write_float64`를 제공하지만, 이에 대응하는
`read_float32` 및 `read_float64` 리더는 현재 제공되지 않습니다. IEEE 754 float/double
필드는 `read_fixed32` 또는 `read_fixed64`(혹은 `Cursor.read_fixed32` / `Cursor.read_fixed64`)로
원시 비트 패턴을 읽은 뒤 호출자 코드에서 비트를 변환하여 디코딩하십시오.
:::

## 스트리밍 리더 — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor`(`core.protobuf`에서 `Cursor`로 재내보내기됨)는 복사된 `buf: List<Byte>`를
소유하고 `pos: Int`를 추적합니다. **`buf`와 `pos`는 모두 비공개입니다** — `position()`과
`at_end()`를 통해 커서 진행 상황을 확인하고, `read_length_delim_view()`를 통해 내장
슬라이스를 읽으십시오.

```verum
// core.protobuf.wire에 정의됨 (필드는 비공개):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | `buf`를 내부 `List<Byte>` (`List.from_slice(buf)`)로 복사하고 `pos = 0`에서 시작합니다. |
| `at_end` | `fn at_end(&self) -> Bool` | `position() >= buf.len()`일 때 `true`. |
| `position` | `fn position(&self) -> Int` | 버퍼 시작점으로부터의 현재 바이트 오프셋. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | 태그 varint 디코딩, 와이어 타입 검증, 필드 번호 `0` 거부. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | 부호 없는 64비트 varint 읽기. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | ZigZag 부호 있는 varint 읽기. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | 4바이트 또는 8바이트 리틀 엔디안 정수 읽기. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | varint 읽기(`0`은 `false`, 0이 아니면 `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | `MAX_LENGTH_DELIM` 및 버퍼 경계에 대해 길이를 검증하고 `pos`를 전진시킨 뒤 복사본을 할당하지 않고 `(start, len)` 오프셋을 반환. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | 길이 구분 슬라이스를 읽고 UTF-8을 검증(유효하지 않은 바이트 시 `InvalidUtf8`). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | 길이 구분 슬라이스를 소유된 `List<Byte>`로 읽기. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | 지정된 와이어 타입의 필드 하나만큼 건너뛰기. |

### 악의적 입력 안전 상한 (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM`은 **`32 * 1024 * 1024`** (32 MiB)이며 `core.protobuf.wire`에서
마운트해야 합니다(`core.protobuf` 루트에서는 재내보내기되지 않습니다). `read_length_delim_view`는
세 계층으로 OOM 및 정수 오버플로 공격을 방어합니다:

1. `Int.MAX`를 초과하는 와이어 길이를 거부합니다(`declared: -1`, `limit: MAX_LENGTH_DELIM`인 `LengthTooLarge` 반환).
2. 어떤 할당도 수행하기 전에 `MAX_LENGTH_DELIM`을 초과하는 와이어 길이를 거부합니다(`LengthTooLarge` 반환).
3. `pos + len`에 대해 랩어라운드와 버퍼 경계를 검사합니다(`InvalidLength` 반환).

## 내장 메시지 및 알 수 없는 필드 전달 {#embedded-messages-and-unknown-field-forwarding}

`ProtobufCursor`의 버퍼와 오프셋 필드는 비공개이므로, 중첩 메시지를 디코딩하거나
알 수 없는 필드를 바이트 단위로 보존할 때는 `cursor`와 함께 원본 `wire: &[Byte]`
슬라이스를 유지하십시오:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// 슬라이스를 먼저 복사하지 않고 중첩된 길이 구분 메시지를 디코딩합니다.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// 알 수 없는 필드를 나가는 protobuf 버퍼로 그대로 전달합니다.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## 오류 모델 {#error-model}

`ProtobufError`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현하며, `DecodeResult<T>`는 `Result<T, ProtobufError>`입니다:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| 배리언트 | 페이로드 | 반환 시점 |
| --- | --- | --- |
| `UnexpectedEof` | *(없음)* | 태그, varint 또는 고정 필드 도중에 입력이 끝났을 때. |
| `VarintOverflow` | *(없음)* | varint가 10바이트를 초과하거나 10번째 바이트에 유효하지 않은 상위 비트가 포함된 경우. |
| `InvalidWireType` | `(UInt8)` | 태그의 하위 3비트가 `{0, 1, 2, 3, 4, 5}` 범위를 벗어난 경우(구체적으로 `6` 또는 `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | 길이 구분 페이로드가 남은 버퍼 바이트를 넘어서는 경우. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | 선언된 길이가 `MAX_LENGTH_DELIM` (32 MiB) 또는 `Int.MAX`를 초과하는 경우. |
| `InvalidUtf8` | *(없음)* | `read_string`이 유효하지 않은 UTF-8 바이트를 만난 경우. |
| `InvalidFieldNumber` | `(UInt64)` | 태그가 예약된 필드 번호 `0`으로 디코딩된 경우. |
| `UnsupportedGroup` | *(없음)* | 지원 중단된 proto2 그룹 와이어 타입 `3` 또는 `4`. |

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 루트 재내보내기 전용. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError` 배리언트, 동등성 행렬, `Display` 및 `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — 인터프리터에서의 `WireType`, 표준 10바이트 varint, ZigZag, 고정 너비, `ProtobufCursor`, `MAX_LENGTH_DELIM` 및 `skip`. |

## 함께 보기 {#see-also}

- [`core.encoding`](/ko/docs/stdlib/encoding) — JSON, Base64, hex 및 독립형 varint 코덱.
- [`core.net` / HTTP/2](/ko/docs/stdlib/http2) — gRPC와 Connect 하부에서 사용되는 HTTP/2 프레이밍.
- [`core.compress`](/ko/docs/stdlib/compress) — gzip 및 Zstd 메시지 압축.
