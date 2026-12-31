---
sidebar_position: 6
title: "hash — 보장 수준별로 분류된 다이제스트"
description: "checksum / fast / crypto / legacy. 네 가지는 서로 대체할 수 없으며, mount 구문이 사용자가 의존하는 보장을 명시합니다."
status: partial
status_detail: "checksum, fast, crypto, legacy 하위 모듈 전반에 걸친 순수 Verum 구현은 core-tests/hash/{checksum,fast,legacy,crypto} 전반에서 IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE 및 BLAKE3 기지 답안 벡터로 인터프리터에서 다루어지며, 고정 배열 소비자에 대한 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/ko/docs/stdlib/hash"
---

# `core.hash` — 제공하는 보장 수준별로 분류된 해시 함수 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — 플랫폼이나 시스템 콜 의존성이 없는 순수 Verum 바이트 다이제스트**

해시 함수는 필요한 속성에 따라 선택해야 하며, 아래의 네 가지 속성은 서로 대체할 수
**없습니다**. `core.hash`는 알고리즘 계열이나 시대가 아니라 보장 수준별로 분리되어 있으므로,
호출 지점의 `mount` 줄만 보아도 호출자가 무엇에 의존하는지 드러나며 안전하지 않은
대체는 구현을 열지 않고도 코드 리뷰에서 바로 눈에 띕니다.

## 해시 계열 선택하기 {#choosing-a-hash-family}

| 하위 모듈 | 보장 | 적합한 용도 | 절대 사용하지 말아야 할 용도 |
|---|---|---|---|
| `core.hash.checksum` | 우발적 손상 탐지 | 노이즈에 대비한 전송/저장 무결성 | 공격자가 접촉할 수 있는 모든 대상 |
| `core.hash.fast` | 빠르고 고르게 분포되는 비암호학적 해시 | 해시 테이블, 스케치, 샤딩, 캐시 키 | 콘텐츠 주소 지정, 중복 제거, 서명 |
| `core.hash.crypto` | 충돌 저항성 및 역상 저항성 | 커밋먼트, 서명, 키 스케줄, 콘텐츠 주소 지정 | — |
| `core.hash.legacy` | 설계상 암호학적이나 실제로는 깨진 해시 | 전송 프로토콜이 해당 다이제스트를 강제하는 경우에만 사용 | 모든 보안 속성 |
| [`core.mac`](/ko/docs/stdlib/mac) | 키 기반 메시지 인증 | 비밀 키로 진위성 및 무결성 검증(HMAC, Poly1305, SipHash) | 키 없는 콘텐츠 주소 지정 또는 체크섬 |

## 빠른 시작 {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

체크섬은 비트 반전, 잘린 쓰기 및 매체 손상을 탐지합니다. 보안 속성은 전혀
제공하지 않습니다: 동일한 CRC를 갖는 두 번째 입력을 계산하는 것은 단순한
선형대수 문제입니다. 위협 모델이 우발적 노이즈일 때만 사용하십시오.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

zlib, gzip, PNG와 일치하는 사전 XOR `0xFFFFFFFF` 및 최종 XOR `0xFFFFFFFF`를
사용하는 표준 반사 다항식 `0xEDB88320` (`POLY`)입니다.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// 단발성(One-shot)
let digest: UInt32 = crc32(b"hello world");

