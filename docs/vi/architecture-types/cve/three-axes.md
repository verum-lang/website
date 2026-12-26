---
sidebar_position: 2
title: "CVE — ba trục (C / V / E)"
description: "Kiến tạo / Kiểm chứng / Thực thi: ba chiều độc lập mà các tổ hợp của chúng tạo nên hệ phân loại bảy ký hiệu CVE."
slug: "/vi/docs/architecture-types/cve/three-axes"
locale: "vi"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — ba trục (C / V / E) {#cve-three-axes-c-v-e}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Định nghĩa (định nghĩa ba trục; không phải một
định lý cần chứng minh). Phần chứng minh tính độc lập ở §4 là `[T]`
Định lý (tồn tại một chứng nhân cho mọi ô của bảng chân trị).

Khung Kiến tạo / Kiểm chứng / Thực thi (Constructive / Verifiable /
Executable) đứng vững hay sụp đổ phụ thuộc vào **tính độc lập** của
ba trục. Nếu bất kỳ trục nào suy dẫn được từ một trục khác, khung
chuẩn sẽ suy biến thành lưới hai chiều; tương ứng, bảy trạng thái
chuẩn tắc sẽ sụp xuống còn bốn. Do đó, tính độc lập không phải yếu tố
thẩm mỹ — đó là tính chất cấu trúc giúp khung chuẩn có khả năng chịu tải.

Trang này trình bày chính xác từng trục, đưa ra ví dụ trên toàn bộ
phổ có mặt/bán phần/vắng mặt, và chứng minh tính độc lập bằng cách
chỉ ra các tạo tác tại mọi tổ hợp có nghĩa.

## 1. Trục 1 — Kiến tạo (C) {#1-axis-1-constructive-c}

Một khẳng định mang tính **kiến tạo** khi tồn tại một thủ tục tạo ra
một chứng nhân — một giá trị, một hạng thức chứng minh, một đối tượng
tính toán — mà ngôn ngữ có thể thao tác như một thực thể hạng nhất.

### 1.1 Phạm vi của tính kiến tạo {#1-1-range-of-constructiveness}

| Chế độ | Ý nghĩa | Bề mặt Verum |
|------|---------|---------------|
| **Có mặt (Present)** | Bộ kiến tạo được hiện thực hóa; chứng nhân tính toán được. | `fn id<T>(x: T) -> T { x }` — hàm đồng nhất đa hình là một bộ kiến tạo. |
| **Bán phần (Partial)** | Bộ kiến tạo đã được phát biểu; kiểu chứng nhân tồn tại nhưng chưa chỉ ra được phần tử nào thuộc về nó. | `type Halts is (Program);` (không có bộ kiến tạo) |
| **Vắng mặt (Absent)** | Không có bộ kiến tạo, dù chỉ là bán phần; khẳng định thuần túy mang tính mô tả. | "Bài toán này rất khó." |

### 1.2 Tại sao tính kiến tạo lại quan trọng {#1-2-why-constructiveness-matters}

Một định lý được chứng minh bằng phản chứng cổ điển mà không chỉ ra
chứng nhân thì *đúng* nhưng *không mang tính kiến tạo*. Trong ngữ cảnh
kiểm chứng, sự phân biệt này có hệ quả thực tế:

- Một chứng minh kiến tạo cho `∃ x. P(x)` cho phép chương trình *sử dụng*
  chứng nhân — trích xuất nó, đóng gói phát hành và chạy nó.
- Một chứng minh phi kiến tạo chỉ báo cho chương trình biết chứng nhân
  tồn tại nhưng không cung cấp cách nào để thu được nó.

Thiết kế của `verum extract` + trích xuất chương trình của Verum dựa trên
tính kiến tạo (`verum extract` hiện phát ra các khung mã nguồn theo từng đích —
`.vr`, `.ml`, `.lean`, `.v` — từ các thuộc tính `@extract` / `@extract_witness` /
`@extract_contract` thay vì thực hiện trích xuất hạng thức chứng minh đã
tinh chế đầy đủ). Một `[T]` Định lý chỉ có nội dung chứng minh cổ điển
vẫn ở mức siêu lý thuyết thay vì quy giản thành mã chạy được.

