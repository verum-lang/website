---
sidebar_position: 3
title: "QPACK 헤더 압축 (RFC 9204)"
description: "정적 및 동적 테이블, 접두사 정수 인코딩, 허프만 코덱, 인코더/디코더 스트림 명령 및 필드 섹션."
locale: "ko"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/ko/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK은 HTTP/3의 비순차(out-of-order) 스트림 전달에 맞게 조정된 HPACK 변형입니다.
스트림 내부에서 동적 테이블을 갱신하는 HPACK과 달리, QPACK은 테이블 변경 작업을
별도의 *인코더(encoder)* 스트림과 *디코더(decoder)* 스트림으로 분리하여,
요청 스트림의 필드 섹션이 HOL(head-of-line) 블로킹을 유발하지 않고 테이블을 참조할 수 있게 합니다.

`core.net.h3.qpack` 모듈 구성:

| 모듈 | 역할 |
|--------|------|
| `qpack.static_table` | RFC 9204 부록 A — 99개의 정적 항목 |
| `qpack.dynamic_table` | 가장 오래된 항목부터 축출하는 바이트 제한 테이블 |
| `qpack.integer` | 접두사 정수 코덱(§4.1.1) |
| `qpack.huffman` | 허프만 인코더 / 디코더(RFC 7541 부록 B) |
| `qpack.encoder` | 필드 섹션 생성기 |
| `qpack.decoder` | 필드 섹션 파서 + `QpackHeaderField` |
| `qpack.instructions` | 인코더 + 디코더 스트림 연산 코드(opcode) |
| `qpack.session` | 인코더/디코더를 해당 스트림에 연결하는 래퍼 |

## 접두사 정수 (§4.1.1) {#prefixed-integers-4-1-1}

정수는 첫 번째 바이트의 하위 비트에 있는 가변 길이 접두사와
최상위 비트가 설정된 연속 바이트로 인코딩됩니다:

```
if value < 2^N - 1:
    emit [opcode | value]           ← N비트 접두사 + 연산 코드
else:
    emit [opcode | (2^N - 1)]       ← 마스크 오버플로
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← 연속 비트 설정
        remaining /= 128
    emit [remaining]                ← 마지막 바이트, 최상위 비트 해제
```

예시(연산 코드 0x00, 5비트 접두사):

| 값 | 와이어(Wire) |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (인라인 상한 후 0 연속 바이트) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (연산 코드 0xC0, 5비트 접두사) |

