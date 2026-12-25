---
title: "core.compress — 압축 코덱"
description: "Gzip, 원시 DEFLATE, zlib, LZ4, Brotli, Zstd 압축, 상한이 있는 디코딩 및 코덱 선택을 다룹니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/ko/docs/stdlib/compress"
---

# `core.compress` — 압축 코덱 {#core-compress-compression-codecs}

Gzip, 원시 DEFLATE, zlib, LZ4, Brotli 및 Zstd는 Verum으로 작성된 인코더와 상한이 있는 디코더를 제공합니다. `Identity`는 압축 없이 바이트를 그대로 복사합니다.

## 단일 gzip 멤버 디코딩 {#decode-one-gzip-member}

이 완전한 프로그램은 고정된 gzip 멤버를 디코딩하고 출력을 검증합니다.
프로젝트에서 `verum run --tier interpret`로 실행해 보시기 바랍니다.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // "hello\n"의 UTF-8 바이트를 담은 완전한 단일 gzip 멤버입니다.
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

이 예제는 인터프리터 실행을 검증합니다. 모든 압축 연산에 대한 네이티브 AOT 지원을 보장하지는 않습니다.

## 디코딩 계약 {#decoding-contract}

아래 디코딩 메서드는 `input: &[Byte]`, 양수인 `max_output_bytes: Int`, 그리고 `out: &mut List<Byte>`를 받습니다. 성공 시 추가된 바이트 수를 담은 `Result<Int, CompressError>`를 반환합니다.

| 메서드 | 허용되는 입력 |
|---|---|
| `Gzip.decode` | 하나 이상의 연속된 완전한 gzip 멤버입니다. |
| `Gzip.decode_single` | 정확히 하나의 완전한 gzip 멤버입니다. |
| `Deflate.decode` | 컨테이너가 없는 하나의 완전한 원시 DEFLATE 스트림입니다. |
| `Zlib.decode` | 유효한 윈도우, 헤더 및 Adler-32 체크섬을 갖춘 단일 zlib 스트림입니다. |
| `Lz4.decode` | 건너뛸 수 있는 프레임(skippable frames)과 의존 블록(dependent blocks)을 포함한 완전한 LZ4 프레임입니다. |
| `Lz4.decode_raw` | 단일 원시 LZ4 블록입니다. |
| `Brotli.decode` | 정확히 하나의 완전한 Brotli 스트림입니다. |
| `Zstd.decode` | 연결된 프레임 및 건너뛸 수 있는 프레임을 포함한 완전한 Zstandard 프레임입니다. |
| `Zstd.decode_with_dict` | 공유 기록 접두사(shared history prefix) 또는 학습된 딕셔너리를 사용하는 Zstandard 프레임입니다. |

출력 제한은 모든 멤버 또는 프레임에 걸쳐 추가된 바이트의 합계에 적용됩니다.
기존에 있던 출력 바이트는 그대로 유지됩니다. 앞선 멤버가 정상적으로 디코딩된 후 뒤따르는 멤버에서 실패한 경우를 포함하여, 실패 시 `out`은 변경되지 않습니다.
디코더는 출력을 대상에 추가하기 전에 먼저 스테이징하므로, 이 API를 스트리밍 리더로 취급하지 말고 디코딩된 버퍼와 대상 버퍼 모두에 필요한 메모리를 산정하시기 바랍니다.

Gzip 디코딩은 헤더, 선택적 헤더 필드, 헤더 CRC(있는 경우), 페이로드 CRC32 및 ISIZE를 검증합니다. DEFLATE는 비압축(stored), 고정 허프만(fixed-Huffman) 및 동적 허프만(dynamic-Huffman) 블록을 지원합니다. 잘못된 코드 트리, 예약된 심볼, 불가능한 역참조(back-reference) 및 잘린 입력은 거부됩니다. 0 패딩을 포함한 후행 바이트는 거부되며, `decode_single`은 두 번째 gzip 멤버도 거부합니다.
CRC 및 길이 검사는 손상을 탐지할 뿐, 송신자를 인증하지는 않습니다.

## Brotli 스트림 {#brotli-streams}

`br`로 인코딩된 HTTP 콘텐츠에는 `Algorithm.Brotli`를 사용합니다. 디코더는 [RFC 7932 정적 딕셔너리](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)를 자동으로 사용합니다. 역참조는 스트림 윈도우 내에서 메타 블록 경계를 넘나들 수 있습니다. 이미 `out`에 들어 있던 바이트는 해당 기록에 포함되지 않습니다.

