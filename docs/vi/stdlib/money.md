---
sidebar_position: 18
title: "Money — giá trị tiền tệ nhận biết đơn vị tiền tệ"
description: "Bộ mô tả Currency chuẩn ISO 4217 và giá trị Money được hậu thuẫn bởi BigDecimal với số học kiểm tra đơn vị tiền tệ, làm tròn tường minh và chia phần bảo toàn số dư."
status: partial
status_detail: "core-tests/money/currency và core-tests/money/money có độ bao phủ trình thông dịch trên các bộ mô tả Currency chuẩn ISO 4217, kiểu dữ liệu đại số MoneyError, cùng các hàm tạo Money hậu thuẫn bởi BigDecimal, số học kiểm tra đơn vị tiền tệ, làm tròn tường minh, chia phần bảo toàn số dư, phép so sánh và định dạng ISO; tính tương đương AOT gốc cần xác thực riêng biệt."
slug: "/vi/docs/stdlib/money"
locale: "vi"
canonicalId: "stdlib/money"
canonicalSha256: "82579d831bc0e8bd"
---

# `core.money` — Giá trị tiền tệ nhận biết đơn vị tiền tệ {#core-money-currency-aware-monetary-values}

`core.money` cung cấp số học tài chính chính xác, gắn thẻ đơn vị tiền tệ ở **Vòng 5 (domain)**. Mỗi giá trị `Money` ghép cặp một số lượng `BigDecimal` độ chính xác tùy ý với một bộ mô tả `Currency` chuẩn ISO 4217, cưỡng chế rằng thang thập phân luôn bằng độ chính xác đơn vị phụ của đơn vị tiền tệ (ví dụ: `2` chữ số thập phân cho `USD`, `0` cho `JPY` và `3` cho `BHD`).

Gắn kết trực tiếp các kiểu và hàm tạo tiền tệ định sẵn từ gốc mô-đun (`mount core.money.{Money, MoneyError, Currency, usd, eur};`) hoặc từ các mô-đun con định nghĩa `core.money.currency` và `core.money.money`.

## Chọn API tiền tệ hoặc số học {#choosing-a-monetary-or-numeric-api}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Số tiền sổ cái, giá cả, hóa đơn và số dư chính xác với cưỡng chế đơn vị tiền tệ và thang đơn vị phụ | `Money` (`from_minor_units`, `from_amount`, `add`, `sub`) | `core.money.money` (tái xuất tại `core.money`) |
| Siêu dữ liệu tiền tệ ISO 4217 và 25 hàm tạo định sẵn có 0/2/3 chữ số thập phân | `Currency`, `usd()`, `eur()`, `jpy()`, `bhd()`, v.v. | `core.money.currency` (tái xuất tại `core.money`) |
| Nhân/chia theo thuế/tỉ lệ có làm tròn tường minh và chia hóa đơn bảo toàn số dư | `mul_scalar`, `div_scalar`, `split`, `RoundingMode` | `core.money` + `core.text.numeric` |
| Tỉ lệ không thứ nguyên, phần trăm, điểm cơ sở (basis points) và công thức trung gian độ chính xác tùy ý | `Decimal`, `BigDecimal`, `Rational` ([`core.text`](./text)) | `core.text.numeric` |
| Toán học dấu phẩy động khoa học hoặc hình học phi tài chính | `Float` / `Float32` | `core.base` / `core.math` |

## Bắt đầu nhanh {#quick-start}

Ví dụ này tính tổng phụ hóa đơn, áp dụng thuế bán hàng 8,25% với phép làm tròn ngân hàng (`RoundingMode.HalfEven`), và chia tổng cuối cùng cho ba người trả tiền mà không làm mất hay tự sinh thêm một xu nào:

