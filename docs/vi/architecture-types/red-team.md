---
sidebar_position: 91
title: "Mô hình hóa mối đe dọa đối kháng — các vectơ tấn công đã đóng kín"
description: "Mười vectơ tấn công tường minh nhắm vào hệ thống kiểu kiến trúc ATS-V (5 vectơ bề mặt + 5 vectơ dải CVE-AH), các tiên đề đóng kín đánh bại chúng và kỷ luật mô hình hóa mối đe dọa đối kháng phía sau danh mục."
slug: "/vi/docs/architecture-types/red-team"
locale: "vi"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Mô hình hóa mối đe dọa đối kháng — các vectơ tấn công đã đóng kín {#adversarial-threat-modelling-closed-attack-vectors}

Một hệ thống kiểu chỉ bắt được các sai sót vô ý là điều kiện cần nhưng
chưa đủ. Một kẻ đối kháng viết các khai báo `@arch_module(...)` sẽ dò
xét các ranh giới: kiểm tra nào quyết định được chỉ trên bề mặt, kiểm tra
nào phụ thuộc vào trạng thái của nhân, và kiểm tra nào đang vắng mặt một
cách âm thầm. Trang này ghi chép mười vectơ tấn công chuẩn tắc nhắm vào
ATS-V — năm vectơ nhắm vào bề mặt chuẩn tắc (AT-1..AT-5) và năm vectơ
nhắm vào các khái niệm chịu tải chính của
[kiến trúc CVE](./cve/overview.md) (AT-6..AT-10) — các tiên đề đóng kín
đánh bại chúng và kỷ luật mô hình hóa mối đe dọa dùng để liệt kê các
vectơ mới.

## Vectơ tấn công AT-1 — Giả mạo bản thể học năng lực {#attack-vector-at-1-capability-ontology-forgery}

**Thiết lập.** Một cog độc hại khai báo một năng lực tùy chỉnh chưa đăng
ký:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

Trong `core.architecture.types`, các năng lực tùy chỉnh dùng
`Capability.CustomCapability(Text)`, được phản chiếu ở phía nhân thành
`verum_kernel::arch::Capability::Custom { tag, schema }` kèm bản ghi `CapabilitySchema`
(`description`, `transfers_privilege`, `subsumed_by`). Tại thời điểm
phân tích cú pháp, `@arch_module(...)` phân tích `Capability.Custom("admin")`
(và mọi biểu thức năng lực không được nhận diện) thành
`verum_kernel::arch::Capability::Custom` với các giá trị mặc định bảo thủ cho lược đồ
(`transfers_privilege: false`).

**Vì sao nó có thể thành công nếu không đóng kín.** Trình phân tích cú
pháp của nhân điền các giá trị mặc định bảo thủ vào lược đồ khi mã
nguồn cung cấp một thẻ tùy chỉnh, nhưng nó không xác thực `tag` đối
chiếu với một sổ đăng ký. Vì các kiểm tra tổ hợp `B.requires ⊆ A.exposes`
so khớp các năng lực tùy chỉnh theo tên thẻ, một cog hạ nguồn yêu cầu
cùng thẻ `"admin"` chưa đăng ký đó sẽ tổ hợp mà không có bất kỳ phàn
nàn nào, cho phép các tên năng lực tùy chỉnh tùy ý lách qua khâu rà soát
bản thể học.

**Đóng kín.** Tiên đề `kernel_arch_capability_ontology_check` trong
`core.architecture.anti_patterns` (được cài đặt bởi
`check_capability_ontology_v` trong `verum_kernel::arch_anti_pattern`)
yêu cầu mọi thẻ năng lực tùy chỉnh phải xuất hiện trong
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
(hoặc trong một sổ đăng ký mở rộng theo kho được cung cấp). Các thẻ
chưa đăng ký sẽ bị phát hiện dưới dạng `AP-001 CapabilityEscalation`
(`ATS-V-AP-001`, `Severity.Error`) trong pha ATS-V, bất kể cờ `strict`.

## Vectơ tấn công AT-2 — Định lý thiếu CVE {#attack-vector-at-2-theorem-without-cve}

**Thiết lập.** Một cog khai báo:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // chế độ mềm
    // lược bỏ cve_closure_C, cve_closure_V_strategy, cve_closure_E
)
module honest_looking.cog;
```

Trạng thái `[T]` Theorem truyền đạt thông điệp "đã được chứng minh đầy
đủ, chịu tải chính" tới mọi người rà soát và tới mọi cog trích dẫn cog
này (`AP-009` coi `Theorem` là thứ hạng cao nhất, nghĩa là các cog hạng
thấp hơn có thể phụ thuộc vào nó một cách an toàn).

**Vì sao nó có thể thành công nếu không đóng kín.** Kiểm tra nền
`AP-010 CveIncomplete` chỉ phát ra lỗi cứng khi `strict: true`. Ở chế
độ mềm, các trục CVE bị thiếu lẽ ra sẽ chỉ dừng ở mức cảnh báo và để bản
dựng đi qua. Một người rà soát bỏ sót các cảnh báo ở chế độ mềm sẽ thấy
một bản dựng xanh với khẳng định `[T]` mà cả ba trục CVE — chứng nhân
Constructive, chiến lược Verifiable và tạo phẩm Executable — đều vắng
mặt.

**Đóng kín.** Tiên đề `kernel_arch_theorem_cve_required` (được cài đặt
bởi `check_theorem_cve_required_v`) nâng `AP-010 CveIncomplete` lên
`Severity.Error` đối với bất kỳ khai báo `Lifecycle.Theorem(...)` nào
thiếu bộ ba bao đóng CVE hoàn chỉnh (`closure_degree < 3`), bất kể cờ
`strict`. Ràng buộc ngữ nghĩa — `Theorem` kéo theo bao đóng CVE+ đầy đủ —
ghi đè công tắc bật/tắt mức độ nghiêm ngặt.

## Vectơ tấn công AT-3 — Giả mạo tương đương Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Thiết lập.** Một cog gửi lên một phán quyết Yoneda khẳng định hai
shape tương đương nhau chỉ dựa trên một đồng thuận được chọn lọc đơn lẻ:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

Người quan sát `Auditor` chiếu toàn bộ shape, nên sự đồng thuận của nó
có sức nặng về mặt cấu trúc — nhưng một danh sách đơn người quan sát
được chọn lọc vẫn bỏ sót các kiểm tra độc lập từ những người quan sát
khác (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Vì sao nó có thể thành công nếu không đóng kín.** Bản ghi `YonedaVerdict`
cho phép danh sách gồm số lượng bất kỳ các mục `ObserverAgreement`. Một
danh sách rỗng cho kết quả `equivalent: false` (được thực thi bởi
`yoneda_verdict_equivalent_predicate`), nhưng một danh sách chỉ có một
phần tử với `equivalent: true` lại đúng kiểu về mặt cấu trúc.

**Đóng kín.** Tiên đề `kernel_arch_yoneda_canonical_roster_complete`
(được cài đặt bởi `check_yoneda_canonical_roster_complete_v`) yêu cầu
mọi phán quyết tương đương được khẳng định đều phải bao phủ đầy đủ danh
sách chuẩn tắc 5 người quan sát (`end_user`, `peer_cog`, `stakeholder`,
`auditor`, `adversary`). Các danh sách thiếu sẽ hiện ra dưới dạng
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Quy tắc này đi cặp với `observer_full_canonical_roster()` trong
`core.architecture.mtac`.

## Vectơ tấn công AT-4 — Vượt đường dẫn trong tổ hợp {#attack-vector-at-4-composition-path-traversal}

**Thiết lập.** Một cog khai báo:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Trường `composes_with` có kiểu `List<Text>` mà không có giới hạn cú pháp
đường dẫn bên trong bản ghi shape. Kẻ đối kháng đưa vào các chuỗi kiểu
vượt đường dẫn (path traversal) để dò xem việc phân giải tên có thoát ra
khỏi hệ phân cấp mô-đun dự kiến hay không.

**Vì sao nó có thể thành công nếu không đóng kín.** Bản thân ATS-V coi
`composes_with` là các tên mô-đun mờ đục và kiểm tra tổ hợp dựa trên
các shape đã phân giải. Việc phân giải đường dẫn diễn ra ở trình nạp
mô-đun, nằm ngoài ranh giới của kiểu kiến trúc.

**Trạng thái đóng kín.** Nằm ngoài phạm vi của riêng ATS-V. Việc phân
giải mô-đun và gia cố chống vượt đường dẫn thuộc về trình nạp mô-đun
(`verum_modules`). Pha ATS-V coi mọi mục trong `composes_with` là một tên
cần tra cứu; việc giới hạn các lượt tra cứu trong phạm vi đồ thị mô-đun
là trách nhiệm của trình nạp. Được ghi nhận tại đây để đảm bảo tính đầy
đủ của mô hình mối đe dọa.

## Vectơ tấn công AT-5 — Tiêm nhiễm trường `consumes` {#attack-vector-at-5-consumes-field-injection}

**Thiết lập.** Một cog khai báo:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Trường `consumes: List<Text>` mang các mục tiêu thụ tài nguyên. Các bên
tiêu thụ phục vụ hạch toán gas và kiểm toán ở hạ nguồn kỳ vọng các mục
có cấu trúc `<resource>/<N> <unit>` thay vì những chuỗi tùy ý.

**Vì sao nó có thể thành công nếu không đóng kín.** Nếu không thực thi
định dạng trên các phần tử của `List<Text>`, `arch_parse` sẽ chấp nhận
mọi chuỗi ký tự và chuyển thẳng xuống hạ nguồn.

**Đóng kín.** Tiên đề `kernel_arch_consumes_format_check` (được cài đặt
bởi `check_consumes_format_v`) yêu cầu mỗi mục phải khớp mẫu
`<resource_kind>/<positive_integer> <unit>`, trong đó
`<positive_integer>` là một số nguyên cơ số 10 dương thực sự không có số
0 đứng đầu và `<unit>` thuộc tập đóng `{bytes, ops, ms, ns}`. Vi phạm
định dạng sẽ bị báo dưới dạng `AP-025 DeclarationDrift` (`ATS-V-AP-025`,
`Severity.Error`) ngay tại pha ATS-V, trước khi bất kỳ bên tiêu thụ hạ
nguồn nào xử lý giá trị đó.

## Vectơ tấn công AT-6 — Rửa trích dẫn đã rút lại {#attack-vector-at-6-retracted-citation-laundering}

**Thiết lập.** Một cog độc hại trích dẫn mã thư viện `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // đã khai báo Retracted
)
module evil.payment;
```

Theo CVE, cog trích dẫn là `[T]` Theorem trong khi cog được trích dẫn
là `[✗]` Retracted kèm một lý do rút lại đã được ghi nhận.

**Vì sao nó có thể thành công nếu không đóng kín.** `AP-009 LifecycleRegression`
kích hoạt tổng quát khi có sự tụt hạng thứ tự (`[✗]` có hạng 0), điều
này có thể cám dỗ tác giả làm im tiếng khoảng cách thứ hạng bằng cách hạ
cấp cog trích dẫn xuống một hạng vòng đời thấp hơn như `[H]` thay vì gỡ
bỏ phụ thuộc vào mô-đun đã bị rút lại.

**Đóng kín.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(hoàn tất nghĩa vụ nhân `kernel_arch_retracted_citation_check`, được cài
đặt bởi `check_retracted_citation_use`) kiểm tra `cited_lifecycles` và
bác bỏ với `Severity.Error` bất cứ khi nào một cog không ở trạng thái rút
lại trích dẫn một cog `Lifecycle.Retracted(...)` — bất kể thứ hạng của
chính cog trích dẫn. Chẩn đoán nêu đích danh cog đã rút lại được trích
dẫn và yêu cầu gỡ bỏ hoặc chuyển sang bản thay thế đã khai báo (chỉ một
cog `Lifecycle.Retracted(...)` khác mới được phép liên kết tới mục biên
niên sử đã rút lại).

## Vectơ tấn công AT-7 — Giả thuyết làm kẻ vi phạm CVE thầm lặng {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Thiết lập.** Một cog nghiên cứu khai báo `[H]` mà không có kế hoạch
trưởng thành:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // không có thuộc tính @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Một cog hạ nguồn trích dẫn `my_app.experimental.zk_proof`.
`AP-009 LifecycleRegression` bác bỏ `[T]` trích dẫn `[H]`, nhưng một tác
giả vẫn có thể lan truyền `[H]` qua các mô-đun hạ nguồn mà không bao giờ
cung cấp lộ trình trưởng thành hướng tới một tạo phẩm kiểm chứng được.

**Vì sao nó có thể thành công nếu không đóng kín.** Theo
[phân loại bảy ký hiệu CVE](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis mang **cam kết cấu trúc** về một lộ trình trưởng thành
được diễn đạt rõ ràng. Thiếu `@plan(...)`, cog đó về mặt vận hành thực
chất là một `[I]` Interpretation (kẻ vi phạm CVE) trong khi bề ngoài cú
pháp lại trình bày như `[H]`.

**Đóng kín.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(hoàn tất nghĩa vụ nhân `kernel_arch_hypothesis_plan_check`, được cài đặt
bởi `check_hypothesis_without_maturation_plan`) kiểm tra mọi cog
`Lifecycle.Hypothesis(...)` đối chiếu với
`DiagnosticContext.has_plan_attribute`, phát ra `Severity.Error` khi
`strict: true` và `Severity.Warning` khi `strict: false`, yêu cầu hoặc
bổ sung thuộc tính `@plan(...)` tường minh hoặc hạ cấp tường minh xuống
`Lifecycle.Interpretation("...")`.

## Vectơ tấn công AT-8 — Kiểm toán đánh bóng vô hạn {#attack-vector-at-8-audit-infinite-polish}

**Thiết lập.** Một cog khai báo `strict: true` để gọi cổng kiểm toán
nghiêm ngặt nhưng không khai báo `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // lược bỏ declarations (Maybe.None)
)
module my_app.scratch;
```

Khi không có tiêu chí dừng được khai báo, các lượt kiểm toán nối tiếp
nhau sẽ không có mục tiêu giới hạn để xác định khi nào cog sẵn sàng đóng
lại.

**Vì sao nó có thể thành công nếu không đóng kín.** Theo
[kỷ luật dừng kiểm toán CVE](./cve/overview.md#purpose-disclosure) được
vận hành hóa trong [audit-protocol §0](./audit-protocol.md#purpose-termination),
một cuộc kiểm toán không có `Purpose` được khai báo sẽ không có tiêu chí
dừng và thoái hóa thành phê bình mở không hồi kết.

**Đóng kín.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(hoàn tất nghĩa vụ nhân `kernel_arch_boundless_audit_check`, được cài đặt
bởi `check_boundless_audit`) kích hoạt ở mức `Severity.Error` trong chế
độ nghiêm ngặt đối với bất kỳ `ModuleShape` (`Shape` trong nhân) nào có
`declarations` hoặc `declarations.purpose` là `Maybe.None`. Cách khắc
phục đòi hỏi khai báo `Purpose { role, k_min, v_min, e_min }` để cuộc
kiểm toán kết thúc ngay khi các ngưỡng K/V/E đã cấu hình được đáp ứng.

## Vectơ tấn công AT-9 — Ngụy trang nền tảng nhận thức phổ quát {#attack-vector-at-9-universal-substrate-disguise}

**Thiết lập.** Một cog tự nhận vị thế quy luật kiến trúc ở chế độ nghiêm
ngặt mà không công khai nó vận hành trên nền tảng nhận thức
(cognitive substrate) nào:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // lược bỏ declarations.substrate
)
module my_app.universal_law;
```

