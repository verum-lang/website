---
sidebar_position: 34
title: encoding
description: "Mã hóa và tuần tự hóa dữ liệu (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Varint ổn định dưới trình thông dịch; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack và der có độ bao phủ trình thông dịch một phần; pem vẫn chưa được kiểm chứng và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/encoding"
canonicalSha256: "dfcd1da064828510"
slug: "/vi/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Vòng 2 (`data`) — Mã hóa và tuần tự hóa dữ liệu thuần Verum**

`core.encoding` cung cấp các bộ mã hóa, bộ giải mã và tiện ích chuẩn hóa bằng Verum thuần túy cho các định dạng văn bản, nhị phân và định dạng dây mật mã mà không phụ thuộc vào C FFI. Mọi bộ giải mã đều áp đặt các giới hạn tường minh về độ sâu lồng nhau, độ dài hoặc kích thước để phòng chống đầu vào đối nghịch.

## Chọn định dạng {#choosing-a-format}

| Nhu cầu | Mô-đun con | Ghi chú |
|------|-----------|-------|
| Cấu hình dễ đọc, REST API, nhật ký | `core.encoding.json` | Bộ phân tích cú pháp RFC 8259 nghiêm ngặt với `parse_strict` và `decode_bytes_strict` có giới hạn |
| Trao đổi độc lập định dạng giữa các codec | `core.encoding.value` | Kiểu dữ liệu đại số `Value` phổ quát với chuyển đổi có mất mát/không mất mát tường minh |
| JSON tất định cho chữ ký số hoặc băm | `core.encoding.jcs` | Sắp xếp khóa theo UTF-16 chuẩn RFC 8785 và xuất gọn nhẹ |
| Định địa chỉ hoặc vá các cây con JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Con trỏ RFC 6901 và áp dụng bản vá RFC 6902 nguyên tử |
| Payload dây JSONB nhị phân của PostgreSQL | `core.encoding.jsonb` | Phong bì JSON UTF-8 có tiền tố phiên bản (`0x01`); tách biệt với JSONB của SQLite |
| Kho tài liệu, ObjectId, tài liệu nhị phân định kiểu | `core.encoding.bson` | BSON v1.1 với bộ mã hóa giữ nguyên thứ tự chèn và bộ mã hóa chuẩn tắc |
| Nhị phân tự mô tả gọn nhẹ, COSE, WebAuthn | `core.encoding.cbor` | Giải mã độ dài xác định/không xác định theo RFC 8949 và mã hóa tất định §4.2 |
| Giải pháp thay thế JSON nhị phân gọn nhẹ (RPC, bộ nhớ đệm) | `core.encoding.msgpack` | Đầy đủ các kiểu dây MessagePack bao gồm `Ext` |
| Truyền tải byte-sang-văn bản chuẩn hoặc an toàn URL | `core.encoding.base64`, `core.encoding.hex` | Nhận và trả về `Text` / `&Text` |
| Bí mật TOTP, DNSSEC NSEC3, ID Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Nhận và trả về `&[Byte]` / `List<Byte>` |
| Chứng chỉ X.509, khóa, cấu trúc PKIX | `core.encoding.pem`, `core.encoding.der` | Đóng khung PEM theo RFC 7468 và con trỏ/bộ mã hóa DER nghiêm ngặt theo X.690 |
| Đóng khung số nguyên gọn nhẹ trên dây | `core.encoding.varint` | Varint 1–9 byte của SQLite và varint 1/2/4/8 byte của QUIC |

