---
sidebar_position: 7
title: "CVE — biên niên sử sửa đổi kiến trúc"
description: "Biên niên sử tự áp dụng §20.4 — cách đặc tả kiến trúc CVE tiến hóa dưới sự phản biện, cách đăng ký khiếm khuyết và cách các bản sửa đổi hạ cánh ở L4 hoặc L2 tùy theo phạm vi."
slug: "/vi/docs/architecture-types/cve/architectural-revisions"
locale: "vi"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — biên niên sử sửa đổi kiến trúc {#cve-architectural-revisions-chronicle}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

Trang này có tính tự áp dụng ở mức L4 ngay từ cấu trúc xây dựng: nó ghi lại
quy trình mà theo đó quy luật kiến trúc CVE-L4 tiến hóa,
và quy trình đó vận hành trên chính tài liệu này.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // mọi bản ghi khiếm khuyết đều mang lược đồ §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Định lý (chính §1 của biên niên sử chứng minh tính khép kín CVE
của tạo phẩm biên niên sử — xem §1 bên dưới). Khai báo
`self_reference` khác `Maybe.None` vì chính tài liệu này **là**
điểm bất động của toán tử dưới tác động lên chính nó.

Một quy luật kiến trúc CVE-L4 nếu thiếu cơ chế sửa đổi tường minh
sẽ trở thành giáo điều đúng bằng tốc độ mà hệ tri thức chủ thể của nó
tiến hóa. Để ngăn ngừa sự xơ cứng, kiến trúc CVE mang theo một
**quy trình sửa đổi tường minh** ở CVE-L4, đối xứng với biên niên sử
kiểm toán ở CVE-L5 (theo [bảy lớp](./seven-layers.md)) nhưng vận hành
trên chính quy luật kiến trúc.
Các khiếm khuyết được đăng ký đối chiếu với kiến trúc, phân loại theo
dạng và giải quyết ở tầng bậc thích hợp:

- **L4-revision (sửa đổi L4)** — chỉnh sửa chính quy luật kiến trúc
  (viết lại một mục, bổ sung một thành phần nguyên thủy làm rõ, phát biểu lại
  các trục).
- **L2-refinement (tinh chỉnh L2)** — tinh chỉnh lớp phương pháp luận
  ứng dụng mà không chạm vào quy luật kiến trúc (bổ sung một bước kiểm tra
  phản mẫu, một xác chứng tại nhân, một chốt kiểm tra chéo hai phía,
  tinh chỉnh tiêu chí chuyên biệt miền cho một trục).

