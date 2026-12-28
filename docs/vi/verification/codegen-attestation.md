---
sidebar_position: 11
title: "Chứng thực sinh mã — biên dịch có kiểm chứng kiểu CompCert"
description: "Chứng thực giải tỏa bởi nhân theo từng lượt cho sáu lượt sinh mã, theo dõi các trạng thái Discharged, DischargedByFramework, AdmittedWithIou và NotYetAttested."
slug: "/vi/docs/verification/codegen-attestation"
locale: "vi"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Chứng thực sinh mã — biên dịch có kiểm chứng kiểu CompCert {#codegen-attestation-compcert-style-verified-compilation}

Một chứng minh cho `theorem T` chỉ đúng đắn tới mức mà *trình biên dịch*
tạo ra tệp nhị phân đang chạy cũng đúng đắn. Đường ống kiểm chứng của
Verum đưa các chứng minh qua `verum_kernel`; đường ống sinh mã
(VBC → LLVM → mã máy) đưa chúng qua sáu lượt (pass) chính tắc. **Chứng
thực sinh mã** (Codegen attestation) là bề mặt kiểm toán theo dõi,
*theo từng lượt*, liệu bất biến bảo toàn ngữ nghĩa của lượt đó đã được
nhân giải tỏa (kernel-discharged), được chấp nhận kèm một IOU công bố
sẵn, hay chưa được chứng thực (`NotYetAttested`).

Kỷ luật này phản chiếu **CompCert** (Leroy 2009), vốn gắn các *định lý
mô phỏng* theo từng lượt để chứng minh mỗi pha của trình biên dịch bảo
toàn hành vi quan sát được. Bản kê khai chứng thực của Verum trong
`verum_kernel::codegen_attestation` ghi lại bất biến, nghĩa vụ chứng
minh và trạng thái giải tỏa của từng lượt để các lượt có thể tiến triển
độc lập từ các IOU được chấp nhận lên các chứng minh khung được trích
dẫn hoặc các chứng minh được nhân giải tỏa.

Trang này tài liệu hóa sáu định danh lượt, bốn trạng thái chứng thực,
bản ghi `PassAttestation` cùng lược đồ JSON, và cổng kiểm toán.

## Bắt đầu nhanh {#quick-start}

Mô hình hóa trạng thái chứng thực theo từng lượt được ghi nhận qua các lượt sinh mã chính tắc của Verum:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Sáu lượt sinh mã chính tắc {#1-the-six-canonical-codegen-passes}

Đường ống sinh mã AOT của Verum chạy qua sáu lượt chính tắc:

```text
   VBC bytecode
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  bất biến cấp phát thanh ghi tổng quát
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  bộ cấp phát quét tuyến tính
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  dạng cuối của LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  ranh giới hộp đen LLVM
   └──────────────────────────┘
        ↓
   tệp nhị phân gốc
```

Mỗi mục trong `CodegenPassId` mang theo một *bất biến mô phỏng* khẳng
định rằng lượt đó bảo toàn hành vi quan sát được, đi cặp với một hàm
nội tại giải tỏa bởi nhân đặt tên là `kernel_<pass_tag>_preserves_semantics`
và một mô-đun trích dẫn tại `core/verify/codegen_soundness/<pass_tag>.vr`.

| Lượt | Thẻ | Hiện thực hóa | Hàm nội tại nhân |
|------|-----|----------------|------------------|
| Hạ bậc VBC | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| Xây dựng SSA | `ssa_construction` | LLVM `mem2reg` (ủy quyền) | `kernel_ssa_construction_preserves_semantics` |
| Cấp phát thanh ghi | `register_allocation` | bất biến tổng quát | `kernel_register_allocation_preserves_semantics` |
| Cấp phát thanh ghi quét tuyến tính | `linear_scan_regalloc` | bộ cấp phát mặc định | `kernel_linear_scan_regalloc_preserves_semantics` |
| Phát LLVM IR | `llvm_emission` | phần đuôi của đường ống AOT | `kernel_llvm_emission_preserves_semantics` |
| Phát mã máy | `machine_code_emission` | backend LLVM (hộp đen) | `kernel_machine_code_emission_preserves_semantics` |

Ranh giới `MachineCodeEmission` là *điểm chuyển giao tin cậy* — vượt qua
điểm này, công việc diễn ra bên trong LLVM, vốn nằm ngoài TCB của Verum.
Do đó, chứng thực tại lượt này là một *dấu mốc ranh giới* (với tải trọng
mang nghĩa "chúng ta tin tưởng LLVM tại điểm này") thay vì một chứng minh
giải tỏa nội bộ.

## 2. Bốn trạng thái chứng thực {#2-the-four-attestation-statuses}

`AttestationStatus` là bí danh kiểu cho enum
[`DischargeStatus`](./trusted-kernel.md) chính tắc dùng chung với bản kê
khai `kernel_v0`. Một nguồn chân lý duy nhất xuyên suốt mọi bản kê khai
của Verum theo dõi việc giải tỏa tính đúng đắn.

`DischargeStatus` có bốn hàm tạo:

| Trạng thái              | Tải trọng | Ý nghĩa |
|-------------------------|---------|---------|
| `Discharged`            | —       | Được chứng minh nội bộ bởi nhân. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — ví dụ `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Được phân giải bởi một khung thượng nguồn đã đăng ký. |
| `AdmittedWithIou`       | `{ iou }` — định danh của nghĩa vụ đã nêu tên nhưng chưa giải quyết. | Khoảng trống được chấp nhận tường minh; chưa sạch kiểm toán. |
| `NotYetAttested`        | —       | Chưa có chứng thực nào được ghi nhận; chỉ tin cậy qua rà soát mã nguồn. |

| Trạng thái | Sạch kiểm toán | Ý nghĩa |
|--------|:-----------:|---------|
| `Discharged` | Có | Lượt mang theo một chứng minh mô phỏng *được nhân giải tỏa*. Nghĩa vụ chứng minh đi kèm đã được cơ giới hóa và kiểm tra lại qua cơ sở tin cậy. |
| `DischargedByFramework` | Có | IOU của lượt đã được **phân giải** bởi một chứng minh thượng nguồn đã thẩm định trong một khung đã đăng ký (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Bộ ba trích dẫn `(lemma_path, framework, citation)` ghim một tạo tác thượng nguồn cụ thể mà người thẩm định có thể kiểm chứng độc lập. **Chấp nhận được ở mức L4.** |
| `AdmittedWithIou { iou }` | Không | Lượt được chấp nhận kèm một IOU thuộc tính cấu trúc *được nêu tên nhưng chưa giải quyết*. Tải trọng `iou` nêu tên bổ đề còn thiếu — minh bạch về khoảng trống, và không đạt mức L4 nếu thiếu trích dẫn thượng nguồn đã ghim hoặc chứng minh bởi nhân. |
| `NotYetAttested` | Không | Lượt *không* có chứng thực — chỉ được tin cậy dựa trên rà soát mã nguồn. |

### 2.1 Vòng đời giải tỏa {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (chưa có chứng minh) (IOU đã nêu tên    (đã phân giải bởi         (đã chứng minh,
                         nhưng chưa xong)   chứng minh thượng nguồn)  nhân đã kiểm tra)
   tin cậy qua rà soát  khoảng trống minh  ủy quyền tin cậy          chịu tải trực tiếp
   mã nguồn             bạch kèm bổ đề     chấp nhận được mức L4     tương đương CompCert
```

Mỗi bước chuyển tiếp thu hẹp bề mặt mở rộng tin cậy xuống một mức. Vị từ
`is_audit_clean()` trả về `true` cho hai trạng thái ngoài cùng bên phải;
cả hai đều được chấp nhận ở mức L4 cho phán quyết *sạch* (clean) của cổng
kiểm toán.

Mọi lượt trong `verum_kernel::codegen_attestation::manifest()` đều mang
`AdmittedWithIou` với một IOU tài liệu cụ thể (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 và Wang-Wilke-Leroy
POPL 2020 §6) cùng một khai báo `core/verify/codegen_soundness/<tag>.vr`
tương ứng. Việc thăng hạng lên `DischargedByFramework` đòi hỏi ghim từng
trích dẫn thượng nguồn dưới dạng một bộ ba có cấu trúc
`(lemma_path, framework, citation)`.

Để xem ví dụ minh họa về các mục `DischargedByFramework`, bản kê khai
`kernel_v0` ghi nhận sáu quy tắc được khung giải tỏa — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` và `K-Sub` — với các
trích dẫn `mathlib4` / `lean4_stdlib`. Xem [kernel_v0](./kernel-v0.md) §7.

## 3. Bản ghi PassAttestation {#3-the-passattestation-record}

Mỗi mục trong `verum_kernel::codegen_attestation::manifest()` là một
`PassAttestation` mang bốn trường (với `kernel_intrinsic` được suy dẫn
qua `pass.kernel_intrinsic_name()` và được đưa vào báo cáo kiểm toán
JSON):

| Trường              | Vai trò |
|---------------------|------|
| `pass`              | Định danh `CodegenPassId` của lượt sinh mã đang được chứng thực (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Phát biểu một dòng về hành vi quan sát được mà lượt bảo toàn. |
| `proof_obligation`  | Định lý mô phỏng cụ thể hoặc nghĩa vụ ranh giới cần thiết để giải tỏa bất biến. |
| `status`            | Trạng thái chứng thực (`AttestationStatus`, bí danh cho `DischargeStatus`). |

`proof_obligation` phát biểu nguyên văn mục tiêu mô phỏng hình thức
trong báo cáo kiểm toán:

- **VBC Lowering**: với mọi hạng tử AST định kiểu đúng `e` và ngữ cảnh
  đánh giá `K`, `K[e] ⇓ v` khi và chỉ khi `lower(K)[lower(e)] ⇓ lower(v)`
  trong ngữ nghĩa vận hành của VBC.
- **SSA Construction**: với mọi điểm `alloca` `a` được nâng thành giá trị
  SSA `v`, các lệnh đọc bị chi phối bởi lệnh ghi định nghĩa của `a` sẽ
  đánh giá thành `store(v)` sau `mem2reg`.
- **Register Allocation**: phủ khoảng sống / khoảng hoạt động (live-range
  / interval covering) của mọi thanh ghi ảo khớp với luồng dữ liệu đầu
  vào tại mọi điểm chương trình.

Các bất biến và nghĩa vụ xuất hiện nguyên văn trong đầu ra kiểm toán để
kiểm toán viên có thể xem xét trực tiếp mà không qua diễn dịch.

## 4. Cổng kiểm toán — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` đọc `verum_kernel::codegen_attestation::manifest()`,
kiểm tra chéo rằng mọi mục không ở trạng thái chờ đều có cả tệp trích dẫn
`core/verify/codegen_soundness/<tag>.vr` khớp lẫn bộ điều phối hàm nội tại
`kernel_<tag>_preserves_semantics` đã đăng ký, in bản tóm tắt dạng thuần
hoặc JSON (`--format plain|json`), và ghi
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

Báo cáo JSON ghi nhận `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` và mảng đầy đủ theo từng lượt
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Thiếu trích dẫn `.vr` hoặc thiếu
bộ điều phối nhân sẽ làm bước kiểm tra chéo thất bại.

## 5. Sơ đồ ủy quyền tin cậy {#5-the-trust-delegation-diagram}

Lớp chứng thực sinh mã nằm *giữa* chứng minh phía nhân của `theorem T`
và tệp nhị phân đang chạy:

```text
   theorem T ─[ nhân kiểm tra lại ]──► chứng minh được chấp nhận
                                              │
                                              │ người dùng gọi verum build
                                              ▼
   mã byte VBC của chương trình chứa T
                │
                │  sáu lượt sinh mã, mỗi lượt mang theo một
                │  chứng thực bảo toàn ngữ nghĩa
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → chứng minh nhân│
                │  DischargedByFramework → chứng minh trích dẫn │
                │  AdmittedWithIou       → IOU được nêu tên   │
                │  NotYetAttested        → chỉ rà soát mã │
                └──────────────────────────────────────┘
                │
                ▼
   tệp nhị phân đang chạy thỏa mãn T về mặt vận hành
```

Một tệp nhị phân được kiểm chứng đầy đủ khi và chỉ khi *mọi* lượt đều
được giải tỏa. Ngược lại, biên niên sử kiểm toán ghi lại khoảng trống
một cách tường minh — lượt nào đã giải tỏa, lượt nào ủy quyền cho khung
được trích dẫn, lượt nào mang IOU và lượt nào chỉ qua rà soát — để biên
tin cậy luôn có thể liệt kê được.

## 6. Ý nghĩa thực tiễn {#6-why-this-matters-in-practice}

Nếu không có chứng thực sinh mã, khoảng trống "nhân đã chấp nhận `T`
nhưng LLVM có thể biên dịch sai nó" sẽ vô hình đối với biên niên sử kiểm
toán. Một lỗi trong (chẳng hạn) bước xây dựng SSA sẽ âm thầm tạo ra một
tệp nhị phân vi phạm `T` dù `verum verify` báo thành công.

CompCert đã chứng minh rằng khoảng trống này có thể được theo dõi và
khép kín theo từng lượt cho một trình biên dịch C thực tế. Verum áp dụng
chính kỷ luật chứng thực theo từng lượt đó cho đường ống VBC → LLVM →
mã máy.

Vai trò của cổng kiểm toán là hạch toán tường minh biên tin cậy: các
kiểm toán viên đọc biên niên sử của một tệp nhị phân do Verum xây dựng
sẽ thấy rõ lượt nào có chứng minh đã giải tỏa, lượt nào mang IOU được
nêu tên và lượt nào dựa vào rà soát mã nguồn.

## 7. Các cổng kiểm toán cơ giới hóa liên quan {#7-the-mechanisation-roadmap}

Việc theo dõi cơ giới hóa theo từng lĩnh vực nằm trong
`verum_kernel::mechanisation_roadmap` và
`verum_kernel::codegen_attestation`, được phơi bày qua ba cờ kiểm toán:

- `verum audit --htt-roadmap` — bảng độ phủ cơ giới hóa Lý thuyết Topos
  Bậc cao của Lurie (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — bảng độ phủ cơ giới hóa phạm trù trình
  bày được cục bộ (locally presentable category) Adámek-Rosický.
- `verum audit --codegen-attestation` — bộ theo dõi chứng thực sinh mã
  theo từng lượt (chính là cổng này).

## 8. Tham chiếu chéo {#8-cross-references}

- [Nhân tin cậy](./trusted-kernel.md) — lớp giải tỏa nhân mà chứng thực
  sinh mã xây dựng trên đó.
- [Kiến trúc ba nhân](./two-kernel-architecture.md) — kiểm tra vi phân
  trên nhân.
- [Tháp phản chiếu](./reflection-tower.md) — lớp siêu đúng đắn.
- [Các cổng tính đúng đắn](./soundness-gates.md) — hình thức hóa ở mức
  vị từ.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md) — danh
  mục đầy đủ các cổng kiểm toán.
- [Kiến trúc → sinh mã](../architecture/codegen.md) — đường ống sinh mã
  ở mức hiện thực hóa.
- [Kiến trúc → mã byte VBC](../architecture/vbc-bytecode.md) — đầu vào
  cho VbcLowering.
