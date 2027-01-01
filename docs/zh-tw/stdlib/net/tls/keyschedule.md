---
sidebar_position: 4
title: "TLS 1.3 金鑰排程 (RFC 8446 §7)"
description: "HKDF-Expand-Label、Derive-Secret，以及具型別的 EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 密鑰鏈。"
status: partial
status_detail: "core-tests/net/tls13/keyschedule 及專用子模組測試套件 keyschedule/{hkdf_label, derive_secret, schedule} 皆已在直譯器下通過，涵蓋跨 SHA-256 與 SHA-384 的 HKDF-Expand-Label 編碼、Derive-Secret、EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 衍生、derive_keys、finished_key 與 KeyUpdate 輪替；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/zh-tw/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 金鑰排程 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` 使用由 `SecretBytes` 支撐的各階段專屬型別（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`），實作了完整的 RFC 8446 §7.1 early → handshake → application 密鑰鏈：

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

階段轉換是當前階段型別上的明確方法：可透過 `EarlySecret.to_handshake_input()` 取得供 `HandshakeSecret.derive(...)` 使用的轉發鹽值（forwarding salt），並透過 `HandshakeSecret.to_master_input()` 取得供 `MasterSecret.derive(...)` 使用的鹽值。`SecretBytes` 將 `List<Byte>` 包裝為具型別密鑰載體；編譯器目前尚未於卸除（drop）時自動產生歸零（zeroization）程式碼，因此呼叫端在有需要時應明確覆寫機敏緩衝區。

## 快速入門 {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master 密鑰鏈（SHA-256）。
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. 衍生 AES-128-GCM 金鑰（16B）與 IV（12B），接著透過 KeyUpdate 輪替。
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label`（§7.1） {#hkdf-expand-label-7-1}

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

以 32 位元組 SHA-256 交握紀錄（transcript）摘要推導 `"c hs traffic"` 時，`HkdfLabel` 的線路編碼如下：

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 bytes
[0x20]                                         // context length = 32
[Hash(ClientHello || ServerHello)]             // 32 context bytes
```

## `Derive-Secret`（§7.1） {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

定義於 `core.net.tls13.keyschedule.derive_secret` 的標準標籤（彼此皆相異以確保網域隔離）：

| 標籤 | 用途 |
| --- | --- |
| `"ext binder"` | 外部 PSK binder 金鑰 |
| `"res binder"` | 工作階段恢復 PSK binder 金鑰 |
| `"c e traffic"` | 用戶端早期流量（0-RTT） |
| `"e exp master"` | 早期匯出器主密鑰 |
| `"c hs traffic"` | 用戶端交握流量 |
| `"s hs traffic"` | 伺服器交握流量 |
| `"c ap traffic"` | 用戶端應用程式流量 |
| `"s ap traffic"` | 伺服器應用程式流量 |
| `"exp master"` | 匯出器主密鑰 |
| `"res master"` | 工作階段恢復主密鑰 |
| `"derived"` | 排程各階段之間的轉發標籤 |
| `"finished"` | `Finished` MAC 金鑰衍生 |
| `"key"` / `"iv"` | 逐記錄 AEAD 金鑰與靜態 IV |
| `"traffic upd"` | `KeyUpdate` 密鑰輪替 |
| `"resumption"` | 從 `NewSessionTicket` 衍生 PSK |

## 早期、交握與主密鑰（§7.1） {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (無 PSK 時為全零)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- 使用 `EarlySecret.derive_no_psk(hash)` 或 `EarlySecret.derive_with_psk(hash, psk)` 建構。
- `early.early_exporter_master(&client_hello_hash)` 接收涵蓋完整 `ClientHello`（含 PSK binders）的交握紀錄摘要，對 SHA-256 回傳 32 位元組，或對 SHA-384 回傳 48 位元組。`core.net.tls13.handshake.early_data.derive` 會同時計算 `client_early_traffic` 與 `early_exporter_master`。
- 使用 `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` 搭配 `BinderFlavor.ResumptionBinder` 或 `BinderFlavor.ExternalBinder` 衍生 PSK binder 金鑰。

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

## 流量密鑰轉換為 AEAD 金鑰與 `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` 衍生逐記錄 AEAD 金鑰與 12 位元組靜態 IV：

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` 對 AES-128-GCM / AES-128-CCM 產出 16 位元組，對 AES-256-GCM / ChaCha20-Poly1305 產出 32 位元組。可主動協商的密碼套件（`CipherSuite.is_supported()`）為 `TlsAes128GcmSha256`、`TlsAes256GcmSha384` 與 `TlsChaCha20Poly1305Sha256`。

### `KeyUpdate` 輪替（§4.6.3） {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` 推進應用程式流量密鑰：

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

由工作階段／呼叫端追蹤的 RFC 8446 §4.6.3 金鑰更新協定不變量（`TrafficSecret.next_generation()` 會衍生下一個密鑰而不儲存世代計數器）：

- 每個方向的世代皆單調遞增（`generation + 1`）。
- 傳送與接收世代之間維持至多相差 `1`。
- 透過 `AeadState.new` 安裝新世代的 `AeadState` 時，會將逐記錄序號計數器重設為 `0`。

### `Finished` MAC 金鑰與匯出器（§4.4.4、§7.5） {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` 展開 `"finished"` 以產生供 `Finished` 驗證使用的 HMAC 金鑰。
- `MasterSecret.exporter_master(&transcript_after_server_fin)` 與 `EarlySecret.early_exporter_master(&transcript_after_ch)` 暴露 RFC 8446 §7.5 匯出器主密鑰，供 RFC 5705 金鑰素材匯出器（`derive_secret_with_empty_transcript` + `hkdf_expand_label`）使用。
- QUIC 封包保護**不會**使用 RFC 5705 匯出器：依 RFC 9001 §5.1，`core.net.quic.connection_sm.keys.derive_space_keys` 直接以 `"quic key"`、`"quic iv"` 與 `"quic hp"` 展開 TLS 1.3 `TrafficSecret`，而 `rotate_space_keys` 則先以 `"quic ku"` 推進密鑰，再衍生下一個金鑰與 IV。

## 延伸閱讀 {#see-also}

- [`core.net.tls13` 概覽](/zh-tw/docs/stdlib/net/tls/) — 模組對照表與狀態。
- [記錄層](/zh-tw/docs/stdlib/net/tls/record-layer) — 將 `TrafficKeys` 安裝至 `AeadState`。
- [QUIC 密碼學](/zh-tw/docs/stdlib/net/quic/crypto) — 從 TLS 1.3 流量密鑰衍生 QUIC 金鑰。
