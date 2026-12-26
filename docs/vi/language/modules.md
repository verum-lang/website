---
sidebar_position: 13
title: Mô-đun
description: "Tài liệu Verum: Mô-đun."
locale: "vi"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/vi/docs/language/modules"
---

# Mô-đun {#modules}

Theo mặc định, đường dẫn mô-đun của Verum tuân theo cấu trúc thư mục: mỗi tệp `.vr` là một mô-đun;
mỗi thư mục chứa `mod.vr` là một mô-đun; việc nhập được khai báo tường minh
bằng `mount`.

## Tệp = mô-đun {#file-module}

```
src/
├── main.vr           // mô-đun `my_cog.main` (điểm vào ứng dụng)
├── lib.vr            // mô-đun `my_cog.lib`
├── util.vr           // mô-đun `my_cog.util`
├── http/
│   ├── mod.vr        // mô-đun `my_cog.http`
│   ├── client.vr     // mô-đun `my_cog.http.client`
│   └── server.vr     // mô-đun `my_cog.http.server`
```

Tên cog trong tệp kê khai (manifest) cung cấp tiền tố không gian tên. Dấu gạch nối trở thành
dấu gạch dưới. Mỗi tệp đóng góp phần tên gốc của nó trừ khi có tên `mod.vr`, trong
trường hợp đó thư mục bao quanh cung cấp đường dẫn mô-đun. Hàm điểm vào
được kiểm tra trong mô-đun của chính tệp chứa nó, với cùng các quy tắc phạm vi hiển thị
như các mô-đun anh em. [Thực hành qua ví dụ gồm hai tệp](/vi/docs/getting-started/project-structure#mounting-modules).

Chỉ định nghĩa mô-đun `my_cog.http` trong một trong hai tệp `src/http.vr` hoặc `src/http/mod.vr`. Nếu cả hai tệp đều định nghĩa mô-đun này, `verum check` và `verum run` sẽ báo lỗi `E_MODULE_PATH_COLLISION` và dừng lại. Hãy giữ lại một định nghĩa hoặc chuyển định nghĩa còn lại sang một đường dẫn mô-đun khác.

Một khai báo `module` tường minh và đầy đủ định danh sẽ cung cấp không gian tên được khai báo
của tệp đó. Tệp điểm vào sử dụng định danh này một cách nhất quán cho việc nhập và
tính nhất quán của giao thức. Nó không thể thay thế một nguồn khác đã được nạp dưới
cùng định danh mô-đun đã khai báo.

Việc kiểm tra kiểu mã nguồn áp dụng cùng một bộ quy tắc cho cả mã thư viện chuẩn và mã
dự án. Đặt một tệp dưới `core/`, kể cả trong thư mục có `mod.vr`,
không làm triệt tiêu lỗi kiểu hay chấp nhận các phương thức và trường chưa được phân giải.
Các phần phụ thuộc phải phân giải được về khai báo của chúng trước khi nơi sử dụng có thể được
kiểm tra. Việc kiểm tra thành công một tệp nguồn đơn lẻ không chứng minh rằng toàn bộ
kho lưu trữ thư viện đã được xây dựng và xác thực.

## `mount` — nhập {#mount-import}

Lệnh `mount` có tên chọn các khai báo từ một mô-đun. Trong một cog tên
`my-project`, `mount my_project.model.{read};` giúp hàm `read` của model
khả dụng tại bên gọi. Việc mount một hàm cũng bảo toàn các
kiểu trong chữ ký của nó. Các kiểu đó được phân giải trong tệp khai báo
hàm, bao gồm cả thông qua các lệnh mount của chính tệp đó. Một kiểu cùng tên ở
bên gọi không thể thay thế cho kiểu trả về.

Các mô-đun người dùng nhận một lệnh ngầm định riêng tư `mount core.prelude.*;`. Lệnh này cung cấp
các tên như `Result` trong cả tệp điểm vào và các mô-đun dự án được nhập
mà không tái xuất chúng. Để tắt lệnh mount ngầm định cho một tệp, đặt
`@no_implicit_prelude` trực tiếp lên phần đầu mô-đun của tệp đó:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Các lệnh mount tường minh vẫn có hiệu lực trong mô-đun đó. Đối với các mục thư viện khác, hãy mount
khai báo từ mô-đun sở hữu nó. Một biểu thức đại diện như `mount core.*;`
yêu cầu xuất toàn bộ gốc thư viện và có thể làm tăng đáng kể
khối lượng biên dịch.

Trình kiểm tra được đóng gói cũng có thể phân giải một số hằng số công khai trong kho lưu trữ bên ngoài
prelude. Ví dụ, `fn main() { print(WAL_MAGIC_LE); }` vẫn kiểm tra hợp lệ mà không cần
mount. Hãy dùng mount có tên khi phần phụ thuộc cần được tường minh. Chỉ nhìn vào
danh sách mount của tệp có thể bỏ sót các tên môi trường xung quanh này.

## Phạm vi hiển thị {#visibility}

Các hằng số liên kết định nghĩa trong mã nguồn giữ nguyên kiểu khai báo và phạm vi hiển thị của chúng
qua các lần nhập và ràng buộc đổi tên. Nhập một kiểu không làm lộ các hằng số riêng tư
của nó. Một giá trị cục bộ trùng tên với một kiểu sẽ được ưu tiên;
truy cập thành viên khi đó dùng giá trị đó thay vì hàm tạo kiểu.

Mỗi [trường của bản ghi](/vi/docs/language/types#field-visibility) có phạm vi hiển thị riêng. Một
bí danh kiểu hoặc bí danh mô-đun và một giá trị trả về từ hàm tạo (factory) vẫn giữ nguyên quyền truy cập
trường ban đầu. Trình biên dịch phân giải đường dẫn tương đối trong `pub(in path)` từ
mô-đun khai báo.

Các bổ từ phạm vi hiển thị áp dụng cho từng khai báo riêng lẻ. `public` và `pub`
là hai cách viết tương đương; một khai báo không đánh dấu là riêng tư. Văn phạm cũng
chấp nhận các dạng công khai có giới hạn, `internal`, `protected` và `private` tường minh.

Trình kiểm tra truy cập mô-đun hiện tại áp dụng các quy tắc sau khi một mục được xuất
đi tới nó:

| Bổ từ | Quy tắc trong trình kiểm tra truy cập mô-đun |
|-------|-----------------------------------------------|
| (không có) hoặc `private` | Chỉ trong mô-đun định nghĩa. |
| `pub(super)` | Chỉ mô-đun cha trực tiếp; không cấp quyền truy cập cho mô-đun anh em hoặc các cấp tổ tiên xa hơn. |
| `pub(in path)` | Mô-đun được chỉ định và cây con của nó. |
| `pub(cog)` | Các mô-đun trong cùng một cog. |
| `public` hoặc `pub` | Mọi mô-đun. |
| `internal` | Chỉ trong mô-đun định nghĩa ở bản cài đặt hiện tại. |
| `protected` | Chỉ trong mô-đun định nghĩa ở bản cài đặt hiện tại. |

**Giới hạn cài đặt:** `internal` được phân tích cú pháp như một bổ từ riêng biệt,
không phải bí danh của `pub(cog)`. Mặc dù nó diễn đạt ý định hiển thị trong nội bộ
cog, trình kiểm tra mô-đun không cấp cho nó quyền truy cập giống `pub(cog)`.
Tương tự,
`protected` không cấp quyền truy cập cho các mô-đun con hoặc các kiểu cài đặt giao thức thông qua
bước kiểm tra này. Xem
[trình phân tích cú pháp phạm vi hiển thị](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[mô hình khai báo](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
và [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="Phạm vi hiển thị khi nhập không đồng nhất giữa các nhánh trình biên dịch"}

Quá trình trích xuất xuất khẩu mã nguồn thông thường bảo toàn các khai báo bị hạn chế và chính sách
truy cập của chúng. Lệnh nhập có tên và nhập đại diện trực tiếp áp dụng các chính sách đó
cho mô-đun nhập: một hàm trợ giúp `public(cog)` khả dụng bên trong cog của nó và
vẫn không thể truy cập từ một cog khác. Nhập một hàm công khai không
đưa các hàm riêng tư của mô-đun đó vào phạm vi tên trần của bên gọi.

Các thư viện đã biên dịch cũng giữ nguyên phạm vi đã khai báo của các kiểu danh nghĩa và bí danh
kiểu. Một mô-đun anh em dưới `core` có thể gọi tên một kiểu `public(in core)` bằng đường dẫn
đầy đủ định danh của nó hoặc mount nó dưới một bí danh cục bộ. Một mô-đun bên ngoài `core`
sẽ nhận lỗi phạm vi hiển thị hoặc lỗi nhập cho cả hai cách viết.

Trình biên dịch sử dụng cơ chế trích xuất bảo toàn khai báo này cho các phần phụ thuộc cog mã nguồn
và đăng ký mô-đun liên tệp. Một nhánh nạp tệp dự án riêng biệt lại đưa
các khai báo vốn không công khai vào bảng xuất khẩu dưới dạng công khai. Do đó,
việc một lệnh nhập được chấp nhận qua một nhánh không chứng minh rằng các hàm trợ giúp riêng tư
vẫn được ẩn qua mọi nhánh biên dịch. Đây là các giới hạn cài đặt hiện tại.

Các ranh giới liên quan gồm
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[nạp phần phụ thuộc và tệp dự án](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
và [đăng ký liên tệp](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Ngoài ra còn có một cơ chế dự phòng phân giải tên riêng biệt trong
[bộ sinh mã](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
một tra cứu định danh đầy đủ thất bại có thể liên kết sang một tên trần thay thế. Cảnh báo `[mount-fallback]`
xác định nhánh đó. Một lời gọi thành công đi qua nhánh này không phải là bằng chứng
cho thấy đường dẫn mô-đun đã viết hoặc phạm vi hiển thị của nó đã được tuân thủ.

:::

## Tính nhất quán của giao thức {#protocol-coherence}

Với mọi `implement P for T`, ít nhất một trong hai thành phần `P` hoặc `T` phải được định nghĩa
trong cog cung cấp phần cài đặt đó. Đây là **quy tắc mồ côi (orphan rule)**.
Nếu không có quy tắc này, hai cog đều có thể cung cấp một `implement Display for
ThirdPartyType`, và người dùng ở hạ lưu sẽ gặp mơ hồ về việc phải gọi
thể hiện nào.

`CoherenceChecker` của Verum kiểm tra bốn đảm bảo tại thời điểm biên dịch theo cấu hình
`[protocols].coherence` (mặc định là `strict`, ngoài ra có `lenient` và
`unchecked`):

1. **Mồ côi (Orphan)** — quy tắc đồng vị trí `P`/`T` nêu trên. Hiện tại, một
   cài đặt mồ côi không chồng lấn báo một cảnh báo `[coherence]`
   thay vì làm thất bại quá trình biên dịch.
2. **Phát hiện chồng lấn** — hai khối cài đặt có thể áp dụng cho cùng một
   kiểu cụ thể mà không có `@specialize` sẽ bị từ chối với `error<E405>`
   trong chế độ `strict` mặc định (và được hạ xuống cảnh báo trong
   `lenient`).
3. **Kiểm tra chuyên biệt hóa** — một `implement<T: A> P for List<T>`
   và một dạng cụ thể hơn `implement<T: A + B> P for List<T>` tạo thành một
   hệ phân cấp có căn cứ tốt; các cấu trúc kim cương sẽ bị gắn cờ.
4. **Phát hiện xung đột liên cog** — khi hai cog phụ thuộc cùng
   cung cấp các phần cài đặt, trình liên kết sẽ gắn cờ xung đột thay vì âm thầm
   chọn một.

Nếu bạn cần mở rộng một kiểu ngoại lai bằng một giao thức ngoại lai, hãy bọc
kiểu đó trong một kiểu mới (newtype):

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Tái xuất {#re-exports}

```verum
public mount .self.internal.Tool;    // đưa `Tool` thành một phần API của mô-đun này
public mount .self.util.*;            // tái xuất toàn bộ các mục công khai từ `util`
```

Tái xuất cho phép bạn xây dựng một API công khai phẳng từ một cấu trúc nội bộ
sâu hơn.

Một lệnh tái xuất giữ nguyên định danh kiểu danh nghĩa ban đầu, bao gồm cả các tham số
tổng quát của nó. Trong quá trình biên dịch mã nguồn VBC (mã byte Verum), một mount không gian tên hoặc bí danh không gian tên
có thể định danh một kiểu được lộ qua API công khai đó. Đổi tên lệnh nhập
không làm thay đổi kiểu hoặc biến một khai báo riêng tư thành công khai. Một kiểu được xuất bị thiếu hoặc
mơ hồ sẽ bị từ chối ngay cả khi một mô-đun khác khai báo cùng
tên ngắn đó. Siêu dữ liệu thư viện bảo toàn mô-đun khai báo chuẩn qua
các lệnh nhập có tên, nhập đại diện và chuỗi tái xuất. Việc nạp lại một khai báo
sử dụng các ràng buộc đó thay vì phân giải tên kiểu của nó ở bên gọi. Một
tái xuất tường minh chưa phân giải được không thể bị thay thế bởi một kiểu cùng tên từ một
lệnh nhập đại diện thứ hai. Các giới hạn phạm vi hiển thị theo trình nạp nêu trên vẫn
áp dụng.

Một biểu thức đại diện (glob) — dù được mount hay tái xuất — mang theo các kiểu,
giao thức, hằng số và hàm tự do công khai của đích:

* `mount core.prelude.*` rồi `range(0, 5)` — hoạt động;
* `mount core.base.iterator.*` rồi `range(0, 5)` — hoạt động;
* `mount core.text.format.*` rồi `println_empty()` — hoạt động.

Các giới hạn phạm vi hiển thị theo trình nạp được ghi nhận ở trên vẫn áp dụng.

## Dùng một tên mà không cần mount {#using-a-name-without-mounting-it}

Một đường dẫn đầy đủ định danh là một biểu thức, nên có thể dùng một tên một lần
mà hoàn toàn không cần đưa nó vào phạm vi:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Đây là cùng một cơ chế phân giải mà `mount` thực hiện, chạy cho đúng một
lần xuất hiện đó: mô-đun được nạp và mục được phân giải y hệt như khi
mount, nhưng tên ngắn **không** được giữ lại trong phạm vi sau đó. Viết
`core.a.b.NAME` một lần không làm `NAME` hiển thị ở dòng tiếp theo — để làm
vậy, hãy mount nó.

Hãy ưu tiên `mount` khi một tên được dùng nhiều hơn một lần; dạng đầy đủ định danh
phát huy tác dụng ở những nơi mà một tham chiếu đơn lẻ sẽ ép buộc một lệnh nhập
trông như một phần phụ thuộc mà tệp thực chất không có.

Cả hai cách viết đều nạp cùng các mô-đun và biên dịch với thời gian như nhau, nên
lựa chọn chỉ thuần túy về khả năng đọc hiểu.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // hàm tự do, có trong phạm vi nhờ biểu thức đại diện
    let e: Range<Int> = r;    // kiểu dữ liệu, tương tự
}
```

Các phương thức nội tại (`List.push`) không phải là tên ở cấp mô-đun và không bao giờ được
đưa vào qua mount — chúng được truy cập thông qua đối tượng tiếp nhận (receiver).

## Các mục ở cấp mô-đun {#module-level-items}

Các mục sau hợp lệ ở phạm vi mô-đun:

- `type T is ...` — định nghĩa kiểu.
- `fn ...` — hàm.
- `const X: T = v;` — hằng số.
- `static X: T = v;` — biến tĩnh (yêu cầu `unsafe` đối với `mut`).
- `implement ...` — cài đặt giao thức.
- `module M { ... }` — mô-đun con nội tuyến.
- `extern "C" { ... }` — khai báo FFI.
- `context ...` — định nghĩa ngữ cảnh.
- `mount ...` — nhập.
- `public mount ...` — tái xuất.

## Mô-đun phụ thuộc vòng {#cyclic-modules}

`mount` vòng lặp được phép — trình biên dịch phân giải các chu trình thông qua
suy luận theo thứ tự khai báo và khai triển trì hoãn. Giới hạn thực tế
là các định nghĩa **kiểu** vòng lặp đòi hỏi một mức gián tiếp
(`Heap<T>` hoặc `Shared<T>`) để ngắt chu trình kích thước vô hạn:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Khi một chu trình không thể phân giải, chẩn đoán sẽ kèm theo một danh sách xếp hạng
gồm các **chiến lược phá vỡ (break strategies)** rút ra từ đồ thị phụ thuộc thực tế:

| Chiến lược | Gợi ý của trình biên dịch cho bạn |
|------------|-----------------------------------|
| `ExtractInterface` | Nâng một giao thức dùng chung lên một mô-đun mới mà cả hai phía cùng phụ thuộc. |
| `InvertDependency` | Truyền vào một callback hoặc provider thay vì nhập trực tiếp. |
| `LazyInit` | Trì hoãn khởi tạo sang một hàm trợ giúp khi dùng lần đầu. |
| `MergeModules` | Gộp hai mô-đun gắn kết chặt chẽ thành một. |
| `MoveItems` | Di dời các mục gây lỗi để phá vỡ cạnh phụ thuộc. |
| `RuntimeDependency` | Chấp nhận chu trình bằng điều phối lúc chạy (dyn / `@injectable`). |

Các chiến lược được xếp hạng từ 1–4 theo mức độ phức tạp tái cấu trúc (`MoveItems` là 1;
`LazyInit` và `MergeModules` là 2; `ExtractInterface` và
`InvertDependency` là 3; `RuntimeDependency` là 4) để bạn có thể chọn
phương án ít tốn kém nhất phù hợp với mình.

## Mô-đun có điều kiện {#conditional-modules}

Các mô-đun có thể được kiểm soát bởi thuộc tính `@cfg`; trình nạp bỏ qua các
mô-đun có vị từ đánh giá là sai và không phân tích cú pháp chúng
chút nào, giúp giữ đồ thị phụ thuộc tối giản.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Dùng tính năng này cho các backend tùy chọn, mã đặc thù nền tảng và
các cài đặt theo tầng thực thi (runtime-tier) mà không gây nhiễu kiểu IFDEF.

## Hồ sơ ngôn ngữ {#language-profiles}

Mỗi cog chọn một **hồ sơ (profile)** ràng buộc các tính năng ngôn ngữ và
mặc định kiểm chứng nào được áp dụng. Hồ sơ được khai báo dưới `[language]`
trong `Verum.toml` (cũng chấp nhận dạng viết thường cũ `verum.toml`) và
lan truyền tới mọi mô-đun của cog.

| Hồ sơ | `unsafe` | Mặc định kiểm chứng | Đích điển hình |
|-------|----------|---------------------|----------------|
| `application` | bị cấm theo mặc định | kiểm tra lúc chạy + kiểu tinh chỉnh | dịch vụ, công cụ CLI, ứng dụng |
| `systems` | được phép | kiểm tra lúc chạy + kiểu tinh chỉnh | bộ cấp phát, trình điều khiển, engine |
| `research` | bị cấm theo mặc định | bật kiểm chứng hình thức | kiểu phụ thuộc, mã nặng về chứng minh (`cubical`, `hott`) |

Các đích bare-metal và không runtime được cấu hình riêng thông qua
các thiết lập đích/runtime và thuộc tính biên dịch có điều kiện như
`@cfg(runtime = "embedded")`, thay vì là một giá trị hồ sơ `[language]`
thứ tư.

## Nạp tăng dần và song song {#incremental-and-parallel-loading}

Trình nạp mô-đun lưu đệm (cache) các mã nguồn đã phân tích cú pháp; bộ phân tích của trình biên dịch theo dõi riêng
các phần phụ thuộc mô-đun và mã băm của từng mục. Việc biên dịch thư viện chuẩn có thể kiểm tra
các mô-đun nguồn độc lập bằng một nhóm worker giới hạn, được chọn qua
`verum stdlib precompile --threads N`. Mọi mã nguồn được chọn đều phải vượt qua trước khi
phát sinh kho lưu trữ, và các chẩn đoán cuối cùng giữ nguyên thứ tự mã nguồn.

Đây là các giai đoạn tách biệt: nạp song song không ngụ ý việc thực thi song song
mọi lượt biên dịch hay một mức tăng tốc cố định. Xem
[biên dịch tăng dần](/vi/docs/architecture/incremental-compilation) để biết các ranh giới
bộ nhớ đệm, điều khiển worker và phân tích hiệu năng.

## Quyền riêng tư áp dụng theo mục, không theo tệp {#privacy-is-by-item-not-by-file}

`public` đánh dấu API xuất khẩu dự kiến của một khai báo. Mô-đun cũng phải
phân giải được và mục phải đi tới bảng xuất khẩu của nó. Xem phần
[giới hạn phạm vi hiển thị](#visibility) để biết những khác biệt hiện tại giữa
nhập từ mã nguồn và nạp tệp dự án; chỉ riêng một bổ từ không đảm bảo
rằng mọi đường dẫn truy cập định danh đầy đủ đều thực thi cùng một ranh giới.

## `cog` — gói phần mềm {#cog-the-package}

Cog là đơn vị phân phối. Các cog được mô tả trong `Verum.toml`
(cũng chấp nhận dạng viết thường cũ `verum.toml`); xem
**[Gói Cog](/vi/docs/tooling/cog-packages)** và
**[Tham chiếu verum.toml](/vi/docs/reference/verum-toml)**.

Trong một đường dẫn định danh đầy đủ, `cog` bắt đầu tại gốc của gói hiện tại.
Ví dụ, `cog.api` gọi tên mục `api` của gói đó. Một `cog` đứng trần trong biểu thức
giá trị sẽ đọc ràng buộc cục bộ mang tên đó, vì vậy `&cog` mượn nó.
Sự phân biệt tương tự áp dụng cho `super` đứng trần và một đường dẫn bắt đầu từ
mô-đun cha, chẳng hạn như `super.api`.

## Tên mô-đun dành riêng {#reserved-module-names}

- `core` — thư viện chuẩn tích hợp sẵn.
- `std` — bí danh của `core` tại thời điểm biên dịch.
- `meta` — thư viện chuẩn thời điểm biên dịch.
- `intrinsics` — các hàm nội tại (intrinsics) của trình biên dịch.

Những tên này không thể bị che khuất (shadow).

## Cảnh báo che khuất và ngừng sử dụng {#shadowing-and-deprecation-warnings}

| Mã | Ý nghĩa |
|----|---------|
| W001 | `PreludeShadowing` — một khai báo cục bộ che khuất một mục cùng tên trong prelude |
| W002 | `UnusedImport` — lệnh nhập không đưa gì vào sử dụng |
| W003 | `GlobImportShadowing` — cùng một tên đi vào từ hai lệnh mount đại diện |
| W004 | `DeprecatedItem` — mục được nhập có gắn `@deprecated` |
| W005 | `SelfShadowing` — một định nghĩa che khuất một định nghĩa cùng tên ở phạm vi ngoài |
| W006 | `ModuleNameCollision` — một tên mô-đun được khai báo bởi cả tệp và dạng nội tuyến |

Mỗi mã có thể được tắt riêng lẻ bằng `@allow(W0NN)` trên
mô-đun hoặc mục vi phạm.

## Xem thêm {#see-also}

- **[Công cụ → gói cog](/vi/docs/tooling/cog-packages)** — cách
  các mô-đun ánh xạ lên đơn vị phân phối.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** — khai báo
  hồ sơ, cổng tính năng, cú pháp phần phụ thuộc.
- **[Kiến trúc → biên dịch tăng dần](/vi/docs/architecture/incremental-compilation)**
  — cơ chế bộ nhớ đệm và nạp song song.
- **[Sổ tay → thêm kiểm chứng](/vi/docs/cookbook/adding-verification)**
  — hợp đồng tinh chỉnh liên mô-đun.
