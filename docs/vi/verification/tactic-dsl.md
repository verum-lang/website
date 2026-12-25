---
sidebar_position: 6
title: "DSL chiến thuật"
description: "Tài liệu Verum: DSL chiến thuật."
locale: "vi"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/vi/docs/verification/tactic-dsl"
---

# DSL chiến thuật {#tactic-dsl}

> Chiến thuật là một chương trình nhỏ nhận vào một mục tiêu chứng minh và tạo ra
> một hạng tử nhân — hoặc không hay nhiều mục tiêu nhỏ hơn. DSL chiến thuật
> của Verum là thành phần hạng nhất và có tính phản xạ: các chiến thuật được viết bằng
> chính Verum (dưới dạng `@tactic meta fn`), chúng nhìn thấy các mục tiêu như
> dữ liệu có thể nội quan, và chúng phát ra các giá trị `CoreTerm` để
> nhân xác thực.

Các chiến thuật tích hợp sẵn mô tả trong [Chứng minh](./proofs.md) chỉ là
phần lõi của DSL; bất cứ thứ gì người dùng viết được, thư viện chuẩn đều có thể
viết được. Trang này dành cho tác giả của các chiến thuật tùy chỉnh — nhà phát triển thư viện,
người tích hợp framework, và bất kỳ ai cần một mẫu chứng minh không nằm trong bộ chuẩn.

:::note
DSL chiến thuật có khả năng kết hợp ở nhiều mức độ chi tiết:
các biểu thức chiến thuật bề mặt (`auto; simp`), các khai báo `@tactic`
cho các chiến thuật đặt tên có thể tái sử dụng, và `@tactic meta fn`
cho các chiến thuật siêu lập trình dùng để kiểm tra và thao tác
hình dạng mục tiêu. Chu trình khứ hồi Quote/unquote được cưỡng chế về mặt cấu trúc
cho các hạng tử mệnh đề và bậc nhất; trích dẫn phong phú hơn
cho các hạng tử phụ thuộc (Π/Σ/Path) là phần mở rộng tự nhiên tiếp theo.
:::

---

## 1. Mô hình thực thi {#1-the-execution-model}

Một chiến thuật chạy ở **tầng 1 (stage 1)** — tầng siêu lập trình. Nó
thực thi trong pha tìm kiếm chứng minh của `verum verify`, sau khi
trình kiểm tra kiểu đã cụ thể hóa phát biểu của định lý và
trước khi nhân xác thực hạng tử chứng minh.

```mermaid
flowchart LR
    A["Phát biểu định lý<br/>AST đã được cụ thể hóa"] --> B["Bộ điều phối tìm kiếm chứng minh"]
    B --> C["Runtime DSL chiến thuật"]
    C --> D{"Đầu ra chiến thuật"}
    D -->|một mục tiêu con| B
    D -->|nhiều mục tiêu con| B
    D -->|đã đóng| E["Giá trị CoreTerm"]
    E --> F["Xác thực bởi nhân"]
    F --> G["Định lý được chấp nhận"]
```

Runtime chiến thuật cung cấp cho mỗi chiến thuật:

- **Goal (Mục tiêu).** Nghĩa vụ chứng minh hiện tại: một `Proposition` cùng một
  danh sách các giả thiết `Hypothesis`.
- **Context (Ngữ cảnh).** Thông tin phạm vi — các tham số kiểu trong phạm vi,
  các vị từ phản xạ khả dụng, các tiên đề framework có thể liệt kê.
- **Cache (Bộ nhớ đệm).** Bảng ghi nhớ cho các mục tiêu con đã được chứng minh trước đó
  (có phạm vi gắn với lượt tìm kiếm chứng minh này).

Chiến thuật trả về một trong bốn kết quả:

| Kết quả       | Ngữ nghĩa                                                      |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | Chiến thuật đã tìm thấy chứng minh. `ct` là một `CoreTerm` mà nhân sẽ xác thực. |
| `Subgoals(g)` | Chiến thuật đã phân rã mục tiêu thành không hoặc nhiều mục tiêu con. |
| `Unknown`     | Chiến thuật không áp dụng cho mục tiêu này. Hãy thử chiến thuật tiếp theo. |
| `Failed(r)`   | Chiến thuật áp dụng được nhưng không thể tiếp tục. `r` là thông báo chẩn đoán. |

