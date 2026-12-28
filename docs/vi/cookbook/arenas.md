---
title: "Arena cho cây phân tích cú pháp"
description: "Cấp phát hàng loạt, giải phóng hàng loạt. Bỏ qua CBGR trên từng đối tượng cho tác vụ theo phạm vi yêu cầu."
locale: "vi"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/vi/docs/cookbook/arenas"
---

# Arena {#arenas}

Một arena cấp phát trong O(1) bằng cách tịnh tiến con trỏ đẩy (bump-pointer), không bao giờ
giải phóng từng phần tử riêng lẻ, và làm mất hiệu lực mọi đối tượng cùng lúc chỉ với một lời gọi
`reset()`.

`GenerationalArena` **không** triển khai `Drop`: bộ nhớ được giải phóng
bằng lời gọi `destroy()` tường minh, trong khi `reset()` giải phóng các khối (chunk) tăng trưởng
đã ngừng dùng, giữ lại bộ đệm đang hoạt động để tái sử dụng và tăng bộ đếm thế hệ.
Không thao tác nào trong số đó tự động diễn ra khi một biến ra khỏi phạm vi.

**Khi nào nên dùng arena:**

- Cây phân tích cú pháp trong một lượt phân tích đơn lẻ.
- Các đối tượng vòng lặp trò chơi trong một khung hình đơn lẻ.
- Cấp phát theo phạm vi yêu cầu trong một yêu cầu HTTP đơn lẻ.
- Bất kỳ tác vụ nào có «vòng đời theo lô» (batch lifetime) được xác định rõ.

---

## Bắt đầu nhanh {#quick-start}

Cấp phát byte từ một `GenerationalArena` có thể tăng trưởng, kiểm tra quyền sở
hữu con trỏ và số lần cấp phát, làm mất hiệu lực toàn bộ lô trong O(1) thông qua
`reset()`, và giải phóng các bộ đệm nền bằng `destroy()`:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="Đây là byte arena, không phải slotmap"}
`GenerationalArena` **không phải kiểu tổng quát (generic)**, và không có `ArenaHandle<T>`,
`insert`, `get`, `get_mut` hay `remove`. Nó là bộ cấp phát đẩy (bump allocator) trên các khối byte:
`alloc` trả về một **địa chỉ** thô (`Int`), và một bộ đếm thế hệ dùng chung duy nhất
sẽ làm mất hiệu lực mọi tham chiếu đang tồn tại cùng lúc khi gọi `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena kích thước cố định (không tăng trưởng):
let mut fixed = GenerationalArena.new(4096);       // dung lượng tính bằng BYTE

// Arena có thể tăng trưởng với cơ chế ghim khối không giới hạn (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // trả về 0 nếu thất bại
let aligned = arena.alloc_aligned(64, 32);         // không tự động tăng trưởng trên nhánh này

arena.used()        // số byte đã cấp phát trên mọi khối còn sống
arena.capacity()    // dung lượng byte trên mọi khối còn sống
arena.remaining()   // số byte còn lại trong khối đang hoạt động trước khi tăng trưởng
arena.alloc_count() // số lần cấp phát riêng lẻ kể từ lần reset cuối
arena.generation()  // dấu thế hệ cho một ThinRef trỏ vào arena này
arena.contains_ptr(addr)                           // kiểm tra cả khối đang hoạt động + khối đã ngừng dùng
```

Khi khối đang hoạt động của một arena có thể tăng trưởng bị đầy, `alloc` sử dụng cơ chế
**tăng trưởng ghim theo khối** (chunked pinning growth): nó cấp phát một khối mới đã được điền số 0
và ghim cố định khối trước đó tại chỗ thay vì di dời hay giải phóng vùng nhớ cũ. Do đó, các con trỏ thô
và handle vùng nội bộ hiện có vẫn giữ nguyên hiệu lực tại đúng địa chỉ của chúng xuyên suốt quá trình
tăng trưởng cho đến khi bị tua ngược bởi `restore()`, mất hiệu lực bởi `reset()`, hoặc giải phóng bởi
`destroy()`. Đặt `max_capacity = 0` trong `ArenaConfig.custom` cho phép tăng trưởng không giới hạn; bất kỳ
giá trị `max_capacity` dương nào sẽ giới hạn tổng dung lượng gộp trên toàn bộ các khối còn sống.

