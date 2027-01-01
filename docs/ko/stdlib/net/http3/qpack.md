---
sidebar_position: 3
title: "QPACK 헤더 압축 (RFC 9204)"
description: "정적 및 동적 테이블, 접두사 정수 인코딩, 허프만 코덱, 인코더 및 디코더 스트림 명령, 그리고 필드 섹션 API."
status: partial
status_detail: "core.net.http3.qpack 세션 어댑터는 core-tests/net/http3/qpack에서 stable 상태이며, 세분화된 core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} 스위트는 부분적인 인터프리터 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/ko/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK은 HTTP/3의 비순차(out-of-order) QUIC 스트림에 맞게 HPACK을 조정한
프로토콜입니다. 요청 헤더 블록 내부에서 동적 테이블을 인라인으로 변경하는
대신, QPACK은 테이블 갱신을 전용 단방향 *인코더(encoder)* 및 *디코더(decoder)*
스트림으로 격리하여 독립적인 요청 간의 HOL(head-of-line) 블로킹을 방지합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // RFC 9204 부록 A의 정규 정적 항목을 조회합니다(:method: GET = 인덱스 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // 무상태 QPACK 필드 섹션을 인코딩하고 디코딩합니다(RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## 하위 모듈 구조 (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| 모듈 | 역할 |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 부록 A — 99개의 정적 항목 (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | 참조 추적 기반 최고령 항목 우선 축출을 지원하는 바이트 유계 동적 테이블 |
| `core.net.h3.qpack.integer` | 접두사 정수 코덱 (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | 정규 RFC 7541 부록 B 허프만 인코더 및 디코더 |
| `core.net.h3.qpack.encoder` | 무상태 필드 섹션 인코더 (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | 필드 섹션 디코더 및 `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | 인코더 스트림 및 디코더 스트림 명령 코덱 |
| `core.net.h3.qpack.session` | 동적 인코딩(`encode_stream`)과 두 제어 스트림을 모두 조율하는 상태 유지 `QpackSession` |

## 접두사 정수 (§4.1.1) {#prefixed-integers-4-1-1}

정수는 연산코드 바이트의 하위 `N`비트에 채워지며, `value >= 2^N - 1`일 때는
(상위 비트가 설정된) 7비트 연속 바이트로 넘어갑니다:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

5비트 접두사 예제:

| 값 | 와이어 바이트 |
| ---: | --- |
| `10` | `0x0A` (연산코드 `0x00`) |
| `31` | `0x1F 0x00` (인라인 최댓값 + 0 연속 바이트) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (연산코드 `0xC0`) |

## 정적 및 동적 테이블 (§3.2) {#static-and-dynamic-tables-3-2}

### 정적 테이블 (`static_table`) {#static-table-statictable}

`:authority`(`0`), `:path: /`(`1`), `:method: GET`(`17`), `:method: OPTIONS`(`19`),
`:scheme: https`(`23`), `:status: 200`(`25`), `:status: 500`(`71`) 및
`user-agent`(`95`)를 포함한 99개의 불변 항목(`0..=98`)입니다.

항목을 읽으려면 `core.net.h3.qpack.static_table.get(index)`를 사용하십시오.
인덱스가 `>= 99`인 정적 인덱스 필드는 `QpackDecodeError.InvalidIndex(index)`를
반환합니다. 무상태 `decode_field_section`에 동적 인덱스 필드를 전달하면
`DynamicTableNotSupported`를 반환하므로, 동적 참조에는 `QpackSession` 또는
`core.net.http3.qpack.QpackDecoder`를 사용하십시오.

### 동적 테이블 (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)`는 바이트 단위 상한을 설정하고 활성 용량 `0`에서
시작합니다. `set_capacity`는 `max_capacity`를 초과하는 값을
`DynamicTableError.CapacityExceedsSettings`로 거부합니다. 각 항목은
`name.len() + value.len() + 32`바이트를 차지합니다. 축출은 참조되지 않은 가장
오래된 항목부터 제거하며 미결 스트림 참조가 있는 항목의 축출을 거부합니다.
`insert`와 `duplicate`는 할당된 절대 인덱스를 담은 `Result<UInt64, DynamicTableError>`를 반환하며 `get_by_absolute`로 조회합니다.

## 인코더 및 디코더 스트림 명령 (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### 인코더 스트림 (§4.3.1) {#encoder-stream-4-3-1}

| 상위 비트 | 명령 | 접두사 너비 |
| :---: | --- | :---: |
| `001` | 동적 테이블 용량 설정 | 5비트 |
| `1T` | 이름 참조와 함께 삽입 (`T=1` 정적, `T=0` 동적) | 6비트 |
| `01H` | 리터럴 이름과 함께 삽입 (`H=1` 허프만) | 5비트 |
| `000` | 기존 동적 항목 복제 | 5비트 |

### 디코더 스트림 (§4.3.2) {#decoder-stream-4-3-2}

| 상위 비트 | 명령 | 접두사 너비 |
| :---: | --- | :---: |
| `1` | 섹션 확인 응답 (`stream_id`) | 7비트 |
| `01` | 스트림 취소 (`stream_id`) | 6비트 |
| `00` | 삽입 횟수 증가 (`delta`) | 6비트 |

## 필드 섹션 (§4.5) {#field-sections-4-5}

모든 `HEADERS` 또는 `PUSH_PROMISE` 페이로드는 2-필드 접두사로 시작합니다:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

정적 전용 블록은 `0x00 0x00`으로 시작합니다. 필드 라인 연산코드(`T` = 정적,
`N` = 절대 인덱싱 안 함, `H` = 허프만):

| 상위 비트 | 필드 라인 표현 | 접두사 |
| :---: | --- | :---: |
| `1T` | 인덱스 필드 라인 | 6비트 |
| `01NT` | 이름 참조가 있는 리터럴 필드 라인 | 4비트 |
| `001NH` | 리터럴 이름이 있는 리터럴 필드 라인 | 3비트 |
| `0001` | 기준 이후(post-base) 인덱스 필드 라인 | 4비트 |
| `0000N` | 기준 이후 이름 참조가 있는 리터럴 필드 라인 | 3비트 |

예를 들어 `GET https://example.com/` 정적 의사 헤더는 `[0x00, 0x00, 0xD1, 0xD7, 0xC1]`
(`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`)로
인코딩됩니다.

## 허프만 코덱 (RFC 7541 부록 B) {#huffman-codec-rfc-7541-appendix-b}

문자열 리터럴 값은 선행 `H` 플래그와 7비트 접두사 바이트 길이를 가집니다(리터럴 이름은 `001NHxxx` 필드 라인에서 3비트 길이 접두사를, `01Hxxxxx` `InsertWithLiteralName` 인코더 명령에서 5비트 접두사를 사용합니다). 인코더는
원시 바이트보다 엄격히 짧을 때만 허프만 인코딩을 선택합니다. 디코더는 0–7비트의
후행 `1` 비트 EOS 패딩을 허용하며 완전한 EOS 코드, 7비트보다 긴 패딩 또는 잘린
코드워드를 거부합니다.

:::note{title="macOS 네이티브 컴파일 참고"}
인터프리터는 전체 256바이트 허프만 알파벳을 왕복 변환합니다. macOS 네이티브
AOT 컴파일은 현재 디코더의 고정 크기 작업 배열을 로어링(lowering)할 때 중단됩니다.
:::

## 상태 유지 세션 API (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

`QpackHeaderField` 위의 무상태 섹션에는 `core.net.h3.qpack.{encode_field_section, decode_field_section}`을
사용하십시오. HTTP/2 `HeaderField` 값 위의 상태 유지 동적 압축에는 협상된 테이블
용량 및 차단 스트림 제한으로 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`를
생성하십시오:

1. 가변 `QpackEncoder`에서 `encode`를 호출하여 필드 섹션과 모든 인코더 스트림 명령을 별도의 출력 버퍼에 추가합니다.
2. 순서가 지정된 인코더 스트림 바이트를 `QpackDecoder.feed_encoder_stream`에 공급한 뒤(부분 명령은 호출 간에 버퍼링됨), `stream_id`와 완전한 필드 섹션으로 `decode`를 호출합니다.
3. `DecodeOutput.Blocked` 시 인코딩된 섹션을 보관하고 더 많은 인코더 갱신이 도착한 뒤 재시도하거나, 스트림을 포기할 때 `cancel_stream`을 호출합니다. 협상된 차단 스트림 제한을 초과하면 `BlockedStreamLimitExceeded`를 반환합니다.
4. `take_decoder_stream`으로 디코더 피드백을 비우고 피어의 `feed_decoder_stream`에 공급하여 미결 동적 테이블 참조를 해제할 수 있게 합니다.

## 참고 항목 {#see-also}

- [`core.net.h3` 개요](/ko/docs/stdlib/net/http3/) — 모듈 지도 및 적합성 표.
- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` 및 QPACK 스트림 접두사.
- [`core.net.http2`](/ko/docs/stdlib/http2) — RFC 7541 허프만 테이블을 공유하는 HPACK.
