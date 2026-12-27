---
sidebar_position: 17
title: "core.text.numeric — Decimal, BigInt, BigDecimal, Rational & Modular"
description: "Số học chính xác trong thư viện chuẩn: Decimal độ chính xác cố định, BigInt và BigDecimal độ chính xác tùy ý, phân số Rational tối giản và các hàm gốc lý thuyết số mô-đun."
status: partial
status_detail: "Bộ kiểm thử tuân thủ trên trình thông dịch bao phủ cả năm mô-đun con: bigint, rational và modular đã ổn định; decimal và bigdecimal ở mức một phần (với độ bao phủ hồi quy trên trình thông dịch và mã gốc cho bigdecimal)."
slug: "/vi/docs/stdlib/decimal"
locale: "vi"
canonicalId: "stdlib/decimal"
canonicalSha256: "ac2e541ca9136215"
---

# `core.text.numeric` — Số học chính xác {#core-text-numeric-exact-numeric-arithmetic}

`core.text.numeric` là họ số học chính xác thuộc Vòng 2 (`data` trong `core/rings.toml`) của Verum dành cho các tác vụ mà số thực dấu phẩy động nhị phân IEEE 754 (`Float`) phát sinh sai số biểu diễn. Cả năm mô-đun con đều được triển khai bằng Verum thuần túy không dùng nội hàm trình biên dịch hay phần mở rộng AST, và các mục cốt lõi của chúng được tái xuất từ `core.text.numeric`:

- **`Decimal`** (`core.text.numeric.decimal`) — số thập phân hệ số 64-bit độ chính xác cố định ($\text{coefficient} \times 10^{-\text{scale}}$, $0 \le \text{scale} \le 18$), không cấp phát heap.
- **`BigInt`** (`core.text.numeric.bigint`) — số nguyên có dấu độ chính xác tùy ý lưu trữ theo cơ số $10^9$ little-endian với phép chia theo Thuật toán D của Knuth và tuần tự hóa byte không dấu.
- **`BigDecimal`** (`core.text.numeric.bigdecimal`) — số thập phân độ chính xác tùy ý được hậu thuẫn bởi hệ số `BigInt` ($0 \le \text{scale} \le 1024$), dùng cho `NUMERIC` của PostgreSQL, `DECIMAL` của MySQL và `core.money.Money`.
- **`Rational`** (`core.text.numeric.rational`) — phân số tối giản chính xác `numerator / denominator` trên `BigInt` nơi phép chia không bao giờ mất độ chính xác ($1/3 + 1/3 + 1/3 = 1$).
- **`modular`** (`core.text.numeric.modular`) — các hàm gốc lý thuyết số trên `BigInt`: `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt` (Tonelli-Shanks), kiểm tra số nguyên tố Miller-Rabin `is_probable_prime` và Định lý Số dư Trung Hoa (`crt`, `crt2`).

## Chọn đúng kiểu số học {#choosing-the-right-numeric-type}

| Tác vụ | Kiểu khuyến nghị | Lý do |
|---|---|---|
| Số thập phân chính xác nhanh trong khoảng ~18 chữ số có nghĩa | `core.text.numeric.Decimal` | Hệ số `Int` 64-bit không cấp phát heap với kiểm tra tràn số và `RoundingMode` tường minh |
| Số nguyên độ chính xác tùy ý, bộ đếm lớn, lý thuyết số | `core.text.numeric.BigInt` | Số nguyên có dấu không giới hạn theo khối cơ số $10^9$ với `div_rem` và chuyển đổi byte |
| Số thập phân độ chính xác cao, chuỗi hệ số tài chính, `NUMERIC` PostgreSQL | `core.text.numeric.BigDecimal` | Hệ số `BigInt` không giới hạn với thang lên tới `1024`; không tràn hệ số trung gian |
| Phép chia không mất mát, tỉ lệ đối soát chính xác | `core.text.numeric.Rational` | Phân số `BigInt` tối giản chuẩn tắc; trì hoãn làm tròn đến khi hiển thị qua `to_bigdecimal` |
| Số tiền an toàn theo đơn vị tiền tệ | [`core.money.Money`](/vi/docs/stdlib/money) | Ghép `BigDecimal` với một `Currency` ISO 4217, cưỡng chế thang đơn vị phụ và từ chối sai khác tiền tệ |
| Số học mô-đun, tính nguyên tố, CRT, căn bậc hai mô-đun | `core.text.numeric.modular` | Triển khai thuần `BigInt` của `gcd`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `crt`, Miller-Rabin |
| Các đoạn byte RSA / khóa công khai đa độ chính xác không dấu | `core.math.big_uint.BigUint` | Các đoạn (limb) không dấu cơ số $2^{32}$ tối ưu cho bố cục byte RFC 8017 và lũy thừa mô-đun |
| Vòng lặp khoa học, tensor ML, thống kê | `Float` | Thông lượng `f64` IEEE 754 phần cứng khi chấp nhận làm tròn nhị phân |
| Dấu thời gian, độ lệch byte, bộ đếm chính xác | `Int` | Số nguyên 64-bit chính xác không làm tròn và không cấp phát heap |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.text.numeric.{
    Decimal, BigInt, BigDecimal, Rational, RoundingMode,
    parse_decimal, parse_bigdecimal, parse_rational,
    mod_pow, mod_inverse,
};