`alloc_aligned` **không** kích hoạt tự động tăng trưởng: nó trả về `0` nếu phép cấp phát
căn chỉnh vượt quá dung lượng khối đang hoạt động, vì các khối mới cấp phát chỉ đảm bảo
căn chỉnh cơ sở `ARENA_ALIGNMENT` (8 byte) chứ không đảm bảo căn chỉnh tùy ý của bên gọi.
Hãy định kích thước ngay từ đầu cho những arena đòi hỏi căn chỉnh cao hơn:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Thế hệ (generation) là yếu tố giúp phát hiện con trỏ cũ thay vì để nó lơ lửng trong im lặng.
`arena.generation()` là giá trị được đóng dấu vào một `ThinRef` dựng trên vùng nhớ của arena,
để sau khi gọi `reset()`, phép kiểm tra CBGR trên tham chiếu đó sẽ thất bại với lỗi
`UseAfterFreeError` thay vì đọc phải các byte đã được tái chế.

```verum
arena.reset();      // giải phóng các khối đã ngừng dùng, đặt lại `used` của khối đang hoạt động về 0,
                    // giữ lại bộ đệm đang hoạt động để tái sử dụng và tăng thế hệ
arena.destroy();    // giải phóng mọi khối (đã ngừng dùng + đang hoạt động)
```

---

## Cấp phát theo phạm vi ngữ cảnh {#context-scoped-allocation}

`GenerationalArena` **không** triển khai `Allocator`, nên không thể gắn vào
`AllocationContext`. Bộ cấp phát đẩy có triển khai `Allocator` là
`MemStackAllocator` — bốn kiểu triển khai `Allocator` gồm
`GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` và
`MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` là một CÂU LỆNH, không phải biểu thức: khối lệnh không có giá trị trả về,
    // nên kết quả được truyền ra ngoài qua một biến khai báo bên ngoài khối.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // tua lại O(1) cho lượt phân tích tiếp theo
    Result.Ok(ast.unwrap())
}
```

Bên trong khối `provide`, các hàm khai báo `using [AllocationContext]` sẽ điều hướng
các phép cấp phát của chúng qua `bump`. Ra khỏi khối, bộ cung cấp bao ngoài sẽ tiếp tục
đảm nhiệm. `bump.bytes_used()` và `bump.peak()` báo cáo mức dung lượng dự trữ mà lô tác vụ
đã thực sự sử dụng.

---

## Phạm vi lồng nhau — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Phạm vi của arena là tường minh chứ không theo phạm vi từ vựng, và việc lồng nhau được
thực hiện bằng cách lưu và khôi phục ảnh chụp nhanh (snapshot):

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // giải phóng các khối sau mốc đánh dấu và tua lại con trỏ đẩy đang hoạt động
```

`restore` tua ngược xuyên qua ranh giới các khối nếu arena đã tăng trưởng sau `mark`:
nó giải phóng khối đang hoạt động hiện tại cùng mọi khối đã ngừng dùng mới hơn, kích hoạt lại
khối tại thời điểm chụp ảnh, và hoàn tác con trỏ đẩy lẫn `alloc_count` của khối đó.
`restore` trả về `Bool`, và trả về **`false`** khi ảnh chụp đã quá hạn (thuộc arena khác,
có `reset()` hoặc `destroy()` xen giữa, hoặc ảnh chụp từ một nhánh tua ngược đã bị hủy).
Hãy kiểm tra giá trị trả về thay vì bỏ qua nó: kết quả `false` nghĩa là việc hoàn tác
đã không xảy ra.

:::warning{title="restore yếu hơn reset"}
`restore` tua ngược **mà không** tăng bộ đếm thế hệ. Do đó, các tham chiếu thô trỏ vào
khoảng vùng nhớ bị hoàn tác sẽ trở nên mất hiệu lực về mặt địa chỉ (và các khối được giải phóng
sẽ bị gỡ ánh xạ) trong khi vẫn **hợp lệ** về thế hệ đối với kiểm tra CBGR.
`reset()` mới là thao tác tăng thế hệ và giúp phát hiện các tham chiếu cũ.
Chỉ dùng `restore` khi không có tham chiếu nào thoát ra ngoài mốc ảnh chụp.
:::

