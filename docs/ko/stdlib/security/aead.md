---
sidebar_position: 6
title: "aead — AEAD 암호 (AES-GCM, ChaCha20-Poly1305)"
description: "연관 데이터를 포함한 인증 암호화(AEAD). AES-128/256-GCM 및 ChaCha20-Poly1305. TLS 1.3 및 QUIC에서 사용하는 AEAD 계층입니다."
status: unverified
status_detail: "Ring 1.5 (바이트 프리미티브). 순수 Verum AES-GCM 및 ChaCha20-Poly1305 구현입니다. 스위트는 적합성 인벤토리에서 아직 미검증(unverified) 상태이며, 인터프리터 기지 답안(known-answer) 테스트는 통과하는 반면 네이티브 AOT는 패킹된 바이트 배열 필드 로어링 제한을 공유합니다."
locale: "ko"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/ko/docs/stdlib/security/aead"
---

# `core.security.aead` — 인증 암호화 {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — 순수 Verum 연관 데이터 포함 인증 암호화**

## 빠른 시작 {#quick-start}

`chacha20_poly1305_seal` / `chacha20_poly1305_open`으로 메시지를 봉인(seal)하고 개봉(open)하며, 연관 데이터(AAD)를 변조할 경우 인증이 실패하는지 확인합니다:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // AAD를 변조하면 인증이 깔끔하게 실패합니다
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## AEAD란 무엇이며 왜 중요한가요? {#what-is-aead-and-why-does-it-matter}

**AEAD**는 **A**uthenticated **E**ncryption with **A**ssociated **D**ata(연관 데이터를 포함한 인증 암호화)의 약자입니다. 이는 전송 중에 변조될 수 있는 데이터를 암호화하기 위한 현대적이고 *필수적인* 방식입니다.

AEAD 스킴은 한 번의 호출로 세 가지 작업을 수행합니다:

1. 공유 키와 고유 논스(nonce)를 사용하여 평문(plaintext)을 암호문(ciphertext)으로 **암호화**합니다.
2. 암호문을 **인증**합니다 — 수신자가 확인하는 짧은 태그(16바이트)를 생성합니다.
3. **연관 데이터(AAD)를 인증**합니다 — 암호화되지는 *않지만* 태그의 보호 대상에는 *포함되는* 추가 바이트입니다(패킷 헤더, 라우팅 메타데이터 등).

전송 중에 암호문이나 AAD가 수정되었다면 복호화는 `TagMismatch` 오류와 함께 깔끔하게 실패하며 평문은 절대 노출되지 않습니다. 이를 통해 다음과 같은 전체 공격 유형을 차단할 수 있습니다:

- 암호문에서의 **비트 플리핑(bit-flipping)** 공격(고전적인 CTR 모드 공격).
- **패딩 오라클(padding-oracle)** 공격(고전적인 CBC 모드 공격).
- 일반적인 **선택 암호문(chosen-ciphertext)** 공격.

TLS 1.3(RFC 8446)은 AEAD를 필수 요구합니다. QUIC(RFC 9001)도 AEAD를 필수 요구합니다. TLS 1.2의 오래된 "encrypt-then-MAC" CBC 암호 스위트는 많은 구현체에서 MAC 검증을 미묘하게 잘못 처리했던 사후 부착형 AEAD였기 때문에 폐기되었습니다.

저장되거나 전송될 데이터를 암호화한다면 AEAD를 사용하십시오. 원시 AES + 원시 HMAC을 조합하지 마십시오. CBC + HMAC-then-encrypt도 사용하지 마십시오. 언제나 AEAD를 사용하십시오.

## 두 가지 AEAD, 하나의 API 형태 {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                     AEAD API (두 방식 모두 동일한 형태)          │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  순수 Verum        │              │  순수 Verum (ARX)        │
   │  TLS/QUIC 기본값   │              │  상수 시간 소프트웨어    │
   └────────────────────┘              └──────────────────────────┘
