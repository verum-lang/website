---
sidebar_position: 5
title: "Tầng bản ghi TLS 1.3 (RFC 8446 §5)"
description: "Đóng khung bản rõ ngoài, đệm bản rõ trong, niêm phong/mở AEAD và tính đơn điệu của bộ đếm tuần tự."
locale: "vi"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/vi/docs/stdlib/net/tls/record-layer"
---

# Tầng bản ghi TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` hiện thực lớp bọc bản ghi nằm giữa quá trình
phát thông điệp bắt tay và mạng. Lớp này có hai vật mang (carrier):

- **TLSPlaintext** — các bản ghi trước mã hóa (bắt tay sớm,
  ChangeCipherSpec giả để tương thích với middlebox).
- **TLSCiphertext** — các bản ghi được niêm phong AEAD sau khi cài đặt khóa.

## Bản ghi ngoài (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, one of {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Các mã điểm `ContentType` (`core.net.tls13.record.content_type`):

| Mã | Tên | Công dụng |
|:---:|------|-----|
| 0 | `Invalid` | Không bao giờ được ghi; bị từ chối khi nhận |
| 20 | `ChangeCipherSpec` | Bản ghi giả kế thừa, tương thích middlebox §D.4 |
| 21 | `Alert` | Cảnh báo mức cảnh báo/nghiêm trọng (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Loại ngoài của mọi bản ghi đã mã hóa |
| khác | `Unknown(UInt8)` | Mã điểm truyền dẫn không nhận diện được |

Hằng số: `legacy_record_version` luôn là `0x0303` trên đường truyền
(giá trị đánh dấu TLS 1.2 — phiên bản thực sự được thương lượng qua
`supported_versions`).

Giới hạn độ dài phân mảnh trong `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) và `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` từ chối các phân mảnh lớn hơn
`MAX_PLAINTEXT_SIZE` bằng lỗi `RecordEncodeError.FragmentTooLarge(Int)`.
Các trường của `TlsPlaintext` có phạm vi `public(in core.net)`, do đó
các bản ghi bản rõ được khởi tạo bởi tầng bắt tay và tầng phiên bên
trong `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Bố cục chính xác từng byte cho một bản ghi Handshake rỗng:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

Xem [`tls_plaintext_encode_kat`](#references).

## Bản rõ trong (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Sau khi cài đặt khóa, đường truyền mang bản mã; khối dữ liệu trong đã
giải mã có hình dạng như sau:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← real type
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

ContentType *ngoài* luôn là `ApplicationData` (23) bất kể loại bên
trong là gì. Sau khi giải mã, `parse_inner_plaintext` quét ngược các
byte zero ở cuối để tìm byte `ContentType` thực sự:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Các điều kiện từ chối (`RecordDecodeError` trong `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — khối dữ liệu rỗng hoặc toàn
  byte zero (chỉ có phần đệm; không tồn tại byte content-type khác zero).
- **`RecordDecodeError.InvalidInnerType`** — biến thể lỗi dành riêng
  khi loại nội dung bên trong được giải mã là `ContentType.Invalid` (`0`).

Xem [`inner_plaintext_roundtrip`](#references).

## Niêm phong / mở AEAD (§5.2) {#aead-seal-open-5-2}

`AeadState` theo từng hướng nắm giữ khóa lưu lượng, IV tĩnh và bộ đếm
tuần tự tăng đơn điệu (các trường là riêng tư; khởi tạo bằng
`AeadState.new(kind, key, iv)` và kiểm tra bộ đếm bằng `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce cho từng bản ghi (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` được XOR theo thứ tự byte big-endian vào *8 byte cuối* của `iv`;
4 byte đầu của `iv` đi qua nguyên vẹn.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Trả về `Tls13RecordError.SequenceOverflow` nếu `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Xây dựng bản rõ trong (`content || content_type || zeros[padding_len]`).
   Từ chối với `Tls13RecordError.PlaintextTooLarge(inner.len())` nếu
   `inner.len() > MAX_PLAINTEXT_SIZE` (do đó một bản ghi không đệm mang
   tối đa `MAX_PLAINTEXT_SIZE - 1` byte nội dung).
3. Tính AAD = tiêu đề ngoài 5 byte `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   trong đó `ct_len = inner.len() + tag_len`.
4. Tính nonce theo công thức trên và niêm phong `inner` với `(key, nonce, aad)`.
5. Tăng `seq += 1` và phát ra tiêu đề ngoài + bản mã.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Từ chối với `SequenceOverflow` nếu `seq >= 0xFFFFFFFFFFFFFFFF_u64`, và
   `CiphertextTooShort` nếu `record.len() < 5 + tag_len`.
2. Yêu cầu loại ngoài là `ApplicationData` (nếu không thì `BadContentType`).
   Kiểm tra độ dài tiêu đề 16-bit `ct_len <= MAX_CIPHERTEXT_SIZE` và
   `record.len() == 5 + ct_len` (nếu không thì `CiphertextTooShort`).
3. Dẫn xuất nonce từ IV tĩnh và số tuần tự hiện tại, rồi xác thực bản
   mã với tiêu đề ngoài 5 byte làm AAD. Thẻ không hợp lệ hoặc sai khóa
   trả về `Tls13RecordError.AeadFailure` và giữ nguyên `seq`.
4. Sau khi xác thực thành công, tăng `seq += 1` và phân tích loại nội
   dung bên trong cùng tải trọng. Bản rõ trong sai định dạng trả về
   `Tls13RecordError.InnerPlaintextMalformed` sau khi đã tăng bộ đếm.

Hợp đồng về tính đơn điệu của bộ đếm tuần tự được kiểm tra trong
[`v8_aead_seq_theorem`](#references).

## Danh mục lỗi {#error-catalogue}

Mount `Tls13RecordError` từ `core.net.tls13` (hoặc `core.net.tls13.record`)
để khớp các lỗi tầng bản ghi:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — bộ đếm tuần tự đã đạt giá trị tối đa của `UInt64`
  (`2⁶⁴ − 1`); bên gọi phải đổi khóa lại (rekey) hoặc đóng kết nối.
- `AeadFailure` — xác minh thẻ thất bại, độ dài khóa không khớp
  `AeadKind`, hoặc họ mật mã không được hỗ trợ cho việc niêm phong/mở.
  Cả hai trường hợp bị giả mạo và sai khóa đều được bao phủ trong
  [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — độ dài bản rõ trong vượt quá
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — bản ghi ngắn hơn `5 + tag_len`, trường độ dài
  vượt quá `MAX_CIPHERTEXT_SIZE`, hoặc độ dài ngoài không khớp với độ dài bộ đệm.
- `BadContentType` — loại của bản ghi ngoài nhận được ≠ `ApplicationData`
  sau khi cài đặt khóa.
- `InnerPlaintextMalformed` — tải trọng đã xác thực không chứa
  `ContentType` bên trong hợp lệ.

## Các họ mật mã AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // key 16, tag 16 — mandatory §9.1
    | Aes256Gcm                  // key 32, tag 16 — recommended §9.1
    | ChaCha20Poly1305           // key 32, tag 16 — mandatory §9.1
    | Aes128Ccm                  // key 16, tag 16 — parsed, not negotiated
    | Aes128Ccm8                 // key 16, tag 8  — parsed, not negotiated
    | Unknown;
```

`AeadKind` cung cấp `key_len()`, `iv_len()` (luôn là `12`), và `tag_len()`
(`8` cho `Aes128Ccm8`, `16` cho các loại còn lại); xem [`aead_kind_sizes`](#references).
`AeadState.seal` và `AeadState.open` hiện thực `Aes128Gcm`, `Aes256Gcm`, và
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8`, và `Unknown` được phân tích
để chẩn đoán bộ mật mã và trả về `Tls13RecordError.AeadFailure` nếu được
truyền vào `seal` hoặc `open`.

## Phân mảnh (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` cung cấp hai hàm trợ giúp:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  chia `data` thành các đoạn có kích thước tối đa `MAX_PLAINTEXT_SIZE` byte
  và niêm phong từng đoạn với phần đệm bằng không (một lát cắt rỗng phát ra
  không byte và không tăng `seq`). Lưu ý rằng `AeadState.seal` kiểm tra
  `inner.len() <= MAX_PLAINTEXT_SIZE` sau khi nối thêm `ContentType` bên
  trong 1 byte, vì vậy một bản ghi đơn không đệm chứa được tối đa
  `MAX_PLAINTEXT_SIZE - 1` byte nội dung; các đoạn đủ `MAX_PLAINTEXT_SIZE`
  byte sẽ kích hoạt `PlaintextTooLarge`.
- `HandshakeReassembler` — đệm các tải trọng bản ghi `Handshake` đã mở
  qua `push(&mut self, bytes: &[Byte])`, báo cáo độ dài đang đệm bằng
  `buffered(&self) -> Int`, và rút ra các thông điệp bắt tay hoàn chỉnh
  được đóng khung 4 byte (1 byte loại + độ dài 24-bit big-endian + thân)
  bằng `take_next(&mut self) -> Maybe<List<Byte>>`.

Xem [`fragment_reassembler`](#references) và
[`seal_all_fragmenting`](#references).

## Tài liệu tham khảo {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