### 1.3 Tính kiến tạo so với tính liên quan chứng minh {#1-3-constructiveness-vs-proof-relevance}

Tính kiến tạo *không* đồng nhất với kỷ luật mệnh đề-như-kiểu
(propositions-as-types) về tính liên quan chứng minh (proof relevance).
Một chứng minh có liên quan chứng minh vẫn có thể mang tính cổ điển
(sử dụng LEM ở bên trong); một chứng minh kiến tạo có thể không liên
quan chứng minh (được xây dựng trong `Prop` thay vì `Set`/`Type`).

Verum duy trì độc lập cả hai sự phân biệt này:

- Tính kiến tạo nằm trên trục C.
- Tính liên quan chứng minh nằm trong kỷ luật tầng vũ trụ (`Type vs Prop`).

Hai trục tương tác tại thời điểm trích xuất: chứng minh kiến tạo +
liên quan trích xuất sạch sẽ; chứng minh phi kiến tạo + không liên quan
không trích xuất được gì cả. Tham khảo
[kiểm chứng → trích xuất chương trình](../../verification/program-extraction.md)
để xem ma trận trích xuất đầy đủ.

## 2. Trục 2 — Kiểm chứng được (V) {#2-axis-2-verifiable-v}

Một khẳng định là **kiểm chứng được** khi tồn tại một thủ tục hữu hiệu
— trình kiểm tra kiểu, nhân chứng minh, phát lại chứng chỉ chứng minh,
thủ tục quyết định — sao cho khi nhận một chứng nhân ứng viên, thủ tục
đó quyết định được liệu nó có thỏa mãn khẳng định hay không.

### 2.1 Phạm vi của tính kiểm chứng được {#2-1-range-of-verifiability}

| Chế độ | Ý nghĩa | Bề mặt Verum |
|------|---------|---------------|
| **Có mặt (Present)** | Phép kiểm tra thuật toán, thời gian bị chặn. | `Int { self > 0 }` — bộ máy kiểm chứng tự động quyết định các thể hiện. |
| **Có điều kiện (Conditional)** | Chỉ hữu hiệu dưới các giả thiết đã nêu. | "Dừng trên các đầu vào có kết thúc" — phép kiểm tra có điều kiện. |
| **Bên ngoài (External)** | Phép kiểm tra được ủy thác cho một cơ sở tin cậy bên ngoài. | `[P]` Định đề trích dẫn một định lý đã công bố. |
| **Vắng mặt (Absent)** | Không có phép kiểm tra, dù chỉ là bán phần. | Một khẳng định được tuyên bố mà không có thủ tục. |

### 2.2 Tính kiểm chứng được là nền tảng kiểm toán {#2-2-verifiability-is-the-audit-substrate}

Tính kiểm chứng được rất quan trọng vì quá trình *kiểm toán* một khẳng
định phụ thuộc vào việc chạy lại trình kiểm chứng. Một khẳng định có
tính kiến tạo nhưng không kiểm chứng được thì *hữu ích* (chứng nhân tồn
tại) nhưng *không thể kiểm toán* — không bên thứ ba nào có thể xác nhận
nó nếu không tự suy dẫn lại chứng nhân.

Đây là lý do trạng thái `[T]` Định lý của Verum đòi hỏi cả C và V:
định lý phải chứng minh được một cách kiến tạo *và* chứng minh đó phải
kiểm tra lại được bằng một thủ tục — điển hình là nhân tin cậy phát
lại chứng chỉ chứng minh.

### 2.3 Hệ thống phân cấp trình kiểm chứng {#2-3-the-verifier-hierarchy}

Thang đo `VerifyStrategy` của Verum trong `core.architecture.types`
(chín chiến lược được sắp thứ tự nghiêm ngặt; xem
[kiểm chứng → kiểm chứng dần dần](../../verification/gradual-verification.md)
để biết toàn bộ thang ngữ pháp `@verify(...)`) chính xác là một hệ
thống phân cấp của V:

- `runtime` — tính kiểm chứng được là "khẳng định chạy tại thời điểm
  thực thi"; mức V yếu nhất.
