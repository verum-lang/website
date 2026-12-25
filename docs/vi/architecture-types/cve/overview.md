---
sidebar_position: 1
title: "CVE — Kiến tạo / Kiểm chứng / Thực thi"
description: "Khung chuẩn đúng đắn phổ quát mà Verum áp dụng cho mọi mệnh đề: kiểu, định lý, hình thái kiến trúc và chứng minh như nhau."
slug: "/vi/docs/architecture-types/cve"
locale: "vi"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Kiến tạo / Kiểm chứng / Thực thi {#cve-constructive-verifiable-executable}

## Tự áp dụng CVE cho tài liệu {#document-cve-declarations}

Trang này tự thân là một tạo tác CVE-L0 chịu sự chi phối của chính
kỷ luật mà nó mô tả. Theo [§4.3 chấm dứt kiểm toán](#purpose-disclosure),
trang này khai báo rõ ràng mục đích và các ngưỡng của mình để quá
trình tự kiểm toán của chính nó có thể kết thúc:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // mọi khái niệm đều được định nghĩa tường minh
        v_min: CveThresholdV.NamedCertification, // vượt qua các cổng dựng và kiểm định trang web
        e_min: CveThresholdE.StructurallyReady,  // trang sẵn sàng đọc và triển khai trên trang web
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Định đề của quy luật kiến trúc CVE
(trang này **phát biểu** quy luật; quy luật được **áp dụng** bởi các
trang tiếp theo và được vận hành hóa bởi
[dải CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**onstructive (Kiến tạo) / **V**erifiable (Kiểm chứng) /
**E**xecutable (Thực thi) — là khung chuẩn đúng đắn phổ quát mà
Verum áp dụng cho mọi mệnh đề mà hệ thống có thể mang theo. Đây
không phải là một tính năng riêng lẻ của Verum; đó là một
*siêu kỷ luật* mà ngôn ngữ tiếp nhận, tự áp dụng đệ quy lên chính
mình, và dùng để biểu diễn ranh giới tin cậy của mọi tạo tác dưới
một dạng duy nhất có thể đọc được bằng máy.

Trực giác dẫn đường là điều này: bất kỳ khẳng định nào đáng để
đưa ra đều đáng để đặt ba câu hỏi sau.

1. **Có bộ kiến tạo không?** — có thủ tục nào tạo ra một thể hiện
   của thứ đang được khẳng định (một chứng nhân, một hạng thức
   chứng minh, một giá trị) không?
2. **Có phép kiểm tra không?** — có thủ tục hữu hiệu nào, khi nhận
   một ứng viên, quyết định được liệu nó có thực sự là một thể
   hiện hay không?
3. **Nó có thực thi được không?** — bộ kiến tạo có quy giản về mã
   máy chạy được hay chỉ dừng lại ở một tạo tác trên giấy?

Ba câu hỏi tạo thành ba trục trực giao. Các tổ hợp khác nhau tạo
ra những trạng thái khác nhau về chất, được nắm bắt bởi
[bảy ký hiệu CVE chuẩn tắc](./seven-symbols.md).

## 1. Tại sao cần một khung chuẩn phổ quát? {#1-why-a-universal-frame}

Các đội ngũ kỹ thuật thường xuyên dùng những thuật ngữ tùy tiện —
"đây là bản nháp", "chúng ta sẽ kiểm chứng sau", "nó chạy được
nhưng chưa được chứng minh", "nó là một stub" — mà không có ánh xạ
chính xác từ văn xuôi sang trạng thái có thể kiểm tra bằng máy.
Chi phí của sự lỏng lẻo này tích tụ theo thời gian:

- Một hàm "bản nháp" có thể bị gọi từ mã sản phẩm mà không ai nhận
  ra chuỗi phụ thuộc.
- Một định lý "stub" có thể trở thành nền tảng của một khẳng định
  kiểm toán mà không ai hay biết phép kiểm toán đó quy giản về một
  tham chiếu vòng tròn.
- Một kiểu "đã lỗi thời" có thể được tham chiếu từ một ranh giới
  "đã kiểm chứng" mà không tạo ra chẩn đoán rõ ràng — trình kiểm
  chứng nhìn thấy kiểu đó, không thấy trạng thái lỗi thời, và vẫn
  ký xác nhận khẳng định.

CVE loại bỏ sự lỏng lẻo này bằng cách gán cho mỗi tạo tác một
trạng thái chuẩn tắc duy nhất rút từ một tập từ vựng hữu hạn và
đầy đủ. Không có chuyện "hơi được kiểm chứng" hay "gần như là
định lý". Mọi tạo tác nằm trong đúng một cấu hình CVE, được hiển
thị bằng đúng một ký hiệu CVE, và ký hiệu đó là một phần giao diện
quan sát được từ bên ngoài của tạo tác.

### 1.1 Kỹ nghệ tri thức như đối tượng nghiên cứu {#knowledge-engineering}

CVE nhắm tới một lớp tạo tác rộng hơn bất kỳ chuyên ngành đơn lẻ
nào: các lý thuyết và định lý toán học, mô hình và dự báo vật lý,
hệ thống phần mềm và đặc tả, mạng nơ-ron và quá trình huấn luyện
chúng, văn bản quy phạm pháp luật và việc áp dụng chúng, các tiêu
chuẩn và giao thức, khóa học và chương trình đào tạo, cơ cấu tổ
chức, và **bất kỳ tạo tác nào khác trong đó tri thức được biểu đạt
để sử dụng**. Lớp đối tượng này là mở: khi những lĩnh vực mới xuất
hiện — luật pháp lập trình được, khoa học có thể kiểm tra bằng máy,
hệ sinh thái tác tử tự trị, hạ tầng bền vững văn minh — mỗi lĩnh
vực đều đòi hỏi cùng một kỷ luật kiến trúc. CVE là quy luật kiến
trúc phổ quát áp dụng xuyên suốt tất cả các lĩnh vực đó.

### 1.2 Ba sự xói mòn mà một hệ thống tri thức phải vượt qua {#three-erosions}

Mọi hệ thống tri thức ở tầng CVE-L5 (cấp kho tri thức) có mục đích
khai báo vượt quá một thế hệ đều trải qua ba loại xói mòn. Khung
CVE ở tầng CVE-L4 bảo vệ đồng thời trước cả ba khi được áp dụng
xuyên suốt từ CVE-L0 đến CVE-L6:

1. **Xói mòn từ vựng.** Thuật ngữ trôi dạt về nghĩa. Điều được
   đọc chính xác tại thời điểm biên soạn trở nên mơ hồ, đa nghĩa
   hoặc không còn áp dụng được nhiều thập kỷ sau đó. Điều này
   ảnh hưởng đến các định lý toán học (thay đổi quy ước siêu toán
   học), văn bản pháp luật (tiến hóa học thuyết pháp lý), giao diện
   phần mềm (bất tương thích phiên bản), mô hình khoa học (thay
   đổi hệ hình).

2. **Xói mòn công cụ.** Các hệ thống kiểm chứng, mô hình tính toán,
   thiết bị đo lường, ngôn ngữ lập trình kế tiếp nhau ra đời. Một
   chứng minh trong hệ thống này, khi chuỗi công cụ thay đổi, đòi
   hỏi phải suy dẫn lại. Một chương trình biên dịch cho định dạng
   này đòi hỏi phải chuyển cổng; một phép đo thực hiện bằng thiết
   bị này đòi hỏi phải hiệu chuẩn lại trên thế hệ tiếp theo. Một
   hệ thống tri thức gắn chặt với các hiện thực hóa cụ thể sẽ tách
   rời khỏi môi trường thực thi của nó.

3. **Xói mòn thanh ghi diễn ngôn.** Nếu thiếu một tiêu chí tường
   minh, ranh giới giữa khẳng định hình thức, nguyên lý phương
   pháp luận, quan sát mô tả và điệu bộ tu từ sẽ bị xóa nhòa. Hệ
   thống tri thức lấp đầy bởi những khẳng định có trạng thái không
   thể phân biệt: cái gì kiểm tra được, cái gì được chấp nhận bằng
   niềm tin, cái gì thực thi được, cái gì chỉ là phụ họa tu từ?

Tính khép kín ba trục của CVE — chứng nhân kiến tạo (chống lại các
khẳng định vô căn cứ), phép kiểm tra kiểm chứng được (chống lại các
khẳng định bất khả minh định), biểu diễn thực thi được (chống lại
các khẳng định thuần túy bằng lời) — đánh bại đồng thời cả ba sự
xói mòn. Mọi kho tri thức CVE-L5 được xây dựng khép kín theo CVE
đều sống sót qua nhiều thế hệ thay đổi công cụ; mọi kho tri thức
CVE-L5 không khép kín theo CVE đều bị xói mòn hòa tan với tốc độ
tỷ lệ thuận với các trục bị thiếu.

### 1.3 Nguyên lý trong một câu {#cve-principle}

Mọi tạo tác tri thức $A$ — định lý, mô hình lý thuyết, chương
trình, đạo luật, giao thức, kiến trúc mạng nơ-ron, mô phỏng, đặc
tả, chương trình giáo dục, cơ cấu tổ chức — phải đồng thời thỏa
mãn ba trục:

1. **Tính kiến tạo (C).** $A$ có một chứng nhân kiến tạo tường
   minh: một đối tượng cụ thể hiện thực hóa $A$, hoặc một thủ tục
   hình thức tạo ra đối tượng đó.
2. **Tính kiểm chứng (V).** $A$ có một phép kiểm tra hình thức đối
   với các thuộc tính đã khai báo, thực thi được một cách cơ học —
   có thể là một chứng minh trong hệ thống kiểm chứng, một bộ kiểm
   thử có độ bao phủ nêu rõ, sự tuân thủ hợp đồng hình thức, hoặc
   việc vượt qua một giao thức chứng nhận đã quy định.
3. **Tính thực thi (E).** $A$ có một biểu diễn vận hành được theo
   nghĩa **sẵn sàng về mặt cấu trúc để thực thi**: một chương trình
   triển khai được trong môi trường phù hợp; một hàm tử tác động
   giữa các phạm trù; một giao thức triển khai được giữa các bên;
   một chỉ thị cho bộ thực thi; một đạo luật có thủ tục áp dụng;
   một mô hình đã huấn luyện sẵn sàng nhận đầu vào; một kịch bản
   mô phỏng. Sự sẵn sàng như một thuộc tính của tạo tác, phân biệt
   với sự kiện thực thi hiện thời và với biên niên sử hậu kiểm của
   lần thực thi quá khứ — xem
   [ba nghĩa của E](./three-axes.md#three-senses).

Sự vi phạm bất kỳ một trục nào **tương đối với mục đích khai báo
của tạo tác** (xem [chấm dứt kiểm toán](#purpose-disclosure)) khiến
$A$ bị coi là khiếm khuyết và kích hoạt một trong ba hành động: bổ
sung thành phần còn thiếu, hạ bậc trạng thái, xóa bỏ. CVE mang tính
**kiến trúc**, không đặc thù theo chuyên ngành: nó không được suy
dẫn từ bên trong một lĩnh vực đơn lẻ nào, mà được **chọn** làm
quy luật xây dựng. Lý do biện minh mang tính vận hành — khi được
áp dụng nhất quán, CVE bảo vệ bất kỳ hệ thống tri thức nào khỏi ba
sự xói mòn ở §1.2, bảo đảm tính tương thích với sự tiến hóa của
chuỗi công cụ, và nâng đỡ tính bền vững.

CVE là **một** quy luật kiến trúc khả dĩ của kỹ nghệ tri thức,
không phải quy luật duy nhất có thể hình dung. Các phép phân hoạch
ba phần thay thế khác đều có thể tưởng tượng được và có thể hợp lý
dưới những mục tiêu khác nhau. Lợi thế của CVE là tính khép kín
vận hành trên ba trục được chọn sao cho chúng bao phủ trọn chu
trình từ kiến tạo tạo tác qua kiểm chứng đến sử dụng thực thi.
Chấp nhận CVE là chấp nhận nó vì những thuộc tính này, không phải
như giáo điều. Công khai nền tảng nhận thức (xem §4.1 bên dưới) là
một phần của sự trung thực vận hành đó.

## 2. Chi tiết ba trục {#2-the-three-axes-in-detail}

### 2.1 Kiến tạo (C) {#2-1-constructive-c}

Một khẳng định là **kiến tạo** khi tồn tại một thủ tục tạo ra một
thể hiện — một giá trị, một hạng thức chứng minh, một chứng nhân —
mà hệ thống có thể thao tác như một đối tượng hạng nhất.

| Chế độ | Ý nghĩa | Ví dụ |
|---|---|---|
| **Hiện diện** | Một bộ kiến tạo được hiện thực hóa trong ngôn ngữ; chứng nhân tính toán được. | `fn id<T>(x: T) -> T { x }` — bộ kiến tạo cho hàm đồng nhất đa hình. |
| **Một phần** | Một bộ kiến tạo được *phát biểu* nhưng chưa hiện thực hóa; kiểu chứng nhân tồn tại nhưng chưa chỉ ra được phần tử cư trú. | `type Halts is (Program);` được khai báo mà không có bộ sinh chứng nhân kiến tạo. |
| **Vắng mặt** | Không có bộ kiến tạo, kể cả một phần; khẳng định thuần túy mang tính mô tả. | "X là một bài toán khó." |

Tính kiến tạo không phải nhị phân; đó là khẳng định rằng bạn có
thể *trao cho ai đó* một thể hiện. Một định lý được chứng minh bằng
phản chứng cổ điển mà không có kiến tạo chứng nhân thì *kém* kiến
tạo hơn một định lý được chứng minh bằng cách trưng ra chứng nhân
— ngay cả khi cả hai đều đúng như nhau.

### 2.2 Kiểm chứng (V) {#2-2-verifiable-v}

Một khẳng định là **kiểm chứng được** khi tồn tại một thủ tục hữu
hiệu (thủ tục quyết định, bộ kiểm tra kiểu, bộ tái kiểm tra nhân,
hoặc phát lại chứng chỉ chứng minh) mà khi nhận một chứng nhân ứng
viên, nó quyết định được liệu chứng nhân đó có thỏa mãn khẳng định
hay không.

| Chế độ | Ý nghĩa | Ví dụ |
|---|---|---|
| **Hiện diện** | Hệ thống mang theo một phép kiểm tra thuật toán chạy trong thời gian hữu hạn. | Kiểu tinh chỉnh `Int { self > 0 }` — bộ máy kiểm chứng hình thức quyết định các thể hiện. |
| **Có điều kiện** | Phép kiểm tra chỉ hữu hiệu dưới các giả thiết được nêu rõ. | "Dừng trên các đầu vào kết thúc" — chỉ kiểm tra được nếu tính dừng được cho trước. |
| **Vắng mặt** | Không có phép kiểm tra, kể cả một phần; khẳng định được nêu ra mà không có thủ tục. | Một `[P]` Định đề trích dẫn từ kho tri thức bên ngoài (V nội bộ vắng mặt, ủy thác ra bên ngoài). |

Tính kiểm chứng là *nền tảng kiểm toán*. Một khẳng định mang tính
kiến tạo nhưng không kiểm chứng được vẫn có thể hữu ích (chứng nhân
tồn tại), nhưng không bên thứ ba nào có thể xác nhận nó nếu không
suy dẫn lại chứng nhân từ đầu.

### 2.3 Thực thi (E) {#2-3-executable-e}

Một khẳng định là **thực thi được** khi bộ kiến tạo quy giản về
mã chạy được trên máy đích — mã byte, mã máy gốc, nhân GPU — mà
không đánh mất thuộc tính mà khẳng định tuyên bố.

| Chế độ | Ý nghĩa | Ví dụ |
|---|---|---|
| **Hiện diện** | Bộ kiến tạo trích xuất thành chương trình hoặc tệp nhị phân chạy được ở tốc độ máy gốc (ngang bằng C). | Một hàm `@verify(formal)` với `@extract(verum)`. |
| **Tầm thường** | Tính thực thi không phải vấn đề đặt ra; khẳng định là một định nghĩa hoặc dấu mốc ranh giới. | Một khai báo `type X is …;`. |
| **Vắng mặt** | Bộ kiến tạo tồn tại trong siêu lý thuyết nhưng không quy giản về mã chạy được. | Nhiều định lý toán học cổ điển mà chứng minh sử dụng Tiên đề Chọn (AC). |

Tính thực thi là thứ khiến việc kiểm chứng *đáp xuống* được môi
trường sản xuất. Verum ưu tiên mạnh mẽ các chứng minh dương tính
trên cả C, V và E vì đó là những thứ xuất xưởng được mã nguồn; lập
luận chỉ mang tính cổ điển vẫn được phép nhưng được đánh dấu.

## 3. Tính trực giao của ba trục {#3-the-orthogonality-of-the-three-axes}

Ba trục là *độc lập* với nhau. Mọi tổ hợp hiện diện / vắng mặt
trên cả ba trục đều là một trạng thái có nghĩa, và
[bảy ký hiệu CVE chuẩn tắc](./seven-symbols.md) bao phủ chính xác
các tổ hợp phát sinh trong thực tế. Một vài ô minh họa:

| C | V | E | Ký hiệu | Tên trạng thái |
|---|---|---|---|---|
| hiện diện | hiện diện | hiện diện | `[T]` | **Định lý** — khép kín hoàn toàn; khẳng định mạnh nhất mà Verum có thể đưa ra. |
| hiện diện | tầm thường | hiện diện | `[D]` | **Định nghĩa** — ranh giới được ấn định trực tiếp; không có gì phải chứng minh. |
| có đk. | có đk. | có đk. | `[C]` | **Có điều kiện** — được chứng minh dưới các giả thiết liệt kê. |
| hiện diện | ngoài | hiện diện | `[P]` | **Định đề** — được chấp nhận thông qua trích dẫn bên ngoài. |
| một phần | vắng mặt | vắng mặt | `[H]` | **Giả thuyết** — mang tính dự đoán, kèm kế hoạch hoàn thiện. |
| vắng mặt | vắng mặt | vắng mặt | `[I]` | **Diễn giải** — chỉ mang tính mô tả; trạng thái chuyển tiếp. |
| k/áp dụng | k/áp dụng | k/áp dụng | `[✗]` | **Thu hồi** — đã rút lại, giữ để lưu hồ sơ. |

Bảng đầy đủ với diễn giải của từng ô nằm tại
[Bảy cấu hình](./seven-configurations.md).

## 4. CVE áp dụng đệ quy — lên chính nó {#4-cve-applies-recursively-to-itself}

CVE mang tính *tự áp dụng*. Bản thân khung CVE là một mệnh đề mà
chính khung này đặt ra cùng ba câu hỏi đó:

- Khung này có **kiến tạo** không? Có — bảy ký hiệu được hiện thực
  hóa thành các biến thể của kiểu Verum `type Lifecycle is …`; bảng
  cấu hình được hiện thực hóa thành `seven_configurations_closure_witness`.
- Khung này có **kiểm chứng được** không? Có — bản kê khai các ký
  hiệu CVE phía nhân và các kiểm thử ghim chéo kiểm tra tính tương
  đương biến thể đối chiếu với bề mặt mã nguồn Verum.
- Khung này có **thực thi được** không? Có — mọi cổng kiểm toán tiêu
  thụ các trạng thái CVE đều là một lệnh con chạy được của
  `verum audit`.

Phép đệ quy này không phải để trang trí. Đó là kỷ luật **vệ sinh
diễn đạt L6**: một khung chuẩn không thể tự diễn đạt chính mình
bằng từ vựng của riêng mình thì, theo phép xây dựng, yếu hơn chính
các tạo tác mà nó tuyên bố phân loại. CVE đứng vững trước phép tự
áp dụng.

### 4.1 Công khai nền tảng nhận thức {#substrate-disclosure}

CVE vận hành dưới một chế độ nhận thức đặc thù — nền tảng
**phân tích-phân rã** (`analytic-decompositional`). Phép phân rã
CVE dựa trên một cách đọc cụ thể đối với tạo tác tri thức: tính
thống nhất của $A$ được tách thành ba hình chiếu phân biệt được
(C, V, E), và độ chín muồi của nó được đọc như sự thỏa mãn đồng
thời cả ba. Các thao tác gồm: phân biệt các hình chiếu, kiểm tra
riêng từng hình chiếu, tổng hợp phán quyết. Đây là nền tảng nhận
thức làm việc của nguyên lý này.

Chế độ phân tích-phân rã **không phải là cách duy nhất** để làm
việc với các tạo tác tri thức. Các nền tảng thay thế tồn tại: các
chế độ **toàn thể-quan hệ** (`holistic-relational`) đánh giá một
tạo tác như một nút không thể phân rã trong mạng lưới các quan hệ
(ví dụ: sức sống của một tập thể thủ công, độ chín của một mạng
lưới nghề nghiệp, sức bền của một truyền thống qua tái tạo nhiều
thế hệ); các chế độ **lấy hành động làm trung tâm**
(`action-centric`) xem chính hành động là tạo tác (tay nghề bậc
thầy, các bộ môn trình diễn); các chế độ **truyền thừa truyền
thống** (`tradition-transmitting`) đặt bản sắc vào sự tái tạo qua
nhiều thế hệ.

Vệ sinh vận hành đòi hỏi khung chuẩn phải **biết rõ chế độ của
chính mình** và không giả dạng như một bộ máy trung lập phổ quát.
CVE không bao trùm các nền tảng này; nó chỉ khẳng định rằng phép
phân rã của mình mang lại hiệu quả vận hành và áp dụng được cho
**mọi tạo tác cho phép diễn đạt tường minh**. Những tạo tác tồn tại
trong phương thức bất khả diễn đạt về nguyên tắc (trải nghiệm sống
của một bậc thầy, phong cách cá biệt, cảm nhận tinh tế về tình
huống) không nằm trong phạm vi kiểm toán CVE — đó là một ranh giới
áp dụng tường minh,
[sự phân biệt vùng CVE và ngoài vùng CVE](#cve-zone).

Các nền tảng thay thế vẫn tương thích với CVE dưới điều kiện đánh
dấu ranh giới tường minh: nơi đối tượng của chúng giao cắt với
đường biên diễn đạt được, CVE được áp dụng; vượt ra ngoài đó,
tiêu chí chín muồi riêng của chúng chi phối. Đó là sự tương thích,
không phải sự nhượng bộ.

| Nền tảng | Chế độ vận hành | Khi nào vùng CVE áp dụng |
|---|---|---|
| **`AnalyticDecompositional`** | Tạo tác phân rã thành các hình chiếu K/V/E, mỗi hình chiếu được đánh giá riêng, phán quyết được tổng hợp. | Mặc định cho `@arch_module(...)`; nền tảng CVE chuẩn tắc. |
| **`HolisticRelational`** | Tạo tác được đánh giá như một nút không thể phân rã trong mạng lưới các quan hệ. | Truyền thống sống, độ chín mạng lưới nghề nghiệp, tổng thể lịch sử — CVE chỉ nắm bắt *đường biên diễn đạt được có thể truyền trao*. |
| **`ActionCentric`** | Hành động CHÍNH LÀ tạo tác (tay nghề bậc thầy, các bộ môn trình diễn). | CVE nắm bắt giao thức + các mốc đo đếm được; tay nghề bất khả diễn đạt nằm ngoài vùng CVE. |
| **`TraditionTransmitting`** | Bản sắc của tạo tác nằm trong sự tái tạo qua nhiều thế hệ. | CVE nắm bắt các bất biến diễn đạt được của dòng truyền thừa. |

Kiểu liệt kê `CognitiveSubstrate` phía Verum
(`core/architecture/types.vr::CognitiveSubstrate`) công khai cả bốn
giá trị. Trong các cog `[T]` chế độ nghiêm ngặt, việc bỏ qua khai
báo nền tảng tường minh sẽ kích hoạt
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
về mặt vận hành không thể phân biệt với một tuyên bố phổ quát rỗng.

#### Vùng CVE so với ngoài vùng CVE {#cve-zone}

CVE nắm bắt **đường biên diễn đạt được có thể truyền trao** của mọi
tạo tác — phần sống sót qua sự thay đổi người thực thi mà không
mất đi bản sắc. Tồn tại những khía cạnh của tay nghề bậc thầy không
thể truyền trao bằng chỉ dẫn mà chỉ nảy sinh qua lao động cá nhân:
thẩm mỹ của người thợ, lời giải độc đáo trong tình huống mới lạ,
nét tay đặc trưng dễ nhận biết. Chúng **không phải** là lớp vỏ ngoài
bọc quanh một nhân có thể hình thức hóa và **cũng không phải** là
bản chất siêu hình thức của thực hành — chúng là một **đối tượng
tách biệt** mà CVE không làm việc cùng theo đúng bản chất cấu tạo,
cũng như với bất kỳ hiện tượng cá biệt phi quy luật nào. Sự hiện
diện của chúng là chính đáng; chúng chỉ đơn giản không rơi vào
vùng CVE của đường biên truyền trao được và không chịu sự kiểm
toán CVE. Một thực hành chín muồi **biết rõ ràng** phần nào của
mình được truyền trao (vùng CVE) và phần nào nảy sinh trong lao
động cá nhân của bậc thầy (ngoài vùng CVE), và không đánh đồng các
thanh ghi diễn ngôn.

Phê phán của CVE đối với các chế độ lấy hành động hoặc truyền thống
làm trung tâm *một cách ngây thơ* nhắm vào các vi phạm thanh ghi
L6 chưa được giải quyết: những lời viện dẫn "trực giác cá nhân của
bậc thầy", "kinh nghiệm bất khả truyền đạt", "phẩm chất chỉ người
nhập môn mới tiếp cận được" — những điều này vi phạm trục C (không
có thủ tục truyền trao được) và trục V (không có tiêu chí kiểm tra
được). Một thực hành lấy hành động làm trung tâm ở mức độ chín
muồi loại bỏ các viện dẫn này thông qua các giao thức tường minh,
các mốc đo đếm được và thủ tục chứng nhận. Điều này không làm thực
hành bớt "sâu sắc" — mà khiến nó **truyền trao được một cách kiểm
chứng được**.

### 4.2 Ranh giới neo hình thức {#anchoring-disclosure}

> **Khai báo mục.** `FormalAnchoring`:
> `CurryHowardLawvere` — mục này CHÍNH LÀ phát biểu chuẩn tắc của
> neo CHL. `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[D]` Định nghĩa (neo CHL được định nghĩa tại đây; không phải một
> định lý cần chứng minh).

Trong truyền thống nền tảng toán học, sự khép kín ba trục của CVE
có một **neo hình thức** phát triển hoàn chỉnh — bộ ba
**Curry-Howard-Lawvere** (CHL):

| Trục CVE | Thanh ghi | Tương ứng hình thức |
|---|---|---|
| **C** — Tính kiến tạo | lý thuyết kiểu | chương trình như các hạng thức (diễn giải BHK: mệnh đề là một kiểu, chứng minh là một hạng thức) |
| **V** — Tính kiểm chứng | logic hình thức | mệnh đề như các kiểu (Curry-Howard) |
| **E** — Tính thực thi | lý thuyết phạm trù | hàm tử như các phép biến đổi (ngữ nghĩa phạm trù Lawvere) |

**Tương ứng Curry-Howard** (CVE-L4): tồn tại một song ánh
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
giữa các chứng minh suy diễn tự nhiên của mệnh đề $P$ và các hạng
thức có kiểu $P$ trong phép tính lambda định kiểu đơn giản, và tương
tự cho các lý thuyết kiểu giàu sức biểu đạt hơn. Trong các hệ thống
kiểu phụ thuộc (Idris, Lean 4, Agda, Coq), tương ứng này mang tính
vận hành: việc kiểm tra kiểu hiện thực hóa kiểm chứng hình thức
thông qua song ánh này.

**Ngữ nghĩa phạm trù Lawvere** (CVE-L4): với mỗi hệ thống logic
$\mathcal{L}$ tồn tại một phạm trù $\mathsf{Syn}(\mathcal{L})$ trong
đó khả năng suy dẫn $\Gamma \vdash \varphi$ tương ứng với sự tồn
tại các cấu xạ $\Gamma \to \varphi$. Một hàm tử
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
vận chuyển các suy dẫn một cách chuẩn tắc giữa các hệ thống.

**Nền tảng đơn trị (Voevodsky)** (CVE-L4): trong lý thuyết kiểu đồng
luân, tiên đề đơn trị $(A \simeq B) \simeq (A = B)$ đồng nhất các
kiểu tương đương với các kiểu bằng nhau. Dưới sự đồng nhất này, mệnh
đề, chứng minh và chương trình trở thành ba hình chiếu của một đối
tượng duy nhất; tính tương thích cấu trúc của ba thanh ghi CVE được
bảo đảm bởi tính đơn trị.

CHL là neo **tiêu biểu và phát triển nhất**. Nó **không** phải là
neo hợp lệ duy nhất. Các lĩnh vực khác có bộ ba thanh ghi riêng ở
những giai đoạn hình thức hóa khác nhau. Kiểu liệt kê
`FormalAnchoring` của Verum làm rõ điều này:

| Neo hình thức | Bộ ba thanh ghi | Giai đoạn hình thức hóa |
|---|---|---|
| **`CurryHowardLawvere`** | logic ↔ kiểu ↔ phạm trù | Phát triển nhất; chuẩn tắc cho toán học/kỹ nghệ phần mềm |
| **`AutomataTheory`** | văn phạm ↔ ô-tô-mát ↔ ngôn ngữ | Chín muồi, hình thức hóa được |
| **`ControlTheory`** | phương trình trạng thái ↔ hàm truyền ↔ hiện thực hóa | Chín muồi trong các bối cảnh cổ điển |
| **`DistributedProtocols`** | đặc tả ↔ mô hình thực thi ↔ vết quan sát được | Đang nghiên cứu tích cực |
| **`FunctionalSystems`** | tổng hợp hướng tâm ↔ chương trình hành động ↔ bộ tiếp nhận kết quả | Sinh học hành vi, sinh lý học nhận thức |
| **`InstitutionalDesign`** | cấu trúc chuẩn tắc ↔ thủ tục quyết định ↔ thực hành ổn định hóa | Thiết chế xã hội |
| **`CustomAnchoring(name)`** | do người dùng đăng ký | Danh mục mở |

CHL là trường hợp tiêu biểu, **không** phải neo hợp lệ duy nhất.
CVE áp dụng trong hai chế độ: **CVE phương pháp luận** (trước khi
có neo hình thức trong một lĩnh vực) và **CVE hình thức có neo**
(sau khi có). Một cog `[T]` Định lý dưới nền tảng phi-CHL
(`CustomFoundation`) mà không khai báo `FormalAnchoring`
(`core/architecture/types.vr::FormalAnchoring`) sẽ kích hoạt
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` ở chế độ nghiêm ngặt, `Warning` ở chế độ khác; vị từ
`check_anchoring_overextension` trong
`crates/verum_kernel/src/arch_anti_pattern.rs`): tạo tác âm thầm kế
thừa ngữ nghĩa CHL mà nó không thỏa mãn.

Neo hình thức **không** khẳng định CVE chỉ áp dụng ở những nơi
suy dẫn trực tiếp được CHL. Nguyên lý CVE áp dụng **trước** và
**sau** khi thiết lập neo hình thức đầy đủ trong một lĩnh vực.
*Trước* — như một kỷ luật phương pháp luận với các tiêu chí C/V/E
đặc thù lĩnh vực. *Sau* — như một định lý hình thức về sự khép kín
ba chiều, kèm các bảo đảm bất biến theo chuỗi công cụ tương tự bất
biến Yoneda trong toán học phạm trù. Phân biệt hai chế độ này là
thiết yếu: không nên ngoại suy hệ hình CHL sang những lĩnh vực mà ở
đó việc hình thức hóa tương ứng chưa được xây dựng.

### 4.3 Chấm dứt kiểm toán qua Purpose được khai báo {#purpose-disclosure}

Một phép kiểm toán CVE ngây thơ không có tiêu chí chấm dứt tích hợp
sẵn: mỗi lượt rà soát đều có thể phát hiện thêm một điểm tinh
chỉnh, khiến việc kiểm toán trượt vào quá trình trau chuốt vô tận.
Quy tắc quyết định (bổ sung / hạ bậc / xóa bỏ; xem
[bảy cấu hình §10](./seven-configurations.md#deciding-rule)) trả
lời *cần làm gì với một tạo tác khiếm khuyết* nhưng không trả lời
*khi nào việc kiểm toán hoàn tất*. Thiếu một tiêu chí chấm dứt
tường minh, phép kiểm toán lặp vô hạn — mỗi lượt kiểm tra lại tìm
ra một điểm tinh chỉnh, tạo tác "cải thiện" nhưng không bao giờ
khép lại như một sản phẩm chín muồi, và nguồn lực kiểm toán bị đốt
vào việc đánh bóng triền miên. Đây là một dạng suy thoái âm thầm:
phép kiểm toán trông có vẻ đang hoạt động, nhưng không bao giờ kết
thúc.

Phép kiểm toán khép lại tương đối với **mục đích khai báo**
(`Purpose`) của từng tạo tác: vai trò mà tạo tác được xây dựng để
đảm nhiệm, kèm các ngưỡng tường minh trên từng trục trong ba trục.
Khai báo này được cố định **trước khi** công việc bắt đầu:

- **mức độ nào của trục C** là đủ (chứng nhân kiến tạo đầy đủ /
  lược đồ kiến tạo với các tham số định kiểu / hiện thực hóa tham
  chiếu trong một miền giới hạn);
- **độ sâu nào của trục V** được yêu cầu (kiểm chứng hình thức đầy
  đủ / kiểm tra kiểu kèm bộ kiểm thử với độ bao phủ nêu rõ / vượt
  qua một chứng nhận có tên);
- **hình thức nào của trục E** phải đạt được (sẵn sàng về mặt cấu
  trúc để triển khai trong mọi môi trường thuộc lớp đã khai báo /
  sẵn sàng trong một môi trường cụ thể / biểu diễn hàm tử trong một
  phạm trù).

Bản ghi `Purpose` phía Verum và các kiểu liệt kê ngưỡng
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) trong
`core/architecture/types.vr` (được phản chiếu trong
`crates/verum_kernel/src/arch.rs`) liệt kê các mức cho từng trục:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Khi cấu hình đạt ngưỡng, phép kiểm toán khép lại — **không thực
hiện thêm hành động nào**, tạo tác đạt chuẩn cho vai trò đã khai
báo của nó. Nếu không có mục đích khai báo,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(vị từ `check_boundless_audit` trong
`crates/verum_kernel/src/arch_anti_pattern.rs`) sẽ báo lỗi ở mức
nghiêm trọng `Error` trên bất kỳ cog `strict: true` nào: phép kiểm
toán trở thành phê bình triền miên thay vì một thủ tục có điểm
dừng.

Chấm dứt thông qua mục đích khai báo không phải là nới lỏng sự
chặt chẽ — đó là ranh giới chịu lực giữa **kiểm toán có mục đích**
và **đánh bóng vô hạn** vốn bị cấm bởi định lý Rice đối với các
hệ thống Turing-đầy đủ và bị cấm bởi tính mờ tự nhiên của trọng số
nhiều chiều đối với các mô hình đã huấn luyện.

#### Bốn chức năng của mỗi vòng kiểm toán {#four-functions-of-every-audit-round}

Mỗi vòng kiểm toán hoàn chỉnh thực hiện bốn chức năng tách biệt về
mặt vận hành:

1. **Phân biệt** — xác định trục nào tạo tác đã khép kín và trục
   nào chưa.
2. **Định hướng mục tiêu** — đối chiếu cấu hình quan sát được với
   các ngưỡng đã khai báo.
3. **Chuyển dịch** — chuyển các khiếm khuyết quan sát được thành
   một trong ba hành động quyết định:
   [bổ sung, hạ bậc, xóa bỏ](./seven-configurations.md#deciding-rule).
4. **Chấm dứt** — đưa ra kết luận "kiểm toán hoàn tất" hoặc "cần
   thêm một vòng nữa" dựa trên phép đối chiếu.

Ba chức năng đầu vận hành ở mọi vòng; chức năng thứ tư quyết định
liệu có vòng tiếp theo hay không. Thiếu một chức năng chấm dứt
tường minh, ba chức năng đầu chạy không tải. Một phép kiểm toán CVE
không đi tới "hoàn tất" hoặc "chưa hoàn tất, cần hành động sau" thì
không phải kiểm toán mà là **phê bình triền miên**.

#### Phương án giải quyết thứ tư — giữ nguyên không đổi {#the-fourth-resolution-preserve-unchanged}

Quy tắc quyết định (được phản chiếu trong
[bảy cấu hình](./seven-configurations.md#deciding-rule)) áp dụng ba
hành động khi cấu hình **không đạt** các ngưỡng đã khai báo. Khi
cấu hình **đạt** các ngưỡng đó, không hành động nào trong ba hành
động được áp dụng: tạo tác được giữ nguyên ở dạng hiện tại, và
phép kiểm toán khép lại. Phương án giải quyết thứ tư này — **bảo
toàn nguyên trạng** — là kết cục bình thường của một cuộc kiểm
toán thành công; nó không được liệt kê thành một hành động riêng vì
nó là sự *không áp dụng* của cả ba hành động kia, chứ không phải
một lựa chọn thứ tư.

### 4.4 Tính ổn định dưới sự tiến hóa của công cụ {#tool-stability}

CVE sống sót qua nhiều thế hệ thay đổi công cụ nhờ ba lớp bảo vệ
gối đầu nhau:

1. **Tính bất biến theo công cụ trên từng trục.**
   - **Trục C** không gắn chặt với một hệ hình kiến tạo cụ thể
     nào. BHK, lý thuyết kiểu Martin-Löf, lý thuyết kiểu lập phương,
     bất kỳ hệ hình kiến tạo tương lai nào — tất cả đều thỏa mãn
     yêu cầu về một chứng nhân kiến tạo tường minh.
   - **Trục V** không gắn chặt với một hệ thống kiểm chứng cụ thể
     nào. Lean, Coq, Agda, Isabelle, các bộ khung kiểm thử, các thủ
     tục chứng nhận hoặc các thế hệ kế tiếp của chúng đều mang lại
     khả năng kiểm tra cơ học.
   - **Trục E** không gắn chặt với một mô hình tính toán cụ thể
     nào. Máy Turing, phép tính lambda, chương trình cấu trúc đơn
     tử, tính toán đồng luân, kiến trúc nơ-ron, giao thức triển khai
     được, đạo luật — mỗi loại cung cấp một biểu diễn thực thi được
     trong lĩnh vực của mình.

   Khi chuỗi công cụ thay đổi, CVE **tái neo** vào các công cụ mới.
   Nguyên lý kiến trúc không bị buộc chặt vào các hiện thực hóa cụ
   thể.

2. **Tính bất biến Yoneda của các định nghĩa phổ quát.** Các khái
   niệm được định nghĩa thông qua tính chất phổ quát sẽ vận chuyển
   chuẩn tắc giữa các phạm trù — đây là lớp bảo vệ thứ hai. Việc
   đổi tên bộ máy phạm trù không làm mất đi ý nghĩa của các đặc
   trưng phổ quát.

3. **Siêu bảo hiểm phân tầng.** Ở tầng CVE-L1 (siêu ngôn ngữ), mọi
   không gian các hệ thống hình thức đủ giàu để mã hóa số học đệ
   quy nguyên thủy đều phân tầng theo sức mạnh hình thức hóa: các
   hệ thống hữu hiệu, các nền tảng có tính đầy đủ vừa đủ, các bộ
   phân loại, các bộ phân loại cực đại, và một lớp tuyệt đối giả
   định. Các định lý bất khả thi hiện hữu (Gödel, Tarski, Lawvere
   và các tổng quát hóa của chúng) chỉ ra: lớp tuyệt đối ở trên
   cùng là rỗng. Tính bất biến theo tầng này sống sót qua các thay
   đổi ở hình thức luận cụ thể — chỉ có hệ thống bên trong một
   tầng là thay đổi.

Hiệu ứng tổng hợp của ba lớp bảo vệ là một kho tri thức được xây
dựng khép kín theo CVE sẽ sống sót qua nhiều thế hệ thay đổi chuỗi
công cụ mà không mất nội dung. Một kho tri thức **không** được xây
dựng khép kín theo CVE sẽ không sống sót qua sự tiến hóa của công
cụ; một kho tri thức khép kín theo CVE thì có. Đây là lý do chịu
lực để chọn CVE làm nguyên lý kiến trúc.

## 5. CVE và bảy tầng {#5-cve-and-the-seven-layers}

CVE được phân tầng. Cùng ba câu hỏi đó cho ra các câu trả lời khác
nhau khi được hỏi ở cấp *đối tượng* so với cấp *siêu* hay cấp
*siêu-siêu*. Verum sử dụng một phép phân tầng bảy tầng:

| Tầng | Chủ thể | Ví dụ câu hỏi |
|---|---|---|
| **L0** | Đối tượng — mã nguồn, giá trị, phát biểu định lý | "`add(2, 3) = 5` có đạt C-V-E không?" |
| **L1** | Chứng minh — hạng thức chứng minh hoặc chứng chỉ | "Chứng minh của `add(2, 3) = 5` có đạt C-V-E không?" |
| **L2** | Phương pháp chứng minh — chiến thuật / chiến lược / bộ máy kiểm chứng | "*Chiến thuật* được dùng có đạt C-V-E không?" |
| **L3** | Nền tảng của phương pháp chứng minh — siêu lý thuyết | "ZFC + 2-inacc có đạt C-V-E không?" |
| **L4** | Hình thái kiến trúc mang chứng minh | "`Shape` của cog có đạt C-V-E không?" |
| **L5** | Việc truyền đạt chứng minh tới người đọc | "Báo cáo kiểm toán có đạt C-V-E không?" |
| **L6** | Chính khung chuẩn — CVE áp dụng lên CVE | "CVE có đạt C-V-E không?" |

Mỗi cổng kiểm toán nhắm vào một tầng cụ thể, và `verum audit --bundle`
ghi nhận kết quả thực thi cổng hiện thời dưới một mã chạy mới
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Việc hoàn thành nghĩa vụ ở một tầng nhất định đòi hỏi đúng bằng
chứng cho tầng đó thay vì suy diễn từ một bản tóm tắt gói.

Thảo luận đầy đủ nằm tại [Bảy tầng](./seven-layers.md). Một thảo
luận song hành về **các điều cấm thanh ghi L6** — những cái bẫy
phản triết học cụ thể mà L6 nghiêm cấm — nằm tại
[Vệ sinh diễn đạt](./articulation-hygiene.md).

## 6. Tại sao điều này quan trọng khi duyệt mã {#6-why-this-matters-in-code-review}

Giả sử bạn đang duyệt một PR. PR này bổ sung một hàm gọi vào một
mô-đun được đánh dấu `Lifecycle.Hypothesis(ConfidenceLevel.High)`.
Người duyệt đặt ba câu hỏi CVE:

- C: giả thuyết này có bộ kiến tạo không? — thường là không, đó
  chính là điều làm nên một giả thuyết.
- V: có phép kiểm tra nào không? — thường là không.
- E: nó có thực thi được không? — thường là không.

Do đó PR đang trích dẫn `[H]` từ một ngữ cảnh mà kiểu hàm tuyên bố
tối thiểu phải là `[C]`. Quy tắc
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
của ATS-V nhận diện mẫu này ở mức tĩnh và từ chối bản dựng. Người
duyệt không cần phải *ghi nhớ* rằng `Hypothesis` nằm dưới
`Conditional` trong tập thứ tự bộ phận vòng đời; pha kiến trúc tự
động xử lý việc đó.

Đây là lợi ích thực tế của CVE: mọi câu hỏi duyệt mã vốn trước
đây đòi hỏi tri thức truyền miệng đều trở thành một chẩn đoán RFC
ổn định với một tên chuẩn tắc duy nhất.

## 7. CVE không chỉ dành riêng cho Verum {#7-cve-is-not-verum-specific}

Ba trục C / V / E là một *siêu kỷ luật*. Chúng áp dụng cho:

- **Toán học** — một chứng minh kiến tạo của một định lý cổ điển
  là dương tính trên C; một chứng minh tồn tại phi kiến tạo là
  vắng mặt trên C.
- **Kỹ nghệ phần mềm** — một chú thích "TODO" là C-vắng mặt /
  V-vắng mặt / E-vắng mặt (chuẩn tắc `[I]`); một kiểm thử thuộc
  tính vượt qua 1000 đầu vào ngẫu nhiên là C-một phần / V-một phần
  / E-dương tính.
- **Tài liệu** — một định đề được chấp nhận dựa trên trích dẫn bên
  ngoài là C-hiện diện / V-ngoài / E-hiện diện (chuẩn tắc `[P]`).
- **Thiết kế kiến trúc** — một sơ đồ vẽ tay là C-một phần / V-vắng
  mặt / E-vắng mặt; một chú giải `Shape` của ATS-V là C-dương tính
  / V-dương tính (bộ kiểm tra kiến trúc là thủ tục quyết định) /
  E-tầm thường (định nghĩa không thực thi).

Đóng góp của Verum không phải là bản thân khung chuẩn — khung chuẩn
này có từ trước Verum — mà là sự *cơ giới hóa* khung chuẩn đó:
trạng thái CVE của mọi tạo tác đều được trình biên dịch tính toán,
được bộ công cụ hiển thị, và đóng vai trò chịu lực trong các phép
kiểm tra kiến trúc.

### 7.1 Ranh giới dòng truyền thừa {#lineage-boundary}

CVE của Verum kế thừa năm dòng hình thức từ **truyền thống toán
học-kỹ nghệ phương Tây** về nền tảng và thiết kế hệ thống — dòng
truyền thống mà trong đó CHL (xem §4.2 ở trên) phát triển hoàn
chỉnh nhất và các bộ môn kỹ nghệ đạt tới trình độ tiêu chuẩn quốc
tế với thiết kế theo hợp đồng tường minh.

| Dòng truyền thừa | Trục bao phủ | Đóng góp |
|---|---|---|
| **Chương trình Hilbert** | V | đòi hỏi khả năng kiểm chứng hoàn toàn của toán học thông qua quy giản về một tập quy tắc hình thức hữu hạn; bị thách thức bởi tính bất toàn của Gödel, nhưng đóng góp phương pháp luận — kiểm chứng tường minh — đã trở thành chuẩn mực của mọi hệ thống hình thức chín muồi |
| **Chủ nghĩa kiến tạo Brouwer–Bishop** | C | đòi hỏi chứng nhân kiến tạo cho mọi khẳng định tồn tại; CVE kế thừa tính tối thượng của chứng nhân kiến tạo nhưng không đòi hỏi nó một cách độc tôn (các bước đi cổ điển được chấp nhận dưới sự đánh dấu trạng thái tường minh) |
| **Tương ứng Curry–Howard** | C ↔ V | ví dụ hệ thống đầu tiên về sự khép kín hai trục; nền tảng của các hệ thống kiểu phụ thuộc (Idris, Lean 4, Agda) |
| **Ngữ nghĩa phạm trù Lawvere** | V ↔ E | cầu nối thứ hai: mỗi hệ thống logic có một ngữ nghĩa phạm trù; sử dụng có hệ thống bộ máy phạm trù cho biểu diễn thực thi được |
| **Nền tảng đơn trị (Voevodsky)** | C ↔ V ↔ E | sự khép kín ba chiều có hệ thống đầu tiên trong lý thuyết kiểu đồng luân; tiên đề đơn trị bảo đảm tính tương thích cấu trúc của ba thanh ghi trong ngữ cảnh đơn trị |

CVE cũng kế thừa các chương trình kỹ nghệ: **Hoare** (ngữ nghĩa
chương trình hình thức, hợp đồng, bất biến — C và V trong phần
mềm); **ngôn ngữ mẫu của Alexander** (hiện thực hóa tiền hình thức
cả ba trục trong kiến trúc); **kỹ nghệ hệ thống** (ISO/IEC/IEEE
15288, mô hình chữ V, thiết kế dựa trên hợp đồng — ba trục ở cấp
hệ thống lớn); **chứng minh an toàn mật mã** (mô hình đối thủ,
chứng minh hình thức, kiểm toán hiện thực hóa — ba trục trong mật
mã học). CVE là sự tổng quát hóa có hệ thống của tất cả các chương
trình này — một quy luật kế thừa những thực hành tốt nhất của các
ngành hình thức và kỹ nghệ, không phải một học thuyết và cũng không
phải một lập trường triết học.

Việc lựa chọn dòng truyền thừa toán học-kỹ nghệ phương Tây **không
mang tính trung lập**: đó là dòng mà trong đó CHL đã kết tinh thành
dạng hiện đại và các bộ môn kỹ nghệ đã đạt tới trình độ tiêu chuẩn
quốc tế với thiết kế theo hợp đồng tường minh. Dòng truyền thừa này
là một *ghi nhận về mức độ sẵn sàng hình thức hiện tại*, không phải
sự thiên vị.

Các truyền thống song song về công tác tri thức nghiêm ngặt vẫn
tồn tại trong những bối cảnh văn hóa-hình thức khác và luôn là
những hướng đi mở:

- **Logic Ấn Độ cổ điển (Nyāya)** — lý thuyết hình thức về suy
  luận thông qua tam đoạn luận năm thành phần, loại hình học có hệ
  thống về các lỗi lập luận, các *pramāṇa* (tiêu chí nhận thức hợp
  lệ).
- **Phương pháp luận Hồi giáo trung đại (kalām, uṣūl al-fiqh)** —
  công trình nền tảng có hệ thống, thứ bậc nguồn dẫn, thủ tục hình
  thức hóa để dung hòa các tiền lệ; hệ phân loại trạng thái chín
  muồi song song với lược đồ bảy ký hiệu.
- **Pháp điển hóa luật Trung Hoa** — các bộ luật hệ thống thời
  Đường/Tống/Minh/Thanh với thủ tục áp dụng tường minh, kỷ luật án
  lệ, các giao thức siêu hành chính tích hợp.
- **Phân tích khái niệm Phật giáo** — tứ cú biện chứng Trung Quán
  như một thủ tục bác bỏ hình thức, phân loại pháp của A-tì-đạt-ma,
  nhận thức luận Dignāga–Dharmakīrti.
- **Tam đoạn luận cổ đại và Hy Lạp hóa** — logic Tiêu dao / Khắc
  kỷ được truyền qua các nhà chú giải Ả Rập và Latinh; một phần
  hấp thụ vào dòng phương Tây và một phần bảo tồn như một dòng
  truyền thừa song song.

Các truyền thống này **không** được trích dẫn làm neo nền tảng vì
những tương ứng hình thức của chúng với các trục K/V/E đòi hỏi
công trình nghiên cứu hệ thống độc lập chưa được hoàn tất trong
tài liệu này. Việc thiết lập những tương ứng như vậy là một hướng
nghiên cứu mở; CVE không khẳng định tính độc tôn phương Tây, và các
neo song song (theo §4.2) luôn được hoan nghênh khi quá trình hình
thức hóa của chúng chín muồi.

## 8. Cách đọc một cơ sở mã được phân loại theo CVE {#8-how-to-read-a-cve-classified-codebase}

Mọi cog Verum đều khai báo `Shape.lifecycle` của mình là một trong
[bảy ký hiệu chuẩn tắc](./seven-symbols.md). Nhìn lướt qua
`@arch_module(lifecycle: …)` cho bạn biết trạng thái CVE của cog ở
một tầng duy nhất (L4 — hình thái kiến trúc). Để có bức tranh đầy
đủ bảy tầng, hãy kiểm tra từng nghĩa vụ và bằng chứng của nó. Lệnh
`verum audit --bundle` chạy các cổng đã cấu hình và ghi nhận kết
quả thực thi hiện thời. Nó không thiết lập một chứng minh bảy tầng:
`l4_load_bearing` là false, và các tệp theo từng cổng kế thừa
không được nhập làm bằng chứng ràng buộc. Xem
[giao thức kiểm toán](../audit-protocol.md) và
[phát lại bản gốc](../../tooling/native-proof-replay.md).

## 9. CVE trong ba câu {#9-cve-in-three-sentences}

Nếu trang này quá dài, đây là phần cốt lõi:

> Một khẳng định là có thật ở mức độ mà nó **kiến tạo** (ai đó có
> thể tạo ra một chứng nhân), **kiểm chứng được** (một thủ tục
> quyết định chứng nhân đó), và **thực thi được** (chứng nhân quy
> giản về mã chạy được). Mọi tạo tác Verum đều mang một trong bảy
> trạng thái CVE chuẩn tắc, được hiển thị dưới dạng một ký hiệu và
> được cưỡng chế xuyên suốt các phép kiểm tra kiến trúc. Khung CVE
> được tự áp dụng một cách đệ quy — nó sống sót khi tự phân loại
> chính mình, đó là thuộc tính khiến nó phù hợp làm nền tảng chứ
> không chỉ là một quy ước.

Để xem cơ chế kỹ thuật, hãy xem
[ba trục](./three-axes.md), [bảy cấu hình](./seven-configurations.md),
[bảy ký hiệu](./seven-symbols.md), [bảy tầng](./seven-layers.md),
[vệ sinh diễn đạt](./articulation-hygiene.md). Để xem cách CVE kết
nối vào phần tử gốc `Lifecycle` của ATS-V, hãy xem
[primitives/lifecycle](../primitives/lifecycle.md).
