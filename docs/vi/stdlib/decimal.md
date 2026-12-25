---
sidebar_position: 17
title: "core.text.numeric.decimal — số học thập phân độ chính xác cố định"
description: "Kiểu Decimal nền tảng có độ chính xác cố định cho các tác vụ tiền tệ, tài chính và số học không mất mát. Phân tích cú pháp / kết xuất / cộng / trừ / nhân / chia / so sánh với ngữ nghĩa làm tròn ngân hàng."
status: partial
slug: "/vi/docs/stdlib/decimal"
locale: "vi"
canonicalId: "stdlib/decimal"
canonicalSha256: "d8e2af3e56f2a031"
---

# `core.text.numeric.decimal` {#core-text-numeric-decimal}

`Decimal` là kiểu thư viện chuẩn nền tảng dành cho những trường hợp mà số thực nhị phân (`Float = f64`) không phù hợp: số tiền tệ, tính toán tài chính, số đo thiết bị khoa học, và ràng buộc tham số `NUMERIC` của PostgreSQL. Giá trị được biểu diễn chính xác dưới dạng

```text
value = coefficient × 10^(-scale)
```

Triển khai này hoàn toàn **thuần stdlib** — không có nút AST mới, không có nội hàm trình biên dịch (compiler intrinsic) mới. Mọi phép toán đều được kiểm tra tràn số và trả về một biến thể `DecimalError` chính xác khi biểu diễn không thể chứa kết quả.

## Khi nào nên dùng Decimal {#when-to-use-decimal}

| Tác vụ                                | Dùng           | Lý do |
|---------------------------------------|----------------|-------|
| Tiền tệ (USD, EUR, JPY, …)            | `Decimal`      | Làm tròn số thực dấu phẩy động gây thất thoát tiền thực tế ở quy mô lớn. |
| Ràng buộc tham số `NUMERIC` của PG    | `Decimal`      | Mã hóa nhị phân kết nối trực tiếp thông qua `encode_numeric_from_decimal`. |
| Số đo khoa học có bậc thập phân xác định | `Decimal`   | Bảo toàn chính xác độ phân giải của thiết bị đo. |
| Thống kê, vòng lặp nhanh, ML          | `Float`        | Decimal chậm hơn trên từng phép toán; chỉ dùng khi tính đúng đắn đòi hỏi. |
| Dấu thời gian dưới nano-giây          | `Int` ns       | Thời gian không nên bị làm tròn. |

## Bề mặt kiểu {#type-surface}

```verum
public type Decimal is {
    coefficient: Int,    // i64 có dấu; dấu của giá trị theo dấu của hệ số
    scale:       Int,    // 0 ≤ scale ≤ 18
};

public type DecimalError is
      ParseEmpty
    | ParseInvalidChar { byte_offset: Int, byte: Int }
    | ParseInvalidShape { reason: Text }
    | ScaleOutOfRange   { scale: Int }
    | Overflow          { op: Text }
    | DivByZero;

public type RoundingMode is
      HalfEven    // làm tròn ngân hàng (mặc định IEEE 754; loại bỏ thiên lệch +0.5)
    | HalfUp      // làm tròn nửa ra xa không
    | HalfDown    // làm tròn nửa hướng về không
    | Truncate;   // cắt cụt vô điều kiện hướng về không
```

`MAX_SCALE = 18` — bậc thập phân lớn nhất nằm vừa trong một hệ số `i64` với ít nhất một chữ số có nghĩa. Việc khởi tạo vượt quá ngưỡng này sẽ trả về `ScaleOutOfRange { scale }`.

## Hàm khởi tạo {#constructors}

```verum
implement Decimal {
    public fn zero()                             -> Decimal;
    public fn one()                              -> Decimal;
    public fn from_int(n: Int)                   -> Decimal;
    public fn from_parts(c: Int, s: Int)         -> Result<Decimal, DecimalError>;
}
```

`zero` và `one` là dạng chuẩn tắc: `(coefficient: 0, scale: 0)` và `(coefficient: 1, scale: 0)`. `from_int` không thể thất bại. `from_parts` từ chối `scale ∉ [0, 18]`.

