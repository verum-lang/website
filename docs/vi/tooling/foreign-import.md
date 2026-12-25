---
sidebar_position: 16
title: Nhập từ hệ thống ngoại lai
description: "Tài liệu Verum: Nhập từ hệ thống ngoại lai."
locale: "vi"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/vi/docs/tooling/foreign-import"
---

# `verum foreign-import` — Đọc các định lý Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` là **chiều đảo ngược của xuất liên định dạng**.
Nó đọc một tệp mã nguồn Coq / Lean4 / Mizar / Isabelle và xuất ra một
bộ khung `.vr` của Verum với một khai báo có thân `@axiom` cho mỗi
định lý được nhập, đồng thời quy chiếu ngược về nguồn gốc thông qua
`@framework(<system>, "<source>:<line>")`.

Người dùng hoặc chiến thuật LLM sau đó điền phần thân chứng minh bằng các
chiến thuật của Verum, hoặc giữ lại `@axiom` và coi hệ thống ngoại lai là
ranh giới tin cậy (trust boundary). Dù bằng cách nào, **chuỗi trích dẫn vẫn được bảo toàn**:
`verum audit --framework-axioms` liệt kê mọi định lý có nguồn gốc ngoại lai
trong kho ngữ liệu (corpus).

## Mô hình tư duy {#mental-model}

Một kho ngữ liệu Verum và một kho ngữ liệu ngoại lai mô tả cùng các định lý từ
những góc độ nền tảng khác nhau. Việc nhập giúp kho ngữ liệu ngoại lai
**truy cập được từ mã nguồn Verum**: một tệp Lean4 `Mathlib.Algebra.Group.Basic`
trở thành một tệp `.vr` với một bộ khung định lý Verum cho mỗi định lý Lean,
sẵn sàng để (a) được chứng minh hoàn tất bằng một chiến thuật Verum, hoặc (b)
được chấp nhận thông qua `@axiom` trong khi giữ Lean làm ranh giới tin cậy.

## Lệnh con {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Thẻ hệ thống `--from` {#from-system-tag}

Tên chuẩn + bí danh:

| Tên chuẩn | Bí danh | Phần mở rộng nguồn |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Định dạng | Đầu ra |
|---|---|
| `skeleton` (mặc định) | Một mã nguồn `.vr` hoàn chỉnh mà bạn có thể chép vào dự án của mình. |
| `json` | Tải trọng có cấu trúc cho công cụ — mỗi định lý được nhập được liệt kê với `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Số lượng dễ đọc cho con người + danh sách tên. |

### `--out` {#out}

Nếu không có `--out`, đầu ra được ghi ra stdout. Với `--out <PATH>`, đầu ra
được ghi xuống đĩa.

## Ví dụ {#examples}

### Nhập tệp Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Sau đó bạn dịch các phát biểu Coq gốc (được bảo lưu dưới dạng
chú thích) sang các mệnh đề Verum và thay thế `proof by axiom`
bằng một thân chiến thuật Verum.

### Nhập tệp Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr hiện chứa một khai báo Verum có thân `@axiom`
# cho mỗi định lý Mathlib, được quy chiếu ngược về
# số dòng gốc.
```

### Đầu ra JSON cho công cụ {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Đầu ra tóm tắt {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Hợp đồng trích xuất theo từng hệ thống {#per-system-extraction-contract}

Các bộ nhập trích xuất **phát biểu** (chữ ký + mệnh đề);
phần thân chứng minh được chấp nhận dưới dạng `@axiom`. Việc trích xuất ở mức phát biểu
điền vào kho ngữ liệu Verum danh mục định lý ngoại lai; việc dịch toàn bộ
biểu thức chứng minh (proof-term) hiện chưa được triển khai.

### Coq {#coq}

