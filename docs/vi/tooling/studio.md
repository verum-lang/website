---
sidebar_position: 4
title: Verum Studio
description: "Không gian làm việc đồ họa trên trình duyệt để chỉnh sửa mã Verum cục bộ và trên nút từ xa, gỡ lỗi VBC tương tác, Proof Infoview, thăng cấp CBGR, điểm kiểm tra và cộng tác tác nhân được xét duyệt."
locale: "vi"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/vi/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio mở một không gian làm việc ngay trong trình duyệt của bạn. Hãy
chỉnh sửa mã nguồn Verum, chạy một tập lệnh, kiểm tra một mô-đun hoặc kiểm tra
một định lý hay hợp đồng hàm hữu hạn trong khi vẫn giữ mã nguồn và kết quả
hiển thị cùng lúc. Để xem chuyến tham quan trực quan với ảnh chụp giao diện
Tối và Sáng đặt cạnh nhau, hãy xem
**[tổng quan Verum Studio](/vi/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="vi" />

## Tham quan Studio trong 5 phút {#five-minute-studio-tour}

Mới làm quen với Verum Studio? Làm theo năm bước sau để đi từ khởi chạy tới gỡ lỗi trực tiếp và kiểm tra chứng minh:

1. **Khởi chạy:** chạy `verum studio ./my-project` (hoặc `verum-studio --workspace ./my-project` độc lập) và mở URL có mã thông báo `http://127.0.0.1:<port>/#<token>` được in ra trên terminal của bạn.
2. **Chỉnh sửa & kiểm tra:** mở bất kỳ tệp `.vr` nào trong cây không gian làm việc; chẩn đoán, kiểu khi di chuột và hoàn thành mã chạy trên cùng chỉ mục trình biên dịch và LSP dùng chung.
3. **Chạy hoặc gỡ lỗi VBC:** kích hoạt Run để truyền luồng stdout/stderr trong bảng đầu ra, hoặc đặt điểm dừng ở lề trái và khởi động trình gỡ lỗi VBC tương tác để kiểm tra khung ngăn xếp và biến cục bộ.
4. **Kiểm tra chứng minh & CBGR:** đặt con trỏ vào một `theorem`, hợp đồng `requires`/`ensures` hoặc tham chiếu để xem các nghĩa vụ Proof Infoview và gợi ý thăng hạng bậc CBGR đặt cạnh nhau.
5. **Điểm kiểm tra & xét duyệt:** chụp một điểm kiểm tra không gian làm việc trước các đợt tái cấu trúc lớn hoặc các chỉnh sửa tác nhân được xét duyệt, sau đó đối chiếu sai khác hoặc khôi phục trực tiếp từ khung điểm kiểm tra.

## Khởi chạy không gian làm việc {#start-a-workspace}

Biên dịch máy chủ Studio độc lập và tiến trình xử lý chứng minh mã nguồn từ
kho lưu trữ Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Mở URL do tiến trình in ra. URL này chứa thông tin xác thực phiên; hãy giữ bí
mật nó. Các tài nguyên trình soạn thảo được đóng gói sẵn, nên việc chỉnh sửa
và thực thi cục bộ không cần CDN hay dịch vụ Node.js đang chạy. Để lưu trữ
Studio trên nút phát triển, nút biên dịch hoặc nút GPU từ xa, hãy truyền
`--host` và `--port` (xem mục
[Lưu trữ cục bộ và trên nút từ xa](#local-and-remote-node-hosting) bên dưới).

Nếu không có mã thông báo (token), Studio sẽ hiển thị trang kết nối. Không
gian làm việc chỉ mở sau khi máy chủ chấp nhận thông tin xác thực; phím Escape
không bỏ qua bước này. Mã thông báo được lưu trong thẻ trình duyệt hiện tại
và được kiểm tra trên mọi yêu cầu API. Quyền truy cập phiên bị từ chối sẽ khóa
lại không gian làm việc trong khi vẫn bảo toàn bản nháp trong trình soạn thảo
của bạn.

Các bản dựng CLI có tích hợp Studio cũng cung cấp `verum studio [WORKSPACE]`,
với `verum playground` là bí danh. Sử dụng `--codex` hoặc `--agy` để chọn tệp
thực thi nhà cung cấp cục bộ và `--proof` để chọn tiến trình xử lý chứng minh
mã nguồn. Studio tra cứu các tên tệp thực thi mặc định trên `PATH`.

### Lưu trữ cục bộ và trên nút từ xa {#local-and-remote-node-hosting}

Cả `verum studio [WORKSPACE]` (bí danh `verum playground`) lẫn `verum-studio`
độc lập đều hỗ trợ phiên cục bộ trên một máy chủ cũng như lưu trữ trên máy
chủ phát triển, biên dịch hoặc GPU từ xa:

| Cờ CLI | Biến môi trường | Mặc định | Mục đích |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Địa chỉ IP hoặc tên máy chủ giao diện gắn kết (`127.0.0.1`, `::1`, `0.0.0.0`, `::`, hoặc một IP LAN / WireGuard / Tailscale cụ thể). |
| `--port <PORT>` | — | `0` | Cổng lắng nghe TCP tường minh cho nút từ xa, proxy ngược hoặc bộ chứa (`0` tự chọn một cổng khả dụng). |
| `--public-origin <ORIGIN>` (có thể lặp lại) | `VERUM_STUDIO_PUBLIC_ORIGIN` (phân tách bằng dấu phẩy) | *(không có)* | Ghim các tiêu đề `Host` và `Origin` được phép phía sau proxy ngược HTTPS (ví dụ: `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(tự sinh)* | Mã thông báo phiên chia sẻ trước tùy chọn (`>= 24` ký tự in được không phải khoảng trắng). Khi bỏ qua, Studio tạo mới một mã thông báo CSPRNG 256-bit lúc khởi động. |

Theo mặc định, Studio gắn kết vào `127.0.0.1` với cơ chế bảo vệ chống gắn kết
lại DNS (DNS-rebinding) nghiêm ngặt và chấp nhận cả `127.0.0.1:<port>` lẫn
`localhost:<port>`, hoạt động trực tiếp qua chuyển tiếp cổng SSH.

**1. Chuyển tiếp cổng SSH (gắn kết loopback mặc định):**

```bash
# Trên nút từ xa
verum studio /srv/project --port 7788

# Trên máy cục bộ của bạn
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Mở URL `http://127.0.0.1:7788/...` (hoặc `http://localhost:7788/...`) được in
ra trong trình duyệt cục bộ của bạn.

**2. Gắn kết trực tiếp giao diện WireGuard hoặc Tailscale:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Khi gắn kết vào một IP không phải loopback cụ thể mà không có
`--public-origin`, Studio ghim `Host` vào giao diện đó và yêu cầu tiêu đề
`Origin` của trình duyệt phải khớp cùng máy chủ và cổng.

**3. Proxy ngược HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio ghim cả `Host` lẫn `Origin` vào các nguồn gốc công khai đã khai báo và
tự động gửi `X-Accel-Buffering: no` trên luồng Server-Sent Events
(`GET /events`) để proxy ngược chuyển phát cập nhật trực tiếp mà không đệm.

**4. Gắn kết giao diện đại diện (`0.0.0.0` hoặc `::`) cho bộ chứa hoặc nút từ xa:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Khi gắn kết vào địa chỉ đại diện mà không có `--public-origin`, Studio chấp
nhận mọi tiêu đề `Host` hợp lệ về cú pháp miễn là `Origin` của trình duyệt
khớp cùng máy chủ và cổng. Hãy thêm `--public-origin` bất cứ khi nào bạn muốn
giới hạn `Host` và `Origin` về các điểm cuối công khai cụ thể. Khi khởi động,
Studio in ra URL truy cập có mã thông báo (`http://<bind>/#<token>`, hoặc
`<public-origin>/#<token>` cùng với `Listening on: http://<bind>`) và phát ra
lời nhắc truyền tải chế độ từ xa khi gắn kết vượt ra ngoài loopback.

:::caution{title="Ranh giới bảo mật và thực thi"}
Xác thực mã thông báo Bearer theo thời gian hằng số là bắt buộc trên mọi yêu
cầu `/api` và `/events`, và các yêu cầu CSRF liên nguồn gốc đều bị từ chối.
Studio giao tiếp bằng HTTP thuần trên trình lắng nghe đã gắn kết: luôn kết thúc
mã hóa truyền tải qua proxy ngược HTTPS, WireGuard, Tailscale hoặc đường hầm
SSH khi phơi bày Studio ra ngoài loopback. Các chương trình được gửi lên thực
thi với quyền hệ điều hành của tài khoản máy chủ từ xa—chỉ mở và thực thi mã
mà bạn tin cậy. Ngân sách thời gian thực thi bên ngoài và đầu ra chỉ là giới
hạn tài nguyên, không phải hộp cát (sandbox) cấp hệ điều hành. Chỉnh sửa cộng
tác nhiều người dùng không được hỗ trợ.
:::

## Sắp xếp không gian làm việc của bạn {#arrange-your-workspace}

Các mũi tên ở tiêu đề bảng điều khiển sẽ thu gọn Trình khám phá (Explorer) và
Cộng tác viên (Collaborator) thành các thanh hẹp hiển thị trạng thái tệp và
tác nhân, còn bảng Kết quả (Results) thành dải tóm tắt. Chọn một thanh thu
gọn hoặc mũi tên của Kết quả để khôi phục lại. Kéo đường phân chia để thay đổi
kích thước bảng; khi tiêu điểm nằm trên đường phân chia, dùng các phím mũi
tên, Home hoặc End, hoặc Enter để thu gọn. Kích thước bảng và tùy chọn thu gọn
được lưu trong trình duyệt này.
Thanh tiêu đề cung cấp bảng lệnh (Command palette), các nút bật/tắt bảng,
chuyển đổi giao diện và Cài đặt (Settings). Di chuột qua biểu tượng thao tác
hoặc di chuyển tiêu điểm bàn phím tới đó để xem nhãn. Nút giao diện chuyển vòng
trực tiếp giữa Hệ thống (System), Sáng (Light) và Tối (Dark); Hệ thống tuân
theo tùy chọn hệ điều hành của bạn.

Studio ưu tiên giữ không gian cho trình soạn thảo khi cửa sổ thu hẹp. Mở rộng
một bảng bên sẽ ưu tiên cho bảng đó khi cả hai bảng bên không thể hiển thị
vừa. Trên màn hình nhỏ, sử dụng thanh điều hướng phía dưới để chuyển khung. Ở
các cửa sổ thấp, mở rộng Kết quả sẽ dùng vùng trung tâm; thu gọn nó sẽ quay
lại trình soạn thảo. Thanh cuộn giữ kín đáo khi đứng yên và hiện lên khi tương
tác.

Trình soạn thảo hỗ trợ **thanh nhiều thẻ** để giữ nhiều tệp trong không gian
làm việc mở cùng lúc, cùng với các tùy chọn điều khiển **cỡ chữ** và **dây nối chữ lập trình (programming ligatures)** trong
**Cài đặt (Settings)** (được lưu theo từng trình duyệt cùng với bố cục bảng và
lựa chọn giao diện).

## Lệnh bàn phím {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="vi" />

Mở **Bảng lệnh (Command palette)** bằng Command/Ctrl + Shift + P hoặc biểu
tượng trên thanh tiêu đề. Tìm kiếm theo tên lệnh đã dịch hoặc mã định danh lệnh
ổn định, dùng Lên/Xuống để chọn và Enter để thực thi. Escape đóng bảng lệnh và
khôi phục tiêu điểm. Các lệnh không khả dụng vẫn hiển thị nhưng không thể thực
thi. Lệnh trong bảng lệnh và nút trên thanh công cụ dùng chung các hành động
và kiểm tra tính khả dụng.

| Thao tác | Phím tắt mặc định |
| --- | --- |
| Bảng lệnh (Command palette) | Command/Ctrl + Shift + P |
| Phím tắt | F1 |
| Cài đặt | Command/Ctrl + Dấu phẩy |
| Tìm tệp dự án | Command/Ctrl + P |
| Bật/tắt Trình khám phá | Command/Ctrl + B |
| Bật/tắt Cộng tác viên | Command/Ctrl + Shift + B |
| Bật/tắt Kết quả | Command/Ctrl + J |
| Tập trung trình soạn thảo / cộng tác viên / kết quả | Alt + 1 / 2 / 3 |
| Lưu mã nguồn | Command/Ctrl + S |
| Chạy mã nguồn, khi trình soạn thảo đang được tập trung | Command/Ctrl + Enter |
| Kiểm tra mô-đun, khi trình soạn thảo đang được tập trung | Command/Ctrl + Shift + Enter |
| Kiểm tra một khai báo, khi trình soạn thảo đang được tập trung | Alt + Shift + Enter |
| Tìm trong mã nguồn | Command/Ctrl + F |
| Tìm kiếm toàn không gian làm việc | Command/Ctrl + Shift + F |
| Đi tới dòng | Alt + G |
| Đi tới định nghĩa | F12 |
| Xem nhanh định nghĩa (Peek definition) | Alt + F12 |
| Đi tới triển khai | Alt + Shift + F12 |
| Tìm tất cả tham chiếu | Shift + F12 |
| Ký hiệu tài liệu / Ký hiệu không gian làm việc | Command/Ctrl + Shift + O / Alt + Shift + O |
| Phân cấp lời gọi (Call hierarchy) | Alt + Shift + H |
| Hiển thị kiểu và tài liệu | Command/Ctrl + Shift + Space |
| Điều hướng lùi / tiến | Ctrl + F12 / Ctrl + Shift + F12 |
| Chẩn đoán tiếp theo / trước đó trong trình soạn thảo | F8 / Shift + F8 |
| Đổi tên ký hiệu xuyên tệp | F2 |
| Định dạng tài liệu | Alt + Shift + F |
| Yêu cầu tự động hoàn thành | Ctrl + Space |
| Bật/tắt điểm dừng (breakpoint) | F9 |
| Trình gỡ lỗi tiếp tục / bước qua / bước vào / bước ra / dừng | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Mở Proof Infoview & Bản đồ nhiệt CBGR | Alt + Shift + P |
| Kiểm tra phân tích thoát CBGR | Alt + Shift + E |
| Thăng cấp tham chiếu CBGR an toàn (`&T` → `&checked T`) | Alt + Shift + C |
| Gửi tin nhắn tác nhân, khi khung soạn thảo đang được tập trung | Command/Ctrl + Enter |

**Hiển thị kiểu và tài liệu** mở cùng khung di chuột (hover) LSP mà chuột sử
dụng, bao gồm chữ ký đã định dạng và tài liệu hướng dẫn. Nhấn Escape để đóng
nó. Di chuyển con trỏ hoặc chỉnh sửa tài liệu sẽ đóng cửa sổ bật lên bàn phím
này. Lệnh này cũng có sẵn trong bảng lệnh và có thể gán lại phím.

**Định dạng tài liệu** sử dụng thao tác định dạng LSP Verum dùng chung và tệp
thực thi Verum đã cấu hình. Thao tác này sửa vùng đệm hiện tại mà không lưu tệp
và tạo một bước hoàn tác duy nhất. Nếu tài liệu thay đổi trong lúc đang định
dạng, Studio sẽ từ chối kết quả cũ. Các phạm vi không hợp lệ, chỉnh sửa chồng
chéo và chỉnh sửa làm tách một ký tự Unicode đều bị từ chối trước khi bất kỳ
thay đổi nào được áp dụng. Trình định dạng giữ chú thích gắn với cùng các token
mã và bảo toàn cách viết nguyên văn của hằng. Việc sắp xếp các câu lệnh nhập
(import) được bỏ qua trong các tệp có chứa chú thích hoặc token nhiều dòng. Nếu
trình định dạng thất bại, nguyên nhân sẽ được báo cáo và vùng đệm giữ nguyên
không đổi.

Mở **Cài đặt → Phím tắt (Settings → Keyboard shortcuts)** hoặc nhấn F1 để tìm
kiếm, chỉnh sửa hoặc đặt lại tổ hợp phím. Nhập một tổ hợp như `Mod+Shift+K`
hoặc `F6`, rồi nhấn Enter trong trường đó hoặc chọn biểu tượng Áp dụng
(Apply). `Mod` tuân theo nền tảng: Command trên macOS và Ctrl ở các hệ điều
hành khác. `Ctrl` và `Meta` chọn phím bổ trợ tường minh; `Alt` và `Shift` có
thể bổ sung cho một phím. Dấu câu sử dụng tên phím vật lý như `Slash` hoặc
`Comma`. Các phím tắt đi theo vị trí phím trên các bố cục bàn phím khác nhau.
Gán rỗng sẽ vô hiệu hóa phím tắt; đặt lại sẽ khôi phục mặc định. Các tổ hợp
gốc của Studio vẫn được giữ dành riêng sau khi gán lại để chúng không vô tình
kích hoạt hành động của trình duyệt như Lưu trang.

Các phím tắt Studio xung đột nhau trong các ngữ cảnh chồng chéo sẽ bị từ chối.
Trình soạn thảo và khung soạn tin nhắn tác nhân có thể dùng chung một phím tắt
vì ngữ cảnh nhập liệu của chúng tách biệt. Các lệnh cốt lõi của trình soạn
thảo, bao gồm hoàn tác, làm lại, tìm kiếm và tự động hoàn thành, đều tham gia
vào sổ đăng ký này; các phím gắn trước đó của chúng sẽ ngừng điều phối sau khi
gán lại. Chọn văn bản gốc, di chuyển con trỏ và các phím tắt chỉnh sửa còn lại
của trình soạn thảo vẫn tiếp tục hoạt động. Phím tắt tùy chỉnh được ưu tiên
hơn các mặc định đó của trình soạn thảo. Việc giữ phím của trình duyệt và hệ
điều hành vẫn có thể ngăn một số tổ hợp chạm tới trang web.

Các tùy chọn được lưu trong trình duyệt này. Chú giải công cụ (tooltip) và gợi
ý phím tắt trợ năng phản ánh các phím gắn đang hoạt động. Các hộp thoại và quá
trình gõ bộ gõ (input-method composition) tạm dừng việc điều phối phím tắt
không gian làm việc. Tab di chuyển giữa các điều khiển; dùng phím mũi tên trong
cây tệp, các thẻ kết quả và đường phân chia đang tập trung. Nhấn Escape rồi
Tab cho phép bạn rời khỏi trình soạn thảo mà không chèn thụt lề. Các điều
khiển cây và bảng lệnh cục bộ cũng tôn trọng quá trình gõ bộ gõ và chính xác
các phím bổ trợ. Giữ phím Enter không mở lặp lại tệp hay thực thi lặp lại lệnh
trong bảng lệnh; điều hướng bằng phím mũi tên có thể lặp lại. Trong cây tệp,
Alt + Enter mở phần xem xét của một tệp đã thay đổi và không làm gì với tệp
chưa thay đổi.

## Điều hướng dự án và xem xét thay đổi {#navigate-a-project-and-review-changes}

Điều hướng mã nguồn lưu giữ vị trí tệp và vùng chọn cho phiên này. Dùng các
biểu tượng Lùi/Tiến hoặc lệnh bàn phím tương ứng để quay lại từ định nghĩa,
chẩn đoán và liên kết kiến trúc. Các chỉnh sửa ánh xạ lại vị trí trong vùng
đệm hiện tại. Hủy chuyển tệp sẽ giữ nguyên bản nháp và đích lịch sử. Nếu một
tệp đã lưu bị thay đổi từ bên ngoài, Studio mở mã nguồn hiện tại và báo cáo
rằng đã không khôi phục vùng chọn lỗi thời. Các lệnh này có thể được gán lại
trong **Cài đặt → Phím tắt**.

Trình khám phá (Explorer) tải các thư mục khi bạn mở rộng chúng và hỗ trợ quản
lý tệp không gian làm việc (**tạo**, **đổi tên** và **xóa** tệp và thư mục,
kèm xác nhận và kiểm tra tính an toàn đường dẫn). Các cây con đang đóng không
yêu cầu quét đệ quy ban đầu. Trạng thái mở rộng thư mục được ghi nhớ theo từng
không gian làm việc. Dùng phím mũi tên để điều hướng, Trái/Phải để thu gọn
hoặc mở rộng, Enter để mở tệp, và Home/End để đi tới mục hiển thị đầu tiên
hoặc cuối cùng. Gõ tiền tố tên tệp sẽ di chuyển tiêu điểm trong cây đang hiển
thị. **Thu gọn thư mục (Collapse folders)** khôi phục chế độ xem gốc.

Bộ lọc tệp tìm kiếm đường dẫn trên toàn dự án, kể cả các thư mục đang đóng.
Sau khi nhấn Command/Ctrl + P, gõ một đường dẫn và nhấn Enter để mở tệp khớp
đầu tiên. Xuống/Lên di chuyển tiêu điểm đến mục hiển thị đầu tiên/cuối cùng
trong cây để tiếp tục điều hướng bằng bàn phím. Kết quả giữ nguyên phân cấp
thư mục. Tìm kiếm dừng lại sau 200 kết quả khớp hoặc 50.000 mục đã duyệt và
báo cáo việc cắt bớt; hãy tinh chỉnh truy vấn để thu hẹp kết quả. Một thư mục
đơn lẻ có thể chứa tối đa 10.000 mục được hiển thị. Đường dẫn ẩn, liên kết
tượng trưng (symlink), `target`, `node_modules` và `llvm` bị loại khỏi điều
hướng.

**Thay đổi (Changes)** lọc cây tệp về các thay đổi Git, bao gồm tệp đã xóa và
tệp chưa được theo dõi (untracked). Số đếm trên thư mục tổng hợp các mục con
đã thay đổi. Huy hiệu hai ký tự giữ riêng trạng thái index và working-tree của
Git: `M` nghĩa là đã sửa, `A` đã thêm, `D` đã xóa, `R` đã đổi tên và `??` chưa
được theo dõi; dấu chấm nghĩa là không thay đổi ở phía đó. Trạng thái xung đột
vẫn hiển thị rõ. Chân trang phân biệt nhánh Git, không gian làm việc không có
Git và trường hợp không thể kiểm tra Git.

Chọn huy hiệu thay đổi hoặc nhấn Alt+Enter trên một tệp đã thay đổi để xem xét
nó. **Staged** so sánh index với HEAD; **Working tree** so sánh các tệp đã
lưu với index. Một tệp chưa theo dõi hiển thị toàn bộ văn bản đã lưu của nó.
Bản nháp chưa lưu trong trình soạn thảo có dấu chấm riêng và không thuộc cả hai
phép so sánh Git. Từ chế độ xem thay đổi, Studio hỗ trợ
**đưa vào vùng đệm (staging)** (`workspace.git_stage`),
**bỏ khỏi vùng đệm (unstaging)** (`workspace.git_unstage`) và **commit**
(`workspace.git_commit`) trực tiếp các thay đổi đã xem xét; các thao tác reset
và loại bỏ mang tính phá hủy vẫn nằm ngoài Studio.
Trạng thái được làm mới tự động thông qua các sự kiện không gian làm việc trực
tiếp khi trang đang hiển thị; **Làm mới tệp (Refresh files)** yêu cầu cập
nhật ngay lập tức.
Việc làm mới giữ nguyên các hàng tệp hiện có, tiêu điểm bàn phím và các nút xem
xét thay đổi. Nếu một tệp đang được tập trung biến mất, tiêu điểm chuyển về
thư mục cha còn tồn tại hoặc hàng lân cận; cây rỗng trả tiêu điểm về bộ lọc
tệp.
Trạng thái Git và các bản vá mô tả thời điểm đọc của chúng, không phải ảnh
chụp nguyên tử của kho lưu trữ.

### Điểm kiểm tra và tìm kiếm không gian làm việc {#checkpoints-and-workspace-search}

**Tìm kiếm không gian làm việc (Workspace Search)** (`Command/Ctrl + Shift + F`)
mở một khung tìm kiếm có thể neo giữ để tìm kiếm trên các tệp không gian làm
việc đã lưu với khớp biểu thức chính quy, khớp toàn bộ từ, bật/tắt phân biệt
chữ hoa/thường và bộ lọc đường dẫn bao gồm/loại trừ. Chọn một kết quả khớp sẽ
nhảy thẳng tới tệp và dòng tương ứng.

**Điểm kiểm tra (Checkpoints)** chụp nhanh trạng thái tệp không gian làm việc
dưới `.verum-studio/checkpoints/` để bạn có thể thử nghiệm an toàn trước các
chỉnh sửa hoặc tái cấu trúc diện rộng:

- `checkpoint.create` chụp một bản ảnh có đặt tên của các tệp không gian làm
  việc được theo dõi.
- `checkpoint.list` duyệt các điểm kiểm tra đang lưu giữ kèm dấu thời gian và
  số lượng tệp.
- `checkpoint.diff` hiển thị bản xem trước diff hợp nhất trực tiếp giữa một điểm
  kiểm tra và không gian làm việc hiện tại.
- `checkpoint.restore` khôi phục các tệp về điểm kiểm tra và tải lại gọn gàng
  các thẻ trình soạn thảo đang mở bị ảnh hưởng.

Các chỉnh sửa nhiều tệp (như đổi tên `F2` xuyên tệp và các bộ chỉnh sửa tác
nhân đã xác minh) tự động tạo một điểm kiểm tra trước khi áp dụng trước lúc
ghi thay đổi xuống đĩa.

Studio cũng duy trì một trình theo dõi hệ thống tệp kết nối với máy chủ ngôn
ngữ (`didChangeWatchedFiles`) và đẩy chẩn đoán trực tiếp, sự kiện theo dõi,
cập nhật Git và thông báo gỡ lỗi/kiểm thử tới các thẻ đang kết nối qua luồng
Server-Sent Events đã xác thực (`GET /events`).

Các công cụ tác nhân được xét duyệt `verum_files` và `verum_changes` sử dụng
cùng các dịch vụ thư mục, tìm kiếm đường dẫn và Git này. Việc phát hiện trên
hệ thống tệp không chứng minh phân tích trình biên dịch hay độ bao phủ chứng
minh. Các đề xuất mã nguồn Verum vẫn giữ năng lực chỉ-mã-nguồn và kiểm tra
phiên bản của chúng.

Việc mở, tải lại hoặc tạo một tài liệu sẽ kiểm tra rằng bản nháp hiện tại
chưa thay đổi trong lúc chờ đọc hoặc xác nhận. Nếu bạn tiếp tục gõ, Studio giữ
nguyên bản nháp đó và thông báo rằng thao tác chuyển tiếp phải được thử lại.
Việc lưu bản nháp cũng bảo toàn các chỉnh sửa được thực hiện trong lúc yêu cầu
lưu đang được xử lý.

## Xem xét kiểm tra lint dự án {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="vi" />

Mở **Kết quả → Chẩn đoán (Results → Diagnostics)** và chọn
**Kiểm tra lint dự án (Project lint)**. Studio quét các mã nguồn Verum đã lưu
trên toàn không gian làm việc và áp dụng cấu hình lint của từng gói. Tìm kiếm
theo đường dẫn tệp, quy tắc, thông điệp hoặc gợi ý. Chọn một mức độ nghiêm
trọng để thu hẹp kết quả. Thẻ hiển thị số lượng khớp và tổng số khi có bộ lọc
đang bật. Phần tóm tắt cũng cho biết có bao nhiêu kết quả khớp trên màn hình
và bao nhiêu tệp đã được trình phân tích cú pháp chấp nhận. Chọn một phát hiện
để mở vị trí mã nguồn của nó.

Dùng dấu ngoặc kép để tìm kiếm chính xác một cụm từ trong một trường. Bạn có
thể kết hợp cụm từ với các từ riêng lẻ. Ví dụ, `main.vr "unused import"` khớp
cả đường dẫn lẫn cụm từ trong cùng một phát hiện. Phép khớp không phân biệt
chữ hoa/thường. Một dấu ngoặc kép mở sẽ gom phần văn bản còn lại trong khi bạn
đang gõ.

Nhấn **Enter** trong trường tìm kiếm dự án để mở phát hiện đầu tiên đang hiển
thị. **Shift + Enter** mở phát hiện cuối cùng đang hiển thị. Chọn
**Hiển thị thêm phát hiện (Show more findings)** để đưa nhóm tiếp theo vào điều
hướng bàn phím.

Dùng **Sao chép chẩn đoán đang hiển thị (Copy visible diagnostics)** bên cạnh
các bộ lọc dự án để sao chép các phát hiện đang hiển thị theo đúng thứ tự.
**Hiển thị thêm phát hiện** thêm các kết quả khớp tiếp theo vào báo cáo. Mỗi
mục bao gồm mức độ nghiêm trọng, quy tắc, đường dẫn tương đối với không gian
làm việc và thông điệp, cộng với dòng và cột đánh số từ 1 và
**Hành động được gợi ý (Suggested action)** khi có. Báo cáo loại trừ dữ liệu
chỉnh sửa, mã băm nguồn và các thay đổi chưa lưu. Hãy làm mới lượt kiểm tra
sau khi thay đổi mã nguồn đã lưu.

Mở rộng **Các tệp không thể phân tích cú pháp (Files that could not be parsed)**
để mở bất kỳ tệp nào bị ảnh hưởng, ngay cả khi các phát hiện của nó bị lọc ra
hoặc nằm ở trang sau. Nếu một tệp phân tích cú pháp thất bại và báo cáo không
có chẩn đoán trình phân tích cú pháp cho nó, Studio đếm một lỗi cho tệp đó.
Các quy tắc quét văn bản vẫn có thể báo cáo các phát hiện khác.

**Hành động được gợi ý** hiển thị lời khuyên của trình lint bên dưới thông
điệp. Khi trình lint cũng cung cấp chỉnh sửa, hãy chọn
**Xem xét chỉnh sửa được gợi ý (Review suggested edit)** để kiểm tra chính xác
đoạn văn bản mà quy tắc sẽ thay đổi.
**Áp dụng vào trình soạn thảo (Apply to editor)** tạo một chỉnh sửa có thể
hoàn tác duy nhất. Lưu tệp khi thay đổi đã sẵn sàng. Nếu mã nguồn thay đổi sau
lần kiểm tra, hãy làm mới báo cáo trước khi áp dụng chỉnh sửa.

Bảng lệnh cung cấp **Kiểm tra dự án bằng trình lint (Inspect project with linter)**.
Tác nhân dùng `verum_lint` và trình khách dòng lệnh dùng `verum lint --inspect`.
Mỗi báo cáo bao gồm SHA-256 của mã nguồn và các phạm vi chỉnh sửa UTF-16 cho
từng tệp bị ảnh hưởng. Trong báo cáo JSON, trường tùy chọn
`finding.suggestion` chứa văn bản thuần. Một phát hiện có thể có gợi ý mà
không có chỉnh sửa áp dụng tự động bằng máy. Máy chủ ngôn ngữ đưa gợi ý đó vào
một dòng riêng của thông điệp chẩn đoán.

### Trình chạy kiểm thử gốc {#native-test-runner}

Studio tích hợp một **Trình chạy kiểm thử gốc (Native Test Runner)** trong
khung Kết quả để phát hiện và chạy các bộ kiểm thử `@test` trên toàn không gian
làm việc mà không cần rời khỏi trình soạn thảo. Lọc kiểm thử theo tên hoặc
mô-đun, xem xét trạng thái đạt/thất bại/bỏ qua và chẩn đoán lỗi cho từng kiểm
thử, và nhảy thẳng tới các khẳng định thất bại. Các tác nhân gọi cùng trình
chạy này thông qua `verum_test`.

## Chọn ngôn ngữ giao diện {#choose-an-interface-language}

Mở **Cài đặt (Settings)** để chọn tiếng Anh hoặc tiếng Nga và kiểm tra đường
dẫn không gian làm việc, địa chỉ máy chủ và trạng thái kết nối.
Ban đầu Studio tuân theo ngôn ngữ trình duyệt được hỗ trợ và ghi nhớ lựa chọn
tường minh của bạn. Việc chuyển đổi sẽ cập nhật giao diện, nhãn trợ năng và
tìm kiếm trong trình soạn thảo mà không tải lại không gian làm việc hay làm
mất bản nháp, lịch sử hoàn tác hoặc các thao tác đang hoạt động. Mã nguồn, chẩn
đoán trình biên dịch, báo cáo chứng minh và phản hồi của tác nhân vẫn giữ
nguyên văn bản gốc.

## Kiểm tra bản dựng thư viện chuẩn {#inspect-a-standard-library-build}

Trong **Cài đặt → Báo cáo thư viện chuẩn (Settings → Standard library report)**,
chọn một nhật ký bản dựng cục bộ có một dòng `[stdlib-unavailable]` duy nhất
hoặc một tệp JSON chứa báo cáo từ dòng đó. Trình duyệt đọc tệp đã chọn ở cục
bộ. Các tổng số mô tả bản dựng đã tạo ra báo cáo đó. Danh sách trống khiến
hành vi lúc chạy chưa được kiểm thử.

Lọc theo bất kỳ phần nào của tên mô-đun, hàm hoặc thao tác. Tìm kiếm không
phân biệt chữ hoa/thường. Các nhóm khớp sẽ mở rộng và số lượng đã lọc xuất hiện
tách biệt khỏi tổng số bản dựng. Mỗi mục cung cấp độ lệch byte trong mã nguồn
mô-đun được dùng cho bản dựng đó. **Xóa bộ lọc (Clear filter)** khôi phục các
nhóm trước đó. Chọn một báo cáo hiện tại khác sẽ xóa ô tìm kiếm.

Để so sánh các bản dựng, chọn tệp cũ hơn dưới mục
**Báo cáo trước đó (tùy chọn) (Previous report (optional))**. Studio liệt kê
những thao tác nào mới xuất hiện, những thao tác nào biến mất và những thao
tác nào vẫn còn. Nó nhóm các lời gọi lặp lại theo mô-đun, hàm và thao tác. Di
chuyển một lời gọi sang một độ lệch byte khác vẫn giữ nguyên số đếm của nó.

Phép so sánh bao trùm cả hai báo cáo đầy đủ. Trường tìm kiếm chỉ lọc báo cáo
hiện tại. Chọn **Gỡ bỏ báo cáo trước đó (Remove previous report)** để quay lại
một bản dựng đơn lẻ. Một lời gọi có thể biến mất khi một mô-đun rời khỏi bản
dựng, vì vậy hãy dùng một kiểm thử lúc chạy riêng biệt để xác nhận tính năng
hoạt động.

## Khám phá tập lệnh {#explore-a-script}

Thử nghiệm khởi đầu là một tập lệnh Verum hoàn chỉnh:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Chọn **Chạy (Run)** để thực thi nó qua đầu vào tập lệnh stdin của CLI.
Kết quả đầu ra là `42`. Vùng đệm được gửi lên sẽ được thực thi ngay cả khi chưa
được lưu. Chế độ tập lệnh sử dụng cùng một phần triển khai ngôn ngữ và thư viện
chuẩn như CLI; Studio không dịch các thử nghiệm sang ngôn ngữ khác.

Mở **Tùy chọn thực thi (Execution options)** để chọn
**Chế độ mã nguồn (Source mode)**, ngân sách thời gian thực thi và quyền của
tập lệnh. **Khai báo mã nguồn (Source declarations)** giữ nguyên cú pháp mô-đun
và nhận diện tiêu đề tập lệnh. **Đầu vào tập lệnh (Script entry)** cho phép
tường minh các câu lệnh cấp cao nhất trong tài liệu hiện tại. Lựa chọn này áp
dụng đồng thời cho phân tích trong trình soạn thảo, Chạy và Kiểm tra; nó không
thay đổi cách phân tích cú pháp các tệp được nhập. Lựa chọn có hiệu lực trong
thẻ trình duyệt hiện tại. Hãy dùng tiêu đề tập lệnh khi ý định này cần đi kèm
với tệp. Các thao tác chứng minh yêu cầu **Khai báo mã nguồn**.

**Mặc định Nguồn / CLI (Source / CLI defaults)** giữ nguyên chính sách
frontmatter của CLI; nếu không có chính sách tường minh, việc thực thi có thể
không bị hạn chế. **Từ chối mọi quyền cấp (Deny all grants)** truyền
`--deny-all`, xóa bỏ các quyền cấp bao gồm cả những quyền trong frontmatter.
**Cho phép mọi quyền cấp (Allow all grants)** truyền `--allow-all`. Đây là các
cơ chế kiểm soát chính sách của trình thông dịch, không phải sự cô lập cấp hệ
điều hành: phạm vi bao phủ phụ thuộc vào thao tác lúc chạy và không giam giữ
mọi FFI hay đường dẫn thực thi lồng nhau. Chỉ thực thi mã đáng tin cậy.

**Kiểm tra kế hoạch chạy (Inspect run plan)** hiển thị mã băm nguồn, tệp thực
thi, ngân sách và chế độ đã chọn mà không khởi chạy tiến trình. Chỉnh sửa mã
nguồn hoặc thiết lập thực thi sẽ làm mất hiệu lực kế hoạch đang hiển thị. Mỗi
lần chạy giữ lại cùng hợp đồng đó trong biên lai của nó; một biên lai cũ hơn
không ghi nhận chế độ quyền sẽ hiển thị là **Chưa ghi nhận (Not recorded)**.
Kiểm tra mô-đun và kiểm tra chứng minh từ chối các ghi đè quyền tập lệnh thay
vì âm thầm bỏ qua chúng. Các công cụ tác nhân sử dụng cùng bộ lập kế hoạch và
trình khởi chạy này: `verum_plan` kiểm tra một yêu cầu, trong khi việc thực thi
vẫn tuân theo quy trình xét duyệt bởi con người hiện có.

**Kiểm tra mô-đun (Check module)** chạy `verum check` trên một ảnh chụp mã
nguồn. Hãy dùng nó cho mã nguồn mô-đun, chẳng hạn như:

```verum
fn main() {
    print(42);
}
```

Tiêu đề tập lệnh chọn phân tích cú pháp tập lệnh cho CLI, LSP và Studio. Các
câu lệnh cấp cao nhất trần yêu cầu **Đầu vào tập lệnh** trong Studio. Chuyển
đổi chế độ sẽ làm mất hiệu lực phân tích và kế hoạch ngay cả khi các byte mã
nguồn không đổi. Biên lai ghi lại chế độ: một chế độ khác, hoặc một biên lai
cũ hơn không ghi nhận chế độ, không thể được trình bày làm bằng chứng cho tài
liệu hiện tại.

Studio tuần tự hóa các lượt lưu của chính mình và so sánh phiên bản trên đĩa
với phiên bản bạn đã mở trước khi thay thế một tệp. Một chỉnh sửa từ bên ngoài
được phát hiện sẽ từ chối lượt lưu và giữ bản nháp của bạn sẵn sàng để xem
xét. Đây là cơ chế phát hiện xung đột lạc quan: một tiến trình ghi độc lập vẫn
có thể tranh chấp khi thay thế tệp trên hệ thống tệp. Tránh ghi đồng thời trong
khi áp dụng thay đổi. Trình soạn thảo cũng mở và lưu các tệp văn bản dự án
UTF-8 thông thường có dung lượng lên tới 512 KiB. Chạy, Kiểm tra và Chứng minh
áp dụng cho mã nguồn `.vr`; văn bản hỗ trợ dùng chỉnh sửa văn bản thuần không
có chẩn đoán Verum. Đường dẫn ẩn, duyệt lên thư mục cha, nội dung nhị phân và
liên kết tượng trưng đều bị từ chối.

## Trình gỡ lỗi VBC tương tác {#interactive-vbc-debugger}

Studio tích hợp sẵn một **trình gỡ lỗi VBC Tầng 0 tương tác** để chạy từng bước
qua các chương trình Verum trực tiếp từ trình soạn thảo:

- **Điểm dừng (Breakpoints)**: Nhấp vào lề trình soạn thảo hoặc nhấn **F9** để
  bật/tắt điểm dừng trên các dòng có thể thực thi.
- **Điều khiển thực thi**: Bắt đầu hoặc tiếp tục bằng **F5**, bước qua bằng
  **F10**, bước vào bằng **F11**, bước ra bằng **Shift + F11**, dừng bằng
  **Shift + F5**, hoặc tạm dừng phiên đang chạy (`debug.pause`).
- **Ngăn xếp lời gọi, biến và thanh ghi**: Kiểm tra các khung ngăn xếp đang
  hoạt động, ràng buộc cục bộ và thanh ghi VBC tại mỗi điểm dừng. Các tham
  chiếu CBGR hiển thị **thẻ tham chiếu CBGR** nội dòng cho biết tầng (`&T`,
  `&checked T`, `&unsafe T`), loại tham chiếu, thế hệ, kỷ nguyên (epoch),
  quyền năng và trạng thái còn sống (liveness).
- **Bảng điều khiển & trình đánh giá biểu thức**: Kiểm tra trực tiếp đầu ra
  `stdout` và `stderr` đã thu được cùng với **trình đánh giá biểu thức**
  (`debug.evaluate`) để truy vấn giá trị trong khung đang hoạt động.
- **Bộ đếm đo lường CBGR**: Theo dõi trực tiếp số lượng kiểm tra CBGR, phân bổ
  theo tầng và số lần thất bại trên thanh đo lường của trình gỡ lỗi trong suốt
  quá trình thực thi.

## Kiểm tra chẩn đoán lúc chạy {#inspect-runtime-diagnostics}

Chọn **Chạy kèm chẩn đoán lúc chạy (Run with runtime diagnostics)** trong bảng
lệnh, hoặc bật **Ghi nhận chẩn đoán lúc chạy (Record runtime diagnostics)**
trong Tùy chọn thực thi. Lệnh này có thể có phím tắt riêng trong Phím tắt.
Công cụ tác nhân được xét duyệt `verum_run` chấp nhận cùng tùy chọn
`runtime_diagnostics: true` và trả về cùng biên lai. Hãy dùng tệp thực thi
Verum có hỗ trợ `--runtime-report`.

**Số đo điều phối phương thức (Method dispatch measurements)** ghi lại các
lệnh điều phối VBC `CallM` đã thực thi trong trình thông dịch này. Mỗi hàng xác
định thực thể mô-đun, bên gọi, vị trí mã byte, bộ chọn phương thức và kết quả,
kèm số lần gọi và tổng/thời gian tối đa của trình xử lý tính bằng nano giây.
Các hàng được sắp xếp theo tổng thời gian trình xử lý. Đây là thời gian bên
trong trình xử lý điều phối phương thức: một lời gọi bước vào khung của một
hàm khác không bao gồm phần thực thi sau đó của hàm ấy. Các lời gọi đồng bộ
lồng nhau có thể chồng chéo thời gian, vì vậy cộng tất cả các hàng lại không
cho ra tổng thời gian chương trình. Bản thu có giới hạn giữ lại tối đa 64 hàng
vị trí/kết quả riêng biệt và báo cáo tường minh các lời gọi bị lược bỏ. Các
lời gọi được phân giải tĩnh và các lệnh khác không được tính là `CallM`.

Thao tác này giữ lại một báo cáo có giới hạn về các lỗi CBGR do bộ điều phối
bảng của trình thông dịch đó trả về. Kiểm tra loại lỗi, thanh ghi hoặc địa chỉ
mờ đục, giá trị thế hệ hoặc kỷ nguyên khi khả dụng, hàm và vị trí mã byte. Các
bộ đếm vẫn là chuỗi thập phân để trình đọc JSON không làm tròn chúng. Báo cáo
nêu rõ kiểm tra CBGR có được bật khi bắt đầu thu thập hay không. Tối đa 256
quan sát điều phối được giữ lại; một bản thu đầy sẽ báo cáo tường minh các
quan sát bị lược bỏ. Một lỗi có thể xuất hiện tại nhiều ranh giới lời gọi.

**Hàng đợi tác vụ (Task queue)** hiển thị ảnh chụp tối đa 64 tác vụ cộng tác
gần đây, kể cả các tác vụ có handle đã bị hủy bỏ. Mỗi hàng giữ lại ID tác vụ,
trạng thái bộ lập lịch hiện tại và hàm đầu vào thực tế khi một khung được bước
vào. Các tác vụ thất bại hiển thị cùng lỗi trình thông dịch đã ghi nhận mà bên
gọi đang chờ nhận được. Văn bản lỗi bị giới hạn ở 2048 byte UTF-8; việc cắt
bớt và các tác vụ cũ hơn bị lược bỏ đều được ghi rõ. Một tác vụ đã hoàn tất có
thể trả về một giá trị lỗi ứng dụng. Việc hoàn tất không chứng minh tính đúng
đắn.

Ảnh chụp được thu thập khi lượt chạy CLI kết thúc; đây không phải dữ liệu đo
lường trực tiếp từ một máy chủ đang chạy. Các công việc nursery và luồng worker
gốc nằm ngoài bản thu này. Một tệp thực thi cũ hơn có thể bỏ qua hoàn toàn các
quan sát tác vụ; sự vắng mặt không có nghĩa là không có tác vụ nào đã chạy.
Việc thu thập không làm thay đổi lập lịch, không lan truyền lỗi tách rời vào
tác vụ cha và không rút ngắn vòng đời handle tác vụ.

Báo cáo JSON được tuần tự hóa có giới hạn dùng chung là **1 MiB**. Các ký tự
thoát JSON cũng tính vào giới hạn đó. Nếu cần thiết, quá trình xuất sẽ loại bỏ
toàn bộ từng quan sát và báo cáo số đếm riêng cho các bản ghi CBGR, vị trí
phương thức và kết quả tác vụ bị lược bỏ. Các số đếm này cộng thêm vào số lời
gọi và tác vụ cũ hơn bị lược bỏ của quá trình thu thập. Các lỗi và phép đo
được giữ lại không bị viết lại để nhét vừa. Danh tính nguồn và lượt chạy vẫn
giữ nguyên vẹn. Các bản ghi CBGR và phương thức giữ phần tiền tố ban đầu; bản
ghi tác vụ giữ các mục gần đây nhất. Các phần trống có sự lược bỏ không chứng
minh rằng không có lỗi nào xảy ra.

Vỏ bọc `verum.runtime-report/2` yêu cầu hạch toán `export_loss`, bao gồm cả
các số đếm bằng không. Studio cũng đọc các báo cáo phiên bản 1, vốn thiếu
phần hạch toán xuất nên không xác lập bảo đảm ngân sách byte. Các bên tiêu thụ
chỉ hiểu phiên bản 1 phải từ chối phiên bản 2 thay vì âm thầm bỏ qua siêu dữ
liệu mất mát của nó.

Báo cáo phải khớp cả ID thao tác lẫn mã băm nguồn đã gửi. Báo cáo thiếu, sai
định dạng hoặc không khớp vẫn ở trạng thái không khả dụng. Chúng không thể
biến thành một bản thu thành công rỗng. Đây là các bản ghi chẩn đoán từ một
tiến trình cục bộ đáng tin cậy, không phải chứng chỉ chống giả mạo cho các
chương trình thù địch.

**Hiển thị dòng mã nguồn (Reveal source line)** mở tệp không gian làm việc đã
ghi nhận khi một mục bản đồ nguồn chính xác xác định được nó. Studio kiểm tra
phiên bản mã nguồn trước khi chọn dòng và tính đến tiêu đề tập lệnh tổng hợp
của CLI. Đối với các phần phụ thuộc và mã byte lưu đệm không có bản đồ nguồn
khớp, báo cáo hiển thị vị trí mã byte.

Bản thu này không truy vết vòng đời cấp phát, các kiểm tra tham chiếu thành
công, các thực thể trình thông dịch khác hoặc việc thực thi gốc/AOT. Một bản
thu CBGR rỗng mà không có lược bỏ khi thu thập hay khi xuất có nghĩa là không
quan sát thấy lỗi CBGR thuộc phạm vi bao phủ; đó không phải là chứng minh an
toàn bộ nhớ.

## Kiểm tra bằng chứng chứng minh {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="vi" />

Mở ví dụ định danh (`identity`). Trong **Tùy chọn thực thi (Execution options)**,
chọn **Định lý logic (Logical theorem)** dưới
**Phạm vi chứng minh (Proof scope)**, chọn `identity` dưới
**Khai báo chứng minh (Proof declaration)**, và chọn
**Kiểm tra một khai báo (Check a declaration)**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Tiến trình xử lý mã nguồn kiểm tra khai báo này bằng
[hồ sơ logic `verum-source-pi-id/1`](./native-proof-replay.md) tường minh. Bộ
chọn khai báo lấy từ phân tích trình biên dịch hiện tại. Nó cung cấp các định
lý logic, bổ đề và hệ quả cho phạm vi logic, và các hàm có hậu điều kiện cho
phạm vi hữu hạn. Tiên đề và các tên trùng lặp mơ hồ không được đưa ra. Việc
phát hiện không ngụ ý rằng một khai báo được hỗ trợ hay đã được chứng minh;
trình kiểm chứng được chọn sẽ kiểm tra nó một cách độc lập.

Studio ghi nhớ riêng phạm vi chứng minh và lựa chọn cho từng tài liệu trong
phiên đang kết nối. Một mục tiêu đơn lẻ không mơ hồ sẽ được chọn trong lần
dùng đầu tiên. Việc chỉnh sửa làm mất hiệu lực các hành động chứng minh cho
đến khi có phân tích mới. Xóa hoặc đổi tên một khai báo đang chọn đòi hỏi phải
chọn một mục tiêu hiện tại; Studio không tự thay thế bằng khai báo khác. Khóa
phiên sẽ xóa các lựa chọn.

Đổi hạng tử chứng minh từ `x` sang `A` sẽ dẫn đến từ chối. Đây là một phán
quyết chứng minh logic; nó không xác lập sự tương ứng với phần triển khai lúc
chạy hay tính hữu ích thực nghiệm.

Để kiểm tra phần thân một hàm thông thường và các hợp đồng của nó, hãy chọn
**Hợp đồng hàm hữu hạn (Finite function contract)** rồi chọn hàm đó.
[Hồ sơ mã nguồn hữu hạn](./native-proof-replay.md#finite-source-function-contracts)
kiểm tra các hàm Boolean và biến thể không trường, bao gồm các lời gọi có điều
kiện canh gác tới các hàm trợ giúp có hợp đồng. Kết quả thành công liệt kê các
hợp đồng hàm đã kiểm tra và nghĩa vụ lời gọi kèm chủ sở hữu và bên được gọi
của chúng. Mở rộng **Báo cáo trình kiểm tra đầy đủ (Full checker report)** để
kiểm tra chính xác phạm vi mã nguồn và gói chứng minh.

Đối với hợp đồng hữu hạn, hãy bật
**Kiểm tra đầu vào khả chấp (Check for admissible inputs)** để yêu cầu một
chứng minh riêng rằng tồn tại một số đối số thỏa mãn `requires`. Nếu miền giá
trị rỗng, Studio đánh dấu phép kiểm tra này là thất bại ngay cả khi phép kéo
theo là hợp lệ. Chạy lại phép kiểm tra để xác nhận một kết quả đã lưu.

Dùng **Hiển thị vị trí chứng minh (Reveal proof location)** bên cạnh một khai
báo, nghĩa vụ hoặc chẩn đoán có định vị để chọn chính xác mã nguồn của nó.
Nghĩa vụ lời gọi hiển thị vị trí lời gọi; hợp đồng hàm hiển thị khai báo của
chúng. Việc điều hướng có thể mở lại tệp đã ghi nhận. Studio xác minh mã băm
của mã nguồn và phạm vi, bảo toàn ranh giới ký tự Unicode và kiểm tra lại phiên
bản trình soạn thảo trước khi di chuyển vùng chọn.

Mỗi kết quả ghi lại hồ sơ đã chọn, khai báo và phiên bản mã nguồn. Chỉnh sửa
vùng đệm sẽ đánh dấu kết quả cũ là thuộc về một phiên bản khác. Studio xác
thực phản hồi của tiến trình xử lý đối chiếu với yêu cầu đó, danh tính trình
khai triển mã nguồn và trình kiểm tra gốc hiện tại, cùng bằng chứng gốc đầy đủ
và nhất quán. Phạm vi khai báo và phần phụ thuộc phải băm khớp với mã nguồn đã
thu; phạm vi lời gọi phải nằm bên trong khai báo sở hữu đã thu và tham chiếu
tới một bên được gọi đã thu. Riêng mã thoát bằng không hoặc trường trạng thái
`verified` là chưa đủ. Một kết quả thành công được lưu giữ nhưng thiếu ràng
buộc này, kể cả bằng chứng từ phiên bản trình kiểm tra khác, sẽ trở thành không
kết luận được khi được khôi phục. Tiến trình xử lý đã cấu hình và bộ lưu trữ
bằng chứng cục bộ vẫn là thành phần được tin cậy; các kiểm tra nhất quán này
không phải chữ ký số hay chứng minh độc lập cho phần triển khai của tiến trình
xử lý.

Các cấu trúc mã nguồn chưa được hỗ trợ vẫn tách biệt với các hợp đồng bị từ
chối. Tiến trình xử lý bị sập, báo cáo không khớp hoặc bị thiếu sẽ không kết
luận được; việc cạn kiệt giới hạn tài nguyên không phải là định lý bị từ chối.
Tạo tác chứng minh có ngân sách đầu ra riêng của tiến trình xử lý mã nguồn,
tách biệt với văn bản tiến trình thông thường, nên các gói kiểm tra hoàn chỉnh
không bị cắt bớt theo giới hạn luồng bảng điều khiển. Studio giải mã báo cáo
tiến trình xử lý (`SourceReport::decode_for`) và biên lai tác vụ chứng minh được
lưu bền vững (`decode_bounded_json` với `RECEIPT_JSON_NESTING_LIMIT` và ngân
sách cấu trúc `AdmissionLimits`) thông qua một phép kiểm tra vỏ bọc JSON lặp có
giới hạn trên ngăn xếp thông thường, vì vậy các báo cáo chứng minh sâu vượt quá
128 vật chứa JSON vẫn xác thực sạch sẽ cả trực tiếp lẫn sau khi tải lại khi
khởi động lại.

### Proof Infoview và bản đồ nhiệt CBGR {#proof-infoview-and-cbgr-heatmap}

Bên cạnh phát lại chứng minh gắn với mã nguồn, Studio cung cấp hai bảng phương
pháp hình thức trực tiếp được dẫn động bởi phân tích của trình biên dịch:

- **Proof Infoview tương tác** (**Alt + Shift + P**): Đi theo con trỏ bên trong
  các định lý, bổ đề và hàm có hợp đồng để hiển thị các mục tiêu chứng minh
  đang mở, giả thiết và gợi ý chiến thuật độc lập bộ giải (solver-agnostic).
  Một **REPL thử chiến thuật** nội dòng cho phép bạn thử nghiệm các chiến thuật
  ứng viên trên mục tiêu hiện tại mà không sửa đổi vùng đệm, trong khi các biểu
  ngữ trung thực làm nổi bật mọi cảnh báo **tiên đề bắc cầu** hoặc
  **phần phụ thuộc chưa được chứng minh** (`admit` / `sorry` / bên được gọi
  chưa kiểm chứng) đang ảnh hưởng tới khai báo.
- **Phân tích thoát & Bản đồ nhiệt tham chiếu CBGR** (**Alt + Shift + E** cho phân tích thoát; **Alt + Shift + P** cho Proof Infoview & Bản đồ nhiệt CBGR): Phủ các tầng phân
  tích thoát (escape analysis) trực tiếp lên trình soạn thảo để bạn phân biệt
  ngay lập tức tham chiếu mặc định `&T` (Tầng 0), `&checked T` đã được trình
  biên dịch chứng minh (Tầng 1) và `&unsafe T` (Tầng 2). Với các tham chiếu đã
  được trình biên dịch chứng minh an toàn thoát, nhấn **Alt + Shift + C** (hoặc
  dùng hành động mã nội dòng) để thăng cấp an toàn một lần nhấp từ `&T` lên
  `&checked T`.

## Làm việc với tác nhân {#work-with-an-agent}

Trong Cộng tác viên (Collaborator), chọn một nhà cung cấp rồi nhấn
**Kết nối (Connect)**. Codex sử dụng Codex CLI cục bộ với app-server v2 và các
công cụ động. Antigravity sử dụng CLI `agy` cục bộ hỗ trợ Giao thức Khách Tác
nhân (Agent Client Protocol — ACP) thông qua `agy acp`. Việc kết nối sẽ kiểm
tra giao thức và phiên nhà cung cấp đã lưu. **Đăng nhập (Sign in)** sử dụng quy
trình tài khoản riêng của nhà cung cấp: ChatGPT cho Codex hoặc Google cho
Antigravity. Studio giữ một hồ sơ riêng cho từng nhà cung cấp trong thư mục dữ
liệu ứng dụng cục bộ của hệ điều hành dưới `VerumStudio`. Quyền truy cập tài
khoản và giới hạn gói đăng ký được áp dụng.

Antigravity nhận văn bản bạn gửi và sử dụng mô hình mặc định của tài khoản. Nó
chạy trong một thư mục làm việc riêng tư. Studio kiểm tra các giới hạn công cụ
của hồ sơ trước khi chuyển tiếp lời nhắc. Ký tự `/` ở đầu sẽ kích hoạt cú pháp
lệnh của CLI, vì vậy Studio từ chối đầu vào đó trong một cuộc hội thoại văn
bản.

Chọn một vai trò trước khi gửi tin nhắn đầu tiên. Một **Tác giả (Author)**
Codex nhận vùng đệm trình soạn thảo đang chọn, bao gồm cả các chỉnh sửa chưa
lưu, cùng phiên bản đã lưu của nó. Tác nhân có thể đề xuất thay thế mã nguồn
hoặc yêu cầu chạy, kiểm tra hay chứng minh Verum. Hãy xem xét chính xác đề
xuất trước khi chấp nhận. Một đề xuất thay thế đòi hỏi phiên bản trên đĩa khớp
kỳ vọng.

Đối với `verum_run`, `verum_check` và `verum_proof`, máy chủ lưu trữ xây dựng
kế hoạch từ chính yêu cầu đang chờ phê duyệt trong lượt hoạt động của tác giả.
Mở rộng **Kiểm tra chính xác mã nguồn (Inspect exact source)** để đọc văn bản
được gửi. Xem xét đường dẫn và SHA-256 của nó, tệp thực thi, chế độ phân tích
cú pháp và giới hạn thời gian. Các lượt chạy cũng hiển thị chế độ quyền tập
lệnh và thiết lập chẩn đoán lúc chạy. Các lượt kiểm tra chứng minh hiển thị
khai báo và hồ sơ chứng minh. Bản xem trước vẫn giữ yêu cầu ở trạng thái chờ.
Nếu thất bại, **Từ chối (Decline)** là hành động khả dụng duy nhất.
Khi thao tác hoàn tất, phản hồi công cụ của nó bao gồm đầy đủ biên lai và chỉ
báo thành công đối với trạng thái `succeeded`. Hãy đọc báo cáo trình kiểm tra
để xem phán quyết chứng minh. Biên lai ghi lại kết nối, cuộc hội thoại và lượt,
cộng với `review_id` do máy chủ lưu trữ cấp cho yêu cầu đã được phê duyệt.
Chọn **Mở biên lai thao tác (Open operation receipt)** trên yêu cầu đã hoàn tất
để xem biên lai của nó trong **Kết quả (Results)**. Việc đính kèm thao tác vào
gói bằng chứng sẽ đưa các định danh này vào đúng như đã ghi nhận. Đối với các
biên lai tác nhân cũ hơn không có ID xét duyệt, lượt (turn) là định danh cụ thể
nhất hiện có.

Dùng **Người xét duyệt (Reviewer)** Codex cho một đánh giá mới mẻ. Cung cấp
cho nó câu hỏi, hành vi kỳ vọng và bất kỳ ID lượt chạy nào cần kiểm tra.
Studio gửi đường dẫn đang chọn và phiên bản đã lưu cùng với tác vụ. Người xét
duyệt có thể kiểm tra mã đã lưu, thay đổi Git, chẩn đoán trình biên dịch, định
nghĩa và các biên lai thao tác được lưu giữ. Máy chủ lưu trữ giới hạn vai trò
này ở các thao tác đọc được xét duyệt xuyên suốt cuộc hội thoại. Để chạy một
lượt xét duyệt độc lập trong khi tác giả đang làm việc, chọn
**Cuộc hội thoại mới (New conversation)**, chọn **Người xét duyệt (Reviewer)**
và gửi câu hỏi xét duyệt. Dùng bộ chọn **Cuộc hội thoại (Conversation)** hoặc
lệnh bàn phím **Chuyển cuộc hội thoại (Switch conversation)** để di chuyển qua
lại giữa chúng. Mỗi cuộc hội thoại giữ bản nháp, bản ghi hội thoại và lịch sử
sự kiện riêng. Một yêu cầu xét duyệt chạy nền xuất hiện trong bảng cộng tác
viên. Chuyển sang cuộc hội thoại của nó để kiểm tra và phê duyệt.
**Dừng (Stop)** ngắt lượt đang chọn. Các cuộc hội thoại này thuộc về thẻ trình
duyệt hiện tại và phiên nhà cung cấp.

Dùng **Chuyển tiếp tin nhắn… (Forward message…)** trên một phản hồi tác nhân
đã hoàn tất để chia sẻ nó với cuộc hội thoại khác. Chọn người nhận và xem xét
chính xác nội dung văn bản. Studio xác định cả người gửi lẫn người nhận theo
kết nối nhà cung cấp và ID cuộc hội thoại, chọn phản hồi theo số thứ tự sự
kiện của nó và kiểm tra SHA-256 của văn bản UTF-8.
**Gửi tới hộp thư đến (Send to inbox)** lưu tin nhắn đã phê duyệt vào hộp thư
của dự án. Mở **Tin nhắn dùng chung (Shared messages)** để đọc văn bản đã
chuyển. **Toàn bộ dự án (Entire project)** cho phép người vận hành tìm một
lượt chuyển giao sau khi phiên nhà cung cấp ban đầu của nó đã kết thúc. Việc
giao tin nhắn vẫn để lượt tiếp theo của người nhận do người vận hành quyết
định.

Một tác giả Codex có thể đề xuất chuyển giao bằng `verum_handoff`. Người vận
hành xem xét chính tin nhắn đó trước khi chuyển phát. Một tác giả hoặc người
xét duyệt Codex có thể yêu cầu `verum_inbox` để đọc hộp thư đến của chính mình.
Đối với cuộc hội thoại Antigravity, mở **Tin nhắn dùng chung** và chèn trích
dẫn đã nhận vào bản nháp trước khi gửi đi.

Mở rộng **Thứ tự hành động (Action order)** trong Cộng tác viên để kiểm tra
cuộc hội thoại đang chọn. Máy chủ lưu trữ theo dõi từng ID xét duyệt xuyên qua
các lời gọi xen kẽ. Nó kiểm tra rằng phê duyệt đi trước điều phối và kết quả
thuộc về cùng công cụ, lượt và xét duyệt. Từ chối một yêu cầu sẽ kết thúc nó
trước khi điều phối. Một chuỗi **đã kiểm tra (checked)** có thể bao gồm một
lời gọi thất bại hoặc một sự từ chối trước khi điều phối. Máy chủ lưu trữ giữ
tối đa 128 bước cho mỗi cuộc hội thoại. **Chưa hoàn tất (Incomplete)** xác định
một quyết định đang chờ, một lời gọi chưa kết thúc, các bước bị lược bỏ hoặc
một lần thực thi đã hoàn tất nhưng thiếu biên lai hay danh tính xét duyệt.
**Vi phạm (Violation)** xác định quan sát xung đột đầu tiên.

Tác giả và người xét duyệt Codex có thể yêu cầu `verum_action_sequence` không
đối số để kiểm tra cuộc hội thoại của chính mình. Ảnh chụp trả về loại trừ lượt
đọc đang diễn ra đó và nêu ID xét duyệt của nó trong `inspecting_review`. Bảng
của người vận hành bao gồm lượt đọc này trong thứ tự hành động của cuộc hội
thoại.

Từ chế độ xem kiến trúc, chọn
**Kiểm tra bằng chứng tài liệu (Inspect document evidence)** hoặc nút bằng
chứng bên cạnh một khai báo. Gói này hiển thị chính xác phiên bản mã nguồn,
phạm vi phân tích trình biên dịch, số lượng chẩn đoán tài liệu và các hợp
đồng hoặc trường của khai báo đang chọn. Mở rộng
**Bằng chứng máy đọc được (Machine-readable evidence)** để kiểm tra toàn bộ
gói, hoặc dùng **Sao chép gói (Copy packet)** để chuyển cho người xét duyệt.

Công cụ được xét duyệt `verum_evidence` chấp nhận đường dẫn không gian làm việc
và `expected_source_hash`. Dùng ID khai báo và phiên bản dự án từ
`verum_analyze` để ghim cùng lựa chọn đó. Một `operation_id` tùy chọn sẽ đính
kèm một thao tác đang lưu giữ vào chính tài liệu đầu vào của nó. Để đính kèm
nó vào một khai báo cụ thể, báo cáo trình kiểm tra cũng phải xác định khai báo
đó bằng tên, phạm vi byte UTF-8 và mã băm rút gọn. Phiên bản dự án của một
lượt chạy không được ghi nhận. Gói báo cáo riêng phiên bản dự án của trình biên
dịch. Dùng **Kiểm tra bằng chứng thao tác (Inspect operation evidence)** trong
Kết quả khi trình soạn thảo khớp với đầu vào của thao tác.

Ví dụ, yêu cầu người xét duyệt kiểm tra một lượt chạy bằng `verum_receipt`.
Cung cấp chính xác ID lượt chạy và, khi đánh giá một mã nguồn cụ thể, cung cấp
`expected_source_hash` của nó. Mã băm không khớp sẽ bị từ chối. Một lần thực
thi tập lệnh thành công xác lập kết quả đã quan sát cho lần gọi đó. Đối với
một định lý, hãy kiểm tra khai báo, hồ sơ chứng minh và kết quả trình kiểm tra.
Đối với một khẳng định về thực thi gốc, hãy kiểm tra bằng chứng bổ sung liên
kết mô hình với phần triển khai đó.

### Cổng xác minh đồng bộ và bộ công cụ tác nhân {#synchronous-verify-gate-and-agent-toolset}

Trước khi bộ chỉnh sửa được đề xuất của một tác nhân được trình bày để chấp
nhận, Studio chạy một **cổng xác minh đồng bộ** trên phiên bản ứng viên và gắn
cờ trực tiếp các vi phạm chính sách và kiến trúc ngay trên đề xuất:

- **Kiểm tra tính trung thực quy tắc kiến trúc (`ARH-001`..`ARH-009`)** và
  **kiểm tra phản mẫu ATS-V (`ATS-V-AP-043`)** nhằm ngăn ngừa hợp đồng rỗng
  tuếch, rò rỉ tiên đề hoặc `admit` âm thầm, và các ranh giới kiến trúc bị phá
  vỡ.
- **Kiểm tra thoái lui CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** phát hiện việc
  hạ cấp ngoài ý muốn từ tham chiếu Tầng 1 xuống Tầng 0 hoặc việc đưa vào tham
  chiếu unsafe chưa kiểm tra.
- **Kiểm tra leo thang quyền năng (`CAP-ESC-001`)** gắn cờ các quyền năng ngữ
  cảnh `using` mới được thêm vào làm mở rộng thẩm quyền của một khai báo.

Ngoài `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` và
`verum_action_sequence`, Studio cung cấp các công cụ tác nhân được xét duyệt
sau:

| Công cụ | Mục đích |
| --- | --- |
| `verum_test` | Chạy Trình chạy kiểm thử gốc của không gian làm việc với bộ lọc tên/mô-đun tùy chọn và trả về chẩn đoán đạt/thất bại có cấu trúc. |
| `verum_grep` | Tìm kiếm các tệp không gian làm việc đã lưu với bộ lọc regex, toàn bộ từ, chữ hoa/thường và đường dẫn. |
| `verum_cbgr` | Kiểm tra các tầng phân tích thoát CBGR và các ứng viên thăng cấp an toàn `&T` → `&checked T` cho một tệp. |
| `verum_proof_view` | Truy vấn trạng thái mục tiêu Proof Infoview, giả thiết, gợi ý chiến thuật và cảnh báo tiên đề bắc cầu/phần phụ thuộc chưa được chứng minh tại vị trí con trỏ. |
| `verum_verify_proposal` | Chạy cổng xác minh đồng bộ (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) đối với một bộ chỉnh sửa ứng viên trước khi xét duyệt. |
| `verum_explain` | Tra cứu giải thích có cấu trúc và hướng dẫn khắc phục cho mã chẩn đoán của trình biên dịch, trình lint và trình kiểm chứng. |

Các trình khách cục bộ sử dụng các giao thức nhà cung cấp đã được tài liệu hóa.
[Xác thực và công cụ Codex app-server](https://learn.chatgpt.com/docs/app-server)
· [Antigravity CLI và ACP](https://antigravity.google/docs/cli/acp).
Tích hợp gói đăng ký Claude không được cung cấp:
[tài liệu Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
yêu cầu sự chấp thuận của Anthropic đối với các sản phẩm bên thứ ba cung cấp
đăng nhập bằng gói đăng ký Claude. Studio không thay thế yêu cầu đó bằng quy
trình khóa API.

## Giữ thử nghiệm có thể kiểm tra lại {#keep-an-experiment-inspectable}

Studio lưu giữ từng mã nguồn đã gửi và biên lai thực thi dưới
`.verum-studio/runs/` trong không gian làm việc. Một biên lai ghi lại thao tác,
mã băm nguồn, đường dẫn tệp thực thi, ngân sách thời gian, đầu ra, thông tin
thoát và báo cáo chứng minh khi có sẵn. Các kết quả gần đây được khôi phục sau
khi khởi động lại; một lượt chạy bị gián đoạn do tắt máy là không kết luận
được.

Điều này ràng buộc kết quả với mã nguồn đầu vào, không phải với một bản sao
đóng băng của mọi phần phụ thuộc dự án, tệp nhị phân trình biên dịch hay hệ
điều hành. Các tệp được nhập có thể thay đổi độc lập. Hãy lưu giữ riêng các
tạo tác đó khi một khẳng định tái lập toàn dự án đòi hỏi chúng.

Tối đa hai thao tác chạy đồng thời. Mỗi luồng đầu ra đều có giới hạn; giới hạn
thời gian thực thi bên ngoài có thể cấu hình lên tới năm phút. Việc hủy bỏ sẽ
kết thúc tiến trình con; trên Unix nó cũng kết thúc nhóm tiến trình của nó.
Tiến trình xử lý chứng minh áp đặt thêm các giới hạn tiếp nhận và tiến trình
của riêng mình. Các giới hạn này không chứng minh rằng mọi phép toán số học
nội bộ đều có thể ngắt được hoặc được tính vào một ngân sách công việc ngữ
nghĩa.

## Kiểm tra phân tích ngôn ngữ và cấu trúc dự án {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="vi" />

Studio chạy cùng dịch vụ LSP mà `verum lsp` sử dụng trên một tiến trình phân
tích chuyên dụng với **hàng đợi ưu tiên nhanh/chậm**: các truy vấn tương tác
(di chuột, tự động hoàn thành, trợ giúp chữ ký, điều hướng và token ngữ nghĩa)
luôn phản hồi nhanh trên làn nhanh trong khi kiểm tra toàn bộ không gian làm
việc và kiểm chứng chạy trên làn chậm, và một trình theo dõi hệ thống tệp lan
truyền các thay đổi tệp từ bên ngoài qua `didChangeWatchedFiles`. Chẩn đoán
tham chiếu đến vùng đệm hiện tại, bao gồm cả các chỉnh sửa chưa lưu.

Trong trình soạn thảo, máy chủ ngôn ngữ điều khiển
**tô sáng token ngữ nghĩa** (phân biệt trực quan các ký hiệu `&checked`,
`&unsafe`, `deprecated` và `async`), **thu gọn mã LSP**,
**Trợ giúp chữ ký (Signature Help)** với theo dõi `activeParameter` trực tiếp,
**Gợi ý nội dòng (Inlay Hints)** (kiểu suy luận và tên tham số),
**Phân cấp lời gọi (Call Hierarchy)** (**Alt + Shift + H**),
**Phân cấp kiểu (Type Hierarchy)**,
**Đi tới định nghĩa kiểu (Go to Type Definition)**,
**Đi tới triển khai (Go to Implementation)** (**Alt + Shift + F12**; **Alt + F12**
mở **Xem nhanh định nghĩa (Peek Definition)**),
**Ký hiệu tài liệu và không gian làm việc (Document and Workspace Symbols)**
(**Command/Ctrl + Shift + O** / **Alt + Shift + O**), và
**Tìm tất cả tham chiếu (Find All References)** (**Shift + F12**).
Chọn chỉ báo phân tích trên thanh trạng thái của trình soạn thảo để mở
**Chẩn đoán (Diagnostics)**. Các chẩn đoán từ một khai báo được nhập hiển thị
tệp phụ thuộc và phạm vi mã nguồn của chính nó. Chúng không gạch dưới văn bản
trong tệp đang nhập. Chọn một chẩn đoán sẽ mở tệp phụ thuộc và kiểm tra mã băm
nguồn cùng phiên bản dự án của nó trước khi chọn phạm vi; mã nguồn đã thay đổi
đòi hỏi phân tích mới.

Trong **Tệp hiện tại (Current file)**, tìm kiếm theo mã chẩn đoán, thông điệp
hoặc đường dẫn. Việc tìm kiếm bao gồm các ghi chú của trình biên dịch và vị
trí liên quan. Nhập nhiều từ để yêu cầu tất cả chúng, theo bất kỳ thứ tự nào.
Tương tự kiểm tra lint dự án, dấu ngoặc kép giữ nguyên một cụm từ liền nhau.
Ví dụ, `E400 "type mismatch"` yêu cầu cả mã lẫn cụm từ. Chọn một mức độ nghiêm
trọng để thu hẹp kết quả thêm nữa. Số đếm trên thẻ hiển thị các phát hiện khớp
và tổng số, bao gồm cả các phần phụ thuộc.

Trong trường tìm kiếm chẩn đoán, nhấn **Enter** để mở kết quả khớp đầu tiên
đang hiển thị hoặc **Shift + Enter** để mở kết quả cuối cùng. Cả hai phím tắt
đều có thể mở một phần phụ thuộc. Chuỗi tìm kiếm vẫn giữ nguyên khi bạn quay
lại danh sách.

**F8** và **Shift + F8** di chuyển giữa các phát hiện khớp trong tệp đang mở.
Khi kết quả khớp duy nhất đã được chọn, cả hai phím đều mở chú giải công cụ
của nó. Chọn một phát hiện thuộc phần phụ thuộc trong danh sách để mở mã nguồn
của nó. Dùng **Đặt lại bộ lọc (Reset filters)** hoặc nhấn **Escape** trong
các điều khiển lọc để hiển thị lại toàn bộ phát hiện.
**Kiểm tra lint dự án** giữ các thiết lập tìm kiếm và mức độ nghiêm trọng
riêng của nó. Khi chế độ xem đó đang mở, **F8** và **Shift + F8** điều hướng
tất cả các chẩn đoán trong tệp hiện tại. Chuyển lại về **Tệp hiện tại** để
tiếp tục dùng các bộ lọc của nó.

Chọn một chẩn đoán để điều hướng tới phạm vi mã nguồn của nó. Mở rộng
**Chi tiết trình biên dịch (Compiler details)** bên cạnh một phát hiện để đọc
các ghi chú của trình biên dịch và hành động được gợi ý. Trình soạn thảo hiển
thị cùng chi tiết đó trong chú giải chẩn đoán của nó. Đối với lỗi bên trong
một hàm, ghi chú nêu tên khai báo bao quanh khi trình biên dịch định vị được
nó. Công cụ phân tích của tác nhân nhận các ghi chú và gợi ý đó cùng với chẩn
đoán.

Một thao tác đã lưu có thể có thông điệp trong
**Chẩn đoán / lỗi chuẩn (Diagnostics / standard error)**. Studio cung cấp tra
cứu cho mỗi mã trong tám mã riêng biệt đầu tiên ở các dòng lỗi và cảnh báo đã
định dạng. Chọn một mã để đọc giải thích của nó. Sau khi thao tác kết thúc,
chọn một vị trí như `src/main.vr:2:19` để mở dòng và cột tương ứng. Studio
liệt kê tối đa tám vị trí riêng biệt trong các tệp Verum thuộc không gian làm
việc. Đối với **Kiểm tra (Check)**, tên tệp tạm thời ánh xạ ngược về tệp bạn
đã kiểm tra. Đối với cả **Kiểm tra** lẫn **Chạy**, tệp đầu vào vẫn phải khớp
với mã nguồn đã ghi nhận, bao gồm các chỉnh sửa chưa lưu. Nếu trình biên dịch
đánh dấu một biểu thức bằng dấu mũ (`^`) và toàn bộ dòng mã nguồn khớp, Studio
sẽ chọn biểu thức đó. Ví dụ, khi chẩn đoán gạch dưới cả hai chữ số của `42`,
liên kết sẽ chọn cả hai chữ số. Nếu phần gạch dưới bị thiếu hoặc mơ hồ, liên
kết đặt con trỏ tại cột đã báo cáo. Một vị trí trong phần phụ thuộc tham
chiếu tới vùng đệm đang mở hoặc phiên bản trên đĩa.

Một chương trình cũng có thể in văn bản theo định dạng này. Studio giữ nguyên
đầu ra gốc và trạng thái thao tác. Mở một vị trí hoặc một giải thích không làm
thay đổi mã nguồn.

Chọn **Sửa nhanh / Hành động mã (Quick fix / Code actions)** bên cạnh một
phát hiện trong tệp đang mở để yêu cầu hành động chỉ cho riêng phát hiện đó.
Trình soạn thảo giữ nguyên vùng chọn của mình. Đối với phát hiện trong một
phần phụ thuộc, hãy mở phần phụ thuộc trước.

Khi trình biên dịch cung cấp một chỉnh sửa văn bản,
**Chi tiết trình biên dịch** hiển thị tiêu đề của nó. Bạn có thể tìm kiếm tiêu
đề đó trong bộ lọc chẩn đoán. Chọn một tiêu đề trong tệp đang mở để xem trước
chỉnh sửa. Studio hỏi dịch vụ ngôn ngữ để lấy hành động hiện tại và kiểm tra
rằng tệp, phạm vi và phần thay thế của nó vẫn khớp. Nếu hành động đã thay đổi
hoặc có nhiều hành động khớp, hãy chọn lại phát hiện hiện tại.

Ví dụ, trình biên dịch có thể đề nghị sửa một trường bị viết sai chính tả khi
chỉ có một kết quả khớp gần duy nhất trong số các trường nhìn thấy được. Đối
với khởi tạo rút gọn (shorthand initializer), hãy kiểm tra xem bản xem trước
có giữ nguyên biến gốc ở bên phải dấu hai chấm hay không.

Đối với một ngữ cảnh không xác định trong danh sách `using`, **F8** sẽ chọn
tên đó. Nhấn **Ctrl + .** (**Cmd + .** trên macOS) để yêu cầu các hành động mã
cho vùng chọn. Studio gửi các chẩn đoán tại vùng chọn đó tới dịch vụ ngôn ngữ.
Các tái cấu trúc (refactoring) cũng có thể xuất hiện trong danh sách.

Chọn một chỉnh sửa văn bản để xem xét các vị trí, văn bản bị xóa và văn bản
được chèn của nó. **F2** mở bản xem trước diff nhiều tệp hợp nhất sau khi bạn
nhập tên ký hiệu mới. Đối với các chỉnh sửa một tệp,
**Áp dụng vào trình soạn thảo (Apply to editor)** cập nhật vùng đệm hiện tại
để bạn có thể lưu khi sẵn sàng; **Hủy (Cancel)** giữ nguyên vùng đệm.

Đổi tên `F2` nhiều tệp và các tái cấu trúc xuyên tệp sử dụng thao tác áp dụng
so sánh-và-tráo đổi nguyên tử (`workspace.apply_edits`): Studio xác minh phiên
bản kỳ vọng của mọi tệp đích, tạo một điểm kiểm tra tự động trước khi áp dụng
dưới `.verum-studio/checkpoints/`, áp dụng đồng thời mọi chỉnh sửa và hoàn
nguyên sạch sẽ khi có bất kỳ sai lệch phiên bản nào để các lượt đổi tên dang
dở không bao giờ ghi xuống đĩa. Nếu bạn đã chỉnh sửa một vùng đệm đích trong
lúc chờ, hãy yêu cầu lại hành động.

Trong **Chẩn đoán (Diagnostics)**, chọn **Tệp hiện tại** và chọn
**Sao chép chẩn đoán đang hiển thị (Copy visible diagnostics)** bên cạnh các bộ
lọc để sao chép báo cáo theo thứ tự hiển thị. Để chỉ thu thập các lỗi trong
một phần phụ thuộc, chọn **Lỗi (Error)** và nhập đường dẫn của nó vào ô tìm
kiếm. Bạn cũng có thể di chuyển tiêu điểm vào nút sao chép và nhấn **Enter**.
Thao tác sao chép khả dụng khi phân tích hiện tại có ít nhất một phát hiện
khớp. Chế độ xem này bao gồm các chẩn đoán của phần phụ thuộc. Đối với các mã
nguồn đã lưu trên toàn không gian làm việc, xem
[Xem xét kiểm tra lint dự án](#review-project-lint).

Dùng **Sao chép chẩn đoán (Copy diagnostic)** bên cạnh một phát hiện trong
**Tệp hiện tại** để chuẩn bị báo cáo lỗi. Văn bản bao gồm mức độ nghiêm trọng,
mã khi có, tệp cùng dòng và cột đánh số từ 1. Nó bao gồm đầy đủ thông điệp,
ghi chú, hành động được gợi ý và vị trí liên quan, ngay cả khi
**Chi tiết trình biên dịch** đang thu gọn. Vị trí tệp sử dụng đường dẫn tương
đối với không gian làm việc. Nếu Studio không thể phân giải một đường dẫn
trong không gian làm việc, nó giữ lại dòng và cột và bỏ qua đường dẫn.

Studio kiểm tra rằng phân tích là hiện hành trước khi sao chép. Nếu trình duyệt
của bạn chặn khay nhớ tạm, hãy cho phép truy cập khay nhớ tạm và thử lại. Xem
xét báo cáo trước khi chia sẻ. Studio không đính kèm vùng đệm trình soạn thảo,
nhưng thông điệp trình biên dịch có thể trích dẫn mã nguồn của bạn.

Khi một phép ghi sẽ làm mất hiệu lực một chứng nhân phụ thuộc, chẩn đoán chính
sẽ chọn đích ghi hoặc tên phương thức gây đột biến. Vị trí liên quan của nó
chọn phép chiếu trường trước đó đã xác lập kiểu của chứng nhân. Cả hai phạm vi
đều theo dõi các chỉnh sửa trong vùng đệm hiện tại.

Tự động hoàn thành và di chuột sử dụng máy chủ ngôn ngữ, và **F12** điều hướng
tới một định nghĩa. Điều hướng tới một tệp khác bảo toàn quy trình xem xét
hiện có đối với các thay đổi chưa lưu.

**Cấu trúc (Structure)** chiếu các khai báo, yêu cầu ngữ cảnh, tiền điều kiện
và hậu điều kiện từ AST đã phân tích cú pháp của máy chủ ngôn ngữ. Chọn một
khai báo hoặc mệnh đề để quay lại chính xác phạm vi mã nguồn của nó. Các thẻ
định lý, bổ đề và hệ quả cung cấp hành động chứng minh logic; các hàm có hậu
điều kiện cung cấp hành động hợp đồng hữu hạn. Các hành động này dùng cùng mô
hình khai báo hiện tại như bộ chọn chứng minh. Trình kiểm tra dự án kết hợp
danh mục tệp không gian làm việc với các ảnh chụp tài liệu đã phân tích. Mỗi
ảnh chụp mang phiên bản tài liệu, mã băm nguồn và mã băm thế hệ dự án của riêng
mình. Các phần phụ thuộc đang đóng có thể được đánh dấu là
**Mã nguồn đã lập chỉ mục (Indexed source)**: các khai báo của chúng khả dụng
cho việc nhập, trong khi phần thân của chúng chưa nhận phép kiểm tra vùng đệm
mở. Các tệp khác được đánh dấu là chưa phân tích. Các phiên bản mã nguồn
không hợp lệ hoặc đang chờ xử lý không hiển thị cấu trúc cũ làm cấu trúc hiện
tại.

Mở **Tệp dự án (Project files)** dưới **Kiến trúc mã nguồn (Source architecture)**
để duyệt các mã nguồn không gian làm việc theo thứ tự đường dẫn.
**Tải thêm tệp mã nguồn (Load more source files)** nối thêm trang tiếp theo và
giữ nguyên các tệp trước đó khả dụng. Công cụ tác nhân `verum_project` dùng
cùng danh mục này. Truyền `workspace.next` làm `after` để tiếp tục. Con trỏ
null đánh dấu trang cuối cùng.

**Cấu trúc** cũng hiển thị các khai báo
[`@arch_module`](../architecture-types/index.md) trên mô-đun hoặc mục sở hữu
chúng. **Kiến trúc đã khai báo (Declared architecture)** nghĩa là thuộc tính đã
được diễn giải bởi cùng trình phân tích nhân mà trình biên dịch sử dụng. Nó
không có nghĩa là các ràng buộc đã khai báo đã được kiểm tra hoặc mô-đun đã
được chứng minh. Các đối số tường minh, chẳng hạn như `foundation`, `stratum`
và `lifecycle`, giữ nguyên cách viết trong mã nguồn. Chọn giá trị đối số hoặc
tên thuộc tính để điều hướng tới chính xác phạm vi của nó trong phiên bản đã
thu.

Mở rộng **Diễn giải nhân và mặc định (Kernel interpretation and defaults)** để
kiểm tra dạng chuẩn tắc, bao gồm các giá trị do trình phân tích cú pháp cung
cấp. Các giá trị mặc định đó tách biệt với các đối số mã nguồn tường minh. Một
**Khai báo kiến trúc không hợp lệ (Invalid architecture declaration)** giữ
lại các đối số của nó và báo cáo lỗi diễn giải mà không trình bày dạng chuẩn
tắc. Nếu tệp không thể phân tích cú pháp, các khai báo kiến trúc sẽ không khả
dụng; việc thiếu chú thích không chứng minh tính đúng đắn về mặt kiến trúc.

Các yêu cầu phân tích và bằng chứng của tác nhân nhận cùng các trạng thái khai
báo, đối số và phạm vi mã nguồn này trong ảnh chụp gắn với phiên bản. Chẩn
đoán trình biên dịch, lượt thực thi và kết quả chứng minh vẫn là các bằng
chứng tách biệt; một chú thích vòng đời không thể thay thế cho một lượt kiểm
tra chứng minh thành công.

Dịch vụ dùng chung phân giải các câu lệnh nhập đường dẫn mô-đun đối chiếu với
các mã nguồn dự án đã thu và các phần phụ thuộc đường dẫn cục bộ, bằng sổ đăng
ký mô-đun và bước chuẩn bị khai báo của trình biên dịch. **Cấu trúc** hiển thị
các ràng buộc nhập đã phân giải và các kiểu khai báo được suy luận; các định
nghĩa được nhập điều hướng tới mã nguồn khai báo chúng, kể cả qua bí danh và
tái xuất (re-export). Các chỉnh sửa ở phần phụ thuộc làm thay đổi giao diện
được xuất sẽ kiểm tra lại các bên tiêu thụ bị ảnh hưởng, trong khi các chỉnh
sửa chỉ ở phần thân tái sử dụng các lượt kiểm tra bên tiêu thụ đã lưu đệm
thông qua dấu vân tay giao diện không nhạy cảm với span và làm mới các span
định nghĩa tại chỗ. Dùng điều khiển làm mới dự án sau các thay đổi từ bên
ngoài; việc quay lại tiêu điểm cũng làm mới phân tích mã nguồn hiện tại.

Mở **Kiến trúc mã nguồn** trên một tệp dự án đã lưu để kiểm tra mô-đun đang
chọn. **Được nhập bởi (Imported by)** liệt kê các mô-đun nhập ràng buộc từ nó,
bao gồm cả các tệp đang đóng trong trình soạn thảo.
**Nhập từ (Imports from)** nhóm các tên đã phân giải của mô-đun đang chọn theo
nhà cung cấp. Mở rộng một mô-đun để xem câu lệnh `mount` gốc và các tên cục
bộ của nó. Chọn `mount` để tới phạm vi mã nguồn của nó, hoặc chọn một tên có
định nghĩa trong không gian làm việc để tới khai báo của nó.

**Các bên phụ thuộc nhập gián tiếp (Indirect import dependents)** liệt kê các
mô-đun có thể đạt tới qua hai hoặc nhiều lần nhập đã phân giải, sắp xếp theo
khoảng cách ngắn nhất. Mở rộng một mô-đun để kiểm tra một chuỗi ngắn nhất và
chọn một `mount` để tới mã nguồn của nó. Chế độ xem này sử dụng cùng các cạnh
của trình phân giải gắn với phiên bản được phơi bày cho các công cụ tác nhân;
nó không suy diễn liên kết từ so khớp văn bản hay quy ước đặt tên. Các chu
trình không lặp lại mô-đun. Đây là khả năng đạt tới theo lệnh nhập, không phải
chứng minh rằng một chỉnh sửa làm thay đổi hành vi. Các lệnh nhập chưa phân
giải và các mã nguồn ngoài chỉ mục có thể che khuất thêm các đường dẫn khác.

Dòng độ bao phủ hiển thị các mô-đun đã kiểm tra trên tổng số mã nguồn đã lập
chỉ mục, các lệnh nhập chưa phân giải và các mã nguồn không thể kiểm tra. Mở
rộng nó để xem các khoảng trống phân tích cú pháp hoặc đăng ký mô-đun và các
lỗi trình phân giải, kể cả ở các tệp đang đóng. Lọc danh sách và hiển thị thêm
các mục mà không kết xuất toàn bộ chỉ mục cùng lúc. Chọn một mã nguồn hoặc
`mount` để tới vị trí của nó. Danh sách cạnh đã phân giải rỗng không chứng
minh sự cô lập khi độ bao phủ chưa đầy đủ. Mô-đun đang chọn cũng hiển thị các
lỗi riêng của nó và thông điệp trình phân giải của chúng. Cấu hình quyết định
các lệnh nhập nào đang hoạt động. Các mối quan hệ này mô tả việc phân giải tên
cho phiên bản dự án đang hiển thị. Để xác lập liệu một đường dẫn có chạy hay
một hợp đồng có giữ vững hay không, hãy chạy lượt thực thi hoặc chứng minh
tương ứng. Các công cụ tác nhân nhận cùng các mối quan hệ đó trong
`import_topology` từ `verum_project`. Cấu trúc liên kết này xác định phạm vi
của nó là `indexed-source-mounts`, mang phiên bản dự án và gắn danh tính mã
nguồn đã thu vào từng mối quan hệ hoặc lỗi. Studio từ chối kết hợp các kết
quả này với một phiên bản dự án hoặc mã băm nguồn khác. Phiên bản trình soạn
thảo được làm mới ngay cả khi các byte mã nguồn không đổi. Đây là các mối
quan hệ nhập; chúng không khẳng định luồng dữ liệu, thứ tự lúc chạy hay độ bao
phủ chứng minh.

Tệp kê khai dự án chọn bố cục dự án: `src/` là gốc mã nguồn khi thư mục đó tồn
tại. Nếu không có tệp kê khai, thư mục không gian làm việc là gốc mã nguồn;
một `src/` lồng bên trong vẫn là một không gian tên mô-đun thông thường và
không che khuất các tập lệnh nằm cạnh nó.

Một mục mới chưa lưu vẫn có thể sử dụng các lệnh nhập, kiểu và điều hướng định
nghĩa của dự án, kể cả khi đường dẫn của nó nằm ngoài `src/` nhưng bên trong
không gian làm việc. Danh tính mô-đun và vùng đệm trình soạn thảo của nó được
thu thập cùng nhau. Các mục nằm ngoài bố cục mã nguồn tham gia thông qua
phiên tài liệu của chúng mà không cần tệp trên đĩa. Một chủ sở hữu mô-đun xung
đột sẽ bị chẩn đoán lỗi thay vì chọn theo thứ tự tệp. Các quy tắc tương tự áp
dụng cho chế độ khai báo trong nguồn và chế độ tập lệnh tường minh.

`verum studio` sử dụng siêu dữ liệu thư viện chuẩn nhúng của trình biên dịch
bản phát hành. Máy chủ độc lập chấp nhận
`--stdlib-metadata /path/to/runtime.core_metadata` từ bản phát hành tương
ứng. Trình soạn thảo, chế độ xem Cấu trúc và các công cụ tác nhân được xét
duyệt dùng chung cùng danh tính siêu dữ liệu và phân tích kiểu này. Các kiểu
khai báo được xuất giữ nguyên mô-đun khai báo của chúng qua các lệnh nhập đổi
tên, bao gồm cả các tham chiếu lồng nhau và đối số tổng quát (generic). Cách
viết nhập riêng tư của một thư viện không tạo ra một kiểu công khai mới. Các
lần tái xuất công khai bảo toàn chủ sở hữu của khai báo nguồn thay vì mô-đun
lưu trữ chứa một bộ mô tả được sao chép; các khai báo không liên quan trùng
tên không thiết lập một danh tính chung. Các ký hiệu thư viện không có văn bản
mã nguồn hiển thị kiểu và mô-đun khai báo của chúng mà không có đích điều
hướng.
Trong **Chẩn đoán**, phạm vi phân tích xác định các tệp mã nguồn và thông tin
thư viện được dùng cho phiên bản hiện tại. Khi Studio sử dụng siêu dữ liệu bản
phát hành, hãy mở rộng phạm vi để xem phiên bản lược đồ và mã băm SHA-256 của
nó. Chỉnh sửa tài liệu sẽ xóa phạm vi trước đó cho đến khi phân tích hoàn tất.

Các cog nhị phân đã cài đặt và việc gieo giao thức phủ kín chỉ-mã-nguồn
(source-only blanket protocol seeding) vẫn nằm ngoài đường dẫn trình soạn thảo
này. Việc chấp nhận bản dựng và chứng minh toàn dự án vẫn đòi hỏi thao tác CLI
tương ứng. Các yêu cầu phân tích có ngân sách dùng chung 30 giây, bao gồm cả
thời gian xếp hàng. Các yêu cầu hết hạn hoặc bị hủy bỏ sẽ báo hiệu hủy cộng
tác cho phân tích trình biên dịch; các yêu cầu hết hạn đang xếp hàng sẽ bị bỏ
qua. Các điểm kiểm tra trình biên dịch dừng công việc bị gián đoạn mà không
công bố phán quyết thành công hay giữ lại thông tin kiểu cục bộ. Đây là cơ
chế hủy cộng tác, không phải bảo đảm thực thi thời gian thực. Mở một mã nguồn
đã lưu chưa thay đổi khác sẽ tái sử dụng phân tích hợp lệ cho các tài liệu đã
mở. Các chỉnh sửa không liên quan cũng tái sử dụng các lượt kiểm tra đã hoàn
tất khi đầu vào mô-đun quan sát được của chúng vẫn khớp; các chỉnh sửa chỉ ở
phần thân trong một phần phụ thuộc tái sử dụng các lượt kiểm tra bên tiêu thụ
đã lưu đệm thông qua dấu vân tay giao diện không nhạy cảm với span và làm mới
các span định nghĩa mà không kiểm tra lại kiểu các bên tiêu thụ không đổi,
trong khi các thay đổi giao diện kích hoạt kiểm tra lại các bên phụ thuộc bị
ảnh hưởng. Một phân tích hết thời gian chờ không phải là một lượt kiểm tra
thành công.
Chế độ xem khai báo/ngữ cảnh là một phép chiếu mã nguồn để khám phá Kiến trúc
dưới dạng Kiểu (Architecture as Type); nó không phải bằng chứng về sự tương
ứng với phần triển khai lúc chạy. Xem
[Phạm vi phân tích LSP](./lsp.md#diagnostics) để biết các giới hạn thu thập
mã nguồn và độ bao phủ phần phụ thuộc.
Phân tích trực tiếp và bộ lập kế hoạch thao tác dùng chung chế độ mã nguồn đã
chọn. Các yêu cầu tác nhân chấp nhận `source_mode: "source"` hoặc
`source_mode: "script"`, mặc định là `source`; gói bằng chứng đòi hỏi cùng chế
độ trong phần phân tích và thao tác đang lưu giữ của nó.

Các công cụ tác nhân được xét duyệt `verum_analyze` và `verum_project` sử dụng
cùng dịch vụ và định dạng ảnh chụp này. Phân tích có thể kiểm tra mã nguồn
được gửi mà không cần ghi xuống đĩa; bỏ qua mã nguồn sẽ phân tích tệp đã lưu.
Việc kiểm tra ngôn ngữ không thể thực thi các lệnh LSP tùy ý hay vượt qua các
giới hạn đường dẫn không gian làm việc. Công cụ `verum_format` được xét duyệt
trả về các chỉnh sửa gắn với phiên bản thông qua cùng trình định dạng mà không
ghi tệp; việc áp dụng đề xuất vẫn là một lượt xét duyệt riêng.

Giao vận MCP, đồ thị kiến trúc xuyên mô-đun hoàn chỉnh, nhập tạo tác trường
hợp gốc và khả năng tiếp tục cuộc hội thoại bền vững chưa được tích hợp vào
Studio. Các công cụ dòng lệnh hiện có vẫn là các năng lực riêng biệt.
