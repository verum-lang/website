---
sidebar_position: 9
title: "CVE — Các thành phần nguyên thủy Kiến thiết / Kiểm chứng được / Thực thi được"
description: "Phía CVE của ATS-V: các khai báo Purpose với ngưỡng K/V/E, vật mang ShapeDeclarations, các bộ phân loại CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness với FixpointClass. Mọi giá trị mà một cog có thể đặt dưới declarations: ShapeDeclarations { ... }."
slug: "/vi/docs/architecture-types/primitives/cve"
locale: "vi"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Các thành phần nguyên thủy Kiến thiết / Kiểm chứng được / Thực thi được {#cve-constructive-verifiable-executable-primitives}

Tám thành phần nguyên thủy trên mỗi cog của ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) mô tả **cog làm gì**. Các **thành phần nguyên thủy
CVE** được mô tả trên trang này trình bày **cách cog chứng thực việc
hoàn tất nghĩa vụ của mình** — những gì nó khẳng định là *hiện diện* về
mặt kiến thiết, những gì nó khẳng định là *đã được kiểm tra* ở mức có
thể kiểm chứng, và những gì nó khẳng định là *sẵn sàng* để thực thi.

Cơ chế CVE là thứ biến ý định kiến trúc thành nghĩa vụ có thể kiểm
toán. Một cog khai báo `lifecycle: Lifecycle.Theorem("v1.0")` đang đưa
ra một khẳng định; `CveClosure` cộng với `ShapeDeclarations` của nó ghi
lại các trích dẫn hoàn tất nghĩa vụ và các ngưỡng K / V / E giới hạn
phạm vi kiểm toán cho khẳng định đó.

Trang này là **điểm vào thành phần nguyên thủy** cho CVE — mọi biến
thể, mọi hàm dựng thông minh (smart constructor), và mọi thang ngưỡng
trong `core.architecture.types` (được phản chiếu trong
`verum_kernel::arch`). Để xem khung khái niệm (hệ phân loại Lifecycle
bảy ký hiệu, giao thức kiểm toán bảy lớp, và bao đóng CVE ba trục), hãy
xem thư mục con [`cve/`](../cve/overview.md).

## 1. Vật mang — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Mỗi khai báo `@arch_module(...)` có thể bao gồm một trường cấp cao nhất
`declarations: ShapeDeclarations { ... }`. Bản ghi vật mang:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Cả năm trường đều có kiểu `Maybe<...>` — mọi khai báo CVE đều **tùy
chọn** ở chế độ mềm (`shape_declarations_empty()` điền mọi vị trí bằng
`Maybe.None`). Các cog ở các giai đoạn Lifecycle ban đầu (`Hypothesis`,
`Postulate`) có thể bỏ qua `declarations`; ở chế độ `strict: true`, việc
bỏ qua `purpose` sẽ kích hoạt
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), và
đối với một cog `[T]` `Theorem` nghiêm ngặt, việc bỏ qua `substrate` sẽ
kích hoạt
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Năm trường, năm mối quan tâm riêng biệt:

| Trường | Câu hỏi mà nó trả lời |
|---|---|
| `purpose`        | Vai trò của cog này là gì, và các ngưỡng K/V/E tối thiểu nào sẽ kết thúc việc kiểm toán nó? |
| `substrate`      | Cog áp dụng phương thức nhận thức diễn đạt nào — phân tích-phân rã, toàn thể-quan hệ, lấy hành động làm trung tâm, hay truyền thừa truyền thống? |
| `anchoring`      | Truyền thống hình thức nào bảo chứng cho bao đóng ba trục — Curry-Howard-Lawvere, lý thuyết otomat, lý thuyết điều khiển, giao thức phân tán, hệ thống chức năng, hay thiết kế thể chế? |
| `e_sense`        | Nghĩa nào của "thực thi được" được áp dụng — sẵn sàng về mặt cấu trúc (chuẩn tắc cho CVE-E), đang thực thi hiện tại, hay biên niên sử hậu kiểm? |
| `self_reference` | Nếu cog thể hiện hình dạng tự quy chiếu, toán tử `T_X`, điểm bất động `Fix(T_X)`, và định lý điểm bất động (`Banach` / `Tarski` / `Adamek` / `Custom`) nào hoàn tất nó? |