fn main() {
    // Decimal độ chính xác cố định với phép làm tròn ngân hàng
    let price = parse_decimal(&"19.95").unwrap();
    let qty = Decimal.from_int(3);
    let total = price.mul(&qty).unwrap();
    assert_eq(total.to_text(), "59.85");

    let share = total.div_round(&Decimal.from_int(2), 2).unwrap();
    assert_eq(share.to_text(), "29.92"); // HalfEven: 29.925 -> 29.92

    // Số học Rational không mất mát
    let third = parse_rational(&"1/3").unwrap();
    let whole = third.add(&third).add(&third);
    assert_eq(whole.to_text(), "1");

    // BigDecimal độ chính xác tùy ý -> Rational chính xác -> BigDecimal đã làm tròn
    let big = parse_bigdecimal(&"-12.340").unwrap();
    let frac = Rational.from_bigdecimal(&big);
    assert_eq(frac.to_text(), "-617/50");
    let approx = third.to_bigdecimal(4, RoundingMode.HalfEven).unwrap();
    assert_eq(approx.to_text(), "0.3333");

    // Số học mô-đun trên BigInt
    let inv = mod_inverse(&BigInt.from_int(3), &BigInt.from_int(11)).unwrap();
    assert_eq(inv.to_text(), "4"); // 3 * 4 = 12 == 1 (mod 11)
    let pow = mod_pow(&BigInt.from_int(2), &BigInt.from_int(10), &BigInt.from_int(1000)).unwrap();
    assert_eq(pow.to_text(), "24");
    print(f"total={total.to_text()}, inv={inv.to_text()}, pow={pow.to_text()}\n");
}
```

---

## Số thập phân độ chính xác cố định (`core.text.numeric.decimal`) {#fixed-precision-decimal-core-text-numeric-decimal}

`Decimal` lưu trữ một giá trị cơ số 10 chính xác $\text{coefficient} \times 10^{-\text{scale}}$ trong hai số nguyên 64-bit. Mọi phép toán đều kiểm tra tràn số và biên thang thập phân rồi trả về `Result<Decimal, DecimalError>`.

### Kiểu và hằng số {#types-and-constants}

```verum
public const MAX_SCALE: Int = 18;

public type Decimal is {
    coefficient: Int,    // số nguyên 64-bit có dấu; mang dấu của giá trị
    scale:       Int,    // 0 <= scale <= MAX_SCALE (18)
};

public type DecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | Overflow          { public op: Text }
    | DivByZero;

public type RoundingMode is
    | HalfEven    // làm tròn ngân hàng (mặc định IEEE 754; triệt tiêu thiên lệch +0.5)
    | HalfUp      // làm tròn nửa ra xa số 0
    | HalfDown    // làm tròn nửa về phía số 0
    | Truncate;   // cắt cụt vô điều kiện về phía số 0
```

- `Decimal` triển khai `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, và `Ord` (`Display` ghi ra `to_text()`, `Debug` ghi ra `Decimal(<value>)`, còn phép bằng/thứ tự so sánh theo giá trị số thông qua `compare`).
- `RoundingMode` triển khai `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, và `Eq`.
- `DecimalError` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`.

### Hàm tạo, thành phần và vị từ {#constructors-components-and-predicates}

| Phương thức | Chữ ký | Ghi chú |
|---|---|---|
| `Decimal.zero` / `Decimal.one` | `fn() -> Decimal` | Giá trị chuẩn tắc `(0, 0)` và `(1, 0)` |
| `Decimal.from_int` | `fn(n: Int) -> Decimal` | Bất khả bại `(n, 0)` |
| `Decimal.from_parts` | `fn(coefficient: Int, scale: Int) -> Result<Decimal, DecimalError>` | Từ chối `scale < 0` hoặc `scale > 18` với `ScaleOutOfRange` |
| `coefficient` / `scale` | `fn(&self) -> Int` | Hệ số có dấu chính xác và số chữ số phần thập phân (bao gồm các chữ số 0 ở đuôi được giữ lại, ví dụ `-12.340` → `-12340` và `3`) |
| `is_zero` / `is_negative` / `is_positive` | `fn(&self) -> Bool` | Phân loại dấu |
| `abs` / `neg` | `fn(&self) -> Decimal` | Trị tuyệt đối và đảo dấu (giữ nguyên thang thập phân) |