`max_output_bytes` 제한은 모든 메타 블록의 합산 출력 크기를 제한합니다.
`Brotli.decode`는 바이트를 추가하기 전에 최종 패딩을 검사합니다.
입력 잘림, 0이 아닌 패딩 비트, 그리고 두 번째 스트림을 포함한 후행 데이터는 `CorruptInput`을 발생시킵니다. 오류 발생 시 `out`은 원래 내용을 유지합니다.

인터프리터는 참조 Brotli 도구가 생성한 스트림을 읽고 해당 도구가 디코딩할 수 있는 스트림을 작성할 수 있습니다. 소스에서 디코더를 컴파일할 때 LLVM 백엔드는 [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr)의 패킹된 배열 읽기에 대해 `Unproven native array storage` 진단을 보고할 수 있습니다.
이 진단을 마주친다면 `verum run --tier interpret`로 프로젝트를 실행하시기 바랍니다.

## Zstandard 프레임과 딕셔너리 {#zstandard-frames-and-dictionaries}

일반 프레임에는 `Algorithm.Zstd`를 사용합니다. 디코더는 원시(raw), 반복 바이트(repeated-byte) 및 압축 블록을 허용합니다. 선언된 콘텐츠 크기를 확인하며, XXH64 체크섬이 있는 경우 하위 32비트를 검증합니다. 각 프레임은 새로운 기록으로 시작합니다. 대상 버퍼의 이전 내용은 역참조를 충족하는 데 사용될 수 없습니다.

딕셔너리 압축에는 `Zstd.encode_with_dict(input, dict, level, out)`과 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`를 호출합니다. 양쪽에 동일한 바이트 슬라이스를 `dict`로 전달해야 합니다. 학습된 [Zstandard 딕셔너리](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)에는 식별자, 엔트로피 테이블 및 초기 일치 거리가 포함됩니다. 프레임이 0이 아닌 딕셔너리 식별자를 지정한 경우, 식별자가 누락되거나 다르면 `DictionaryMismatch`가 발생합니다. 원시 기록(raw history)에는 식별자가 없습니다. 디코더가 다른 원시 접두사를 안정적으로 감지할 수 없으므로 올바른 접두사를 별도로 추적하시기 바랍니다.

## 제한과 오류 {#limits-and-errors}

디코더를 호출하기 전에 압축된 입력의 크기를 제한하고 애플리케이션에 현실적인 출력 예산을 설정하시기 바랍니다. 양수 확장 제한이 있더라도 들어오는 요청 크기, 동시 요청 수 또는 디코딩된 바이트 내부 형식에 대한 제한을 대체할 수 없습니다. gzip으로 압축된 tar 아카이브의 경우 먼저 디코딩한 다음 자체 리소스 정책과 함께 [엄격한 tar 리더](/ko/docs/stdlib/archive#strict-complete-stream-reading)를 호출하시기 바랍니다.

| 오류 | 의미 |
|---|---|
| `CorruptInput(Text)` | 잘못된 프레이밍, 입력 잘림, 체크섬 불일치 또는 손상된 압축 데이터입니다. |
| `OutputTooLarge { limit }` | 양수가 아닌 출력 제한이거나 예산을 초과한 확장입니다. |
| `UnsupportedAlgorithm(Algorithm)` | 사용할 수 없는 알고리즘에 대해 선언된 오류입니다. |
| `BufferTooSmall { need, have }` | 고정 출력 저장 공간이 부족할 때 선언된 오류입니다. |
| `InvalidLevel { algo, level }` | 잘못된 인코더 레벨에 대해 선언된 오류입니다. |
| `DictionaryMismatch` | 호환되지 않거나 사용할 수 없는 딕셔너리입니다. |
| `IoFailure(Text)` | I/O 오류 또는 크기 오버플로 전달자입니다(예: `Zstd.encode` 크기 검사). |

zlib 및 LZ4 인터페이스는 사전 설정 딕셔너리를 받지 않습니다. 딕셔너리를 선언한 스트림은 `DictionaryMismatch`로 실패합니다.

## 압축 레벨 선택 {#choose-a-compression-level}

`Gzip.encode`, `Deflate.encode` 및 `Zlib.encode`에서 레벨 0은 압축 없이 블록을 저장합니다. 레벨 1부터 9까지는 반복 시퀀스 탐색 깊이를 설정합니다. 인코더는 비압축(stored) 또는 고정 허프만(fixed-Huffman) 블록을 기록합니다. 범위를 벗어난 레벨을 지정하면 6이 선택됩니다.

`Lz4.encode`는 블록 및 콘텐츠 체크섬과 함께 최대 64 KiB 크기의 독립 블록을 기록합니다. 레벨 1부터 12까지가 탐색 강도를 제어합니다. 그 외의 값은 레벨 1을 선택합니다. 둘러싼 형식이 이미 프레이밍을 제공하고 리더가 단일 블록을 기대하는 경우 `Lz4.encode_raw`를 사용하시기 바랍니다.

`Brotli.encode`는 레벨 0부터 11까지를 허용하며 22비트 윈도우를 사용합니다.
레벨이 높을수록 더 큰 탐색 테이블과 더 짧은 일치를 허용합니다. 범위를 벗어난 레벨은 4를 선택합니다. 윈도우를 10비트에서 24비트 사이로 설정하려면 `Brotli.encode_with(input, level, window_bits, out)`를 사용하시기 바랍니다. 그 외의 윈도우 설정은 22를 선택합니다.

`Zstd.encode`는 원시 블록, 반복 바이트 실행(runs) 및 이전 바이트와의 일치를 사용합니다. 압축 블록당 최대 하나의 일치를 기록합니다. 레벨 1–5와 6–22는 두 가지 탐색 테이블 크기를 선택합니다. −131072까지의 음수 레벨은 탐색 보폭(stride)이 64바이트로 제한된 더 작은 테이블을 선택합니다. 레벨 0 및 이 범위를 벗어나는 값은 레벨 3을 선택합니다. 인코더는 선택적 콘텐츠 체크섬을 생략합니다. 레벨 숫자가 다른 인코더와 동일한 압축률을 의미하지는 않습니다.

## 모듈 구성 {#module-layout}

| 모듈 | 타입 및 연산 |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. gzip 및 zlib 프레이밍을 지원하는 공유 DEFLATE 인코더 및 디코더. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` 및 `Brotli.decode`. |
| `core.compress.mod_zstd` | Zstandard 프레임, 원시 기록 및 학습된 딕셔너리. |
| `core.compress.mod_lz4` | LZ4 프레임 및 원시 블록. |

