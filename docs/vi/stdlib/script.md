---
sidebar_position: 33
title: script
description: "Kịch bản nhúng — một chương trình Verum chủ biên dịch và chạy các kịch bản Verum tại thời điểm chạy, trong cùng tiến trình, trên cùng trình thông dịch VBC."
status: partial
status_detail: "Các kiểm thử hồi quy trình thông dịch bao quát hàm gọi lại của bên chủ có bắt ngữ cảnh và tổng quát, định danh bên chủ và vòng đời handle Engine. Session, Outcome và World vẫn giữ các đường dẫn raw-handle kế thừa; điều này chưa chứng minh sự cô lập sandbox hoàn chỉnh hay tính tương đương với mã gốc."
locale: "vi"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/vi/docs/stdlib/script"
---

# `core.script` — Verum làm ngôn ngữ kịch bản cho chính mình {#core-script-verum-as-its-own-scripting-language}

Một chương trình Verum chủ có thể biên dịch và chạy các **kịch bản (scripts)** Verum
tại thời điểm chạy, trong cùng tiến trình, trên chính trình thông dịch VBC (mã byte Verum)
mà bản thân chương trình chủ đang chạy trên đó.

`Engine` biên dịch mã nguồn thông qua hook trình biên dịch đã cài đặt của bên chủ
và chạy nó trong một trình thông dịch. Nếu không có hook đó, việc đánh giá mã nguồn
báo cáo `CompilerUnavailable`; việc thực thi một mô-đun đã biên dịch sẵn là một
thao tác riêng biệt. Nhúng mã gốc (native embedding) đòi hỏi tích hợp trình biên dịch/runtime riêng.

