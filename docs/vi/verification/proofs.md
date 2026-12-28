---
sidebar_position: 5
title: "Chứng minh"
description: "Tài liệu Verum: Chứng minh."
locale: "vi"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/vi/docs/verification/proofs"
---

# Chứng minh {#proofs}

Khi SMT không thể giải quyết một nghĩa vụ chứng minh — vì lý thuyết
không quyết định được, cấu trúc lượng từ quá phức tạp, hoặc bất biến
đòi hỏi quy nạp — bạn sẽ viết một **hạng tử chứng minh** (proof term).

DSL chứng minh của Verum lấy cảm hứng từ các chiến thuật của Coq và
chứng minh dạng hạng tử của Lean, nhưng được tích hợp trực tiếp vào
ngôn ngữ.

## Bắt đầu nhanh {#quick-start}

Khai báo và giải trừ một `theorem` với `proof by auto` trong cùng tệp với
một hàm `fn main()` chạy được:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Định lý, bổ đề, tiên đề {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — một chứng minh có tên được dùng trong các bước kiểm chứng tiếp theo.
- **`lemma`** — một hàm trợ giúp cục bộ (tương tự `theorem`, nhưng phạm vi hiển thị hẹp hơn).
- **`axiom`** — một khẳng định không được kiểm tra. Chỉ sử dụng hạn chế.
- **`corollary`** — cú pháp rút gọn cho "suy ra từ X".

## Chọn chiến thuật {#choosing-a-tactic}

| Dạng mục tiêu | Chiến thuật khuyến nghị | Ví dụ sử dụng |
|---|---|---|
| Số học tuyến tính số nguyên / bất đẳng thức | `omega` | `a <= b => 2 * a <= 2 * b`, biên mảng |
| Đẳng thức vành / đa thức | `ring` | `a * (b + c) == a * b + a * c` |
| Rút gọn đại số & khai triển định nghĩa | `simp` / `unfold` | Mở rộng các hàm trợ giúp thuần túy |
| Quy nạp cấu trúc trên danh sách, cây, số tự nhiên | `induction x { ... }` | `reverse_reverse`, bảo toàn độ dài |
| Suy luận đẳng thức từng bước | `calc { a == { by ... } b }` | Các phép biến đổi đại số nhiều bước dễ đọc |
| Lý thuyết bậc nhất tổng quát / lý thuyết hỗn hợp | `auto` / `smt` | Kết hợp bất đẳng thức, mảng và bổ đề |
| Bác bỏ một nhánh bất khả thi | `contradiction` | Giải trừ các nhánh `match` không thể đi tới |

## Chiến thuật {#tactics}

Quy tắc `tactic_name` trong văn phạm liệt kê các tên sau:

### Thủ tục quyết định {#decision-procedures}

| Chiến thuật | Vai trò |
|--------|------|
| `auto`    | thử SMT + các thủ tục quyết định thông dụng |
| `smt`     | điều phối trực tiếp đến bộ định tuyến năng lực |
| `simp`    | viết lại rút gọn |
| `ring`    | viết lại theo tiên đề vành (cho số học) |
| `field`   | viết lại theo tiên đề trường |
| `omega`   | số học tuyến tính trên số nguyên / số hữu tỉ |
| `blast`   | đóng tương đẳng tích cực + viết lại |
| `trivial` | chứng minh bằng tính phản xạ / trực tiếp |

### Cấu trúc chứng minh {#proof-structure}

| Chiến thuật | Vai trò |
|--------|------|
| `assumption`    | đóng mục tiêu từ một giả thiết đang có trong phạm vi |
| `contradiction` | suy ra sai (false) từ tập giả thiết |
| `induction x`   | quy nạp cấu trúc trên `x` |
| `cases x`       | phân tích trường hợp trên `x` |
| `rewrite lemma` / `rewrite < lemma` | viết lại bằng một bổ đề (tùy chọn `<` đảo chiều; tùy chọn `at h` nhắm tới một giả thiết; `rw` là dạng viết tắt) |
| `unfold name`   | mở rộng một định nghĩa |
| `apply lemma`   | áp dụng một bổ đề có tên |
| `exact term`    | đóng mục tiêu bằng hạng tử đã cho |
| `intro` / `intros` | đưa vào các giả thiết |

### Đặc thù Cubical / HoTT {#cubical-hott-specific}

| Chiến thuật | Vai trò |
|--------|------|
| `cubical`         | định tuyến đến bộ chuẩn hóa cubical |
| `category_simp`   | viết lại theo lý thuyết phạm trù |
| `category_law`    | tự động áp dụng các định luật phạm trù trên mục tiêu (`category_law<C>()`, không có đối số tên định luật) |
| `descent_check`   | kiểm chứng một tính chất kiểu descent |

### Bộ kết hợp {#combinators}

```
try { T } [else { T' }]      // thử T, chuyển sang T' nếu thất bại
repeat { T }                 // áp dụng T cho đến điểm bất động (repeat(n) có giới hạn được dành riêng trong EBNF)
first { T1; T2; ... }        // thử lần lượt các phương án, dừng ở lần thành công đầu tiên
all_goals { T }              // áp dụng T cho mọi mục tiêu còn lại
focus { T }                  // áp dụng T cho mục tiêu đang tập trung (focus(n) được dành riêng trong EBNF)
```

### Từ khóa chứng minh có cấu trúc {#structured-proof-keywords}

```
have   h : T by ...          // đưa vào giả thiết cục bộ kèm chứng minh
show   goal                  // khẳng định điều đang chứng minh
suffices T by ...            // quy về việc chứng minh T
obtain (a, b) from ex        // phân rã một lượng từ tồn tại
qed                          // đóng mục tiêu hiện tại (kết thúc)
```

Người dùng có thể mở rộng tập này thông qua từ khóa khai báo `tactic`
(xem **Khả năng mở rộng chiến thuật** bên dưới).

## `calc` — suy luận đẳng thức {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Kiểm tra bằng máy {#machine-checking}

Mọi hạng tử chứng minh — dù được viết thủ công, được sinh bởi chiến thuật,
hay được tạo từ chứng chỉ SMT — đều đi tới **`verum_kernel`**,
bộ kiểm tra tin cậy kiểu LCF. Nhân kiểm tra (kernel) sẽ kiểm tra lại hạng tử
chứng minh đối chiếu với kiểu đã khai báo của nó bằng một quy tắc định kiểu
cho mỗi hàm tạo `CoreTerm` — Var / Universe / Pi / Lam / App / Sigma / Pair /
Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue /
Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim /
Axiom cùng các toán tử Diakrisis ε/α + modal + cohesive (∫ ⊣ ♭ ⊣ ♯).
Hệ thống phân loại quy tắc đầy đủ liệt kê 38 quy tắc nhân có tên
(`KernelRule` trong `proof_tree.rs::full_list()`); xem
[nhân tin cậy](/vi/docs/architecture/trusted-kernel) để biết danh sách đầy đủ
và ranh giới thực thi chính xác (hiện tại `HComp` và `Glue` có tên trả về
`UnsupportedCubical`, và `replay_smt_cert` xác thực phong bì chứng chỉ cùng
mã băm nghĩa vụ trước khi trả về `Err(KernelError.UnsupportedSmtCertificate)` — chứng chỉ SMT không được tin cậy
hay phát lại trong nhân). Cơ chế
phát lại chứng minh đóng khả chuyển (`verum-native/1` và tùy chọn
`verum-native-funext/1`) chạy qua bộ kiểm tra kép phép thế + NbE của
`verum_proof`, còn các định lý cấp cao nhất chính xác (bao gồm giả thiết
định luật phụ thuộc bậc 2 chỉ ở pha meta `fn<i: meta X>() -> E(...)` được
khởi tạo qua `law(j)`) được chi tiết hóa qua `verum_source_proof`.

Đây là lý do các chiến thuật nằm *bên ngoài* cơ sở tính toán tin cậy (TCB)
của Verum — một chiến thuật lỗi hoặc sẽ không tạo được hạng tử chứng minh,
hoặc tạo ra một hạng tử sai kiểu và bị nhân chứng minh từ chối; nó không thể
đưa lọt một định lý sai qua cổng kiểm tra.

`@verify(certified)` còn chạy thêm bước kiểm chứng chéo thông qua một
kỹ thuật kiểm chứng trực giao (qua `solve_cross_validate` trong
`verum_smt::portfolio_executor`) và các kiểm tra hình thành nhân. Chứng chỉ
chứng minh gốc đóng sử dụng định dạng `.vproof` / `verum-native/1` được
kiểm tra lại qua `verum check-proof`. Lưu ý rằng `verum export` hỗ trợ
`typed-ir` và `owl2-fs` và từ chối các định dạng trợ lý chứng minh bên ngoài
(Lean, Coq, Agda, Dedukti, Metamath) với mã thoát `106` trước khi ghi bất kỳ
tệp nào — xem [Xuất chứng minh](./proof-export.md). Xem
**[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
để biết bộ quy tắc đầy đủ và
**[Tiên đề khung](/vi/docs/verification/framework-axioms)** để biết cách các
kết quả được tiên đề hóa được kiểm toán xuyên suốt một kho ngữ liệu.

## Mã byte mang theo chứng minh {#proof-carrying-bytecode}

Định dạng VBC (mã byte Verum) của Verum tùy chọn nhúng chứng chỉ chứng minh
song song với mã byte (qua `verum_smt::proof_carrying_code`). Bên sử dụng
mô-đun có thể:

- tự kiểm chứng lại các chứng minh một cách độc lập (không cần chạy lại trình biên dịch);
- tin tưởng chứng chỉ và bỏ qua bước kiểm chứng;
- từ chối mô-đun nếu chứng chỉ không hợp lệ.

Điều này cho phép phân phối các thư viện đã kiểm chứng để người dùng
có thể kiểm toán chứng minh ngoại tuyến.

## Xây dựng chứng minh từ dưới lên {#building-a-proof-bottom-up}

1. Bắt đầu với `by auto` và xem SMT giải được đến đâu.
2. Nếu thất bại, hãy kiểm tra phản ví dụ.
3. Đưa vào các bổ đề (`have h: T by ...`) để phân rã bài toán.
4. Thực hiện quy nạp ở nơi cần thiết.
5. Đạt tới `qed`.

Quy trình điển hình của người dùng có kinh nghiệm: 60% nghĩa vụ xong với
`by auto`, 30% với `by induction X; auto`, và 10% cần xử lý chuyên sâu.

## Các mẫu phổ biến {#common-patterns}

### Quy nạp cấu trúc trên danh sách {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Phân tích trường hợp trên kiểu tổng {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Phản chứng {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... suy ra điều vô lý từ cách định nghĩa len()
        qed
    }
}
```

## Khả năng mở rộng chiến thuật {#tactic-extensibility}

Người dùng có thể định nghĩa các chiến thuật tùy chỉnh có thể tái sử dụng bằng từ khóa
khai báo `tactic` (`grammar/verum.ebnf` `tactic_decl`). Lưu ý rằng việc điều phối
tìm kiếm chứng minh trực tiếp cho các chiến thuật có tên tùy chỉnh từ `proof by custom_tactic()`
hiện chưa được nối vào `verum verify` (xem
[DSL chiến thuật](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Xem **[DSL chiến thuật](./tactic-dsl.md)** để biết chiến thuật có tham số hóa,
đại số bộ tổ hợp, các phần tử nguyên thủy siêu lập trình và thư viện chiến thuật
chuẩn (`core.proof.tactics`).

## Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**
  — khi nào nên dùng chứng minh; cơ chế điều phối chiến lược hai lớp.
- **[Cubical & HoTT](/vi/docs/verification/cubical-hott)** — các kỹ thuật
  chứng minh cho kiểu đường đi (path types).
- **[Tiên đề khung](/vi/docs/verification/framework-axioms)** —
  tiên đề hóa các kết quả bên ngoài (Lurie HTT, Connes, Petz, …) kèm
  trích dẫn tường minh, được dùng bởi `apply` bên trong thân chứng minh.
- **[Kiến trúc → Tích hợp SMT](/vi/docs/architecture/smt-integration)**
  — cách các chiến thuật gọi bộ giải.
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel)**
  — vòng lặp kiểm tra LCF dùng để kiểm chứng lại mọi hạng tử chứng minh
  mà chiến thuật phát ra; tất cả 22 chiến thuật trong văn phạm đều nằm ngoài
  TCB vì bước kiểm tra của nhân tin cậy là cổng kiểm soát duy nhất.
