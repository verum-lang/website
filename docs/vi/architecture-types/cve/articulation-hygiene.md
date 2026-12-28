---
sidebar_position: 6
title: "CVE — vệ sinh diễn đạt (L6)"
description: "Kỷ luật bảo vệ khung CVE khỏi các cạm bẫy phản triết học: các lệnh cấm ngữ vực, kiểm toán tự áp dụng và tầng L6 nơi khung tự kiểm tra đối chiếu với chính mình."
slug: "/vi/docs/architecture-types/cve/articulation-hygiene"
locale: "vi"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — vệ sinh diễn đạt (L6) {#cve-articulation-hygiene-l6}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Định lý về tính tự sống sót ở L6 (khung được áp dụng
lên chính nó thỏa mãn ba lệnh cấm ngữ vực — xem §4 bên dưới). Trường
`self_reference` khác `None` vì trang này ghi lại chính phép kiểm tra
đang kiểm toán nó.

Khung CVE có khả năng tự áp dụng đệ quy: nó đặt ra cùng ba câu hỏi đối với
*chính mình* như đối với mọi tạo phẩm khác. Việc áp dụng đệ quy này là
điều mang lại cho khung vị thế chịu tải — một khung không thể tự diễn đạt
bằng chính từ vựng của mình, ngay từ cấu trúc, là yếu hơn các tạo phẩm
mà nó tuyên bố phân loại.

**Vệ sinh diễn đạt (Articulation hygiene)** là kỷ luật bảo vệ quá trình
tự áp dụng khỏi một lớp nhỏ nhưng nổi tiếng các cạm bẫy triết học. Kỷ luật
vệ sinh này vận hành ở lớp CVE **L6** — lớp nơi khung được kiểm tra đối
chiếu với chính mình.

Trang này trình bày các lệnh cấm ngữ vực, cuộc kiểm toán tự áp dụng và
cách Verum làm nổi bật các vi phạm.

## 1. Tại sao cần một kỷ luật diễn đạt? {#1-why-an-articulation-discipline}

Khung CVE là một siêu kỷ luật. Nó áp dụng cho:

- mã nguồn thông thường (L0),
- hạng tử chứng minh (L1),
- phương pháp chứng minh (L2),
- siêu lý thuyết (L3),
- hình dạng kiến trúc (L4),
- báo cáo kiểm toán (L5),
- chính bản thân khung (L6).

Ở L6, khung đang được áp dụng *lên* chính khung. Phép đệ quy này mở ra
các phản mẫu quen thuộc bắt nguồn từ triết học ngôn ngữ:

- **Tự quy chiếu không có toán tử.** Khẳng định "câu này mang tính kiến thiết"
  mà không chỉ rõ khẳng định đó nằm ở *ngữ vực nào*.
- **Va chạm ngữ vực.** Trộn lẫn từ vựng cấp đối tượng và siêu cấp trong
  cùng một khẳng định.
- **Phổ quát hóa thiếu nền tảng.** Khẳng định "mọi tuyên bố đều có kiểu C"
  mà không chỉ rõ lớp mà tính phổ quát áp dụng tới.

Những cạm bẫy này rất tinh vi. Chúng không lộ ra như các lỗi hiển nhiên
trong quá trình phát triển; chúng bộc lộ như *sự bất nhất logic trong
biên niên sử kiểm toán*. Vệ sinh diễn đạt bắt giữ chúng trước khi điều
đó xảy ra.

## 2. Kỷ luật cấm ngữ vực {#2-the-register-prohibition-discipline}

Kỷ luật vệ sinh diễn đạt của Verum cưỡng chế ba lệnh cấm ngữ vực ở L6:

### 2.1 Lệnh cấm 1 — không tự quy chiếu nếu thiếu toán tử {#2-1-prohibition-1-no-self-reference-without-operator}

Mọi phát biểu CVE trong biên niên sử kiểm toán BẮT BUỘC phải chỉ rõ
lớp mà nó áp dụng. Một phát biểu có dạng "tạo phẩm này là C-V-E" chỉ
được chấp nhận khi lớp được nêu tường minh:

- Hợp lệ: "Ở CVE-L0, `add(2, 3) = 5` là C-V-E."
- Hợp lệ: "Ở CVE-L4, Shape của `payment.checkout` là C-V-E."
- Không hợp lệ: "X là C-V-E." (lớp nào? đối tượng? chứng minh? khung?)

Trộn lẫn ngữ vực và lệch pha quan sát viên/ngữ vực được phát hiện ở cấp
độ hệ thống kiểu bởi
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
và
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
trong khi các hình dạng tự quy chiếu thiếu chứng nhân toán tử tường minh
sẽ kích hoạt
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Lệnh cấm 2 — không trộn lẫn cấp đối tượng và siêu cấp {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Trong một khẳng định đơn lẻ, mọi thuật ngữ phải cư trú trên cùng một lớp.
Một câu kết hợp từ vựng L0 với từ vựng L4 là một va chạm ngữ vực:

- Hợp lệ: "Hàm `f` (L0) có kiểu tinh chỉnh `Int { self > 0 }`."
- Hợp lệ: "Cog `payment.checkout` (L4) có Lifecycle `Theorem`."
- Không hợp lệ: "Hàm `f` có Lifecycle `Theorem`." — `f` thuộc L0;
  `Lifecycle` thuộc L4. Phát biểu này là một va chạm ngữ vực.

### 2.3 Lệnh cấm 3 — không phổ quát hóa thiếu nền tảng {#2-3-prohibition-3-no-ungrounded-universality}

Các phép lượng từ phổ quát (∀, "mọi", "luôn luôn") phải chỉ rõ lớp
mà chúng định lượng trên đó:

- Hợp lệ: "Mọi cog được chú thích (L4) đều mang một Lifecycle."
- Hợp lệ: "Mọi quy tắc nhân (L1/L2) đều khả nhận ở tầng BoundedByOneInaccessible của tháp phản xạ MSFS (L3)."
- Không hợp lệ: "Mọi khẳng định đều có kiểu C." (trên lớp nào? chỉ L0? hay tất cả các lớp?)

Phổ quát hóa thiếu nền tảng là lỗi tinh vi nhất trong cả ba: phát biểu
thiếu nền tảng *có thể* đúng ở mọi lớp, nhưng kiểm toán không thể xác
minh một cách cơ giới vì miền định lượng chưa được xác định.

## 3. Cổng kiểm toán L6 {#3-the-l6-audit-gate}

Đây là các tiêu chí rà soát dành cho các tuyên bố kiểm toán. Lệnh
`verum audit --bundle` hiện tại chưa triển khai phép kiểm tra tự áp dụng
L6 phổ quát trên toàn bộ chẩn đoán, trích dẫn và trường báo cáo. Nó phát
ra các chẩn đoán thực thi với `l4_load_bearing: false`; điều này không
được phép trình bày như một chứng minh rằng mọi quy tắc diễn đạt đều đã
được kiểm tra. Xem [giao thức kiểm toán](../audit-protocol.md).

Các vị từ có cấu trúc ở cấp độ kiểu thuộc dải vệ sinh diễn đạt CVE
(`AP-033`..`AP-040`) được triển khai trong
`crates/verum_kernel/src/arch_anti_pattern.rs`. Trong pha ATS-V của
trình biên dịch (`phase_ats_v`), `AP-033`, `AP-035` (thông qua
`strict: true`), `AP-037`, và `AP-038` được nối trực tiếp đối chiếu với
các hình thái `@arch_module` đã phân tích cú pháp; `has_plan_attribute`
(`AP-034`), `in_mature_corpus` (cờ kho ngữ liệu `AP-035`),
`observer_role_register_mismatches` (`AP-036`), và `self_module_path`
(`AP-040`) hiện chưa được `phase_ats_v` điền giá trị (và
`parse_foundation` chỉ chấp nhận sáu nền tảng CHL, do đó `AP-039` hiện
được kiểm thử thông qua các ngữ cảnh nhân lập trình và các kiểm thử
đơn vị/thăm dò).

## 4. Tự áp dụng — khung có sống sót không? {#4-self-application-does-the-frame-survive}

Phép thử quyết định đối với vệ sinh diễn đạt là liệu khung CVE, khi được
áp dụng lên chính nó, có *thỏa mãn* ba lệnh cấm ngữ vực hay không. Câu
trả lời là **có** — ngay từ thiết kế.

Sự tự áp dụng của khung:

- *"Khung CVE có mang tính kiến thiết không?"* — Có, ở CVE-L6. Khung
  được hiện thực hóa dưới dạng các kiểu Verum và bộ điều phối kiểm toán.
- *"Khung CVE có thể kiểm chứng được không?"* — Có, ở CVE-L6. Bản kê
  ánh xạ ký hiệu CVE sang quy tắc là liệt kê được và được kiểm toán.
- *"Khung CVE có thể thực thi được không?"* — Có, ở CVE-L6. Mọi cổng
  kiểm toán đều là một lệnh con chạy được.

Mỗi câu trả lời đều chỉ rõ lớp của nó (CVE-L6). Từ vựng của mỗi câu trả
lời đều nằm trọn trong L6. Tính phổ quát được đặt nền tảng trên lớp cụ thể.

Do đó khung *sống sót* qua chính kỷ luật vệ sinh diễn đạt của mình. Đây
là thuộc tính làm cho CVE phù hợp làm một nền tảng chứ không chỉ là một
quy ước.

## 5. Tại sao các lệnh cấm là cần thiết {#5-why-the-prohibitions-are-necessary}

Một hoài nghi tự nhiên: *"nếu khung tự sống sót nhờ áp dụng cẩn trọng,
tại sao phải nêu tường minh các lệnh cấm?"*

Câu trả lời: các lệnh cấm không bảo vệ cách dùng *đúng thiết kế* của
khung; chúng bảo vệ khung khỏi cách dùng *ngoài ý muốn*. Một cơ sở mã
áp dụng CVE có thể sinh ra các báo cáo kiểm toán mà văn xuôi của chúng
vi phạm kỷ luật vệ sinh. Nếu thiếu các tiêu chí rà soát L6, các vi phạm
ngữ vực sẽ lan truyền âm thầm vào biên niên sử kiểm toán.

Vì vậy các lệnh cấm là *tiêu chí chất lượng đối với biên niên sử kiểm toán*
— tương tự như cách bộ kiểm tra kiểu là cổng chất lượng đối với mã nguồn.
Cả hai đều ngăn các tạo phẩm sai âm thầm lọt vào môi trường sản xuất.

## 6. Các tác nhân kích hoạt lệnh cấm ngữ vực L6 phổ biến {#6-common-l6-register-prohibition-triggers}

Ba mẫu sau đây thường xuyên vi phạm các tiêu chí rà soát L6 nhất:

**Tác nhân 1.** Một thông báo chẩn đoán dùng từ vựng cấp đối tượng để
mô tả một khái niệm kiến trúc:

- Không hợp lệ: "*Hàm* này có Lifecycle Theorem."
- Hợp lệ: "*Cog* này có Lifecycle Theorem."

**Tác nhân 2.** Một bản tổng kết kiểm toán cộng gộp xuyên lớp mà không
chỉ rõ lớp:

- Không hợp lệ: "Tổng số tạo phẩm kiến thiết: 1024."
- Hợp lệ: "Tổng số tạo phẩm kiến thiết CVE-L0: 1024.
  Tổng số tạo phẩm kiến thiết CVE-L4: 64."

**Tác nhân 3.** Một trích dẫn khung nâng một kết quả lên mà không ghi
nhận sự chuyển dịch lớp:

- Không hợp lệ: "Trích dẫn theo `@framework(joux_2009, "Theorem 4.2")`."
- Hợp lệ: "Trích dẫn theo `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`."
  (trích dẫn chỉ rõ *loại* định lý nào ở *lớp* nào)

Cách khắc phục cho từng tác nhân đều mang tính cơ học trong quá trình
rà soát biên niên sử và soạn thảo chẩn đoán.

## 7. Mối liên kết L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

Vệ sinh diễn đạt ở L6 kết nối với dải vệ sinh diễn đạt CVE thông qua
bốn phản mẫu chịu tải:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — vai trò quan sát viên lệch pha với ngữ vực của nội dung khẳng định.
  Khác với [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029) của MTAC:
  `AP-029` kích hoạt trên các quyết định kiến trúc (một phép tái cấu trúc
  được tuyên bố mà không có liên hợp nghịch đảo của nó); `AP-036` kích hoạt
  trên văn xuôi biên niên sử kiểm toán nơi ngữ vực của quan sát viên và
  nội dung khẳng định bất đồng.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` ở chế độ strict thiếu khai báo `CognitiveSubstrate`.
  Việc tự công bố nền tảng là một phần của vệ sinh L6; xem
  [tổng quan §4.1 công bố nền tảng](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` dưới nền tảng phi CHL (`CustomFoundation`) thiếu khai báo
  `FormalAnchoring`. Quy luật kiến trúc chỉ mở rộng qua các miền khi điểm
  neo song song được gọi tên tường minh; xem
  [tổng quan §4.2 ranh giới neo hình thức](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — mẫu `Shape` tự quy chiếu thiếu khai báo `SelfReferenceWitness`.
  Vận hành hóa [kỷ luật tự quy chiếu](#self-reference-spec) bên dưới
  ("không bao giờ tự-X, luôn dùng toán tử + điểm bất động"). Khép lại
  bất biến mở **R4** của sửa đổi kiến trúc.

Cùng với nhau, các quy tắc rà soát biên niên sử L6 bao phủ va chạm ngữ vực
ở mức văn xuôi, trong khi `AP-036`, `AP-038`, `AP-039`, và `AP-040` bắt giữ
va chạm ngữ vực ở cấp độ hệ thống kiểu và các cấu trúc tự quy chiếu không
có chứng nhân.

## 8. Tự quy chiếu: toán tử + điểm bất động như kỷ luật ở cấp độ kiểu {#self-reference-spec}

> **Khai báo của mục.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> đều nằm trong điểm neo CHL (các định lý điểm bất động phạm trù).
> `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Định lý của quy luật kiến trúc (được vận hành hóa qua
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Nguyên lý vệ sinh diễn đạt là một chuyên biệt hóa của tính khép kín CVE
cho **các cấu trúc tự quy chiếu**, được phát biểu ở CVE-L4 (quy luật
kiến trúc) và vận hành hóa ở CVE-L0 thông qua
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Nguyên lý (CVE-L4).** Với mọi cấu trúc tự quy chiếu $X$ được chấp nhận
> ở CVE-L0, bản sắc của cấu trúc đó không phải là khẳng định trần
> "$X$ là $X$" mà là điểm bất động $\mathrm{Fix}(\mathcal{T}_X)$ của
> một toán tử được đặt tên tường minh $\mathcal{T}_X$ theo một định lý
> điểm bất động được trích dẫn ở CVE-L4.

Phép phân rã CVE:

| Trục | Hiện thực hóa |
|---|---|
| **C** | toán tử $\mathcal{T}_X$ được cho **một cách kiến thiết** — một quy tắc biến đổi tường minh trên đối số |
| **V** | sự tồn tại của điểm bất động được **chứng minh** thông qua một định lý điểm bất động: Banach cho các toán tử co, Tarski–Knaster cho đơn điệu, Adamek cho các hàm tử liên tục trên phạm trù đồng đầy đủ |
| **E** | điểm bất động được **tính toán** — các bước lặp $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ là một chương trình |

Nguyên lý này áp dụng trong mọi miền nơi tự quy chiếu xuất hiện:

| Miền | Dạng tự-X | Vệ sinh diễn đạt |
|---|---|---|
| Toán học | "tập hợp tất cả các tập hợp không chứa chính nó" | toán tử + điểm bất động trong một phạm trù nơi điểm đó tồn tại và là duy nhất |
| Kỹ nghệ phần mềm | mã tự biến đổi | môi trường siêu lập trình an toàn kiểu; trước tiên dựng toán tử biến đổi, sau đó tìm điểm ổn định |
| Hệ thống pháp luật | một hiến pháp tự điều chỉnh việc sửa đổi chính nó | một quy trình sửa đổi hình thức (toán tử) + điểm bất động là bản hiến pháp ổn định sống sót qua các vòng lặp sửa đổi |
| Kiến trúc AI | một quy trình huấn luyện tự biến đổi | toán tử siêu học + điểm bất động là kiến trúc ổn định sống sót qua quá trình siêu huấn luyện |
| Cấu trúc tổ chức | một tổ chức tự tái cấu trúc chính mình | quy trình tái cấu trúc hình thức (toán tử) + điểm bất động là cấu trúc ổn định |

Kỹ thuật vệ sinh diễn đạt là **lối thoát kiến thiết** khỏi họ các định
lý bất khả thi (no-go theorems: Russell, Gödel, Tarski, Lawvere và các
mở rộng của chúng). Các định lý này chỉ ra: trong một hệ thống đầy đủ,
mọi phát biểu dạng "tự-X" đều dẫn đến nghịch lý. Vệ sinh diễn đạt cung
cấp một cách vận hành để làm việc với các cấu trúc tự quy chiếu **mà không**
rơi vào nghịch lý: thay vì "tự-X", hãy dùng một toán tử và điểm bất động
của nó trong một phạm trù thích hợp. Điều này áp dụng không chỉ trong toán
học mà trong bất kỳ miền nào nơi các tương tự của những định lý bất khả
thi này vận hành (hệ thống phần mềm qua lý thuyết khả tính, hệ thống
pháp luật qua các định lý bất khả thi về tự hợp thức hóa toàn phần, v.v.).

Cách đọc vận hành: **ở CVE-L0 (cấp đối tượng), một khẳng định tự quy
chiếu chỉ được chấp nhận khi nó được diễn đạt lại thành điểm bất động
của một toán tử được đặt tên tường minh theo một định lý lớp điểm bất
động ở CVE-L4.** Mọi khai báo `Shape` tự quy chiếu ở CVE-L0 mà thiếu một
`SelfReferenceWitness` tường minh về mặt vận hành là không thể phân biệt
với một cấu trúc nghịch lý Russell; khẳng định trần "X là X" (hoặc các
tương tự ở CVE-L0 của nó — một cog trích dẫn chính mình trong
`composes_with`, một năng lực nhắm vào chính holon của cog đó, một hiến
pháp tự phê chuẩn quy trình sửa đổi chính nó) sẽ kích hoạt
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` ở chế độ strict, `Warning` ở chế độ khác).

Verum vận hành hóa kỷ luật này thông qua hai kiểu hạng nhất và một
phản mẫu chuyên biệt.

### 8.1 Hai kiểu hạng nhất {#8-1-the-two-new-types}

#### Bộ phân loại tính chất phổ quát {#fixpoint-class-universal}

Về mặt phạm trù học, một định lý điểm bất động là khẳng định rằng với một
phạm trù được chọn $\mathcal{C}$ và một lớp tự đồng cấu được chọn
$\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$, mọi
$\mathcal{T} \in \mathcal{E}$ đều có một điểm bất động
$\mathrm{Fix}(\mathcal{T})$ — và, khi áp dụng được, điểm bất động đó
là duy nhất. Do đó, kiểu của các chứng nhân điểm bất động được chỉ mục
hóa bởi bộ ba $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

`FixpointClass` phía Verum
(`core.architecture.types.FixpointClass`, được phản chiếu bởi
`verum_kernel::arch::FixpointClass`) cư trú trực tiếp trong bộ phân loại
phổ quát này: nó là kiểu bản ghi
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
trong đó mỗi thành phần là một enum riêng biệt:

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

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Ba định lý có tên — Banach, Tarski–Knaster, Adamek — được tạo ra bởi
**các hàm dựng thông minh** (smart constructors) nhằm chốt các bộ ba
chuẩn tắc $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Hàm dựng thông minh | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Tính duy nhất |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | duy nhất |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | bảo đảm tồn tại; tính duy nhất có điều kiện |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | duy nhất sai khác một đẳng cấu chuẩn tắc (đại số khởi đầu) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | theo trích dẫn |

Một chứng nhân được dựng một cách thuận tiện bằng cách gọi
`fixpoint_class_banach()` (khớp với
`verum_kernel::arch::FixpointClass::banach()` ở phía nhân),
đồng thời phơi bày phạm trù và lớp tự đồng cấu như các trường hạng nhất
có thể truy vấn thay vì giấu chúng bên trong một thẻ phẳng.

Bộ ba này là **mở**: các định lý có tên khác (biến thể dàn Knaster–Tarski,
điểm bất động Kleene trên dcpo, Brouwer cho tự ánh xạ liên tục của tập
lồi compact, Lefschetz cho ánh xạ tôpô đại số, ...) được chấp nhận thông
qua `fixpoint_class_custom_fixpoint(citation)` mang theo một trích dẫn
`@framework(...)`, liệt kê được qua `verum audit --framework-axioms`.
Khi các định lý điểm bất động mới được thêm vào sổ đăng ký khung của một
dự án, bộ phân loại phổ quát tự mở rộng mà không cần sửa đổi bất kỳ
enum nào.

Tính tương đương hai phía: mọi hàm dựng thông minh và mọi biến thể enum
thành phần đều được kiểm thử chốt bởi `pin_fixpoint_class_four_canonical`
trong `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) đóng gói cặp
toán tử + điểm bất động cùng với lớp điểm bất động được trích dẫn:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // đường dẫn tới cog triển khai T_X
    fixed_point: Text,     // đường dẫn tới cog triển khai Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Chứng nhân nằm trong `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) song hành cùng
`purpose`, `substrate`, `anchoring`, và `e_sense`. Vị từ
`check_self_reference_without_operator` của `AP-040` trong
`crates/verum_kernel/src/arch_anti_pattern.rs` cưỡng chế rằng bất kỳ
cog nào có `Shape` biểu hiện mẫu tự-X đều phải mang một chứng nhân
khác `None`.

### 8.2 Quy tắc phát hiện (AP-040) {#8-2-the-detection-rule-ap-040}

Trong `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(được kiểm thử bởi các kiểm thử đơn vị của nhân và `arch_probe`;
`ctx.self_module_path` hiện chưa được điền bởi `phase_ats_v` hoặc
`verum audit --arch-corpus`), `Shape` của một cog biểu hiện **mẫu tự-X**
khi `self_path` khác rỗng và thỏa mãn ít nhất một trong các điều kiện sau:

1. Đường dẫn module của chính cog (`self_path`) xuất hiện trong
   `composes_with` (biến thể phổ biến nhất).
2. Một mục `Capability.Read` hoặc `Capability.Write` trong `exposes` hoặc
   `requires` nhắm tới một tài nguyên có chuỗi thẻ chứa `self_path`
   (ví dụ `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   từ cog `synarc.governance.constitution`).
