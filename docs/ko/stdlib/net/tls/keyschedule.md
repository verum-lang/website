---
sidebar_position: 4
title: "TLS 1.3 키 스케줄 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret, 그리고 타입이 지정된 EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 체인입니다."
status: partial
status_detail: "core-tests/net/tls13/keyschedule 및 전용 하위 모듈 스위트 keyschedule/{hkdf_label, derive_secret, schedule}은 SHA-256 및 SHA-384 전반에서 HKDF-Expand-Label 인코딩, Derive-Secret, EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 파생, derive_keys, finished_key 및 KeyUpdate 순환을 다루며 인터프리터에서 통과합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/ko/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 키 스케줄 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule`은 `SecretBytes`를 기반으로 각 단계별 고유 타입(`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`)을 사용하여 RFC 8446 §7.1의 전체 early → handshake → application 비밀 체인을 구현합니다:

```text
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

단계 전이는 현재 단계 타입의 명시적 메서드로 수행됩니다: `HandshakeSecret.derive(...)`에 전달할 포워딩 솔트는 `EarlySecret.to_handshake_input()`으로, `MasterSecret.derive(...)`에 전달할 솔트는 `HandshakeSecret.to_master_input()`으로 얻습니다. `SecretBytes`는 `List<Byte>`를 타입이 지정된 비밀 운반체로 감쌉니다. 드롭 시 자동 제로화(zeroization)는 아직 컴파일러가 방출하지 않으므로, 필요한 경우 호출자가 민감한 버퍼를 명시적으로 덮어써야 합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master 비밀 체인 (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. AES-128-GCM 키(16B) + IV(12B)를 파생한 뒤 KeyUpdate로 순환합니다.
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label` (§7.1) {#hkdf-expand-label-7-1}

```text
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};
mount core.security.kdf.hkdf.{HkdfError};

fn derive_client_hs(
    secret_bytes: &[Byte],
    transcript_hash: &List<Byte>,
) -> Result<List<Byte>, HkdfError> {
    hkdf_expand_label(
        HashKind.Sha256,
        secret_bytes,
        &LABEL_CLIENT_HS_TRAFFIC,  // "c hs traffic"
        transcript_hash.as_slice(),
        32,
    )
}

fn main() {
    let secret: [Byte; 32] = [0x11 as Byte; 32];
    let mut hash: List<Byte> = [];
    let mut i = 0;
    while i < 32 {
        hash.push(0x22 as Byte);
        i = i + 1;
    }
    let key = derive_client_hs(&secret, &hash).unwrap();
    assert_eq(key.len(), 32);
    print(f"tls13 keyschedule ok: {key.len()}B\n");
}
```

32바이트 SHA-256 트랜스크립트 다이제스트를 가진 `"c hs traffic"`의 `HkdfLabel` 와이어 인코딩:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // context length = 32
[Hash(ClientHello || ServerHello)]             // 32 context bytes
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

`core.net.tls13.keyschedule.derive_secret`에 정의된 정식 레이블(도메인 분리를 위해 모두 서로 구별됨):

| 레이블 | 용도 |
| --- | --- |
| `"ext binder"` | 외부 PSK 바인더 키 |
| `"res binder"` | 재개(Resumption) PSK 바인더 키 |
| `"c e traffic"` | 클라이언트 초기 트래픽 (0-RTT) |
| `"e exp master"` | 초기 익스포터 마스터 |
| `"c hs traffic"` | 클라이언트 핸드셰이크 트래픽 |
| `"s hs traffic"` | 서버 핸드셰이크 트래픽 |
| `"c ap traffic"` | 클라이언트 애플리케이션 트래픽 |
| `"s ap traffic"` | 서버 애플리케이션 트래픽 |
| `"exp master"` | 익스포터 마스터 비밀 |
| `"res master"` | 재개 마스터 비밀 |
| `"derived"` | 스케줄 단계 간 포워딩 레이블 |
| `"finished"` | `Finished` MAC 키 파생 |
| `"key"` / `"iv"` | 레코드별 AEAD 키 및 정적 IV |
| `"traffic upd"` | `KeyUpdate` 비밀 순환 |
| `"resumption"` | `NewSessionTicket`에서 PSK 파생 |

## 초기, 핸드셰이크 및 마스터 비밀 (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK가 없으면 모두 0)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- `EarlySecret.derive_no_psk(hash)` 또는 `EarlySecret.derive_with_psk(hash, psk)`로 생성합니다.
- `early.early_exporter_master(&client_hello_hash)`는 (PSK 바인더를 포함한) 전체 `ClientHello`까지의 트랜스크립트 다이제스트를 받아 SHA-256의 경우 32바이트, SHA-384의 경우 48바이트를 반환합니다. `core.net.tls13.handshake.early_data.derive`는 `client_early_traffic`과 `early_exporter_master`를 모두 계산합니다.
- `BinderFlavor.ResumptionBinder` 또는 `BinderFlavor.ExternalBinder`를 사용하여 `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)`로 PSK 바인더 키를 파생합니다.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared secret)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

