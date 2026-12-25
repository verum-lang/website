---
id: "page:/vi/studio"
slug: "/vi/studio"
title: "Verum Studio"
description: "Không gian làm việc đồ họa trên trình duyệt cho việc chỉnh sửa Verum cục bộ và trên nút từ xa, chẩn đoán LSP trực tiếp, gỡ lỗi VBC tương tác, Proof Infoview, nâng cấp CBGR, điểm kiểm tra và cộng tác tác tử được rà soát."
locale: "vi"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** là không gian làm việc đồ họa trên trình duyệt được tích hợp trực tiếp vào nền tảng Verum (`verum_workbench`), hỗ trợ cả máy trạm cục bộ lẫn các nút phát triển hoặc biên dịch từ xa. Công cụ này kết nối việc chỉnh sửa mã nguồn đa thẻ, chẩn đoán máy chủ ngôn ngữ trực tiếp, tìm kiếm và kiểm tra mã (lint) toàn dự án, điểm kiểm tra (checkpoint), gỡ lỗi VBC (mã byte Verum) Tầng 0 tương tác, chạy kiểm thử gốc, Proof Infoview và nâng cấp CBGR (tham chiếu thế hệ dựa trên quyền năng), phát lại chứng minh gắn liền mã nguồn, kiểm tra kiến trúc ATS-V, cùng các phiên làm việc của tác tử có rà soát vào một giao diện thống nhất—với đầy đủ giao diện **Tối (Dark)** và **Sáng (Light)** mà không phụ thuộc bất kỳ CDN nào.

<StudioGallery hydrate="load" locale="vi" />

## Vì sao Studio tồn tại {#why-studio-exists}

Verum trải rộng từ lập trình hệ thống, kiểm chứng tăng dần, kiểu kiến trúc cho đến quy trình làm việc tác tử cục bộ. Việc đọc lỗi trình biên dịch, chạy một kịch bản, phát lại chứng chỉ định lý thông qua `verum-source-replay` và rà soát bản vá (diff) do tác tử đề xuất đều phụ thuộc vào đúng phiên bản mã nguồn chính xác.

Studio giữ cho bộ đệm trình soạn thảo, kết quả phân tích của trình biên dịch, biên nhận thực thi và bằng chứng chứng minh luôn gắn với cùng một giá trị băm SHA-256 của mã nguồn và phiên bản dự án. Việc chỉnh sửa dù chỉ một dòng sẽ làm mất hiệu lực các kế hoạch cũ và đánh dấu rõ ràng các biên nhận trước đó, thay vì để các kết quả kiểm tra lỗi thời mạo danh bằng chứng hiện tại.

## Năng lực cốt lõi {#core-capabilities}