---

## Mẫu thiết kế — bộ phân tích cú pháp dùng arena {#pattern-parser-with-arena}

Vì arena làm việc trực tiếp với byte và địa chỉ, một cây có kiểu trên đó được xây dựng
giống như mọi cây dựa trên chỉ số: các nút nằm trong một `List`, còn arena hậu thuẫn
cho vòng đời của cả lô chứ không phải từng nút riêng lẻ. Danh tính nút mà bộ phân tích
truyền qua lại là một chỉ số, không phải một arena handle.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Bọc lượt phân tích đó trong `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
giúp các phép cấp phát nhận biết ngữ cảnh có đặc tính giống arena: một lần giữ chỗ
trước thay vì thiết lập CBGR trên từng lần cấp phát, và tua ngược O(1) ở cuối.
`NodeId` vẫn giữ được `Copy`, nên cây không mang theo bất kỳ chú thích vòng đời nào.

---

## Hiệu năng {#performance}

Arena vượt trội hơn cấp phát heap cho từng đối tượng khi các đối tượng có kích thước nhỏ
và chia sẻ một vòng đời theo lô có phạm vi rõ ràng: nó đánh đổi N lần cấp phát riêng lẻ và
N phần đầu CBGR lấy phép cấp phát con trỏ đẩy trên các khối liên tiếp được ghim cố định
cùng một lần tăng thế hệ duy nhất khi gọi `reset()`. Hãy đo hiệu năng khối lượng công việc
trên tầng mục tiêu của bạn (`verum bench`) để đo lường mức cải thiện so với lưu trữ bằng
`Heap<T>` và `List<T>`.

---

## Cạm bẫy thường gặp {#pitfalls}

- **Không giữ địa chỉ vượt quá `reset()` hoặc `destroy()`.** Một tham chiếu
  đóng dấu thế hệ cũ sẽ thất bại khi kiểm tra CBGR ở lần giải tham chiếu tiếp theo —
  đó là cơ chế hoạt động đúng của arena, không phải lỗi cần né tránh.
- **`alloc` trả về `0` khi thất bại** thay vì một `Result`. Luôn kiểm tra giá trị `0`.
  Cấu hình cho phép tăng trưởng sẽ mở rộng bằng cơ chế ghim theo khối mà không di chuyển
  các vùng nhớ đã cấp phát trước đó; `alloc_aligned` không bao giờ tăng trưởng và trả về
  `0` nếu khối đang hoạt động không đủ chỗ cho yêu cầu đã căn chỉnh.
- **`restore` trả về `false`** khi ảnh chụp đã quá hạn (ví dụ sau `reset()` hoặc một nhánh
  tua ngược bị hủy) và giải phóng các khối được cấp phát sau ảnh chụp mà không tăng thế hệ.
  Đừng bỏ qua giá trị `Bool` đó.
- **Gọi `destroy()` tường minh.** `GenerationalArena` không có phần triển khai `Drop`.
- **Mặc định, arena không an toàn luồng (thread-safe).** Hãy dùng một arena cho mỗi luồng
  hoặc bảo vệ truy cập dùng chung bằng `Shared<Mutex<GenerationalArena>>`.
- **Không dùng arena cho dữ liệu sống lâu hơn lô tác vụ.** Các kết quả thoát ra ngoài
  phải được sao chép sang vùng lưu trữ `Heap`/`Shared` thông thường trước khi arena đặt lại
  hoặc kết thúc.

---

## Xem thêm {#see-also}

- **[mem → arena](/vi/docs/stdlib/mem#generationalarena)**
- **[mem → giao thức allocator](/vi/docs/stdlib/mem#allocator-protocol)** —
  những gì `provide AllocationContext` thực sự yêu cầu.
- **[mem → quyền năng](/vi/docs/stdlib/mem#capabilities)** — các bit quyền năng
  được đóng dấu cùng thế hệ.
- **[Hiệu năng](/vi/docs/guides/performance)** — khi nào nên dùng arena.
