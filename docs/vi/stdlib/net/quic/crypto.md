---
sidebar_position: 4
title: "Mật mã học QUIC (RFC 9001)"
description: "Dẫn xuất bí mật Initial, niêm phong và mở niêm phong AEAD theo từng gói tin, bảo vệ tiêu đề, thẻ toàn vẹn Retry, cập nhật khóa và lắp ráp lại luồng CRYPTO."
status: partial
status_detail: "Nhãn mật mã QUIC, dẫn xuất khóa Initial, bảo vệ tiêu đề, thẻ toàn vẹn Retry, cập nhật khóa và lắp ráp lại luồng CRYPTO có độ bao phủ tuân thủ một phần trên trình thông dịch trong core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead vẫn chưa được xác minh."
locale: "vi"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/vi/docs/stdlib/net/quic/crypto"
---

# Mật mã học QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` và `core.net.quic.connection_sm.keys` dẫn xuất các khóa
bảo vệ gói tin và bảo vệ tiêu đề riêng biệt cho từng mức mã hóa và từng chiều
lưu lượng, được phơi bày qua handle mờ đục `QuicSpaceKeys`.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Dẫn xuất các khóa Initial cho máy khách và máy chủ QUIC v1 từ DCID theo RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Tính toán và xác minh thẻ toàn vẹn Retry, sau đó từ chối trường hợp bị sửa đổi 1 bit.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Dẫn xuất bí mật Initial (§5.2) {#initial-secret-derivation-5-2}

ID kết nối đích ban đầu của máy khách làm hạt giống cho lịch trình khóa Initial của QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vector kiểm thử RFC 9001 §A.1 cho DCID máy khách `0x8394c8f03e515708`:

| Đầu ra | Giá trị hex kỳ vọng |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` nhận DCID gốc và trả về `Result<InitialSecrets, HkdfError>`; gọi `client_packet_keys()` hoặc `server_packet_keys()` trên `InitialSecrets` đã giải bọc để lấy `Result<QuicSpaceKeys, QuicKeyError>` theo chiều tương ứng.

## AEAD theo từng gói tin (§5.3) {#per-packet-aead-5-3}

Các gói tin Initial luôn sử dụng `AES-128-GCM`. Đối với lưu lượng Handshake và 1-RTT, `derive_space_keys(&secret, &suite)` mượn một `&TrafficSecret` của TLS 1.3 và `&AeadKind` đã thương lượng, hỗ trợ `Aes128Gcm`, `Aes256Gcm`, và `ChaCha20Poly1305` (các thuật toán khác trả về `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 byte)
aad        = các byte tiêu đề bản rõ (tính đến hết trường số thứ tự gói tin)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = 16 byte cuối của ciphertext
```

Sau mỗi gói tin đi vào, bộ bơm kết nối (connection pump) cài đặt các khóa Handshake mới khả dụng trước khi xử lý các gói tin gộp tiếp theo trong cùng một datagram. Các không gian số thứ tự gói tin (`Initial`, `Handshake`, `Application`) duy trì các số thứ tự độc lập nghiêm ngặt và tăng đơn điệu.

## Bảo vệ tiêu đề (§5.4) {#header-protection-5-4}

Sau khi niêm phong AEAD, QUIC che mờ byte tiêu đề đầu tiên và các byte số thứ tự gói tin bằng một mặt nạ 5 byte dẫn xuất từ mẫu bản mã 16 byte:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 byte
mask   = 5 byte đầu của:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // các bộ mã AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // bộ mã ChaCha20
```

- **Byte đầu tiên**: 4 bit thấp (`0x0F`, tiêu đề dài) hoặc 5 bit thấp (`0x1F`, tiêu đề ngắn) XOR `mask[0]`.
- **Các byte số thứ tự gói tin**: mỗi byte tại `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` mang `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])`, hoặc `ChaCha20Block([Byte; 32])`:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Thẻ toàn vẹn Retry (§5.8) {#retry-integrity-tag-5-8}

16 byte cuối của một gói tin Retry xác thực DCID gốc và tiêu đề Retry bằng các hằng số AES-128-GCM cố định theo RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` trả về `[Byte; 16]`, và `verify_retry_integrity_tag(pseudo, &wire_tag)` trả về `Bool`. Ở tầng kết nối, `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` xác thực CID đích và thẻ rồi trả về `Result<RetryAcceptOutcome, RetryError>`, mà `into_parts()` của nó cho `(server_scid, retry_token, client_keys, server_keys)`.

## Cập nhật khóa (§6) {#key-update-6}

Các khóa lưu lượng 1-RTT xoay vòng qua chuỗi bí mật ứng dụng của TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` mượn `&TrafficSecret` và `&QuicSpaceKeys`, trả về `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` đồng thời bảo toàn khóa bảo vệ tiêu đề. `core.net.quic.key_update.KeyUpdateSm` theo dõi `KeyPhaseUsage`, các giới hạn tính bí mật và các giới hạn tính toàn vẹn theo RFC 9001 §6.6.

## Lắp ráp lại luồng `CRYPTO` {#crypto-stream-reassembly}

Mỗi mức mã hóa duy trì một `CryptoStream` độc lập trong `core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` đệm các dải đến sai thứ tự, gộp các phân đoạn liền kề, chấp nhận các gói truyền lại giống hệt, và từ chối các byte đệm xung đột hoặc các độ lệch vượt quá giới hạn 62-bit bằng `TlsError.IllegalParameter`. `drain_readable()` trả ra các byte liền mạch cho việc phân tích bắt tay TLS, và `reserve_outbound(n)` cấp phát các độ lệch đi ra có kiểm tra.

## Xem thêm {#see-also}

- [Tổng quan `core.net.quic`](/vi/docs/stdlib/net/quic/) — bản đồ mô-đun và trạng thái.
- [Lịch trình khóa TLS 1.3](/vi/docs/stdlib/net/tls/keyschedule) — các đầu vào `TrafficSecret` cho việc dẫn xuất khóa QUIC.
- [Các gói tin QUIC](/vi/docs/stdlib/net/quic/packets) — cách AEAD và bảo vệ tiêu đề bọc các tiêu đề dài và ngắn.
