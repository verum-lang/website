---
sidebar_position: 5
title: "CVE — bảy tầng (L0 .. L6)"
description: "Cùng ba câu hỏi CVE nhưng cho ra các câu trả lời khác nhau ở các tầng đối tượng, chứng minh, phương pháp, nền tảng, hình thái, truyền đạt và khung chuẩn. Sự phân tầng bảy lớp tổ chức các cổng kiểm toán của Verum."
slug: "/vi/docs/architecture-types/cve/seven-layers"
locale: "vi"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — bảy tầng (L0 .. L6) {#cve-seven-layers-l0-l6}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Định nghĩa về sự phân tầng bảy lớp (các tầng được
định nghĩa tại đây; việc sửa đổi đi qua
[biên niên sử sửa đổi kiến trúc](./architectural-revisions.md)).

Khung CVE đặt ba câu hỏi: *kiến tạo? kiểm chứng được? thực thi được?*
Đặt những câu hỏi này cho *cùng một tạo tác* ở các tầng trừu tượng khác
nhau sẽ cho ra những câu trả lời khác nhau — và các tầng phải được giữ
tách biệt để tránh sai lầm về phạm trù.

Phân tầng mang ý nghĩa vận hành: một phép kiểm tra tính khép kín CVE ở
tầng này sử dụng một bộ công cụ, ở tầng khác lại sử dụng bộ công cụ khác.
**Trộn lẫn các tầng** là nguồn gốc điển hình của những khiếm khuyết khó
nắm bắt ẩn náu trong sự mập mờ về việc một khẳng định nằm *ở cấp độ nào*.
Bộ bảy tầng là một **tập làm việc** mang lại sự phân tách rành mạch giữa
các loại tạo tác mà mỗi công cụ vận hành hướng tới; cách phân tầng thô
hơn sẽ trộn lẫn các lớp công cụ trong cùng một tầng, còn cách phân tầng
mịn hơn sẽ sinh ra sự trùng lặp xuyên tầng. Lựa chọn này mang tính vận
hành chứ không phải giáo điều; việc sửa đổi số lượng tầng được đăng ký
qua [biên niên sử sửa đổi kiến trúc](./architectural-revisions.md) khi
các quan sát hệ thống cho thấy sự phân tầng hiện tại gây ra rò rỉ liên
tầng hoặc trùng lặp công cụ.

Verum phân tầng việc áp dụng CVE thành **bảy tầng**, từ L0 đến L6. Mỗi
cổng kiểm toán nhắm vào một tầng cụ thể; `verum audit --bundle` điều
phối các cổng đã cấu hình và ghi lại chẩn đoán thực thi theo từng cổng
mà không đánh đồng các nghĩa vụ đặc thù của từng tầng (xem §9 bên dưới).

Trang này trình bày bảy tầng, điều mà mỗi tầng chất vấn, và cổng kiểm
toán nào vận hành tại mỗi tầng.

## 1. Bảy tầng nhìn lướt qua {#1-the-seven-layers-at-a-glance}

| Tầng | Đối tượng của câu hỏi CVE | Ví dụ câu hỏi |
|---|---|---|
| **L0** | Chính đối tượng — mã nguồn, giá trị, phát biểu định lý | "`add(2, 3) = 5` có là C-V-E không?" |
| **L1** | Chứng minh — hạng thức chứng minh hoặc chứng chỉ | "*Chứng minh* của `add(2, 3) = 5` có là C-V-E không?" |
| **L2** | Phương pháp chứng minh — chiến thuật / chiến lược kiểm chứng | "*Chiến thuật* được dùng có là C-V-E không?" |
| **L3** | Nền tảng của phương pháp chứng minh — siêu lý thuyết | "ZFC + 2-inacc có là C-V-E không?" |
| **L4** | Hình thái kiến trúc mang chứng minh | "`Shape` của cog có là C-V-E không?" |
| **L5** | Việc truyền đạt chứng minh tới người đọc | "Báo cáo kiểm toán có là C-V-E không?" |
| **L6** | Chính bản thân khung chuẩn — CVE áp dụng lên CVE | "CVE có là C-V-E không?" |

Mỗi cổng kiểm toán có một tầng. Kết hợp phán quyết của một cổng với các
cổng ở những tầng khác mà không chuẩn hóa là một sai lầm về phạm trù.