Nhận diện các từ khóa cấp cao nhất `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Phát biểu chạy từ dấu `:` sau tên
tới dấu `.` kết thúc (ký tự kết thúc phát biểu của Coq). Các chú thích `(* ... *)`
được lược bỏ trước khi trích xuất.

### Lean 4 {#lean-4}

Nhận diện `theorem` / `lemma` / `axiom` / `def`. Phát biểu chạy
từ dấu `:` sau tên tới `:=` (ký hiệu phân tách chứng minh). Dừng ở
cuối dòng nếu không có `:=` (các tiên đề). Các chú thích dòng `-- ...`
được lược bỏ trước khi trích xuất.

### Mizar {#mizar}

Nhận diện `theorem` / `definition`. Phát biểu chạy tới dấu `;` tiếp theo
(ký tự kết thúc phát biểu của Mizar). Các chú thích dòng `:: ...`
được lược bỏ trước khi trích xuất.

### Isabelle/HOL {#isabelle-hol}

Nhận diện `theorem` / `lemma` / `axiomatization`. Phát biểu
kéo dài cho đến từ khóa `proof` / `by` / `apply` tiếp theo (nơi
phần thân chứng minh bắt đầu). Các chú thích khối `(* ... *)` được lược bỏ trước khi
trích xuất.

## Hợp đồng xác thực — `verum foreign-import` {#validation-contract}

| Quy tắc | Lỗi |
|---|---|
| `--from` không nằm trong danh sách chuẩn / bí danh | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` không phải `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Tệp nguồn không tồn tại | Lỗi I/O được báo cáo trên stderr, mã thoát khác 0. |

## Đường bao tái lập {#reproducibility-envelope}

Quy chiếu `@framework(<system>, "<source>:<line>")` tiếp tục tồn tại
trong đường ống kiểm toán của Verum: `verum audit --framework-axioms` liệt kê
mọi định lý được nhập nhóm theo hệ thống nguồn, nhờ đó người đánh giá thấy
chính xác những định lý nào Verum đang ủy thác cho nền tảng ngoại lai
nào. Kết hợp với trình tạo bài báo tự động, các sản phẩm công bố của bạn
trích dẫn nguồn từ hệ thống ngoại lai như một ranh giới tin cậy hạng nhất.

## Khả năng tái lập hai chiều {#bidirectional-reproducibility}

Cùng với `verum export`, lệnh này khép kín vòng lặp
trung lập về nền tảng:

```text
   nguồn ngoại lai                kho ngữ liệu Verum              đích ngoại lai
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  thân chứng minh phía Verum
                                      │  (hoặc giữ dưới dạng @axiom)
```

Một định lý được chứng minh trong Verum có thể xuất sang Lean; một định lý được chứng minh
trong Lean có thể nhập vào Verum và được (tái) chứng minh bởi nhân chứng minh của Verum.
Bất kỳ sự bất đồng nào ở bước nào đều là lỗi ở đâu đó trong chuỗi — **kiểm tra
tính nhất quán liên hệ thống** sử dụng đồng nhất thức khứ hồi (round-trip identity) để
phát hiện lỗi trong nhân của một trong hai hệ thống.

## Sử dụng trong CI {#ci-usage}

```bash
# Nhập Mathlib hằng ngày: kéo bản Mathlib mới nhất, tạo lại các khung
# tiên đề Verum, chạy `verum audit --framework-axioms` để xem phần
# sai khác so với bản nhập hôm qua.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → xuất chứng minh](/vi/docs/verification/proof-export)**
  — chiều ngược lại (Verum → ngoại lai).
- **[Kiểm chứng → tiên đề khung](/vi/docs/verification/framework-axioms)**
  — ý nghĩa của quy chiếu `@framework(...)` và cách các bề mặt kiểm toán
  tiêu thụ nó.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — mọi
  định lý được nhập đều xuất hiện trong bài báo kết xuất kèm theo
  quy chiếu hệ thống nguồn của nó.
- **[Kiểm chứng → kho ngữ liệu chứng minh](/vi/docs/verification/proof-corpora)**
  — các quy ước cấp kho ngữ liệu (bố cục tệp, quy chiếu, vệ sinh mã nguồn).