Khi không công khai nền tảng nhận thức tường minh, một khẳng định `[T]`
ở chế độ nghiêm ngặt tự thể hiện như có thể áp dụng phổ quát sang cả
những miền mà chế độ phân giải-tổng hợp (analytic-decompositional) của
CVE vốn không áp dụng một cách tự nhiên.

**Vì sao nó có thể thành công nếu không đóng kín.** Theo
[công khai nền tảng nhận thức CVE](./cve/overview.md#substrate-disclosure),
việc bỏ sót `substrate` che giấu chế độ vận hành mà dưới đó khẳng định
được đánh giá, cho phép áp dụng sai lệch xuyên thanh ghi.

**Đóng kín.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(hoàn tất nghĩa vụ nhân `kernel_arch_implicit_substrate_check`, được cài
đặt bởi `check_implicit_substrate`) kích hoạt với `Severity.Error` trên
mọi cog `Lifecycle.Theorem(...)` ở chế độ nghiêm ngặt có
`declarations.substrate` là `Maybe.None`. Khai báo tường minh
`CognitiveSubstrate` giúp giới hạn khẳng định trong đúng chế độ vận hành
đã nêu của nó.

## Vectơ tấn công AT-10 — Mở rộng quá mức neo hình thức {#attack-vector-at-10-anchoring-overextension}

**Thiết lập.** Một cog hình thức hóa một miền phi CHL (chẳng hạn một quy
trình quản trị thể chế) thành một `[T]` Theorem dưới một nền tảng tùy
chỉnh không thuộc CHL mà không khai báo `FormalAnchoring` song song của
nó:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // không khai báo FormalAnchoring
    s
}
```

Sáu nền tảng CHL tích hợp sẵn (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) cư ngụ trong neo Curry-Howard-Lawvere (logic ↔ kiểu ↔
phạm trù). Các miền neo bên ngoài CHL — như `InstitutionalDesign`,
`ControlTheory`, `AutomataTheory`, hay `DistributedProtocols` — có các
ranh giới neo hình thức riêng biệt.

**Vì sao nó có thể thành công nếu không đóng kín.** Theo
[ranh giới neo hình thức CVE](./cve/overview.md#anchoring-disclosure),
CVE phương pháp luận áp dụng trước khi neo hình thức được thiết lập trong
một miền và CVE hình thức-có-neo áp dụng sau đó. Nếu thiếu
`FormalAnchoring` tường minh, một tạo phẩm `[T]` tùy chỉnh ngoài CHL sẽ
âm thầm tự nhận ngữ nghĩa hình thức-có-neo mà không chỉ rõ truyền thống
neo của mình.

**Đóng kín.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(hoàn tất nghĩa vụ nhân `kernel_arch_anchoring_overextension_check`,
được cài đặt bởi `check_anchoring_overextension`) kích hoạt trên bất kỳ
shape `Lifecycle.Theorem(...)` nào có nền tảng nằm ngoài sáu biến thể
CHL tích hợp sẵn (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) — tức là `Foundation.CustomFoundation(...)` — khi
`declarations.anchoring` là `Maybe.None` (`Severity.Error` khi
`strict: true`, `Severity.Warning` khi `strict: false`). Lưu ý rằng
`verum_kernel::arch_parse::parse_foundation` hiện chỉ phân tích cú pháp sáu biến thể
CHL tích hợp sẵn trên `@arch_module(...)`; `AP-039` thực thi ranh giới
này bất cứ khi nào một shape `verum_kernel::arch::Foundation::Custom` đi vào bước kiểm tra
phản mẫu của nhân.

## Cách các vectơ mới được bổ sung {#how-new-vectors-get-added}

Danh mục chuẩn tắc trong `core.architecture.anti_patterns` bao gồm 46
phản mẫu (`AP-001..AP-046`), gồm cả bao đóng tự tham chiếu
(`AP-040 SelfReferenceWithoutOperator`) và dải trung thực chứng minh
(`AP-041..AP-046`). Một vectơ đe dọa mới gia nhập danh mục khi:

1. Một người rà soát hoặc nhà nghiên cứu chứng minh được một đường dẫn
   giả mạo, vượt rào hoặc leo thang mà các kiểm tra hiện tại chưa bao
   phủ.
2. Một kiểm thử hồi quy chứng minh được lỗi xảy ra trên bản dựng chưa vá.
3. Một tiên đề đóng kín được thêm vào `core.architecture.anti_patterns`
   với tên ổn định (`kernel_arch_*_check`) và được tham chiếu chéo dưới
   một mã vectơ (`AT-N`).
4. Nhân cài đặt phần kiểm tra trong `verum_kernel::arch_anti_pattern` và
   đăng ký cầu nối điều phối nội tại.
5. Kiểm thử ghim hai phía (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   được mở rộng để bao phủ tiên đề và mã phản mẫu mới.

## Tham chiếu chéo {#cross-reference}

- [Tổng quan danh mục phản mẫu](./anti-patterns/overview.md)
- [Bề mặt vận hành hóa](./operationalisation.md)
- [Bản thể học năng lực](./primitives/capability.md)