Trang này trình bày cấu trúc của biên niên sử, bản ghi
`ArchitecturalDefect` phía Verum vận hành hóa nó, quá trình tự áp dụng
ở lần sửa đổi thứ nhất (bảy khiếm khuyết của kiến trúc tiền nhiệm,
tất cả đều được giải quyết ở L4 — xem §4 bên dưới), và lần sửa đổi
thứ hai (vận hành hóa vệ sinh diễn đạt ở §16 như một thuộc tính được
khai báo định kiểu, khép lại [bất biến mở 4](#open-invariant-4) — xem §7 bên dưới).

## 1. Biên niên sử như một tạo phẩm khép kín theo CVE {#1-the-chronicle-as-a-cve-closed-artefact}

Biên niên sử sửa đổi kiến trúc tự thân nó cũng chịu sự chi phối của
tính khép kín CVE:

- **K (Constructive — Kiến thiết)** — định dạng bản ghi được đặc tả đầy đủ
  (xem §3 bên dưới) và được phản chiếu trong bản ghi
  `ArchitecturalDefect` phía Verum.
- **V (Verifiable — Có thể kiểm chứng)** — mỗi bản sửa đổi đã đăng ký đều
  được thẩm định theo ba tiêu chí chịu tải của quá trình tự kiểm toán
  quy luật kiến trúc:
  1. **Năng suất (Productivity).** Việc áp dụng nguyên lý có tạo ra
     các tạo phẩm vượt qua kiểm toán CVE hay không? Nếu các kho ngữ liệu
     xây dựng theo CVE liên tục cho ra các tạo phẩm đạt độ trưởng thành `[T]`,
     nguyên lý chứng minh được năng suất. Nếu các hệ thống cam kết trung thành
     với CVE lại đầy rẫy các thực thể vi phạm `[I]`, nguyên lý đó thực chất
     không được áp dụng hoặc được đặc tả kém.
  2. **Tính kháng mong manh trước phản biện (Antifragility under critique).** Một chuỗi các cuộc
     kiểm toán độc lập và các nỗ lực bác bỏ, được ghi nhận trong biên niên sử
     này, phải giữ cho kiến trúc hoặc không đổi hoặc được tinh chỉnh mà
     không phá hủy phần lõi chịu tải. Nếu mọi phê bình đều phá hủy một phần
     đáng kể, nguyên lý đó thiếu ổn định.
  3. **Tính tối tiểu của sự phân tầng (Minimality of stratification).** Bảy lớp và ba trục
     phải mang lại sự tách bạch rõ ràng giữa các tạo phẩm mà không có
     rò rỉ liên lớp. Nếu các khiếm khuyết liên tục không thể khu trú trên
     một lớp duy nhất, nguyên lý đang mang các phạm trù dư thừa hoặc còn thiếu.
- **E (Executable — Có thể thực thi)** — quy trình giải quyết có thể thực thi
  thông qua bộ điều phối siêu phương pháp luận L3: các khiếm khuyết phân loại
  L4-revision sửa đổi quy luật kiến trúc; các khiếm khuyết phân loại
  L2-refinement sửa đổi lớp phương pháp luận mà không chạm vào L4.
  Danh mục [`AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  phía Verum (`core.architecture.anti_patterns.AntiPatternCode`)
  và bản ghi [`ArchitecturalDefect`](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) làm cho quy trình này
  có thể xử lý bằng máy.

Điều này khép lại phép đệ quy của quy luật kiến trúc: sự tiến hóa của nó
được chi phối bởi chính nó, không cần viện dẫn một thẩm quyền bên ngoài.

Việc kiểm chứng quy luật kiến trúc thuộc về một tầng bậc khác so với
việc kiểm chứng các định lý cấp đối tượng. Các khẳng định cấp đối tượng
(định lý, chương trình, đạo luật) chịu sự khép kín CVE⁺ đầy đủ.
Các quy luật kiến trúc — những quy luật mà **dựa trên đó** tính khép kín
của các tạo phẩm khác được đo lường — chịu sự **kiểm chứng vận hành**
(operational verification), chứ không phải kiểm chứng hình thức: tức ba
tiêu chí 1–3 ở trên. Đây không phải là ngoại lệ hay kẽ hở; đó là sự
**tự định vị** đúng đắn của kiến trúc trên chính lớp của nó (L4). Bên trong
L4 áp dụng các tiêu chí trưởng thành khác: năng suất vận hành, tính bất biến
theo công cụ, khả năng sinh ra các hệ thống trưởng thành. Kiến trúc CVE
đáp ứng các tiêu chí này.

Sự kiểm chứng vận hành như vậy là điển hình đối với các quy luật kiến trúc
(ví dụ, ISO/IEC/IEEE 15288 được kiểm chứng thông qua thực tiễn công nghiệp,
chứ không qua một định lý). Việc hình thức hóa CVE trong tương lai như một
định lý L0 trong một siêu phạm trù đủ giàu là khả dĩ (một phát biểu
lý thuyết phạm trù về các cấu xạ giữa các phạm trù tạo phẩm tri thức).
Sự hình thức hóa như vậy sẽ nâng CVE từ L4 lên L0 trong một hệ thống
giàu hơn mà không thu hồi vai trò L4 của nó trong hệ thống gốc. Đó là
mô thức điển hình: các siêu khẳng định của một hệ thống trở thành đối tượng
trong một hệ thống giàu hơn.

## 2. Phân loại dạng khiếm khuyết {#defect-kinds}

Mỗi khiếm khuyết được đăng ký đều mang một trong bốn dạng chuẩn tắc
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Dạng | Biến thể | Ngữ nghĩa |
|---|---|---|
| **Bác bỏ sai (False rejection)** | `DefectKind.FalseRejection` | Nguyên lý liên tục bác bỏ các tạo phẩm mà thực tiễn đã chứng minh là trưởng thành và bền vững. Bằng chứng cho thấy các vị từ của nguyên lý quá khắt khe. |
| **Chấp nhận sai (False acceptance)** | `DefectKind.FalseAcceptance` | Nguyên lý liên tục chấp nhận vào trạng thái trưởng thành những tạo phẩm mà sau đó chứng tỏ là thiếu ổn định. Bằng chứng cho thấy các vị từ của nguyên lý quá lỏng lẻo. |
| **Rò rỉ liên lớp (Inter-layer leak)** | `DefectKind.InterLayerLeak` | Một khiếm khuyết không thể khu trú trên một lớp duy nhất của phân tầng bảy lớp — bằng chứng cho thấy phân tầng hiện tại quá thô, quá mịn hoặc phân hoạch sai. |
| **Khác (Other)** | `DefectKind.OtherDefect(reason)` | Các khiếm khuyết nằm ngoài ba dạng chuẩn tắc; mang theo mô tả dạng tự do để phân loại xử lý. |

Dạng khiếm khuyết quyết định lộ trình giải quyết. Các khiếm khuyết bác bỏ sai
và chấp nhận sai thường được giải quyết ở L4 (vị từ bị sai); các khiếm khuyết
rò rỉ liên lớp thường được giải quyết ở L2 (cách diễn giải ranh giới lớp
của tầng phương pháp luận bị sai) nhưng có thể leo thang lên L4 nếu chính
sự phân tầng cần được sửa đổi.

## 3. Bản ghi `ArchitecturalDefect` {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // định danh ngắn gọn
    arch_version: Text,          // phiên bản kiến trúc bị khiếu nại
    submitted_on: Text,          // ngày tuyệt đối (định dạng ISO)
    submitter: Text,             // định danh người nộp
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // con trỏ tới một tạo phẩm cụ thể
                                 // minh họa khiếm khuyết
    application_context: Text,   // miền và tác vụ nơi khiếm khuyết
                                 // biểu hiện
    observed_result: Text,       // điều gì đã xảy ra
    expected_result: Text,       // điều gì lẽ ra phải đúng
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Bản đối ứng phía Rust là `verum_kernel::arch::ArchitecturalDefect`,
được chốt bởi `pin_architectural_defect_format` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. Mục ghi đầu tiên của biên niên sử — tự áp dụng {#first-entry}

Quy trình sửa đổi của chính kiến trúc lần đầu tiên được áp dụng lên
chính kiến trúc. Bảy khiếm khuyết đã được đăng ký đối với phiên bản
tiền nhiệm (v0.3) và được giải quyết qua biên niên sử này, tạo ra v0.4.
Khiếm khuyết đầu tiên được trình bày ở dạng bản ghi đầy đủ để minh họa
kỷ luật; sáu khiếm khuyết còn lại được trình bày ở dạng rút gọn (các trường
bản ghi đầy đủ theo §3 ở trên có thể khôi phục từ tường thuật rút gọn
trong từng trường hợp).

### Khiếm khuyết 1 — Nhòe ngữ nghĩa trên trục E {#defect-1-semantic-blur-on-the-e-axis}

**Bản ghi (CVE-L4).**

| Trường | Giá trị |
|---|---|
| **Tên ngắn** | Nhòe ngữ nghĩa trên trục E |
| **Phiên bản kiến trúc** | v0.3 |
| **Dạng** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Tạo phẩm chứng nhân** | §2.3 của phiên bản trước; cụm từ trần "working representation" không phân định các nghĩa |
| **Ngữ cảnh áp dụng** | Kiểm toán CVE đối với các chương trình có lịch sử thực thi nhưng không có sự sẵn sàng cấu trúc hiện tại để tái triển khai |
| **Kết quả quan sát được** | Tạo phẩm nhận trạng thái "khép kín theo E" nhờ quá trình thực thi trong quá khứ, trong khi ở dạng hiện tại nó không thể triển khai — trục E hình thức không phản ánh đúng trạng thái vận hành thực tế |
| **Kết quả kỳ vọng** | Trục E đòi hỏi **sự sẵn sàng cấu trúc để triển khai**, tách biệt khỏi sự kiện thực thi hiện tại và khỏi biên niên sử sử dụng trong quá khứ |
| **Giải pháp đề xuất** | `Resolution.L4Revision` — đưa vào sự phân định tường minh ba nghĩa, cố định `StructuralReadiness` làm cách đọc chuẩn tắc của E |
| **Giải pháp đã hạ cánh** | Mục mới phân định `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; lan tỏa qua phát biểu nguyên lý, quy tắc quyết định, định dạng bản ghi kiểm toán, kết quả chính; kiểu mới `ExecutabilitySense` ở cả hai phía; chốt tính đúng đắn `executability_sense_canonical_unique` cưỡng chế cách đọc chuẩn tắc duy nhất; bảo đảm ba nghĩa không thể bị nhầm lẫn âm thầm vào thời điểm kiểm toán |

**Vận hành hóa (CVE-L0).**

- enum [`ExecutabilitySense`](./three-axes.md#three-senses) với ba
  biến thể trong `core/architecture/types.vr`;
- chốt tính đúng đắn `executability_sense_canonical_unique` trong
  `core/architecture/types.vr`;
- trường `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` trong
  `core/architecture/types.vr`;
- định dạng bản ghi kiểm toán mang tường minh trường `e_sense`.

### Khiếm khuyết 2 — Thiếu điều kiện dừng kiểm toán {#defect-2-audit-termination-missing}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.OtherDefect("no halting criterion for the audit
procedure")` — thiếu một yếu tố vận hành.

**Chứng nhân.** Quy tắc quyết định từ §3.3 của phiên bản trước
cố định các hành động cần thực hiện với một tạo phẩm khiếm khuyết (bổ sung,
hạ cấp, xóa bỏ) nhưng không có tiêu chí nào để đóng chính quy trình
kiểm toán.

**Quan sát.** Cuộc kiểm toán CVE trôi dạt vào việc đánh bóng triền miên
không có điểm dừng — phản mẫu *kiểm toán không giới hạn* (*boundless audit*).

**Giải pháp.** `Resolution.L4Revision` — đưa vào một
[tiêu chí kết thúc kiểm toán tường minh thông qua mục đích được khai báo](./overview.md#purpose-disclosure):
cuộc kiểm toán đóng lại khi cấu hình của tạo phẩm đáp ứng các ngưỡng
được khai báo trong `Purpose` của nó. Định dạng bản ghi kiểm toán được
bổ sung các trường `Purpose` và `audit_complete?`; quy tắc quyết định
làm rõ rằng không hành động nào trong ba hành động trên được áp dụng khi
mục đích đã được thỏa mãn ([giải pháp thứ tư](./seven-configurations.md#deciding-rule):
bảo toàn nguyên trạng không thay đổi).

**Vận hành hóa (CVE-L0).**

- các kiểu mới `Purpose`, `CveThresholdK`, `CveThresholdV`, và
  `CveThresholdE` trong `core/architecture/types.vr` và
  `crates/verum_kernel/src/arch.rs`;
- trường `ShapeDeclarations.purpose: Maybe<Purpose>` trong
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  kích hoạt ở mức nghiêm trọng `Error` trên mọi cog có `strict: true` mà
  không khai báo `Purpose` — vị từ `check_boundless_audit` trong
  `crates/verum_kernel/src/arch_anti_pattern.rs` (hiện kiểm tra
  `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` được phân tích cú pháp
  và lưu trên `ShapeDeclarations` cho các thành phần tiêu thụ kiểm toán
  ở tầng sau).

### Khiếm khuyết 3 — Chủ nghĩa phổ quát nhận thức-phương pháp luận ngầm định {#defect-3-implicit-cognitive-methodological-universalism}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.FalseRejection` — nguyên lý liên tục bác bỏ
các tạo phẩm trưởng thành trong những vùng vượt ra ngoài khả năng
diễn đạt phân tích (trải nghiệm sống của bậc thầy, phong cách đặc thù
cá nhân, các thực hành toàn thể-quan hệ).

**Chứng nhân.** §1 của phiên bản trước không tự khai báo nền tảng
của chính mình; nó trình bày như một bộ máy trung lập-phổ quát
không có vùng giới hạn.

**Quan sát.** Các tạo phẩm trong các vùng tinh thông phi diễn đạt bị
phân loại hình thức là thực thể vi phạm `[I]`, dù chúng trưởng thành
trên nền tảng riêng của chúng (một phương thức phán đoán độ trưởng thành
khác với phương thức phân tích-phân rã của CVE).

**Giải pháp.** `Resolution.L4Revision` — khai báo tường minh
[nền tảng phân tích-phân rã](./overview.md#substrate-disclosure);
khẳng định sự bình đẳng của các nền tảng thay thế; giới hạn vùng CVE
vào *đường viền có thể diễn đạt* của mỗi tạo phẩm; làm rõ ranh giới giữa
[vùng CVE và ngoài vùng CVE](./overview.md#cve-zone).

**Vận hành hóa (CVE-L0).**

- kiểu mới `CognitiveSubstrate` với bốn biến thể
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) trong
  `core/architecture/types.vr` và
  `crates/verum_kernel/src/arch.rs`;
- trường `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>`
  trong `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  kích hoạt ở mức nghiêm trọng `Error` trên một cog `[T]` ở chế độ strict
  không khai báo nền tảng — vị từ `check_implicit_substrate` trong
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Khiếm khuyết 4 — Ngoại suy quá mức Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Chứng nhân.** §4 của phiên bản trước có tiêu đề "Formal base" (cơ sở hình thức,
chứ không phải "anchoring" — neo giữ); nó ngụ ý CHL là điểm neo phổ quát của
CVE thay vì là điểm neo phát triển nhất trong số nhiều điểm neo song song.

**Quan sát.** Các miền chưa có hình thức hóa CHL (lý thuyết điều khiển,
giao thức phân tán, thiết kế thể chế) âm thầm kế thừa ngữ nghĩa CHL mà
chúng không thỏa mãn; các điểm neo đặc thù miền của chúng không được ghi nhận.

**Giải pháp.** `Resolution.L4Revision` — đổi tên §4 thành "Formal anchoring" (neo hình thức);
bổ sung §4.5 với các điểm neo miền song song (lý thuyết automat,
lý thuyết điều khiển, giao thức phân tán, hệ thống hàm, thiết kế thể chế);
phân biệt *CVE phương pháp luận* (trước khi neo hình thức) với
*CVE hình thức đã neo* (sau khi neo).

**Vận hành hóa (CVE-L0).**

- kiểu mới `FormalAnchoring` với bảy biến thể trong
  `core/architecture/types.vr` và
  `crates/verum_kernel/src/arch.rs`;
- trường `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` trong
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  kích hoạt trên mọi cog `[T]` dưới nền tảng phi CHL
  (`CustomFoundation`) không khai báo điểm neo (`Error` ở chế độ strict,
  `Warning` ở chế độ khác) — vị từ `check_anchoring_overextension` trong
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Khiếm khuyết 5 — Phả hệ mang tính đặc thù văn hóa {#defect-5-culturally-particular-lineage}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.FalseRejection` — không trích dẫn các truyền thống
song song đã trưởng thành về công tác tri thức nghiêm ngặt.

**Chứng nhân.** §19 của phiên bản trước liệt kê năm tuyến nền tảng phương Tây
mà không khai báo sự định vị văn hóa của mình.

**Quan sát.** Các truyền thống song song (Nyāya Ấn Độ cổ điển,
kalām/uṣūl al-fiqh Hồi giáo trung đại, pháp điển hóa luật Trung Hoa,
phân tích khái niệm Phật giáo qua Mādhyamika / Dignāga–Dharmakīrti,
tam đoạn luận Hy Lạp hóa) bị bỏ sót âm thầm khỏi phả hệ như thể
chúng không tồn tại hoặc ở cấp thấp hơn.

**Giải pháp.** `Resolution.L4Revision` — cố định lựa chọn như một sự ghi nhận
về *mức độ sẵn sàng hình thức hiện tại* (tuyến toán học-kỹ thuật phương Tây
nơi CHL đã kết tinh), chứ không phải một sự thiên vị; ghi nhận
[các truyền thống song song](./overview.md#lineage-boundary) như một hướng
nghiên cứu mở; **không** tuyên bố tính độc tôn phương Tây; chào đón các
điểm neo song song khi quá trình hình thức hóa của chúng trưởng thành.

**Vận hành hóa (CVE-L0).**

- [mục ranh giới phả hệ](./overview.md#lineage-boundary)
  trình bày lựa chọn này và các hướng mở;
- biến thể `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, được phản chiếu bởi
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)
  hỗ trợ các điểm neo do người dùng đăng ký từ bất kỳ truyền thống nào.

### Khiếm khuyết 6 — Giáo điều hóa phân tầng {#defect-6-stratification-dogma}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Chứng nhân.** §6 của phiên bản trước gọi bảy lớp là "tập tối tiểu"
("the minimal set"), gợi ý đây là phân tầng đúng đắn duy nhất.

**Quan sát.** Các phân tầng thô hơn hoặc mịn hơn bị bác bỏ mà không cần
xem xét; việc sửa đổi số lượng lớp không được coi là khả dĩ.

**Giải pháp.** `Resolution.L4Revision` — phát biểu lại bảy lớp như một
**tập làm việc** (working set) với khả năng sửa đổi tường minh thông qua
chính biên niên sử này khi các quan sát có hệ thống cho thấy có rò rỉ
liên lớp hoặc trùng lặp công cụ. Nêu rõ lựa chọn này mang tính vận hành,
không phải giáo điều.

**Vận hành hóa (CVE-L0).**

- phần [giới thiệu bảy lớp](./seven-layers.md) định khung phân tầng
  này như một tập làm việc;
- biên niên sử là cơ chế chuẩn tắc để sửa đổi số lượng lớp khi có cơ sở.

### Khiếm khuyết 7 — Đầu tư dự báo quá mức vào đặc tả thực hành tương lai {#defect-7-predictive-over-investment-in-future-practices-specification}

**Bản ghi (CVE-L4).**

**Dạng.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Chứng nhân.** §21 của phiên bản trước sử dụng thức trần thuật
("AGI X sẽ đòi hỏi tính khép kín CVE Y"), gắn tính hợp lệ của CVE
với việc hiện thực hóa các kịch bản cụ thể.

**Quan sát.** Thảo luận về các thực hành tương lai bị đọc như một lời
dự báo; nếu một kịch bản không thành hiện thực, khả năng áp dụng của
CVE dường như bị suy yếu.

**Giải pháp.** `Resolution.L4Revision` — viết lại §21 ở **thức điều kiện**:
"nếu miền X xuất hiện, tính khép kín CVE của nó đòi hỏi Y". Đặc tả
đứng vững như một phát biểu phương pháp luận L3 về những gì *sẽ được yêu cầu*
đối với một ngành chưa tồn tại, chứ không phải dự báo rằng ngành đó
sẽ tồn tại.

**Vận hành hóa (CVE-L0).** Không có ở cấp độ hệ thống kiểu — kỷ luật
thức điều kiện là một quy ước viết cho đặc tả, không phải một vị từ có thể
kiểm tra trên mã nguồn người dùng. Được theo dõi tại
[bất biến mở 6](#finding-r6) trong §7 bên dưới.

### Phán quyết tổng kết của lần sửa đổi thứ nhất {#summary-verdict-of-the-first-revision}

Cả bảy khiếm khuyết đều được giải quyết ở **L4 (sửa đổi kiến trúc)** —
chúng liên quan đến chính quy luật kiến trúc, không phải phương pháp luận
áp dụng quy luật đó trong bất kỳ miền cụ thể nào. **Phần lõi chịu tải** —
tính khép kín bộ ba K/V/E, phân tầng bảy lớp, giao thức kiểm toán,
hệ thống phân loại trạng thái — được giữ nguyên không đổi. Bản sửa đổi
**mở rộng sự tự nhận thức tường minh** của tài liệu:

- nền tảng nhận thức của chính nó (phân tích-phân rã);
- ranh giới của neo hình thức (CHL làm đại diện tiêu biểu, các điểm neo
  song song được ghi nhận);
- sự định vị văn hóa của phả hệ (tuyến toán học-kỹ thuật phương Tây như
  một sự ghi nhận thực tế, không phải sự thiên vị);
- tính vận hành của phân tầng (bảy lớp như tập làm việc);
- tiêu chí kết thúc kiểm toán (mục đích được khai báo);
- trạng thái thức điều kiện của các đặc tả mang tính dự kiến.

Phần lõi không bị tháo dỡ lắp lại. Đây là **minh chứng công khai đầu tiên**
cho biên niên sử sửa đổi kiến trúc đang vận hành trên chính vật liệu
của kiến trúc — bước chuyển từ tự áp dụng L4 dưới dạng mô tả sang
tự áp dụng L4 dưới dạng hành động quan sát được.

Sự vận hành hóa phía Verum của các bản sửa lỗi cho bảy khiếm khuyết này
nằm ở hai lớp:

- **Lớp hệ thống kiểu** — các kiểu trong `core/architecture/types.vr`
  (được phản chiếu trong `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Lớp phản mẫu** — các mục `AP-037`, `AP-038`, `AP-039`
  trong danh mục chuẩn tắc 46 mẫu dành cho mục đích, nền tảng và
  khai báo điểm neo (`AP-033`..`AP-036` bao phủ vệ sinh trích dẫn,
  sự trưởng thành giả thuyết, diễn giải trong kho ngữ liệu trưởng thành,
  và mạo danh quan sát viên; còn `AP-040` khép lại bất biến mở 4
  trong §7 bên dưới).

## 5. Cách một khiếm khuyết mới được đăng ký {#5-how-a-new-defect-gets-registered}

Quy trình phản chiếu đặc tả §20.4:

1. **Quan sát.** Một người phản biện hoặc nhà nghiên cứu bên ngoài chỉ ra
   một trường hợp trong đó nguyên lý của kiến trúc (a) liên tục bác bỏ
   một tạo phẩm mà thực tiễn đã chứng minh là trưởng thành, (b) chấp nhận
   vào trạng thái trưởng thành một tạo phẩm sau đó chứng tỏ thiếu ổn định,
   hoặc (c) tạo ra một rò rỉ liên lớp chưa được phân tầng hiện tại xử lý.
2. **Ghi chép.** Điền đầy đủ bản ghi `ArchitecturalDefect` với tạo phẩm
   chứng nhân, ngữ cảnh áp dụng, kết quả quan sát được và kết quả kỳ vọng.
3. **Phân loại xử lý.** Cuộc rà soát siêu phương pháp luận L3 phân loại
   khiếm khuyết: nó nằm trong chính quy luật kiến trúc (cần sửa đổi L4)
   hay trong phương pháp luận áp dụng nó (tinh chỉnh L2 là đủ)? Trường
   `proposed_resolution` ghi lại phán quyết.
4. **Giải quyết.** Các bản sửa đổi L4 hạ cánh trong một phiên bản công khai
   mới của tài liệu kiến trúc. Các bản tinh chỉnh L2 hạ cánh trong lớp
   phương pháp luận (tài liệu `architecture-types/*.md` trên trang này,
   các vị từ `check_*` của `verum_kernel`, v.v.) mà không chạm vào văn bản
   đặc tả.
5. **Chốt kiểm tra.** Mỗi giải pháp đều được chốt bằng một kiểm thử chốt
   chéo hai phía (nhân ↔ Verum) để ngăn sự trôi dạt âm thầm giữa văn bản
   kiến trúc và phần triển khai vận hành.

## 6. Tự áp dụng — biên niên sử của chính biên niên sử {#6-self-application-the-chronicle-s-chronicle}

Bản thân biên niên sử sửa đổi kiến trúc cũng là một tạo phẩm kiến trúc
chịu sự tiến hóa. Kiểm thử chéo hai phía
[`pin_architectural_defect_format`](../cross-side-pin.md)
xác minh định dạng chuẩn tắc luôn ổn định qua các phiên bản; chính định
dạng này cũng có thể sửa đổi ở L4 nhưng chỉ thông qua một mục ghi biên
niên sử có tài liệu hóa.

Điều này khép lại phép đệ quy: cơ chế tiến hóa của kiến trúc tự tiến hóa
thông qua chính nó, với một quy trình có tài liệu hóa, không có thẩm
quyền bên ngoài. Tính chất nổi sinh thu được là **tính kháng mong manh
trước phản biện** — mọi cuộc kiểm toán được công bố, mọi phân tích tấn
công đối kháng, mọi phản biện bên ngoài đều hồi tiếp vào biên niên sử
và củng cố kiến trúc thay vì thay thế nó.

## 7. Các bất biến mở và giới hạn được thừa nhận {#7-open-invariants}

Quy trình sửa đổi kiến trúc vận hành trên một tập hợp được theo dõi gồm
**các bất biến mở** — những giới hạn tường minh và các phát hiện đã giải
quyết được ghi nhận song hành với phát biểu hiện tại, mỗi mục kèm theo
phương án xử lý cụ thể.

### Bất biến mở 1 — Cách diễn đạt trục V của `[P]` Định đề {#open-invariant-1}

Đặc tả §3.5 mô tả `[P]` là "C được chấp nhận, V vắng mặt, E được chấp nhận",
trong khi cách đọc vận hành (được phản chiếu trong `Lifecycle.Postulate(citation)`
/ `verum_kernel::arch::Lifecycle::Postulate` và trình bày tại
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
coi trục V là **được ủy thác cho một cơ sở tin cậy bên ngoài**, chứ không
vắng mặt. Hai cách đọc thống nhất về mặt vận hành — trích dẫn CHÍNH LÀ
V bên ngoài — dù cách diễn đạt khác nhau giữa "vắng mặt bên trong" và
"bên ngoài". **Giải pháp:** tài liệu sử dụng nhất quán cụm từ "V bên ngoài";
ngữ nghĩa vận hành là hoàn toàn rõ ràng.

### Bất biến mở 2 — Trục E của Định nghĩa «thực thi được một cách tầm thường» {#open-invariant-2}

Đặc tả §3.5 mô tả `[D]` là "E hiện diện"; `seven-symbols.md` diễn đạt
điều này là "có thể thực thi theo nghĩa tầm thường — các định nghĩa tự
rút gọn về chính chúng". Hai phát biểu tương đương nhau: chứng nhân E của
một định nghĩa chính là bản thân kiểu đó. **Giải pháp:** nhất quán giữa
đặc tả và phần triển khai; không có khiếm khuyết.

### Bất biến mở 3 — Cách diễn đạt tuyên bố phổ quát so với vùng giới hạn bởi nền tảng {#open-invariant-3}

Đặc tả §22 tuyên bố CVE là "quy luật kiến trúc phổ quát của kỹ thuật
tri thức"; đặc tả §1.5 giới hạn vùng CVE vào nền tảng phân tích-phân rã.
**Giải pháp:** "phổ quát" trong đặc tả §22 được hiểu là "áp dụng cho mọi
tạo phẩm cho phép diễn đạt tường minh"; sự tinh thông phi diễn đạt nằm
ngoài vùng CVE ngay từ cấu trúc. Ranh giới này được vận hành hóa bởi
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
và được công bố thông qua [công bố nền tảng](./overview.md#substrate-disclosure).
Không có khiếm khuyết; sự giới hạn được nêu tường minh.

### Bất biến mở 4 — Kỷ luật tự quy chiếu trong vệ sinh diễn đạt (đã giải quyết) {#open-invariant-4}

**Bối cảnh:** Đặc tả §16 hình thức hóa "không bao giờ tự-X, luôn dùng
toán tử + điểm bất động" như một quy tắc vệ sinh diễn đạt. Ban đầu,
`AP-006 RegisterMixing` và `AP-036 ObserverImpersonation` bao phủ các
va chạm ngữ vực, mà chưa có bước kiểm tra chuyên biệt nào kích hoạt trên
một `Shape` tự quy chiếu bỏ qua chứng nhân toán tử.

**Giải pháp:** Bất biến mở 4 được khép lại bằng các kiểu hạng nhất và
một phản mẫu chuyên biệt ở cả hai phía:

1. **`FixpointClass`** — bộ phân loại tính chất phổ quát của một định lý
   điểm bất động, bản ghi
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   với ba enum thành phần (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) và bốn hàm dựng thông minh
   (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`). Xem
   [vệ sinh diễn đạt §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — bản ghi `{ operator, fixed_point,
   fixpoint_class }` đóng gói cặp toán tử + điểm bất động như một thuộc tính
   khai báo hạng nhất.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — đóng gói chứng nhân song hành cùng `purpose`, `substrate`,
   `anchoring`, và `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — vị từ nhân
   (`check_self_reference_without_operator`) kích hoạt (`Error` ở
   chế độ strict, `Warning` ở chế độ khác) khi `ctx.self_module_path`
   được cung cấp và `Shape` của cog biểu hiện một mẫu tự-X
   (`self_path` trong `composes_with`, các thẻ tài nguyên
   `Read`/`Write`, hoặc các thẻ `CustomCapability` trong
   `exposes`/`requires`) trong khi `declarations.self_reference` là
   `Maybe.None`. (Khi `ctx.self_module_path` rỗng, vị từ trả về `None`;
   việc nối `self_module_path` trong `phase_ats_v`, `verum arch check`,
   và `verum audit --arch-corpus` được theo dõi tách biệt với vị từ nhân
   và bộ thăm dò.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   cầu nối xác chứng tại nhân trong `core/architecture/anti_patterns.vr`.

Việc khép lại này nâng §16 từ một giao thức rà soát không chính thức
thành một thuộc tính kiến trúc L4 định kiểu trong danh mục nhân và bộ
kiểm tra thăm dò. Xem:

- Mục [`AP-040`](../anti-patterns/articulation.md#ap-040) để biết vị từ,
  phạm vi phát hiện và cách khắc phục.
- [Vệ sinh diễn đạt §8](./articulation-hygiene.md#self-reference-spec)
  để biết kỷ luật toán tử + điểm bất động và các ví dụ minh họa.
- Phía nhân: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` và
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Các chốt kiểm tra chéo hai phía: `pin_fixpoint_class_four_canonical` và
  `pin_self_reference_witness_format` trong
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Bất biến mở 5 — Khả năng tái tạo ở L5 không có vị từ tường minh {#open-invariant-5}

Đặc tả §6.6 liệt kê "khả năng tái tạo" (regenerability — kho ngữ liệu có thể
khôi phục từ các nguyên thủy + quy tắc suy diễn) như một thuộc tính L5
chịu tải. `verum audit --bundle` phát ra chẩn đoán thực thi
(`l4_load_bearing: false`) và không đánh giá vị từ cho **khả năng tái tạo
toàn kho ngữ liệu**. **Giải pháp:** hoãn lại. Việc chuyển đổi khả năng
tái tạo thành một vị từ có thể thực thi đòi hỏi phải đặc tả tường minh
tập nguyên thủy và các quy tắc suy diễn; nó vẫn được theo dõi như
`ArchitecturalDefect` với `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
và `proposed_resolution: Resolution.L2Refinement`.

### Bất biến mở 6 — Quy ước các kịch bản ở thức điều kiện {#finding-r6}

Đặc tả §21 sử dụng thức điều kiện theo Khiếm khuyết 7 ở trên
("nếu miền X xuất hiện, tính khép kín CVE của nó đòi hỏi Y"). Trình biên
dịch không cưỡng chế thức ngữ pháp trên tài liệu văn xuôi; một tác giả
viết các dự báo ở thức trần thuật sẽ vi phạm quy ước viết đặc tả mà
không kích hoạt một phản mẫu nào. **Giải pháp:** có chủ đích. Kỷ luật
thức điều kiện §21 là một quy ước biên tập cho các đặc tả, không phải
một vị từ kiến trúc có thể kiểm tra trên mã nguồn người dùng.

Sáu mục này hợp thành **bề mặt bất biến mở** của kiến trúc. Các hệ tri thức
trưởng thành duy trì một biên niên sử tường minh về các cuộc tấn công,
khiếm khuyết và phản hồi — đồng nhất là một thể hiện của cùng một nguyên lý:
**cố định lịch sử các phê bình nhắm vào tạo phẩm và các phản hồi dành cho chúng**.

## 8. Tham chiếu chéo {#8-cross-references}

Các dấu hiệu quan hệ theo quy ước được giới thiệu tại
[ba trục §5](./three-axes.md#5-cross-references):

- *frame:* [Tổng quan CVE](./overview.md) — quy luật kiến trúc CVE phổ quát
  (trang này ghi lại biên niên sử tiến hóa của nó).
- *refinement:* [Vệ sinh diễn đạt](./articulation-hygiene.md)
  — kỷ luật cấm ngữ vực ở L6 mà dải CVE-AH vận hành hóa.
- *operationalisation:* [Danh mục phản mẫu — dải vệ sinh diễn đạt CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — tám phản mẫu cụ thể triển khai các nguyên thủy chịu tải của kiến trúc
  (vệ sinh trích dẫn, trưởng thành giả thuyết, diễn giải trong kho ngữ liệu
  trưởng thành, mạo danh quan sát viên, kiểm toán không giới hạn, nền tảng
  ngầm định, ngoại suy điểm neo, tự quy chiếu không có toán tử + điểm bất động).
- *operationalisation:* [Mô hình hóa mối đe dọa đối kháng — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — các phép khép kín vector tấn công đối với các nguyên thủy CVE-AH.
- *pin:* [Kỷ luật chốt kiểm tra chéo hai phía](../cross-side-pin.md) —
  bất biến giữ cho đặc tả, bề mặt Verum và phần triển khai nhân luôn đồng bộ.
