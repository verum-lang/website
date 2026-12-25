---
sidebar_position: 30
title: "Các cổng an toàn trong xác thực chứng minh"
description: "Tài liệu Verum: Các cổng an toàn trong xác thực chứng minh."
locale: "vi"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/vi/docs/verification/soundness-gates"
---

# Các cổng an toàn trong xác thực chứng minh {#soundness-gates-in-proof-validation}

Trình xác thực chứng minh
(`verum_verification::proof_validator`) nằm giữa các hạng tử chứng minh
do người dùng cung cấp và nhân chứng minh. Nhiệm vụ của nó là biến mọi đường đi
"tin tưởng người dùng" thành một cổng kiểm chứng tường minh: hoặc chấp nhận
chứng minh vì một lý do xác đáng, hoặc từ chối nó kèm thông báo chẩn đoán.
Trang này liệt kê các cổng an toàn (soundness gates) bảo vệ từng quy tắc chứng minh,
điều gì xảy ra khi cổng kích hoạt, và cách mở rộng tập cổng khi bổ sung
một quy tắc mới.

:::note{title="Hai tầng cổng tách biệt"}
Các cổng được ghi nhận ở đây là **các cổng của `proof_validator`** —
trình kiểm tra cây chứng minh cấp cao chịu trách nhiệm cụ thể hóa các chiến thuật
do người dùng viết cùng chứng minh có cấu trúc thành các hạng tử có thể kiểm tra bởi nhân.

