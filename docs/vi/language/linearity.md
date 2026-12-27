---
sidebar_position: 8
title: "Kiểu tuyến tính & Affine"
description: "Tài nguyên dùng đúng một lần và nhiều nhất một lần ở mức kiểu, được cưỡng chế tại thời điểm biên dịch với chi phí thực thi bằng không."
locale: "vi"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/vi/docs/language/linearity"
---

# Tính tuyến tính — kiểu tuyến tính và kiểu affine {#linearity-linear-and-affine-types}

> **Tóm tắt nhanh.** Một giá trị *tuyến tính* (`linear`) phải được tiêu thụ **đúng một lần**. Một giá trị *affine* có thể được tiêu thụ **nhiều nhất một lần**. Một giá trị thông thường là **không hạn chế** (dùng không lần hoặc nhiều lần). Tính tuyến tính là thuộc tính tại thời điểm biên dịch — nó biến mất khi chạy.

```verum
type affine FileHandle is { fd: Int };   // có thể bị hủy (drop), không thể bị nhân bản
type linear Promise<T> is { pending: Shared<Cell<T>> }; // bắt buộc phải được phân giải
type Point is { x: Int, y: Int };        // thông thường — nhân bản/hủy tự do
```

:::caution{title="Giải phóng tài nguyên"}
Các bổ từ tài nguyên ràng buộc cách một giá trị có thể được sử dụng; tự thân chúng không chứng lập rằng hàm hủy của giá trị đó chạy đúng trên mọi nhánh thực thi. Cả trình thông dịch lẫn mã gốc AOT đều hỗ trợ tháo cấu trúc tuple affine và tuyến tính thuộc quyền sở hữu (`let (key, value) = entry;`, bao gồm cả dạng từng phần `(key, _)`), và trình thông dịch hỗ trợ chuyển giao từ các biến cục bộ affine đã phân giải vào bản ghi và biến thể. Các lời gọi tổng quát, quyền sở hữu pool và cơ chế tự động hủy tổng quát trong chương trình gốc vẫn chưa hoàn thiện. Hãy kiểm tra khế ước dọn dẹp của API liên quan trước khi dựa vào việc thoát phạm vi để đóng một handle hoặc nhả khóa. Xem [trạng thái triển khai](#implementation-status).
:::

## Bắt đầu nhanh {#quick-start}

Khai báo một tài nguyên `affine` (được hủy an toàn khi thoát phạm vi) cùng với một tài nguyên
`linear` (`OneTimeTicket`) bắt buộc phải được tiêu thụ đúng một lần bởi `redeem`:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Tại sao cần tính tuyến tính? {#why-linearity}

Hầu hết các hệ thống kiểu theo dõi một giá trị **là gì**. Tính tuyến tính bổ sung một câu hỏi trực giao: bạn được phép dùng nó **bao nhiêu lần**. Đó chính xác là câu hỏi bạn đặt ra khi một giá trị đại diện cho một *tài nguyên*:

| Tài nguyên | Vấn đề khi thiếu tính tuyến tính | Khế ước tài nguyên mong muốn |
|---|---|---|
| File handle | Đóng hai lần / rò rỉ | Phép đóng chạy **đúng** (tuyến tính) hoặc **nhiều nhất** (affine) một lần |
| Lock guard | Mở khóa hai lần / không bao giờ mở | `MutexGuard` không thể thoát khỏi vùng đã lấy khóa |
| Kết nối mạng | Rò rỉ socket | Mọi `Connection` đều kết thúc bằng `.close()` — kiểm chứng tĩnh |
| Giao dịch cơ sở dữ liệu | Vô tình commit hai lần | `Tx` bị tiêu thụ bởi `commit()` hoặc `rollback()`, không bao giờ cả hai |
| Nonce mật mã | Tái sử dụng nonce | `Nonce` là tuyến tính — tái sử dụng là lỗi kiểu |
| Quyền năng vật lý | Vô tình nhân bản | `AdminToken` chỉ dùng một lần cho mỗi thao tác |
| Bộ đệm GPU | Giải phóng sau khi gỡ ánh xạ | Ánh xạ tiêu thụ bộ đệm, gỡ ánh xạ khôi phục lại nó |
| Đầu gửi một lần | Gửi hai lần | `oneshot.Sender<T>` di chuyển vào `.send(v)` và biến mất |

Giải pháp của Verum — lấy cảm hứng từ **lý thuyết kiểu cấu trúc con** (Girard, Wadler) và **Linear Haskell** — là một thuộc tính hạng nhất ngay trên định nghĩa kiểu. Trình biên dịch khi đó sẽ từ chối để bạn nhân bản hoặc bỏ rơi những giá trị không được phép nhân bản hay bỏ rơi.

### So sánh với các hướng tiếp cận khác {#compared-with-alternatives}

| Hướng tiếp cận | Giới hạn | Verum |
|---|---|---|
| Move/borrow của Rust | Tính tuyến tính mang tính ngầm định — mọi kiểu không phải `Copy` đều là affine, không có cách nào cấm việc drop. Trait `Drop` chạy khi thoát phạm vi. | Từ khóa `linear` tường minh ép phải tiêu thụ; `affine` khớp với mặc định của Rust. |
| `unique_ptr` của C++ | Không cho nhân bản, nhưng hàm hủy do trình biên dịch chèn đồng nghĩa bạn **luôn** drop — không có kiểm tra "bắt buộc phải tiêu thụ". | `linear` chứng minh tĩnh việc tiêu thụ. |
| `LinearTypes` của Haskell | Tính tuyến tính nằm trên mũi tên hàm (`a %1 -> b`), không nằm trên kiểu. Dài dòng khi lan truyền. | Tính tuyến tính nằm trên **kiểu** — tự động lan truyền qua bản ghi/biến thể. |
| Kiểu phiên (ví dụ `session-haskell`) | Là DSL tách biệt, khó trộn lẫn với mã thông thường. | Kiểu phiên trở thành giá trị tuyến tính thông thường — chung một mô hình. |
| Trình quản lý tài nguyên lúc chạy | Đóng hai lần chỉ bị bắt khi chạy, nếu may mắn bắt được. | Bị bộ kiểm tra kiểu bắt ngay trước khi chương trình chạy. |

## Ba loại tài nguyên {#the-three-resource-kinds}

Mỗi kiểu trong Verum đều có một **loại tài nguyên** (resource kind) — một phân loại mà trình biên dịch suy ra từ định nghĩa kiểu.

```
ResourceKind = Copy      // sử dụng không hạn chế
             | Affine    // nhiều nhất một lần
             | Linear    // đúng một lần
```

Các quy tắc:

- Một giá trị thông thường được sử dụng **không hạn chế**. Với ràng buộc `T: Copy`, bộ kiểm tra xác minh phần triển khai `Copy` chuẩn tắc dựa trên các trường lưu trữ và phần tải biến thể. Một tham chiếu bất biến có thể được nhân bản. Các tham chiếu độc quyền và các phần tải affine hoặc tuyến tính bị từ chối. Một trường tổng quát kiểu `T` đòi hỏi bằng chứng `T: Copy`. Một chuyên biệt hóa `Drop` có thể cùng tồn tại khi các đối số kiểu của nó loại trừ mọi trường hợp được bao phủ bởi `Copy`.
- Một kiểu là **Affine** nếu nó được khai báo `affine` **hoặc** có bất kỳ trường nào là Affine.
- Một kiểu là **Linear** nếu nó được khai báo `linear` **hoặc** có bất kỳ trường nào là Linear.

Đây là *quy tắc lây lan* (contagion rule): các vùng chứa cấu trúc **kế thừa** kỷ luật tài nguyên nghiêm ngặt nhất trong số bất kỳ phần tải nào của chúng. Đây là yếu tố giúp tính tuyến tính kết hợp được với nhau mà không cần chú thích thêm.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile tự động là Affine — phần tải Some là Affine
```

## Cú pháp {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Mặc dù Verum chỉ chỉ định `let`, `fn`, và `is` là các từ khóa từ vựng
cốt lõi, cả `linear` lẫn `affine` đều là các token dành riêng trong lexer
và bị từ chối ở vị trí ràng buộc biến (`E071`).

### Ví dụ cú pháp {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// kiểu tổng quát với nội dung nhận biết tính tuyến tính
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> tự động là Linear do quy tắc lây lan.
```

## Ví dụ đầu tiên — tệp không thể quên đóng {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f đã được di chuyển vào lời gọi này; nó đã bị tiêu thụ.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Sử dụng:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // mượn, không tiêu thụ
    close(f);                    // tiêu thụ ngay tại đây
    // close(f); // LỖI: f đã bị tiêu thụ trước đó
}
```

Nếu bạn quên `close(f)`, `f` chỉ đơn giản bị *bỏ rơi* (drop) — điều mà `affine` cho phép. Nếu bạn muốn việc đóng tệp là **bắt buộc**, hãy khai báo nó là tuyến tính (`linear`):

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // LỖI ở cuối phạm vi: f là giá trị tuyến tính và chưa được tiêu thụ
}
```

Cùng chương trình đó giờ đây từ chối biên dịch cho đến khi bạn gọi `close(f)` trên mọi nhánh luồng điều khiển.

## Di chuyển, mượn, tiêu thụ {#moving-borrowing-consuming}

Có ba thao tác tồn tại trên mọi giá trị; tính tuyến tính thay đổi những thao tác nào được phép.

| Thao tác | Copy | Affine | Linear |
|---|---|---|---|
| Sao chép ngầm định `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Di chuyển `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Bỏ rơi (kết thúc phạm vi, không có bên tiêu thụ) | ✓ | ✓ | ✗ |
| Mượn `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Khớp mẫu không ràng buộc biến | ✓ | ✓ | ✗ |

Phép mượn **luôn** được phép bất kể tính tuyến tính. Một tham chiếu không bao giờ tiêu thụ đích của nó:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` nhận một tham chiếu dùng chung; phía gọi vẫn sở hữu kết nối tuyến tính sau khi lời gọi trả về.

## Tiêu thụ bằng khớp mẫu {#consuming-by-pattern-matching}

Tháo cấu trúc một bản ghi tuyến tính sẽ tiêu thụ nó và tách ra từng trường riêng lẻ, mỗi trường mang loại tài nguyên của riêng mình:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o bị tiêu thụ; slot là Linear
    slot.take().unwrap()         // slot bị tiêu thụ tại đây
}
```

Đối với một kiểu *biến thể* tuyến tính, mọi nhánh của `match` đều phải tiêu thụ phần tải:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // tiêu thụ sock
    Live(conn)      => conn.shutdown(),  // tiêu thụ conn
    Closed          => {},                // không có gì để tiêu thụ
}
```