[`qpack_integer_kat`](#references)를 참조하십시오.

## 정적 테이블 (§3.2.2) {#static-table-3-2-2}

명세 시점에 고정된 99개 항목입니다. 주요 행은 다음과 같습니다:

| 인덱스 | 이름 | 값 |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

항목을 읽으려면 `core.net.h3.qpack.static_table.get(index)`를 사용합니다. 필드
디코더는 인덱스된 이름과 값을 순서대로 반환합니다. 인덱스가 99인 정적 인덱스 필드는
`QpackDecodeError.InvalidIndex(99)`를 반환합니다. 필드 섹션 디코더의 동적 인덱스
필드는 `DynamicTableNotSupported`를 반환합니다.
동적 항목을 참조하는 섹션을 디코딩하려면 세션을 사용하십시오.

## 동적 테이블 (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)`는 바이트 단위의 상한을 설정합니다. 테이블은
용량 0으로 시작합니다. `set_capacity`는 상한을 초과하는 값을
`DynamicTableError.CapacityExceedsSettings`로 거부합니다. 각 항목은 이름과 값의
UTF-8 바이트 길이에 32바이트를 더한 만큼의 용량을 차지합니다. 축출은 가장 오래된
항목부터 시작하며, 여전히 참조가 남아 있는 항목에서 중단됩니다.

`insert`와 `duplicate`는 절대 `UInt64` 인덱스를 반환합니다.
`get_by_absolute`는 `Maybe<DynEntry>`를 반환합니다. 필드 섹션은 최신 항목에 대한
포스트베이스(post-base) 인덱스를 포함하여 섹션 베이스에 상대적인 인덱스를 사용합니다.

[`qpack_dynamic_table`](#references)를 참조하십시오.

## 인코더 스트림 명령 (§4.3.1) {#encoder-stream-instructions-4-3-1}

연산 코드 분류(첫 번째 바이트의 상위 비트):

| 연산 코드 | 명령 | 접두사 너비 |
|:------:|-------------|:------------:|
| `001` | Set Dynamic Table Capacity | 5비트 |
| `1T`  | Insert with Name Reference (T = 정적 플래그) | 6비트 |
| `01H` | Insert with Literal Name (H = 허프만 플래그) | 5비트 |
| `000` | Duplicate (기존 항목 참조) | 5비트 |

연산 코드 바이트 레이아웃:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → 정적, T=0 → 동적)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

[`qpack_instructions_kat`](#references)를 참조하십시오.

## 디코더 스트림 명령 (§4.3.2) {#decoder-stream-instructions-4-3-2}

| 연산 코드 | 명령 | 접두사 너비 |
|:------:|-------------|:------------:|
| `1`    | Section Acknowledgement | 7비트 |
| `01`   | Stream Cancellation | 6비트 |
| `00`   | Insert Count Increment | 6비트 |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## 필드 섹션 (§4.5) {#field-sections-4-5}

필드 섹션은 `HEADERS` 또는 `PUSH_PROMISE` 프레임의 페이로드입니다.
접두사 구조는 다음과 같습니다:

```
[Encoded Required Insert Count (8비트 접두사, varint)]
[Sign-bit + Delta Base (7비트 접두사, varint)]
[field lines...]
```

정적 전용 섹션은 `0x00 0x00`으로 시작합니다. 다음 바이트의 상위 비트가
표현 방식을 식별합니다. `T`는 설정 시 정적 테이블을 선택하고,
`N`은 절대로 인덱싱해서는 안 되는 필드를 표시하며, `H`는 허프만 인코딩된 이름을 나타냅니다.

| 연산 코드 | 필드 라인 | 접두사 |
|:------:|------|:------:|
| `1T` | Indexed | 6비트 |
| `01NT` | 이름 참조를 포함한 리터럴 | 4비트 |
| `001NH` | 리터럴 이름을 포함한 리터럴 | 3비트 |
| `0001` | Indexed, 포스트베이스 | 4비트 |
| `0000N` | 포스트베이스 이름 참조를 포함한 리터럴 | 3비트 |

예시 — `:method: GET` (정적 인덱스 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — 인덱스된 필드 라인, 정적
```

예시 — `GET https://example.com/`에 대한 3필드 요청 라인:

```
[0x00 0x00]
[0xD1]             ← :method GET (정적 17)
[0xD7]             ← :scheme https (정적 23)
[0xC1]             ← :path / (정적 1)
```

[`qpack_field_section_kat`](#references)를 참조하십시오.

## 허프만 코덱 (RFC 7541 부록 B) {#huffman-codec-rfc-7541-appendix-b}

QPACK은 HPACK 허프만 테이블을 재사용합니다. 필드 라인 내부의 문자열은
허프만 인코딩과 리터럴 인코딩을 구분하는 선행 비트를 포함합니다:

```
[H x x x x x x x]   ← H = 허프만 플래그, 길이를 나타내는 7비트 접두사
[encoded bytes...]
```

인코더는 인코딩된 길이가 원시 바이트 길이보다 엄격하게 짧을 때만 허프만을
선택합니다. [`qpack_huffman_roundtrip`](#references) 및
[`rfc9204_qpack_huffman`](#references)를 참조하십시오.

공개 디코더는 EOS 접두사에서 비롯된 0개에서 7개까지의 후행 1 비트를 허용합니다.
입력에 완전한 EOS 코드가 포함되거나, 패딩이 더 길거나, 불완전한 코드워드가 있는
경우는 거부합니다. RFC 코드북을 사용하면 `www.example.com`은 89개의 콘텐츠 비트를
사용하며 12바이트를 차지합니다. 또한 인터프리터는 전체 256바이트 알파벳의
왕복 변환(round-trip)을 지원합니다. 현재 macOS에서의 네이티브 컴파일은
디코더의 고정 크기 작업 배열을 로워링할 때 중단됩니다.

## API 표면 {#api-surface}

`QpackHeaderField`를 사용하는 무상태(stateless) 섹션에는
`core.net.h3.qpack.encode_field_section` 및 `decode_field_section`을 사용하십시오.
HTTP/2 `HeaderField` 값의 경우, `core.net.http3.qpack`이 `QpackEncoder`와
`QpackDecoder`를 노출합니다. 각 인스턴스는 가변 세션 상태를 소유합니다.
합의된 테이블 용량과 차단 스트림(blocked-stream) 한도를 전달하여 두 인스턴스를 생성하십시오.

1. 가변 인코더에서 `encode`를 호출합니다. 이 메서드는 필드 섹션과 모든
   인코더 스트림 갱신을 별도의 출력 버퍼에 추가합니다.
2. 순서가 지정된 갱신을 `feed_encoder_stream`에 전달합니다. 한 번의 호출로
   명령의 일부만 공급할 수도 있습니다. 스트림 ID와 완전한 필드 섹션을 전달하여
   가변 디코더에서 `decode`를 호출합니다.
3. `DecodeOutput.Blocked`가 반환되면 입력을 유지한 채 추가 갱신이 도착한 후
   동일한 스트림에서 다시 시도하십시오. 스트림을 중단하려면 `cancel_stream`을
   호출하십시오. 협상된 한도를 초과하면 `BlockedStreamLimitExceeded`가 반환됩니다.
4. `take_decoder_stream`에서 얻은 바이트를 피어의 `feed_decoder_stream`으로
   전송하십시오. 이 피드백에는 확인 응답(acknowledgment), 삽입 횟수 증가(insertion
   count increment) 및 미해결 참조를 해제하는 취소(cancellation)가 포함됩니다.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
