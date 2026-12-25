---
sidebar_position: 18
title: "Money — giá trị tiền tệ nhận biết đơn vị tiền tệ"
description: "Kiểu Currency với đơn vị phụ ISO 4217, kiểu Money với phép toán đúng theo đơn vị tiền tệ, chia đều công bằng và lỗi tường minh khi đơn vị tiền tệ không tương thích."
status: regression-only
slug: "/vi/docs/stdlib/money"
locale: "vi"
canonicalId: "stdlib/money"
canonicalSha256: "e475893ef2a9ae7b"
---

# `core.money` {#core-money}

`Money` ghép một số tiền `BigDecimal` với một đơn vị tiền tệ. Mọi số tiền đều có thang thập phân (scale) bằng đơn vị nhỏ nhất của đơn vị tiền tệ tương ứng.

## Currency {#currency}

`Currency.code()` mượn mã đơn vị tiền tệ dưới dạng `&Text`. `Currency.minor_units()` trả về độ chính xác thập phân của nó dưới dạng `Int`. `Currency.eq(&other)` (và `==`) chỉ so sánh mã ISO. Hãy dùng các hàm tạo định sẵn bên dưới, hoặc gọi `Currency.new(code, minor_units)` cho bộ mô tả tùy chỉnh. `core.money` tái xuất `Currency`, toàn bộ 25 hàm tạo định sẵn, `Money`, và `MoneyError` tại gốc mô-đun.

### Các đơn vị tiền tệ định sẵn {#predefined-currencies}

| Nhóm | Hàm tạo | Số chữ số đơn vị phụ |
|---|---|---|
| Không chữ số thập phân | `jpy`, `krw`, `vnd`, `clp`, `isk` | 0 |
| Hai chữ số thập phân | `usd`, `eur`, `gbp`, `cad`, `aud`, `nzd`, `chf`, `cny`, `inr`, `brl`, `mxn`, `zar`, `sek`, `nok`, `dkk` | 2 |
| Ba chữ số thập phân | `bhd`, `kwd`, `omr`, `jod`, `tnd` | 3 |

## Khởi tạo giá trị tiền tệ {#constructing-money}

`Money.from_minor_units(units, currency)` nhận số lượng đơn vị phụ kiểu `BigInt` có dấu. `Money.zero(currency)` khởi tạo giá trị bằng không ở cùng thang thập phân. Cả hai đều trả về `Result<Money, MoneyError>`. Nếu một đơn vị tiền tệ tùy chỉnh yêu cầu thang thập phân nằm ngoài `0..=1024`, lỗi trả về là `MoneyError.Underlying` mang theo `BigDecimalError.ScaleOutOfRange` và thang thập phân đã yêu cầu.

`Money.from_amount(amount, currency)` nhận một `BigDecimal` có sẵn và kiểm tra xem thang thập phân của nó có khớp với `currency.minor_units()` hay không. Sự không khớp sẽ trả về `MoneyError.ScaleMismatch` kèm thang kỳ vọng và thang thực tế. `money.amount()` mượn số tiền chính xác để kiểm tra. `is_zero()`, `is_negative()`, `is_positive()`, `abs()`, `neg()`, và `to_text()` (định dạng `"<amount> <CODE>"`) hoạt động trên mọi giá trị `Money` mà không bao giờ thất bại.

## Phép toán số học và chia phần {#arithmetic-and-splitting}

`add`, `sub`, `compare`, cùng các hàm trợ giúp so sánh `eq`, `lt`, `gt`, `le`, và `ge` yêu cầu phải khớp cả mã đơn vị tiền tệ lẫn độ chính xác đơn vị phụ. Khác mã sẽ trả về `MoneyError.CurrencyMismatch`. Các bộ mô tả có cùng mã nhưng khác độ chính xác sẽ trả về `MoneyError.ScaleMismatch`. Đối với việc quy đổi tiền tệ, bên gọi phải tự cung cấp tỷ giá hối đoái.

`mul_scalar` và `div_scalar` nhận một `BigDecimal` và một `RoundingMode`. Chúng làm tròn kết quả về độ chính xác của đơn vị tiền tệ. Chia cho không trả về `MoneyError.DivByZero`.

`split(n)` chia một số tiền có dấu thành `n` phần. Mỗi phần trong các phần đầu tiên nhận thêm một đơn vị phụ về trị tuyệt đối cho đến khi hết phần dư. Điều này bảo toàn chính xác tổng số tiền cho cả giá trị dương và âm. Số lượng phần không dương sẽ trả về `MoneyError.InvalidSplit`.

```verum
mount core.money.currency.usd;
mount core.money.money.Money;
mount core.text.numeric.bigint.BigInt;

fn main() {
    let bill = Money.from_minor_units(BigInt.from_int(10000), usd()).unwrap();
    let thirds = bill.split(3).unwrap();
    assert_eq(thirds[0].to_text(), "33.34 USD");
    assert_eq(thirds[2].to_text(), "33.33 USD");
}
```

## Tham chiếu chéo {#cross-references}

- [Số học thập phân và chuyển đổi chính xác](./decimal.md)
