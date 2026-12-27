---
sidebar_position: 9
title: cog
description: "Các API thư viện Verum cho tệp kê khai cog (verum.toml), kiểm tra kho lưu trữ .vbca đã biên dịch, phong bì chữ ký Ed25519 và phân giải phụ thuộc PubGrub."
status: regression-only
status_detail: "Các bài kiểm thử đơn vị trên trình thông dịch bao phủ các enum và biến thể lỗi của core.cog.manifest. Giải mã kho lưu trữ, ký Ed25519 và phân giải PubGrub có các bộ kiểm thử chưa được xác minh, và các API thư viện này vẫn tách biệt với phần cài đặt Rust của CLI máy chủ."
locale: "vi"
canonicalId: "stdlib/cog"
canonicalSha256: "3361e87837f72843"
slug: "/vi/docs/stdlib/cog"
---

# `core.cog` — Hệ thống con công cụ Cog {#core-cog-cog-tooling-subsystem}

**Tầng:** Ring 4 (`language-services`) · **Gắn kết:** `mount core.cog.*;` hoặc theo từng mô-đun con `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` cung cấp các API thư viện thuần Verum để phân tích cú pháp và định dạng tệp kê khai cog, kiểm tra các kho lưu trữ mã byte `.vbca` đã biên dịch, tạo và xác minh phong bì chữ ký Ed25519 trên tệp kê khai và kho lưu trữ mã nguồn, cũng như chạy bộ giải phụ thuộc theo phong cách PubGrub.

