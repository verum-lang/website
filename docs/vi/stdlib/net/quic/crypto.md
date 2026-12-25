---
sidebar_position: 4
title: Mật mã học QUIC (RFC 9001)
description: Dẫn xuất bí mật Initial, niêm phong/mở niêm phong AEAD theo từng gói tin, bảo vệ tiêu đề, thẻ toàn vẹn Retry và cập nhật khóa.
locale: "vi"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/vi/docs/stdlib/net/quic/crypto"
---

# Mật mã học QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

Lịch trình khóa QUIC v1 dẫn xuất các khóa riêng biệt cho từng chiều lưu lượng.
Các thao tác gói tin chấp nhận một giá trị `QuicSpaceKeys` mờ (opaque).

## Dẫn xuất bí mật Initial (§5.2) {#initial-secret-derivation-5-2}

CID đích của máy khách làm hạt giống cho lịch trình khóa Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Giá trị đáp án chuẩn RFC 9001 §A.1 cho DCID máy khách `0x8394c8f03e515708`:

| Đầu ra | Giá trị kỳ vọng |
|--------|-----------------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` nhận ID kết nối đích ban đầu từ gói Initial của
máy khách. Gọi `client_packet_keys()` trên kết quả của nó đối với các gói tin
do máy khách gửi, hoặc `server_packet_keys()` đối với các gói tin do máy chủ gửi.
Cả hai phương thức đều trả về `Result<QuicSpaceKeys, QuicKeyError>`.

Xem [`rfc9001_initial_secret_kat`](#references) và
[`initial_salt_label_kat`](#references).

## AEAD theo từng gói tin (§5.3) {#per-packet-aead-5-3}

Kết nối sử dụng AES-128-GCM cho các gói tin Initial. Đối với lưu lượng bắt tay
và ứng dụng, `derive_space_keys(secret, suite)` nhận một `TrafficSecret` TLS
và `AeadKind` đã đàm phán. Nó hỗ trợ AES-128-GCM, AES-256-GCM và
ChaCha20-Poly1305. Các bộ thuật toán khác trả về
`QuicKeyError.UnsupportedAlgorithm`.

Sau mỗi gói tin nhận được, bộ bơm kết nối cài đặt mọi khóa Handshake đã được
TLS cung cấp trước khi mở gói tin tiếp theo trong cùng một datagram. Máy khách
gửi bằng bí mật lưu lượng bắt tay của máy khách và máy chủ gửi bằng bí mật
lưu lượng bắt tay của máy chủ.

```
nonce       = iv XOR pad_left_64(packet_number, 12 byte)
aad         = các byte tiêu đề bản rõ (cho đến hết trường PN)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = 16 byte cuối của ciphertext
```

Bộ đếm tuần tự tăng đơn điệu nghiêm ngặt — mỗi lần `seal` / `open` thành công
sẽ tăng bộ đếm PN tiếp theo của không gian đó lên đúng một đơn vị (định lý V8,
[`v8_aead_seq_theorem`](#references)). Việc vượt qua ranh giới PN giữa các
không gian PN không gắn kết chúng lại với nhau: Initial, Handshake và
Application độc lập với nhau (định lý V4,
[`v4_pn_monotonic_theorem`](#references)).

## Bảo vệ tiêu đề (§5.4) {#header-protection-5-4}

Sau khi niêm phong phần tải, QUIC bảo vệ byte đầu tiên và các byte số hiệu
gói tin bằng một mặt nạ dẫn xuất từ mẫu bản mã (ciphertext sample):

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 byte)
mask   = 5 byte đầu tiên của:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — bộ AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — bộ ChaCha20
```

Các bit được áp dụng:

- **Byte đầu tiên:** 4 bit thấp (tiêu đề dài) hoặc 5 bit thấp (tiêu đề ngắn)
  XOR với `mask[0]`.
- **Các byte số hiệu gói tin:** mỗi byte trong trường PN thực hiện phép XOR với
  `mask[1 + i]`.

