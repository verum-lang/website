---
sidebar_position: 3
title: "CVE — bảy cấu hình"
description: "Bảng chân trị trên các trục C/V/E tạo ra chính xác bảy ký hiệu CVE chuẩn tắc. Lý do không có ô nào khác ánh xạ tới trạng thái ổn định."
slug: "/vi/docs/architecture-types/cve/seven-configurations"
locale: "vi"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — bảy cấu hình {#cve-seven-configurations}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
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

`Lifecycle`: `[T]` Định lý về tính khép kín bảy ô — không gian
cấu hình 27 ô $\mathcal{M}^3$ với
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ thu gọn
dưới ánh xạ dịch chuyển về các cấu hình hữu hiệu của §1
(sáu ký hiệu hữu hiệu, cộng thêm siêu trạng thái `[✗]` Rút lại nằm ngoài
$\mathcal{M}^3$). Chứng nhân kiến tạo: §9 bên dưới liệt kê toàn bộ 27
ô cùng với đích dịch chuyển tường minh của chúng. Trình kiểm chứng: chốt
liên phía `pin_seven_configurations_closure_exhaustive` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs` chạy lại phép phân
tích trường hợp tại thời điểm kiểm thử. Thực thi được: hàm chứng nhân
`seven_configurations_closure_witness(c, v, e)` trong
`core/architecture/types.vr` (được phản chiếu trong
`crates/verum_kernel/src/arch.rs`) trả về ký hiệu hữu hiệu chuẩn tắc
cho bất kỳ ô đầu vào nào.

Ba trục C / V / E mỗi trục nhận ba giá trị (có mặt /
bán phần hoặc có điều kiện / vắng mặt), tạo ra một không gian 27 ô.
Trong số 27 ô đó, chỉ có **bảy ô là hữu hiệu** trong thực tiễn —
phần còn lại hoặc bất nhất (một khẳng định kiểm chứng được nhưng không
có bộ kiến tạo là suy biến) hoặc không ổn định (một khẳng định thực thi
được nhưng không có bộ kiến tạo về mặt vận hành chỉ là một stub).

Bảy ô hữu hiệu chính là bảy cấu hình CVE chuẩn tắc. Trang này trình bày
ngữ nghĩa bảng chân trị, chỉ ra vì sao các ô không hữu hiệu bị loại lọc,
và đưa ra một ví dụ minh họa cho mỗi ô hữu hiệu.

## 1. Bảy cấu hình hữu hiệu {#1-the-seven-productive-configurations}

| # | C | V | E | Ký hiệu | Trạng thái |
|---|---|---|---|---|---|
| 1 | có mặt | có mặt | có mặt | `[T]` | Định lý |
| 2 | có mặt | tầm thường | có mặt | `[D]` | Định nghĩa |
| 3 | có điều kiện | có điều kiện | có điều kiện | `[C]` | Có điều kiện |
| 4 | có mặt | bên ngoài | có mặt | `[P]` | Định đề |
| 5 | bán phần | vắng mặt | vắng mặt | `[H]` | Giả thuyết |
| 6 | vắng mặt | vắng mặt | vắng mặt | `[I]` | Diễn giải |
| 7 | k/á | k/á | k/á | `[✗]` | Rút lại |

Mỗi ô hữu hiệu trả lời một *câu hỏi kỹ nghệ* riêng biệt.

## 2. Ô 1 — C∧V∧E = `[T]` Định lý {#2-cell-1-c-v-e-t-theorem}

**Câu hỏi:** *tạo tác này có khả năng chịu tải không?*

Một `[T]` Định lý là trạng thái mạnh nhất có thể. Cả ba trục đều dương:
tồn tại một bộ kiến tạo, tồn tại một phép kiểm tra, và tạo tác quy giản
thành mã thực thi được. Các tạo tác lớp Định lý có thể được trích dẫn
từ bất kỳ ngữ cảnh nào và có thể được trích xuất sang bất kỳ đích nào.

**Ví dụ minh họa:** một hiện thực hóa `@verify(certified)` cho phép đảo
ngược `List<T>` tại chỗ hoặc thuần hàm (chẳng hạn `List.reverse` đi kèm
các khế ước `ensures` chứng minh bảo toàn độ dài và đảo ngược thứ tự phần
tử) biên dịch thành một tệp nhị phân AOT chạy được thỏa mãn cả hai tính chất.

## 3. Ô 2 — C∧trivial(V)∧E = `[D]` Định nghĩa {#3-cell-2-c-trivial-v-e-d-definition}

**Câu hỏi:** *đây là một ranh giới hay một định lý?*

Một `[D]` Định nghĩa thiết lập một ranh giới theo quy ước. Không có định
lý nào cần chứng minh (trục V là *tầm thường* — tạo tác tự là phép kiểm
tra của chính nó). Bộ kiến tạo có mặt (chính bản thân định nghĩa). Trục E
có mặt theo nghĩa tầm thường (định nghĩa quy giản về chính nó).

**Ví dụ minh họa:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Kiểu tinh chỉnh thiết lập ranh giới; không có định lý
nào được khẳng định ở tầng này.

Ô "tầm thường" trên trục V chính là điểm phân biệt định nghĩa với định
lý. Trình kiểm chứng của một định nghĩa là "định nghĩa khớp với hình
dạng đã khai báo của nó" — một hằng đúng. Trình kiểm chứng của một định
lý là một thủ tục quyết định không tầm thường.

## 4. Ô 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Có điều kiện {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Câu hỏi:** *tạo tác đứng vững dưới những giả thiết nào?*

Một `[C]` Có điều kiện đạt đẳng cấp `[T]` *tương đối với các giả thiết
đã liệt kê*. Ngoài phạm vi các giả thiết, tạo tác là không xác định. Bên
trong phạm vi đó, nó được đọc như một `[T]` Định lý.

**Ví dụ minh họa:** `fn realpath(path: &Text) -> Result<Text,
Error>` là một tạo tác lớp Định lý *có điều kiện trên* việc hệ điều hành
máy chủ thỏa mãn ngữ nghĩa `realpath(3)` của POSIX. Ngoài POSIX, tạo tác
là không xác định.

Biên niên sử kiểm toán ghi lại các điều kiện nguyên văn, nhờ đó một kiểm
toán viên khi xác minh các điều kiện đó từ bên ngoài có thể nâng phán
quyết của cog từ `[C]` lên `[T]` cho phạm vi cụ thể của cuộc kiểm toán đó.

## 5. Ô 4 — C∧external(V)∧E = `[P]` Định đề {#5-cell-4-c-external-v-e-p-postulate}

**Câu hỏi:** *điều này được chứng minh nội bộ hay được trích dẫn từ bên ngoài?*

Một `[P]` Định đề có trục C và trục E dương (tồn tại bộ kiến tạo, tạo
tác chạy được) nhưng trục V nằm ở *bên ngoài* — việc kiểm chứng được ủy
thác cho một cơ sở tin cậy bên ngoài thông qua trích dẫn.

**Ví dụ minh họa:** quy tắc nhân thuộc cơ sở tin cậy `K-Universe-Ascent`
là một `[P]` Định đề được trích dẫn dưới `@framework(verum_internal_meta,
"K-Universe-Ascent")`. Việc kiểm chứng là *bên ngoài* theo nghĩa tính đúng
đắn của quy tắc được thừa nhận từ siêu lý thuyết chứ không được suy dẫn
lại từ bên trong.

Sự phân biệt V bên ngoài/nội bộ là có thật. Một khẳng định được kiểm chứng
*nội bộ* bằng phát lại chứng chỉ chứng minh là `[T]`; một khẳng định được
kiểm chứng *từ bên ngoài* bằng trích dẫn là `[P]`. Hai loại có cách xử
lý khác nhau trong biên niên sử kiểm toán.

## 6. Ô 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Giả thuyết {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Câu hỏi:** *đây là suy đoán, bản nháp, hay sản phẩm chính thức?*

Một `[H]` Giả thuyết chỉ có C *bán phần* — tạo tác đã được *phát biểu*
nhưng chưa được hiện thực hóa. Trục V và E vắng mặt. Một Giả thuyết
được thiết kế để mang theo kế hoạch trưởng thành
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
được kiểm tra bởi
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Trong lượt biên dịch hiện tại, `@plan(...)` chưa được phân tích cú
pháp vào `DiagnosticContext.has_plan_attribute`, do đó `AP-034` hiện
kích hoạt trên mọi cog `Lifecycle.Hypothesis` bất kể có gắn thuộc tính
`@plan(...)` hay không.)

**Ví dụ minh họa:** một cog nghiên cứu `my_app.experimental.zk_proof`
phát biểu một tính năng chứng minh không tiết lộ kiến thức (zero-knowledge
proof) trong tương lai nhưng chưa có hiện thực hóa, chưa có kiểm thử và
chưa có chứng minh. Cog này là `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` đi kèm kế hoạch trưởng
thành của nó (`@plan(target: "v0.5", ...)`).

## 7. Ô 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Diễn giải {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Câu hỏi:** *điều này có gì hơn văn xuôi mô tả không?*

Một `[I]` Diễn giải có *cả ba trục đều vắng mặt*. Nó chỉ là văn xuôi mô
tả — được viết ra, nhưng chưa được hiện thực hóa, chưa được kiểm chứng
và chưa được trích xuất.

Các `[I]` Diễn giải **chỉ mang tính chuyển tiếp**. Các kho tri thức
trưởng thành chứa không mục `[I]` nào; ở chế độ `strict: true` hoặc bên
trong một kho tri thức trưởng thành, việc khai báo một cog `[I]` sẽ
kích hoạt
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Tại sao trạng thái này lại tồn tại:** trong giai đoạn thăm dò, một số
tạo tác được ghi chép lại trước khi bất kỳ trục C/V/E nào được hiện thực
hóa. Đặt tên trạng thái là `[I]` thay vì "todo" hay "bản nháp" buộc phải
có sự chuyển đổi tường minh thay vì mục rữa âm thầm.

## 8. Ô 7 — n/a = `[✗]` Rút lại {#8-cell-7-n-a-retracted}

**Câu hỏi:** *điều gì đã được thử nghiệm và bị bác bỏ?*

Một `[✗]` Rút lại không phải là một cấu hình CVE; nó là *phủ định* của
không gian cấu hình. Tạo tác đã bị thu hồi có chủ đích — bị bác bỏ, lỗi
thời, hoặc loại khỏi phạm vi. Bản ghi được lưu giữ như một *ví dụ phản
diện* trong biên niên sử kiểm toán.

Việc trích dẫn một cog `[✗]` là
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Ví dụ minh họa:** một cog hiện thực hóa mã hóa DES kế thừa bị rút lại
với lý do "nguyên thủy yếu — đã bị NIST SP 800-131A loại bỏ" và thay thế
bằng `my_app.crypto.aes256_gcm`.

## 9. Định lý khép kín — phân tích trường hợp vét cạn {#closure-theorem}

> **Định lý (Tính khép kín bảy ô của CVE).** Đặt
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ ký hiệu các chế độ
> theo từng trục (`CveAxisMode.Positive`, `Partial`, `Absent`).
> Không gian cấu hình $\mathcal{M}^3$ có 27 ô. Mọi ô đều dịch chuyển một
> cách duy nhất dưới `seven_configurations_closure_witness` tới một trong
> sáu ký hiệu hữu hiệu ở §1 (`[T]`, `[D]`, `[C]`, `[P]`, `[H]`, `[I]`),
> trong khi ký hiệu thứ bảy `[✗]` Rút lại nằm ngoài $\mathcal{M}^3$ như
> một siêu trạng thái (thu hồi có chủ đích).

Chứng minh bằng phân tích trường hợp vét cạn trên $\mathcal{M}^3$.
Các chế độ trường hợp:
- $\checkmark$ (`Positive`) — trục dương (bộ kiến tạo có mặt, trình kiểm
  chứng có mặt, thực thi được);
- $\blacklozenge$ (`Partial`) — trục bán phần (chứng nhân đã phát biểu,
  kiểm chứng có điều kiện, ủy thác bên ngoài, hoặc tầm thường theo định
  nghĩa);
- $\times$ (`Absent`) — trục vắng mặt.

Ánh xạ dịch chuyển mang tính vận hành: mỗi ô hoặc *trùng khớp* với một ô
hữu hiệu hoặc *dịch chuyển* về một ô hữu hiệu khi tạo tác trưởng thành
(theo [quy tắc quyết định §10](#deciding-rule)).

| # | C | V | E | Ký hiệu chứng nhân | Lý do |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Định lý | khép kín toàn phần — trùng với ô 1 của §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Có điều kiện | E bán phần nâng lên thành có điều kiện theo E dưới môi trường đã nêu |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Có điều kiện | chứng minh trên giấy; điều kiện ghi nhận trình trích xuất còn thiếu |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (mặc định; chuyên biệt hóa thành `[D]` hoặc `[P]` theo loại bán phần của V) | V bán phần được phân loại theo bản chất của tính bán phần — xem phân loại phụ V bán phần bên dưới |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Có điều kiện | cả V và E bán phần; phép hội đọc như tính khép kín có điều kiện |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Có điều kiện | tính khép kín có điều kiện ghi nhận trạng thái V bán phần và vắng E |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Giả thuyết | mã đang chạy không có kiểm chứng — hạ bậc xuống `[H]` kèm kế hoạch trưởng thành cho tới khi được chứng minh |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Giả thuyết | có bộ kiến tạo, không có V, E bán phần — hiện thực hóa suy đoán không có đặc tả |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Giả thuyết | có bộ kiến tạo mà không có V hay E — phát biểu trần có thể biên dịch |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Có điều kiện | C bán phần đọc như kiến tạo có điều kiện (lược đồ định kiểu hoặc hiện thực hóa tham chiếu bị chặn) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Có điều kiện | C và E bán phần cùng V có mặt — tính khép kín có điều kiện |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Có điều kiện | C bán phần, V có mặt, vắng E — chứng minh không có thực thi |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Có điều kiện | C và V bán phần, E có mặt — nguyên mẫu đang chạy dưới các giả thiết |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Có điều kiện | tất cả bán phần — trùng với ô 3 của §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Giả thuyết | C+V bán phần, không có E — một phép cược đòi hỏi kế hoạch trưởng thành |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Giả thuyết | C bán phần, không có V, E có mặt — nguyên mẫu chạy được không có đặc tả, phép cược kèm kế hoạch |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Giả thuyết | C bán phần, không có V, E bán phần — trạng thái giả thuyết |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Giả thuyết | chỉ có C bán phần — trùng với ô 5 của §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Diễn giải *(chuyển tiếp)* | V và E không có C là phép kiểm tra lúc chạy không có chứng nhân kiến tạo; phải bổ sung chứng nhân C hoặc loại bỏ |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(chuyển tiếp)* | tương tự ô 19 với E yếu hơn — phải trưởng thành hoặc bị loại bỏ |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(chuyển tiếp)* | chỉ có V là rỗng về mặt vận hành; chuyển tiếp |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(chuyển tiếp)* | E không có C là tạo tác hộp đen; phải trưởng thành thành `[H]` (kèm kế hoạch C) hoặc bị loại bỏ |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(chuyển tiếp)* | V và E bán phần không có C — chỉ mang tính mô tả |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(chuyển tiếp)* | chỉ có V bán phần — mang tính mô tả |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(chuyển tiếp)* | mã chạy được không có đặc tả hay chứng nhân — phải trưởng thành thành `[H]` kèm một kế hoạch trưởng thành (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(chuyển tiếp)* | chỉ có E bán phần — mang tính mô tả |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Diễn giải | ô trống — trùng với ô 6 của §1 |
| $\bot$ | k/á | k/á | k/á | `[✗]` Rút lại | siêu trạng thái ngoài $\mathcal{M}^3$: thu hồi có chủ đích; bản ghi lưu giữ như ví dụ phản diện |

**Phân loại phụ V bán phần (dùng ở ô 4):**

| Chế độ V bán phần | Dịch chuyển sang |
|---|---|
| `trivial` (định nghĩa theo quy ước) | `[D]` Định nghĩa (ô 2 của §1) |
| `external` (ủy thác cho một trích dẫn tin cậy) | `[P]` Định đề (ô 4 của §1) |
| `conditional` (dưới các giả thiết đã nêu) | `[C]` Có điều kiện (ô 3 của §1) |

**Kết thúc khép kín (hết chứng minh).** Mọi ô của $\mathcal{M}^3$ đều đã
được gán một đích dịch chuyển hữu hiệu duy nhất. Các đại diện trực tiếp
trong $\mathcal{M}^3$ là các ô 1 (`[T]`), 4 (`[D]` / `[P]` / `[C]` tùy
thuộc loại V bán phần), 14 (`[C]`), 18 (`[H]`), và 27 (`[I]`); mọi ô
còn lại đều mang tính *chuyển tiếp* và quy tắc quyết định (§10) đưa
chúng hoặc về một ô hữu hiệu (qua Hành động A — bổ sung, hoặc Hành động B
— hạ bậc) hoặc về trạng thái thu hồi/xóa bỏ (Hành động C). Cùng với
siêu trạng thái `[✗]` Rút lại, bảy cấu hình của §1 là các **điểm hút ổn
định** của toàn bộ không gian cấu hình. ∎

Chứng nhân khép kín phía Verum là
`seven_configurations_closure_witness(c, v, e)` trong
`core/architecture/types.vr` (trả về ký hiệu hữu hiệu tổng quát nhất
— `[C]` cho V bán phần — với mọi ô đầu vào), được phản chiếu tại
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
và được kiểm thử chốt bởi `pin_seven_configurations_closure_exhaustive` trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. Quy tắc quyết định — ba hành động {#deciding-rule}

Khi tính khép kín CVE **bị vi phạm tương đối với mục đích đã khai báo
của tạo tác** (xem
[chấm dứt kiểm toán](./overview.md#purpose-disclosure)), cuộc kiểm toán áp
dụng một trong ba hành động quyết định. Nếu mục đích đã khai báo được
thỏa mãn và không có khiếm khuyết nào đối chiếu với nó, không có hành
động nào được áp dụng — tạo tác được giữ nguyên và cuộc kiểm toán đóng
lại ([giải pháp thứ tư](./overview.md#purpose-disclosure): bảo toàn không
thay đổi).

### Hành động A — Bổ sung thành phần còn thiếu {#action-a-replenishment-of-the-missing-component}

Nếu thành phần còn thiếu có thể xây dựng được trong thời gian hợp lý, nó
sẽ được xây dựng.

- **Ví dụ toán học.** *"Tồn tại một điểm bất động của toán tử
  $\mathcal{T}$"* với $\mathcal{T}$ là phép co thỏa mãn trục V (định lý
  Banach) nhưng không thỏa mãn trục C (không có chứng nhân tường minh).
  Bổ sung: phát biểu thủ tục lặp $x_{n+1} = \mathcal{T}(x_n)$ và chứng
  minh sự hội tụ; điểm giới hạn là chứng nhân kiến tạo, và trục E tự
  động theo sau. Cấu hình V → CVE⁺.
- **Ví dụ kỹ nghệ phần mềm.** Một đặc tả khẳng định một API mà không có
  hiện thực hóa tham chiếu: trục C bị vi phạm. Bổ sung: viết một hiện
  thực hóa tham chiếu, xác thực qua bộ kiểm thử. Cấu hình V → CVE⁺.
- **Ví dụ hệ thống pháp lý.** Một đạo luật tuyên bố một quyền mà không
  có thủ tục thực hiện: trục E bị vi phạm. Bổ sung: xây dựng thủ tục áp
  dụng, phê chuẩn thông qua văn bản dưới luật. Cấu hình CV → CVE⁺.

### Hành động B — Hạ bậc trạng thái {#action-b-status-downgrade}

Nếu không thể bổ sung trong thời gian hợp lý, trạng thái của tạo tác
được hạ bậc xuống mức phản ánh đúng cấu hình thực tế. Một giả thuyết
chưa có chứng minh hay phản ví dụ đi về trạng thái `[H]` (hoặc vật tương
đương trong lĩnh vực: một hạng mục tồn đọng, một câu hỏi khoa học mở,
một dự luật đang chờ).

### Hành động C — Xóa bỏ {#action-c-deletion}

Nếu cả việc bổ sung lẫn hạ bậc đều không đem lại kết quả hợp lý, tạo tác
sẽ bị xóa bỏ. Trường hợp chuẩn tắc: một khẳng định siêu hình *"X là Y"*
mà không chỉ rõ phạm trù nơi phép đồng nhất diễn ra và không có hàm tử
hình thức giữa các khái niệm thì không có cấu hình CVE. Xóa bỏ.

### Loại bỏ phổ quát các khẳng định có trạng thái không rõ ràng {#universal-removal-of-unclear-status-assertions}

Mọi kho tri thức CVE-L5 tuyên bố trạng thái tổng hợp trưởng thành ở mức
`[T]` đều loại bỏ các khẳng định **không có cấu hình CVE-L0 xác định**.
Cơ chế chuyên biệt hóa theo lĩnh vực: trong lý thuyết toán học, các khẳng
định CVE-L0 mang trạng thái `[I]` bị loại bỏ trước ấn bản chuẩn tắc;
trong kỹ nghệ phần mềm, các chú thích *"TODO: tìm hiểu sau"* được dọn
sạch trước khi phát hành; trong hệ thống pháp lý, các quy phạm thiếu thủ
tục áp dụng xác định bị loại bỏ khi pháp điển hóa; trong các tiêu chuẩn,
các cách diễn đạt mơ hồ bị loại bỏ khi hoàn tất. Vị từ trưởng thành
CVE-L5 là: **mọi tạo tác CVE-L0 trong kho tri thức đều có một cấu hình
CVE được xác định chính xác, được cố định bởi một trạng thái tường minh
từ [hệ phân loại bảy ký hiệu](./seven-symbols.md)**.

### Quy tắc giải quyết, dưới dạng bảng {#solving-rule-in-tabular-form}

Theo [giao thức kiểm toán](../audit-protocol.md#purpose-termination)
(trong đó `C` tương ứng với `CveThresholdK` trên các kiểu ngưỡng
Verum/nhân):

| Cấu hình các câu trả lời C / V / E | Hành động |
|---|---|
| Cả ba đều "có" | khép kín CVE, trạng thái trưởng thành, bảo toàn |
| Hai "có" + một "không" hoặc "bán phần" | Hành động A (bổ sung) hoặc Hành động B (hạ bậc) |
| Một "có" + hai "không" hoặc "bán phần" | Hành động B (hạ bậc xuống giả thuyết) hoặc Hành động C (xóa bỏ) |
| Cả ba đều "không" | Hành động C (xóa bỏ) |

Quy tắc quyết định đồng nhất trên mọi lĩnh vực; chỉ các tiêu chí
"có" / "bán phần" / "không" cho từng trục thay đổi theo lĩnh vực.

## 11. Bảng chân trị là *khép kín* {#11-the-truth-table-is-closed}

Việc thêm một cấu hình hữu hiệu mới sẽ đòi hỏi hoặc một tổ hợp mới của
các chế độ C/V/E hoặc một chế độ mới trên một trong các trục (ngoài
có mặt / bán phần / có điều kiện / bên ngoài / vắng mặt). Ràng buộc thiết
kế của Verum là bảy cấu hình này mang tính *khép kín*: không biến thể mới
nào được chấp nhận nếu không có phần mở rộng tương ứng cho các chế độ C/V/E.

Tính khép kín này là *tính C-dương của khung chuẩn tại L6* — khung CVE,
khi tự hỏi chính mình, trả lời "bảy cấu hình chuẩn tắc chính xác là các
ô hữu hiệu của bảng chân trị". Một cấu hình mới sẽ bác bỏ câu trả lời đó.

## 12. Tham chiếu chéo {#12-cross-references}

Các nhãn quan hệ theo quy ước được giới thiệu trong
[ba trục §5](./three-axes.md#5-cross-references):

- *khung chuẩn:* [Tổng quan CVE](./overview.md) — khung chuẩn phổ quát.
- *khung chuẩn:* [Ba trục](./three-axes.md) — các chiều C / V / E mà bảng
  chân trị của trang này liệt kê.
- *chuyên biệt hóa:* [Bảy ký hiệu chuẩn tắc](./seven-symbols.md)
  — tài liệu tham chiếu ký hiệu cho bảy ô.
- *tinh chỉnh:* [Bảy tầng](./seven-layers.md) — ứng dụng phân tầng của
  CVE xuyên suốt cùng các cấu hình đó.
- *tinh chỉnh:* [Vệ sinh diễn đạt](./articulation-hygiene.md)
  — kỷ luật cấm ngữ vực CVE-L6.
- *vận hành hóa:* [Kiểu nguyên thủy Lifecycle](../primitives/lifecycle.md)
  — kiểu nguyên thủy ATS-V mang bảy ký hiệu.
