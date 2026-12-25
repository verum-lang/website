---
sidebar_position: 9
title: cog
description: "Các API thư viện Verum cho tệp kê khai (manifest), kiểm tra kho lưu trữ đã biên dịch, chữ ký số và phân giải phụ thuộc."
status: regression-only
locale: "vi"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/vi/docs/stdlib/cog"
---

# `core.cog` — Hệ thống con công cụ Cog {#core-cog-cog-tooling-subsystem}

`core.cog` cung cấp các API thư viện Verum để phân tích tệp kê khai, kiểm tra
các kho lưu trữ `.vbca` đã biên dịch, ký số byte tệp kê khai và mã nguồn,
cũng như phân giải các phụ thuộc.

CLI quản lý gói phía máy chủ sử dụng các cài đặt Rust trong
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Nó xuất bản các gói tarball mã nguồn thông qua
[quy trình làm việc với gói](/vi/docs/tooling/cog-packages). Các API thư viện này
có lược đồ và giới hạn tích hợp riêng; sự hiện diện của chúng không khẳng định
rằng một lệnh CLI hay dịch vụ sổ đăng ký nào đó có sử dụng chúng.

## Bố cục {#layout}

| Tệp | Nội dung bên trong |
|---|---|
| `mod.vr` | xuất lại |
| `manifest.vr` | bộ phân tích và bộ định dạng `CogManifest` |
| `archive.vr` | phần đầu `.vbca`, chỉ mục mô-đun và kiểm tra tải trọng |
| `sign.vr` | chữ ký Ed25519 trên các giá trị băm tệp kê khai và mã nguồn |
| `resolve.vr` | phân giải phụ thuộc theo kiểu Pubgrub |

## Tệp kê khai {#manifest}

Bảng định danh là `[cog]`, không phải `[package]`, và các phụ thuộc là một
BẢN ĐỒ ánh xạ từ tên sang đặc tả thay vì một danh sách tự mang tên của mình.
Không có trường `build`, `publish` hay `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // bảng `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // `[meta]` dạng tự do
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // biểu thức SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // ví dụ: "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Tên là KHÓA BẢN ĐỒ, nên đặc tả không lặp lại nó, và
// ràng buộc phiên bản là tùy chọn vì nguồn path/git/workspace
// mang phiên bản của nó một cách ngầm định.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` phân tích TOML thành `Result<CogManifest, ManifestError>`;
`parse_value(&value)` chấp nhận một `ConfigValue` sẵn có. `format_text(&manifest)`
trả về `Result<Text, ManifestError>`, và `format_value(&manifest)` tạo ra một
`ConfigValue`. Các trường bắt buộc bị thiếu trả về `ManifestError.MissingField`.
`default_features` được nạp từ khóa `"default"` bên trong `[features]`,
các giá trị `[language].profile` bị bỏ qua hoặc không được nhận diện sẽ mặc định
về `LanguageProfile.Application`, và `is_valid_cog_name(&name)` kiểm tra cú pháp
`CogName` một cách tường minh (`parse_text` không chạy hàm này trên các tên đã phân tích).

