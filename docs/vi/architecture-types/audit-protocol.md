---
sidebar_position: 13
title: "Giao thức kiểm toán — chạy các cổng kiểm"
description: "Cách chạy, diễn giải và lưu trữ các cổng kiểm toán kiến trúc. Bộ tổng hợp gói (bundle aggregator), ngữ nghĩa từng cổng và bề mặt kết luận kép."
slug: "/vi/docs/architecture-types/audit-protocol"
locale: "vi"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Giao thức kiểm toán — chạy các cổng kiểm {#audit-protocol-running-the-gates}

Bộ máy thời điểm biên dịch của ATS-V phát ra các chẩn đoán; **giao thức
kiểm toán** là quy trình thời điểm chạy chuyển đổi các chẩn đoán đó thành
các báo cáo lưu trữ phù hợp cho việc ký duyệt. Giao thức xoay quanh một bề
mặt CLI duy nhất (`verum audit ...`) với một tập nhỏ các cổng kiểm hợp
thành nên **bộ tổng hợp gói (bundle aggregator)** ở cấp cao nhất.

Trang này tài liệu hóa:

1. Danh mục các cổng kiểm toán và những gì mỗi cổng xác minh.
2. Bộ tổng hợp gói và phạm vi bằng chứng của nó.
3. Cách đọc đầu ra JSON, lưu trữ chúng và tích hợp chúng vào CI.
4. Bề mặt kết luận kép (tóm tắt cho nhà phát triển + chi tiết cho kiểm toán viên).

## 0. Kết thúc thông qua Purpose được khai báo {#purpose-termination}

Một cuộc kiểm toán ngây thơ không có tiêu chí kết thúc tích hợp sẵn: mỗi
lần thanh tra có thể phát hiện thêm một điểm tinh chỉnh, và giao thức trôi
vào việc trau chuốt vô tận. Theo
[CVE — kết thúc kiểm toán qua Purpose được khai báo](./cve/overview.md#purpose-disclosure),
cuộc kiểm toán khép lại tương đối so với **mục đích được khai báo (declared
purpose)** của từng tạo tác: vai trò mà nó được xây dựng để đảm nhận, với
các ngưỡng tường minh trên các trục K/V/E.

Trường `Shape.declarations.purpose: Maybe<Purpose>` phía Verum mang khai
báo này:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

Cuộc kiểm toán là **hoàn tất** khi cấu hình của mọi tạo tác đáp ứng các
ngưỡng đã khai báo của nó. Việc gọi chế độ nghiêm ngặt đối với một Shape
không có `Purpose` được khai báo là va chạm thanh ghi kinh điển
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): cuộc kiểm
toán không có tiêu chí kết thúc và thoái hóa thành phê bình vĩnh viễn.

**Bốn chức năng của mỗi vòng kiểm toán** (theo
[CVE — kết thúc kiểm toán qua Purpose được khai báo](./cve/overview.md#purpose-disclosure)):

1. **Phân biệt (Differentiating)** — xác định trục nào tạo tác đã khép
   kín và trục nào chưa.
2. **Định hướng mục tiêu (Goal-directing)** — so sánh cấu hình quan sát
   được với các ngưỡng đã khai báo.
3. **Chuyển dịch (Translating)** — chuyển đổi các khiếm khuyết quan sát
   được thành một trong ba hành động: bổ sung (Hành động A), hạ cấp
   (Hành động B), xóa bỏ (Hành động C).
4. **Kết thúc (Terminating)** — đưa ra kết luận "kiểm toán hoàn tất" hoặc
   "cần thêm một vòng nữa".

Chức năng thứ tư là điểm phân biệt kiểm toán với phê bình vĩnh viễn. Nếu
không có hàm kết thúc tường minh, ba chức năng đầu sẽ chạy không tải.

## 1. Danh mục các cổng kiểm toán — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` phơi bày từng cổng kiểm dưới dạng một cờ. Các cờ cổng kiểm
được điều phối qua một chuỗi `if / else if` loại trừ lẫn nhau (một cổng
cho mỗi lần gọi; chỉ các cờ bổ trợ như `--format`, `--backend`,
`--strict`, `--docker`, `--no-coord`, `--details` và `--direct-only` mới
kết hợp được với một cổng). Danh mục tổ chức các cổng của nó thành tám dải:

### 1.1 Dải tính đúng đắn nhân {#1-1-kernel-soundness-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--kernel-rules` | Danh sách quy tắc suy diễn của cơ sở tin cậy (một hàng cho mỗi quy tắc kèm trích dẫn) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Kiểm tra lại mọi định lý trong dự án đối chiếu với cơ sở tin cậy | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Bảng kê quy tắc trừu tượng, độ phủ theo từng backend và các tệp lược đồ Lean / Coq | `kernel-soundness/` (đa tệp) |
| `--trust-extension-report` | Ảnh chụp theo từng quy tắc phân loại mọi quy tắc nhân theo trạng thái giải trừ / trích dẫn | `trust-extension/report.json` |
| `--external-prover-replay` | Điều khiển danh mục lược đồ tính đúng đắn nhân qua Lake (Lean 4), `coqc` (Coq/Rocq) và Isabelle; hỗ trợ `--backend` và `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Đối chiếu từng chứng chỉ giữa Rust ↔ Lean `ReferenceChecker` trên bộ kiểm chuẩn tắc | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Bản kê khai tự lưu trữ Verum `kernel_v0` so với hệ thống tệp | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Sổ đăng ký nội tại nhân — mọi mục điều phối `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Bảng kê bằng chứng nội tại; trạng thái cấu trúc và không có giải trừ chứng minh | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Đồng thuận ba vị trí nhân (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Trình fuzz thuộc tính đột biến trên sổ đăng ký nhân | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Các dấu chân đã khai báo và chẩn đoán phản xạ hữu hạn, không phát lại định lý | `reflection-tower.json` |
| `--codegen-attestation` | Trạng thái giải trừ nhân theo từng pha sinh mã (6 pha codegen) | `codegen-attestation.json` |

### 1.2 Dải ATS-V (kiểu kiến trúc) {#1-2-ats-v-architectural-types-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--arch-discharges` | Danh mục phản mẫu 46 mẫu và 20 nội tại nhân ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Mật độ chú thích + báo cáo thiếu Shape | `arch-coverage.json` |
| `--arch-corpus` | Bảng kê theo Lifecycle của các cog đã chú thích | `arch-corpus.json` |
| `--counterfactual` | Bộ kịch bản không phá hủy trên các Shape | `counterfactual.json` |
| `--adjunctions` | Phát hiện cặp liên hợp kiến trúc (4 cặp chuẩn tắc) | `adjunctions.json` |
| `--yoneda` | Trình kiểm tra tương đương Yoneda theo đặc tả §20.7 | `yoneda.json` |

### 1.3 Dải tiên đề khung + trích dẫn {#1-3-framework-axiom-citation-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--framework-axioms` | Bảng kê trích dẫn — mọi dấu hiệu `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Phát hiện các cặp trích dẫn có chứng minh mâu thuẫn lẫn nhau | stdout (`--format plain\|json`) |
| `--framework-soundness` | Bộ phân loại siêu dữ liệu trích dẫn phía kho ngữ liệu; tham chiếu không chứng nhận chứng minh | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Bảng kê nền tảng theo từng cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Liệt kê dấu hiệu Diakrisis Axi-4 `@accessibility(λ)` | stdout (`--format plain\|json`) |
| `--soundness-iou` | Các quy tắc chưa phân giải theo danh mục, với số đếm tách biệt cho chấp nhận, tham chiếu chưa xác minh, thao tác không được hỗ trợ và phán đoán mô hình bị thiếu | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Bộ duyệt đồ thị áp dụng (apply-graph) cho tác động định lý xuôi dòng | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Phân giải phụ thuộc, các nghĩa vụ định lý chưa xác minh được báo cáo riêng | `apply-graph.json` |
| `--bridge-discharge` | Phát lại điểm gọi `apply kernel_*_strict(...)` trong thân chứng minh qua `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Các chấp nhận dấu hiệu cầu nối + các IOU trích dẫn của chúng | stdout (`--format plain\|json`) |

### 1.4 Dải vệ sinh + tính nhất quán {#1-4-hygiene-coherence-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--hygiene` | Kiểm tra vệ sinh diễn đạt: mọi self-X đều phân tích thành `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Duyệt các hàm tự do cấp cao nhất và bác bỏ các lần xuất hiện `self` thô chưa phân tích nhân tử (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Liệt kê tọa độ MSFS theo từng cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Tính nhất quán tọa độ MSFS xuyên cog (cổng cận trên của các tọa độ được trích dẫn) | stdout (`--format plain\|json`) |
| `--no-coord` | Cờ bổ trợ trên `verum audit` thuần để bỏ qua kiểm toán tọa độ mặc định theo từng định lý | cờ bổ trợ cho `verum audit` thuần |
| `--coherent` | Tính nhất quán vận hành: kết luận chứng chỉ hai chiều α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Kiểm toán ban hành phía ε (tính đối ngẫu Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Phân loại cú pháp thân chứng minh qua 9 danh mục (không phát lại chứng minh); ghép cặp với `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Dải định dạng chéo + xuất {#1-5-cross-format-export-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--round-trip` | Phân loại trạng thái khứ hồi đối ngẫu AC/OC 108.T (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Xuất Coq (`.v`) và Lean 4 (`.lean`) theo từng định lý, kiểm tra bằng `coqc` / `lean` (hỗ trợ `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Cổng CI bắt buộc định dạng chéo trên các backend ngoại lai yêu cầu (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Đồ thị phân loại bản thể học OWL 2 FS cho kho ngữ liệu | stdout (`--format plain\|json`) |

### 1.6 Dải cơ giới hóa và độ phủ {#16-roadmap-coverage-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--htt-roadmap` | Độ phủ cơ giới hóa Lý thuyết Topos Bậc cao của Lurie (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Độ phủ cơ giới hóa phạm trù khả trình cục bộ và khả tiếp cận Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Trạng thái kết nối các trường bản kê khai `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Cấu trúc liên kết phân loại Bảo mật Đa mức (MLS) (các hàm/tham số được phân loại, ranh giới `@declassify`, ngữ cảnh đích nhận) | `mls-coverage.json` |
| `--verify-ladder` | Liệt kê thang chiến lược kiểm chứng theo từng cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Kiểm tra tính đơn điệu thứ tự ν trên thang kiểm chứng | stdout (`--format plain\|json`) |

### 1.7 Dải phía công cụ {#1-7-tooling-side-band}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--proof-term-library` | Bảng kê các ví dụ hạng tử chứng minh chuẩn tắc | `proof-term-library.json` |
| `--signatures` | Kiểm toán chữ ký nguồn gốc khứ hồi định dạng chéo | `signatures.json` |
| `--attribute-registry` | Xuất sổ đăng ký thuộc tính trình biên dịch (`name`, `category`, `doc`) | `attribute-registry.json` (kèm `--format json`) |
| `--stdlib-layers` | Phân loại tầng thư viện chuẩn nhúng (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Kiểm toán tính toàn vẹn và biên nhận định lý lưu trữ chứng minh VBC nhúng | `proof-archive.{md,json}` |
| `--docker` | Tùy chọn backend container cho `--cross-format-roundtrip` (chạy `coqc` / `lean` trong các image chuẩn tắc) | tùy chọn bổ trợ cho `--cross-format-roundtrip` |

### 1.8 Bộ tổng hợp {#1-8-aggregator}

| Cờ | Xác minh | Đầu ra |
|------|----------|--------|
| `--bundle` | Các chẩn đoán thực thi cổng kiểm hiện tại kèm danh tính lần chạy và tệp thực thi; không có tuyên bố chứng minh tổng hợp | `bundle.json` |

Các biên nhận gắn với lần chạy có danh tính lời gọi riêng biệt ngay cả khi
đầu vào không đổi. Kết quả ngữ nghĩa tất định không biến hai lần thực thi
thành cùng một lần chạy.

## 2. Bộ tổng hợp gói {#2-the-bundle-aggregator}

`verum audit --bundle` điều phối các cổng kiểm toán đã cấu hình và ghi nhận
kết quả thực thi của chúng dưới một ID lần chạy mới và mã băm tệp thực thi.
Nó không nhập các tệp báo cáo cũ, vốn có đầu vào và lời gọi không được ràng
buộc. `checks_passed` báo cáo việc thực thi cổng đã cấu hình;
`l4_load_bearing` là false. Gói này không phải là bằng chứng chứng minh hay
một lần phát lại ngầm định của mọi định lý trong kho lưu trữ. Xem
[phát lại bản địa](../tooling/native-proof-replay.md) để biết về biên nhận
chứng minh cho từng lần chạy chính xác.

Ý nghĩa của thành công mang tính đặc thù cho từng cổng. Phân giải phụ thuộc,
tính nhất quán siêu dữ liệu, các mẫu chẩn đoán hữu hạn và phát lại chứng
chỉ trả lời những câu hỏi khác nhau. Một kết quả dương tính ở một cổng
không giải trừ một nghĩa vụ chưa được xác minh ở cổng khác.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` giữ nguyên sự phân biệt đó trong quá
trình tổng hợp kết luận.

Đối với một quy trình chấp nhận chứng minh, hãy lưu trữ chính xác phát
biểu nguồn, các giả định tường minh của nó, biên nhận diễn giải chi tiết
(elaboration receipt) và kết quả chứng chỉ bản địa. Một cuộc kiểm toán
kiến trúc màu xanh hoặc việc biên dịch ngoài thành công của một bộ khung
được sinh ra không thể thay thế các tạo tác đó.

## 3. Ngữ nghĩa từng cổng kiểm {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — cổng danh mục {#3-1-arch-discharges-the-catalog-gate}

Điều phối 20 nội tại giải trừ nhân ATS-V (8 nội tại cơ sở, 4 bề mặt, 4 bộ máy vận hành và 4 nội tại đóng đối kháng) và liệt kê toàn bộ 46 mục trong [danh mục 46 mẫu](./anti-patterns/overview.md) (`AP-001`..`AP-046`) kèm mã RFC ổn định và URL tài liệu, ghi ra tệp `target/audit-reports/arch-discharges.json`. Cổng kiểm tra trả về mã thoát khác 0 nếu có bất kỳ nội tại nào trong danh sách không điều phối được.

Kiểm tra phản mẫu theo từng cog chạy trong `phase_ats_v` ở quá trình biên dịch và trên toàn kho ngữ liệu khi chạy `--arch-corpus`. ATS-V **không có** thuộc tính bỏ qua (suppression) và không có cơ chế ghi đè bỏ qua toàn cục: các phép băng qua có chủ đích được khai báo thông qua cầu nối định kiểu hoặc chứng kiến (xem [Cầu nối và chứng kiến tường minh](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — bộ kịch bản không phá hủy {#3-2-counterfactual-non-destructive-scenario-battery}

Cổng phản thực tế chạy một bộ kịch bản tổng hợp bao phủ mọi tích Đề-các
giữa [`ArchProposition`](./mtac.md) chuẩn tắc và [tập `ArchMetric` cơ sở 11 độ đo](./counterfactual.md).
Mỗi mục trong bộ kịch bản đặt câu hỏi:

> *Cho Shape này, nếu chúng ta thay đổi một nguyên thủy, bất biến có còn
> giữ nguyên không?*

Cổng CLI chạy một bộ ghim cố định gồm 5 mục nhằm kiểm thử có chủ đích cả
bốn kết quả `InvariantStatus` (`HoldsBoth` ở mục 1, `HoldsNeither` ở các
mục 2 và 3, `HoldsAltOnly` ở mục 4 và `HoldsBaseOnly` ở mục 5), đạt
(`load_bearing: true`) khi và chỉ khi mọi mục đều khớp với
`expected_status` của nó (`pin_ok: true`).

JSON đầu ra mang `InvariantStatus` quan sát được và kỳ vọng của từng mục
trong bộ kịch bản (bốn nhánh: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`) để kiểm toán viên có thể xác nhận cả bốn
nhánh vẫn hoạt động mà không cần chạy lại cổng.

### 3.3 `--differential-kernel` — đồng thuận ba vị trí nhân {#3-3-differential-kernel-two-kernel-agreement}

Chạy bộ chứng chỉ chuẩn tắc qua sổ đăng ký **3 vị trí** `verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Thuật toán A) — kiểm tra kiểu hai chiều với phép thế tường minh + WHNF (`verum_proof::proof_checker`, được xuất lại tại `verum_kernel::proof_checker`), cơ sở tin cậy theo phong cách LCF.
2. **`proof_checker_nbe`** (Thuật toán B) — triển khai chuẩn hóa theo đánh giá (normalisation-by-evaluation) độc lập dùng closure + quote đánh chỉ mục theo mức (`verum_proof::proof_checker_nbe`, được xuất lại tại `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Vị trí C) — lớp bao bọc kiểm tra tính nhất quán siêu dữ liệu bootstrap quanh Thuật toán A (`verum_kernel::kernel_registry::KernelV0Kernel`), kiểm tra chấp nhận chứng chỉ cùng tính sạch của bản kê khai, dấu chân nền tảng bị chặn và điều phối nội tại nghiêm ngặt (không phải một triển khai kiểm tra hạng tử độc lập).

Với mỗi chứng chỉ, cổng phát ra `verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (thẻ JSON `"unanimous_accept"`) — tất cả các nhân đã đăng ký đều chấp nhận chứng chỉ.
- `UnanimousReject` (thẻ JSON `"unanimous_reject"`) — tất cả các nhân đã đăng ký đều bác bỏ (đối chứng âm có chủ đích).
- `Disagreement` (thẻ JSON `"disagreement"`) — các nhân bất đồng, liệt kê tên các nhân ở `accepting` và `rejecting` (làm cổng thất bại; chỉ ra lỗi phân kỳ giữa các trình kiểm tra).
- `Incomplete` (thẻ JSON `"incomplete"`) — một trình kiểm tra không hoàn thành được về mặt vận hành hoặc có ít hơn hai nhân phân biệt được chạy.

Sự đồng thuận chỉ liên quan đến các chứng chỉ được cung cấp. Nó không có
nghĩa là mọi định lý nguồn đều đã được diễn giải chi tiết và kiểm tra, và
không cấu thành một chứng minh về tính đúng đắn của chính các trình kiểm
tra. Bất kỳ sự bất đồng nào đều làm cuộc kiểm toán thất bại.

### 3.4 `--differential-kernel-fuzz` — kiểm thử ngẫu nhiên thuộc tính đột biến {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Xếp lớp bên trên `--differential-kernel`. Lấy bảng kê chứng chỉ chuẩn tắc,
áp dụng văn phạm đột biến gồm 11 biến thể (nâng bậc vũ trụ, hoán đổi hạng
tử con, viết lại biến ràng buộc, chèn ứng dụng hàm, ...), và chạy mọi đột
biến qua mọi nhân. Bất biến thuộc tính: mọi đột biến phải tạo ra sự đồng
thuận nhất trí giữa các nhân. Bất kỳ sự bất đồng nào đều là một lỗi nhân.

Chiến dịch được giới hạn biên (mặc định 500 vòng lặp, hạt giống tất định
xorshift64*) để các bất đồng có thể tái lập qua các lần chạy.

### 3.5 `--reflection-tower` — chẩn đoán cấu trúc {#3-5-reflection-tower-structural-diagnostics}

Thanh tra bốn giai đoạn được đặt tên của mô hình: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` và
`AbsoluteBoundaryEmpty`. Dữ liệu của chúng gồm dấu chân quy tắc đã khai
báo, các mẫu chứng từ hữu hạn và các trích dẫn.

Báo cáo mang `proof_status: "structural_only"` và `load_bearing: false`.
Số lượng giai đoạn và mẫu dương tính vẫn khả dụng dưới dạng chẩn đoán; cả
hai bộ đếm giải trừ chứng minh đều bằng không. Lệnh trả về mã khác 0 vì
chưa có chứng minh nào cho các nghĩa vụ toán học được nêu tên được phát lại.

Việc so sánh các chỉ số bản số (cardinal) được khai báo không thiết lập
một cận nhất quán. Việc kiểm tra hữu hạn nhiều chỉ số vũ trụ không thiết
lập sự ổn định phổ quát. Xem [Tháp phản xạ](../verification/reflection-tower.md)
để biết hợp đồng trường đầy đủ.

### 3.6 `--codegen-attestation` — trạng thái giải trừ theo từng pha {#3-6-codegen-attestation-per-pass-discharge-status}

Đường ống sinh mã của Verum là một chuỗi các pha (hạ cấp VBC, xây dựng
SSA, cấp phát thanh ghi, cấp phát thanh ghi quét tuyến tính, phát LLVM,
phát mã máy). Mỗi pha có một bất biến tính đúng đắn được công bố (ví dụ:
"cấp phát thanh ghi bảo toàn ngữ nghĩa chương trình"). Cổng
codegen-attestation báo cáo theo từng pha:

- `Discharged` — bất biến có một chứng minh được công bố nội bộ trong Verum.
- `DischargedByFramework` — bất biến được phân giải bởi một chứng minh
  thượng nguồn được trích dẫn trong một khung đã đăng ký
  `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — bất biến được chấp nhận kèm một IOU có tên nhưng
  chưa phân giải, trích dẫn tài liệu ngoài đã công bố (CompCert, Vellvm,
  CompCertELF, ...) và một khai báo `core/verify/codegen_soundness/<tag>.vr`
  khớp tương ứng.
- `NotYetAttested` — bất biến chỉ được tin cậy thông qua rà soát mã nguồn,
  không có chứng thực được ghi nhận.

Cả sáu pha trong `verum_kernel::codegen_attestation::manifest()` đều mang
`AdmittedWithIou` kèm trích dẫn tài liệu và các khai báo `.vr` tương ứng;
từng mục riêng lẻ sẽ tiến lên `DischargedByFramework` hoặc `Discharged`
khi các chứng minh mô phỏng của chúng được cơ giới hóa.

### 3.7 `--framework-axioms` — bảng kê trích dẫn {#3-7-framework-axioms-citation-roster}

Duyệt mọi dấu hiệu `@framework(name, "citation")` trên các tiên đề, định lý
và bổ đề; nhóm theo khung; xuất bảng kê có cấu trúc. Đây *chính là* ranh
giới tin cậy bên ngoài của dự án.

Kiểm toán viên đọc bảng kê phải có khả năng liệt kê, theo từng trích dẫn,
chính xác những kho ngữ liệu bên ngoài nào mà tính đúng đắn chứng minh của
dự án phụ thuộc vào. Các sai lệch về nền tảng và trích dẫn được phát hiện bởi [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023) (nền tảng khai báo mâu thuẫn với kho ngữ liệu `@framework` được trích dẫn) và [`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026) (thân mã sử dụng cấu trúc từ một nền tảng ngoại lai mà không có cầu nối), trong khi `--coord-consistency` gắn cờ các định lý đã xác minh nhưng thiếu trích dẫn `@framework(...)`.

### 3.8 `--kernel-soundness` — mô hình quy tắc ngoài {#3-8-kernel-soundness-external-rule-models}

Xuất các tệp mô hình quy tắc dưới `target/audit-reports/kernel-soundness/`.
Các mô hình này và giả định của chúng phải được rà soát riêng biệt. Việc
một trợ lý bên ngoài chấp nhận một định nghĩa hoặc tiên đề hóa được sinh
ra không chứng minh rằng nó biểu diễn trung thực triển khai của Verum hay
một định lý nguồn. Kiểm toán này tách biệt với lệnh công khai
`verum export`, vốn bác bỏ việc xuất định lý ngoại lai không được hỗ trợ.
Xem [Xuất chứng minh](../verification/proof-export.md).

## 4. Lược đồ JSON {#4-json-schema}

Các phiên bản lược đồ thuộc về từng loại báo cáo riêng lẻ. Bên tiêu thụ
phải điều phối theo loại báo cáo và phiên bản được hỗ trợ của nó, không
được giả định rằng mọi lệnh kiểm toán đều dùng chung một lược đồ.

| Báo cáo | Phiên bản | Các trường thẩm quyền chứng minh |
|---|---|---|
| `--proof-honesty` | `3` | Phân loại cú pháp qua chín danh mục thân chứng minh (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); không có kết quả phát lại chứng minh. Tính trung thực đặc tả (`ARH-001` mệnh đề rỗng/mặc định `true`, `ARH-002` hậu điều kiện rỗng tuếch/hằng đúng, `ARH-003` lặp lại giả thiết `ensures ⊆ requires`, `ARH-004` tiền điều kiện mâu thuẫn) được cưỡng chế riêng trong `crates/verum_verification/src/contract_honesty.rs` với phép duyệt giới hạn độ sâu (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` đếm các dẫn xuất lược đồ định kiểu trừu tượng. `external_replay` là `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` và `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Phân loại quy tắc, các trích dẫn chưa phân giải và lý do. |
| `--soundness-iou` | `3` | Tổng số và các hàng tách biệt cho từng loại quy tắc chưa phân giải. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, số đếm chẩn đoán dương tính và số đếm giải trừ bằng không tách biệt. |

Báo cáo đồ thị áp dụng (apply-graph) phơi bày `dependencies_resolved` cho
từng định lý tách biệt khỏi `proof_status` và tổng `unverified_theorems`.
Các lược đồ chưa biết đòi hỏi một bộ chuyển đổi tường minh; không được âm
thầm diễn giải trạng thái chứng minh bị thiếu là chứng nhận thành công.

Đối với các báo cáo nội tại, `computed`, `cited` và `needs_structural_args`
mô tả nguồn gốc bằng chứng. Đối với các báo cáo phản xạ, `diagnostic_holds`
mô tả một quan sát và `discharges: false` nêu rõ giới hạn chứng minh của
nó. Hãy bảo toàn các phân biệt này trong bảng điều khiển và kho lưu trữ.

## 5. Tích hợp CI {#5-ci-integration}

Một đường ống CI điển hình chạy `verum audit --bundle` trên mỗi PR và trên
đỉnh nhánh chính:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Hai mẫu đáng thiết lập:

1. **Lưu trữ mọi bundle.json trên nhánh main.** Các tệp `bundle.json` tạo
   thành *biên niên sử kiểm toán* của dự án — một bản ghi theo thứ tự thời
   gian về kết luận của mỗi bản sửa đổi. Kiểm toán viên rà soát biên niên
   sử chứ không chỉ ảnh chụp mới nhất.
2. **So sánh (diff) kết luận từng cổng qua các PR.** Một PR làm lật
   `arch-discharges` từ `ok` sang `violations` cung cấp nhiều thông tin hơn
   con số tuyệt đối của các vi phạm. CI nên làm nổi bật các thay đổi
   (deltas).

## 6. Bề mặt kết luận kép {#6-the-dual-verdict-surface}

Đầu ra văn bản thuần cung cấp bản tóm tắt súc tích cho nhà phát triển; JSON
bảo toàn các quan sát chi tiết để rà soát và lưu trữ. Cả hai phải giữ
nguyên phạm vi của kết quả. Giao diện người dùng không được biến
`structural_only` thành huy hiệu đã xác minh chỉ vì mọi cờ chẩn đoán đều
dương tính.

## 7. "Load-bearing" nghĩa là gì {#7-what-load-bearing-means}

Hãy diễn giải `load_bearing` theo hợp đồng của chính báo cáo đã sinh ra nó.
Một kiểm tra nhất quán kiến trúc không phải là chứng minh cho mọi định lý
trong dự án. Một lần phát lại bản địa thành công thiết lập một phán đoán
hình thức cụ thể dưới các giả định đã khai báo của nó; sự tương ứng với
mã nguồn là một phần riêng biệt của việc chứng nhận ở cấp mã nguồn.

Các cuộc kiểm toán nội tại, phản xạ và đồ thị áp dụng không mang các hạng
tử chứng minh cần thiết cho các nghĩa vụ toán học được nêu tên của chúng.
Các quan sát cấu trúc của chúng vẫn hữu ích, nhưng không thể thu được thẩm
quyền chứng minh thông qua một bản tóm tắt gói, một trích dẫn hoặc một
kiểm tra thành công của một phát biểu khác.

## 8. Ghim sống — kiểm toán của chính kiểm toán {#8-liveness-pins-the-audit-s-audit}

Một câu hỏi tự nhiên: *"làm sao tôi biết các cổng kiểm toán không âm thầm
cho qua?"* Câu trả lời của Verum là **ghim sống (liveness pins)** — các đầu
vào tổng hợp được thiết kế để *làm thất bại* cổng kiểm. Mỗi cổng đều đi
kèm ít nhất một ghim sống:

- Bộ kiểm thử đơn vị `verum_kernel` (`crates/verum_kernel/src/kernel_registry.rs`)
  ghim một `AlwaysAcceptKernel` tổng hợp bên cạnh các nhân thực để mọi
  hồi quy chấp nhận âm thầm trong `KernelRegistry::verify_all` đều làm
  thất bại CI (trong khi cổng CLI `--differential-kernel` chạy
  `KernelRegistry::default()` với ba vị trí thực: `proof_checker`,
  `proof_checker_nbe` và `kernel_v0`).

Các đối chứng âm này phát hiện sự chấp nhận âm thầm và chẩn đoán bị hỏng
trong các trường hợp được thực thi. Chúng củng cố bằng chứng kiểm thử nhưng
không cấu thành một chứng minh về tính đúng đắn của trình kiểm tra hay
chứng nhận cho các khai báo kho ngữ liệu chưa được kiểm thử.

## 9. Các nội tại chẩn đoán đối kháng {#9-adversarial-diagnostic-intrinsics}

Sổ đăng ký nội tại bao gồm các kiểm tra xử lý các mẫu tấn công trên bề
mặt khai báo của ATS-V. Kết quả của chúng là các chẩn đoán cấu trúc, không
phải chứng minh cho các khai báo tiên đề được chú thích. Xem
[mô hình hóa mối đe dọa đối kháng](./red-team.md) để biết danh mục tấn công:

| Nội tại | Mẫu | Mục đích chẩn đoán |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Mọi `Capability.CustomCapability(tag)` phải có `tag` được đăng ký trước khi đi qua pha ATS-V. Chặn việc chèn các năng lực đặc quyền cao giả mạo. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` đòi hỏi đóng CVE đầy đủ bất kể cờ `strict` — trạng thái Theorem hàm ý mặt ngữ nghĩa CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Kết luận tương đương Yoneda chỉ có hiệu lực ràng buộc khi danh sách `agreements` trải hết bảng kê chuẩn tắc gồm 5 phần tử. Chặn việc ngụy tạo từ một quan sát viên đơn lẻ. |
| `kernel_arch_consumes_format_check`                | AT-5   | Các mục trường `consumes` phải khớp `<resource>/<positive_int> <unit>`. Vi phạm định dạng hiển thị dưới dạng AP-025 DeclarationDrift. |

AT-4 (duyệt đường dẫn hợp thành trong phân giải `composes_with`) được ủy
thác cho trình nạp mô-đun; được tài liệu hóa để đầy đủ trong
[mô hình hóa mối đe dọa đối kháng](./red-team.md).

Các tên này có khai báo Verum và các nhánh `dispatch_intrinsic` tương ứng.
Các kiểm tra căn chỉnh chéo hai bên, bao gồm
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, có thể phát hiện sự
trôi dạt giữa các sổ đăng ký đó. Sự căn chỉnh không cung cấp một chứng
minh cho một định lý được chú thích: phát biểu, các tiền đề và hạng tử
chứng minh của nó vẫn đòi hỏi xác minh thực tế.

## 10. Tầng phân giải ngang hàng bắc cầu {#10-the-transitive-peer-resolution-layer}

Hầu hết các kiểm tra ATS-V mang tính *cục bộ* — chúng thanh tra hình dạng
được khai báo của một cog đơn lẻ đối chiếu với chính thân của nó. Có hai
kiểm tra vận hành ở cấp *xuyên cog*: AP-019 `FoundationDowngrade` và
AP-024 `TransitiveLifecycleRegression`. Cả hai đều duyệt đồ thị
`composes_with`, nhưng các lượt duyệt vận hành khác với các kiểm tra cục
bộ theo hai cách:

1. **Đồ thị được xây dựng tăng dần.** Hình dạng `@arch_module(...)` đã
   phân tích cú pháp của mỗi cog được đăng ký khi nó được biên dịch, xây
   dựng một sổ đăng ký ngang hàng theo phạm vi phiên. Một thành phần ngang
   hàng chưa đăng ký khi bộ phân giải chạy sẽ được bỏ qua âm thầm (không
   báo dương tính giả). Kiến trúc một lượt duyệt được bảo toàn.
2. **Lượt duyệt nhận biết độ sâu.** Sự trôi dạt một bước nhảy trực tiếp đã
   được bắt bởi kiểm tra phân giải ngang hàng chuẩn. Tầng bắc cầu duyệt
   *sâu hơn* — chỉ độ sâu `≥ 2` — nên nó tạo ra một lớp chẩn đoán khác
   biệt nghiêm ngặt.

### 10.1 Bộ duyệt bắc cầu {#10-1-the-transitive-walker}

Một bộ duyệt ưu tiên chiều sâu (depth-first) lặp qua đồ thị ngang hàng từ
một cog xuất phát, thăm mọi cog có thể đi tới được với cơ chế chống chu
trình và cầu chì độ sâu **32** bước nhảy (đủ cho mọi đồ thị thực tế quan
sát được). Mỗi lượt thăm mang `path` đã đi qua, `shape` của cog được thăm
và `depth` hiện tại; bên gọi lọc theo `depth ≥ 2` để cô lập lớp bắc cầu.

Hai bộ chuyển đổi chính sách sử dụng bộ duyệt này:

- `resolve_transitive_lifecycle_regressions` — báo cáo bất kỳ thành phần
  ngang hàng khả tiếp cận nào có `Lifecycle.rank()` **nhỏ hơn hẳn** của
  cog xuất phát (`Theorem(6) > ... > Retracted(0)`), hiển thị bộ ba
  `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — báo cáo bất kỳ thành phần
  ngang hàng khả tiếp cận nào có `foundation` khác biệt và không bao hàm
  lẫn nhau với nền tảng của cog xuất phát, hiển thị bộ ba
  `(peer, peer_foundation, self_foundation)`.

Cả hai bộ chuyển đổi đều là *hàm thuần túy* trên ảnh chụp sổ đăng ký ngang
hàng — có thể chạy lại, tất định, lũy đẳng.

### 10.2 Kết nối vào đường ống kiểm toán {#10-2-wiring-into-the-audit-pipeline}

Pha ATS-V của mỗi cog gọi hai bộ chuyển đổi này trên sổ đăng ký ngang hàng
của phiên, điền vào hai trường ngữ cảnh chẩn đoán mới. Các bộ phát AP-019
và AP-024 thông thường sau đó tiêu thụ chúng cùng với các phát hiện cạnh
trực tiếp, nhờ vậy báo cáo kiểm toán của một cog duy nhất chứa cả các vi
phạm trực tiếp lẫn bắc cầu.

Đường dẫn nhanh theo thuộc tính (được dùng khi không có sẵn sổ đăng ký
ngang hàng) để trống các trường này: các tuyên bố xuyên cog chỉ được hỗ
trợ tại điểm vào nhận biết sổ đăng ký vốn chụp ảnh đồ thị ngang hàng trước
khi phân giải.

### 10.3 Xác minh tầng {#10-3-verifying-the-layer}

Bộ ghim chéo hai bên bao gồm bốn ghim dành riêng cho tầng này; xem
[Kiểm thử ghim chéo hai bên §7](./cross-side-pin#7-transitive-peer-walker-pins)
để biết hợp đồng đầy đủ.

Lưu ý rằng `verum audit --arch-discharges` điều phối 20 `arch_intrinsics`
tĩnh và liệt kê `AntiPatternCode::full_list()` mà không duyệt đồ thị
theo từng cog; phân giải vòng đời và nền tảng bắc cầu chạy qua
`verum_kernel::arch_transitive` trong các lượt biên dịch nhận biết phiên
(`phase_ats_v`), còn `verum audit --arch-corpus` báo cáo tóm tắt vi phạm
theo từng cog (`{"code", "name", "summary"}`) trên kho ngữ liệu đã phân
tích cú pháp.

### 10.4 Tái sử dụng bộ duyệt {#10-4-reusing-the-walker}

Các phản mẫu xuyên cog đòi hỏi duyệt nhận biết độ sâu có thể dùng chung bộ
duyệt này để cơ chế chống chu trình và giới hạn độ sâu 32 bước nhảy được
đồng nhất trên toàn danh mục kiểm toán:

- AP-018 `MissingHandoff` — thanh tra các cạnh trực tiếp để tìm các năng lực ngang hàng bắt buộc bị thiếu khỏi `exposes`; việc bàn giao năng lực bắc cầu qua các cog trung gian nằm ngoài kiểm tra cạnh trực tiếp của nó.
- AP-022 `CapabilityLaundering` — tự thực hiện lượt duyệt nhiều bước riêng
  trên chuỗi đặc quyền thay vì dùng chung bộ duyệt ngang hàng bắc cầu.

Các bộ chuyển đổi chỉ cần vi phạm *đầu tiên* có thể ngắt mạch (short-circuit)
lượt duyệt — một tối ưu hóa hữu ích cho các đồ thị ngang hàng có độ rẽ
nhánh cao.

## 11. Tham chiếu chéo {#11-cross-references}

- [Tổng quan phản mẫu](./anti-patterns/overview.md) — danh mục 46 mẫu mà
  cổng `--arch-discharges` tiêu thụ.
- [Mô hình hóa mối đe dọa đối kháng](./red-team.md) — trình bày chi tiết
  các vectơ tấn công AT-1..AT-10 và các phép đóng của chúng.
- [Kiểm thử ghim chéo hai bên](./cross-side-pin.md) — kỷ luật căn chỉnh
  nhân ↔ Verum nhằm ngăn chặn trôi dạt trong danh mục giải trừ.
- [Bề mặt hiện thực hóa](./operationalisation.md) — các hàm trợ giúp dữ
  liệu thuần túy mà các báo cáo kiểm toán trích dẫn.
- [Suy luận phản thực tế](./counterfactual.md) — bộ máy nền tảng cho cổng
  `--counterfactual`.
- [Các cặp liên hợp](./adjunctions.md) — bộ nhận dạng cho cổng
  `--adjunctions`.
- [Xác minh → các cổng tính đúng đắn](../verification/soundness-gates.md) —
  hình thức hóa ở cấp vị từ cho từng cổng.
- [Xác minh → nhân tin cậy](../verification/trusted-kernel.md) — cơ sở tin
  cậy mà các cổng kernel-recheck và differential-kernel xác minh đối chiếu.
- [Công cụ → CLI](../tooling/cli.md) — toàn bộ bề mặt CLI `verum audit`.
