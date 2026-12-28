---
sidebar_position: 14
title: "Bề mặt hai đối tượng"
description: "Mọi tạo tác ATS-V được kết xuất đồng thời cho hai đối tượng: tính tiện dụng súc tích cho nhà phát triển + bề mặt máy đọc được toàn diện cho kiểm toán viên."
slug: "/vi/docs/architecture-types/dual-audience"
locale: "vi"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Bề mặt hai đối tượng {#dual-audience-surface}

ATS-V phục vụ hai nhóm đối tượng với những nhu cầu khác biệt rõ rệt:

- **Nhà phát triển** — cần cú pháp súc tích, tiện dụng, phản hồi trên
  một dòng và vòng lặp lặp lại nhanh chóng. Họ đọc và viết mã
  hàng trăm lần mỗi ngày.
- **Kiểm toán viên** — cần dữ liệu JSON toàn diện, máy đọc được, các
  khẳng định có thể liệt kê với mã định danh ổn định và báo cáo đạt
  chuẩn lưu trữ. Họ rà soát chính mã nguồn đó tại các mốc nghiệm thu
  cách nhau nhiều tuần hoặc nhiều tháng.

Một bề mặt chú thích đơn lẻ đáp ứng cả hai nhu cầu sẽ hoặc quá dài
dòng cho việc sử dụng hằng ngày, hoặc quá sơ sài cho việc nghiệm thu.
ATS-V giải quyết sự bất đối xứng này bằng cách kết xuất *mọi tạo tác
cho cả hai đối tượng từ cùng một nguồn duy nhất*. Trang này trình bày
quy tắc đó.

## 1. Hai góc nhìn về cùng một Shape {#1-two-views-of-the-same-shape}

Một cog khai báo `Shape` của mình một lần duy nhất. Bộ công cụ sẽ
kết xuất `Shape` đó cùng bề mặt năng lực được suy diễn theo hai góc nhìn:

### 1.1 Góc nhìn nhà phát triển — mã nguồn {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

Chú thích này là thứ nhà phát triển đọc khi chỉnh sửa mã. Mọi trường
đều được đặt tên rõ ràng, các trường tùy chọn bị bỏ qua sẽ ngầm định
dùng giá trị mặc định, và chế độ nghiêm ngặt (`strict`) kiểm tra sự
hiện diện của các khai báo bao đóng CVE và CVE-AH.

### 1.2 Góc nhìn kiểm toán viên — JSON {#1-2-auditor-view-the-json}

Một phép chiếu JSON chuẩn hóa minh họa của cùng `Shape` đã biên dịch
(hợp đồng JSON truy vấn năng lực đơn tệp trực tiếp được phát ra bởi
`verum arch query --at FILE --json` và được trình bày tại
[hợp đồng truy vấn ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

JSON này là thứ kiểm toán viên tiêu thụ. Mọi trường đều tường minh,
mọi giá trị mặc định đều được hiện thực hóa, và mọi biến thể đều mang
siêu dữ liệu đi kèm (hạng, ký hiệu glyph, thẻ ổn định).

## 2. Hai góc nhìn về cùng một chẩn đoán {#2-two-views-of-the-same-diagnostic}

Các kết xuất minh họa dưới đây cho thấy thông tin mà một chẩn đoán
năng lực cần bảo toàn. Hợp đồng truy vấn năng lực máy đọc được hiện
tại được trình bày trong [hợp đồng truy vấn](./ats-v2-direction.md#what-ships-today).

### 2.1 Góc nhìn nhà phát triển — thông báo {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Gọn nhẹ, trỏ chính xác vị trí mã nguồn, kèm hướng dẫn khắc phục và
liên kết tài liệu ổn định. Nhà phát triển sửa lỗi trong vài giây.

### 2.2 Góc nhìn kiểm toán viên — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Mọi trường đều có thể liệt kê. Kiểm toán viên có thể lọc theo mã lỗi,
theo cog, hoặc theo pha biên dịch, tính sai khác giữa các phiên bản
và lưu trữ tệp JSON như một hồ sơ vĩnh viễn.

## 3. Hai góc nhìn về cùng một cổng kiểm toán {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` tạo đồng thời cả hai góc nhìn (dùng
`--format json` để in trực tiếp dữ liệu gói JSON ra stdout).

### 3.1 Góc nhìn nhà phát triển — bản tóm tắt {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Một dòng tóm tắt duy nhất cùng các hàng đạt/không đạt theo từng cổng
cho phần mô tả PR.

### 3.2 Góc nhìn kiểm toán viên — gói báo cáo {#3-2-auditor-view-the-bundle}

`verum audit --bundle` ghi tệp `bundle.json` và gọi các trình chạy
cổng bên dưới `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # biên nhận thực thi tổng hợp
```

Các cờ kiểm toán độc lập (như `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck` và `--kernel-soundness`, vốn
phát ra các tệp lược đồ Coq và Lean dưới `kernel-soundness/`) ghi
thêm các báo cáo bổ sung vào cùng thư mục khi được gọi trực tiếp.

Gói báo cáo chứa các biên nhận thực thi hiện hành, được định danh
theo lượt chạy và theo cổng. Các tệp theo từng cổng là những chẩn
đoán tách biệt; gói báo cáo không đọc chúng như bằng chứng chứng minh
vì chúng thiếu ràng buộc chính xác giữa đầu vào và lượt chạy. Trường
`l4_load_bearing` của gói mang giá trị `false`. Xem
[giao thức kiểm toán](./audit-protocol.md) để biết ranh giới tin cậy.

## 4. Quy tắc — một nguồn, hai cách kết xuất {#4-the-discipline-one-source-two-renderings}

Ba nguyên tắc giúp bề mặt hai đối tượng vận hành nhất quán:

1. **Một nguồn chân lý duy nhất.** Cả hai góc nhìn đều được tính toán
   từ *cùng* một `Shape` đã biên dịch và các bản tóm tắt suy diễn
   giải theo hàng (row-solved). Không tồn tại hai định dạng song song
   "định dạng nhà phát triển" và "định dạng kiểm toán viên" dễ bị
   trôi lệch.
2. **Mã ổn định.** Mọi chẩn đoán, mọi `Lifecycle`, mọi năng lực, mọi
   phản mẫu đều mang một mã RFC hoặc thẻ biến thể ổn định
   (`ATS-V-AP-001` .. `ATS-V-AP-046`). Các mã này giữ nguyên ngay cả
   khi văn bản giải thích được viết lại; công cụ dựa vào chúng như
   các mã định danh vĩnh viễn.
3. **JSON theo phiên bản lược đồ.** Mọi báo cáo máy đọc được đều mang
   một trường `schema_version` (hoặc hợp đồng chỉ nối thêm như trong
   `verum arch query --at <FILE> --json`). Thay đổi lược đồ được đánh phiên bản
   tường minh thay vì âm thầm phá vỡ các hệ thống tiêu thụ phía sau.

Kết quả là: nhà phát triển đọc văn bản súc tích, kiểm toán viên đọc
JSON có cấu trúc, và cả hai góc nhìn đều mô tả *cùng một* tạo tác nền
tảng.

## 5. Các bộ kết xuất {#5-the-renderers}

Trình biên dịch và CLI phơi bày cả hai bề mặt đối tượng trên cùng
các kiểu của nhân (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` và
`verum_compiler::arch_query::ArchQueryReport`):

- **Bề mặt thuần văn bản / nhà phát triển** — chẩn đoán trình biên
  dịch do `phase_ats_v` phát ra, cách viết `Display` chuẩn tắc cho
  các năng lực (khớp vòng tròn trực tiếp vào `@arch_module(...)`), và
  đầu ra `--format plain` từ `verum arch check` / `catalog` / `explain`
  và `verum audit` (`verum arch query --at FILE` mặc định in văn bản
  thuần và dùng `--json`, không dùng `--format`, cho đầu ra JSON).
- **Bề mặt JSON / kiểm toán viên** — `--format json` trên `verum audit`
  và `verum arch check` / `catalog` / `explain`, cộng với
  `verum arch query --at FILE --json`.

Cả hai đều là các phép chiếu thuần túy trên `Shape` đã biên dịch, các
hàng đã suy diễn và các cấu trúc vi phạm. Không có trạng thái kết xuất
khả biến dùng chung: một điều chỉnh định dạng ở đầu ra thuần văn bản
không thể làm thay đổi lược đồ JSON, và ngược lại.

## 6. Các mẫu tích hợp CI {#6-ci-integration-patterns}

Hai mẫu CI được khuyến nghị tận dụng bề mặt kép:

### 6.1 Mô tả PR nhận góc nhìn nhà phát triển {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

Mô tả PR nhận dòng tóm tắt kèm phán quyết theo từng cổng. Người rà
soát nắm được kết quả chỉ trong tích tắc.

### 6.2 Biên niên sử kiểm toán nhận góc nhìn kiểm toán viên {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Dữ liệu JSON có cấu trúc được lưu trữ theo từng commit. Biên niên sử
kiểm toán tạo thành hồ sơ theo trình tự thời gian về các phán quyết
của dự án; kiểm toán viên đối chiếu sai khác giữa các phiên bản để
theo dõi sự tiến hóa của các khẳng định trong dự án.

## 7. Tại sao không dùng một định dạng duy nhất? {#7-why-not-a-single-format}

Một phản xạ thiết kế tự nhiên là: *"tại sao không dùng một định dạng
duy nhất với các cờ chi tiết tùy chọn?"* Có hai lý do:

- **Đối tượng tiêu thụ khác nhau.** Cờ `--verbose` trên đầu ra cho
  nhà phát triển vẫn chỉ kết xuất văn bản; kiểm toán viên cần JSON.
  Cờ `--format json` trên đầu ra JSON không thể làm hài lòng nhà phát
  triển; JSON quá dài dòng cho chẩn đoán nội tuyến.
- **Đảm bảo tính ổn định khác nhau.** Định dạng văn bản được tối ưu
  cho khả năng đọc của con người và có thể được định dạng lại qua các
  bản phát hành (kiểu chữ, màu sắc, phong cách con trỏ đoạn mã). Định
  dạng JSON được *khóa lược đồ* — các trường được đánh phiên bản hoặc
  chỉ nối thêm và không thể bị xóa hay đổi tên nếu không tăng phiên
  bản lược đồ.

Hai định dạng được cố ý tách biệt *ở mức độ đảm bảo tính ổn định*. Góc
nhìn nhà phát triển tiến hóa tự do; góc nhìn kiểm toán viên chỉ tiến
hóa khi có đánh phiên bản lược đồ tường minh.

## 7.5. Ranh giới vùng CVE {#7-5-the-cve-zone-boundary}

Bề mặt hai đối tượng cơ giới hóa **đường biên có thể diễn đạt và
truyền đạt** của mọi tạo tác. Mọi tạo tác tri thức đều có một phần
tồn tại nguyên vẹn khi chuyển giao giữa các chủ thể thực thi mà không
mất bản sắc (**vùng CVE**) và một phần chỉ nảy sinh trong lao động của
một bậc thầy cá nhân và không thể truyền đạt bằng chỉ dẫn (**ngoài
vùng CVE**); xem
[CVE — vùng CVE so với ngoài vùng CVE](./cve/overview.md#cve-zone)
để biết sự phân biệt chuẩn tắc.

| | Vùng CVE | Ngoài vùng CVE |
|---|----------|----------------|
| **Chất nền (Substrate)** | `AnalyticDecompositional` (mặc định); cộng với đường biên có thể diễn đạt của `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | Bề mặt không thể diễn đạt bằng lời của các chất nền đó — gu thẩm mỹ, phong cách đặc thù cá nhân, các quyết định độc nhất trong tình huống chưa từng có tiền lệ |
| **Những gì ATS-V kiểm toán** | Kỷ luật năng lực, vòng đời, bao đóng CVE, mục đích đã khai báo, chất nền đã khai báo, neo giữ đã khai báo | Không gì cả — những khía cạnh này hợp lệ nhưng nằm ngoài phạm vi kiểm toán của ATS-V theo thiết kế |
| **Tính truyền đạt** | Chủ thể thực thi thứ hai có thể tái lập tạo tác từ `Shape` đã khai báo và quy trình đã tài liệu hóa | Việc tái lập đòi hỏi sự tinh thông cá nhân; không thể suy xuất chỉ từ bản thân tạo tác |
| **Tư thế của thực hành trưởng thành** | Biết rõ điều gì có thể truyền đạt (vùng CVE) và điều gì gắn với tay nghề bậc thầy (ngoài vùng CVE) và không đánh đồng hai sổ đăng ký | — |

Một cog thủ công có vòng đời khai báo là `[T]` Theorem phải khép kín
hoàn toàn vùng CVE của mình (giao thức, các dấu mốc đo lường được, bề
mặt chứng nhận). Các khía cạnh nằm ngoài vùng CVE (nhịp độ đặc thù
của người thợ bậc thầy, sự cân chỉnh thẩm mỹ độc bản) là **hợp lệ**
nhưng không thuộc đối tượng kiểm toán của ATS-V. Bề mặt hai đối tượng
chỉ kết xuất vùng CVE — góc nhìn kiểm toán viên không hề khiếm khuyết
khi lược bỏ phần tinh thông không thể diễn đạt thành quy tắc; nó được
giới hạn đúng đắn.

Đánh đồng hai sổ đăng ký — khẳng định `[T]` trong khi bản sắc thực
sự của tạo tác lại nằm ngoài vùng CVE — sẽ kích hoạt
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(nếu bỏ sót chất nền) hoặc
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(nếu tạo tác thực chất là `[I]` một cách âm thầm bất chấp khẳng định `[T]`).

## 8. Tham chiếu chéo {#8-cross-references}

- [Giao thức kiểm toán](./audit-protocol.md) — trình chạy cổng tạo ra
  cả hai góc nhìn.
- [Hợp đồng truy vấn ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  hợp đồng `verum arch query --at <FILE> --json` máy đọc được.
- [Tổng quan phản mẫu](./anti-patterns/overview.md) — danh mục 46
  phản mẫu có chẩn đoán được kết xuất kép.
- [Tự áp dụng](./self-application.md) — bản tự chứng thực của ATS-V,
  cũng được kết xuất kép.
- [Tổng quan CVE — công bố chất nền nhận thức](./cve/overview.md#substrate-disclosure)
  — phần tử gốc đặc tả dùng để giới hạn vùng CVE.