## 2. L0 — đối tượng {#2-l0-the-object}

**Đối tượng:** tạo tác mà tính đúng đắn của nó đang được xét — thân hàm,
giá trị, phát biểu định lý, hằng số cấu hình.

**Câu hỏi C:** tạo tác có bộ kiến tạo không — có thủ tục nào tạo ra nó
không?

**Câu hỏi V:** tạo tác có phép kiểm tra không — có thủ tục nào kiểm chứng
nó không?

**Câu hỏi E:** tạo tác có quy giản về mã chạy được không?

**Cổng kiểm toán tại tầng này:** `verum check` và `verum verify` vận hành
trên L0. Trình kiểm tra kiểu xác nhận C; bộ máy kiểm chứng hình thức kiểm
tra V; trình biên dịch AOT xác nhận E.

**Ví dụ:** một hàm `@verify(formal)` trong một cog xử lý thanh toán. L0
hỏi: *hàm này có được định nghĩa kiến tạo, kiểm tra hình thức được, và
biên dịch AOT được không?* Trình biên dịch trả lời cả ba.

## 3. L1 — chứng minh {#3-l1-the-proof}

**Đối tượng:** không phải tạo tác, mà là chứng minh của nó — hạng thức
chứng minh, chứng chỉ chứng minh, chứng nhân giải quyết của nhân.

**Câu hỏi C:** chứng minh có hạng thức chứng minh kiến tạo không?

**Câu hỏi V:** hạng thức chứng minh có kiểm tra lại được không?

**Câu hỏi E:** hạng thức chứng minh có quy giản về một tạo tác tính toán
(thường là no-op) không?

**Cổng kiểm toán tại tầng này:** `verum audit --kernel-recheck` duyệt
mọi mục có thể kiểm tra lại bởi nhân trong tập mô-đun của dự án và kiểm
tra lại hạng thức chứng minh của nó đối chiếu với cơ sở tin cậy.

**Tại sao tầng này tách biệt với L0:** một hàm có thể đúng (L0) mà không
kèm theo một chứng minh tường minh được phát hành (L1). Một hàm có thể
có một chứng minh (L1 C-dương) mà nhân không kiểm tra lại (L1 V-vắng mặt).

## 4. L2 — phương pháp chứng minh {#4-l2-the-proof-method}

**Đối tượng:** *cách thức* chứng minh được tạo ra — chiến thuật, hạ tầng
kiểm chứng, hoặc tìm kiếm tổng hợp.

**Câu hỏi C:** chiến thuật có mang tính kiến tạo không?

**Câu hỏi V:** đầu ra của chiến thuật có kiểm tra lại được độc lập với bộ
máy tìm kiếm cụ thể không?

**Câu hỏi E:** chiến thuật có thực thi được không?

**Cổng kiểm toán tại tầng này:** `verum audit --kernel-soundness` kiểm tra
độ trôi danh sách quy tắc và phát ra các tệp mô hình quy tắc trừu tượng
cho **Coq** (`kernel_soundness.v`) và **Lean 4** (`KernelSoundness.lean`)
dưới `target/audit-reports/kernel-soundness/` (cờ riêng
`--external-prover-replay` điều khiển các bộ chứng minh bên ngoài);
`verum smt-stats` đọc dữ liệu đo từ xa định tuyến phiên (`smt-stats.json`)
được lưu bởi `verum build` (các lệnh con `check` và `verify` hiện không
gọi `smt_stats::persist_stats`) và báo cáo số lượng mục tiêu, kết quả,
điều phối chiến lược ẩn danh (`Single-engine routing`,
`Parallel (thorough)`, `Cross-validated`), và phân tích theo từng lý
thuyết.

**Tại sao tầng này tách biệt với L1:** một chứng chỉ chứng minh (L1) có
thể kiểm tra lại được (L1 V-dương) bất kể hạ tầng kiểm chứng gốc (L2
E-dương) có còn sẵn sàng hay không. Nếu hạ tầng tìm kiếm thay đổi, phán
quyết L1 không bị ảnh hưởng trong khi phán quyết L2 thay đổi.

## 5. L3 — siêu lý thuyết {#5-l3-the-meta-theory}

