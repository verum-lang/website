---
title: Xác thực đầu vào bằng kiểu tinh chỉnh
description: "Biến việc xác thực thành một phần của kiểu — thay vì một mớ if/else rải rác."
locale: "vi"
canonicalId: "cookbook/validation"
canonicalSha256: "34e84b2e176d8b56"
slug: "/vi/docs/cookbook/validation"
---

# Xác thực đầu vào bằng kiểu tinh chỉnh {#validate-input-with-refinement-types}

Xác thực đầu vào là nơi điển hình khiến chương trình tích tụ đầy nhiễu loạn dạng `if some_check(x) { return Error; }`. Kiểu tinh chỉnh và kiểu newtype đã xác thực sẽ gói gọn bất biến ngay trong chính kiểu đó, một lần duy nhất.

## Bắt đầu nhanh {#quick-start}

Kết hợp kiểu newtype đã xác thực (`Email`), kiểm tra ranh giới kiểu ứng dụng
`Validated` và kiểu vô hướng tinh chỉnh (`Age`) trong một ví dụ tự hoàn chỉnh có
thể chạy được:

```verum
mount core.base.result.{Validated};

type Age is Int { 0 <= self && self <= 150 };
type Email is (Text);

fn parse_email(raw: Text) -> Result<Email, Text> {
    if raw.contains(&"@") && raw.len() >= 3 {
        Result.Ok(Email(raw))
    } else {
        Result.Err("invalid email")
    }
}

fn check_age_bounds(n: Int) -> Validated<Text, Int> {
    if 0 <= n && n <= 150 {
        Validated.Valid(n)
    } else {
        Validated.Invalid(List.from(["age must be in 0..=150"]))
    }
}

fn years_to_century(age: Age) -> Int {
    100 - age
}

fn main() {
    let email = parse_email("ada@verum-lang.org").unwrap();
    assert_eq(email.0, "ada@verum-lang.org");
    assert(parse_email("invalid").is_err());

    let valid_age: Age = 32;
    assert_eq(years_to_century(valid_age), 68);
    assert(check_age_bounds(32).is_valid());
    assert(check_age_bounds(200).is_invalid());
    print(f"validation ok: {email.0}, remaining={years_to_century(valid_age)}");
}
```

### Vấn đề thường gặp {#the-usual-problem}

```verum
// Rải rác, rất dễ bỏ sót
fn register(email: Text, age: Int) -> Result<User, Error> {
    if !email.contains(&"@") { return Result.Err(...); }
    if age < 0 || age > 150  { return Result.Err(...); }
    // ... logic nghiệp vụ bị trộn lẫn với xác thực
    ...
}
```

### Phiên bản dùng kiểu tinh chỉnh {#refinement-version}

Hãy dùng kiểu tinh chỉnh cho các cận có thể quyết định được (`Age`, `NonEmptyName`), và dùng kiểu newtype danh nghĩa khi việc xác thực đòi hỏi đối chiếu mẫu tại thời gian chạy (`Email`):

```verum
type Age          is Int  { 0 <= self && self <= 150 };
type NonEmptyName is Text { self.len() > 0 };
type Email        is (Text);          // chỉ được khởi tạo qua parse_email

fn register(email: Email, age: Age, name: NonEmptyName) -> User { ... }
```

`register` không còn có thể nhận dữ liệu không hợp lệ nữa. Tại ranh giới hệ thống, bạn chuyển đổi đầu vào thô thành các giá trị đã được tinh chỉnh và xác thực — đó là nơi duy nhất diễn ra việc xác thực.

### Ranh giới phân tích cú pháp {#the-parsing-boundary}

```verum
mount core.text.regex.{Regex};

fn parse_email(raw: &Text) -> Result<Email, ValidationError> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Result.Ok(Email(raw.clone()))
    } else {
        Result.Err(ValidationError.InvalidEmail(raw.clone()))
    }
}

fn parse_age(raw: &Text) -> Result<Age, ValidationError> {
    let n: Int = raw.parse_int()
        .map_err(|_| ValidationError.NotANumber(raw.clone()))?;
    if n < 0 || n > 150 {
        Result.Err(ValidationError.AgeOutOfRange(n))
    } else {
        Result.Ok(n)                      // dữ kiện nhánh chứng minh 0 <= n && n <= 150
    }
}

fn parse_name(raw: &Text) -> Result<NonEmptyName, ValidationError> {
    if raw.len() > 0 {
        Result.Ok(raw.clone())
    } else {
        Result.Err(ValidationError.EmptyField("name"))
    }
}
```

Tại điểm này, `Email`, `Age` và `NonEmptyName` đã được thiết lập — mã nguồn phía sau tin tưởng chúng mà không cần kiểm tra lại.

### Kết hợp các bước xác thực — báo nhiều lỗi cùng lúc {#composing-validations-multiple-errors-at-once}