## Thành phần chính xác và chuyển đổi {#exact-components-and-conversions}

`coefficient()` trả về số nguyên có dấu và `scale()` trả về số chữ số thập phân, bao gồm cả các số không ở cuối. Ví dụ, các thành phần của `-12.340` là `-12340` và `3`. Cả hai phương thức đều mượn giá trị thập phân. Một `Decimal` cố định trả về hệ số `Int`, còn `BigDecimal` trả về một `&BigInt` dùng chung.

`BigDecimal.from_decimal(&value)` bảo toàn cả hai thành phần. Ở chiều ngược lại, `try_to_decimal()` trả về `Maybe.Some` khi hệ số nằm vừa trong `Int` và bậc thập phân nằm trong `0..=18`. Nó trả về `Maybe.None` nếu hệ số hoặc bậc thập phân lớn hơn, bao gồm cả số không ở bậc 19. `Rational.from_decimal` và `Rational.from_bigdecimal` tạo phân số tối giản một cách chính xác. Ví dụ, `-12.340` cho ra `-617/50`.

## Vị từ kiểm tra {#predicates}

```verum
public fn is_zero(&self)     -> Bool;
public fn is_negative(&self) -> Bool;
public fn is_positive(&self) -> Bool;
public fn abs(&self)         -> Decimal;
public fn neg(&self)         -> Decimal;
```

## Số học {#arithmetic}

```verum
public fn add(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn sub(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn mul(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
public fn div(
    &self,
    other:     &Decimal,
    precision: Int,
    mode:      RoundingMode,
) -> Result<Decimal, DecimalError>;
public fn div_round(&self, other: &Decimal, precision: Int) -> Result<Decimal, DecimalError>;
public fn div_trunc(&self, other: &Decimal)                  -> Result<Decimal, DecimalError>;
```

`add` / `sub` căn chỉnh bậc thập phân thông qua bảng `POW10` 19 phần tử, sau đó cộng hoặc trừ các hệ số bằng `checked_add` / `checked_sub`. `mul` sử dụng giá trị trung gian `i128` cho tích các hệ số trước khi thu hẹp lại.

`div` chạy phép chia dài chuẩn trên các hệ số `i64`, lặp `precision + 1` bước chia dài (+1 là chữ số làm tròn), theo dõi một bit dính (sticky bit) qua phần dư sau vòng lặp, và áp dụng chính sách làm tròn trên bộ `(round_digit, sticky)`. Phép chia có **nhận biết dấu**: `(-7) / 2` với `HalfEven` cho kết quả `-3.5`.

```verum
let a = Decimal.from_parts(50, 1)?;   // 5.0
let b = Decimal.from_parts(20, 1)?;   // 2.0
let q = a.div(&b, 2, RoundingMode.HalfEven)?;
// q = Decimal { coefficient: 250, scale: 2 }   →  "2.50"
```

### Ngữ nghĩa chế độ làm tròn {#rounding-mode-semantics}

Đối với trường hợp hòa nửa chuẩn tắc `5/2 = 2.5`:

| Chế độ      | Kết quả | Ghi chú |
|-------------|---------|---------|
| `HalfEven`  | `2`     | chữ số biểu diễn được cuối cùng là số chẵn (2 chẵn, 3 lẻ → 2) |
| `HalfUp`    | `3`     | làm tròn nửa ra xa số không |
| `HalfDown`  | `2`     | làm tròn nửa hướng về số không |
| `Truncate`  | `2`     | loại bỏ chữ số làm tròn |

`HalfEven` là mặc định cho `div_round` vì nó loại bỏ thiên lệch hệ thống +0.5 mà `HalfUp` thông thường gây ra qua nhiều phép tính.

