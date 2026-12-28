---
sidebar_position: 1
title: "Kiến trúc dưới dạng Kiểu (ATS-V)"
description: "Hệ thống Kiểu Kiến trúc của Verum — biến chính kiến trúc thành một tạo tác được định kiểu và kiểm tra bởi trình biên dịch. Tám phần tử gốc, bốn mươi sáu phản mẫu, bề mặt hai đối tượng."
slug: "/vi/docs/architecture-types"
locale: "vi"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Kiến trúc dưới dạng Kiểu (ATS-V) {#architecture-as-types-ats-v}

**Hệ thống Kiểu Kiến trúc cho Verum (ATS-V)** là khuôn khổ nâng tầm
ý định kiến trúc — *ai được làm gì, xuyên qua ranh giới nào, theo kỷ
luật nào* — từ văn xuôi lên thành một phần của hệ thống kiểu. Một sơ
đồ chỉ là ảnh chụp tại một thời điểm; một `Shape` của ATS-V là nghĩa
vụ được trình biên dịch kiểm tra và đồng hành xuyên suốt cùng mã nguồn.

Trang này đóng vai trò điểm khởi đầu về mặt khái niệm. Trang giới
thiệu tám phần tử gốc, kỷ luật tổ hợp của chúng, danh mục 46 phản mẫu
chuẩn tắc và bề mặt hai đối tượng (tính tiện dụng cho nhà phát triển +
độ chặt chẽ cho kiểm toán viên) mà ATS-V cung cấp.

## Khởi đầu nhanh {#quick-start}

Chú thích một mô-đun bằng `@arch_module(...)`, sau đó kiểm tra và đối chiếu hình dạng kiến trúc của nó từ CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # năng lực suy luận so với ghim @arch_module
verum arch check src/config_loader.vr              # chạy danh mục phản mẫu đối chiếu @arch_module
verum arch explain [COG]                           # tóm tắt Shape dễ đọc cho người (hiện là stub Shape mặc định)
verum arch catalog                                 # liệt kê các mã ATS-V-AP-NNN chuẩn tắc
```

## 1. Bài toán trôi lệch {#1-the-drift-problem}

Mọi hệ thống sống lâu năm đều mang hai tạo tác kiến trúc song song:

- Một **bản đồ** — các sơ đồ (C4 / UML / ArchiMate), tệp README văn
  xuôi, hình vẽ trên bảng trắng.
- Một **lãnh địa** — mã nguồn đang chạy: chữ ký hàm, ranh giới mô-đun,
  năng lực lúc chạy, các tệp nhị phân đã triển khai.

Hai thứ đó bắt đầu trôi lệch khỏi nhau ngay khoảnh khắc đội ngũ phát
hành sản phẩm. Bản đồ tụt hậu sau các đợt tái cấu trúc; các đợt tái
cấu trúc phá vỡ những bất biến mà bản đồ từng ghi nhận; mã nguồn trở
thành nguồn tin cậy duy nhất, nhưng mã nguồn lại không tự kể được *tại
sao* nó có hình hài như vậy. Người rà soát buộc phải tái dựng ý định
qua grep, lịch sử blame và trí nhớ truyền miệng.

ATS-V triệt tiêu sự trôi lệch bằng cách **hợp nhất bản đồ vào ngay
trong lãnh địa**. Ý định kiến trúc được diễn đạt bằng chính cú pháp bề
mặt của các kiểu thông thường — biến thể, bản ghi, giao thức, thuộc
tính — và được kiểm tra bởi chính trình biên dịch vốn kiểm tra
`Int + Int : Int`. Chỉ tồn tại duy nhất một nguồn chân lý, và đó chính
là mã nguồn.

## 2. Tám phần tử gốc kiến trúc {#2-the-eight-architectural-primitives}

Mọi chú thích ATS-V đều được xây dựng từ tám phần tử gốc cốt lõi theo
từng cog (kết hợp với các bề mặt chứng thực CVE và cấp kho ngữ liệu),
mỗi phần tử được diễn đạt qua cú pháp Verum sẵn có. Không phần tử nào
đưa thêm quy tắc văn phạm mới: các biến thể, bản ghi, thuộc tính và
giao thức đã có trong ngôn ngữ đảm nhiệm toàn bộ vai trò này.

| Phần tử gốc | Vật mang | Câu hỏi mà nó trả lời |
|-------------|----------|-----------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (biến thể) | Cog này được phép *làm gì*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (kiểu bản ghi) | Điều gì đi qua biên của cog, và theo kỷ luật nào? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Những cog nào khác được phép tổ hợp hợp lệ với cog này? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (biến thể) | Tạo tác này đang ở giai đoạn trưởng thành nào? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (biến thể) | Kho chứng minh thuộc về hồ sơ siêu lý thuyết nào? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (biến thể) | Mã nguồn này thực thi ở đâu? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (biến thể) | Nó chiếm tầng khả dụng logic nào (kiến thiết → cổ điển → +phản chiếu → tuyệt đối)? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` của nhân) | Vật mang tổng hợp — một `Shape` *chính là* dấu vân tay kiến trúc được định kiểu. |

