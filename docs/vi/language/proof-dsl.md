---
sidebar_position: 27
title: "DSL chứng minh"
description: "Định lý, bổ đề, chiến thuật và chứng minh tính toán trong Verum."
locale: "vi"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/vi/docs/language/proof-dsl"
---

# DSL chứng minh {#the-proof-dsl}

DSL chứng minh của Verum là bề mặt ở cấp độ ngôn ngữ cho kiểm chứng hình thức
vượt ra ngoài kiểu tinh chỉnh và các mệnh đề `ensures`. Nó cho phép bạn phát biểu và
chứng minh định lý trực tiếp trong mã nguồn, viết các chiến thuật tùy chỉnh và trích xuất
các chứng chỉ có thể kiểm tra bằng máy.

Trang này trình bày cú pháp và ngữ nghĩa của `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc`, và chứng minh có cấu trúc
(`have`/`show`). Để xem danh mục chiến thuật, hãy xem
**[reference/tactics](/vi/docs/reference/tactics)**. Để biết cách bộ máy
chọn backend, hãy xem
**[verification/smt-routing](/vi/docs/verification/smt-routing)**.

:::caution{title="Thân tactic được phân tích cú pháp nhưng không được kiểm tra"}

Quá trình phân giải tên và kiểm tra kiểu không đi vào thân của
`tactic`. Cùng hai dòng mã dưới đây bị từ chối bên trong `fn` nhưng lại được chấp nhận
bên trong `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // được chấp nhận, rc=0
    let best: Int = "not an int";                 // được chấp nhận, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Chỉ lỗi hư hại cú pháp mới bị bắt — bộ phân tích cú pháp có đi vào phần thân. Vì vậy, một
lần chạy `verum check` sạch sẽ trên tệp chứa chiến thuật không nói lên điều gì về
những gì thân chiến thuật tham chiếu tới hay liệu các kiểu của nó có khớp nhau không. Hãy xem
các thân chiến thuật trên trang này như minh họa về hình thức, và đừng kỳ vọng
sự trợ giúp của trình biên dịch khi tự viết chiến thuật.

:::

## Bắt đầu nhanh {#quick-start}

Phát biểu một `theorem` và một `lemma` được giải phóng tự động bằng `proof by auto`,
cùng với một `fn main()` có thể chạy được để kiểm tra các đồng nhất thức trên các số nguyên cụ thể:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Năm dạng khai báo {#five-declaration-forms}

### `theorem` — dạng chuẩn mực {#theorem-the-canonical-form}

Một định lý là một mệnh đề có tên kèm theo chứng minh.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- Danh sách tham số cung cấp các biến được lượng từ hóa phổ dụng.
- `requires` / `ensures` phát biểu các tiền điều kiện và hậu điều kiện.
- Nếu `: P` đứng sau một hoặc nhiều mệnh đề `ensures`, chứng minh phải thiết lập mọi hậu điều kiện và `P` dưới cùng các giả định đó.
- Thân `proof` là biểu thức chứng minh — một biểu thức chiến thuật, một biểu thức
  tường minh hoặc một khối có cấu trúc.

### `lemma` — các kết quả phụ trợ {#lemma-auxiliary-results}

Về mặt cú pháp giống hệt `theorem`; dành cho các hàm bổ trợ chỉ dùng
bên trong các chứng minh khác. Bổ đề tham gia vào quá trình tìm kiếm chiến thuật
(`auto`, `blast`, `smt`) khi tên của chúng nằm trong tầm vực.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — các giả định chưa được chứng minh {#axiom-unproven-assumptions}

Một `axiom` phát biểu một mệnh đề không kèm chứng minh. Trình biên dịch chấp nhận nó;
chiến lược kiểm chứng **certified** (có chứng nhận) từ chối kết thúc trên một chứng minh
có phụ thuộc bắc cầu vào các tiên đề (nhờ đó việc sử dụng tiên đề luôn hiển thị rõ và
được kiểm toán).

Thân của một tiên đề là mệnh đề được khẳng định của nó — được lượng từ hóa phổ dụng
trên các tham số. `ensures` là cách chuẩn mực để
viết nó:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Ngữ nghĩa:

| Các mệnh đề hiện diện           | Mệnh đề được khẳng định               |
|---------------------------------|---------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                         |
| `requires R` + `ensures E`      | `R → E`                               |
| `requires R₁, …, Rₖ` (cũ)       | `R₁ ∧ … ∧ Rₖ` (coi như ensures)       |
| Không có cả hai                 | `true`                                |

Hãy dùng tiết chế — mỗi tiên đề là một lỗ hổng trong mô hình tin cậy.

#### Tiên đề cấp giao thức {#protocol-level-axioms}

Tiên đề có thể nằm bên trong thân một giao thức. Chúng trở thành một phần trong
**lý thuyết** của giao thức đó — mọi khối `implement` cho giao thức đó
đều mang nghĩa vụ chứng minh cho từng tiên đề, áp đặt
cách hiểu theo lý thuyết mô hình đối với giao thức:

> Một khối `implement P for T` **là** một mô hình của lý thuyết `P` khi và chỉ khi
> mọi tiên đề của `P` đều đúng trên các phép toán cụ thể của `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Trong quá trình kiểm chứng, mọi khối `implement P for T` đều cụ thể hóa từng tiên đề của
`P` theo các phép toán cụ thể của `T` và kiểm tra chúng theo nguyên tắc đóng khi lỗi (fail-closed):