| Bề mặt không gian làm việc | Nội dung kiểm tra và thực thi | Tham chiếu |
| --- | --- | --- |
| **Trình duyệt tệp, Tìm kiếm & Git** | Cây thư mục tải lười hỗ trợ tạo/đọc/sửa/xóa tệp, lọc đường dẫn (`Cmd/Ctrl+P`), Tìm kiếm không gian làm việc có thể neo (`Cmd/Ctrl+Shift+F`, lọc theo regex/toàn bộ từ/phân biệt hoa thường/đường dẫn), huy hiệu Git (`M`, `A`, `D`, `R`, `??`), rà soát diff, stage, unstage và commit | [Điều hướng dự án](/vi/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Trình soạn thảo LSP dùng chung** | Trình soạn thảo đa thẻ vận hành bởi `verum lsp` với hàng đợi ưu tiên nhanh/chậm, tô sáng ngữ nghĩa (`&checked`/`&unsafe`/`deprecated`/`async`), thu gọn khối mã, gợi ý nội tuyến, hỗ trợ chữ ký hàm, cây phân cấp lời gọi/kiểu, ký hiệu, tham chiếu, sửa nhanh (`Cmd/Ctrl+.`) và đổi tên nguyên tử trên nhiều tệp (`F2`) | [Phân tích ngôn ngữ](/vi/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Điểm kiểm tra & đẩy cập nhật trực tiếp** | Điểm kiểm tra không gian làm việc (`.verum-studio/checkpoints/`) hỗ trợ xem trước diff, khôi phục đa thẻ và tự động chụp trạng thái trước khi áp dụng thay đổi, cùng cập nhật trực tiếp qua SSE đã xác thực (`GET /events`) | [Điểm kiểm tra và tìm kiếm không gian làm việc](/vi/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Kiểm tra mã dự án & kiểm thử gốc** | Bộ kiểm tra mã (linter) toàn không gian làm việc với tìm kiếm theo cụm từ, bộ lọc mức độ nghiêm trọng và xem trước chỉnh sửa hoàn tác trong một bước, kết hợp Trình chạy kiểm thử gốc tích hợp | [Rà soát lint dự án](/vi/docs/tooling/studio#review-project-lint) |
| **Proof Infoview & bản đồ nhiệt CBGR** | Proof Infoview tương tác (`Alt+Shift+P`) với gợi ý chiến thuật không phụ thuộc bộ giải, REPL chiến thuật nội tuyến và cảnh báo tiên đề/phụ thuộc, cùng Bản đồ nhiệt tham chiếu CBGR (`Alt+Shift+E`) hỗ trợ nâng cấp an toàn chỉ bằng một lần nhấp (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview và bản đồ nhiệt CBGR](/vi/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Trình gỡ lỗi VBC tương tác** | Trình gỡ lỗi Tầng 0 với điểm ngắt ở lề (`F9`), chạy từng bước (`F5`/`F10`/`F11`/`Shift+F11`), ngăn xếp lời gọi trực tiếp, biến và thanh ghi kèm thẻ tham chiếu CBGR, bộ đánh giá biểu thức, bảng điều khiển thu thập xuất ra và đo lường từ xa CBGR | [Trình gỡ lỗi VBC tương tác](/vi/docs/tooling/studio#interactive-vbc-debugger) |
| **Phát lại chứng minh gắn mã nguồn** | Chạy `verum-source-replay` trên các định lý logic (`verum-source-pi-id/1`) và hợp đồng hàm hữu hạn, hiển thị phạm vi nghĩa vụ chứng minh và các gói bộ kiểm tra | [Kiểm tra bằng chứng chứng minh](/vi/docs/tooling/studio#inspect-proof-evidence) |
| **Cấu trúc & ATS-V** | Cây khai báo AST kèm ngữ cảnh `using`, mệnh đề `requires`/`ensures`, diễn giải và mặc định của nhân `@arch_module`, cổng kiểm chứng đồng bộ và các gói bằng chứng tài liệu có thể đọc bằng máy | [Cấu trúc dự án](/vi/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Thực thi & chẩn đoán thời gian chạy** | Chạy kịch bản và mô-đun qua CLI với ngân sách thời gian thực có thể cấu hình, chế độ cấp quyền, ảnh chụp nhanh điều phối phương thức/CBGR/tác vụ `verum.runtime-report/2`, cùng biên nhận lưu trữ tại `.verum-studio/runs/` | [Chẩn đoán thời gian chạy](/vi/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Cộng tác viên tác tử có rà soát** | Kết nối các nhà cung cấp Codex hoặc Antigravity (`agy acp`) với hai vai trò Tác giả/Người rà soát tách biệt, kiểm chứng đề xuất đồng bộ, kiểm tra kế hoạch tường minh trước khi điều phối, bàn giao qua hộp thư và vết thứ tự hành động đã kiểm chứng | [Làm việc với tác tử](/vi/docs/tooling/studio#work-with-an-agent) |
| **Lưu trữ cục bộ & trên nút từ xa** | Mặc định vòng lặp cục bộ `127.0.0.1` an toàn qua đường hầm SSH, gắn trực tiếp LAN/Tailscale/WireGuard (`--host`, `--port`), ghim nguồn gốc reverse proxy HTTPS (`--public-origin`) và xác thực Bearer token theo thời gian hằng bắt buộc (`--token`) | [Lưu trữ cục bộ và trên nút từ xa](/vi/docs/tooling/studio#local-and-remote-node-hosting) |
| **Ưu tiên bàn phím & hai giao diện** | Bảng lệnh (`Cmd/Ctrl+Shift+P`), danh mục phím tắt có thể gán lại (`F1`), điều khiển cỡ chữ và chữ ghép, giao diện Hệ thống / Sáng / Tối, và chuyển đổi trực tiếp giao diện tiếng Anh / tiếng Nga mà không làm mất bản nháp | [Lệnh bàn phím](/vi/docs/tooling/studio#keyboard-commands) |

## Khởi chạy nhanh {#quick-start}

Biên dịch máy chủ Studio độc lập và tiến trình chứng minh mã nguồn gốc từ kho mã nguồn Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Mở URL được in ra trong trình duyệt của bạn. Theo mặc định, Studio gắn vào `127.0.0.1` với thông tin xác thực phiên CSPRNG 256-bit mới được kiểm tra trên mọi yêu cầu `/api` và `/events`. Các bản dựng CLI có tích hợp Studio cũng cung cấp lệnh `verum studio [WORKSPACE]` (bí danh `verum playground`).

Cả `verum studio` lẫn tệp thực thi độc lập `verum-studio` đều hỗ trợ vận hành trên các nút phát triển, biên dịch hoặc GPU từ xa thông qua `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) và `--token` (`VERUM_STUDIO_TOKEN`, tối thiểu 24 ký tự):

```bash
# Phía sau reverse proxy HTTPS trên nút từ xa
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Xem [Lưu trữ cục bộ và trên nút từ xa](/vi/docs/tooling/studio#local-and-remote-node-hosting) để biết cách chuyển tiếp cổng SSH, gắn kết trực tiếp WireGuard/Tailscale và thiết lập reverse proxy.

:::note{title="Ranh giới bảo mật & thực thi"}
Theo mặc định, Verum Studio gắn vào `127.0.0.1` với cơ chế bảo vệ chống tái gắn kết DNS (DNS-rebinding) nghiêm ngặt và yêu cầu xác thực Bearer token theo thời gian hằng trên mọi yêu cầu `/api` và `/events`, từ chối các cuộc tấn công CSRF liên nguồn gốc. Khi lưu trữ trên nút từ xa, hãy kết thúc TLS qua reverse proxy HTTPS, WireGuard, Tailscale hoặc đường hầm SSH. Các chương trình Verum được gửi lên sẽ thực thi với quyền hạn của tài khoản hệ điều hành máy chủ; ngân sách thời gian thực và luồng dữ liệu chỉ là giới hạn tài nguyên chứ không phải sandbox của hệ điều hành. Chỉ mở và thực thi mã nguồn mà bạn tin tưởng.
:::

## Tính tương đồng giữa giao diện Sáng và Tối {#light-and-dark-theme-parity}

Mọi bảng điều khiển trong Verum Studio—Trình duyệt tệp, trình soạn thảo CodeMirror, Chẩn đoán, Bằng chứng chứng minh, Cấu trúc, Rà soát diff, Bảng lệnh và Cài đặt—đều được thiết kế trên cùng một bảng token CSS ngữ nghĩa hỗ trợ các chế độ **Hệ thống (System)**, **Sáng (Light)** và **Tối (Dark)**. Hãy sử dụng nút **Compare both** trong thư viện ảnh chụp trực tiếp ở trên để so sánh song song chế độ Sáng và Tối, hoặc nhấp vào bất kỳ ảnh chụp nào để xem toàn màn hình.

## Đọc tiếp {#continue-reading}

- [Tài liệu tham chiếu đầy đủ về Verum Studio](/vi/docs/tooling/studio) — phím tắt, hợp đồng phát lại chứng minh, chẩn đoán thời gian chạy, vai trò tác tử và đối chiếu bản dựng stdlib
- [Phát lại chứng minh gốc (`verum-native/1`)](/vi/docs/tooling/native-proof-replay) — các quy tắc nhân thay thế kép + NbE chính xác mà tiến trình chứng minh sử dụng
- [Giao thức máy chủ ngôn ngữ (`verum lsp`)](/vi/docs/tooling/lsp) — dịch vụ phân tích trình biên dịch dùng chung
- [CLI & Công cụ](/vi/docs/tooling/cli) — quy trình dòng lệnh build, check, verify và kiểm tra tương đồng tầng