Trình biên dịch xác minh rằng **mọi** nhánh đều xử lý hết phần tải. Rơi qua một nhánh mà không tiêu thụ phần tải sẽ gây ra lỗi kiểu (`linear`) hoặc cảnh báo (`affine` + `@must_use`).

## Tách một giá trị tuyến tính {#splitting-a-linear-value}

Đôi khi một giá trị tuyến tính cần tách thành hai, chẳng hạn tách một kết nối song công hoàn toàn thành đầu đọc và đầu ghi:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Cả hai nửa trả về đều kế thừa tính tuyến tính, nên phía gọi vẫn phải tiêu thụ từng nửa một.

Tháo cấu trúc một tuple affine hoặc tuyến tính có tên thuộc quyền sở hữu (`let (key, value) = entry;`, bao gồm các mẫu từng phần như `let (key, _) = entry;` và các bí danh kiểu trong suốt) sẽ chuyển giao trực tiếp quyền sở hữu của từng thành phần được ràng buộc mà không sao chép, và thu hồi các thành phần bị bỏ qua khi thoát phạm vi trên cả Tầng 0 lẫn Tầng 1 AOT. Việc di chuyển một thành phần affine hoặc tuyến tính ra khỏi một tham chiếu đã giải tham chiếu hoặc thông qua một phép di chuyển trường trái phép vẫn bị từ chối.

