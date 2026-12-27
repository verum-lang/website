---
sidebar_position: 7
title: Chế độ kịch bản
description: "Kịch bản Verum một tệp không cần mã khung mẫu, đánh giá biểu thức trực tiếp, prelude nạp theo nhu cầu, lan truyền mã thoát, cấp quyền chi tiết và thực thi qua trình thông dịch hoặc AOT gốc."
locale: "vi"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/vi/docs/getting-started/script-mode"
---

# Chế độ kịch bản {#script-mode}

Kịch bản Verum là các tệp `.vr` đơn lẻ chứa các câu lệnh cấp cao nhất (top-level).
Chúng sử dụng đầy đủ hệ thống kiểu, mô hình bộ nhớ và thư viện chuẩn của ngôn ngữ
mà không cần `verum.toml`, hàm `fn main()` tường minh, hay các dòng `mount` lặp đi lặp lại.

Trang này trình bày những gì chế độ kịch bản hỗ trợ, cách viết và chạy kịch bản
Verum, cùng hợp đồng được thực thi bởi bộ phân tích cú pháp, CLI và runtime.

---

## Bắt đầu nhanh {#quick-start}

Lưu tệp độc lập này với tên `squares.vr` và chạy trực tiếp bằng lệnh
`verum run squares.vr` — không cần tệp kê khai `Verum.toml`:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Dạng mã nguồn và backend thực thi {#two-execution-roles-three-invocation-modes}

Verum phân biệt hai **vai trò** mà một tệp mã nguồn `.vr` có thể đảm nhiệm:

- Một **ứng dụng Verum** khai báo `fn main()` và không có phần đầu kịch bản. Nó chạy
  trong trình thông dịch (`verum run file.vr`) hoặc biên dịch thành tệp nhị phân gốc
  (`verum run --aot file.vr` / `verum build file.vr`).

- Một **kịch bản Verum** bắt đầu bằng dòng shebang `#!` tại byte 0 (chấp nhận UTF-8 BOM)
  hoặc một khối siêu dữ liệu nội tuyến kiểu PEP-723 `// /// script`. Các câu lệnh
  cấp cao nhất thực thi theo thứ tự mã nguồn thông qua một hàm bao điểm vào được tổng hợp tự động.
  Một kịch bản cũng có thể khai báo `fn main()` không kèm câu lệnh cấp cao nhất khi
  một tệp thực thi shebang ưu tiên hàm điểm vào tường minh.

Backend thực thi quyết định điểm vào đó chạy trong trình thông dịch VBC (mã byte Verum)
(Tầng 0) hay dưới dạng tệp nhị phân gốc đã biên dịch (AOT Tầng 1):

| Backend | Dạng mã nguồn | Cách gọi | Tín hiệu nhận diện |
|---|---|---|---|
| **Trình thông dịch** | Ứng dụng | `verum run file.vr [-- args…]` | `fn main()` (đồng bộ hoặc bất đồng bộ) |
| **AOT** | Ứng dụng | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Trình thông dịch** | Kịch bản | `verum file.vr [args…]` *hoặc* `./file.vr` | Shebang `#!` tại byte 0 |
| **Trình thông dịch** | Kịch bản | `verum run [--interp] file.vr [-- args…]` | `#!` hoặc `// /// script` |
| **AOT** | Kịch bản | `verum run --aot file.vr [-- args…]` | `#!` hoặc `// /// script` |
| **Nhị phân độc lập** | Kịch bản | `verum build file.vr` | `#!` hoặc `// /// script` |
| **Nội tuyến / Stdin** | Kịch bản | `verum -e '<code_or_expr>'` / `verum -` | Chế độ kịch bản ngầm định |
| **Theo dõi** | Kịch bản | `verum watch file.vr [--aot] [--clear] [-- args…]` | Tự động chạy lại khi lưu |

Một tệp `.vr` không có shebang không thể dùng dạng rút gọn `verum file.vr`;
việc gọi trực tiếp như vậy sẽ in ra hướng dẫn khắc phục cụ thể:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Kịch bản đầu tiên của bạn {#your-first-script}

Lưu mã sau thành `hello.vr` và cấp quyền thực thi:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # thực thi qua shebang của hệ điều hành
verum hello.vr              # gọi trực tiếp (Tầng 0, VBC được lưu đệm)
verum run --aot hello.vr    # tệp nhị phân gốc (Tầng 1, AOT được lưu đệm với execve)
verum build hello.vr        # tệp thực thi gốc độc lập
```

(`-o <FILE>` trên `verum build` được dành riêng cho các đầu ra kết thúc với
`--emit-obj` hoặc `--emit-asm`; việc biên dịch một tệp thực thi gốc độc lập
sẽ ghi ra đường dẫn đầu ra mặc định do `verum build` in ra.)

Mã byte đã biên dịch được lưu đệm trong `~/.verum/script-cache/` (nén LZ4 với cơ chế
loại bỏ LRU tự động) và các tệp nhị phân gốc đã biên dịch được lưu đệm trong
`~/.verum/script-aot-cache/`. Cả hai bộ nhớ đệm đều băm mã nguồn điểm vào, danh tính
trình biên dịch, cờ thực thi, chính sách quyền hạn, tính năng ngôn ngữ, mã băm thư viện
chuẩn nhúng, và mọi phụ thuộc cục bộ bắc cầu.

---

## Đánh giá trực tiếp và stdin {#inline-eval-and-stdin}

Đối với các lệnh một dòng nhanh và đường ống shell (pipeline), truyền mã trực tiếp bằng
`-e` / `--eval` hoặc dẫn mã nguồn qua `-`:

```bash
verum -e '21 * 2'                        # biểu thức thuần túy tự động in: 42
verum -e 'let x = 21; print(x * 2)'      # kịch bản nhiều câu lệnh chạy nguyên vẹn
echo 'print(f"sum={6 * 7}");' | verum -  # đọc kịch bản từ đầu vào chuẩn
```

Các lời gọi nội tuyến `-e` và `-` thực thi trong bộ nhớ mà không tạo tệp tạm
hay làm bẩn bộ nhớ đệm kịch bản trên đĩa, đồng thời báo cáo chính xác số dòng
tính từ 1 dưới nhãn `<eval>` hoặc `<stdin>` bất kể thư mục làm việc hiện tại có
chứa `verum.toml` hay không.

---

## Prelude kịch bản nạp theo nhu cầu, không cần mã khung mẫu {#script-prelude}

Kịch bản không cần các khai báo `mount` khung mẫu cho những tác vụ viết kịch bản
thường ngày. Khi một kịch bản tham chiếu bất kỳ định danh chưa liên kết nào dưới đây,
trình biên dịch sẽ tự động chèn đúng các khai báo `mount` có chọn lọc tương ứng —
với chi phí bằng không cho các mô-đun không sử dụng và không làm ô nhiễm `core.prelude`
của thư viện:

- **Tiến trình & môi trường**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Tệp & đường dẫn**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Dữ liệu, văn bản & shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Thời gian & HTTP**: `Duration`, `Instant`, `Http1Client`

Các khai báo của người dùng, câu lệnh `mount` tường minh và liên kết `let` cấp cao nhất
luôn được ưu tiên hơn và che khuất (shadow) các tên trong prelude một cách rành mạch.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Câu lệnh cấp cao nhất, lan truyền `?` và literal `sh#` {#top-level-statements}

Trong chế độ kịch bản, các câu lệnh và khai báo có thể đan xen tự do theo thứ tự mã nguồn:

```verum
#!/usr/bin/env verum

// 1. Liên kết let và lan truyền lỗi `?` cấp cao nhất (Result hoặc Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Literal lệnh shell tự động thoát ký tự chuẩn POSIX trên ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. defer / errdefer và khối unsafe cấp cao nhất.
defer print("(cleanup ran)");

// 4. Khai báo hàm trợ giúp xen kẽ với câu lệnh.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` cấp cao nhất**: Hoạt động trên cả `Result<T, E>` và `Maybe<T>` trong kịch bản
  mà không cần khai báo kiểu trả về. Khi gặp `Err(e)` hoặc `None`, cả Tầng 0 và
  AOT Tầng 1 đều in thông điệp lỗi ra `stderr` và kết thúc với mã thoát khác 0.
- **Phát hiện `await` theo phạm vi**: Một kịch bản chỉ trở thành bất đồng bộ khi `await`
  xuất hiện ở cấp cao nhất. `await` lồng bên trong khối `async { ... }`, closure,
  hoặc khai báo `async fn` không ép kịch bản cấp cao nhất phải ở chế độ bất đồng bộ.
- **Literal shell (`sh#"..."`)**: Mọi phép nội suy `${expr}` đều được tự động
  thoát ký tự shell thông qua `Escaper.posix` trước khi tạo `ShellCommand`. Chỉ dùng
  `$unsafe{expr}` khi chủ đích ghép nối cú pháp shell đáng tin cậy.

---

## Mã thoát {#exit-codes}

Giá trị cuối cùng của kịch bản điều khiển mã thoát của tiến trình một cách đồng nhất trên cả
Tầng 0 và AOT Tầng 1:

### Quy tắc 1 — `Int` ở biểu thức cuối trở thành mã thoát {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Quy tắc 2 — `Bool` ở biểu thức cuối tuân theo quy ước Unix {#rule-2-tail-bool-follows-unix-convention}

`true` thoát với mã `0` (thành công); `false` thoát với mã `1` (thất bại):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Quy tắc 3 — mọi giá trị khác thoát với mã `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text`, và các giá trị có cấu trúc đều thoát với mã `0` trừ khi
kịch bản gặp panic, lan truyền lỗi qua `?`, hoặc gọi `exit(code)`.

---

## Siêu dữ liệu nội tuyến (`// /// script`) và `[profile]` {#frontmatter}

Kịch bản có thể nhúng siêu dữ liệu TOML bên trong các chú thích dòng `// /// script` … `// ///`
ngay sau dòng shebang tùy chọn (hoặc ở đầu tệp nếu không có shebang):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Các trường được nhận diện:

- `verum`: Yêu cầu phiên bản bộ công cụ Verum tối thiểu (đặc tả semver, được kiểm tra trước khi thực thi).
- `dependencies`: Các phụ thuộc cog nội tuyến ở dạng ngắn (`"json@1"`) hoặc bảng dạng đầy đủ
  (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Các phụ thuộc `path` cục bộ cũng được `verum lsp` phân giải tự động cho
  thông tin khi trỏ chuột (hover), gợi ý hoàn thành mã, chẩn đoán lỗi và đi tới định nghĩa.
- `permissions`: Các quyền năng được cấp ở mức chi tiết do runtime thực thi kiểm soát.
- `edition`: Chuỗi phiên bản ngôn ngữ (mang tính thông tin).
- `[profile]`: Giá trị mặc định cho thực thi riêng từng kịch bản (`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`). Đặt
  `tier = 1` sẽ tự động chọn thực thi AOT Tầng 1 có lưu đệm mà không cần truyền
  `--aot`.
- `[run]`: Giá trị mặc định lúc chạy, bao gồm `default-permissions = [...]`, được hợp nhất
  cùng với `permissions` và các cờ CLI `--allow`.

---

## Chế độ theo dõi {#watch-mode}

Sử dụng `verum watch` để tự động chạy lại một kịch bản độc lập bất cứ khi nào tệp của nó
hoặc các tệp `.vr` cùng cấp thay đổi:

```bash
verum watch deploy.vr --clear               # trình thông dịch Tầng 0
verum watch bench.vr --aot -- --iterations 5 # AOT Tầng 1 kèm tham số chuyển tiếp
```

---

## Tại sao dùng kịch bản trong một ngôn ngữ có kiểm chứng {#why-scripts-in-a-verified-language}

Kịch bản Verum kế thừa đầy đủ các bảo đảm tương tự như ứng dụng được biên dịch:

- **Kiểu tinh chỉnh**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  được kiểm tra trước khi kịch bản thực hiện bất kỳ thao tác I/O nào.
- **An toàn bộ nhớ**: CBGR (tham chiếu thế hệ dựa trên quyền năng) ba tầng
  bảo vệ các tham chiếu mặc định `&T` với ngân sách kiểm tra `< 15 ns`,
  trong khi `&checked T` được kiểm chứng an toàn tĩnh với chi phí `0 ns`.
- **Thuộc tính tính toán và ngữ cảnh tường minh**: Các thuộc tính tại thời điểm biên dịch
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) và các ngữ cảnh phụ thuộc tường minh `using [...]`
  hoạt động giống hệt nhau trong kịch bản và tệp nhị phân.
- **Thư viện chuẩn đầy đủ**: JSON, TOML, HTTP, SQLite, regex, glob, DSL cho shell,
  và nursery đồng thời có cấu trúc đều sẵn sàng dùng ngay.
- **Cùng một trình kiểm chứng hình thức**: Thêm `@verify(formal)` vào một hàm bên trong
  kịch bản và chính đường ống kiểm chứng dùng để thẩm định thư viện sẽ kiểm chứng
  các hợp đồng của kịch bản đó.

---

## Cách ly kịch bản bằng quyền hạn {#sandboxing-scripts-with-permissions}

CLI thực thi việc cấp quyền tường minh trên cả cổng runtime và cổng mã gốc.
Một mã nguồn không có cả `permissions` trong phần đầu siêu dữ liệu lẫn cờ quyền CLI sẽ giữ nguyên
quyền thực thi không giới hạn. Khai báo tường minh `permissions = []`, `default-permissions = []`,
hoặc `--deny-all` sẽ thiết lập chính sách từ chối tất cả với không một quyền nào được cấp.

### Khai báo cấp quyền {#declaring-grants}

Mỗi quyền được cấp gồm một **loại** (kind) và một **danh sách đích** (target list) tùy chọn phân tách bằng dấu phẩy:

| Loại | Ý nghĩa | Hỗ trợ chỉ định đích |
|---|---|---|
| `fs:read` | Đọc tệp và siêu dữ liệu | Có (`fs:read=./data`) — tiền tố đường dẫn kèm chuẩn hóa từ vựng `..` |
| `fs:write` | Ghi, tạo, đổi tên hoặc xóa tệp | Có (`fs:write=./out`) — tách biệt với `fs:read` |
| `net` | Kết nối đi và lắng nghe TCP/UDP/HTTP | Có (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Đọc, liệt kê (`env.vars()`), và thay đổi biến môi trường | Có (`env=PATH,APP_MODE`) |
| `run` | Khởi tạo tiến trình con và lệnh shell | Có (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Ranh giới FFI thô / lời gọi hệ thống (syscall) | Có (tên ký hiệu) |
| `time` | Thay đổi đồng hồ hệ thống đặc quyền | Không (chỉ cấp toàn phần) |
| `random` | Gieo hạt CSPRNG của máy chủ | Không (chỉ cấp toàn phần) |

Các quyền hệ thống tệp thực thi tách biệt nghiêm ngặt giữa đọc và ghi cùng chuẩn hóa
đường dẫn theo từ vựng: cấp `fs:read=./data` cho phép đọc `./data/file.txt`,
từ chối ghi `./data/file.txt`, và chặn các đường dẫn vượt cấp thoát ra ngoài như
`./data/../secret.txt`. Các quyền môi trường lọc kết quả liệt kê của `env.vars()` và
kiểm soát cả thao tác đọc (`var`, `var_opt`) lẫn thay đổi (`set_var`, `remove_var`).

### Ghi đè qua CLI {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # thêm quyền tiền tố chỉ đọc
verum run --allow=env=APP_MODE script.vr      # cấp quyền cho một khóa môi trường duy nhất
verum run --deny-all script.vr                # từ chối mọi quyền
verum run --allow-all script.vr               # cấp mọi phạm vi quyền
verum script.vr                               # sử dụng chính sách trong phần đầu siêu dữ liệu
```

Các cờ CLI `--allow` bổ sung vào các quyền trong phần đầu siêu dữ liệu. `--deny-all` và `--allow-all`
là hai tùy chọn ghi đè loại trừ lẫn nhau. Chế độ quyền và các quyền được cấp đều được đưa vào cả
khóa bộ nhớ đệm VBC và AOT để một lần chạy bị hạn chế không bao giờ dùng lại mục đệm không hạn chế.

### Thực thi kiểm soát: cùng mô hình chính sách trên mọi tầng {#enforcement-same-policy-model-across-tiers}

* **Trình thông dịch (Tầng 0)**: Một `PermissionRouter` kiểm tra cả chính sách khóa băm
  (`PermissionAssert` / syscall thô) lẫn chính sách đích chuỗi có cấu trúc
  (`check_target`) phía sau một bộ nhớ đệm đường dẫn nóng `(scope, target_id)`.
  Các thao tác hệ thống tệp, mạng và shell bị từ chối sẽ trả về lỗi có kiểu `PermissionDenied`;
  các kiểm tra môi trường hoặc syscall thô bị từ chối sẽ kích hoạt panic từ chối quyền.

* **AOT (Tầng 1)**: Chính sách đã phân giải được nhúng cố định vào tệp nhị phân gốc tại
  thời điểm biên dịch. Các điểm `PermissionAssert` được cho phép vô điều kiện được lược bỏ
  hoàn toàn; các điểm bị từ chối hạ xuống thành lệnh hủy lỗi vô điều kiện; các quyền cấp cho
  đích cụ thể hạ xuống thành kiểm tra `target-id` gọn nhẹ.

### Giới hạn thực thi kiểm soát {#enforcement-limits}

Quyền hạn kịch bản là một lớp năng lực ở runtime ngôn ngữ, không phải một container cấp hệ điều hành
hay hộp cát nhân (kernel sandbox). Các ký hiệu FFI thô chưa phân loại nằm ngoài bảng ranh giới
runtime sẽ đi qua cổng FFI, và các phạm vi `Memory` cùng `Cryptography` vẫn mở mặc định.
Các đường dẫn thực thi `Engine` nhúng, `Session` đã biên dịch, và `World` lồng nhau quản lý việc
kế thừa năng lực một cách độc lập. Đối với mã không đáng tin cậy, hãy kết hợp quyền hạn kịch bản
Verum với cơ chế cô lập ở mức hệ điều hành (container, seccomp, hoặc hồ sơ sandbox của macOS).

### Hợp đồng định dạng truyền tải {#wire-format-contract}

Trình thông dịch và backend mã gốc chia sẻ một ánh xạ thẻ byte ổn định cho
`PermissionAssert`:

| Byte | Phạm vi |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Các byte không xác định (`>= 11`) quy về `Syscall` để các điểm gọi sai định dạng thất bại
theo hướng đóng an toàn (fail closed) dưới cơ chế kiểm soát chặt chẽ hơn.

---

## Hợp đồng {#the-contract}

1. **Tín hiệu kịch bản tường minh**: Một dòng shebang `#!` tại byte 0 (chấp nhận BOM),
   một khối siêu dữ liệu đầu tệp nội tuyến `// /// script`, hoặc chế độ nội tuyến/stdin tường minh
   (`verum -e` / `verum -`) sẽ kích hoạt trình phân tích cú pháp kịch bản.
2. **Tách biệt rạch ròi với ứng dụng**: Các mô-đun thư viện và ứng dụng không có phần đầu kịch bản
   không bị ảnh hưởng và không chịu bất kỳ chi phí hàm bao nào.
3. **Tương đương giữa các tầng**: Trình thông dịch (Tầng 0) và AOT gốc (Tầng 1) thống nhất về cách
   phân giải điểm vào, mã thoát, xử lý lỗi `?` cấp cao nhất, thoát ký tự `sh#`, và làm mất hiệu lực bộ nhớ đệm.
