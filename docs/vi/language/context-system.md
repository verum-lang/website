---
sidebar_position: 14
title: Hệ thống ngữ cảnh
description: "Tài liệu Verum: Hệ thống ngữ cảnh."
locale: "vi"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/vi/docs/language/context-system"
---

# Hệ thống ngữ cảnh {#context-system}

Hệ thống ngữ cảnh thay thế trạng thái môi trường ngầm — biến toàn cục, biến cục bộ luồng (thread-local),
singleton, tiêm phụ thuộc "ma thuật" — bằng các quyền năng (capability) có kiểu và được khai báo
tường minh.

## Hai cấp độ {#two-levels}

Verum cung cấp hai cơ chế DI bổ trợ cho nhau.

:::info{title="Những ngữ cảnh nào đã tồn tại sẵn"}
Một ngữ cảnh phải được **khai báo** trước khi `using [...]` chấp nhận nó —
nếu không sẽ báo lỗi `error<E605>: undefined context`.

Mười ngữ cảnh bạn sẽ thường dùng trong mã thông thường là `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(tất cả nằm trong `core/context/standard.vr`) và `Random`
(`core/context/random.vr`). Xem
[stdlib → context](/vi/docs/stdlib/context#the-10-standard-contexts).

**Các ngữ cảnh khác cũng có sẵn.** Liệt kê khai báo của chúng bằng lệnh:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Có ba mươi bốn khai báo trải trên mười tệp. Bên cạnh mười ngữ cảnh thực thi
chuẩn (bao gồm `context type Logger is protocol` trong
`core/base/log.vr` song hành cùng `context Logger` trong
`core/context/standard.vr`): mười bốn ngữ cảnh thời điểm biên dịch trong
`core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`,
`Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`,
`BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`,
`SourceMap` — ba ngữ cảnh cho vi phân tự động (`AutodiffContext`, `GradientTape`,
`GradientAccumulation`), hai ngữ cảnh cho tác vụ phân tán (`RdmaContext`,
`Supervision`), cộng thêm `PrecisionMode`, `ComputeDevice`,
`AllocationContext`, và `Benchmark`. Chỉ khai báo ngữ cảnh riêng sau khi đã
kiểm tra danh sách đó.

Mọi cái tên khác bạn bắt gặp trong các trang này — `IO`, `Http`, `Store`,
`Network` và các tên tương tự — là một ngữ cảnh mà **ví dụ tự khai báo cho
chính nó**. Chúng mang tính minh họa chứ không được cung cấp sẵn: viết `using [Http]`
mà không có `context Http { ... }` trong phạm vi sẽ báo lỗi. Khai báo một ngữ cảnh
chỉ mất một dòng:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Cũng lưu ý rằng `IO` là một tên ngữ cảnh trong các ví dụ này, không phải
thuộc tính tính toán `IO`. Các thuộc tính (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) do trình biên dịch suy luận và không bao giờ xuất hiện trong
mệnh đề `using`.
:::

### Cấp độ 1: `@injectable` tĩnh {#level-1-static-injectable}

Tiêm phụ thuộc tại thời điểm biên dịch với chi phí thực thi bằng không.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

Biểu thức `inject Logger` được phân giải tại thời điểm biên dịch. Trình
biên dịch duyệt đồ thị bộ tiêm, ghép nối các thực thể singleton /
request / transient theo phạm vi, và trao cho `process` tham chiếu
`&Logger` đã được dựng sẵn.

### Cấp độ 2: `provide` / `using` động {#level-2-dynamic-provide-using}

Một hàm khai báo các phụ thuộc thời gian chạy của nó bằng `using`. Bên gọi chọn
triển khai bằng `provide`. Đối với một giao thức ngữ cảnh, giá trị được cung cấp
phải triển khai giao thức đó. Một nhà cung cấp tổng quát có thể xác lập điều này
thông qua ràng buộc đã khai báo của nó.

Một ngữ cảnh có thể khai báo một thao tác bằng `unsafe fn`. Việc gọi nó hoặc lấy
nó làm giá trị hàm đòi hỏi một khối `unsafe` hoặc một thân hàm `unsafe`.
Cung cấp ngữ cảnh đó bằng `provide` vẫn giữ nguyên hiệu lực của yêu cầu này.
Các thao tác an toàn trên cùng nhà cung cấp vẫn có thể gọi từ mã an toàn.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Ở đây lời gọi bên trong đọc từ `Mirror`. Khi rời khỏi khối đó, lời gọi tiếp theo
lại đọc từ `Local` bên ngoài. Cung cấp một con số hoặc một kiểu có phương thức
`read` không liên quan sẽ tạo ra lỗi biên dịch tại `provide Store`.

Một ngữ cảnh thường chẳng hạn như `context Storage { fn read(key: Int) -> Int; }`
sử dụng các phương thức có thể truy cập của nhà cung cấp cụ thể. Trình biên dịch kiểm tra
mỗi phương thức bắt buộc đối chiếu với đối số kiểu, quyền hạn bộ nhận (receiver),
kiểu tham số và kết quả, cũng như các phụ thuộc đã khai báo của nhà cung cấp đó.

Các lời gọi thông qua bí danh ngữ cảnh sử dụng những phương thức được chọn tại `provide`. Trong
ví dụ này, `lookup()` trả về `12` trước khối bên trong, `22` bên trong khối đó và
`12` trở lại sau khối đó. `scoped_reads()` trả về `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Một nhà cung cấp có thể là một thể hiện cụ thể của một kiểu tổng quát. Một phương thức
tự giới thiệu tham số kiểu riêng của nó, chẳng hạn như `echo<T>(value: T) -> T`, có thể
vượt qua bước kiểm tra mã nguồn nhưng thất bại ở bước xác thực mã byte khi được cài đặt vào một ngữ cảnh thường.

