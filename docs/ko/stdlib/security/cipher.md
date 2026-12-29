---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: 블록 암호(AES) 및 스트림 암호(ChaCha20) 프리미티브입니다. AEAD 구성 요소가 내부적으로 사용하며, 직접 사용하는 경우는 드뭅니다.
status: partial
status_detail: "Ring 1.5 (byte-primitive). 순수 Verum AES-128/256 및 ChaCha20 구현입니다. core-tests/security/cipher/{aes, chacha20}가 인터프리터에서 통과하며, 단일 블록 AES FIPS 197 벡터는 인터프리터와 AOT 모두에서 통과합니다."
locale: "ko"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "3b57976ab0e9f854"
slug: "/ko/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 대칭 암호 {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — 순수 Verum AES-128/256 블록 암호 및 ChaCha20 스트림 암호**

## 빠른 시작 {#quick-start}

NIST FIPS 197 부록 B 테스트 벡터를 사용하여 단일 16바이트 블록을 암호화하고 복호화합니다(애플리케이션 데이터에는 [`core.security.aead`](/ko/docs/stdlib/security/aead)를 사용하는 것이 좋습니다):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 부록 B 키 및 평문 블록
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // FIPS 197 부록 B 암호문은 0x39, 0x25, 0x84, 0x1d로 시작합니다
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## 두 가지 암호, 모두 AEAD를 통해 사용 {#two-ciphers-both-used-through-aead}

Verum은 서로 다른 *패밀리*에 속하는 두 가지 대칭 암호를 제공합니다:

- **AES** — *블록 암호*입니다. 한 번에 고정 크기 블록(16바이트) 하나를
  암호화하거나 복호화합니다. 블록 암호는 *운영 모드*(CTR, GCM, CBC, ECB 등)로
  감쌀 때에만 유용한 암호화 스킴이 됩니다.
- **ChaCha20** — *스트림 암호*입니다. 평문과 XOR할 키스트림을 생성합니다.
  블록이나 패딩 없이 임의의 길이를 자연스럽게 암호화합니다.

프로덕션 Verum 코드에서는 이들을 직접 사용할 일이 거의 없습니다.
대신 각 암호를 인증기와 결합하여 TLS 1.3 및 QUIC에 필요한 완전한
sealed/opened API를 제공하는 [`aead`](/ko/docs/stdlib/security/aead) 계층을
사용하게 됩니다.

이 모듈이 존재하는 이유는 다음과 같습니다:

1. AEAD 구성에는 깔끔하고 격리되며 감사 가능한 암호 코어가 필요합니다.
   암호를 인증과 분리하면 감사 추적이 더 명확해집니다.
2. 일부 프로토콜은 정당하게 원시 암호를 사용합니다. 예를 들어 QUIC의
   **헤더 보호(header protection)**는 패킷 번호를 마스킹하기 위해 모드 없는
   단일 블록 AES를 사용합니다. 이는 AEAD 계층을 우회하여 `aes.vr` 위에 직접 구축됩니다.
3. 드물게 애플리케이션이 맞춤형 키스트림-XOR 사용(예: 커스텀 스트림 기반
   프로토콜)을 원할 수 있습니다.

애플리케이션 데이터를 암호화하려는 경우라면 **이 페이지를 건너뛰고
[`aead`](/ko/docs/stdlib/security/aead)를 사용하십시오.**

## 내부적으로 어떤 암호를 선택해야 할까요? {#which-cipher-underneath}

선택은 주로 AEAD 계층에 나타납니다:

| AEAD | 기반 암호 | 상수 시간 소프트웨어 동작 |
|---|---|---|
| AES-128-GCM | AES-128 | 테이블 기반 순수 Verum 참조 구현 ([부채널](#side-channels) 참조) |
| AES-256-GCM | AES-256 | 테이블 기반 순수 Verum 참조 구현 (256비트 키) |
| ChaCha20-Poly1305 | ChaCha20 | 순수 소프트웨어에서 자연스럽게 상수 시간(ARX만 사용, 테이블 조회 없음) |

선택 지침:

- 순수 소프트웨어에서 예측 가능한 상수 시간 동작이 필요하거나 다양한
  하드웨어에 배포할 때는 **ChaCha20-Poly1305**를 우선 선택하십시오.
- 프로토콜 호환성 때문에 AES-GCM이 필요하거나(예: TLS 1.3 / QUIC 스위트)
  256비트 키 여유분이 필수인 경우 **AES-128-GCM** 또는 **AES-256-GCM**을
  사용하십시오.

---

## AES — `core.security.cipher.aes` {#aes}

### AES란 무엇인가요? {#what-is-aes}

AES(Advanced Encryption Standard)는 세계에서 가장 널리 배포된 대칭
암호입니다(NIST FIPS 197, 2001). 블록 크기는 128비트, 키 크기는
128/192/256비트입니다. Verum은 128비트와 256비트를 지원하며,
AES-192는 현대 프로토콜에서 협상되지 않으므로 의도적으로 제외되었습니다.

AES 자체만으로는 암호화 스킴이 아니라 의사난수 치환(PRP)입니다.
16바이트 블록과 키를 주면 변환된 16바이트 블록을 돌려줍니다. 더 긴 데이터를
암호화하려면 **운영 모드**와 결합해야 합니다. AEAD에는 CTR/GCM을, 레거시
상호 운용에는 CBC를, 드문 특수 용도(QUIC 헤더 보호)에는 단일 블록 ECB만
사용합니다.

### API {#api}

```verum
mount core.security.cipher.aes.{
    // 고정 상수
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — 라운드 수
    AES128_NK,                   // 4  — u32 워드 단위 키 길이
    AES128_RK_WORDS,             // 44 — 전체 라운드 키 u32 워드 수

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // 타입이 지정된 키 및 라운드 키 상태
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // 연산
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### 개념 — 라운드 키, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES는 각 16바이트 블록을 다음 단계로 처리합니다:

1. **초기 키 덧셈** (라운드 키 0과 블록을 XOR).
2. 여러 번의 **전체 라운드** (AES-128은 9회, AES-256은 13회) — 각 라운드는
   다음으로 구성됩니다:
   - **SubBytes** — 고정된 256개 항목의 S-box를 통해 각 바이트를 치환합니다.
   - **ShiftRows** — 상태 행렬에서 바이트 위치를 회전합니다.
   - **MixColumns** — 각 열에 GF(2^8) 상의 고정 다항식을 곱합니다.
     모든 바이트를 열 전체에 확산시킵니다.
   - **AddRoundKey** — 다음 라운드 키와 XOR합니다.
3. MixColumns를 제외한 전체 라운드와 동일한 **최종 라운드**.

라운드 키 시퀀스(AES-128은 44개의 `UInt32`, AES-256은 60개)는
`RoundKeys128.expand` 또는 `RoundKeys256.expand`를 통해 암호 키로부터 한 번
확장됩니다. 이를 저장해 두면 블록 연산마다 키를 다시 유도하는 과정을 건너뛸 수 있습니다.

### 빠른 예제 — 단일 블록 암호화 {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — 표준 AES-128 테스트 벡터.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### 단일 블록 복호화 (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block`과 `aes256_decrypt_block`은 확장된 **동일한**
`RoundKeys128` / `RoundKeys256` 스케줄을 역라운드 순서로 순회하면서
FIPS 197 §5.3 역암호(`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`)를 구현하므로, 호출자가 별도의 복호화 키 스케줄을 만들 필요가
없습니다.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

AES-GCM과 같은 현대적 AEAD 모드는 카운터 모드 기반이므로 암호화와 복호화
모두에 `aes128_encrypt_block` / `aes256_encrypt_block`만 호출합니다.
역블록 함수는 블록 모드 프로토콜과 상호 운용하는 호출자를 위해 존재하며,
애플리케이션 데이터에는 항상 [`core.security.aead`](/ko/docs/stdlib/security/aead)를
사용하십시오.

### 왜 AES-192가 없나요? {#why-no-aes-192}

AES-192는 프로토콜에서 거의 쓰이지 않는 어색한 키 크기(24바이트)를 대가로
AES-128과 AES-256 사이의 보안성을 제공합니다. TLS 1.3과 QUIC 모두 AES-192를
협상하지 않습니다. 이를 제외함으로써 감사 표면을 더 작게 유지합니다.

### 알고리즘 심층 분석 — 전문가용 {#algorithm-deep-dive-for-professionals}

#### 키 확장 (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

AES-128의 경우 (Nk = 4, Nr = 10, 총 `Nk × (Nr+1) = 44`개의 u32 워드):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

AES-256의 경우 (Nk = 8, Nr = 14, 총 `4 * 15 = 60` 워드) 루프는 사양에 맞추어
`if i mod Nk == 4: temp = SubWord(temp)`도 수행합니다. 4워드마다 추가되는
이 SubWord는 더 긴 키 스케줄을 보완합니다.

Verum의 `RoundKeys128.expand`와 `RoundKeys256.expand`는 이를 직접 번역한
구현입니다.

#### 라운드 함수 (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

정방향 라운드는 256바이트 정방향 S-box(`SBOX`)를 통해 16개 상태 바이트를
읽고, ShiftRows 열 인덱스를 직접 매핑한 뒤, MixColumns를 적용하고,
라운드 키를 XOR합니다.

**MixColumns**는 각 열에 GF(2^8) 상의 `{03}x^3 + {01}x^2 + {01}x + {02}`를
곱합니다. `xtime` 헬퍼는 `{02}` 곱셈(감약 다항식 `{1b}`를 사용한 왼쪽 시프트)을
구현하며, `xtime(x) ^ x`는 `{03}x`를 계산합니다. 역방향 라운드는 `INV_SBOX`를
사용하고 `xtime`을 합성하여 `InvMixColumns`를 위한 GF(2^8) 승수 `{09}`,
`{0b}`, `{0d}`, `{0e}`를 구성합니다.

#### 체(Field) 산술 {#field-arithmetic}

GF(2^8) 원소는 `Byte`(부호 없는 8비트)로 표현됩니다. AES의 감약 다항식은
`x^8 + x^4 + x^3 + x + 1`(9비트 값으로 `0x11b`)입니다. `xtime`은 왼쪽으로
1비트 시프트하고, 8비트로 마스킹하며, 최상위 비트(`b & 0x80`)를 검사하여
설정되어 있으면 조건부로 `0x1B`를 XOR합니다.

### 부채널 {#side-channels}

`core/security/cipher/aes.vr`은 256바이트 조회 테이블(`SBOX` 및
`INV_SBOX`)과 `xtime`의 데이터 의존 분기를 사용하는 순수 Verum 참조 구현을
제공합니다. **256바이트 S-box에 대한 테이블 조회는 공유 하드웨어에서
캐시 타이밍 공격에 취약합니다** — 동일한 물리 CPU에 함께 배치된 공격자가
캐시 라인 접근을 관찰하여 키 바이트를 통계적으로 복구할 수 있습니다.
하드웨어 AES-NI / ARMv8 Crypto Extension 대체는 순수 Verum 참조 모듈에
포함되어 있지 않습니다.

하드웨어 AES 명령어가 없는 공유 또는 비신뢰 하드웨어에서 상수 시간
소프트웨어 실행이 필요한 경우, 상수 시간 ARX 연산만 사용하는
**ChaCha20**([`core.security.aead.chacha20_poly1305`](/ko/docs/stdlib/security/aead#chacha20-poly1305)
경유)을 우선 사용하십시오.

### 테스트 벡터 — FIPS 197 Appendix C {#test-vectors-fips-197-appendix-c}

단일 블록 AES-128(FIPS 197 Appendix C.1) 및 AES-256(Appendix C.3)
암호화/복호화 왕복 벡터는 인터프리터와 AOT 실행 모두에서
공개된 FIPS 197 출력과 일치합니다.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ChaCha20이란 무엇인가요? {#what-is-chacha20}

ChaCha20은 Daniel J. Bernstein이 설계하고
[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)로 표준화된 스트림
암호입니다. 주요 특징은 다음과 같습니다:

- 256비트 키, 96비트 논스(IETF 배리언트), 32비트 카운터.
- (키, 카운터, 논스)당 64바이트 키스트림 블록을 생성합니다.
- 암호화 = 평문 XOR 키스트림. 복호화도 동일합니다.
- **소프트웨어에서 자연스럽게 상수 시간입니다.** 테이블도 없고 데이터 의존적
  분기도 없습니다. 오직 32비트 워드에 대한 ADD / XOR / ROT 연산만 사용합니다.

다음 경우에 우선적으로 선택됩니다:

- AES 하드웨어가 없는 플랫폼(모바일, 임베디드, 구형 CPU).
- 예측 가능한 상수 시간 소프트웨어 실행이 중요한 상황.
- TLS 1.3의 `TLS_CHACHA20_POLY1305_SHA256` 암호 스위트.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### 빠른 예제 — 원시 키스트림 {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### 빠른 예제 — 메시지 암호화 및 복호화 {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // RFC 8439에 따라 counter=1
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // 복호화도 동일함 — XOR은 자기 자신의 역연산임
    xor_stream(key, nonce, ct.as_slice())
}
```

### 카운터 시작 값 {#counter-starting-value}

- 카운터 **0**은 ChaCha20-Poly1305 AEAD에서 일회용 Poly1305 키를
  유도하기 위해 예약되어 있습니다.
- 카운터 **1**은 본문 암호화가 시작되는 위치입니다.

AEAD 외부에서 원시 ChaCha20을 사용하는 경우, 전체 키스트림이 필요하면
`counter = 0`에서 시작하고, 상호 운용을 위해 RFC 8439 관례를 따른다면
`counter = 1`에서 시작하십시오.

### 알고리즘 — 전문가용 {#algorithm-for-professionals}

#### 상태 행렬 (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20은 `UInt32`의 4×4 행렬 위에서 동작합니다:

```
row 0:  c   c   c   c       리틀 엔디안 상수 "expand 32-byte k"
row 1:  k0  k1  k2  k3      키 워드 0..4
row 2:  k4  k5  k6  k7      키 워드 4..8
row 3:  n0  n1  n2  n3      n0 = 카운터, n1..n3 = 논스
```

#### 쿼터 라운드(Quarter-round) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

한 번의 더블 라운드(double-round)는 다음에 쿼터 라운드를 적용합니다:

- 네 개의 열 쿼텟(column-quartets): (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- 네 개의 대각 쿼텟(diagonal-quartets): (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

총 20라운드(= 열 10회 + 대각 10회)입니다. 라운드가 끝난 후 초기 상태를
다시 더하고(래핑 32비트 덧셈) 리틀 엔디안으로 직렬화하여 64바이트를 얻습니다.

#### 카운터와 논스 전개 {#counter-and-nonce-evolution}

블록마다 `counter`가 1씩 증가(래핑)하며, TLS 및 QUIC 같은 호출자는
동일한 키/논스 쌍 아래에서 카운터가 래핑되지 않도록 논스당 최대 평문 크기를
2^32 × 64바이트로 제한합니다. 논스는 전체 메시지 동안 고정된 상태로 유지됩니다.

### ChaCha20 부채널 프로필 {#chacha20-side-channel-profile}

ChaCha20은 소프트웨어에서 본질적으로 상수 시간입니다 — 테이블 조회도 없고
비밀에 대한 분기도 없습니다. `core/security/cipher/chacha20.vr`은 순수하게
32비트 래핑 덧셈, XOR, 비트 회전만으로 라운드를 구현하여 특수 하드웨어
없이도 순수 Verum에서 상수 시간 실행을 유지합니다.

### 테스트 벡터 — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 블록 암호화 및 복호화 코어 |
| `core/security/cipher/chacha20.vr` | ChaCha20 블록 + XOR 스트림 |

## 관련 모듈 {#related-modules}

- [`core.security.aead.aes_gcm`](/ko/docs/stdlib/security/aead#aes-gcm)
  — 인증이 포함된 GCM 모드의 AES.
- [`core.security.aead.chacha20_poly1305`](/ko/docs/stdlib/security/aead#chacha20-poly1305)
  — Poly1305와 결합된 ChaCha20.
- [`core.mac.poly1305`](/ko/docs/stdlib/mac#poly1305)
  — AEAD에서 ChaCha20과 짝을 이루는 일회용 인증기.

## 참고 자료 {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 사양
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — AES 설계 도서.