## Mượn một giá trị tuyến tính {#borrowing-a-linear-value}

Tính tuyến tính **không** phá vỡ tham chiếu. Một `&T` hoặc `&mut T` trỏ tới một `T` tuyến tính vẫn là một phép mượn có thể sao chép tự do trong suốt vòng đời của nó:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db vẫn còn sống và mang tính tuyến tính; phải được tiêu thụ bên dưới
    db.close();
}
```

Quy tắc kinh nghiệm: **tính tuyến tính chi phối quyền sở hữu, tham chiếu chi phối vòng đời.** Chúng kết hợp trực giao với nhau, và CBGR (hệ thống tham chiếu thế hệ dựa trên quyền năng) bảo đảm an toàn phía vòng đời mà không cần bộ thu gom rác (GC).

## Mũi tên hàm tuyến tính {#linear-function-arrows}

Verum sử dụng tính tuyến tính ở mức kiểu, không phải mức mũi tên hàm. Tuy nhiên có một trường hợp mà mũi tên hàm trở nên quan trọng: **bộ tiêu thụ bậc cao**. Một closure tiêu thụ một đối số tuyến tính không thể tự bị nhân bản, nếu không đối số đơn lẻ của nó sẽ bị tiêu thụ hai lần. Trình biên dịch tự động suy diễn điều này:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// Closure truyền vào được coi là bắt giữ tuyến tính nếu nó di chuyển
// một giá trị tuyến tính vào môi trường của mình.
```