```verum
mount core.encoding.json.{JsonValue};

type ValidationError is
    | InvalidEmail(Text)
    | NotANumber(Text)
    | AgeOutOfRange(Int)
    | EmptyField(Text)
    | MissingField(Text)
    | ExpectedObject;

type Registration is {
    email: Email,
    age:   Age,
    name:  NonEmptyName,
};

fn parse_form(raw: &JsonValue) -> Result<Registration, List<ValidationError>> {
    let fields = match raw.as_object() {
        Maybe.Some(obj) => obj,
        Maybe.None      => return Result.Err([ValidationError.ExpectedObject]),
    };

    let mut errors: List<ValidationError> = List.new();

    let email = match fields.get("email").and_then(|v| v.as_string()) {
        Maybe.Some(e) => parse_email(&e).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("email")); Result.Err(()) }
    };
    let age = match fields.get("age").and_then(|v| v.as_string()) {
        Maybe.Some(a) => parse_age(&a).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("age")); Result.Err(()) }
    };
    let name = match fields.get("name").and_then(|v| v.as_string()) {
        Maybe.Some(n) => parse_name(&n).map_err(|err| { errors.push(err); }),
        Maybe.None    => { errors.push(ValidationError.MissingField("name")); Result.Err(()) }
    };

    if !errors.is_empty() { return Result.Err(errors); }
    Result.Ok(Registration {
        email: email.unwrap(),
        age:   age.unwrap(),
        name:  name.unwrap(),
    })
}
```

### Xác thực bản ghi tại ranh giới {#validating-records-at-the-boundary}

Verum không cung cấp macro `@derive(Validate)` hay bộ giải tuần tự tổng quát `parse_json<T>`. Hãy phân tích tải trọng truyền qua mạng một cách tường minh bằng `core.encoding.json.parse_strict` và đưa `JsonValue` vào bộ giải mã ranh giới của bạn:

```verum
mount core.encoding.json.{JsonError, parse_strict};

type DecodeError is
    | Syntax(JsonError)
    | Invalid(List<ValidationError>);

fn decode_registration(raw: &Text) -> Result<Registration, DecodeError> {
    let doc = parse_strict(raw, 64 * 1024).map_err(DecodeError.Syntax)?;
    parse_form(&doc).map_err(DecodeError.Invalid)
}
```

Lỗi cú pháp (`JsonError`) tách biệt khỏi lỗi lược đồ và lỗi xác thực miền (`List<ValidationError>`), và mọi trường trong `Registration` đều mang theo bất biến đã được kiểm chứng của riêng nó.

### Các tinh chỉnh phụ thuộc vào trường khác {#refinements-that-depend-on-other-fields}

```verum
type Event is {
    start: Instant,
    end:   Instant,
} where self.start < self.end;

// Tinh chỉnh cấp bản ghi được kiểm chứng tại thời điểm khởi tạo.
```

Hãy khởi tạo một giá trị mới khi cập nhật các trường liên kết với nhau thay vì biến đổi một trường tại chỗ, để bất biến luôn được giữ vững qua mọi trạng thái quan sát được.

### Khi việc xác thực tốn kém {#when-validation-is-expensive}

Nếu `is_valid_checksum(&bytes)` có độ phức tạp `O(n)`, đừng đặt nó vào vị từ tinh chỉnh — làm vậy sẽ ép buộc kiểm chứng lại ở mỗi lần chuyển đổi. Thay vào đó, hãy bọc tải trọng trong một kiểu newtype danh nghĩa mà hàm tạo của nó là cách duy nhất để tạo ra giá trị đó:

```verum
type Checksummed is (Text);

implement Checksummed {
    public fn as_text(&self) -> &Text { &self.0 }
}

fn checksum(raw: &Text) -> Result<Checksummed, ChecksumError> {
    if is_valid_checksum(raw.as_bytes()) {
        Result.Ok(Checksummed(raw.clone()))
    } else {
        Result.Err(ChecksumError.Invalid)
    }
}
```

Bởi vì `type Checksummed is (Text);` là một kiểu newtype tách biệt (khác với bí danh trong suốt `type Checksummed is Text;`), hệ thống kiểu bắt buộc mọi bên gọi phải đi qua `checksum` mà không cần chạy lại phép kiểm tra.

### Xem thêm {#see-also}

- **[Các mẫu tinh chỉnh](/vi/docs/cookbook/refinements)** — các thành ngữ tinh chỉnh phổ biến.
- **[Phân tích và xác thực JSON](/vi/docs/cookbook/json)** — phân tích JSON nghiêm ngặt và giải mã bản ghi tường minh.
- **[Đối chiếu biểu thức chính quy](/vi/docs/cookbook/regex)** — biên dịch và đối chiếu mẫu với `core.text.regex`.
- **[Ngôn ngữ → Kiểu tinh chỉnh](/vi/docs/language/refinement-types)** — tài liệu tham chiếu cú pháp.
- **[Kiểm chứng → Phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)** — khi nào một vị từ cần được phản chiếu.
