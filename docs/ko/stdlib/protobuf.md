---
title: "core.protobuf — Protocol Buffers 와이어 포맷 코덱"
description: "표준 Protocol Buffers 와이어 포맷(Google의 google.protobuf)용 저수준 인코더/디코더. 스트리밍 Cursor 리더와 제로 카피 뷰 도우미를 갖춘 태그 / varint / 고정 길이 / 길이 구분 인코딩."
status: regression-only
locale: "ko"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/ko/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 와이어 포맷 코덱 {#core-protobuf-protocol-buffers-wire-format-codec}

표준 Protocol Buffers 와이어 포맷을 위한 저수준 인코더/디코더입니다.
gRPC 또는 Connect 클라이언트와 서버용 메시지 레이아웃을 수동으로 구성하거나,
protobuf를 사용하는 외부 서비스와 연동하거나, varint 및 길이 구분 프레이밍
어휘를 재사용하는 임시 바이너리 프로토콜을 구현하기에 충분합니다.

`.proto` 파일 기반의 스키마 주도 코드 생성은 이 모듈에서 제공하지 않습니다.
`core.protobuf`는 의도적으로 와이어 계층에만 머물러 호출자가 원하는 어떤
ADT(대수적 데이터 타입)와도 자유롭게 조합할 수 있도록 합니다.

## 명세 정합성 {#spec-alignment}

| 항목 | 근거 |
|---------|-----------|
| 와이어 포맷 | [Google Protocol Buffers 와이어 포맷 명세](https://protobuf.dev/programming-guides/encoding/) |
| Varint 인코딩 | 리틀 엔디안 base-128; MSB = 연속 비트 |
| ZigZag 부호 있는 정수 인코딩 | `(n << 1) ^ (n >> 31)` (32비트), `(n << 1) ^ (n >> 63)` (64비트) |
| Fixed32 / Fixed64 | `float` / `double`용 IEEE 754 `bitcast`; 리틀 엔디안 |
| 길이 구분(Length-delimited) | varint 길이 접두사 뒤에 `len`바이트 원시 데이터 |
| 그룹 와이어 타입 (3, 4) | 거부됨 — proto2 전용이며 명세에서 폐기됨 |

## 모듈 구성 {#module-layout}

| 하위 모듈 | 용도 |
|-----------|---------|
| `core.protobuf.wire` | `WireType`, varint / ZigZag / 고정 길이 / 길이 구분 코덱, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## 와이어 타입 {#wire-types}

| 와이어 값 | 배리언트 | 용도 |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, 내장 메시지, packed 반복 필드 |
| 3 | *(배리언트 없음 — 거부)* | proto2 그룹 시작; `WireType`은 이를 모델링하지 않으며 `WireType.from_u8`은 `ProtobufError.UnsupportedGroup`을 반환합니다 |
| 4 | *(배리언트 없음 — 거부)* | proto2 그룹 끝; 위와 동일 |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## 태그 인코딩 {#tag-encoding}

태그는 `(field_number << 3) | wire_type`와 같은 varint입니다.

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

필드 번호 `0`은 예약되어 있습니다(디코딩 시 `ProtobufError.InvalidFieldNumber(0)`으로 거부됩니다).

## 인코더 API {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

규칙:

- `write_string` / `write_bytes`는 길이 varint를 앞에 붙인 뒤 원시 바이트를
  추가합니다(`Text` 표면이 생성 시점에 UTF-8을 보장하므로 쓰기 시점에
  UTF-8을 재검증하지 않습니다).
- `write_float32` / `write_float64`는 `Text`를 거치는 왕복 변환 없이
  `to_bits` + `write_fixed32 / _64`를 통해 제로 앨리어싱으로 IEEE 754
  비트 패턴을 출력합니다.
- 전체 메시지 구성은 엄격히 태그-페이로드 순서입니다.

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag 부호 있는 varint 인코딩 {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

네 개의 순수 도우미 함수로 구현됩니다.

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64`는 `encode_zigzag_*`와 `write_varint`를
조합하고, `read_sint32` / `read_sint64`는 그 역연산을 조합합니다.

## 디코더 API(저수준) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

각 함수는 `(decoded_value, new_pos)`를 반환하므로 호출자가 별도의 위치
변수를 수동으로 관리하지 않고도 동일한 버퍼에서 읽기를 연쇄적으로 수행할 수
있습니다. `new_pos - pos`가 소비된 바이트 수입니다.

## 스트리밍 리더 — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // 알 수 없는 필드 전달
    }
}
```

Cursor 메서드 레퍼런스:

| 메서드 | 반환값 |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | 디코딩된 정수 |
| `read_fixed32` / `read_fixed64` | 리틀 엔디안으로 디코딩된 값 |
| `read_bool()` | varint로부터의 `Bool` (`0` ↔ `false`, 0이 아닌 값 ↔ `true`) |
| `read_string()` | UTF-8 검증을 거친 `Text` (잘못된 입력 시 `InvalidUtf8` 생성) |
| `read_bytes()` | 소유권을 가진 `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — `buf`에 대한 제로 카피 뷰 |
| `skip(wire_type)` | 알 수 없는 형태의 필드를 건너뜀 |
| `at_end()` | `Bool` — `pos == buf.len()`일 때 참 |

`read_length_delim_view` 형태는 제로 카피 gRPC / Connect 디코더에서
성능상 핵심적인 경로입니다. 호출자는 새 `List<Byte>`를 할당하는 대신
원본 버퍼를 직접 슬라이스할 수 있습니다.

## 오류 모델 {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| 배리언트 | 발생 시점 |
|---------|------|
| `UnexpectedEof` | 리더가 필드 중간에서 버퍼 끝에 도달함 |
| `VarintOverflow` | varint 연속 체인이 10바이트를 초과함 (명세 상한) |
| `InvalidWireType { bits }` | 하위 3비트가 `{0,1,2,3,4,5}`에 속하지 않음 |
| `InvalidLength { declared, available }` | 길이 구분 접두사가 남은 버퍼 크기보다 큼 |
| `InvalidUtf8` | `read_string`이 유니코드 스칼라 값 검증에 실패함 |
| `InvalidFieldNumber(0)` | 필드 번호 0 (명세상 예약됨) |
| `UnsupportedGroup` | 와이어 타입 3 또는 4 (폐기된 proto2 그룹) |

## 성능 참고 사항 {#performance-notes}

- varint 읽기/쓰기는 10바이트로 상한이 제한된 타이트 루프입니다(`UInt64`
  오버플로를 방지하는 명세 상한). 악의적인 입력이 10바이트를 넘어서도
  연속 비트를 설정해 두면 `VarintOverflow`가 발생합니다.
- 고정 너비 읽기/쓰기는 단일 리틀 엔디안 로드/스토어로 수행되며, x86-64에서는
  `MOV`(AOT 경로) 또는 4/8바이트 memcpy(인터프리터)로 컴파일됩니다.
- `read_length_delim_view`는 `(offset, len)` 쌍을 반환하므로 호출자가 복사
  없이 입력 버퍼를 슬라이스할 수 있으며, 이는 제로 카피 gRPC의 핫 패스입니다.
- `read_string`의 UTF-8 검증은 `core.text.text.from_utf8`과 동일한 DFA를
  사용하며, 유효한 ASCII는 빠른 경로(fast-path)로 처리됩니다.

## 알 수 없는 필드 전달 {#unknown-field-forwarding}

스키마 버전 N을 구현하는 gRPC 서버는 들어오는 요청의 알 수 없는 필드를
변경하지 않고 업스트림 서비스로 전달해야 합니다. `Cursor.skip(wire_type)`
호출은 페이로드를 검사하지 않고 임의의 필드를 건너뛰며, 실행 중인 버퍼 범위
캡처와 함께 사용하면 호출자가 응답에 원시 알 수 없는 바이트를 그대로 다시
출력할 수 있습니다.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## 함께 보기 {#see-also}

- [`stdlib/encoding`](/ko/docs/stdlib/encoding) — 와이어 포맷이 protobuf가
  아닐 때 사용하는 JSON / CBOR / MessagePack / Base64 / varint 코덱.
- [`stdlib/http2`](/ko/docs/stdlib/http2) — gRPC / Connect가 동작하는 기반
  전송 계층.
- `.proto` 스키마 규약에 대해서는 Google의
  [protobuf 언어 가이드](https://protobuf.dev/programming-guides/proto3/)를
  참고하십시오.