```verum
mount core.money.{Money, MoneyError, usd};
mount core.text.numeric.{BigInt, RoundingMode, parse_bigdecimal};

fn invoice_per_person() -> Result<List<Money>, MoneyError> {
    let subtotal = Money.from_minor_units(BigInt.from_int(10000), usd())?;
    let tax_rate = parse_bigdecimal(&"0.0825").unwrap();

    let tax = subtotal.mul_scalar(&tax_rate, RoundingMode.HalfEven)?;
    let total = subtotal.add(&tax)?;
    assert_eq(total.currency().code(), &"USD");
    assert_eq(total.to_text(), "108.25 USD");

    // 108.25 USD = 10825 xu = 3 * 3608 + 1 xu dư
    let shares = total.split(3)?;
    assert_eq(shares[0].to_text(), "36.09 USD");
    assert_eq(shares[1].to_text(), "36.08 USD");
    assert_eq(shares[2].to_text(), "36.08 USD");
    Result.Ok(shares)
}

fn main() {
    let shares = invoice_per_person().unwrap();
    print(f"shares: {shares[0].to_text()}, {shares[1].to_text()}, {shares[2].to_text()}\n");
}
```

## Bố cục mô-đun {#module-layout}

| Mô-đun | Các mục xuất |
| --- | --- |
| `core.money` | Tái xuất ở gốc gồm `Currency`, toàn bộ 25 hàm tạo tiền tệ ISO 4217 định sẵn, `Money` và `MoneyError`. |
| `core.money.currency` | Kiểu mô tả `Currency`, các phương thức nội tại, triển khai giao thức và 25 hàm tạo tiền tệ định sẵn. |
| `core.money.money` | Kiểu giá trị `Money`, hàm tạo, vị từ, số học, chia đều công bằng, so sánh, kết xuất và `MoneyError`. |

## `Currency` {#currency}

`Currency` lưu trữ mã tiền tệ và độ chính xác thập phân đơn vị phụ của nó trong các trường riêng tư. Việc sao chép rất nhẹ vì `Text` được đếm tham chiếu. `Currency` triển khai `Clone`, `Display` (chỉ kết xuất mã ISO như `"USD"`), `Debug`, `PartialEq` và `Eq`.

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `Currency.new` | `fn new(code: Text, minor_units: Int) -> Currency` | Khởi tạo một bộ mô tả tiền tệ tùy chỉnh. Bên gọi chịu trách nhiệm về tính hợp lệ của mã ISO và độ chính xác đơn vị phụ. |
| `code` | `fn code(&self) -> &Text` | Mượn mã tiền tệ ISO 4217. |
| `minor_units` | `fn minor_units(&self) -> Int` | Trả về độ chính xác thập phân (số chữ số phần thập phân trong một đơn vị chính). |
| `eq` | `fn eq(&self, other: &Currency) -> Bool` | Chỉ so sánh hai đơn vị tiền tệ theo mã ISO (khớp với `PartialEq` / `==`). |

### Các hàm tạo ISO 4217 định sẵn {#predefined-iso-4217-factories}

Toàn bộ 25 hàm tạo không tham số đều trả về một giá trị `Currency` và được tái xuất tại `core.money`:

| Đơn vị phụ | Hàm tạo |
| --- | --- |
| `0` (không có phần thập phân) | `jpy` (JPY), `krw` (KRW), `vnd` (VND), `clp` (CLP), `isk` (ISK) |
| `2` (xu / tiêu chuẩn) | `usd` (USD), `eur` (EUR), `gbp` (GBP), `cad` (CAD), `aud` (AUD), `nzd` (NZD), `chf` (CHF), `cny` (CNY), `inr` (INR), `brl` (BRL), `mxn` (MXN), `zar` (ZAR), `sek` (SEK), `nok` (NOK), `dkk` (DKK) |
| `3` (fils / millimes) | `bhd` (BHD), `kwd` (KWD), `omr` (OMR), `jod` (JOD), `tnd` (TND) |

## `Money` {#money}

`Money` lưu trữ riêng tư số tiền `BigDecimal` và `Currency`, đồng thời bảo toàn bất biến `money.amount().scale() == money.currency().minor_units()` xuyên suốt mọi hàm tạo và phép toán. Việc sử dụng `BigDecimal` thay cho `Decimal` 64-bit độ rộng cố định giúp tránh tràn số âm thầm trên các sổ cái lớn hoặc các tích trung gian độ chính xác cao.