Một cog (đơn vị biên dịch) khai báo `Shape` của mình thông qua thuộc
tính `@arch_module(...)` đặt trên câu lệnh `module …;`.

### Dạng tối giản {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Trình biên dịch đọc đoạn khai báo này như một nghĩa vụ. Mọi khẳng định
được viết ra — *tôi đòi hỏi các năng lực này, tôi phơi bày những năng
lực kia để tổ hợp, tôi bảo toàn các bất biến ranh giới này, tôi chạy ở
tầng này, kho chứng minh của tôi đặt trên nền tảng này* — đều được
kiểm tra đối chiếu với phần thân mã thực tế và với đồ thị các cog bao
quanh.

### Dạng nghiêm ngặt chuẩn sản xuất {#production-grade-strict-form}

Các cog sản xuất ở chế độ nghiêm ngặt cung cấp đầy đủ bao đóng CVE
cùng các [phần tử gốc CVE](./primitives/cve.md) bên dưới
`declarations:`, sử dụng các hàm tạo chuẩn tắc `Capability.<Variant>(...)`
trong thuộc tính `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Tóm tắt các trường chính** (xem [primitives/overview](./primitives/overview.md)
để đọc phân tích chuyên sâu):

| Trường | Kiểu | Nơi đọc chi tiết |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | các phần tử gốc theo từng cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | danh sách năng lực + bất biến ranh giới | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | các cạnh của đồ thị tổ hợp | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | bề mặt chứng thực CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (hoặc bản ghi `cve_closure`) | trích dẫn giải trừ theo từng trục (bắt buộc ở chế độ nghiêm ngặt) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | xác định cog có cưỡng chế đầy đủ bao đóng CVE và sự hiện diện CVE-AH hay không | [audit-protocol](./audit-protocol.md) |

## 3. Kiểm tra kiểu kiến trúc — trình biên dịch làm gì {#3-architectural-type-checking-what-the-compiler-does}

Bộ kiểm tra kiểu thông thường đặt câu hỏi: *giá trị chảy vào khe này có
đúng kiểu không?* Bộ kiểm tra kiểu kiến trúc đặt cùng câu hỏi đó ở một
tầng cao hơn: *cog chảy vào khe tổ hợp này có đúng `Shape` không, và
thân cog có nằm gọn trong ràng buộc năng lực đã khai báo hay không?*

Phép kiểm tra mang tính cấu trúc, không phải định danh:

- **Thân mã so với `requires`** — suy diễn năng lực bắc cầu dựa trên
  hàng (row-based) trích xuất các năng lực được thực thi bởi những lời
  gọi được nhận diện trong thân cog và đối chiếu chúng với danh sách
  `requires` được viết tường minh (`AP-001 CapabilityEscalation`). Việc
  bỏ qua `requires` không áp đặt ràng buộc nào; `requires: []` ghim chặt
  thân mã ở mức không đòi hỏi năng lực nào.
- **Tổ hợp (`B.requires ⊆ A.exposes`)** — nếu `Shape.exposes` của cog A
  chứa `Capability.Read(ResourceTag.Database("ledger"))` và `Shape.requires`
  của cog B liệt kê nó, phép kiểm tra tổ hợp cấu trúc sẽ chấp nhận bàn
  giao; nếu không, phép tổ hợp từ chối với một mã RFC ổn định
  (`AP-018 MissingHandoff`, `AP-005 FoundationDrift`, …) trỏ đích danh
  tới cả hai cog.

Kiểm tra trực tiếp bề mặt suy diễn so với bề mặt đã ghim bằng lệnh
`verum arch query --at FILE [--json]` hoặc kiểm tra một tệp bằng
`verum arch check FILE [--strict]` (xem
[kiến trúc lấy suy diễn làm trung tâm ATS-V-2](./ats-v2-direction.md)).

Các chẩn đoán kiến trúc hiển thị trên cùng hạ tầng chẩn đoán với lỗi
kiểu thông thường — cùng con trỏ vị trí mã nguồn, cùng tích hợp LSP,
cùng quy trình làm việc `verum check`. Kiến trúc không còn là một lượt
rà soát tách rời; nó là một bộ phận của trình biên dịch.

Pha ATS-V (`phase_ats_v`) chạy trên **mọi đường dẫn có phân tích cú
pháp một mô-đun** — `verum check`, `verum build`, `verum run`, chế độ
đơn tệp hay chế độ dự án — ngay khoảnh khắc các khai báo của mô-đun
tồn tại. Bản thân một `@arch_module(...)` sai quy cách là một lỗi biên
dịch chứ không bao giờ bị bỏ qua im lặng: một trường lạ (`UnknownField`,
kèm gợi ý chính tả), một giá trị enum lạ (`UnknownVariant` — ví dụ một
stratum nằm ngoài `{LFnd, LCls, LClsTop, LAbs}`), hoặc một đối số bắt
buộc bị thiếu đều chỉ rõ chính xác phần mà bộ phân tích không thể tiếp
nhận. Một mô-đun hoàn toàn không có `@arch_module(...)` sẽ vượt qua một
cách chân không (vacuously) — việc chú thích là tùy chọn, nhưng phán
xét đối với những gì bạn đã chú thích thì không.

## 4. Danh mục bốn mươi sáu phản mẫu {#4-the-forty-six-anti-pattern-catalog}

Phép kiểm tra nêu trên là phần nền; bên trên đó, ATS-V chồng thêm một
danh mục chuẩn tắc gồm **bốn mươi sáu** khiếm khuyết kiến trúc, mỗi
khiếm khuyết được đăng ký như một vị từ trong
`verum_kernel::arch_anti_pattern` và được phản chiếu trong
`core.architecture.anti_patterns`. Danh mục chia thành năm dải:

- **Lõi năng lực / tổ hợp (`AP-001` .. `AP-010`)** — leo thang năng lực,
  rò rỉ năng lực, chu trình phụ thuộc, trộn lẫn tầng thực thi, trôi lệch
  nền tảng, trộn lẫn sổ đăng ký, vắt ngang giao dịch / tài nguyên, thoái
  lui vòng đời, tính đầy đủ của bao đóng CVE. Xem
  [các phản mẫu cổ điển](./anti-patterns/classical.md).

- **Bản thể học ranh giới / vòng đời / năng lực (`AP-011` .. `AP-026`)** —
  tính khả dụng theo stratum, bất biến ranh giới, kiểu thông điệp lơ lửng,
  vượt biên mạng chưa xác thực, kỷ luật `@deterministic`, các sắc thái năng
  lực tuyến tính / liên đới, thiếu bàn giao, hạ cấp nền tảng, hợp đồng
  lưu trữ bền vững và giới hạn thời gian, rửa năng lực, vòng đời bắc cầu,
  trôi lệch giữa khai báo và thân mã, sự thẳng hàng nền tảng–nội dung. Xem
  [phản mẫu bản thể học ranh giới / vòng đời / năng lực](./anti-patterns/articulation.md).

- **Hình thái–Thời gian (`AP-027` .. `AP-032`)** — bất nhất theo thời
  gian, mong manh phản thực, bỏ sót hàm liên hợp, vi phạm tính chất phổ
  dụng, tiến hóa ma, tái cấu trúc không tương đương Yoneda. Xem
  [phản mẫu hình thái–thời gian](./anti-patterns/mtac.md) và
  [tập phần tử gốc MTAC](./mtac.md).

- **Vệ sinh diễn đạt CVE (`AP-033` .. `AP-040`)** — hiện thực hóa các
  khái niệm chịu tải của [kiến trúc CVE](./cve/overview.md): sử dụng
  trích dẫn đã rút lại, giả thuyết không có kế hoạch trưởng thành, diễn
  giải trong kho ngữ liệu trưởng thành, mạo danh quan sát viên, kiểm toán
  không giới hạn, chất nền ngầm ẩn, mở rộng quá mức phần neo giữ, tự tham
  chiếu thiếu toán tử + điểm bất động. Xem
  [dải vệ sinh diễn đạt CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Trung thực chứng minh & chống gian lận phần thưởng (`AP-041` .. `AP-046`)** —
  hợp đồng chân không (`ensures true`, `requires == ensures`, tiền đề
  không thể thỏa mãn), rò rỉ `admit`/`sorry` âm thầm, các trường chứng
  cớ `Bool` trần trụi, thiếu chứng cứ phi chân không, hàm dựng sẵn hoặc
  tiên đề chưa chứng nhận, và thiếu đối chứng phủ định ngữ nghĩa. Xem
  [dải trung thực chứng minh](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Mỗi phản mẫu công bố:

1. **Một mã RFC ổn định** (`ATS-V-AP-NNN`) — mã không bao giờ thay đổi
   ngay cả khi phần giải thích bằng văn xuôi được viết lại.
2. **Một vị từ kiểm tra** — điều kiện hình thức mà dưới đó phản mẫu bị
   kích hoạt.
3. **Một đầu dò thực thi được** — phản ví dụ tổng hợp `Shape` +
   `DiagnosticContext` nhỏ nhất ghép cặp với đường cơ sở sạch trong
   `verum_kernel::arch_probe`.
4. **Một công thức khắc phục** — phép biến đổi mã cụ thể để giải quyết
   khiếm khuyết.

Toàn bộ danh mục có thể liệt kê qua `verum audit --arch-discharges` và
`verum arch catalog`, và vì thế là một phần giao diện bên ngoài của kho
ngữ liệu, không phải mối quan tâm riêng tư của trình biên dịch.

## 5. Sự thẳng hàng CVE — Kiến thiết / Kiểm chứng được / Thực thi được {#5-the-cve-alignment-constructive-verifiable-executable}

Phần tử gốc `Lifecycle` của ATS-V mang **bộ phân loại chuẩn tắc bảy ký
hiệu CVE**:

| Ký hiệu glyph | Biến thể | Kiến thiết (Constructive) | Kiểm chứng được (Verifiable) | Thực thi được (Executable) |
|---------------|----------|---------------------------|------------------------------|----------------------------|
| `[T]` | `Theorem(since)` | có | có | có |
| `[D]` | `Definition` | có | tầm thường | có |
| `[C]` | `Conditional(conds)` | có điều kiện | có điều kiện | có điều kiện |
| `[P]` | `Postulate(citation)` | có | bên ngoài | có |
| `[H]` | `Hypothesis(confidence)` | một phần | vắng mặt | vắng mặt |
| `[I]` | `Interpretation(reason)` | vắng mặt | vắng mặt | vắng mặt |
| `[✗]` | `Retracted(reason, repl)` | không áp dụng (đã rút lại) | — | — |

CVE là *khung đúng đắn phổ quát* mà Verum áp dụng cho mọi mệnh đề,
không chỉ riêng kiến trúc. Một thân hàm được định kiểu theo CVE: *nó
có mang hàm tạo (C) không, nó có cho phép một phép kiểm tra (V) không,
nó có rút gọn về mã thực thi được (E) không?* Một phát biểu định lý
được định kiểu theo CVE. Một `Shape` kiến trúc được định kiểu theo CVE.
Bảy ký hiệu là bộ phân loại xuyên suốt cho phép kiểm toán viên liệt kê,
theo từng glyph, chính xác khe nào đã trưởng thành (`[T]`/`[D]`) và
khe nào vẫn còn nợ một phép giải trừ (`[H]`/`[I]`).

Toàn bộ khuôn khổ CVE — ba trục, bảy cấu hình, bảy tầng L0..L6 — được
tài liệu hóa trong:

- [CVE — ba trục](./cve/three-axes.md) — Kiến thiết, Kiểm chứng được,
  Thực thi được dưới dạng các chiều trực giao.
- [CVE — bảy cấu hình](./cve/seven-configurations.md) — bảng chân trị
  trên ba trục và ý nghĩa của từng ô.
- [CVE — bảy ký hiệu](./cve/seven-symbols.md) — bộ phân loại glyph
  chuẩn tắc dùng trong `Lifecycle`, các báo cáo kiểm toán và bề mặt hai
  đối tượng.
- [CVE — bảy tầng](./cve/seven-layers.md) — từ L0 (đối tượng) tới L6
  (phản triết học), và lý do các tầng con nội bộ L0..L7 của ATS-V chỉ
  cư trú trong CVE-L4.
- [Vệ sinh diễn đạt](./cve/articulation-hygiene.md) — kỷ luật cấm trộn
  sổ đăng ký của CVE-L6.

## 6. Ba trục trực giao — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum mang ba chiều độc lập thường xuyên bị nhầm lẫn. ATS-V làm cho
tính trực giao này trở nên tường minh và kiểm tra được.

| Trục | Vật mang | Pha | Chi phí | Thứ nó theo dõi |
|------|----------|-----|---------|-----------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | kiến trúc tại thời điểm biên dịch | 0 ns | Những gì cog *được phép* làm |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | thời điểm biên dịch trên kiểu hàm | 0 ns | Những gì *thân* hàm thực sự làm |
| **Context** | `using [Database, Logger, Clock]` | tiêm phụ thuộc lúc chạy (DI) | tra cứu ~5–30 ns | Các nhà cung cấp mà hàm cần *ngay lúc chạy* |

Ba trục này tổ hợp tự do. Một hàm có thể đồng thời:

- Thuộc về một cog bị ràng buộc bởi
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (về mặt kiến trúc nó được phép mở các kết nối TCP chiều đi).
- Mang các thuộc tính tính toán `{Async, Fallible, IO}` (thân hàm thực
  sự thực hiện I/O bất đồng bộ có thể thất bại).
- Đòi hỏi ngữ cảnh lúc chạy `using [Logger, MetricsSink]` (bên gọi phải
  `provide` các phụ thuộc này).

Mỗi lỗi thuộc về đúng tầng của riêng nó:

- Một thân mã thực thi một năng lực được nhận diện nằm ngoài danh sách
  `requires` đã khai báo của cog sẽ kích hoạt
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Một hàm `pure fn` gọi một thao tác `{IO}` hoặc `{Mutates}` sẽ thất
  bại ở bước kiểm tra thuộc tính tính toán (`E503`).
- Một điểm gọi gọi hàm `using [...]` mà không có `provide` bao bọc sẽ
  thất bại ở bước kiểm tra ngữ cảnh (`E600`).

Để xem phân tích đầy đủ, hãy đọc [Ba trục trực giao](./orthogonality.md).

## 7. Bề mặt hai đối tượng {#7-the-dual-audience-surface}

ATS-V có hai đối tượng phục vụ đồng thời, và mọi tạo tác do nó tạo ra
đều được kết xuất cho cả hai:

**Bề mặt nhà phát triển** — súc tích, tiện dụng, tùy chọn.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Chú thích đọc xong trong vài giây. Trình biên dịch không phát ra chẩn
đoán nào khi thân mã khớp; nhà phát triển không bị yêu cầu lặp lại
bất kỳ thông tin nào vốn đã có thể suy diễn từ mã nguồn.

**Bề mặt kiểm toán viên** — toàn diện, máy đọc được, bắt buộc.

```bash
$ verum arch query --at src/checkout.vr --json # inferred vs pinned capability rows
$ verum audit --arch-discharges                # 46 anti-patterns + kernel architectural intrinsics
$ verum audit --counterfactual                 # what changes if we swap a decision?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # kiểm tra 3 khe: phép thế + NbE + lớp bọc chính sách kernel_v0
$ verum audit --reflection-tower               # chẩn đoán phản xạ cấu trúc (structural_only; không phát lại định lý)
$ verum audit --bundle                         # current gate execution diagnostics; no aggregate proof claim
```

Kiểm toán viên thấy các mã RFC ổn định, trích dẫn, phụ thuộc bắc cầu
trên đồ thị chứng minh và bảng kê tiên đề khuôn khổ — không thứ nào
trong số đó nhà phát triển phải bảo trì thủ công. Cùng một mã nguồn
tạo ra cả hai góc nhìn.

Bố cục chi tiết nằm trong [Bề mặt hai đối tượng](./dual-audience.md);
các cổng kiểm toán được lập danh mục trong [Giao thức kiểm toán](./audit-protocol.md).

## 8. Vượt ngoài kiểm tra tĩnh — lập luận hình thái & phản thực {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V không chỉ là một bộ kiểm tra hình dạng tĩnh. Nó mang ba bộ máy
lập luận vận hành trên đồ thị kiến trúc:

- **[Phép tính Kiến trúc Hình thái–Thời gian (MTAC)](./mtac.md)** —
  các phần tử gốc để nói về *khi nào* một quyết định kiến trúc được đưa
  ra (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`), *ai* quan
  sát nó, và nó đúng *dưới hình thái nào*. Sáu toán tử Logic Kiến trúc
  Hình thái (`Necessity` □, `Possibility` ◇, `Eventually` ◇F, `Always`
  □G, `Until` U, `CounterfactualImpl` ⇨) tổ hợp với năm quan sát viên
  Yoneda chuẩn tắc (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
  `Adversary`).