Các nhà cung cấp có phạm vi từ vựng (lexical scope). `provide Context = value;` tồn tại cho đến
cuối khối bao quanh; `provide Context = value in { ... }` chỉ tồn tại
trong phần thân đó. Một nhà cung cấp lồng nhau sẽ che khuất giá trị bên ngoài, và giá trị ngoài
được khôi phục khi thoát ra, kể cả khi thoát sớm bằng `return`. Các nhà cung cấp trùng lặp trong
cùng một phạm vi và tên ngữ cảnh chưa khai báo đều bị từ chối.

Một hàm có tên lồng nhau tự khai báo các phụ thuộc của riêng nó bằng `using [...]`
hoặc tự cài đặt nhà cung cấp bên trong thân hàm. Một nhà cung cấp đang hoạt động tại nơi
hàm đó được khai báo không trở thành một phần trong giao ước của nó. Các lời gọi sử dụng
nhà cung cấp đang hoạt động tại vị trí gọi.

## Lựa chọn giữa hai cơ chế {#choosing-between-the-two}

| Dùng `@injectable` tĩnh | Dùng `provide`/`using` động |
|--------------------------|------------------------------|
| Backend singleton / đã biết rõ | Theo phạm vi yêu cầu hoặc chọn lúc chạy |
| Yêu cầu chi phí bằng không | Chấp nhận liên kết muộn linh hoạt |
| Giao thức chỉ có một thực thể hợp lý | Giao thức có nhiều thực thể khả dụng |

Bạn có thể kết hợp cả hai. Ngữ cảnh `Database` có thể được cung cấp động
theo từng yêu cầu; ngữ cảnh `Metrics` có thể là một singleton thời điểm biên dịch.

