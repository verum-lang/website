---
sidebar_position: 17
title: "Hệ thống mô-đun"
description: "Cách bộ nạp, sổ đăng ký, bộ cấp phát ID, quy tắc từ khóa và phân giải phương thức phối hợp trong các lượt biên dịch Verum."
locale: "vi"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/vi/docs/architecture/module-system"
---

# Hệ thống mô-đun {#module-system}

Hệ thống con mô-đun là nguồn chân lý duy nhất để phân giải các đường dẫn phân
cách bằng dấu chấm như `core.mesh.xds.resources` thành (a) một tệp cụ thể
trên đĩa và (b) một tập hợp ổn định các mục xuất khẩu khả kiến đối với các bên
nhập khẩu. Ba bất biến liên kết chặt chẽ với nhau phải được giữ vững để việc
này đúng đắn:

1. **Một khóa chuẩn duy nhất cho mỗi mô-đun.** Một tệp mã nguồn nhất định phải
   được định địa chỉ bằng đúng một đường dẫn phân cách dấu chấm sau khi chuẩn
   hóa, bất kể dạng lệnh nhập nào đã đi tới nó.
2. **Một `ModuleId` duy nhất cho mỗi mô-đun.** Ngay cả khi nhiều hệ thống con
   yêu cầu phân giải cùng một mô-đun một cách độc lập, tất cả đều phải thống
   nhất trên cùng một giá trị số `ModuleId`.
3. **Một `ModuleRegistry` duy nhất cho mỗi lượt biên dịch.** Có thể có nhiều
   *góc nhìn* vào sổ đăng ký (thông qua các tay cầm `Shared<RwLock<…>>`), nhưng
   trạng thái đằng sau chúng phải là một bản ghi có thẩm quyền duy nhất.

Vi phạm bất kỳ điều nào trong ba bất biến đều sinh ra cùng một lớp triệu
chứng: các cảnh báo `Conflicting export: 'X' already exported from ModuleId(Y)`
trong đó cùng một tên và cùng một tệp mã nguồn xuất hiện hai lần dưới các ID
khác nhau.

## Bắt đầu nhanh {#quick-start}

