---
sidebar_position: 9
title: "Xuất chứng minh"
description: "Các định dạng xuất được hỗ trợ, việc từ chối đích chứng minh ngoại lai, đường dẫn đầu ra, tệp phụ trợ nguồn gốc và yêu cầu tiếp nhận cho verum export."
locale: "vi"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/vi/docs/verification/proof-export"
---

# Xuất chứng minh {#proof-export}

`verum export` (và bí danh `verum export-proofs`) cung cấp hai đích xuất
được bật — **IR đã định kiểu có phiên bản** (`typed-ir`) và **Cú pháp kiểu hàm
OWL 2** (`owl2-fs`) — đồng thời **từ chối** các đích chứng minh ngoại lai
(`lean`, `coq`, `dedukti`, `agda`, và `metamath`) theo cơ chế thất bại đóng
(fail-closed) trước khi dò tìm hay tạo bất kỳ tệp đầu ra nào.

:::warning{title="Các đích chứng minh ngoại lai bị từ chối trước khi thực hiện I/O tệp"}
Trình xuất dự án hiện chưa bảo toàn nguyên vẹn phát biểu nguồn đã định kiểu
sang các trình kết xuất trợ lý chứng minh bên ngoài. Việc in ra `axiom name : Prop`,
`sorry`, `Admitted`, `postulate`, hay `$= ? $.` sẽ không xác lập được phát biểu
nguồn, và một trích dẫn nguồn hay tệp phụ trợ nguồn gốc (provenance sidecar)
không thể vá được phần dịch bị thiếu. Việc yêu cầu `lean`, `coq`, `dedukti`,
`agda`, hoặc `metamath` sẽ thoát với mã `106` (`FeatureNotImplemented`) và giữ
nguyên vẹn mọi đầu ra hiện có do người dùng chọn.
:::

## Bắt đầu nhanh {#quick-start}