**Đối tượng:** cơ sở siêu lý thuyết mà dưới đó phương pháp chứng minh là
đúng đắn — ZFC, ZFC + N bất khả đạt, HoTT, v.v.

**Câu hỏi C:** bản thân siêu lý thuyết có mang tính kiến tạo (ví dụ: CIC)
hay cổ điển (ví dụ: ZFC + LEM)?

**Câu hỏi V:** tính nhất quán của siêu lý thuyết có chứng minh được từ
một hệ thống mạnh hơn không?

**Câu hỏi E:** siêu lý thuyết có cho phép trích xuất chương trình không?

**Cổng kiểm toán tại tầng này:** `verum audit --reflection-tower` kiểm
tra bốn tầng phản xạ có tên (`Base`, `StableUnderUniverseAscent`,
`BoundedByOneInaccessible`, `AbsoluteBoundaryEmpty`) và phát ra chẩn
đoán cấu trúc (`proof_status: "structural_only"`, `load_bearing: false`,
không giải quyết chứng minh — các chứng minh định lý đòi hỏi phát lại
gắn với phát biểu). `verum audit --framework-axioms` liệt kê mọi trích dẫn
`@framework(...)` tới các kho tri thức bên ngoài.

**Tại sao tầng này tách biệt với L2:** một chiến thuật (L2) có thể dùng
LEM ở bên trong; tính đúng đắn của LEM là câu hỏi L3 (siêu lý thuyết có
chấp nhận nó không?), chứ không phải câu hỏi L2 (chiến thuật có thực thi
không?).

## 6. L4 — hình thái kiến trúc {#6-l4-the-architectural-shape}

**Đối tượng:** Shape `@arch_module(...)` của cog — các quyền năng, vòng
đời, nền tảng, tầng, phân tầng và các khai báo CVE của nó.

**Câu hỏi C:** Shape có được hiện thực hóa một cách kiến tạo không?

**Câu hỏi V:** trình kiểm tra kiểu kiến trúc có chấp nhận Shape đối chiếu
với phần thân không?

**Câu hỏi E:** Shape có xóa sạch sẽ tại thời điểm biên dịch mà không để
lại tạo tác thời gian chạy không?

**Các cổng kiểm toán tại tầng này:**

- `verum audit --arch-discharges` điều phối 20 hàm nội tại nhân ATS-V
  trong `audit.rs` (tương ứng với danh sách 28 mục `ARCH_CLAIMS` và
  danh mục 46 mẫu `AP-001`..`AP-046`).
- `verum audit --arch-corpus` và pha `phase_ats_v` của trình biên dịch
  kiểm tra các cog được chú thích trên toàn dự án đối chiếu với tập con
  đã nối dây của danh mục 46 mẫu (khai báo từng cog, quyền năng suy
  diễn, chu trình cạnh mount, kiểm tra nền tảng/vòng đời đồng đẳng, và
  quy tắc trung thực chứng minh; các vị từ nhân chưa nối dây vẫn được
  kiểm thử thông qua `arch_probe` và các kiểm thử nhân).
- `verum audit --counterfactual` chạy bộ kiểm định tính đúng đắn phản
  thực gồm năm mục trên đường cơ sở 11 chỉ số.
- `verum audit --adjunctions` kiểm chứng bốn bộ nhận dạng phép liên hợp
  tái cấu trúc chuẩn tắc.

**Tại sao L4 tách biệt:** L4 là nơi các cam kết kiến trúc gặp gỡ phần thân
của cog. Vượt qua các phép kiểm tra cấu trúc L4 xác nhận rằng các hình
thái đã khai báo và các vị từ phản mẫu khớp nhau — nó không giải quyết
các nghĩa vụ chứng minh định lý L0/L1, và `verum audit --bundle` đặt tường
minh `l4_load_bearing: false` (xem §9 bên dưới).

## 7. L5 — truyền đạt {#7-l5-the-communication}

**Đối tượng:** cách thức phán quyết được truyền đạt tới người đọc — đầu
ra JSON kiểm toán, văn bản di chuột LSP, thông báo chẩn đoán.

**Câu hỏi C:** báo cáo có thể được tạo ra một cách kiến tạo không?

**Câu hỏi V:** báo cáo có tự nhất quán không (hợp lệ theo lược đồ, các
trường tham chiếu chéo lẫn nhau)?