Thư viện đọc `[dev-dependencies]` và `[build-dependencies]`, trong khi
[tệp kê khai CLI máy chủ](/vi/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
sử dụng dấu gạch dưới. Thư viện cũng biểu diễn các nguồn sổ đăng ký và không gian
làm việc theo từng phụ thuộc mà bộ phân tích phụ thuộc của CLI từ chối. Hãy xem
chúng như hai lược đồ tách biệt khi xây dựng công cụ; việc chuyển đổi giữa chúng
đòi hỏi xác thực tường minh từng trường một.

Mã nguồn: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Định dạng kho lưu trữ (`.vbca`) {#archive-format-vbca}

Phần đầu 32 byte, thứ tự byte little-endian chứa chuỗi ma thuật `VBCA`, phiên
bản chính và phụ, các cờ, số lượng mô-đun, độ lệch chỉ mục và kích thước chỉ mục.
Phiên bản 1.0 lưu trữ tải trọng các mô-đun giữa phần đầu và chỉ mục. Các bộ ghi
1.0 cũ hơn để kích thước chỉ mục bằng không. Bộ đọc có thể xác định độ dài của
nó từ độ dài tệp.

Mỗi mục nhập chỉ mục chứa một tên UTF-8 có tiền tố là độ dài byte 32-bit,
ba trường 64-bit không dấu (độ lệch tải trọng, kích thước lưu trữ và giá trị băm
nội dung), và một số đếm phụ thuộc 32-bit theo sau bởi các chỉ số mô-đun 32-bit.
Bộ ghi tính toán giá trị băm mô-đun từ tám byte đầu tiên của bản tóm tắt BLAKE3
của mô-đun gốc, được diễn giải như một số `UInt64` little-endian.

| Cờ phần đầu | Giá trị |
| --- | --- |
| Thư viện chuẩn | 0x01 |
| Tải trọng đã nén | 0x02 |
| Thông tin gỡ lỗi | 0x04 |
| Bản đồ mã nguồn | 0x08 |
| Đã lược bỏ tên trường | 0x10 |
| Đã lược bỏ tên biến thể | 0x20 |
| Đã lược bỏ ràng buộc | 0x40 |
| Đã lược bỏ chi tiết giao thức | 0x80 |

`read_header(&bytes)` trả về `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` xác thực chỉ mục, bao gồm tên UTF-8,
tên trùng lặp, chỉ số phụ thuộc và giới hạn tải trọng, trả về
`Result<CogArchive, ArchiveError>`. `CogArchive` thu được cung cấp
`header()` và `sha256()`, chuỗi hex chữ thường SHA-256 của toàn bộ đầu vào.
`find_module` trả về `Maybe<&ModuleEntry>`, và `module_bytes` trả về
`Maybe<&List<Byte>>` mượn các byte đang lưu trữ, bao gồm tiền tố nén
trong một kho lưu trữ đã nén. `total_payload_size` tính tổng các kích thước lưu trữ.
Các hàm trợ giúp cờ phần đầu `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map` và `is_stripped` kiểm tra `ArchiveHeader.flags`.

`dependency_graph` ánh xạ tên mô-đun tới tên các phụ thuộc của chúng.
`topological_order` trả về `Result<List<Text>, Text>` theo thứ tự phụ thuộc trước
và báo cáo các chu trình. Hàm bất đồng bộ `read_archive(&path)` đọc thông qua
`core.io.file.read_async`. Các lỗi tệp mang theo `StreamError` gốc của chúng
trong `ArchiveError.IoFailure`, nên bên gọi có thể kiểm tra `kind()` của lỗi.

[Bộ đọc Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
và [bộ ghi kho lưu trữ](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ký số Ed25519 {#ed25519-signing}

Mô-đun ký số nhận riêng biệt các byte JSON chuẩn tắc của tệp kê khai và các
byte kho lưu trữ mã nguồn:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` mang `public_key`, `signature`, `manifest_sha256`,
`source_sha256`, và `signed_at`. Thông điệp được ký là phép nối của hai bản
tóm tắt SHA-256 thô, với bản tóm tắt tệp kê khai đứng trước. Bên gọi cung cấp
biểu diễn JSON chuẩn tắc; hàm ký không chuẩn hóa JSON. Dấu thời gian được
ghi lại trong phong bì và không phải là một phần của thông điệp được ký.

`verify_cog` tính lại cả hai bản tóm tắt, so sánh chúng với phong bì và kiểm tra
chữ ký bằng khóa công khai của nó. Bên gọi phải xác lập riêng rằng khóa này
thuộc về một nhà xuất bản được ủy quyền.
`verify_cog_precomputed_hashes` nhận hai bản tóm tắt `&[Byte; 32]` có sẵn và
bỏ qua bước băm các byte đầu vào; bên gọi tự chịu trách nhiệm về nguồn gốc của
các bản tóm tắt đó.
`signing_message` tính toán và trả về tải trọng tóm tắt nối 64 byte được ký
bởi `sign_cog`.

Các chữ ký thư viện này không được chấp nhận bởi
[giao thức xuất bản mã nguồn](/vi/docs/tooling/cog-packages#source-archive).

Mã nguồn: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Phân giải phụ thuộc {#dependency-resolution}

Quá trình phân giải diễn ra bất đồng bộ và lấy thông tin gói từ một
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Nhà cung cấp cài đặt `list_versions` và `get_dependencies`. Nó cũng có thể
kiểm soát độ ưu tiên của gói và lựa chọn phiên bản. Bộ giải sử dụng các dải
phiên bản, phép lan truyền ràng buộc và lời giải thích xung đột để chọn các
phiên bản cụ thể. Nó không tải về hay xác thực các byte kho lưu trữ.

`range_from_constraint(&requirement, available)` nhận danh mục của nhà cung cấp
theo giá trị. Nó trả về một khoảng đơn điểm cho mỗi thứ tự ưu tiên phiên bản phân
biệt được `matches_default` chấp nhận. Danh mục có thể chưa được sắp xếp và chứa
các bản trùng lặp. Với một yêu cầu như `1.2.*`, một danh mục chỉ chứa `1.2.1`
và `1.2.3` sẽ tạo ra hai điểm đó. Một bản phát hành `1.2.2` sau này sẽ có thể
được chọn khi bên gọi đánh giá lại yêu cầu dựa trên danh mục đã cập nhật. Việc
tiếp nhận bản phát hành trước (prerelease) tuân theo từng lựa chọn trong yêu cầu
đã phân tích.

Bản ghi `Dependency` của mô-đun chỉ chứa một gói và dải phiên bản. Việc kích
hoạt tính năng và chính sách phụ thuộc phát triển phải được xử lý trước khi tạo
ra các cạnh đó; chúng không được biểu diễn trong `Lockfile` trả về. Giá trị thư
viện này cũng khác với lược đồ tệp khóa trên đĩa của CLI máy chủ.

Mã nguồn: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Trạng thái {#status}

| Tệp | Trạng thái |
|---|---|
| `mod.vr` | **chưa có tài liệu** — xuất lại — chưa có bộ kiểm thử tuân thủ |
| `manifest.vr` | **chỉ kiểm thử hồi quy** — phân tích và định dạng tệp kê khai — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **chưa được kiểm chứng** — đọc kho lưu trữ — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **chưa được kiểm chứng** — ký và xác minh Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **chưa được kiểm chứng** — phân giải do nhà cung cấp dẫn dắt; chính sách tính năng và cạnh phát triển là trách nhiệm của bên gọi — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Ranh giới tích hợp {#integration-boundaries}

Hãy sử dụng [tài liệu tham chiếu tệp kê khai máy chủ](/vi/docs/reference/verum-toml) và
[các lệnh gói](/vi/docs/tooling/cog-packages) khi làm việc với CLI.
Hãy sử dụng các kiểu và khai báo nguồn của thư viện này khi triển khai công cụ Verum.
Việc một bộ phân tích, bộ đọc kho lưu trữ, bộ phân giải hoặc hàm trợ giúp chữ ký
vượt qua các kiểm tra riêng của nó không đồng nghĩa với một quy trình xuất bản,
cài đặt và xây dựng hoàn chỉnh.