3. Một `Capability.CustomCapability(tag)` trong `exposes` hoặc `requires`
   có thẻ chứa `self_path` (ví dụ `synarc:holon/<self>`).

Khi có tự-X, `AP-040` kích hoạt (`Error` ở chế độ strict, `Warning` ở
chế độ khác) trừ khi `Shape.declarations.self_reference` mang theo một
chứng nhân tường minh.

### 8.3 Ví dụ minh họa — một cog sửa đổi hiến pháp {#8-3-worked-example-a-constitution-amendment-cog}

**Không có chứng nhân (kích hoạt AP-040 khi `self_module_path` được cung cấp):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // TỰ THÂN
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // bỏ qua declarations: chế độ strict kích hoạt AP-037/AP-038, và AP-040
    // bác bỏ tự quy chiếu không có chứng nhân khi self_module_path được kiểm tra
)
module synarc.governance.constitution;
```

Cog này tự trích dẫn chính mình trong `composes_with` (hình dạng nghịch
lý Russell: "hiến pháp được cấu thành bởi chính hiến pháp"). Theo
`check_self_reference_without_operator`, chế độ strict bác bỏ khai báo
này ở mức nghiêm trọng `Error`.

**Có chứng nhân (được chấp nhận bởi AP-037, AP-038, và AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // TỰ THÂN, có chứng nhân
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Chứng nhân diễn đạt lại dạng tự-X trần thành: *hiến pháp là điểm bất
động duy nhất của toán tử sửa đổi theo định lý Banach*. `AP-040` chấp
nhận cog vì `self_reference` hiện diện; bất kỳ định lý điểm bất động
tùy chỉnh nào được cung cấp qua `fixpoint_class_custom_fixpoint(citation)`
đều đi kèm với một dấu hiệu `@framework(...)` để
`verum audit --framework-axioms` liệt kê cơ sở được trích dẫn.

### 8.4 Kỷ luật được áp dụng cho các tính năng chuỗi hiện có {#8-4-the-discipline-applied-to-existing-chain-features}

Một số khái niệm cấp chuỗi (chain-level) trông giống tự quy chiếu được
diễn đạt thành toán tử + điểm bất động. Các đường dẫn bên dưới đặt tên
các module trong dự án **chuỗi**, không nằm trong cây trình biên dịch /
thư viện chuẩn Verum — không có đường dẫn nào phân giải dưới `core/` hay
`crates/`, và chúng là các ví dụ minh họa bên ngoài:

| Khái niệm | Toán tử | Điểm bất động | Lớp |
|---|---|---|---|
| Luân chuyển tập trình xác thực (§A2.6) | `synarc.consensus.rotation_operator` | tập trình xác thực đang hoạt động | `fixpoint_class_tarski()` (đơn điệu trên dàn có trọng số cổ phần) |
| Tính được bảo vệ đồng quy nạp holon (§L6) | `synarc.cognition.holon_operator` | holon tự tương đồng ở độ sâu N | `fixpoint_class_adamek()` (hàm tử liên tục trên đồng đại số) |
| Diễn đạt chuẩn tắc Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | dạng chuẩn tắc duy nhất | `fixpoint_class_banach()` (toán tử co trên metric Bures) |
| Tự áp dụng gói kiểm toán (§L4) | `chain.audit.self_audit` | cog kiểm toán trạng thái `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Mỗi trường hợp trên đều là một tự quy chiếu hợp lệ vì cog khai báo tường
minh toán tử và điểm bất động. `AP-040` bắt giữ các cog biểu hiện tự
quy chiếu mà không khai báo chứng nhân.

