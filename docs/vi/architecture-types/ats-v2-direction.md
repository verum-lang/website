---
sidebar_position: 90
title: "ATS-V-2 — Kiến trúc ưu tiên suy luận"
description: "Định kiểu kiến trúc ưu tiên suy luận: các hàng năng lực được tính toán, ý định được ghim, phán đoán hai chiều, đường nối giao thức bị chặn và hợp đồng verum arch query."
locale: "vi"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/vi/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Ưu tiên suy luận {#ats-v-2-inference-first}

ATS-V-1, được trình bày xuyên suốt phần này, là một hệ thống *khai báo*:
tác giả viết `@arch_module(...)`, và trình biên dịch kiểm toán tuyên bố
được khai báo đó. Kinh nghiệm với chú thích khai báo cho thấy chế độ lỗi
mà hướng tiếp cận đó dễ dẫn tới — một tầng chú thích không được đối chiếu
liên tục với mã nguồn thực tế sẽ tích tụ những khẳng định sai lệch đầy tự
tin (xem ghi chú cập nhật trong
[bài blog Kiến trúc như Kiểu](/vi/blog/architecture-as-types)).

ATS-V-2 đảo ngược chiều của chân lý: trình biên dịch suy luận các sự kiện
năng lực trực tiếp từ mã nguồn trước, rồi đối chiếu các sự kiện suy luận
đó với bất kỳ ghim `@arch_module(...)` nào do tác giả viết.

## Quy luật hai tầng {#the-two-layer-law}

1. **Hình dạng được suy luận (Inferred Shape).** Trình biên dịch thu thập
   các sự kiện năng lực cho những thao tác được nhận dạng và lan truyền
   chúng qua các lời gọi đã phân giải, bao gồm cả các hàm trợ giúp đệ quy
   tương hỗ. Một phiên biên dịch có thể cung cấp bản tóm tắt cho các
   mô-đun đã biên dịch trước đó. Một truy vấn đơn tệp liệt kê các hàm
   được gọi đã gắn kết mà nó không thể phân giải. Một bản tóm tắt bậc
   cao hơn có thể giữ lại một hàng mở cho hàm gọi lại (callback) cho đến
   khi bên gọi cung cấp đối số.
2. **Hình dạng được ghim (Pinned Shape).** Một mô-đun có thể ràng buộc các
   năng lực bắt buộc bằng `requires`. Phép đối chiếu xác định các năng lực
   suy luận nằm ngoài ràng buộc đó (`escalations`). Khi mọi cạnh được
   theo dõi và mọi biến hàng đều đã được phân giải, nó cũng xác định các
   quyền đã khai báo nhưng vắng mặt trong tập sự kiện trích xuất được
   (`dead_rights`). Việc bỏ trống `requires` không ràng buộc bề mặt này;
   `requires: []` cho phép tường minh việc không yêu cầu năng lực nào.
   `exposes` khai báo độc lập bề mặt được cung cấp và không cấp quyền
   thực thi các năng lực đó trong thân hàm.

Mỗi sự kiện đều mang nguồn gốc xuất xứ của nó. Một sự kiện `computed` đến
trực tiếp từ phân tích thân hàm. Một sự kiện `cited` dựa trên một cận đã
khai báo (ví dụ: `@max_shape` của giao thức hoặc chú thích FFI). Một
trích dẫn gặp phải tại bất kỳ đâu trong chuỗi lời gọi đệ quy sẽ lan truyền
lên các bên gọi phụ thuộc vào nó. Một đối số callback bị thiếu vẫn giữ
hàng của nó mở; để đóng một callback là thuần túy, đối số thực tế của nó
phải cung cấp một hàng rỗng.

## Đường nối bị chặn {#bounded-seams}

- **Các giao thức khai báo `@max_shape(...)`** — cận trên của các triển
  khai của chúng (ví dụ:
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Một lời gọi thông qua tham số có kiểu giao thức đóng góp cận đó như một
  sự kiện `cited` và giữ cho bản tóm tắt của bên gọi ở trạng thái đóng.
  Việc xóa kiểu (erasure) không hợp thức hóa (launder) năng lực: việc lưu
  trữ vào một khe có kiểu giao thức được phán đoán theo cùng cận đó.
- **Extern / FFI** không bao giờ được suy luận xuyên qua ranh giới ngoại
  lai: nó mang một ghim bắt buộc, được ghi nhận là `cited` dựa trên thẩm
  quyền của tác giả.

## Ranh giới cưỡng chế cấp tiến trình {#process-level-enforcement-boundary}

Một mục tiêu thiết kế xa hơn của ATS-V-2 là biên dịch các hình dạng năng
lực được khai báo thành cơ chế cưỡng chế ở cấp hệ điều hành — các bộ lọc
lời gọi hệ thống tiến trình (process syscall filters) dẫn xuất từ Shape,
ghép cặp với kiểm tra luồng giá trị xuyên miền tĩnh nhằm bác bỏ ngay tại
thời điểm biên dịch các tải trọng (payload) mang quyền không được miền đích
cho phép. Vì các bộ lọc syscall của hệ điều hành chỉ thu hẹp chứ không mở
rộng, việc mở rộng quyền đòi hỏi một ranh giới tiến trình mới thay vì biến
đổi một bộ lọc đang hoạt động.

**Giới hạn hiện tại:** việc phát bộ lọc syscall cấp tiến trình và cưỡng chế
luồng năng lực xuyên miền là các đặc tả thiết kế và hiện chưa được trình
biên dịch phát sinh. Suy luận tĩnh, các đường nối `@max_shape` của giao
thức và phép đối chiếu `verum arch query` là bề mặt đã được triển khai.

## Bề mặt truy vấn và suy luận hiện tại {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — báo cáo bề mặt năng lực được
  suy luận, ghim do tác giả viết, nguồn gốc từng nguyên tử (`computed` hoặc
  `cited: <source>`), bản tóm tắt từng hàm (`function`, `atoms`,
  `open_over`) và `unresolved_calls`. Trong đầu ra JSON:
  - `comparison` phân biệt `unpinned`, `partial`, `ground_match` và
    `ground_difference`.
  - Kết quả `partial` giữ lại các `escalations` đã biết và để `dead_rights`
    là `null` (các hàng mở hoặc lời gọi chưa phân giải ngăn cản việc kết
    luận một quyền là dư thừa/chết).
  - `pinned` báo cáo ràng buộc `requires` do tác giả viết; `pinned_exposes`
    báo cáo `exposes` riêng biệt. Ở cả hai trường, `null` nghĩa là bị bỏ
    qua và `[]` nghĩa là rỗng tường minh. Chỉ riêng siêu dữ liệu phi năng lực
    không tạo ra ràng buộc rỗng.
  - Các khai báo `@arch_module(...)` không hợp lệ sẽ làm truy vấn thất bại.
  - Một `ground_match` đối chiếu các sự kiện năng lực trích xuất được với
    ràng buộc `requires`; nó không thiết lập sự tương đương hành vi hay
    xác minh bề mặt `exposes`.
- **Suy luận bắc cầu, xuyên mô-đun** trong pha ATS-V của trình biên dịch
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), cung cấp đầu vào
  cho chính các chẩn đoán `ATS-V-AP-001` (`CapabilityEscalation`) được ghi
  chép trong phần này.
- **Các khai báo `@max_shape` của giao thức**, được thu thập theo từng
  mô-đun vào phiên biên dịch và được cưỡng chế xuyên qua các đường nối lời
  gọi có kiểu giao thức.