- **[Bộ máy lập luận phản thực](./counterfactual.md)** — một bộ đánh giá
  không phá hủy trả lời các câu hỏi *điều gì xảy ra nếu?* về đồ thị
  kiến trúc. Hoán đổi một quyết định, thay đổi một `Foundation`, hoặc
  điều chỉnh một tập năng lực — bộ máy báo cáo những bất biến nào vẫn
  đúng ở cả hai kịch bản (`HoldsBoth` — ổn định), chỉ ở kịch bản gốc
  (`HoldsBaseOnly` — thoái lui), chỉ ở kịch bản thay thế (`HoldsAltOnly`
  — cải thiện), hay không ở kịch bản nào (`HoldsNeither` — bất ổn). Một
  báo cáo phản thực là tạo tác hạng nhất; nó mang dạng JSON có phiên bản
  lược đồ và phù hợp để lưu trữ lâu dài trong biên niên sử kiểm toán.

- **[Bộ phân tích hàm liên hợp](./adjunctions.md)** — nhận diện bốn
  cặp hàm liên hợp chuẩn tắc trong đồ thị thiết kế (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, cộng `CustomAdjunction`). Mỗi thực thể đi kèm
  một bản kê bảo toàn/thu được mô tả bất biến nào được bảo toàn qua
  bước chuyển và nghĩa vụ nào phát sinh thêm.