---

## 2. Viết một chiến thuật {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspect; emit Subgoals or Closed
}
```

`meta fn` đánh dấu hàm là một siêu chương trình tầng 1. `@tactic`
đăng ký nó với bộ điều phối tìm kiếm chứng minh để nó có thể
được gọi theo tên trong `proof by my_tactic`.

### 2.1 Nội quan mục tiêu {#2-1-goal-introspection}

Một `Goal` có ba trường truy cập:

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// The proposition to be proved.
    proposition: TacticProp,
    /// Local hypotheses in scope, keyed by name.
    hypotheses:  List<Hypothesis>,
    /// An optional display hint used by the interactive mode.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Khối mã này từng không khớp với thư viện ở mọi trường"}
Trước đây nó ghi là `prop: Proposition`, `hyps: List<Hypothesis>` và
`scope: ScopeInfo`. Tên được khai báo thực tế là `proposition`, `hypotheses`
và `label`; kiểu được khai báo là `TacticProp` (một newtype bọc `Int`,
không phải kiểu tổng `Proposition` phong phú mô tả bên dưới); và **`ScopeInfo` không được
khai báo ở bất kỳ đâu** — cả trong `core/` lẫn trên trang này — nên người đọc
chép khối mã đó sẽ gặp một trường tham chiếu tới một kiểu không tồn tại.
Tương tự, `Hypothesis` có hai trường (`name`, `hyp`), không phải ba, và
không có `HypSource`.

Kiểu tổng `Proposition` hiển thị ở khối tiếp theo là một PHÁC THẢO THIẾT KẾ cho một
góc nhìn mệnh đề phong phú hơn, chứ không phải kiểu mà `Goal` hiện đang mang. Hãy đọc nó
như hình dáng mà DSL đang hướng tới; `TacticProp` mới là thứ một chiến thuật
nhận được hiện nay.
:::

`Proposition` là một góc nhìn phân biệt biến thể trên `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositional equality
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // escape hatch
```

`@quote` nâng một biểu thức Verum lên thành một `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` dựng một `CoreTerm` đại diện cho `expr` với các
phép nội suy `?{…}` được thay thế vào. `prop_eq` là một hàm trợ giúp của stdlib
cho đẳng thức cấu trúc trên các Proposition.

### 2.2 Phát mục tiêu con {#2-2-subgoal-emission}

Các chiến thuật cấu trúc phân rã mục tiêu:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Danh sách mục tiêu con được bộ điều phối tiếp nhận; mỗi mục tiêu con sau đó
được chứng minh bởi phần còn lại của kịch bản chiến thuật.

### 2.3 Kết hợp chiến thuật {#2-3-composition}

Các chiến thuật kết hợp thông qua các bộ tổ hợp (combinators):

```verum
// Try each tactic in turn; first success wins.
proof by first(refl_if_identical, split_conjunction, smt)

// Apply first, then apply second to each resulting subgoal.
proof by split_conjunction; auto

// Apply until no further progress.
proof by repeat(split_conjunction)