### Số học và làm tròn {#arithmetic-and-rounding}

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
public fn div_trunc(&self, other: &Decimal) -> Result<Decimal, DecimalError>;
```

- `add` và `sub` căn chỉnh toán hạng có thang nhỏ hơn thông qua bảng tra cứu 19 mục $10^k$ và thực hiện phép toán 64-bit có kiểm tra, trả về `DecimalError.Overflow` nếu phép căn chỉnh hoặc phép cộng vượt quá dải có dấu 64-bit.
- `mul` cộng hai thang thập phân (từ chối `scale > 18` với `ScaleOutOfRange`) và kiểm tra tràn phép nhân 64-bit có dấu (từ chối `Int64.MIN * k` với `k` ngoài `{0, 1}`).
- `div` căn chỉnh thang của hai toán hạng, trích xuất `precision + 1` chữ số chia dài kèm một bit dính (sticky bit) cho phần dư còn lại, rồi làm tròn theo `mode`. Phép chia có xét dấu (`(-7) / 2` với `precision = 1` cho ra `-3.5`).
- `div_round` mặc định dùng `RoundingMode.HalfEven`; `div_trunc` tính thương số nguyên tại `scale = 0` với `RoundingMode.Truncate`.

Đối với trường hợp hòa chuẩn tắc `5 / 2 = 2.5` tại `precision = 0`:

| Chế độ | Kết quả | Quy tắc xử lý hòa |
|---|---|---|
| `RoundingMode.HalfEven` | `2` | Làm tròn các giá trị hòa đúng về phía chữ số cuối chẵn (`2.5 -> 2`, `3.5 -> 4`) |
| `RoundingMode.HalfUp` | `3` | Làm tròn nửa ra xa số 0 |
| `RoundingMode.HalfDown` | `2` | Làm tròn nửa về phía số 0 (chỉ tăng lên khi bit dính được bật) |
| `RoundingMode.Truncate` | `2` | Bỏ qua chữ số làm tròn vô điều kiện |

### So sánh, phân tích cú pháp và kết xuất {#comparison-parsing-and-rendering}

```verum
public fn compare(&self, other: &Decimal) -> Ordering;
public fn eq(&self, other: &Decimal) -> Bool;
public fn lt(&self, other: &Decimal) -> Bool;
public fn gt(&self, other: &Decimal) -> Bool;
public fn le(&self, other: &Decimal) -> Bool;
public fn ge(&self, other: &Decimal) -> Bool;

public fn parse_decimal(text: &Text) -> Result<Decimal, DecimalError>;
public fn to_text(&self) -> Text;
```

- `compare` đi đường dẫn nhanh theo dấu khi hai toán hạng khác dấu và căn chỉnh thang khi cùng dấu, lùi về so sánh văn bản nếu bản thân phép căn chỉnh thang gây tràn số.
- `parse_decimal` chấp nhận khoảng trắng ASCII tùy chọn ở đầu/cuối (`' '`, `'\t'`, `'\n'`, `'\r'`), dấu `+` hoặc `-` tùy chọn, các chữ số nguyên và dấu `.` tùy chọn kèm các chữ số phần thập phân. Hàm tiếp nhận được `Int64.MIN` bằng cách tích lũy hướng về biên âm, bảo toàn các chữ số 0 ở đuôi phần thập phân (`"1.50"` → `coefficient: 150, scale: 2`) và từ chối ký hiệu khoa học (`e`/`E`) với `ParseInvalidShape`.
- `to_text` khứ hồi với mọi `Decimal` hợp lệ: `parse_decimal(&d.to_text()) == Result.Ok(d)`.

---

## Số nguyên độ chính xác tùy ý (`core.text.numeric.bigint`) {#arbitrary-precision-integers-core-text-numeric-bigint}

`BigInt` biểu diễn các số nguyên có dấu lớn tùy ý dưới dạng một cờ dấu cộng một `List<Int>` theo thứ tự little-endian gồm các khối cơ số $10^9$ (`BIGINT_BASE = 1_000_000_000`, `BIGINT_DIGITS_PER_CHUNK = 9`). Các bất biến chuẩn tắc được giữ vững xuyên suốt mọi điểm vào công khai: không có khối 0 đứng đầu, mỗi khối nằm trong `[0, 999_999_999]` và số không được biểu diễn bằng `sign = false`, `digits = []`.

### Kiểu và bề mặt lỗi {#types-and-error-surface}

```verum
public const BIGINT_BASE: Int = 1_000_000_000;
public const BIGINT_DIGITS_PER_CHUNK: Int = 9;

