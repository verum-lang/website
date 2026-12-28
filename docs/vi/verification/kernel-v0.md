---
sidebar_position: 6
title: "kernel_v0 — siêu lý thuyết khởi động của Verum"
description: "Mô tả các quy tắc khởi động phía Verum, bảng kê của chúng và ranh giới giữa chính sách kiểm toán với trình kiểm tra tự lưu trữ có thể thực thi."
slug: "/vi/docs/verification/kernel-v0"
locale: "vi"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — siêu lý thuyết khởi động của Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` là bản phản chiếu bằng **ngôn ngữ Verum** của
trình kiểm tra hạng tử chứng minh thuộc cơ sở tin cậy triển khai trên máy chủ.
Nó nằm tại `core/verify/kernel_v0/` và cung cấp một bản mô tả 10 quy tắc
có thể kiểm toán thủ công được dùng bởi bảng kê khởi động và các phép kiểm toán
của nó. Sự tồn tại của nó không thiết lập mọi quy tắc nhân khác hay một bản
triển khai kiểm tra tự lưu trữ.

Mục tiêu kiến trúc là một trình kiểm tra Verum có thể thực thi với chuỗi
khởi động có thể xác minh. Vị trí sổ đăng ký hiện tại là một lớp bọc Rust:
nó gọi trình kiểm tra trực tiếp rồi kiểm tra bảng kê quy tắc và chính sách.
Tự lưu trữ đòi hỏi thêm một bản triển khai bổ sung và một lập luận tin cậy
về quá trình biên dịch.

Để xem kiến trúc ba tầng quy tắc phân lớp, hãy xem
[Nhân tin cậy](./trusted-kernel.md). Để xem kiểm thử đối sai ba nhân —
bao gồm `kernel_v0` ở vị trí thuật toán thứ ba — hãy xem
[Kiến trúc ba nhân](./two-kernel-architecture.md).

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một bổ đề bảo toàn thứ tự tối thiểu được kiểm tra rành mạch dưới ranh giới tin cậy của nhân:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Bức tranh kiến trúc {#1-the-architectural-picture}

```text
Mô tả quy tắc phía Verum → bảng kê khởi động và trích dẫn
                                           ↓
.vproof → Certificate::verify trực tiếp → kiểm tra bảng kê/chính sách
                                           ↓
                              phán quyết vị trí sổ đăng ký kernel_v0
```

Bảng kê phân loại các quy tắc là đã giải tỏa về mặt cấu trúc, được quy kết
cho một khung, hoặc mang nghĩa vụ tồn đọng. Danh sách IOU tồn đọng rỗng
là một thuộc tính của phép phân loại đó. Nó không có nghĩa là mọi kết quả
được trích dẫn đã được phát lại chứng minh như một chứng minh cục bộ hoặc
tính đúng đắn của bản triển khai suy ra từ danh sách này.

## 2. 10 quy tắc tối thiểu {#2-the-10-minimal-rules}

| Quy tắc | Tệp | Trạng thái | Mô tả |
|---------|-----|------------|-------|
| K-Var | `rules/k_var.vr` | Proved | Tra cứu biến trong ngữ cảnh: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — phân tầng vũ trụ, đa hình trên các biểu thức mức (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Hình thành kiểu Π: `(A:U(n)) → (B:U(m))` trong `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Đưa vào λ: kiểu của thân dưới ràng buộc cho ra kiểu Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Khử áp dụng + phép thế |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | Rút gọn β `(λx.M) N ⤳ M[N/x]` bảo toàn kiểu |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | Tương đương η `λx.(f x) ≡ f` khi `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Định kiểu con (tính tích lũy vũ trụ) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Tiếp nhận tiên đề nhận biết nền tảng (chỉ Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Kiểm tra tính dương (Berardi 1998 — không dương ⇒ ⊥) |

Bảng kê khởi động mười quy tắc sử dụng `DischargeStatus` riêng của nó.
Nó phân loại bốn quy tắc là đã giải tỏa về mặt cấu trúc và sáu quy tắc là
`DischargedByFramework`. Nhãn đó ghi nhận một trích dẫn. Danh mục lược đồ
quy tắc nhân tách biệt sử dụng `UnverifiedFrameworkReference` cho các
trích dẫn chưa được xác minh và theo dõi tường minh các phán đoán mô hình
bị thiếu.
[Tiên đề khung](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Cổng kiểm toán `verum audit --kernel-v0-roster` duyệt qua bảng kê và
xác nhận mọi quy tắc đều có tệp `.vr` tương ứng. Độ lệch giữa bảng kê
và hệ thống tệp là một lỗi dựng.

## 3. Cơ sở tin cậy — những gì kiểm toán viên đọc {#3-trust-base-what-the-auditor-reads}

Cơ sở tin cậy đủ nhỏ để một kiểm toán viên đọc từ đầu đến cuối:

| Thành phần | Đóng góp tin cậy |
|---|---|
| Mô-đun `proof_checker` | trình kiểm tra CoC mở rộng (Π/Σ/Id, kiểu quy nạp có chỉ số bậc một và các định nghĩa cục bộ trong suốt với đa hình vũ trụ) — 17 quy tắc, `infer` + `check` hai chiều |
| Mã nguồn Verum `kernel_v0/` | bản phản chiếu 10 quy tắc có thể kiểm toán thủ công; một tệp cho mỗi quy tắc cộng các bổ đề tính đúng đắn |
| Trình xác minh bảng kê | kiểm tra kiểu cấu trúc + độ sạch kiểm toán bảng kê + dấu vết tính đúng đắn siêu cấp + điều phối nội tại nghiêm ngặt theo từng quy tắc |

Các mô tả phía Verum giúp phán đoán và nghĩa vụ có thể kiểm tra được ngay trong
ngôn ngữ. Một khẳng định tự lưu trữ hoàn chỉnh còn đòi hỏi việc thực thi
trình kiểm tra, bảo toàn qua trình biên dịch của nó và một chuỗi tin cậy
khởi động tường minh. Chỉ riêng việc đổi ngôn ngữ triển khai không giải tỏa
các nghĩa vụ đó.

## 4. Vai trò nhân đối sai {#4-the-differential-kernel-role}

`kernel_v0` là **vị trí thứ ba** trong
`verum audit --differential-kernel`:

| Vị trí | Triển khai | Trạng thái |
|--------|------------|------------|
| 1 | `proof_checker` (Thuật toán A — hai chiều + WHNF) | hoạt động |
| 2 | `proof_checker_nbe` (Thuật toán B — NbE) | hoạt động |
| 3 | `KernelV0Kernel` (Thuật toán C — trình xác minh theo bảng kê tiêu thụ bảng kê mã nguồn Verum `kernel_v0/`) | hoạt động |

Bất biến của cổng đối sai được củng cố: mọi chứng chỉ được so sánh
qua các vị trí sổ đăng ký đã chọn. Vị trí thứ ba phụ thuộc vào vị trí
thứ nhất; mọi bất đồng đòi hỏi kiểm tra cả kết quả kiểm tra hạng tử
lẫn kết quả chính sách.

## 5. Bố cục tệp {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← tổng quan kiến trúc
├── mod.vr                    ← bộ tổng hợp mô-đun
├── core_term.vr              ← kiểu quy nạp CoreTerm (phản chiếu proof_checker::Term)
├── context.vr                ← Context (ngăn xếp kiểu đánh chỉ số de Bruijn)
├── judgment.vr               ← phán đoán Γ ⊢ t : T (tính hợp kiểu)
├── soundness.vr              ← bổ đề tính đúng đắn cấp cao nhất
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← tổng quan bổ đề
    ├── mod.vr                ← bộ tổng hợp bổ đề
    ├── beta.vr               ← hợp lưu β (bổ đề Newman)
    ├── eta.vr                ← hợp lưu η
    ├── sub.vr                ← phản xạ/bắc cầu định kiểu con
    ├── subst.vr              ← bổ đề phép thế
    └── cartesian.vr          ← đóng Descartes của các ngữ cảnh
```

