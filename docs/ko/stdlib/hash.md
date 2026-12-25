---
sidebar_position: 6
title: "hash — 보장 수준별로 분류된 다이제스트"
description: "checksum / fast / crypto / legacy. 네 가지는 서로 대체할 수 없으며, mount 구문이 사용자가 의존하는 보장을 명시합니다."
status: unverified
locale: "ko"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/ko/docs/stdlib/hash"
---

# `core.hash` — 제공하는 보장 수준별로 분류된 해시 함수 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

해시 함수는 필요한 속성에 따라 선택해야 하며, 아래의 네 가지 속성은 서로 대체할 수 **없습니다**. 이 모듈은 알고리즘 계열이나 시대가 아니라 보장 수준별로 분리되어 있으므로, 호출 지점의 `mount` 줄만 보아도 호출자가 무엇에 의존하는지 드러나며 잘못된 선택은 파일을 열지 않고도 리뷰 단계에서 바로 확인할 수 있습니다.

| 모듈 | 보장 | 적합한 용도 | 절대 사용하지 말아야 할 용도 |
|---|---|---|---|
| `core.hash.checksum` | 우발적(ACCIDENTAL) 손상 탐지 | 노이즈에 대비한 전송/저장 무결성 | 공격자가 접촉할 수 있는 모든 대상 |
| `core.hash.fast` | 빠르고 고르게 분포되는 비암호학적(NON-cryptographic) 해시 | 해시 테이블, 스케치, 샤딩, 캐시 키 | 콘텐츠 주소 지정, 중복 제거, 서명 |
| `core.hash.crypto` | 충돌 저항성 및 역상 저항성 | 커밋먼트, 서명, 키 스케줄, 콘텐츠 주소 지정 | — |
| `core.hash.legacy` | 설계상 암호학적이나 실제로는 깨진(BROKEN) 해시 | 전송 프로토콜이 해당 바이트를 강제하는 경우에만 사용 | 모든 보안 속성 |

키 기반 인증은 해시가 아닙니다 — [`core.mac`](/ko/docs/stdlib/mac)을 참조하십시오.

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

체크섬은 비트 반전, 잘린 쓰기 및 불량 섹터를 탐지합니다. 보안 속성은 전혀 제공하지 않습니다. 동일한 CRC를 갖는 두 번째 입력을 만들어 내는 것은 공격이 아니라 단순한 선형대수 문제입니다. 적이 '노이즈'일 때 사용하십시오.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

빠르고 키가 없으며 비암호학적입니다. 해시 테이블, 카디널리티 스케치, 샤딩 및 캐시 키를 위한 올바른 기본 선택입니다.

**유일한 위험 요소:** 이 해시들은 키가 없고 내부 구조가 공개되어 있으므로, 입력을 선택할 수 있는 공격자는 충돌을 계산해 해시 테이블을 리스트 수준으로 저하시킬 수 있습니다(알고리즘 복잡도 서비스 거부 공격). 입력이 신뢰 경계를 넘는 경우에는 [`core.mac.hmac`](/ko/docs/stdlib/mac)으로 해시에 키를 적용하거나 [`core.random.secure`](/ko/docs/stdlib/random)에서 스케치 시드를 가져오십시오.

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

여기에는 자유로운 선택의 여지가 없습니다. SHA-1의 충돌 저항성은 완전히 깨졌습니다(2017년 SHAttered; 2020년 이후 선택 접두사 충돌 공격). 역상 저항성은 여전히 유지되므로 RFC 6455가 이를 계속 사용할 수 있는 것입니다. WebSocket accept-key는 다이제스트로부터 어떠한 보안 속성도 도출하지 않는 핸드셰이크 에코(echo)일 뿐입니다. 서명, 인증서, 커밋먼트 또는 중복 제거에는 절대 SHA-1을 사용하지 마십시오.

## `core.hash.crypto` — 충돌 저항 다이제스트 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 검증은 백엔드에 따라 다릅니다"}

macOS arm64에서 일반 인터프리터 `Sha256.digest` 호출은 한 블록에 걸친 기지 답안(known-answer) 입력에 대해 완료되며 모든 예상 다이제스트 바이트와 일치합니다. 이는 추론된 `UInt64.to_be_bytes()` 길이 변환을 포함하여 [`Sha256` 구현](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr)의 업데이트, 압축, 패딩 및 최종화 과정을 검증합니다.