Trong mã gốc, engine `core.intrinsics.runtime.scripting` cấp thấp
báo cáo trực tiếp lỗi này. `script_engine_eval` tạo ra một kết quả (outcome) mà
`script_outcome_is_ok` trả về false và `script_engine_last_error_kind`
trên engine trả về `4` (`ErrorKind.Unavailable`). Mỗi kết quả thất bại
vẫn đọc được sau khi engine đã được giải phóng. Giải phóng từng kết quả bằng
`script_outcome_free` và từng engine bằng `script_engine_free`. Truyền một
handle đã hết hạn hoặc sai loại handle sẽ kích hoạt lỗi thời điểm chạy.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Bề mặt API công khai {#public-api-surface}

`core.script` tái xuất sáu kiểu chính từ `core.script.engine`:

| Kiểu | Vai trò |
|---|---|
| `Engine` | Bề mặt chủ affine để biên dịch và chạy (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Handle affine biên dịch một lần trên một hoặc nhiều kịch bản đã liên kết dùng chung một heap (`Session.call(fn_name)`). |
| `World` | Môi trường đánh giá bền vững affine có bảng dùng chung và heap được duy trì xuyên suốt các lần gọi `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Giá trị ranh giới chủ/kịch bản đã được chuyển đổi (marshaled): `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Kết quả đánh giá: `Ok(ScriptValue)` hoặc `Err(Text)`. |
| `ErrorKind` | Phân loại lỗi có cấu trúc được trả về bởi `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Tạo một engine bị giới hạn tài nguyên bằng
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (truyền `0`
để giữ một giới hạn cụ thể không bị ràng buộc). Truyền các giá trị của bên chủ vào kịch bản trước
khi gọi `eval` hoặc `call` bằng `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list`, và `set_map`, và kiểm tra đầu ra kịch bản đã bắt lại qua
`engine.stdout()`.

## Hàm gọi lại của bên chủ {#host-callbacks}

`Engine.register(name, callback)` chấp nhận `fn(Int) -> Int`. Một hàm gọi lại giữ lại
môi trường đã bắt (captured environment) và các đối số tổng quát theo từ vựng mà thân hàm
của nó yêu cầu, bao gồm cả các closure lồng nhau. Việc đăng ký bảo toàn giá trị có thể gọi được;
nó không biến một closure thành một định danh hàm trần.

Một hàm gọi lại gắn liền với trình thông dịch và mô-đun chủ gốc của nó. Một bên chủ lạ,
một bên chủ đã hết hạn hoặc một lần đặt lại bên chủ sẽ làm mất hiệu lực quyền hạn đó.
Lỗi của hàm gọi lại lan truyền ngược lại qua quá trình đánh giá kịch bản. Các thao tác trên engine
sử dụng các handle thuộc sở hữu của trình thông dịch và một quyền thuê thực thi độc quyền (exclusive execution lease):
các handle cũ và việc truy cập tái nhập vào một engine đang hoạt động đều bị từ chối.

## Ba handle affine {#the-three-affine-handles}

`Engine`, `Session` và `World` được khai báo là `affine`. `Engine` là
bề mặt biên dịch và chạy. `Session`, thu được thông qua `load`, `link` hoặc
`link2`, lưu giữ các kịch bản đã biên dịch và trạng thái dùng chung xuyên suốt các lần gọi
`Session.call` mà không cần biên dịch lại. `World` cung cấp một môi trường đánh giá
dùng chung bền vững xuyên suốt các lần gọi toàn bộ kịch bản `World.eval`.

Bản thân các khai báo này không tự thiết lập tính an toàn của handle tại thời điểm chạy.
Bộ đăng ký handle được kiểm tra chỉ bao phủ `Engine`; các giao diện `Session`, `World` và
outcome sử dụng các đường dẫn raw-handle đòi hỏi kiểm định vòng đời riêng biệt.

## Ranh giới giá trị và phạm vi kiểm định {#value-boundaries-and-validation-scope}

Các hàm gọi lại của bên chủ chạy trên trạng thái bên chủ gốc của chúng. Quá trình đánh giá kịch bản
sử dụng trạng thái trình thông dịch riêng; một mô hình thực thi dùng chung không ngụ ý rằng
mọi giá trị đều có thể vượt qua giữa các heap mà không cần chuyển đổi.

`Engine.call_args` hỗ trợ các đối số vô hướng tự chứa. Các đối số `Text`, `List`
và `Map` đòi hỏi tái cấu trúc ở phía kịch bản (hoặc truyền qua
các hàm thiết lập toàn cục của bên chủ `set_text`, `set_list`, và `set_map`). Các giá trị hiển thị
qua một `World` dùng chung sử dụng một giao diện tách biệt và không chứng minh khả năng hỗ trợ
cho các đối số vị trí phức hợp trong `call_args`.

Việc thực thi quyền năng (capability enforcement) cũng phụ thuộc vào điểm vào. Đường dẫn thực thi
outcome của engine cài đặt chính sách quyền năng của nó (`ScriptCaps`); các session đã biên dịch
và các world lồng nhau không kế thừa đồng nhất quyền hạn đó. Chỉ riêng việc tái sử dụng
trình thông dịch là không đủ để thiết lập sự cô lập sandbox. Xem
[các giới hạn thực thi kịch bản](/vi/docs/getting-started/script-mode#enforcement-limits).

Các kiểm thử hồi quy về hàm gọi lại và handle của trình thông dịch nằm trong
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Chúng bao quát lớp bao `Engine`, các hàm gọi lại tổng quát có bắt ngữ cảnh và lồng nhau, quyền sở hữu
bên chủ không hợp lệ, lỗi hàm gọi lại và các handle cũ. Chúng không chứng minh tính tuân thủ
đầy đủ của mô-đun, sự cô lập đối với các kịch bản không đáng tin cậy, hoặc tính tương đương với việc nhúng mã gốc.

## Kịch bản độc lập và các hàm hỗ trợ shell {#standalone-scripts-and-shell-helpers}

`core.script` nhúng việc thực thi kịch bản bên trong một chương trình Verum chủ đang chạy.
Đối với các kịch bản dòng lệnh độc lập — các tệp `.vr` không cần mã mẫu được khởi chạy
bằng dòng shebang `#!/usr/bin/env verum` hoặc phần đầu TOML `// /// script`,
được thực thi trong trình thông dịch Tầng 0 hoặc AOT Tầng 1 với bộ nhớ đệm định địa chỉ theo nội dung
`ScriptCache` (`~/.verum/script-cache/` và `~/.verum/script-aot-cache/`)
— xem [Chế độ kịch bản](/vi/docs/getting-started/script-mode).

Đối với các đối số tiến trình, hàm hỗ trợ thoát và khởi động quyền hạn từ phần đầu
bên trong các kịch bản shell (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), hãy sử dụng
`core.shell.script` — được trình bày chi tiết tại [core.shell](/vi/docs/stdlib/shell).