```

두 AEAD 모두 동일한 `encrypt(iv, aad, plaintext, &mut ct, &mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` 계약을 노출하며, AES-GCM은 `Result<(), GcmError>`를, ChaCha20-Poly1305는 `Result<(), AeadError>`를 반환합니다.

## 어떤 AEAD를 사용해야 하나요? {#which-aead-should-i-use}

| 시나리오 | 권장 사항 |
|---|---|
| AES-NI가 있는 서버에서 대량 암호화 | AES-128-GCM 또는 AES-256-GCM |
| 배터리에 민감한 모바일 클라이언트 | ChaCha20-Poly1305 |
| AES 가속 기능이 없는 임베디드 환경 | ChaCha20-Poly1305 |
| 장기(50년 이상) 보안이 필요한 경우 | AES-256-GCM |
| 저장 데이터(data at rest) 암호화 | 둘 다 가능 — AES-256-GCM이 일반적 |
| TLS 1.3과의 상호운용 | 핸드셰이크 시 협상됨 |
| QUIC과의 상호운용 | TLS 1.3 협상을 상속함 |

확실하지 않을 때는 **프로토콜 명세가 권장하는 바를 따르십시오**. 프로토콜 제약이 없는 새로운 설계에서는 **AES-NI가 있는 호스트에서는 AES-128-GCM, 없는 호스트에서는 ChaCha20-Poly1305**를 선택하십시오. 이는 실제로 TLS 1.3이 협상하는 방식과 동일합니다.

## 반드시 지켜야 할 세 가지 절대 규칙 {#the-three-hard-rules-read-twice}

1. **동일한 키로 논스를 절대 재사용하지 마십시오.** 단 한 번도 안 됩니다. 논스 재사용은 AES-GCM과 ChaCha20-Poly1305 모두를 *치명적으로* 붕괴시킵니다 — 공격자가 인증 키를 복구하고 임의의 메시지를 위조할 수 있습니다. 표준 라이브러리는 AES-GCM과 ChaCha20-Poly1305를 제공하며, AES-GCM-SIV 같은 논스 오용 내성 스킴이나 확장 논스 XChaCha20-Poly1305는 현재 제공하지 않습니다. 제공되는 모든 암호에서 논스는 **(키, 메시지) 쌍마다 고유**해야 합니다.

2. **태그를 절대 잘라내지 마십시오.** 전체 16바이트 태그가 인증 보장의 근거입니다. 8바이트나 12바이트로 절단하면 위조 방어 한계가 급격히 약화됩니다.

3. **복호화에 실패했을 때 부분 평문을 절대 노출하지 마십시오.** 라이브러리는 이미 이를 강제합니다. `decrypt`는 평문을 공개하기 *전에* 태그를 먼저 검증합니다. 저수준 프리미티브를 직접 호출하는 경우에도 이 불변식을 반드시 유지해야 합니다.

이 규칙들은 Verum만의 특수한 제약이 아니라 보편적인 AEAD 규칙입니다. 안전한 모든 AEAD 배포는 이 규칙들을 준수합니다.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### AES-GCM이란? {#what-is-aes-gcm}

AES-GCM은 기밀성을 위한 **카운터 모드(Counter mode)**의 AES와 **GHASH**(GF(2^128) 위의 다항식 해시 MAC)를 결합한 방식입니다. [NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D)에 정의되어 있으며, TLS 1.2부터 표준화되었고 TLS 1.3에서는 필수입니다.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — 동일한 형태; 키는 &AesKey256 (32바이트)
```

### 12바이트 IV — TLS/QUIC 관례 {#12-byte-iv-the-tls-quic-convention}

우리 API는 12바이트 IV**만** 허용합니다. NIST SP 800-38D는 내부 `GHASH(IV || 0^s || len(IV))` 파생을 통해 임의 길이의 IV도 허용하지만, 다음과 같은 이유로 12바이트만 지원합니다:

- 12바이트 IV는 직접적인 `J_0 = IV || 0x00000001` 구성을 사용하므로 더 빠르고 단순합니다.
- 모든 현대 프로토콜(TLS 1.3, QUIC, GCM-SIV 원본 자료, IPsec ESP)이 12바이트를 표준으로 채택합니다.
- 비표준 IV 길이는 오용의 함정입니다. 폴백 GHASH 파생은 추가 AES-ECB 블록 연산을 소모하며 논스 고유성 모델을 혼란스럽게 만듭니다.

12바이트 경로만 노출함으로써 실수로 논스 재사용을 작성할 가능성을 줄입니다.

### 빠른 예제 {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // 봉인(Seal)
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … 유선으로 ct + tag (및 aad) 전송 …

    // 개봉(Open)
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 키 저장소에서 가져온 32바이트 키
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// Aes128Gcm과 동일한 encrypt/decrypt API
```

### 알고리즘 — 전문가를 위한 설명 {#algorithm-for-professionals}

#### 설정 {#setup}

```
H    = E_K(0^128)                    # "해시 서브키" — GHASH 키
J_0  = IV || 0x00 0x00 0x00 0x01     # 초기 카운터 (96비트 IV인 경우)
```

#### 암호화 {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # J_0+1부터 시작하는 카운터 모드
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # 인증 태그
```

- `GCTR_K(counter, plain)`은 평문을 `E_K(counter)`, `E_K(counter+1)`, `E_K(counter+2)`, …와 XOR합니다.
- `GHASH_H(X)`는 H로 키 지정된 GF(2^128) 위의 다항식 해시입니다. 기약 다항식은 `x^128 + x^7 + x^2 + x + 1`입니다.

#### 복호화 {#decrypt}

태그를 *먼저* 검증합니다:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

태그 비교에는 [`constant_time_eq`](/ko/docs/stdlib/subtle)를 사용합니다. 이는 공격자가 바이트 단위로 태그를 위조할 수 있게 만드는 타이밍 공격을 방지하는 데 필수적입니다.

### GHASH 내부 구조 및 구현 {#ghash-internals-and-implementation}

GHASH는 GF(2^128) 위의 Wegman-Carter 범용 해시입니다. 각 16바이트 블록마다 누산기에 XOR한 다음, 누산기에 GF(2^128) 상에서 `H`를 곱합니다. 기약 다항식은 16바이트 블록의 최상위 바이트에서 비트 역순인 `0xE1`로 표현됩니다. 참조 구현은 `core/security/aead/aes_gcm.vr`(`gf_mul`)을 참조하십시오.

`core.security.aead.aes_gcm`은 C FFI 심이나 별도의 하드웨어 가속 기능 플래그가 없는 **순수 Verum** 구현입니다. 기반이 되는 순수 Verum AES 블록 암호가 S-box 조회 테이블을 사용하므로, 공유 하드웨어에서 상수 시간 순수 소프트웨어 실행이 필요한 경우에는 `ChaCha20Poly1305`를 우선 사용하십시오.

단일 호출 와이어 프레이밍(`ciphertext || tag`)을 위해 이 모듈은 `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal`, `aes256_gcm_open`도 제공합니다.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### 무엇인가요? {#what-is-it}

ChaCha20과 Poly1305를 결합한 RFC 8439 AEAD 구성입니다. 이 설계의 장점은 다음과 같습니다:

- **Poly1305는 일회성(one-time) MAC**이지만, 이 구성은 `ChaCha20(key, counter=0, nonce)`로부터 메시지마다 새로운 Poly1305 키를 파생합니다.
- 모든 고유한 (key, nonce) 쌍은 독립적인 Poly1305 키를 가집니다. 일회성 키 규율이 자동으로 지켜지므로 사용자가 신경 쓸 필요가 없습니다.
- 데이터는 `ChaCha20(key, counter=1..N, nonce)`로 암호화됩니다.
- 기반 프리미티브에서 모든 연산이 ADD, XOR, 정수 곱셈만으로 실행됩니다. **소프트웨어에서 본질적으로 상수 시간(constant-time)으로 동작합니다.**

이러한 특성 덕분에 모바일 및 임베디드 환경에서 가장 선호되는 AEAD입니다.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

논스 타입 별칭: `cipher/chacha20.vr`의 `ChaChaNonce` 역시 `[Byte; 12]`이므로 AEAD 매개변수의 `[Byte; 12]` 타입과 상호 교환하여 사용할 수 있습니다.

### 빠른 예제 {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### 알고리즘 — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# 첫 번째 ChaCha20 블록에서 일회성 Poly1305 키 파생.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# counter=1부터 평문 암호화.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# MAC 입력 구성.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# 태그 계산.
tag = Poly1305(poly_key, mac_data)
```

검증: 수신한 암호문 + AAD로부터 `tag`를 다시 계산하고, `constant_time_eq`를 사용해 전송된 태그와 비교한 다음, 일치할 때만 `ChaCha20_XOR`로 복호화합니다.

### 구현 참고 사항 {#implementation-notes}

`core.security.aead.chacha20_poly1305`는 테이블 조회와 별도의 하드웨어 가속 기능 플래그 없이 `core.security.cipher.chacha20` 및 `core.mac.poly1305` 위에서 전적으로 순수 Verum으로 실행됩니다. 단일 호출 `ciphertext || tag` 프레이밍에는 `chacha20_poly1305_seal`과 `chacha20_poly1305_open`을 사용하십시오.

### 테스트 벡터 — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## 두 AEAD가 공유하는 보안 고려 사항 {#security-considerations-shared-by-both-aeads}

### 논스 고유성 — 제1원칙 {#nonce-uniqueness-the-1-rule}

AES-GCM과 ChaCha20-Poly1305 모두 하나의 `(key, nonce)` 쌍으로 서로 다른 두 메시지를 암호화하면 **치명적으로 붕괴**됩니다:

- 공격자는 두 암호문을 XOR하여 두 평문의 XOR 값을 얻을 수 있습니다 — 고전적인 스트림 암호 붕괴입니다.
- 더 심각한 점은 공격자가 인증 키를 복구하고 해당 `(key, nonce)`에 대해 임의의 메시지를 위조할 수 있다는 것입니다.

고유성을 보장하기 위한 전략:

1. **카운터 기반 논스** — 키당 64비트 카운터를 유지하고 이를 12바이트 논스의 하위 8바이트로 직렬화합니다. 가장 흔한 TLS / QUIC 구성 방식입니다.
2. **무작위 96비트 논스** — 생일 한계(birthday-bound) 충돌까지 약 2^48개의 논스를 사용할 수 있습니다. 키당 수십억 개의 메시지 수준에서는 허용 가능합니다.
3. **시퀀스 번호와의 XOR** — TLS 1.3은 실제로 키당 고정된 정적 IV에 레코드 시퀀스 번호를 XOR합니다. 이는 결정론적이면서도 시퀀스 번호가 순환(wrap)하지 않는 한 고유성을 보장합니다.

Verum의 API는 논스 고유성을 **강제하지 않으므로**, 이는 호출자의 책임입니다. 확신이 서지 않는다면 대상 프로토콜이 이를 어떻게 처리하는지 확인하십시오.

### 메시지 길이 제한 {#message-length-limits}

- **AES-GCM**: 메시지당 최대 `2^36 - 32 = ~64 GiB`. 이 제한은 32비트 카운터와 128비트 블록 크기에서 비롯됩니다. 이 한계에 도달하기 전에 키를 교체하십시오.
- **ChaCha20-Poly1305**: 메시지당 최대 `2^38 - 64 = 274_877_906_880`바이트(~256 GiB) (`(2^32 - 1) × 64`; 카운터 `0`은 일회성 Poly1305 키를 파생하는 데 사용되기 때문입니다).

실무에서 TLS 1.3은 이 제한보다 *훨씬* 일찍 키를 교체합니다(매 2^24 ≈ 1,600만 레코드마다).

### 태그 위조 {#tag-forgery}

두 AEAD 모두 128비트 태그를 사용합니다. 위조하려면 평균 2^128번의 추측이 필요하므로 계산상 불가능합니다. 태그를 잘라내지 마십시오.

### 인증된 연관 데이터(AAD) 시맨틱 {#authenticated-associated-data-aad-semantics}

- AAD는 인증되지만 **암호화되지 않습니다**. 평문 상태로 전송됩니다.
- 일반적인 용도: 프로토콜 헤더(TLS 레코드 타입, QUIC 패킷 번호, 라우팅 메타데이터).
- AAD와 평문은 암호학적으로 결합되어 있습니다. 키 없이 둘 중 하나라도 수정하면 `TagMismatch`가 발생합니다.

AAD에 비밀 정보를 넣지 마십시오. AAD는 평문입니다.

### ChaCha20-Poly1305가 약간 더 안전한 경우 {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305는 AES-GCM에 비해 한 가지 아키텍처상의 이점이 있습니다. 소프트웨어에서 구현하기 까다로운 상수 시간 AES 구현이 필요하지 **않다**는 점입니다. AES-NI가 없는 플랫폼에서는 참조 AES 구현이 캐시 타이밍 공격에 취약한 경로가 되지만, ChaCha20은 본질적으로 타이밍 공격에 안전합니다.

이러한 이유로 AWS는 모바일 기기에서의 클라이언트 측 암호화에 ChaCha20-Poly1305를 권장하며, Google 역시 Android의 QUIC에서 이를 강하게 선호했습니다.

---

## 파일 구조 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## 관련 모듈 {#related-modules}

- [`core.security.cipher.aes`](/ko/docs/stdlib/security/cipher#aes) — 기반 블록 암호.
- [`core.security.cipher.chacha20`](/ko/docs/stdlib/security/cipher#chacha20) — 기반 스트림 암호.
- [`core.mac.poly1305`](/ko/docs/stdlib/mac#poly1305) — ChaCha20-Poly1305 내부의 일회성 MAC.
- [`core.subtle.constant_time`](/ko/docs/stdlib/subtle) — 상수 시간 태그 검증.
- [`core.security.kdf.hkdf`](/ko/docs/stdlib/security/kdf) — 일반적으로 공유 비밀로부터 AEAD 키를 파생하는 데 사용.

## 참고 자료 {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — AEAD 인터페이스
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305 TLS 암호 스위트
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS 1.3 AEAD 사용법
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC 패킷 보호
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