// Apply at most N times.
proof by repeat(n: 5, simp)
```

Bản thân các bộ tổ hợp cũng là chiến thuật. Tập tích hợp sẵn
(xem [Chứng minh](./proofs.md) §"Combinators") có thể được mở rộng.

### 2.4 Viết lại {#2-4-rewriting}

Một chiến thuật viết lại áp dụng một bổ đề như phép viết lại từ trái sang phải:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Look up the lemma's statement.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Expect it to be an equality l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Find occurrences of lhs in the goal; replace with rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nothing to rewrite
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Chiến thuật tích hợp sẵn `rewrite` của Verum là một chuyên biệt hóa của mẫu này;
các biến thể do người dùng định nghĩa (một chiều, độ sâu giới hạn,
có điều kiện) tuân theo cùng công thức.

---

## 3. Bộ tổ hợp chiến thuật: đại số {#3-tactic-combinators-the-algebra}

Bộ điều phối xem các chiến thuật như các giá trị kiểu `Tactic` với một
đại số nhỏ:

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

Có mười hai quy luật ngữ nghĩa. Chúng được liệt kê một lần tại
[danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
vốn được sinh từ `crates/verum_smt/src/tactic_laws.rs` — nguồn chân lý duy nhất
mà bộ đơn giản hóa, CLI `verum tactic laws` và
`verum_verification::tactic_combinator` đều đọc từ đó.

Hai điểm quan trọng khi đọc một chiến thuật ở đây:

- Phần tử đơn vị là **`skip`**, không phải `ok`. `skip` là
  lần lặp 0 lần của phép đơn giản hóa đồng nhất.
- Phép kết hợp tuần tự và `orelse` mỗi phép tạo thành một vị nhóm (monoid): `;` với
  đơn vị `skip`, `||` với đơn vị `fail`. Chính điều đó cho phép
  bộ điều phối đưa các tiền tố chung ra ngoài và làm phẳng các chuỗi lựa chọn luân phiên.

`tactic_laws::normalize()` là một phép viết lại điểm bất động áp dụng mọi quy luật
trong `SIMPLIFIER_APPLIES`, và mọi chiến thuật người dùng đều được chuẩn hóa qua nó
tại thời điểm biên dịch — vì vậy thứ chạy thực tế là dạng chuẩn tắc, chứ không phải
thứ bạn đã viết.

---

## 4. Các chiến thuật trong thư viện chuẩn {#4-stdlib-tactics}

Thư viện chuẩn đi kèm một số họ chiến thuật. Tất cả đều nằm trong
`core.proof.tactics`:

| Họ                | Tệp                         | Mục đích                                      |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Mỗi tệp có thể được rà soát độc lập. Các chiến thuật do người dùng viết nằm
trong các cog người dùng; các chiến thuật xứng đáng trở thành "chuẩn" sẽ đi qua
quy trình RFC của thư viện chuẩn.

---

## 5. Chiến thuật nhận biết tiên đề framework {#5-framework-axiom-aware-tactics}

Một chiến thuật có thể viện dẫn một tiên đề `@framework` làm bước đóng của nó:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emits the Baez-Dolan theorem as an asserted axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Thuộc tính `@framework` trên một chiến thuật được **kế thừa** bởi mọi
định lý mà chiến thuật đó đóng lại — tức là bất kỳ định lý nào kết thúc bằng
`proof by g2_symmetry` đều mang phụ thuộc framework `baez_dolan` trong
chứng chỉ của nó. `verum audit --framework-axioms --cone <mod>`
sẽ tự động thu thập thông tin đó.

Xem [Tiên đề framework](./framework-axioms.md) để hiểu mô hình tin cậy.


---

## 6. Chẩn đoán {#6-diagnostics}

### 6.1 Chẩn đoán lỗi chiến thuật {#6-1-tactic-failure-diagnostic}

Khi `Failed(reason)` lan truyền lên cấp cao nhất, lỗi biên dịch sẽ
bao gồm chiến thuật bị lỗi cùng mục tiêu phần dư của nó:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

Phần "các chiến thuật tiếp theo được đề xuất" là các heuristic từ
`tactic_heuristics.rs`; chúng không được đảm bảo sẽ đóng được
mục tiêu — chúng là điểm khởi đầu cho người dùng.

### 6.2 Đo lường từ xa {#6-2-telemetry}

`verum smt-stats --tactics` phân tích chi tiết mức độ sử dụng theo từng chiến thuật:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Hữu ích để quyết định chiến thuật nào xứng đáng được đầu tư tối ưu hóa hoặc
để nhận ra khi nào mức sử dụng một chiến thuật mới cho thấy sự phổ biến rộng rãi.

---

## 7. Mở rộng bộ điều phối {#7-extending-the-orchestrator}

Với những trường hợp hiếm khi một `@tactic meta fn` đơn lẻ là chưa đủ
(ví dụ: tìm kiếm nhiều bước có phối hợp cần quay lui), bạn có thể
đăng ký một **trình cung cấp chiến thuật (tactic provider)** — một siêu hàm tầng 1
dùng để đăng ký nhiều chiến thuật tại thời điểm biên dịch:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Trình cung cấp chạy trong pha khởi tạo tìm kiếm chứng minh và các đăng ký
của nó khả dụng đối với các kịch bản chiến thuật tiếp theo.
Xem [Siêu lập trình → phân tầng](../language/meta/staging.md) để biết
ngữ nghĩa phân tầng.

---

## 8. Kiểm thử chiến thuật {#8-testing-tactics}

Các chiến thuật có thể được kiểm thử giống như mọi mã Verum khác:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Các bài kiểm thử chiến thuật chạy ở tầng 1 (thực thi siêu lập trình) qua `verum test
--meta`; chúng không tạo ra tệp nhị phân thời gian chạy.

---

## 9. Phản mẫu (Anti-patterns) {#9-anti-patterns}

Năm mẫu cần tránh khi viết chiến thuật.

:::caution{title="Hiện chưa có linter nào gắn cờ các mẫu này"}
Không có thành phần nào trong `verum_smt` hay
`verum_verification` kiểm tra cây chiến thuật để tìm các hình dạng này, và `W501`
không nằm trong bất kỳ sổ đăng ký mã lỗi nào. Mọi lần xuất hiện của chuỗi đó trong
trình biên dịch chỉ là chú thích tài liệu trong một tệp, và nó đặt tên cho
cảnh báo dự phòng soft-fail — một chẩn đoán hoàn toàn khác:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Hãy đọc danh sách này như hướng dẫn viết mã, chứ không phải thứ trình biên dịch
sẽ tự động bắt giúp bạn.
:::

1. **`repeat` không giới hạn mà thiếu kiểm tra tiến triển** — `repeat(smt)`
   có thể lặp vô hạn trên các mục tiêu chưa biết. Luôn giới hạn bằng
   `repeat(n: 10, smt)` hoặc dùng `try(repeat(smt))`.
2. **Chiến thuật phụ thuộc vào tên giả thiết tuyệt đối** — người dùng
   đổi tên giả thiết; chiến thuật hỏng âm thầm. Hãy dùng
   `hyps.find(|h| h.ty == expected_ty)` để thay thế.
3. **Tác dụng phụ từ `@tactic meta fn`** — siêu hàm về mặt định nghĩa phải
   thuần khiết; mọi phép I/O hay đột biến trạng thái đều là vi phạm phân tầng.
   Trình kiểm tra phân tầng sẽ từ chối thân chiến thuật không thuần khiết.
4. **Chiến thuật không có chẩn đoán khi trả về `Failed`** — luôn kèm theo một
   chuỗi lý do; chỉ ghi "failed" không giúp ích gì.
5. **Thuộc tính `@framework` thiếu trích dẫn nguồn** — trích dẫn rỗng
   đồng nghĩa ranh giới tin cậy không thể liệt kê được; `verum audit`
   sẽ gắn cờ đây là lỗi hồi quy.

---

## 10. Các phần tử gốc siêu lập trình {#10-meta-programming-primitives}

Ba biến thể biểu thức chiến thuật siêu lập trình tạo nên nền tảng
thời điểm biên dịch cho việc sinh kịch bản chứng minh kiểu Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Không có dạng viết tắt dấu huyền: `` `(auto; simp) `` không phải là một token mà
bộ phân tích từ vựng nhận biết, và `quote { … }` là dạng được văn phạm định nghĩa
và `core/` sử dụng trong 105 tệp.