## 9. Tự áp dụng — ATS-V tự định kiểu cho chính nó {#9-self-application-ats-v-types-itself}

Theo kỷ luật *không khái niệm ngoại lai*, bản thân ATS-V cũng là một
cog Verum: `core.architecture.types` tự khai báo chú thích
`@arch_module(...)` của chính mình. Các định nghĩa kiểu cho
`Capability`, `Boundary`, `Lifecycle`, `ModuleShape`, v.v. nằm trong
các tệp `.vr` được kiểm tra bởi chính bộ kiểm tra kiểu đó. Không có
cửa thoát đặc quyền nào. Nếu hệ thống kiểu ATS-V bác bỏ một `Shape`,
điều đó bao gồm cả các `Shape` thuộc về phần cài đặt của chính nó.

Điều này vượt xa giá trị thẩm mỹ. Tự áp dụng là *phép thử* chứng tỏ
các phần tử gốc của ATS-V là đầy đủ. Một phần tử gốc mà bản thân ATS-V
cần đến nhưng không thể diễn đạt trong bề mặt của chính mình thì, theo
thiết kế, không thuộc về tập chuẩn tắc.

Để xem bản tự chứng thực hình thức, hãy đọc
[Tự áp dụng](./self-application.md).

## 10. Nội dung của mục này {#10-what-this-section-contains}

