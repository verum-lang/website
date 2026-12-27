---
sidebar_position: 4
title: Bàn phím & chuột
description: "Xử lý đầu vào ở mọi cấp độ — từ khớp mẫu KeyCode đến chuột SGR."
locale: "vi"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/vi/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "Hướng dẫn xử lý bàn phím và chuột SGR trong core.term.event; core-tests/term/event/{keys, types} vẫn chưa được xác minh trong INVENTORY.md."
---

# Bàn phím & chuột {#keyboard-mouse}

## Khởi động nhanh {#quick-start}

Khởi tạo các giá trị `KeyEvent` và `ResizeEvent` và kiểm tra các hàm trợ giúp về phím bổ trợ, tên phím và loại sự kiện:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## Sự kiện phím {#key-events}

Đầu vào từ bàn phím đến dưới dạng `Event.Key(ke)`. Đọc mã phím bằng
`ke.code()` và kiểm tra các cờ phím bổ trợ bằng `ke.modifiers()`. `InputParser`
chuẩn ANSI phát ra `KeyEventKind.Press` cho các chuỗi phím mà nó nhận dạng được.

### Khớp mẫu {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // biến thể là `Fn`, không phải `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Các mẫu phổ biến {#common-patterns}

* **Điều hướng kiểu Vim** — `KeyCode.Char('j') | KeyCode.Down` trong cùng một nhánh.
* **Phím nóng toàn cục** — chặn trước khi điều phối theo từng chế độ trong `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Chuyển đổi chế độ** — lưu một trường `Mode` trong mô hình của bạn và khớp trên đó trước tiên.

## Sự kiện chuột {#mouse-events}

Ở chế độ SGR, báo cáo chuột đến dưới dạng `Event.Mouse(me)`. Trình phân tích
cú pháp chuyển đổi cột và hàng đánh số từ 1 của terminal sang vị trí đánh số
từ 0. Dùng `me.kind()` để phân biệt thao tác nút bấm, di chuyển và cuộn chuột.
Shift, Alt và Ctrl vẫn khả dụng thông qua `me.modifiers()`.

Các biến thể của `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` với `button: Left | Right | Middle`
* `Moved` — con trỏ di chuyển trên terminal mà không nhấn nút
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Kiểm tra trúng vùng {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // đã nhấp bên trong widget
}
```

### Xử lý kéo thả {#drag-handling}

Giữ một cờ `dragging: Bool` trong trạng thái và sử dụng `Drag(button)` khi cờ
này được bật. Hàm `handle_mouse` của widget `Split` minh họa mẫu này.

## Sự kiện dán {#paste-events}

Nếu chế độ dán đóng ngoặc (bracketed paste) được bật (mặc định trong khung làm
việc ứng dụng), toàn bộ nội dung được dán sẽ đến dưới dạng một `Event.Paste(Text)`
duy nhất — không bao giờ bị xen kẽ với các lần nhấn phím. Điều này rất quan
trọng đối với lời nhắc nhập mật khẩu và bất kỳ đầu vào nào có thể bị khai thác
bằng kỹ thuật giả mạo thao tác dán.

## Sự kiện tiêu điểm {#focus-events}

`Event.FocusGained` / `Event.FocusLost` trên các terminal hỗ trợ chế độ 1004.
Hữu ích cho:

* tạm dừng hoạt ảnh / bộ định thời khi cửa sổ nằm ở nền
* ghi dấu hiệu "đang chỉnh sửa" cho lời nhắc shell
* làm mới dữ liệu có thể đã thay đổi trong lúc mất tiêu điểm

## Bộ điều phối mặc định {#default-dispatchers}

Các widget có sẵn khả năng xử lý phím sẽ cung cấp `handle_key(ke)` trả về
`Bool`:

| Widget | Tổ hợp phím |
|---|---|
| `TextInput` | Kiểu Emacs (xem [tài liệu tham chiếu](../reference/api-widgets.md#textinput)) |
| `TextArea` | Kiểu Emacs rút gọn + Enter để chèn dòng mới |
| `Dropdown` | Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace để tìm kiếm |
| `Split` thông qua `SplitState.handle_resize_key` | Ctrl+Phím mũi tên để đổi kích thước |

Hàm `handle_event` của bạn nên:

1. Điều phối các phím nóng toàn cục trước tiên.
2. Định tuyến đến `handle_key` của widget đang nhận tiêu điểm.
3. Dự phòng sang các hành động ở cấp ứng dụng.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Toàn cục
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Theo widget đang nhận tiêu điểm
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Sau đó trong `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
