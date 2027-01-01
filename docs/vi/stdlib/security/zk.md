---
sidebar_position: 9
title: "zk — bằng chứng không tiết lộ Halo2 + STARK"
description: "Halo2 + KZG10 (kiểu Plonk trên BLS12-381) và STARK + FRI (an toàn hậu lượng tử, thiết lập minh bạch). Hai hệ thống bằng chứng không tiết lộ bổ trợ cho nhau cùng chia sẻ thiết kế DSL mạch."
status: partial
status_detail: "Vòng 5 (domain). Bộ xử lý Halo2 + KZG10 và STARK + FRI thuần Verum; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} và core-tests/security/zk/stark/{air, prover} đạt dưới trình thông dịch, trong khi core-tests/security/zk/stark/verifier vẫn chưa được xác minh và mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/vi/docs/stdlib/security/zk"
---

# `core.security.zk` — các hệ thống bằng chứng không tiết lộ {#core-security-zk-zero-knowledge-proof-systems}

**Vòng 5 (`domain`) — Bộ xử lý bằng chứng Halo2 + KZG10 và STARK + FRI thuần Verum**

Mô-đun này cung cấp các bộ xử lý **Halo2 + KZG10** và **STARK + FRI** thuần Verum
(`core/security/zk/halo2/engine.vr` và `core/security/zk/stark/engine.vr`)
không có lớp đệm C/C++ và không có intrinsic thời gian chạy nào chưa đăng ký. Cả
hai đều cung cấp bộ dựng mạch/AIR, bộ đánh giá lặp, tạo bằng chứng và xác minh.
Bảng dưới đây nêu các đặc tính của những hệ thống bằng chứng nền tảng.

| Hệ thống | Thiết lập | An toàn hậu lượng tử (PQ) | Kích thước bằng chứng | Thời gian xác minh | Phù hợp nhất cho |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS phổ quát (một nghi thức, mọi mạch) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | bằng chứng rollup, tổng hợp đệ quy, bằng chứng vòng đời ngắn |
| **STARK + FRI** | minh bạch (chỉ chọn trường + hàm băm) | ✓ (chỉ dựa trên kháng va chạm) | ~50–200 KB | ~5–15 ms | chứng thực dài hạn, triển khai hậu lượng tử |

Cả hai hệ thống đều chia sẻ **mẫu thiết kế DSL mạch**: người dùng xây dựng một mô
tả bất biến cho quan hệ cần chứng minh (`Circuit` cho Halo2, `Air` cho STARK),
sau đó gọi bộ chứng minh (prover) với các đầu vào chứng nhân (witness). Các tạo
tác phía bộ xác minh (`VerifyingKey` / `AirVk`) được định địa chỉ theo nội dung.

---

## Khi nào chọn hệ thống nào {#choosing-a-proof-system}

### Chọn Halo2 nếu {#choose-halo2-if}

* Bạn cần **bằng chứng cực nhỏ** trên đường truyền (1–2 KB so với 50–200 KB).
* Bạn cần **ghép nối bằng chứng đệ quy** — chứng minh N bằng chứng trong một
  bằng chứng ngoài súc tích duy nhất, thường dùng bởi các bộ tổng hợp rollup.
* Mô hình tin cậy của bạn chấp nhận một nghi thức SRS phổ quát thực hiện một lần.
* Bạn cần tốc độ xác minh tối đa cho lưu lượng bằng chứng lớn.

### Chọn STARK nếu {#choose-stark-if}

* Bạn cần **an toàn hậu lượng tử** ngay lập tức. STARK chỉ dựa trên tính kháng
  va chạm của hàm băm nền tảng; các giả định về dàn (lattice) và ghép cặp
  (pairing) không áp dụng.
* Bạn cần **thiết lập minh bạch** — không nghi thức, không dữ liệu độc hại (toxic waste).
* Bạn đang tối ưu hóa thông lượng tạo bằng chứng trên GPU phổ thông.
* Bộ xác minh của bạn có thể tiếp nhận 50–200 KB cho mỗi bằng chứng.

Hai hệ thống không loại trừ lẫn nhau — một triển khai lai sử dụng Halo2 cho các
đường dẫn rollup nóng và STARK cho các chứng thực lưu trữ dài hạn.

---

## Bố cục mạch Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` xuất ra `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` và `precompute`.
Cấu hình gán các chỉ số liên tiếp một cách độc lập cho các cột advice,
instance, fixed và selector. `build(k)` tiêu thụ cấu hình và trả về các cột,
selector, cổng (gate) và bảng tra cứu (lookup) theo thứ tự khai báo. Số hàng
là `2^k` và phải vừa trong một `Int` có dấu.

### Bắt đầu nhanh {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Mỗi cổng cần ít nhất một ràng buộc. Một phép tra cứu cần một selector đã cấp
phát và một cột bảng cố định cho mỗi biểu thức đầu vào.
`set_membership_constraint` thêm một phép tra cứu một cột và từ chối bảng sai
loại. `gate_count()`, `lookup_count()`, `selector_count()` và `column_count()`
kiểm tra bố cục đã lưu.

