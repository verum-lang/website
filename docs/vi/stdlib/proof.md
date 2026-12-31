---
sidebar_position: 2
title: proof
description: "Các gói mã mang chứng minh, phản chiếu tinh chỉnh, ảnh chụp hợp đồng tiền trạng thái, thư viện chiến thuật chuẩn và khai báo cầu nối nhân."
status: partial
status_detail: "core.proof.pcc ổn định và core.proof.{reflection, contracts_old, kernel_bridge} có độ bao phủ trình thông dịch một phần (khả năng phản chiếu tinh chỉnh, ảnh chụp tiền trạng thái ContractsSnapshot và phân tích nghĩa vụ khung, cùng các bí danh vật mang K-Refine); core.proof.tactics vẫn chưa được kiểm toán. Các vật chứa chứng minh tại thời gian chạy lưu giữ tạo phẩm và tự thân chúng không thiết lập sự chấp nhận về mặt logic."
locale: "vi"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/vi/docs/stdlib/proof"
---

# `core.proof` — Hạ tầng chứng minh {#core-proof-proof-infrastructure}

`core.proof` nằm ở **Ring 4 (`language-services` trong `core/rings.toml`)** và
cung cấp hạ tầng chứng minh của thư viện chuẩn Verum: các gói Mã mang chứng
minh (Proof-Carrying Code), phản chiếu tinh chỉnh, phân tích khung hợp đồng
tiền trạng thái, thư viện chiến thuật chuẩn và các khai báo cầu nối nhân.

`core.proof` khai báo năm mô-đun con mà không tái xuất chúng ở gốc, nhờ vậy bên
tiêu thụ chỉ gắn kết (`mount`) đúng bề mặt con mà mình cần (ví dụ:
`mount core.proof.pcc.*;` hoặc `mount core.proof.tactics.*;`).

:::warning{title="Các vật chứa và cầu nối không thiết lập sự chấp nhận logic"}
Các vật chứa thời gian chạy trong `core.proof` lưu giữ các tạo phẩm và siêu dữ
liệu chứng minh; việc khởi tạo một `ProofBundle`, gắn `@verify(certified)`, hay
trích dẫn một khai báo `kernel_bridge` **không phải** là sự chấp nhận về mặt
logic. Bộ kiểm tra chứng minh khả chuyển và bộ suy diễn mã nguồn theo phạm vi
tách biệt với các vật mang thời gian chạy này; xem
[hồ sơ kiểm chứng](../verification/knowledge-systems.md).

Mô hình `core.verify.kernel_v0` của thư viện cũng tách biệt tương tự với nhân
gốc và không được hiểu là một cài đặt đã kiểm chứng hay một chứng minh tính
đúng đắn của nhân sản xuất.
:::

## Chọn mô-đun con chứng minh {#choosing-a-proof-submodule}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Đóng gói và tra cứu các chứng chỉ chứng minh SMT định địa chỉ theo nội dung trong các mô-đun VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Phản chiếu các hàm Verum thuần sang khai báo SMT-LIB và các tiên đề định nghĩa | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Theo dõi ảnh chụp hợp đồng tiền trạng thái `old(...)` và tính toán nghĩa vụ khung | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Kết hợp các chiến thuật chứng minh chuẩn (số học, logic, cấu trúc, viết lại, siêu chiến thuật) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Tham chiếu các bí danh tiền điều kiện K-Refine và các kiểu cầu nối nhân `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, các khai báo cầu nối | `core.proof.kernel_bridge` |
| Cấu hình mức độ/chứng chỉ kiểm chứng tiệm tiến hoặc logic tình thái/tuyến tính/tách biệt | [`core.verify`](./verify) hoặc [`core.logic`](./logic) | Các mô-đun kiểm chứng & logic cùng cấp |

## Bắt đầu nhanh {#quick-start}

