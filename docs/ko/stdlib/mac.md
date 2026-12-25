---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "키 기반 메시지 인증 코드 — HMAC-SHA-2 제품군 및 Poly1305 일회용 인증자."
status: unverified
locale: "ko"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/ko/docs/stdlib/mac"
---

# `core.mac` — 메시지 인증 코드(키 기반) {#core-mac-message-authentication-codes-keyed}

## MAC이란 무엇이며 왜 필요한가요? {#what-is-a-mac-and-why-do-we-need-one}

**메시지 인증 코드(Message Authentication Code, MAC)**는 다음 두 입력으로부터 계산되는 고정 크기 태그입니다.

- **메시지**(임의의 바이트열)
- **비밀 키**(송신자와 수신자 간에 공유됨)

이 태그는 동일한 키를 보유한 대상에게 다음 두 가지를 증명합니다.

1. **인증성(Authenticity)** — 해당 메시지가 실제로 키를 가진 주체로부터 왔음을 보장합니다.
2. **무결성(Integrity)** — 전송 중에 메시지가 변경되지 않았음을 보장합니다.

MAC이 없다면 전송 경로에서 바이트를 수정할 수 있는 공격자가 메시지를 위조하거나 변조할 수 있습니다. TLS, QUIC, HTTP 쿠키, API 토큰, 소프트웨어 업데이트 등 모두가 내부적으로 MAC에 의존합니다.

### MAC vs. 해시 vs. 서명 {#mac-vs-hash-vs-signature}

입문자들이 이 셋을 자주 혼동하지만, 차이는 매우 중요합니다.

| 방식 | 비밀 키 필요 여부 | 공개 검증자 | 용도 |
|---|---|---|---|
| 해시 (SHA-256) | 키 없음 | 누구나 계산 가능 | 체크섬, 파일 식별 |
| MAC (HMAC) | 공유 비밀 키 | 키 보유자만 가능 | TLS 레코드 무결성, 쿠키 |
| 서명 (Ed25519) | 개인 키(서명자), 공개 키(검증자) | 공개 키를 가진 누구나 | 인증서 서명, 소프트웨어 서명 |

**양측**이 비밀을 공유할 때는 MAC을 사용합니다. **서명자만** 태그를 생성할 수 있어야 할 때는 서명을 사용합니다.

### 제공되는 두 가지 MAC {#two-macs-ship-here}

Verum 표준 라이브러리는 서로 다른 용도에 최적화된 두 가지 MAC을 제공합니다.