`UniversalSrs.capacity_exponent()` cho biết số mũ chiều được hỗ trợ. `precompute`
xác thực số mũ đó đối với mạch trước khi suy dẫn khóa chứng minh và khóa xác
minh. Bộ xử lý Halo2 thuần Verum (`core/security/zk/halo2/engine.vr`) triển
khai NTT/INTT Cooley-Tukey cơ số 2 trên `F_r` của BLS12-381 và LDE coset, nghi
thức SRS KZG10 phổ quát (`setup`, `setup_with_entropy`, `verify`, `serialize`,
`load`) trên `G1`/`G2` của BLS12-381, bộ trải phẳng và đánh giá `GateConstraint`
lặp (không đệ quy), các cổng tùy chỉnh, tính nhị phân của selector, lập luận
hoán vị ràng buộc sao chép kiểu Plonk, lập luận tra cứu Halo2, phân mảnh thương
(quotient chunking), cũng như mở đa điểm theo lô KZG10 và xác minh theo lô.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

IOP Reed-Solomon với phép kiểm tra bậc thấp FRI. An toàn hậu lượng tử dựa trên
tính kháng va chạm của hàm băm. Thiết lập minh bạch. Được dùng bởi StarkWare,
RISC Zero, Plonky3 và các thiết kế zk-VM đệ quy.

### Các mô-đun con {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — DSL AIR: Expr (đa thức trên các ô vết) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Bộ xử lý STARK + FRI thuần Verum (trường, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Biểu diễn trung gian đại số {#air-algebraic-intermediate-representation}

Trong một STARK, khẳng định của bộ chứng minh là "tồn tại một *vết* (trace —
một dãy gồm N hàng, mỗi hàng K phần tử trường) sao cho:

1. mọi hàng trừ hàng cuối đều thỏa mãn *ràng buộc chuyển tiếp* (transition constraint)
   với hàng kế tiếp của nó;
2. một số ô cụ thể thỏa mãn các *ràng buộc biên* (boundary constraints)."

AIR là *ngôn ngữ* dùng để biểu diễn cả hai loại ràng buộc đó: các đa thức nhiều
biến bậc thấp trên các cột của vết.

### Lựa chọn trường {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — thân thiện SIMD, họ M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — thân thiện NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Bề mặt API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` tiêu thụ builder. Nó kiểm tra số hàng có phải lũy thừa của hai, số
cột dương, độ dài byte có thể biểu diễn được và số lượng đầu vào công khai.
Mỗi chuyển tiếp có thể tham chiếu hàng hiện tại hoặc hàng kế tiếp. Các cột,
hàng biên và số mũ đa thức đều được kiểm tra trước khi trả về AIR. `prove()`
kiểm tra số lượng đầu vào và hình dạng vết trước khi yêu cầu sinh bằng chứng.
Một hàng cuối bị thiếu phần sẽ báo cáo độ dài vết thực tế theo byte và số byte
cần thiết trên mỗi hàng.


### Tham số bằng chứng {#proof-params}

`ProofParams.{fast, production}` là các mức thiết lập sẵn cho sự đánh đổi giữa
độ vững chắc (soundness) và kích thước:

* `fast()` — độ vững chắc 100-bit, tạo bằng chứng nhanh. Phù hợp cho testnet,
  môi trường phát triển, các bằng chứng rủi ro thấp.
* `production()` — độ vững chắc 128-bit, tạo bằng chứng chậm hơn, bằng chứng lớn hơn.

Hoặc khởi tạo trực tiếp một bản ghi nguyên văn (`ProofParams { blowup_factor, num_queries, grinding_factor }`; cả ba trường đều là `public`).

### Sinh bằng chứng và xác minh {#proof-generation-and-verification}

Bộ xử lý STARK thuần Verum (`core/security/zk/stark/engine.vr`) triển khai
toàn bộ quy trình tạo bằng chứng và xác minh trực tiếp bằng Verum mà không có
ràng buộc tới bộ chứng minh bên ngoài nào:

- **Trường hữu hạn**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), mở rộng bậc hai Mersenne31 `F_{p^2}` (tính 2-adic bậc 32), và các mô-đun nguyên tố tùy ý thông qua `BigUint`.
- **Số học đa thức & vết**: NTT/INTT Cooley-Tukey cơ số 2 dạng lặp, mở rộng bậc thấp coset, cùng phép đánh giá `AirTerm` theo thứ tự tiền tố dạng lặp và chặn bậc (không đệ quy).
- **Cam kết & FRI**: Cây Merkle BLAKE3 phân tách miền theo RFC 6962, bản ghi bọt biển Fiat-Shamir, đa thức hợp thành DEEP-ALI, phép gập FRI, nghiền bằng chứng công việc (proof-of-work grinding), và xác minh đơn lẻ/theo lô.

## Các mô-đun liên quan {#related-modules}

* [`core.security.ecc.bls12_381`](/vi/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — phần phụ trợ ghép cặp cho Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/vi/docs/stdlib/hash#blake3) —
  phần phụ trợ cam kết Merkle cho STARK.

---

## Tài liệu tham khảo {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