public type BigInt is {
    public sign:   Bool,       // true khi và chỉ khi âm; số 0 luôn có sign = false
    public digits: List<Int>,  // các khối cơ số 10^9 theo little-endian
};

public type BigIntError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | DivByZero;
```

- `BigInt` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, và `Ord` (`Display` ghi ra `to_text()`, `Debug` ghi ra `BigInt(<value>)`, còn phép bằng/thứ tự ủy quyền cho `compare`).
- `BigIntError` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`.

### Tóm tắt API {#api-summary}

| Danh mục | Chữ ký | Ghi chú |
|---|---|---|
| Hàm tạo | `BigInt.zero()`, `BigInt.one()`, `BigInt.from_int(n: Int)`, `parse_bigint(text: &Text) -> Result<BigInt, BigIntError>` | `parse_bigint` cho phép khoảng trắng ASCII đầu/cuối và `+`/`-` tùy chọn; từ chối dấu chấm thập phân và số mũ |
| Vị từ & một ngôi | `is_zero()`, `is_negative()`, `is_positive()`, `is_even()`, `is_odd()`, `abs()`, `neg()`, `clone()` | `is_even()` chỉ kiểm tra khối ít nghĩa nhất (`10^9` là số chẵn) |
| Số học | `add(&other)`, `sub(&other)`, `mul(&other)`, `div_rem(&other) -> Result<(BigInt, BigInt), BigIntError>`, `div(&other)`, `rem(&other)` | Phép nhân sách giáo khoa `O(N·M)`; đường dẫn nhanh một khối hoặc Thuật toán D của Knuth cho phép chia đa khối. `div_rem` dùng quy ước dấu cắt cụt về phía 0 (`rem` mang dấu của `self`) |
| So sánh | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge` | Đường dẫn nhanh theo dấu, sau đó so sánh số lượng khối và độ lớn |
| Chuyển đổi vô hướng & văn bản | `to_text() -> Text`, `to_int() -> Maybe<Int>` | `to_int()` trả về `Maybe.Some(n)` khi và chỉ khi giá trị nằm vừa trong `Int` 64-bit có dấu (bao gồm `Int64.MIN`) |
| Giao tiếp byte không dấu | `bit_length() -> Int`, `byte_length() -> Int`, `to_unsigned_bytes_be() -> List<Byte>`, `to_unsigned_bytes_be_padded(length: Int) -> List<Byte>`, `to_unsigned_bytes_le() -> List<Byte>`, `to_unsigned_bytes_le_padded(length: Int) -> List<Byte>`, `BigInt.from_unsigned_bytes_be(bytes: &List<Byte>) -> BigInt`, `BigInt.from_unsigned_bytes_le(bytes: &List<Byte>) -> BigInt` | Thao tác trên độ lớn (bỏ qua dấu); `0` mã hóa thành danh sách rỗng; bộ mã hóa có đệm trả về danh sách rỗng nếu `byte_length() > length` |

### Ví dụ {#example}

```verum
mount core.text.numeric.bigint.{BigInt, parse_bigint};

fn bigint_example() {
    let a = parse_bigint(&"123456789012345678901234567890").unwrap();
    let b = BigInt.from_int(987654321);
    let (q, r) = a.div_rem(&b).unwrap();
    assert(q.mul(&b).add(&r).eq(&a));

    let bytes = BigInt.from_int(0x0102).to_unsigned_bytes_be_padded(4);
    assert_eq(bytes.len(), 4);
    assert(BigInt.from_unsigned_bytes_be(&bytes).eq(&BigInt.from_int(0x0102)));
}
```

---

## Số thập phân độ chính xác tùy ý (`core.text.numeric.bigdecimal`) {#arbitrary-precision-decimals-core-text-numeric-bigdecimal}

`BigDecimal` ghép một hệ số `BigInt` với một thang số nguyên lên tới `MAX_SCALE_BIG = 1024`. Kiểu này chia sẻ chính xác ngữ nghĩa và `RoundingMode` của `Decimal` mà không bị giới hạn hệ số 64-bit, loại bỏ tràn hệ số trung gian trong các phép tính tài chính hoặc cơ sở dữ liệu nối tiếp nhau.

### Kiểu và hằng số {#types-and-constants-1}

```verum
public const MAX_SCALE_BIG: Int = 1024;

public type BigDecimal is {
    coefficient: BigInt,
    scale:       Int,       // 0 <= scale <= MAX_SCALE_BIG (1024)
};

