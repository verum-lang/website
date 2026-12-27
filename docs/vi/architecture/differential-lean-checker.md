---
sidebar_position: 11
title: "Trình kiểm chứng đối chiếu Lean"
description: "Cổng kiểm tra đồng thuận theo từng chứng chỉ giữa nhân nền tảng tin cậy của Verum và tệp thực thi Lean độc lập (verum_replay_checker). Bộ kiểm thử chuẩn 24 chứng chỉ được chạy qua cả hai; kết luận trên từng chứng chỉ phải khớp nhau. Trong khi phát lại trên ba trình chứng minh kiểm tra hình thái siêu lý thuyết của bản xuất tính đúng đắn, cổng này kiểm tra nhân vận hành — cùng các phán quyết chấp nhận/từ chối như một bản cài đặt lại."
locale: "vi"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/vi/docs/architecture/differential-lean-checker"
---

# Trình kiểm chứng đối chiếu Lean {#differential-lean-checker}

> Trạng thái: cổng CI trọng yếu. Bộ kiểm thử chuẩn 24 chứng chỉ được chạy qua nhân nền tảng tin cậy và Lean ReferenceChecker trên mỗi bản phát hành; bất kỳ sai khác kết luận nào trên từng chứng chỉ sẽ làm kiểm toán thất bại.

## Bắt đầu nhanh {#quick-start}