Bạn hiếm khi cần bận tâm đến điều này một cách tường minh; các quy tắc bắt giữ của closure tự động suy ra loại phù hợp.

## Tính tuyến tính và bất đồng bộ {#linearity-and-async}

Một `async fn` nhận tham số tuyến tính sẽ tiêu thụ nó một lần khi
được gọi. Việc khởi tạo (spawn) một tác vụ bắt giữ dữ liệu tuyến tính tạo ra
một tay cầm tác vụ không thể được await hoặc nhân bản quá một lần:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // LỖI: task bắt giữ dữ liệu tuyến tính và đã được await rồi
}
```

Một tác vụ hoặc `Future<T>` bắt giữ dữ liệu tuyến tính sẽ kế thừa tính
tuyến tính và phải được tiêu thụ một lần.

## Các mẫu thiết kế: API tuyến tính chuẩn tắc {#patterns-canonical-linear-apis}

### Trạng thái kiểu thông qua tham số self tuyến tính {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Mỗi phép chuyển trạng thái đều **tiêu thụ** trạng thái cũ và **sinh ra** trạng thái mới. Trình biên dịch chứng minh được rằng bạn không bao giờ có thể gửi dữ liệu trên một kết nối đã đóng hoặc đóng kết nối hai lần.

### Bộ dựng bảo đảm đầy đủ tại thời điểm biên dịch {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` chỉ gọi được sau `.host(..)` và `.auth(..)`. Các bộ dựng trung gian mang tính tuyến tính, nên bạn không thể bỏ dở giữa chừng.