### Hàm tạo và bộ truy cập {#constructors-and-accessors}

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `Money.from_amount` | `fn from_amount(amount: BigDecimal, currency: Currency) -> Result<Money, MoneyError>` | Bọc một `BigDecimal` hiện có. Từ chối mọi sai khác thang thập phân bằng `MoneyError.ScaleMismatch { expected, actual }`. |
| `Money.from_minor_units` | `fn from_minor_units(units: BigInt, currency: Currency) -> Result<Money, MoneyError>` | Khởi tạo số tiền chính xác từ số lượng đơn vị phụ kiểu số nguyên có dấu. Từ chối các thang nằm ngoài dải `0..=1024` của `BigDecimal` qua `MoneyError.Underlying`. |
| `Money.zero` | `fn zero(currency: Currency) -> Result<Money, MoneyError>` | Khởi tạo giá trị 0 ở thang `currency.minor_units()`. |
| `amount` | `fn amount(&self) -> &BigDecimal` | Mượn giá trị `BigDecimal` chính xác bên dưới. |
| `currency` | `fn currency(&self) -> &Currency` | Mượn bộ mô tả `Currency` đi kèm. |

### Vị từ, phép toán dấu và kết xuất {#predicates-sign-operations-and-rendering}

Các phép toán này không bao giờ thất bại và luôn bảo toàn đơn vị tiền tệ cùng thang thập phân:

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `is_zero` | `fn is_zero(&self) -> Bool` | `true` khi và chỉ khi số tiền bằng 0. |
| `is_negative` | `fn is_negative(&self) -> Bool` | `true` khi và chỉ khi số tiền nhỏ hơn hẳn 0. |
| `is_positive` | `fn is_positive(&self) -> Bool` | `true` khi và chỉ khi số tiền lớn hơn hẳn 0. |
| `abs` | `fn abs(&self) -> Money` | Trả về độ lớn không âm trong cùng đơn vị tiền tệ. |
| `neg` | `fn neg(&self) -> Money` | Trả về số tiền đảo dấu trong cùng đơn vị tiền tệ. |
| `to_text` | `fn to_text(&self) -> Text` | Định dạng thành `"<amount> <ISO_CODE>"` (ví dụ: `"12.34 USD"`, `"100 JPY"`, `"1.235 BHD"`, `"-0.50 EUR"`), giữ lại các chữ số 0 ở đuôi phần thập phân. |