Danh mục này tỏa ra từ bài tổng quan này tới các tài liệu chuyên sâu
sau đây. Mỗi tài liệu đều tự khép kín — bạn có thể bắt đầu đọc từ bất
kỳ tài liệu nào và lần theo các tham chiếu chéo nội bộ sang các tài
liệu còn lại.

```text
architecture-types/
├── index.md                         (trang này)
│
├── primitives/
│   ├── overview.md                  · tóm tắt các phần tử gốc
│   ├── capability.md                · khả năng hạng nhất
│   ├── boundary.md                  · kỷ luật lưu thông định kiểu xuyên cog
│   ├── composition.md               · đại số tổ hợp cog
│   ├── lifecycle.md                 · bộ phân loại 7 ký hiệu CVE
│   ├── foundation.md                · hồ sơ siêu lý thuyết
│   ├── tier.md                      · vị trí thực thi
│   ├── stratum.md                   · tầng khả dụng logic
│   ├── shape.md                     · vật mang tổng hợp
│   ├── cve.md                       · khai báo chứng thực CVE
│   └── corpus.md                    · bất biến kho ngữ liệu xuyên cog
│
├── cve/
│   ├── overview.md                  · khung đúng đắn phổ quát
│   ├── three-axes.md                · các chiều C / V / E
│   ├── seven-configurations.md      · ngữ nghĩa bảng chân trị
│   ├── seven-symbols.md             · bộ phân loại glyph chuẩn tắc
│   ├── seven-layers.md              · phân tầng L0 .. L6
│   ├── articulation-hygiene.md      · kỷ luật tự áp dụng CVE-L6
│   └── architectural-revisions.md   · biên niên sử chỉnh sửa L4
│
├── anti-patterns/
│   ├── overview.md                  · danh mục 46 phản mẫu + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · chỉ mục đầy đủ AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — ba trục
├── mtac.md                          · phép tính kiến trúc hình thái–thời gian
├── counterfactual.md                · bộ máy lập luận phản thực
├── adjunctions.md                   · các hàm liên hợp kiến trúc chuẩn tắc
├── audit-protocol.md                · quy trình kiểm toán kho ngữ liệu
├── dual-audience.md                 · bề mặt nhà phát triển so với bề mặt kiểm toán viên
├── self-application.md              · ATS-V được chú thích bởi chính ATS-V
├── operationalisation.md            · hàm trợ giúp dữ liệu thuần & ghim tính đúng đắn
├── ats-v2-direction.md              · kiến trúc lấy suy diễn làm trung tâm & verum arch query
├── red-team.md                      · mô hình hóa mối đe dọa đối kháng — véc-tơ tấn công và bao đóng
└── cross-side-pin.md                · kỷ luật thẳng hàng nhân ↔ Verum
```