Kiểm chứng cục bộ một định lý số học gọn gàng trước khi xuất IR chứng minh đã định kiểu bằng `verum export --to typed-ir` (hoặc bí danh `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Tóm tắt lệnh {#command-synopsis}

Cả `verum export` và `verum export-proofs` đều đi qua cùng một phần triển khai
trong `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Cờ / Đối số | Bắt buộc | Hành vi |
|---|---|---|
| `--to <FORMAT>` | Có | Chọn định dạng đích (xem bảng đích bên dưới). |
| `[FILE]` | Chỉ cho `typed-ir` | Tệp nguồn `.vr` đơn lẻ để kiểm tra kiểu và xuất. Không dùng cho `owl2-fs`, vốn duyệt toàn bộ dự án đặt gốc tại `Verum.toml`. |
| `-o`, `--output <PATH>` | Không | Đường dẫn tệp đích. Mặc định là `<source>.vtir` cho `typed-ir` và `certificates/owl2-fs/export.ofn` cho `owl2-fs`. Các thư mục cha được tạo tự động. |
| `--with-provenance` | Không | Đối với `owl2-fs`, ghi một tệp phụ trợ quy kết nguồn gốc tại `<output>.provenance.json`. Bị bỏ qua bởi `typed-ir`. Không bật các đích chứng minh ngoại lai bị từ chối và không mang thẩm quyền chứng minh. |

## Các định dạng đích {#target-formats}

| Đích (`--to`) | Bí danh được chấp nhận | Phần mở rộng | Trạng thái | Đường dẫn đầu ra mặc định | Hành vi thoát |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Đã bật | `<source>.vtir` | `0` khi xuất thành công sau kiểm tra; khác 0 nếu kiểm tra kiểu thất bại hoặc thiếu `<FILE>` |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Đã bật | `certificates/owl2-fs/export.ofn` | `0` khi xuất thành công; khác 0 nếu không tìm thấy tệp kê khai hoặc I/O tệp thất bại |
| `lean` | `lean4` | `.lean` | Bị từ chối | Không ghi gì | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Bị từ chối | Không ghi gì | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Bị từ chối | Không ghi gì | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Bị từ chối | Không ghi gì | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Bị từ chối | Không ghi gì | `106` (`FeatureNotImplemented`) |

Mọi tên định dạng không nhận diện được (chẳng hạn `isabelle`) bị bác bỏ ngay ở
bước phân tích đối số với chẩn đoán đối số không hợp lệ và mã thoát `1`.

## Xuất IR đã định kiểu (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` phát ra bản tuần tự hóa JSON chuẩn tắc, có phiên bản và tự mô tả
của một mô-đun Verum đơn lẻ đã kiểm tra (`verum_compiler::typed_export`,
lược đồ `verum-typed-ir` phiên bản `2.0.0`) sau bước kiểm tra kiểu tầng đầu và
trước bước hạ thấp xuống mã byte hay mã gốc.

```bash
# Đầu ra mặc định: src/main.vtir
verum export --to typed-ir src/main.vr

# Đường dẫn đầu ra tường minh
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Hợp đồng và các byte chuẩn tắc {#contract-and-canonical-bytes}

1. **Kiểm tra trước khi xuất.** Tầng đầu chạy đầy đủ phân tích cú pháp, đăng ký
   và suy luận kiểu (`check_only`) trước khi dựng tạo tác. Một tệp có bất kỳ lỗi
   kiểu nào sẽ bị từ chối và không ghi tệp `.vtir`.
2. **Ranh giới lược đồ tường minh.** Các kiểu dây được chuyển đổi một cách tường
   minh thay vì tuần tự hóa trực tiếp từ cấu trúc AST nội bộ.
3. **Tính tất định theo từng byte.** Các ánh xạ (map) dùng khóa đã sắp xếp, các
   khai báo được sắp xếp theo tên, các mục lồng nhau bảo toàn thứ tự nguồn, và
   đầu ra là JSON định dạng đẹp kèm ký tự xuống dòng cuối tệp. Không có dấu thời
   gian, đường dẫn hệ thống tệp tuyệt đối hay giá trị môi trường nào lọt vào tệp.
4. **Biểu thức có cấu trúc kèm dự phòng không mất mát.** Các hợp đồng (`requires`,
   `ensures`, `decreases`), thuộc tính và thân hàm được xuất có cấu trúc ở những
   nơi được hỗ trợ, và lùi về nút tường minh `Opaque { source }` do bộ in đẹp chuẩn
   tắc kết xuất đối với các dạng chưa được bao phủ.
5. **Thuộc tính nguyên văn.** Các thuộc tính được bảo toàn cùng tên và các đối số
   kết xuất từ mã nguồn để các backend bên ngoài có thể tra cứu theo chúng.

Lớp vỏ bọc cấp cao nhất tiêu biểu:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Xuất bản thể học OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` duyệt toàn bộ các tệp `.vr` dưới thư mục tệp kê khai của dự án hiện
tại (bỏ qua các thư mục ẩn, `target/`, và `node_modules/`), dựng `Owl2Graph`
chuẩn tắc dùng chung với `verum audit --owl2-classify`, và ghi ra một tài liệu
`.ofn` theo Cú pháp kiểu hàm W3C OWL 2 được sắp xếp để đảm bảo khác biệt CI tất định.

```bash
# Đầu ra mặc định: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Đường dẫn đầu ra tùy chỉnh kèm tệp phụ trợ nguồn gốc (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Xem [Tích hợp OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
để biết ánh xạ chính xác từ thuộc tính sang tiên đề, các quy tắc IRI cơ sở và quy
trình khứ hồi với `verum import --from owl2-fs`.

### Tệp phụ trợ nguồn gốc (`--with-provenance`) {#provenance-sidecar-with-provenance}

Khi truyền `--with-provenance` cùng với `--to owl2-fs`, Verum ghi tệp
`<output>.provenance.json` bên cạnh tệp `.ofn`.
Mỗi mục ghi nhận quy kết khai báo được phát hiện trong quá trình duyệt dự án:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Tệp đi kèm bao gồm các tiên đề, định lý, bổ đề và hệ quả được khai báo ở cấp cao nhất trong các tệp nguồn tìm thấy. Khi dùng `--with-provenance`, nếu có lỗi khi duyệt hoặc phân tích cú pháp tệp, dấu `@framework` trên một trong các khai báo này sai định dạng hoặc phạm vi mã nguồn không rõ ràng thì quá trình xuất sẽ dừng trước khi ghi bất kỳ tệp nào trong hai tệp đầu ra.

| Trường trong tệp phụ trợ | Ý nghĩa |
|---|---|
| `schema_version` | Nếu có khai báo mang nhiều dấu `@framework`, toàn bộ tệp dùng phiên bản `2`. Các trường hợp còn lại dùng phiên bản `1`. |
| `target_format` | Chuỗi đích chuẩn tắc (`"owl2-fs"`). |
| `declaration_count` | Số lượng khai báo `axiom`, `theorem`, `lemma`, và `corollary` thu thập được. |
| `declarations[].name`, `kind`, `source_file` | Định danh được khai báo, từ khóa loại khai báo, và đường dẫn tương đối theo tệp kê khai. |
| `declarations[].framework_name`, `framework_citation` | Hai trường mô tả dấu duy nhất. Nếu không có dấu hoặc có nhiều dấu, cả hai đều có giá trị `null`. |
| `declarations[].frameworks` | Chỉ có trong phiên bản `2`. Mỗi khai báo liệt kê các cặp `{name, citation}` theo thứ tự trong mã nguồn, kể cả các cặp lặp lại và tên không xác định. Nếu không có dấu, danh sách là `[]`. |
| `declarations[].discharge_strategy` | Luôn là `"statement_only"` — cho biết siêu dữ liệu quy kết không có hạng tử chứng minh được hạ thấp. |
| `declarations[].obligation_hash`, `proof_term` | Các trường dành riêng (`null`); tệp phụ trợ nguồn gốc không chứng nhận hay phát lại chứng minh. |

## Từ chối các đích chứng minh ngoại lai {#refusal-of-foreign-proof-targets}

Việc gọi `verum export` hoặc `verum export-proofs` với `lean`, `coq`, `dedukti`,
`agda`, hoặc `metamath` thất bại ngay lập tức trước khi quét tệp dự án hay thay đổi
hệ thống tệp:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Việc lặp lại lệnh không bao giờ ghi đè lên tạo tác hiện có và không bao giờ thay
thế nó bằng một giàn giáo được thừa nhận. Mọi giàn giáo lịch sử lưu trữ ở nơi khác
vẫn chỉ là đầu vào di chuyển chưa kiểm chứng chứ không phải chứng chỉ chứng minh.

## Các tạo tác riêng biệt {#distinct-artifacts}

| Tạo tác | Ý nghĩa |
|---|---|
| Phán quyết `verum-native/1` | Phát biểu và chứng chỉ gốc chính xác được phát lại bởi trình kiểm tra khả chuyển |
| Phán quyết `verum-native-funext/1` | Phát lại gốc dưới tính mở rộng hàm phụ thuộc được chọn tường minh |
| Vật mang `verum-source-pi-id/1` | Mã nguồn thực tế cộng với khai báo được chọn, được chi tiết hóa dưới một hồ sơ logic tường minh |
| Vật mang `verum-source-finite/1` | Thân hàm hữu hạn thực tế và các hợp đồng, được chi tiết hóa thành một phán quyết gốc cho mọi đầu vào |
| `.vproof` | Chứng chỉ đóng tối thiểu được `verum check-proof` chấp nhận theo hợp đồng đầu vào riêng của nó |
| `SmtCertificate` | Phong bì bộ giải không tin cậy mang theo các byte vết mờ đục và mã băm nghĩa vụ; bị `replay_smt_cert` từ chối với `UnsupportedSmtCertificate` |
| IR đã định kiểu (`.vtir`) | Biểu diễn chương trình chuẩn tắc đã kiểm tra (`verum-typed-ir` v`2.0.0`), không phải chứng minh định lý ngoại lai |
| Đầu ra OWL 2 (`.ofn`) | Biểu diễn bản thể học phát sinh từ các thuộc tính `@owl2_*`, không phải chứng minh cho các hợp đồng nguồn |
| Tệp phụ trợ nguồn gốc (`.provenance.json`) | Siêu dữ liệu quy kết mã nguồn và `@framework(...)`, không phải chứng chỉ định lý |

## Các trình kết xuất ngoại lai được giữ lại so với đường dẫn tiếp nhận đã bật {#retained-foreign-renderers-vs-enabled-admission-paths}

Các trình kết xuất ngoại lai nội bộ còn được giữ lại trong mã nguồn là các thành
phần cài đặt được chạy bởi các phép đối chứng hồi quy kết xuất, không phải các
đường dẫn tiếp nhận chứng minh dự án đã bật. Các phép áp dụng được hỗ trợ bảo toàn
mọi đối số tường minh, và trình kết xuất từ chối các mệnh đề trung gian, các ràng
buộc có phạm vi hoặc các khởi tạo tổng quát mà nó không thể dịch trung thực thay
vì bỏ qua các bước đó để chỉ chứng minh kết luận cuối cùng.

Chỉ riêng các kiểm tra định dạng không xác lập được việc trình kiểm tra đích chấp
nhận. Một phép đối chứng Lean độc lập có mục tiêu kiểm tra một phép áp dụng được
kết xuất thực tế và từ chối chính phép áp dụng đó với một đối số bị chỉnh sửa, mà
không tuyên bố tính đúng đắn của phép dịch nói chung.

Để kiểm tra chứng minh nguồn và gốc, hãy sử dụng
[hồ sơ hệ thống tri thức](./knowledge-systems.md) hoặc
[hồ sơ hàm nguồn hữu hạn](../tooling/native-proof-replay.md#finite-source-function-contracts) tường minh.

## Điều kiện để bật một đích chứng minh {#conditions-for-enabling-a-proof-target}

Việc bật một đích chứng minh ngoại lai làm trình xuất chứng chỉ dự án đòi hỏi tất
cả những điều kiện sau:

1. **Bảo toàn đầy đủ phát biểu.** Các biến ràng buộc, cấp độ vũ trụ, kiểu phụ thuộc,
   tiền đề, định nghĩa và các tiên đề được thừa nhận phải dịch trung thực mà không
   sụp đổ phát biểu thành các phần giữ chỗ `Prop` trần trụi.
2. **Các hạng tử chứng minh có cư ngụ.** Một hạng tử chứng minh phải cư ngụ trong
   phát biểu đã dịch của nó; bản thân một mệnh đề không phải là chứng minh của chính nó.
3. **Phát lại trên trình kiểm tra đích.** Trình kiểm tra đích phải phát lại được hạng
   tử phát ra mà không có giả định chưa khai báo hoặc lỗ hổng được thừa nhận nào.
4. **Bảo lưu nguồn gốc và kết quả.** Danh tính nguồn, danh tính đích và kết quả
   của trình kiểm tra phải được ghi nhận cùng với chứng chỉ.

Bảo toàn chứng minh yếu hơn tính bảo toàn (conservativity), tính trung thực
(faithfulness) hay sự tương đương về nền tảng. Mỗi tính chất siêu lý thuyết mạnh hơn
đều cần chứng minh riêng; một nhãn khung làm việc không thể xác lập bất kỳ tính chất
nào trong số đó.

## Phần triển khai và tài liệu liên quan {#implementation-and-related-documentation}

- Cổng tiếp nhận xuất dự án:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Bộ tuần tự hóa Typed-IR:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Bộ chi tiết hóa mã nguồn độc lập:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Quy trình kiểm chứng CLI](./cli-workflow.md): mã thoát (`101`, `105`, `106`) và hợp đồng lệnh.
- [Hồ sơ hệ thống tri thức](./knowledge-systems.md): phát lại gốc và liên kết mã nguồn có thể tái lập.
- [Tích hợp OWL 2](./owl2.md): quy trình xuất và nhập Cú pháp kiểu hàm.
