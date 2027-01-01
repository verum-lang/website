---
sidebar_position: 9
title: "zk — Halo2 + STARK 零知識證明"
description: "Halo2 + KZG10（基於 BLS12-381 的 Plonk 風格）與 STARK + FRI（後量子安全、透明設定）。兩種共享電路 DSL 設計的互補零知識證明系統。"
status: partial
status_detail: "Ring 5 (domain)。純 Verum 實作的 Halo2 + KZG10 與 STARK + FRI 引擎；core-tests/security/zk/halo2/{circuit, prover, srs, verifier} 與 core-tests/security/zk/stark/{air, prover} 已在直譯器下通過，而 core-tests/security/zk/stark/verifier 仍為未驗證，原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/zh-tw/docs/stdlib/security/zk"
---

# `core.security.zk` — 零知識證明系統 {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5（`domain`）— 純 Verum 實作的 Halo2 + KZG10 與 STARK + FRI 證明引擎**

此模組提供純 Verum 實作的 **Halo2 + KZG10** 與 **STARK + FRI** 引擎
（`core/security/zk/halo2/engine.vr` 與 `core/security/zk/stark/engine.vr`），
零 C/C++ 墊片（shim），亦無任何未註冊的執行期內建函式。兩者均提供電路／AIR
建構器、迭代求值器、證明生成與驗證功能。下表列出底層證明系統的特性。

| 系統 | 設定（Setup） | 後量子安全 | 證明大小 | 驗證者時間 | 最適用情境 |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | 通用 SRS（單次儀式，適用任意電路） | ✗（BLS12-381 + DLog） | 約 1–2 KB | 約 3–5 ms | Rollup 證明、遞迴聚合、短生命週期證明 |
| **STARK + FRI** | 透明設定（僅需選擇體與雜湊） | ✓（僅依賴抗碰撞性） | 約 50–200 KB | 約 5–15 ms | 長期有效的證明、後量子部署 |

兩種系統共享相同的**電路 DSL 設計模式**：使用者先建構待證明關係的不可變描述
（Halo2 使用 `Circuit`，STARK 使用 `Air`），再以見證（witness）輸入呼叫證明者。
驗證者端的構件（`VerifyingKey`／`AirVk`）均採內容定址。

---

## 如何選擇 {#choosing-a-proof-system}

### 選擇 Halo2 的情境 {#choose-halo2-if}

* 你需要在網路傳輸中使用**極小體積的證明**（1–2 KB 對比 50–200 KB）。
* 你需要**遞迴證明組合**——將 N 份證明納入單一簡潔的外層證明中，這常用於 Rollup 聚合器。
* 你的信任模型能接受一次性的通用 SRS 儀式。
* 你需要面對高證明吞吐量時達到最高驗證速度。

### 選擇 STARK 的情境 {#choose-stark-if}

* 你需要開箱即用的**後量子安全性**。STARK 僅依賴底層雜湊的抗碰撞性；不涉及格密碼與配對假設。
* 你需要**透明設定**——無需儀式，也沒有有毒廢料（toxic waste）。
* 你正在為一般消費級 GPU 上的證明者吞吐量進行最佳化。
* 你的驗證者能承受每份證明 50–200 KB 的大小。

這兩種系統並非互斥——混合式部署可在高頻 Rollup 路徑使用 Halo2，並在長期封存證明上使用 STARK。

---

## Halo2 電路配置 {#halo2-circuit-layout}

`core.security.zk.halo2` 匯出 `CircuitColumnType`、`GateConstraint`、
`ConfigureContext`、`Circuit`、`ProvingKey`、`VerifyingKey` 與 `precompute`。
此設定會分別為 advice、instance、fixed 與 selector 欄（column）指派連續索引。
`build(k)` 會消耗該設定，並依宣告順序傳回其欄、selector、邏輯閘（gate）與查表（lookup）。
列（row）數為 `2^k`，且必須能容納於有號 `Int` 中。

### 快速入門 {#quick-start}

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

每個邏輯閘至少需要一條約束。每個查表需要一個已配置的 selector，以及對應每個輸入運算式的
一個 fixed 資料表欄。`set_membership_constraint` 會新增單欄查表，並拒絕型別不符的資料表。
`gate_count()`、`lookup_count()`、`selector_count()` 與 `column_count()` 可用來檢視儲存的配置。