## 9. Kỷ luật trong thực tiễn — một ví dụ rà soát biên niên sử {#8-the-discipline-applied-a-real-example}

Một ví dụ ngắn minh họa việc rà soát L6 trên văn xuôi biên niên sử.
Giả sử một ghi chú biên niên sử kiểm toán chứa nội dung:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Khi rà soát theo Lệnh cấm 3, hệ thống gắn cờ *phổ quát hóa thiếu nền
tảng* — trên những kịch bản nào? Toàn bộ các kịch bản khả dĩ, bộ kiểm
thử mặc định năm mục, hay các cặp tùy chỉnh?

Viết lại với phạm vi tường minh:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Phát biểu đã giới hạn phạm vi nêu đích danh mục nhập và nhánh phán quyết
cụ thể để kiểm toán viên có thể xác minh trực tiếp khẳng định đó đối
chiếu với `target/audit-reports/counterfactual.json`.

## 10. Tham chiếu chéo {#9-cross-references}

Các dấu hiệu quan hệ theo quy ước được giới thiệu tại
[ba trục §5](./three-axes.md#5-cross-references):

- *frame:* [Tổng quan CVE](./overview.md) — quy luật kiến trúc CVE phổ quát
  (trang này vận hành hóa L6).
- *frame:* [Ba trục](./three-axes.md) — các trục C/V/E mà trang này kiểm
  toán quá trình tự áp dụng ở L6.
- *frame:* [Bảy lớp](./seven-layers.md) — vị trí của L6 trong sự phân tầng.
- *operationalisation:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  và [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — các đối ứng trong hệ thống kiểu cho va chạm ngữ vực.
- *operationalisation:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — tự công bố nền tảng (xem
  [tổng quan §4.1](./overview.md#substrate-disclosure)).
- *operationalisation:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — ranh giới neo hình thức (xem
  [tổng quan §4.2](./overview.md#anchoring-disclosure)).
- *operationalisation:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — kỷ luật toán tử + điểm bất động cho tự quy chiếu (xem
  [§8 ở trên](#self-reference-spec)).
- *operationalisation:* [Giao thức kiểm toán](../audit-protocol.md)
  — trình chạy cổng kiểm tra và phạm vi chẩn đoán của `--bundle`.