## So sánh {#comparison}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;
```

`compare` đi theo nhánh nhanh theo dấu: hai dấu khác nhau quyết định ngay thứ tự mà không cần chạm vào hệ số. Các giá trị cùng dấu được căn chỉnh bậc thập phân và so sánh trực tiếp hệ số. Trong trường hợp suy biến khi bản thân việc căn chỉnh bậc bị tràn số, `compare` lùi về so sánh chuỗi văn bản đã kết xuất — chậm hơn nhưng luôn đúng.

## Phân tích cú pháp và kết xuất {#parse-and-render}

```verum
public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self)             -> Text;
```

`parse_decimal` chấp nhận văn phạm thập phân chuẩn tắc:

```ebnf
decimal     = [sign] digit+ ['.' digit+]
sign        = '+' | '-'
```

Ký hiệu khoa học hiện chưa được `parse_decimal` chấp nhận. Các số không ở cuối trong phần thập phân được **bảo toàn**: `parse_decimal("1.50")` tạo ra `(coefficient: 150, scale: 2)`, và `to_text` xuất ra `"1.50"`.

`to_text` khớp chính xác từng byte với định dạng văn bản chuẩn tắc. Tính chất khứ hồi (round-trip): `parse_decimal(d.to_text()) = Ok(d)` với mọi `Decimal d` hợp lệ.

## Tích hợp với `NUMERIC` của PostgreSQL {#integration-with-postgresql-numeric}

Bộ giải mã/mã hóa truyền dẫn PG tại `core.db.postgres.codec` cung cấp hai bộ mã hóa cùng kết nối qua `Decimal`:

```verum
// Nhánh nhanh số nguyên (không cấp phát Decimal).
public fn encode_numeric_from_int(
    buf:   &mut WireBuf,
    arena: &Arena,
    n:     Int,
) -> Bool;

// Bộ mã hóa dựa trên Decimal (giá trị không nguyên).
public fn encode_numeric_from_decimal(
    buf:   &mut WireBuf,
    arena: &Arena,
    d:     &Decimal,
) -> Bool;

// Hàm bao tiện lợi: Text → Decimal → encode.
public fn encode_numeric_from_text(
    buf:   &mut WireBuf,
    arena: &Arena,
    s:     &Text,
) -> Bool;
```

Mọi ràng buộc tham số `NUMERIC` đều sử dụng đường truyền nhị phân với độ trung thực đầy đủ phía PostgreSQL.

## Giới hạn hiện tại {#v0-boundaries-and-v1-follow-ups}

| Bề mặt | Hành vi hiện tại | Ghi chú |
|---|---|---|
| Độ chính xác hệ số | `Int` (i64, ~18 chữ số có nghĩa) | Hệ số `BigInt` độ chính xác tùy ý chưa được triển khai |
| Khoảng bậc thập phân | `[0, 18]` | Giới hạn bởi phạm vi hệ số 64-bit |
| Phân tích ký hiệu khoa học | Chưa hỗ trợ | Sử dụng dạng thập phân (ví dụ `"1500"` thay vì `"1.5e3"`) |
| Căn bậc hai, hàm siêu việt | Chưa hỗ trợ | Yêu cầu biểu diễn trung gian độ chính xác mở rộng |
| Phép chia | Hỗ trợ (mặc định `RoundingMode.HalfEven`) | Chế độ làm tròn tường minh qua `div_rounded` |
| Làm tròn ngân hàng | Hỗ trợ (`RoundingMode.HalfEven`) | Chế độ xử lý hòa mặc định |

## Kiểm thử {#testing}

Bộ kiểm thử chức năng toàn diện nằm tại `vcs/specs/L2-standard/text/numeric_decimal.vr`. Bộ kiểm thử này kiểm tra:

- Mọi hàm khởi tạo + mọi nhánh lỗi.
- Căn chỉnh bậc thập phân cho add / sub / mul + phát hiện tràn số.
- Cả bốn chế độ làm tròn trên trường hợp hòa nửa chuẩn tắc `5/2`.
- Lan truyền dấu bao gồm bão hòa `i64::MIN`.
- Độ trung thực khứ hồi khi phân tích / kết xuất bao gồm bảo toàn số không ở cuối.

## Tham chiếu chéo {#cross-references}

- [Bộ mã hóa/giải mã truyền dẫn PostgreSQL](./database-postgres.md) — nơi tiêu thụ V1 chính.
- [`stdlib/text`](./text.md) — các tiện ích phân tích cú pháp văn bản.
- [`stdlib/math`](./math.md) — cho các hàm tương ứng trên số thực dấu phẩy động.
