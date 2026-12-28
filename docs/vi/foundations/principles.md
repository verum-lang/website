---
sidebar_position: 1
title: Nguyên lý kỹ thuật
description: Các nguyên lý kỹ thuật định hình mọi quyết định trong Verum — chỉ trả chi phí cho những gì sử dụng, tính trung thực ngữ nghĩa, tính đóng ba trục, không có runtime ẩn, và các nguyên lý giúp một mã nguồn duy nhất trải dài từ vi chương trình vi điều khiển tới kho định lý đã kiểm chứng.
locale: "vi"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/vi/docs/foundations/principles"
---

# Nguyên lý kỹ thuật {#engineering-principles}

Verum là một ngôn ngữ hệ thống đa mục đích có sức biểu đạt tối đa.
Các nguyên lý của nó được phát biểu dưới dạng **các ràng buộc** — những
quy luật kỹ thuật vạch ra ranh giới rõ ràng và dẫn tới hệ quả cụ thể trong
ngữ pháp, hệ thống kiểu, mô hình bộ nhớ, thời gian chạy và bộ công cụ.
Không nguyên lý nào là một sở thích phong cách. Chính từng nguyên lý đó
giúp ngôn ngữ mở rộng xuyên suốt từ vi chương trình nhúng, mã ứng dụng,
kỹ thuật đảm bảo tính đúng đắn cho tới toán học thuần túy — tất cả từ cùng
một mã nguồn.

Các nguyên lý này kết hợp chặt chẽ với nhau. Bỏ đi bất kỳ nguyên lý nào sẽ
làm thay đổi bản chất ngôn ngữ; làm yếu đi bất kỳ nguyên lý nào sẽ làm dịch
chuyển đối tượng người dùng. Chúng được trình bày tại đây theo đúng thứ tự
mà người đọc bắt gặp khi viết mã.

## Bắt đầu nhanh {#quick-start}

