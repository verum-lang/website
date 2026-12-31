---
sidebar_position: 35
title: "core.compress — 압축 코덱"
description: "상한이 지정된 디코딩, 압축 폭탄 방어 및 런타임 알고리즘 디스패치를 갖춘 순수 Verum Gzip, 원시 DEFLATE, zlib, Brotli, Zstd(사전 포함) 및 LZ4 코덱입니다."
status: partial
status_detail: "mod_gzip, mod_lz4, mod_brotli 및 mod_zstd에 대한 인터프리터 적합성 테스트가 통과(stable)했으며, core-tests/compress/mod에서 최상위 Algorithm 및 CompressError 디스패치 표면을 포괄합니다(partial). 전체 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/ko/docs/stdlib/compress"
---

# `core.compress` — 압축 코덱 {#core-compress-compression-codecs}

`core.compress`는 **Ring 5 (domain)**에서 **Gzip** (RFC 1952), **원시 DEFLATE** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878, 원시 및 학습된 사전 포함), **LZ4** (프레임 및 원시 블록), 그리고 **Identity** (무변환 통과)를 다루는 순수 Verum 단발성 인코더 및 상한 디코더를 제공합니다.

모든 디코더는 압축 폭탄(decompression bomb)을 막기 위해 명시적인 양수 `max_output_bytes` 상한을 강제하며, 디코딩된 바이트를 트랜잭션 방식으로 스테이징하므로 오류가 발생해도 호출자의 대상 버퍼는 손상되지 않은 상태로 유지됩니다.

## 압축 코덱 선택하기 {#choosing-a-compression-codec}

