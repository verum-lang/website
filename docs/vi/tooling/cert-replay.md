---
sidebar_position: 20
title: Kiểm tra chứng chỉ SMT
description: "Tài liệu Verum: Kiểm tra chứng chỉ SMT — định dạng, pipeline phát lại cấu trúc, backend, lược đồ JSON và ranh giới thẩm quyền."
locale: "vi"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/vi/docs/tooling/cert-replay"
---

# `verum cert-replay` — Kiểm tra chứng chỉ SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` kiểm tra phong bì chứng chỉ SMT (`SmtCertificate`),
chạy trình kiểm tra cấu trúc nội tại của Verum (`kernel_only`), và thu thập
phán quyết phát lại theo từng backend trên các khe kiểm chứng được nhận diện.

Bộ điều hợp `kernel_only` kiểm tra tính toàn vẹn nội dung (`body_hash` BLAKE3),
tư cách thành viên lý thuyết SMT-LIB, bước phân rã theo định dạng cụ thể và tên
quy tắc trong sổ đăng ký quy tắc chuẩn tắc. Nó **không** kiểm chứng tính đúng
đắn logic của từng bước suy diễn từ tiền đề tới kết luận. Kết quả thành công
của nó vì vậy là `StructuralOnly`, không bao giờ là `Accepted`.

Một chứng chỉ có thể chứa một kết luận sai ghép cùng một hàm băm BLAKE3 vừa
được tính mới và khớp hoàn toàn. Tương tự, việc nhận diện một tên quy tắc như
`refl` không chứng minh rằng hai hạng từ trong kết luận của bước đó bằng nhau.
Kiểm tra tính toàn vẹn và độ phủ tên quy tắc là những công cụ chẩn đoán hữu ích
để bắt đầu ra bộ giải bị hỏng hoặc sai định dạng, nhưng cả hai đều không loại
bỏ bộ giải SMT khỏi cơ sở tính toán tin cậy.

Đối với các hạng từ chứng minh gốc được kiểm tra đối chiếu với các phát biểu
chính xác bởi các trình kiểm tra gốc tin cậy của Verum, hãy sử dụng
[phát lại chứng minh gốc](./native-proof-replay.md).

## Bắt đầu nhanh {#quick-start}