CLI quản lý gói máy chủ sử dụng các bản cài đặt Rust trong [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) và xuất bản tarball mã nguồn thông qua [quy trình làm việc với gói](../tooling/cog-packages.md). Các API thư viện này có lược đồ và ranh giới tích hợp độc lập; sự hiện diện của chúng không đồng nghĩa rằng một lệnh CLI hay dịch vụ sổ đăng ký nào đó gọi trực tiếp tới chúng.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains("demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
| --- | --- |
| `core.cog` (`mod.vr`) | Tái xuất phẳng các mô-đun `manifest`, `archive`, `sign` và `resolve` |
| `core.cog.manifest` | Bộ phân tích, trình xác thực và bộ định dạng TOML/`ConfigValue` cho `CogManifest` |
| `core.cog.archive` | Kiểm tra phần đầu `.vbca`, chỉ mục mô-đun, tải trọng và đồ thị phụ thuộc |
| `core.cog.sign` | Phong bì chữ ký Ed25519 trên các mã băm SHA-256 của tệp kê khai và kho lưu trữ mã nguồn |
| `core.cog.resolve` | Bộ giải phụ thuộc PubGrub, đại số tập khoảng phiên bản và giải thích xung đột |

## Tệp kê khai {#manifest}

Bảng định danh là `[cog]` (không phải `[package]`), và các phụ thuộc là các ánh xạ từ tên gói sang `DependencySpec`. Không có trường cấp cao `build`, `publish` hay `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { registry_url: Maybe<Text> }
    | Path     { rel_path: Text }
    | Git      { url: Text, revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};

public type LanguageConfig is { profile: LanguageProfile };

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,
};

public type CogManifest is {
    cog:                CogIdentity,
    language:           LanguageConfig,
    dependencies:       Map<Text, DependencySpec>,
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,
};
```

### Các hàm và lỗi của tệp kê khai {#manifest-functions-and-errors}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Phân tích văn bản TOML qua `core.configuration.toml` và ủy quyền cho `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Giải mã một bảng `ConfigValue` sẵn có thành `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Định dạng `CogManifest` thành TOML in đẹp (không giữ lại chú thích) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Tuần tự hóa `CogManifest` thành `ConfigValue` (dùng dạng chuỗi ngắn cho các đặc tả sổ đăng ký chuẩn tắc) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Kiểm tra tường minh `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` không tự động chạy phép kiểm tra này) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Trả về `"application"`, `"systems"`, hoặc `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Phân tích thẻ hồ sơ (`parse_value` mặc định các thẻ bị thiếu hoặc không xác định thành `LanguageProfile.Application`) |

| Biến thể `ManifestError` | Tác nhân kích hoạt |
| --- | --- |
| `InvalidToml(Text)` | Lỗi cú pháp TOML hoặc tuần tự hóa |
| `MissingField(Text)` | Thiếu bảng hoặc trường bắt buộc (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { field, expected, found }` | Giá trị có kiểu `ConfigValue` sai |
| `InvalidName(Text)` | Tên cog sai định dạng |
| `InvalidVersion(Text)` | `SemVer.parse` thất bại trên `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` không hợp lệ trên một phụ thuộc |
| `InvalidLanguageProfile(Text)` | Hồ sơ ngôn ngữ không hợp lệ |
| `InvalidDependencySource(Text)` | Nguồn phụ thuộc sai định dạng |
| `InvalidLicense(Text)` | Biểu thức giấy phép SPDX không hợp lệ |

Ghi chú về ngữ nghĩa phân tích cú pháp:

- `default_features` được trích xuất từ khóa `"default"` bên trong `[features]`.
- Trong các đặc tả phụ thuộc dạng bảng, thứ tự ưu tiên nguồn là `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Thư viện đọc `[dev-dependencies]` và `[build-dependencies]` (dùng dấu gạch nối), trong khi [tệp kê khai của CLI máy chủ](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) dùng dấu gạch dưới và từ chối các trường registry/workspace trên từng phụ thuộc. Hãy coi đây là hai lược đồ tách biệt khi bắc cầu giữa các công cụ.

Mã nguồn: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Định dạng kho lưu trữ (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Một kho lưu trữ VBCA v1.0 bao gồm phần đầu 32-byte little-endian, các tải trọng mô-đun được lưu trữ và một chỉ mục mô-đun ở cuối. Mỗi mục chỉ mục lưu độ dài tên UTF-8 32-bit cùng các byte tên, ba trường không dấu 64-bit (độ lệch tải trọng, kích thước lưu trữ, mã băm nội dung — 8 byte đầu của mã băm BLAKE3 diễn giải dưới dạng `UInt64` little-endian), và một bộ đếm phụ thuộc 32-bit theo sau bởi các chỉ số mô-đun 32-bit. Các trình ghi v1.0 cũ hơn để `index_size` bằng `0`; trong trường hợp đó chỉ mục kéo dài tới hết tệp (EOF).

### Hằng số và cờ {#constants-and-flags}

| Hằng số | Giá trị | Ý nghĩa |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | Chuỗi ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Phiên bản định dạng chính được hỗ trợ |
| `ARCHIVE_VERSION_MINOR` | `0` | Phiên bản định dạng phụ được hỗ trợ |
| `ARCHIVE_HEADER_SIZE` | `32` | Kích thước phần đầu cố định tính bằng byte |
| `FLAG_IS_STDLIB` | `0x01` | Kho lưu trữ thư viện chuẩn |
| `FLAG_COMPRESSED` | `0x02` | Các tải trọng có đóng khung nén |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Bao gồm siêu dữ liệu gỡ lỗi |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Bao gồm bản đồ nguồn (source map) |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Đã cắt bỏ tên trường bản ghi |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Đã cắt bỏ tên biến thể kiểu tổng |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Đã cắt bỏ các ràng buộc |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Đã cắt bỏ chi tiết giao thức |

### Các kiểu dữ liệu và biến thể lỗi {#types-and-error-variants}

| Kiểu | Trường / Phương thức |
| --- | --- |
| `ArchiveHeader` | `magic: [Byte; 4]`, `version_major: Int { >= 0, <= 65535 }`, `version_minor: Int { >= 0, <= 65535 }`, `flags: Int { >= 0, <= 4294967295 }`, `module_count: Int { >= 0 }`, `index_offset: Int { >= 0 }`, `index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `name: Text`, `data_offset: Int { >= 0 }`, `data_size: Int { >= 0 }`, `content_hash: UInt64`, `dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (chuỗi hex chữ thường 64 ký tự SHA-256 của toàn bộ kho lưu trữ) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { expected, found }`, `UnsupportedVersion { major, minor }`, `TruncatedHeader { expected, found }`, `TruncatedIndex { offset, size, total }`, `TruncatedModule { module, offset, size, total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`) |

### Các hàm kho lưu trữ {#archive-functions}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Xác thực nhanh chỉ phần đầu (số ma thuật, phiên bản, giới hạn số lượng mô-đun) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Xác thực toàn bộ chỉ mục (UTF-8, tên trùng lặp, cận phụ thuộc, cận tải trọng), sao chép tải trọng đã lưu, tính SHA-256 của kho lưu trữ |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Đọc tệp bất đồng bộ qua `core.io.file.read_async` và giải mã; lỗi I/O nổi lên trong `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Tra cứu tuyến tính theo tên mô-đun đầy đủ |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Mượn các byte tải trọng đã lưu (bao gồm tiền tố nén nếu bật `FLAG_COMPRESSED`) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Tính tổng `data_size` trên mọi mục mô-đun |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Phân giải các phụ thuộc dựa trên chỉ số thành tên mô-đun |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Sắp xếp tôpô ưu tiên phụ thuộc trước; trả về `Result.Err` nêu tên bất kỳ chu trình nào |
| Trợ giúp cờ | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Kiểm tra mặt nạ bit trên `ArchiveHeader.flags` |

Mã nguồn: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) và [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ký Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` ràng buộc một tệp kê khai và kho lưu trữ mã nguồn lại với nhau bằng một chữ ký Ed25519 duy nhất trên chuỗi nối 64 byte `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Bên gọi tự cung cấp biểu diễn JSON chuẩn tắc; `sign_cog` không tự chuẩn hóa JSON. Dấu thời gian `signed_at` là siêu dữ liệu lưu trong phong bì và không thuộc thông điệp được ký.

### Các kiểu dữ liệu {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // khóa công khai Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // chữ ký Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // SHA-256 của JSON tệp kê khai chuẩn tắc
    source_sha256:   Text { self.len() == 64 },   // SHA-256 của kho lưu trữ mã nguồn
    signed_at:       Rfc3339Time,
};
```

| Biến thể `CogSignatureError` | Ý nghĩa |
| --- | --- |
| `InvalidPublicKey(Text)` | Khóa hex sai độ dài hoặc không hợp lệ |
| `InvalidSignature(Text)` | Chữ ký hex sai độ dài hoặc không hợp lệ |
| `InvalidManifestHash(Text)` | Mã băm tệp kê khai sai định dạng |
| `InvalidSourceHash(Text)` | Mã băm mã nguồn sai định dạng |
| `HashMismatch { expected, computed }` | Mã băm tính lại hoặc được cung cấp không khớp với phong bì |
| `SignatureFailed(Ed25519Error)` | Lỗi ký Ed25519 nền tảng |
| `VerificationFailed` | Xác minh mật mã Ed25519 thất bại |
| `EncodingError(Text)` | Lỗi mã hóa phong bì |

### Các hàm {#functions}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Tính cả hai mã băm SHA-256, ký chuỗi nối 64 byte của chúng, và đóng dấu `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Tính lại độc lập cả hai mã băm, kiểm tra `HashMismatch`, giải mã khóa/chữ ký hex và chạy xác minh Ed25519 nghiêm ngặt |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Xác minh phong bì đối chiếu với các mã băm 32 byte do bên gọi cung cấp mà không cần băm lại các byte đầu vào |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Trả về chính xác tải trọng mã băm nối 64 byte được ký bởi `sign_cog` |

Bên gọi phải xác minh độc lập rằng `sig.public_key` thuộc về một nhà phát hành được ủy quyền. Các phong bì thư viện này tách biệt với [giao thức xuất bản mã nguồn](../tooling/cog-packages.md#source-archive).

Mã nguồn: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Phân giải phụ thuộc (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` cài đặt một bộ giải ràng buộc PubGrub bất đồng bộ: đại số tập khoảng phiên bản chuẩn tắc, các hạng tử khẳng định/phủ định, suy dẫn tính không tương thích hướng theo xung đột kèm nhảy lùi (backjumping), và các giải thích xung đột có cấu trúc.

### Các kiểu cốt lõi và giao thức {#core-types-and-protocol}

| Kiểu | Hình dạng / Biến thể | Vai trò |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Định danh gói mờ đục (tên trần hoặc `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Đầu mút khoảng |
| `Interval` | `{ lo: Bound, hi: Bound }` | Một khoảng phiên bản liên tiếp đơn lẻ |
| `VersionRange` | `{ intervals: List<Interval> }` | Danh sách chuẩn tắc đã sắp xếp gồm các khoảng rời nhau, không kề nhau |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` | Ràng buộc khẳng định (phải nằm trong `range`) hoặc phủ định (phải nằm ngoài `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` | Nút cây suy dẫn cho các giải thích xung đột dễ đọc |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` | Mệnh đề xung đột (hội các hạng tử không thể đồng thời thỏa mãn) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` | Một mục trong ngăn xếp nghiệm bộ phận |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` | Bản ghi vận hành các quyết định của bộ giải và các suy dẫn lan truyền đơn vị |
| `Dependency` | `{ package: PackageName, constraint: VersionRange }` | Một cạnh phụ thuộc đơn lẻ do nhà cung cấp trả về |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Phản hồi của nhà cung cấp cho `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` | Lỗi của nhà cung cấp nổi lên bên trong `ResolveError.Provider` |
| `DependencyProvider` | Giao thức: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, mặc định `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), mặc định `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (phiên bản cao nhất được phép) | Ranh giới giữa logic bộ giải thuần túy và chỉ mục/bộ đệm gói |
| `Lockfile` | `{ packages: Map<PackageName, SemVer> }` | Ánh xạ gói sang phiên bản bắc cầu đã phân giải (loại trừ gốc) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Đồ thị phụ thuộc không thỏa mãn được hoặc lỗi từ nhà cung cấp |

### Đại số và các hàm của bộ giải {#algebra-and-solver-functions}

| Nhóm | Các hàm |
| --- | --- |
| Hàm tạo khoảng | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Vị từ & phép toán khoảng | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Hạng tử | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Tính không tương thích | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Nghiệm bộ phận | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Bộ giải cấp cao nhất | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` nhận danh mục của nhà cung cấp theo giá trị (danh sách chưa sắp xếp và các mục trùng lặp sẽ được chuẩn hóa) và tạo ra một khoảng đơn phần tử cho mỗi cấp ưu tiên phân biệt được chấp nhận bởi `matches_default`, bảo toàn quy tắc bản phát hành trước (prerelease) theo từng nhánh.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, resolve,
};
mount core.base.semver.SemVer;

type SimpleProvider is {};

implement DependencyProvider for SimpleProvider {
    async fn list_versions(&self, package: &PackageName) -> Result<List<SemVer>, ProviderError> {
        if package.0 == "http" {
            Result.Ok(List.from([SemVer.new(1, 0, 0), SemVer.new(1, 2, 0)]))
        } else {
            Result.Ok(List.new())
        }
    }

    async fn get_dependencies(
        &self,
        package: &PackageName,
        _version: &SemVer,
    ) -> Result<Dependencies, ProviderError> {
        if package.0 == "app" {
            Result.Ok(Dependencies.Available(List.from([
                Dependency {
                    package: PackageName("http"),
                    constraint: range_higher_than(SemVer.new(1, 0, 0)),
                },
            ])))
        } else {
            Result.Ok(Dependencies.Available(List.new()))
        }
    }
}

async fn solve_app() -> Result<Lockfile, ResolveError> {
    let provider = SimpleProvider {};
    resolve(&provider, PackageName("app"), SemVer.new(0, 1, 0)).await
}
```

`Dependency` chỉ mang tên gói và `VersionRange`: việc hợp nhất tính năng (feature unification) và lọc phụ thuộc phát triển (`dev-dependencies`) phải được bên gọi áp dụng trước khi sinh các cạnh, và `Lockfile` không tự tải hay xác minh các byte kho lưu trữ.

Mã nguồn: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **undocumented** | Chỉ tái xuất; không có bộ kiểm thử độc lập |
| `core.cog.manifest` | **regression-only** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **unverified** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) và [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) |
| `core.cog.sign` | **unverified** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **unverified** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Ranh giới tích hợp {#integration-boundaries}

Hãy sử dụng [tài liệu tham khảo tệp kê khai máy chủ](../reference/verum-toml.md) và [các lệnh gói](../tooling/cog-packages.md) khi vận hành CLI `verum`. Hãy sử dụng `core.cog` khi xây dựng công cụ, sổ đăng ký hoặc trình xác thực thuần Verum. Việc các kiểm thử đơn vị vượt qua trên một bộ phân tích cú pháp, trình đọc kho lưu trữ, hàm trợ giúp chữ ký hoặc bộ giải riêng lẻ không chứng minh được một quy trình xuất bản, cài đặt và dựng phần mềm đầu-cuối hoàn chỉnh.

## Xem thêm {#see-also}

- [Tham khảo tệp kê khai Cog (`verum.toml`)](../reference/verum-toml.md) — lược đồ tệp kê khai của CLI máy chủ.
- [Các gói Cog](../tooling/cog-packages.md) — quy trình xuất bản và cài đặt của CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` và bộ điều hợp TOML được dùng bởi `core.cog.manifest`.
- [`core.security`](./security.md) — các nguyên thủy Ed25519 được dùng bởi `core.cog.sign`.
- [`core.hash`](./hash.md) — phép băm SHA-256 được dùng bởi `core.cog.archive` và `core.cog.sign`.