`UniversalSrs.capacity_exponent()` 會傳回其支援的維度。`precompute` 會先依據電路驗證該指數，
再推導證明金鑰與驗證金鑰。純 Verum Halo2 引擎（`core/security/zk/halo2/engine.vr`）實作了
BLS12-381 `F_r` 基數-2 Cooley-Tukey NTT/INTT 與陪集 LDE、基於 BLS12-381 `G1`/`G2` 的通用
KZG10 SRS 儀式（`setup`、`setup_with_entropy`、`verify`、`serialize`、`load`）、迭代式（零遞迴）
`GateConstraint` 展平與求值器、自訂邏輯閘、selector 布林性檢查、Plonk 複製約束置換論證、
Halo2 查表論證、商多項式分塊，以及批次多點 KZG10 開啟與批次驗證。

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

採用 FRI 低次測試（low-degree-test）的 Reed-Solomon IOP。在雜湊函式的抗碰撞性假設下具備後量子安全性，
並採透明設定。StarkWare、RISC Zero、Plonky3 與遞迴 zk-VM 設計均採用此架構。

### 子模組 {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr（軌跡格位上的多項式） /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — 純 Verum STARK + FRI 引擎（體、NTT、Merkle、DEEP-ALI、FRI）
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — 代數中間表示法 {#air-algebraic-intermediate-representation}

在 STARK 中，證明者的宣稱是「存在一條*軌跡（trace）*（由 N 列、每列 K 個體元素組成的序列），使得：

1. 除了最後一列以外的每一列，皆滿足與其後繼列之間的*轉移約束（transition constraint）*；
2. 某些特定格位滿足*邊界約束（boundary constraints）*。」

AIR 即是用於表達這兩種約束的*語言*：定義在軌跡欄上的低次多變數多項式。

### 體選擇 {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD 友善，M31 家族
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT 友善，Plonky3
    | Custom { public modulus: List<Byte> };
```

### API 介面 {#api-surface}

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

`build()` 會消耗該建構器。它會檢查列數是否為 2 的冪次、欄數是否為正數、位元組長度是否可表示，
以及公開輸入元數（arity）。每條轉移約束皆可參考當前列或下一列。在傳回 AIR 之前，系統會檢查欄、
邊界列與多項式次數。`prove()` 在請求生成證明前會先檢查輸入數量與軌跡形狀。不完整的最後一列會回報
實際軌跡的位元組長度以及每列所需的位元組數。


### 證明參數 {#proof-params}

`ProofParams.{fast, production}` 是針對健全性（soundness）／證明大小權衡的預設配置預算：

* `fast()` — 100 位元健全性，證明速度較快。適用於測試網、開發環境與低風險證明。
* `production()` — 128 位元健全性，證明時間較長、證明體積較大。

亦可直接建構記錄字面值（`ProofParams { blowup_factor, num_queries, grinding_factor }`；三個欄位皆為 `public`）。

### 證明生成與驗證 {#proof-generation-and-verification}

純 Verum STARK 引擎（`core/security/zk/stark/engine.vr`）直接在 Verum 中實作了完整的證明與驗證管線，
不依賴任何外部證明器繫結：

- **有限體**：Goldilocks（`p = 2^64 - 2^32 + 1`）、BabyBear（`2^31 - 2^27 + 1`）、Mersenne31 二次擴展體 `F_{p^2}`（2-進位階為 32），以及透過 `BigUint` 支援任意自訂質數模數。
- **多項式與軌跡算術**：迭代式基數-2 Cooley-Tukey NTT/INTT、陪集低次擴展，以及迭代式前序 `AirTerm` 求值與次數定界（零遞迴）。
- **承諾與 FRI**：RFC 6962 網域分離的 BLAKE3 Merkle 樹、Fiat-Shamir 海綿抄本（sponge transcript）、DEEP-ALI 組合多項式、FRI 折疊、工作量證明研磨（grinding），以及單筆／批次驗證。

## 相關模組 {#related-modules}

* [`core.security.ecc.bls12_381`](/zh-tw/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  ——Halo2 + KZG10 的配對後端。
* [`core.hash.crypto.blake3`](/zh-tw/docs/stdlib/hash#blake3) ——
  STARK 的 Merkle 承諾後端。

---

## 參考文獻 {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
