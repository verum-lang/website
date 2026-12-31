---
sidebar_position: 33
title: script
description: "Kịch bản nhúng — một chương trình Verum chủ biên dịch và chạy các kịch bản Verum tại thời điểm chạy, trong cùng tiến trình, trên cùng trình thông dịch VBC, kèm chuyển đổi giá trị có định kiểu, hàm gọi lại của bên chủ, phiên biên dịch một lần và không gian dùng chung."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch trong core-tests/script/engine bao phủ Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval và phân loại ErrorKind, bên cạnh các kiểm thử hồi quy cho hàm gọi lại của bên chủ có bắt ngữ cảnh và tổng quát, định danh bên chủ và vòng đời handle Engine; sự cô lập sandbox hoàn chỉnh và tính tương đương AOT gốc vẫn được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/vi/docs/stdlib/script"
---

# `core.script` — Verum làm ngôn ngữ kịch bản cho chính mình {#core-script-verum-as-its-own-scripting-language}

**Tầng:** Vành 4 (`language-services`) · **Mount:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` cho phép một chương trình Verum chủ biên dịch và thực thi động các kịch bản Verum tại thời điểm chạy, trong cùng tiến trình, trên chính trình thông dịch VBC mà bên chủ đang chạy — không cần máy ảo phụ. Các kiểu vô hướng (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List` và `Map` được chuyển đổi (marshal) đệ quy tới độ sâu lồng nhau bất kỳ xuyên qua ranh giới chủ/kịch bản.