Lắp ghép một `ProofBundle` định địa chỉ theo nội dung bằng `core.proof.pcc` (đã xác minh **stable** dưới trình thông dịch):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Bản đồ mô-đun {#module-map}

| Mô-đun con | Vai trò | Các mục chính |
|---|---|---|
| `core.proof.pcc` | Gói chứng minh định địa chỉ theo nội dung kiểu Necula | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Phản chiếu hàm thuần túy sang khai báo và tiên đề SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Ảnh chụp hợp đồng tiền trạng thái `old(...)` và phân tích khung | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Thư viện chiến thuật chuẩn (8 mô-đun con được tái xuất qua `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Bí danh tiền điều kiện K-Refine và cầu nối `@framework` tới hàm nội tại nhân | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 cầu nối tham số hóa nghiêm ngặt, 20 cầu nối không đối số |

---

## Mã mang chứng minh — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` biểu diễn các gói chứng minh kiểu Necula: một mô-đun VBC có
thể mang theo chứng chỉ cho các mục tiêu SMT mà quá trình biên dịch của nó đã
giải phóng để bên tiêu thụ ở hạ nguồn có thể tái kiểm chứng chứng minh ngoại
tuyến mà không cần gọi toàn bộ trình biên dịch.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // băm tất định của mục tiêu SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // mục tiêu SMT-LIB đã kết xuất
    public solver: Text,                 // ví dụ: "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // hạng tử chứng minh gốc của bộ giải (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` và `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Các chứng chỉ được lưu trong `Map<Text, ProofCertificate>` đánh khóa theo giá
trị băm mục tiêu, cho phép tra cứu **O(1) khấu hao** (`bundle_lookup`) và truy
vấn kích thước **O(1)** (`bundle_size`). Thống kê tích lũy nằm trên `b.metadata`:

- `empty_bundle` khởi tạo `certificate_count` và `total_duration_ms` bằng `0`.
- `bundle_add` mang tính lũy đẳng khi đụng độ mã băm mục tiêu: việc thay thế
  một mã băm sẵn có sẽ cập nhật `total_duration_ms` theo độ lệch thời gian mà
  không đếm trùng `certificate_count`.
- `bundle_remove` xóa một mục cũ và giảm cả hai bộ đếm khi mã băm tồn tại
  (trả về gói không đổi nếu ngược lại).
- `bundle_clear` loại bỏ mọi chứng chỉ và đặt lại cả hai bộ đếm trong khi vẫn
  bảo toàn `compiler_version` và `source_path`.

`GoalHash` và `ProofCertificate` triển khai `PartialEq`, `Eq`, `Display`, và
`Debug`; `GoalHash` cũng triển khai `Hash` và `Clone`. Để gộp hai gói, hãy gập
(`fold`) `bundle_add` qua các mục trong ánh xạ `certificates` của gói thứ hai.

### Ví dụ {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Nhúng vào VBC {#embedding-into-vbc}

`verum_vbc` tuần tự hóa một `ProofBundle` vào phân đoạn `proof_certificates`
của kho lưu trữ VBC khi `@verify(certified)` đang có hiệu lực. Bên tiêu thụ có
thể tin cậy chứng chỉ theo chính sách triển khai của mình, tái kiểm chứng ngoại
tuyến bằng cách nạp `cert.goal_text` và `cert.proof_object` vào bộ kiểm tra,
hoặc từ chối các kho lưu trữ có gói bị thiếu hoặc không hợp lệ.

---

## Phản chiếu tinh chỉnh — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` phơi bày mô hình dữ liệu và trình kết xuất SMT-LIB cho
phép các vị từ người dùng thuần túy, toàn phần và đóng xuất hiện dưới dạng
tiên đề định nghĩa trong bộ giải SMT thay vì giữ nguyên làm các ký hiệu không
diễn giải.

### `ReflectedFunction` và các bộ bảo vệ chống tiêm nhiễm SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Vì các tiên đề được phản chiếu đi vào mọi truy vấn bộ giải ở hạ nguồn, quá
trình khởi tạo áp đặt xác thực SMT-LIB v2.6 nghiêm ngặt để ngăn chặn tiêm nhiễm
mệnh đề (clause injection):

- `parameters.len()` phải bằng `parameter_sorts.len()`.
- `name` và mọi tên tham số phải thỏa `is_smtlib_simple_symbol` (chữ cái ASCII
  khác rỗng hoặc dấu câu ký hiệu đơn giản của SMT-LIB v2.6 theo sau bởi chính
  chúng cộng với chữ số; các ký hiệu trích dẫn `|...|` chủ ý bị từ chối).
- `return_sort` và mọi loại tham số (parameter sort) phải thỏa
  `is_smtlib_sort_safe` (khác rỗng, tối đa 256 byte, dấu ngoặc đơn cân bằng, và
  không chứa `;`, `|`, `"`, `\`, DEL, hoặc các byte điều khiển C0 ngoài dấu cách
  và tab).
- `reflected_fn` panic khi vi phạm; `try_reflected_fn` trả về `Maybe.None` cho
  đầu vào không tin cậy hoặc được giải tuần tự hóa.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Một hàm vượt qua cổng tính đúng đắn khi và chỉ khi cả ba điều kiện đều thỏa
mãn: thuần túy (không có thuộc tính tính toán `Mutates` / `IO` / `Async` /
`Fallible`), toàn phần có thể chứng minh, và đóng (chỉ tham chiếu tới các tham
số của chính nó và các ký hiệu đã được phản chiếu trước đó).
`ReflectabilityVerdict` triển khai `PartialEq`, `Eq`, `Display`, và `Debug`.

### Kết xuất SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` phát ra `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` phát ra
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, hoặc
  `(assert (= (NAME) BODY))` cho các hàm không ngôi — giữ nguyên trong phân
  mảnh bậc nhất mà không đòi hỏi `define-fun-rec`.

### Ví dụ {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Ảnh chụp hợp đồng tiền trạng thái — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` cung cấp các cấu trúc dữ liệu của thư viện chuẩn
và trình kiểm tra phân tích khung cho các hậu điều kiện so sánh trạng thái hậu
thực thi với trạng thái tiền thực thi thông qua `old(expr)` (như trong Eiffel,
JML, Dafny và SPARK).

:::note{title="Vì sao mô-đun có tên là contracts_old"}
Hậu tố `_old` ám chỉ **toán tử chụp ảnh tiền trạng thái `old(expr)`** trong các
hậu điều kiện của hàm — nó **không phải** là dấu hiệu lỗi thời (deprecation).
Mô-đun này là thành phần hiện hành và mang tải cho các hàm khả biến có mệnh đề
`ensures` tham chiếu tới giá trị trước lời gọi.
:::

### Kiểu dữ liệu và phép toán {#types-and-operations}

Các ảnh chụp nhanh được nâng đỡ bởi `Map<Text, Text>` và các hậu điều
kiện/khung được nâng đỡ bởi `Set<Text>`, nhờ đó tra cứu và kiểm tra phần tử
chạy trong thời gian **O(1) khấu hao** và phân tích khung chạy trong thời gian
**O(|old_refs| + |modifies|)**.

| Kiểu | Hàm tạo & hàm | Ngữ nghĩa |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Ánh xạ tiền trạng thái đánh khóa theo tên vị trí; lần ghi sau thắng; `Maybe.None` (chưa theo dõi) tách biệt với `Maybe.Some("")` (chuỗi rỗng đã theo dõi) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Tham chiếu trừu tượng tới một vị trí được bắt bởi `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Theo dõi các vị trí được đọc qua `old(...)` và các vị trí bị ràng buộc ở hậu trạng thái |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Khai báo tập hợp các vị trí mà một hàm được phép sửa đổi |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Báo cáo `locations_to_snapshot`, `unconstrained_modifications` (bị sửa trong khung nhưng không bao giờ được tham chiếu qua `old(...)`), và `redundant_old_refs` (được tham chiếu qua `old(...)` nằm ngoài khung, do đó bằng hậu trạng thái một cách hằng đúng) |

### Ví dụ: kiểm tra nghĩa vụ khung cho một hợp đồng khả biến {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Mô hình hóa: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Thêm một vị trí bị sửa đổi không ràng buộc sẽ làm nổi lên cảnh báo
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Thư viện chiến thuật chuẩn — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` tổ chức các chiến thuật chứng minh tích hợp của Verum
thành tám mô-đun con theo chủ đề và tái xuất công khai toàn bộ chúng để một
lệnh `mount core.proof.tactics.*;` duy nhất đưa toàn bộ thư viện vào phạm vi.
Các định nghĩa chiến thuật cục bộ của dự án che khuất các cog được nhập, và các
cog này đến lượt mình che khuất thư viện chuẩn.

### 1. Cơ bản (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Các trình đóng cấu trúc không dùng SMT được thử đầu tiên trong bậc thang giải
chứng minh:

| Chiến thuật | Hành vi |
|---|---|
| `refl()` | Đóng tính phản xạ cú pháp (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); không đơn giản hóa |
| `assumption()` | Đóng mục tiêu bằng giả thuyết cục bộ khớp được khai báo gần nhất |
| `trivial()` | Chạy `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Đóng mục tiêu bằng một hạng tử chứng minh được cung cấp tường minh và kiểm tra cấu trúc bởi nhân |
| `by_axiom(name: Text)` | Tra cứu và áp dụng một tiên đề đã đăng ký theo tên, bảo toàn ghi nhận khung của nó cho việc kiểm toán |

### 2. Số học (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Sắp xếp các phép thử số học trong khối `first { ... }` từ rẻ nhất (`norm_num` /
`omega`) đến đắt nhất (`nlinarith`):

| Chiến thuật | Phân mảnh |
|---|---|
| `norm_num()` | Chuẩn hóa literal hằng số (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Số học số nguyên tuyến tính không lượng từ (LIA) trên `Int` kèm co giãn hằng số |
| `linarith()` | Số học thực/hữu tỷ tuyến tính (LRA) trên `Float` / `Real` |
| `nlinarith()` | Số học đa thức phi tuyến trên số nguyên và số thực |
| `ring()` | Chuẩn hóa đa thức vành giao hoán (nhanh hơn SMT phi tuyến cho các đồng nhất thức vành thuần túy) |
| `field()` | Chuẩn hóa trường chấp nhận phép chia; phát sinh điều kiện phụ `denominator != 0` |

### 3. Logic (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Chiến thuật | Hành vi |
|---|---|
| `intro()` / `intro_as(name: Text)` | Đưa tiền đề kéo theo (`P -> Q`) hoặc lượng từ phổ quát (`forall x: T. P(x)`) vào ngữ cảnh |
| `split()` | Tách mục tiêu hội `P && Q` thành các mục tiêu con `P` và `Q` |
| `left()` / `right()` | Cam kết vào nhánh trái hoặc nhánh phải của mục tiêu tuyển `P \|\| Q` |
| `witness(term: Expr)` | Cung cấp nhân chứng `t` cho mục tiêu tồn tại `exists x: T. P(x)` |
| `auto()` | Công cụ chủ lực mặc định: `trivial` → `simp` → `intro` → liên kết cấu trúc → dự phòng `smt` |
| `smt()` | Điều phối bộ giải SMT định tuyến theo năng lực |
| `blast()` | Tìm kiếm danh mục song song trên nhiều chiến thuật (thành công đầu tiên thắng) |
| `by_contradiction()` | Chứng minh phản chứng cổ điển (phủ định mục tiêu và suy ra `False`) |

### 4. Cấu trúc (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Tiêu thụ các nguyên lý quy nạp và phân tích trường hợp suy ra cho các kiểu
tổng quy nạp của Verum (`type T is A | B(...)`):

| Chiến thuật | Hành vi |
|---|---|
| `induction(var: Hypothesis)` | Quy nạp cấu trúc trên `var`, mở một mục tiêu con cho mỗi hàm tạo kèm các giả thuyết quy nạp cho các vị trí đệ quy |
| `induction_on(measure: Expr)` | Quy nạp có cơ sở tốt (well-founded) trên một độ đo giảm dần `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Chia trường hợp không quy nạp trên các biến thể của `var` với tên tải trọng mới |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Chia trường hợp đặt tên tường minh cho từng tải trọng hàm tạo |
| `case(prop: Expr)` | Chia trường hợp cổ điển trên một mệnh đề (`P` và `¬P`) |
| `cases(var: Hypothesis)` | Viết tắt cho `destruct` theo sau bởi việc đóng mọi nhánh bằng `trivial` / `auto` |

### 5. Viết lại (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Chiến thuật | Hành vi |
|---|---|
| `simp()` | Chuẩn hóa bằng tập đơn giản hóa đang hoạt động cho đến điểm bất động |
| `simp_with(lemmas: List<Expr>)` | Chạy trình đơn giản hóa giới hạn trong một danh sách bổ đề tường minh |
| `rewrite(eq: Expr)` | Viết lại các lần xuất hiện của `a` thành `b` khi có `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Viết lại các lần xuất hiện của `b` thành `a` khi có `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Khai triển hoặc gập lại một định nghĩa gắn `@logic` |
| `change(new_goal: Expr)` | Thay thế mục tiêu bằng một biểu thức bằng nhau theo định nghĩa |
| `symm()` | Lật `a == b` thành `b == a` |
| `trans(mid: Expr)` | Tách `a == c` thành `a == mid` và `mid == c` |
| `congr()` | Đồng dư trên các ký hiệu đầu khớp nhau (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Bộ tổ hợp (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Chiến thuật | Ngữ nghĩa bề mặt / lập trình |
|---|---|
| `skip()` / `fail()` | Phần tử đơn vị monoid: `skip` thành công mà không đổi trạng thái; `fail` luôn thất bại |
| `seq(first: Tactic, then: Tactic)` | Hợp thành tuần tự (`first; then`) chạy `then` trên mọi mục tiêu con sinh ra bởi `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Thử `primary`; nếu thất bại thì chạy `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Cố gắng tối đa `try { body }` (tương đương `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Lặp có cận tối đa `count` bước (dừng khi thất bại hoặc mục tiêu không đổi) |
| `repeat_until_done(body: Tactic)` | Lặp không cận, tự động dừng khi mục tiêu ngừng thay đổi |
| `first_of(alternatives: List<Tactic>)` | Thử các phương án theo thứ tự và giữ lại thành công đầu tiên |
| `all_goals(body: Tactic)` | Áp dụng `body` độc lập cho mọi mục tiêu con đang mở; thất bại nếu bất kỳ mục tiêu con nào thất bại |
| `focus(index: Int, body: Tactic)` | Giới hạn thực thi vào mục tiêu con thứ `index` |
| `case_focus(label: Text, body: Tactic)` | Tập trung vào một mục tiêu con có tên được đưa vào bởi `intro_as` hoặc `case` |
| `per_goal_split(branches: List<Tactic>)` | Phân phối `branches` một-một qua các mục tiêu con đang mở (thất bại khi lệch số lượng) |
| `solve(body: Tactic)` | Bộ bảo vệ giải toàn phần: chạy `body` và thất bại nếu vẫn còn mục tiêu mở |

Các định luật đại số của bộ tổ hợp được thực thi bởi trình đơn giản hóa chiến thuật:

- `skip ; t ≡ t` và `t ; skip ≡ t` (đồng nhất trái/phải cho nối tiếp)
- `(t ; u) ; v ≡ t ; (u ; v)` (kết hợp)
- `fail | t ≡ t` và `t | fail ≡ t` (đồng nhất trái/phải cho luân phiên)
- `repeat_n(0, t) ≡ skip` và `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` bất cứ khi nào còn mục tiêu mở

### 7. Suy luận tiến (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Chiến thuật | Hành vi |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Chứng minh một sự kiện trung gian `ty` qua `proof` và gắn nó thành `name` trong ngữ cảnh giả thuyết cục bộ |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Áp dụng một bổ đề với các đối số khởi tạo kiểu/hạng tử tường minh theo thứ tự khai báo |

### 8. Nguyên thủy siêu chiến thuật (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Chiến thuật | Hành vi |
|---|---|
| `quote(body: Tactic)` | Trì hoãn một biểu thức chiến thuật thành một handle thao tác được |
| `unquote(handle: Tactic)` | Thực thi một handle chiến thuật đã trích dẫn (thỏa mãn định luật khứ hồi cấu trúc `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Chụp một ảnh chụp giá trị bất biến của biểu thức mục tiêu hiện tại để điều phối theo hình dạng |
| `hypotheses_intro()` | Chụp một ảnh chụp giá trị của danh sách giả thuyết cục bộ hiện tại |

### Ví dụ: kết hợp suy luận tiến và bộ bảo vệ giải {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Cầu nối nhân — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` phơi bày các khai báo tiên đề `@framework` ghép cặp
với các bộ điều phối nhân thuật toán trong `crates/verum_kernel/` (được kiểm tra
qua `verum audit --kernel-intrinsics` và `verum audit --kernel-discharged-axioms`).

:::warning{title="Biên tin cậy"}
Mọi khai báo trong `core.proof.kernel_bridge` đều là tiên đề `@framework`,
không phải thân chứng minh Verum độc lập. Việc trích dẫn một tiên đề cầu nối
sẽ ghi nhận phụ thuộc vào mô-đun nhân Rust tương ứng trong đồ thị kiểm toán;
nó không dựng một mô hình ngữ nghĩa cụ thể hay giải phóng các tiền đề định lý
độc lập.
:::

### Bí danh tiền điều kiện K-Refine {#k-refine-precondition-aliases}

Bốn bí danh kiểu tinh chỉnh nâng các tiền điều kiện của bộ điều phối nhân trực
tiếp vào kiểu đối số để các lời gọi không hợp lệ thất bại ngay tại thời điểm
khởi tạo kiểu theo quy tắc `K-Refine` của nhân trước khi chạm tới bộ điều phối:

| Bí danh | Định nghĩa | Vai trò |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Kích thước biểu đồ khác rỗng, số lượng thớ (fibre), và số lượng tầng nhân chứng |
| `NonNegInt` | `Int{>= 0}` | Bậc thứ tự không âm, chỉ số cắt cụt và chỉ số vũ trụ |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-phạm trù hoặc các cấp cao hơn (ví dụ: straightening, phân tích thừa số epi-mono) |
| `True` | `Bool{== true}` | Các nhân chứng tiền điều kiện boolean bắt buộc (tiên đề Giraud, Pronk BF1–BF5, điều kiện SAFT) |

### Cầu nối tham số hóa nghiêm ngặt {#strict-parameterised-bridges}

| Tiên đề | Tham số | Thủ tục nhân nền tảng |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | Quy tắc nhân `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Cầu nối nhân không đối số {#zero-argument-kernel-bridges}

| Họ | Các tiên đề |
|---|---|
| Yoneda & mở rộng Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Thớ hóa & straightening | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Cặp liên hợp & phạm trù con phản xạ | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Tương đương, giới hạn & cắt cụt | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Phân tích thừa số, phân số & topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Nền tảng, chiến thuật & cổng kiểm toán | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Trạng thái tuân thủ {#conformance-status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ & ghi chú |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, thêm/tra cứu/xóa/làm rỗng/tính lũy đẳng của `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` và `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — ảnh chụp tiền trạng thái `ContractsSnapshot` (`None` so với `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` và `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Tám mô-đun con chiến thuật chuẩn |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — các bí danh vật mang K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); các tiên đề cầu nối nhân `@framework` tách biệt |

## Xem thêm {#see-also}

- **[Kiểm chứng → phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)** — hướng dẫn người dùng cho phản chiếu `@logic`.
- **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)** — cú pháp định lý và bổ đề tạo ra chứng chỉ chứng minh.
- **[Kiểm chứng → DSL chiến thuật](/vi/docs/verification/tactic-dsl)** — viết chiến thuật và bộ tổ hợp tùy chỉnh.
- **[Kiểm chứng → hợp đồng](/vi/docs/verification/contracts)** — `requires`, `ensures`, và hậu điều kiện `old(...)`.
- **[Kiểm chứng → nhân tin cậy](/vi/docs/verification/trusted-kernel)** — kiến trúc bộ kiểm tra chứng minh gốc.
- **[Kiến trúc → tích hợp SMT](/vi/docs/architecture/smt-integration)** — cách bộ giải tiêu thụ các tiên đề và chứng chỉ đã phản chiếu.
- **[Kiến trúc → mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — phân đoạn `proof_certificates` của một kho lưu trữ VBC.
- **[Thư viện chuẩn → verify](/vi/docs/stdlib/verify)** — các mức kiểm chứng, chính sách thử, chứng chỉ và bảng kiểm kê tính đúng đắn.
- **[Thư viện chuẩn → meta](/vi/docs/stdlib/meta)** — `core.meta.tactic` và siêu lập trình thời gian biên dịch.