`Quote(t)` trả về một giá trị hạng nhất đại diện cho `t`
*mà không* thực thi nó. Tay nắm này có thể được truyền làm đối số cho một
chiến thuật do người dùng định nghĩa, kết hợp với các tay nắm khác, hoặc
được gọi sau đó thông qua `Unquote`. Khi biên dịch, nút Quote biên dịch thành
bộ tổ hợp `skip_strategy()` — các tác dụng phụ của chiến thuật bên trong không
kích hoạt cho đến khi một `Unquote` tương ứng chạy.

Hợp đồng ngữ nghĩa: `Quote(t)` trơ đối với `t`. Bộ giải không quan sát thấy
các tác dụng của `t` cho tới khi `Unquote` diễn ra.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` ghép chiến thuật bên trong vào ngữ cảnh chứng minh hiện tại
và thực thi nó. Bất biến khứ hồi `Unquote(Quote(t)) ≡ t` được cưỡng chế về mặt
cấu trúc — `compile_tactic` khớp mẫu `Unquote(Quote(_))` và lược bỏ lớp bọc
trung gian, tạo ra đầu ra ở tầng bộ tổ hợp giống hệt việc biên dịch trực tiếp `t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` chụp lại ảnh chụp nhanh biểu thức của mục tiêu hiện tại
và trả về một tay nắm để các siêu chiến thuật có thể giải cấu trúc, nội quan,
hoặc truyền cho một siêu chiến thuật khác. Các chiến thuật tiếp theo làm thay đổi
mục tiêu sẽ không cập nhật ngược lại ảnh chụp nhanh đó — nó là một giá trị,
không phải một góc nhìn động.

---

## 11. Các quy luật đại số và chuẩn hóa {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` cung cấp các quy luật đại số mà mọi
bộ tổ hợp đều tuân theo + một bộ đơn giản hóa điểm bất động `normalize()`
được dẫn qua `compile_tactic` trên đường dẫn nóng.
Mọi chiến thuật đã biên dịch đều ở dạng chuẩn tắc tại thời điểm nó
tới được bộ thực thi.