이 결과는 전체 알고리즘 적합성, 다른 해시 구현 또는 네이티브 다이제스트 실행을 입증하지는 않습니다. 네이티브 배열 소비자는 여전히 [저장소 및 제어 흐름 제한](/ko/docs/architecture/codegen#storage-of-array-call-results)을 따릅니다. 집중적인 LLVM/JIT 변환 검사는 완전한 AOT 다이제스트 프로그램을 검증하지 않습니다. 각 알고리즘과 백엔드마다 별도의 검증이 필요합니다.

:::

세 가지 해시 계열이 일급 프리미티브로 제공됩니다.

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. TLS 1.3 기본값, 서명 생태계 및 표준 전송 다이제스트입니다.
* **SHA-3 & SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] 스펀지(`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). 양자 내성 스킴(ML-KEM, ML-DSA, SLH-DSA) 및 XOF(확장 출력 함수) 워크로드에서 사용됩니다.
* **BLAKE3** (`blake3`) — 세 가지 모드(무키 / 키 적용 / 컨텍스트 바인딩 KDF)와 확장 가능 출력 XOF 모드를 갖춘 현대적인 고속 해시입니다. 콘텐츠 주소 지정, 현대적 머클 커밋먼트 및 고속 스트리밍의 기본 선택입니다.

| 배리언트 | 블록 / 레이트 크기 | 출력 크기 | 주요 용도 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 기본값, 대부분의 서명, 체크섬, Rekor v1 항목 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` 스위트, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 내부 해시, HKDF-SHA512, 넓은 출력 배리언트 |
| SHA3-256 | 136 B (레이트) | 32 B | FIPS 202 스펀지 다이제스트, 양자 내성 키 스케줄 |
| SHA3-512 | 72 B (레이트) | 64 B | FIPS 202 넓은 스펀지 다이제스트 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (레이트) | 임의 길이 (XOF) | ML-KEM / ML-DSA 행렬 및 시드 확장 |
| BLAKE3 | 64 B | 32 B (기본) / 임의 길이 (XOF) | 콘텐츠 주소 지정, IPFS CIDv1, 머클 커밋먼트, 고속 스트리밍 |

세 계열 모두 — SHA-2(`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE(`sha3`), 그리고 BLAKE3(`blake3`) — 외부 C 의존성이나 별도의 호스트 암호화 내장 디스패치 없이, 분기 없는 상수 시간 정수 연산을 사용하는 순수 Verum으로 구현되어 있습니다.

## API 구성 {#api-surface}

### 타입 + 생성자 {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// 스트리밍 상태
let mut s: Sha256 = Sha256.new();

// 원샷
let digest: [Byte; 32] = Sha256.digest(data);
```

### 스트리밍 연산 {#streaming-operations}

바이트를 공급하려면 `update`를 사용하고, 스트리밍 상태를 소비해 결과를 얻으려면 `finalize`를 사용하십시오. SHA-256의 경우 `fork()`는 체이닝 워드, 바이트 카운트 및 부분 블록을 복사합니다. 여러 메시지가 동일한 접두사를 공유할 때, 접두사를 한 번만 흡수하고 각 접미사를 추가하기 전에 포크할 수 있습니다. 한 분기를 최종화해도 다른 분기는 계속 사용할 수 있습니다. 기지 답안 프로그램은 블록 내부에서 포크한 후 양쪽 다이제스트를 모두 확인합니다. [SHA-256 fork 테스트](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### 크기 상수 {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (SHA-512에서 상속)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### 저수준 압축 프리미티브 (SHA-512) {#low-level-compression-primitive-sha-512}

SHA-384, SHA-512/256 및 압축 함수를 공유하는 기타 모든 SHA-512 기반 스킴을 위해 공개되어 있습니다.

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## 기본 사용법 {#basic-usage}

### 원샷(One-shot) 해시 {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### 스트리밍(대용량 입력용) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### 더 넓은 출력을 위한 SHA-512 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // 256비트 하위 키 두 개를 유도하기 위해 512비트 키가 필요한 경우.
    Sha512.digest(&concat(password, salt))
}
```

## 알고리즘 세부 사항 {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- 512비트(64바이트) 블록을 처리합니다.
- 블록당 64라운드입니다.
- 8개의 32비트 작업 레지스터(H[0..8])를 사용합니다.
- 최종 다이제스트에 대해 빅 엔디안 직렬화를 수행합니다.
- 초기 H 값 — 처음 8개 소수(2..19)의 제곱근 소수부 상위 32비트.
- 라운드 상수 K[0..64] — 처음 64개 소수의 세제곱근 소수부 상위 32비트.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- 1024비트(128바이트) 블록을 처리합니다.
- 블록당 80라운드입니다.
- 8개의 64비트 작업 레지스터를 사용합니다.
- 패딩에 128비트 길이 필드를 사용합니다(스트림 상태의 `length_hi` + `length_lo`에 걸친 자리올림 전파).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

SHA-512와 동일한 압축을 사용하며 다음 두 가지만 다릅니다.

- 초기 H 값(FIPS §5.3.4, 소수 23..53의 제곱근 소수부에서 추출).
- 최종 출력이 H[0..6]으로 잘립니다(384비트 = 48바이트).

따라서 `sha384.vr` 모듈은 `sha512.compress_block`을 직접 재사용하는 얇은 스트리밍 래퍼입니다.

## 테스트 벡터 {#test-vectors}

아래 표는 구현을 점검하기 위한 표준 예상 출력을 제공합니다. 모든 배리언트와 백엔드가 완전한 FIPS 또는 NIST CAVP 적합성 테스트를 통과했음을 입증하지는 않습니다.

| 입력 | SHA-256 출력 (hex) |
|---|---|
| `""` (빈 문자열) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

VCS 검증 기록: `vcs/specs/L1-core/security/sha2_kat.vr`(형태 검증) 및 `L1-core/security/run/` 하위의 CAVP 기반 실행(바이트 단위 정확성 검증).

---

## SHA-3 및 SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3`은 고정 길이 다이제스트(`Sha3_256`, `Sha3_512`)와 확장 가능 출력 함수(`Shake128`, `Shake256`)를 위해 순수 Verum으로 Keccak-f[1600] 스펀지를 구현합니다. 각 해셔는 스트리밍 `update` / `update_byte`와 `fork()`를 통한 접두사 공유를 지원합니다.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// 원샷 고정 길이 다이제스트
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// 스트리밍 SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// SHAKE256을 통한 확장 가능 출력(XOF)
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

레이트(rate) 및 출력 상수: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32), `SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168), `SHAKE256_RATE` (136). 스퀴즈(squeeze)한 후에 `Shake128` 또는 `Shake256` 인스턴스에서 `update`나 `update_byte`를 호출하면 패닉이 발생합니다.

---

## BLAKE3 {#blake3}

BLAKE3(O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)는 현대적인 고속 해시입니다. 단일 프리미티브로 세 가지 모드를 제공하며, 병렬화 가능한 트리 구조 압축과 임의 출력 길이를 위한 선택적 XOF를 지원합니다.

### SHA-2 대신 BLAKE3를 선택해야 하는 경우 {#when-to-choose-blake3-over-sha-2}

| 속성 | BLAKE3 | SHA-2 |
|---|---|---|
| 처리량 (최신 x86 + AVX-512) | 2–4 GiB/s/코어 | 0.5–1.5 GiB/s/코어 (SHA-NI 사용 시) |
| 처리량 (ARM NEON) | 1–2 GiB/s/코어 | ~1 GiB/s/코어 |
| 트리 구조 (병렬 처리 가능) | ✓ | ✗ |
| 키 적용 해시 모드 (HMAC 대체) | ✓ | HMAC 래퍼 필요 |
| 컨텍스트 바인딩 KDF | ✓ (`derive_key`) | HKDF 래퍼 필요 |
| 확장 가능 출력 (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 암호 스위트 ID | ✗ | ✓ |

콘텐츠 주소 지정, 현대적 머클 커밋먼트 및 고속 스트리밍에는 BLAKE3를 사용하십시오. FIPS / NIST / TLS 1.3이 의무화하는 경우에는 SHA-2를 사용하십시오.

### API 구성 {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 원샷 무키 해시.
let h: [Byte; 32] = blake3(b"hello world");

// 키 적용 해시(MAC 모드) — HMAC-BLAKE2를 대체합니다.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 컨텍스트 바인딩 KDF — 용도 태그별로 독립적인 하위 키를 생성합니다.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// 스트리밍.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — 임의 길이 출력.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### 세 가지 모드 — 도메인 분리 {#three-modes-domain-separation}

세 가지 모드는 단일 압축 함수를 공유하며 IV에 혼합되는 **플래그 바이트**만 다릅니다.

| 모드 | 생성자 | 도메인 플래그 | 사용 사례 |
|---|---|---|---|
| 무키 해시 | `Blake3.new()` | (없음) | 콘텐츠 주소 지정, 범용 다이제스트 |
| 키 적용 해시 | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; HMAC-BLAKE2 대체 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; BLAKE3 고정 스킴에서 HKDF 대체 |

플래그 바이트 분리는 모든 입력에 대해 `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)`가 성립함을 보장하므로, 주어진 키에 대해 잘못된 모드를 사용하는 경우를 구조적으로 탐지할 수 있습니다.

### 트리 구조 {#tree-structure}

입력은 1024바이트 **청크(chunk)**로 분할됩니다. 각 청크는 압축 함수를 통해 16 × 64바이트 블록을 처리하여 32바이트 청크-CV(chaining value)를 생성합니다. 인접한 청크-CV들은 **부모 압축(parent compression)** 호출을 통해 쌍으로 병합되어 부모-CV가 되며, 트리는 Bao 스타일의 정규 레이아웃으로 균형을 이룹니다. `finalize`는 오른쪽 가장자리를 따라가며 32바이트 루트 다이제스트(또는 XOF 모드에서는 무한히 긴 스트림)를 생성합니다.

트리는 *병렬화 가능(parallelisable)*합니다. 독립적인 청크들을 병렬로 압축할 수 있고, 병합 패스는 로그 시간의 폴드(fold)로 동작합니다.

### 구현 {#backend-dispatch}

`core.hash.crypto.blake3`은 블록 압축, 청크 체이닝, 부모 병합 및 XOF 출력 추출에 단일 순수 Verum 구현(`compress`)을 사용합니다. `verum.crypto.blake3_*` 내장 연산이나 외부 C/SIMD 라이브러리로 디스패치하지 않습니다.

전체 BLAKE3 트리와 7라운드 압축 함수는 상수 시간 `UInt32` 연산으로 순차 실행되므로, VBC(Verum 바이트코드) 인터프리터와 네이티브 AOT 백엔드 모두에서 동일한 순수 Verum 코드가 실행됩니다.

### 상수 {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### 상수 시간 / 부채널 {#constant-time-side-channels}

BLAKE3의 압축은 설계상 비밀 데이터에 의존하는 분기와 메모리 접근이 없습니다(모든 혼합 연산이 UInt32 산술 연산으로만 수행됨). 구현은 이 속성을 준수하며, BLAKE3를 MAC(`keyed_hash`)으로 사용할 때는 *출력 비교* 지점에 `core.subtle.constant_time_eq`를 함께 사용하십시오.

### 참고 문헌 {#reference}

* BLAKE3 명세서, "BLAKE3: one function, fast everywhere", O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (정보 제공용).

## 성능 {#performance}

SHA-2, SHA-3/SHAKE 및 BLAKE3는 외부 C 라이브러리나 하드웨어 암호화 라이브러리 없이 순수 Verum 구현을 통해 실행됩니다. 대표적인 순수 Verum 기준 처리량은 다음과 같습니다.

| 플랫폼 | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

메모리에 여유 있게 들어가지 않는 입력에는 스트리밍 `update`를 사용하십시오. 원샷 `digest` 편의 함수는 입력 슬라이스 외에 추가 버퍼를 전혀 할당하지 않습니다.

## 부채널 참고 사항 {#side-channel-notes}

- **타이밍 안전성.** 참조 구현은 입력 바이트에 대해 분기가 없습니다. 라운드 루프는 고정된 반복 횟수를 가지며, 비밀 데이터로 인덱싱되는 테이블 조회가 없습니다(모든 연산이 비트 연산과 고정 인덱스 H[] / K[] 접근으로 이루어짐).

- **길이 확장 공격(Length-extension).** SHA-256과 SHA-512는 머클-담고르(Merkle-Damgård) 해시이므로 키 적용 MAC(`hash(key || message)`)으로 직접 사용할 경우 길이 확장 공격에 취약합니다. 이는 해시의 결함이 아니라 프로토콜 오류입니다. 인증에는 항상 길이 확장 공격에 내성을 갖도록 설계된 [`core.mac.hmac`](/ko/docs/stdlib/mac)을 사용하십시오.

- **충돌 저항성.** SHA-256은 여전히 암호학적으로 충돌 저항성을 갖추고 있으며, 공개된 역상 및 제2역상 공격도 여전히 불가능한 수준입니다. SHA-1은 서명 용도로는 사용이 중단되었으나, 이를 요구하는 프로토콜(Git SHA-1, TOTP의 레거시 HMAC-SHA1 등)을 위해 `core.hash.legacy.sha1`에 남아 있습니다.

## 다른 모듈과의 관계 {#relation-to-other-modules}

- [`core.mac.hmac`](/ko/docs/stdlib/mac)은 압축 함수로 SHA-2를 사용합니다.
- [`core.security.kdf.hkdf`](/ko/docs/stdlib/security/kdf)는 HMAC-SHA-{256, 384, 512}를 기반으로 합니다.
- [`core.net.tls`](/ko/docs/stdlib/net/tls/)는 TLS 1.3 키 스케줄과 트랜스크립트 해시에서 SHA-256/SHA-384를 사용합니다.

## 파일 구조 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — 비암호학적 체크섬 |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — 비암호학적 체크섬 |
| `core/hash/fast/fnv.vr` | FNV-1 및 FNV-1a (32비트 및 64비트) — 고속 비암호학적 해시 |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32비트 및 128비트) — 고속 비암호학적 해시 |
| `core/hash/fast/xxhash.vr` | XXH64 — 고속 비암호학적 해시 |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, `sha512.compress_block` 공유) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, `compress_block` 공개) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (무키 다이제스트, 키 적용 MAC, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (레거시 전송 호환성 전용) |

모듈 우산 파일은 `core/hash/mod.vr`과 `core/hash/{checksum,fast,crypto,legacy}/mod.vr`에 위치합니다.

## `crc32` — 비암호학적 체크섬 {#crc32-non-cryptographic-checksum}

바이트 지향 다이제스트이기 때문에 SHA-2 계열과 함께 패키징되었지만, **이것은 암호학적 해시가 아닙니다** — 공격자는 원하는 어떤 대상 체크섬도 손쉽게 재현할 수 있습니다. 무결성 검사가 위변조 방지(tamper-resistant)를 보장해야 한다면 SHA-256이나 HMAC을 사용하십시오.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// 원샷
let digest: UInt32 = crc32(b"hello world");

// 스트리밍
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

반전된 입력, 반전된 출력, 사전 XOR `0xFFFFFFFF`, 최종 XOR `0xFFFFFFFF`를 사용하는 표준 IEEE 802.3 / RFC 1952 (gzip) 다항식 `0xEDB88320`을 따릅니다. zlib의 `crc32`, `crc32` CLI, Python의 `binascii.crc32`, Rust의 `crc32fast.hash`와 일치합니다.

## `crc32c` — Castagnoli 다항식 {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

반전된 다항식 `0x82F63B78`(Castagnoli)을 사용합니다. 27..127비트 페이로드에서 CRC-32/IEEE보다 더 나은 오류 탐지 특성을 제공합니다(Koopman & Chakravarty 2004). SCTP(RFC 4960 §6.8), iSCSI 데이터 다이제스트(RFC 7143 §10.4.3), ext4/btrfs/f2fs/XFS 파일 시스템, Google Cloud Storage 객체 체크섬에서 사용됩니다. SSE4.2 / ARMv8 CRC32C 하드웨어 명령어는 후속 내장 연산을 통해 약 10배 가속할 수 있습니다.

## `xxhash` — XXH64 고속 비암호학적 해시 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet의 XXH64입니다. 비암호학적 해시 속도의 최강자로, 순수 Verum에서 ~3 GB/s를 달성합니다(32바이트 이상 입력에는 4-레인 병렬 누산기, 더 작은 입력에는 seed + PRIME64_5, 최종 3라운드 눈사태 효과). `update` / `finalize` 경로가 꼬리 부분을 동일하게 버퍼링하므로 스트리밍 출력은 항상 원샷 출력과 같습니다.

Facebook RocksDB 블롭 파일 무결성, LZ4 프레임 형식 콘텐츠 체크섬, ClickHouse 분석 칼럼 해싱, Redis rax, Ceph에서 사용됩니다. **암호학적 해시가 아니므로** 적대적 입력에 의해 쉽게 충돌이 발생합니다.

## `murmur3` — MurmurHash3 (32비트 + 128비트) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Cassandra Murmur3Partitioner, Guava `Hashing.murmur3_*`, Apache Spark 파티셔닝, Apache Commons Codec, Rust `fastmurmur3`와 와이어 호환됩니다. 해시 테이블용 32비트와 대규모 환경에서 생일 충돌(birthday collision)이 중요한 경우를 위한 128비트(x64 배리언트)의 두 가지 배리언트를 제공합니다.

XXH64와 동일하게 "암호학적 해시가 아님"이라는 주의사항이 적용됩니다 — 파티션 키, BloomFilter 지문, 중복 제거 지문 용도로만 사용하십시오. 신뢰할 수 없는 피어를 상대할 때는 SHA-256이나 HMAC을 사용하십시오.

## `fnv` — FNV-1 및 FNV-1a (32비트 + 64비트) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

조회 테이블이 없고 시작 오버헤드가 최소화되어 짧은 키와 콤팩트한 대상에 적합한 Fowler–Noll–Vo 비암호학적 해시입니다. 전송 형식이 FNV-1을 명시적으로 요구하지 않는 한, `fnv1_*`보다 `fnv1a_*`(XOR 후 곱셈)를 우선 사용하십시오.

## 참고 자료 {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — 정보 제공용 SHA-2
- [NIST CAVP 테스트 벡터](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
