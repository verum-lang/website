---
sidebar_position: 4
title: "Hello, World"
description: "Chương trình Verum đầu tiên của bạn — lệnh print kinh điển, một kiểu tinh chỉnh và bộ giải SMT trong thực tế."
locale: "vi"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/vi/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

Đây là bài thực hành dài năm phút. Khi hoàn thành, bạn sẽ:

- Tạo được một dự án.
- Chạy được một chương trình Verum.
- Thấy kiểu tinh chỉnh và bộ giải SMT hoạt động trong thực tế.
- Hiểu được cấu trúc của một tệp Verum điển hình.

**Điều kiện tiên quyết:** [Cài đặt](/vi/docs/getting-started/installation) —
bạn cần lệnh `verum --version` hoạt động.

## Tạo dự án {#create-a-project}

`verum new` sẽ hỏi bạn muốn dùng hồ sơ ngôn ngữ (language profile) nào — Verum có ba hồ sơ
(`application`, `systems`, `research`) tương ứng với các thiết lập mặc định khác nhau
về kiểm chứng và an toàn. Truyền cờ `--profile` để chọn ngay từ đầu:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Khung dự án tạo sẵn cho bạn:

- **`verum.toml`** — tệp kê khai gói (cũng chấp nhận tên `Verum.toml`). Tên cog, phiên bản, các phần phụ thuộc, cấu hình kiểm chứng mặc định, hồ sơ biên dịch và thiết lập thời gian chạy.
- **`src/main.vr`** — điểm vào chương trình (đối với tệp thực thi nhị phân) hoặc `src/lib.vr` (đối với thư viện).
- **`tests/`**, **`benches/`**, **`examples/`** — các thư mục con chuẩn được hệ thống biên dịch tự động nhận diện.

Chọn hồ sơ phù hợp với dự án:

| Hồ sơ | Mặc định |
|-------|----------|
| `application` | không có khối `unsafe`, kiểu tinh chỉnh + kiểm tra khi chạy, mặc định an toàn (khuyên dùng) |
| `systems` | cho phép khối `unsafe` và `&unsafe T`, kiểm soát bộ nhớ thủ công, bật FFI |
| `research` | kiểu phụ thuộc + chứng minh hình thức + kiểm chứng SMT |

Xem [Cấu trúc dự án](/vi/docs/getting-started/project-structure) để biết toàn bộ lược đồ tệp kê khai.

## Chương trình mặc định {#the-default-program}

`src/main.vr` (như được tạo bởi hồ sơ `application`):

```verum
// hello — ứng dụng Verum
// Hồ sơ: application (mặc định an toàn, không có @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Kiểu ngữ nghĩa: List (không phải Vec), Text (không phải String), Maybe (không phải Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Có hai điểm đáng lưu ý:

1. **`print` là một hàm**, không phải macro. Không có dấu `!`, không có `println!`.
   Đầu ra chuẩn là một trong số ít các thao tác dựng sẵn không cần khai báo ngữ cảnh tường minh — xem
   [reference/builtins](/vi/docs/reference/builtins) để biết danh sách đầy đủ.
2. **Các phụ thuộc ngữ cảnh là tường minh.** Khi hàm của bạn cần cơ sở dữ liệu, trình ghi nhật ký, đồng hồ, hoặc bất cứ thứ gì ngoài các hàm dựng sẵn, bạn khai báo rõ ràng: `fn handle(...) using [Database, Logger, Clock]`.
   Không có biến toàn cục ẩn, không có `@Autowired`. Chương
   [hệ thống ngữ cảnh](/vi/docs/language/context-system) trình bày đầy đủ các quy tắc lan truyền.

## Biên dịch và chạy {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (viết tắt của `--tier interpret`) biên dịch sang mã byte VBC (mã byte
Verum) và thực thi ngay lập tức mà không cần liên kết thành tệp thực thi gốc.
Mặc dù `verum new` liệt kê `verum build` và `verum run` làm các bước tiếp theo,
việc bắt đầu với `--interp` giúp bỏ qua bước biên dịch LLVM AOT ban đầu khi bạn
chỉ muốn phản hồi nhanh. CLI cũng báo cáo thời gian thực thi, vốn phụ thuộc vào
máy và chương trình của bạn.

Khi không chỉ định chế độ tường minh, việc chạy dự án tuân theo `[codegen].tier` trong tệp kê khai; mặc định là `"aot"`. Dùng `verum run --aot` để biên dịch và thực thi tệp nhị phân gốc, hoặc biên dịch trước để chạy sau:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Hồ sơ release mặc định bật tối ưu hóa và tắt các khẳng định gỡ lỗi. Để loại bỏ các ký hiệu gỡ lỗi khỏi tệp thực thi, hãy yêu cầu cắt bỏ (strip) một cách tường minh:

```bash
verum build --release --strip
```

Kích thước tệp nhị phân và thời gian thực thi phụ thuộc vào chương trình, nền tảng đích và cấu hình biên dịch của bạn. Hãy đo đạc trực tiếp trên khối lượng công việc bạn dự định triển khai.

## Thử nghiệm chuỗi định dạng {#play-with-a-format-string}

Chuỗi định dạng sử dụng cú pháp `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Đầu ra:

```
Hello, Verum v1!
```

Việc nội suy bên trong `f"..."` thực hiện kiểm tra kiểu trên từng biểu thức;
cả `{name}` và `{version}` đều được suy luận kiểu và chuyển đổi thông qua cài đặt `Display` của chúng. Xem
[language/tagged-literals](/vi/docs/language/tagged-literals) để biết đầy đủ ngữ pháp của hằng chuỗi định dạng, bao gồm các quy cách định dạng kiểu `{value:04}`.

## Thêm một kiểu tinh chỉnh {#adding-a-refinement-type}

Kiểu tinh chỉnh gắn một vị từ vào một kiểu dữ liệu. Mọi giá trị đều phải thỏa mãn vị từ đó — được kiểm tra ngay tại thời điểm biên dịch.

Cập nhật `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` là một kiểu `Text` bị ràng buộc bởi một vị từ tinh chỉnh, còn `name` bị chặn ở mức `self.len() <= 50`. Việc chặn độ dài tham số đầu vào chính là yếu tố giúp hợp đồng trả về có thể chứng minh được: với một giá trị `Text` không bị chặn tùy ý, `"Hello, " + name + "!"` có thể vượt quá 100 byte và không bộ giải nào chứng minh được `Greeting`. Với `name.len() <= 50`, mọi giá trị trả về đều có độ dài từ 8 đến 58, do đó `!self.is_empty() && self.len() < 100` luôn đúng.

Khi một biểu thức tinh chỉnh nằm trong mảnh quyết định được (decidable fragment) của bộ giải, backend SMT sẽ giải trừ nghĩa vụ chứng minh ở pha tĩnh và **không phát sinh bất kỳ kiểm tra khi chạy nào**. Dưới hồ sơ `application`, mọi kiểm tra mà bộ giải không thể giải trừ tĩnh sẽ chuyển về kiểm tra khẳng định khi chạy.

## Quan sát trình biên dịch từ chối kiểu tinh chỉnh bất khả thi {#seeing-the-compiler-reject-an-impossible-refinement}

Dùng `verum verify` để giải trừ các nghĩa vụ tinh chỉnh thông qua backend SMT. Hãy thử một kiểu tinh chỉnh mà trình biên dịch có thể bác bỏ rõ ràng:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // LỖI BIÊN DỊCH: 0 không thỏa mãn {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` trong hồ sơ `application` sẽ chuyển về kiểm tra khi chạy đối với các kiểu tinh chỉnh mà bộ kiểm tra tĩnh không thể xử lý. Điểm vào riêng biệt `verum verify` chạy đường ống SMT chuyên dụng — được điều tuyến qua `verum_smt::SmtBackendSwitcher`, thành phần chọn một bộ điều hợp hoặc một danh mục bộ giải dựa trên tổ hợp lý thuyết của vị từ. Các kiểu tinh chỉnh được bộ giải chứng minh sẽ bị xóa bỏ khi chạy; những kiểu mà bộ giải không thể giải trừ sẽ rơi về kiểm tra khẳng định khi chạy dưới hồ sơ `application`.

Đối với các kiểu tinh chỉnh trên đầu vào không bị chặn (chẳng hạn chặn trên độ dài của một chuỗi f-string tạo từ tham số `Text` tùy ý), khả năng của SMT phụ thuộc vào việc vị từ đó có nằm trong mảnh quyết định được của bộ giải đã chọn hay không. Xem
[verification/gradual-verification](/vi/docs/verification/gradual-verification)
để biết đầy đủ ma trận quyết định.

## Thêm một bài kiểm thử {#adding-a-test}