Mô hình hóa phán quyết phong bì `StructuralOnly` so với `Rejected` do `verum cert-replay` trả về trước khi gọi các backend phát lại bên ngoài:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Chế độ đầu vào (`--cert` so với các cờ nội tuyến) {#input-modes-cert-vs-inline-flags}

Cả `replay` và `cross-check` đều chấp nhận chứng chỉ theo một trong hai cách
loại trừ lẫn nhau:

- **Đầu vào tệp (`--cert <FILE>`)**: đọc một `SmtCertificate` đã tuần tự hóa
  JSON từ đĩa và kiểm tra `body_hash` được lưu trữ của nó với mã băm BLAKE3 của
  `body`. Được ưu tiên cho chứng chỉ lưu trữ lâu dài và phát hiện giả mạo.
- **Đầu vào nội tuyến (`--format`, `--theory`, `--conclusion`, `--body`)**:
  dựng một `SmtCertificate` trong bộ nhớ và tự động tính `body_hash` từ
  `--body`. Cả bốn cờ `--format`, `--theory`, `--conclusion`, và `--body` đều
  phải được cung cấp và không rỗng.

Khi truyền `--cert`, các cờ nội tuyến bị bỏ qua.

### Tùy chọn chung {#common-options}

| Cờ | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `--backend <BACKEND>` | *(bắt buộc trên `replay`; tùy chọn & có thể lặp lại trên `cross-check`)* | Khe backend cần gọi. Trên `cross-check`, bỏ qua `--backend` sẽ chạy toàn bộ các khe backend bên ngoài cùng với đường cơ sở `kernel_only` luôn bật. |
| `--cert <FILE>` | — | Đường dẫn tới tệp JSON `SmtCertificate` (ví dụ `proof.cert.json`). |
| `--format <FMT>` | `""` | Thẻ định dạng chứng chỉ nội tuyến (bắt buộc khi bỏ qua `--cert`). |
| `--theory <TH>` | `""` | Tên lý thuyết SMT-LIB nội tuyến (bắt buộc khi bỏ qua `--cert`). |
| `--conclusion <C>` | `""` | Chuỗi kết luận có hình dạng định lý nội tuyến (bắt buộc khi bỏ qua `--cert`). |
| `--body <BODY>` | `""` | Văn bản phần thân chứng chỉ thô nội tuyến (bắt buộc khi bỏ qua `--cert`). |
| `--require-consensus` | `false` | Trên `cross-check`, khẳng định thêm rằng mọi backend không phải `ToolMissing` đều trả về `Accepted`. |
| `--output <FMT>` | `plain` | Định dạng báo cáo: `plain`, `json`, hoặc `markdown`. |

## Lược đồ JSON chứng chỉ (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Các tệp truyền vào `--cert` giải tuần tự hóa trực tiếp thành
`verum_verification::cert_replay::SmtCertificate`:

| Trường | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- |
| `format` | string | có | Định danh định dạng `snake_case` chuẩn tắc (xem `verum cert-replay formats`). |
| `theory` | string | có | Thẻ lý thuyết SMT-LIB đã khai báo (được xác thực theo danh sách cho phép 20 mục `KNOWN_THEORIES`). |
| `conclusion` | string | có | Kết luận có hình dạng định lý do chứng chỉ khẳng định (phải khác rỗng). |
| `body` | string | có | Tải trọng dấu vết chứng minh thô theo định dạng cụ thể (phải khác rỗng). |
| `body_hash` | string | có | Mã băm BLAKE3 hệ thập lục phân 64 ký tự chữ thường của `body`. Được `kernel_only` kiểm tra để phát hiện chỉnh sửa sau khi phát hành. |
| `source_solver` | string \| `null` | không | Chuỗi nguồn gốc tự do tùy chọn định danh bản dựng trình kiểm chứng gốc. |

Ví dụ `proof.cert.json` sử dụng định dạng `verum_canonical` độc lập với
backend:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Các định dạng chứng chỉ được hỗ trợ (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` liệt kê **6** định dạng chứng chỉ được trình
phân rã cấu trúc nhận diện: bốn định dạng dấu vết trung lập với backend hoặc
xuyên bộ giải cùng hai định dạng chứng minh gốc cho các backend SMT chính và phụ.

| Định dạng / bí danh | Cú pháp dấu vết được phân tích bởi `decompose_cert` | Cú pháp chú thích |
| --- | --- | --- |
| `verum_canonical` (bí danh: `canonical`, `verum`) | Theo dòng: `step <id> <rule> [<premise>...] : <conclusion>` | `;` đến hết dòng |
| `alethe` | Dạng đặt trong ngoặc: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` đến hết dòng |
| `lfsc_pattern` (bí danh: `lfsc`) | Biểu thức S lồng nhau có các nguyên tử đầu danh sách phân giải được trong sổ đăng ký quy tắc chuẩn tắc | `;` đến hết dòng |
| `open_smt` (bí danh: `opensmt`, `opensmt2`) | Theo dòng: `<id> := <rule> [<premise>...] : <conclusion>` | `;` đến hết dòng |
| `mathsat` (bí danh: `mathsat5`) | Theo dòng: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` đến hết dòng |
| Định dạng chứng minh gốc của bộ giải chính | Cây biểu thức S lồng nhau `(rule_name <subproof>* <conclusion>)` được duyệt theo chiều sâu trước | `;` đến hết dòng |

Chạy `verum cert-replay formats --output json` để kiểm tra chính xác 6 định
danh định dạng được đăng ký trong bản dựng bộ công cụ của bạn:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Việc liệt kê một định dạng có nghĩa là trình phân rã cấu trúc có thể phân tích
cú pháp bước và kiểm tra tên quy tắc của nó — điều này **không** ngụ ý hỗ trợ
phát lại suy diễn ngữ nghĩa.

## Các backend phát lại được nhận diện (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` liệt kê **6** khe backend được nhận diện:

- **`kernel_only`** (bí danh: `kernel`, `is_intrinsic: true`): đường cơ sở
  kiểm tra cấu trúc tích hợp sẵn của Verum. Luôn chạy đầu tiên trên cả
  `replay` và `cross-check`. Trả về `StructuralOnly` hoặc `Rejected` (không bao
  giờ là `Accepted`).
- **Các khe bộ điều hợp bên ngoài** (`is_intrinsic: false`): `verit`,
  `open_smt` (bí danh: `opensmt`, `opensmt2`), `mathsat` (bí danh: `mathsat5`),
  cùng các khe bộ giải SMT chính và phụ được in bởi
  `verum cert-replay backends`.

:::warning{title="Các bộ điều hợp phát lại suy diễn bên ngoài chưa được triển khai"}
Chọn bất kỳ backend bên ngoài nào sẽ tạo ra `ReplayVerdict::Error` với thông
báo `certificate inference replay adapter for <backend> is not implemented`.
Việc cài đặt một tệp thực thi bộ giải trên `PATH` **không** làm cho bộ điều
hợp được triển khai. Các đối tượng giả lập kiểm thử (`MockReplayEngine`) chỉ
tồn tại trong các kiểm thử đơn vị của crate và không thể chọn qua CLI.
:::

Mẫu cấu trúc đầu ra `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Các giai đoạn kiểm tra cấu trúc và chẩn đoán `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Mỗi lượt chạy `replay` và `cross-check` đều thực thi `KernelOnlyReplayEngine`
trước tiên qua sáu bước kiểm tra tuần tự. Trượt bất kỳ bước nào sẽ trả về
`ReplayVerdict::Rejected` với `reason` đặc thù theo từng giai đoạn:

| Giai đoạn | Phép kiểm tra thực hiện | `reason` khi từ chối |
| --- | --- | --- |
| 1. Hiện diện phần thân | `body` khác rỗng | `empty body` |
| 2. Hiện diện kết luận | `conclusion` khác rỗng | `empty conclusion` |
| 3. Danh sách lý thuyết | `theory` nằm trong `KNOWN_THEORIES` (20 logic SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Tính toàn vẹn BLAKE3 | Mã băm hex BLAKE3 tính lại của `body` bằng `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Phân rã bước | `decompose_cert` phân tích `body` theo `format` thành một hoặc nhiều bản ghi `InferenceStep` | `cert body malformed (line N): <detail>` hoặc `cert body decomposed to zero steps` |
| 6. Sổ đăng ký tên quy tắc | Mọi `rule` của các bước ánh xạ tới một mục trong `KERNEL_RULE_REGISTRY` (mệnh đề/phân giải, De Morgan/ITE/XOR, đẳng thức, modus ponens/giả định, lượng từ/ràng buộc, số học tuyến tính/phi tuyến, mảng, viết lại, định nghĩa và dấu đóng) | `rules not in canonical kernel-rule registry: <sorted list>` |

Khi cả sáu bước kiểm tra đều đạt, `kernel_only` phát ra `StructuralOnly` với
`detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Ví dụ minh họa {#worked-examples}

### Kiểm tra cấu trúc nội tuyến (văn bản thuần) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Lệnh in đầy đủ báo cáo và trả về mã thoát khác 0 vì riêng kiểm tra cấu trúc
không xác lập thẩm quyền chứng minh.

### Báo cáo JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Báo cáo Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Chứng chỉ bị từ chối (quy tắc chưa đăng ký) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Báo cáo kiểm tra chéo (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Thẩm quyền kết quả và trạng thái thoát {#result-authority-and-exit-status}

| Kết quả | Ý nghĩa | Có xác lập thẩm quyền chứng minh không? |
| --- | --- | --- |
| `StructuralOnly` | Đã kiểm tra tính toàn vẹn, lý thuyết, cú pháp và tên quy tắc; chưa kiểm tra tính hợp lệ của suy diễn logic. | Không |
| `Accepted` | Bộ điều hợp được chọn đã kiểm tra lại các bước chứng minh và chấp nhận chứng chỉ (đòi hỏi một bộ điều hợp phát lại suy diễn đã triển khai với ranh giới tin cậy tường minh). | Tùy thuộc bộ điều hợp |
| `Rejected` | Quá trình kiểm tra hoặc phát lại đã từ chối tạo tác; hãy kiểm tra `reason` cho giai đoạn bị trượt. | Không |
| `ToolMissing` | Tệp thực thi phát lại bên ngoài được yêu cầu không khả dụng trên `PATH`. | Không |
| `Error` | Bộ điều hợp phát lại chưa được triển khai hoặc gặp lỗi nội bộ/truyền tải. | Không |

### Hợp đồng mã thoát {#exit-code-contract}

- `verum cert-replay formats` và `verum cert-replay backends` thoát với mã `0`
  khi `--output` hợp lệ.
- `verum cert-replay replay` và `verum cert-replay cross-check` luôn in báo cáo
  của chúng (`plain`, `json`, hoặc `markdown`) trước khi trả về trạng thái. Cả
  hai đều thoát **khác 0** bất cứ khi nào thiếu thẩm quyền chứng minh — bao gồm
  khi `kernel_only` trả về `StructuralOnly`, khi một backend bên ngoài trả về
  `Error` hoặc `ToolMissing`, hoặc khi `cross-check` chạy mà không có
  `--require-consensus`. Việc bỏ `--require-consensus` không bao giờ biến kiểm
  tra cấu trúc hoặc bộ điều hợp bị thiếu thành mã thoát thành công.

Chứng nhận định lý gốc đòi hỏi một phát biểu hợp lệ, một hạng từ chứng minh được
kiểm tra đối chiếu với nó, các giả định tường minh và phép xây dựng trung thực
từ mã nguồn. Chứng nhận xuyên định dạng đòi hỏi thêm phép dịch bảo toàn phát
biểu và bước kiểm tra bởi hệ thống đích. Cả tên tệp chứng chỉ lẫn kết quả đạt
kiểm tra cấu trúc đều không xác lập các nghĩa vụ này.

## Hợp đồng xác thực {#validation-contract}

| Quy tắc | Lỗi |
| --- | --- |
| `--output` không phải `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` không xác định | Lỗi đối số không hợp lệ liệt kê các tên định dạng và bí danh được nhận diện |
| `--backend` không xác định | Lỗi đối số không hợp lệ liệt kê các tên backend được nhận diện |
| `--theory`, `--conclusion`, hoặc `--body` nội tuyến bị rỗng | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Tệp `--cert` không đọc được hoặc JSON không hợp lệ | Lỗi I/O hoặc `cert file <path> must be valid SmtCertificate JSON: ...` |

## Xem thêm {#see-also}

- **[Phát lại chứng minh gốc](./native-proof-replay.md)** — các phán quyết gốc
  được nhân kiểm tra (`verum-native/1`) và các vật mang chứng minh nguồn.
- **[Kiểm chứng → xuất chứng minh](../verification/proof-export.md)** — bảng
  phân biệt tạo tác và các ranh giới xuất hiện tại.
- **[Kiểm chứng → nhân tin cậy](../verification/trusted-kernel.md)** —
  `proof_checker` gốc khả chuyển và cơ sở tính toán tin cậy.
- **[Tham chiếu CLI](./cli.md#smt-certificate-replay)** — tóm tắt CLI cấp cao.
