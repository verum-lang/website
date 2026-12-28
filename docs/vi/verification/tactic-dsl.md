---
sidebar_position: 6
title: "DSL chiến thuật"
description: "Tài liệu Verum: DSL chiến thuật."
locale: "vi"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/vi/docs/verification/tactic-dsl"
---

# DSL chiến thuật {#tactic-dsl}

> Chiến thuật (tactic) là một chiến lược chứng minh có cấu trúc nhằm biến đổi
> hoặc đóng một mục tiêu chứng minh. DSL chiến thuật của Verum được tích hợp
> trực tiếp vào văn phạm thông qua từ khóa `tactic`, kết hợp thông qua tầng
> bộ tổ hợp đại số, và đi kèm thư viện chuẩn gồm 56 chiến thuật trải rộng trên
> tám mô-đun theo chủ đề dưới `core.proof.tactics`.

Các chiến thuật tích hợp sẵn được mô tả trong [Chứng minh](./proofs.md) tạo thành
những phần tử nguyên thủy của DSL; các thư viện người dùng và thư viện chuẩn xây dựng
các chiến lược bậc cao hơn trên chính bề mặt đó. Trang này trình bày các khai báo
`tactic` tùy chỉnh, các kiểu trạng thái chứng minh, đại số bộ tổ hợp, các phần tử
nguyên thủy siêu lập trình và bố cục thư viện chuẩn.

:::note{title="Dạng bề mặt và ranh giới tin cậy"}
Các chiến thuật tùy chỉnh được khai báo bằng từ khóa `tactic` (`tactic
name(...) { ... }`), không phải dưới dạng thuộc tính. Mọi chiến thuật —
tích hợp sẵn, thư viện chuẩn và do người dùng viết — đều nằm ngoài cơ sở
tính toán tin cậy (TCB) của Verum: mọi hạng tử chứng minh mà một chiến thuật
tạo ra đều được `verum_kernel` kiểm tra lại, và các chiến thuật dùng SMT vẫn
chịu ranh giới tin cậy của bộ giải (`replay_smt_cert` trả về
`Err(KernelError.UnsupportedSmtCertificate)` thay vì chấp nhận các vết bộ giải
mờ đục như dẫn xuất của nhân).
:::

---

## Bắt đầu nhanh — chiến thuật tùy chỉnh và định lý được kiểm chứng {#quick-start}

