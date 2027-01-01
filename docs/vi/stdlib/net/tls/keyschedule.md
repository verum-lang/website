---
sidebar_position: 4
title: "Lịch trình khóa TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret và chuỗi bí mật có định kiểu EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule và các bộ kiểm thử mô-đun con chuyên biệt keyschedule/{hkdf_label, derive_secret, schedule} đạt dưới trình thông dịch, bao phủ mã hóa HKDF-Expand-Label, Derive-Secret, dẫn xuất EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key và xoay vòng KeyUpdate trên SHA-256 và SHA-384; mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/vi/docs/stdlib/net/tls/keyschedule"
---

# Lịch trình khóa TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` triển khai toàn bộ chuỗi bí mật early → handshake →
application theo RFC 8446 §7.1 sử dụng các kiểu tách biệt cho từng giai đoạn
(`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`) được lưu trữ
trong `SecretBytes`:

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

Các phép chuyển tiếp giai đoạn là những phương thức tường minh trên kiểu của
giai đoạn hiện tại: lấy muối chuyển tiếp cho `HandshakeSecret.derive(...)` qua
`EarlySecret.to_handshake_input()` và cho `MasterSecret.derive(...)` qua
`HandshakeSecret.to_master_input()`. `SecretBytes` bọc `List<Byte>` như một vật
mang bí mật có định kiểu; việc tự động xóa về không khi hủy (drop) hiện chưa được
trình biên dịch phát sinh, vì vậy bên gọi nên chủ động ghi đè các bộ đệm nhạy cảm
khi cần.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Chuỗi bí mật Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Dẫn xuất khóa AES-128-GCM (16B) + IV (12B), sau đó xoay vòng qua KeyUpdate.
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

Mã hóa trên đường truyền của `HkdfLabel` cho `"c hs traffic"` với giá trị băm
bản ghi tiến trình SHA-256 dài 32 byte:

```text
[0x00 0x20]                                    // độ dài = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 byte
[0x20]                                         // độ dài context = 32
[Hash(ClientHello || ServerHello)]             // 32 byte context
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Các nhãn chuẩn được định nghĩa trong `core.net.tls13.keyschedule.derive_secret`
(tất cả đều phân biệt lẫn nhau để tách biệt miền):

| Nhãn | Mục đích |
| --- | --- |
| `"ext binder"` | Khóa binder PSK bên ngoài |
| `"res binder"` | Khóa binder PSK nối lại phiên |
| `"c e traffic"` | Lưu lượng sớm của máy khách (0-RTT) |
| `"e exp master"` | Bí mật chính bộ xuất sớm |
| `"c hs traffic"` | Lưu lượng bắt tay của máy khách |
| `"s hs traffic"` | Lưu lượng bắt tay của máy chủ |
| `"c ap traffic"` | Lưu lượng ứng dụng của máy khách |
| `"s ap traffic"` | Lưu lượng ứng dụng của máy chủ |
| `"exp master"` | Bí mật chính bộ xuất |
| `"res master"` | Bí mật chính nối lại phiên |
| `"derived"` | Nhãn chuyển tiếp giữa các giai đoạn lịch trình |
| `"finished"` | Dẫn xuất khóa MAC cho `Finished` |
| `"key"` / `"iv"` | Khóa AEAD và IV tĩnh cho từng bản ghi |
| `"traffic upd"` | Xoay bí mật `KeyUpdate` |
| `"resumption"` | Dẫn xuất từ `NewSessionTicket` sang PSK |

## Bí mật ban đầu, bắt tay và chính (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK toàn số không nếu không có)
binder_key   = Derive-Secret(EarlySecret, "res binder" hoặc "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Khởi tạo bằng `EarlySecret.derive_no_psk(hash)` hoặc `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` nhận giá trị băm bản ghi tiến trình đi hết toàn bộ `ClientHello` (bao gồm cả các PSK binder) và trả về 32 byte cho SHA-256 hoặc 48 byte cho SHA-384. `core.net.tls13.handshake.early_data.derive` tính cả `client_early_traffic` và `early_exporter_master`.
- Dẫn xuất khóa PSK binder bằng `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` sử dụng `BinderFlavor.ResumptionBinder` hoặc `BinderFlavor.ExternalBinder`.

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

## Bí mật lưu lượng sang khóa AEAD và `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` dẫn xuất khóa AEAD và IV tĩnh 12 byte cho từng bản ghi:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` cho 16 byte đối với AES-128-GCM / AES-128-CCM và 32 byte
đối với AES-256-GCM / ChaCha20-Poly1305. Các bộ mật mã được đàm phán chủ động
(`CipherSuite.is_supported()`) là `TlsAes128GcmSha256`,
`TlsAes256GcmSha384` và `TlsChaCha20Poly1305Sha256`.

### Xoay vòng `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` đẩy bí mật lưu lượng ứng dụng lên thế hệ tiếp theo:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Các bất biến giao thức cập nhật khóa RFC 8446 §4.6.3 được theo dõi bởi phiên/bên gọi (`TrafficSecret.next_generation()` dẫn xuất bí mật tiếp theo mà không lưu giữ bộ đếm thế hệ):

- Mỗi chiều đẩy thế hệ của nó tăng đơn điệu (`generation + 1`).
- Các thế hệ truyền và nhận giữ cách nhau tối đa `1`.
- Việc cài đặt `AeadState` của thế hệ mới thông qua `AeadState.new` đặt lại bộ đếm số thứ tự cho mỗi bản ghi về `0`.

### Khóa MAC `Finished` và bộ xuất (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` mở rộng `"finished"` để tạo ra khóa HMAC cho việc kiểm chứng `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` và `EarlySecret.early_exporter_master(&transcript_after_ch)` phơi bày các bí mật chính bộ xuất theo RFC 8446 §7.5 cho các bộ xuất vật liệu khóa RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- Bảo vệ gói tin QUIC **không** dùng bộ xuất RFC 5705: theo RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` mở rộng trực tiếp `TrafficSecret` của TLS 1.3 với `"quic key"`, `"quic iv"` và `"quic hp"`, trong khi `rotate_space_keys` đẩy bí mật tiến lên với `"quic ku"` trước khi dẫn xuất khóa và IV tiếp theo.

## Xem thêm {#see-also}

- [Tổng quan `core.net.tls13`](/vi/docs/stdlib/net/tls/) — bản đồ mô-đun và trạng thái.
- [Tầng bản ghi](/vi/docs/stdlib/net/tls/record-layer) — cài đặt `TrafficKeys` vào `AeadState`.
- [Mật mã học QUIC](/vi/docs/stdlib/net/quic/crypto) — dẫn xuất khóa QUIC từ các bí mật lưu lượng TLS 1.3.
