---
title: encoding
description: "Mã hóa và tuần tự hóa dữ liệu (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "vi"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/vi/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Lớp 4.7 — Mã hóa và tuần tự hóa dữ liệu**

Các bộ mã hóa và bộ giải mã viết bằng Verum thuần túy cho mọi định dạng dây truyền mà mã sản xuất thường cần tới. Mô-đun bao phủ các mã hóa văn bản (JSON, Base64/32/58, hex, PEM), các định dạng dây truyền nhị phân (CBOR, MessagePack, DER, varint), và các định dạng con "chuẩn tắc" / "con trỏ" thiết yếu cho khả năng tương tác được xếp lớp phía trên.

## Các mô-đun con {#submodules}

| Mô-đun con | Mục đích | Tham chiếu |
|-----------|---------|-----------|
| `encoding.json` | Phân tích cú pháp JSON thành `JsonValue` và tuần tự hóa | RFC 8259 |
| `encoding.jsonb` | Phong bì JSON nhị phân có tiền tố phiên bản | `core.encoding.jsonb` |
| `encoding.value` | Chuyển đổi qua lại giữa JSON và kiểu `Value` dùng chung | `core.encoding.value` |
| `encoding.jcs` | Lược đồ Chuẩn hóa JSON (xác định cho ký số) | RFC 8785 |
| `encoding.json_pointer` | Cú pháp đường dẫn để tra cứu giá trị con trong JSON | RFC 6901 |
| `encoding.json_patch` | Các phép biến đổi tài liệu JSON Patch | RFC 6902 |
| `encoding.bson` | Bộ giải mã/mã hóa tài liệu JSON nhị phân | BSON v1.1 |
| `encoding.cbor` | Biểu diễn Đối tượng Nhị phân Gọn nhẹ (CBOR) | RFC 8949 |
| `encoding.msgpack` | Bộ mã hóa/giải mã nhị phân MessagePack | spec.md |
| `encoding.base64` | Base64 (+ biến thể an toàn URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (không phân biệt hoa thường, xác thực các bit dư) | RFC 4648 §6 |
| `encoding.base58` | Base58 kiểu Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Bộ mã hóa hex chữ thường + bộ giải mã | RFC 4648 §8 |
| `encoding.pem` | Phong bì văn bản PEM cho các khối dữ liệu DER | RFC 7468 |
| `encoding.varint` | Varint 1–9 byte kiểu SQLite và varint 1/2/4/8 byte kiểu QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | Quy tắc Mã hóa Phân biệt ASN.1 (DER) | X.690 |

**LEB128** (kiểu Protocol Buffers, little-endian) nằm cùng định dạng dây truyền của nó tại `core.protobuf.wire` thay vì bị nhân bản ở đây.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` cài đặt `PartialEq`. Mảng so sánh từng phần tử theo đúng thứ tự.
Đối tượng so sánh các khóa và giá trị tương ứng, không phụ thuộc vào thứ tự chèn. Chuỗi so sánh theo nội dung Unicode của chúng. Thao tác `test` trong JSON Patch dùng cùng phép so sánh này. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` và `JsonFloat` so sánh bằng nhau khi chúng biểu diễn cùng một số.
Ví dụ, số nguyên `9007199254740993` khác với giá trị binary64 `9007199254740992.0`. Một `JsonFloat(Float.nan())` được khởi tạo trực tiếp so sánh không bằng với chính nó, kể cả khi nằm bên trong mảng hoặc đối tượng. Mã tổng quát so sánh các giá trị JSON có thể yêu cầu `PartialEq`.

`parse` đọc toàn bộ tài liệu và từ chối nội dung dư thừa ở cuối, chú thích, dấu phẩy thừa ở cuối và chuỗi nháy đơn. Các khóa đối tượng lặp lại sẽ giữ lại giá trị cuối cùng. `decode` là bí danh cho `parse`; `encode` là bí danh cho `stringify`.

`parse_strict` bổ sung giới hạn byte do người gọi cung cấp và từ chối các khóa lặp lại sau giải mã bằng lỗi `DuplicateKey`, bao gồm cả các cách viết như `"name"` và `"\u006eame"` trong cùng một đối tượng. Nó áp dụng quy tắc đó cho các đối tượng lồng nhau; cùng một khóa ở các đối tượng tách biệt vẫn được phép. Giới hạn tính trên toàn bộ nguồn UTF-8, bao gồm khoảng trắng và chuỗi thoát, trước khi tạo các chuỗi hoặc bộ chứa JSON. Tài liệu vượt quá kích thước trả về `DocumentTooLarge`; giới hạn âm trả về `InvalidLimit`. Giới hạn bằng 0 không chấp nhận bất kỳ tài liệu khác rỗng nào.

Cả hai bộ phân tích toàn bộ tài liệu đều giữ nguyên các giới hạn lồng nhau, chuỗi và tập hợp của bộ phân tích. `parse_value` đọc một giá trị và cho phép nội dung dư thừa ở cuối, nhưng không trả về phần đầu vào còn lại hay độ dời. Nó không phải là một bộ phân tích sự kiện tăng dần.

Quá trình phân tích xây dựng một cây giá trị sở hữu. Chuỗi dùng lưu trữ `Text`; mảng và đối tượng dùng lưu trữ `List` và `Map`. Bộ phân tích không có bảo đảm không cấp phát (zero-allocation). Kết quả của nó luôn là `JsonValue`: chú thích bản ghi hoặc `@derive(Deserialize)` không làm thay đổi kiểu trả về của bộ phân tích. Xem [sổ tay JSON](/vi/docs/cookbook/json) để biết cách xác thực trường tường minh.

`decode_bytes` tạo văn bản bằng `Text.from_utf8_lossy` trước khi gọi `parse`. Khi phải từ chối UTF-8 không hợp lệ, hãy xác thực các byte bằng `Text.from_utf8` và xử lý lỗi đó trước khi gọi `parse_strict`.

`stringify` tạo đầu ra gọn trong một `Text`; `stringify_pretty` dùng thụt lề hai dấu cách cố định. Cả hai đều không nhận bộ thu ghi (writer sink) hay tùy chọn định dạng. Các thành viên của đối tượng tuân theo thứ tự duyệt của map, không sắp xếp khóa chuẩn tắc. Hãy kiểm tra tính hữu hạn của các giá trị dấu phẩy động trước khi tuần tự hóa; bộ tuần tự hóa trả về `Text`, không trả về kết quả lỗi xác thực.

`JsonError` phơi bày `kind`, `message`, `line`, `column` và `byte_offset`. Dòng và cột của bộ phân tích bắt đầu từ một. Cột đếm số byte UTF-8 kể từ đầu dòng tương ứng. Độ dời byte bắt đầu từ không và đếm từ đầu toàn bộ đầu vào. Chẩn đoán khóa trùng lặp trỏ tới dấu ngoặc kép mở của khóa bị lặp lại. Lỗi ở cuối đầu vào có thể có độ dời bằng với độ dài đầu vào.

Người gọi có thể khởi tạo và cập nhật các bản ghi chẩn đoán này. Việc xác thực trường của ứng dụng có thể dùng các chẩn đoán riêng cho quy tắc của chính nó. Các chữ ký công khai và hành vi của bộ phân tích được định nghĩa trong [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` chuyển đổi các đối tượng JSON thành các mục `VMap` theo thứ tự duyệt của map nguồn. Các đối tượng và mảng lồng nhau giữ nguyên nội dung của chúng. `to_json(&value)` trả về một `Result` và báo lỗi chuyển đổi đối với byte, UUID, giá trị decimal128, dấu thời gian và giá trị mở rộng.

Nếu một `VMap` lặp lại tên đối tượng, `to_json` trả về `CeDuplicateMapKey(name)`. Hàm `encode_value` của JSONB mang lỗi này trong `JbeBadValue`. `to_json_lossy` giữ lại giá trị cuối cùng cho mỗi tên bị lặp. `to_json_lossy(&value)` biểu diễn dấu thời gian dưới dạng số nguyên mili-giây. Nó ghi dữ liệu nhị phân dưới dạng thập lục phân chữ thường với tiền tố `bytes:`, `uuid:`, `decimal:` hoặc `ext(tag):`. Ví dụ, các byte `[0_u8, 15_u8, 160_u8, 255_u8]` tạo ra chuỗi JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // bảng chữ cái an toàn URL §5
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Bộ mã hóa mặc định phát ra phần đệm `=`. Biến thể an toàn URL dùng `-_` thay cho `+/` và bỏ qua phần đệm (thân thiện với web).

### Tính chuẩn tắc {#canonicality}

Cả hai bộ giải mã đều thực thi quy tắc bit dư của RFC 4648 §3.5: các bit thấp không sử dụng của ký tự cuối cùng phải bằng không. Cả hai cũng từ chối các dạng đệm không chuẩn tắc — việc nhiều đầu vào phân biệt giải mã ra cùng một dãy byte là bề mặt gây biến dạng (malleability) cho các phép kiểm tra bằng nhau của JWT / token quyền năng, vì vậy các bộ giải mã coi phần đệm không chuẩn tắc là `Base64Error.InvalidPadding`:

| `n % 4` | `decode` chuẩn | `decode_url` an toàn URL |
|---------|----------------|--------------------------|
| 0 | chấp nhận (khối đầy đủ) | chấp nhận |
| 1 | `InvalidLength` | `InvalidLength` (đuôi treo lơ lửng) |
| 2 | yêu cầu `==` (`AABB==`); từ chối `AA` | chấp nhận `AA` (không đệm) **hoặc** `AA==`; từ chối `AA=` (dạng lỡ cỡ) |
| 3 | yêu cầu `=` (`AAA=`); từ chối `AAA` | chấp nhận `AAA` (không đệm) **hoặc** `AAA=`; từ chối `AAA==` |

Đầu vào an toàn URL có dạng đệm sai quy cách (chẳng hạn `AA=` hoặc `AAA==`) bị từ chối với `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // chữ thường
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Bộ giải mã không phân biệt hoa thường, bộ mã hóa chữ thường (khớp với RFC 4648 §8).

## `varint` — kiểu SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Dạng big-endian 1–9 byte được sử dụng xuyên suốt định dạng tệp SQLite (xem [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) mục "Varint"). Các byte 1–8 mang 7 bit dữ liệu + bit tiếp tục ở MSB; byte 9 (nếu có) giữ 8 bit còn lại không có bit tiếp tục. Toàn bộ dải i64 có dấu được bao phủ — các giá trị âm dùng dạng 9 byte vì bit cao nhất của chúng luôn bật, khác với LEB128 vốn thực hiện zig-zag trước.

Các lỗi (`VarintErrorKind`):

| Loại | Khi nào |
|------|---------|
| `Truncated` | Bộ đệm đầu vào kết thúc giữa chừng varint hoặc trước byte 9 |
| `Overflow` | Dành riêng cho các mở rộng tương lai; không đầu vào i64 nào kích hoạt nó |

## `jcs` — Lược đồ Chuẩn hóa JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` yêu cầu tên thành viên JSON là duy nhất. Một khóa lặp lại sẽ bị từ chối ngay cả khi một cách viết dùng chuỗi thoát Unicode. Các đối tượng chuẩn tắc sắp xếp tên thành viên của chúng theo đơn vị mã UTF-16, bao gồm cả các đối tượng lồng nhau.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Phép tuần tự hóa JSON xác định mà các quy trình ký số đòi hỏi — đầu ra giống hệt nhau từng byte bất kể thứ tự chèn khóa vào map để bên ký và bên xác minh tạo ra cùng một đầu vào.

| Quy tắc | §   | Tác dụng |
| ------- | --- | -------- |
| Khóa sắp xếp theo đơn vị mã UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Không có khoảng trắng | 3.2.4 | dạng nén gọn |
| Số thực mang giá trị nguyên được thu gọn | 3.2.2.1 | `1.0` → `1` |
| Chuỗi thoát tối giản | 3.2.1 | chỉ `"`, `\`, U+0000..U+001F |

Được dùng bởi JWS-on-JSON, W3C Verifiable Credentials, DID, sự kiện phòng Matrix và bản kê khai bản dựng có chữ ký.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Các ký tự mặt phẳng ngoài (U+10000+) được giải mã thành cặp thay thế UTF-16 trước khi so sánh để thứ tự sắp xếp khớp với dạng `JSON.stringify(sorted)` mà các cài đặt JCS khác sử dụng. Các giá trị `NaN` / ±Inf trả về `UnsupportedValue` — JSON không thể biểu diễn chúng.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Cú pháp đường dẫn để tham chiếu tới một giá trị con cụ thể bên trong tài liệu JSON. Đây là khối xây dựng nền tảng đằng sau JSON Patch (RFC 6902), `$ref` của OpenAPI, duyệt JSON Schema và các phép biến đổi tác vụ CRDT.

| Token | Ví dụ | Ý nghĩa |
| ----- | ----- | ------- |
| `""` | gốc | toàn bộ tài liệu |
| `"/foo"` | `document["foo"]` | thuộc tính theo tên |
| `"/foo/0"` | `document["foo"][0]` | chỉ số mảng |
| `"/a~1b"` | `document["a/b"]` | `/` được thoát |
| `"/m~0n"` | `document["m~n"]` | `~` được thoát |

API bộ dựng để khởi tạo theo chương trình:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Biểu diễn Đối tượng Nhị phân Gọn nhẹ (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` trả về `Maybe.Some(Int)` cho cả hai kiểu chính số nguyên CBOR khi giá trị giải mã nằm trong phạm vi `Int`. Các kiểu giá trị khác và các số nguyên ngoài phạm vi trả về `Maybe.None`. Tải trọng số nguyên âm bằng không biểu diễn −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Định dạng nhị phân tự mô tả nhỏ gọn được dùng bởi COSE (RFC 9052), CWT (RFC 8392), chứng thực WebAuthn, tải trọng IoT / CoAP và chính phần đầu bộ đệm đĩa của thư viện chuẩn Verum.

Phạm vi kiểu hỗ trợ: số nguyên không dấu/âm, chuỗi byte, chuỗi văn bản, mảng, map, giá trị gắn thẻ, bool/null/undefined, số thực nửa/đơn/kép độ chính xác. Bộ giải mã chấp nhận cả dạng độ dài xác định và không xác định; bộ mã hóa chỉ phát ra dạng độ dài xác định (theo khuyến nghị §4.1). Tải trọng f16/f32 được mở rộng lên f64 bằng chuyển đổi thủ công chính xác từng bit — không phụ thuộc vào nội tại ép kiểu số thực.

Chuỗi văn bản sai quy cách trả về `CborError.InvalidUtf8`. Mỗi đoạn của chuỗi văn bản độ dài không xác định phải chứa trọn vẹn các vô hướng Unicode. Việc tách các byte của một vô hướng qua hai đoạn khác nhau cũng trả về lỗi này.

`encode_canonical` sắp xếp các khóa của map theo thứ tự từ điển byte đã mã hóa để ký số xác định (dạng mà COSE yêu cầu).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Giải pháp thay thế nhị phân cho JSON được dùng bởi Redis RESP3, bộ điều hợp MySQL của Pinterest, PyPy, các thư viện msgpack của Erlang / Ruby / Python. Bao phủ đầy đủ các kiểu: nil / bool / int (phạm vi u64 / i64 với mã hóa bộ chứa nhỏ nhất) / float32 / float64 / str / bin / array / map / ext. Bộ mã hóa tự chọn dạng dây truyền gọn nhất cho từng giá trị; bộ giải mã xử lý mọi biến thể cố định + độ dài 8/16/32.

Độ sâu lồng nhau được bảo vệ ở mức `MAX_MSGPACK_NESTING = 128`; các đầu vào bệnh lý trả về `NestingTooDeep` thay vì làm tràn ngăn xếp. Các byte dư sau một giá trị hoàn chỉnh trả về `TrailingBytes` — không phân tích một phần trong im lặng.

Giải mã một tải trọng chuỗi sai quy cách trả về `MsgPackError.InvalidUtf8`. Các tải trọng nhị phân bảo toàn các byte tùy ý, kể cả 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // bảng chữ cái chuẩn §6
    encode_hex, decode_hex, decode_hex_no_pad,        // bảng chữ cái ExtendedHex §7
};
```

Bảng chữ cái chuẩn `A-Z` + `2-7`, không phân biệt hoa thường khi giải mã, đệm `=` tới bội số của 8 ký tự. Bảng chữ cái ExtendedHex `0-9` + `A-V` (được dùng bởi tên chủ sở hữu băm NSEC3 — bảo toàn thứ tự sắp xếp với các byte bên dưới).

### Tính chuẩn tắc {#canonicality-1}

Xác thực các bit dư: các bit thấp không sử dụng của bộ năm cuối cùng PHẢI bằng không (khác không → `TrailingBits`). Bên cạnh đó, các bộ giải mã từ chối các số lượng ký tự đệm không chuẩn tắc. RFC 4648 §6 cố định `pad ∈ {0, 1, 3, 4, 6}` (mã hóa 5 / 4 / 3 / 2 / 1 byte); các số lượng khác có thể cho phép kẻ tấn công giả mạo nhiều mã hóa phân biệt của cùng một bí mật TOTP / địa chỉ onion bằng cách đảo các ký tự thực không dùng tới. Các bộ giải mã báo lỗi này dưới dạng `Base32Error.InvalidLength(pad)`:

| pad | Hợp lệ | Số byte được mã hóa |
|-----|--------|---------------------|
| 0 | có | 5 (khối đầy đủ) |
| 1 | có | 4 |
| 2 | **không** | không chuẩn tắc |
| 3 | có | 3 |
| 4 | có | 2 |
| 5 | **không** | không chuẩn tắc |
| 6 | có | 1 |
| 7, 8 | **không** | không chuẩn tắc |

`decode_no_pad` / `decode_hex_no_pad` chấp nhận các đầu vào kiểu mã QR bỏ phần đệm — dùng để chia sẻ bí mật TOTP (Google Authenticator). Phần đệm được tổng hợp luôn rơi vào tập chuẩn tắc, nên cùng một cổng kiểm tra được áp dụng.

## `base58` — kiểu Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Bảng chữ cái `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` (loại bỏ `0`, `O`, `I`, `l` để tránh nhầm lẫn cho con người khi sao chép-dán). Các byte tiền tố bằng 0 ánh xạ thành các ký tự `1` đứng đầu (quy tắc cổ điển của Bitcoin). `encode_check` / `decode_check` nối thêm hậu tố double-SHA256 4 byte — một lỗi lật một ký tự có xác suất vượt qua là 2^-32.

Được dùng bởi địa chỉ Bitcoin cũ (P2PKH / P2SH), khóa công khai Solana, Stellar StrKey, CID v0 của IPFS, địa chỉ phụ Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` mã hóa và giải mã các khối có gắn nhãn. Mỗi `PemBlock` phơi bày nhãn và các byte đã giải mã của nó. `encode_block` và `encode_bundle` ngắt dòng Base64 ở 64 ký tự.

`decode_all` xác thực bó dữ liệu và trả về mọi khối theo đúng thứ tự đầu vào. `decode_one` cũng xác thực bó dữ liệu và trả về khối đầu tiên của nó. Để đọc tăng dần, hãy tạo một `PemReader` bằng `PemReader.new(&text)`. Mỗi lần gọi `next_block()` trả về một khối, kết thúc đầu vào, hoặc một `PemError`. Bộ đọc bỏ qua văn bản mở đầu và kiểm tra khớp nhãn, dữ liệu Base64 cùng giới hạn kích thước khi đọc từng khối.

## `der` {#der}

`DerReader.peek_tag()` trả về thẻ ASN.1 tiếp theo và giữ nguyên vị trí con trỏ. `read_tag_length()` trả về thẻ cùng độ dài tải trọng và tiến tới byte tải trọng đầu tiên. Một giá trị `Tag` có ba trường công khai. Trường `class_` giữ một `TagClass`, `constructed` là bit cấu trúc, và `number` là số hiệu thẻ `UInt32` đã giải mã.

`DerReader.new(input)` sao chép lát cắt đầu vào vào một danh sách byte sở hữu. Dùng `position()` để quan sát độ dời byte hiện tại của bộ đọc. Một bộ phân tích ở mô-đun khác có thể tạo một bản ghi `DerError` với `kind`, `position` và `message`, rồi đọc các trường này khi bộ giải mã trả về lỗi.

`read_utc_time()` và `read_generalized_time()` kiểm tra ngày theo lịch Gregory, thời gian trong ngày và dấu hiệu UTC ở cuối. Một `DerTime` đã phân tích phơi bày `unix_seconds()`. Các năm UTCTime từ 50 đến 99 chỉ giai đoạn 1950–1999, và các năm từ 00 đến 49 chỉ giai đoạn 2000–2049. Các ngày trước năm 1970 cho ra dấu thời gian Unix âm. Các bên gọi X.509 có thể dùng `CertValidity.unix_bounds()` để đọc cả hai đầu mút bao gồm.

`DerReader.skip_element()` tiêu thụ trọn vẹn một thẻ, độ dài và tải trọng. Một phần tử bị cắt cụt trả về `DerError`. Một `BitString` đã giải mã có phương thức `into_parts()` trả về các byte của nó và số bit không sử dụng ở byte cuối cùng.

## Ví dụ — Vòng lặp khứ hồi JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Ví dụ — Mã hóa bearer token {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