**Câu hỏi E:** báo cáo có thực thi được không, theo nghĩa có thể phân
tích cú pháp được bởi các công cụ ở tầng sau?

**Cổng kiểm toán tại tầng này:** mỗi lệnh con kiểm toán phát ra một báo
cáo JSON có phiên bản dưới `target/audit-reports/`; các thành phần tiêu
thụ ở tầng sau điều phối dựa trên các trường `schema_version` và
quyền lực chứng minh tường minh của từng báo cáo.

**Tại sao tầng này quan trọng:** một dự án có thể vượt qua các phép kiểm
tra L4 nhưng lại xuất ra JSON kiểm toán bất nhất (thiếu trường, làm rơi
các định ngữ phạm vi). L5 bắt các lỗi báo cáo và lược đồ thay vì các lỗi
cấp đối tượng.

## 8. L6 — chính bản thân khung chuẩn {#9-l6--the-frame-itself}

**Đối tượng:** CVE áp dụng lên CVE. *Khung CVE có là C-V-E không?*

**Câu hỏi C:** khung chuẩn có hiện thực hóa được thành mã không? (Có —
kiểu liệt kê `Lifecycle` của Verum, bộ điều phối kiểm toán, trình chạy cổng.)

**Câu hỏi V:** khung chuẩn có cho phép kiểm tra lại không? (Có — các bài
kiểm thử chốt liên phía kiểm tra sự khớp nhau về biến thể, ký hiệu và hàm
trợ giúp giữa `core/architecture/*.vr` và `crates/verum_kernel/src/arch*.rs`.)

**Câu hỏi E:** khung chuẩn có thực thi được không? (Có — mọi cổng kiểm
toán đều là một lệnh con chạy được.)