Chạy một mô-đun nhỏ đặt cạnh nhau các nguyên lý cốt lõi của Verum — kiểu ngữ nghĩa, bất biến tinh chỉnh, và cơ chế mượn không ma thuật (zero-magic borrowing):

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Chỉ trả chi phí cho những gì bạn sử dụng {#1-pay-only-for-what-you-use}

Kỷ luật chi phí định hình nên một ngôn ngữ hệ thống nằm ở câu hỏi: *cấu trúc này
tốn chi phí bao nhiêu khi tôi không dùng tới nó?* Câu trả lời của Verum là
**bằng không, ngay từ cấu trúc thiết kế, ở mọi tầng**.

- Một hàm không gắn chú thích chạy đúng đoạn mã máy mà hàm C / Rust / Zig
  tương đương sẽ chạy. Không có phép kiểm tra ẩn lúc chạy, không có cấp phát
  bóng, không có cơ chế ngoại lệ ngầm định, không có khoảng dừng của bộ thu
  gom rác (GC).
- Một kiểu tinh chỉnh biên dịch thành một nghĩa vụ ở thời điểm biên dịch và
  bị xóa sạch lúc chạy. Thời gian chạy chỉ nhìn thấy kiểu nền trần bên dưới.
- Một khai báo quyền năng biên dịch thành kỷ luật của trình kiểm tra kiểu và
  bị xóa sạch lúc chạy. Tệp nhị phân không mang theo siêu dữ liệu kiến trúc
  trừ khi bạn chủ động bật tùy chọn đó.
- Một mệnh đề `using [Logger]` được phân giải thông qua kiểm tra kiểu DI ở
  thời điểm biên dịch; chi phí lúc chạy là một lần tra cứu nhà cung cấp, ở
  mức nano-giây.
- Một chứng chỉ chứng minh là tạo tác ở thời điểm biên dịch; thời gian chạy
  không bao giờ nhìn thấy nó. Nâng từ `@verify(formal)` lên `@verify(certified)`
  chỉ làm thay đổi chi phí biên dịch, không làm thay đổi tệp nhị phân.

Kỷ luật này đóng vai trò **trụ cột cho lập trình nhúng**. Một tệp nhị phân cho
vi điều khiển được dựng bằng Verum không mang theo phần thời gian chạy nào mà
lập trình viên không tự viết. Các bản dựng độc lập (freestanding) / `no_std`
(được chọn qua cấu hình hồ sơ đích và `@cfg(feature = "no_std")`, hoặc
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` bên trong `core/`)
loại bỏ phần thời gian chạy của máy chủ (host runtime); phần còn lại chỉ đúng
là những gì lập trình viên đã nhập vào. Cùng kỷ luật đó mở rộng lên quy mô lớn: một ứng dụng
chạy dài hạn được dựng ở mức `@verify(formal)` tạo ra tệp nhị phân có kích thước
và hình dạng không thể phân biệt với chính ứng dụng đó dựng ở mức `@verify(runtime)` —
công việc kiểm chứng đã diễn ra lúc biên dịch và được xóa sạch.

**Phản mẫu (Anti-pattern):** Những ngôn ngữ lén đưa chi phí lúc chạy vào một
tính năng mang nhãn «mặc định an toàn». Một tính năng «miễn phí» nhưng chi phí
của nó lại lộ ra khi tệp nhị phân chạy thì không hề miễn phí. Verum từ chối các
tính năng không chứng minh được là có chi phí bằng không khi không được gọi tường minh.

**Hệ quả:** Ba tầng tham chiếu của Verum, thang kiểm chứng, bề mặt chú thích
kiến trúc-như-kiểu và hệ thống ngữ cảnh đều được thiết kế tường minh sao cho các
cấp độ không sử dụng không tốn bất kỳ chi phí nào. Trình biên dịch không thể chấp
nhận một tính năng mà chi phí lúc chạy của nó không kiểm soát được theo từng điểm dùng.

## 2. Tính trung thực ngữ nghĩa {#2-semantic-honesty}

Tên kiểu mô tả **ý nghĩa**, không mô tả **cài đặt**. Một danh sách là `List`.
Văn bản là `Text`. Một ánh xạ là `Map`. Một giá trị cấp phát trên heap là `Heap`.
Một giá trị chia sẻ đếm tham chiếu là `Shared`. Không cái tên nào trong số này
làm rò rỉ chiến lược cài đặt.

Kỷ luật này ăn sâu vào thiết kế:

- `List<T>` là một danh sách — bên gọi phụ thuộc vào ngữ nghĩa chỉ mục có thứ tự
  và duyệt tuần tự thay vì một bố cục lưu trữ cố định.
- `Map<K, V>` là một ánh xạ — chiến lược bảng băm hay cây nền bên dưới đều ẩn sau
  cùng một bề mặt công khai.
- `Heap<T>` nghĩa là «giá trị này sống trên heap». Nếu bộ tối ưu chứng minh được
  việc cấp phát trên heap là không cần thiết, nó sẽ lược bỏ phép cấp phát đó.
- `Shared<T>` nghĩa là «giá trị này có quyền sở hữu chia sẻ». Cơ chế đếm tham chiếu
  không nằm trong từ vựng của người dùng.

**Phản mẫu (Anti-pattern):** `Vec` (vector — một lựa chọn cài đặt cụ thể).
`String` (một bộ đệm byte UTF-8 cụ thể). `HashMap` (một chiến lược băm cụ thể).
`Box` (một tên gọi cụ thể cho cấp phát heap không tổng quát hóa được cho các mẫu
cấp phát đơn trên hệ nhúng hay ngữ cảnh dựa trên arena).

**Hệ quả:** Thư viện chuẩn của Verum có thể *hoán đổi* về mặt cài đặt. Một đích
biên dịch cấm cấp phát trên heap có thể cung cấp `List` chạy trên arena mà mã người
dùng không phải sửa một dòng nào. Một đích biên dịch nơi bảng băm quá đắt đỏ có thể
cung cấp `Map` chạy trên cây B mà không cần đổi mã nguồn. Người dùng khi nhập
`core.collections.{List, Map}` và `core.text.Text` (hoặc dùng các tái xuất trong
`core.prelude`) viết ra mã nguồn chạy được trên mọi đích mà thư viện chuẩn hỗ trợ.

## 3. Tính đóng ba trục — C / V / E {#3-three-axis-closure-c-v-e}

Mỗi khẳng định đáng được đưa ra đều đáng được đặt ba câu hỏi:

- **Tính kiến thiết (Constructive — C): có chứng nhân (witness) hay không?**
  Có ai đó có thể trao tận tay bạn một thể hiện của điều đang được khẳng định
  (một giá trị, một biểu thức chứng minh, một phần tử thuộc kiểu) không?
- **Tính khả kiểm (Verifiable — V): có phép kiểm tra hay không?** Có một thủ tục
  hữu hiệu nào, khi nhận vào một ứng viên chứng nhân, quyết định được nó có thỏa
  mãn khẳng định hay không?
- **Tính khả thi (Executable — E): nó có chạy được không?** Chứng nhân đó có rút
  gọn thành mã chạy được trên một máy đích không?

Ba trục này *độc lập* với nhau. Các tổ hợp khác nhau tạo ra những trạng thái khác
nhau về chất. Hệ phân loại vòng đời của Verum dùng ba trục này để xếp loại mọi
tạo tác vào bảy ký hiệu tri thức luận chuẩn tắc — Định lý (`[T]`), Định nghĩa (`[D]`),
Điều kiện (`[C]`), Định đề (`[P]`), Giả thuyết (`[H]`), Diễn giải (`[I]`) và
Thu hồi (`[✗]`) — được biểu diễn trong `core.architecture.types.Lifecycle` bên cạnh
các biến thể lập kế hoạch và lỗi thời kế thừa (`Plan` và `Obsolete`). Trạng thái
là một phần của giao diện quan sát được từ bên ngoài của tạo tác, được phơi bày qua
các cổng kiểm toán và hệ thống kiểu, không bao giờ bị giáng xuống thành một dòng
chú thích.

Đây là **vòng đời vận hành** của mọi khẳng định:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Một Định lý `[T]` không thể dựa trên một Giả thuyết `[H]`. Trình biên dịch duyệt
đồ thị trích dẫn và từ chối mọi sự thoái lui. Việc thăng cấp một trạng thái là
một hành động kỹ thuật tường minh.

Kỷ luật ba trục *không* chỉ dành riêng cho Verum. Nó là một mẫu hình phổ quát
giúp tổ chức:

- Toán học (một chứng minh kiến thiết có C dương; một chứng minh tồn tại phi kiến
  thiết có C vắng mặt).
- Kỹ nghệ phần mềm (một chú thích TODO có C vắng mặt; một kiểm thử theo thuộc tính
  chạy trên các đầu vào lấy mẫu có C bán phần / V bán phần / E dương).
- Tài liệu (một trích dẫn tới nguồn bên ngoài có C ngoài / V ngoài / E tầm thường).
- Kiến trúc (một sơ đồ vẽ tay có C bán phần / V vắng mặt / E vắng mặt; một chú thích
  định kiểu `@arch_module(...)` có C dương / V dương / E tầm thường).

Đóng góp của Verum là *cơ giới hóa* kỷ luật đó: trạng thái C/V/E của mọi tạo tác
được trình biên dịch tính toán, công cụ phơi bày, và đóng vai trò trụ cột trong
các cổng kiểm toán. **Xem [Kiến trúc-như-Kiểu → Tổng quan CVE](/vi/docs/architecture-types/cve).**

## 4. Kiểm chứng là một phổ liên tục {#4-verification-is-a-spectrum}

Một ngôn ngữ đòi hỏi chứng minh ở mọi nơi sẽ tự loại mình khỏi không gian kỹ thuật
hệ thống. Một ngôn ngữ không chấp nhận chứng minh ở đâu cả sẽ tự loại mình khỏi
không gian tối quan trọng về an toàn. Verum chấp nhận cả hai thái cực và mọi cấp độ
ở giữa, được đánh chỉ mục theo một thứ tự đơn điệu ngặt để sức mạnh của từng tầng
có thể so sánh được với nhau.

Thang kiểm chứng đi từ khẳng định lúc chạy (`runtime`) và kiểm tra tĩnh ở mức kiểu
(`static`), qua kiểm chứng hình thức tự động (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), các chiến thuật do người dùng cung cấp và chứng minh được nhân
kiểm tra (`proof`), sự đồng thuận kiểm chứng chéo nhiều backend kèm xuất chứng chỉ
(`certified`), tính nhất quán vận hành dưới các cầu nối hai chiều (`coherent`,
`coherent_static`, `coherent_runtime`), và tổng hợp chương trình (`synthesize`).
Mỗi tầng **mạnh ít nhất bằng** mọi tầng yếu hơn — việc nâng cấp một hàm không bao
giờ làm yếu đi một đảm bảo.

Kỷ luật này áp dụng theo từng hàm, từng mô-đun hoặc từng dự án. Một nguyên mẫu bắt
đầu ở `runtime`. Một tính năng đã gộp lên nhánh chính bước lên `static` hoặc
`formal`. Một hàm tối quan trọng về an toàn bước lên `certified`. Một định lý nằm
ở tâm điểm lập luận đúng đắn của dự án bước lên `proof` hoặc `coherent`. Mỗi lần
nâng cấp chỉ là sửa một thuộc tính; thân hàm không hề dịch chuyển.

**Phản mẫu (Anti-pattern):** Sự phân đôi nhị nguyên «đã kiểm chứng» hoặc «chưa
kiểm chứng». Một hàm «không biên dịch được trong chế độ kiểm chứng» vì kiểm chứng
là trường hợp sử dụng trung tâm của ngôn ngữ. Verum không có chế độ kiểm chứng
riêng — kiểm chứng là tùy chọn theo từng điểm dùng, và mã thông thường không phải
trả chi phí kiểm chứng hình thức trừ khi nó yêu cầu.

**Hệ quả:** Verum tỏ ra tự nhiên khi đóng vai trò ngôn ngữ cài đặt cho bộ nạp
khởi động vi điều khiển (không dùng kiểm chứng hình thức), bộ xử lý mạng (dùng kiểu
tinh chỉnh trên bộ phân tích cú pháp), các hàm gốc mật mã học (`@verify(formal)`
cho thuộc tính thời gian hằng số), sổ cái thanh toán (`@verify(certified)` cho
bất biến ghi sổ kép), và kho định lý nghiên cứu (`@verify(proof)` xuyên suốt
toàn bộ mô-đun) — *trong cùng một dự án*. **Xem [Kiểm chứng → Kiểm chứng
tiệm tiến](/vi/docs/verification/gradual-verification).**

## 5. Không trạng thái ẩn, không phụ thuộc ẩn {#5-no-hidden-state-no-hidden-dependencies}

Mọi phụ thuộc đều **tường minh**. Một hàm cần `Database` khai báo `using [Database]`.
Một hàm cần `Logger` khai báo `using [Logger]`. Một hàm cần thời gian hiện tại
khai báo `using [Clock]`. Bên gọi cung cấp các nhà cung cấp tương ứng thông qua
câu lệnh `provide` (như `provide Database = prod;` hoặc `provide Logger = sink in { ... }`);
không có gì được tiêm ngầm ẩn.

Cùng một ngữ pháp `using [...]` điều khiển cả **DI lúc chạy** và **meta lúc biên dịch**:

- Lúc chạy (`core.context.standard`): `Database`, `Logger`, `Clock`, `FileSystem`,
  `Config`, `Metrics`, `Auth`, `Cache`, `Tracer` — các nhà cung cấp được nối
  tường minh qua `provide`.
- Lúc biên dịch (`core.meta.contexts`): `TypeInfo`, `AstAccess`, `CodeSearch`,
  `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`, `CompileDiag`, `StageInfo` —
  các quyền năng do trình biên dịch cung cấp được khai báo tại điểm gọi siêu lập trình.

Một kỷ luật tra cứu, một mô hình chi phí. Chi phí lúc chạy là một lần tra cứu nhà
cung cấp (vài nano-giây); chi phí lúc biên dịch là bằng không. Không có biến cục bộ
theo luồng (thread-local), không có trạng thái bao quanh (ambient state), không có
singleton toàn cục, không có biến môi trường nào được thư viện chuẩn đọc ngầm.

**Phản mẫu (Anti-pattern):** Biến toàn cục ẩn (kiểm tra «nếu `LOG_LEVEL` được đặt...»
bên trong bộ ghi log), thư viện chuẩn bị vá nóng (một bài kiểm thử âm thầm viết lại
đồng hồ hệ thống), ngoại lệ ngầm định (ném ngoại lệ làm thay đổi chữ ký hành vi của
hàm mà không đổi khai báo). Verum bác bỏ từng trường hợp trên — mọi thuộc tính tính
toán của một hàm đều được theo dõi lúc biên dịch, và mọi phụ thuộc đều là một phần
của chữ ký hàm.

**Hệ quả:** Tái cấu trúc trở nên cơ giới. Chuyển một hàm sang một ngữ cảnh khác chỉ
là bài toán xem ngữ cảnh mới phơi bày những nhà cung cấp nào; chữ ký của hàm cho
bạn biết ngay phép di chuyển đó có hợp lệ hay không. Kiểm thử cũng trở nên cơ giới:
bài kiểm thử tự nối các nhà cung cấp nó muốn. Không có thư viện chuẩn «chế độ kiểm
thử» — mọi đích biên dịch đều dựng với cùng một thư viện chuẩn.

## 6. Kiến trúc là một kiểu {#6-architecture-is-a-type}

Ý định kiến trúc — *mô-đun này được phép làm gì, nó phụ thuộc vào gì, nó bảo toàn
những bất biến nào, nó đang ở giai đoạn trưởng thành nào, nó đứng trên nền tảng
siêu lý thuyết nào* — là một chú thích có kiểu được trình biên dịch cưỡng chế.
Tám thành phần gốc (Capability, Boundary, Composition, Lifecycle, Foundation, Tier,
Stratum, Shape) bao phủ toàn bộ từ vựng; một chú thích `@arch_module(...)` mang
kiểu kiến trúc đầy đủ của một cog.

Leo thang quyền năng, vi phạm ranh giới, thoái lui vòng đời, trôi lệch nền tảng,
trộn tầng, trộn thanh ghi, phá vỡ tính kết hợp khi tổ hợp, thoái lui trích dẫn
bắc cầu — mỗi lỗi đều là một chẩn đoán ổn định phát ra lúc dựng, kèm mã lỗi ổn định
không thay đổi dù văn bản mô tả có được viết lại. Chẩn đoán đó là đầu ra có cấu
trúc để các công cụ tuyến sau tiêu thụ.

Đây là nguyên lý giúp Verum mở rộng tới **các hệ thống liên hợp (federated systems)**
mà không đánh mất kỷ luật vốn giúp nó hoạt động trên một con chip nhúng đơn lẻ. Một
liên hợp gồm nhiều dịch vụ, mỗi dịch vụ có bất biến ranh giới và bề mặt quyền năng
riêng, tạo thành một kiểu kiến trúc mà trình biên dịch xác thực trên toàn dự án.
Sự trôi lệch trong chú thích của bất kỳ dịch vụ nào sẽ nổi lên thành một lỗi chẩn
đoán, chứ không phải một sự cố trên môi trường sản xuất.

**Phản mẫu (Anti-pattern):** Kiến trúc bằng sơ đồ. Sơ đồ luôn trôi lệch khỏi mã
nguồn; mã nguồn là nguồn chân lý, còn sơ đồ chỉ ghi lại một trạng thái lịch sử.
Verum xóa bỏ khoảng cách giữa sơ đồ và mã nguồn bằng cách biến sơ đồ thành một chú
thích có kiểu: chỉ có một nguồn chân lý duy nhất, và nó được kiểm tra tự động.

**Hệ quả:** Rà soát mã nguồn cho một thay đổi kiến trúc trở thành rà soát phần khác
biệt của một chú thích duy nhất. Trình biên dịch tự thực hiện phép duyệt đồ thị.
Biên niên sử kiểm toán ghi lại thay đổi đó. **Xem [Kiến trúc-như-Kiểu](/vi/docs/architecture-types).**

## 7. Cơ sở tin cậy đủ nhỏ để đọc hết trong một lượt {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Câu chuyện về tính đúng đắn của Verum *không* phải là «trình kiểm chứng tự động
đã bảo thế, hãy tin chúng tôi». Cơ sở tin cậy phải **tường minh, phân lớp và
kiểm toán được**:

- Một nhân khởi động bằng mã nguồn Verum có thể đọc bằng mắt thường — các quy tắc
  suy luận tối giản, được tổ chức mỗi quy tắc một tệp, cùng phần giàn khung ngữ cảnh,
  phán đoán và tính đúng đắn đi kèm. Người rà soát có thể đọc từ đầu tới cuối mà
  không cần phụ thuộc ngoài.
- Một trình kiểm tra chứng minh thuộc cơ sở tin cậy tối giản, thực hiện đối khớp
  quy tắc trực tiếp kèm phép thế tường minh. Người rà soát cũng có thể đọc phần này
  từ đầu tới cuối.
- Một sổ đăng ký kiểm toán phân tách dấu chân siêu lý thuyết của từng quy tắc nhân —
  nó dựa trên những tiên đề lý thuyết tập hợp nào, đòi hỏi những vũ trụ Grothendieck
  nào, và thừa nhận những trích dẫn ngoài nào.

Một nhân thuật toán thứ hai — chuẩn hóa bằng đánh giá (normalisation-by-evaluation),
khác biệt về mặt cấu trúc so với nhân thứ nhất — chạy song song. Kiểm thử sai biệt
(differential testing) sẽ đánh trượt kiểm toán ngay khoảnh khắc hai nhân bất đồng
trên bất kỳ chứng chỉ nào. Fuzzing đột biến mở rộng phép kiểm tra sai biệt tới các
chứng chỉ có hình dạng tùy ý mà danh sách chuẩn tắc không bao phủ hết. Một chốt
kiểm tra tính sống tổng hợp luôn-chấp-nhận giữ cho phép kiểm tra sai biệt không bị
rỗng nghĩa (non-vacuous).

Mỗi trích dẫn ngoài đều được đăng ký bằng một bộ ba có cấu trúc (tên khuôn khổ,
đường dẫn bổ đề, chuỗi trích dẫn). Trích dẫn một tiên đề chưa đăng ký là một lỗi
biên dịch. Ranh giới tin cậy là *có thể liệt kê*: `verum audit --framework-axioms`
liệt kê mọi giả định ngoài mà dự án phụ thuộc vào.

**Phản mẫu (Anti-pattern):** Một cơ sở tin cậy quá lớn không thể đọc trong một lượt.
Một ranh giới «chúng tôi tin LLVM» có ghi trong tài liệu nhưng không được liệt kê
chi tiết. Một hệ thống chứng minh nơi các tiên đề được trích dẫn trở nên vô hình vì
chúng nằm trong phần prelude của thư viện chuẩn. Verum bác bỏ mọi điều đó — ranh giới
tin cậy là thứ người rà soát có thể kiểm toán, và kiểm toán đòi hỏi phải liệt kê được.

**Hệ quả:** Thêm một tiên đề khuôn khổ mới là một quyết định kỹ thuật trọng yếu
hiển thị rõ trong biên niên sử kiểm toán. Gỡ bỏ một tiên đề được trích dẫn là một
bước thu hẹp cơ sở tin cậy đo đếm được. Thăng cấp một quy tắc «chấp nhận có nợ»
thành «được giải trừ bởi khuôn khổ» là một cải tiến cụ thể và quy thuộc được.
**Xem [Kiến trúc → Nhân tin cậy](/vi/docs/architecture/trusted-kernel).**

## 8. Một mã nguồn duy nhất, không phân nhánh phương ngữ {#8-single-source-no-fork-between-dialects}

Mã nguồn của một dự án Verum biên dịch cho trình thông dịch, đích AOT, đích GPU,
đích nhúng, kiểm toán kiểm chứng, xuất chứng minh và trích xuất chương trình —
tất cả từ cùng các tệp `.vr`. Không có «phương ngữ nghiên cứu» đối lập với «phương
ngữ sản xuất», không có «chế độ kiểm tra» đối lập với «chế độ không kiểm tra»,
không có «chế độ nghiêm ngặt» tắt đi một nửa ngôn ngữ.

Các hồ sơ (profiles) thu hẹp những gì bộ công cụ phát ra (một hồ sơ nhúng loại bỏ
phụ thuộc bộ cấp phát heap; một hồ sơ `no_std` loại bỏ thư viện chuẩn), nhưng chúng
không làm thay đổi ngôn ngữ nguồn. Một hàm chạy được trong hồ sơ máy tính bàn sẽ biên
dịch giống hệt trong hồ sơ nhúng nếu nó không phụ thuộc vào một tính năng bị hồ sơ
đó hạn chế.

Cùng kỷ luật đó áp dụng cho các cấp độ kiểm chứng: `@verify(runtime)` và
`@verify(certified)` là hai giá trị thuộc tính; thân hàm hoàn toàn giống nhau. Nâng
cấp mức kiểm chứng thuần túy là một thay đổi thuộc tính, không phải viết lại mã.

**Phản mẫu (Anti-pattern):** Những ngôn ngữ tách thành các phương ngữ không tương
thích dọc theo trục kiểm chứng hoặc trục đích nền tảng. Những ngôn ngữ đòi hỏi một
«ngôn ngữ đặc tả» tách biệt đặt cạnh ngôn ngữ cài đặt. Những ngôn ngữ mà tập con
được kiểm chứng nhỏ hơn hẳn ngôn ngữ cài đặt và buộc phải cài đặt lại khi một hàm
được đưa vào kiểm chứng. Verum bác bỏ cả ba.

**Hệ quả:** Chuyển một hàm từ «phát hành không kiểm chứng» sang «phát hành có
kiểm chứng hình thức» là một bước nâng cấp mức kiểm chứng cộng thêm có thể một
khai báo kiểu tinh chỉnh. Thân hàm không dịch chuyển. Chiều ngược lại cũng đúng —
hạ cấp một hàm (một nguyên mẫu nghiên cứu quay về thành một thử nghiệm nhanh) chỉ
là thay đổi một thuộc tính duy nhất.

## 9. Thân thiện với kiểm toán ngay từ cấu trúc {#9-audit-friendly-by-construction}

Mọi khẳng định Verum đưa ra đều **quan sát được một cách cơ giới**. Các cổng kiểm
toán phát ra JSON có cấu trúc — được đánh phiên bản lược đồ, ghim vào một phiên bản
nhân, phù hợp cho lưu trữ dài hạn. Đối chiếu (diff) hai báo cáo giữa các bản phát
hành để thấy chính xác điều gì đã thay đổi trong thế trận tin cậy của dự án.

Các hạng mục kiểm toán được tổ chức thành các dải — tính đúng đắn của nhân, định
kiểu kiến trúc, trích dẫn khuôn khổ, vệ sinh diễn đạt, xuất chứng minh liên định
dạng, kế hoạch cơ giới hóa, công cụ hỗ trợ, và một bộ tổng hợp gói duy nhất đưa ra
phán quyết trụ cột trên toàn dự án. Một gói xanh là một cam kết có cấu trúc rằng
*mọi* khẳng định được liệt kê đều đã được kiểm chứng cơ giới tại thời điểm kiểm toán.

**Phản mẫu (Anti-pattern):** Một khẳng định «tin tôi đi, đã kiểm chứng rồi» không
có tạo tác có cấu trúc nào hậu thuẫn. Một huy hiệu trạng thái mà ý nghĩa phụ thuộc
vào việc nó đến từ lần chạy CI nào. Một chế độ kiểm chứng mà sự vắng mặt của cảnh báo
được diễn giải là thành công. Verum bác bỏ tất cả — một cuộc kiểm toán đạt chuẩn
phải là một tạo tác có cấu trúc với lược đồ ổn định và hình dạng có thể diff được.

**Hệ quả:** Thế trận kiểm chứng của dự án là một tạo tác có thể bảo trì. Hướng dẫn
người đóng góp mới bao gồm việc đọc biên niên sử kiểm toán, chứ không phải đi hỏi
vặn các kỹ sư lâu năm về ranh giới tin cậy «thực sự» của dự án. Kiểm toán tuân thủ
trở thành một thao tác tự động so sánh biên niên sử. **Xem [Kiến trúc-như-Kiểu →
Giao thức kiểm toán](/vi/docs/architecture-types/audit-protocol).**

## 10. Sức biểu đạt triệt để ở nơi mang lại giá trị xứng đáng {#10-radical-expressiveness-where-it-earns-its-keep}

Các nguyên lý ở trên là các ràng buộc. Mặt đối diện — những gì Verum *chấp nhận* —
được xây dựng quanh kỷ luật «sức biểu đạt ở nơi mang lại giá trị xứng đáng». Ngôn ngữ
chấp nhận:

- **Kiểu tinh chỉnh** ngay trong hệ thống kiểu, không phải như một lớp tách rời.
  `Int { self > 0 }` là một kiểu; các hàm trên nó hoạt động qua suy diễn kiểu thông
  thường; bộ máy kiểm chứng giải trừ các vị từ tại điểm dùng; thời gian chạy không
  bao giờ nhìn thấy phần tinh chỉnh.
- **Kiểu phụ thuộc** với Σ, Π, kiểu đồng nhất và đường dẫn cubical. Một mảng chỉ mục
  theo độ dài `[T; n]` (hoặc một cặp phụ thuộc
  `type SizedVec is n: Int, data: [Int; n];`) có độ dài là một số nguyên ở mức kiểu
  tổ hợp trơn tru với các điểm gọi hàm tổng quát thông thường. Một đường dẫn
  `Path<A>(a, b)` giữa hai giá trị là một chứng minh hạng nhất cho sự bằng nhau của chúng.
- **Kiểu tuyến tính và affine** cho các tài nguyên phải được dùng đúng một lần hoặc
  tối đa một lần. Các thuộc tính gắn kết `@quantity(0)`, `@quantity(1)` và
  `@quantity(omega)` chọn lượng từ cấu trúc phụ bên cạnh các khai báo kiểu `affine`
  mà không rời khỏi kỷ luật kiểm tra kiểu chuẩn.
- **Đa hình bậc cao** (`fn<R>(...)`) cho các trừu tượng kiểu bộ chuyển đổi (transducer)
  và mã chuyển đổi kiểu CPS.
- **Đa hình hàng (row polymorphism)** cho các bản ghi định kiểu theo cấu trúc và các
  kiểu thông điệp mở mà các khuôn khổ hệ phân tán sử dụng.
- **Kiểu quy nạp thương (quotient inductive types) và HIT** để suy luận về các lớp
  tương đương, monad tự do và các cấu trúc phạm trù bậc cao.
- **DSL chiến thuật kết hợp siêu lập trình** cho những chứng minh mà bộ máy kiểm chứng
  tự động không thể tự đóng. Chiến thuật sinh ra biểu thức nhân; nhân kiểm tra chúng;
  không gì thoát ra ngoài ranh giới tin cậy.
- **Đánh giá lúc biên dịch** thông qua chính hệ thống ngữ cảnh mà thời gian chạy sử dụng.
  Siêu lập trình được tiếp cận thông tin kiểu, truy cập AST, tìm kiếm mã, phản chiếu lược đồ.
- **Hạ cấp GPU** thông qua MLIR cho các tác vụ dạng tensor cần song song hóa vượt ra ngoài
  những gì lớp SIMD của CPU cung cấp.

Mỗi tính năng đều chịu chung kỷ luật như phần còn lại của ngôn ngữ: chỉ trả chi phí
cho những gì dùng tới, không trạng thái ẩn, không thời gian chạy ẩn, bộ máy bị xóa
sạch trừ khi bạn yêu cầu tường minh. Một dự án không cần đường dẫn cubical sẽ không
thấy bất kỳ bộ máy đường dẫn cubical nào trong tệp nhị phân đã biên dịch.

## Các nguyên lý kết hợp với nhau như thế nào {#how-the-principles-compose}

Mười nguyên lý ghép lại thành một kỷ luật nhất quán duy nhất:

- **Chỉ trả cho những gì bạn dùng** + **tính trung thực ngữ nghĩa** → một thư viện
  chuẩn có thể hoán đổi cài đặt theo từng đích biên dịch mà không phải sửa điểm gọi.
- **Tính đóng ba trục** + **kiến trúc là một kiểu** → một hệ phân loại vòng đời kiến
  trúc nơi trạng thái của mọi cog hiển thị trước trình biên dịch và nổi lên trong báo
  cáo kiểm toán.
- **Kiểm chứng là một phổ liên tục** + **một mã nguồn không phân nhánh phương ngữ** →
  chuyển dịch mượt mà từ nguyên mẫu sang mã đã kiểm chứng mà không phải viết lại thân hàm.
- **Không trạng thái ẩn** + **cơ sở tin cậy đủ nhỏ để đọc** → một ranh giới tin cậy có
  thể liệt kê và kiểm tra được từ đầu tới cuối.
- **Thân thiện với kiểm toán** + **kiến trúc là một kiểu** → các biên niên sử kiểm toán
  có thể diff nơi mọi thay đổi kiến trúc đều để lại dấu vết.
- **Chỉ trả cho những gì bạn dùng** + **sức biểu đạt triệt để** → một ngôn ngữ chấp nhận
  kiểu phụ thuộc, đường dẫn cubical, tài nguyên tuyến tính và siêu lập trình mà không áp
  chi phí lên trường hợp sử dụng đơn giản.

Bỏ đi bất kỳ nguyên lý nào trong mười nguyên lý đều làm thay đổi ngôn ngữ. Làm yếu đi
bất kỳ nguyên lý nào trong mười nguyên lý đều làm dịch chuyển đối tượng người dùng.
Chính sự kết hợp này làm cho Verum trở thành một ngôn ngữ mã nguồn duy nhất trải dài
từ vi chương trình nhúng, mã ứng dụng, kỹ nghệ tính đúng đắn cho tới toán học thuần túy.

## Bước tiếp theo {#where-to-go-next}

- [Hành trình khám phá ngôn ngữ](/vi/docs/getting-started/tour) thể hiện kỷ luật này
  trực tiếp trong mã nguồn.
- [Kiến trúc-như-Kiểu](/vi/docs/architecture-types) là nơi tính đóng ba trục và
  nguyên lý «kiến trúc là một kiểu» gặp nhau ở quy mô lớn.
- [Kiểm chứng](/vi/docs/category/verification) là nơi phổ liên tục được hiện thực hóa
  từ đầu tới cuối.
- [Tài liệu tham chiếu ngữ pháp](/vi/docs/reference/grammar-ebnf) là nơi các dạng cú pháp
  bề mặt được ghim chặt.
- [Giao thức kiểm toán](/vi/docs/architecture-types/audit-protocol) là nơi khả năng
  quan sát cơ giới được đưa vào vận hành.