Khai báo các bộ tổ hợp chiến thuật tái sử dụng được bằng từ khóa `tactic`
cùng với các định lý `@verify(formal)` được giải phóng bởi các chiến thuật
tích hợp sẵn (`auto`, `omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Chạy `verum verify` để kiểm tra kiểu cho khai báo chiến thuật và giải phóng
định lý thông qua bộ giải cùng nhân chứng minh:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Ranh giới mở rộng chiến thuật hiện tại"}
Các khai báo `tactic` do người dùng định nghĩa đã phân tích cú pháp, kiểm
tra kiểu và biên dịch qua `compile_tactic` / `tactic_laws::normalize()`.
Việc điều phối tìm kiếm chứng minh trực tiếp các chiến thuật đặt tên tùy
chỉnh từ `proof by custom_tactic()` hiện vẫn đang được kết nối vào
`verum verify`; hãy dùng các chiến thuật tích hợp sẵn (`auto`, `omega`,
`cases`, `refl`, `apply`) để giải phóng nghĩa vụ đầu cuối ở thời điểm
hiện tại.
:::

---

### Ví dụ chiến thuật có thể chạy được {#runnable-tactic-example}

Chạy một tệp độc lập có định lý được đóng bởi chiến thuật tích hợp sẵn `auto` cùng với hàm `main` thực thi được:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Mô hình thực thi {#1-the-execution-model}

Một chiến thuật chạy trong pha tìm kiếm chứng minh của `verum verify`, sau khi
bộ kiểm tra kiểu đã chi tiết hóa phát biểu của định lý và trước khi xác thực
hạng tử chứng minh.

```mermaid
flowchart LR
    A[Phát biểu định lý<br/>AST đã được chi tiết hóa] --> B[Trình phân tích chiến thuật<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[Bộ thực thi<br/>TacticCombinator]
    D -->|mục tiêu con| D
    D -->|hạng tử chứng minh| E[Xác thực bởi nhân]
    E --> F[Định lý được kiểm tra]
```

Các biểu thức chiến thuật bề mặt (`grammar/verum.ebnf` `tactic_expr`) được
phân tích thành `verum_ast::decl::TacticExpr` (tách biệt với biểu diễn
`verum_smt::user_tactic::TacticExpr` nội bộ), biên dịch thành các cây
`TacticCombinator` qua `compile_tactic`, và chuẩn hóa qua
`verum_smt::tactic_laws::normalize()` trước khi thực thi.

Ở cấp độ thư viện chuẩn Verum (`core.math.tactics`), việc thực thi chiến thuật
được mô hình hóa thông qua `ProofState` và `TacticResult`:

| Biến thể | Ngữ nghĩa |
|---|---|
| `TacticResult.Success { remaining_goals }` | Chiến thuật thành công; danh sách `remaining_goals` rỗng đóng chứng minh, trong khi các mục khác rỗng biểu diễn các mục tiêu con còn mở. |
| `TacticResult.Failure { reason }` | Chiến thuật không thể đóng hoặc đẩy tiến trình mục tiêu; `reason` mang văn bản chẩn đoán. |

---

## 2. Viết một chiến thuật {#2-writing-a-tactic}

### 2.1 Văn phạm khai báo {#2-1-declaration-grammar}

Các chiến thuật tùy chỉnh được khai báo bằng từ khóa `tactic` (`tactic_decl` trong
`grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // các ràng buộc let, if/else, match, fail(...), và các biểu thức chiến thuật
}
```

Các tham số chấp nhận cả hai loại thuộc DSL chiến thuật (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) lẫn các kiểu Verum cụ thể tùy ý (như
`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), với giá trị mặc định
tùy chọn.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Các chiến thuật đa hình có tham số hóa có thể ràng buộc tham số kiểu và
kết hợp các chiến thuật có tên khác:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Bên trong khối chứng minh của một định lý, hãy gọi các chiến thuật tùy chỉnh
theo tên (với đối số kiểu và dấu ngoặc đơn tùy chọn):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Trạng thái chứng minh và các kiểu mục tiêu (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Thư viện chuẩn công khai mô hình dữ liệu trạng thái chứng minh trong
`core/math/tactics.vr`:

```verum
// Nguồn: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Các hàm trợ giúp trong `core.math.tactics` thao tác trực tiếp trên `ProofState`:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — dựng một trạng thái
  chứng minh ban đầu từ các mệnh đề cấp cao nhất.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — áp dụng một hàm chiến thuật biến đổi trạng thái.
- `all_solved(state: ProofState) -> Bool` — trả về `true` khi `state.goals` rỗng.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — thêm một giả thiết cục bộ vào đầu mục tiêu đang tập trung.
- `close_goal(state: ProofState) -> ProofState` — loại bỏ mục tiêu đang tập trung
  sau khi giải tỏa xong.

### 2.3 Luồng điều khiển bên trong khối chiến thuật {#2-3-control-flow-inside-tactic-blocks}

Thân khối chiến thuật (`tactic_stmt` trong `grammar/verum.ebnf`) hỗ trợ
các ràng buộc `let` cục bộ, chuỗi `if`/`else`, điều phối `match` và
lệnh thoát tường minh `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle không phải là một meta-function đã đăng ký"}
`@llm_oracle` không được đăng ký trong `verum_ast::meta_fn::REGISTRY`. Ở vị trí
biểu thức thông thường, việc gọi một `@name(...)` không xác định sẽ bị từ chối với
`error<E0410>: unknown meta-function`. Bên trong thân một `tactic`, phần thân được
phân tích cú pháp mà không kiểm tra meta-function ở vị trí biểu thức; hãy đọc khối
mã trên như cấu trúc dự kiến của một chiến thuật oracle hơn là một oracle thực thi
được lúc chạy.
:::

### 2.4 Kết hợp và bộ tổ hợp {#2-4-composition-and-combinators}

Chiến thuật kết hợp với các bộ tổ hợp dạng khối và dạng danh sách được định nghĩa
bởi `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Thử các phương án theo thứ tự; thành công đầu tiên thắng (dạng khối dùng `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Dạng danh sách dùng `,` bên trong ngoặc vuông.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Kết hợp tuần tự: áp dụng chiến thuật thứ nhất, sau đó áp dụng chiến thuật thứ hai lên các mục tiêu con.
tactic split_and_close() {
    split; auto
}

// Thử kèm phương án dự phòng tường minh.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Lặp cho tới điểm bất động (`repeat(n)` được dành riêng trong grammar/verum.ebnf
// và chưa được verum_fast_parser chấp nhận).
tactic simplify_loop() {
    repeat { simp }
}

// Áp dụng cho mọi mục tiêu còn mở, hoặc tập trung vào mục tiêu đang hoạt động (`focus(n)`
// được dành riêng trong grammar/verum.ebnf và chưa được verum_fast_parser chấp nhận).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Bộ tổ hợp chiến thuật: đại số {#3-tactic-combinators-the-algebra}

Bên trong trình biên dịch, `compile_tactic` hạ thấp các biểu thức chiến thuật
bề mặt thành các cây `TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Mười hai quy luật ngữ nghĩa chi phối các bộ tổ hợp này. Danh sách đầy đủ nằm
trong [danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
được hậu thuẫn bởi `crates/verum_smt/src/tactic_laws.rs` — nguồn chân lý duy nhất
mà bộ rút gọn, CLI `verum tactic laws` và `verum_verification::tactic_combinator`
cùng đọc.

Hai đồng nhất thức đại số đặc biệt quan trọng:

- Phần tử đơn vị của phép kết hợp tuần tự (`;`) là **`skip`**
  (lặp 0 lần của `Simplify`: thành công mà không gây hiệu ứng).
- Phần tử đơn vị của phép lựa chọn (`|`) là **`fail`**
  (`Single(Custom("fail"))`: luôn thất bại).

Phép kết hợp tuần tự `(; , skip)` và phép lựa chọn `(| , fail)` mỗi phép
tạo thành một vị nhóm (monoid), cho phép chuẩn hóa chính tắc mà không làm thay đổi
ngữ nghĩa chứng minh.

---

## 4. Các quy luật đại số và chuẩn hóa {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` là một bộ rút gọn điểm bất động
được gọi trên mọi kết quả `Ok` của `compile_tactic`. Khi một chiến thuật
đã biên dịch tới được bộ thực thi, phép kết hợp phải và phép khử phần tử
đơn vị đã hoàn tất.

### 4.1 Các quy luật viết lại cốt lõi {#4-1-core-rewrite-laws}

| Quy luật | Phát biểu |
|---|---|
| L1 Đơn vị trái của AndThen | `skip ; t ≡ t` |
| L2 Đơn vị phải của AndThen | `t ; skip ≡ t` |
| L3 Tính kết hợp của AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (dạng chuẩn tắc kết hợp phải) |
| L4 Đơn vị trái của OrElse | `fail \| t ≡ t` |
| L5 Đơn vị phải của OrElse | `t \| fail ≡ t` |
| L6 Tính kết hợp của OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (dạng chuẩn tắc kết hợp phải) |
| L7 Mở vòng lặp 0 lần | `Repeat(t, 0) ≡ skip` |
| L8 Mở vòng lặp 1 lần | `Repeat(t, 1) ≡ t` |
| L9 Tính lũy đẳng của OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Không** rút gọn: `t ; t ≡ t`. Các hiệu ứng phụ trên vết bộ giải và bộ đếm
thống kê có thể khác nhau qua các lần gọi lặp lại, nên tính lũy đẳng của AndThen
được lược bỏ một cách có chủ đích. L9 chỉ áp dụng cho các chiến thuật lá `Single`,
nơi cơ chế đoản mạch bảo đảm nhánh thứ hai không bao giờ thực thi nếu nhánh thứ
nhất thành công.

### 4.2 Vì sao chuẩn hóa lại quan trọng {#4-2-why-normalization-matters}

Các nút siêu lập trình như `Quote` và `GoalIntro` biên dịch thành các bước
`skip` ở tầng bộ tổ hợp. Việc chạy `normalize()` bên trong `compile_tactic`
loại bỏ các lớp bọc `AndThen(skip, body)` dư thừa và tạo ra các cây bộ tổ hợp
chuẩn tắc tất định để các chiến thuật tương đương về cấu trúc so sánh bằng nhau
xuyên suốt các gói.

---

## 5. Các phần tử nguyên thủy siêu lập trình {#5-meta-programming-primitives}

Bốn siêu chiến thuật trong thư viện chuẩn nằm ở `core/proof/tactics/meta.vr`
và ánh xạ tới các biến thể `Quote`, `Unquote`, và `GoalIntro` của
`verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` nắm bắt một biểu thức chiến thuật dưới dạng giá trị hạng nhất
mà không thực thi nó. (Không có cú pháp viết tắt bằng dấu huyền trong trình phân tích
từ vựng; `quote { ... }` là dạng văn phạm chuẩn.) Khi biên dịch, `Quote(t)`
hạ thấp xuống `skip()` — các hiệu ứng của chiến thuật bên trong không kích hoạt
cho tới khi một lệnh `unquote` tương ứng thực thi nó.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` ghép nối một chiến thuật đã trích dẫn vào ngữ cảnh chứng minh
hiện tại và thực thi nó. Bất biến khứ hồi `Unquote(Quote(t)) ≡ t` được
`compile_tactic` cưỡng chế về mặt cấu trúc bằng cách tước bỏ trực tiếp các lớp bọc
quote/unquote dư thừa.

### 5.3 `goal_intro` và `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` chụp nhanh mục tiêu chứng minh hiện tại thành một tay cầm cục bộ
để kiểm tra hoặc truyền cho các chiến thuật trợ giúp; `hypotheses_intro` chụp nhanh
danh sách giả thiết cục bộ. Các chiến thuật theo sau làm biến đổi trạng thái chứng
minh sẽ không đột biến ngược lại bản chụp trước đó.

---

## 6. Chứng minh và chiến thuật nhận biết tiên đề framework {#6-framework-axiom-aware-tactics}

Đặt thuộc tính `@framework(id, "citation")` trên các khai báo `axiom`,
`theorem`, `lemma`, hoặc `corollary` (`verum_fast_parser` hiện bỏ qua
các thuộc tính ngoài trên các mục `tactic`, và `verum audit --framework-axioms`
kiểm tra các khai báo `Theorem`, `Lemma`, `Corollary`, và `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Định danh framework trong `@framework(id, "citation")` là một định danh không
nằm trong dấu ngoặc kép (không phải hằng chuỗi). Để kiểm tra mọi trích dẫn
framework trên toàn dự án và lần vết xem những định lý nào phụ thuộc vào một
tiên đề cho trước, hãy chạy:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Xem [Tiên đề khung](./framework-axioms.md) để biết mô hình tin cậy và
các quy tắc trích dẫn.

---

## 7. Chẩn đoán và đo hiệu năng {#7-diagnostics-and-profiling}

### 7.1 Chẩn đoán thất bại của chiến thuật {#7-1-tactic-failure-diagnostics}

Khi một chiến thuật không đóng được mục tiêu, trình kiểm chứng báo cáo bước
chiến thuật bị lỗi cùng với mục tiêu còn dư và các giả thiết trong phạm vi:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Đo thời gian kiểm chứng {#7-2-profiling-verification-time}

Dùng `--profile-obligation` để kiểm tra thời gian kiểm chứng theo từng nghĩa vụ
(bao gồm chứng minh định lý và kiểm tra hợp đồng) và `verum smt-stats` để xem
thống kê tổng hợp của bộ giải và từng lý thuyết:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Đóng gói chiến thuật theo mô-đun {#8-modular-tactic-packaging}

Để chia sẻ một họ chiến thuật chuyên biệt theo miền giữa các mô-đun hoặc cog,
hãy khai báo các mục `tactic` có tham số hóa trong một mô-đun chuyên dụng và
tái xuất chúng bằng `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Các mô-đun hạ nguồn gắn kết toàn bộ họ chiến thuật bằng
`mount my_cog.ring_tactics.*;`, giống hệt cách `core.proof.tactics` tái xuất
tám mô-đun con của nó.

---

## 9. Kiểm thử chiến thuật {#9-testing-tactics}

Kiểm thử các hàm trợ giúp trạng thái chứng minh bằng các hàm `@test` chuẩn và
thực thi các khai báo `tactic` tùy chỉnh trên các khai báo `theorem` tiêu biểu:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Chạy kiểm thử đơn vị bằng `verum test` (lọc bằng `--filter`) và kiểm chứng các
định lý giải tỏa bằng chiến thuật với `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Hướng dẫn biên soạn {#10-authoring-guidelines}

Giữ cho các chiến thuật tùy chỉnh dễ dự đoán và dễ bảo trì bằng cách tuân thủ năm
quy tắc thực tiễn sau:

1. **Bảo vệ vòng lặp `repeat`.** `repeat { smt }` không giới hạn có thể chạy
   vô tận trên các mục tiêu không quyết định được; hãy ưu tiên các bước đơn
   giản hóa có tính dừng hoặc bọc các bước có thể thất bại trong
   `try { ... } else { ... }` (lưu ý rằng dạng giới hạn `repeat(n)` được dành
   riêng trong EBNF và chưa được phân tích).
2. **Tránh phụ thuộc giòn vào tên giả thiết.** Người dùng có thể đổi tên ràng buộc
   cục bộ; hãy ưu tiên các chiến thuật tìm kiếm theo hình dạng mệnh đề
   (`assumption`, `contradiction`, `rewrite`) thay vì mã hóa cứng tên biến cục bộ.
3. **Giữ chiến thuật thuần túy.** Chiến thuật chạy trong quá trình chi tiết hóa và
   tìm kiếm chứng minh; đừng dựa vào I/O bên ngoài hoặc trạng thái khả biến ẩn.
4. **Cung cấp lý do thất bại rõ ràng.** Khi gọi `fail(...)`, hãy nêu rõ tiền điều
   kiện còn thiếu hoặc hình dạng mục tiêu chưa được hỗ trợ để bên gọi xử lý được
   dựa trên chẩn đoán.
5. **Luôn trích dẫn tiên đề framework.** Mọi dấu đánh dấu `@framework(id, "citation")`
   phải mang một chuỗi trích dẫn khác rỗng; các dấu đánh dấu sai định dạng sẽ làm
   thất bại `verum audit --framework-axioms`.

---

## 11. Bố cục thư viện chiến thuật chuẩn {#11-stdlib-tactic-library-layout}

Thư viện chiến thuật chuẩn (`core/proof/tactics/`) được tổ chức trải đều trên
**tám** tệp theo chủ đề, khai báo **56** chiến thuật (tất cả được tái xuất
công khai bởi `core/proof/tactics/mod.vr`):

| Tệp | Chiến thuật | Số lượng |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Tổng cộng: **56 chiến thuật được khai báo** trên **8 tệp**.
`mount core.proof.tactics.*;` đưa toàn bộ thư viện vào phạm vi;
các câu lệnh nhập theo chủ đề như `mount core.proof.tactics.arithmetic.*;`
là cách viết tự nhiên khi chỉ cần một họ chiến thuật.

Các chiến thuật đại số, phạm trù và HoTT chuyên biệt theo miền (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`,
`topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) còn nằm thêm trong `core.math.tactics`.

---

## 12. Sổ đăng ký gói chiến thuật {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` gắn kết tên chiến thuật
ở tầng phụ thuộc cog thay vì coi chúng là các hàm nội tại mã hóa cứng của trình
biên dịch. Nó phục vụ bốn phạm vi tiêu thụ:

1. **Thư viện chuẩn (`Stdlib` scope)** — `core.proof.tactics.*`.
2. **Dự án người dùng (`Project` scope)** — các khai báo `tactic` cục bộ trong
   các tệp `.vr` của dự án hiện tại.
3. **Cog nhập khẩu (`ImportedCog` scope)** — các gói chiến thuật bên thứ ba
   được thêm vào tệp kê khai dự án (ví dụ qua `verum deps add <package>`).
4. **CLI trình kiểm chứng** — phân giải tên cho các tham chiếu chiến thuật trong
   kịch bản chứng minh.

### 12.1 Che khuất tên (Shadowing) {#12-1-shadowing}

Việc tra cứu tìm kiếm các phạm vi theo thứ tự ưu tiên tất định:

```text
Project > ImportedCog (thứ tự đăng ký) > Stdlib
```

Khớp đầu tiên sẽ thắng. Một chiến thuật cục bộ của dự án che khuất chiến thuật
cùng tên từ cog nhập khẩu hoặc thư viện chuẩn, và giữa các cog nhập khẩu thì gói
được đăng ký trước thắng một cách tất định.

### 12.2 Đăng ký trùng lặp và xung đột phạm vi {#12-2-duplicate-registration-and-scope-conflicts}

Việc đăng ký cùng một cặp `(package, name)` hai lần sẽ trả về
`E701 duplicate_tactic_registration`. Việc đăng ký một gói dưới hai phạm vi
khác nhau (chẳng hạn một lần là `Project` và một lần là `Stdlib`) sẽ trả về
`E702 package_scope_conflict`.

---

## 13. Xem thêm {#13-see-also}

- [Chứng minh](./proofs.md) — các chiến thuật tích hợp sẵn và cú pháp chứng minh có cấu trúc.
- [Công cụ → Danh mục chiến thuật](../tooling/tactic-catalogue.md) — 12 quy luật
  bộ tổ hợp đại số và các lệnh con CLI `verum tactic`.
- [Nhân tin cậy](./trusted-kernel.md) — các quy tắc nhân dùng để kiểm tra các
  hạng tử chứng minh bản địa.
- [Tiên đề khung](./framework-axioms.md) — các trích dẫn tin cậy tường minh được
  kiểm toán xuyên suốt một kho ngữ liệu.
- [Tham chiếu → chiến thuật](../reference/tactics.md) — tài liệu tham chiếu cú pháp
  cho các khối `proof by …`.
