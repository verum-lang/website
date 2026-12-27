---
title: "Viết chứng minh ngắn với calc"
description: "Chứng minh đẳng thức dễ đọc như đại số — từng bước một."
locale: "vi"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/vi/docs/cookbook/calc-proofs"
---

# Chứng minh bằng `calc` {#calc-proofs}

Một khối `calc` chứng minh một đẳng thức hoặc quan hệ thứ tự bằng cách trình bày một chuỗi
các bước, mỗi bước được chứng giải bởi một chiến thuật (tactic) hoặc bổ đề (lemma). Cách viết
đọc tự nhiên như bài tập đại số.

## Bắt đầu nhanh {#quick-start}

Chứng minh hằng đẳng thức khai triển nhị thức từng bước trong một khối định lý `calc` và kiểm tra
đẳng thức đó trên các số nguyên cụ thể trong `fn main()`:

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

### Chuỗi đơn giản nhất {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

Mỗi `==` là một bước. Khối `{ by ... }` chứng giải cho phép biến đổi (bạn cũng có thể
viết ở dạng hậu tố `== target by justification`).

### Quan hệ hỗn hợp {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Một chuỗi có thể kết hợp `==`, `<=`, `<`, `>=`, `>` (đơn điệu theo một chiều). Quan hệ
cuối cùng mà chuỗi thiết lập được là quan hệ **lỏng nhất** đã dùng.

### Với một bổ đề có tên {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH` (hoặc `by induction_hypothesis`) tham chiếu đến giả thiết quy nạp
bên trong một chứng minh `induction`.

### Chứng minh tổng n số đầu tiên {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### Các chiến thuật có tên {#named-tactics}

Những chứng giải `by` phổ biến trong các bước `calc`:

| Chiến thuật | Công dụng |
|---|---|
| `by auto` | chạy toàn bộ thang kiểm chứng tự động (xử lý tầm thường, cấu trúc và hình thức) |
| `by omega` | số học số nguyên tuyến tính |
| `by ring` | viết lại theo tiên đề vành (ring-axiom) |
| `by field` | viết lại theo tiên đề trường (field-axiom) |
| `by simp [rules]` | viết lại rút gọn với danh sách bổ đề tùy chọn |
| `by arithmetic` | chứng minh số học số nguyên qua bộ chứng minh tự động |
| `by unfold NAME` | mở rộng định nghĩa của `NAME` (hoặc dùng `by definition` / `by def` không tham số) |
| `by distributivity`, `by commutativity`, `by associativity` | các quy luật đại số |
| `by precondition`, `by assumption` | khép lại một bước từ các tiền điều kiện hoặc giả thiết trong phạm vi |
| `by IH` | giả thiết quy nạp (trong `induction`; tên khác: `by induction_hypothesis`) |
| `by <lemma_name>` | tham chiếu một bổ đề đã được chứng minh trước đó (viết tắt cho `by apply <lemma_name>`) |

### Tại sao lại dùng `calc`? {#why-calc}

So với một lệnh `by auto` duy nhất:

- **Dễ đọc**: mỗi bước ghi lại *lý do* — hữu ích khi rà soát mã nguồn.
- **Bền vững**: nếu một bước thất bại, bạn biết chính xác bước nào bị lỗi.
- **Có tính tổ hợp**: các bổ đề có tên trở thành các khối xây dựng có thể tái sử dụng.
- **Nhanh**: bộ máy kiểm chứng hình thức giải quyết từng bước riêng rẽ;
  các bước cục bộ nhỏ được kiểm chứng nhanh hơn một mục tiêu nguyên khối.

### Khi `calc` không đủ {#when-calc-isn-t-enough}

- Chứng minh cần chia trường hợp → dùng `proof by cases x { case ... => ... }`.
- Cần quy nạp → bọc trong `proof by induction x { case ... => calc { ... } }`.
- Cần các mệnh đề trung gian → đưa chúng vào bằng `have h: P by ...;` trước
  khối `calc`.
- Cần đẳng thức đường đi (path equality) hoặc suy luận bậc cao → kết hợp `by cubical`,
  các bước chứng minh có cấu trúc, hoặc hạng tử chứng minh tường minh (`proof = ...`).

### Xem thêm {#see-also}

- **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)** — DSL chiến thuật
  đầy đủ.
- **[Hướng dẫn cấu trúc dữ liệu được kiểm chứng](/vi/docs/tutorials/verified-data-structure)**
  — bất biến vòng lặp và kiểm chứng hình thức trong thực tế.
