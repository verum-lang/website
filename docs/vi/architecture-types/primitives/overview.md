---
sidebar_position: 1
title: "Tám nguyên thủy kiến trúc"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — tám nguyên thủy bản địa Verum làm nền tảng xây dựng ATS-V."
slug: "/vi/docs/architecture-types/primitives"
locale: "vi"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Các nguyên thủy kiến trúc {#the-architectural-primitives}

Hệ thống kiểu kiến trúc cho Verum (ATS-V) không du nhập khái niệm
ngoại lai nào. Mọi khẳng định kiến trúc — năng lực, biên, vòng đời,
kỷ luật tổ hợp — đều được biểu đạt bằng *cú pháp Verum sẵn có*:
biến thể, bản ghi, thuộc tính, giao thức. Các nguyên thủy liệt kê
dưới đây tạo thành từ vựng chuẩn tắc.

Tám nguyên thủy đầu tiên (nguyên thủy theo từng cog) mô tả ý định
kiến trúc của một cog đơn lẻ. Nguyên thủy thứ chín (CVE) là cách một
cog chứng thực cho việc hoàn tất nghĩa vụ Kiến thiết / Kiểm chứng được /
Thực thi được (Constructive / Verifiable / Executable) của chính nó.
Nguyên thủy thứ mười (Corpus) bao quát các thuộc tính xuyên cog mà
không một cog đơn lẻ nào có thể tự chứng thực một mình.

Trang này đóng vai trò một chuyến tham quan tổng quan. Mỗi nguyên thủy
đều có tài liệu chuyên sâu riêng được liên kết từ bảng; độc giả mới
làm quen với ATS-V nên đọc trang này theo thứ tự, sau đó đi sâu vào
các tài liệu chuyên sâu theo đúng trình tự chúng xuất hiện trong công
việc của mình.

## 1. Tổng quan về các nguyên thủy {#1-the-primitives-at-a-glance}

### Nguyên thủy theo từng cog {#per-cog-primitives}

| # | Nguyên thủy | Bề mặt Verum | Câu hỏi cần trả lời | Chuyên sâu |
|---|-------------|--------------|---------------------|------------|
| 1 | **Capability** | `type Capability is …` (biến thể) | Cog này được phép *làm* gì? | [chi tiết](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (bản ghi) | Dữ liệu gì đi qua biên của cog, và bằng cách nào? | [chi tiết](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Cog này tổ hợp với những cog ngang hàng nào? | [chi tiết](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (biến thể) | Tạo phẩm này đang ở giai đoạn CVE nào? | [chi tiết](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (biến thể) | Hồ sơ siêu lý thuyết nào mang kho chứng minh? | [chi tiết](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (biến thể) | Mã này thực thi ở đâu? | [chi tiết](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (biến thể) | Nó chiếm giữ phân tầng khả chấp logic nào? | [chi tiết](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` của nhân) | Cấu trúc mang tổng hợp — một `ModuleShape` *chính là* dấu vân tay kiến trúc. | [chi tiết](./shape.md) |

### Nguyên thủy chứng thực hoàn tất nghĩa vụ {#discharge-attestation-primitive}

| # | Nguyên thủy | Bề mặt Verum | Câu hỏi cần trả lời | Chuyên sâu |
|---|-------------|--------------|---------------------|------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Cog chứng thực cho việc hoàn tất nghĩa vụ Constructive / Verifiable / Executable của mình như thế nào? | [chi tiết](./cve.md) |

### Nguyên thủy xuyên cog {#cross-cog-primitive}

| # | Nguyên thủy | Bề mặt Verum | Câu hỏi cần trả lời | Chuyên sâu |
|---|-------------|--------------|---------------------|------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *Toàn bộ đồ thị các cog* trông như thế nào khi đặt cùng nhau? | [chi tiết](./corpus.md) |

## 2. Cấu trúc tổng hợp — `Shape` {#2-the-aggregate-shape}

Mỗi cog khai báo ý định kiến trúc của mình thông qua thuộc tính
`@arch_module(...)`. Trình biên dịch đọc thuộc tính này vào cấu trúc
mang trong nhân là `verum_kernel::arch::Shape`, được phản chiếu trong
thư viện chuẩn thành `core.architecture.types.ModuleShape` — một kiểu
bản ghi 13 trường kết hợp các nguyên thủy theo từng cog, các cờ hiện
diện năng lực do tác giả khai báo, bộ ba bao đóng CVE, các khai báo
CVE tùy chọn và một cờ nghiêm ngặt:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` là kiểu kiến trúc của cog. Hai cog có hình dạng tương
thích sẽ tổ hợp trực tiếp theo phép `A ⊗ B`; những cog bất đồng về nền
tảng hoặc tầng thực thi đòi hỏi một cầu nối tường minh (xem
[tổ hợp](./composition.md)).

## 3. Cách `@arch_module` ánh xạ lên `Shape` {#3-how-archmodule-reads-onto-shape}

Chú thích chấp nhận các đối số đặt tên theo bất kỳ thứ tự nào — mọi
trường đều tùy chọn ở chế độ mềm và mặc định nhận giá trị từ
`shape_default_for_unannotated()`. Một chú thích tối giản có dạng:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…tạo ra một shape với các ràng buộc `exposes` / `requires` được lược bỏ
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (mặc
định), `MsfsStratum.LFnd`, `strict: false`, và `declarations: Maybe.None`.

Một khai báo `Theorem` đầy đủ ở chế độ nghiêm ngặt cung cấp bao đóng
CVE và `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Trình biên dịch xác thực riêng từng trường trong quá trình phân tích cú
pháp rồi đối chiếu shape với phần thân cog và sổ đăng ký ngang hàng.
Việc khai báo một năng lực trong `requires` mà phần thân không sử dụng
là bảo thủ (được `verum arch query` chỉ ra dưới dạng `dead_rights` khi
đồ thị lời gọi đã đóng, hoặc được cảnh báo bởi `AP-017 OrphanCapability`
đối với các năng lực liên quan); trường hợp ngược lại — phần thân sử
dụng một năng lực được nhận diện nằm ngoài danh sách `requires` do tác
giả khai báo — là
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Kỷ luật "không thêm ngữ pháp mới" {#4-the-discipline-of-no-new-grammar}

Mỗi nguyên thủy đều sử dụng một trong ba dạng ngữ pháp Verum có sẵn:

- **Kiểu biến thể** (`type X is A | B(T) | …`) mang các liệt kê:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, v.v.
- **Kiểu bản ghi** (`type X is { … }`) mang các cấu trúc tổng hợp:
  `Boundary`, `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Thuộc tính** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) mang các chú thích gắn vào khai
  báo.

Không có từ khóa `architecture`. Không có từ khóa `capability`. Không
có dạng khai báo `module …` đặc biệt nào dành cho các cog kiến trúc.
Kỷ luật này rất *nghiêm ngặt*: một phần mở rộng đòi hỏi phải thêm quy
tắc sinh ngữ pháp mới sẽ là bằng chứng cho thấy nguyên thủy đó không
thuộc tập chuẩn tắc.

Điều này mang lại lợi ích theo ba hướng:

1. **Tái sử dụng công cụ.** LSP, trình định dạng, trình phân tích cú
   pháp, trình kiểm tra kiểu và trình mở rộng macro đều hoạt động trên
   mã ATS-V mà không cần bất kỳ quy tắc ngữ pháp trường hợp đặc biệt
   nào.
2. **Thuận tiện khi di chuyển mã.** Một cơ sở mã có thể áp dụng ATS-V
   từng bước — chú thích từng cog một — mà không cần ngày chuyển đổi
   đồng loạt, không cần tách phiên bản trình phân tích cú pháp và không
   cần nâng cấp máy chủ ngôn ngữ.
3. **Tự áp dụng.** Chính cog `core.architecture.types` của ATS-V cũng
   được chú thích bằng `@arch_module(...)`. Trình kiểm tra kiểu xác thực
   mã ứng dụng cũng đồng thời xác thực các nguyên thủy của chính ATS-V.
   Không hề có lối thoát đặc quyền nào.

## 5. Đọc các nguyên thủy không cần ngữ cảnh trước {#5-reading-primitives-without-context}

Trang chuyên sâu của mỗi nguyên thủy đều tự hoàn chỉnh. Bạn có thể đọc
[capability](./capability.md) mà không cần đọc trước
[boundary](./boundary.md). Mọi tham chiếu chéo bên trong các tài liệu
chuyên sâu đều trỏ tới các tài liệu khác trong cùng chuyên mục này và
các kiểu thư viện chuẩn `core/` liên quan — tuyệt đối không trỏ tới đặc
tả nội bộ.

Một độc giả tiếp cận hệ thống mà chưa từng tiếp xúc với định kiểu kiến
trúc trước đó sẽ thu được hiệu quả cao nhất khi đọc theo thứ tự:

1. **[Lifecycle](./lifecycle.md)** — phân loại 7 ký hiệu CVE.
   Lifecycle là nguyên thủy đơn giản nhất và cũng là thứ xuất hiện nhiều
   nhất trong quá trình rà soát mã.
2. **[Capability](./capability.md)** — kiểu "quyền hạn" hạng nhất.
   Năng lực là đơn vị của thẩm quyền kiến trúc và được bảo toàn xuyên
   suốt quá trình tổ hợp.
3. **[Shape](./shape.md)** — cấu trúc mang tổng hợp. Một khi đã quen
   với Lifecycle và Capability, phần còn lại của các trường trong
   `ModuleShape` sẽ rất dễ đọc.
4. **[Foundation](./foundation.md)** — hồ sơ siêu lý thuyết. Đặc biệt
   quan trọng đối với các nhóm kết hợp nhiều kho chứng minh.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — vị trí thực
   thi và định vị khả chấp logic. Phần lớn các cog dùng giá trị mặc
   định (`MultiTier([Interp, Aot])` hoặc `Aot`, `LFnd`); hai nguyên
   thủy này chủ yếu quan trọng cho các cầu nối xuyên tầng và phân tầng
   kho chứng minh.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   kỷ luật của lưu lượng xuyên cog. Phần lớn các cog dùng giá trị mặc
   định hợp lý; chúng trở nên chịu tải chính trong các dự án đa cog.

## 6. Kỷ luật qua ví dụ {#6-the-discipline-by-example}

Một ví dụ nhỏ có lời giải sẽ cho thấy cách các nguyên thủy khóa khớp
với nhau. Ta có một cog thanh toán bù trừ với ý định kiến trúc như sau:

- Tạo phẩm *hạng Định lý* (chịu tải chính, có bao đóng CVE đầy đủ và
  khai báo rõ `Purpose` / `CognitiveSubstrate`).
- Yêu cầu đọc cơ sở dữ liệu sổ cái, ghi thanh toán, gọi gRPC hướng ra
  tới trình phát hiện gian lận, cùng quyền đọc logger/config, đồng thời
  cung cấp khả năng lưu trữ thanh toán cho các bên gọi thượng nguồn.
- Tổ hợp với `payment.fraud` và `payment.audit`.
- Chạy ở Tầng 1 AOT trên nền tảng ZFC + 2-inacc, phân tầng `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Pha ATS-V đọc khai báo này thành tám nghĩa vụ liên kết chặt chẽ với nhau:

1. **Lifecycle** — khai báo `[T]` Theorem; bao đóng CVE đầy đủ là bắt
   buộc (`AP-010`), và ở chế độ nghiêm ngặt thì `Purpose` (`AP-037`)
   cùng `CognitiveSubstrate` (`AP-038`) là bắt buộc.
2. **Foundation** — kho chứng minh dùng `ZfcTwoInacc`; các trích dẫn
   ngoại lai sang HoTT hoặc Cubical đòi hỏi một cầu nối hàm tử
   (`AP-005`, `AP-026`).
3. **Stratum** — đặt tại `LFnd`; khai báo `LAbs` bị từ chối vô điều kiện
   (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — phần thân nhắm tới Tầng 1 AOT; các tầng ngang hàng không
   tương thích sẽ kích hoạt `AP-004 TierMixing` (bộ phân tích cú pháp
   `@bridge_tier(...)` có tồn tại trong `verum_kernel::arch_parse`, dù
   `check_tier_mixing` chưa tham khảo `@bridge_tier` để triệt tiêu các
   lỗi không khớp).
5. **Capability `requires`** — ghim chặt những gì phần thân được phép
   thực thi (đọc sổ cái, ghi thanh toán, gRPC hướng ra, logger, cấu
   hình). Bất kỳ năng lực được nhận diện nào trong phần thân nằm ngoài
   `requires` đều kích hoạt `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — khai báo bề mặt cung cấp cho các cog
   ngang hàng tổ hợp (`B.requires ⊆ A.exposes`, được thực thi bởi
   `AP-018 MissingHandoff` trong `verum_kernel::arch_composition` và các
   bộ thăm dò của nhân; chưa được nối dây trong `phase_ats_v`); nó không
   mở rộng quyền hạn của chính phần thân.
7. **Boundary invariants** — khai báo ngữ nghĩa tất cả hoặc không gì
   cả, xử lý xác thực trước và tuân thủ áp lực ngược
   (`AP-012 InvariantViolation` và `AP-014 UnauthenticatedCrossing` nằm
   trong `verum_kernel::arch_anti_pattern` và được thực thi qua
   `arch_probe` / kiểm thử đơn vị thay vì được điền dữ liệu từ quá
   trình duyệt thân hàm trong `phase_ats_v` hiện nay).
8. **Composition** — khai báo các cạnh ngang hàng đi ra tới
   `payment.fraud` và `payment.audit` để kiểm tra thứ tự vòng đời ngang
   hàng (`AP-009` / `AP-024`) và tính tương thích nền tảng ngang hàng
   (`AP-005` / `AP-019`); phát hiện chu trình (`AP-003`) chạy trong
   `verum audit --arch-corpus` trên các cạnh `mount` đã phân giải (chưa
   được nối dây từ `composes_with` trong `phase_ats_v`).

Những nghĩa vụ này nằm ngay trong hệ thống kiểu. Pha ATS-V phát ra các
chẩn đoán `ATS-V-AP-NNN` ổn định cho từng vi phạm song song với các lỗi
kiểu thông thường.

## 7. Nơi mỗi nguyên thủy kết nối với phần còn lại của hệ thống {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Nguyên thủy | Kết nối với … |
|-------------|---------------|
| **Capability** | hệ thống thuộc tính tính toán (`PropertySet`), hệ thống ngữ cảnh (`using [...]`), suy luận năng lực theo hàng (`verum arch query`), và [Ba trục trực giao](../orthogonality.md). |
| **Boundary** | mã hóa dây truyền (`core.encoding`), áp lực ngược (`core.runtime`), và xác thực (`core.security`). |
| **Composition** | hệ thống mô-đun (`mount`), `core.architecture.composition`, và phụ thuộc gói cog (`verum package`). |
| **Lifecycle** | CVE ([bảy ký hiệu](../cve/seven-symbols.md)), báo cáo kiểm toán, và quá trình trưởng thành của kho chứng minh. |
| **Foundation** | bảng kiểm kê tiên đề khung (`verum audit --framework-axioms`), phân loại nền tảng (`verum audit --foundation-profiles`), và xuất chứng minh. |
| **Tier** | đường ống mã byte VBC + LLVM AOT + GPU; `verum run --interp` so với `--aot`. |
| **Stratum** | tính khả chấp logic (`AP-011`) và kỷ luật [Tọa độ MSFS](../../verification/msfs-coord.md). |
| **Shape** | cấu trúc mang tổng hợp — được tiêu thụ bởi `verum arch check`, `verum arch query`, `verum inspect`, và mọi cổng kiểm toán ATS-V. |

Mỗi kết nối đều được trình bày chi tiết trong tài liệu chuyên sâu tương
ứng.

## 8. Những gì chú thích ATS-V *không* phải {#8-what-ats-v-annotation-is-not}

Một vài làm rõ giúp tránh những hiểu nhầm phổ biến.

- **`@arch_module(...)` không phải là hệ thống cấp quyền lúc chạy.** Nó
  là một *kiểu* — một đặc tả kiến trúc tĩnh được kiểm tra đối chiếu với
  phần thân và đồ thị ngang hàng. Việc nối dây phụ thuộc lúc chạy là
  nhiệm vụ của [hệ thống ngữ cảnh](../../language/context-system.md).
- **`ModuleShape` không có biểu diễn lúc chạy theo từng lời gọi.** Trình
  biên dịch kiểm tra `Shape` tĩnh tại thời điểm biên dịch với chi phí
  điều phối lúc chạy bằng không. Để kiểm toán chuỗi cung ứng mà không
  cần mã nguồn, các tệp nhị phân AOT nhúng một manifest JSON chỉ đọc
  `VERUM_SHAPE_MANIFEST_v1` có thể đọc qua `verum inspect <binary> [--json]`.
- **Khai báo dư `requires` là bảo thủ, không phải lỗi leo thang.**
  *Khai báo thiếu* (phần thân dùng X ngoài danh sách `requires` đã
  viết) kích hoạt `AP-001`. Các mục dư chưa dùng sẽ xuất hiện dưới dạng
  `dead_rights` trong `verum arch query` khi đồ thị lời gọi đã đóng (và
  các năng lực liên quan chưa dùng phát ra cảnh báo qua `AP-017`).
- **`requires: []` không giống với việc bỏ qua `requires`.** Một danh
  sách rỗng tường minh ràng buộc phần thân phải có không năng lực yêu
  cầu nào (`capability_fields.requires == true`); bỏ qua `requires` để
  mặc phần thân không bị ràng buộc (`capability_fields.requires == false`).
  Ngược lại, `composes_with: []` đơn giản chỉ khai báo không có cog
  ngang hàng đi ra nào.

## 9. Tham chiếu chéo {#9-cross-references}

- [Capability — khả năng hạng nhất](./capability.md)
- [Boundary — lưu lượng xuyên cog định kiểu](./boundary.md)
- [Composition — đại số tổ hợp cog](./composition.md)
- [Lifecycle — phân loại 7 ký hiệu CVE](./lifecycle.md)
- [Foundation — hồ sơ siêu lý thuyết](./foundation.md)
- [Tier — vị trí thực thi](./tier.md)
- [Stratum — phân tầng khả chấp logic](./stratum.md)
- [Shape — cấu trúc mang tổng hợp](./shape.md)
- [CVE — các nguyên thủy Constructive / Verifiable / Executable](./cve.md)
- [Corpus — các nguyên thủy xuyên cog](./corpus.md)
- [Ba trục trực giao](../orthogonality.md) — năng lực so với thuộc tính
  tính toán và ngữ cảnh.
- [Tổng quan phản mẫu](../anti-patterns/overview.md) — bốn mươi sáu khiếm
  khuyết chuẩn tắc mà ATS-V phát hiện trên năm dải (`AP-001`..`AP-046`).
- [Quy trình kiểm toán](../audit-protocol.md) — cách chạy các cổng kiểm
  toán tiêu thụ các Shape.