- `static` — các phép kiểm tra mức luồng dữ liệu; chỉ ở mức kiểu.
- `fast` — giải quyết tự động có giới hạn.
- `formal` — giải quyết tự động đầy đủ; mức V điển hình cho mã phát hành.
- `proof` — chứng minh chiến thuật được kiểm tra bởi nhân.
- `thorough` / `reliable` / `certified` / `synthesize` —
  các mức V mạnh dần (với `certified` bổ sung thêm việc hiện thực hóa
  chứng chỉ và kiểm tra lại bằng nhân).

*Mức V mạnh nhất* của một khẳng định là chiến lược mạnh nhất chấp nhận
nó. Verum ghi nhận chiến lược mạnh nhất cho từng tạo tác — một khẳng
định đạt mức `formal` sẽ được ghi nhận như vậy, không bị âm thầm hạ
xuống `runtime`.

## 3. Trục 3 — Thực thi được (E) {#3-axis-3-executable-e}

Một khẳng định là **thực thi được** khi bộ kiến tạo quy giản về mã
máy chạy được — mã byte, mã máy gốc, nhân GPU — mà không làm mất đi
tính chất mà khẳng định đó tuyên bố.

### 3.0 Ba nghĩa của tính thực thi được {#three-senses}

Thuật ngữ "thực thi được" trong cách dùng thông thường mang nhiều nghĩa
khác nhau về mặt vận hành. Đánh đồng chúng là nguồn gốc điển hình của
những phán đoán mơ hồ che lấp trạng thái thực của một tạo tác. Trục
CVE-E dựa trên **một** trong các nghĩa này và phải phân biệt rõ nó với
các nghĩa lân cận. Kiểu liệt kê `ExecutabilitySense` của Verum
(`core.architecture.types.ExecutabilitySense`) phơi bày cả ba;
chốt kiểm định tính đúng đắn `executability_sense_canonical_unique`
(`core/architecture/types.vr`) cưỡng chế rằng chỉ có đúng một trong số
đó (`StructuralReadiness`) làm neo cho CVE-E.