| 코덱 / API | 모듈 | 가장 적합한 용도 | 비고 |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | 범용 저장소, RPC 및 반복되는 소형 페이로드 | 높은 압축률과 속도; 원시 및 학습된 사전 지원(`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | 초고속 캐시, WAL 프레임 및 실시간 파이프라인 | 프레임 모드(XXH32 기반 `encode`/`decode`) 또는 원시 블록(`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | 정적 HTTP/웹 애셋(`Content-Encoding: br`) | 가장 높은 텍스트/HTML/JS 압축률 |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | 레거시 HTTP(`gzip`), `.tar.gz` 아카이브 및 범용 상호 운용 | RFC 1952 Gzip(`Gzip`), RFC 1950 zlib 및 RFC 1951 원시 DEFLATE |
| **동적 디스패치** | `core.compress.Algorithm` | 런타임에 `Content-Encoding` 헤더 협상 | `Algorithm.from_content_encoding` + 최상위 `encode`/`decode`(`Identity` 포함) |

## 빠른 시작 {#quick-start}

### gzip 멤버 디코딩 {#decode-a-gzip-member}

이 완전한 프로그램은 고정된 gzip 멤버를 디코딩하고 출력을 검증합니다(`verum run --tier interpret`로 실행):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n"의 UTF-8 바이트를 담은 완전한 gzip 멤버 하나.
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### 런타임 `Content-Encoding` 디스패치 및 Zstd 사전 {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 프레임 대 원시 블록 {#lz4-frames-vs-raw-blocks}

블록 및 콘텐츠 XXH32 체크섬을 갖춘 자기 서술형 프레임 스트림에는 `Lz4.encode` / `Lz4.decode`를 사용하고, 감싸는 컨테이너가 이미 프레이밍과 무결성 검사를 제공할 때는 `Lz4.encode_raw` / `Lz4.decode_raw`를 사용하십시오:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## 코덱 선택하기 {#choosing-a-codec}

| 코덱 | 무결성 검사 | 사전 | 주요 사용 사례 |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (선택적 헤더 CRC-16 포함) | 아니오 | HTTP `Content-Encoding: gzip`, `.tar.gz` 아카이브, 이식 가능한 도구 상호 운용. |
| `Deflate` | 없음 | 아니오 | 상위 수준 컨테이너 내부의 원시 RFC 1951 스트림(WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | 거부 (`DictionaryMismatch`) | PNG `IDAT` 스트림 및 RFC 1950 프레이밍된 페이로드. |
| `Brotli` | 비트스트림 검증 | 내장 RFC 7932 정적 사전 | HTML, CSS, JavaScript, JSON 애셋용 HTTP `Content-Encoding: br`. |
| `Zstd` | 선택적 XXH64 (디코딩 시 검증) | 원시 이력 접두사 또는 학습된 RFC 8878 사전 | `.tar.zst` 번들, RPC 페이로드, 데이터베이스 페이지, 소형 메시지 사전. |
| `Lz4` | XXH32 (프레임 모드) / 없음 (원시 모드) | 거부 (`DictionaryMismatch`) | 지연 시간에 민감한 파이프라인, IPC/RDMA 버퍼, 로그 블록. |
| `Identity` | 없음 | 아니오 | 동일한 `max_output_bytes` 가드를 적용하는 통과(pass-through) 협상 폴백. |

## 모듈 구성 {#module-layout}

| 모듈 | 내보내는 항목 | 체크섬 / 프레이밍 |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, `Codec` 프로토콜, 자유 함수 `encode` 및 `decode`. | 모든 코덱 + `Identity` 전반의 런타임 디스패처. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | 공유 DEFLATE 코덱; gzip은 CRC-32 + ISIZE, zlib는 Adler-32. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | RFC 7932 비트스트림 + 내장 정적 사전. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | RFC 8878 프레임, XXH64 콘텐츠 체크섬 검증, 원시 및 학습된 사전. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | LZ4 표준/건너뛰기 가능 프레임(XXH32 블록 및 콘텐츠 체크섬) + 원시 블록. |

## `Algorithm` 및 HTTP 협상 {#algorithm-and-http-negotiation}

`Algorithm`은 7개의 배리언트를 가지며 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

| 배리언트 | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | 비고 |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | `"gzip"` 일치 (ASCII 대소문자 무관) | DEFLATE를 감싼 RFC 1952 컨테이너. |
| `Algorithm.Deflate` | `"deflate"` | `"deflate"` 일치 | 원시 RFC 1951 DEFLATE (래퍼 없음). |
| `Algorithm.Zlib` | `"deflate"` | *(명시적으로 `Algorithm.Zlib` 선택)* | RFC 1950 zlib 컨테이너; `Deflate`와 HTTP 토큰 공유. |
| `Algorithm.Brotli` | `"br"` | `"br"` 일치 | RFC 7932 고밀도 텍스트 최적화 코덱. |
| `Algorithm.Zstd` | `"zstd"` | `"zstd"` 일치 | RFC 8878 속도/압축률 조절 가능 코덱. |
| `Algorithm.Lz4` | `"lz4"` | `"lz4"` 일치 | 고속 프레임/블록 코덱. |
| `Algorithm.Identity` | `"identity"` | `"identity"` 일치 | 무변환 통과(no-op passthrough). |

알 수 없는 토큰은 `Maybe.None`을 반환합니다. HTTP의 `"deflate"` 토큰은 모호하므로 `from_content_encoding`은 이를 원시 `Algorithm.Deflate`로 매핑합니다. 피어가 zlib 프레이밍을 사용할 때는 `Algorithm.Zlib`을 명시적으로 선택하십시오.

## `Codec` 프로토콜 대 유닛 코덱 구조체 {#codec-protocol-vs-unit-codec-structs}

`core.compress`는 자유 런타임 디스패치 함수와 함께 단발성 `Codec` 프로토콜을 정의합니다:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="내장 유닛 코덱 구조체의 고유 메서드"}
내장 코덱 유닛 타입(`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`)은 `implement Codec for ...` 블록 대신 고유 항목(inherent item)으로 `ALGORITHM`, `encode`, `decode` 및 코덱별 확장을 노출합니다. 알고리즘이 정적으로 알려진 경우에는 직접 호출하고(예: `Gzip.encode(...)`), 런타임 디스패치에는 `core.compress.encode(algo, ...)`와 `core.compress.decode(algo, ...)`를 사용하십시오.
:::

## 코덱 메서드 및 압축 레벨 {#codec-methods-and-compression-levels}

모든 인코더는 `out`에 추가된 바이트 수를 담은 `Result<Int, CompressError>`를 반환합니다. 모든 디코더는 `input: &[Byte]`, 양수 `max_output_bytes: Int`, `out: &mut List<Byte>`를 받아 추가된 디코딩 바이트 수를 반환합니다.

| 코덱 | 메서드 | 레벨 (기본값 / 범위 초과 폴백) | 디코딩 동작 |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` 무압축 저장, `1..=9` 탐색 깊이 (기본값 및 폴백 `6`). | `decode`는 1개 이상의 연속된 완전한 gzip 멤버를 읽음; `decode_single`은 정확히 하나의 멤버만 수락. 헤더 CRC16(있는 경우), 페이로드 CRC-32 및 ISIZE 검증. 0 패딩을 포함한 후행 바이트 거부. |
| `Deflate` | `encode`, `decode` | `0` 무압축 저장, `1..=9` 탐색 깊이 (기본값 및 폴백 `6`). | 하나의 완전한 원시 DEFLATE 스트림(비압축, 고정 허프만, 동적 허프만 블록) 디코딩; 후행 바이트 거부. |
| `Zlib` | `encode`, `decode` | `0` 무압축 저장, `1..=9` 탐색 깊이 (기본값 및 폴백 `6`). | CMF/FLG 검사 비트와 Adler-32 트레일러를 검증하며 하나의 zlib 스트림 디코딩. 사전 설정(preset-dictionary) 스트림은 `DictionaryMismatch`로 실패. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (기본값 및 폴백 `4`); `window_bits` `10..=24` (기본값 및 폴백 `22`). | 내장 정적 사전을 사용하여 하나의 완전한 RFC 7932 스트림 디코딩; 0이 아닌 최종 패딩 비트와 후행 바이트 거부. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` 및 음수 고속 레벨 `-131072..=-1` (기본값, `0` 및 폴백 `3`). | 연결된 표준 및 건너뛰기 가능 프레임을 디코딩하고 선언된 콘텐츠 크기와 (있는 경우) XXH64 체크섬 검증. 인코더는 압축 블록당 최대 하나의 매치만 기록하며 선택적 체크섬은 생략함. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (기본값 및 폴백 `1`). | `encode`는 블록 및 콘텐츠 XXH32 체크섬을 갖춘 독립 64 KiB 블록 기록. `decode`는 표준 및 건너뛰기 가능 프레임(종속 블록 포함) 읽기; 사전 설정 ID는 `DictionaryMismatch`로 실패. `encode_raw`/`decode_raw`는 프레이밍 없는 단일 블록에서 동작. |

### Zstandard 사전 {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)`와 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`는 학습된 [RFC 8878 사전](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)(매직 `0xec30a437`, 0이 아닌 사전 ID, 엔트로피 테이블 및 반복 오프셋 포함) 또는 원시 이력 접두사를 모두 수락합니다:

- 학습된 사전은 프레임 헤더에 자신의 ID를 내장하며, ID가 누락되거나 일치하지 않으면 `CompressError.DictionaryMismatch`가 발생합니다.
- 원시 접두사는 ID를 포함하지 않으므로, 호출자는 인코딩과 디코딩 모두에서 정확히 일치하는 바이트 슬라이스를 제공해야 합니다.

## 압축 폭탄 방어 및 트랜잭션 의미론 {#decompression-bomb-protection-and-transactional-semantics}

모든 디코더는 세 가지 안전 불변식을 강제합니다:

1. **필수 양수 상한:** `max_output_bytes <= 0`이면 즉시 `CompressError.OutputTooLarge { limit: max_output_bytes }`로 실패합니다. 이 상한은 연결된 모든 멤버나 프레임에 걸쳐 추가되는 총 바이트 수를 제한합니다.
2. **트랜잭션 출력:** 디코더는 내부 버퍼에 디코딩된 바이트를 스테이징한 뒤 모든 프레이밍, 체크섬 및 후행 바이트 검사가 성공한 후에만 `out`에 추가합니다. 이전 멤버가 성공한 뒤 두 번째 멤버에서 실패하더라도 실패 시 `out`의 기존 바이트는 전혀 건드리지 않습니다.
3. **격리된 이력:** 호출 전에 `out`에 이미 존재하던 바이트는 LZ77 역참조에 절대 노출되지 않습니다.

:::caution{title="메모리 예산 및 계층화된 제한"}
디코더가 `out`에 추가하기 전에 디코딩된 출력을 스테이징하므로 디코딩 중 최대 메모리 사용량은 디코딩된 페이로드 크기의 최대 2배가 됩니다. 디코딩 전에 항상 압축된 입력 크기에 상한을 두고 현실적인 `max_output_bytes`를 선택하며, `.tar.gz`와 같은 압축 아카이브의 경우 압축 해제 후 자체 `TarReadLimits`를 갖춘 [엄격한 tar 리더](/ko/docs/stdlib/archive#strict-complete-stream-reading)를 이어서 사용하십시오. 체크섬(CRC-32, Adler-32, XXH32, XXH64)은 손상 여부만 탐지할 뿐 신뢰할 수 없는 송신자를 인증하지 않습니다.
:::

## 오류 분류 체계 {#error-taxonomy}

`CompressError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

| 배리언트 | 공개 필드 / 페이로드 | 반환 조건 |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | 잘못된 매직, 유효하지 않은 헤더/트리/역참조, 잘림, 체크섬 불일치, 0이 아닌 패딩 또는 후행 바이트. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, `max_output_bytes`를 초과하는 팽창 또는 출력 리스트 크기 오버플로. |
| `DictionaryMismatch` | *(없음)* | 누락/불일치 Zstd 사전 ID, 또는 zlib이나 LZ4 스트림에 설정된 사전 설정 플래그. |
| `UnsupportedAlgorithm` | `(Algorithm)` | 사용할 수 없는 알고리즘에 대해 선언된 오류. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | 고정 출력 저장소가 부족할 때 선언된 오류. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | 유효하지 않은 인코더 레벨에 대해 선언된 오류. |
| `IoFailure` | `(Text)` | I/O 오류 또는 크기 경계 오버플로 (예: `Zstd.encode` 크기 검사). |

## 현재 제한 사항 {#current-limitations}

- **Brotli 네이티브 AOT 소스 빌드 진단:** 인터프리터에서는 `Brotli`가 참조 스트림을 깔끔하게 인코딩 및 디코딩합니다. LLVM 백엔드를 통해 `core/compress/mod_brotli.vr`의 `br_compressed`를 컴파일하면 `Unproven native array storage`가 보고될 수 있으므로, 영향을 받는 프로젝트는 `verum run --tier interpret`로 실행하십시오.
- **단발성 버퍼링 API:** 스트리밍 `Read`/`Write` 래퍼 어댑터는 아직 제공되지 않으며, 코덱은 완전한 인메모리 슬라이스와 `List<Byte>` 버퍼에서 동작합니다.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm` 토큰, 대소문자 구분 없는 파싱 및 `CompressError` 커버리지. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — 인터프리터에서의 원시 DEFLATE, 다중 멤버 gzip, CRC/ISIZE 실패 및 zlib. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — 인터프리터에서의 원시 블록, 프레임 스트림, 상한, 손상된 오프셋 및 XXH32 체크섬. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — 인터프리터에서의 정적 사전 변환, 블록 컨텍스트, 디코딩 상한 및 잘못된 형식의 스트림. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — 인터프리터에서의 체크섬, 원시/학습된 사전, 연결된 프레임, 허프만/FSE 디코딩 및 상한. |

## 함께 보기 {#see-also}

- [`core.archive`](/ko/docs/stdlib/archive) — `core.compress` 위에 구성된 tar 패키징.
- [`core.encoding`](/ko/docs/stdlib/encoding) — JSON, Base64, hex 및 varint 코덱.
- [`core.net`](/ko/docs/stdlib/net) — HTTP `Content-Encoding` 전송 통합.
