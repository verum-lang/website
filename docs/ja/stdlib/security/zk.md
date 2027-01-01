---
sidebar_position: 9
title: "zk — Halo2 + STARK ゼロ知識証明"
description: "Halo2 + KZG10（BLS12-381 上の Plonk スタイル）および STARK + FRI（耐量子安全、透過的セットアップ）。回路 DSL 設計を共有する 2 つの相補的なゼロ知識証明システム。"
status: partial
status_detail: "Ring 5（domain）。純粋 Verum による Halo2 + KZG10 および STARK + FRI エンジン。core-tests/security/zk/halo2/{circuit, prover, srs, verifier} および core-tests/security/zk/stark/{air, prover} はインタプリタ下で合格している一方、core-tests/security/zk/stark/verifier は未検証のままであり、ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/ja/docs/stdlib/security/zk"
---

# `core.security.zk` — ゼロ知識証明システム {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5（`domain`）— 純粋 Verum による Halo2 + KZG10 および STARK + FRI 証明エンジン**

このモジュールは、C/C++ シムゼロかつ未登録ランタイム組み込み関数ゼロの純粋 Verum 製 **Halo2 + KZG10** および **STARK + FRI** エンジン（`core/security/zk/halo2/engine.vr` および `core/security/zk/stark/engine.vr`）を提供します。どちらも回路／AIR ビルダー、反復評価器、証明生成、および検証を備えています。次の表は、基盤となる証明システムの特性を示しています。

| システム | セットアップ | 耐量子安全 | 証明サイズ | 検証時間 | 適した用途 |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | 汎用 SRS（1 回のセレモニーで任意の回路に対応） | ✗（BLS12-381 + DLog） | 約 1–2 KB | 約 3–5 ms | ロールアップ証明、再帰的集約、短命な証明 |
| **STARK + FRI** | 透過的（体とハッシュの選択のみ） | ✓（衝突耐性のみ） | 約 50–200 KB | 約 5–15 ms | 長命なアテステーション、耐量子デプロイ |

両システムは共通の **回路 DSL 設計パターン** を採用しています。ユーザーは証明対象の関係の不変な記述（Halo2 では `Circuit`、STARK では `Air`）を構築し、ウィットネス入力を与えて証明器（prover）を呼び出します。検証者側の成果物（`VerifyingKey` / `AirVk`）はコンテンツアドレス指定されます。

---

## どちらをいつ選ぶべきか {#choosing-a-proof-system}

### Halo2 を選ぶ場合 {#choose-halo2-if}

* ネットワーク上で **極小の証明**（50–200 KB に対して 1–2 KB）が必要な場合。
* **再帰的証明合成**（ロールアップアグリゲーターで使われる、N 個の証明を単一の簡潔な外部証明にまとめる処理）が必要な場合。
* 信頼モデルとして 1 回限りの汎用 SRS セレモニーを許容できる場合。
* 大量の証明を処理するために最大の検証速度が必要な場合。

### STARK を選ぶ場合 {#choose-stark-if}

* 最初から **耐量子安全性** が必要な場合。STARK は基盤ハッシュ関数の衝突耐性のみに依存するため、格子仮定やペアリング仮定が適用されません。
* **透過的セットアップ**（セレモニー不要、toxic waste なし）が必要な場合。
* 汎用 GPU 上での証明器スループットを最適化したい場合。
* 検証者が 1 証明あたり 50–200 KB を許容できる場合。

この 2 つのシステムは相互排他的ではありません。ハイブリッド構成では、高頻度のロールアップ経路に Halo2 を使用し、長期保存のアテステーションに STARK を使用します。

---

## Halo2 回路レイアウト {#halo2-circuit-layout}

`core.security.zk.halo2` は `CircuitColumnType`、`GateConstraint`、`ConfigureContext`、`Circuit`、`ProvingKey`、`VerifyingKey`、および `precompute` をエクスポートします。この構成では、advice、instance、fixed、selector の各列に連続したインデックスが独立して割り当てられます。`build(k)` は構成を消費し、その列、セレクタ、ゲート、およびルックアップを宣言順で返します。行数は `2^k` であり、符号付き `Int` に収まる必要があります。

### クイックスタート {#quick-start}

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

各ゲートには少なくとも 1 つの制約が必要です。ルックアップには、割り当て済みのセレクタと、各入力式に対して 1 つの fixed テーブル列が必要です。`set_membership_constraint` は単一列ルックアップを追加し、種類の誤ったテーブルを拒否します。`gate_count()`、`lookup_count()`、`selector_count()`、および `column_count()` は格納されたレイアウトを検査します。

