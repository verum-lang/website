---
sidebar_position: 6
title: REPL
description: "Phiên terminal Verum tương tác được hỗ trợ bởi trình kiểm tra kiểu đầy đủ, thư viện chuẩn, prelude kịch bản và trình thông dịch VBC."
locale: "vi"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/vi/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` cung cấp một phiên terminal tương tác được hỗ trợ bởi toàn bộ đường ống biên dịch Verum, thư viện chuẩn nhúng sẵn, prelude kịch bản nạp theo nhu cầu và trình thông dịch VBC (mã byte Verum). Hãy sử dụng [Studio](/vi/docs/tooling/studio) khi bạn muốn một không gian làm việc đồ họa với khả năng điều hướng dự án, chẩn đoán trình soạn thảo và các kết quả được ghi lại.

## Bắt đầu nhanh {#quick-start}

Chạy hàm độc lập này trong một tệp hoặc dán trực tiếp `fib` vào `verum repl`
để ước lượng các biểu thức tương tác:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Khởi chạy {#launching}

```bash
verum repl
```

Nhập trực tiếp các biểu thức, ràng buộc hoặc khai báo tại dấu nhắc lệnh:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Các biểu thức thuần túy tự động được ước lượng và hiển thị giá trị. Các lời gọi xuất tường minh (`print(...)`, `println(...)`) và các câu lệnh điều khiển luồng thực thi mà không in trùng lặp.

## Biểu thức, ràng buộc và định nghĩa lại {#expressions-bindings-and-redefinition}

- **Ràng buộc thời gian chạy bền vững**: Các ràng buộc `let` (`let x = ...`, `let mut count = 0`) tồn tại xuyên suốt các dấu nhắc cho bất kỳ giá trị thời gian chạy nào (`List`, `Map`, `Text`, bản ghi, closure và các giá trị được mở bằng `?`) mà không yêu cầu chú thích kiểu. Việc nhập lại `let x = ...` sẽ che khuất (shadow) ràng buộc trước đó một cách sạch sẽ.
- **Khai báo có thể định nghĩa lại**: Các mục cấp cao nhất `fn`, `type`, `protocol`, `const`, `static`, `implement`, `context` và `mount` tồn tại xuyên suốt các dấu nhắc. Việc định nghĩa lại một `fn`, `type`, `protocol`, `const` hoặc `static` đã đặt tên sẽ thay thế định nghĩa trước đó một cách sạch sẽ thay vì phát sinh lỗi trùng ký hiệu.
- **Đầu vào lỗi không làm hỏng phiên**: Một lỗi cú pháp, kiểu hoặc thời gian chạy sẽ hoàn tác ô lệnh thất bại trong khi vẫn giữ nguyên mọi ràng buộc và khai báo hợp lệ trước đó.
- **Prelude kịch bản theo nhu cầu**: Các hàm phụ trợ cho kịch bản (`args`, `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) khả dụng tự động mà không cần câu lệnh `mount` thủ công.

## Chỉnh sửa tương tác và nhập nhiều dòng {#interactive-editing-and-multi-line-input}

Trên các terminal Unix tương tác, `verum repl` cung cấp tính năng chỉnh sửa dòng tích hợp sẵn:

- **Con trỏ và chỉnh sửa dòng**: Mũi tên Trái/Phải, Home (`Ctrl-A`), End (`Ctrl-E`), Backspace, Delete, xóa đến cuối dòng (`Ctrl-K`), xóa đến đầu dòng (`Ctrl-U`), xóa từ (`Ctrl-W`), xóa màn hình (`Ctrl-L`) và hủy dòng (`Ctrl-C`).
- **Lịch sử bền vững**: Mũi tên Lên/Xuống duyệt lịch sử lệnh được lưu qua các phiên trong `~/.verum/repl_history`.
- **Tự động hoàn thành bằng Tab**: Hoàn thành các `:commands`, từ khóa Verum, tên trong prelude kịch bản và các ràng buộc hoặc khai báo đang hoạt động trong phiên.
- **Dự phòng khi không phải TTY**: Khi stdin được truyền qua đường ống từ tệp hoặc lệnh shell, REPL tự động chuyển sang chế độ đọc dòng thuần túy không có chuỗi thoát (escape sequence).