public type BigDecimalError is
    | ParseEmpty
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int }
    | ParseInvalidShape { public reason: Text }
    | ScaleOutOfRange   { public scale: Int }
    | DivByZero;
```

Lưu ý rằng `BigDecimalError` không có biến thể `Overflow` vì hệ số `BigInt` là không giới hạn; `mul` và `div` chỉ trả về `ScaleOutOfRange` khi thang kết quả vượt quá `MAX_SCALE_BIG`.

- `BigDecimal` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, và `Ord` (`Display` ghi ra `to_text()`, `Debug` ghi ra `BigDecimal(<value>)`, còn phép bằng/thứ tự so sánh theo giá trị số xuyên suốt các thang thông qua `compare`).
- `BigDecimalError` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`.

### Tóm tắt API {#api-summary-1}

| Danh mục | Chữ ký | Ghi chú |
|---|---|---|
| Hàm tạo | `BigDecimal.zero()`, `BigDecimal.one()`, `BigDecimal.from_int(n)`, `BigDecimal.from_bigint(b: &BigInt)`, `BigDecimal.from_decimal(d: &Decimal)`, `BigDecimal.from_parts(coefficient: BigInt, scale: Int) -> Result<BigDecimal, BigDecimalError>`, `parse_bigdecimal(text: &Text) -> Result<BigDecimal, BigDecimalError>` | `from_decimal` bảo toàn cả hệ số và thang không mất mát |
| Thành phần & vị từ | `coefficient(&self) -> &BigInt`, `scale(&self) -> Int`, `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()` | Mượn chính xác hệ số `&BigInt` mà không thu hẹp |
| Số học | `add(&other)`, `sub(&other)`, `mul(&other)`, `div(&other, precision: Int, mode: RoundingMode)`, `div_round(&other, precision: Int)`, `div_trunc(&other)` | Tất cả đều trả về `Result<BigDecimal, BigDecimalError>`; `div` xử lý đúng dấu thương số ngay cả khi các chữ số giữ lại bằng 0 |
| So sánh & chuyển đổi | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `try_to_decimal(&self) -> Maybe<Decimal>` | `try_to_decimal()` trả về `Maybe.Some` khi và chỉ khi `coefficient` vừa trong `Int` và `scale` nằm trong `0..=18` (trả về `Maybe.None` cho số 0 tại thang `19`) |

---

## Số hữu tỉ chính xác (`core.text.numeric.rational`) {#exact-rationals-core-text-numeric-rational}

`Rational` biểu diễn các số hữu tỉ chính xác dưới dạng phân số tối giản chuẩn tắc `numerator / denominator` trên `BigInt`:

- `denominator > 0` luôn đúng (dấu nằm ở `numerator`).
- `gcd(|numerator|, denominator) == 1` sau mọi phép toán.
- Số không chuẩn tắc là `0 / 1`.

### Kiểu và bề mặt lỗi {#types-and-error-surface-1}

```verum
public type Rational is {
    numerator:   BigInt,
    denominator: BigInt,
};

public type RationalError is
    | DenominatorIsZero
    | ParseEmpty
    | ParseInvalidShape { public reason: Text }
    | ParseInvalidChar  { public byte_offset: Int, public byte: Int };
```

- `Rational` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, và `Ord` (`Display` ghi ra `to_text()`, `Debug` ghi ra `Rational(<value>)`, còn phép bằng/thứ tự ủy quyền cho `compare`).
- `RationalError` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`.

### Tóm tắt API {#api-summary-2}

| Danh mục | Chữ ký | Ghi chú |
|---|---|---|
| Hàm tạo | `Rational.zero()`, `Rational.one()`, `Rational.from_int(n)`, `Rational.from_bigint(b: &BigInt)`, `Rational.from_decimal(d: &Decimal)`, `Rational.from_bigdecimal(bd: &BigDecimal)`, `Rational.from_parts(num: BigInt, den: BigInt) -> Result<Rational, RationalError>`, `parse_rational(text: &Text) -> Result<Rational, RationalError>` | `parse_rational` chấp nhận dạng gạch chéo (`"3/4"`, `"-22/7"`), dạng số nguyên (`"-7"`) hoặc dạng thập phân (`"-12.340"` → `-617/50`); từ chối `"x/0"` với `DenominatorIsZero` |
| Vị từ & một ngôi | `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, `reciprocal() -> Result<Rational, RationalError>` | `reciprocal()` báo lỗi `DenominatorIsZero` trên `0` |
| Số học chính xác | `add(&other) -> Rational`, `sub(&other) -> Rational`, `mul(&other) -> Rational`, `div(&other) -> Result<Rational, RationalError>` | Cả bốn phép toán đều chính xác và tự động rút gọn qua GCD Euclid |
| So sánh, kết xuất & làm tròn | `compare(&other) -> Ordering`, `eq`, `lt`, `gt`, `le`, `ge`, `to_text() -> Text`, `to_bigdecimal(precision: Int, mode: RoundingMode) -> Result<BigDecimal, BigDecimalError>` | `to_text()` kết xuất `"num"` khi `denominator == 1`, ngược lại `"num/den"`; `to_bigdecimal` chốt về một thang hữu hạn tại ranh giới |

