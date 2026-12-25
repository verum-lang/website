---
sidebar_position: 4
title: "TLS 1.3 키 스케줄 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret 및 early → handshake → master → traffic 비밀 체인."
locale: "ko"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/ko/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 키 스케줄 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule`은 타입이 지정된 단계들로 전체 early → handshake
→ application 비밀 체인을 구현합니다. 이 스케줄은 원시 자료를 `SecretBytes`에
저장하면서 네 가지 비밀 타입(`EarlySecret`, `HandshakeSecret`, `MasterSecret`,
`TrafficSecret`)을 거칩니다:

```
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

모든 단계 전이는 현재 단계 타입의 메서드입니다: `EarlySecret.to_handshake_input()`을
통해 `HandshakeSecret.derive(...)`용 솔트를 파생하고,
`HandshakeSecret.to_master_input()`을 통해 `MasterSecret.derive(...)`용 솔트를
파생합니다. `SecretBytes`는 타입 지정 비밀 전달자로서 `List<Byte>`를 감싸며,
드롭 시 자동 0 초기화(zeroisation)는 아직 생성되지 않으므로 필요한 경우
호출자가 민감한 버퍼를 명시적으로 드롭하거나 덮어써야 합니다.

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API:

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

`"c hs traffic"`에 대한 바이트 단위 RFC 8446 §7.1 `HkdfLabel` 와이어:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ label 길이 (0x12 = 18)
["tls13 c hs traffic"]                         ← 18바이트
[0x20]                                         ← context 길이 = 32
[Hash(ClientHello || ServerHello)]             ← context 바이트
```

[`hkdf_expand_label_kat`](#references) 및
[`derive_secret_label_bytes`](#references)를 참고하십시오.

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

레이블 목록 (`core.net.tls13.keyschedule.derive_secret`):

| 레이블 | 용도 |
|--------|------|
| `"ext binder"` | 외부 PSK 바인더 키 |
| `"res binder"` | 재개 PSK 바인더 키 |
| `"c e traffic"` | 클라이언트 초기 트래픽 (0-RTT) |
| `"e exp master"` | 초기 익스포터 마스터 |
| `"c hs traffic"` | 클라이언트 핸드셰이크 트래픽 |
| `"s hs traffic"` | 서버 핸드셰이크 트래픽 |
| `"c ap traffic"` | 클라이언트 애플리케이션 트래픽 |
| `"s ap traffic"` | 서버 애플리케이션 트래픽 |
| `"exp master"` | 익스포터 마스터 비밀 |
| `"res master"` | 재개 마스터 비밀 |
| `"derived"` | 단계 간 전달 레이블 |
| `"finished"` | Finished-MAC 키 파생 |
| `"key"` / `"iv"` | 레코드별 AEAD 키 / IV |
| `"traffic upd"` | KeyUpdate 회전 |
| `"resumption"` | NST → PSK 파생 |

[`derive_secret_label_distinct`](#references)(V1 지원)을 참고하십시오.

## 초기 비밀 (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK가 없으면 0으로 채운 32/48바이트)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)`는 PSK 바인더를 포함한 전체
`ClientHello`까지의 트랜스크립트 다이제스트를 받아 `Result<SecretBytes,
HkdfError>`를 반환합니다. 출력은 SHA-256의 경우 32바이트, SHA-384의 경우
48바이트입니다. 초기 데이터 헬퍼(`core.net.tls13.handshake.early_data.derive`)가
이 메서드를 호출하고 이와 함께 `client_early_traffic`을 파생합니다.

`core.net.tls13.handshake.psk`의 `derive_binder_key(&early, flavor)`로 PSK
바인더 키를 선택하십시오. 세션 티켓에는 `BinderFlavor.ResumptionBinder`를,
외부에서 프로비저닝된 PSK에는 `BinderFlavor.ExternalBinder`를 사용하십시오. 이
선택은 키 스케줄이 사용하는 HKDF 레이블을 결정하며 동일한 PSK와 트랜스크립트에
대해 두 바인더 MAC을 분리합니다.

`EarlySecret.derive_no_psk(hash)`는 PSK 입력이 모두 0인 벡터인 비-PSK
배리언트를 생성하며, `EarlySecret.derive_with_psk(hash, psk)`는 제공된 PSK로부터
추출합니다. [`early_secret_paths`](#references) 및
[`early_data_budget`](#references)을 참고하십시오.

## 핸드셰이크 비밀 (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## 마스터 비밀 (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (0으로 채운 32/48바이트)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## 트래픽 비밀 → AEAD 키 {#traffic-secret-aead-keys}

레코드별 키와 IV는 `TrafficSecret.derive_keys(key_len, 12)`에 의해
`HKDF-Expand-Label`을 통해 파생됩니다:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()`은 AES-128-GCM / AES-128-CCM의 경우 16바이트, AES-256-GCM
/ ChaCha20-Poly1305의 경우 32바이트를 반환합니다. `CipherSuite.is_supported()`는
`TlsAes128GcmSha256`, `TlsAes256GcmSha384` 및 `TlsChaCha20Poly1305Sha256`을
적극적으로 협상합니다.

## KeyUpdate 회전 (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()`은 애플리케이션 트래픽 비밀을 다음 세대로
진행시킵니다:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 정리([`v2_key_update_theorem`](#references))는 다음을 검증합니다:

- 카운터 단조 증가성: 방향별로 `generation_{N+1} = generation_N + 1`.
- 피어 간 격차 상한: 언제나 `|generation_tx - generation_rx| ≤ 1`.
- 레코드별 시퀀스 초기화: 새 세대마다 `record_seq = 0`.

## Finished MAC 키 {#finished-mac-key}

`TrafficSecret.finished_key()`는 `Finished` 메시지용 MAC 키를 파생합니다:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Exporter (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)`과
`EarlySecret.early_exporter_master(&transcript_after_ch)`는 RFC 8446 §7.5
익스포터 마스터 비밀을 노출합니다. 사용자 지정 RFC 5705 익스포터를 구현하는
호출자는 이들을 `derive_secret_with_empty_transcript` 및 `hkdf_expand_label`과
조합하여 사용합니다.

QUIC은 패킷 보호에 RFC 5705 익스포터를 사용하지 **않습니다**: RFC 9001 §5.1에
따라 `core.net.quic.connection_sm.keys.derive_space_keys`는 `"quic key"`,
`"quic iv"`, `"quic hp"`, 그리고 `"quic ku"`(키 업데이트용) 레이블을 사용하여
`HKDF-Expand-Label`로 TLS 1.3 `TrafficSecret`을 직접 확장합니다.

## V1 정리 {#v1-theorem}

`derive_secret`은 레이블 단사성(label-injective)을 가집니다: 표준 HMAC 가정
하에서 서로 다른 레이블은 서로 다른 출력 바이트를 생성합니다. V1
([`v1_derive_secret_theorem`](#references))은 `verum verify`를 통해 레이블
목록의 상이성과 출력 길이 계약을 정적으로 검증합니다.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