## 2. `Purpose` — vai trò + các ngưỡng K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Một `Purpose` là **hợp đồng kết thúc kiểm toán** của cog. Trường `role`
là nhãn ngắn gọn dễ đọc cho vai trò của cog, và ba trường ngưỡng nêu rõ
các mức K / V / E tối thiểu đủ để khép lại cuộc kiểm toán cho vai trò
đó. Khi bị bỏ qua ở chế độ mềm, `purpose_default()` cung cấp
`role: "unspecified"` với các ngưỡng
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 Trục K — Kiến thiết {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

Cách hiểu: tạo tác phải *hiện diện về mặt kiến thiết* đến mức nào cho
vai trò của nó?

| Ngưỡng K | Cách hiểu | Cách dùng điển hình |
|---|---|---|
| `FullWitness`            | Một bằng chứng kiến thiết (witness) bậc nhất, tính toán được, tường minh và không có lỗ hổng. | Các cog cấp định lý có bằng chứng hình thức |
| `TypedSchema`            | Một lược đồ với các tham số định kiểu là đủ (ví dụ: một giao diện tổng quát dưới các ràng buộc kiểu). | Phần lớn các cog thư viện chuẩn trong sản xuất |
| `ReferenceImplBounded`   | Một bản cài đặt tham chiếu bị chặn trong một miền đã nêu là đủ. | Các cog giai đoạn đầu hoặc miền bị chặn |

### 2.2 Trục V — Kiểm chứng được {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Cách hiểu: việc kiểm toán trên trục V khép lại theo ngưỡng kiểm chứng
nào?

| Ngưỡng V | Cách hiểu | Cách dùng điển hình |
|---|---|---|
| `FullFormalProof`     | Một chứng minh bằng máy được nhân kiểm tra trong siêu lý thuyết đã chọn sẽ hoàn tất các khẳng định của cog. | Các thành phần nguyên thủy mật mã học, tính đúng đắn của nhân |
| `TypecheckPlusTests`  | Bộ kiểm tra kiểu của Verum cộng với một bộ kiểm thử được đặt tên có độ phủ đã khai báo. | Phần lớn các cog thư viện chuẩn |
| `NamedCertification`  | Vượt qua một cuộc kiểm toán bên ngoài hoặc bộ kiểm tra tuân thủ được đặt tên (chẳng hạn FIPS hoặc Common Criteria). | Các thành phần nguyên thủy cấp tuân thủ |

### 2.3 Trục E — Thực thi được {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Cách hiểu: cog phải khép lại trên trục E theo nghĩa nào của tính thực
thi được (trong khung `StructuralReadiness` chuẩn tắc)?

| Ngưỡng E | Cách hiểu | Cách dùng điển hình |
|---|---|---|
| `StructurallyReady`  | Có thể triển khai trong bất kỳ môi trường nào thuộc lớp đã khai báo. | Các thư viện khả chuyển và cog sản xuất |
| `DeployedInOneEnv`   | Khả năng triển khai trong một môi trường đích cụ thể là đủ. | Các dịch vụ và tích hợp gắn chặt môi trường |
| `FunctorialOnly`     | Một hàm tử trong một phạm trù là đủ; không đòi hỏi triển khai thời gian chạy độc lập. | Các cog thuần toán học hoặc siêu lý thuyết |

### 2.4 Kết hợp ba ngưỡng {#2-4-composing-the-three-thresholds}

Ba ngưỡng hợp lại tạo thành một **bộ ba (K, V, E)** giới hạn cuộc kiểm
toán. Một cog khai báo
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
cam kết mức hoàn tất nghĩa vụ khả chuyển mạnh nhất.

Các tổ hợp quy ước:

| Loại cog | (K, V, E) điển hình |
|---|---|
| Cog thư viện chuẩn sản xuất | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Dịch vụ gắn môi trường | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Thành phần nguyên thủy mật mã | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog lý thuyết thuần túy | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog thăm dò | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — phong cách giải thích {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Bốn nền tảng nhận thức chuẩn tắc. Bản thân CVE vận hành dưới
`AnalyticDecompositional`; các nền tảng thay thế bình đẳng với nhau
trong đúng miền hiệu lực của chúng, và việc tự công bố nền tảng nhận
thức là một phần của vệ sinh vận hành CVE:

| Nền tảng nhận thức | Cách hiểu | Trọng tâm kiểm toán |
|---|---|---|
| `AnalyticDecompositional` | Tạo tác được phân rã thành các phép chiếu K / V / E riêng biệt rồi lắp ghép phán quyết lại. | Cấu trúc kiểu, kỷ luật phân rã (mặc định của CVE) |
| `HolisticRelational`      | Tạo tác được đánh giá như một nút không thể phân rã trong một mạng lưới quan hệ. | Kết hợp liên cog, đồng thuận giữa các quan sát viên |
| `ActionCentric`           | Bản thân hành động là đối tượng chính (sự tinh thông nghề nghiệp, hiệu năng). | Kỷ luật năng lực, hành vi quan sát được lúc chạy |
| `TraditionTransmitting`   | Bản sắc được bảo tồn thông qua tái tạo đa thế hệ xuyên suốt một dòng truyền thừa. | Kỷ luật trích dẫn, căn chỉnh dòng truyền thừa |

Hàm trợ giúp mặc định:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

Ở chế độ nghiêm ngặt, một cog `[T]` `Lifecycle.Theorem` không khai báo
`substrate` sẽ kích hoạt
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — nền tảng lý thuyết chứng minh {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Bảy biến thể (sáu truyền thống được đặt tên cộng một lối thoát mở).
Mỗi biến thể gọi tên bộ máy ba thanh ghi hình thức neo giữ cho bao đóng
K / V / E của cog:

| Điểm neo | Bộ máy ba thanh ghi |
|---|---|
| `CurryHowardLawvere`   | Logic ↔ kiểu ↔ phạm trù — điểm neo chuẩn tắc cho các tạo tác toán học và kỹ nghệ phần mềm |
| `AutomataTheory`       | Văn phạm ↔ otomat ↔ ngôn ngữ — các ngôn ngữ hình thức và trình phân tích cú pháp |
| `ControlTheory`        | Phương trình trạng thái ↔ hàm truyền ↔ hiện thực hóa — các hệ động lực |
| `DistributedProtocols` | Đặc tả ↔ mô hình thực thi ↔ vết quan sát được — các hệ phân tán |
| `FunctionalSystems`    | Tổng hợp hướng tâm ↔ chương trình hành động ↔ bộ tiếp nhận kết quả — các hệ thống hành vi và sinh lý học nhận thức |
| `InstitutionalDesign`  | Cấu trúc quy chuẩn ↔ thủ tục ra quyết định ↔ thực hành ổn định hóa — các thể chế xã hội và quản trị |
| `CustomAnchoring(name)`| Điểm neo do người dùng đăng ký nằm ngoài sáu truyền thống được đặt tên |

Mặc định:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Khi một cog `[T]` `Lifecycle.Theorem` sử dụng một `Foundation` nằm ngoài
sáu hồ sơ thuộc miền CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) mà không khai báo `anchoring`,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
sẽ kích hoạt (`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ mềm).
Lưu ý rằng
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
phân tích trực tiếp sáu biến thể đơn vị thông qua phân giải tên serde.

## 5. `ExecutabilitySense` — "thực thi được" có nghĩa là gì {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Ba ngữ nghĩa giúp khử nhập nhằng trục CVE-E (xem
[ba trục CVE §3.0](../cve/three-axes.md#three-senses)):

| Ngữ nghĩa | Cách hiểu |
|---|---|
| `StructuralReadiness`  | Tạo tác cho phép một biểu diễn hoạt động được và có thể triển khai trong một môi trường phù hợp. **Ngữ nghĩa chuẩn tắc duy nhất** của CVE-E. |
| `CurrentExecution`     | Tạo tác hiện đang chạy trong môi trường sản xuất tại thời điểm khai báo. Mạnh hơn E, nhưng không tương đương với khả năng tái triển khai về mặt cấu trúc. |
| `PostFactumChronicle`  | Lịch sử tích lũy của các lần thực thi trong quá khứ (tư liệu cho biên niên sử phản mong manh, không phải bằng chứng cho CVE-E). |

Hàm trợ giúp `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(được ghim bởi `executability_sense_canonical_unique()`) trả về `true`
duy nhất cho `StructuralReadiness`.

## 6. `SelfReferenceWitness` — hoàn tất chứng minh điểm bất động {#6-selfreferencewitness-fixed-point-discharge}

Khi `ModuleShape` của một cog thể hiện mẫu hình tự quy chiếu — đường dẫn
mô-đun của chính nó xuất hiện trong `composes_with`, hoặc đường dẫn của
chính nó xuất hiện trong một đích năng lực trên `exposes` hay `requires`
— cog phải khai báo một `SelfReferenceWitness` nêu tên toán tử `T_X`,
điểm bất động `Fix(T_X)`, và lớp định lý điểm bất động hoàn tất đệ quy đó:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Ba bộ phân loại con mã hóa bộ ba tính chất phổ quát
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` cung cấp bốn hàm dựng thông minh phản chiếu
`verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Bên trong `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` chấp nhận bốn lệnh gọi
hàm dựng thông minh này (ví dụ: `fixpoint_class: fixpoint_class_banach()`).

### 6.1 Ba định lý chuẩn tắc {#6-1-the-three-canonical-theorems}

| Phạm trù | Tự đồng cấu | Định lý | Hàm dựng thông minh | Khi nào sử dụng |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Tự đồng cấu co trong không gian mêtric (điểm bất động hội tụ duy nhất) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Toán tử đơn điệu trên dàn đầy đủ (điểm bất động nhỏ nhất / lớn nhất) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Tự hàm tử liên tục trên phạm trù đối đầy đủ (điểm bất động đại số khởi đầu) |

Đối với các định lý điểm bất động tùy chỉnh (`fixpoint_class_custom_fixpoint("...")`),
hãy ghép cặp trích dẫn với `@framework(...)` để
`verum audit --framework-axioms` liệt kê cơ sở được trích dẫn. (Lưu ý rằng
bản thân `check_self_reference_without_operator` chỉ kiểm tra
`d.self_reference.is_some()` khi `ctx.self_module_path` khác rỗng — nó
không tự động thanh tra vòng đời của cog toán tử hay đối chiếu chéo
`@framework(...)`.)

### 6.2 Các cog không tự quy chiếu {#6-2-non-self-referential-cogs}

Các cog không tự quy chiếu để `self_reference: Maybe.None`. Trong
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
sẽ kích hoạt (`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ mềm) bất
cứ khi nào `ctx.self_module_path` khác rỗng và xuất hiện trong
`composes_with` hoặc trong một đích năng lực `exposes` / `requires` trong
khi `self_reference` là `Maybe.None`. (`ctx.self_module_path` được kiểm
nghiệm bởi các kiểm thử nhân và `arch_probe`; nó chưa được điền bởi
`phase_ats_v`, `verum arch check`, hoặc `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — cờ hiện diện theo từng trục {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` mô hình hóa ba định giá trên mỗi trục trong không gian
cấu hình 3³ = 27 ô `CveAxisMode³`. Hàm trợ giúp toàn phần 27 nhánh
`seven_configurations_closure_witness(c, v, e) -> Text` (được ghim bởi
`seven_configurations_closure_exhaustive()`) ánh xạ mỗi ô tới ký tự CVE
hữu sinh chuẩn tắc tương ứng (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"`, hoặc `"[I]"`; `"[✗]"` Retracted là một siêu trạng thái rút lại
nằm ngoài `CveAxisMode³`).

## 8. `CveClosure` — bản ghi dạng kép {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Bộ ba hoàn tất nghĩa vụ cho ba trục CVE:

| Trường | Mang giá trị |
|---|---|
| `constructive`          | Đường dẫn hàm hoặc hàm dựng tạo ra bằng chứng kiến thiết |
| `verifiable_strategy`   | Chiến lược từ thang `VerifyStrategy` chín bậc có thứ tự nghiêm ngặt: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Điểm vào thực thi hoặc lệnh dựng/kiểm toán minh họa cho bằng chứng |

Bên trong `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
chấp nhận cả cú pháp bản ghi `cve_closure: CveClosure { ... }` lẫn ba
trường phẳng `cve_closure_C`, `cve_closure_V_strategy` và
`cve_closure_E`. Các hàm trợ giúp `cve_closure_degree(cve) -> Int`
(0..=3) và `cve_closure_is_fully_closed(cve) -> Bool` kiểm tra trực tiếp
mức độ đầy đủ của bao đóng. Xem
[kiểm chứng tăng dần](../../verification/gradual-verification.md) để nắm
ngữ nghĩa của thang kiểm chứng.

## 9. Đọc và viết CVE — ví dụ đầy đủ {#9-reading-and-writing-cve-full-example}

Một cog trình xử lý registry khai báo cả `cve_closure` lẫn
`ShapeDeclarations` đầy đủ:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Đọc khai báo trên:

- Cog mang `cve_closure` hoàn chỉnh (`constructive`,
  `verifiable_strategy`, `executable`), thỏa mãn `AP-010` và các yêu cầu
  phân tích cú pháp nghiêm ngặt.
- `purpose` của nó cam kết các ngưỡng `(TypedSchema,
  TypecheckPlusTests, DeployedInOneEnv)`, thỏa mãn `AP-037`.
- `substrate` của nó là `ActionCentric`, thỏa mãn `AP-038`.
- `anchoring` của nó là `DistributedProtocols`, gọi tên kỷ luật kiểm
  chứng vết giao thức.
- `e_sense` của nó là `StructuralReadiness` chuẩn tắc.
- Bằng chứng `self_reference` của nó gọi tên cog toán tử, cog điểm bất
  động và `fixpoint_class_banach()`, thỏa mãn `AP-040` (`d.self_reference.is_some()`).

## 10. Các thẻ chẩn đoán và hàm trợ giúp ổn định {#10-stable-diagnostic-tags-and-helpers}

Mỗi thành phần nguyên thủy CVE đi kèm các thẻ thuần dữ liệu và hàm trợ
giúp khởi tạo trong `core.architecture.types` (được phản chiếu ở phía
nhân trong `verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Mọi chuỗi thẻ đều được kiểm thử ghim để đảm bảo căn chỉnh giữa hai phía
thông qua [`cross-side-pin`](../cross-side-pin.md).

## 11. Giá trị mặc định — điều gì xảy ra khi bỏ qua CVE {#11-defaults-what-happens-when-cve-is-omitted}

Một cog khai báo `@arch_module(...)` mà không có trường `declarations:`
sẽ nhận `declarations: Maybe.None`. Tại thời điểm kiểm toán, các giá trị
mặc định và quy tắc ở chế độ nghiêm ngặt là:

| Trường | Mặc định khi bỏ qua | Hành vi kiểm tra / chế độ nghiêm ngặt |
|---|---|---|
| `purpose`        | `Maybe.None` (dự phòng `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` không có `purpose` sẽ kích hoạt `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (mặc định `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` không có `substrate` sẽ kích hoạt `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (mặc định `CurryHowardLawvere`) | `Lifecycle.Theorem` dưới nền tảng ngoài miền CHL không có `anchoring` sẽ kích hoạt `AP-039 AnchoringOverextension` (`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ mềm); lưu ý `parse_foundation` hiện chỉ chấp nhận 6 nền tảng thuộc miền CHL, nên `AP-039` được kiểm nghiệm theo cách lập trình |
| `e_sense`        | `Maybe.None` (mặc định chuẩn tắc `StructuralReadiness`) | Các ngữ nghĩa không chuẩn tắc được phân biệt với CVE-E bằng `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (không tự quy chiếu) | Hình dạng tự quy chiếu không có bằng chứng sẽ kích hoạt `AP-040 SelfReferenceWithoutOperator` (`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ mềm) khi `ctx.self_module_path` được cung cấp (chưa được nối dây trong trình biên dịch/CLI) |

## 12. Tự áp dụng — bộ máy CVE tự định kiểu chính nó {#12-self-application-the-cve-machinery-types-itself}

Giống như mọi thành phần nguyên thủy ATS-V, bộ máy CVE tự định kiểu cho
chính nó:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
khai báo `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — cog định nghĩa
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` và `ShapeDeclarations` bản
thân nó cũng được kiểm tra bởi chính bộ kiểm tra kiểu kiến trúc đó.

Xem [tự áp dụng](../self-application.md) để biết cách ATS-V chú thích
bản cài đặt của chính mình.

## 13. Tham chiếu chéo {#13-cross-reference}

- [Hệ phân loại Lifecycle bảy ký hiệu CVE](../cve/seven-symbols.md)
- [Giao thức kiểm toán bảy lớp CVE](../cve/seven-layers.md)
- [Bảy cấu hình CVE](../cve/seven-configurations.md)
- [Bao đóng ba trục CVE](../cve/three-axes.md)
- [Vệ sinh diễn đạt — phân tích chuyên sâu `FixpointClass`](../cve/articulation-hygiene.md)
- [Biên niên sử các sửa đổi kiến trúc](../cve/architectural-revisions.md)
- [Giao thức kiểm toán — kết thúc và cổng kiểm soát](../audit-protocol.md)
- [Tự áp dụng](../self-application.md)
- [Kiểm thử ghim hai phía](../cross-side-pin.md)