Mỗi tệp đều là mã nguồn Verum dễ đọc bằng mắt thường.

## 6. Độ chi tiết theo từng quy tắc — ví dụ minh họa `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Một tệp đại diện (`rules/k_var.vr`) cung cấp:

- Phán đoán: `Γ ⊢ Var(n) : Γ[n]` cho một ngữ cảnh hợp dạng.
- Mã hóa Verum `introduce_var` (được định nghĩa trong `judgment.vr` và
  xuất lại bởi `rules/k_var.vr`), trả về `Maybe<Derivation>` — một
  dẫn xuất biến khi tra cứu thành công, và `None` nếu ngược lại.
- Định lý tính đúng đắn về biên chỉ số số học `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  được chú thích bằng `@verify(formal)` và `@kernel_discharge("kernel_var_strict")`
  và được giải tỏa thông qua `proof by auto;`.

Mỗi tệp trong số 10 tệp quy tắc đều có cùng cấu trúc — phán đoán +
mã hóa + bổ đề + giải tỏa hoặc thừa nhận. Kiểm toán viên đọc tệp
từ đầu đến cuối mà không cần phụ thuộc ngoài.

## 7. Đọc danh sách khởi động {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` liệt kê tên quy tắc,
ký hiệu bổ đề, tệp nguồn và trạng thái khởi động của từng mục trong bảng kê.
Các hàng được phân loại là `discharged_by_framework` cũng bao gồm đường dẫn
bổ đề cục bộ, định danh khung và trích dẫn thượng nguồn. Phép kiểm toán đối chiếu
danh sách với các tệp nguồn. Việc kiểm tra chứng minh được trích dẫn và sự tương ứng
của nó với quy tắc khởi động đòi hỏi bằng chứng riêng.

## 8. Lý do có một bản phản chiếu riêng phía Verum {#8-why-a-separate-verum-side-mirror}

Bản phản chiếu làm lộ rõ các phán đoán dự kiến, các phụ thuộc của chúng và
cách trình bày ở mức mã nguồn. Nó hỗ trợ các kiểm tra trôi lệch bảng kê và
cung cấp một giao diện cho một trình kiểm tra Verum có thể thực thi về sau.

Cổng đối sai hiện có so sánh các thuật toán trực tiếp và NbE; vị trí khởi động
của nó bổ sung các kiểm tra trên bảng kê của bản phản chiếu trong khi tái sử dụng
phán quyết trực tiếp. Đây là hạ tầng kiểm toán hữu ích với ranh giới rõ ràng,
không phải bằng chứng cho thấy một bản triển khai thứ hai đang chạy bằng Verum.

## 9. Tham chiếu chéo {#9-cross-references}

- [Nhân tin cậy](./trusted-kernel.md) — kiến trúc quy tắc
  ba tầng.
- [Kiến trúc ba nhân](./two-kernel-architecture.md) —
  tầng đối sai nơi `kernel_v0` được đăng ký làm vị trí thuật toán
  thứ ba (Thuật toán C).
- [Tháp phản xạ](./reflection-tower.md) — tầng tính đúng đắn siêu cấp
  phía trên các nhân.
- [Cổng tính đúng đắn](./soundness-gates.md) — hình thức hóa
  ở mức vị từ.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md) —
  các cổng `--kernel-v0-roster` và `--soundness-iou`.