Chạy một định luật kết hợp bị chặn mà các bộ kiểm tra chứng minh độc lập đều kiểm chứng giống hệt nhau song song với kiểm tra lúc chạy của nó:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Tại sao cổng này tồn tại {#1-why-this-gate-exists}

Bước kiểm toán lược đồ kiểm tra danh mục quy tắc đã khai báo và xuất ra các phán quyết định kiểu trừu tượng. Lean và Coq có thể phát lại các lược đồ quy tắc được hỗ trợ. Isabelle kiểm tra phân mảnh cấu trúc. Agda ghi nhận danh mục. [Kiểm chứng bằng trình chứng minh ngoài](./external-prover-verification.md)

Trình kiểm chứng đối chiếu đặt câu hỏi liệu bộ kiểm tra gốc và bản đối ứng Lean của nó có chấp nhận hoặc từ chối cùng một chứng chỉ hay không.

Một lỗi trong một trong hai nhân mà không lộ ra dưới dạng sai khớp hình thái siêu lý thuyết — chẳng hạn dịch chuyển de Bruijn sai, bỏ sót một trường hợp eta, phép thế không chính xác, hay sai lệch một đơn vị trong số học vũ trụ — chính xác là loại lỗi mà bộ kiểm tra siêu lý thuyết không thể bắt được. Giải pháp mang tính trụ cột là **chạy cùng một chứng chỉ qua cả hai bản cài đặt và so sánh các kết luận**.

Đó là `--differential-lean-checker`. Xem [§5](#5-bug-class-this-gate-is-designed-to-catch) để biết lớp lỗi tiêu biểu mà mẫu thiết kế này giúp phát hiện.

## 2. Hai nhân kiểm tra {#2-the-two-kernels}

| Nhân | Cài đặt |
|--------|----------------|
| **Nền tảng tin cậy (Trusted-base)** | Bộ kiểm tra kiểu hai chiều của nhân trên phép tính `Term` de Bruijn. Thẩm quyền phán quyết chính thức. |
| **Tham chiếu Lean (Lean reference)** | Bản cài đặt lại độc lập bằng Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) trên một ADT `Term` đồng nhất về mặt cấu trúc. Phản ánh bốn bất biến nhân đã được gia cố: tính đầy đủ η, bảo vệ tràn vũ trụ, giới hạn nhiên liệu WHNF và kiểm tra hợp lệ kiểu được tuyên bố. |

Hai bản cài đặt được viết tách biệt dựa trên cùng một đặc tả quy tắc định kiểu (`crates/verum_kernel/src/proof_tree.rs` và `crates/verum_proof/src/proof_checker.rs`) — chúng chỉ được phép bất đồng khi một trong hai có lỗi.

## 3. Bộ kiểm thử chuẩn 24 chứng chỉ {#3-the-24-cert-canonical-battery}

Bộ kiểm thử (`canonical_battery()` trong `crates/verum_kernel/src/canonical_battery.rs`) được chế tác thủ công để kiểm tra mọi đường dẫn trọng yếu của nhân và nằm trong crate nhân như một nguồn sự thật duy nhất: cùng 24 chứng chỉ đó đi qua cổng này (liên ngôn ngữ Rust↔Lean) **và** đi qua cổng N-nhân trong tiến trình ([kiểm tra đối chiếu ba nhân](./three-kernel-differential.md)). Việc chỉnh sửa bộ kiểm thử chỉ diễn ra tại một nơi; cả hai cổng tự động cập nhật độ phủ mới.

### Chứng chỉ nhánh chấp nhận (15 chứng chỉ — cả hai nhân đều phải chấp nhận) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID chứng chỉ | Hạng tử (Term) | Kiểu tuyên bố | Quy tắc nhân được kiểm tra |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ ở vũ trụ thấp nhất |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ ở tầng giữa tháp |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var tại `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var tại `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Hàm đồng nhất đa hình (độ sâu 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` của miền xác định/đối miền) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Biên đỉnh tháp vũ trụ |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + tra cứu binder vòng ngoài |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form ở vũ trụ cao hơn |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Mũi tên đồng nhất tại `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Tra cứu binder sâu (độ sâu 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv qua rút gọn β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form lồng nhau (độ sâu 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro lồng nhau (độ sâu 2) |

### Chứng chỉ nhánh từ chối (9 chứng chỉ — cả hai nhân đều phải từ chối) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID chứng chỉ | Hạng tử (Term) | Kiểu tuyên bố | Lý do từ chối |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | Vi phạm T-Univ (nhảy cóc một cấp vũ trụ) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | Biến không ràng buộc T-Var trong ngữ cảnh rỗng |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Sai khớp T-Conv (hàm bị tuyên bố là `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Sai khớp miền xác định T-App-Elim (`U(5)` so với `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim áp dụng cho một thực thể không phải hàm |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Phần tử kế tiếp chính xác của vũ trụ không bao giờ được quay vòng về `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Kiểm tra hợp lệ `claimed_type`: bản thân nó phải là một kiểu |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Sai khớp miền xác định T-App-Elim lồng nhau |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Sai khớp T-Conv (hàm bị tuyên bố là `U(1)`) |

Tổng cộng: 24 chứng chỉ (15 chấp nhận + 9 từ chối). Bộ kiểm thử này khép kín theo hồi quy — bất kỳ khiếm khuyết mới nào được phát hiện đối với nhân đều bổ sung một mục hồi quy vào `canonical_battery()`.

## 4. Giao thức {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 mục CanonicalCert          │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ nhân nền tảng      │           │ Tuần tự hóa bộ     │
  │ tin cậy            │           │ kiểm thử → tệp JSON│
  │                    │           └─────────┬──────────┘
  │ Certificate::      │                     │
  │ verify(cert)       │                     ▼
  │ cho từng chứng chỉ │           ┌────────────────────┐
  │                    │           │ lake build         │
  │ → Vec<Verdict>     │           │ verum_replay_      │
  └─────────┬──────────┘           │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Chạy tệp thực thi  │
            │                      │ Lean               │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → kết luận JSON    │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Kiểm tra chéo        │
                 │ tương đồng trường ok │
                 │ từng chứng chỉ       │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Tệp thực thi Lean (`verum_replay_checker`) là một mục tiêu Lake được định nghĩa trong `verification/external/lean/lakefile.toml`. Khung kiểm toán Rust (`load_differential_battery()` trong `crates/verum_cli/src/commands/audit.rs`) dựng nó theo yêu cầu (được lưu đệm sau lần dựng đầu tiên), sau đó gọi nó với đường dẫn JSON của bộ kiểm thử làm đối số dòng lệnh đầu tiên. Đầu ra được đọc từ stdout, phân tích cú pháp và đối chiếu với các kết luận của Rust.

Các kết luận chỉ so sánh theo trường `ok : Bool` — thẻ lỗi được lưu trữ để đọc chẩn đoán nhưng **không** yêu cầu phải khớp nhau giữa các bản cài đặt (các phân loại lỗi khác nhau là lựa chọn cài đặt, không phải khẳng định tính đúng đắn).

## 5. Lớp lỗi mà cổng này được thiết kế để bắt {#5-bug-class-this-gate-is-designed-to-catch}

Mẫu kiểm tra đối chiếu bắt các sai lệch thuật toán chỉ bộc lộ khi hai nhân có cấu trúc khác nhau đưa ra kết luận trái ngược trên cùng một đầu vào. Một trường hợp tiêu biểu trong bộ hồi quy: biên đỉnh tháp vũ trụ. Khi bộ kiểm chứng chứng chỉ của nhân suy diễn kind của `claimed_type`, một `Universe(u32::MAX)` sẽ kích hoạt `UniverseOverflow` ở phần tử kế tiếp của nó — mặc dù `claimed_type` *vẫn* là một kiểu hợp lệ ở đỉnh tháp vũ trụ. Kiểu `Nat` của Lean không bị giới hạn, vì vậy một bản cài đặt Lean ngây thơ sẽ chấp nhận chứng chỉ trong khi nhân nền tảng tin cậy từ chối một cách chính xác.

Cách giải quyết của Verum: bước kiểm chứng chứng chỉ xem `UniverseOverflow` từ bước kiểm tra kind là «`claimed_type` nằm ở đỉnh tháp vũ trụ — vẫn là một kiểu». Bước kiểm tra đẳng thức theo định nghĩa sau đó giữa kiểu suy diễn được và kiểu tuyên bố sẽ bắt bất kỳ sai khớp kiểu thực sự nào ở phía hạ lưu. Chứng chỉ biên (`defect-2-univ-max-minus-one-ok`) vĩnh viễn là một phần của bộ hồi quy.

## Chứng chỉ vết tổng quát {#general-trace-certificates}

Bộ kiểm tra di động hỗ trợ đầy đủ khai báo kiểu dữ liệu bậc nhất, hàm tạo thuộc sở hữu, trường hàm tạo phụ thuộc, họ được đánh chỉ mục, quy nạp phụ thuộc và các định nghĩa cục bộ đã kiểm tra. Các miền chỉ mục tạo thành một kính thiên văn phụ thuộc (dependent telescope); chỉ mục kết quả hàm tạo và chỉ mục trường đệ quy phải kiểm tra hợp lệ theo nó. `verification/certificates/check_indexed_induction.py` thực hiện phát lại một định lý độ dài vectơ được đánh chỉ mục tổng quát và từ chối các chỉ mục hoặc bằng chứng quy nạp bị thay đổi. Bộ kiểm tra tham chiếu Lean độc lập tiêu thụ cùng một chứng chỉ đã tuần tự hóa; nó không chọn quy tắc chứng minh từ tên định lý hay siêu dữ liệu.

`verification/certificates/generate_conservative_refinement.py` dựng các chứng minh tổng quát đóng cho bảo toàn thực thi hữu hạn và bảo toàn quan sát. Chúng lượng hóa trên các kiểu trạng thái và hành động, hàm chuyển tiếp, nâng hành động phụ thuộc trạng thái và phép chiếu. Tính giao hoán theo bước được yêu cầu tại mọi hành động hợp lệ được thực thi. Kết luận bảo toàn các trạng thái đã thăm cùng các kết quả riêng biệt tiếp tục, dừng và từ chối, bao gồm cả tải trọng kết thúc và từ chối. Bảo toàn quan sát còn yêu cầu thêm tính giao hoán quan sát theo từng điểm.

Chạy kiểm tra nghiệm thu từ thư mục gốc kho lưu trữ Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Trình chạy sử dụng tiến trình gốc bị giới hạn thực tế và bước phát lại Lean độc lập. Các mẫu đối chứng làm thay đổi trạng thái tiếp nối, phân loại kết quả, tải trọng, tính hợp lệ đệ quy và bằng chứng quan sát trong khi giữ nguyên phát biểu hình thức gốc. Việc từ chối phải đi tới bước kiểm tra chứng minh; một lỗi giải mã hay cạn ngân sách tài nguyên không được tính là mẫu đối chứng âm thành công.

Các chứng minh này là các định luật thực thi có điều kiện. Chúng không thiết lập chất lượng học tập, tìm kiếm hay lựa chọn, không bảo đảm sự sẵn có phổ quát của một trạng thái được nâng ban đầu, hay việc một runtime cụ thể cài đặt các tiền đề chuyển tiếp và chuyển giao. Sự đồng thuận với bộ kiểm tra tham chiếu độc lập cũng không cấu thành một chứng minh về tính đúng đắn trong phần cài đặt của bộ kiểm tra Rust.

## 6. Chạy cục bộ {#6-running-locally}

Chạy các lệnh từ thư mục gốc kho lưu trữ Verum. `verification/external/lean/lean-toolchain` chọn chính xác phiên bản Lean; hãy dùng bản ghim đó cho các kiểm tra cục bộ và CI thay vì duy trì một phiên bản thứ hai.

```bash
# Mặc định — chạy nhân nền tảng tin cậy + tệp thực thi Lean, báo cáo kết luận từng chứng chỉ.
verum audit --differential-lean-checker

# Đầu ra JSON để máy đọc. Bộ kiểm thử + kết luận Rust được lưu vào
# target/audit-reports/differential-lean/battery.json;
# kết luận Lean và kết luận cuối cùng xuất ra stdout.
verum audit --differential-lean-checker --format json
```

Điều kiện tiên quyết:
- Lean 4 qua elan: <https://leanprover.github.io/get_started/>
- Bước dựng Lake mang tính tăng dần: lần dựng đầu tiên biên dịch `verum_replay_checker`, và các lần chạy sau tái sử dụng tệp nhị phân đã lưu đệm.

## 7. Tích hợp vào CI {#7-wiring-in-ci}

Cổng này là một phần của `verum audit --bundle` (kiểm toán tổng hợp). Thêm vào ma trận GitHub Actions cùng với phát lại trên ba trình chứng minh:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (required for both gates)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Chế độ lỗi CI: nếu bất kỳ chứng chỉ nào bất đồng, khung kiểm tra thoát với mã khác không và in ra ID các chứng chỉ bất đồng cùng cả hai kết luận. Quy trình điều tra gỡ lỗi là:

1. Đọc `term` và `claimed_type` của chứng chỉ từ tệp JSON bộ kiểm thử.
2. Chạy từng bước trên cả hai bản cài đặt (bộ kiểm tra gốc qua `cargo test -p verum_proof` và `cargo test -p verum_kernel canonical_battery -- --nocapture`; Lean qua `lake env lean` trên `ReferenceChecker.lean`).
3. Nhân nào cho ra kết luận *sai* theo các quy tắc định kiểu trong `crates/verum_kernel/src/proof_tree.rs` và `crates/verum_proof/src/proof_checker.rs` chính là nhân có lỗi.

## 8. Bảo trì {#8-maintenance}

Khi **thêm một chứng chỉ mới** vào bộ kiểm thử:

1. Nối thêm một mục `CanonicalCert::accept(...)` hoặc `CanonicalCert::reject(...)` vào `canonical_battery()` trong `crates/verum_kernel/src/canonical_battery.rs`. Dùng ID dạng kebab-case ổn định để tham chiếu hồi quy về sau; `load_differential_battery()` trong `crates/verum_cli/src/commands/audit.rs` chiếu trực tiếp từ nguồn sự thật duy nhất này.
2. Chạy `verum audit --differential-lean-checker` và `verum audit --differential-kernel`. Bộ kiểm thử cập nhật phải đạt đồng thuận tuyệt đối trước khi hợp nhất (merge).

Khi **phát hiện một bất đồng giữa các nhân** (tức cổng thất bại):

1. Thêm một chứng chỉ hồi quy tối giản gây lỗi vào `canonical_battery()`.
2. Sửa (các) nhân hành xử sai và tài liệu hóa lớp khiếm khuyết trong chú thích của bộ kiểm thử chuẩn và các kiểm thử đơn vị của nhân.
3. Xác nhận chứng chỉ chuyển sang đồng thuận tuyệt đối trên mọi bộ kiểm tra.

## 9. Tham chiếu chéo {#9-cross-references}

- Phạm vi và các giả định của các lược đồ quy tắc được sinh ra được mô tả trong [Kiểm chứng bằng trình chứng minh ngoài](./external-prover-verification.md).
- [Nhân tin cậy](./trusted-kernel.md) — TCB mà cổng này đóng vai trò một lớp ý kiến thứ hai mang tính đối chiếu.
- [Bề mặt CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates) — bảng đầy đủ các cờ kiểm toán.