### Kênh một lần {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // tiêu thụ Sender, không thể gửi hai lần
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Thẻ quyền năng {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n bị tiêu thụ; không thể tái sử dụng
    ...
}
```

Tái sử dụng nonce — cái bẫy kinh điển trong mật mã học — trở thành một *lỗi kiểu*. Không cần kiểm tra lúc chạy, không cần kỷ luật duyệt mã thủ công.

## Tương tác với các tính năng khác {#interaction-with-other-features}

### Với kiểu tinh chỉnh {#with-refinement-types}

Tính tuyến tính và kiểu tinh chỉnh trực giao với nhau. Bạn có thể có một kiểu tuyến tính được tinh chỉnh:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Kiểu tinh chỉnh được kiểm tra bởi SMT; tính tuyến tính được kiểm tra bởi bộ theo dõi tài nguyên. Cái này không thay thế cho cái kia.

### Với hệ thống ngữ cảnh {#with-context-system}

Một giá trị tuyến tính đi qua ranh giới ngữ cảnh vẫn giữ nguyên tính tuyến tính:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx bị tiêu thụ bởi action, hoặc action trả về lỗi
}
```

### Với CBGR (tham chiếu ba tầng) {#with-cbgr-three-tier-references}

Tham chiếu không tiêu thụ giá trị, bất kể ở tầng nào:

| Tham chiếu | Tương tác với `T` tuyến tính |
|---|---|
| `&T` | Mượn một `T` tuyến tính mà không tiêu thụ. Vòng đời do CBGR quản lý. |
| `&mut T` | Mượn độc quyền; phía gọi lấy lại quyền sở hữu sau khi phép mượn kết thúc. |
| `&checked T` | Cùng ngữ nghĩa; có chứng minh vòng đời tại thời điểm biên dịch. |
| `&unsafe T` | Phía gọi phải tự giải trình vì sao phép mượn không vi phạm tính tuyến tính. |

### Với đồng mẫu {#with-copatterns}

Một luồng `cofix` có thể sinh ra các giá trị tuyến tính nếu phía tiêu thụ dẫn động nó một cách tuyến tính. Đây là cách các bộ sinh `async` bảo toàn ngữ nghĩa một lần (one-shot).

## Các bẫy thường gặp {#common-pitfalls}

### "Tôi không thể dùng `match` vì mọi nhánh đều di chuyển giá trị" {#i-can-t-use-match-because-every-arm-moves-the-value}

Đó chính là mục đích. Nếu mọi nhánh đều di chuyển giá trị tuyến tính ra ngoài, trình biên dịch sẽ hài lòng. Nếu có nhánh không tiêu thụ, bạn nhận được lỗi — và đó là một lỗi thật sự: rò rỉ tài nguyên trên nhánh đó.

### "Tôi cần chia sẻ một giá trị tuyến tính giữa các tác vụ" {#i-need-to-share-a-linear-value-between-tasks}

Bạn không thể — điều đó sẽ vi phạm nguyên tắc tiêu thụ một lần. Hãy bọc nó trong `Shared<Cell<T>>` hoặc truyền nó qua một kênh tới tác vụ tiêu thụ. "Sở hữu dùng chung" và "tính tuyến tính" mâu thuẫn nhau; giá trị tuyến tính chỉ thuộc về đúng một bên tiêu thụ.

### "Tôi muốn kiểu tuyến tính, nhưng trường của tôi là `Int`, vốn là Copy" {#i-want-linear-but-my-field-is-int-which-is-copy}

Tính tuyến tính lan truyền **lên trên**, không lan truyền **xuống dưới**. Một bản ghi tuyến tính có thể chứa các trường `Copy`; việc đọc các trường đó qua khớp mẫu sẽ tiêu thụ bản ghi và giải phóng các giá trị nguyên thủy. Các giá trị nguyên thủy sau đó có thể sử dụng tự do.

### "Trong Rust, `Drop` tự chạy hàm hủy cho tôi, tại sao Verum lại khác?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Từ khóa `linear` của Verum chủ đích cấm sự tiện lợi này bởi vì **việc drop âm thầm che giấu lỗi**. Nếu bạn muốn tự động dọn dẹp khi thoát phạm vi, hãy dùng `affine` kèm thuộc tính `@must_use` — trình biên dịch sẽ cảnh báo bạn chứ không chặn bạn.