### Chuyển đổi chính xác giữa các kiểu {#exact-cross-type-conversions}

- `Decimal` → `BigDecimal`: `BigDecimal.from_decimal(&d)` bảo toàn chính xác hệ số và thang.
- `BigDecimal` → `Decimal`: `bd.try_to_decimal()` thành công khi và chỉ khi hệ số vừa trong `Int` và `scale` nằm trong `0..=18`.
- `Decimal` / `BigDecimal` → `Rational`: `Rational.from_decimal(&d)` và `Rational.from_bigdecimal(&bd)` khởi tạo phân số tối giản một cách chính xác (ví dụ: `-12.340` trở thành `-617/50`).
- `Rational` → `BigDecimal`: `r.to_bigdecimal(precision, mode)` làm tròn phân số chính xác sang thang thập phân được yêu cầu.

---

## Số học mô-đun và lý thuyết số (`core.text.numeric.modular`) {#modular-arithmetic-and-number-theory-core-text-numeric-modular}

`core.text.numeric.modular` cung cấp các thuật toán lý thuyết số trên `BigInt` sử dụng phép rút gọn Euclid toán học về `[0, m)` (các thặng dư không âm).

### Phân loại lỗi {#error-taxonomy}

```verum
public type ModularError is
    | ZeroModulus
    | NoInverse           { reason: Text }
    | NegativeExponent    { reason: Text }
    | LengthMismatch      { residues_len: Int, moduli_len: Int }
    | EmptyInput          { what: Text }
    | NotCoprime          { reason: Text }
    | NotQuadraticResidue { reason: Text }
    | NotPrime            { reason: Text };
```

`ModularError` triển khai `Clone`, `Display`, `Debug`, `PartialEq`, và `Eq`.

### Hàm {#functions}