Thư viện `core/architecture/` phía Verum gồm mười một tệp mô-đun con
được xuất lại bởi `mod.vr` để phơi bày tầng ATS-V vận hành:
`types.vr`, `capability_ontology.vr`, `anti_patterns.vr`, `mtac.vr`,
`counterfactual.vr`, `adjunction.vr`, `yoneda.vr`, `composition.vr`,
`corpus.vr`, `phase.vr` và `parse.vr`. Mỗi tệp cung cấp các kiểu, hàm
trợ giúp và cầu nối tiên đề `@kernel_discharge(...)` tới thành phần đối
ứng phía nhân trong `crates/verum_kernel/src/arch*.rs`. Xem
[hiện thực hóa vận hành](./operationalisation.md) để biết danh mục đầy
đủ và [ghim xuyên phía](./cross-side-pin.md) để biết đảm bảo thẳng hàng
giữ hai phía đồng bộ chặt chẽ.

Người đọc mới làm quen với định kiểu kiến trúc nên đi theo lộ trình
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Người đọc xuất thân từ nền tảng kỹ thuật kiểm chứng có thể ưu tiên lộ
trình **[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Vị trí của ATS-V trong bức tranh tổng thể của Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V là một trong ba chiều hệ thống kiểu giao cắt nhau mà Verum mang
theo:

- **Hệ thống kiểu giá trị** — Hindley-Milner cùng kiểu tinh chỉnh,
  kiểu phụ thuộc, tính tuyến tính và đa hình hàng (row polymorphism).
  Được tài liệu hóa tại [Ngôn ngữ → Kiểu](/vi/docs/language/types).
- **Thang kiểm chứng** — các chiến lược ngữ nghĩa có thứ tự từ
  `runtime` lên tới `certified` và `synthesize` (với chín mức
  `VerifyStrategy` có thứ tự trong `core.architecture.types` và mười ba
  từ khóa văn phạm `@verify(...)`). Được tài liệu hóa tại
  [Kiểm chứng](/vi/docs/category/verification).
- **Hệ thống kiểu kiến trúc** — nội dung mà *chuyên mục này* trình bày.

Ba chiều dùng chung cùng một trình biên dịch, cùng một hạ tầng chẩn
đoán và cùng một ranh giới tin cậy. Một lỗi trong bộ máy kiểm chứng
không thể làm ATS-V mất tính đúng đắn; một lỗi trong bộ kiểm tra kiến
trúc không thể tiêm định lý sai vào kho chứng minh. Tính trực giao này
mang bản chất cấu trúc, không chỉ là phong cách.

Để xem tầm nhìn tổng thể gắn kết cả ba chiều, hãy đọc
[Triết lý → Nguyên lý](/vi/docs/foundations/principles).