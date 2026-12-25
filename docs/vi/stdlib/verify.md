---
sidebar_position: 32
title: "Kiểm chứng (verify)"
description: "API kiểm chứng hạng nhất cho mã người dùng — nhúng quy trình kiểm chứng nội bộ của trình biên dịch vào chương trình Verum dưới dạng các kiểu, macro và truy vấn tiện dụng."
status: regression-only
locale: "vi"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/vi/docs/stdlib/verify"
---

# `core.verify` — API nhúng kiểm chứng {#core-verify-verification-embedding-api}

`core.verify` là điểm truy cập hướng tới người dùng để nhúng
kiểm chứng vào các chương trình Verum. Đây là phần bổ trợ trong
thư viện chuẩn cho đường ống kiểm chứng nội bộ của trình biên dịch
(điều phối SMT, trích xuất chứng minh, phát lại chứng minh bằng nhân,
xuất chứng chỉ).

## Triết lý thiết kế {#design-philosophy}

Trình biên dịch sở hữu đường ống kiểm chứng; mô-đun này phơi bày một
API hẹp, tiện dụng ở tầng trên để mã người dùng có thể:

1. **Gọi kiểm chứng ở cấp độ giá trị** — `assert_verified!(x > 0)`
   kiểm tra tại thời điểm biên dịch theo ngữ nghĩa `@verify(proof)`.
2. **Mang chứng từ trạng thái kiểm chứng trong kiểu** — chú thích
   `Verified<T>` / `Proven<P>` mã hóa rằng "giá trị này đã được
   chứng minh thỏa mãn P".
3. **Truy vấn mức độ / chiến lược kiểm chứng hiện tại** — mã thư viện
   cần hành xử khác nhau giữa mức chứng minh và mức thời gian chạy có
   thể rẽ nhánh dựa trên đó.
4. **Gắn chỉ thị kiểm chứng ở vị trí giá trị** —
   `@verify(strategy)` / `@trigger(pattern)` / các thuộc tính có thể
   kết hợp từ mã người dùng.

## Bố cục {#layout}