`verum new` đã tạo sẵn `tests/main_test.vr` với hai bài kiểm thử khởi đầu
(`test_example`, `test_semantic_types`) — chúng sẽ chạy cùng với các bài kiểm thử bạn thêm ngay bây giờ, nên đừng ngạc nhiên khi thấy bốn bài kiểm thử thay vì hai. Hãy tạo `tests/greet_test.vr`. Một tệp kiểm thử không cần câu lệnh `mount` cho chính cog mà nó thuộc về; `greet` đã nằm sẵn trong tầm vực vì bài kiểm thử là một phần của cùng cog đó:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Chạy kiểm thử:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` biên dịch và chạy từng bài kiểm thử dưới dạng tệp nhị phân gốc — thể hiện qua `tier=aot` ở dòng tiêu đề — vì vậy lần chạy đầu tiên sẽ mất thời gian biên dịch AOT cho từng bài kiểm thử. Thời lượng chạy được lược bỏ ở đây vì chúng bị chi phối bởi quá trình biên dịch đó và cấu hình máy của bạn.

:::note{title="Tại sao dùng `let result: Text` trong bài kiểm thử thứ hai"}

`greet` trả về `Greeting`, một kiểu tinh chỉnh của `Text`. Việc gọi `.contains` trên giá trị đó đi qua cơ chế điều phối phương thức AOT, vốn hiện tại làm mất thông tin kiểu nền và dừng đột ngột — `verum test` chạy ở `tier=aot` theo mặc định, nên bài kiểm thử sẽ thất bại ở đó trong khi vẫn qua được dưới trình thông dịch. Việc gắn kiểu qua kiểu nền `Text` giúp tránh vấn đề này. `.len()` và `.is_empty()` trên cùng giá trị không bị ảnh hưởng, đó là lý do bài kiểm thử đầu tiên không cần chú thích kiểu.

:::

`@test` đánh dấu một hàm là bài kiểm thử. Các bài kiểm thử mặc định chạy song song;
xem [tooling/cli](/vi/docs/tooling/cli) để biết cách lọc kiểm thử và các tùy chọn khác.

## Những gì bạn vừa thực hiện {#what-you-just-did}

Bạn đã:

- Tạo một dự án bằng `verum new`.
- Gọi hàm dựng sẵn của trình biên dịch `print` (không đòi hỏi mệnh đề `using [...]`) và thấy cách các phụ thuộc thời gian chạy như `FileSystem`, `Logger`, hay một ngữ cảnh `IO` tùy chỉnh được khai báo tường minh bằng `using [...]` khi hàm cần tới chúng.
- Viết một hàm được kiểm tra bằng kiểu tinh chỉnh với đầu vào bị chặn để bất biến trả về có thể chứng minh được.
- Quan sát `verum verify` từ chối một kiểu tinh chỉnh không thể thỏa mãn bằng một lỗi tại thời điểm biên dịch.
- Viết và chạy các bài kiểm thử.

Đó chính là toàn bộ nhịp làm việc hằng ngày với Verum. Mọi chương trình đều:

1. Giữ các hàm dựng sẵn như `print` gọn nhẹ trong khi khai báo tường minh các phụ thuộc thời gian chạy bên ngoài bằng ngữ cảnh `using [...]` (tách biệt với các thuộc tính tính toán suy luận tại thời điểm biên dịch như `IO` hay `Pure`).
2. Gắn các bất biến vào kiểu dữ liệu (kiểu tinh chỉnh) và vào hàm (`requires` / `ensures`).
3. Để trình biên dịch kiểm chứng những gì bộ kiểm tra tĩnh chứng minh được; SMT giải trừ phần còn lại.
4. Chỉ lùi về kiểm tra khẳng định khi chạy ở những nơi chưa có chứng minh.

## Tiếp theo {#next}

- **[Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model)** —
  bảng đối chiếu cú pháp song song từ Rust, TypeScript, Go và C++ cùng năm thay đổi mô hình cốt lõi.
- **[Chuyến tham quan ngôn ngữ](/vi/docs/getting-started/tour)** — phần còn lại của ngôn ngữ trong mười phút.
- **[Cấu trúc dự án](/vi/docs/getting-started/project-structure)** —
  `verum.toml`, mô-đun, gói cog, bố cục không gian làm việc.
- **[Hướng dẫn xây dựng công cụ CLI định kiểu](/vi/docs/tutorials/cli-tool)** — xây dựng một chương trình thực tế nhỏ từ đầu (30 phút).
- **[Nguyên lý kỹ thuật](/vi/docs/foundations/principles)** — mười nguyên lý kỹ thuật định hình mọi quyết định của Verum.