// 비파괴적 peek 및 이어서 계산을 지원하는 스트리밍
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// 이전에 최종화된 다이제스트에서 이어서 계산
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 반사 다항식 |
| `Crc32.new` | `fn() -> Crc32` | 사전 XOR 상태 `0xFFFFFFFF` 초기화 |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | 원시 내부 상태 시드 설정(최종 XOR 이전) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | 실행 중인 CRC에 바이트 흡수 |
| `Crc32.peek` | `fn(&self) -> UInt32` | 누산기를 소비하지 않고 최종화된 XOR 값 반환 |
| `Crc32.finalize` | `fn(&self) -> UInt32` | 최종 32비트 다이제스트 반환(`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | 단발성 CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | 이전에 최종화된 CRC-32 값에서 재개 |

### `crc32c` — Castagnoli 다항식 {#crc32c-castagnoli-polynomial}

반사 다항식 `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`)입니다. 짧은 프레임에서
IEEE CRC-32보다 더 강력한 해밍 거리 오류 탐지를 제공하며, SCTP(RFC 4960 §6.8),
iSCSI(RFC 7143), ext4/btrfs/XFS 및 클라우드 객체 체크섬에서 사용됩니다.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli 반사 다항식 |
| `Crc32c.new` | `fn() -> Crc32c` | 사전 XOR 상태 초기화 (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | 원시 내부 상태 시드 설정(최종 XOR 이전) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | 바이트 흡수 |
| `Crc32c.peek` | `fn(&self) -> UInt32` | 실행 중인 최종화 체크섬을 비파괴적으로 확인 |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | 비소비 최종화 |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | 소비형 최종화 |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | 단발성 CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | 이전에 최종화된 CRC-32C 값에서 재개 |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

해시 테이블, 기수(cardinality) 스케치, 샤딩 및 캐시 키를 위한 빠르고 키가 없는
비암호학적 해시입니다.

:::warning{title="해시 플러딩(hash-flooding) 위험"}
이 해시들은 키가 없고 공개되어 있으므로, 키를 제어할 수 있는 공격자가 의도적인
충돌을 유발하여 해시 테이블 조회를 선형 시간으로 저하시킬 수 있습니다. 신뢰할 수
없는 경계를 넘나드는 경우에는 [`core.mac.hmac`](/ko/docs/stdlib/mac)으로 해시에 키를
적용하거나 [`core.random.secure`](/ko/docs/stdlib/random)에서 시드를 가져오십시오.
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

최소 32바이트 입력에 대해 4-레인 누산기와 3라운드 애벌랜치(avalanche) 최종화기를
사용하는 Yann Collet의 64비트 해시입니다. 스트리밍 경로와 단발성 경로가 동일한
다이제스트를 생성합니다.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32비트 및 128비트 x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Cassandra `Murmur3Partitioner`, Guava 및 Apache Spark 파티셔닝과 와이어 호환됩니다.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128`은 `high: UInt64`와 `low: UInt64`를 저장하며 `high(&self) -> UInt64`
및 `low(&self) -> UInt64`로 접근할 수 있고, `Clone`, `PartialEq`, `Eq`, `Debug`를
구현합니다. `Crc32`, `Crc32c`, `Fnv1a32`, `Fnv1a64`는 `Default`, `Clone`,
`PartialEq`, `Eq`, `Debug`를 구현하며, `XxHash64`는 `Default`(시드 `0`), `Clone`,
`Debug`를 구현합니다.

### `fnv` — FNV-1 및 FNV-1a (32비트 및 64비트) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

짧은 키에 적합하고 최소 상태만 사용하는 테이블 없는 Fowler–Noll–Vo 해시입니다.
와이어 포맷이 FNV-1을 명시적으로 요구하지 않는 한 FNV-1보다 FNV-1a(XOR 후 곱셈)를
우선 사용하십시오.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | `UInt32` 상수 (`0x811C9DC5`, `0x01000193`) | 표준 32비트 FNV 오프셋 베이시스 및 소수 |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | `UInt64` 상수 (`0xCBF29CE484222325`, `0x100000001B3`) | 표준 64비트 FNV 오프셋 베이시스 및 소수 |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | 단발성 32비트 FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | 단발성 64비트 FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | 스트리밍 FNV-1a 해셔 |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="충돌 저항성 측면에서 암호학적으로 깨짐"}
SHA-1의 충돌 저항성은 실제로 깨졌습니다(선택 접두사 충돌 공격 포함). 디지털 서명,
인증서, 커밋먼트 또는 콘텐츠 주소 지정 중복 제거에는 절대 `core.hash.legacy.sha1`을
사용하지 마십시오. 외부 와이어 프로토콜이 SHA-1 바이트를 강제하는 경우(예: RFC 6455
WebSocket `Sec-WebSocket-Accept` 핸드셰이크 또는 레거시 Git 객체 상호 운용)에만 사용하십시오.
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160비트 다이제스트 크기 |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512비트 블록 크기 |
| `Sha1.new` | `fn() -> Sha1` | 새 스트리밍 상태 생성 (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | 접두사 공유를 위해 스트리밍 중간 상태를 복제 |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | 입력 바이트 흡수 |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | 상태를 소비하고 20바이트 다이제스트 반환 |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | 단발성 SHA-1 |

## `core.hash.crypto` — 충돌 저항 다이제스트 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="백엔드 검증 범위"}
VBC 인터프리터에서 `core-tests/hash/{checksum,fast,legacy,crypto}`는 참조 벡터에
대해 CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384, SHA-512,
SHA3-256, SHA3-512, SHAKE128, SHAKE256 및 BLAKE3(무키, 다중 청크 트리, 키 적용
MAC, KDF, XOF)를 검증합니다.

이것이 완전한 CAVP 인증이나 모든 소비자에 걸친 네이티브 AOT 동등성을 입증하지는
않습니다. 네이티브 고정 배열 소비자는 여전히
[저장소 및 제어 흐름 제한](/ko/docs/architecture/codegen#storage-of-array-call-results)을
따릅니다. 각 대상 알고리즘과 백엔드를 개별적으로 검증하십시오.
:::

외부 C 의존성 없이 분기 없는 정수 산술을 사용하는 순수 Verum으로 세 가지 충돌 저항
해시 계열이 제공됩니다:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. TLS 1.3, 서명 및 표준 전송 다이제스트의 기본값입니다.
- **SHA-3 및 SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] 스펀지(`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). 양자 내성 스킴(ML-KEM, ML-DSA, SLH-DSA) 및 XOF 워크로드에 사용됩니다.
- **BLAKE3** (`blake3`) — 무키, 키 적용 MAC, 컨텍스트 바인딩 KDF 및 XOF 모드를 갖춘 고속 트리 구조 해시입니다.

| 알고리즘 | 블록 / 레이트 | 출력 | 주요 용도 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 기본값, 서명, Rekor 항목 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 내부 해시, HKDF-SHA512 |
| SHA3-256 | 136 B (레이트) | 32 B | FIPS 202 스펀지 다이제스트, 양자 내성 키 스케줄 |
| SHA3-512 | 72 B (레이트) | 64 B | FIPS 202 광폭 스펀지 다이제스트 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (레이트) | 임의 길이 (XOF) | ML-KEM / ML-DSA 행렬 및 시드 확장 |
| BLAKE3 | 64 B | 32 B / 임의 길이 (XOF) | 콘텐츠 주소 지정, 머클 커밋먼트, 고속 스트리밍 |

### SHA-2 API 표면 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// 스트리밍 상태
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork는 접두사 공유를 위해 체이닝 워드, 바이트 수 및 부분 블록을 복사합니다
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// 단발성
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| 모듈 | 상수 | 스트리밍 메서드 | 단발성 / 헬퍼 |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, 자유 함수 `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, 자유 함수 `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, 자유 함수 `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384`는 FIPS 180-4 §5.3.4 초기값을 사용하여 `core.hash.crypto.sha512`의 내부
`compress_words_buf` 및 `compress_words_slice` 헬퍼를 재사용하고 출력을 48바이트로
자릅니다.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### 표준 SHA-2 테스트 벡터 {#standard-sha-2-test-vectors}

자체 점검용 FIPS 180-4 예상 출력 참조치입니다(모든 백엔드에 걸친 완전한 CAVP 인증을 주장하는 것은 아님):

| 입력 | SHA-256 출력 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 입력 | SHA-384 출력 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 입력 | SHA-512 출력 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 및 SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3`은 고정 길이 다이제스트(`Sha3_256`, `Sha3_512`)와 확장 가능 출력 함수(`Shake128`, `Shake256`)를 위해 Keccak-f[1600] 스펀지를 순수 Verum으로 구현합니다.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// 단발성 고정 길이 다이제스트 (배열 또는 List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// 스트리밍 SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// SHAKE256을 통한 확장 가능 출력 (XOF)
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// 단발성 XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| 타입 / 함수 | API | 비고 |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | 레이트 `SHA3_256_RATE` (136 B), 출력 `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | `[Byte; 64]` 출력의 동일 표면 | 레이트 `SHA3_512_RATE` (72 B), 출력 `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | 레이트 `SHAKE128_RATE` (168 B) 및 `SHAKE256_RATE` (136 B) |
| 자유 단축 함수 | `sha3_256`, `sha3_512`, `shake128`, `shake256` | `.digest` 및 `.xof`에 대한 모듈 수준 래퍼 |

스퀴징(squeezing)이 시작된 후 `Shake128` 또는 `Shake256` 인스턴스에서 `update` 또는 `update_byte`를 호출하면 패닉이 발생합니다.

---

## BLAKE3 {#blake3}

BLAKE3은 세 가지 도메인 분리 모드(무키 다이제스트, 키 적용 MAC, 컨텍스트 바인딩 KDF)와
임의 길이 XOF 출력을 지원하는 단일 7라운드 트리 구조 압축 프리미티브를 제공합니다.

### BLAKE3 vs SHA-2 선택 기준 {#choosing-blake3-vs-sha-2}

| 속성 | BLAKE3 | SHA-2 |
|---|---|---|
| 트리 구조 압축 | 예 | 아니오 |
| 네이티브 키 적용 해시 MAC 모드 | 예 (`blake3_keyed`) | HMAC 래퍼 필요 |
| 네이티브 컨텍스트 바인딩 KDF | 예 (`blake3_derive_key`) | HKDF 래퍼 필요 |
| 확장 가능 출력 (XOF) | 예 (`finalize_xof`) | 아니오 |
| FIPS 180-4 / TLS 1.3 암호 스위트 | 아니오 | 예 |

### API 표면 {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 단발성 무키 해시
let h: [Byte; 32] = blake3(b"hello world");

// 키 적용 해시 (MAC 모드)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 컨텍스트 바인딩 KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// 스트리밍
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — 슬라이스 또는 새로 할당된 List<Byte>로의 임의 길이 출력
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| 모드 | 생성자 | 도메인 분리 | 사용 사례 |
|---|---|---|---|
| 무키 다이제스트 | `Blake3.new()` | 기본 IV | 콘텐츠 주소 지정, 머클 트리, 범용 다이제스트 |
| 키 적용 MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` 플래그 | 인증 태그 |
| 키 유도 | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` 플래그 | 컨텍스트 문자열별 독립 서브키 |

상수: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`, `KEY_LEN = 32`.
저수준 압축 함수는 `compress_reference`로도 노출됩니다.

### 구현 {#backend-dispatch}

`core.hash.crypto.blake3`은 상수 시간 `UInt32` 산술을 사용하여 1024바이트 청크와
균형 부모 병합에 대해 단일 순차 순수 Verum 구현을 실행합니다. 외부 C 또는 SIMD
라이브러리 의존성 없이 VBC 인터프리터와 네이티브 AOT 백엔드 모두에서 동일한 순수
Verum 코드가 실행됩니다.

### 부채널 참고 사항 {#side-channel-notes}

- **MAC 태그 검증:** `blake3_keyed`를 MAC으로 사용할 때는 항상 `==` 대신
  [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)로 태그를 비교하십시오.
- **길이 확장 공격:** SHA-256과 SHA-512는 Merkle–Damgård 해시이므로
  `hash(key || msg)`처럼 오용하면 길이 확장 공격에 취약합니다. 키가 적용된 SHA-2
  인증에는 항상 [`core.mac.hmac`](/ko/docs/stdlib/mac)을 사용하십시오. (SHA-3,
  SHAKE 및 BLAKE3은 구조적으로 길이 확장 공격에 면역입니다.)

## 상태 및 파일 배치 {#status-file-layout}

| 파일 | 상태 | 역할 |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 체크섬 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli 체크섬 (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 및 FNV-1a (32비트 및 64비트, 단발성 및 스트리밍) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32비트 및 128비트 x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 고속 비암호학적 해시 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, `sha512.compress_block` 공유) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, `compress_block` 노출) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (무키, 키 적용, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (레거시 와이어 호환성 전용) |

## 함께 보기 {#see-also}

- [`core.mac`](/ko/docs/stdlib/mac) — 키 기반 HMAC-SHA-{1, 256, 384, 512} 및 Poly1305
- [`core.subtle`](/ko/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` 및 휘발성 제로화
- [`core.security.kdf`](/ko/docs/stdlib/security/kdf) — HKDF, PBKDF2 및 Argon2id 키 유도
- [`core.random`](/ko/docs/stdlib/random) — CSPRNG 및 시드 기반 PRNG 생성기
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) 및 [BLAKE3 명세](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