| Tệp | Nội dung |
|---|---|
| `mod.vr` | tái xuất + bề mặt hướng tới người dùng |
| `level.vr` | kiểu liệt kê `VerificationLevel` + các vị từ nhận biết mức độ |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + điều phối chính sách và các vị từ kết quả |
| `certificate.vr` | chứng chỉ chứng minh (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | kiểm tra tính nhất quán cài đặt (chồng chéo, quy tắc mồ côi) |
| `kernel_v0/` | khai báo quy tắc khởi tạo và các hàm tạo dẫn xuất được kiểm tra |
| `kernel_soundness/` | sổ đăng ký siêu định lý — các chứng minh tính đúng đắn của chính các quy tắc nhân |
| `codegen_soundness/` | sổ đăng ký siêu định lý — các chứng minh tính đúng đắn của các lượt sinh mã |
| `separation_soundness/` | sổ đăng ký siêu định lý — tính đúng đắn của logic tách |
| `kernel_self_soundness/` | sổ đăng ký siêu định lý — tính tự đúng đắn của nhân |
| `proof_term_examples/` | kho các hạng từ chứng minh chuẩn tắc |

## Các mức độ kiểm chứng {#verification-levels}

```verum
// Mười hai mức trên một thang thứ tự duy nhất, không phải bốn. Không có `Off`:
// `Runtime` (ν = 0) là mức sàn, và nó vẫn kiểm tra — một cách động.
public type VerificationLevel is
    | Runtime          // ν = 0     — kiểm tra động
    | Static           // ν = 1     — luồng dữ liệu / CBGR / gập hằng
    | Fast             // ν = 2     — SMT đơn bộ giải có giới hạn
    | Formal           // ν = ω     — danh mục SMT đầy đủ
    | Proof            // ν = ω+1   — chứng minh chiến thuật + kiểm tra lại bằng nhân
    | Thorough         // ν = ω·2   — hình thức + các nghĩa vụ bất biến
    | Reliable         // ν = ω·2+1 — kỹ lưỡng + đồng thuận liên bộ giải
    | Certified        // ν = ω·2+2 — tin cậy + xuất chứng chỉ
    | CoherentStatic   // ν = ω·2+3 — chứng chỉ α + khẳng định ε ký hiệu
    | CoherentRuntime  // ν = ω·2+4 — chứng chỉ α + bộ giám sát ε thời gian chạy
    | Coherent         // ν = ω·2+5 — kiểm tra hai chiều α/ε
    | Synthesize;      // ν ≤ ω·3+1 — tìm kiếm nghịch đảo trên 𝔐
```

`Refinement` và `Termination` không phải là các mức — kiểm tra tinh chỉnh
diễn ra từ `Static` trở lên, còn các nghĩa vụ dừng đi kèm với `Thorough`.

Mức độ được thiết lập ở tầng manifest (`[verification].level = "proof"`).
Không có `current_level()` để đọc ngược lại từ mã người dùng; thay vào đó,
những gì `core.verify.level` cung cấp là tập các vị từ trên một giá trị
mức được TRAO cho thư viện:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // số thứ tự,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // dạng ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` trả về `true` cho `Runtime` và
`Static`. `Fast`, `Formal`, `Proof` và mọi chiến lược chứng minh hoặc
nhất quán khác đều đòi hỏi một chứng minh thành công. `is_stricter_than`
so sánh thứ bậc thứ tự; hãy dùng `evaluate_attempt` để quyết định một
kết quả chứng minh cụ thể cho phép điều gì.

## Chứng từ ở cấp độ kiểu {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` mã hóa "một `Int` đã được chứng minh `> 0`".
Chứng từ được khởi tạo qua `try_verify`, hàm này điều phối tới backend
SMT dưới `@verify(proof)`. Các chương trình nhận tham số `Verified<...>`
có thể BỎ QUA các kiểm tra dư thừa ở thời gian chạy vì kiểu đã làm chứng
cho thuộc tính.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` là một chứng từ ma rằng `P` có một chứng minh. Hạng từ
chứng minh bên dưới được lưu trong bộ đệm chứng chỉ; `proof_term` khôi
phục nó để kết hợp tiếp; `replay` kiểm tra lại nó đối với nhân tin cậy
mà không cần chạy lại bộ giải SMT.

## API thử nghiệm kiểm chứng {#verification-attempt-api}

```verum
// Những gì BỘ CHỨNG MINH tìm thấy:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Những gì TRÌNH BIÊN DỊCH nên làm với kết quả đó. Không tổng quát, và không phải
// báo cáo về chứng minh — đó là quyết định xử lý.
public type VerificationOutcome is
    | ElideCheck                    // đã chứng minh; lược bỏ kiểm tra thời gian chạy
    | EmitRuntimeCheck              // chưa chứng minh; giữ lại kiểm tra
    | FallbackWithWarning(Text)     // chưa chứng minh; giữ lại và phát cảnh báo
    | HardFail(Text);               // chưa chứng minh, và mức hiện tại cấm điều đó

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Các kiểu và hàm này khả dụng thông qua `core.verify` và
`core.verify.attempt`. `ProofAttempt` ghi lại kết quả của bộ chứng minh;
`evaluate_attempt` ánh xạ kết quả đó cùng mức được cung cấp sang một
kết quả quyết định.

| Mức độ | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Mọi chiến lược khác, bao gồm `Fast` và các chế độ nhất quán | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Một chứng minh thất bại giữ nguyên lý do đã cung cấp. Một chứng minh chưa
được thử nhận một chẩn đoán giải thích rằng chưa có lượt chạy bộ giải nào
diễn ra. Hàm chính sách này không gọi bộ giải hay kiểm chứng chứng minh;
bên gọi tự cung cấp kết quả của lần thử.

## Tính nhất quán {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Các hàm này phản chiếu cơ chế thực thi tính nhất quán của trình biên
dịch và được phơi bày cho công cụ (quy tắc lint, tích hợp IDE) cần tra
cứu cùng các sổ đăng ký đó.

## Bộ đệm chứng chỉ {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Chứng chỉ được định địa chỉ theo nội dung bằng mã băm của hạng từ chứng
minh và được tuần tự hóa để lưu trữ / phát lại liên máy. `load_certificate +
Proven::replay` là cách chuẩn tắc để kiểm chứng lại một chứng minh tại
thời điểm triển khai mà không cần chạy lại bộ giải SMT.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
|---|---|---|
| `mod.vr` | **undocumented** | tái xuất — chưa có bộ kiểm thử tuân thủ |
| `level.vr` | **regression-only** | các vị từ nhận biết mức độ — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` ổn định; các hàm hỗ trợ thử lại sẽ bổ sung sau — chưa có bộ kiểm thử tuân thủ |
| `certificate.vr` | **undocumented** | lưu/tải đầy đủ + định địa chỉ theo nội dung — chưa có bộ kiểm thử tuân thủ |
| `coherence.vr` | **unverified** | kiểm tra chồng chéo + mồ côi — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | mô hình quy tắc khởi tạo với các dẫn xuất mờ đục — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | sổ đăng ký siêu định lý (mọi chứng minh tính đúng đắn đã đăng ký) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | sổ đăng ký siêu định lý — chưa có bộ kiểm thử tuân thủ |
| `separation_soundness/` | **undocumented** | sổ đăng ký siêu định lý — chưa có bộ kiểm thử tuân thủ |
| `kernel_self_soundness/` | **undocumented** | các chứng minh tự đúng đắn — chưa có bộ kiểm thử tuân thủ |
| `proof_term_examples/` | **undocumented** | kho chuẩn tắc — chưa có bộ kiểm thử tuân thủ |

## Tham chiếu phía trình biên dịch {#compiler-side-reference}

`core.verify` phơi bày các kiểu + macro tiện dụng trên đường ống kiểm
chứng của trình biên dịch. Bản thân đường ống được cài đặt tại:

  * `crates/verum_smt/` — điều phối kiểm chứng hình thức không phụ thuộc bộ giải
  * `crates/verum_kernel/` — nhân tin cậy tối giản cho phát lại chứng minh
  * `crates/verum_verification/` — sinh điều kiện kiểm chứng (VC), điều phối nhân
  * `crates/verum_compiler/src/phases/verification_phase.rs` — tích hợp đường ống

Xem `docs/verification/` để biết đặc tả; `core.verify` là hình chiếu
nhìn thấy được ở tầng thư viện/thời gian chạy của đường ống đó.