### `MasterSecret` {#mastersecret}

```text
MasterSecret      = HKDF-Extract(derived_hs, 0x00..)
c_ap_traffic      = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic      = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master   = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## 트래픽 비밀에서 AEAD 키 및 `KeyUpdate`로 {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)`는 레코드별 AEAD 키와 12바이트 정적 IV를 파생합니다:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()`은 AES-128-GCM / AES-128-CCM에 대해 16바이트, AES-256-GCM / ChaCha20-Poly1305에 대해 32바이트를 산출합니다. 적극적으로 협상되는 스위트(`CipherSuite.is_supported()`)는 `TlsAes128GcmSha256`, `TlsAes256GcmSha384`, 그리고 `TlsChaCha20Poly1305Sha256`입니다.

### `KeyUpdate` 순환 (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()`은 애플리케이션 트래픽 비밀을 한 단계 전진시킵니다:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

세션/호출자가 추적하는 RFC 8446 §4.6.3 키 업데이트 프로토콜 불변성(`TrafficSecret.next_generation()`은 세대 카운터를 저장하지 않고 다음 비밀을 파생함):

- 각 방향은 세대(generation)를 단조롭게 전진시킵니다(`generation + 1`).
- 송신과 수신 세대는 서로 최대 `1` 이내의 차이를 유지합니다.
- `AeadState.new`를 통해 새 세대의 `AeadState`를 설치하면 레코드별 시퀀스 카운터가 `0`으로 초기화됩니다.

### `Finished` MAC 키 및 익스포터 (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()`는 `"finished"`를 확장하여 `Finished` 검증용 HMAC 키를 생성합니다.
- `MasterSecret.exporter_master(&transcript_after_server_fin)`과 `EarlySecret.early_exporter_master(&transcript_after_ch)`는 RFC 5705 키 자료 익스포터(`derive_secret_with_empty_transcript` + `hkdf_expand_label`)를 위한 RFC 8446 §7.5 익스포터 마스터 비밀을 노출합니다.
- QUIC 패킷 보호는 RFC 5705 익스포터를 사용하지 **않습니다**: RFC 9001 §5.1에 따라 `core.net.quic.connection_sm.keys.derive_space_keys`는 TLS 1.3 `TrafficSecret`을 `"quic key"`, `"quic iv"` 및 `"quic hp"`로 직접 확장하며, `rotate_space_keys`는 다음 키와 IV를 파생하기 전에 `"quic ku"`로 비밀을 전진시킵니다.

## 함께 보기 {#see-also}

- [`core.net.tls13` 개요](/ko/docs/stdlib/net/tls/) — 모듈 맵 및 상태.
- [레코드 계층](/ko/docs/stdlib/net/tls/record-layer) — `AeadState`에 `TrafficKeys` 설치하기.
- [QUIC 암호화](/ko/docs/stdlib/net/quic/crypto) — TLS 1.3 트래픽 비밀로부터의 QUIC 키 파생.