### Số học và chia đều công bằng {#arithmetic-and-fair-splitting}

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `add` | `fn add(&self, other: &Money) -> Result<Money, MoneyError>` | Tổng chính xác `self + other`. Thất bại với `CurrencyMismatch` hoặc `ScaleMismatch` nếu đơn vị tiền tệ không khớp. |
| `sub` | `fn sub(&self, other: &Money) -> Result<Money, MoneyError>` | Hiệu chính xác `self - other`. Cùng hợp đồng khớp tiền tệ như `add`. |
| `mul_scalar` | `fn mul_scalar(&self, factor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Nhân với một đại lượng vô hướng `BigDecimal` không thứ nguyên và làm tròn về `currency.minor_units()` bằng `mode`. |
| `div_scalar` | `fn div_scalar(&self, divisor: &BigDecimal, mode: RoundingMode) -> Result<Money, MoneyError>` | Chia cho một đại lượng vô hướng `BigDecimal` không thứ nguyên, làm tròn về `currency.minor_units()`. Số chia bằng 0 trả về `MoneyError.DivByZero`. |
| `split` | `fn split(&self, n: Int) -> Result<List<Money>, MoneyError>` | Chia thành `n` phần có tổng chính xác bằng `self`. Giá trị `n` không dương trả về `MoneyError.InvalidSplit`. |

### Phép so sánh {#comparisons}

Mọi phép so sánh đều kiểm tra sự đồng nhất tiền tệ và trả về `Result` để các phép so sánh chéo tiền tệ không bao giờ được sắp thứ tự một cách âm thầm:

| Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `compare` | `fn compare(&self, other: &Money) -> Result<Ordering, MoneyError>` | So sánh ba chiều (`Less`, `Equal`, `Greater`) trong cùng một đơn vị tiền tệ. |
| `eq` | `fn eq(&self, other: &Money) -> Result<Bool, MoneyError>` | Kiểm tra bằng nhau (`compare(other)? is Equal`). |
| `lt` | `fn lt(&self, other: &Money) -> Result<Bool, MoneyError>` | Nhỏ hơn hẳn. |
| `gt` | `fn gt(&self, other: &Money) -> Result<Bool, MoneyError>` | Lớn hơn hẳn. |
| `le` | `fn le(&self, other: &Money) -> Result<Bool, MoneyError>` | Nhỏ hơn hoặc bằng. |
| `ge` | `fn ge(&self, other: &Money) -> Result<Bool, MoneyError>` | Lớn hơn hoặc bằng. |

## Chia phần dư công bằng {#fair-remainder-splitting}

`split(n)` chuyển đổi số tiền thành số đếm đơn vị phụ kiểu số nguyên có dấu $M$, tính thương $q = M / n$ và số dư $r = M \bmod n$ qua phép chia cắt cụt, rồi phân phối $|r|$ đơn vị phụ còn dư — mỗi phần một đơn vị — cho $|r|$ phần tử đầu tiên:

- Đối với số tiền dương, $r$ phần đầu tiên nhận $q + 1$ đơn vị phụ và $n - r$ phần còn lại nhận $q$.
- Đối với số tiền âm, $|r|$ phần đầu tiên nhận $q - 1$ đơn vị phụ (xa 0 hơn một đơn vị) và $n - |r|$ phần còn lại nhận $q$.

Tổng của các phần trả về luôn bằng đúng giá trị `Money` ban đầu, không có sai số làm tròn.

## Phân loại lỗi {#error-taxonomy}

`MoneyError` triển khai `Display`, `Debug`, `PartialEq` và `Eq`:

| Biến thể | Trường công khai | Khi nào được trả về |
| --- | --- | --- |
| `CurrencyMismatch` | `left: Text`, `right: Text` | `add`, `sub` hoặc bất kỳ phép so sánh nào nhận các toán hạng có mã tiền tệ ISO khác nhau. |
| `ScaleMismatch` | `expected: Int`, `actual: Int` | `from_amount` nhận một `BigDecimal` có thang khác `currency.minor_units()`, hoặc hai toán hạng dùng chung mã ISO nhưng mang `minor_units` tùy chỉnh khác nhau. |
| `DivByZero` | *(không có)* | `div_scalar` nhận `divisor` bằng 0. |
| `InvalidSplit` | `reason: Text` | `split(n)` nhận `n <= 0`. |
| `Underlying` | `source: BigDecimalError` | Một phép toán `BigDecimal` bên dưới thất bại (chẳng hạn `BigDecimalError.ScaleOutOfRange` cho tiền tệ tùy chỉnh ngoài `0..=1024`). |

:::note{title="Phép bằng nhau trên MoneyError.Underlying"}
Mặc dù `BigDecimalError` triển khai `PartialEq` và `Eq`, bản triển khai `PartialEq` của `MoneyError` hiện so sánh bất kỳ hai biến thể `MoneyError.Underlying` nào là bằng nhau mà không kiểm tra payload `source` được bọc bên trong. Hãy khớp mẫu trực tiếp trên `MoneyError.Underlying { source }` (và so sánh các giá trị `source` bằng `==`) khi bạn cần phân biệt các nguyên nhân `BigDecimalError`.
:::

## Ngữ nghĩa an toàn, độ chính xác và bộ nhớ {#safety-precision-and-memory-semantics}

- **Độ chính xác không giới hạn:** `Money` lưu trữ một `BigDecimal` hậu thuẫn bởi `BigInt` thay vì số nguyên 64-bit độ rộng cố định. Các tổng ngân quỹ lớn và phép nhân vô hướng độ chính xác cao không bao giờ tràn vòng âm thầm hay mất chữ số có nghĩa. Khi đưa các khoản tiền nhỏ vào số học độ rộng cố định trên đường dẫn nóng, hãy kiểm tra `money.amount().try_to_decimal()`.
- **Bất biến thang thập phân:** Mọi hàm tạo và phép toán của `Money` đều đảm bảo `money.amount().scale() == money.currency().minor_units()`. Cả `mul_scalar` lẫn `div_scalar` đều đòi hỏi một `RoundingMode` tường minh (`HalfEven`, `HalfUp`, `HalfDown` hoặc `Truncate`) để chính sách làm tròn luôn hiển hiện tại vị trí gọi.
- **Kiểm tra không sao chép:** `amount()`, `currency()` và `Currency.code()` trả về các tham chiếu mượn có kiểm tra CBGR (`&BigDecimal`, `&Currency`, `&Text`) mà không sao chép bộ đệm nền. Sao chép một `Currency` chỉ tăng bộ đếm tham chiếu trên mã `Text` của nó.

### Quy đổi tiền tệ tường minh và xử lý lỗi {#explicit-currency-conversion-and-error-handling}

Vì `add`, `sub` và các phép so sánh từ chối đơn vị tiền tệ không khớp, việc quy đổi chéo tiền tệ được thực hiện tường minh bằng một tỉ giá do bên gọi cung cấp:

```verum
mount core.money.{Currency, Money, MoneyError, eur, usd};
mount core.text.numeric.{BigDecimal, BigInt, RoundingMode, parse_bigdecimal};