### 11.1 Các quy luật {#11-1-the-laws}

| Quy luật | Phát biểu |
|-----|-----------|
| L1 Phần tử đơn vị trái của AndThen  | `skip ; t ≡ t` |
| L2 Phần tử đơn vị phải của AndThen | `t ; skip ≡ t` |
| L3 Tính kết hợp của AndThen  | `(a;b);c ≡ a;(b;c)` (dạng chuẩn tắc: kết hợp phải) |
| L4 Phần tử đơn vị trái của OrElse   | `fail \| t ≡ t` |
| L5 Phần tử đơn vị phải của OrElse  | `t \| fail ≡ t` |
| L7 Mở rộng lặp 0 lần     | `Repeat(t, 0) ≡ skip` |
| L8 Mở rộng lặp 1 lần      | `Repeat(t, 1) ≡ t` |
| L9 Tính lũy đẳng của OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Không** áp dụng: `t ; t ≡ t`. Các tác dụng phụ lên vết bộ giải có thể
khác nhau ở mỗi lần gọi, nên tính lũy đẳng của AndThen không an toàn. L9
chỉ áp dụng cho các lá Single nơi lần gọi thứ hai không bao giờ có thể chạy trên
thực tế (OrElse đoản mạch khi thành công).

### 11.2 Vì sao chuẩn hóa lại quan trọng {#11-2-why-normalization-matters}

Một chiến thuật do người dùng viết `Seq(GoalIntro, body)` trước bản vá sẽ
biên dịch thành `AndThen(skip, body)` và bộ thực thi điều phối một bước `skip`
không tác dụng trước `body`. Khi đã nối kết `normalize`, mọi đầu ra biên dịch
đều được kết hợp phải với các phần tử đơn vị `skip`/`fail` đã bị loại bỏ —
hình dạng mà bộ thực thi nhìn thấy chính là hình dạng mà người dùng đã viết.

### 11.3 Các phần tử đơn vị {#11-3-identity-elements}

  * `skip()` — Repeat 0 lần của Simplify (thành công, không tác dụng phụ)
  * `fail()` — `Single(Custom("fail"))` (luôn thất bại)

`skip` và `fail` cố ý có hình dạng khác nhau vì chúng là các phần tử hấp thụ
cho những vị nhóm *khác nhau* (tương ứng là AndThen và OrElse).

---

