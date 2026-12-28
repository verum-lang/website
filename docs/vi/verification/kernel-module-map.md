---
sidebar_position: 5
title: "Bản đồ mô-đun nhân — danh mục hạ tầng tin cậy"
description: "Mọi mô-đun trong crate verum_kernel, chức năng của chúng, mức độ tin cậy đi kèm và cách các cổng kiểm toán sử dụng chúng."
slug: "/vi/docs/verification/kernel-module-map"
locale: "vi"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Bản đồ mô-đun nhân {#kernel-module-map}

Crate `verum_kernel` chứa các trình kiểm tra chứng minh, bộ máy suy luận,
sổ đăng ký siêu dữ liệu và các phép kiểm toán chẩn đoán. Việc nằm trong crate này
không trao thẩm quyền chứng minh cho mọi mô-đun. Bản đồ này phân biệt vai trò của chúng;
một cuộc rà soát độ tin cậy phải lần theo đường dẫn tiếp nhận cụ thể mà chứng chỉ sử dụng.

Để xem tổng quan kiến trúc phân tầng, hãy xem
[Nhân tin cậy](./trusted-kernel.md). Để xem các cổng kiểm toán
sử dụng các mô-đun này, hãy xem
[Giao thức kiểm toán](../architecture-types/audit-protocol.md).

---

## Bắt đầu nhanh {#quick-start}

Phân loại ranh giới tin cậy phân tầng của Verum giữa nhân lõi bất khả giản và tầng kiểm toán đối sai:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Kiểm tra ngữ cảnh định kiểu trong Verum {#inspecting-a-typing-context-in-verum}

Trong thư viện chuẩn, `core.verify.kernel_soundness.judgment.Context` sở hữu một chuỗi có thứ tự các ràng buộc tên và kiểu. Tạo ngữ cảnh rỗng bằng `Context.new()` và mở rộng nó bằng `bind`. Khi hai ràng buộc dùng chung một tên, `context_lookup` mượn kiểu gần nhất. Tên bị thiếu trả về `Maybe.None`. `context_length` đếm mọi ràng buộc, bao gồm cả các ràng buộc bị che khuất. Sử dụng `core_term_head` để kiểm tra dạng ngoài của một hạng tử được mượn trong khi ngữ cảnh vẫn giữ phần dữ liệu của nó.

## 1. Tầng tin cậy A — lõi bất khả giản {#1-trust-layer-a-the-irreducible-core}

Phần tối thiểu bắt buộc phải tin cậy để bảo đảm tính đúng đắn (soundness):

| Mô-đun | Vai trò |
|--------|---------|
| `proof_checker` | Trình kiểm tra Π/Σ/Id, quy nạp có chỉ số bậc nhất và `Let` trong suốt dựa trên phép thế (17 quy tắc): `infer` / `check` hai chiều, xử lý vũ trụ (universe), `whnf` giới hạn nhiên liệu và phép thế tránh bắt giữ biến. |
| `proof_checker_nbe` | Trình kiểm tra chuẩn hóa bằng ước lượng (normalization-by-evaluation) dùng bao đóng và trích dẫn đánh chỉ số theo mức. Xem [kiểm thử đối sai](./two-kernel-architecture.md) về kiểm tra đồng thuận trên các phán đoán được cung cấp. |
| `proof_checker_meta` | Các phép nâng vũ trụ, bao gồm `shift_universes` và `shift_universes_in_context`. Một phép biến đổi hạng tử không thiết lập nên định lý tự nhất quán. |
| `support` | Họ bộ chuẩn hóa `CoreTerm` dùng chung (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` trên trình điều phối giới hạn bởi `NORMALIZE_STEP_LIMIT`), phép thế tránh bắt giữ biến `substitute`, `definitional_eq` / `definitional_eq_with_axioms`, và các trình xác thực phong bì thất bại đóng `replay_smt_cert` / `replay_smt_cert_with_obligation` (xác thực lược đồ/mã băm phong bì và trả về `Err(KernelError::UnsupportedSmtCertificate)`). Các phép toán đối phân thớ (cofibration) và khoảng nằm riêng trong `cofibration.rs` và `interval.rs`. |
| `term` | Kiểu dữ liệu `CoreTerm` — biểu diễn hạng tử chứng minh. 32 hàm tạo bao gồm `Var` / `Constructor` / `Universe` / Π / Σ + lập phương (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + kiểu tinh chỉnh + thương (`Quotient` / `QuotIntro` / `QuotElim`) + quy nạp (`Inductive` / `Elim`) + phong bì SMT (`SmtProof`) + tiên đề khung + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Ngữ cảnh định kiểu (`Context`) + quy kết tiên đề khung (`FrameworkId`). Bề mặt: `extend` / `lookup` / `depth`; mỗi tiên đề đã đăng ký mang một `FrameworkId` để `verum audit --framework-axioms` có thể liệt kê toàn bộ tập tin cậy bên ngoài. |
| `errors` | `CheckError` / `KernelError` — bề mặt lỗi của nhân. |
| `verdict` | `VerificationVerdict` chuẩn tắc, bao gồm `StructuralOnly`. Phép tổng hợp bảo toàn các nghĩa vụ cấu trúc; chúng không thể trở thành chứng minh đã giải tỏa bằng cách kết hợp với các phán đoán được chấp nhận không liên quan. |
| `canonical_battery` | Bộ kiểm chuẩn 24 chứng chỉ — nguồn chân lý duy nhất được chia sẻ bởi `verum audit --differential-kernel` (N-nhân trong tiến trình) và `--differential-lean-checker` (Rust ↔ Lean). Mỗi `CanonicalCert` mang `expected_outcome` riêng (không có bảng tra cứu song song). |
| `equivalence` | Tương đương alpha của cú pháp `CoreTerm` có tên, so sánh tên ràng buộc theo vị trí binder bao gồm che khuất từ vựng trong khi bảo toàn danh tính tên tự do. |
| `antichain` | Chuẩn hóa chính tắc dùng chung (`minimal`) cho các dạng chuẩn tắc dàn phân phối hữu hạn dùng bởi đại số khoảng và đồng phân thớ. |
| `record_telescope` | Các phép toán bản ghi có tên được chi tiết hóa sang các quy tắc Σ thông thường của nhân thông qua phép thế có thứ tự và kế hoạch ghi từng phần. |

Đường dẫn tiếp nhận bản địa khả chuyển trong `verum_proof` sử dụng các trình kiểm tra
phép thế và chuẩn hóa cho một phán đoán chính xác. Chứng nhận mã nguồn bổ sung
trình phân tích cú pháp và bộ chi tiết hóa theo phạm vi vào đường dẫn đó. Các quy tắc
`CoreTerm` khác, bộ điều hợp bộ giải và bảng kê khởi động có các nghĩa vụ tin cậy riêng;
việc viện dẫn một trình kiểm tra bản địa không thiết lập tính đúng đắn của các bộ điều hợp đó.

---

## 2. Tầng tin cậy B — tầng đối sai và sổ đăng ký {#2-trust-layer-b-the-differential-and-registry-layer}

| Mô-đun | Vai trò |
|--------|---------|
| `differential` | Khung kiểm thử nhân đối sai — chạy mọi chứng chỉ qua mọi nhân đã đăng ký. |
| `differential_fuzz` | Bộ fuzz đột biến dựa trên thuộc tính trên sổ đăng ký nhân (ngữ pháp đột biến 11 biến thể). |
| `kernel_registry` | Đặc trưng sổ đăng ký N-nhân `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Thuật toán C) + bộ tổng hợp `verify_all` tạo ra một `AgreementVerdict`. |

Các mô-đun này làm nổi bật mức độ tin cậy *triển khai nhân* tại thời điểm kiểm toán
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Tầng tin cậy C — sổ đăng ký kiểm toán & tính đúng đắn siêu cấp {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Mô-đun | Vai trò |
|--------|---------|
| `zfc_self_recognition` | Sổ đăng ký kiểm toán `KernelRuleId` 7 quy tắc + phân rã ZFC + số đếm bất khả đạt (inaccessible) theo từng quy tắc. |
| `reflection_tower` | Các dấu vết phạm vi được khai báo và chẩn đoán phản xạ hữu hạn; `StructuralOnly`, không giải tỏa chứng minh ([tháp phản xạ](./reflection-tower.md)). |
| `reflection` | Các nguyên thủy phản xạ cấp siêu (mã hóa Gödel, phản xạ hạng tử). |
| `godel_coding` | Đánh số Gödel cho thao tác chứng minh cấp siêu. |

Các mô-đun này tổ chức siêu lý thuyết dự kiến và các chẩn đoán của nó. Một mẫu hữu hạn,
dấu vết bản số được khai báo hay mục tài liệu tham khảo không phải là chứng minh cho
định lý toán học được nêu tên. Cụ thể, sổ đăng ký này không tạo ra cách nào để vượt qua
các định lý bất toàn của Gödel.

---

## 4. Hệ thống kiểu kiến trúc (ATS-V) {#4-architectural-type-system-ats-v}

| Mô-đun | Vai trò |
|--------|---------|
| `arch` | Sáu nguyên thủy kiến trúc cấp cao nhất — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (quan hệ hợp thành nằm trong `arch_composition`, phân loại tầng MSFS nằm trong `MsfsStratum`). |
| `arch_parse` | Trình phân tích đối số đặt tên `@arch_module(...)` → `Shape`. |
| `arch_phase` | Pha kiểm tra kiểu kiến trúc — pha kiểm tra kiểu kiến trúc được đấu nối vào đường ống trình biên dịch. |
| `arch_anti_pattern` | Danh mục 46 phản mẫu (`ATS-V-AP-001`..`ATS-V-AP-046`) với mã lỗi ổn định bao phủ kiến trúc cấu trúc, MTAC, vệ sinh diễn đạt và tính trung thực chứng minh. |
| `arch_composition` | Đại số hợp thành `Shape ⊗ Shape`. |
| `arch_corpus` | Các bất biến kho ngữ liệu xuyên cog (phát hiện chu trình, hồi quy vòng đời bắc cầu). |
| `arch_mtac` | Các nguyên thủy Giải tích Kiến trúc Hình thái–Thời gian (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Các phép thăm dò phản ví dụ thực thi được — một phép thăm dò `Shape` + `DiagnosticContext` có thể bác bỏ cho mỗi mã danh mục phản mẫu. |
| `arch_rows` | Đại số hàng năng lực ưu tiên suy diễn (dàn không có đỉnh `⊤`, tích nguồn gốc, phép hợp thành `carry(T)`, và kiểm tra luồng miền). |
| `arch_counterfactual` | Bộ máy suy luận phản thực + trích xuất độ đo. |
| `arch_adjunction` | Trình phân tích cặp liên hợp (adjunction) cho tái cấu trúc (4 cặp liên hợp chuẩn tắc). |
| `arch_yoneda` | Trình kiểm tra tương đương Yoneda theo đặc tả ATS-V §20.7. |
| `arch_capability_inference` | Bản thể học quyền năng — bộ phân giải lời gọi nguyên thủy → `Capability` cấp dữ liệu cho `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Duyệt đồ thị ngang hàng bắc cầu cho các kiểm tra ATS-V nhiều bước (AP-019 FoundationDowngrade, v.v.). |

Để xem tài liệu bề mặt, hãy xem
[Kiến trúc như Kiểu (Architecture-as-Types)](../architecture-types/index.md).

---

## 5. Mục tiêu kiểm chứng & bộ điều phối {#5-verification-goals-dispatchers}

| Mô-đun | Vai trò |
|--------|---------|
| `verification_goal` | Kiểu `VerificationGoal` hợp nhất — bề mặt kiểm chứng duy nhất bao phủ hợp đồng hàm, mệnh đề định lý và vị từ kiểu tinh chỉnh. |
| `separation_logic` | Các nguyên thủy logic phân tách nhận biết heap — bề mặt kiểm chứng cho các chương trình có trạng thái ([logic phân tách](./separation-logic.md)). |
| `cert` | Phong bì bộ giải `SmtCertificate` không tin cậy (có phiên bản lược đồ, mang các byte vết mờ đục và mã băm nghĩa vụ). `replay_smt_cert` xác thực siêu dữ liệu phong bì và bác bỏ mọi phong bì được nhận diện với `KernelError::UnsupportedSmtCertificate` vì các vết bộ giải mờ đục thiếu bước tái dựng chứng minh có kiểm tra; các bộ giải tự động không được loại khỏi TCB bởi phong bì này. |
| `intrinsic_dispatch` | Điều phối chẩn đoán nội tại. Các cờ được tính toán và trích dẫn tạo ra bằng chứng cấu trúc; chúng không chứng minh định lý được đặt tên bởi một chú thích. |
| `inductive` | Đăng ký kiểu quy nạp + bộ duyệt tính dương nghiêm ngặt (`K-Pos`). |
| `infer` | Bộ máy suy luận kiểu cho bề mặt nhân rộng hơn. |

---

## 6. Hạ tầng phạm trù và lập phương {#6-categorical-and-cubical-infrastructure}

Một phần đáng kể của nhân cung cấp các nguyên thủy ∞-phạm trù và lập phương
được sử dụng bởi các kho chứng minh. Mỗi mô-đun tương ứng với một
cấu trúc toán học có tên:

| Mô-đun | Cấu trúc toán học |
|--------|-------------------|
| `adjoint_functor` | Định lý Hàm tử Liên hợp (HTT 5.5.2.9 / Special AFT) — quy tắc nhân thuật toán V0 dựng cặp liên hợp L ⊣ R từ các điều kiện tập nghiệm. |
| `cartesian_fibration` | Phân thớ Descartes / đối-Descartes (HTT 3.1) + Làm thẳng / Tháo thẳng (HTT 3.2.0.1) — các quy tắc nhân thuật toán. |
| `cofibration` | Giải tích đồng phân thớ lập phương — bao hàm khoảng và đại số công thức mặt. |
| `factorisation` | Hệ thống phân tích nhân tử trên (∞,1)-phạm trù — quy tắc nhân thuật toán V0 (HTT 5.2.8). |
| `grothendieck` | Phép dựng ∞-Grothendieck (HTT 5.1.4) — quy tắc nhân thuật toán. |
| `infinity_category` | Hạ tầng nhân (∞,n)-phạm trù bản địa. |
| `infinity_topos` | Hạ tầng (∞,1)-topos — quy tắc nhân thuật toán (Lurie HTT 6.1). |
| `interval` | Đại số khoảng De Morgan tự do (`IntervalLiteral` / `IntervalExpr`), tách biệt với các đồng phân thớ đầu mút và hạng tử vũ trụ kiểu thớ (fibrant). |
| `limits_colimits` | Giới hạn và đối giới hạn trong (∞,1)-phạm trù — quy tắc nhân thuật toán (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Song phạm trù phân số của Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Phạm trù con phản xạ (HTT 5.2.7) — quy tắc nhân thuật toán. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Các quy tắc `Glue` nghiêm ngặt dẫn xuất trên một mặt toàn phần hoặc phủ cục bộ hữu hạn (`GlueCover`), bao gồm phép chiếu trường `Equiv<T, A>` chuyên biệt và phép thế khoảng đơn tọa độ. |
| `truncation` | Phép cắt cụt bậc n τ_{≤n} cho (∞,1)-phạm trù — quy tắc nhân thuật toán V0 (HTT 5.5.6). |
| `universe_ascent` | Quy tắc nhân nhất quán phạm trù `K-Universe-Ascent` + `UniverseTier` — xác minh các áp dụng bộ siêu phân loại `M_stack(α)` đi lên hệ phân cấp vũ trụ một cách đúng đắn. |
| `whitehead` | Tiêu chuẩn Whitehead cho tương đương (∞,n) — quy tắc nhân thuật toán V0 (HTT 1.2.4.3 tổng quát hóa). |
| `yoneda` | Nhúng Yoneda + mở rộng ∞-Kan — các quy tắc nhân thuật toán. |

Các mô-đun này trích dẫn tài liệu toán học đã xuất bản; nội dung
của chúng được tiếp nhận dưới các dấu `@framework(...)` hiển thị với
[kiểm toán tiên đề khung](./framework-axioms.md).

---

## 7. Bộ điều hợp tính đúng đắn {#7-soundness-adapters}

| Mô-đun | Vai trò |
|--------|---------|
| `axiom` | Hàm tạo `CoreTerm::Axiom` — con đường duy nhất từ trích dẫn bên ngoài vào một hạng tử có thể kiểm tra trong nhân. |
| `framework_citation` | `@framework(name, "...")` → tầng dữ liệu `FrameworkCitation` + bộ thu thập bảng kê. |
| `accessibility` | Adámek-Rosický 1.26 — tính đóng đối giới hạn lọc λ thuật toán của các phạm trù khả tiếp cận κ (điểm tựa chịu lực thứ hai của MSFS sau phép dựng Grothendieck HTT 5.1.4; mở khóa MSFS §6.1 β-phần Bước 4 và phép dựng Bổ đề 10.3 (ι, r) dựa trên AR-AFT). |
| `foundation_profile` | Enum `FoundationProfile` — 10 biến thể trải dài họ ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), họ MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical`, và `Cic`. Điều khiển phân loại nền tảng theo kho + lọc kiểm toán. |
| `foreign_system` | Enum `ForeignSystem` — nguồn chân lý duy nhất cho 7 hệ thống chứng minh ngoài mà Verum xuất / kiểm tra lại (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Ghi lại các kết quả cầu nối được giả định tường minh trong `BridgeAudit` cho các thành phần tiêu thụ trình hỗ trợ khứ hồi và nhất quán. |
| `eps_mu` | Kiểm tra các điều kiện trên các hạng tử phân khớp (articulation) và thực thi (enactment) được cung cấp. Nhân chứng τ tổng quát vẫn là một giả định cầu nối. Do đó danh mục lược đồ bỏ qua quy tắc định kiểu `K_Eps_Mu` tổng quát. |
| `depth` | Các nhân chứng độ sâu lặp M cho họ tinh chỉnh — cả `m_depth` (giá trị hữu hạn, Diakrisis T-2f*, được dùng bởi `K-Refine` cơ sở) và `m_depth_omega` (giá trị thứ tự qua tiền tố dạng chuẩn Cantor dưới ε₀, Định lý 136.T phân tầng siêu hạn, được dùng bởi `K-Refine-omega`). |

### 7a. Mô-đun con `soundness/` {#7a-the-soundness-submodule}

Mô-đun con `soundness/` chứa các bộ phát mô hình quy tắc cho các trình trợ lý chứng minh
bên ngoài. Những bộ này tách biệt với chứng nhận mã nguồn bản địa. Một mô hình được tạo ra
có thể tự giả định các quy tắc định kiểu của riêng nó, đặt tiên đề cho một kết quả, hoặc
chứng minh một khẳng định trên một biểu diễn giản lược; việc một trình chứng minh bên ngoài
chấp nhận đơn lẻ không thiết lập tính đúng đắn của bản triển khai Verum hay sự tương ứng
với một định lý gốc trong kho. Các mô-đun bao gồm:

| Mô-đun | Vai trò |
|--------|---------|
| `soundness::mod` | Sở hữu danh mục trạng thái quy tắc chuẩn tắc, các giả định IOU đã đăng ký và các kiểm tra trôi lệch. Ghi nhận riêng rẽ các từ chối bản địa và các phán đoán mô hình bị thiếu. |
| `soundness::lean` | Phát các lược đồ `Typing` trừu tượng được hỗ trợ và chứng minh hàm tạo của chúng bằng Lean. |
| `soundness::coq` | Phát các lược đồ `Typing` trừu tượng được hỗ trợ và chứng minh hàm tạo của chúng bằng Coq. |
| `soundness::isabelle` | Phát một chứng minh cho phân mảnh cấu trúc bao gồm biến, vũ trụ, hàm phụ thuộc và cặp phụ thuộc. |
| `soundness::agda` | Phát một danh mục quy tắc bằng Cubical Agda. Tạo tác ghi lại các trích dẫn cùng các phần bị bỏ qua và không cung cấp chứng minh định kiểu nào. |
| `soundness::discharge_status` | Định nghĩa `DischargeStatus` riêng biệt được dùng bởi bảng kê khởi động và bảng kê chứng thực sinh mã. |
| `soundness::kernel_v0_manifest` | Bảng trình xác minh bảng kê `kernel_v0` (10 quy tắc khởi động: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Bộ duyệt phân giải phụ thuộc. Báo cáo `dependencies_resolved` tách biệt với `proof_status` và `unverified_theorems`; nó không kiểm tra kiểu các phép áp dụng chứng minh. |
| `soundness::corpus_export` | Bộ tuần tự hóa kho theo từng nền tảng. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Bộ dịch AST → biểu thức / kịch bản chiến thuật theo từng nền tảng. |

`verum audit --trust-extension-report` phân loại các quy tắc trong
`canonical_rules()` thành `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` hoặc `ModelUnavailable`. Phân loại `Proved`
liên quan đến lược đồ quy tắc trừu tượng. [Tiên đề khung](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Chứng thực sinh mã {#8-codegen-attestation}

| Mô-đun | Vai trò |
|--------|---------|
| `codegen_attestation` | Bảng kê giải tỏa nhân theo từng lượt sinh mã (các định lý mô phỏng kiểu CompCert). |

Cổng kiểm toán `verum audit --codegen-attestation` duyệt qua bất biến
theo từng lượt của mọi lượt sinh mã.

---

## 9. Hạ tầng chiến thuật + chứng minh {#9-tactic-proof-infrastructure}

| Mô-đun | Vai trò |
|--------|---------|
| `tactic_elaborator` | Chi tiết hóa chiến thuật sang hạng tử chứng minh — kết nối các thân chứng minh Verum (các khối `proof { ... }`) tới các giá trị `Certificate` có thể kiểm tra trong nhân thông qua `CoreTerm`. |
| `tactics_industrial` | Hạ tầng chiến thuật cấp công nghiệp — các chiến thuật sản xuất (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) đóng các mục tiêu con thông qua thủ tục quyết định hoặc đệ quy cấu trúc, **không** thông qua ủy thác SMT. |
| `proof_tree` | `KernelProofNode` + nền tảng phát lại cây chứng minh cho tiêu thụ định dạng chứng minh Verum bản địa, chuẩn tắc và ALETHE. |
| `proof_view` | Trình khám phá trạng thái chứng minh tương tác — bề mặt hiện tại để bước qua cây suy luận của nhân. |
| `mechanisation_roadmap` | Các bảng kê lộ trình cơ giới hóa HTT + Adámek-Rosický — quy tắc nhân thuật toán V0 ghim quỹ đạo từ các mục chấp nhận qua trích dẫn đến các phép giải tỏa được kiểm tra hoàn toàn trong nhân. |

---

## 10. Khứ hồi + đa định dạng {#10-round-trip-cross-format}

| Mô-đun | Vai trò |
|--------|---------|
| `round_trip` | So sánh các hạng tử được cung cấp thông qua các phép toán cấu trúc và dạng chuẩn tắc. `check_round_trip_v2` ghi lại các giả định cầu nối mà nó sử dụng. Danh mục lược đồ bỏ qua quy tắc định kiểu `K_Round_Trip` tổng quát. |
| `cross_format_gate` | Cổng cứng CI đa định dạng — ma trận độ phủ theo dõi chứng minh nào xuất được sang trình chứng minh nào, làm lộ các khoảng trống cho đường ống kiểm toán. |

Các mô-đun này ghi lại các kiểm tra dịch thuật và độ phủ. Ranh giới tiếp nhận công khai
[xuất chứng minh](./proof-export.md) vẫn tách biệt: việc xuất định lý ngoại lai có mất mát
bị từ chối thay vì được phát ra như một chứng chỉ.

---

## 11. Hiệu năng + bộ nhớ đệm {#11-performance-caching}

| Mô-đun | Vai trò |
|--------|---------|
| `normalize_cache` | `NormalizeCache` — ghi nhớ DashMap cho `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` khóa theo một mã băm cấu trúc ổn định; đường dẫn nhanh `definitional_eq`. |
| `ordinal` | Số học thứ tự bản địa cho nhân — dạng chuẩn Cantor với các mở rộng bản số lớn; được tiêu thụ bởi bộ máy độ sâu hình thái (`depth::m_depth_omega`) và tháp phản xạ. |

---

## 12. Điểm vào thư viện {#12-the-library-entry-point}

| Mô-đun | Vai trò |
|--------|---------|
| `lib` | `lib.rs` của crate — tái xuất API công khai cùng mã tích hợp (hằng số `KERNEL_RULE_NAMES`, tái xuất `KernelProofNode` của API công khai, trình hỗ trợ `record_inference`, v.v.). |

---

## 13. Tóm tắt số lượng mô-đun {#13-module-count-summary}

```text
Tầng A — lõi bất khả giản & cú pháp lõi : 12 tệp
Tầng B — đối sai / sổ đăng ký           :  3 tệp (gồm KernelV0Kernel trong kernel_registry.rs)
Tầng C — tính đúng đắn siêu cấp         :  4 tệp
ATS-V                                   : 14 tệp (gồm arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Mục tiêu kiểm chứng / bộ điều phối      :  6 tệp
Hạ tầng phạm trù & lập phương           : 19 tệp (16 ở cấp cao nhất + 3 tệp dưới total_glue/)
Bộ điều hợp tính đúng đắn               : 20 tệp (8 ở cấp cao nhất + 12 tệp dưới soundness/)
Chứng thực sinh mã                      :  1 tệp
Chiến thuật / cây chứng minh            :  5 tệp
Khứ hồi / đa định dạng                  :  2 tệp
Hiệu năng / bộ nhớ đệm                  :  2 tệp
Điểm vào thư viện                       :  1 tệp (lib.rs)
                                        ───────────
                                          Tổng cộng 89 tệp .rs
```

Lõi bất khả giản Tầng A (`proof_checker.rs` + trình điều phối hỗ trợ
`support.rs` mà mọi quy tắc nhân đều tiêu thụ cho chuẩn hóa và bằng nhau
theo định nghĩa) là cơ sở tin cậy mà kiểm toán viên có thể đọc được. Mọi
thứ khác hoặc viện dẫn Tầng A hoặc tiêu thụ đầu ra của nó.
`cargo test -p verum_kernel --lib` ghim một bộ kiểm thử thư viện mở rộng
cùng các kiểm thử tích hợp đối với ranh giới này.

---

## 14. Tham chiếu chéo {#14-cross-references}

- [Nhân tin cậy](./trusted-kernel.md) — kiến trúc quy tắc
  ba tầng.
- [Kiến trúc ba nhân](./two-kernel-architecture.md) — Tầng B.
- [Tháp phản xạ](./reflection-tower.md) — Tầng C.
- [Logic phân tách](./separation-logic.md) — bề mặt người dùng
  của mô-đun `separation_logic`.
- [Tiên đề khung](./framework-axioms.md) — danh mục trích dẫn
  tiêu thụ `framework_citation`.
- [Kiến trúc như Kiểu](../architecture-types/index.md) — các
  mô-đun `arch_*`.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md) —
  các cổng tiêu thụ toàn bộ những phần trên.
