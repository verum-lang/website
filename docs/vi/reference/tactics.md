---
sidebar_position: 10
title: "Danh mục chiến thuật"
description: "Mọi chiến thuật tích hợp sẵn — chữ ký, ngữ nghĩa và khi nào nên dùng chiến thuật nào."
locale: "vi"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/vi/docs/reference/tactics"
---

# Danh mục chiến thuật {#tactic-catalogue}

Chiến thuật là các động từ của DSL chứng minh trong Verum. Một chiến thuật biến đổi một trạng thái
chứng minh — không hoặc nhiều mục tiêu mở, mỗi mục tiêu đi kèm một ngữ cảnh các giả thiết —
thành một trạng thái chứng minh mới. Một `proof by T` thành công khi `T` đưa
trạng thái chứng minh về không còn mục tiêu nào.

Trang này là tài liệu tham chiếu cho mọi chiến thuật **tích hợp sẵn**. Về cú pháp DSL,
xem [DSL Chứng minh](/vi/docs/language/proof-dsl).

Ngữ pháp:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Bắt đầu nhanh {#quick-start}

Giải trừ tự động các đồng nhất thức số học bằng `proof by auto` bên trong
các khai báo `theorem` cùng với một hàm `fn main()` chạy được:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Các chiến thuật tầm thường {#trivial-tactics}

### `trivial` {#trivial}

Giải quyết các mục tiêu đúng theo định nghĩa: `true`, `0 <= 0`,
`forall x: Unit. x == ()`, và các đẳng thức phản xạ đơn giản.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Đóng một mục tiêu nếu nó trùng **chính xác** với một trong các giả thiết hiện tại.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Đóng bất kỳ mục tiêu nào nếu các giả thiết chứa một mâu thuẫn logic
(ví dụ: `h: False`, hoặc `a > b` cùng với `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Các chiến thuật dẫn nhập {#introduction-tactics}

### `intro` {#intro}

Đưa một biến hoặc một giả thiết từ mục tiêu vào ngữ cảnh:

- `forall x: T. P(x)` → `P(x)` với `x: T` trong ngữ cảnh.
- `P -> Q` → mục tiêu trở thành `Q` với `h: P` trong ngữ cảnh.

```text
// Mục tiêu: forall n: Int. n == n
proof {
    intro n;
    // Bây giờ: n: Int, mục tiêu: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Lặp lại `intro` cho đến khi mục tiêu không còn là một `forall` hoặc một
phép kéo theo. Một bước mở đầu phổ biến.

### `exact(term)` {#exact-term}

Cung cấp hạng tử chứng minh chính xác — dùng khi người gọi đã có sẵn chứng kiến.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Áp dụng một bổ đề hoặc giả thiết. Khớp mục tiêu với kết luận của
bổ đề; các tiền đề còn lại trở thành các mục tiêu con mới. Hậu phương chiến thuật
thay thế cùng các đối số được suy luận vào kết luận và mọi tiền đề.
Chỉ các tham số bổ đề đã khai báo mới có thể được suy luận; tên hàm và vị từ
vẫn cố định. Các đối số tường minh giữ nguyên cấu trúc biểu thức và phải
khớp với số ngôi đã khai báo. Chúng không thể bị thay thế bằng các giá trị suy luận khác
để ép khớp mục tiêu. Các lượng từ tồn tại không phải là tham số bổ đề có thể khởi tạo phổ quát.

```text
// Mục tiêu: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Các chiến thuật rút gọn {#simplification-tactics}

### `simp` {#simp}

Trình rút gọn dựa trên viết lại. Áp dụng tập hợp bổ đề rút gọn tích hợp sẵn và các đẳng thức trong phạm vi cho đến khi đạt điểm bất động.

```text
proof by simp
```

`simp` là thứ đầu tiên nên thử cho các đồng nhất thức đại số, các bộ chứa
tầm thường, và các bổ đề thư viện chuẩn.

Verum không có cú pháp gọi hàm với đối số đặt tên; để cung cấp thêm bổ đề cho phép rút gọn, hãy dùng `simp_with([lemma1, lemma2])`. Hậu phương chiến thuật từ chối `simp at hypothesis` cho đến khi nó có thể kiểm tra phép biến đổi của giả thiết cụ thể đó; nó không thay thế bằng việc khai triển định nghĩa hoặc rút gọn mục tiêu cho thao tác được yêu cầu.

### `unfold(name)` {#unfold-name}

Khai triển một định nghĩa một bước. Hữu ích khi `simp` từ chối do tính
mờ đục (opacity):

```text
proof {
    unfold is_sorted;          // khai triển vị từ
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Viết lại mục tiêu từ trái sang phải theo đẳng thức đã cho (`rewrite` hoặc bí danh ngắn `rw`). Để viết lại theo chiều từ phải sang trái (ngược lại), hãy đặt `<` trước hạng tử đẳng thức (`rewrite < eq`). Mệnh đề tùy chọn `at hyp` nhắm vào một giả thiết khi được hậu phương chứng minh hỗ trợ:

```text
proof {
    rewrite add_comm(a, b);    // thay thế `a + b` bằng `b + a`
    rewrite < add_zero(a);     // chiều ngược lại
    simp
}
```

## Các chiến thuật số học {#arithmetic-tactics}

### `omega` {#omega}

Thủ tục quyết định cho **số học Presburger** — số học số nguyên tuyến tính
với +, −, nhân với hằng số, <, ≤, =, ≠, và các lượng từ.

Giải quyết được:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Không** giải quyết các mục tiêu phi tuyến (`a * b == b * a` có thể thất bại,
`a * a >= 0` thất bại). Hãy dùng `ring` cho các trường hợp đó.

### `ring` {#ring}

Quyết định các đẳng thức trong vành giao hoán — các đồng nhất thức đa thức trong
`Int`, `Float`, `Rational`, và các vành do người dùng định nghĩa.

```verum
proof by ring          // cho (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Giống như `ring` nhưng trên trường — cho phép phép chia cho số khác không. Yêu cầu
các giả thiết khẳng định mẫu số khác không.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Các chiến thuật cấu trúc {#structural-tactics}

### `induction(target)` {#induction-target}

Hậu phương chiến thuật kế thừa hỗ trợ quy nạp số nguyên có dấu. Nó tạo ra các
nghĩa vụ tại không, tại `k + 1` cho `k` không âm, và tại `k - 1` cho
`k` không dương. Các tiền điều kiện của định lý được thay thế vào từng đích;
chúng không được cấp cho một số liền trước không liên quan.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Mỗi nghĩa vụ được sinh ra đều cần một nhánh. Các chứng minh nhánh đã viết được kiểm tra
bất kể mục tiêu ban đầu có thể quyết định tự động hay không. Một mệnh đề `have` phải
được chứng minh từ ngữ cảnh thực tế được sinh ra; nó không thể tự bịa ra một giả thiết
quy nạp. Các mẫu hàm tạo có tên, quy nạp cấu trúc tổng quát, quy nạp mạnh
và quy nạp có cơ sở (well-founded) đòi hỏi các bộ loại trừ có kiểu đã kiểm chứng mà
hậu phương này chưa cung cấp, và sẽ bị từ chối rõ ràng.

### `cases(target)` {#cases-target}

Một chiến thuật có tên có thể tách một tham số Boolean hoặc giả thiết tuyển.
Các trường hợp có cấu trúc sử dụng mẫu nguyên bản không có biến ràng buộc hoặc các vị từ tường minh.
Chúng phải chứng minh độ phủ của điều kiện bảo vệ và thiết lập được kết luận ban đầu trong
mọi nhánh. Các mẫu có biến ràng buộc và hàm tạo đòi hỏi bằng chứng tương ứng
có kiểu riêng biệt.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Tìm kiếm cấu trúc hạng nặng — thử `intro`s, `cases`, `simp`,
`assumption`, và một tập hợp hữu hạn các phép áp dụng bổ đề. Tốt nhất khi
`auto` chưa đủ mạnh nhưng mục tiêu vẫn ở mức mệnh đề hoặc
có lượng từ đơn giản.

## Tự động hóa {#automation}

### `auto` {#auto}

Công cụ chủ lực. Kết hợp `intros`, `simp`, `assumption`, `omega`, và một
tìm kiếm giới hạn trên các bổ đề trong phạm vi. Đây là lựa chọn mặc định khi không có chiến thuật nào
được chỉ định bởi một hàm `@verify(formal)`.

`auto` nhận **không tham số** — `tactic auto() { auto }`. Không có
thiết lập `depth`, `lemmas` hay `timeout` nào để truyền vào, và hoàn toàn không có dạng
gọi đối số đặt tên nào trong ngôn ngữ: `arg_list` trong `grammar/verum.ebnf` là
một danh sách biểu thức, nên `auto(depth = 8)` sẽ phân tích cú pháp `depth = 8` thành một
phép gán và thất bại với `unbound variable: depth`.

Cách của thư viện để biến thể một chiến thuật là một **chiến thuật riêng biệt**, chứ không phải một
túi tùy chọn — `simp()` bên cạnh `simp_with(lemmas)`, `intro()` bên cạnh
`intro_as(name)`, `destruct(var)` bên cạnh `destruct_as(...)`. Để đưa thêm
các bổ đề vào quá trình tìm kiếm, hãy nêu tên chúng:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Chuyển mục tiêu cho tầng SMT — một bộ điều hợp đơn lẻ hoặc một danh mục kết hợp (portfolio),
do bộ định tuyến lựa chọn. Xem
[verification/smt-routing](/vi/docs/verification/smt-routing).

```text
proof by smt
```

`smt` cũng không nhận tham số — `tactic smt() { smt }`. Hậu phương,
logic và thời gian chờ là quyết định của bộ định tuyến, không phải đối số lời gọi; xem
[verification/smt-routing](/vi/docs/verification/smt-routing) để biết điều gì
điều hướng nó.

## Lý thuyết kiểu lập phương {#cubical-type-theory}

### `cubical` {#cubical}

Giải quyết các đẳng thức bằng suy luận lập phương: `transport`, `hcomp`, và
các luật nhất quán trong lý thuyết kiểu lập phương. Cần thiết cho các chứng minh liên quan đến
đường dẫn `HottPath<T>(a, b)`.

Xem [verification/cubical-hott](/vi/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Lý thuyết phạm trù {#category-theory}

### `category_simp` {#categorysimp}

Rút gọn các biểu đồ giao hoán và các đồng nhất thức phạm trù. Biết
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, các luật hàm tử, các luật monad,
các luật liên hợp (adjunction).

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Được khai báo trong `core.math.tactics` dưới dạng `tactic category_law<C: Category>()`
(không có tham số giá trị). Điều phối tự động dựa trên mục tiêu phạm trù —
áp dụng các luật đồng nhất thức, kết hợp, hàm tử và monad mà không nhận đối số
tên luật.

### `descent_check` {#descentcheck}

Kiểm chứng rằng một phép dựng trên một phạm trù các phủ (covers) là nhất quán — được dùng
trong các ngữ cảnh kiểm chứng lý thuyết bó (sheaf) và lược đồ (scheme).

## Bộ tổ hợp {#combinators}

### `;`  (nối tuần tự) {#sequencing}

Chạy các chiến thuật theo thứ tự. Cách dùng phổ biến:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Nếu `t` thất bại (để lại mục tiêu không đổi hoặc báo lỗi), hãy chạy `t2` thay thế.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Dạng rút gọn của `try { t } else { trivial }` — không bao giờ thất bại, ngay cả khi `t`
không làm gì cả.

### `repeat { t }` và `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` áp dụng `t` cho đến khi nó không còn tạo ra tiến triển
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Dạng có cận `repeat(n) { t }`
được giữ chỗ trong `grammar/verum.ebnf` và hiện chưa được
`verum_fast_parser` hoặc bộ đánh giá chiến thuật chấp nhận.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Thử từng `t_i` theo thứ tự; chiến thuật đầu tiên thành công sẽ thắng. Nếu tất cả
đều thất bại, `first` thất bại.

```text
proof by first {
    omega ;         // chi phí thấp, thường hiệu quả
    ring ;
    smt             // phương án cuối cùng hạng nặng
}
```

### `all_goals { t }` {#allgoals-t}

Áp dụng `t` cho mỗi mục tiêu con được sinh ra bởi chiến thuật đứng trước:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Dạng không chỉ mục đã được triển khai áp dụng `t` cho mục tiêu đang hoạt động. Việc chọn theo
chỉ mục trên một ngăn xếp mục tiêu tường minh chưa được bề mặt chiến thuật này hỗ trợ;
đừng dựa vào `focus(i)` để chọn nhánh. Hãy sử dụng các thân nhánh `case` được kiểm tra tường minh
khi các nhánh cần bằng chứng khác nhau.

## Chiến thuật do người dùng định nghĩa {#user-defined-tactics}

:::caution{title="Thân của tactic được phân tích cú pháp nhưng không được kiểm tra"}

Quá trình phân giải tên và kiểm tra kiểu không đi vào bên trong thân
`tactic`. Hai dòng giống hệt nhau bị từ chối bên trong `fn` nhưng lại được chấp nhận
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

Chỉ các hỏng hóc về cú pháp mới bị bắt — trình phân tích cú pháp có đi vào phần thân. Do đó, một
lệnh `verum check` sạch sẽ trên tệp chứa chiến thuật không nói lên điều gì về
việc thân chiến thuật tham chiếu tới đâu hay các kiểu của nó có khớp nhau hay không. Hãy đọc các
phần thân trên trang này như minh họa cho cấu trúc, và đừng kỳ vọng sự trợ giúp từ
trình biên dịch khi tự viết chiến thuật.

:::

`tactic name<generics>(params) { body }` khai báo một chiến thuật kết hợp
các chiến thuật tích hợp sẵn và do người dùng định nghĩa. Chiến thuật có tính đa hình,
định kiểu và có cấu trúc — chúng có thể nhận các tham số định kiểu có giá trị mặc định,
các biến kiểu mở, và xây dựng tìm kiếm chứng minh bằng `let`, `match`,
`if` và `fail` bên cạnh các bộ tổ hợp thông thường.

### Dạng tối giản {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Chiến thuật tổng quát {#generic-tactics}

Chiến thuật có thể được tham số hóa bởi các kiểu — rất cần thiết để viết một lần,
áp dụng trên mọi mô hình của một lý thuyết:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Các đối số kiểu được truyền trong dấu ngoặc nhọn tại điểm gọi:
`category_law<C>()`, `functor_law<F.Source>()`.

### Tham số định kiểu {#typed-parameters}

Các tham số chấp nhận cả các dạng *kind* cổ điển (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) lẫn bất kỳ kiểu cụ thể nào. Một
giá trị mặc định tùy chọn được cung cấp bằng `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle không phải là hàm meta đã được đăng ký"}

`@llm_oracle` không được đăng ký trong `verum_ast::meta_fn::REGISTRY`. Ở vị trí
biểu thức thông thường, việc gọi một `@name(...)` không xác định sẽ bị từ chối với
`error<E0410>: unknown meta-function`. Bên trong thân `tactic` (chẳng hạn như
`core/math/tactics.vr`, vốn sử dụng `TacticProp`), phần thân được phân tích cú
pháp mà không qua kiểm tra kiểu. Hãy đọc khối mã trên như một phác họa dự kiến
của một chiến thuật oracle; bảng loại tham số dưới đây không bị ảnh hưởng.
:::

| Loại tham số   | Ý nghĩa                                                     |
|----------------|-------------------------------------------------------------|
| `Expr`         | Bất kỳ biểu thức nào — ràng buộc nguyên trạng, thay thế vào thân |
| `Type`         | Một biểu thức kiểu                                          |
| `Tactic`       | Một chiến thuật bậc cao (chiến thuật nhận chiến thuật)      |
| `Hypothesis`   | Một định danh đơn giản tham chiếu đến giả thiết trong phạm vi |
| `Int`          | Một số nguyên nguyên bản                                    |
| `Prop`         | Một mệnh đề hạng nhất                                       |
| *bất kỳ kiểu nào* | Tham số định kiểu tùy ý — `Float`, `List<T>`, `Maybe<U>`, … |

### Thân chiến thuật có cấu trúc {#structured-tactic-bodies}

Thân chiến thuật không chỉ là các chuỗi bộ tổ hợp — chúng có thể truyền dẫn
trạng thái cục bộ và rẽ nhánh theo giá trị:

- `let name: T = expr;` — ràng buộc cục bộ, tương tự như `let x ← …` đơn tử (monadic)
  của Lean. Giá trị được ràng buộc khả dụng cho phần còn lại của chuỗi
  chiến thuật.
- `match scrutinee { P => tactic, … }` — rẽ nhánh định hướng theo mẫu;
  mỗi nhánh là một biểu thức chiến thuật đầy đủ.
- `if cond { t1 } else { t2 }` — thực thi chiến thuật có điều kiện.
- `fail("reason")` — hủy nhánh chứng minh này với một thông điệp chẩn đoán; truyền tín hiệu
  lên các bộ tổ hợp `try`/`first` bao quanh để khôi phục.

### Ngữ pháp {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Bảng tra cứu nhanh: khi nào nên dùng chiến thuật nào {#cheat-sheet-when-to-reach-for-which}

| Loại mục tiêu                               | Thử đầu tiên    | Phương án dự phòng |
|---------------------------------------------|-----------------|--------------------|
| Đẳng thức tầm thường                        | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Số học số nguyên tuyến tính                 | `omega`         | `smt`              |
| Đồng nhất thức đa thức                      | `ring`          | `field`, `smt`     |
| Quy nạp số nguyên có dấu                    | `induction`     | `auto` trên từng nghĩa vụ được sinh ra |
| Tách trường hợp một lần                     | `cases`         | `blast`            |
| Viết lại theo một bổ đề đã biết             | `rewrite`       | `simp_with([...])` |
| Khai triển một định nghĩa có tên            | `unfold`        | `simp`             |
| Chưa rõ — lý thuyết SMT tổng quát            | `smt`           | `auto`             |
| Đường dẫn lập phương / HoTT                 | `cubical`       | —                  |
| Luật phạm trù / hàm tử / monad              | `category_simp` | `category_law`     |
| "Tôi đã có sẵn chứng kiến"                  | `exact`         | `apply`            |
| "Khử các lượng từ phổ quát và phép kéo theo" | `intros`       | `auto`             |
| Chưa biết — cứ để động cơ tự thử            | `auto`          | `smt`, `blast`     |

## Xem thêm {#see-also}

- **[DSL Chứng minh](/vi/docs/language/proof-dsl)** — các khai báo định lý/bổ đề/tiên đề,
  `calc`, các chứng minh có cấu trúc.
- **[verification/smt-routing](/vi/docs/verification/smt-routing)** — cách
  `smt` chọn giữa một bộ điều hợp đơn lẻ và một danh mục kết hợp (portfolio).
- **[verification/cubical-hott](/vi/docs/verification/cubical-hott)** —
  chiến thuật `cubical` chuyên sâu.
- **[cookbook/calc-proofs](/vi/docs/cookbook/calc-proofs)** — các ví dụ về chuỗi
  tính toán `calc`.
