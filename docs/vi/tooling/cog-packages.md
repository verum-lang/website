---
sidebar_position: 3
title: Gói Cog
description: "Tài liệu Verum: Gói Cog."
locale: "vi"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/vi/docs/tooling/cog-packages"
---

# Gói Cog {#cog-packages}

Một **cog** là đơn vị phân phối gói của Verum. CLI gói xuất bản
các kho lưu trữ mã nguồn và siêu dữ liệu lên một sổ đăng ký HTTP đã cấu hình. Các kho lưu trữ
`.vbca` đã biên dịch có một [quy trình tiền biên dịch](/vi/docs/reference/cli-commands#verum-cog-precompile) riêng.

Sổ đăng ký tham chiếu hiện thực xác thực bearer, tiếp nhận kho lưu trữ,
và các bản ghi phát hành bất biến. Người vận hành có thể dùng kho lưu trữ hệ thống tệp mặc định hoặc chọn PostgreSQL.
Để kiểm tra cog của bạn cục bộ, hãy chạy `verum package publish --dry-run`.

Một trình thông dịch macOS được dựng với kho lưu trữ thư viện chuẩn cũ hơn có thể gắn (bind)
cổng TCP và chấp nhận kết nối mà không trả về phản hồi HTTP. Trước khi
tải lên một gói tới một thực thể tự lưu trữ (self-hosted), hãy gửi một yêu cầu chưa xác thực
`GET /api/v1/cogs/publish`. Một tuyến xuất bản hoạt động bình thường sẽ trả về
`405 Method Not Allowed` kèm `Allow: POST`. Bước này kiểm tra tuyến HTTP.
Để kiểm tra tính bền vững lưu trữ, hãy xuất bản lên một sổ đăng ký thử nghiệm, khởi động lại nó với cùng
kho lưu trữ, và truy xuất bản phát hành theo tên và phiên bản.

Đối với PostgreSQL, hãy áp dụng cả hai lượt di trú lược đồ sổ đăng ký theo đúng thứ tự, cấp cho vai trò runtime của nó
quyền `SELECT` và `INSERT` trên `public.verum_publications`, và đặt
`VERUM_REGISTRY_STORAGE=postgres`. Lượt di trú phép chiếu sẽ từ chối một bảng kế thừa đã có dữ liệu;
nó không tự tạo siêu dữ liệu phát hành bị thiếu.

Bộ điều hợp lưu bản ghi hoàn chỉnh cùng phép chiếu tên, phiên bản và chỉ mục của nó
trong một lệnh chèn duy nhất. Một lần thử lại giống hệt phải khớp với các byte và phép chiếu gốc;
nội dung khác nhau tại cùng tọa độ sẽ trả về xung đột. Các kiểm tra ở mức PostgreSQL
thử nghiệm ghi đồng thời, khôi phục (rollback) và phục hồi sau khi khởi động lại không sạch.
Bộ điều hợp Verum được dựng lại và toàn bộ quy trình HTTP từ xuất bản đến cài đặt
vẫn cần xác thực đầu-cuối. Xem
[cấu hình sổ đăng ký và các lệnh kiểm thử](https://github.com/verum-lang/registry/blob/main/README.md).

## Bắt đầu nhanh {#quick-start}

Phân tích cú pháp và kiểm tra các phiên bản gói ngữ nghĩa bằng `core.base.semver.SemVer`
khớp với các chuỗi phiên bản được khai báo trong `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Cấu hình sổ đăng ký {#configure-a-registry}

Đặt URL gốc của sổ đăng ký một cách tường minh trong `Verum.toml` của dự án:

```toml
[registry]
index = "https://registry.example.com"
```

Thay thế URL ví dụ bằng địa chỉ sổ đăng ký của bạn. Bất chấp tên trường,
đây là URL gốc: các thao tác gói sẽ nối thêm `/api/v1` và điểm cuối của chúng.
Không đưa `/api/v1` vào `index`.

`verum package publish`, `search`, và `install` sử dụng thiết lập này. Một tệp kê khai
dự án không hợp lệ sẽ gây ra lỗi thay vì âm thầm chọn một sổ đăng ký khác.
Khi không có thiết lập tường minh, các thao tác dựa trên tệp kê khai và không có dự án đều dùng
cùng địa chỉ gốc mặc định là `https://vcogs.io`. Hãy cấu hình URL khi dùng sổ đăng ký
tự lưu trữ. Việc chọn địa chỉ mặc định không đồng nghĩa với việc dịch vụ luôn sẵn sàng.

[Sổ đăng ký cog cục bộ](/vi/docs/tooling/cog-registry) là một danh mục riêng gồm
các tệp kê khai kiểm chứng, với bộ lệnh `verum cog-registry` riêng.

## Xuất bản {#publishing}

Chạy các lệnh sau từ thư mục dự án cog:

```bash
verum package publish --dry-run
verum package publish
```

Lần chạy thử (`--dry-run`) xác thực tệp kê khai và các phần phụ thuộc xuất bản, tạo
kho lưu trữ mã nguồn, tính toán hàm băm SHA-256 của nó, và kiểm tra siêu dữ liệu
xuất bản cũng như giới hạn kích thước. Lệnh này không tải lên và không yêu cầu mã thông báo xác thực.
Nó xóa kho lưu trữ tạm thời sau khi xác thực xong.

Quá trình tạo kho lưu trữ kiểm tra sự hoàn tất của luồng tar, luồng gzip và
lần xả đầu ra cuối cùng. Lỗi ở bất kỳ giai đoạn nào trong số này đều làm lệnh thất bại trước khi
tải lên, kể cả trong lần chạy thử.

Một lần tải lên thực tế sẽ đọc `VERUM_REGISTRY_TOKEN` hoặc tệp thông tin xác thực
(`<config_dir>/verum/credentials`, tìm dòng `token = "..."`) và
gửi yêu cầu có xác thực bearer. Hãy cung cấp mã thông báo qua shell hoặc
cấu hình bí mật CI của bạn. CLI không có lệnh con `login`.

Việc xuất bản từ cây làm việc Git có thay đổi chưa commit sẽ bị từ chối trừ khi
cung cấp `--allow-dirty`. Lần chạy thử cho phép cây làm việc bẩn. Biên dịch, kiểm thử,
lint và khả năng tương thích với bản phát hành trước đó là các bước kiểm tra riêng biệt;
lệnh xuất bản không thực hiện chúng.

Máy khách chỉ chấp nhận thành công khi sổ đăng ký trả về biên nhận JSON có
tên, phiên bản và tổng kiểm kho lưu trữ khớp với yêu cầu. Các chuyển hướng xuất bản đều bị
từ chối. Một biên nhận khớp chỉ xác nhận các byte và tọa độ đó; nó không
chứng nhận tính đúng đắn của mã nguồn hay chứng minh khả năng lưu trữ bền vững.

### Tiếp nhận và phát hành bất biến {#admission-and-immutable-releases}

Hiện thực xuất bản tham chiếu kiểm tra hàm băm kho lưu trữ, luồng gzip
và tar hoàn chỉnh, các giới hạn tài nguyên, đường dẫn tương đối an toàn, và sự thống nhất giữa
`Verum.toml` gốc với siêu dữ liệu nguồn được gửi trước khi ghi một bản phát hành.
Các đường dẫn trong kho lưu trữ phải khác biệt nhau sau khi quy đồng chữ hoa-thường ASCII. Ví dụ,
`Verum.toml` và `verum.toml` không thể cùng xuất hiện trong một kho lưu trữ. Một tệp thông thường
và một thư mục không thể chiếm cùng một đường dẫn, kể cả khi một mục con
ngầm định thư mục cha của nó. Sổ đăng ký cũng từ chối liên kết (link), luồng chưa hoàn chỉnh,
và siêu dữ liệu không khớp.

Một bản ghi bất biến lưu trữ chính xác kho lưu trữ, toàn bộ siêu dữ liệu, nhà xuất bản
và thẩm quyền đã xác thực, cùng dấu thời gian máy chủ. Biên nhận thành công được trả về sau khi
đồng bộ hóa tệp và thư mục. Một lần thử lại giống hệt bởi cùng nhà xuất bản và
thẩm quyền vẫn giữ nguyên bản ghi và dấu thời gian ban đầu, kể cả sau khi xoay vòng
thông tin xác thực hoặc khởi động lại. Một lần xuất bản hợp lệ thứ hai với siêu dữ liệu, byte kho lưu trữ,
nhà xuất bản hoặc thẩm quyền khác nhau tại cùng tên và phiên bản sẽ tạo ra xung đột.
Các bản ghi lưu trữ không đọc được hoặc bị hỏng sẽ gây ra lỗi; chúng không bao giờ bị coi là
bản phát hành không tồn tại.

### Kho lưu trữ mã nguồn {#source-archive}

Lệnh đóng gói tạo một kho lưu trữ tar nén gzip chứa:

```text
Verum.toml
src/               # các tệp từ thư mục nguồn, khi có mặt
README.md          # biến thể README khả dụng đầu tiên, khi có mặt
LICENSE            # biến thể LICENSE khả dụng đầu tiên, khi có mặt
```

Mục tệp kê khai luôn là `Verum.toml`, kể cả với các dự án dùng
tên tệp viết thường kế thừa. Liên kết tượng trưng (symlink) và các tệp không phải tệp thường trong `src/` hoặc tại
các mục gốc được lưu trữ đều bị từ chối. Mã byte đã biên dịch, tài liệu API
được sinh và các chứng chỉ chứng minh không được tạo bởi lệnh này.

Siêu dữ liệu xuất bản mang thông tin định danh, các trường mô tả, phần phụ thuộc,
tính năng, và tổng kiểm SHA-256 của chính xác các byte kho lưu trữ. Giới hạn mặc định
phía máy khách là 256 KiB cho siêu dữ liệu đã tuần tự hóa và 64 MiB cho dữ liệu kho lưu trữ.

Việc xuất bản mã nguồn không chấp nhận chữ ký, chứng minh, hồ sơ (profile), IPFS hoặc các tuyên bố
về tạo tác dẫn xuất. Lệnh đóng gói vẫn tự động phát hiện các khóa ký hiện có;
nếu một khóa tạo ra chữ ký, lệnh xuất bản và lần chạy thử của nó sẽ thất bại với
lỗi tuyên bố không được hỗ trợ. Xuất bản có chữ ký đòi hỏi tích hợp thêm.

## Phần phụ thuộc {#dependencies}

Các mục trong `[dependencies]` có thể dùng một yêu cầu phiên bản hoặc một khai báo chi tiết:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Siêu dữ liệu xuất bản chiếu bảng `[dependencies]` thông thường; các bảng phần phụ thuộc
phát triển và dựng vẫn nằm trong tệp kê khai được lưu trữ. Việc xác thực xuất bản
và xử lý phía tiêu thụ của chúng chưa được tích hợp. Quá trình xuất bản bảo toàn
`features`, `optional`, và `default-features`, bao gồm cả
các danh sách rỗng tường minh và giá trị `false`. `default_features` cũng được chấp nhận trong
tệp kê khai. Một phần phụ thuộc chi tiết được xuất bản phải chứa một yêu cầu phiên bản hợp lệ tường minh;
giá trị `"*"` tường minh được phép, nhưng thiếu phiên bản sẽ bị báo lỗi.

Kiểm tra [yêu cầu xuất bản](/vi/docs/reference/verum-toml#version-requirements)
với [`parse_cargo`](/vi/docs/stdlib/base#version-requirements). Văn phạm mở rộng
của `parse` chấp nhận thêm các biểu thức khác. Chỉ riêng việc phân tích cú pháp không phân giải hay cài đặt
một phần phụ thuộc.

Các nguồn cục bộ và Git có thể được khai báo cho quá trình phát triển:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Định dạng xuất bản mã nguồn không thể biểu diễn `path`, `git`, `branch`, `tag`,
hoặc `rev`. Quá trình xuất bản từ chối bất kỳ phần phụ thuộc nào chứa các trường này, ngay cả khi nó
cũng cung cấp phiên bản. Hãy thay thế tường minh các nguồn phát triển bằng các phần phụ thuộc sổ đăng ký
trước khi xuất bản; không có cơ chế tự động viết lại đường dẫn thành phiên bản.

Các trường phần phụ thuộc chi tiết không rõ sẽ gây lỗi khi tải tệp kê khai. Các trường
như `ipfs`, `registry`, `package`, và `workspace` không được chấp nhận bởi
lược đồ phần phụ thuộc của CLI.

Việc bảo toàn các khai báo tính năng trong siêu dữ liệu xuất bản không đồng nghĩa với
việc kích hoạt tính năng hoàn chỉnh ở phía tiêu thụ. Các phần phụ thuộc tùy chọn, tính năng
mặc định, và hợp nhất tính năng bắc cầu vẫn cần tích hợp đầu-cuối.
Xem [tham chiếu tệp kê khai](/vi/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
để biết lược đồ dự án.

## Tìm kiếm và cài đặt {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Hãy dùng phiên bản chính xác với `--version`. Mặc dù đối số được phân tích cú pháp như một
yêu cầu phiên bản, lệnh này truyền văn bản được cung cấp tới điểm cuối phiên bản;
nó không chọn bản phát hành khớp từ một dải phiên bản. Bỏ qua cờ này
sẽ dùng điểm cuối phiên bản mới nhất của sổ đăng ký.

Quá trình cài đặt lấy siêu dữ liệu và kho lưu trữ từ sổ đăng ký đã cấu hình,
kiểm tra tổng kiểm kho lưu trữ, và xác minh chữ ký nếu siêu dữ liệu có kèm chữ ký.
Sau đó nó cập nhật phần phụ thuộc và tệp khóa của dự án. Bộ nhớ đệm kho lưu trữ nằm trong
thư mục bộ nhớ đệm của hệ điều hành, tại `verum/cogs`.

Việc cài đặt một gói được yêu cầu không xác lập một bao đóng phần phụ thuộc bắc cầu
đã được phân giải và kiểm chứng. Hãy chạy quá trình dựng và kiểm thử của dự án sau khi thay đổi
các phần phụ thuộc; riêng việc tải xuống thành công không phải là nghiệm thu bản dựng.

## Mô hình tin cậy {#trust-model}

Phép so sánh tổng kiểm xác lập sự trùng khớp với siêu dữ liệu đã lấy về. Nó
không tự xác thực nhà xuất bản một cách độc lập. Việc xác minh chữ ký, khi
siêu dữ liệu có kèm chữ ký, tách biệt với việc quyết định nên tin cậy những khóa
nhà xuất bản nào. Không có tùy chọn gói nào yêu cầu nhà xuất bản tin cậy hoặc một
mức kiểm chứng được chỉ định.

Trước khi tải xuống một kho lưu trữ, quá trình cài đặt yêu cầu một báo cáo lỗ hổng
từ sổ đăng ký đã cấu hình cho cog và phiên bản đã chọn. Một phản hồi HTTP không thành công,
lỗi truyền tải, báo cáo sai định dạng, hoặc báo cáo nêu tên một cog hay phiên bản khác
sẽ dừng quá trình cài đặt. Các lỗi này xảy ra trước khi tải xuống hay lưu đệm
kho lưu trữ và trước khi sửa đổi tệp kê khai hoặc tệp khóa của dự án.

Một báo cáo hợp lệ chứa các khuyến cáo bảo mật sẽ tạo ra cảnh báo và quá trình cài đặt
tiếp tục. Dòng "No known vulnerabilities" chỉ được in khi có phản hồi thành công
với một báo cáo hợp lệ, khớp và rỗng. Nó mô tả báo cáo của sổ đăng ký; nó
không chứng minh rằng gói là an toàn.

Xem [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
để biết cách xác thực báo cáo và
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
để biết trình tự cài đặt.

## Quản lý phần phụ thuộc {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` chấp nhận `--version` (mặc định là `"*"` khi bỏ qua) và `--dev`
hoặc `--build` để chọn `[dev_dependencies]` hoặc `[build_dependencies]` thay vì
`[dependencies]`. `deps remove` chỉ xóa khỏi bảng được chọn khi
có `--dev` hoặc `--build`, hoặc xóa khỏi cả ba bảng khi không cung cấp cờ nào.
`deps list` in `[dependencies]` và `[dev_dependencies]` (không in
`[build_dependencies]`). `deps update` vận hành trên `[dependencies]` và
tùy chọn chấp nhận một tên gói. Các lệnh này không phơi bày cờ
`--require-verification`.

`deps update` yêu cầu một phản hồi chỉ mục phiên bản thành công. Lỗi mạng và HTTP,
phản hồi sai định dạng, và việc không có phiên bản khớp chưa bị thu hồi (non-yanked)
đều là lỗi, chứ không phải dấu hiệu cho thấy các phần phụ thuộc đang mới nhất. Việc đọc sổ đăng ký
và phân giải hoàn tất trước khi lệnh ghi tệp kê khai hoặc tệp khóa; một lỗi
ở giai đoạn này giữ nguyên cả hai tệp.

Máy khách gửi yêu cầu `GET /api/v1/cogs/{name}/index`, giữ nguyên mọi tiền tố đường dẫn gốc
đã cấu hình và mã hóa tên cog thành một phân đoạn đường dẫn. Nó yêu cầu
HTTP `200`, danh tính gói khớp, các phiên bản chính xác và tổng kiểm SHA-256 hợp lệ,
cùng các trường tính năng và thu hồi (yank) đầy đủ. Phiên bản hoặc khóa JSON trùng lặp, phản hồi
không đầy đủ, và chuyển hướng đều là lỗi. Toàn bộ phản hồi bị giới hạn ở 1 MiB
và 1024 phiên bản; vượt quá bất kỳ giới hạn nào sẽ thất bại thay vì trả về một tập
phiên bản bị cắt cụt.

Máy chủ tham chiếu hiện chưa cung cấp điểm cuối chỉ mục phiên bản cần thiết cho
`deps update`. Bản thân việc xuất bản một bản phát hành bất biến không đảm bảo rằng
các bản cập nhật phần phụ thuộc đã khả dụng.

## Xuất bản không gian làm việc {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Chạy các lệnh này từ thư mục gốc của không gian làm việc. Chúng chọn `Verum.toml` trước,
với `verum.toml` kế thừa làm phương án dự phòng khi tệp chuẩn tắc vắng mặt. Một
tệp kê khai chuẩn tắc không hợp lệ sẽ gây lỗi ngay cả khi tồn tại một tệp kế thừa hợp lệ.
`workspace add` xác thực thành viên trước khi thêm đường dẫn của nó; `workspace remove`
chấp nhận đường dẫn thành viên hoặc tên gói. Cả hai đều lưu thay đổi thành viên vào
tệp kê khai không gian làm việc đã chọn.

`workspace exec` chạy tuần tự lệnh được cung cấp trong thư mục của từng thành viên
đã khai báo. Một tệp kê khai thành viên bị thiếu hoặc không hợp lệ, một lệnh không thể khởi chạy, hoặc
mã thoát con khác 0 sẽ làm toàn bộ lệnh thất bại. Các thành viên khác vẫn được
thử chạy, nên một lần gọi thất bại có thể đã hoàn thành công việc ở một số thành viên.

Mỗi lần gọi `package publish` áp dụng các bước kiểm tra tệp kê khai và phần phụ thuộc riêng của nó.
Nó không viết lại các phần phụ thuộc thành viên hoặc cung cấp một bản phát hành
đa gói nguyên tử.

## Tham chiếu hiện thực {#implementation-references}

Bộ điều phối tệp thực thi nằm trong
[`PackageCommands` và `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
[Trình xử lý gói](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
nắm giữ việc tạo kho lưu trữ và cài đặt;
[phép chiếu phần phụ thuộc xuất bản](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[mã hóa yêu cầu](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs),
và [kiểm tra biên nhận](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
định nghĩa ranh giới tiếp nhận phía máy khách.

## Xem thêm {#see-also}

- [Hệ thống dựng](/vi/docs/tooling/build-system)
- [Tham chiếu tệp kê khai](/vi/docs/reference/verum-toml)
- [API thư viện Cog](/vi/docs/stdlib/cog)
- [Mã byte VBC](/vi/docs/architecture/vbc-bytecode)