Dấu nhắc chuyển sang `...` trong khi dấu ngoặc đơn `()`, ngoặc vuông `[]` hoặc ngoặc nhọn `{}` vẫn đang mở (bỏ qua các dấu phân cách bên trong chuỗi literal và chú thích). Dùng `:clear` hoặc `Ctrl-C` để hủy bộ đệm nhiều dòng đang chờ.

## Các lệnh (`:`) {#commands}

| Lệnh | Hành động |
| --- | --- |
| `:help`, `:h` | Hiển thị trợ giúp lệnh và ví dụ. |
| `:quit`, `:q`, `:exit` | Thoát phiên REPL và lưu lịch sử. |
| `:type`, `:t <expr>` | Suy diễn và hiển thị kiểu Verum của `<expr>` bằng trình kiểm tra kiểu. |
| `:load`, `:l <file>` | Phân tích cú pháp, xác thực và nạp các khai báo từ tệp `.vr` vào phiên. |
| `:time <expr>` | Ước lượng `<expr>` và báo cáo thời lượng biên dịch và thực thi. |
| `:bindings`, `:b` | Liệt kê các `mount`, khai báo và ràng buộc `let` đang hoạt động trong phiên. |
| `:history` | In lịch sử lệnh gần đây của phiên. |
| `:source` | In mã nguồn phiên đã được lắp ghép. |
| `:status` | Hiển thị tóm tắt đường ống và phiên. |
| `:clear`, `:c` | Hủy bộ đệm nhiều dòng đang chờ. |
| `:reset`, `:r` | Xóa toàn bộ ràng buộc, khai báo và đầu vào đang chờ của phiên. |

Một lần ước lượng thành công trên REPL là bằng chứng thực thi thời gian chạy, không phải là chứng minh hình thức. Hãy dùng [kiểm chứng qua CLI](../verification/gradual-verification.md) để kiểm chứng hình thức các hợp đồng hàm.

## Tùy chọn CLI và ghi đè tính năng ngôn ngữ {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Cờ | Tác dụng |
| --- | --- |
| `--preload FILE` | Phân tích cú pháp, xác thực và nạp các khai báo từ `FILE` trước khi hiển thị dấu nhắc đầu tiên. |
| `--skip-verify` | Khởi động phiên ở chế độ kiểm chứng lúc chạy thay vì chế độ kiểm chứng tự động, bỏ qua bước giải phóng chứng minh tĩnh để lặp tương tác nhanh hơn. |
| `--tier interpret\|aot\|check` | Ghi đè `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Ghi đè `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Ghi đè `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Bật/tắt sinh mã GPU và chọn phần phụ trợ. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Bật/tắt các cổng tính năng hệ thống kiểu (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Ghi đè các ràng buộc an toàn (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Tắt đánh giá tại thời điểm biên dịch hoặc khai triển `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Cấu hình các cờ tích hợp DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Ghi đè kiểu tệp kê khai có thể lặp lại được áp dụng đè lên các cờ cấp cao (ví dụ `-Z types.universe_polymorphism=true` hoặc `-Z runtime.cbgr_mode=checked`). |

`verum repl` tổng hợp một tập tính năng cơ sở thuộc hồ sơ Application và áp dụng
bất kỳ cờ cấp cao nào rồi đến các ghi đè `-Z` (với `-Z` thắng khi xung đột).

## Nạp sẵn tệp {#preloading-files}

Nạp các khai báo trước dấu nhắc đầu tiên bằng `--preload`, hoặc nạp động bên trong phiên bằng `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Chạy kịch bản bên ngoài REPL {#running-scripts-outside-the-repl}

Đối với các lệnh một dòng, đường ống stdin hoặc tệp kịch bản mà không cần vào phiên tương tác, hãy dùng `verum -e '<expr>'`, `verum -`, `verum script.vr` hoặc `verum watch script.vr`. Xem [chế độ kịch bản](../getting-started/script-mode.md) và [Giờ đầu tiên của bạn](../getting-started/first-hour.md).

## Xem thêm {#see-also}

- [Studio](./studio.md)
- [Tham chiếu CLI](../reference/cli-commands.md)
- [Chế độ kịch bản](../getting-started/script-mode.md)
