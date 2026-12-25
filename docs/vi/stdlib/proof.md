---
sidebar_position: 2
title: proof
description: Các gói mã mang chứng minh và phản chiếu tinh chỉnh — mọi kiểu công khai.
status: regression-only
locale: "vi"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/vi/docs/stdlib/proof"
---

# `core.proof` — Hạ tầng chứng minh {#core-proof-proof-infrastructure}

Hỗ trợ thời gian chạy cho việc lưu trữ gói chứng minh, phản chiếu tinh chỉnh,
các bộ tổ hợp chiến thuật và cầu nối nhân chứng minh. Các vùng chứa này lưu giữ
các tạo phẩm; việc khởi tạo một gói hoặc gắn `@verify(certified)` không đồng nghĩa
với sự chấp nhận về mặt logic. Bộ kiểm tra khả chuyển và bộ suy diễn mã nguồn theo
phạm vi tách biệt với các vật mang thời gian chạy này; xem
[hồ sơ kiểm chứng](../verification/knowledge-systems.md).

Mô hình `core.verify.kernel_v0` cũ hơn của thư viện cũng tách biệt với nhân
gốc. Các thủ tục thay thế/rút gọn chưa hoàn thiện của nó không được hiểu là một
triển khai đã kiểm chứng hay một chứng minh tính đúng đắn của nhân sản xuất.

| Tệp | Nội dung bên trong |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, các phép toán trên gói |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, xác thực và kết xuất SMT-LIB |
| `kernel_bridge.vr` | Các nguyên thủy dịch hạng chứng minh từ AST sang nhân |
| `tactics/` | Các bộ tổ hợp chiến thuật, chiến thuật mặc định và đăng ký chiến thuật tùy chỉnh |
| `contracts_old.vr` | Các hàm trợ giúp hợp đồng ảnh chụp `old(...)` |

---

## Mã mang chứng minh — `pcc.vr` {#proof-carrying-code-pcc-vr}

Gói chứng minh theo kiểu Necula: một mô-đun VBC có thể mang theo các chứng chỉ
cho những mục tiêu SMT mà quá trình biên dịch của nó đã giải phóng, nhờ đó người
dùng ở hạ nguồn có thể tái kiểm chứng các chứng minh mà không cần gọi toàn bộ
trình biên dịch.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 của mục tiêu SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // mục tiêu SMT-LIB đã kết xuất
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // hạng chứng minh gốc của bộ giải (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Các thống kê đang chạy sẵn có trực tiếp trên gói thông qua
`b.metadata.certificate_count` và `b.metadata.total_duration_ms`
— `empty_bundle` khởi tạo chúng bằng 0, `bundle_add` cập nhật chúng một cách
lũy đẳng khi xảy ra đụng độ mã băm mục tiêu (thay thế mọi mục trước đó và
điều chỉnh `total_duration_ms` theo độ chênh lệch mà không đếm trùng
`certificate_count`), `bundle_remove` giảm cả hai khi có mặt một digest, và
`bundle_clear` đặt lại tất cả các mục trong khi vẫn giữ nguyên
`compiler_version` và `source_path`. `GoalHash` và `ProofCertificate`
triển khai `PartialEq`, `Eq`, `Display`, và `Debug` (`GoalHash` cũng
triển khai `Hash` và `Clone`). Để kết hợp hai gói, hãy gập `bundle_add`
trên các mục của ánh xạ `certificates` thuộc gói thứ hai.

### Ví dụ {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Nhúng vào VBC {#embedding-into-vbc}

`verum_vbc` tuần tự hóa một `ProofBundle` vào phần `proof_certificates` của
kho lưu trữ VBC khi `@verify(certified)` có hiệu lực.
Người tiêu thụ có thể:

- **tin cậy** chứng chỉ và bỏ qua việc kiểm chứng;
- **tái kiểm chứng** ngoại tuyến bằng cách đưa `cert.goal_text` + `cert.proof_object`
  trở lại vào `solver` được chỉ định;
- **từ chối** nếu gói bị thiếu hoặc không hợp lệ.

---

## Phản chiếu tinh chỉnh — `reflection.vr` {#refinement-reflection-reflection-vr}

Cho phép các vị từ thuần túy do người dùng định nghĩa xuất hiện dưới dạng các
định nghĩa trong bộ giải SMT. **Cổng đúng đắn** (soundness gate) cưỡng chế
rằng chỉ các hàm thuần túy, đơn biểu thức và đóng mới có thể phản chiếu được —
phần còn lại được trình biên dịch để ở trạng thái không diễn giải.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` xác thực tính tương ứng độ dài giữa tham số và sort đồng thời
từ chối các định danh hoặc sort SMT-LIB không an toàn (trả về `Maybe.None` thay
vì hoảng loạn trước đầu vào không đáng tin cậy).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Một hàm có thể phản chiếu được khi và chỉ khi cả ba điều kiện đều thỏa mãn. Các
lý do thất bại điển hình: gọi đến IO, đệ quy phi cấu trúc không có độ đo giảm
dần, các biến tự do bị bắt giữ từ môi trường.

### Kết xuất SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` phát sinh `(declare-fun NAME (S₁ … Sₙ) S)` — một
  khai báo hàm không diễn giải.
- `to_smtlib_axiom` phát sinh `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — hoặc `(assert (= (NAME) BODY))` cho
  hàm không tham số. Một phương trình lượng từ hóa phổ quát thay vì một
  định nghĩa đệ quy, giúp bộ giải duy trì trong các phân mảnh bậc nhất
  mà không cần hỗ trợ `define-fun-rec`.

### Ví dụ {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Trình biên dịch sinh ra ReflectedFunction tương đương:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Dạng tiên đề là những gì bộ giải nhìn thấy:
let ax = to_smtlib_axiom(r);
```

Giờ đây `Sorted<Int> is List<Int> { is_sorted(self) }` là một kiểu tinh chỉnh
sử dụng được, với `is_sorted` đóng vai trò là một vị từ có tên mà bộ giải SMT
có thể mở rộng theo nhu cầu.

---

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)** — bề mặt người dùng.
- **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)** — DSL định lý / bổ đề tạo ra các chứng chỉ này.
- **[Kiến trúc → tích hợp SMT](/vi/docs/architecture/smt-integration)** — cách bộ giải tiêu thụ các kiểu này.
- **[Kiến trúc → mã byte VBC](/vi/docs/architecture/vbc-bytecode)** — phần `proof_certificates` của một kho lưu trữ VBC.