fn convert_currency(
    source: &Money,
    fx_rate: &BigDecimal,
    target: Currency,
    mode: RoundingMode,
) -> Result<Money, MoneyError> {
    let raw = match source.amount().mul(fx_rate) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    let one = BigDecimal.one();
    let rounded = match raw.div(&one, target.minor_units(), mode) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(MoneyError.Underlying { source: e }),
    };
    Money.from_amount(rounded, target)
}

fn reject_mixed_currencies() {
    let a = Money.from_minor_units(BigInt.from_int(500), usd()).unwrap();
    let b = Money.from_minor_units(BigInt.from_int(500), eur()).unwrap();
    assert(a.add(&b) is Result.Err(MoneyError.CurrencyMismatch { left: _, right: _ }));

    let rate = parse_bigdecimal(&"0.92").unwrap();
    let converted = convert_currency(&a, &rate, eur(), RoundingMode.HalfEven).unwrap();
    assert_eq(converted.to_text(), "4.60 EUR");
}
```

## Cạm bẫy và giới hạn hiện tại {#pitfalls-and-current-limitations}

:::warning{title="Kiểm tra chéo tiền tệ và thang tùy chỉnh"}
`Currency.eq` (và `==`) chỉ so sánh mã ISO, trong khi các phép toán `Money` kiểm tra **cả** mã ISO lẫn `minor_units()`. Hai bộ mô tả tùy chỉnh như `Currency.new("USD", 2)` và `Currency.new("USD", 4)` so sánh bằng nhau dưới dạng giá trị `Currency`, nhưng cộng các giá trị `Money` tạo từ chúng sẽ trả về `MoneyError.ScaleMismatch { expected: 2, actual: 4 }`.
:::

- **Triển khai giao thức trên `Money`:** `Money` hiện chưa triển khai `Clone`, `PartialEq`, `Eq`, `Ord`, `Display` hay `Debug`. Hãy dùng `a.eq(&b)?`, `a.compare(&b)?` và `a.to_text()` thay cho `==`, `<` hoặc nội suy định dạng trực tiếp.
- **Không có quy đổi ngoại hối dựng sẵn:** Số học chéo tiền tệ luôn bị từ chối. Để quy đổi tiền tệ, hãy nhân với một tỉ giá `BigDecimal` tường minh và khởi tạo một giá trị `Money` mới trong đơn vị tiền tệ đích ở thang đơn vị phụ của nó.
- **Không có tra cứu ISO 4217 hay định dạng theo vùng lúc chạy:** Chỉ có 25 hàm tạo định sẵn và `Currency.new`; `to_text()` luôn xuất ra `"<amount> <ISO_CODE>"` không kèm ký hiệu tiền tệ hay dấu phân cách nhóm theo vùng.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Chỉ tái xuất ở gốc mô-đun. |
| `currency.vr` | **partial** | [core-tests/money/currency](https://github.com/verum-lang/verum/tree/main/core-tests/money/currency) — các hàm tạo định sẵn chuẩn ISO 4217, `Currency.new`, `Currency.eq` và các định luật thuộc tính đều vượt qua dưới trình thông dịch. |
| `money.vr` | **partial** | [core-tests/money/money](https://github.com/verum-lang/verum/tree/main/core-tests/money/money) — bao phủ kiểu dữ liệu đại số `MoneyError`; độ bao phủ số học `Money` phụ thuộc vào việc ổn định `BigDecimal`. |

## Xem thêm {#see-also}

- [Số học thập phân và chuyển đổi chính xác](/vi/docs/stdlib/decimal) — `Decimal`, `BigInt`, `BigDecimal`, `Rational` và `RoundingMode`.
- [Xử lý văn bản](/vi/docs/stdlib/text) — các phần tử gốc định dạng và phân tích cú pháp `Text`.
