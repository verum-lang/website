---
sidebar_position: 21
title: "Kiến trúc Vòng của Thư viện Chuẩn"
description: "Kiến trúc phụ thuộc không chu trình gồm chín vòng của Verum core/, các vòng gắn kết, hồ sơ thực thi và kho lưu trữ biên dịch sẵn .vbca."
locale: "vi"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/vi/docs/architecture/stdlib-ring-architecture"
---

# Kiến trúc Vòng của Thư viện Chuẩn {#standard-library-ring-architecture}

Thư viện chuẩn của Verum nằm trong một cây phân tầng duy nhất — `core/` — được điều phối bởi luật phụ thuộc được kiểm tra tự động trong `core/rings.toml` và được biên dịch sẵn trước vào kho lưu trữ mã byte nhúng (`runtime.vbca`) cùng tệp phụ trợ siêu dữ liệu nạp theo nhu cầu (`runtime.core_metadata`).

Mỗi mô-đun trong `core/` thuộc về một trong **chín vòng có thứ tự**, từ tập từ vựng nguyên thủy của ngôn ngữ ở Vòng `0` cho đến các trình khách tích hợp dịch vụ từ xa ở Vòng `5.5`. Luật điều phối rất đơn giản:

> **Một mô-đun ở vòng `N` chỉ có thể phụ thuộc vào các vòng `< N`, hoặc phụ thuộc không chu trình bên trong vòng `N`. Cạnh hướng lên không bao giờ tồn tại, và chu trình nội vòng bị cấm bên ngoài các vòng gắn kết được khai báo tường minh.**

```verum
// Lệnh mount chọn lọc tường minh giữ cho các phụ thuộc vòng thấp luôn minh bạch:
// mount trực tiếp mô-đun con định nghĩa nhắm vào Vòng 0 thay vì mô-đun gộp ở Vòng 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Bắt đầu nhanh {#quick-start}

Kết hợp các phép nguyên thủy Vòng 0 (`core.base`, `core.collections.list`,
`core.text.text`) từ kho lưu trữ `core/` đã biên dịch sẵn trong một kịch bản
chạy được duy nhất (Vòng 1 chứa tầng `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — và
Vòng 2 cung cấp các mô-đun gộp `core.collections` và `core.text`):