### "Tôi quên tiêu thụ trong một nhánh của câu lệnh `if`" {#i-forgot-to-consume-in-one-branch-of-an-if}

Bộ kiểm tra tài nguyên yêu cầu một giá trị tuyến tính phải được tiêu thụ dọc theo **mọi** nhánh luồng điều khiển có thể đi tới. Nếu một nhánh tiêu thụ `tx` (ví dụ `tx.commit()`) còn nhánh kia rơi qua mà không tiêu thụ, trình biên dịch sẽ từ chối hàm đó. Hoặc tiêu thụ `tx` trên mọi nhánh (`tx.commit()` hoặc `tx.rollback()`), hoặc dời lời gọi tiêu thụ ra sau biểu thức `if`.

## Tính tuyến tính và kiểu tổng quát {#linearity-and-generics}

Một hàm tổng quát trên `T: Any` được phép bất kể loại tài nguyên của `T` là gì, nhưng trình biên dịch vẫn lan truyền các ràng buộc loại:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Nếu được gọi với `T` tuyến tính, đối số `v` phải đi vào đúng một nơi sử dụng — trong trường hợp này là vào `Some(v)`, tức một lần sử dụng. Mã tổng quát không cần quan tâm; thể hiện hóa cụ thể sẽ chịu trách nhiệm kiểm tra.