**LEB128** (varint little-endian của Protocol Buffers) nằm cùng định dạng dây của nó trong `core.protobuf.wire` thay vì lặp lại tại đây.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Các mô-đun con {#submodules}

| Mô-đun con | Mục đích | Đặc tả |
|-----------|---------|---------------|
| `encoding.json` | Phân tích cú pháp JSON thành `JsonValue` và tuần tự hóa | RFC 8259 |
| `encoding.value` | Kiểu dữ liệu đại số `Value` phổ quát không lược đồ và chuyển đổi JSON | `core.encoding.value` |
| `encoding.jsonb` | Phong bì JSONB nhị phân có tiền tố phiên bản của PostgreSQL | PostgreSQL wire v1 |
| `encoding.jcs` | Lược đồ Chuẩn hóa JSON (tất định cho ký số) | RFC 8785 |
| `encoding.json_pointer` | Cú pháp đường dẫn để tra cứu giá trị con JSON | RFC 6901 |
| `encoding.json_patch` | Các phép biến đổi tài liệu JSON Patch nguyên tử | RFC 6902 |
| `encoding.bson` | Bộ mã hóa/giải mã tài liệu JSON nhị phân với mã hóa chuẩn tắc | BSON v1.1 |
| `encoding.cbor` | Biểu diễn Đối tượng Nhị phân Gọn nhẹ (CBOR) | RFC 8949 |
| `encoding.msgpack` | Bộ mã hóa và giải mã nhị phân MessagePack | Đặc tả MessagePack |
| `encoding.base64` | Bộ mã hóa/giải mã Base64 chuẩn và an toàn URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Bộ mã hóa/giải mã Base32 Standard và ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 kiểu Bitcoin và Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Bộ mã hóa và giải mã thập lục phân chữ thường/chữ hoa (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Phong bì văn bản PEM cho các khối dữ liệu DER | RFC 7468 |
| `encoding.varint` | Varint 1–9 byte của SQLite và varint 1/2/4/8 byte của QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Trình đọc và bộ mã hóa Quy tắc Mã hóa Phân biệt ASN.1 | X.690 |

Mô-đun bao quát `core.encoding` tái xuất các kiểu cốt lõi và định nghĩa lỗi trên toàn bộ mô-đun con, bao gồm `JsonValue`, `JsonError`, `JsonErrorKind`, `parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`, `JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`, `BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`, `BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`, `Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`, `HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`, `DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` và `Time` (tái xuất của `DerTime`).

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### Hàm, bộ truy cập và bộ dựng {#functions-accessors-and-builders}

| Thành phần | Chữ ký | Ghi chú |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Toàn bộ tài liệu; từ chối token thừa ở cuối; khóa trùng lặp sau cùng sẽ ghi đè |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Cưỡng chế giới hạn byte trước khi cấp phát và từ chối khóa giải mã trùng lặp (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Chuyển đổi UTF-8 có mất mát qua `Text.from_utf8_lossy`, rồi gọi `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Từ chối UTF-8 không hợp lệ (`InvalidUnicode` tại đúng vị trí byte), cưỡng chế `max_bytes` và từ chối khóa trùng lặp |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Phân tích một giá trị JSON đầu tiên và bỏ qua dữ liệu thừa phía sau |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Tuần tự hóa gọn nhẹ theo thứ tự duyệt map |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Tuần tự hóa thụt lề hai dấu cách |
| Bộ truy cập `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Trả về `Bool` hoặc `Maybe<...>` để trích xuất có định kiểu |
| Bộ dựng | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Các hàm tạo tự do cho `JsonValue` |

### Ngữ nghĩa và các giới hạn dựng sẵn {#semantics-and-built-in-limits}

`JsonValue` triển khai `PartialEq` và suy dẫn `Clone` (`CborValue`, `Base32Alphabet`, và `DerTime` cũng suy dẫn `Clone`, và mọi kiểu lỗi của `core.encoding` đều triển khai `Display`, `Debug`, `PartialEq`, và `Eq`). Mảng được so sánh từng phần tử theo đúng thứ tự; đối tượng so sánh các khóa và giá trị tương ứng bất kể thứ tự chèn; chuỗi được so sánh theo nội dung Unicode. `JsonInt` và `JsonFloat` so sánh bằng nhau khi chúng biểu diễn cùng một giá trị toán học chính xác (`9007199254740993` khác với `9007199254740992.0`). Một giá trị `JsonFloat(Float.nan())` được khởi tạo trực tiếp sẽ so sánh không bằng chính nó, kể cả khi nằm bên trong mảng hoặc đối tượng.

Mọi điểm vào của bộ phân tích cú pháp đều áp đặt các trần an toàn nội bộ: độ sâu lồng nhau 256 (`DepthLimit`), độ dài chuỗi đơn 32 MiB (`StringTooLong`), độ dài mảng 1.000.000 phần tử (`ArrayTooLarge`) và kích thước đối tượng 1.000.000 khóa (`ObjectTooLarge`). Ngoài ra, `parse_strict` và `decode_bytes_strict` từ chối giới hạn âm (`InvalidLimit`), đầu vào vượt quá `max_bytes` (`DocumentTooLarge`) và các khóa lặp lại ngay cả khi viết khác nhau qua chuỗi thoát Unicode (chẳng hạn `"name"` và `"\u006eame"`).

`JsonError` ghi nhận `line` đánh số từ 1, `column` theo byte UTF-8 đánh số từ 1 và `byte_offset` đánh số từ 0. Quá trình phân tích xây dựng một cây giá trị thuộc sở hữu (`Text`, `List`, `Map`) và luôn tạo ra `JsonValue`; xem [sổ tay JSON](/vi/docs/cookbook/json) để biết các mẫu kiểm tra trường tường minh. Hãy kiểm tra tính hữu hạn của số thực dấu phẩy động trước khi gọi `stringify` hoặc `stringify_pretty`.

## `value` {#value}

`core.encoding.value` định nghĩa kiểu dữ liệu đại số `Value` phổ quát không lược đồ được dùng chung giữa các bộ mã hóa, giúp các đường ống chuyển đổi và kiểm tra hợp lệ không bị trói buộc vào một biểu diễn dây duy nhất.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Thành phần | Chữ ký | Hành vi |
|------|-----------|----------|
| Hàm tạo | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Khởi tạo trực tiếp các biến thể `Value` |
| Hàm tạo có xác thực | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Yêu cầu đúng 16 byte; trả về `Maybe.None` trong các trường hợp khác |
| Kiểm tra nội tại | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Kiểm tra vô hướng trả về `false` đối với `VArray` và `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Bằng nhau về mặt cấu trúc; số thực so sánh theo mẫu bit IEEE-754 (`to_bits()`) và `VMap` so sánh theo thứ tự mục |
| `from_json` | `fn(&JsonValue) -> Value` | Chuyển đổi không mất mát; các mục `JsonObject` bảo toàn thứ tự duyệt map nguồn |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Từ chối khóa `VMap` lặp lại (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) và `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Giữ lại khóa map lặp lại sau cùng; ánh xạ `VTimestamp` sang `JsonInt` mili-giây và kết xuất các biến thể nhị phân thành chuỗi hex chữ thường có tiền tố `bytes:`, `uuid:`, `decimal:` hoặc `ext(tag):` |

Ví dụ, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` trở thành `JsonString("bytes:000fa0ff")` dưới `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` triển khai phong bì dây JSONB nhị phân của **PostgreSQL**: một tiền tố phiên bản 1 byte (`0x01`) theo sau là văn bản JSON UTF-8. Mô-đun này được sử dụng trực tiếp bởi `core.database.postgres.wire.codec`.

:::note{title="PostgreSQL JSONB so với SQLite JSONB"}
PostgreSQL JSONB và SQLite JSONB chỉ dùng chung tên chứ không chung định dạng dây. Định dạng JSONB nhị phân của SQLite sử dụng tiêu đề nibble gắn thẻ không có tiền tố phiên bản và nằm trong `core.database.sqlite.native.jsonb_binary_format`. Chỉ dùng `core.encoding.jsonb` cho bố cục dây có tiền tố phiên bản của PostgreSQL.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Thành phần | Chữ ký | Hành vi |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Bọc văn bản với `JSONB_VERSION_1` |
| Phương thức `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Truy cập các trường phong bì hoặc phân tích cú pháp payload |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Gắn thêm `0x01` ở đầu mà không phân tích lại hay định dạng lại văn bản JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Kiểm tra byte phiên bản (`1`) và UTF-8; hoãn việc phân tích JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Khứ hồi trực tiếp với `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Khứ hồi qua `core.encoding.value.Value`; đưa `ConvertError` vào bên trong `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — Lược đồ Chuẩn hóa JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` tạo ra JSON tất định phục vụ ký số mật mã (JWS-on-JSON, W3C Verifiable Credentials, DID, sự kiện Matrix và tệp kê khai bản dựng có chữ ký). `canonicalize` phát ra trực tiếp dãy byte UTF-8 chuẩn tắc; `canonicalize_value` bọc các byte thành `Text`; `canonicalize_str` chạy `parse_strict` (từ chối khóa trùng lặp ngay cả qua các cách viết thoát Unicode) trước khi chuẩn hóa.

| Quy tắc | RFC 8785 | Hệ quả |
|------|----------|--------|
| Khóa đối tượng sắp xếp theo đơn vị mã UTF-16 | §3.2.3 | `{"b":1,"a":2}` trở thành `{"a":2,"b":1}` (sắp xếp trộn `O(n log n)`) |
| Không có khoảng trắng giữa các token | §3.2.4 | Đầu ra gọn nhẹ |
| Số thực dấu phẩy động có giá trị nguyên trong dải số nguyên an toàn được thu gọn | §3.2.2.1 | `1.0` trở thành `1` |
| Chuỗi thoát tối thiểu | §3.2.1 | Chỉ thoát `"`, `\` và các ký tự điều khiển U+0000..U+001F |

Các điểm mã ngoài mặt phẳng cơ bản (U+10000 trở lên) được mở rộng thành cặp thay thế UTF-16 trước khi so sánh khóa để thứ tự khớp với quy tắc sắp xếp UTF-16 chuẩn ECMAScript. Các số thực không hữu hạn (`NaN`, ±Inf) trả về `JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — Con trỏ JSON (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Cú pháp token | Ý nghĩa |
|--------------|---------|
| `""` | Gốc của tài liệu |
| `"/foo"` | Thuộc tính `"foo"` |
| `"/foo/0"` | Chỉ mục `0` của mảng `"foo"` |
| `"/a~1b"` | Thuộc tính `"a/b"` (`~1` giải thoát thành `/`) |
| `"/m~0n"` | Thuộc tính `"m~n"` (`~0` giải thoát thành `~`) |

`JsonPointer` cung cấp các phương thức khởi tạo bất biến và kiểm tra: `root()`, `from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`, `push(&self, token: Text) -> JsonPointer` và `parent(&self) -> JsonPointer`.

Theo RFC 6901 §4, các token chỉ mục mảng cấm các số 0 đứng đầu (ngoại trừ bản thân `"0"`), từ chối `"-"` khi đọc (`resolve` trả về `Maybe.None`) và ngăn ngừa tràn số nguyên 64-bit. Con trỏ lớn hơn `MAX_JSON_POINTER_BYTES` (64 KiB) trả về `JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — Bản vá JSON (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` phân tích cú pháp và áp dụng nguyên tử các mảng bản vá RFC 6902 bằng Con trỏ JSON RFC 6901.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| Phép toán | Trường bắt buộc | Hành vi |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Đặt thành viên đối tượng, thay thế gốc `""`, hoặc ghi/nối thêm (`"-"`) một phần tử mảng |
| `remove` | `path` | Xóa khóa đối tượng hoặc phần tử mảng hiện có; thất bại với `TargetNotFound` nếu vắng mặt |
| `replace` | `path`, `value` | Thay thế đích hiện có; thất bại với `TargetNotFound` nếu vắng mặt |
| `move` | `from`, `path` | Đọc và xóa `from`, sau đó ghi vào `path` |
| `copy` | `from`, `path` | Đọc `from` và ghi bản sao vào `path` |
| `test` | `path`, `value` | Kiểm tra bằng nhau dùng `PartialEq` của `JsonValue`; thất bại với `TestFailed` nếu không khớp |

**Tính nguyên tử (RFC 6902 §5):** `apply` sao chép sâu `doc` trước khi thực thi chuỗi phép toán. Nếu bất kỳ phép toán nào trả về lỗi, `*doc` được khôi phục về bản chụp trước khi vá để bên gọi chỉ thấy sự biến đổi khi toàn bộ bản vá thành công.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — Binary JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` triển khai bộ mã hóa/giải mã tài liệu nhị phân BSON v1.1 bằng Verum thuần túy, hỗ trợ toàn bộ các kiểu phần tử chuẩn tắc, đóng khung little-endian, dựng tài liệu theo kiểu nối chuỗi (fluent), và mã hóa sắp xếp khóa tất định phục vụ băm nội dung.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### Hàm và kiểu {#functions-and-types}

| Thành phần | Chữ ký / Phương thức | Ghi chú |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Bảo toàn thứ tự chèn trường |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Sắp xếp các khóa tài liệu theo thứ tự từ điển trên byte UTF-8 thô để băm tất định theo nội dung |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Trả về `BsonV_Document(Heap<BsonDocument>)`; từ chối byte thừa (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Bằng nhau cấu trúc; số thực so sánh theo `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId 12 byte; 4 byte đầu là số giây kỷ nguyên theo big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Danh sách trường nhạy cảm với thứ tự |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, các hàm trợ giúp định kiểu `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key`, và `build(self) -> BsonDocument` | Lắp ghép tài liệu theo kiểu nối chuỗi (fluent) |
| Hằng số dây | Thẻ kiểu `BSON_DOUBLE` (`0x01`) tới `BSON_MAX_KEY` (`0x7F`) và `BSON_MIN_KEY` (`0xFF`); kiểu con nhị phân `BSON_BIN_GENERIC` (`0x00`) tới `BSON_BIN_SENSITIVE` (`0x08`) | Khớp đặc tả dây BSON v1.1 |

Các thẻ dây đã lỗi thời (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol, `0x0F` Code-with-scope) vẫn được chấp nhận khi `decode` và ánh xạ sang kiểu thay thế hiện đại (`BsonV_Null`, `BsonV_String`, hoặc `BsonV_Code` bỏ scope); việc mã hóa lại luôn phát ra thẻ thay thế chuẩn tắc. `BsonDocument.equals` nhạy cảm với thứ tự; để kiểm tra tương đương không phụ thuộc thứ tự khóa, hãy so sánh các byte được tạo bởi `encode_canonical`.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Biểu diễn Đối tượng Nhị phân Gọn nhẹ (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

Định dạng nhị phân tự mô tả gọn nhẹ được dùng bởi COSE (RFC 9052), CWT (RFC 8392), chứng thực WebAuthn và payload CoAP. `from_signed(v)` mã hóa các giá trị không âm thành `CborUint` (nhóm chính 0) và các giá trị âm thành `CborNint((-1 - v) as UInt64)` (nhóm chính 1), trong đó payload `0` biểu diễn `-1`.

`CborValue` phơi bày các bộ truy cập đọc trả về `Maybe`:

| Phương thức | Kiểu trả về | Ghi chú |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Xử lý cả `CborUint` lẫn `CborNint` khi giá trị nằm vừa trong `Int` có dấu |
| `as_text(&self)` | `Maybe<Text>` | Sao chép `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Trích xuất các mục `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Trích xuất các phần tử `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Sao chép `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Trích xuất `CborBool` |

Bộ giải mã chấp nhận cả dạng độ dài xác định lẫn không xác định; bộ mã hóa luôn phát ra dạng độ dài xác định theo RFC 8949 §4.1. Các payload nửa độ chính xác (`f16`) và độ chính xác đơn (`f32`) được mở rộng thành `CborF64` qua phép chuyển đổi chính xác từng bit. Chuỗi văn bản UTF-8 sai định dạng — bao gồm các khối độ dài không xác định cắt ngang một vô hướng Unicode đa byte qua ranh giới khối — trả về `CborError.InvalidUtf8`. `encode_canonical` sắp xếp các khóa map theo thứ tự byte đã mã hóa theo RFC 8949 §4.2 để ký số tất định.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

Bộ mã hóa tự động chọn biểu diễn dây nhỏ nhất cho từng số nguyên và container. Bộ giải mã xử lý mọi biến thể độ dài cố định, 8-bit, 16-bit và 32-bit, kiểm tra UTF-8 nghiêm ngặt trên `Str` (`InvalidUtf8`) trong khi bảo toàn các chuỗi byte tùy ý trong `Bin` và `Ext`, và từ chối các byte thừa sau giá trị gốc (`TrailingBytes`). Cả sáu giới hạn `MAX_MSGPACK_*` đều chặn mức cấp phát bộ nhớ và độ sâu đệ quy đối với đầu vào không đáng tin cậy.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` sử dụng bảng chữ cái chuẩn `+`/`/` kèm đệm `=`. `encode_url` (và bí danh tường minh `encode_url_no_pad`) sử dụng bảng chữ cái an toàn URL `-`/`_` không đệm, khớp với quy ước JOSE/JWT. `decode_url_no_pad` là bí danh cho `decode_url`.

### Tính chuẩn tắc {#canonicality}

Cả hai bộ giải mã đều cưỡng chế RFC 4648 §3.5: các bit thừa không có nghĩa ở ký tự cuối cùng phải bằng 0 (nếu không sẽ trả về `Base64ErrorKind.InvalidPadding`). Cả hai cũng từ chối các dạng đệm không chuẩn tắc để các chuỗi mã hóa khác nhau không thể cùng trỏ tới một payload byte trong các phép kiểm tra token hoặc dấu vân tay:

| `n % 4` | `decode` chuẩn | `decode_url` an toàn URL |
|---------|-------------------|-----------------------|
| 0 | Được chấp nhận (kiểm tra số lượng đệm 0, 1 hoặc 2 và khớp nhóm cuối) | Được chấp nhận (áp dụng cùng quy tắc nếu có `=`) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (ký tự lẻ) |
| 2 | Yêu cầu `==` (`AABB==`); từ chối `AA` (`InvalidLength`) | Chấp nhận `AA` (không đệm) hoặc `AA==`; từ chối `AA=` (`InvalidLength`) |
| 3 | Yêu cầu `=` (`AAA=`); từ chối `AAA` (`InvalidLength`) | Chấp nhận `AAA` (không đệm) hoặc `AAA=`; từ chối `AAA==` (`InvalidLength`) |

Phần đệm sai định dạng bên trong chuỗi có độ dài là bội của 4 (chẳng hạn nhiều hơn hai ký tự `=`, `A===`, hoặc các bit thừa khác 0) báo lỗi `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API lát cắt byte (&[Byte] / List<Byte>)"}
Khác với `core.encoding.base64` và `core.encoding.hex` — vốn mã hóa sang `Text` và giải mã từ `&Text` — **`core.encoding.base32` và `core.encoding.base58` thao tác trên `&[Byte]` và trả về `List<Byte>`**. Hãy chuyển đổi bằng `.as_bytes()` hoặc `Text.from_utf8(...)` khi giao tiếp với `Text`.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

Bảng chữ cái `Standard` (`A-Z`, `2-7`) được dùng cho bí mật TOTP/HOTP và địa chỉ onion v3. Bảng chữ cái `ExtendedHex` (`0-9`, `A-V`) bảo toàn thứ tự sắp xếp theo từng byte và được dùng cho tên chủ sở hữu băm DNSSEC NSEC3. Các bộ mã hóa xuất chữ hoa kèm đệm `=` thành bội số của 8 byte; các bộ giải mã không phân biệt hoa thường.

### Tính chuẩn tắc {#canonicality-1}

Các bit thấp chưa dùng trong nhóm 5 ký tự cuối phải bằng 0 (`Base32Error.TrailingBits`). Chỉ các số lượng đệm chuẩn tắc theo RFC 4648 `{0, 1, 3, 4, 6}` được chấp nhận; các số lượng không chuẩn tắc thất bại với `Base32Error.InvalidLength(pad)`:

| `pad` | Hợp lệ | Số byte được mã hóa |
|-------|-------|---------------|
| 0 | Có | 5 (khối đầy đủ) |
| 1 | Có | 4 |
| 2 | Không | Không chuẩn tắc |
| 3 | Có | 3 |
| 4 | Có | 2 |
| 5 | Không | Không chuẩn tắc |
| 6 | Có | 1 |
| 7, 8 | Không | Không chuẩn tắc |

`decode_no_pad` và `decode_hex_no_pad` bỏ qua khoảng trắng ASCII và chấp nhận đầu vào không đệm (như bí mật QR của ứng dụng xác thực) trước khi áp dụng cùng các phép kiểm tra tính chuẩn tắc và bit thừa.

## `base58` — Base58 kiểu Bitcoin và Base58Check {#base58-bitcoin-style-base58-and-base58check}

Giống như `base32`, `core.encoding.base58` thao tác trên đầu vào `&[Byte]` và trả về đầu ra `List<Byte>` thay vì `Text`.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

Bảng chữ cái `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` lược bỏ `0`, `O`, `I` và `l` để tránh lỗi chép nhầm bằng mắt thường. Các byte `0x00` đứng đầu ánh xạ một-một sang các byte `'1'` đứng đầu. `encode_check` / `decode_check` gắn thêm và kiểm chứng checksum SHA-256 kép 4 byte ở đuôi.

Do phép chuyển đổi cơ số 58 dùng số học số nguyên lớn với độ phức tạp giải mã `O(N^2)`, `decode` cưỡng chế `MAX_BASE58_INPUT_BYTES` (64 KiB) và từ chối đầu vào lớn hơn bằng `Base58Error.InputTooLong`. Hãy dùng `base64` cho các payload nhị phân dung lượng lớn.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` xuất ra các chữ số viết thường (`0-9`, `a-f`); `encode_upper` xuất ra chữ hoa (`0-9`, `A-F`). `decode` chấp nhận cả hai kiểu chữ và từ chối đầu vào có độ dài lẻ với `HexError { kind: HexErrorKind.InvalidLength, position, message }` cùng các ký tự không hợp lệ với `HexErrorKind.InvalidChar`.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` và `encode_bundle` phát ra các phong bì chuẩn tắc `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` với Base64 ngắt dòng mỗi 64 ký tự. `decode_all` xác thực từng khối theo thứ tự và bỏ qua văn bản mở đầu giữa các khối theo RFC 7468 §2 (trả về `List` rỗng khi không có khối nào). `decode_one` xác thực toàn bộ gói và trả về khối đầu tiên (hoặc `PemError.NoBlockFound`). Để đọc theo luồng tăng dần mà không quét phần còn lại của gói, hãy khởi tạo một `PemReader` bằng `PemReader.new(&text)?` và gọi `reader.next_block()` cho đến khi gặp `Maybe.None`.

## `varint` — Varint của SQLite và QUIC {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### Varint 1–9 byte của SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Mã hóa big-endian 1–9 byte được định dạng tệp SQLite sử dụng: các byte 1–8 mang 7 bit dữ liệu cộng một bit tiếp nối ở MSB, và byte 9 (khi dùng tới) mang 8 bit dữ liệu không có bit tiếp nối. Toàn bộ dải `Int64` có dấu đều được bao phủ; các giá trị âm luôn dùng dạng 9 byte vì bit 63 được bật.

### Varint 1/2/4/8 byte của QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Hai bit cao của byte đầu tiên chọn độ rộng dây: `00` = 1 byte (6-bit, `< 64`), `01` = 2 byte (14-bit, `< 16,384`), `10` = 4 byte (30-bit, `< 1,073,741,824`) và `11` = 8 byte (62-bit, lên tới `QUIC_VARINT_MAX = 2^62 - 1`). Các bộ mã hóa xuất dạng ngắn nhất; các bộ giải mã chấp nhận mọi độ rộng hợp lệ theo RFC 9000 §16.

:::warning{title="Quy ước trả về bộ và hành vi tràn số"}
- `sqlite_decode(buf, start)` trả về `(value, bytes_consumed)` (1..9), trong khi `quic_decode(buf, start)` trả về `(value, next_pos)` (`start + len`). Cả `sqlite_skip` lẫn `quic_skip` đều trả về vị trí con trỏ tiếp theo `start + len`.
- `quic_encode_into` và `quic_encode` **hoảng loạn (panic)** nếu `value > QUIC_VARINT_MAX`. Tại các ranh giới giao thức không đáng tin cậy, hãy dùng `quic_try_encode_into`, vốn trả về `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — Quy tắc Mã hóa Phân biệt ASN.1 (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

Các hằng số thẻ phổ quát bao phủ bộ X.509/PKIX: `TAG_BOOLEAN` (`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`), `TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`), `TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`), `TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`), `TAG_UNIVERSAL_STRING` (`0x1C`) và `TAG_BMP_STRING` (`0x1E`).

### `DerReader` và bộ mã hóa {#derreader-and-encoders}

| Danh mục | API | Ghi chú |
|----------|-----|-------|
| Khởi tạo & con trỏ | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` sao chép đầu vào vào một `List<Byte>` thuộc sở hữu |
| Nhìn trước & khoảng | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Kiểm tra phần tử sắp tới hoặc trích xuất các byte TBS thô mà không dịch con trỏ |
| Đóng khung | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` trả về các trình đọc con có giới hạn |
| Nguyên thủy | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Kiểm tra DER nghiêm ngặt (boolean chuẩn tắc `0x00`/`0xFF`, số nguyên tối giản, số bit chưa dùng hợp lệ `0..=7`) |
| Chuỗi & thời gian | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` trả về số giây kỷ nguyên UTC dạng `Int64` có dấu (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Bộ mã hóa | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Phát ra các phần tử TLV DER chuẩn tắc |

`BitString.into_parts(self)` tiêu thụ chuỗi bit và trả về `(List<Byte>, UInt8)` chứa các octet payload và số lượng bit chưa dùng ở cuối. Bên gọi X.509 có thể kiểm tra khoảng hiệu lực qua `CertValidity.unix_bounds()` trong `core.security.x509`.

## Xem thêm {#see-also}

- [`core.hash`](/vi/docs/stdlib/hash) — các hàm băm mật mã và phi mật mã ghép cặp với chuẩn hóa JCS, Base58Check và BSON
- [`core.security.auth-primitives`](/vi/docs/stdlib/security/auth-primitives) — JWT (Base64 an toàn URL + JSON) và COSE (mã hóa CBOR chuẩn tắc)
- [`core.database.postgres`](/vi/docs/stdlib/database-postgres) — trình điều khiển PostgreSQL sử dụng `core.encoding.jsonb`
- [Sổ tay JSON](/vi/docs/cookbook/json) — các mẫu kiểm tra lược đồ và trích xuất định kiểu trên `JsonValue`