Còn có một tầng cổng an toàn **thứ hai** bên trong chính nhân tin cậy
(`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): bốn bản sửa lỗi DEFECT
(tính đầy đủ η, tràn vũ trụ, `whnf` giới hạn nhiên liệu, kiểu được khẳng định là một kiểu),
cổng `Neutral::NStuck` App của biểu thức không phải hàm, và hợp đồng đồng thuận tuyệt đối
được thực thi bởi
[kiểm tra vi sai ba nhân](../architecture/three-kernel-differential.md).
Một lỗi ở bất kỳ tầng nào đều bị phát hiện độc lập — hai tầng cùng nhau
triển khai toàn bộ đường ống an toàn.
:::

Quy tắc kiến trúc xuyên suốt mọi cổng đều giống nhau: **trình xác thực
không bao giờ thúc đẩy trạng thái từ một hạng tử chứng minh trừ phi hạng tử đó
tương ứng về mặt cấu trúc với mục tiêu mà nó tuyên bố giải phóng**.
Sự tương đồng cú pháp không phải là chứng minh cho thuộc tính toán học;
hình dạng giống nhau dưới một toán tử sai không phải là đẳng thức.

## Danh mục các cổng {#catalogue-of-gates}

### `apply` — quy tắc suy diễn do người dùng định nghĩa {#apply-user-defined-inference-rules}

Đường dẫn: `validate_apply` → `apply_inference_rule` → nhánh catch-all.

Nhánh catch-all định tuyến qua `lookup_registered_rule`, đọc từ
`self.inference_rules` được điền thông qua
`register_inference_rule(name, premises, conclusion)`. **Không có cơ chế dự phòng**
để "tin tưởng người dùng" khi tên quy tắc không xác định:
cổng trả về
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
kèm gợi ý chỉ tới `register_inference_rule` như biện pháp khắc phục.

Kiểm tra số lượng đối số diễn ra tại cùng cổng đó: người dùng phải cung cấp đúng
số lượng tiền đề mà lược đồ quy tắc khai báo, nếu không sẽ báo
`"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — các quy tắc lượng từ {#forallelim-existsintro-quantifier-rules}

Đường dẫn: `apply_inference_rule` → các nhánh `"forall_elim" | "univ_elim"` và
`"exists_intro" | "exist_intro"`.

Cổng `forall_elim` yêu cầu `premises[0]` về mặt cú pháp phải là
`ExprKind::Forall { .. }`. Cổng `exists_intro` yêu cầu kết luận kỳ vọng
về mặt cú pháp phải là `ExprKind::Exists { .. }`. Nếu thiếu các cổng này,
cả hai quy tắc đều chấp nhận bất kỳ tiền đề + bất kỳ kết luận kỳ vọng nào,
lặp lại lỗ hổng an toàn của nhánh catch-all.

Khớp bậc cao đầy đủ (xác minh `expected = body[x := t]` với một `t` nào đó)
được theo dõi riêng; các cổng hình dạng hiện tại bắt được lỗi sử dụng phổ biến
khi áp dụng các quy tắc này cho các hạng tử không có lượng từ.

### `Hypothesis { id, formula }` — tham chiếu một giả thiết {#hypothesis-id-formula-referencing-a-hypothesis}

Đường dẫn: `validate_hypothesis`.

Ba cổng sẽ kích hoạt:

1. **Kiểm tra hợp lý**: `formula == expected` (công thức của người dùng khớp với
   khẳng định).
2. **Tham chiếu**: `h{id}` nằm trong phạm vi.
3. **Nội dung**: giả thiết tại `h{id}` thực sự mang `formula` làm mệnh đề của nó.
   Nếu không có cổng này, một giả thiết `h0 : P` có thể bị người dùng gán nhãn lại
   thành chứng minh cho `Q` bất cứ khi nào `Q == expected` về mặt cú pháp.

Không khớp ở (3) trả về
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — thay thế thông qua đẳng thức {#rewrite-hypothesis-substitution-via-equality}

Đường dẫn: `try_rewrite` (proof_search) và `try_rewrite_at`.

Giả thiết được đặt tên được phân giải thông qua `find_hypothesis_index`.
Giả thiết sau phân giải về mặt cấu trúc phải là một `Binary { op: Eq, .. }`;
nếu không, cổng trả về
`"rewrite: hypothesis '<name>' is not an equality"`. Không có phương án dự phòng
quét tìm đẳng thức đầu tiên bất kể tên — lựa chọn giả thiết của người dùng được tôn trọng,
bao gồm cả thông báo chẩn đoán khi lựa chọn đó sai.

Bộ duyệt đệ quy `try_rewrite_once` bao phủ toàn bộ hình dạng `ExprKind` —
Call, MethodCall, Field, TupleIndex, Index, Tuple, Array,
Cast, Pipeline, NullCoalesce, Try — nhờ đó việc khớp hạng tử con đi sâu vào
các lời gọi hàm và hằng có cấu trúc, chứ không chỉ các cây số học / Boolean.

### `Exact { term }` — giải phóng bằng cách trưng ra hạng tử {#exact-term-discharging-by-exhibition}

Đường dẫn: `apply_exact` (tactic_evaluation).

Chỉ giải phóng mục tiêu khi hạng tử thỏa mãn một trong hai điều kiện:

1. Một `Path` có tên phân giải tới một giả thiết có mệnh đề
   bằng nhau về mặt cấu trúc với mục tiêu — dạng `exact h` chuẩn tắc.
2. Chính biểu thức mục tiêu đó, bằng sự tương đương cấu trúc (bao gồm
   hằng `true ⊢ true`, đẳng thức phản xạ, và phát biểu lại nguyên văn mục tiêu).

Bất kỳ trường hợp nào khác đều trả về `TacticError::Failed` nêu rõ hình dạng hạng tử
chứng minh và mục tiêu mà nó không giải phóng được.

### `Commutativity { left, right }` — phương trình đại số {#commutativity-left-right-algebraic-equation}

Đường dẫn: `validate_commutativity` → `is_commutative_pair`.

Toán tử phải nằm trong danh sách cho phép gồm các toán tử có tính giao hoán về mặt toán học:
`Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Bất kỳ toán tử nào khác (đáng chú ý là `Sub`, `Div`, `Imply`, `Lt`,
`Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`) đều trả về `false` từ bộ khớp cấu trúc
ngay cả khi các toán hạng bị hoán đổi về mặt cú pháp.
Nếu không có cổng này, các chứng minh "giao hoán" cho `5 - 3 = 3 - 5` đã từng
được chấp nhận.

Nhánh `Call` của `is_commutative_pair` luôn trả về `false` vô điều kiện —
các hàm tùy ý do người dùng định nghĩa không được trình xác thực giả định là giao hoán.
Việc đăng ký các hàm giao hoán cụ thể là một phần mở rộng trong tương lai.

### `QuickExplain { unsat_core, explanation }` — kết luận lõi không thỏa được {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Đường dẫn: `validate_quick_explain`.

Ngữ nghĩa của QuickExplain: phép hội của `unsat_core` không thỏa được,
nên quy tắc kết luận `False`. Kết luận là hằng `false` bất kể kích thước lõi.
Trước khi sửa lỗi, chỉ nhánh lõi rỗng mới kiểm tra `expected == False`; nhánh không rỗng
lọt qua để được chấp nhận vô điều kiện, nên người dùng có thể cung cấp một danh sách
lõi không thỏa được bất kỳ và khẳng định các mệnh đề tùy ý.

Sau khi sửa lỗi, cổng thống nhất: `expr_eq(make_false(), expected)` cho cả
lõi rỗng lẫn lõi không rỗng. Sự không khớp trả về một thông báo chẩn đoán nêu kích thước
lõi và điều người dùng đã khẳng định.

Tính an toàn đầy đủ của lõi không thỏa được — kiểm tra lại phép hội bằng SMT
để xác nhận nó thực sự không thỏa được — được theo dõi riêng.

### `ApplyDef { def_proof, original, name }` — bung định nghĩa {#applydef-defproof-original-name-definition-unfolding}

Đường dẫn: `validate_apply_def`.

Ngữ nghĩa của quy tắc là "bung định nghĩa `name` trong `original`
để thu được `expected`." Cổng yêu cầu `def_proof.conclusion()` phải là
`Binary { op: Eq, .. }` — hình dạng của một đẳng thức định nghĩa `name == body`.
Nếu không có cổng này, người dùng có thể ghép bất kỳ chứng minh nào của `expected` với
các khẳng định `original`/`name` tùy ý; trước khi sửa lỗi, `def_proof` có thể
kết luận bất cứ điều gì miễn là nó bằng `expected`.

Tính an toàn đầy đủ của `apply_def` — xác minh
`expected = original[name := body]` — đòi hỏi bộ máy phép thế
và được theo dõi riêng. Cổng hình dạng bắt được lỗi lạm dụng phổ biến nhất:
một `def_proof` thậm chí không phải là đẳng thức định nghĩa.

### `SkHack { formula, skolemized }` — hình dạng tiền đề Skolem hóa {#skhack-formula-skolemized-skolemization-premise-shape}

Đường dẫn: `validate_sk_hack`.

Skolem hóa là phép biến đổi `∃x. P(x) → P(f(free_vars))`.
Cổng yêu cầu `formula.kind` phải là `ExprKind::Exists { .. }` —
nếu không, SkHack đang được áp dụng cho một công thức không phải tồn tại
và quy tắc không thể kích hoạt một cách an toàn. Trước khi sửa lỗi, tham số
`formula` bị ràng buộc vào `_` và bị bỏ qua hoàn toàn, nên người dùng có thể Skolem hóa
bất kỳ hạng tử nào (hằng `true`, biểu thức số học, bất cứ thứ gì) miễn là
`skolemized == expected` khớp về mặt cú pháp.

Tính an toàn đầy đủ của Skolem hóa — xác minh
`skolemized = body[x := f(free_vars)]` với một `f` mới nào đó —
đòi hỏi phép thế bậc cao và được theo dõi riêng. Cổng hình dạng bao phủ
lỗi lạm dụng phổ biến nhất: áp dụng SkHack cho một công thức hoàn toàn không có
lượng từ tồn tại.


### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — viết lại lượng từ {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Đường dẫn: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Mỗi quy tắc có một điều kiện tiên quyết về cấu trúc trên công thức đầu vào của nó:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` yêu cầu đầu vào phải là một
  `Binary { left, right, .. }` trong đó ít nhất một toán hạng là một
  lượng từ. Nếu không thì không có gì để kéo ra ngoài.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` yêu cầu một lượng từ
  có thân là một `Binary { .. }`. Nếu không thì không có cấu trúc bên trong nào
  để đẩy lượng từ vào.
- **ElimUnusedVars**: `∀x.P → P` (khi x ∉ FV(P)) yêu cầu đầu vào phải là
  một lượng từ. Các công thức không có lượng từ không có gì để loại bỏ.

Trước khi sửa lỗi, cả ba trình xác thực đều ràng buộc tham số `_formula` vào `_`
và bỏ qua hoàn toàn; chỉ có `result == expected` được kiểm tra. Người dùng có thể
áp dụng bất kỳ phép "viết lại" nào trong số này cho một hằng `true` và quy tắc vẫn thông qua.
Sau khi sửa lỗi, mỗi quy tắc từ chối các đầu vào sai hình dạng kèm thông báo chẩn đoán
nêu rõ công thức đã trượt kiểm tra hình dạng. Các kiểm tra biến tự do / tính tươi mới đầy đủ
được theo dõi riêng.

### `IffOEq { iff_proof, left, right }` — tương đương hai chiều sang đẳng thức có hướng {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Đường dẫn: `validate_iff_oeq`.

Sau khi xác thực `iff_proof` bên trong và kiểm tra hình dạng khẳng định
`(left = right) == expected`, cổng xác minh rằng
`iff_proof.conclusion()` về mặt cấu trúc là `Binary { op: Iff | Eq,
left: l, right: r }` với `l == left` và `r == right`. Nếu không có cổng này,
người dùng có thể ghép một chứng minh iff của `P <=> Q` với một khẳng định
`A = B` cho các `A`, `B` không liên quan — trước khi sửa lỗi, sự không khớp vẫn được
chấp nhận vì iff-proof tự nó hợp lệ bên trong và `(A = B) == expected` khớp nhau.

Tính đối xứng KHÔNG được suy diễn âm thầm: `B <=> A` không thỏa mãn một
khẳng định `A = B` dù phép bằng có tính giao hoán, vì cổng kiểm tra hình dạng
cấu trúc thay vì tương đương ngữ nghĩa — tính đối xứng tường minh phải đến từ
một bước chứng minh riêng biệt.

### `Distributivity { formula }` — phương trình đại số {#distributivity-formula-algebraic-equation}

Đường dẫn: `validate_distributivity` → `is_distributivity_shape`.

Công thức phải khớp về mặt cấu trúc với một trong các hình dạng phân phối chuẩn tắc
cho một trong các cặp toán tử (ngoài, trong) được công nhận:

| Ngoài    | Trong    | Miền     |
|----------|----------|------------|
| `Mul`    | `Add`    | số học |
| `And`    | `Or`     | logic    |
| `Or`     | `And`    | logic, đối ngẫu |
| `BitAnd` | `BitOr`  | theo bit    |
| `BitOr`  | `BitAnd` | theo bit, đối ngẫu |

Kiểm tra cả hai chiều: phân phối trái
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` và phân phối phải
`(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`.
Phép so sánh biểu thức con dùng `expr_eq`, nên các biểu thức con tùy ý đều hoạt động —
quy tắc mang tính cấu trúc, không phải khớp hằng nguyên văn. Một công thức như
`BoolLit(true)` không khớp bất kỳ hình dạng nào và bị từ chối.

### Điều kiện của quy tắc viết lại — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Đường dẫn: `validate_rewrite_rule_application` → với từng
`rule.conditions[i]`: `discharge_rewrite_condition`.

Một phép viết lại có điều kiện (ví dụ `safe_div(a, b) → a / b` đòi hỏi
`b ≠ 0`) chỉ an toàn khi từng điều kiện đã cụ thể hóa đều đúng.
Cổng chấp nhận đúng bốn hình dạng:

1. Hằng `true`.
2. Đẳng thức phản xạ `x == x`.
3. Điều kiện khớp với một tiên đề đã đăng ký.
4. Điều kiện khớp với một giả thiết hiện có trong phạm vi.

Bất kỳ trường hợp nào khác đều trả về
`ValidationError::RewriteError { "unverified condition" }`
nêu tên điều kiện. Không có sự chấp nhận âm thầm — nếu thiếu một trong các
khớp cấu trúc này, phép viết lại bị từ chối kèm gợi ý khắc phục chỉ tới
`register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — dịch các giả thiết {#recheckwithsmt-translating-hypotheses}

Đường dẫn: `recheck_with_smt`.

Mỗi giả thiết trong phạm vi được dịch sang một biểu thức SMT thông qua bộ dịch
dùng chung và được khẳng định trên bộ giải. Các giả thiết không dịch được trọn vẹn
sẽ bị bỏ qua (an toàn bảo thủ — vận hành mà không có giả thiết đó thay vì khẳng định
chân lý rỗng tuếch). Trước khi sửa lỗi, vòng lặp ràng buộc một `Bool::new_const(name)` mới
và khẳng định **chính biến đó**, vứt bỏ hoàn toàn mệnh đề của giả thiết.
Bộ giải nhìn thấy mọi giả thiết như `h0 := true` bất kể nội dung; các lần kiểm tra lại
đáng lẽ phải tìm ra phản ví dụ lại âm thầm thông qua.

### `recheck_with_smt` — theo dõi sort cho các biến tự do {#recheckwithsmt-sort-tracking-for-free-variables}

Đường dẫn: `interpolation::quantifier_eliminate`.

Duyệt AST của công thức thông qua
`collect_typed_variables_from_bool` để thu thập sort thực tế của từng biến
(Int, Bool, Real, Bool, …). Việc khởi tạo biến ràng buộc dùng
`Dynamic::fresh_const(name, &sort)` để lượng từ tồn tại ràng buộc đúng các hằng SMT
xuất hiện tự do trong thân. Trước khi sửa lỗi, mọi biến đều mặc định là Bool,
khiến chiến thuật QE vận hành trên một lượng từ rỗng (SMT phân biệt các hằng theo
cả tên VÀ sort, nên `Bool::new_const("x")` không ràng buộc được một `Int::new_const("x")` tự do).

## Ngữ cảnh giả thiết {#hypothesis-context}

`HypothesisContext::iter_propositions` duyệt mọi giả thiết trong
mọi phạm vi, cung cấp cho mã kiểm tra tính an toàn một cách thức O(n) để
nhận biết một mệnh đề đích hiện đang được giả định bất kể nó được ràng buộc
dưới tên nào. Được dùng bởi `discharge_rewrite_condition` và bởi các cổng đặc biệt
cần nhận biết một điều kiện đã cụ thể hóa như đã có sẵn trong ngữ cảnh.

## Giả thiết kiểu Bool {#bool-typed-hypotheses}

Công cụ tìm kiếm chứng minh mang một sổ đăng ký được điền từ bên ngoài
`bool_typed_hypotheses: HashSet<Text>`. Bên gọi đăng ký một giả thiết là Bool
thông qua `register_bool_hypothesis(name)`. Khi luồng `cases_on h` gặp một
giả thiết dạng `Path` có tên nằm trong tập này, nó tách thành hai mục tiêu con:
một mục tiêu mang `hyp == true` và một mục tiêu mang `hyp == false` làm các
giả thiết suy ra (không phải các hằng boolean trần — các đẳng thức nối nhánh
được chọn trở lại với biến đang được phân tích).

Công cụ xuất xưởng với sổ đăng ký rỗng: không có heuristic kiểu "tên này trông
giống một Bool" được mã hóa cứng. Tính Bool đến từ ngữ cảnh định kiểu của bên gọi.

## Siêu dữ liệu kiểu biến thể {#variant-type-metadata}

Một sổ đăng ký duy nhất, `variant_map: HashMap<TypeName, Vec<CtorName>>`
được điền thông qua `register_variant_type(type_name, ctors)`, điều khiển
nhiều cổng:

- **Phân tích trường hợp hàm tạo** (`try_cases_on`): một `Call` có phần đầu
  nằm trong một biến thể đã đăng ký sẽ sinh ra một mục tiêu con cho mỗi
  hàm tạo đã đăng ký của biến thể đó.
- **Suy diễn kiểu biến** (`infer_variable_type`): duyệt mục tiêu/giả thiết
  tìm các hình dạng `var == Ctor(...)`, tra cứu `Ctor` trong `variant_map`,
  và trả về kiểu cha. Không có heuristic dựa trên tên, không mặc định thành "Nat".
- **Tra cứu hàm tạo cho quy nạp** (`get_type_constructors`): đọc tên ctor
  từ sổ đăng ký; siêu dữ liệu đối số đệ quy đến từ sổ đăng ký song song
  `variant_recursive_args` được điền qua `register_variant_recursion`.

Công cụ chứng minh không mang bất kỳ tri thức mã hóa cứng nào về tên kiểu trong
thư viện chuẩn. Mọi quyết định nhận biết kiểu biến thể đều đi qua các sổ đăng ký.

## Đọc một thông báo chẩn đoán an toàn {#reading-a-soundness-diagnostic}

Khi một cổng kích hoạt, thông báo chẩn đoán mang đủ thông tin để định vị
bước chứng minh vi phạm và cách khắc phục. Các dạng điển hình:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

Mỗi chẩn đoán nêu rõ điều gì đã thất bại, vì sao, và lời gọi API giúp sửa nó.
Trình xác thực không bao giờ phát ra thông báo chung chung kiểu "proof failed" —
nếu chiến thuật của người dùng sai, họ biết chính xác cổng nào đã kích hoạt.

## Thêm một quy tắc mới {#adding-a-new-rule}

Khi cài đặt `validate_<new_rule>`:

1. Xác định **tiền đề cấu trúc** mà quy tắc phụ thuộc vào (ví dụ:
   "công thức phải là một đẳng thức có hai vế", "tiền đề phải được lượng từ hóa").
2. Cài đặt tiền đề đó như một vị từ `is_<shape>` riêng biệt để
   có thể kiểm thử độc lập trong các bài kiểm thử.
3. Hàm xác thực gọi `is_<shape>(args)` trước; khi không khớp sẽ trả về
   `ValidationError::ValidationFailed` kèm chẩn đoán nêu rõ hình dạng thực tế
   và hình dạng kỳ vọng.
4. **Không bao giờ** trả về `Ok(expected.clone())` sau một lượt đi qua không làm gì.
   Nhánh catch-all của `apply_inference_rule` chính là nguồn gốc của nhiều lỗ hổng
   an toàn (xem các bộ hồi quy `inference_rule_soundness.rs` và
   `commutativity_soundness.rs`) chính xác vì nó đã đi đường tắt đó.

## Kho bài kiểm thử hồi quy {#regression-test-corpus}

Mỗi cổng được khóa chặt bằng một bài kiểm thử hồi quy dựng lên một hạng tử chứng minh
mà trước khi sửa lỗi từng âm thầm vượt qua và khẳng định rằng bản sau khi sửa lỗi
sẽ từ chối nó. Kho bài kiểm thử nằm trong bộ kiểm thử `verification`:

- `inference_rule_soundness.rs` — quy tắc không xác định + số lượng đối số + các cổng
  hình dạng lượng từ.
- `hypothesis_content_check.rs` — cổng nội dung giả thiết.
- `rewrite_condition_soundness.rs` — cổng viết lại có điều kiện.
- `recheck_smt_hypothesis_translation.rs` — ngữ cảnh kiểm tra lại SMT.
- `expr_eq_alpha_equivalence.rs` — tương đương α trong `expr_eq_with_binding`.
- `commutativity_soundness.rs` — danh sách cho phép toán tử giao hoán.
- `exact_tactic_soundness.rs` — xác minh cấu trúc `exact`.
- `vcgen_errdefer_normal_path.rs` — errdefer không tác dụng trên đường đi bình thường.
- `iff_oeq_soundness.rs` — liên kết giữa `iff_proof` và cặp được khẳng định trong
  `IffOEq`.
- `apply_def_soundness.rs` — cổng `def_proof` phải kết luận đẳng thức trong
  `ApplyDef`.

Trên toàn bộ kho kiểm thử, mọi đường đi "tạm thời chỉ tin tưởng người dùng"
được ghi nhận trong mã nguồn đều có ít nhất một bài kiểm thử phủ định để
kiểm tra cổng an toàn tương ứng.