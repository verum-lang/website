---
sidebar_position: 5
title: "Tầng bản ghi TLS 1.3 (RFC 8446 §5)"
description: "Đóng khung bản rõ ngoài, đệm bản rõ trong, niêm phong/mở AEAD, tính đơn điệu của bộ đếm tuần tự và lắp ghép lại phân mảnh bắt tay."
status: partial
status_detail: "Toàn bộ các bộ kiểm thử core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} và bộ kiểm thử tổng thể core-tests/net/tls13 đạt dưới trình thông dịch, bao phủ đóng khung TlsPlaintext/TLSInnerPlaintext, niêm phong/mở và từ chối giả mạo trên AeadState cho AES-128-GCM và ChaCha20-Poly1305, seal_all và HandshakeReassembler; mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/vi/docs/stdlib/net/tls/record-layer"
---

# Tầng bản ghi TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` triển khai lớp đóng khung bản ghi nằm giữa các payload bắt tay/ứng dụng TLS 1.3 và luồng giao vận. Mô-đun này mô hình hóa hai vật mang (carrier) theo RFC 8446:

- **`TlsPlaintext`** — các bản ghi trước mã hóa (các lượt bắt tay đầu và bản ghi tương thích `ChangeCipherSpec` kế thừa).
- **`TLSCiphertext`** — các bản ghi được bảo vệ bằng AEAD, do `AeadState` niêm phong và mở sau khi cài đặt khóa lưu lượng.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Niêm phong với 3 byte đệm bên trong; kiểu nội dung ngoài luôn là 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Thẻ bị giả mạo thất bại với AeadFailure và không tăng rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Khôi phục thẻ giúp xác thực bản rõ trong và tăng rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Bản ghi ngoài (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 trong {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // luôn là 0x0303 trên dây
    uint16          length;
    opaque          fragment[length];
}
```

Các điểm mã `ContentType` (`core.net.tls13.record.content_type`):

| Mã | Biến thể | Công dụng |
| :---: | --- | --- |
| `0` | `Invalid` | Không bao giờ ghi; bị từ chối khi nhận |
| `20` | `ChangeCipherSpec` | Tương thích middlebox kế thừa (§D.4) |
| `21` | `Alert` | Cảnh báo và lỗi nghiêm trọng (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` và các thông điệp bắt tay khác |
| `23` | `ApplicationData` | Kiểu bản ghi ngoài cho mọi bản ghi TLS 1.3 đã mã hóa |
| khác | `Unknown(UInt8)` | Điểm mã dây không nhận diện được |

Các giới hạn độ dài trong `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) và `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode` từ chối các phân mảnh vượt quá `MAX_PLAINTEXT_SIZE` bằng `RecordEncodeError.FragmentTooLarge(Int)`. Các trường trên `TlsPlaintext` mang phạm vi hiển thị `public(in core.net)`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Một bản ghi `Handshake` rỗng được mã hóa thành tiêu đề 5 byte `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Bản rõ trong (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Các bản ghi đã mã hóa luôn mang kiểu nội dung ngoài là `ApplicationData` (`23`). Bên trong bản mã AEAD, payload bên trong đã giải mã có bố cục:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // ContentType thực sự bên trong
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` quét ngược qua các byte đệm 0 ở cuối để tìm ra `ContentType` thực sự:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Các biến thể lỗi trong `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — bộ đệm đã giải mã rỗng hoặc toàn số 0, không có byte kiểu nội dung khác 0 nào.
- `RecordDecodeError.InvalidInnerType` — kiểu nội dung bên trong giải mã được là `ContentType.Invalid` (`0`).

## Niêm phong và mở AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Mỗi chiều lưu lượng sở hữu một `AeadState` được khởi tạo qua `AeadState.new(kind, key, iv)` (kiểm tra bộ đếm tuần tự qua `seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce 12 byte cho từng bản ghi (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` được XOR theo thứ tự byte big-endian vào 8 byte cuối của `iv`; 4 byte đầu của `iv` đi qua nguyên vẹn.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Trả về `Tls13RecordError.SequenceOverflow` nếu `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Dựng bản rõ trong (`content || content_type || zeros[padding_len]`). Trả về `Tls13RecordError.PlaintextTooLarge(inner.len())` nếu `inner.len() > MAX_PLAINTEXT_SIZE` (một bản ghi không đệm chứa tối đa `MAX_PLAINTEXT_SIZE - 1` byte nội dung).
3. Tạo tiêu đề ngoài 5 byte `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) làm AAD.
4. Niêm phong `inner` dưới `(key, nonce, aad)`, tăng `seq += 1`, và trả về `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Từ chối với `SequenceOverflow` tại giá trị cực đại của `UInt64`, hoặc `CiphertextTooShort` nếu `record.len() < 5 + tag_len`.
2. Yêu cầu kiểu ngoài là `ApplicationData` (nếu không trả về `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE`, và `record.len() == 5 + ct_len` (nếu không trả về `CiphertextTooShort`).
3. Kiểm chứng thẻ AEAD bằng tiêu đề ngoài 5 byte làm AAD; lỗi thẻ trả về `Tls13RecordError.AeadFailure` mà không tăng `seq`.
4. Tăng `seq += 1` và bóc bỏ phần đệm/kiểu bên trong; bản rõ trong sai định dạng trả về `Tls13RecordError.InnerPlaintextMalformed`.

## Danh mục lỗi (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Biến thể | Nguyên nhân |
| --- | --- |
| `SequenceOverflow` | Bộ đếm tuần tự chạm mức `2⁶⁴ − 1`; bên gọi phải đổi khóa (`KeyUpdate`) hoặc đóng kết nối |
| `AeadFailure` | Xác minh thẻ AEAD thất bại, độ dài khóa không khớp `AeadKind`, hoặc họ mật mã không được hỗ trợ |
| `PlaintextTooLarge(Int)` | Bản rõ trong vượt quá `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Bản ghi ngắn hơn `5 + tag_len`, độ dài vượt `MAX_CIPHERTEXT_SIZE`, hoặc lệch độ dài ngoài |
| `BadContentType` | Kiểu bản ghi ngoài không phải `ApplicationData` (`23`) sau khi đã bật mã hóa |
| `InnerPlaintextMalformed` | Bản rõ đã xác thực thiếu `ContentType` bên trong hợp lệ |

## Các họ mật mã AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // khóa 16, thẻ 16 — bắt buộc §9.1
    | Aes256Gcm                  // khóa 32, thẻ 16 — khuyến nghị §9.1
    | ChaCha20Poly1305           // khóa 32, thẻ 16 — bắt buộc §9.1
    | Aes128Ccm                  // khóa 16, thẻ 16 — phân tích được, không thương lượng
    | Aes128Ccm8                 // khóa 16, thẻ 8  — phân tích được, không thương lượng
    | Unknown;
```

`AeadKind` phơi bày `key_len()`, `iv_len()` (`12`) và `tag_len()` (`8` cho `Aes128Ccm8`, `16` cho các biến thể khác). `AeadState.seal` và `AeadState.open` thực thi `Aes128Gcm`, `Aes256Gcm` và `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8` và `Unknown` trả về `Tls13RecordError.AeadFailure`.

## Phân mảnh và lắp ghép lại thông điệp bắt tay (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — chia nhỏ `data` và niêm phong từng mảnh với độ dài đệm bằng 0 (một lát cắt rỗng phát ra 0 byte và giữ nguyên `seq`). Vì `AeadState.seal` cưỡng chế `inner.len() <= MAX_PLAINTEXT_SIZE` sau khi nối thêm 1 byte `ContentType` bên trong, các mảnh có kích thước đầy đủ `MAX_PLAINTEXT_SIZE` byte sẽ kích hoạt `PlaintextTooLarge`.
- `HandshakeReassembler` — đệm các phân mảnh bản ghi `Handshake` đã giải mã qua `push(&mut self, bytes: &[Byte])`, báo cáo độ dài đang đệm qua `buffered(&self) -> Int`, và trích xuất các thông điệp bắt tay đóng khung 4 byte hoàn chỉnh qua `take_next(&mut self) -> Maybe<List<Byte>>`.

## Xem thêm {#see-also}

- [Tổng quan `core.net.tls13`](/vi/docs/stdlib/net/tls/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Lịch trình khóa](/vi/docs/stdlib/net/tls/keyschedule) — dẫn xuất khóa và IV cho `AeadState`.
- [`core.net.tls`](/vi/docs/stdlib/net#tls-transport) — `TlsStream` và giảm tải kTLS trên Linux (`enable_ktls`).