- Các mệnh đề `proof <name> by <tactic>;` tường minh bên trong khối `implement`
  phải khớp với một tiên đề đã khai báo của `P` (tên không xác định sẽ bị từ chối) và đóng
  mọi mục tiêu con mà không sử dụng `admit`/`sorry` bị cấm.
- Các tiên đề giao thức không có mệnh đề `proof` tường minh được giải quyết
  tự động bởi backend kiểm chứng (`auto`), bác bỏ các triển khai vi phạm quy luật
  bằng một phản ví dụ thay vì chấp nhận chúng một cách âm thầm.

### `corollary` — các hệ quả {#corollary-consequences}

Một hệ quả phát biểu một kết luận hệ quả dưới dạng mệnh đề hoặc hậu điều kiện tường minh.
Chứng minh của nó dùng cùng cơ chế kiểm tra như định lý hoặc bổ đề; bản thân tên gọi
không tự đưa thêm giả định hay phụ thuộc vào khai báo khác.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — các chiến lược chứng minh tùy chỉnh {#tactic-custom-proof-strategies}

Một chiến thuật do người dùng định nghĩa kết hợp các chiến thuật sẵn có thành chiến thuật mới:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Các chiến thuật có tên sau đó có thể xuất hiện ở các vị trí `by` tại bất kỳ đâu:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Các chiến thuật có tính **tổng quát**, **có kiểu**, và **có cấu trúc**. Một khai báo
chiến thuật duy nhất có thể:

- mở các biến kiểu — `tactic category_law<C>() { … }`,
  được gọi bằng `category_law<F.Source>()`;
- nhận các tham số có kiểu kèm giá trị mặc định — `oracle(goal: Prop, confidence: Float = 0.9)`;
- dùng `let`, `match`, `if`/`else`, và `fail` bên trong thân để
  kết hợp đơn tử (monadic) và tìm kiếm chứng minh theo mẫu.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle không phải là một siêu hàm đã đăng ký của trình biên dịch"}

Mọi `@name(...)` ở vị trí biểu thức đều được kiểm tra đối chiếu với nguồn thẩm quyền
duy nhất `verum_ast::meta_fn::REGISTRY` trước bước suy luận kiểu. Vì `@llm_oracle`
không phải là một siêu hàm đã đăng ký của trình biên dịch cũng không phải một khai báo
`meta` trong phạm vi, việc gọi nó trong mã được kiểm tra sẽ bị từ chối thẳng với

    error<E0410>: unknown meta-function `@llm_oracle`

thay vì được gán kiểu `Unit` hay hạ bậc xuống `nil` (các lời gọi tới một khai báo
`meta` cục bộ chưa được mở rộng cũng bị từ chối tương tự với `error<E0441>`).
Bên trong thân `tactic`, bước kiểm tra kiểu không đi vào phần thân (như đã lưu ý
ở trên), nên tại đó chỉ có cảnh báo `E0410` của bộ phân tích cú pháp được áp dụng.
Trong `core/math/tactics.vr`, `tactic oracle` mang `@verify(formal)` (không phải một
cổng tính năng `@cfg`) như một chiến thuật mẫu. Hãy đọc khối mã trên như
hình thức dự kiến của một chiến thuật oracle, chứ không phải mã có thể chạy được.
:::

Xem **[reference/tactics — Chiến thuật do người dùng định nghĩa](/vi/docs/reference/tactics#user-defined-tactics)**
để biết đầy đủ văn phạm, bảng loại tham số và tài liệu tham khảo về bộ kết hợp.

## Ba hình thức thân chứng minh {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

Dạng cô đọng. Biểu thức chiến thuật có thể là một chiến thuật đơn, một
chuỗi (`t1; t2`), hoặc bất kỳ bộ kết hợp nào.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Một phương pháp có cấu trúc `proof by induction`, `proof by cases` hoặc
`proof by contradiction` tự sở hữu các chứng minh nhánh của nó. Việc nối thêm
các chiến thuật khác sau một phương pháp như vậy bị từ chối: không chiến thuật theo sau nào được phép bị loại bỏ.
Hãy đặt bằng chứng nhánh vào bên trong phương pháp. Các chiến thuật triệt tiêu có tên nhưng không có
khối nhánh, chẳng hạn `induction path; exact(base)`, vẫn là các chuỗi chiến thuật thông thường;
mức độ hỗ trợ phụ thuộc vào backend chứng minh được chọn.

Cú pháp chứng minh được kiểm tra mà không làm rơi mất bằng chứng được cung cấp. Quy nạp mạnh và
quy nạp có cơ sở tốt giữ nguyên định danh phương pháp riêng biệt của chúng; quy nạp có cơ sở tốt
yêu cầu quan hệ `ordered_by` của nó. Backend chiến thuật cũ từ chối
cả hai phương pháp nếu không có bộ triệt tiêu được kiểm tra và bằng chứng tính có cơ sở tốt;
nó không tự thay thế bằng quy nạp thông thường. Tên phương pháp không xác định bị từ chối.
Các thân phương pháp hoặc biểu thức lồng nhau được dùng làm từng bước chứng minh có cấu trúc riêng lẻ,
các bổ trợ `using` và các khối cấu hình chiến thuật không được hỗ trợ cũng bị từ chối.
Hãy dùng các tham số định lý có kiểu thông thường cho giả thiết có tên và phát biểu tường minh
kết luận của hệ quả; `verum_fast_parser` từ chối các mệnh đề `given` và `from` cũ
(vốn chỉ còn tồn tại trong các quy tắc sinh cũ hơn của `grammar/verum.ebnf`)
và chấp nhận `proof by cases on <expr> { case ... }`.

Chú thích kiểu trên các ràng buộc `let` trong chứng minh có cấu trúc được giữ lại trong cây
cú pháp. Việc giữ lại này tách biệt với kiểm chứng: backend chiến thuật cũ
từ chối các định nghĩa cục bộ, trích xuất chứng nhân tồn tại và các phép toán ràng buộc mẫu
vì nó không kiểm tra tầm vực, kiểu và tính xác định của chúng.
Nó không được biến một giá trị tính toán thành một mệnh đề được giả định hoặc đưa vào một
phương trình về một tên tự do sẵn có.
[Các hồ sơ chứng minh mã nguồn](../tooling/proof-repl.md) đặc tả các dạng tạo ra
chứng chỉ được kiểm tra.

### `proof = term` {#proof-term}

Một biểu thức chứng minh — một biểu thức tường minh thuộc kiểu của mệnh đề. Được dùng
khi bạn đã có sẵn một chứng nhân kiến thiết.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Các biểu thức chứng minh tương tác trực tiếp với kiểu phụ thuộc — phần thân là một biểu thức
thông thường ở cấp độ kiểu.

### Chứng minh có cấu trúc — `proof { ... }` {#structured-proofs-proof}

Các chứng minh dễ đọc với con người, từng bước một và đặt tên cho các sự kiện trung gian.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` kiểm tra một mệnh đề trung gian trước khi thêm nó
  vào ngữ cảnh. Việc lược bỏ luận chứng không tự cấp thêm một giả thiết quy nạp.
- `show prop by ...` kiểm tra một mệnh đề đã phát biểu; chứng minh bao quanh cũng phải
  đóng kết luận của riêng nó.
- Một chiến thuật trần được kiểm tra dựa trên mục tiêu đang hoạt động thực tế. Thất bại là một lỗi,
  ngay cả khi một chiến thuật khác có thể chứng minh định lý đó.
- `obtain` được phân tích cú pháp, nhưng backend cũ từ chối nó vì việc đưa vào
  chứng nhân theo tầm vực chưa được kiểm tra.

### Độ phủ trường hợp và nghĩa vụ quy nạp {#case-coverage-and-induction-obligations}

Các nhánh có điều kiện bảo vệ trước tiên chứng minh rằng các điều kiện bảo vệ của chúng phủ hết ngữ cảnh gốc, sau đó
kiểm tra kết luận gốc dưới mỗi điều kiện bảo vệ. Các điều kiện bảo vệ theo mẫu và `where`
được hội lại với nhau. Các điều kiện bảo vệ chồng lấn được phép; thiếu độ phủ thì không.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Đối với backend chiến thuật cũ, phép quy nạp trên số nguyên sử dụng ba nghĩa vụ:
số không, một bước kế tiếp không âm và một bước tiền nhiệm không dương.
Đối với một định lý `H(n) → P(n)`, giả thiết bước là `H(n) → P(n)`;
tiền điều kiện được kiểm tra tại mục tiêu thực tế của bước. Điều này bao phủ
toàn bộ miền số nguyên toán học, bao gồm cả các giá trị âm. Nó không
thiết lập sự tương ứng với số học máy có độ rộng cố định.

Các nghĩa vụ quy nạp được sinh ra chấp nhận các nhánh ký tự đại diện theo thứ tự. Các mẫu
hàm tạo có tên đòi hỏi bằng chứng tương ứng có kiểu và bị từ chối
bởi backend này. Xem [tài liệu tham khảo chiến thuật](/vi/docs/reference/tactics#induction-target)
để có ví dụ đầy đủ. Backend cũ báo cáo việc giải quyết bằng chiến thuật/SMT,
chứ không phải một chứng chỉ nhân gốc được phát lại. Các hồ sơ chứng minh mã nguồn giữ nguyên
các phân đoạn được hỗ trợ riêng biệt và các yêu cầu phát lại độc lập của chúng.

## Chứng minh tính toán — `calc` {#calculational-proofs-calc}

Chuỗi các quan hệ, mỗi bước đều có luận chứng, hữu ích cho biến đổi đại số:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

Quan hệ có thể là bất kỳ ký hiệu nào trong `==`, `!=`, `<`, `<=`, `>`, `>=`. Luận chứng của mỗi
bước truyền tới chiến thuật hoặc bổ đề được nêu tên.

## Bộ kết hợp chiến thuật {#tactic-combinators}

Văn phạm chiến thuật hỗ trợ năm bộ kết hợp cho phép bạn xây dựng các chiến lược
lớn hơn:

| Bộ kết hợp                           | Ý nghĩa                                                                 |
|--------------------------------------|-------------------------------------------------------------------------|
| `t1 ; t2`                            | Áp dụng `t1`, sau đó áp dụng `t2` lên các mục tiêu còn lại.             |
| `try { t } else { t2 }`              | Chạy `t`; nếu thất bại thì chuyển sang `t2`.                            |
| `try { t }`                          | Chạy `t`; nếu thất bại thì không làm gì.                                |
| `repeat { t }`                       | Áp dụng `t` cho tới khi thất bại, hoặc `repeat(n) { t }` có giới hạn.   |
| `first { t1 ; t2 ; t3 }`             | Áp dụng `t*` đầu tiên thành công.                                       |
| `all_goals { t }`                    | Áp dụng `t` cho mọi mục tiêu đang mở.                                   |
| `focus(i) { t }`                     | Chỉ áp dụng `t` cho mục tiêu đang mở thứ *i*.                           |

Ví dụ:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Danh mục chiến thuật tích hợp sẵn {#built-in-tactic-catalogue}

Bản tóm tắt ngắn gọn — xem [reference/tactics](/vi/docs/reference/tactics)
để biết chữ ký và phản ví dụ.

| Nhóm           | Các chiến thuật                                                         |
|----------------|-------------------------------------------------------------------------|
| Tầm thường     | `trivial`, `assumption`, `contradiction`                                |
| Đưa vào        | `intro`, `intros`, `exact`, `apply`                                     |
| Đơn giản hóa   | `simp`, `unfold`, `rewrite`                                             |
| Số học         | `omega` (Presburger), `ring` (vành giao hoán), `field`                  |
| Cấu trúc       | `induction`, `cases`, `blast`                                           |
| Tự động hóa    | `auto`, `smt`                                                           |
| Hình khối      | `cubical`                                                               |
| Phạm trù       | `category_simp`, `category_law`, `descent_check`                        |

`auto` là công cụ chủ lực — nó kết hợp `simp`, `assumption`, và một phép
tìm kiếm có giới hạn trên các giả thiết và bổ đề trong tầm vực.

`smt` điều phối tới bộ máy SMT với backend nào thắng
**bộ định tuyến năng lực** — xem
[verification/smt-routing](/vi/docs/verification/smt-routing).

## Tương tác với `@verify` {#interaction-with-verify}

Một hàm có `@verify(formal)` và mệnh đề `ensures`
tương đương với việc sinh ra một định lý ẩn danh ở ranh giới
của hàm:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

đối với bộ kiểm chứng, giống như:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Khi `@verify(formal)` thất bại, bạn có thể chuyển xuống dạng `theorem`
tường minh, viết một chứng minh có cấu trúc, và chẩn đoán lý do `auto` không thể
đóng mục tiêu.

### Vị trí đặt `@verify` trên định lý {#verify-placement-on-theorems}

Ngoài vị trí thuộc tính khai báo đứng trước `theorem`, một
thuộc tính cũng có thể nằm **giữa danh sách tham số và các mệnh đề
hợp đồng** — đây là cách viết mà thư viện chuẩn HoTT / ∞-topos sử dụng:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Ví dụ này trích từ bên trong mô-đun tích chập Day. Hợp đồng của nó
kiểm tra rằng việc hoán đổi các tiền bó bảo toàn tay cầm phạm trù cơ sở được lưu trữ.

Bộ phân tích cú pháp gắn các thuộc tính `@attr(args)` ở giữa khai báo vào danh sách
thuộc tính của khai báo cùng với các thuộc tính đứng đầu, nhờ vậy khâu tiếp nhận kiểm chứng
tuân thủ chế độ được yêu cầu một cách đồng nhất ở cả hai vị trí
(`formal | certified | runtime`).

## Lượng từ {#quantifiers}

Các biểu thức lượng từ có thể xuất hiện ở bất kỳ đâu nơi biểu thức được kỳ vọng —
trong đặc tả, kiểu tinh chỉnh và đối số chiến thuật.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Đây là các phát biểu do bộ giải xử lý. Một tiền đề tồn tại chỉ cung cấp
các ràng buộc đã nêu của nó: sự tồn tại của một chứng nhân không âm không suy ra
sự tồn tại của một chứng nhân nhỏ hơn một cận trên tùy ý. Các lượng từ có kiểu hoặc có điều kiện bảo vệ
cũng không thể bị xóa bỏ khi một backend cụ thể hóa một bổ đề.

Xem [Lượng từ](/vi/docs/language/quantifiers) để biết đầy đủ văn phạm.

## Ranh giới tin cậy và chứng chỉ {#trust-boundaries-and-certificates}

Một chú thích kiểm chứng yêu cầu một chế độ; bản thân nó không phải là bằng chứng cho thấy một chứng minh
đã được kiểm tra. Việc giải quyết bằng bộ giải, kiểm tra chứng minh gốc, dịch sang hệ ngoài,
và sự tương ứng với mã thực thi có các ranh giới tin cậy khác nhau.

[Các hồ sơ mã nguồn gốc](/vi/docs/tooling/native-proof-replay) kiểm tra các phán đoán
mã nguồn được hỗ trợ bằng cả hai thuật toán kiểm tra gốc. Hồ sơ logic
bảo toàn các kiểu phụ thuộc và các chứng minh đồng nhất thức; hồ sơ hàm hữu hạn
kết nối thân hàm được hỗ trợ, các lời gọi hàm phụ trợ và hợp đồng. Mỗi hồ sơ
có các giới hạn tiếp nhận tường minh. Cú pháp không được hỗ trợ và tài nguyên cạn kiệt
không được tính là phát biểu đã được chứng minh. Việc phát lại độc lập bằng Lean cung cấp một bước kiểm tra riêng biệt
cho các chứng chỉ được hỗ trợ, không phải là một chứng minh cho toàn bộ trình biên dịch Rust.

Trình xuất dự án từ chối các đích chứng minh ngoài vì nó không
bảo toàn đầy đủ các phát biểu mã nguồn có kiểu. Không có lối tắt chứng chỉ
`verum check --export-proofs` nào được hỗ trợ. Các thành phần kết xuất được giữ lại
bảo toàn các đối số tường minh được hỗ trợ và từ chối các thân chứng minh có
mệnh đề, ràng buộc hoặc cụ thể hóa tổng quát mà chúng không thể dịch được. Một phương án
dự phòng hoặc khung sườn chưa hoàn thiện không phải là một chứng chỉ. Xem
[Xuất chứng minh](/vi/docs/verification/proof-export) để biết ý nghĩa của các tạo tác và
các điều kiện bắt buộc đối với đích chứng minh ngoài.

## Xem thêm {#see-also}

- **[reference/tactics](/vi/docs/reference/tactics)** — danh mục chiến thuật.
- **[verification/gradual-verification](/vi/docs/verification/gradual-verification)** — toàn bộ thang bậc kiểm chứng.
- **[verification/smt-routing](/vi/docs/verification/smt-routing)** — cách các bộ tiếp hợp bộ giải được chọn.
- **[verification/proofs](/vi/docs/verification/proofs)** — bài hướng dẫn thực hành đầy đủ.
- **[verification/cubical-hott](/vi/docs/verification/cubical-hott)** — các chiến thuật hình khối và kiểu đường đi.
- **[language/quantifiers](/vi/docs/language/quantifiers)** — `forall`, `exists`.