Verum 구현은 gzip에 CRC32를, zlib에 Adler-32를, LZ4에 XXH32를, Zstandard 프레임에 XXH64를 사용합니다. 각 네이티브 실행 파일의 의존성은 별도로 확인하시기 바랍니다.

## 알고리즘 선택 {#algorithm-selection}

`Algorithm`에는 `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` 및 `Identity`가 포함됩니다. `content_encoding()`은 HTTP 토큰을 반환하며, `Algorithm.from_content_encoding(&Text)`는 토큰을 대소문자 구분 없이 파싱하고 알 수 없는 토큰에 대해서는 `Maybe.None`을 반환합니다.

| 알고리즘 | 토큰 |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

이 헬퍼는 모호한 `deflate` 토큰을 원시 `Deflate`에 매핑합니다. 프로토콜이 zlib 프레이밍을 요구하는 경우 `Algorithm.Zlib`를 명시적으로 선택하시기 바랍니다.

## 프로토콜과 디스패치 {#protocol-and-dispatch}

`Codec`은 `ALGORITHM` 연관 상수와 `encode` 및 `decode` 메서드를 선언합니다. 인코딩은 레벨을 받고 디코딩은 출력 제한을 받습니다. 두 메서드 모두 바이트 슬라이스와 가변 출력 리스트를 받아 `Result<Int, CompressError>`를 통해 추가된 바이트 수를 반환합니다. 내장 코덱 유닛 타입(`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`)은 `implement Codec for ...` 블록이 아니라 고유 항목(inherent items)으로 `ALGORITHM`, `encode`, `decode`를 노출합니다.

런타임에 코덱을 선택하려면 자유 함수 `encode`와 `decode`에 `Algorithm`을 전달하십시오. `Algorithm.Identity`를 사용하면 두 함수 모두 기존 대상에 입력 바이트를 그대로 추가합니다. 디코딩에는 양수 제한이 필요합니다. 입력이 제한을 초과하면 `CompressError.OutputTooLarge { limit }`을 매칭하여 전달된 제한 값을 읽을 수 있습니다. 대상 버퍼에는 여전히 이전 바이트만 그대로 남아 있습니다.

## 참고 항목 {#see-also}

- [아카이브 패키징](/ko/docs/stdlib/archive) — 디코딩된 바이트 내부의 이름 있는 엔트리
- [인코딩 형식](/ko/docs/stdlib/encoding) — JSON 및 Base64를 포함한 데이터 표현
- [네트워킹](/ko/docs/stdlib/net) — HTTP 통합 및 전송 계층
- [디코더 구현](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
