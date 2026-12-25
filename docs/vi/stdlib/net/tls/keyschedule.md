---
sidebar_position: 4
title: Lịch trình khóa TLS 1.3 (RFC 8446 §7)
description: HKDF-Expand-Label, Derive-Secret và chuỗi bí mật early → handshake → master → traffic.
locale: "vi"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/vi/docs/stdlib/net/tls/keyschedule"
---

# Lịch trình khóa TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` cài đặt toàn bộ chuỗi bí mật early → handshake →
application với các giai đoạn được định kiểu. Lịch trình đi qua bốn kiểu bí mật
(`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`), lưu trữ vật
liệu thô trong `SecretBytes`:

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

Mỗi phép chuyển tiếp giai đoạn là một phương thức trên kiểu của giai đoạn hiện
tại: bạn dẫn xuất muối cho `HandshakeSecret.derive(...)` qua
`EarlySecret.to_handshake_input()` và muối cho `MasterSecret.derive(...)` qua
`HandshakeSecret.to_master_input()`. `SecretBytes` bọc `List<Byte>` như một vật
mang bí mật định kiểu; việc tự động xóa về không khi hủy hiện chưa được phát
sinh, vì vậy phía gọi cần chủ động giải phóng hoặc ghi đè các bộ đệm nhạy cảm
khi cần thiết.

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

Cấu trúc trên dây chính xác từng byte theo RFC 8446 §7.1 của `HkdfLabel` cho
`"c hs traffic"`:

```
[0x00 0x20]                                    ← length = 32
[0x12]                                         ← độ dài "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 byte
[0x20]                                         ← độ dài context = 32
[Hash(ClientHello || ServerHello)]             ← các byte context
```

Xem [`hkdf_expand_label_kat`](#references) và
[`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Danh mục nhãn (`core.net.tls13.keyschedule.derive_secret`):

| Nhãn | Mục đích |
|-------|---------|
| `"ext binder"` | Khóa binder cho PSK bên ngoài |
| `"res binder"` | Khóa binder cho PSK nối lại phiên |
| `"c e traffic"` | Lưu lượng sớm của máy khách (0-RTT) |
| `"e exp master"` | Bí mật chính bộ xuất sớm |
| `"c hs traffic"` | Lưu lượng bắt tay của máy khách |
| `"s hs traffic"` | Lưu lượng bắt tay của máy chủ |
| `"c ap traffic"` | Lưu lượng ứng dụng của máy khách |
| `"s ap traffic"` | Lưu lượng ứng dụng của máy chủ |
| `"exp master"` | Bí mật chính bộ xuất |
| `"res master"` | Bí mật chính nối lại phiên |
| `"derived"` | Nhãn chuyển tiếp giữa các giai đoạn |
| `"finished"` | Dẫn xuất khóa Finished-MAC |
| `"key"` / `"iv"` | Khóa / IV AEAD cho từng bản ghi |
| `"traffic upd"` | Xoay khóa KeyUpdate |
| `"resumption"` | Dẫn xuất NST → PSK |

Xem [`derive_secret_label_distinct`](#references) (hỗ trợ V1).

## Bí mật ban đầu (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 số 0 nếu không có PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` nhận giá trị băm bản ghi tiến
trình đi hết toàn bộ `ClientHello`, bao gồm cả các PSK binder, và trả về
`Result<SecretBytes, HkdfError>`. Đầu ra dài 32 byte cho SHA-256 và 48 byte cho
SHA-384. Trình trợ giúp dữ liệu sớm (`core.net.tls13.handshake.early_data.derive`)
gọi phương thức này và dẫn xuất `client_early_traffic` song song với nó.

Chọn khóa PSK binder bằng `derive_binder_key(&early, flavor)` từ
`core.net.tls13.handshake.psk`. Dùng `BinderFlavor.ResumptionBinder` cho vé
phiên và `BinderFlavor.ExternalBinder` cho PSK cấp phát từ bên ngoài. Lựa chọn
này xác định nhãn HKDF mà lịch trình khóa sử dụng và tách biệt hai binder MAC
cho cùng một PSK và bản ghi tiến trình.

`EarlySecret.derive_no_psk(hash)` tạo biến thể không PSK trong đó đầu vào PSK là
vectơ toàn số không; `EarlySecret.derive_with_psk(hash, psk)` trích xuất từ một
PSK được cung cấp. Xem [`early_secret_paths`](#references) và
[`early_data_budget`](#references).

## Bí mật bắt tay (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Bí mật chính (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 số 0)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Bí mật lưu lượng → Khóa AEAD {#traffic-secret-aead-keys}

Khóa và IV cho từng bản ghi được dẫn xuất bởi
`TrafficSecret.derive_keys(key_len, 12)` thông qua `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` cho 16 byte đối với AES-128-GCM / AES-128-CCM và 32 byte
đối với AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` đàm phán
chủ động `TlsAes128GcmSha256`, `TlsAes256GcmSha384` và
`TlsChaCha20Poly1305Sha256`.

## Xoay khóa KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` đẩy bí mật lưu lượng ứng dụng lên thế hệ kế
tiếp:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Định lý V2 ([`v2_key_update_theorem`](#references)) xác minh:

- Tính đơn điệu của bộ đếm: `generation_{N+1} = generation_N + 1` theo từng hướng.
- Giới hạn chênh lệch giữa hai bên: `|generation_tx - generation_rx| ≤ 1` tại mọi thời điểm.
- Đặt lại số thứ tự theo từng bản ghi: `record_seq = 0` trên mỗi thế hệ mới.

## Khóa Finished MAC {#finished-mac-key}

`TrafficSecret.finished_key()` dẫn xuất khóa MAC cho các thông điệp `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(toàn bộ dữ liệu))
```

## Bộ xuất (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` và
`EarlySecret.early_exporter_master(&transcript_after_ch)` phơi bày các bí mật
chính bộ xuất theo RFC 8446 §7.5. Phía gọi cài đặt các bộ xuất RFC 5705 tùy
chỉnh kết hợp chúng với `derive_secret_with_empty_transcript` và
`hkdf_expand_label`.

QUIC **không** sử dụng bộ xuất RFC 5705 cho bảo vệ gói: theo RFC 9001 §5.1,
`core.net.quic.connection_sm.keys.derive_space_keys` mở rộng trực tiếp
`TrafficSecret` của TLS 1.3 bằng `HKDF-Expand-Label` với các nhãn `"quic key"`,
`"quic iv"`, `"quic hp"` và `"quic ku"` (cho cập nhật khóa).

## Định lý V1 {#v1-theorem}

`derive_secret` có tính đơn ánh theo nhãn: các nhãn phân biệt tạo ra các byte
đầu ra phân biệt dưới giả định HMAC chuẩn. V1
([`v1_derive_secret_theorem`](#references)) xác minh tĩnh tính phân biệt của
danh mục nhãn và hợp đồng độ dài đầu ra thông qua `verum verify`.

## Tài liệu tham chiếu {#references}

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