| Nghĩa | Ý nghĩa vận hành | Có là chuẩn tắc cho CVE-E không? |
|-------|---------------------|----------------------|
| **`StructuralReadiness`** | Tạo tác thừa nhận một biểu diễn hoạt động có thể triển khai trong bất kỳ môi trường nào thuộc lớp đã khai báo. Tính sẵn sàng như một **thuộc tính của tạo tác**, không phải sự kiện đang thực thi ở hiện tại. | Có — ĐÂY CHÍNH LÀ nội dung của trục E. |
| **`CurrentExecution`** | Tạo tác, tại thời điểm này, đang chạy trong môi trường vận hành thực tế: chương trình thực thi trên sản phẩm, đạo luật được áp dụng tại tòa, mô hình đang phục vụ yêu cầu. | Mạnh hơn; đặc trưng cho độ chín L0 đầy đủ (`[T]` Định lý theo nghĩa của [bảy ký hiệu](./seven-symbols.md)), nhưng KHÔNG phải trục E. |
| **`PostFactumChronicle`** | Lịch sử tích lũy các lần thực thi trong quá khứ: nhật ký thực thi, dấu vết lịch sử của tạo tác. | Tư liệu cho biên niên sử phản mong manh (xem [tổng quan §1.2 ba sự xói mòn](./overview.md#three-erosions) và [biên niên sử sửa đổi kiến trúc](./architectural-revisions.md)), KHÔNG phải trục E. |

**Các sự đánh đồng điển hình.** *"Tạo tác này thực thi được vì nó đã từng
chạy"* (nghĩa thứ ba chiếm chỗ nghĩa thứ nhất); *"tạo tác này thực thi
được vì ngay lúc này nó đang chạy"* (nghĩa thứ hai chiếm chỗ nghĩa thứ
nhất, dù việc đang chạy hiện tại không đồng nghĩa với sự sẵn sàng về mặt
cấu trúc để triển khai mới); *"tạo tác này thực thi được vì về nguyên tắc
nó có thể chạy"* — mà không có xác nhận về sự sẵn sàng cấu trúc — chỉ là
lời nói tu từ rỗng nội dung.

Cuộc kiểm toán CVE đối với trục E luôn kiểm tra nghĩa **thứ nhất**:
từ mô tả của tạo tác có thể xây dựng hoặc triển khai một biểu diễn hoạt
động trong một môi trường phù hợp mà không cần viện tới các tài nguyên
bên ngoài không thể kiểm chứng. Đó chính là "biểu diễn hoạt động" trong
phát biểu chuẩn tắc.

Tính chuẩn tắc này mang tính chịu tải: một `[T]` Định lý đòi hỏi
**sự sẵn sàng cấu trúc**, không phải "đang chạy hôm nay" hay "đã chạy
hôm qua". Viện dẫn lần chạy trong quá khứ làm bằng chứng cho E là điểm
khởi phát điển hình cho va chạm ngữ vực
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
— một cuộc kiểm toán đọc thấy "thực thi được" trong khi tạo tác không thể
triển khai lại.

Hàm trợ giúp của Verum `executability_sense_is_canonical_e` (phản chiếu
phương thức nhân `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) xác nhận rằng
trong ba bộ kiến tạo của nó chỉ có `StructuralReadiness` là E chuẩn tắc:

| Bộ kiến tạo              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Phía Verum — khai báo tường minh nghĩa khi cần thiết
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Phạm vi của tính thực thi được {#3-1-range-of-executability}

| Chế độ | Ý nghĩa | Bề mặt Verum |
|------|---------|---------------|
| **Có mặt (Present)** | Bộ kiến tạo trích xuất ra một tạo tác chạy được với tốc độ gốc (ngang hàng C gốc). | Một hàm `@verify(formal)` với `@extract(verum)`. |
| **Tầm thường (Trivial)** | Tính thực thi không đặt thành vấn đề; khẳng định là một định nghĩa hoặc ranh giới. | Khai báo `type X is …;`. |
| **Vắng mặt (Absent)** | Bộ kiến tạo tồn tại trong siêu lý thuyết nhưng không quy giản về mã chạy được. | Nhiều định lý toán học cổ điển có chứng minh sử dụng tiên đề chọn (AC). |

### 3.2 Tính thực thi được đưa kiểm chứng vào thực tế vận hành {#3-2-executability-lands-verification}

Tính thực thi được là thứ khiến việc kiểm chứng *đáp xuống môi trường
vận hành*. Một chứng chỉ chứng minh không quy giản được về mã thực thi
sẽ nằm mãi trong kho chứng minh mà không bao giờ tác động tới chương
trình đang chạy. Verum chủ động ưu tiên các chứng minh dương trên cả
C, V và E vì đó là những thứ thực sự được đưa vào sản phẩm.

Đây cũng là lý do [đường ống trích xuất chương
trình](../../verification/program-extraction.md) của Verum là một phân
hệ hạng nhất chứ không phải tính năng phụ: quá trình trích xuất được thiết kế
để vận hành hóa trục E (với `verum extract` hiện phát ra các khung mã nguồn
theo từng đích `.vr`, `.ml`, `.lean`, và `.v` từ các thuộc tính `@extract`,
trong khi hạ bậc hạng thức chứng minh đã tinh chế đầy đủ vẫn tách biệt).

### 3.3 Tính thực thi được so với hiệu năng {#3-3-executability-vs-efficiency}

Tính thực thi được mang tính nhị phân (chương trình có chạy không? có/không).
Hiệu năng là một chiều trực giao — một chương trình chậm vẫn là E-dương.
Verum theo dõi hiệu năng như một mối quan tâm tách biệt thông qua các cổng
[kiểm chứng → hiệu năng](../../verification/performance.md).

## 4. Chứng minh tính độc lập {#4-demonstrating-the-independence}

Tính độc lập của ba trục được chứng minh bằng cách chỉ ra các tạo tác
tại mọi tổ hợp đáng quan tâm.

| C | V | E | Ký hiệu | Ví dụ thực tế |
|---|---|---|-------|--------------------|
| có mặt | có mặt | có mặt | `[T]` Định lý | Một hàm `@verify(certified)` có trích xuất. |
| có mặt | tầm thường | có mặt | `[D]` Định nghĩa | `type DatabaseUrl is Text { … };`. |
| có đ.k. | có đ.k. | có đ.k. | `[C]` Có điều kiện | Một kết quả của nhân chỉ đúng trên các máy chủ POSIX. |
| có mặt | bên ngoài | có mặt | `[P]` Định đề | Cận dưới Joux 2009, được trích dẫn nhưng không nội hóa. |
| bán phần | vắng mặt | vắng mặt | `[H]` Giả thuyết | Một ý tưởng thiết kế chưa chứng minh kèm thuộc tính `@plan(...)`. |
| vắng mặt | vắng mặt | vắng mặt | `[I]` Diễn giải | Đoạn văn xuôi thuần túy đang chờ hiện thực hóa. |
| có mặt | có mặt | vắng mặt | (hiếm) | Chứng minh trên giấy được công bố trong kho mà không có trích xuất. |
| vắng mặt | có mặt | có mặt | (hiếm) | Một phép kiểm tra tính toán được nhưng không có chứng nhân — ví dụ: một khẳng định thời gian chạy. |
| có mặt | vắng mặt | có mặt | (hiếm) | Mã chạy được nhưng không có đặc tả — điển hình kiểu "TODO: chứng minh sau". |

Các hàng "(hiếm)" là có thật nhưng không phổ biến. Bảy ký hiệu chuẩn
tắc bao phủ các tổ hợp hữu hiệu *thường gặp*; các tổ hợp hiếm vẫn tồn tại
trong thực tế nhưng thường dịch chuyển về một trong bảy ký hiệu chuẩn tắc
trong vòng đời của dự án.

Phép thử đơn giản cho tính độc lập: *hãy chỉ ra hai tạo tác đồng nhất
trên hai trục và khác nhau trên trục thứ ba.* Cả ba trục đều cho phép điều
này, nên cả ba đều độc lập.

## 5. Tham chiếu chéo {#5-cross-references}

Mỗi tham chiếu chéo mang một **nhãn quan hệ** in nghiêng:
*khung chuẩn (frame)* (phát biểu chuẩn tắc mà trang này chuyên biệt hóa),
*chuyên biệt hóa (specialisation)* (một trường hợp cụ thể hơn của nội dung trang này),
*tinh chỉnh (refinement)* (bổ sung chi tiết mà không thay đổi phạm vi),
*hiện thực hóa cụ thể (instantiation)* (ứng dụng cụ thể nội dung trang này),
*vận hành hóa (operationalisation)* (cơ giới hóa nội dung trang này), hoặc
*chốt kiểm định (pin)* (kiểm thử bất biến liên phía).

- *khung chuẩn:* [Tổng quan CVE](./overview.md) — quy luật kiến trúc CVE
  phổ quát, bao gồm
  [công bố nền tảng nhận thức](./overview.md#substrate-disclosure)
  và [ranh giới neo hình thức](./overview.md#anchoring-disclosure).
- *chuyên biệt hóa:* [Bảy cấu hình](./seven-configurations.md)
  — bảng chân trị trên C/V/E sinh ra bảy ô hữu hiệu.
- *chuyên biệt hóa:* [Bảy ký hiệu chuẩn tắc](./seven-symbols.md)
  — hệ phân loại ký hiệu từ các trục C/V/E.
- *tinh chỉnh:* [Bảy tầng](./seven-layers.md) — sự áp dụng phân tầng của
  cùng ba trục đó.
- *tinh chỉnh:* [Vệ sinh diễn đạt](./articulation-hygiene.md)
  — tự áp dụng CVE-L6 + các phản mẫu dải CVE-AH.
- *khung chuẩn:* [Biên niên sử sửa đổi kiến trúc](./architectural-revisions.md)
  — biên niên sử L4 chi phối sự tiến hóa của chính các trục.
- *vận hành hóa:* [Kiểu nguyên thủy Lifecycle](../primitives/lifecycle.md)
  — kiểu nguyên thủy ATS-V mang bảy ký hiệu.
- *vận hành hóa:* [Giao thức kiểm toán](../audit-protocol.md)
  — chấm dứt thông qua `Purpose` đã khai báo
  (xem [tổng quan §4.3](./overview.md#purpose-disclosure)).