`UniversalSrs.capacity_exponent()` はサポートされている次元を返します。`precompute` は証明鍵と検証鍵を導出する前に、その指数を回路に対して検証します。純粋 Verum 製 Halo2 エンジン（`core/security/zk/halo2/engine.vr`）は、BLS12-381 `F_r` 基数 2 Cooley-Tukey NTT/INTT および剰余類（coset）LDE、BLS12-381 `G1`/`G2` 上の汎用 KZG10 SRS セレモニー（`setup`、`setup_with_entropy`、`verify`、`serialize`、`load`）、反復型（再帰ゼロ）の `GateConstraint` フラット化器および評価器、カスタムゲート、セレクタのブール性検査、Plonk コピー制約置換アーギュメント、Halo2 ルックアップアーギュメント、商多項式チャンク分割、およびバッチ多点 KZG10 オープンとバッチ検証を実装しています。

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

FRI 低次数テストを備えた Reed-Solomon IOP です。ハッシュ関数の衝突耐性の下で耐量子安全であり、透過的セットアップを採用しています。StarkWare、RISC Zero、Plonky3、再帰的 zk-VM 設計で使用されています。

### サブモジュール {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr（トレースセル上の多項式）/
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — 純粋 Verum 製 STARK + FRI エンジン（有限体、NTT、Merkle、DEEP-ALI、FRI）
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — 代数中間表現（Algebraic Intermediate Representation） {#air-algebraic-intermediate-representation}

STARK における証明者の主張は「次を満たす *トレース*（それぞれ K 個の体要素からなる N 行の列）が存在する」というものです：

1. 最終行を除くすべての行が、その次の行に対して *遷移制約（transition constraint）* を満たす；
2. 特定のセルが *境界制約（boundary constraints）* を満たす。

AIR はこれら両方の制約を表現する *言語* であり、トレース列上の低次数多変数多項式として記述されます。

### 体の選択 {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD 向け、M31 ファミリ
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT 向け、Plonky3
    | Custom { public modulus: List<Byte> };
```

### API サーフェス {#api-surface}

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

`build()` はビルダーを消費します。行数が 2 のべき乗であること、列数が正であること、表現可能なバイト長であること、および公開入力アリティを検査します。各遷移は現在行または次行を参照できます。列、境界行、および多項式の指数は AIR が返される前に検査されます。`prove()` は証明生成を要求する前に入力数とトレース形状を検査します。不完全な最終行は、実際のトレースのバイト長と 1 行あたりの必要バイト数を報告します。

### 証明パラメータ {#proof-params}

`ProofParams.{fast, production}` は健全性（soundness）とサイズのトレードオフに対するプリセットのバジェットです：

* `fast()` — 100 ビット健全性、高速な証明器。テストネット、開発環境、低リスクの証明に適しています。
* `production()` — 128 ビット健全性、低速な証明器、大きめの証明。

またはレコードリテラルを直接構築します（`ProofParams { blowup_factor, num_queries, grinding_factor }`。3 つのフィールドはすべて `public` です）。

### 証明の生成と検証 {#proof-generation-and-verification}

純粋 Verum 製 STARK エンジン（`core/security/zk/stark/engine.vr`）は、外部の証明器バインディングなしで完全な証明生成・検証パイプラインを Verum で直接実装しています。

- **有限体**：Goldilocks（`p = 2^64 - 2^32 + 1`）、BabyBear（`2^31 - 2^27 + 1`）、Mersenne31 2 次拡大体 `F_{p^2}`（2-進位数 32）、および `BigUint` による任意のカスタム素数法。
- **多項式およびトレース演算**：反復型基数 2 Cooley-Tukey NTT/INTT、剰余類低次数拡張（coset LDE）、および反復型前置順 `AirTerm` 評価と次数境界算出（再帰ゼロ）。
- **コミットメントおよび FRI**：RFC 6962 ドメイン分離 BLAKE3 Merkle 木、Fiat-Shamir スポンジトランスクリプト、DEEP-ALI 合成多項式、FRI 折り畳み、Proof-of-Work グラインディング、および単一／バッチ検証。

## 関連モジュール {#related-modules}

* [`core.security.ecc.bls12_381`](/ja/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — Halo2 + KZG10 のペアリングバックエンド。
* [`core.hash.crypto.blake3`](/ja/docs/stdlib/hash#blake3) —
  STARK の Merkle コミットメントバックエンド。

---

## 参考文献 {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)