- **[HMAC](#hmac)** — 범용 키 기반 해시입니다. SHA-2 위에 구축되었으며, 임의의 키 크기와 메시지 크기에서 동작합니다. TLS 1.3 HKDF, JWT HS256/384/512, 쿠키 서명 등 거의 모든 곳에 사용됩니다.
- **[Poly1305](#poly1305)** — **일회용(one-time)** 인증자입니다. 매우 빠르지만 키를 **단 한 번만** 사용해야 합니다. 스트림 암호(ChaCha20)와 결합하면 완전한 AEAD가 되며, `chacha20_poly1305` 내부에서 사용됩니다.

무엇을 선택해야 할지 확실하지 않다면 **HMAC-SHA-256**을 사용하십시오. 95%의 경우에서 올바른 선택입니다.

---

## HMAC {#hmac}

### 여러 메시지에서 키 재사용하기 {#reuse-a-key-across-messages}

여러 메시지가 동일한 키를 사용할 때는 `core.mac.hmac.PreparedHmacSha256`을 마운트하십시오. `PreparedHmacSha256.new(key)`는 키가 적용된 내부 패드(inner pad)와 외부 패드(outer pad)를 한 번만 흡수합니다. `mac(data)`를 호출할 때마다 이 상태를 빌려 새로운 32바이트 태그를 반환합니다. 준비된 상태는 비밀 키 자료로 취급하십시오. PBKDF2-HMAC-SHA-256은 연속 라운드에서 이 연산을 사용합니다.

VBC(Verum 바이트코드) 기지답 테스트(known-answer test)는 하나의 키로 서로 다른 메시지에 대한 태그, SHA-256 블록보다 긴 키, 그리고 다중 블록 PBKDF2 결과를 검증합니다. 네이티브 실행에서는 배열 처리에 대한 별도 검증이 필요합니다.
[Verum 기지답 프로그램](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [네이티브 배열 저장소](/ko/docs/architecture/codegen#storage-of-array-call-results).

### HMAC이란 무엇인가요? {#what-is-hmac}

[RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)에 정의된 HMAC은 임의의 해시 함수(SHA-256, SHA-384, SHA-512 등)를 MAC으로 변환하는 구조입니다. 공유 키로 메시지를 인증하기 위한 사실상의 업계 표준입니다.

직관적인 이해를 위한 알고리즘 수식은 다음과 같습니다.

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

여기서 `H`는 기반이 되는 해시 함수입니다. 서로 다른 XOR 패딩을 사용한 이중 해싱은 단순한 `H(key || message)` 구조를 무너뜨릴 수 있는 길이 확장 공격(length-extension attack)을 방어합니다.

### API {#api}

Verum의 `core.mac`은 SHA-2 변형별로 하나씩 총 세 가지 스트리밍 HMAC 타입과 세 가지 원샷(one-shot) 헬퍼 함수를 제공합니다.

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### 스트리밍 — 대용량 메시지용 {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize는 [Byte; 48]을 반환합니다
// HmacSha512 — finalize는 [Byte; 64]를 반환합니다
```

#### 원샷(One-shot) — 소형 메시지용 편의 함수 {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### 빠른 시작 — 쿠키 서명하기 {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// 하드코딩하지 않고 비밀 저장소에서 로드합니다
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec`은 Verum 어휘가 아닙니다
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ `==`이 아니라 `constant_time_eq`를 사용해야 합니다. 아래 "보안 고려 사항" 섹션을 참조하십시오.
    constant_time_eq(&expected, tag)
}
```

### 스트리밍 — 대용량 메시지용 {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### 어떤 HMAC 변형을 선택해야 하나요? {#which-hmac-variant}

| 구현 대상 | 권장 방식 |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 핸드셰이크 | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 핸드셰이크 | HMAC-SHA-384 |
| HS256을 사용하는 JWT | HMAC-SHA-256 |
| HS384 / HS512를 사용하는 JWT | HMAC-SHA-384 / -SHA-512 |
| 일반 API 토큰 | HMAC-SHA-256 (여전히 충분한 가장 짧은 태그) |
| 향후 여유분을 둔 커스텀 프로토콜 | HMAC-SHA-512 (장기 보안 여유) |

### 알고리즘 — 전문가용 {#algorithm-for-professionals}

RFC 2104 §2 기준입니다. 블록 크기 `B`(해시에 따라 다름: SHA-256은 64, SHA-384/512는 128)와 출력 크기 `L`이 주어졌을 때:

```
1. If len(key) > B:   key' = H(key)               # 키를 사전 해싱
   else if len(key) < B:  key' = key || 0x00...0  # B까지 0으로 패딩
   else:                 key' = key

2. ipad = 0x36...0x36 (B bytes)
   opad = 0x5C...0x5C (B bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum의 `HmacSha256.new`는 생성 시점에 `(key' XOR ipad)`를 미리 계산하고 내부 해시 상태를 사전 초기화하므로, `update` 호출은 내부 압축 함수로 직접 데이터를 전달하여 일반 SHA-256 대비 바이트당 추가 작업이 없습니다.

### 테스트 벡터 — RFC 4231 {#test-vectors-rfc-4231}

세 가지 변형 모두 [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231)의 모든 테스트 벡터를 통과합니다. 표본 확인 값:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### 보안 고려 사항 {#security-considerations}

- **상수 시간 비교 필수.** `==`로 태그를 비교하면 타이밍 부채널(timing side-channel)이 열려 공격자가 응답 시간을 측정함으로써 태그를 한 바이트씩 알아낼 수 있습니다. 반드시 [`constant_time_eq`](/ko/docs/stdlib/subtle)를 사용하십시오.

- **키 길이.** RFC 2104는 키 길이를 L(출력 크기) 바이트 이상으로 권장합니다. 더 짧은 키도 동작하지만 무차별 대입 공격에 대한 여유가 줄어듭니다. B(블록 크기)보다 긴 키는 L 바이트로 사전 해싱됩니다.

- **HMAC vs. `hash(key || msg)`.** 후자는 Merkle-Damgård 해시(SHA-2)에서 길이 확장 공격으로 인해 취약합니다. 절대로 MAC을 직접 구현하지 마시고 HMAC을 사용하십시오.

- **하부 상수 시간 해시.** 세 가지 SHA-2 변형 모두 기본적으로 입력 바이트에 따른 분기가 없는 상수 시간으로 구현되어 있습니다. 따라서 HMAC 역시 이 속성을 그대로 물려받습니다.

- **알고리즘 민첩성(Algorithm agility).** 상위 프로토콜(TLS 1.3, JWT 등)은 런타임에 HMAC 변형을 협상합니다. 코드는 협상된 암호 스위트와 일치하는 변형을 수용할 수 있어야 합니다.

### 흔한 실수 {#common-mistakes}

1. **신뢰할 수 없는 데이터를 먼저 검증하지 않고 파싱한 뒤 HMAC을 사용하는 경우.** 잘못된 형식의 입력에서 페이로드 파서가 충돌하면 태그 검사가 전혀 실행되지 않습니다. 항상 `길이 파싱 → 태그 검증 → 본문 파싱` 순서를 지키십시오.

2. **여러 프로토콜에서 동일한 키를 재사용하는 경우.** HMAC 키는 *도메인 분리(domain-separated)*되어야 합니다. 프로토콜당 하나의 키를 사용하며, 필요한 경우 HKDF를 통해 마스터 키에서 파생하십시오.

3. **태그를 잘라내는(truncate) 경우.** 일부 프로토콜은 HMAC-SHA-256을 16바이트("HMAC-SHA-256-128")로 잘라냅니다. 이는 보안 수준을 128비트에서 64비트(생일 한계)로 약화시킵니다. 명세에서 명시적으로 요구하지 않는 한 태그를 자르지 마십시오(JWT JWS용 TLS 1.3 등은 허용되지만, 임의의 자체 프로토콜에서는 금지해야 합니다).

---

## Poly1305 {#poly1305}

### Poly1305란 무엇인가요? {#what-is-poly1305}

[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)에 정의된 Poly1305는 **Wegman-Carter 일회용 인증자**입니다. 32바이트 키와 임의 길이의 메시지로부터 16바이트 태그를 생성하며, 다음과 같은 특징이 있습니다.

- **매우 빠름** — 소프트웨어에서 HMAC-SHA-256보다 약 10배 빠릅니다.
- **일회용(One-time)** — 키는 반드시 **단 한 번만** 사용해야 합니다. 키를 재사용하면 공격자가 두 개의 태그로부터 키를 복구할 수 있습니다.

"일회용" 제약이 무섭게 들릴 수 있지만 충족하기는 쉽습니다. 매 메시지마다 `(key, nonce)` 쌍으로부터 새로운 키를 파생하는 스트림 암호와 Poly1305를 짝지으면 됩니다. 이것이 바로 ChaCha20-Poly1305 AEAD가 동작하는 방식이며, Poly1305 키는 `ChaCha20(key, counter=0, nonce)`의 처음 32바이트입니다.

### Poly1305를 직접 사용해야 하는 경우 {#when-to-use-poly1305-directly}

사실상 직접 사용할 일은 거의 없습니다. 대신 메시지별 키 파생을 자동으로 처리하고 인증과 암호화를 결합해 주는 [`chacha20_poly1305` AEAD](/ko/docs/stdlib/security/aead)를 사용하십시오.

`Poly1305` 타입이 공개적으로 노출되어 있는 이유는 다음과 같습니다.

- Poly1305를 다른 방식으로 활용하는 **커스텀 AEAD**를 구현하는 경우(예: 중첩 인증 스키마의 내부 계층 또는 학술 연구용 변형).
- 임시 키와 함께 Poly1305를 직접 사용하는 프로토콜(예: WireGuard의 `mac1` / `mac2` 필드)을 통합하는 경우.

위 두 가지에 해당하지 않는다면 `chacha20_poly1305` 또는 HMAC을 사용하십시오.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 스트리밍
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// 원샷
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### 빠른 예제 {#quick-example}

```verum
// ⚠ Poly1305에 동일한 키를 두 번 사용하지 마십시오!
// 실제 사용 시: ChaCha20(master_key, counter=0, nonce)를 통해 `poly_key`를 파생합니다.
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 수신자는 동일한 태그를 다시 계산하고 constant_time_eq로 비교합니다 ...
```

### 알고리즘 — 전문가용 {#algorithm-for-professionals-1}

RFC 8439 §2.5 기준입니다. 소수체 GF(2^130 − 5) 위에서 연산합니다.

```
1. 32바이트 키를 r(하위 16 B)과 s(상위 16 B)로 분할합니다.
2. r을 클램핑합니다: 바이트 3,7,11,15의 상위 4비트와 바이트 4,8,12의 하위 2비트를 0으로 지웁니다.
3. 누산기 a = 0.
4. 입력의 각 16바이트 블록 m에 대해(마지막 블록은 마지막 내용 바이트 뒤에
   0x01을 붙이고 0으로 패딩):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (리틀 엔디안으로 직렬화)
```

4단계의 `2^128` 항은 모든 전체 블록 뒤에 암묵적으로 붙는 "1" 비트이며, 짧은 마지막 블록에는 패딩된 블록 내부에 이 비트가 명시적으로 배치됩니다.

Verum의 레퍼런스 구현은 `a`를 `UInt32` 내의 5개 26비트 림(limb)으로 저장하고, `UInt64` 중간값을 사용한 교과서식 지연 감산(schoolbook lazy reduction)으로 곱셈을 수행하며, 블록당 한 번 캐리를 전파합니다. 최종 감산은 캐리 마스크를 통한 상수 시간 조건부 뺄셈(비밀 값에 의존하는 분기 없음)을 사용합니다.

`@cfg(feature = "crypto-accel")`는 내부 곱셈을 지연 감산을 사용하는 AVX2 / NEON 벡터화 변형으로 대체하여, 레퍼런스 구현의 ~100 MiB/s 대비 일반적으로 2–4 GiB/s의 처리량을 제공합니다.

### 클램핑(Clamping) 근거 {#clamping-rationale}

`r`을 클램핑(특정 비트를 0으로 마스킹)하는 것이 Poly1305를 정보 이론적으로 일회성 안전하게 만드는 핵심입니다. 클램핑은 균일 무작위로 선택된 클램핑된 `r`에 대해 `r * (a + m + 2^128) mod p`의 분포가 거의 균일하도록 보장하며, 이를 통해 표준 Wegman-Carter 범용 해시 경계가 성립합니다.

클램핑을 건너뛰거나 수정하면 **보안 논증이 무너집니다**. `Poly1305.new`는 자동으로 클램핑을 수행하므로 이를 우회하지 마십시오.

### 보안 고려 사항 {#security-considerations-1}

- **예외 없는 일회용 키.** 서로 다른 두 메시지에 동일한 `(r, s)`를 재사용하면 공격자가 `r`을 복구하여 임의의 태그를 위조할 수 있습니다. AEAD 구조는 논스(nonce)마다 새로운 키를 파생하여 이를 방지하기 위해 존재합니다.

- **태그 길이는 16바이트입니다.** 자르지 마십시오. 128비트는 표준 Poly1305 출력 길이이며, 더 짧은 태그는 허용 가능한 임계치 미만으로 보안을 약화시킵니다.

- **상수 시간 검증.** HMAC과 동일한 규칙이 적용됩니다 — 태그 비교 시 `==`가 아니라 [`constant_time_eq`](/ko/docs/stdlib/subtle)를 사용하십시오.

- **Poly1305는 해시가 아닙니다.** `(r, s)` 키는 보안의 필수 요소이며, 키가 없는 Poly1305는 의미가 없습니다.

### 테스트 벡터 — RFC 8439 {#test-vectors-rfc-8439}

표본 확인(RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = 테스트에 이미 포함되어 있음; 전체 32바이트 키:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## 파일 구성 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## 관련 모듈 {#related-modules}

- [`core.hash.crypto`](/ko/docs/stdlib/hash) — HMAC이 기반으로 하는 SHA-2 프리미티브.
- [`core.security.kdf.hkdf`](/ko/docs/stdlib/security/kdf) — 기반 PRF로 HMAC을 사용합니다.
- [`core.security.aead`](/ko/docs/stdlib/security/aead) — TLS / QUIC에서 Poly1305가 실제로 사용되는 방식인 ChaCha20-Poly1305 AEAD.
- [`core.subtle.constant_time`](/ko/docs/stdlib/subtle) — 상수 시간 태그 비교(필수).

## 참고 자료 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) — HMAC 보안 증명.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
