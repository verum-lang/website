---
sidebar_position: 21
title: Sổ đăng ký tệp kê khai cog cục bộ
description: "Tài liệu Verum: Sổ đăng ký tệp kê khai cog cục bộ."
locale: "vi"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/vi/docs/tooling/cog-registry"
---

# Sổ đăng ký tệp kê khai cog cục bộ {#local-cog-manifest-registry}

`verum cog-registry` lưu trữ và tìm kiếm các tệp kê khai JSON cho nội dung toán học
đã được kiểm chứng trong các thư mục cục bộ. Mỗi tệp kê khai mô tả một cog, các phần phụ thuộc
được khai báo của nó, một phong bì tái lập, các chứng thực (attestation) và các thẻ khám phá.

Để xuất bản gói mã nguồn lên một sổ đăng ký mạng và quản lý các phần phụ thuộc
dự án, hãy dùng [các lệnh gói cog](/vi/docs/tooling/cog-packages).
Danh mục tệp kê khai cục bộ có định dạng JSON và lưu trữ riêng. Nó không
tải lên kho lưu trữ mã nguồn, cài đặt phần phụ thuộc hay kiểm chứng một bao đóng phần phụ thuộc.

## Bắt đầu nhanh {#quick-start}

So sánh các phiên bản cog đã xuất bản bằng thứ tự của `core.base.semver.SemVer`
để xác minh tính tương thích qua các bản nâng cấp thứ yếu (minor):

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Những gì các lệnh kiểm chứng {#what-the-commands-verify}

`publish` và `verify` kiểm tra xem hàm băm chuỗi được ghi lại của phong bì có thể được
tính lại từ ba chuỗi hàm băm thành phần của nó hay không. Chúng không tính lại các
hàm băm thành phần đó từ tệp nguồn, môi trường dựng hay tạo tác đã biên dịch.
Do đó, một phong bì nhất quán xác lập một quan hệ nội tại giữa các giá trị
được lưu trữ, mà không xác lập tính tái lập hay tính đúng đắn toán học.

Các chứng thực được lưu trữ đúng như siêu dữ liệu được cung cấp. CLI có thể báo cáo hoặc lọc theo
loại chứng thực, nhưng không xác thực người ký, xác minh chữ ký Ed25519,
chạy kiểm tra chứng minh hay phát lại chứng chỉ. Một tệp kê khai không có chứng thực nào vẫn có thể
vượt qua cả `publish` lẫn `verify`.

## Lệnh và lưu trữ {#commands-and-storage}

Tất cả các lệnh con đều chấp nhận `--output plain|json|markdown`; mặc định là `plain`.
Dưới đây là cú pháp lệnh, với các đối số tùy chọn nằm trong ngoặc vuông:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` chọn một thư mục trên hệ thống tệp. Nếu không có nó, CLI sẽ tìm kiếm trong thư mục
hiện tại và các thư mục cha của nó tệp `Verum.toml`, chấp nhận cả `verum.toml` kế thừa, và
sử dụng `<project>/target/.verum_cache/cog-registry`. Bên ngoài một dự án, hãy cung cấp một
thư mục gốc tường minh. Việc mở một thư mục gốc sẽ tạo thư mục đó nếu nó chưa tồn tại,
kể cả đối với các lệnh tra cứu (`lookup`) và bản sao (`mirror`).

`--registry-id` mặc định là `local`. Nó gắn nhãn cho sổ đăng ký cục bộ; nó không
chọn một dịch vụ mạng, xác thực nhà xuất bản hay thay đổi đường dẫn lưu trữ.
Các tệp kê khai được lưu dưới `<root>/<sanitized-name>/<version>.json`, trong đó
các ký tự ngoài chữ-số ASCII, `.`, `-`, và `_` được thay thế bằng `_`.

`--version` nhận `major.minor.patch` với hậu tố `-prerelease` khác rỗng
tùy chọn. Ba thành phần số phải nằm vừa trong số nguyên 32-bit không dấu. Các lệnh này
nhận một phiên bản chính xác, không phải một dải phiên bản phần phụ thuộc.

### `publish` {#publish}

Đọc một tệp JSON `CogManifest` và lưu trữ nó dưới thư mục gốc đã chọn:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Lệnh này từ chối một phong bì không nhất quán. Nếu tìm thấy một tệp kê khai hiện có
tại cùng đường dẫn lưu trữ, một hàm băm chuỗi khác sẽ tạo ra `VersionConflict` và
mã thoát khác 0. Cùng một hàm băm chuỗi được chấp nhận như một thao tác không đổi (no-op): nó giữ nguyên
tệp kê khai đã lưu trữ, bao gồm mô tả, thẻ và các chứng thực của nó.

Phép so sánh này liên quan đến hàm băm phong bì được ghi lại. Nó không so sánh các kho lưu trữ
mã nguồn hay băm toàn bộ tệp kê khai, và các tệp JSON vẫn là những tệp thông thường
có thể chỉnh sửa trên đĩa. Lệnh `publish` không phân giải hay xác thực các phần phụ thuộc đã khai báo.

### `lookup` {#lookup}

Đọc tệp kê khai tại một tên và phiên bản chính xác:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Một mục bị thiếu, tệp không đọc được hoặc JSON không hợp lệ sẽ tạo ra mã thoát khác 0.
Đầu ra JSON thành công là một kết quả tra cứu có `"kind": "Found"` và một `"manifest"`
lồng bên trong, thay vì một tệp kê khai trần phù hợp cho `publish --manifest`.
Lệnh `lookup` không đòi hỏi một phong bì hợp lệ hay kiểm tra xem tên và phiên bản được lưu trữ
có khớp với đường dẫn được yêu cầu hay không.

### `search` {#search}

Kết hợp bất kỳ bộ lọc tùy chọn nào. Mọi bộ lọc được cung cấp đều phải khớp:

| Tùy chọn | Điều kiện khớp |
|---|---|
| `--name` | Chuỗi con phân biệt chữ hoa-thường của tên tệp kê khai |
| `--paper-doi` | Mục khớp chính xác trong `tags.paper_doi` |
| `--framework` | Mục khớp chính xác trong `tags.framework_lineage` |
| `--theorem` | Mục khớp chính xác trong `tags.theorem_catalogue` |
| `--require-attestation` | Sự hiện diện của loại chứng thực được chỉ định |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Khi không có bộ lọc, `search` liệt kê các tệp kê khai mà nó có thể đọc được. Các mục không đọc được
hoặc sai định dạng sẽ bị bỏ qua. Tìm kiếm là một thao tác khám phá: một kết quả khớp không xác lập
tính hợp lệ của phong bì hay tính chân thực của một chứng thực.

### `verify` {#verify}

Tính lại hàm băm chuỗi và báo cáo những loại chứng thực nào đang hiện diện:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Lệnh thất bại nếu `lookup` thất bại hoặc phong bì không nhất quán. Việc thiếu
các chứng thực không làm nó thất bại. Các giá trị `attestations` trong JSON là các boolean
biểu thị sự hiện diện, không phải kết quả xác minh chữ ký hay kiểm tra chứng minh.

### `consensus` {#consensus}

So sánh các hàm băm chuỗi được ghi lại trên nhiều thư mục gốc cục bộ. Cung cấp ít nhất một
`--mirror`; mỗi tham số là một đường dẫn hệ thống tệp, không phải URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI sử dụng chính sách mặc định của thư viện, chỉ so sánh các tệp kê khai trả về
dưới dạng `Found`. Kết quả của nó có các ranh giới sau:

| Kết quả tra cứu bản sao | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Các tệp kê khai `Found` đều mang cùng hàm băm chuỗi | `true` | Hàm băm đó |
| Các tệp kê khai `Found` mang các hàm băm chuỗi khác nhau | `false` | `null` |
| Không tìm thấy tệp kê khai nào | `true` | `null` |

`NotFound` và các lỗi tra cứu theo từng bản sao không phá vỡ sự đồng thuận giữa các tệp kê khai
được tìm thấy. Một thư mục gốc không thể mở sẽ làm lệnh thất bại trước khi so sánh.
Lệnh trả về mã thoát khác 0 khi `consensus` là false, nhưng ngay cả một lần tra cứu thiếu ở mọi nơi
vẫn có thể thoát thành công. Hãy kiểm tra `per_mirror` và yêu cầu các kết quả `Found`
kỳ vọng trước khi coi đầu ra là bằng chứng về tính khả dụng.

Phép so sánh không kiểm tra tính hợp lệ của phong bì, danh tính tên/phiên bản được lưu trữ,
chữ ký hay số lượng bản sao thành công tối thiểu. Riêng các hàm băm khớp nhau không
xác lập rằng mọi bản sao đều có gói đó hoặc nội dung của nó đáng tin cậy.
Không có cờ CLI nào cho số đại biểu (quorum) hoặc các khóa nhà xuất bản tin cậy.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Tạo một mẫu trong bộ nhớ và in kết quả tra cứu của nó. Không có gì được ghi vào
thư mục gốc sổ đăng ký cục bộ. Mẫu sử dụng nội dung tổng hợp và dữ liệu chứng thực
giữ chỗ; đây là bản minh họa siêu dữ liệu. Cũng như `lookup`, JSON bọc tệp kê khai
bên trong một kết quả `Found`.

## Phong bì tái lập {#reproducibility-envelope}

Bên tạo cung cấp các byte được biểu diễn bởi `input_hash`, `build_env_hash`
và `output_hash`. Các trường này nhằm mô tả lần lượt đầu vào, môi trường dựng
và đầu ra. Trình trợ giúp `CogReproEnvelope::compute` của thư viện
băm từng chuỗi byte được cung cấp bằng BLAKE3 và mã hóa kết quả dưới dạng
thập lục phân viết thường. Nó không tự khám phá tệp hay lắp ráp bản ghi chuỗi công cụ.

Hàm băm chuỗi được tính trên các chuỗi thành phần UTF-8 với dấu xuống dòng
ngăn cách và không có dấu xuống dòng ở cuối:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

Phép kiểm tra phong bì của CLI áp dụng công thức này lên các chuỗi trong tệp kê khai.
Nó không xác thực riêng định dạng thập lục phân của chúng hay tính lại các byte
nền tảng của chúng. Các trường khác trong tệp kê khai, bao gồm phần phụ thuộc và chứng thực,
không được đưa trực tiếp vào công thức này.

## JSON tệp kê khai {#manifest-json}

Đây là cấu trúc tệp kê khai, với các giá trị giữ chỗ minh họa cho hàm băm và chữ ký.
Hãy thay thế chúng bằng các giá trị được tạo cho nội dung của bạn trước khi dùng tệp với
`publish`.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Các dấu thời gian là số giây Unix được cung cấp trong tệp kê khai. Ràng buộc phần phụ thuộc là
các chuỗi được lưu trữ; không có lệnh nào trong nhóm lệnh này phân giải chúng, duyệt phần phụ thuộc
hay kiểm tra một bao đóng phần phụ thuộc.

### Các loại chứng thực {#attestation-kinds}

Các tên loại được chấp nhận mô tả bằng chứng mà nhà xuất bản khai báo:

| Loại | Hạng mục bằng chứng được khai báo |
|---|---|
| `verified_ci` | Kiểm chứng trong CI |
| `honesty` | Kiểm toán tính trung thực của chứng minh |
| `coord` | Tính nhất quán chú thích kiểm chứng/khung lý thuyết |
| `cross_format` | Kiểm chứng liên định dạng hoặc kiểm tra xuất |
| `framework_soundness` | Kiểm toán tính đúng đắn của khung lý thuyết |

Loại, nhãn người ký, chữ ký và dấu thời gian là các giá trị được lưu trữ. Việc xuất bản
một trong các bản ghi này không thực thi cuộc kiểm toán mang tên đó. Bộ lọc tìm kiếm
`--require-attestation` chỉ kiểm tra loại.

Đối với các bên gọi tích hợp thư viện Rust, `sign_attestation` và
`verify_attestation` cung cấp các thao tác Ed25519 với các khóa được cung cấp tường minh.
`MultiMirrorClient::lookup_with_consensus_policy` cũng chấp nhận các yêu cầu tường minh về số đại biểu,
danh tính và khóa chứng thực. Đây là các API thư viện riêng biệt;
các lệnh CLI ở trên không bật các kiểm tra đó.

## Công cụ liên quan và hiện thực {#related-tools-and-implementation}

- [Gói Cog](/vi/docs/tooling/cog-packages) mô tả các lệnh gói mã nguồn và
  các phần phụ thuộc dự án.
- [Kiểm tra chứng chỉ SMT](/vi/docs/tooling/cert-replay) tài liệu hóa các công cụ
  kiểm tra chứng chỉ riêng biệt; danh mục tệp kê khai cục bộ không gọi
  chúng.
- [Các trình xử lý CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  định nghĩa việc xác thực lệnh, đầu ra và hành vi mã thoát.
- [Thư viện sổ đăng ký](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  định nghĩa `CogManifest`, phép tính phong bì, lưu trữ cục bộ và các chính sách bản sao.