**Quản trị tại tầng này:** các lệnh cấm ngữ vực L6 đóng vai trò làm tiêu
chí rà soát diễn đạt đối với các tuyên bố và biên niên sử kiểm toán, được
bổ trợ ở cấp độ hệ thống kiểu bởi dải vệ sinh diễn đạt CVE
(`AP-033`..`AP-040`). `verum audit --bundle` chạy các chẩn đoán thực thi
đã cấu hình (`l4_load_bearing: false`) và không triển khai một phép
chứng minh tự áp dụng L6 phổ quát tự động (xem
[Vệ sinh diễn đạt §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. Khẳng định chịu tải L4 {#9-the-l4-load-bearing-claim}

Bảy tầng mô tả các nghĩa vụ tách biệt; một mã thoát thành công của tiến
trình không giải quyết chúng. `verum audit --bundle` phát ra các chẩn đoán
thực thi gắn với lần chạy và đặt `l4_load_bearing` thành false. Nó không
nhập các tạo tác kế thừa làm bằng chứng hiện tại, cũng không chứng minh
một khẳng định phổ quát về mọi tầng của kho tri thức. Việc chấp nhận chứng
minh đòi hỏi phát biểu chính xác, các giả thiết, và chứng nhân đã được
kiểm tra cho từng nghĩa vụ. Xem [phát lại bản địa](../../tooling/native-proof-replay.md).

## 10. Tại sao lại phải phân tầng? {#10-why-a-stratification-at-all}

Một phản biện tự nhiên: *"nếu mọi tầng đều hỏi cùng ba câu hỏi đó, sao
không làm phẳng luôn?"* Các lý do gồm:

1. **Phán quyết khác nhau ở các tầng khác nhau.** Một hàm có thể đúng đắn
   ở L0 (phần thân đúng) trong khi thiếu chứng chỉ chứng minh được kiểm
   tra lại ở L1. Làm phẳng sẽ đánh mất sự phân biệt này.
2. **Các cổng khác nhau ở các tầng khác nhau.** Đầu vào và đầu ra của mỗi
   cổng mang tính đặc thù theo tầng. Một khung làm phẳng sẽ không biết cách
   kết hợp `--kernel-recheck` (L1) với `--arch-discharges` (L4).
3. **Trách nhiệm khác nhau ở các tầng khác nhau.** L0 là trách nhiệm của
   lập trình viên; L1 là của trình kiểm chứng; L3 là của siêu lý thuyết;
   L6 là của nhà thiết kế khung chuẩn. Làm phẳng sẽ gộp lẫn các trách nhiệm.

Như đã lưu ý trong phần mở đầu và được ghi nhận tại
[Khiếm khuyết 6 của biên niên sử sửa đổi kiến trúc](./architectural-revisions.md#first-entry),
sự phân tầng bảy lớp là một **tập làm việc** mang tính vận hành chứ không
phải giáo điều: nó giữ cho các lớp công cụ và trách nhiệm này được phân
tách sạch sẽ, và số lượng tầng vẫn có thể sửa đổi thông qua biên niên sử
nếu quan sát thấy sự rò rỉ liên tầng hoặc trùng lặp công cụ mang tính hệ
thống.

## 11. Ánh xạ tới phân tầng kiến trúc CVE phổ quát {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Các khai báo của mục.** `FormalAnchoring`:
> `CurryHowardLawvere` — sự phân tầng phổ quát được đóng khung theo các
> thuật ngữ phạm trù CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Định nghĩa
> (định nghĩa phép ánh xạ; không phải một định lý).

Bảy tầng của Verum ở trên là một **tinh chỉnh vận hành** của sự phân tầng
kiến trúc CVE bảy lớp phổ quát. Sự phân tầng phổ quát, áp dụng cho mọi
hệ thống tri thức (lý thuyết toán học, kho tư liệu khoa học, hệ thống
pháp lý, kiến trúc mạng nơ-ron), phân biệt bảy lớp đối tượng theo mức độ
trừu tượng:

| Tầng CVE phổ quát | Lớp đối tượng | Thứ cư trú tại đây |
|---|---|---|
| **CVE-L0 — Đối tượng** | các khẳng định cụ thể có nội dung chủ thể | định lý, định nghĩa, chương trình thực thi được kèm đặc tả đã kiểm tra, mô hình vật lý kèm dự báo đã nêu, đạo luật hiện hành, mô hình đã huấn luyện với trọng số cố định |
| **CVE-L1 — Siêu ngôn ngữ** | các khẳng định VỀ đối tượng L0 | siêu định lý (Gödel, Tarski, Lawvere), phân loại các hệ hình thức, các định lý bất khả (no-go), các định lý về giới hạn của học thuật toán |
| **CVE-L2 — Phương pháp luận** | các giao thức tạo ra L0/L1 | [hệ phân loại trạng thái bảy ký hiệu](./seven-symbols.md), vệ sinh diễn đạt, kỷ luật mục đích đã khai báo, quy trình duyệt mã, chuẩn mực bình duyệt |
| **CVE-L3 — Siêu phương pháp luận** | kỷ luật xây dựng L2 | thủ tục sửa đổi kiến trúc, biên niên sử sửa đổi, các đặc tả đón đầu cho những chuyên ngành chưa tồn tại |
| **CVE-L4 — Kiến trúc** | sự neo hình thức của chính CVE | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), bất biến Yoneda, các phép neo lĩnh vực song song (lý thuyết ô-tô-mát, lý thuyết điều khiển, giao thức phân tán, hệ thống hàm, thiết kế thể chế) |
| **CVE-L5 — Cấu trúc** | các bất biến cấp kho tri thức | khả năng tái tạo, tính phản mong manh, tính tối giản, truy cập phân tầng, biên niên sử kiểm toán như một thuộc tính của kho tri thức |
| **CVE-L6 — Phản triết học** | các lệnh cấm ngữ vực cấu trúc | tuyên bố bản thể học, viện dẫn truyền thống làm luận cứ biện minh, viện dẫn hiện tượng học, viện dẫn thẩm quyền, điệu bộ diễn giải (xem [vệ sinh diễn đạt](./articulation-hygiene.md)) |

Hai sự phân tầng là các **tinh chỉnh tương thích** của cùng một quy luật
kiến trúc:

| Tầng Verum | Tầng CVE phổ quát mà nó vận hành bên trong | Quan hệ |
|---|---|---|
| Verum L0 (đối tượng — mã nguồn, giá trị, phát biểu định lý) | CVE-L0 | tinh chỉnh khẳng định cụ thể |
| Verum L1 (hạng thức / chứng chỉ chứng minh) | CVE-L0 | tinh chỉnh khẳng định cụ thể (chứng minh cũng là một đối tượng) |
| Verum L2 (phương pháp chứng minh — chiến thuật / chiến lược kiểm chứng) | CVE-L2 (phương pháp luận) | chiến thuật của Verum CHÍNH LÀ một giao thức phương pháp luận |
| Verum L3 (siêu lý thuyết) | CVE-L4 (kiến trúc) | siêu lý thuyết là một phần của phép neo hình thức |
| Verum L4 (hình thái kiến trúc) | CVE-L4 (kiến trúc) | trùng khớp tên: Shape của Verum là quy luật kiến trúc được vận hành hóa |
| Verum L5 (báo cáo kiểm toán) | CVE-L5 (cấu trúc) | báo cáo CHÍNH LÀ một tạo tác cấu trúc cấp kho tri thức |
| Verum L6 (chính bản thân khung chuẩn) | CVE-L6 (phản triết học) | trùng khớp tên: tự áp dụng CVE lên chính mình |

Cả hai sự phân tầng khớp nhau tại L4 như tầng *hình thái kiến trúc*; các
chẩn đoán kiến trúc theo từng cổng báo cáo các phép kiểm tra Shape L4
tách biệt với phát lại chứng minh L0/L1, và `verum audit --bundle` giữ
nguyên `l4_load_bearing: false` để các bản tóm tắt chẩn đoán không bao
giờ bị nhầm lẫn với các chứng minh hình thức. Những khác biệt ở các chỗ
khác là quy ước trình bày, không phải bất đồng kiến trúc.

Đối với phần lớn công việc kỹ nghệ Verum, phân tầng cục bộ là từ vựng vận
hành; đối với công việc kiến trúc CVE liên lĩnh vực (chẳng hạn áp dụng
CVE cho một hệ thống tri thức không phải Verum), ánh xạ phổ quát là
chuẩn tắc.

## 12. Các tầng con L0..L7 của riêng ATS-V — làm rõ {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V sử dụng các *tầng con nội bộ* L0..L7 (ví dụ: các kiểu nguyên thủy
kiến trúc L0, các chú thích cấp cog L1, các phép kiểm tra liên cog L2, các
mẫu danh mục L3, ...) để tổ chức hiện thực hóa của riêng nó. Các tầng con
này sống *hoàn toàn bên trong* CVE-L4 — chúng là mức độ chi tiết cấp hiện
thực hóa cho tầng hình thái kiến trúc.

Sự trùng lặp tên gọi được phân giải bằng tiền tố:

- Khi bàn về khung CVE phổ quát, gắn tiền tố `CVE-Ln`:
  CVE-L0, CVE-L4, CVE-L6.
- Khi bàn về ngăn xếp kiểm chứng của Verum (phân tầng chính của trang
  này), gắn tiền tố `Verum-Ln`: Verum-L0, Verum-L4 (khớp tên với CVE-L4).
- Khi bàn về tổ chức nội bộ của ATS-V (các tầng con bên trong
  Verum-L4 = CVE-L4), gắn tiền tố `ATS-V-Ln`: ATS-V-L0, ATS-V-L4.

Tài liệu trộn lẫn các quy ước mà không có tiền tố là đối tượng của phép
kiểm tra vệ sinh diễn đạt L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
trong dải vệ sinh diễn đạt CVE (`CveAh`).

## 13. Tham chiếu chéo {#13-cross-references}

Các nhãn quan hệ theo quy ước được giới thiệu trong
[ba trục §5](./three-axes.md#5-cross-references):

- *khung chuẩn:* [Tổng quan CVE](./overview.md) — quy luật kiến trúc CVE
  phổ quát.
- *khung chuẩn:* [Ba trục](./three-axes.md) — các trục C/V/E mà sự phân
  tầng này tổ chức.
- *tinh chỉnh:* [Bảy cấu hình](./seven-configurations.md)
  — bảng chân trị chuyên biệt hóa cùng các trục đó.
- *tinh chỉnh:* [Bảy ký hiệu chuẩn tắc](./seven-symbols.md)
  — hệ phân loại ký hiệu chuyên biệt hóa cùng các trục đó.
- *chuyên biệt hóa:* [Vệ sinh diễn đạt](./articulation-hygiene.md)
  — kỷ luật cấm ngữ vực CVE-L6 ở tầng cao nhất.
- *vận hành hóa:* [Giao thức kiểm toán](../audit-protocol.md)
  — trình chạy cổng kết hợp các chẩn đoán xuyên tầng.
