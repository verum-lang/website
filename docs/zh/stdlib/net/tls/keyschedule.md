---
sidebar_position: 4
title: "TLS 1.3 密钥调度（RFC 8446 §7）"
description: "HKDF-Expand-Label、Derive-Secret 以及类型化的 EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 密钥链。"
status: partial
status_detail: "core-tests/net/tls13/keyschedule 及专用子模块测试套件 keyschedule/{hkdf_label, derive_secret, schedule} 在解释器下通过，覆盖 SHA-256 与 SHA-384 下的 HKDF-Expand-Label 编码、Derive-Secret、EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret 派生、derive_keys、finished_key 与 KeyUpdate 轮换；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/zh/docs/stdlib/net/tls/keyschedule"
---

# TLS 1.3 密钥调度 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` 使用由 `SecretBytes` 支撑的各阶段独立类型（`EarlySecret`、`HandshakeSecret`、`MasterSecret`、`TrafficSecret`），实现了完整的 RFC 8446 §7.1 early → handshake → application 密钥链：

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

阶段转换均作为当前阶段类型上的显式方法提供：通过 `EarlySecret.to_handshake_input()` 获取传给 `HandshakeSecret.derive(...)` 的转发盐值，通过 `HandshakeSecret.to_master_input()` 获取传给 `MasterSecret.derive(...)` 的转发盐值。`SecretBytes` 将 `List<Byte>` 包装为类型化密钥载体；编译器尚未生成释放时的自动清零逻辑，因此在需要时调用方应显式覆写敏感缓冲区。

## 快速开始 {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Early -> Handshake -> Master 密钥链（SHA-256）。
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. 派生 AES-128-GCM 密钥（16B）与 IV（12B），然后通过 KeyUpdate 轮换。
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

带 32 字节 SHA-256 抄本摘要的 `"c hs traffic"` 对应的 `HkdfLabel` 线协议编码：

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 字节
[0x20]                                         // 上下文长度 = 32
[Hash(ClientHello || ServerHello)]             // 32 字节上下文
```

## `Derive-Secret`（§7.1） {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

定义在 `core.net.tls13.keyschedule.derive_secret` 中的规范标签（全部互不相同以实现域分离）：

| 标签 | 用途 |
| --- | --- |
| `"ext binder"` | 外部 PSK 绑定密钥 |
| `"res binder"` | 会话恢复 PSK 绑定密钥 |
| `"c e traffic"` | 客户端早期流量（0-RTT） |
| `"e exp master"` | 早期导出主密钥 |
| `"c hs traffic"` | 客户端握手流量 |
| `"s hs traffic"` | 服务端握手流量 |
| `"c ap traffic"` | 客户端应用流量 |
| `"s ap traffic"` | 服务端应用流量 |
| `"exp master"` | 导出主密钥 |
| `"res master"` | 会话恢复主密钥 |
| `"derived"` | 调度阶段之间的转发标签 |
| `"finished"` | `Finished` MAC 密钥派生 |
| `"key"` / `"iv"` | 每记录 AEAD 密钥与静态 IV |
| `"traffic upd"` | `KeyUpdate` 密钥轮换 |
| `"resumption"` | `NewSessionTicket` 到 PSK 的派生 |

## Early、Handshake 与 Master 密钥（§7.1） {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          （若无 PSK 则为全零）
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- 使用 `EarlySecret.derive_no_psk(hash)` 或 `EarlySecret.derive_with_psk(hash, psk)` 构造。
- `early.early_exporter_master(&client_hello_hash)` 接收截至完整 `ClientHello`（含 PSK 绑定器）的抄本摘要，对于 SHA-256 返回 32 字节，对于 SHA-384 返回 48 字节。`core.net.tls13.handshake.early_data.derive` 同时计算 `client_early_traffic` 与 `early_exporter_master`。
- 使用 `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` 配合 `BinderFlavor.ResumptionBinder` 或 `BinderFlavor.ExternalBinder` 派生 PSK 绑定密钥。

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE 共享密钥)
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

## 从流量密钥到 AEAD 密钥与 `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` 派生每记录 AEAD 密钥与 12 字节静态 IV：

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` 对 AES-128-GCM / AES-128-CCM 返回 16 字节，对 AES-256-GCM / ChaCha20-Poly1305 返回 32 字节。主动协商支持的密码套件（`CipherSuite.is_supported()`）为 `TlsAes128GcmSha256`、`TlsAes256GcmSha384` 与 `TlsChaCha20Poly1305Sha256`。

### `KeyUpdate` 轮换（§4.6.3） {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` 推进应用流量密钥：

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

由会话/调用方追踪的 RFC 8446 §4.6.3 密钥更新协议不变量（`TrafficSecret.next_generation()` 派生下一个密钥而不存储代际计数器）：

- 每个方向单调推进其代际（`generation + 1`）。
- 发送端与接收端代际之间的差值保持在至多 `1` 以内。
- 通过 `AeadState.new` 安装新一代的 `AeadState` 会将每记录序列计数器重置为 `0`。

### `Finished` MAC 密钥与导出器（§4.4.4、§7.5） {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` 展开 `"finished"` 以生成用于 `Finished` 验证的 HMAC 密钥。
- `MasterSecret.exporter_master(&transcript_after_server_fin)` 与 `EarlySecret.early_exporter_master(&transcript_after_ch)` 暴露符合 RFC 8446 §7.5 的导出主密钥，用于 RFC 5705 密钥材料导出器（`derive_secret_with_empty_transcript` + `hkdf_expand_label`）。
- QUIC 数据包保护**不**使用 RFC 5705 导出器：依据 RFC 9001 §5.1，`core.net.quic.connection_sm.keys.derive_space_keys` 直接使用 `"quic key"`、`"quic iv"` 与 `"quic hp"` 展开 TLS 1.3 `TrafficSecret`，而 `rotate_space_keys` 在派生下一组密钥和 IV 之前使用 `"quic ku"` 推进密钥。

## 另请参阅 {#see-also}

- [`core.net.tls13` 概览](/zh/docs/stdlib/net/tls/) —— 模块地图与状态。
- [记录层](/zh/docs/stdlib/net/tls/record-layer) —— 将 `TrafficKeys` 安装到 `AeadState`。
- [QUIC 密码学](/zh/docs/stdlib/net/quic/crypto) —— 从 TLS 1.3 流量密钥派生 QUIC 密钥。
