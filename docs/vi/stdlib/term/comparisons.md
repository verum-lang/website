---
sidebar_position: 6
title: So sánh
description: "Cách core.term so sánh với Ratatui, Textual, Ink và Bubble Tea."
locale: "vi"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/vi/docs/stdlib/term/comparisons"
---

# So sánh với các khung TUI khác {#comparison-with-other-tui-frameworks}

Ngăn xếp TUI của Verum ra đời muộn hơn trong một hệ sinh thái vốn đã có những lựa chọn trưởng thành. Nó tiếp thu có chọn lọc từ tất cả các khung đi trước và khác biệt ở một vài điểm thiết kế có chủ đích.

## Tổng quan nhanh {#at-a-glance}

| Khía cạnh | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Kiến trúc | TEA — Elm | Immediate | Reactive / CSS | React + hooks | TEA — Elm |
| Kết xuất | Bộ đệm kép + diff + bỏ qua hàng + xuất đồng bộ | Bộ đệm kép + diff | Diff + vùng bẩn | VDOM diff | Bộ đệm kép + diff |
| Bố cục | Constraint + **Flex** + **Grid** | Chỉ có Constraint | CSS Grid / Flex | Yoga flex | Lip Gloss thủ công |
| Widget | 20 tích hợp sẵn | ~20 | ~40 | ~15 qua Ink UI | Bộ Bubbles (~15) |
| Bất đồng bộ | `task(future)` gốc | tự ghép với `tokio` | `async def`, gốc | async/await | `tea.Cmd` = `func() Msg` |
| Đăng ký (Subscription) | `Subscription` hạng nhất | Thủ công | CSS watchers, reactive | `useEffect` | `tea.Sub` (được thay bằng `Cmd`) |
| Hủy bỏ | Có cấu trúc, tự động | Thủ công | Tự động | Thủ công | Thủ công |
| Unicode | Nhận biết grapheme; ZWJ emoji, cờ | Qua `unicode-width` | Đầy đủ | Đầy đủ | `runewidth` |
| Chuột | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Đồ họa | Kitty + Sixel + iTerm2 + dự phòng Braille | Qua bên thứ ba | Hạn chế | Không | Không |
| Bảng nhớ tạm | OSC 52 tích hợp sẵn | Qua bên thứ ba | Qua `pyperclip` | `clipboardy` | `clipboard-go` |
| Trợ năng | Vùng OSC 133 | Không | Một phần | Không | Không |
| Hồ sơ màu | Tự nhận diện + giảm mẫu CIELAB | Tự nhận diện (đơn giản) | Biến CSS | Chỉ Truecolor | Tự nhận diện |
| Kiểm thử | `update` thuần túy, ảnh chụp `Buffer` | Thiết bị đầu cuối giả lập | Ảnh chụp `pytest` | `ink-testing-library` | Kiểm thử mô hình |

## Điểm Verum làm tốt hơn {#what-verum-does-better}

* **Đồ họa dùng được ngay.** Kitty + Sixel + iTerm + dự phòng Braille chỉ cần một lời gọi hàm (`create_graphics_renderer(caps, writer)`).
* **Bất đồng bộ có cấu trúc.** `task(future)` được khởi chạy trên cùng runtime làm nền cho `core.async`; việc hủy bỏ được nối sẵn tự động.
* **Thích ứng màu theo tri giác.** Khoảng cách CIELAB cho kết quả dự phòng chính xác trên shell 16 màu; khoảng cách RGB đơn thuần (Ratatui, Bubble Tea) thì không.
* **Đầy đủ Flex + Grid.** Ratatui chỉ cung cấp `Constraint`; Verum có CSS Flex Level 1 cùng CSS Grid Level 1 với đơn vị `fr` và `minmax()`.
* **Kiểu mạnh từ đầu đến cuối.** `Command<Msg>` của Verum được tham số hóa; của Bubble Tea là `func() tea.Msg` với payload `interface{}`.

## Điểm Textual cung cấp nhiều hơn {#what-textual-does-better-today}

* **CSS khai báo.** TCSS của Textual là một ngôn ngữ tạo kiểu chuyên biệt cho terminal. Bộ dựng `Theme` + `Style` của Verum đạt sức diễn đạt tương đương nhưng cần viết mã tường minh hơn cho giao diện tĩnh — xem [hướng dẫn tạo giao diện](./guides/styling-theming.md).
* **Hơn 40 widget.** Thư viện widget của Textual là lớn nhất hiện nay. Verum đi kèm 20 widget cấp sản phẩm; hầu hết các widget còn thiếu (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`) đều có thể lắp ghép từ các thành phần gốc hiện có trong < 200 dòng.
* **Triển khai web.** Ứng dụng Textual có thể chạy trên trình duyệt qua `textual serve`. Việc triển khai TUI của Verum trên trình duyệt qua WASM + xterm.js hiện chưa được triển khai.

## Điểm phong cách Ink/React làm tốt hơn {#what-ink-react-style-does-better}

* **Tái sử dụng thành phần.** React hooks giúp chia sẻ trạng thái theo từng widget giữa các thành phần một cách rất gọn. `StatefulWidget` của Verum với kiểu liên kết `State` có sức mạnh tương đương nhưng cần nhiều mã khuôn mẫu hơn.

## Ghi chú chuyển đổi {#migration-notes}

* **Từ Ratatui.** Tầng kết xuất (`Buffer`, `Frame`, `Widget`) gần như tương ứng 1-1 — `Cell`, `set_string`, `set_style`, `get_mut` — nên việc chuyển đổi widget chủ yếu chỉ là đổi cú pháp. Tầng `app` thì khác (TEA so với immediate); nhưng nếu ứng dụng Ratatui của bạn đã dùng `tokio` + máy trạng thái thì bạn đã đi được nửa đường sang TEA rồi.
* **Từ Bubble Tea.** Kiến trúc Elm ánh xạ thẳng sang nhau. `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update` ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. Khác biệt lớn nhất: lệnh trong Verum được định kiểu theo `Msg`, không phải `interface{}`.
* **Từ Textual.** Các thuộc tính phản ứng (reactive) trở thành chuyển trạng thái `Msg` tường minh trong `update`. Quy tắc CSS trở thành `Theme` + `Style` tại thời điểm kết xuất. Các bộ theo dõi hẹn giờ trở thành `Subscription.interval`.