Chọn `core.script` khi nhúng plugin do người dùng cung cấp, engine quy tắc hoặc kịch bản trò chơi/luồng công việc bên trong một tiến trình Verum chủ. Đối với các tệp kịch bản `.vr` độc lập chạy trực tiếp từ shell dòng lệnh, xem [Chế độ kịch bản](/vi/docs/getting-started/script-mode) và [`core.shell.script`](/vi/docs/stdlib/shell#script).

## Chọn API kịch bản {#choosing-a-scripting-api}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Đánh giá động một lần với biến toàn cục và hàm gọi lại phía chủ | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Đánh giá giới hạn tài nguyên với trần bộ nhớ, nhiên liệu và đồng hồ thực | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Biên dịch một lần (đơn hoặc đa mô-đun) và gọi lặp lại trên một heap dùng chung | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL hoặc sổ tay có trạng thái duy trì biến toàn cục dùng chung và heap xuyên suốt các lần chạy toàn bộ kịch bản | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Kịch bản CLI `.vr` độc lập chạy trực tiếp từ shell (không nhúng trong tiến trình chủ) | [Chế độ kịch bản](/vi/docs/getting-started/script-mode), [`core.shell.script`](/vi/docs/stdlib/shell#script) | Trình chạy shebang/phần đầu, `args`, `arg`, `bootstrap`, `script_main` |

## Khởi đầu nhanh {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Bề mặt API công khai (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` tái xuất sáu kiểu chính từ `core.script.engine`:

| Kiểu | Vai trò |
| --- | --- |
| `Engine` | Bề mặt chủ `affine` để biên dịch và chạy (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; giải phóng khi `Drop`) |
| `Session` | Handle `affine` biên dịch một lần trên một hoặc nhiều kịch bản đã liên kết dùng chung một heap (`call(fn_name)`; giải phóng khi `Drop`) |
| `World` | Môi trường đánh giá bền vững `affine` có bảng dùng chung và heap được duy trì xuyên suốt các lần đánh giá toàn bộ kịch bản (`new`, `eval(source)`; giải phóng khi `Drop`) |
| `ScriptValue` | Giá trị ranh giới đã chuyển đổi: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Kết quả đánh giá: `Ok(ScriptValue)` hoặc `Err(Text)` |
| `ErrorKind` | Phân loại lỗi được trả về bởi `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Tay cầm | Mô hình biên dịch | Vòng đời trạng thái & heap | Biến toàn cục / hàm gọi lại phía chủ | Phù hợp nhất cho |
|---|---|---|---|---|
| `Engine` | Biên dịch lại ở mỗi lần gọi `eval` / `call` / `call_args` | Heap mới cho mỗi lần gọi; giới hạn đặt qua `Engine.sandboxed(...)` | Hỗ trợ biến toàn cục `set_*` và hàm gọi lại `register` | Đánh giá quy tắc một lần, đoạn mã chưa tin cậy và tạo các tay cầm `Session` |
| `Session` | Biên dịch một lần qua `Engine.load` / `link` / `link2`, gọi nhiều lần với `call(fn_name)` | Dùng chung heap xuyên suốt mọi lần gọi `call` trong phiên | Kế thừa biến toàn cục & hàm gọi lại của engine tại thời điểm tạo | Plugin vòng lặp nóng, kịch bản đa mô-đun và gọi lại lặp đi lặp lại |
| `World` | Biên dịch động từng lần `eval(source)` trên một world hiện có | Heap bền vững và bảng dùng chung được duy trì xuyên suốt các lần đánh giá toàn bộ kịch bản | Trạng thái đánh giá bền vững tự chứa | REPL tương tác, sổ tay giữ trạng thái và không gian làm việc kịch bản gia tăng |

### Các phương thức của `Engine`, `Session` và `World` {#engine-session-and-world-methods}

| Đối tượng nhận | Phương thức | Chữ ký | Hành vi |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Tạo một engine với các giới hạn mặc định (nới lỏng) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Tạo một engine bị giới hạn tài nguyên (`0` để giữ một giới hạn cụ thể không bị ràng buộc) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Khởi tạo một biến toàn cục `Int` phía chủ đọc được qua `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Khởi tạo một biến toàn cục `Text` phía chủ đọc được qua `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Khởi tạo một biến toàn cục `Bool` phía chủ đọc được qua `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Khởi tạo một biến toàn cục `Float` phía chủ đọc được qua `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Chuyển đổi một biến toàn cục `List` đọc được qua `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Chuyển đổi một biến toàn cục `Map` đọc được qua `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Đăng ký một hàm gọi lại phía chủ gọi được qua `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Biên dịch và chạy `main` trong `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Biên dịch `source` và gọi điểm vào có tên `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Biên dịch `source` và gọi `fn_name` với các đối số vô hướng theo vị trí |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Biên dịch một kịch bản một lần thành `Session` dùng lại được |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Liên kết hai kịch bản thành một `Session` dùng chung heap |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Liên kết danh sách kịch bản thành một `Session` dùng chung heap |
| `Engine` | `stdout` | `fn(&self) -> Text` | Đầu ra stdout thu được từ lần `eval` hoặc `call` gần nhất của engine |
| `Engine` | `last_error` | `fn(&self) -> Text` | Chẩn đoán biên dịch/liên kết từ lần `link` / `link2` thất bại gần nhất |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Phân loại có cấu trúc của lỗi gần nhất trên engine |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Gọi `fn_name` mà không biên dịch lại, chia sẻ trạng thái giữa các lần gọi |
| `World` | `new` | `fn() -> World` | Tạo một môi trường đánh giá bền vững rỗng |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Biên dịch và chạy `main` trên heap bền vững và bảng dùng chung của world |

## Ví dụ minh họa {#worked-examples}

### Thực thi trong sandbox và kiểm tra lỗi có cấu trúc {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Giới hạn bộ nhớ 4 MiB, 50_000 lệnh, đồng hồ thực 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Truyền biến toàn cục có định kiểu từ bên chủ và thu `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Đăng ký hàm gọi lại của bên chủ (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` chấp nhận `fn(Int) -> Int`. Các closure đã đăng ký giữ lại môi trường đã bắt và các đối số tổng quát theo từ vựng của chúng (bao gồm cả closure lồng nhau); việc đăng ký bảo toàn giá trị khả gọi thay vì làm phẳng nó thành một định danh hàm trần.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Một hàm gọi lại gắn với trình thông dịch và mô-đun chủ gốc của nó. Bên chủ lạ, bên chủ đã hết hạn hoặc lần đặt lại bên chủ sẽ làm mất hiệu lực quyền hạn đó, và lỗi hàm gọi lại lan truyền ngược qua quá trình đánh giá kịch bản. Các thao tác engine dùng các handle thuộc sở hữu trình thông dịch có kiểm tra cùng một quyền thuê thực thi độc quyền: handle cũ và truy cập tái nhập vào một engine đang hoạt động đều bị từ chối.

### Gọi các hàm có tên (`call` và `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Truyền dữ liệu qua biến toàn cục bên chủ + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Truyền đối số vô hướng theo vị trí qua call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Phiên biên dịch một lần và đa kịch bản (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` và `call_args` biên dịch mã nguồn ở mỗi lần gọi. Dùng `load`, `link2` hoặc `link` để biên dịch một lần thành `Session` có các hàm dùng chung một heap xuyên suốt các lời gọi `Session.call`. Nếu liên kết thất bại, hãy kiểm tra `engine.last_error()` và `engine.last_error_kind()` để lấy chẩn đoán biên dịch/liên kết.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Một kịch bản biên dịch một lần:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Hai kịch bản liên kết vào một phiên dùng chung:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Danh sách tùy ý các kịch bản plugin:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Môi trường đa đánh giá bền vững (`World.new` và `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` bảo toàn một bảng khóa/giá trị dùng chung và một heap xuyên suốt các lần gọi `World.eval` tách biệt. Một kịch bản ghi giá trị qua `script_set_int` / `script_set_text` (hoặc `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), và các kịch bản sau đọc lại chúng qua `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Các intrinsic phía kịch bản giao tiếp bên chủ (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Các kịch bản chạy bên trong `Engine` hoặc `World` giao tiếp với bên chủ hoặc không gian dùng chung thông qua các intrinsic phía kịch bản được khai báo trong `core.intrinsics.runtime.scripting`:

| Intrinsic | Chữ ký | Hành vi |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Thẻ loại động của một biến toàn cục bên chủ/dùng chung (`0` Nil/vắng mặt, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` khác) |
| `script_global_int` | `fn(name: Text) -> Int` | Đọc biến toàn cục `Int` (`0` nếu vắng mặt hoặc sai kiểu) |
| `script_global_text` | `fn(name: Text) -> Text` | Đọc biến toàn cục `Text` (`""` nếu vắng mặt) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Đọc biến toàn cục `Bool` (`false` nếu vắng mặt hoặc sai kiểu) |
| `script_global_float` | `fn(name: Text) -> Float` | Đọc biến toàn cục `Float` (`0.0` nếu vắng mặt hoặc sai kiểu) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Tái tạo một `List<T>` của bên chủ/world trên heap kịch bản |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Tái tạo một `Map<K, V>` của bên chủ/world trên heap kịch bản |
| `script_set_int` | `fn(name: Text, value: Int)` | Ghi một `Int` vào bảng toàn cục dùng chung |
| `script_set_text` | `fn(name: Text, value: Text)` | Ghi một `Text` vào bảng toàn cục dùng chung |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Ghi một `Bool` vào bảng toàn cục dùng chung |
| `script_set_float` | `fn(name: Text, value: Float)` | Ghi một `Float` vào bảng toàn cục dùng chung |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Chia sẻ một `List<T>` vào bảng toàn cục dùng chung |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Chia sẻ một `Map<K, V>` vào bảng toàn cục dùng chung |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Gọi một hàm gọi lại `fn(Int) -> Int` đã đăng ký phía chủ (`0` nếu chưa đăng ký) |

## Hook trình biên dịch, hành vi mã gốc và ranh giới giá trị {#compiler-hook-native-behavior-and-value-boundaries}

### Yêu cầu hook trình biên dịch {#compiler-hook-requirement}

`Engine` biên dịch các chuỗi mã nguồn thông qua hook trình biên dịch được cài đặt của bên chủ (có mặt trong Verum CLI, REPL và mọi chương trình chủ liên kết `verum_compiler`) và thực thi chúng trong trình thông dịch VBC. Nếu thiếu hook đó, việc đánh giá mã nguồn thất bại với `ErrorKind.Unavailable`.

Trong các tệp thực thi gốc đã lược bỏ (stripped) sử dụng trực tiếp bề mặt `core.intrinsics.runtime.scripting` cấp thấp, `script_engine_eval` trả về một outcome trong đó `script_outcome_is_ok` là `false` và `script_engine_last_error_kind` trả về `4` (`ErrorKind.Unavailable`). Các outcome thất bại vẫn đọc được sau khi engine bị giải phóng; giải phóng từng outcome bằng `script_outcome_free` và từng engine bằng `script_engine_free`. Truyền một handle đã hết hạn hoặc sai loại handle sẽ kích hoạt lỗi thời điểm chạy.

### Handle affine và phạm vi kiểm định {#affine-handles-and-validation-scope}

`Engine`, `Session` và `World` được khai báo là `affine` để mỗi đối tượng sở hữu duy nhất handle gốc của nó và giải phóng tất định khi `Drop`. Sổ đăng ký handle có kiểm tra hiện bao phủ `Engine`; `Session`, `World` và các handle outcome thô giữ lại các đường dẫn con trỏ thô đòi hỏi kỷ luật quản lý vòng đời chặt chẽ.

### Chuyển đổi giá trị và giới hạn quyền năng {#value-marshaling-and-capability-limits}

- Các hàm gọi lại của bên chủ chạy trên trạng thái trình thông dịch chủ gốc của chúng, trong khi việc đánh giá kịch bản chạy trong trạng thái trình thông dịch riêng; các giá trị vượt qua ranh giới được chuyển đổi (marshal) thay vì chia sẻ con trỏ thô giữa các trình thông dịch không liên quan.
- `Engine.call_args` hỗ trợ các đối số vô hướng tự chứa. Truyền các giá trị `Text`, `List` và `Map` qua `set_text`, `set_list` và `set_map` (và đọc chúng ở phía kịch bản bằng `script_global_*`).
- Việc thực thi quyền năng phụ thuộc vào điểm vào: đường dẫn thực thi outcome của engine cài đặt chính sách quyền năng của nó (`ScriptCaps`), trong khi các phiên đã biên dịch và các world lồng nhau không kế thừa đồng nhất quyền hạn đó. Bản thân việc tái sử dụng trình thông dịch không tự thiết lập sự cô lập sandbox cho mã không đáng tin cậy — xem [các giới hạn thực thi kịch bản](/vi/docs/getting-started/script-mode#enforcement-limits).
- Các kiểm thử hồi quy trình thông dịch trong [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) bao phủ lớp bao `Engine`, các hàm gọi lại tổng quát có bắt ngữ cảnh và lồng nhau, kiểm tra định danh bên chủ, lỗi hàm gọi lại và handle cũ. Chúng không chứng minh tính tuân thủ đầy đủ của mô-đun, sự cô lập kịch bản không đáng tin cậy hoặc tính tương đương với mã gốc.

## Xem thêm {#see-also}

- [Chế độ kịch bản](/vi/docs/getting-started/script-mode) — các tệp `.vr` độc lập với shebang, phần đầu `// /// script` và bộ nhớ đệm định địa chỉ theo nội dung.
- [`core.shell.script`](/vi/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap` và `script_main` cho kịch bản shell dòng lệnh.
- [`core.cog`](/vi/docs/stdlib/cog) — kiểm tra kho lưu trữ `.vbca` và manifest của cog.