Gắn kết (`mount`) tường minh `core.collections.map.Map` và chạy bộ đếm từ độc lập được phân giải thông qua sổ đăng ký mô-đun chuẩn của Verum:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Ba hệ thống con {#the-three-subsystems}

| Hệ thống con | Crate | Vai trò |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Tìm các tệp `.vr` trên đĩa, phân tích cú pháp, lưu đệm AST |
| `ModuleRegistry` | `verum_modules` | Sở hữu các `ModuleInfo` đã nạp + cấp phát ID |
| `Session` | `verum_compiler` | Sở hữu sổ đăng ký có thẩm quyền + các bộ cấp phát ID |

Mỗi lượt biên dịch được neo vào một `Session` duy nhất. Mọi bộ nạp và mọi bên
tiêu thụ hạ lưu (suy luận kiểu, sinh mã VBC, kiểm chứng) đều đọc thông qua các
tay cầm của phiên đó.

## Chuẩn hóa — đảm bảo bất biến #1 {#canonicalisation-ensuring-invariant-1}

Cùng một tệp có thể xuất hiện dưới hai đường dẫn phân cách dấu chấm:

- Dạng *tuyệt đối* được khai báo trong mã nguồn:
  `module core.mesh.xds.resources;`
- Dạng *tương đối* suy ra từ hệ thống tệp (gốc của bộ nạp là `core/`, nên khóa
  suy ra từ hệ thống tệp là `mesh.xds.resources`).

Cả hai phải phân giải về cùng một khóa. Việc đặt `cog_name` trên
`ModuleLoader` và `ModuleRegistry` đảm bảo điều này: bất kỳ đường dẫn nào có
phân đoạn đầu tiên khớp với tên cog sẽ được chuẩn hóa bằng cách tước bỏ phân
đoạn đó. `CompilationPipeline::new_core` và `CompilationPipeline::new` đều
ghim `cog_name = "core"` trên sổ đăng ký toàn phiên và trên mọi bộ nạp xuất phát từ phiên đó, nhờ vậy
mọi bộ nạp đều thấy cùng một quy tắc chuẩn hóa.

## Cấp phát ID hợp nhất — đảm bảo bất biến #2 và #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Việc cấp phát `FileId` và `ModuleId` thuộc quyền sở hữu tập trung của
`Session` để các bộ nạp độc lập không bao giờ tạo ra các ID xung đột:

- `Session` sở hữu:
  - `next_file_id: Shared<AtomicU32>` — bộ cấp phát `FileId` có thẩm quyền.
  - Tay cầm `ModuleRegistry` có thẩm quyền, nơi sở hữu
    `ModuleRegistry::next_id: Shared<AtomicU32>` để cấp phát `ModuleId`.
- `ModuleLoader` duy trì các bộ đếm `next_file_id` và `next_module_id` riêng,
  và nhận các bộ cấp phát dùng chung thông qua `set_file_id_allocator` và
  `set_module_id_allocator`.
- `Session::create_module_loader` gắn cả hai bộ cấp phát dùng chung vào mọi bộ
  nạp mà nó tạo ra.
- `Session::module_id_allocator()` và `Session::file_id_allocator()` cấp phát
  các tay cầm `Shared<AtomicU32>` cho các bộ nạp thứ cấp được tạo ở nơi khác
  (như `lazy_resolver` của `CompilationPipeline::new`).

Quy tắc thực hành là: **mọi `ModuleLoader` được tạo ra trong một lượt biên
dịch phải được khởi tạo qua `session.create_module_loader()` hoặc phải gắn cả
hai bộ cấp phát một cách tường minh thông qua các phương thức gán**. Việc gọi
`ModuleLoader::new(path)` một cách cô lập sẽ tạo ra các bộ đếm riêng và vi phạm
bất biến #2.

## Một sổ đăng ký duy nhất, không phải bản sao — bất biến #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` có kiểu
`Shared<parking_lot::RwLock<ModuleRegistry>>` — cùng kiểu tay cầm mà `Session`
sở hữu. `TypeChecker::set_module_registry` sao chép tay cầm dùng chung (tăng
bộ đếm tham chiếu) thay vì sao chép nội dung sổ đăng ký, nhờ vậy các mô-đun
được nạp lười biếng và đăng ký thông qua phiên sẽ hiển thị ngay lập tức cho
quá trình kiểm tra kiểu mà không bị lệch ảnh chụp.

## Khử trùng lặp xuất khẩu — nửa còn lại {#export-deduplication-the-other-half}

Khi các bất biến #1–#3 được đảm bảo, `ExportTable::add_export` có thể khử
trùng lặp chính xác. Quy tắc của nó là:

- Cùng tên + cùng loại + cùng `source_module` → không làm gì (khử trùng lặp
  tái xuất khẩu).
- Cùng tên + một `Module`, một không phải `Module` → phần tử không phải
  mô-đun thắng (ví dụ `public module panic;` + `public mount .panic.panic;`).
- Cùng tên + `Type` so với `Function` + **cùng** `source_module` → một *va
  chạm không gian tên giữa biến thể và kiểu* bên trong một mô-đun. Phát ra
  chẩn đoán đích danh:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Các trường hợp khác → xung đột **thực sự**. Khác `source_module` với cùng
  tên và loại nghĩa là hai mô-đun thực sự khác nhau cùng xuất khẩu một tên;
  phạm vi bên nhập khẩu không thể phân biệt được. Phát ra:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Những gì quy tắc này không bao phủ"}

Hãy đọc mệnh đề cuối theo đúng nghĩa đen: *cả hai phía cùng phân giải về một
tên trong **phạm vi nhập khẩu***. Xung đột chỉ được nêu lên khi bên nhập khẩu
sẽ bị mơ hồ — không phải khi hai mô-đun chỉ đơn thuần khai báo cùng một tên.

Kiểm tra trên một thư viện chuẩn ba mô-đun trong đó hai mô-đun đều khai báo
`public type S` và mô-đun thứ ba dùng tên trần mà không `mount` bất kỳ mô-đun
nào trong hai mô-đun đó: lượt đóng gói phát ra **không** chẩn đoán xung đột
xuất khẩu nào và hoàn tất. Không có gì ở tầng khai báo phản đối.

Điều xảy ra thay vào đó nằm ở một tầng bên dưới, trong bảng kiểu, và nó diễn
ra âm thầm. Bảng đó định khóa định danh theo cặp *(tên đơn, loại)* — phép kiểm
tra tính nhất quán của chính nó quy định rằng hai mục nhập có cùng tên và loại
phải dùng chung một id — vì vậy hai kiểu bản ghi cùng tên ở đó không phải là
xung đột mà là một kiểu được đăng ký hai lần. Khai báo nào tồn tại được quyết
định theo các quy tắc khác nhau cho các nửa khác nhau của kiểu: id theo lượt
nhận sau cùng, bố cục trường theo lượt đăng ký đầu tiên. Một mô-đun có thể
nhận hàm tạo của chính mình nhưng lại phát ra số lượng trường của một mô-đun
khác.

Để kiểm tra các tên kiểu lặp lại trên toàn bộ các mô-đun thư viện chuẩn:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Mẫu này bỏ qua các bổ ngữ kiểu tùy chọn (`affine`, `linear`, `unique`,
`shared`) trước tên kiểu, yêu cầu có `is` để loại trừ các khai báo kiểu liên kết
của giao thức (`type Item;`), và khớp một định danh kiểu viết hoa chữ cái đầu.

Một va chạm mà hai khai báo không có tên trường nào trùng nhau sẽ báo lỗi rõ
ràng tại vị trí phát mã, nơi trình biên dịch từ chối đoán một độ lệch trường
không xác định. Một va chạm có trùng tên trường là tập con âm thầm, vì tên đó
*có* mặt trong bố cục còn sót lại nhưng ở sai chỉ mục.

:::

## Quyền riêng tư khi dự phòng duyệt AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` thực thi `Visibility::Public` khi duyệt AST
của mô-đun trong trường hợp dự phòng bảng xuất khẩu. Các khai báo riêng tư vẫn
ẩn với bên nhập khẩu, khớp với bảng xuất khẩu tường minh và ngăn không cho các
tham chiếu bắc cầu tới các kiểu riêng tư rò rỉ vào phạm vi của bên nhập khẩu.

## Tóm tắt các bất biến {#invariant-summary}

| Chế độ lỗi được ngăn chặn | Nguyên nhân gốc rễ | Cơ chế cưỡng chế |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` trên các ID khác nhau | Các bộ cấp phát ID song song | Bộ đếm `Session` hợp nhất |
| Cùng một tệp được đăng ký hai lần | Tiền tố cog chưa được chuẩn hóa | Tước bỏ `cog_name` |
| `type not found: Y` khi phân giải `type X { Y }` đã nhập | Rò rỉ khả kiến kiểu riêng tư | Duyệt AST chỉ lấy phần công khai |
| Tập mô-đun lỗi thời trong bộ kiểm tra kiểu sau khi nạp lười biếng | Ảnh chụp sổ đăng ký bị sao chép | Tay cầm `Shared<RwLock<ModuleRegistry>>` dùng chung |

## Tính duy nhất của tên kiểu công khai — hợp đồng bảng biến thể {#public-type-name-uniqueness-variant-table-contract}

Bảng hàm tạo biến thể làm nền cho mọi phép khớp mẫu kiểu tổng được định khóa
theo **tên đơn**, không phải theo đường dẫn đầy đủ. Hai khai báo
`public type Foo is …` cùng hoạt động trong cùng một cấu hình dựng đều đăng
ký các biến thể của chúng dưới cùng khóa `Foo`; lượt đăng ký thứ hai sẽ âm
thầm che khuất các biến thể của lượt thứ nhất, về sau lộ ra dưới dạng panic
thời gian chạy *"method `Foo.X` not found"* ở rất xa vị trí khai báo lại.

Một cơ chế khóa chặt (ratchet) trên toàn thư viện chuẩn cưỡng chế tính duy
nhất trên khắp `core/`. Kiểm tra này nhận biết `@cfg` — các kiểu nằm sau các
thuộc tính `@cfg(...)` loại trừ lẫn nhau (`target_os`, `target_arch`,
`runtime`) **không** va chạm và có thể dùng chung một tên đơn. Khi thực sự cần
các triển khai song song giữa các biến thể cfg, hãy đặt mỗi triển khai sau
`@cfg(...)` riêng của nó và tái sử dụng cùng một tên đơn.

Kỷ luật đặt tên được áp dụng trong `core/` khi hai triển khai cần các kiểu
riêng biệt dưới cùng một tên khái niệm:

  * **Tiền tố miền** cho triển khai mang tính cục bộ hơn / ít chuẩn tắc hơn;
    triển khai có phạm vi rộng hơn giữ tên trần. Ví dụ: `core.database.common.error.DbError`
    dùng chung cho nhiều nhà cung cấp giữ tên `DbError`; kiểu gốc SQLite trong
    `core.database.sqlite.native.l7_api.database` trở thành `SqliteApiDbError`.

  * **Tiền tố nhà cung cấp** cho các giao thức truyền tin: `Pg…` (Postgres),
    `My…` (MySQL). Ví dụ: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`.

  * **Tiền tố tầng** cho các kiểu gốc sqlite: `Sqlite…` cho bề mặt API cấp cao
    (ví dụ `SqliteValue` — kiểu ô dữ liệu), `SqliteApi…` cho các bề mặt C-API
    (ví dụ `SqliteApiValue`, `SqliteApiDbError`), `SqliteStat…` cho
    `sqlite3_stmt_status` / các loại bộ đếm (ví dụ `SqliteStatStmtKind`).

  * **Hậu tố chức năng** cho các kiểu đánh dấu: `…Mode` cho các kiểu đánh dấu
    chế độ giao dịch (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Tên chuẩn tắc** ở lại với kiểu có phạm vi ảnh hưởng rộng hơn: `Frame` →
    `core.term.render.frame` (Frame kết xuất TUI, trung tâm của terminal Tầng
    3); `core.database.postgres.wire.frame` trở thành `PgFrame`.

## Từ khóa dành riêng và tên tham số {#reserved-keywords-and-parameter-names}

Trong `grammar/verum.ebnf`, chỉ có **3 từ khóa cốt lõi** được dành riêng vô
điều kiện trên toàn bộ văn phạm: `let`, `fn`, và `is`.

Ở **vị trí ràng buộc và tham số** (`let <name> = ...`, `fn f(<name>: T)`, và
các ràng buộc mẫu), bộ phân tích cú pháp (`verum_fast_parser::pattern`) từ
chối **tổng cộng 54 token từ khóa**: **3 từ khóa cốt lõi dành riêng** (`let`,
`fn`, `is`) cộng với **51 từ khóa bổ sung**:

- **45 token bổ sung bị `is_reserved_keyword_token` từ chối với mã lỗi `E071`**:
  các từ khóa điều khiển luồng (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), các từ khóa khai báo và bổ ngữ (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), và các từ chỉ dành
  riêng trong bộ tách từ (`as`, `in`, `checked`, `cofix`, `coinductive`,
  `inductive`, `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`,
  `with`). Sử dụng bất kỳ từ nào trong số này ở vị trí ràng buộc sẽ phát ra
  chẩn đoán đích danh:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 token có ý nghĩa phi ràng buộc cố định ở vị trí mẫu**:
  `mut`, `ref`, `true`, `false`, `self`, và `Self`.

Các từ khóa theo ngữ cảnh còn lại (như `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant`, và các từ khóa DSL chứng
minh) được chấp nhận làm định danh ràng buộc và tham số ở những nơi không gây
mơ hồ. Xem **[Tài liệu tham khảo → Từ khóa](/vi/docs/reference/keywords)** để
xem bảng phân loại từ khóa đầy đủ.

## Chuỗi byte nguyên bản trong mẫu {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` được hỗ trợ trực tiếp: bộ tách từ
sinh ra `TokenKind::ByteString` và bộ phân tích mẫu xử lý nó trong
`parse_literal_pattern` và nhánh điều phối literal-or-range.

## Tự động giải tham chiếu con trỏ thông minh ở đích gán {#smart-pointer-auto-deref-on-assignment-target}

Phép gán trường thông qua bộ nhận là con trỏ thông minh (`g.val = 100` trong đó
`g: MutexGuard<Inner>`) tuân theo cùng các quy tắc tự động giải tham chiếu như
phép đọc trường.

Nhánh trường của `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
duyệt chuỗi kiểu liên kết `Deref.Target` thông qua
`protocol_checker.try_find_associated_type(ty, "Target")`
cho đến khi xuất hiện một kiểu có trường được yêu cầu (hoặc không còn `Target`
nào được định nghĩa nữa), giới hạn tối đa 8 bước. Các khai báo giao thức
`Deref`/`DerefMut` của thư viện chuẩn là nguồn chân lý duy nhất — không có
danh sách con trỏ thông minh nào được mã hóa cứng. Các chuỗi tự nhiên ghép nối
với nhau: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Phạm vi tham số kiểu cấp phương thức giao thức {#protocol-method-level-type-param-scoping}

Một khai báo giao thức như

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

có hai tầng tham số tổng quát cùng tham gia khi một `implement` được đăng ký:

- các tham số cấp impl (ví dụ `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- các tham số cấp phương thức (`B`, `F` trên `map`)

Nếu hai tầng dùng chung một cách viết (`F` là ví dụ phổ biến), ba lớp bảo vệ
phải phối hợp để giữ chúng phân biệt về mặt cấu trúc:

1. **Tại thời điểm đăng ký giao thức**, mỗi tham số tổng quát cấp phương thức
   được ràng buộc với một `TypeVar` mới trong một phạm vi riêng biệt. Nếu
   không có bước này, `fn map<B, F>` sẽ hạ xuống thành `Type::Named("B")` /
   `Type::Named("F")` thay vì `Type::Var(fresh)` — khi đó không thể phân biệt
   với các tham chiếu cùng tên tự do trong phạm vi impl.

2. **`ProtocolMethod.type_param_names`** ghi lại danh sách tên các tham số
   tổng quát cấp phương thức. Danh sách này không được dùng ở mức truyền tải
   của bản thân định nghĩa giao thức, nhưng được đọc trong bất kỳ phép thế nào
   sau đó trên chữ ký của phương thức.

3. **`lookup_all_protocol_methods`** cắt tỉa các tên cấp phương thức khỏi
   `subst_map` cấp impl trước khi gọi `substitute_type_params`. Điều này ngăn
   một ràng buộc cấp impl khóa theo `Named` bắt nhầm một tham chiếu cấp phương
   thức khóa theo `Named` có cùng cách viết.

`generalize_ordered` cũng được gia cố tương tự: một biến thể
`generalize_with_vars` mới nhận trực tiếp danh sách có thứ tự các `TypeVar`,
không tra cứu theo tên, cho các trường hợp (như `register_impl_block`) mà bên
gọi đã nắm giữ cả `TypeVar` cấp impl lẫn cấp phương thức và cần bảo đảm căn
chỉnh theo vị trí.

### Sắp xếp lại căn chỉnh theo vị trí {#positional-alignment-reordering}

Khi một khối impl khai báo nhiều tham số kiểu hơn số lượng mà `for_type` nhắc
tới, các tham số dư phải được đặt SAU các khe căn chỉnh theo vị trí. Ví dụ:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Thứ tự khai báo: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — chỉ có 2 khe.
- `receiver.args.len()` tại bất kỳ điểm gọi nào = 2.

Nếu `scheme.vars` được lưu theo thứ tự khai báo, `bind_limit = 2` sẽ ràng
buộc `receiver.args[0]` với `I` và `receiver.args[1]` với `B` — sai hoàn
toàn: khe của `F` bị bỏ qua và `B` bị nhiễm kiểu closure. Khi đó `Maybe<B>`
xuất hiện thành `Maybe<fn(Int) -> Int>` tại các lệnh gọi `.next()`, và mã
người dùng thất bại với thông báo gây hiểu nhầm "expected Int, found fn(Int) -> Int".

Cách khắc phục: tại thời điểm hình thành lược đồ, phân hoạch các `TypeVar` cấp
impl theo việc chúng có xuất hiện trong `for_type.free_vars()` hay không:

1. **Khối thứ nhất** — các `TypeVar` cấp impl NẰM TRONG `for_type`, theo thứ
   tự khai báo. `receiver.args` được ràng buộc theo vị trí vào đây.
2. **Khối thứ hai** — các `TypeVar` cấp impl KHÔNG NẰM TRONG `for_type`. Để
   tự do; được suy luận từ các ràng buộc / phép hợp nhất trong suốt lệnh gọi
   thực tế.
3. **Khối thứ ba** — các `TypeVar` cấp phương thức (`<U>` của chính phương
   thức).

`impl_var_count` lưu kích thước của khối thứ nhất — nhờ vậy
`bind_limit = impl_var_count` khớp với `receiver.args.len()`. Quy tắc này được
áp dụng ở cả hai nhánh Inherent và Protocol của `register_impl_block_inner`.

Kiểm thử chống thoái lui:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — kịch bản tái hiện
`once_with(|| 5).map(|x| x*10).next()`.

## Bộ nhận là con trỏ thông minh gọi phương thức giao thức {#smart-pointer-receivers-calling-protocol-methods}

### Chuỗi tự động giải tham chiếu khi vào phân giải phương thức {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` duyệt chuỗi `Deref.Target` của bộ nhận (giới
hạn tối đa 8 bước) trước khi chạy tra cứu phương thức. Chuỗi dừng ngay khi mức
hiện tại sở hữu phương thức — nhờ vậy `mutex.lock()` vẫn ràng buộc vào `Mutex`
thay vì vào `T` bên trong. Khi một bước mở bọc tạo ra `Type::DynProtocol` (vốn
không có kích thước cố định), bộ nhận được bọc trong `&dyn ...` vì giao thức
động phải nằm sau một tham chiếu để làm bộ nhận phương thức hợp lệ.

Hàm hỗ trợ `type_or_dyn_has_method` trả lời về mặt cấu trúc câu hỏi "kiểu này
có sở hữu phương thức tại đây không?" mà không xử lý đặc biệt bất kỳ kiểu con
trỏ thông minh nào — nó truy vấn bảng phương thức nội tại, tập protocol-impl,
và (đối với dyn-protocol) các khai báo giao thức. Không có danh sách
`Heap`/`Shared`/`MutexGuard` nào được mã hóa cứng: các khai báo kiểu liên kết
`Deref.Target` của thư viện chuẩn dẫn dắt hoàn toàn chuỗi này.

### Tra cứu phương thức giao thức động {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` hiện xử lý
`Type::DynProtocol { bounds }` như một bộ nhận hạng nhất: khi không có bản
triển khai cụ thể nào được đăng ký (như luôn xảy ra với một `dyn` trần), các
chữ ký phương thức được phục vụ trực tiếp từ `ProtocolDecl.methods` của từng
giao thức ràng buộc. Điều này phản ánh đúng cách `(&dyn Protocol).method(...)`
vẫn luôn được điều phối; kiểu giao thức động nay là công dân hạng nhất trong
đường dẫn tra cứu.

### Chẩn đoán dự phòng {#diagnostic-fallback}

Điều phối `Heap<dyn P>.method()` trực tiếp đã được nối đầy đủ qua chuỗi giải
tham chiếu + phân giải hậu chuỗi (bên dưới). Gợi ý `MethodNotFound` còn lại
đóng vai trò lưới an toàn: khi một điều kiện ở thượng lưu ngăn chuỗi lan
truyền tại một điểm gọi cụ thể, người dùng nhận được chỉ dẫn tới cách xử lý
giải tham chiếu tường minh thay vì thông báo câm "no method named …":

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Trong điều kiện bình thường, chẩn đoán này không còn kích hoạt đối với
`Heap<dyn P>` / `Shared<dyn P>`; sự xuất hiện của nó trong đầu ra báo hiệu
một lỗi trong chuỗi giải tham chiếu và cần được báo cáo.

### Phân giải giao thức động hậu chuỗi {#post-cascade-dyn-protocol-resolution}

Chuỗi giải tham chiếu hạ cánh tại `&dyn P` đối với `Heap<dyn P>` /
`Shared<dyn P>`, nhưng nhánh `DynProtocol` **sớm** (vốn khớp với các bộ nhận
`DynProtocol` trần) lại chạy trước chuỗi, nên các dạng được bọc nếu không có
bước bổ sung sẽ bị lỡ mất. Một bước phân giải **hậu chuỗi** phản chiếu lại
nhánh sớm:

1. Bóc một lớp tham chiếu (`&T`, `&checked T`, `&unsafe T`, `Ownership<T>`)
   khỏi `recv_ty`.
2. Nếu kiểu sau khi bóc là `Type::DynProtocol { bounds, .. }`, duyệt qua
   `bounds` và lấy phương thức từ
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Kiểm tra kiểu các đối số và trả về kiểu phương thức của giao thức.

Kết hợp với chuỗi giải tham chiếu, điều này khép kín toàn bộ dây chuyền:

```
Heap<dyn Tracer>       (bộ nhận)
  ↓ Deref.Target       (giao thức thư viện chuẩn)
dyn Tracer             (không kích thước cố định — chuỗi tự động bọc)
  ↓ bọc trong &
&dyn Tracer            (điểm ra khỏi chuỗi)
  ↓ bóc tham chiếu
dyn Tracer             (hậu chuỗi)
  ↓ protocol_checker
Tracer.start_span      ✔ đã phân giải
```

`type_or_dyn_has_method` tương tự cũng bóc một lớp tham chiếu để điều kiện
dừng của chuỗi đồng thuận với bộ phân giải hậu chuỗi: nếu `&dyn P` đã sở hữu
phương thức, chuỗi sẽ dừng lại thay vì duyệt tiếp các đích một cách vô ích.

Kiểm thử chống thoái lui:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` bao phủ cả ba dạng —
`Heap<dyn P>`, `Shared<dyn P>`, và `&dyn P` trực tiếp.
