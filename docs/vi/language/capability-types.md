---
sidebar_position: 28
title: Kiểu quyền năng
description: "Thu hẹp quyền năng an toàn kiểu với T with [Read, Write, ...]."
locale: "vi"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/vi/docs/language/capability-types"
---

# Kiểu quyền năng {#capability-types}

Verum có hai cơ chế tiêm phụ thuộc (dependency-injection) bổ trợ cho nhau:

- **Ngữ cảnh (Contexts)** (`using [Database, Logger]`) — một hàm cần *những* tài nguyên nào.
- **Quyền năng (Capabilities)** (`Database with [Read]`) — một hàm được phép làm *những gì* với một tài nguyên mà nó đã có sẵn.

Các kiểu quyền năng thu hẹp API hiệu dụng của một kiểu ngay ở cấp độ kiểu, trước bất kỳ vị trí gọi hàm nào. Một giá trị `Database with [Read]` **không thể** gọi `.write(...)` — không phải vì kiểm tra lúc chạy, mà vì bộ phân giải phương thức từ chối tìm thấy ký hiệu đó.

## Bắt đầu nhanh {#quick-start}

Diễn đạt ranh giới quyền năng tường minh ngay hôm nay bằng `context`, `using [...]`, và `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## So sánh ba lớp quyền năng {#three-capability-layers-compared}

| Cơ chế | Cú pháp / Mô-đun | Thời điểm thực thi kiểm tra | Phạm vi kiểm soát |
|---|---|---|---|
| **Hệ thống ngữ cảnh (DI)** | `using [Database, Logger]` + `provide` | Nối kết lúc biên dịch + tra cứu cục bộ theo tác vụ | Hàm có thể tiếp cận *những* phụ thuộc dịch vụ nào |
| **Kiểu quyền năng** | `Database with [Read]` | Phân giải phương thức lúc biên dịch (0 ns) | *Những thao tác nào* hiển thị trên một tay cầm đã có trong phạm vi (chỉ thu hẹp quyền) |
| **CBGR `epoch_caps` & `PermissionRouter`** | Các bit quyền năng `ThinRef` / `core.security.permission` | Kiểm tra ranh giới bộ nhớ/HĐH lúc chạy | Quyền đọc/ghi/ủy quyền con trỏ và chính sách tài nguyên HĐH chủ |

## Cú pháp {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Ví dụ:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) hoạt động (quyền năng Read cung cấp .query)
    // db.write(...) bị từ chối khi kiểm tra kiểu
}
```

## Bộ từ vựng quyền năng tích hợp sẵn {#the-built-in-capability-vocabulary}

Từ văn phạm:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Bất kỳ `identifier` nào cũng có thể đóng vai trò một quyền năng tùy chỉnh, nên mã người dùng không bị giới hạn trong danh sách tích hợp sẵn — các tên tích hợp sẵn chỉ là những quy ước mà trình biên dịch biết và thư viện chuẩn sử dụng.

## Quan hệ kiểu con (Subtyping) {#subtyping}

Một kiểu quyền năng có **tập cha** các quyền năng là kiểu con của một kiểu có ít quyền năng hơn:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Danh sách quyền năng phải chứa ít nhất một quyền năng — dạng rỗng `T with []` bị bộ phân tích cú pháp từ chối với `error<E076>` (hãy dùng `T` thuần túy khi không cần bổ nghĩa quyền năng).

Đây là nền tảng cho cơ chế **thu hẹp tự động (automatic attenuation)** tại các vị trí gọi hàm. Bạn không bao giờ phải viết phép chuyển đổi — trình biên dịch kiểm tra rằng bất kỳ quyền năng nào hàm được gọi yêu cầu đều là tập con của những quyền năng mà hàm gọi cung cấp.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // gọi fn log_stats(db: Database with [Read])
    migrate(db);        // gọi fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // gọi fn purge(db: Database with [Admin])
}
```

Cả ba lời gọi bên trong đều nhận được một kiểu con phù hợp với những gì chúng yêu cầu.

## Kết hợp thông qua phép hợp (union) {#composition-via-union}

Một mục quyền năng đơn lẻ có thể là một **phép hợp** với `|`, mang nghĩa "bất kỳ quyền năng nào trong số này đều đủ":

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` là một khe quyền năng duy nhất được thỏa mãn bởi một trong hai. Phép hợp trong danh sách quyền năng khác với việc liệt kê hai quyền năng tách biệt:

```verum
[Read | Execute]       // một khe, yêu cầu một trong hai quyền
[Read, Execute]        // hai khe, yêu cầu cả hai quyền
```

:::caution{title="Dạng hợp nhất hiện chưa biên dịch được"}

Dạng liệt kê bằng dấu phẩy đã được triển khai; dạng hợp nhất thì chưa. `Resource with [Read, Execute]` phân tích cú pháp bình thường, còn `Resource with [Read | Execute]` báo lỗi `unclosed delimiter ']'` — bộ phân tích cú pháp đọc một định danh cho mỗi khe quyền năng và dừng lại tại ký tự `|`. Phép chọn luân phiên có trong văn phạm (`capability_or_expr`), nên đây là một khoảng trống trong bộ phân tích cú pháp, chứ không phải quyết định loại bỏ tính năng.
Hãy viết yêu cầu dưới dạng danh sách phân tách bằng dấu phẩy, hoặc dùng hai hàm nạp chồng (overload) cho đến khi tính năng này hoàn chỉnh.