Để yêu cầu tường minh một loại, hãy dùng **ràng buộc tuyến tính**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// chỉ gọi được khi T là Copy hoặc Affine, không bao giờ cho Linear
```

Một hàm cần nhân bản ngầm định một tham số chưa biết có thể yêu cầu `T: Copy`. Phía gọi phải cung cấp khai báo phù hợp.

Các giao diện khai báo đã biên dịch lưu giữ các kiểu tham số và kiểu kết quả nguồn tách biệt khỏi quy ước gọi đã xóa kiểu. Nhờ vậy kết quả hàm tạo và các ràng buộc khả gọi có thể cung cấp chứng nhân sở hữu tổng quát sau khi tuần tự hóa, liên kết và chuyên biệt hóa. Bằng chứng khai báo bị thiếu vẫn giữ trạng thái chưa biết; một kiểu trả về đã xóa kiểu hoặc một gợi ý kiểu dạng văn bản không thể cấp phép chuyển giao quyền sở hữu. Việc bảo toàn siêu dữ liệu này không đồng nghĩa với việc dọn dẹp tổng quát hoàn chỉnh hay bao phủ đầy đủ hàm hủy mã gốc.

## Tính tuyến tính và giao thức {#linearity-and-protocols}

Các phương thức giao thức có thể nhận `self`, `&self`, hoặc `&mut self`. Trên một kiểu tuyến tính, `fn(self)` **tiêu thụ** đối tượng nhận:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // tiêu thụ
    fn size(&self) -> Int { fs_size(self.fd) } // mượn
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Các giao thức muốn cho phép kiểu tuyến tính triển khai phải khai báo đối tượng nhận một cách cẩn trọng — nếu không, các kiểu triển khai sẽ không thể cung cấp phương thức đó.

## Trạng thái triển khai {#implementation-status}

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| `type_def` với `linear` / `affine` | **Ổn định** | khai báo ở cấp độ kiểu |
| Theo dõi loại tài nguyên | **Ổn định** | ba loại: Copy / Affine / Linear |
| Quy tắc lây lan (loại theo trường) | **Ổn định** | bản ghi kế thừa loại nghiêm ngặt nhất của các trường |
| Tiêu thụ một lần trên `self` tuyến tính | **Ổn định** | cưỡng chế trong quá trình suy diễn |
| Kiểm tra drop qua các nhánh `if`/`match` | **Đang trưởng thành** | mọi nhánh phải tiêu thụ / di chuyển tương đương nhau |
| Kiểm tra drop qua vòng lặp | **Thử nghiệm** | được bao phủ bởi bộ kiểm tra tính tuyến tính |
| Ràng buộc loại `Linear` / `Affine` trong generics | **Thử nghiệm** | bộ phân tích cú pháp hiểu được, suy diễn mới hoàn thiện một phần |
| Tháo cấu trúc tuple affine và tuyến tính | **Được hỗ trợ** | biến cục bộ sở hữu có tên, tham số, dạng từng phần `(k, _)`, và bí danh trong suốt trên cả Tầng 0 và Tầng 1 AOT |
| Chuyển giao affine vào bản ghi và biến thể | Một phần | các khai báo cục bộ đã phân giải trong trình thông dịch; quyền sở hữu tổng quát vẫn chưa hoàn thiện |
| Tự động hủy ở mã gốc | Chưa hoàn thiện | bổ từ tài nguyên không bảo đảm hàm hủy mã gốc sẽ được thực thi |
| Mũi tên đa hình theo tính tuyến tính | Chưa hỗ trợ | — |

Các bộ kiểm thử tuân thủ nằm trong `vcs/specs/L0-critical/memory-safety/`
(bao gồm `cbgr-analysis/linear_types.vr` và
`linear_unconsumed_on_one_branch.vr`). Kiểm tra sử dụng tại thời điểm biên
dịch và dọn dẹp tại thời điểm thực thi là hai yêu cầu tách biệt; vượt qua
một yêu cầu không đồng nghĩa yêu cầu còn lại đã đạt.

## Câu hỏi thường gặp {#faq}

**Tính tuyến tính có được `&T` kế thừa không?** Không. Tham chiếu luôn không bị hạn chế; chỉ chủ sở hữu bên dưới mới được theo dõi.

**Tôi có thể triển khai `Clone` cho một kiểu tuyến tính không?** Có. Một hàm `clone` tường minh có thể tạo ra một tài nguyên mới mang nghĩa vụ tiêu thụ riêng của nó. Việc khai báo dấu đánh dấu `Copy` chuẩn tắc trên cùng vùng lưu trữ tuyến tính sẽ sinh lỗi E405.

**Tính tuyến tính có ảnh hưởng hiệu năng thực thi không?** Không. Đây là kỷ luật tại thời điểm biên dịch. Mã sinh ra giống hệt mã mà một lập trình viên Rust viết bằng tay.

**Thế còn `Shared<T>` và `Heap<T>` thì sao?** `Shared<T>` dùng đếm tham chiếu nên có thể nhân bản được, vì vậy nó không thể bọc trực tiếp một phần tải tuyến tính. `Heap<T>` là một hộp sở hữu duy nhất và mang được phần tải tuyến tính một cách tự do.

**Sự khác biệt với quyền sở hữu của Rust là gì?** Các kiểu không phải `Copy` của Rust vốn đã là affine — chỉ di chuyển, có thể drop. Verum bổ sung tầng **tuyến tính** (`linear`) cho các kiểu bắt buộc phải tiêu thụ, và biến cả hai mức thành khai báo hạng nhất ngay trên kiểu.

**Tôi có thể trộn các trường tuyến tính và phi tuyến tính không?** Có. Loại của bản ghi là loại mạnh nhất trong các trường của nó. Đọc một trường phi tuyến tính bằng khớp mẫu vẫn tiêu thụ bản ghi đó.

## Xem thêm {#see-also}

- [Tham chiếu và CBGR](./references.md) — cách phép mượn tương tác với tính tuyến tính.
- [Mô hình bộ nhớ](./memory-model.md) — ngữ nghĩa move/copy/drop trong Verum.
- [Công thức kiểu trạng thái (Typestate)](../cookbook/shape-safe.md) — một ví dụ typestate hoàn chỉnh.
- [Hệ thống ngữ cảnh](./context-system.md) — tiêm phụ thuộc thân thiện với tính tuyến tính.
