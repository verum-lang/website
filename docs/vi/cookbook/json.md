---
title: "Phân tích cú pháp và kiểm tra hợp lệ JSON"
description: "Phân tích văn bản tại thời điểm chạy thành JsonValue, kiểm tra hợp lệ các trường ứng dụng và tạo đầu ra JSON."
locale: "vi"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/vi/docs/cookbook/json"
---

# Phân tích cú pháp và kiểm tra hợp lệ JSON {#parse-and-validate-json}

`core.encoding.json` phân tích văn bản tại thời điểm chạy thành `JsonValue`, một cây
tường minh gồm các giá trị null, boolean, số, chuỗi, mảng và đối tượng. Giải mã cây đó
thành các bản ghi ứng dụng của bạn bằng cách kiểm tra những trường bạn cần.

`parse` và `parse_strict` không phải là các bộ giải tuần tự tổng quát. Không hàm nào nhận
tham số kiểu hoặc trả về bản ghi của bạn chỉ dựa vào chú thích kiểu. Các giao thức
`Serialize` và `Deserialize` mô tả một giao diện tuần tự hóa riêng biệt; việc suy dẫn
chúng không biến `json.parse(&text)` thành phép chuyển đổi bản ghi.

## Bắt đầu nhanh {#quick-start}

Phân tích cú pháp JSON nghiêm ngặt với giới hạn kích thước byte, kiểm tra tuần
tự hóa khứ hồi với `stringify`, và xác minh rằng các khóa đối tượng trùng lặp
bị từ chối:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Phân tích một tài liệu {#parse-a-document}

Sử dụng `parse_strict` khi hợp đồng đầu vào yêu cầu giới hạn kích thước tài liệu
và từ chối các khóa đối tượng bị lặp:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Giới hạn này đếm toàn bộ nguồn UTF-8 theo byte, bao gồm khoảng trắng
và các chuỗi thoát. Bộ phân tích cú pháp từ chối tài liệu vượt quá kích thước trước khi
tạo các chuỗi và container JSON. Điều này không giới hạn các lần cấp phát
do tầng nhập liệu thực hiện trước khi nó cung cấp `Text`.

Việc phát hiện trùng lặp so sánh các khóa đã được giải mã trong từng đối tượng. Ví dụ,
`{"name": 1, "\u006eame": 2}` bị từ chối; cùng một khóa ở hai đối tượng ngang hàng
lại được phép. Các đối tượng lồng nhau cũng được kiểm tra. Cả hai điểm vào cho toàn tài liệu
đều từ chối nội dung thừa ở cuối, chú thích và dấu phẩy thừa ở cuối.

Điểm vào tương thích `parse(source: &Text)` không có giới hạn byte tài liệu do bên gọi
cung cấp và giữ lại giá trị cuối cùng cho khóa bị lặp. `decode` cũng
dùng hành vi tương tự. Tất cả các điểm vào này đều giữ nguyên các giới hạn về độ sâu lồng nhau,
chuỗi và tập hợp của phần triển khai.

Đối với đầu vào truyền qua mạng có giới hạn kích thước đến dưới dạng `&[Byte]`, hãy dùng
`decode_bytes_strict(bytes, max_bytes)` — hàm này từ chối UTF-8 không hợp lệ tại
vị trí byte gốc của nó, áp đặt `max_bytes`, và từ chối các khóa đối tượng
đã giải mã bị trùng. Bạn cũng có thể kiểm tra UTF-8 trước bằng `Text.from_utf8(bytes)`
trước khi gọi `parse_strict`. Ngược lại, `decode_bytes` sử dụng phép chuyển đổi UTF-8
có mất mát (lossy) và bộ phân tích tương thích.

## Giải mã tường minh thành một bản ghi định kiểu {#decode-a-typed-record-explicitly}

Bộ giải mã sau yêu cầu `host` phải là chuỗi và `port` phải là số nguyên
từ 1 đến 65535. Nó tách biệt lỗi cú pháp với lỗi lược đồ (schema).
Các trường đối tượng bổ sung sẽ bị bỏ qua trong ví dụ này; hãy thêm bước kiểm tra
khóa được phép nếu hợp đồng đầu vào của bạn cấm chúng.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Ví dụ, `{"host":"localhost","port":8080}` có cấu trúc đúng như mong đợi.
`{"host":"localhost","port":"8080"}` sẽ trượt kiểm tra số nguyên, còn việc thiếu
`port` sẽ tạo ra một lỗi lược đồ khác. Kiểm tra miền giá trị thuộc về
`parse_config`; bộ phân tích JSON không biết các quy tắc cổng của ứng dụng.

Hãy chọn giá trị mặc định, khóa được đổi tên, bản ghi lồng nhau và hành vi với trường lạ
ngay trong bộ giải mã của bạn. Chỉ riêng việc phân tích JSON thành công không thiết lập bất kỳ chính sách nào trong số đó.

## Đọc các giá trị động {#read-dynamic-values}

Hãy giữ giá trị ở dạng `JsonValue` khi hình dạng của nó được xác định tại thời điểm chạy.
Các phương thức truy cập trả về `Maybe` (còn `is_null()` trả về `Bool`), cho phép xử lý tường minh
các giá trị bị thiếu hoặc sai loại:

| Phương thức truy cập | Kết quả |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; chỉ cho biến thể số nguyên |
| `as_float()` | `Maybe<Float>`; cũng chuyển đổi biến thể số nguyên |
| `as_string()` | `Maybe<Text>`; nhân bản phần tải chuỗi |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Các phương thức truy cập khả biến `as_array_mut()` và `as_object_mut()`, cùng với bí danh
`JsonMap` cho `Map<Text, JsonValue>`, cũng được xuất khẩu.

`core.base.data.parse_json(input: Text)` là một bộ phân tích riêng biệt trả về
`Result<Data, DataError>`. `Data` và `JsonValue` có các biến thể và
phương thức truy cập khác nhau. Bộ phân tích JSON không cung cấp phép chuyển đổi bản ghi `Data.try_into<User>()`;
hãy dùng cách giải mã tường minh ở trên hoặc một bộ giải tuần tự được triển khai riêng.

## Tạo đầu ra JSON {#build-json-output}

Hãy khởi tạo một `JsonValue` và truyền nó vào `stringify`, `encode` (bí danh của
`stringify`), hoặc `stringify_pretty`. Tiếp tục với `ServerConfig` ở trên:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Các hàm dựng `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` và `json_object` bọc các biến thể giá trị tương ứng.
`json_number` là một tên khác cho hàm dựng số thực dấu phẩy động.

Cả hai hàm tuần tự hóa đều trả về một `Text` hoàn chỉnh. Chế độ in đẹp (`stringify_pretty`) dùng thụt lề
cố định hai dấu cách; không có tham số đích ghi (writer-sink) hay tùy chọn định dạng.
Hãy ghi văn bản trả về thông qua API I/O mà bạn chọn.

## Xử lý lỗi bộ phân tích cú pháp {#handle-parser-errors}

`JsonError` là một bản ghi. Đọc các trường `line`, `column`, `byte_offset` và
`message` để lấy thông tin chẩn đoán, hoặc khớp `kind` cho một chính sách cụ thể.
Vị trí dòng và cột bắt đầu từ 1 (với cột đếm theo byte nguồn),
còn `byte_offset` bắt đầu từ 0 tính từ đầu dữ liệu vào.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Bộ phân tích nghiêm ngặt bổ sung các loại lỗi sau vào tập lỗi cú pháp và giới hạn dùng chung:

| Loại (`Kind`) | Ý nghĩa |
|---|---|
| `DuplicateKey` | Một khóa đối tượng đã giải mã bị lặp trong cùng một đối tượng |
| `DocumentTooLarge` | Độ dài byte nguồn vượt quá `max_bytes` |
| `InvalidLimit` | `max_bytes` bị âm |

Một tài liệu rỗng vẫn phân tích thất bại. Giới hạn 0 byte không cho phép bất kỳ tài liệu JSON
khác rỗng nào. Các lỗi lược đồ như thiếu trường ứng dụng được xử lý bởi
bộ giải mã, như `ConfigError.Schema` ở trên; chúng không phải là các biến thể của `JsonErrorKind`.

## Xử lý JSON Lines {#process-json-lines}

Việc phân tích tạo ra toàn bộ cây giá trị. Không có bộ phân tích JSON theo sự kiện hay
bộ tuần tự hóa dạng luồng trong mô-đun này. Đối với JSON Lines, hãy đóng khung và giới hạn từng
dòng hoàn chỉnh ở tầng nhập liệu của bạn, rồi phân tích từng dòng một:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Xử lý các dòng trống tùy theo định dạng tệp của bạn. Mỗi dòng được chấp nhận sẽ cho ra một
`JsonValue`; hãy áp dụng bộ giải mã bản ghi của bạn sau đó. Phân tích từng dòng một
giúp giới hạn tài liệu truyền cho bộ phân tích, nhưng trình đọc đầu vào cũng cần có
giới hạn độ dài dòng riêng của nó.

`parse_value` chấp nhận một giá trị đứng đầu theo sau bởi dữ liệu bổ sung. Kết quả của nó
không có số byte đã tiêu thụ hay con trỏ, vì vậy nó không hỗ trợ đóng khung luồng gia tăng.

## Chi tiết biểu diễn {#representation-details}

- **Bộ nhớ:** các chuỗi đã phân tích sở hữu vùng lưu trữ `Text`; mảng và đối tượng sở hữu
  vùng lưu trữ `List` và `Map`. Không nên giả định việc phân tích không cấp phát bộ nhớ.
- **Số:** `JsonInt` lưu `Int`; các dạng thập phân/số mũ dùng `JsonFloat`.
  Một token số nguyên nằm ngoài phạm vi `Int` sẽ lùi về số thực dấu phẩy động,
  điều này có thể làm mất độ chính xác. Hãy kiểm tra tường minh các yêu cầu số chính xác.
- **Đầu ra số thực dấu phẩy động:** JSON không có giá trị `NaN` hay vô cực. Hãy kiểm tra
  tính hữu hạn trước khi tuần tự hóa; `stringify` trả về `Text` mà không có
  kết quả lỗi cho các giá trị như vậy.
- **Thứ tự đối tượng:** việc tuần tự hóa tuân theo thứ tự duyệt của map và không
  sắp xếp các khóa. Không sử dụng đầu ra `stringify` thông thường làm JSON chính tắc cho
  chữ ký số.

Các API thời điểm chạy này được định nghĩa trong
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Các literal gắn thẻ (Tagged literals)](/vi/docs/language/tagged-literals) sử dụng một đường dẫn
trình biên dịch riêng; việc kiểm tra hợp lệ của chúng không chạy khi phân tích một `Text` tại thời điểm chạy.

## Xem thêm {#see-also}

- [Tham chiếu mã hóa (Encoding)](/vi/docs/stdlib/encoding) — giá trị JSON, các điểm vào và
  những định dạng dữ liệu khác.
- [Thư viện cơ sở (Base)](/vi/docs/stdlib/base) — các giao diện `Data`, `Serialize` và
  `Deserialize` riêng biệt.
- [Các hàm hỗ trợ văn bản](/vi/docs/stdlib/text) — chuyển đổi văn bản và UTF-8.