| Hàm | Chữ ký | Ngữ nghĩa & điều kiện lỗi |
|---|---|---|
| `gcd` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Ước chung lớn nhất Euclid không âm; `gcd(0, b) == \|b\|`, `gcd(0, 0) == 0` |
| `lcm` | `fn(a: &BigInt, b: &BigInt) -> BigInt` | Bội chung nhỏ nhất không âm `\|a * b\| / gcd(a, b)`; trả về `0` nếu một trong hai toán hạng là `0` |
| `ext_gcd` | `fn(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)` | Thuật toán Euclid mở rộng lặp trả về `(g, s, t)` sao cho `a * s + b * t == g` |
| `mod_pow` | `fn(base: &BigInt, exp: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Bình phương và nhân $base^{exp} \bmod m$; `m == 1` cho `0`, `exp == 0` cho `1` (với `m > 1`); từ chối `m == 0` (`ZeroModulus`) và `exp < 0` (`NegativeExponent`) |
| `mod_inverse` | `fn(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>` | Giá trị duy nhất $x \in [0, m)$ với $a \cdot x \equiv 1 \pmod m$ qua `ext_gcd`; từ chối `m == 0` (`ZeroModulus`) hoặc $\gcd(a, m) \ne 1$ (`NoInverse`) |
| `mod_sqrt` | `fn(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>` | Căn bậc hai mô-đun Tonelli-Shanks ($x^2 \equiv a \pmod p$ với số nguyên tố lẻ `p`), với đường dẫn nhanh dạng đóng cho $p \equiv 3 \pmod 4$. Từ chối $p < 3$ hoặc `p` chẵn (`NotPrime`) và các bất thặng dư bậc hai qua tiêu chuẩn Euler (`NotQuadraticResidue`). Bên gọi phải đảm bảo `p` là số nguyên tố |
| `is_probable_prime` | `fn(n: &BigInt, witnesses: &List<BigInt>) -> Bool` | Kiểm tra tính nguyên tố Miller-Rabin tất định trên các nhân chứng do bên gọi cung cấp (các nhân chứng ngoài `[2, n - 2]` bị bỏ qua). Dùng `{2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37}` là tất định với mọi $n < 3{,}317{,}044{,}064{,}679{,}887{,}385{,}961{,}981$ |
| `crt` | `fn(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>` | Định lý Số dư Trung Hoa kiến thiết trả về $x \in [0, \prod m_i)$ duy nhất; từ chối lệch độ dài (`LengthMismatch`), danh sách rỗng (`EmptyInput`), mô-đun bằng 0 (`ZeroModulus`) hoặc các mô-đun không nguyên tố cùng nhau (`NotCoprime`) |
| `crt2` | `fn(a1: &BigInt, n1: &BigInt, a2: &BigInt, n2: &BigInt) -> Result<BigInt, ModularError>` | Lớp bọc tiện lợi cho hai mô-đun trên `crt` |

### Ví dụ: CRT, Tonelli-Shanks và Miller-Rabin {#example-crt-tonelli-shanks-and-miller-rabin}

```verum
mount core.text.numeric.bigint.BigInt;
mount core.text.numeric.modular.{
    ext_gcd, crt2, mod_sqrt, is_probable_prime,
};

fn modular_example() {
    // Đồng nhất thức Euclid mở rộng: 240*s + 46*t == gcd(240, 46) == 2
    let a = BigInt.from_int(240);
    let b = BigInt.from_int(46);
    let (g, s, t) = ext_gcd(&a, &b);
    assert_eq(g.to_text(), "2");
    assert(a.mul(&s).add(&b.mul(&t)).eq(&g));

    // Định lý Số dư Trung Hoa: x ≡ 2 (mod 3), x ≡ 3 (mod 5) => x = 8 (mod 15)
    let x = crt2(
        &BigInt.from_int(2), &BigInt.from_int(3),
        &BigInt.from_int(3), &BigInt.from_int(5),
    ).unwrap();
    assert_eq(x.to_text(), "8");

    // Căn bậc hai mô-đun: r^2 ≡ 10 (mod 13) => r = 6 hoặc 7
    let p = BigInt.from_int(13);
    let root = mod_sqrt(&BigInt.from_int(10), &p).unwrap();
    assert(root.mul(&root).rem(&p).unwrap().eq(&BigInt.from_int(10)));

    // Kiểm tra Miller-Rabin tất định
    let witnesses: List<BigInt> = [
        BigInt.from_int(2), BigInt.from_int(3),
        BigInt.from_int(5), BigInt.from_int(7),
    ];
    assert(is_probable_prime(&BigInt.from_int(1_000_000_007), &witnesses));
}
```

---

## Các bản triển khai giao thức chuẩn {#standard-protocol-implementations}

Mọi kiểu giá trị số và kiểu lỗi trong `core.text.numeric` đều triển khai các giao thức định dạng, nhân bản và so sánh bằng chuẩn (cùng `Ord` trên mọi giá trị số có thứ tự và `Copy` trên các kiểu cấp phát trên stack):

| Kiểu | Giao thức được triển khai | Ghi chú |
|---|---|---|
| `Decimal` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | `PartialEq`/`Eq`/`Ord` so sánh theo giá trị số xuyên suốt các thang qua `compare`; `Display` ghi ra `to_text()`, `Debug` ghi ra `Decimal(<value>)` |
| `RoundingMode` | `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` | `Display` và `Debug` ghi ra tên biến thể (`HalfEven`, `HalfUp`, `HalfDown`, `Truncate`) |
| `BigInt` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Được hậu thuẫn bởi `List<Int>` trên heap (không phải `Copy`); `Display` ghi ra `to_text()`, `Debug` ghi ra `BigInt(<value>)` |
| `BigDecimal` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Được hậu thuẫn bởi `BigInt` (không phải `Copy`); `PartialEq`/`Eq`/`Ord` so sánh theo giá trị số xuyên suốt các thang qua `compare` |
| `Rational` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, `Ord` | Được hậu thuẫn bởi `BigInt` (không phải `Copy`); `Display` ghi ra `to_text()`, `Debug` ghi ra `Rational(<value>)` |
| `DecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Bằng nhau theo cấu trúc qua các biến thể và trường |
| `BigIntError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Bằng nhau theo cấu trúc qua các biến thể và trường |
| `BigDecimalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Bằng nhau theo cấu trúc qua các biến thể và trường |
| `RationalError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Bằng nhau theo cấu trúc qua các biến thể và trường |
| `ModularError` | `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` | Bằng nhau theo cấu trúc qua các biến thể và trường |

---

## Tích hợp với `NUMERIC` của PostgreSQL {#integration-with-postgresql-numeric}

Bộ mã hóa/giải mã dây nhị phân PostgreSQL tại `core.database.postgres.wire.codec` bắc cầu cả `Decimal` lẫn `BigDecimal` độ chính xác tùy ý trực tiếp sang định dạng dây `NUMERIC` cơ số 10000 của PostgreSQL:

```verum
mount core.database.postgres.wire.codec.{
    encode_numeric_from_int,
    encode_numeric_from_decimal,
    encode_numeric_from_bigdecimal,
    encode_numeric_from_text,
    decode_numeric_to_bigdecimal,
};

// Đường dẫn nhanh số nguyên không cấp phát:
public fn encode_numeric_from_int(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: Int,
) -> Bool;

// Bộ mã hóa Decimal độ chính xác cố định (ủy quyền qua BigDecimal tới bộ mã hóa cơ số 10000 dùng chung):
public fn encode_numeric_from_decimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &Decimal,
) -> Bool;

// Bộ mã hóa BigDecimal độ chính xác tùy ý (đầy đủ dải NUMERIC của PostgreSQL):
public fn encode_numeric_from_bigdecimal(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    value: &BigDecimal,
) -> Bool;

// Bộ mã hóa văn bản tiện lợi (phân tích qua parse_bigdecimal, gỡ bỏ giới hạn 18 chữ số):
public fn encode_numeric_from_text(
    buf:   &mut ArenaWireBuf,
    arena: &mut SpindleArena,
    text:  &Text,
) -> Bool;

// Bộ giải mã dây nhị phân sang BigDecimal (từ chối NaN và ±Infinity của PostgreSQL):
public fn decode_numeric_to_bigdecimal(
    slice: &ArenaSlice,
    arena: &SpindleArena,
) -> Result<BigDecimal, DbError>;
```

## Các ranh giới hiện tại {#v0-boundaries-and-v1-follow-ups}

| Bề mặt | Hành vi hiện tại | Ghi chú |
|---|---|---|
| Độ chính xác & thang của `Decimal` | Hệ số `Int` 64-bit (~18 chữ số có nghĩa), thang `0..=18` | Dùng `BigDecimal` khi giá trị vượt quá dải 64-bit hoặc thang `18` |
| Độ chính xác & thang của `BigDecimal` | Hệ số `BigInt` không giới hạn, thang `0..=1024` (`MAX_SCALE_BIG`) | Giới hạn thang để ngăn tăng trưởng bộ nhớ mất kiểm soát trong các chuỗi phép nhân |
| Phép toán hỗn hợp `Decimal` / `BigDecimal` | Yêu cầu chuyển đổi tường minh | Chuyển đổi qua `BigDecimal.from_decimal(&d)` hoặc `bd.try_to_decimal()` |
| Phép chia & làm tròn | Được hỗ trợ qua `div(&other, precision, mode)`, `div_round` (`HalfEven`) và `div_trunc` | Khả dụng trên cả `Decimal` lẫn `BigDecimal`; `Rational.div` là chính xác tuyệt đối |
| Phân tích ký hiệu khoa học | Không được hỗ trợ trong `parse_decimal` / `parse_bigdecimal` | Cung cấp dạng thập phân chuẩn (ví dụ `"1500"` thay vì `"1.5e3"`) |
| Căn bậc hai & hàm siêu việt | Không được hỗ trợ trên `Decimal` / `BigDecimal` | Căn bậc hai mô-đun (`mod_sqrt`) được hỗ trợ trên `BigInt` qua các số nguyên tố lẻ |
| Phép nhân & giao tiếp byte của `BigInt` | Phép nhân sách giáo khoa `O(N·M)`; chuyển đổi `O(N^2)` giữa cơ số $10^9$ ↔ cơ số 256 | Dùng `core.math.big_uint.BigUint` cho các đoạn mật mã lớn không dấu cơ số $2^{32}$ |
| `mod_sqrt` & `is_probable_prime` | `mod_sqrt` giả định số nguyên tố lẻ `p` (chặn tìm kiếm bất thặng dư ở `10_000` và số vòng lặp ở `1_024`); `is_probable_prime` nhận danh sách nhân chứng tường minh | Hãy kiểm tra `p` bằng `is_probable_prime` khi tính nguyên tố chưa được đảm bảo trước |

## Trạng thái tuân thủ {#conformance-status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `core.text.numeric.decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) |
| `core.text.numeric.bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) |
| `core.text.numeric.bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) |
| `core.text.numeric.rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) |
| `core.text.numeric.modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) |

## Xem thêm {#see-also}

- **[Stdlib → money](/vi/docs/stdlib/money)** — `Money` nhận biết đơn vị tiền tệ được xây dựng trên `BigDecimal`.
- **[Stdlib → PostgreSQL](/vi/docs/stdlib/database-postgres)** — bộ mã hóa/giải mã dây `NUMERIC` nhị phân sử dụng `Decimal` và `BigDecimal`.
- **[Stdlib → text](/vi/docs/stdlib/text)** — `Text`, định dạng và các tiện ích phân tích cú pháp.
- **[Stdlib → math](/vi/docs/stdlib/math)** — toán học dấu phẩy động và `core.math.big_uint.BigUint`.
