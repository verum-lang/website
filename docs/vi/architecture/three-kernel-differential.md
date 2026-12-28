---
sidebar_position: 12
title: "Kiểm tra Đối chiếu Ba Nhân"
description: "Cổng đồng thuận N chiều trên bộ kiểm thử chuẩn 24 chứng chỉ: Khe A (proof_checker hai chiều + WHNF), Khe B (proof_checker_nbe chuẩn hóa theo lượng giá), Khe C (bộ kiểm chứng dựa trên bản kê khai kernel_v0). Hai thuật toán kiểm tra hạng thức và một lớp bao chính sách kiểm tra trực tiếp được đối chiếu theo từng chứng chỉ; bất đồng sẽ làm cuộc kiểm toán thất bại."
locale: "vi"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/vi/docs/architecture/three-kernel-differential"
---

# Kiểm tra Đối chiếu Ba Nhân {#three-kernel-differential}

> Trạng thái: cổng CI trọng yếu. Bộ kiểm thử chuẩn 24 chứng chỉ được
> chạy qua cả ba khe kiểm chứng đã đăng ký trong tiến trình ở mỗi
> bản phát hành; bất đồng phán quyết theo từng cặp sẽ làm cuộc kiểm toán thất bại.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một đồng nhất thức số học phân phối rõ ràng mà cả ba nhân đối chiếu đều kiểm tra đồng nhất:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Lý do cổng này tồn tại {#1-why-this-gate-exists}

Cuộc kiểm toán lược đồ nhân kiểm kê 38 quy tắc. Quá trình phát lại
bên ngoài kiểm tra tập con được mã hóa bởi từng bộ chứng minh được chọn.
[Kiểm chứng bằng bộ chứng minh bên ngoài](./external-prover-verification.md)

Cổng trình kiểm tra Lean đối chiếu kiểm tra **phán quyết của nhân thời
gian chạy đối chiếu với một bản cài đặt lại Lean độc lập xuyên ngôn ngữ**
([trình kiểm tra Lean đối chiếu](./differential-lean-checker.md)).

Không cổng nào trong số đó kiểm tra câu hỏi:

> *Liệu nhiều bản cài đặt nhân bên trong tiến trình có nhất quán
> với nhau hay không?*

Nền tảng tin cậy (`crates/verum_proof/src/proof_checker.rs`, được tái xuất
bởi `verum_kernel`, xem [Ranh giới Tin cậy của Nhân](./trusted-kernel.md))
thực hiện kiểm tra kiểu hai chiều với phép thế tường minh + WHNF.
Sổ đăng ký cũng chứa hai khe kiểm chứng khác:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Chuẩn hóa theo lượng giá (Normalisation by Evaluation). Lượng giá ngữ nghĩa
  dựa trên bao đóng + trích dẫn chỉ số theo tầng (level-indexed quote).
  Thuật toán khác; cùng quan hệ đầu vào/đầu ra.
* **Bộ kiểm chứng bản kê khai `kernel_v0`** — neo trên phán quyết
  cấu trúc của nền tảng tin cậy, sau đó thực hiện các kiểm tra tính vững
  chắc siêu lý thuyết **trực giao**: mọi quy tắc `kernel_v0` phải sạch
  kiểm toán, dấu chân tính vững chắc siêu lý thuyết phải vừa khít
  `ZFC + 2 strongly-inaccessibles`, mọi strict-intrinsic theo từng quy tắc
  phải điều phối dương tính qua sổ đăng ký chuẩn.

Khe B có thể phơi bày các khiếm khuyết kiểm tra hạng thức trong Khe A
vì thuật toán lượng giá của nó khác biệt. Khe C gọi Khe A rồi bổ sung
các kiểm tra chính sách; nó dùng chung bất kỳ phán quyết hạng thức nào
từ lời gọi đó. Do đó, sự đồng thuận trên cả ba khe không đồng nghĩa với
ba phép dẫn xuất độc lập. Các thuật toán hạng thức cũng dùng chung cú pháp
và các hàm trợ giúp tầng vũ trụ (universe-level).

Xem [§4](#4-bug-class-this-gate-is-designed-to-catch) để biết
lớp lỗi tiêu biểu mà thiết kế này làm lộ diện.

## 2. Ba nhân {#2-the-three-kernels}

| Khe | Thuật toán |
|-----|-----------|
| **A** | Kiểm tra kiểu hai chiều với phép thế tường minh + WHNF (`proof_checker.rs`). Nền tảng tin cậy. |
| **B** | Chuẩn hóa theo lượng giá với các bao đóng + trích dẫn chỉ số theo tầng (`proof_checker_nbe.rs`). Khác biệt về cấu trúc so với Khe A. |
| **C** | Bộ kiểm chứng tính vững chắc siêu lý thuyết dựa trên bản kê khai (`kernel_v0`). Neo trên phán quyết cấu trúc của Khe A, sau đó duyệt sổ đăng ký quy tắc khởi động để khẳng định độ sạch kiểm toán + dấu chân tính vững chắc siêu lý thuyết + điều phối strict-intrinsic. |

`KernelRegistry` mặc định đăng ký cả ba khe. Một khe mới phải chỉ rõ
phép tính, các phụ thuộc tin cậy và hành vi hoàn tất trước khi có thể
tham gia đối chiếu một cách có ý nghĩa.

## 3. Bộ kiểm thử chuẩn {#3-the-canonical-battery}

Một thư viện 24 chứng chỉ duy nhất — sổ đăng ký bộ kiểm thử chuẩn —
là nguồn chân lý cho **mọi** cuộc kiểm toán đối chiếu nhân.
Cả cổng này và `--differential-lean-checker` đều tiêu thụ nó;
cổng này chạy bộ kiểm thử qua Khe A / B / C, còn cổng kia chạy qua
nhân Rust + tệp thực thi Lean ReferenceChecker. Một bộ kiểm thử,
hai cổng, độ phủ bổ trợ lẫn nhau.

Bộ kiểm thử bao gồm:

| Phần | Mã chứng chỉ | Các quy tắc nhân được thực thi |
|------|--------------|--------------------------------|
| Khởi tạo vũ trụ | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + biên đỉnh tháp vũ trụ |
| Tra cứu biến | `var0-empty-ctx-fails` | T-Var (âm tính) |
| Đồng nhất | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Đồng nhất đa hình | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (độ sâu 2) |
| Khởi tạo Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Áp dụng | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Biên tràn vũ trụ | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Từ chối `Universe(u32::MAX)` + lối thoát đỉnh tháp |
| Xác thực kiểu tuyên bố | `defect-4-claimed-is-value` | `claimed_type` tự thân phải là một kiểu |
| Hàm hằng | `const-fn` | T-Lam-Intro độ sâu 2 |
| Ràng buộc sâu | `deep-var` | T-Var độ sâu 3 |
| Biểu thức rút gọn η | `eta-via-id-application` | T-Conv qua η |
| Không khớp kiểu | `id-claimed-as-universe` | T-Conv (âm tính) |

Tổng cộng: 24 chứng chỉ. Việc thêm một mục mới sẽ ghim một bài kiểm thử
hồi quy cho mọi nhân — chứng chỉ tự động đi qua Khe A / B / C và qua
Lean ReferenceChecker.

## 4. Lớp lỗi mà cổng này được thiết kế để bắt {#4-bug-class-this-gate-is-designed-to-catch}

Mô hình đối chiếu bắt các lỗi thuật toán chỉ lộ diện khi
hai nhân có cấu trúc khác nhau bất đồng trên cùng một đầu vào.
Hai trường hợp tiêu biểu mà cổng đã bắt được:

1. **Tràn vũ trụ ở đỉnh tháp.** Nhân NbE (Khe B) đã chấp nhận
   `Universe(u32::MAX) : Universe(0)` vì nhánh `Term::Universe(n)`
   của nó dùng phép cộng ngây thơ `n + 1`, quay vòng về 0 trong các
   bản dựng phát hành — trong khi nhân hai chiều (Khe A) từ chối
   đúng đắn. Cả hai nhân hiện đều đi qua `Level::checked_succ`,
   trả về `None` (→ `UniverseOverflow`) khi vật mang cụ thể chạm
   `u32::MAX`. Các vật mang ký hiệu (`Var`/`Succ`/`Max`) không giới hạn
   nên hiện tượng tràn là bất khả thi theo cấu trúc.

2. **Áp dụng trên một đầu không phải hàm.** Nhân NbE đã chấp nhận
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` vì nhánh dự phòng của
   `apply_value` âm thầm bỏ qua phép áp dụng. Khe A từ chối qua
   `NotAFunction`; sự sụp đổ âm thầm của Khe B đã cho ra một kết quả
   chấp nhận sai. Được sửa bằng cách đưa vào `Neutral::NStuck(Arc<Value>)`:
   các đầu không phải hàm được bọc thành `NApp(NStuck(f), x)` để
   `def_eq` nhìn thấy phép áp dụng về mặt cấu trúc và không bao giờ
   đồng nhất `App(stuck, x)` với `stuck` trần. Cùng cổng kiểm tra đó
   hiện bọc cả `Fst`/`Snd` và `J(_, _, scrutinee)` trên các đối tượng
   xét duyệt (scrutinee) không chuẩn tắc.

Trong cả hai trường hợp, lỗi hẳn đã âm thầm đi vào bản dựng phát hành
của NbE. Cổng đối chiếu đã bắt được chúng ngay trong lần chạy đầu tiên
đối với bộ kiểm thử chuẩn; cả hai trường hợp biên hiện đều được ghim
thành các bài kiểm thử hồi quy + các bất biến fuzz theo thuộc tính.

## 5. Chạy cục bộ {#5-running-locally}

```bash
# Mặc định — chạy cả ba nhân, in ma trận phán quyết theo từng chứng chỉ.
verum audit --differential-kernel

# Đầu ra JSON để máy xử lý. Báo cáo được ghi vào
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Không có phụ thuộc bên ngoài — cả ba nhân thực thi bên trong tiến trình bằng Rust.

## 6. Tích hợp trong CI {#6-wiring-in-ci}

Là một phần của `verum audit --bundle` (cuộc kiểm toán tổng hợp).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Chế độ thất bại CI: báo cáo liệt kê từng chứng chỉ bất đồng kèm theo
nhân nào chấp nhận và nhân nào từ chối. Quy trình điều tra gỡ lỗi:

1. Đọc `term` và `claimed_type` của chứng chỉ từ
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Chạy từng bước độc lập các nhân đang bất đồng. Mỗi nhân có
   điểm vào `verify` riêng; đánh dấu bước rút gọn bị lỗi.
3. Nhân nào cho ra phán quyết *sai* theo các quy tắc định kiểu trong
   `crates/verum_kernel/src/proof_tree.rs` và
   `crates/verum_proof/src/proof_checker.rs` chính là nơi có lỗi.

## 7. Bảo trì {#7-maintenance}

Khi **thêm một chứng chỉ** vào bộ kiểm thử chuẩn:

1. Nối thêm một `CanonicalCert::accept(id, term, claimed_type)` (hoặc
   `::reject(...)`) vào `canonical_battery()` trong
   `crates/verum_kernel/src/canonical_battery.rs`. Mỗi chứng chỉ mang
   kết quả kỳ vọng của nó qua trường `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected`, v.v.), nên
   không có bảng phán quyết song song nào cần phải đồng bộ thủ công.
2. Chạy `verum audit --differential-kernel` và
   `verum audit --differential-lean-checker`. Cả hai cổng phải đạt được
   sự đồng thuận nhất trí, và các bài kiểm thử kiểm chứng nhanh theo từng
   nhân phải khớp với `cert.expected_outcome`, trước khi hợp nhất.

Khi **phát hiện bất đồng giữa các nhân**:

1. Kiểm toán báo cáo để xem khe *nào* bất đồng.
2. Đối chiếu chéo phán quyết của Khe A với các quy tắc định kiểu —
   Khe A là nền tảng tin cậy, nên nó đúng trừ phi bản thân các quy tắc
   định kiểu đã thay đổi.
3. Sửa khe hành xử sai và ghi chép lớp khiếm khuyết vào phần chú thích
   của bộ kiểm thử chuẩn cũng như các bài kiểm thử đơn vị của nhân.
4. Xác nhận sự bất đồng chuyển thành nhất trí hoàn toàn.

## 8. Tham chiếu chéo {#8-cross-references}

- [Nhân Tin cậy](./trusted-kernel.md) — Khe A.
- [Trình kiểm tra Lean Đối chiếu](./differential-lean-checker.md) —
  phần bổ sung xuyên ngôn ngữ (nhân nền tảng tin cậy ↔ Lean
  ReferenceChecker trên cùng bộ kiểm thử chuẩn).
- Để xem độ phủ theo từng backend của các lược đồ quy tắc được xuất, xem
  [Kiểm chứng bằng bộ chứng minh bên ngoài](./external-prover-verification.md).
- [Bề mặt CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — bảng đầy đủ các cờ kiểm toán.