:::

## Khai báo các kiểu được tinh chỉnh {#declaring-refined-types}

Dùng `type` để đặt tên cho một phép thu hẹp cụ thể:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Phép thu hẹp được thực thi, và tên phải là một định danh đơn giản"}
`with [...]` là cơ chế thực sự và ĐƯỢC CƯỠNG CHẾ — một lời gọi tới phương thức đã bị phép thu hẹp loại bỏ sẽ bị từ chối:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Tên khai báo được gom nhóm dạng chấm — `type File.Read is ...` — không khả dụng: `type_def` nhận một `identifier` đơn thuần chứ không phải một đường dẫn (`grammar/verum.ebnf`), và bộ phân tích cú pháp đồng thuận khi báo `error<E044>: expected 'is' keyword in type definition`. Hãy dùng tiền tố thay cho gom nhóm — `FileRead`, `DatabaseReadOnly`, `DbAdmin` — đúng như cách `core/` và `core-tests/` đang viết.
:::

Tiền tố chỉ là quy ước đặt tên; nó không mang ý nghĩa lúc chạy. Thứ mang ngữ nghĩa thực sự là danh sách quyền năng.

Khi đó, ranh giới hàm có thể giao tiếp bằng tên hẹp hơn đó:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Tương tác với hệ thống ngữ cảnh {#interaction-with-the-context-system}

Các ngữ cảnh (`using [...]`) và kiểu được thu hẹp quyền năng (`T with [...]`) kết hợp trực giao với nhau: yêu cầu ngữ cảnh trong `using [...]` (tùy chọn biến đổi nó thông qua một phương thức ngữ cảnh như `Database.readonly()`), và truyền các giá trị được bổ nghĩa quyền năng qua các tham số có kiểu:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger và Analytics có điều kiện được tiêm qua `using` (DI)
    // `db` được thu hẹp ở cấp độ kiểu qua `with [Read]`
}
```

Lưu ý rằng `with [...]` là một thành phần bổ nghĩa biểu thức kiểu và không thể phân tích cú pháp trực tiếp bên trong mệnh đề `using [...]`; hãy thu hẹp các ngữ cảnh được tiêm thông qua một phương thức ngữ cảnh đã biến đổi (ví dụ `using [Database.readonly()]`) hoặc bằng cách truyền một tham số kiểu được bổ nghĩa quyền năng.

## Các giao thức thư viện chuẩn tôn trọng quyền năng {#stdlib-protocols-that-respect-capabilities}

Các giao thức trong thư viện chuẩn được tổng quát hóa theo yêu cầu quyền năng của chúng. Mẫu phổ biến là:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Một `Mutation` không thể chấp nhận `DatabaseReadOnly` — ràng buộc giao thức nghiêm cấm điều đó.

## Kiểm tra quyền năng tại các ranh giới {#capability-assertion-at-call-sites}

Bên trong mã Verum thông thường, việc kiểm tra quyền năng hoàn toàn mang tính
tĩnh — kiểu tham số hàm (`db: Database with [Read, Write]`) thực thi phép thu
hẹp tại thời điểm biên dịch mà không cần bất kỳ macro hay ép kiểu nào lúc chạy.

Tại các ranh giới không định kiểu (chẳng hạn handle FFI hoặc bộ mô tả bên ngoài),
hãy bọc ranh giới đó trong một hàm khởi tạo có kiểm tra để xác thực quyền và trả
về `Result` mang kiểu quyền năng đã được thu hẹp:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Sau khi khởi tạo, quan hệ kiểu con tĩnh tự động mang theo tập quyền năng xuyên
suốt mọi lời gọi ở tầng dưới.

## Quan hệ với `&T`, `&mut T`, và các tầng tham chiếu {#relationship-with-t-mut-t-and-tiers}

Phép thu hẹp quyền năng độc lập với các tầng tham chiếu. Bạn có thể tự do kết hợp chúng:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Khi danh sách quyền năng nằm trên đối tượng đích của một tham chiếu, hãy bọc ngoặc đơn: `&(T with [R])`. Dạng không ngoặc đơn `&T with [R]` được phân tích thành "tham chiếu tới T, sau đó mở rộng với [R]" — hai vị trí cú pháp khác nhau có cùng hiệu lực cuối cùng, nhưng dạng có ngoặc đơn tường minh được khuyến nghị hơn.

## Ví dụ {#examples}

### Handle tệp chỉ đọc {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) sẽ báo lỗi kiểu tại đây.
}
```

### Di trú chỉ dành cho Admin {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Một bên gọi không có quyền admin **thậm chí không thể gọi tên kiểu tham số của hàm** nếu không có `[Read, Write, Admin]` trong phạm vi; kiểu quyền năng giúp lộ rõ các lỗi đặc quyền ngay tại ranh giới hàm.

### Bộ ghi nhật ký tối thiểu an toàn xác thực {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger được giả định có khả năng mang theo [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() là một lỗi kiểu
}
```

## Văn phạm {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Xem thêm {#see-also}

- **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** — `using [...]`, DI.
- **[Tham chiếu](/vi/docs/language/references)** — tham chiếu ba tầng.
- **[Kiểu dữ liệu](/vi/docs/language/types)** — vị trí của kiểu quyền năng trong văn phạm kiểu.
- **[`stdlib/security`](/vi/docs/stdlib/security)** — các thành phần gốc nhận thức quyền năng.