```verum
/// Vòng 0 (`core.base`, `core.collections.list`, `core.text.text`) phối hợp cùng nhau trong một kịch bản.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Tại sao dùng một thư viện `core/` phân tầng duy nhất {#single-layered-core}

### Mô hình Tư duy {#mental-model}

Thay vì tách thư viện chuẩn qua các crate riêng lẻ `core`, `alloc` và `std` — nơi các giao thức và bộ điều hợp giống nhau phải bị sao chép qua ranh giới crate — Verum tổ chức toàn bộ thư viện thành **một cog `core/` thống nhất** được biên dịch vào `runtime.vbca`. Các tập con năng lực đặc thù cho từng đích biên dịch được chọn tại thời điểm biên dịch thông qua các hồ sơ `@cfg(runtime = ...)` thay vì chuyển đổi giữa các crate thư viện.

### Hồ sơ Thực thi (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Hồ sơ | Bộ chọn `@cfg` | Cấu hình Runtime (`core.runtime`) | Năng lực & Trường hợp sử dụng mục tiêu |
|---|---|---|---|
| Đầy đủ (`Full`) | `@cfg(runtime = "full")` | `FullRuntime` | Bộ thực thi bất đồng bộ chia sẻ công việc (work-stealing), bộ cấp phát heap CBGR, luồng HĐH, trình điều khiển I/O bản địa (`io_uring` / `kqueue` / `IOCP`) |
| Đơn luồng (`Single-thread`) | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Vòng lặp sự kiện bất đồng bộ đơn luồng cho WASM và các môi trường hạn chế tài nguyên |
| Không bất đồng bộ (`No-async`) | `@cfg(runtime = "no_async")` | `SyncRuntime` | I/O đồng bộ có chặn và đa luồng không cần bộ lập lịch bất đồng bộ |
| Không heap (`No-heap`) | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Bộ cấp phát ngăn xếp, arena và vùng nhớ cố định (`core.runtime.stack_alloc`) không dùng heap động |
| Nhúng (`Embedded`) | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Các intrinsic lõi tối thiểu, bộ đệm vòng tĩnh và trình xử lý panic bare-metal cho vi điều khiển |
| Không runtime (`No-runtime`) | `@cfg(runtime = "none")` (cũng là chế độ `no_runtime`) | `core.sys.no_runtime` | Các stub đồng bộ (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) với khởi tạo runtime bằng không |

Trong quá trình biên dịch sẵn kho lưu trữ mặc định, `crates/verum_compiler/src/module_utils.rs` loại trừ các tệp mô-đun con được gắn cổng cho các runtime rút gọn (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — cụ thể là `core/sys/embedded.vr` và `core/sys/no_runtime.vr`) để các stub của runtime rút gọn không bao giờ xung đột với các kiểu dữ liệu của runtime đầy đủ trong `runtime.vbca`. Các cổng hệ điều hành đích và kiến trúc đích (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) vẫn được giữ nguyên trong đồ thị mô-đun để biên dịch chéo luôn nhìn thấy mọi khai báo nền tảng.

### Kỷ luật Prelude Tinh tuyển {#curated-prelude-discipline}

`core/mod.vr` thực thi một quy luật đưa vào nghiêm ngặt đối với `core.prelude`: **một tên chỉ được đưa vào prelude nếu văn phạm ngôn ngữ, bộ kiểm tra kiểu hoặc `@derive` yêu cầu nó phải luôn nằm trong phạm vi ở mọi nơi**.

- Prelude tái xuất tường minh các mô-đun con `base` được tuyển chọn (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, các giao thức `iterator` lõi và hàm tạo dải giá trị, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, các trình định dạng gỡ lỗi do trình biên dịch nhắm tới (`text.format.{format_debug, format_debug_text}`), cùng `List`, `Map`, `Set` được mount trực tiếp từ các mô-đun con định nghĩa ở Vòng `0` (`collections.{list,map,set}`).
- Các tiện ích miền, nguyên thủy đồng bộ hóa, hàm toán học và các dịch vụ `context` chuẩn (`Database`, `Logger`, `Clock`, `FileSystem`) không bao giờ được xuất mặc định — mã nguồn phải mount chúng một cách tường minh, tuân thủ nguyên tắc phụ thuộc tường minh của Verum.

---

## 2. Luật Phụ thuộc Chín Vòng (`core/rings.toml`) {#nine-ring-dependency-law}

Việc phân tầng của `core/` được khai báo dưới dạng dữ liệu trong `core/rings.toml`. Các vòng sử dụng chỉ số số học — bao gồm cả các chỉ số phân số (`0.5`, `1.5`, `5.5`) — vì luật phụ thuộc chỉ so sánh thứ tự số học (`ring(src) < ring(dst)`). Việc chèn thêm một ranh giới ngữ nghĩa trung gian chỉ tốn một mục TOML mà không cần đánh số lại các vòng hiện có.

```mermaid
flowchart BT
    R0["Vòng 0 · primitive (gắn kết)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Vòng 0.5 · contract<br/>context.random, base.serde"]
    R1["Vòng 1 · platform (gắn kết)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Vòng 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Vòng 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Vòng 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Vòng 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Vòng 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Vòng 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Danh sách Đầy đủ Các Vòng {#complete-ring-roster}

Mọi mô-đun thư viện chuẩn và quy tắc ghi đè mô-đun con được khai báo trong `core/rings.toml`:

| Vòng | Tên | Gắn kết | Các mô-đun được khai báo (`core/rings.toml`) | Vai trò Kiến trúc |
|---|---|---|---|---|
| `0` | `primitive` | Có (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Từ vựng ngôn ngữ được gọi tên bởi văn phạm, bộ kiểm tra kiểu, `@derive` và prelude |
| `0.5` | `contract` | Không | `context.random`, `base.serde` | Các giao thức thuần túy và hợp đồng `context` chỉ phụ thuộc vào Vòng `0`, không có cài đặt nền tảng hay I/O |
| `1` | `platform` | Có | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Ranh giới phần cứng, siêu dữ liệu đích, các nguyên thủy SIMD, lời gọi hệ thống, bộ cấp phát CBGR, thứ tự bộ nhớ, môi trường tiến trình và giá trị địa chỉ |
| `1.5` | `byte-primitive` | Không | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Tính toán thuần túy trên byte: hàm băm, MAC có khóa, entropy, thao tác thời gian hằng số, đường cong elliptic, KDF, bộ mã hóa và AEAD |
| `2` | `data` | Không | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Bộ chứa, định dạng, tuần tự hóa, toán đại số, trợ giúp SIMD cấp byte, phân tích URL, trợ giúp ngắt, I/O đồng bộ, đồng hồ hệ thống/đơn điệu, khóa đồng bộ và thuật toán giá trị |
| `3` | `runtime` | Không | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Các dịch vụ thực thi: bộ thực thi bất đồng bộ, tác vụ, kênh giao tiếp, giám sát có cấu trúc, phạm vi ngữ cảnh DI, theo dõi tín hiệu, khả năng quan sát và toán học dựa trên runtime |
| `4` | `language-services` | Không | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Siêu lập trình tại thời điểm biên dịch, bản kê khai/ký số gói, cầu nối nhân chứng minh, API kiểm chứng, kịch bản nhúng và chẩn đoán |
| `5` | `domain` | Không | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Các phân hệ ứng dụng hoàn chỉnh: trình khách SQLite/Postgres/MySQL, mạng HTTP/TLS/QUIC, bảo mật X.509/chính sách, TUI, DSL CLI/shell, bộ điều hợp |
| `5.5` | `integration-client` | Không | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Các trình khách tích hợp gọi qua mạng nằm hoàn toàn phía trên `net` (Vòng `5`) |

:::tip{title="Vị trí Tuân theo Bảo đảm, Không theo Chủ đề"}
Tên thư mục phản ánh chủ đề hướng tới người dùng, trong khi vị trí vòng phản ánh **các bảo đảm phụ thuộc**. Ví dụ, `security.cipher`, `security.aead`, `security.ecc` và `security.kdf.{hkdf,pbkdf2}` nằm dưới `core/security/` vì chúng là các thuật toán mật mã, nhưng lại đặt ở Vòng `1.5` để TLS và QUIC trong `net` (Vòng `5`) có thể mã hóa gói tin mà không tạo ra chu trình `net <-> security`. Ngược lại, `security.x509.crl_client` và `ocsp_client` thực hiện các lượt gọi HTTP nên nằm ở Vòng `5.5` phía trên `net`, trong khi việc phân tích cú pháp chứng chỉ ngoại tuyến vẫn ở Vòng `5`.
:::

---

## 3. Vòng Gắn kết, `inherited_budget` & Các Ngoại lệ được Khai báo {#cohesive-rings-and-enforcement}

### Thực thi Cơ học trong CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (được gọi qua `make check-rings`) phân tích mọi câu lệnh `mount` trên toàn bộ `core/**/*.vr` và thực thi bốn bất biến:

```bash
# Thực thi luật vòng (trả về mã thoát khác không khi có mô-đun chưa phân vòng, cạnh hướng lên, chu trình hoặc vượt ngân sách)
python3 scripts/ci/check_core_rings.py

# In thống kê đầy đủ các phụ thuộc liên mô-đun
python3 scripts/ci/check_core_rings.py --census
```

1. **Tính đầy đủ**: mọi tệp `.vr` dưới `core/` phải phân giải được về một vòng thông qua tiền tố dài nhất được khai báo trong `core/rings.toml`. Thêm một mô-đun cấp cao nhất mới mà không gán vòng sẽ làm cổng kiểm tra thất bại.
2. **Cấm cạnh hướng lên**: mọi lệnh `mount` từ vòng `rs` tới vòng `rd` với `rd > rs` đều thất bại trừ khi được liệt kê tường minh dưới `[exceptions]`.
3. **Tính không chu trình nội vòng**: các cạnh giữa hai mô-đun khác nhau trong *cùng* một vòng (`text -> collections`, `io -> time`) là cấu trúc ngang hợp lệ, nhưng bất kỳ chu trình nào giữa hai đơn vị được phân vòng riêng biệt trong một vòng không gắn kết đều làm cổng thất bại.
4. **Khả năng hiển thị đầy đủ của lệnh mount**:
   - **Mount từ gốc (`mount core.*;` / `mount core.{...};`)** được mở rộng thành đúng các mô-đun con định nghĩa được tái xuất bởi `core/mod.vr`, ngăn việc tái xuất ở gốc tuồn lậu một cạnh hướng lên vào hàng trăm tệp.
   - **Mount tương đối `super.`** được phân giải theo hệ thống tệp để các bước leo chéo mô-đun (như `mount super.super.mem.allocator.{...};`) được kiểm tra giống hệt như mount tuyệt đối.
   - **Khớp đường dẫn phân biệt hoa thường** đảm bảo macOS và Linux tính toán ra các cạnh mô-đun giống hệt nhau khi tên ký hiệu chỉ khác chữ hoa/thường với tên tệp (ví dụ `collections.List` so với `collections/list.vr`).

### Tại sao Vòng `0` và Vòng `1` lại Gắn kết {#why-ring-0-and-ring-1-are-cohesive}

Một vòng chỉ đặt `cohesive = true` khi các thành viên của nó phụ thuộc lẫn nhau do tất yếu toán học hoặc hệ thống, đến mức việc cắt chu trình sẽ ép buộc phải sao chép mã nguồn một cách giả tạo:

- **Vòng `0` (`primitive`)**: `Maybe.ok_or` chuyển đổi sang `Result` trong khi `Result.ok` chuyển đổi ngược lại thành `Maybe`; `base` và `intrinsics` dựa vào nhau; `base` dùng `List`, `Map`, `Set` và `Text` trong các chữ ký lõi trong khi `collections.list` lại dựa trên `base.{coercion,memory,ordering}`.
- **Vòng `1` (`platform`)**: các thao tác nguyên tử có chặn trong `sync.atomic` gọi các lời gọi hệ thống futex của HĐH trong `sys.{linux,darwin,windows}.thread`, trong khi `sys.windows.winsock2` yêu cầu `AtomicInt` để bảo vệ quá trình khởi tạo Winsock; `intrinsics.lowlevel` đọc `sys.linux.auxv` để thăm dò năng lực CPU trong khi `sys` xây dựng trên các intrinsic cấp thấp; `mem` gọi trực tiếp các lời gọi hệ thống bộ nhớ ảo của `sys`.

Việc kiểm tra chu trình *chỉ* bỏ qua các vòng được đánh dấu tường minh là `cohesive = true`. Mọi vòng khác (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) đều thực thi thứ tự DAG nghiêm ngặt giữa các đơn vị được bố trí bên trong.

### Phân giải Tiền tố Dài nhất & Ghi đè Mô-đun con Hẹp {#longest-prefix-resolution-narrow-submodule-overrides}

Vòng của một tệp được phân giải bằng **tiền tố dài nhất được khai báo** trong `core/rings.toml`. Điều này cho phép một thư mục hướng người dùng duy nhất trải rộng qua nhiều vòng một cách gọn gàng:

- **Ghi đè hạ bậc**: `collections.{list,map,set,slice}` và `text.{text,char,binary64}` hạ xuống Vòng `0` trong khi các bộ chứa chuyên biệt (`deque`, `btree`, `bloom`), biểu thức chính quy và định dạng vẫn ở Vòng `2`; `sync.atomic` và `net.addr` hạ xuống Vòng `1` trong khi mutex vẫn ở Vòng `2` và phân giải DNS (`net.resolve`) vẫn ở Vòng `5`; `net.url` hạ xuống Vòng `2`.
- **Ghi đè nâng bậc**: `base.serde` nâng lên Vòng `0.5` (các giao thức tuần tự hóa không được Vòng `0` sử dụng), `base.env` nâng lên Vòng `1` (truy vấn môi trường HĐH), `simd.bytes`, `sys.interrupt`, và các thuật toán giá trị (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) nâng lên Vòng `2`, và `sys.signal` nâng lên Vòng `3` cùng với `signal`.

Vì phân giải tiền tố nhìn thấy các mô-đun gộp ở đúng vòng của chúng, các tệp ở Vòng `0` phải nhập các mô-đun con định nghĩa (`mount core.collections.list.List;`) thay vì mô-đun gộp ở Vòng `2` (`mount core.collections.List;`), vốn sẽ tạo ra một phụ thuộc hướng lên.

### Chốt chặn `inherited_budget` của Vòng `0` {#the-ring-0-inheritedbudget-ratchet}

Kế thừa theo tiền tố dài nhất đồng nghĩa với việc một tệp mới được tạo bên trong `core/base/` hoặc `core/intrinsics/` sẽ âm thầm lọt vào Vòng `0` trừ khi được cấp một quy tắc ghi đè tường minh. Để ngăn phần nền tảng phình to mà không cần phải viết các mục khai báo rập khuôn cho từng tệp nguyên thủy, `[ring.0]` khai báo:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` đếm mọi mô-đun rơi vào Vòng `0` chỉ bằng cách kế thừa một tiền tố cha (loại trừ các mục được liệt kê tường minh trong `ring.0.modules`). Con số này có thể giảm tự do (và trình kiểm tra sẽ gợi ý hạ thấp ngân sách để khóa chặt các lần tinh giản); vượt quá `inherited_budget` sẽ làm CI thất bại và yêu cầu hoặc đặt tệp mới vào đúng vòng thực sự của nó, hoặc giải trình việc tăng ngân sách trong `core/rings.toml`.

### Các Ngoại lệ được Khai báo (`[exceptions]`) {#declared-exceptions-exceptions}

Khi việc di chuyển một cạnh theo bất kỳ hướng nào cũng làm suy giảm kiến trúc, `core/rings.toml` cho phép một mục có phạm vi hẹp dưới `[exceptions]`. Mọi ngoại lệ đều được **in nổi bật trong mỗi lần chạy trình kiểm tra** (không bao giờ bị ẩn) và phải ghi rõ cả lý do tại sao các phương án thay thế kém hơn lẫn thay đổi kiến trúc nào sẽ loại bỏ nó:

| Ngoại lệ được Khai báo | Lý do | Lộ trình Loại bỏ |
|---|---|---|
| `base.memory -> mem` | Kiểm tra tham chiếu CBGR ở Vòng `0` cần `AllocationHeader`, `HEADER_SIZE` và `cbgr_alloc`/`cbgr_dealloc`, trong khi `mem` phụ thuộc vào các lời gọi hệ thống `mmap` của HĐH ở Vòng `1`. | Tách `mem/header.vr` không dùng lời gọi hệ thống vào Vòng `0` và ràng buộc việc cấp phát trực tiếp qua các intrinsic CBGR (hoặc tách riêng kiểm chứng tham chiếu thuần túy khỏi các hàm hỗ trợ cấp phát). |
| `random.deterministic -> math.constants` | Lấy mẫu phân phối chuẩn Box-Muller ở Vòng `1.5` cần `PI`; nâng `random.deterministic` lên sẽ phá vỡ `math.{tensor,simple}` ở Vòng `2`, trong khi hạ `math.constants` xuống sẽ mở rộng Vòng `1` chỉ vì một nơi tiêu thụ. | Tách các bộ lấy mẫu siêu việt hoặc cung cấp hằng số tự chứa nếu Vòng `1.5` được thu hẹp chỉ còn các PRNG phân phối đều. |
| `random.deterministic -> math.elementary` | Các phân phối siêu việt (`normal_01`, `exponential`, `gamma`) cần các hàm vô hướng `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` và `floor`. | Đi cặp với `math.constants` ở trên. |

---

## 4. Kho lưu trữ Biên dịch sẵn (`.vbca` v1.2) & Siêu dữ liệu (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Việc biên dịch toàn bộ 53 mô-đun cấp cao nhất của `core/` từ mã nguồn trong mỗi lần chạy `verum check` hay `verum build` sẽ gây ra độ trễ khởi động lạnh không thể chấp nhận được. Thay vào đó, Verum biên dịch sẵn `core/` một lần vào lúc xây dựng bộ công cụ thông qua tệp thực thi độc lập `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) và nhúng trực tiếp các đầu ra đã kiểm chứng vào tệp thực thi trình biên dịch.

### Đường ống Xây dựng & Chính sách Xuất bản Nghiêm ngặt {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` cố ý không mang theo kho lưu trữ nhúng (phá vỡ vòng luẩn quẩn tự khởi động). Chạy trên một ngăn xếp worker HĐH thông thường dưới `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) thực hiện năm giai đoạn nguyên tử:

1. **Chụp nhanh mã nguồn & xác minh yêu cầu**: chụp nhanh `core/` vào một thư mục dàn dựng cô lập để các chỉnh sửa đồng thời trong không gian làm việc không thể làm hỏng mẻ biên dịch sẵn.
2. **Biên dịch VBC khởi tạo**: chạy `CompilationPipeline::compile_core` trên toàn bộ 53 mô-đun cấp cao nhất (cộng thêm `prelude` nội tuyến), sử dụng tùy chọn bộ nhớ đệm `.vbcm` bền vững theo từng mô-đun được đánh khóa bằng mã băm trình biên dịch, đích biên dịch, chế độ kiểm chứng và AST của mô-đun. Bất kỳ lỗi biên dịch nào đều hủy bỏ việc xuất bản (`!result.errors.is_empty()` làm mẻ biên dịch sẵn thất bại).
3. **Đọc lại kho lưu trữ & tạo tệp phụ trợ**: đọc lại và xác thực `runtime.vbca` đã dàn dựng, sau đó phát sinh `runtime.core_metadata` (`VRMETA2\0` v51) và `runtime.symbol_graph` (chỉ mục hàm/ký hiệu được quét trước để tra cứu kho lưu trữ lười nhanh chóng).
4. **Ký biên nhận & xuất bản nguyên tử**: ghi lại mã băm nội dung BLAKE3 vào biên nhận biên dịch sẵn, đổi tên nguyên tử tất cả các đầu ra đã dàn dựng vào đúng vị trí, và xác minh kho lưu trữ đã xuất bản đối chiếu với biên nhận.
5. **Nhúng vào trình biên dịch**: `crates/verum_compiler/build.rs` nhúng `runtime.vbca`, `runtime.core_metadata` và `runtime.symbol_graph` vào phân đoạn dữ liệu chỉ đọc (`.rodata`) của tệp thực thi `verum`.

### Bố cục Dữ liệu: `runtime.vbca` (VBCA v1.2) & `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Kho lưu trữ VBC v1.2 (crates/verum_vbc/src/archive.rs)   │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 byte)                                                        │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ KHUNG MÔ-ĐUN & CÁC TRANG CHIA SẺ NÉN GỌN (ArchiveFlags::SHARED_BASE)    │
│   FRAME    (tag 0): VbcModule nền độc lập nén bằng zstd                 │
│   PAGE     (tag 1): anchor_id + bảng hàng + bản vá zstd + BLAKE3 (32B)  │
│                     (VBCA 1.2 thêm bộ dự đoán delta 8-byte khả nghịch)  │
│   FOLLOWER (tag 2): chỉ số trang chủ 4-byte (không đệ quy)              │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (tại index_offset)                                                │
│   Mỗi mô-đun: tên, data_offset, data_size, content_hash, chỉ số dep     │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 byte, zero-copy trong .rodata)                               │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (đọc O(1) không cần giải mã)                   │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ THƯ MỤC NÉN GỌN (MetadataDirectory nén zstd, giải mã < 2 ms)            │
│   TOC phân mảnh (offset, độ dài, mã băm BLAKE3) + chỉ mục type/protocol/fn │
│   + dấu hiệu ép kiểu + hàm tạo biến thể + hằng công khai + khai báo context│
├─────────────────────────────────────────────────────────────────────────┤
│ CÁC PHÂN MẢNH THEO MÔ-ĐUN (các khung ModuleMetadataShard nén zstd liền kề)│
│   Kiểm chứng bằng BLAKE3, giải nén có giới hạn, đệm không khóa (OnceLock)│
└─────────────────────────────────────────────────────────────────────────┘
```

Các đặc tính hiệu quả cốt lõi của cả hai định dạng:

- **Các trang chia sẻ VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: nhiều mô-đun thư viện chuẩn được tuần tự hóa chia sẻ những dải dài các vùng hằng số, bộ mô tả kiểu và các bảng `(FunctionId, StringId)` tương quan. Một khung `PAGE` mượn các dải byte không đổi từ một neo `FRAME` thông thường duy nhất (các tham chiếu không bao giờ đệ quy), xác minh tính toàn vẹn bằng dấu vân tay trang BLAKE3 32 byte ở cuối, và áp dụng bộ dự đoán delta bước nhảy 8 byte khả nghịch trên các chuỗi giá trị hằng tương quan dài mà không cần phân tích cú pháp các bảng VBC. Một `PageCache` an toàn luồng theo từng kho lưu trữ lưu đệm các nền và trang đã giải mã để việc duyệt kho lưu trữ không bao giờ giải nén cùng một trang hai lần.
- **Lược đồ `VRMETA2\0` v51 nạp theo nhu cầu (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: khi khởi động, trình biên dịch mở tệp phụ trợ nhúng theo cơ chế zero-copy từ `.rodata`, đọc `content_hash` 32 byte trong thời gian hằng số, và **chỉ** giải mã `MetadataDirectory` (ngân sách dưới 2 ms, không hiện thực hóa phân mảnh mô-đun nào). Quá trình kiểm tra kiểu giải mã từng khung `ModuleMetadataShard` theo nhu cầu — xác minh mã băm BLAKE3 của từng phân mảnh và giới hạn đầu ra zstd (trần 32 MiB cho mỗi phân mảnh, trần 16 MiB cho thư mục) — loại bỏ việc phân tích cú pháp dư thừa đối với `core/` trong mỗi lần gọi trình biên dịch.

---

## 5. Ranh giới Cây con Nền tảng & Runtime {#platform-and-runtime-boundaries}

Các giao diện HĐH đặc thù theo nền tảng, các intrinsic `@llvm_only` đặc thù theo kiến trúc và các stub runtime rút gọn được cô lập sau các cổng mô-đun `@cfg` tường minh để các vòng trên khả chuyển không bao giờ rò rỉ các phụ thuộc đặc thù theo HĐH:

| Cây con | Cổng `@cfg` | Trách nhiệm Ranh giới |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Theo dõi tín hiệu bất đồng bộ thuộc tiến trình được hậu thuẫn bởi `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI nhân trực tiếp `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI `libSystem.B.dylib` được hỗ trợ, `kqueue`, `errno` của Darwin, đa luồng Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, các nguyên thủy đồng bộ hóa Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Bộ cấp phát ngăn xếp bare-metal, bộ đệm vòng tĩnh, trình xử lý panic hủy bỏ/dừng |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` và `@cfg(runtime = "embedded")` | Các stub đồng bộ không runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, I/O cổng, thanh ghi đặc quyền (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, thanh ghi hệ thống, hàng rào bộ nhớ, thao tác bộ nhớ đệm (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Chế độ thiết bị đầu cuối thô POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Chế độ đầu vào/đầu ra Windows Console API và các thao tác chờ handle |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Hàng đợi tác vụ chia sẻ công việc / cục bộ dùng chung cho các bộ thực thi bất đồng bộ |

Các lớp mặt tiền khả chuyển nằm ngay phía trên những cây con có cổng này để bên gọi lựa chọn năng lực phần cứng hoặc HĐH thông qua một API đồng nhất:

```verum
// Mẫu được dùng trong core/intrinsics/lowlevel/mod.vr và core/term/raw/mod.vr:
// các cây con nền tảng được gắn cổng @cfg, trong khi các điểm vào khả chuyển điều phối gọn gàng.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Lưu ý rằng `core.runtime.stack_alloc` (các bộ cấp phát ngăn xếp, arena và vùng nhớ cố định) cố ý **không** bị gắn cổng `@cfg`: các bộ cấp phát bộ đệm cố định của nó không mang bất kỳ phụ thuộc HĐH nào và vẫn dùng được bình đẳng trong các phạm vi độ trễ tất định dưới hồ sơ runtime `full` cũng như trên các đích `no_heap` và `embedded`.

---

## Xem thêm {#see-also}

- [Tổng quan Thư viện Chuẩn](/vi/docs/stdlib/overview) — danh bạ mô-đun hướng người dùng, bảng tra cứu nhanh kiểu ngữ nghĩa và quy ước đặt tên.
- [Quy ước Trạng thái Mô-đun Thư viện Chuẩn](/vi/docs/stdlib/status-convention) — các nhãn tuân thủ (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) và quy tắc bằng chứng kiểm toán.
- [Các Hợp đồng Intrinsic, Sao chép Giá trị & ABI](/vi/docs/architecture/intrinsic-and-abi-contracts) — điều phối intrinsic VBC, tham chiếu trả về, sao chép giá trị, bộ đệm byte FFI và hạ bậc theo target-triple.
- [Kiến trúc Không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture) — ranh giới nền tảng nghiêm ngặt của mã AOT được sinh ra và kiểm tra sản phẩm biên dịch.
- [Mã byte VBC](/vi/docs/architecture/vbc-bytecode) — các họ mã thao tác VBC và mã hóa lệnh.
- [Hệ thống Mô-đun](/vi/docs/architecture/module-system) — phân giải `mount`, từ khóa chỉ định khả năng hiển thị và cấu trúc cog.