## 12. Bố cục thư viện chiến thuật chuẩn {#12-stdlib-tactic-library-layout}

Thư viện chiến thuật chuẩn được tổ chức thành bảy tệp theo chủ đề
bên dưới `core.proof.tactics`:

| Tệp | Chiến thuật | Số lượng |
|------|---------|-------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Tổng cộng: 51 chiến thuật được khai báo. `mount core.proof.tactics.*`
nạp toàn bộ thư viện; dạng theo chủ đề `mount
core.proof.tactics.arithmetic.*` là cách dùng chuẩn mực khi bạn chỉ muốn
một tập con.

---

## 13. Sổ đăng ký gói chiến thuật {#13-tactic-package-registry}

Sổ đăng ký gói chiến thuật ở cấp cog liên kết tên chiến thuật tại
tầng phụ thuộc thay vì tầng nội tại (intrinsic). Bốn nhóm đối tượng sử dụng:

  1. **thư viện chuẩn** (phạm vi `Stdlib`) — `core.proof.tactics.*`
  2. **dự án người dùng** (phạm vi `Project`) — các khai báo `@tactic` cục bộ
  3. **các cog được nhập** (phạm vi `ImportedCog`) — các gói chiến thuật bên thứ ba
  4. **verify CLI** — tra cứu tên cho mọi tham chiếu DSL

### 13.1 Che khuất tên (Shadowing) {#13-1-shadowing}

Thứ tự tra cứu:

```
Project > ImportedCog (registration order) > Stdlib
```

Khớp đầu tiên sẽ thắng. Một chiến thuật cục bộ của dự án luôn che khuất
chiến thuật của thư viện chuẩn hoặc của cog được nhập có cùng tên. Việc che khuất
mang tính tường minh chứ không ngẫu nhiên — hai cog được nhập cùng định nghĩa
`auto` không tranh chấp nhau; cog được đăng ký trước thắng một cách tất định.

### 13.2 Đăng ký trùng lặp {#13-2-duplicate-registration}

Đăng ký cùng một cặp `(package, name)` hai lần sẽ thất bại với mã lỗi
`E701 duplicate_tactic_registration`. Đăng ký một gói dưới hai phạm vi
khác nhau (ví dụ một lần là `Project`, một lần là `Stdlib`) sẽ thất bại với
`E702 package_scope_conflict` — thường là lỗi gộp tệp kê khai.

---

## 14. Các điểm mở rộng {#14-extension-points}

- **Gói chiến thuật qua tệp kê khai cog**: `cog add @math/ring-proofs`
  tự động nối kết một gói chiến thuật được nhập vào phạm vi `ImportedCog`.
- **Tổng hợp chiến thuật dẫn dắt bởi SyGuS**: chiến lược `synthesize`
  mở rộng từ tổng hợp thân hàm sang đề xuất toàn bộ tổ hợp chiến thuật.
- **Quote/unquote cho các kiểu phụ thuộc**: cơ chế trích dẫn hiện tại hỗ trợ
  mệnh đề và hạng tử bậc nhất; trích dẫn phong phú hơn cho các hạng tử
  Π / Σ / Path là phần mở rộng tự nhiên tiếp theo.
- **Phân tích hiệu năng chiến thuật**: biểu đồ ngọn lửa theo từng chiến thuật từ một
  lần chạy chứng minh, xác định chiến thuật nào chiếm phần lớn thời gian tìm kiếm chứng minh.

---

## 11. Xem thêm {#11-see-also}

- [Chứng minh](./proofs.md) — tài liệu tham chiếu chiến thuật tích hợp sẵn.
- [Nhân tin cậy](./trusted-kernel.md) — sản phẩm cuối cùng mà mọi chiến thuật tạo ra.
- [Tiên đề framework](./framework-axioms.md) — hệ thống thẻ tin cậy mà chiến thuật kế thừa.
- [Siêu lập trình](../language/meta/overview.md) — mô hình thực thi tầng 1 vận hành các chiến thuật.
- [Tham chiếu → chiến thuật](../reference/tactics.md) — tham chiếu cú pháp cho các khối `proof by …`.