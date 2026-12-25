---
sidebar_position: 4
title: TLS 1.3 金鑰排程 (RFC 8446 §7)
description: HKDF-Expand-Label、Derive-Secret，以及 early → handshake → master → traffic 密鑰鏈。
locale: "zh-tw"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/zh-tw/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 金鑰排程 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` 以具型別的階段實作了完整的 early → handshake → application 密鑰鏈。此排程依序通過四種密鑰型別（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`），並將原始材料儲存於 `SecretBytes` 中：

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

每一次階段轉換都是目前階段型別上的方法：您透過 `EarlySecret.to_handshake_input()` 為 `HandshakeSecret.derive(...)` 推導鹽值，並透過 `HandshakeSecret.to_master_input()` 為 `MasterSecret.derive(...)` 推導鹽值。`SecretBytes` 將 `List<Byte>` 包裝為具型別的密鑰承載器；目前尚未發出釋放時自動歸零的機制，因此呼叫端在必要時須明確釋放或覆寫敏感緩衝區。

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

API：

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

`"c hs traffic"` 的位元組精確 RFC 8446 §7.1 `HkdfLabel` 線路格式：

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← "tls13 " ++ label 長度 (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 位元組
[0x20]                                         ← context 長度 = 32
[Hash(ClientHello || ServerHello)]             ← context 位元組
```

請參閱 [`hkdf_expand_label_kat`](#references) 與 [`derive_secret_label_bytes`](#references)。

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

標籤目錄（`core.net.tls13.keyschedule.derive_secret`）：

| 標籤 | 用途 |
|-------|---------|
| `"ext binder"` | 外部 PSK 繫結器金鑰 |
| `"res binder"` | 恢復 PSK 繫結器金鑰 |
| `"c e traffic"` | 用戶端早期流量 (0-RTT) |
| `"e exp master"` | 早期匯出器主密鑰 |
| `"c hs traffic"` | 用戶端交握流量 |
| `"s hs traffic"` | 伺服器端交握流量 |
| `"c ap traffic"` | 用戶端應用程式流量 |
| `"s ap traffic"` | 伺服器端應用程式流量 |
| `"exp master"` | 匯出器主密鑰 |
| `"res master"` | 恢復主密鑰 |
| `"derived"` | 階段間的轉發標籤 |
| `"finished"` | Finished-MAC 金鑰推導 |
| `"key"` / `"iv"` | 每筆記錄的 AEAD 金鑰 / IV |
| `"traffic upd"` | KeyUpdate 輪替 |
| `"resumption"` | NST → PSK 推導 |

請參閱 [`derive_secret_label_distinct`](#references)（V1 支援）。

## 早期密鑰 (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (若無 PSK，則 PSK = 32/48 個零)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` 接收截至完整 `ClientHello`（包含 PSK 繫結器）的交握記錄摘要，並回傳 `Result<SecretBytes, HkdfError>`。其輸出對於 SHA-256 為 32 位元組，對於 SHA-384 為 48 位元組。早期資料輔助工具（`core.net.tls13.handshake.early_data.derive`）會呼叫此方法，並同時推導 `client_early_traffic`。

使用來自 `core.net.tls13.handshake.psk` 的 `derive_binder_key(&early, flavor)` 選擇 PSK 繫結器金鑰。對工作階段票證使用 `BinderFlavor.ResumptionBinder`，對外部佈建的 PSK 則使用 `BinderFlavor.ExternalBinder`。此選擇決定了金鑰排程所使用的 HKDF 標籤，並將相同 PSK 與交握記錄下的兩個繫結器 MAC 區隔開來。

`EarlySecret.derive_no_psk(hash)` 產生無 PSK 變體，其中的 PSK 輸入為全零向量；`EarlySecret.derive_with_psk(hash, psk)` 則從提供的 PSK 中萃取。請參閱 [`early_secret_paths`](#references) 與 [`early_data_budget`](#references)。

## 交握密鑰 (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## 主密鑰 (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 個零)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## 流量密鑰 → AEAD 金鑰 {#traffic-secret-aead-keys}

每筆記錄的金鑰與 IV 係透過 `TrafficSecret.derive_keys(key_len, 12)` 經由 `HKDF-Expand-Label` 推導而來：

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` 為 AES-128-GCM / AES-128-CCM 提供 16 位元組，為 AES-256-GCM / ChaCha20-Poly1305 提供 32 位元組。`CipherSuite.is_supported()` 會積極協商 `TlsAes128GcmSha256`、`TlsAes256GcmSha384` 與 `TlsChaCha20Poly1305Sha256`。

## KeyUpdate 輪替 (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` 會推進應用程式流量密鑰：

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

V2 定理（[`v2_key_update_theorem`](#references)）驗證了以下性質：

- 計數器單調性：每個方向皆滿足 `generation_{N+1} = generation_N + 1`。
- 對等端差距上限：任何時間點皆滿足 `|generation_tx - generation_rx| ≤ 1`。
- 每筆記錄序號重設：每個新世代皆將 `record_seq = 0`。

## Finished MAC 金鑰 {#finished-mac-key}

`TrafficSecret.finished_key()` 會推導用於 `Finished` 訊息的 MAC 金鑰：

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## 匯出器 (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` 與 `EarlySecret.early_exporter_master(&transcript_after_ch)` 公開了 RFC 8446 §7.5 匯出器主密鑰。實作自訂 RFC 5705 匯出器的呼叫端可將它們與 `derive_secret_with_empty_transcript` 及 `hkdf_expand_label` 組合使用。

QUIC **不會**使用 RFC 5705 匯出器來保護封包：依據 RFC 9001 §5.1，`core.net.quic.connection_sm.keys.derive_space_keys` 會直接以 `HKDF-Expand-Label` 使用標籤 `"quic key"`、`"quic iv"`、`"quic hp"` 與 `"quic ku"`（用於金鑰更新）來展開 TLS 1.3 `TrafficSecret`。

## V1 定理 {#v1-theorem}

在標準 HMAC 假設下，`derive_secret` 對標籤具有單射性：相異標籤會產生相異的輸出位元組。V1（[`v1_derive_secret_theorem`](#references)）透過 `verum verify` 靜態驗證了標籤目錄的相異性與輸出長度契約。

## 參考資料 {#references}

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