## Cú pháp mệnh đề ngữ cảnh {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // các ngữ cảnh bắt buộc
fn f_neg() using [A, !Network] { /* ... */ }       // bắt buộc A, cấm Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // có điều kiện
fn f_tr()  using [A.readonly()] { /* ... */ }      // quyền năng được biến đổi
fn f_als() using [A as primary] { /* ... */ }      // đặt bí danh
fn f_nam() using [db: Database] { /* ... */ }      // đặt tên (gắn kết định danh)
```

Văn phạm đầy đủ cho phép năm loại mục trong một danh sách ngữ cảnh:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Ngữ cảnh phủ định {#negative-contexts}

`!Ctx` có nghĩa là "hàm này không được dùng `Ctx`, và bất kỳ thứ gì
nó gọi cũng không được dùng." Một hàm khai báo `using [!Ctx]` và gọi
một hàm khác có mệnh đề `using` chứa `Ctx` sẽ vi phạm giao ước, và trình
biên dịch báo như sau:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Trình biên dịch xử lý điều đó như thế nào"}
Đó là một **lỗi**, và quá trình dựng sẽ thất bại. `[context] unresolved_policy`
trong `Verum.toml` (hoặc `verum.toml` viết thường kiểu cũ) điều khiển mức độ nghiêm trọng:

| `unresolved_policy` | mã thoát | chẩn đoán | thông báo |
|---|---|---|---|
| vắng mặt (mặc định) | khác 0 | error | hiển thị |
| `"error"` | khác 0 | error | hiển thị |
| `"warn"` | 0 | warning | hiển thị |
| `"allow"` | 0 | none | im lặng |

Phần loại trừ cũng phải nêu tên một ngữ cảnh có thật: `using [!Databse]` là
`error<E605>: undefined context`, chứ không phải một thao tác rỗng im lặng, nhờ đó một lỗi chính tả
không thể bị hiểu nhầm thành một bảo đảm.
:::

Các ngữ cảnh phủ định loại trừ các ngữ cảnh thời gian chạy đã khai báo (chẳng
hạn `Network` hoặc `Database`); chúng **không** thay thế cho tính thuần khiết
tại thời điểm biên dịch. Hãy đánh dấu các hàm không có tác dụng phụ bằng
`pure fn` (một thuộc tính tính toán tại thời điểm biên dịch), và sử dụng các
nhóm ngữ cảnh phủ định để cấm những phụ thuộc thời gian chạy được tiêm cụ thể:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Nhóm ngữ cảnh {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Nhóm chỉ đơn giản là các danh sách có tên. Chúng có thể kết hợp với nhau.

### Ngữ cảnh biến đổi {#transformed-contexts}

Một mục `using` có thể gọi các phương thức trên ngữ cảnh, và thân hàm
khi đó sẽ nhìn thấy KẾT QUẢ của các lời gọi đó thay vì ngữ cảnh như được
cung cấp ban đầu:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Mỗi đoạn là một phương thức thông thường trên ngữ cảnh, và đó chính xác
là cách nó được hạ bậc: trình biên dịch lấy ngữ cảnh đã được cung cấp,
gọi phương thức được đặt tên trên nó, và cài đặt kết quả làm ngữ cảnh
cho phần thân. Các đoạn nối chuỗi từ trái sang phải:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Không có danh sách cố định các tên phép biến đổi — bất cứ thứ gì ngữ cảnh
khai báo đều có thể dùng được. Do đó ý nghĩa của một phép biến đổi hoàn toàn tùy thuộc vào
ngữ cảnh khai báo nó: `readonly()` ở trên trả về một `Store` có phương thức
`write` là thao tác rỗng hoặc hoảng loạn, và ngôn ngữ không cưỡng chế
lời hứa đó thay cho bạn.

:::info{title="Các phương thức ngữ cảnh được kiểm tra tại thời điểm biên dịch"}
Việc gọi một phương thức mà ngữ cảnh không khai báo sẽ bị từ chối tại thời điểm biên dịch
với lỗi `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Ngữ cảnh có tên và bí danh {#named-and-aliased-contexts}

Một yêu cầu viết dưới dạng `Database as db` hoặc `db: Database` gắn kết
tên cục bộ `db`. Các lời gọi qua tên đó sử dụng nhà cung cấp đã đăng ký cho
khai báo ngữ cảnh được chọn.

Hai bí danh của cùng một khai báo trỏ tới cùng một khe lưu trữ thời gian chạy. Để cung cấp
đồng thời các nhà cung cấp độc lập, hãy khai báo một ngữ cảnh cho mỗi vai trò.
Một lệnh `provide` lồng nhau cho cùng một khai báo sẽ tạm thời thay thế
nhà cung cấp của nó và khôi phục gắn kết bên ngoài khi thoát khỏi phạm vi.

### Ngữ cảnh có điều kiện (cờ tính năng) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Bên trong `using [...]`, `cfg.<flag>` là một điều kiện thời điểm biên dịch được
hậu thuẫn bởi mục `[features]` trong `Verum.toml`; bên trong thân hàm, hãy dùng
`@cfg(feature = "...")` (xem
[Thuộc tính → Biên dịch có điều kiện](/vi/docs/language/attributes#conditional-compilation-cfg)).
Biên dịch với `--features analytics_enabled` sẽ bật quyền năng có điều kiện
đó; nếu không có cờ này, ngữ cảnh sẽ không bị yêu cầu và cũng không được phát sinh.

Điều kiện cũng có thể là:

- `identifier` — một hằng số thời điểm biên dịch.
- `cfg.identifier` — một tính năng dựng (build feature).
- `platform.linux`, `platform.windows`, v.v. — nền tảng đích.
- `T: Bound` — một điều kiện ràng buộc kiểu.
- Bất kỳ tổ hợp Boolean nào của các điều kiện trên với `&&`, `||`, `!`, `(…)`.

## Lan truyền qua ranh giới bất đồng bộ {#propagation-across-async-boundaries}

Ngăn xếp ngữ cảnh có tính **cục bộ theo tác vụ (task-local)**. Tác vụ bất đồng bộ và đồng thời có cấu trúc
bảo toàn chúng:

- **`spawn`** nhân bản ngăn xếp ngữ cảnh của tác vụ cha.
- **`.await`** bảo toàn ngăn xếp xuyên qua điểm tạm dừng.
- **`for await`** trong một bộ sinh bảo toàn ngăn xếp theo từng lần `yield`.
- **`nursery`** kế thừa ngăn xếp vào các tác vụ con.
- **`send`/`recv` của kênh** _không_ lan truyền — kênh là ống dẫn dữ liệu,
  không phải ống dẫn quyền năng.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // kế thừa Database + Logger
        primary_flow(req).await
    }
}
```

## Giao thức ngữ cảnh {#context-protocols}

Một `context protocol` vừa là một giao thức (các kiểu dữ liệu triển khai nó) vừa là một
ngữ cảnh (các hàm yêu cầu nó). Vai trò kép này cho phép
`Logger` xuất hiện trong cả `implement Logger for Console {}` lẫn `using
[Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Dạng định nghĩa kiểu tương đương là `context type Clock is protocol { ... };`.
Cả hai dạng đều bảo toàn cùng các tham số tổng quát, kiểu liên kết, ràng buộc
và giao ước phương thức ngữ cảnh. Một bản ghi ngữ cảnh thường không phải là một giao thức và
không thể làm giao thức trong một khai báo `implement`; ngược lại, một giao thức ràng buộc thường
được khai báo không có `context` thì không thể được yêu cầu trong mệnh đề
`using [...]`. Các phương thức của giao thức ngữ cảnh cũng có thể được gắn kết làm giá trị phương thức
cũng như được gọi trực tiếp.

Một lệnh `mount` đổi tên vẫn giữ nguyên danh tính của giao thức đã chọn. Các lời gọi thông qua
gắn kết `using` của nó kiểm tra các kiểu đối số và kết quả đã khai báo, bao gồm bất kỳ
ngữ cảnh bổ sung nào mà phương thức yêu cầu. Việc nhập (import) một kiểu không tự động
nạp (mount) các kiểu hoặc ngữ cảnh được các trường của nó sử dụng; hãy nạp tường minh từng tên bạn sử dụng trong
mã nguồn của chính mình.

## Siêu ngữ cảnh — tấm gương thời điểm biên dịch {#meta-contexts-the-compile-time-mirror}

Hệ thống ngữ cảnh mở rộng sang lập trình thời điểm biên dịch: các hàm `meta fn`
khai báo quyền năng của chúng bằng **cùng cú pháp `using [...]`**
như các hàm thời gian chạy, nhưng các ngữ cảnh này do trình biên dịch cung cấp
và thực thi tại thời điểm biên dịch với chi phí lúc chạy bằng không.

```verum
// Ngữ cảnh thời gian chạy — nhà cung cấp được chỉ rõ tại vị trí gọi
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Siêu ngữ cảnh — nhà cung cấp là trình biên dịch, ngầm định
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Mười bốn ngữ cảnh chuyên biệt cho meta đi kèm với ngôn ngữ: `BuildAssets`,
`TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`,
`CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. Các nhóm tổ hợp như
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` phản chiếu mẫu hình
`using WebRequest = [...]` của ngữ cảnh thời gian chạy. Xem
**[stdlib → meta](/vi/docs/stdlib/meta)** để biết đầy đủ bề mặt API.

## Khi nào ngữ cảnh được xóa bỏ {#where-contexts-are-erased}

Các ngữ cảnh được cung cấp tĩnh (qua `@injectable` với phân giải thời điểm
biên dịch, hoặc `provide` trong một đồ thị lời gọi đơn hình) sẽ được **xóa bỏ hoàn toàn** — mã sinh ra gọi thẳng tới hàm cụ thể.

Các ngữ cảnh được cung cấp động tốn một lần nạp con trỏ từ vùng lưu trữ
cục bộ theo tác vụ (task-local storage) cho mỗi lần truy cập (~5–30 ns).

## Ngữ cảnh *không* phải là gì: một lựa chọn thay thế có chủ đích cho hiệu ứng đại số {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Hệ thống ngữ cảnh của Verum là **tiêm phụ thuộc dựa trên quyền năng (capability-based dependency injection)**,
không phải một hệ thống hiệu ứng đại số. Sự phân biệt này là một lựa chọn thiết kế
có chủ đích, và rất đáng phân tích kỹ vì hai cơ chế này thường bị
đánh đồng với nhau.

### Truyền thống hệ thống hiệu ứng {#the-effect-system-tradition}

Trong các ngôn ngữ như **Koka**, **Effekt**, **Eff**, **Frank**, và
**OCaml 5**, mọi tương tác với thế giới bên ngoài (ghi nhật ký, I/O,
tính bất định, trạng thái khả biến, ngoại lệ) được mô hình hóa như một *phép toán
hiệu ứng* để một *trình xử lý (handler)* bao quanh diễn giải. Trình xử lý có thể
tiếp tục lại phép tính đang tạm dừng với một giá trị, hủy bỏ nó, chạy nó nhiều
lần (hỗ trợ tìm kiếm bất định), hoặc kết hợp với các trình xử lý khác
để xếp chồng các cách diễn giải. Điều này thâu tóm cả tiêm phụ thuộc,
xử lý ngoại lệ, coroutine, bộ sinh, trạng thái giao dịch, và
lập trình logic vào trong một cơ chế thanh lịch duy nhất.

```koka
// Koka — Logger như một hiệu ứng đại số
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // điểm này có thể tạm dừng!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // trình xử lý chọn việc cần làm
  }
  greet("world")
}
```

### Tại sao Verum không làm theo hướng này {#why-verum-does-not-do-this}

Các phép toán hiệu ứng không phải là lời gọi hàm thông thường. Về nguyên tắc, một phép toán
có thể bắt giữ phần tiếp nối (continuation) của chính nó, nên mọi vị trí gọi đều phải
được biên dịch như thể một phép chuyển ngăn xếp có thể xảy ra. Phép biến đổi truyền bằng chứng của Koka,
phong cách truyền quyền năng của Effekt, và môi trường thực thi dựa trên fibre của OCaml 5
đều làm giảm chi phí này, nhưng cái giá của bộ máy hiệu ứng toàn năng
vẫn phải trả ngay cả bởi những phép toán thực tế không bao giờ tạm dừng để tiếp tục lại.

Quan sát thực nghiệm dẫn dắt thiết kế của Verum là: trong mã thực tế,
**đại đa số các thao tác "có hiệu ứng" chỉ là tiêm phụ thuộc thuần túy.**
"Cho tôi một `Logger`." "Cho tôi một `Database`." "Cho tôi một `Clock`." Những lời gọi đó
không hề muốn bắt giữ phần tiếp nối của chúng. Chúng chỉ muốn điều phối qua bảng ảo (vtable) và một cách để giả lập (mock) trong
kiểm thử.

### Sự đánh đổi mà Verum thực hiện {#the-tradeoff-verum-makes}

Hệ thống ngữ cảnh của Verum đáp ứng trường hợp phổ biến đó bằng một cơ chế mà mọi
lập trình viên hệ thống đều đã hiểu rõ:

| Khía cạnh             | Hiệu ứng đại số (Koka, Effekt, OCaml 5)       | Ngữ cảnh Verum (`using [...]`)                     |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Sức mạnh**          | Trình xử lý có thể `resume`, `abort`, multi-shot | Điều phối ảo thuần túy; không có tiếp tục lại     |
| **Biên dịch**         | Truyền bằng chứng / CPS / chuyển ngăn xếp fibre | Điều phối vtable trên vùng lưu trữ cục bộ tác vụ   |
| **Chi phí mỗi lời gọi** | Hàng chục nano giây ngay cả với thao tác tầm thường | ~5–30 ns động, bằng không khi đơn hình hóa         |
| **Mô hình chi phí**   | Mọi thao tác có hiệu ứng đều có thể tạm dừng  | Chi phí gọi hàm, độc lập với số lượng thao tác     |
| **Kiểm thử**          | Thay đổi trình xử lý                          | Thay đổi nhà cung cấp (`provide X = mock`)         |
| **Tương tác async**   | Hiệu ứng thâu tóm async                       | Async trực giao với ngữ cảnh, kết hợp mạch lạc     |
| **Mô hình tư duy**    | Học đại số trình xử lý / monad tự do          | "Nó là DI có cú pháp ở mức ngôn ngữ"               |

Đối với **5 % trường hợp** mà việc tái diễn giải *mới* là trọng tâm —
tìm kiếm bất định, lập trình xác suất, bộ phân tích cú pháp quay lui,
tìm kiếm chứng minh — Verum cung cấp siêu lập trình (metaprogramming), bộ tổ hợp
chiến thuật, và các phần tiếp nối tường minh (`async`/`await`,
bộ sinh kiểu coroutine). Không cơ chế nào trong số đó áp đặt chi phí lúc chạy lên
mọi hàm trong chương trình.

### Điều này có ý nghĩa gì trong thực tế {#what-this-means-in-practice}

- **Một lời gọi `Logger.info` là một phép điều phối vtable**, không phải một điểm tạm dừng.
- **Các nhà cung cấp ngữ cảnh kết hợp theo phạm vi từ vựng**, chứ không phải theo các trình xử lý xếp chồng.
- **Thêm một ngữ cảnh vào chữ ký hàm không làm thay đổi ABI của nó**
  ngoài việc bổ sung yêu cầu quyền năng; hình dạng đường đi mã sinh ra
  vẫn giữ nguyên.
- **DI thời điểm biên dịch và thời gian chạy dùng chung một bề mặt** — `using [...]`
  cho cả hai. Các hệ thống hiệu ứng không hợp nhất meta thời điểm biên dịch với
  DI thời gian chạy theo cách này.

Nếu bạn đến từ Koka hoặc OCaml 5, sự điều chỉnh về tư duy là:
**Ngữ cảnh của Verum cố ý làm ít việc hơn.** Bạn mất đi `resume`. Đổi lại bạn có được một
mô hình chi phí giữ nguyên độ phẳng khi chương trình phình to, khả năng trao
một ngăn xếp ngữ cảnh cho `spawn` để mọi thứ tự động chạy trơn tru, và toàn bộ
đại số của tiêm phụ thuộc mà không có bất kỳ sự rườm rà nào của framework
mà những ngôn ngữ thiếu cơ chế DI cấp ngôn ngữ phải đắp thêm lên trên.

## Văn phạm {#grammar}

Từ [tài liệu tham khảo văn phạm](/vi/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Ví dụ minh họa — đấu nối một dịch vụ web {#worked-example-wiring-a-web-service}

Một điểm vào cấp cao điển hình xếp lớp mọi ngữ cảnh một lần duy nhất. Ví dụ này là
một phác thảo cấu trúc, không phải một chương trình độc lập: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` và
`ok_response` do ứng dụng tự cung cấp — `core` đi kèm sẵn `PgConfig`,
`PgAdapter`, `LogLevel`, và `SystemClock` (qua
`core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

Dạng đa `provide` nhận các gắn kết phân tách bằng dấu phẩy và một
khối BẮT BUỘC — các gắn kết chỉ nằm trong phạm vi của khối đó và
không đâu khác. Một gắn kết đơn lẻ có thể dùng `provide X = v;` để có hiệu lực tới
cuối phạm vi bao quanh, hoặc `provide X = v { ... }`.

Hàm `handle` khai báo mọi quyền năng nó cần trong
chữ ký của mình. Việc gọi một thao tác ngữ cảnh hoặc một hàm đòi hỏi ngữ cảnh
mà không khai báo quyền năng bắt buộc (hoặc cung cấp nó qua `provide`)
bị từ chối với lỗi `error<E613>: context 'Database' used but not declared in function signature`.

Nghĩa vụ này lan truyền theo lời gọi. Gọi `handle(req)` từ một hàm
không khai báo ngữ cảnh nào sẽ bị từ chối:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Khai báo một ngữ cảnh *khác* cũng không thỏa mãn được — bước
kiểm tra so sánh theo tên, chứ không phải sự hiện diện của mệnh đề `using`. Vì thế một
yêu cầu không thể bị làm thất lạc bằng cách bọc lời gọi vào trong một hàm, đó là
điều kiện cần để "không có trạng thái ẩn" thực sự mang lại giá trị.

Các bài kiểm thử thay thế bằng đối tượng giả lập:

```verum
@test
async fn test_handler() {
    // Nhiều ngữ cảnh cùng lúc: các gắn kết phân tách bởi dấu phẩy, MỘT khối.
    // `in` chỉ giới hạn phạm vi cho MỘT gắn kết đơn lẻ và không nối chuỗi được.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Cái nào trong bốn thứ đó đi kèm sẵn, và cái nào bạn tự viết"}
`core/` cung cấp sẵn các ngữ cảnh thực thi chuẩn — `Logger`, `Clock`,
`Database`, `Metrics`, và năm ngữ cảnh khác trong `core/context/standard.vr`,
cộng thêm `Random` trong `core/context/random.vr` (cùng 24 ngữ cảnh chuyên ngành và
siêu ngữ cảnh khác trải khắp phần còn lại của `core/`) — và một trong các bản thế kiểm thử
ở trên: `NullLogger` (`core/base/log.vr`). Ba cái còn lại là của bạn để tự
định nghĩa theo lược đồ của ứng dụng:

```verum
// Ba kiểu mà ví dụ thay vào được khai báo bởi bài kiểm thử, không phải bởi core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Không cần framework giả lập. Không cần DI container. Ngữ cảnh là các giao diện
quyền năng được khai báo (không phải kiểu giá trị thông thường); `provide` gắn kết
một bản cài đặt cụ thể cho một phạm vi từ vựng, và trình biên dịch kiểm chứng
phần còn lại.

Bản dựng hoàn chỉnh nằm trong [Hướng dẫn dịch vụ HTTP](/vi/docs/tutorials/http-service).

## Xem thêm {#see-also}

- **[Stdlib → context](/vi/docs/stdlib/context)** — các kiểu `Provider`, `Scope`,
  và `ContextError`.
- **[Bất đồng bộ và đồng thời](/vi/docs/language/async-concurrency)** —
  cách ngữ cảnh chảy xuyên qua các tác vụ.
- **[Kiến trúc → môi trường thực thi (θ+)](/vi/docs/architecture/execution-environment)**
  — cách ngữ cảnh tương tác với bộ nhớ / khôi phục / đồng thời.
- **[Kiến trúc → các tầng thực thi](/vi/docs/architecture/runtime-tiers)**
  — cách môi trường thực thi triển khai vùng lưu trữ cục bộ theo tác vụ.
- **[Hướng dẫn dịch vụ HTTP](/vi/docs/tutorials/http-service)** —
  tiêm ngữ cảnh đầu cuối và kiểm thử giả lập trong một dịch vụ HTTP.
- **[Sổ tay mẫu → trạng thái dùng chung](/vi/docs/cookbook/shared-state)** — khi nào
  một ngữ cảnh được bọc `Mutex` là hình thái phù hợp.