Biến thể khóa HP được mã hóa dưới dạng `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` hoặc `HpKey.ChaCha20Block([Byte;32])`
— được khởi tạo tại thời điểm dẫn xuất khóa dựa trên họ AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

Các KAT:

- [`hp_mask_aes_roundtrip`](#references) — mặt nạ AES-128 / AES-256
  xác định + phép áp dụng là nghịch đảo XOR + kẹp byte đầu tiên (0x0F cho tiêu đề dài,
  0x1F cho tiêu đề ngắn).
- [`rfc9001_chacha20_hp_kat`](#references) — dẫn xuất HP ChaCha20.

## Thẻ toàn vẹn Retry (§5.8) {#retry-integrity-tag-5-8}

Gói tin Retry không mang phần tải mã hóa; 16 byte cuối của nó xác thực
toàn bộ tiêu đề Retry cộng với DCID ban đầu:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Các hằng số cố định:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Truyền ID đích ban đầu có tiền tố độ dài cùng các byte Retry đã nhận đứng
trước thẻ thành một lát cắt (slice) duy nhất cho `compute_retry_integrity_tag(pseudo)`,
hàm này trả về trực tiếp thẻ `[Byte; 16]`. `verify_retry_integrity_tag(pseudo, &wire_tag)`
trả về `Bool` sau khi kiểm tra thẻ 16 byte.

Ở tầng kết nối (`core.net.quic.connection_sm.retry`), hãy gọi
`accept_retry(wire, original_dcid, client_scid)` với toàn bộ gói tin nhận được.
Hàm trả về `Result<RetryAcceptOutcome, RetryError>`, kiểm tra ID đích và
xác thực các byte tiêu đề gốc, bao gồm cả bốn bit thấp của byte đầu tiên. Khi
thành công, `into_parts()` trả về `(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)`
— ID nguồn của máy chủ, token thử lại (retry token), khóa ghi của máy khách và
khóa ghi của máy chủ. Sử dụng ID đó làm đích cho gói Initial tiếp theo. Các
tay nắm khóa mờ hỗ trợ bảo vệ gói tin QUIC theo các chiều tương ứng.
[RFC 9001 Phụ lục A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Cập nhật khóa (§6) {#key-update-6}

RFC 9001 §6 xoay vòng các khóa lưu lượng 1-RTT thông qua chuỗi bí mật lưu lượng
ứng dụng của TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
trả về `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` chứa bí mật lưu
lượng theo chiều tiếp theo, khóa gói tin và IV. Các khóa gói tin trả về vẫn giữ
nguyên khóa bảo vệ tiêu đề. Bit Key Phase của tiêu đề ngắn phân biệt các thế hệ
kế tiếp nhau. Bên gửi có thể khởi tạo một lần cập nhật khác sau khi một ACK xác
nhận gói tin từ thế hệ hiện tại. [RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Tái hợp luồng CRYPTO {#crypto-stream-reassembly}

Mỗi mức mã hóa có một `CryptoStream` riêng trong
`core.net.quic.connection_sm.handshake_driver`. Phương thức
`insert(offset, bytes)` của nó trả về một `Result`. Nó đệm các dải ngoài thứ tự,
nối các dải liền kề và chấp nhận các lần truyền lại khớp nhau. Dải đệm chồng lấn
mâu thuẫn và các độ lệch vượt quá giới hạn luồng 62-bit sẽ trả về
`TlsError.IllegalParameter`. Các byte đứng trước con trỏ đọc đã được chuyển giao.
`drain_readable()` trả về tiền tố liên tiếp, và `reserve_outbound(n)` đặt trước một
dải đã kiểm tra cho các byte đi ra.

Trình điều khiển bắt tay chờ đủ tiêu đề và phần thân của thông điệp bắt tay TLS
trước khi chuyển trạng thái TLS. `completion()` mượn kết quả bắt tay máy khách
hoặc máy chủ đã hoàn tất. Bộ bơm dẫn xuất các khóa gửi và nhận của ứng dụng
theo vai trò của điểm cuối.

## Tài liệu tham chiếu {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
