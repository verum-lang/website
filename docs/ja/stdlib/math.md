---
sidebar_position: 1
title: math
description: "階層化数学スタック — libm、線形代数、微分積分、テンソル、自動微分、NN、SSM、エージェント、純粋数学。"
status: partial
status_detail: "インタープリタ適合性テストは core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata}（complete）で通過しており、科学技術計算（advanced、autodiff、checked、complex、internal、tensor を含む）、ニューラル／SSM／エージェント、純粋数学および ∞-トポス（absolute_layer、algebra、analysis、category、cohesive、cubical、day_convolution、diakrisis_primitive、dual_absolute_layer、fibration、giry、graph、hott、infinity_category、infinity_topos、kan_extension、logic、model_category、operad、quantum_logic、sdg、simplicial、topology）、および基礎論フレームワーク（arnold_catastrophe、baez_dolan、connes_reconstruction、diakrisis、lurie_htt、msfs、owl2_fs、petz_classification、registry、schreiber_dcct）の各サブツリーは部分的なインタープリタカバレッジを持ちます。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/ja/docs/stdlib/math"
---

# `core.math` — 数学 {#core-math-mathematics}

`core.math` は Verum の階層化数学ライブラリであり、10 層の科学技術計算スタックに加えて、純粋数学、∞-トポス、および基礎論フレームワークのブランチを備えています。libm に依存せず、すべてのスカラー関数、超越関数、および線形代数ルーチンが CPU 組み込み関数（intrinsics）上の純粋な Verum で実装されています。

- **リング階層**（`core/rings.toml`）:
  - **Ring 2（`data`）**: コア数学スタック（`core.math` および `core.math.frameworks.msfs.key_symbols`）。
  - **Ring 3（`runtime`）**: ランタイムおよびベクトル橋渡しサブモジュール（`core.math.distributed`、`core.math.random_vec`、`core.math.stack_model`）。
  - **Ring 5（`domain`）**: 外部フレームワーク公理カタログおよび自己認識（`core.math.frameworks`、`core.math.foundations`）。
- **マウントパス:** `core.math` は Layer 0–7 でよく使われる項目を再エクスポートしています。また、`core.math.linalg`、`core.math.calculus`、`core.math.big_uint`、`core.math.coding`、`core.math.hott`、`core.math.frameworks` など個別のサブモジュールを直接インポートすることもできます。
- **`core.math` と代替手段の使い分け:** 便利なテンソル・学習ヘルパーには `core.math.simple` を、明示的なタイリング・バッファ・カスタム CPU カーネルには `core.math.advanced` を、生のポータブル SIMD レーンには `core.simd` を、スカラー擬似乱数または暗号論的に安全な乱数生成には `core.random` を使用してください。

## `core.math` ドメインの選び方 {#choosing-a-math-domain}

| ワークロード | 最初に参照するモジュール | リング | 主なエントリポイント |
|---|---|---|---|
| スカラー数学、整数算術、多倍長整数、ビットベクトル | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, ユークリッド／フロア／天井除算 |
| ベクトル、行列、行列分解、数値微積分 | `linalg`, `calculus`, `complex` | Ring 2 | 行列演算、転置、数値積分／数値微分 |
| テンソル、自動微分、ニューラルネットワーク、SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, フォワード／リバース自動微分, レイヤー |
| 分散集合通信およびベクトル PRNG | `distributed`, `random_vec` | Ring 3 | 集合通信メタデータ, 分割可能ベクトル RNG |
| 純粋数学、HoTT／キュービカル、∞-トポスおよびフレームワーク公理 | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | パス, ファイブレーション, 認識論理（epistemic theories）, OWL 2 FS |

## クイックスタート {#quick-start}

目的に特化したサブモジュールを直接マウントします。ここではユークリッド／フロア除算や数論演算のための `core.math.integers` を使用します。

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## モジュールのステータス {#module-status}

監査された各 `core.math.*` モジュールは、[共通ステータス規約](./status-convention.md#status-keywords)の下で `core-tests/math/` における適合性を追跡しています。

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` バリアント、ユークリッド／フロア／天井除算、GCD/LCM、および剰余算術 |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` 構築および分割可能 PRNG 鍵操作 |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` およびエージェント状態プリミティブ |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` 任意精度符号なし算術 |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — 固定幅ビットベクトルコンストラクタおよび操作 |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — 行列転置および線形代数データサーフェス |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — 観測的型理論 `OttType` サーフェス |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS 階層化 `Stratum` バリアントおよびタグ |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — バイトスパン、整数キャリア、ストレージ所有権、キャスト、ストライドビュー、およびインタープリタ／AOT における境界チェック |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — `exp`、`exp2`、`expm1`、`ln`、および `log2` のビット単位の厳密比較 |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — フォワード／リバース自動微分のサブセット |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — 集合通信型およびメタデータ |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — インタープリタおよび AOT における符号付き極値、同値、および大きさ |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` およびチェック付き／飽和 `Int64` 演算 |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — 有限圏、対象、射、および合成のルックアップ |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — 微分可能キャリア、GPU 記述子、ニューラル `Module` プロトコル、RAG／ガードレール／SSM プリミティブ、およびベクトル PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) における純粋数学、∞-トポス、および圏論スイート（代数的／位相的／解析的構造、HoTT／キュービカルパス、凝集モダリティ、Kan 拡張、Day 畳み込み、量子論理の密度行列、単体的／モデル／∞-圏／∞-トポスプロトコル、Giry σ-代数、合成微分幾何学、および認識論的／Diakrisis／MSFS キャリア証人をカバー） |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) におけるフレームワーク公理キャリアスイート（カタストロフィー分類、認識論的タグ、OWL 2 FS のソート／個数、正規フレームワークレジストリの一意性、および圏論的／幾何学的証人プロトコルをカバー） |

## レイヤー概要 {#layer-overview}

`core/math/` 内のフラットなサブモジュールは単一の `.vr` ファイル（末尾に `/` なし）です。サブディレクトリは `frameworks/`、`foundations/`、`rich_s/`、および `s_definable/` のみです。

```text
Layer 9  エージェント、ガードレール、RAG        agent  guardrails  rag
Layer 8  状態空間モデルと分散処理               ssm  distributed (Ring 3)
Layer 7  ニューラルネットワーク                 nn
Layer 6  自動微分                              differentiable  autodiff
Layer 5  GPU / アクセラレータ                   gpu
Layer 4  テンソルシステム                       tensor
Layer 3  数値解析とベクトル乱数                 calculus  random_vec (Ring 3)  (スカラー PRNG: core.random.deterministic)
Layer 2  線形代数（BLAS スタイル）               linalg
Layer 1  スカラー数学                           constants  elementary  hyperbolic  special
Layer 0  基盤                                   ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**純粋数学:** `algebra`、`category`、`category_finite`、`accessible`、`concrete_accessible`、`topology`、`analysis`、`analysis_axioms`、`logic`、`hott`、`hott_theorems`、`cubical`、`simplicial`、`infinity_category`、`infinity_topos`、`kan_extension`、`fibration`、`model_category`、`operad`、`number_theory`、`number_theory_axioms`、`coding`、`graph`。

**∞-トポス基盤:** `quantum_logic`、`giry`、`epistemic`、`cohesive`、`day_convolution`、`sdg`。

**基礎論・フレームワークパッケージ:** サブディレクトリ `frameworks/`、`foundations/`、`rich_s/`、`s_definable/`、およびトップレベルの Diakrisis と MSFS モジュール（`strata`、`stack_model`、`meta_cls`、`meta_cls_theorems`、`syn_mod`、`syn_mod_axioms`、`absolute_layer`、`dual_absolute_layer`、`dual_absolute_layer_theorems`、`diakrisis_primitive`、`open_question`）。

**その他:** `complex`、`bitvec`、`observational`、`examples`、`internal`、`bytecode`、`mlir`、`simple`、`advanced`、`tactics`。

---

## Layer 0 — 基盤 {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

分解関数は、3 つの公開フィールドを持つレコードを返します。`sign`
は負の符号ビットのとき `true` になります。`exponent` は符号なしのバイアス付き指数フィールドです。
`mantissa` には格納された仮数部ビットが含まれます。対応する合成関数は、下表に示すレコード型を受け取ります。

| 形式 | 分解 | レコード | 合成 |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` および `classify_f32` は、ゼロ、非正規化数、正規化数、無限大、NaN の各値を区別します。このモジュールは対応する述語に加え、`signbit` と `copysign` も提供します。binary64 向けには、`next_up` および `next_down` が指定方向に隣接する表現可能値を返します。`ulp_distance` は表現可能なステップ数を数え、符号付きゼロはどちらも等しいものとして扱い、いずれかの入力が NaN の場合は `UInt64.MAX` を返します。

組み込み関数 `core.intrinsics.conversion.f64_from_bits` は、`UInt64` を binary64 として再解釈します。ネイティブのビットキャストおよびシリアライズされた浮動小数点定数は、NaN ペイロードを含め 64 ビットすべてを保持します。

インタプリタのレジスタは、すべての有限値、無限大、シグナリング NaN を保持します。クワイエット NaN の場合、符号と下位 48 ビットの仮数部は常に維持されます。上位 3 つのペイロードビット（仮数部ビット 50〜48）によって、どのクワイエット NaN が厳密に収まるかが決まります。正のクワイエット NaN はこれらのビットが 0 のときに収まり、負のクワイエット NaN は値 0〜6 の範囲で収まります。それ以外のケースでは、明示的なビットキャストや浮動小数点定数のロード時にレジスタ制限が報告されます。算術演算の結果、スクリプトや外部呼び出しからインポートされた浮動小数点数、およびパックされたストレージから読み込まれた浮動小数点数は、`f64_to_bits` が値を観測する時点でこれら 3 ビットがすでにクリアされている場合があります。

### `math.ieee754_deterministic` {#math-ieee754deterministic}

このモジュールは `sqrt(x: Float) -> Float` および `sqrtf(x: Float32) -> Float32` をエクスポートします。どちらもゼロの符号を保持します。正の無限大に対しては正の無限大を、負の非ゼロ入力に対しては NaN を返します。インタプリタおよびネイティブコードは、宣言された精度での平方根を使用します。

`hypot(x, y)` および `hypotf(x, y)` は 2 次元ベクトルの長さを計算します。いずれかの成分が無限大であれば、もう一方の成分が NaN であっても結果は正の無限大になります。両方の成分がゼロの場合は正のゼロを返します。

`cbrt(x)` および `cbrtf(x)` は実数の立方根を計算します。ゼロおよび無限大の符号を保持し、負の有限入力も受け付けます。

これら 4 つの関数は整数仮数部上で演算を行い、最も近い表現可能な結果へ 1 回だけ丸めます（タイの場合は偶数仮数部を選択）。`f` で終わる名前は `Float32` を受け取り `Float32` を返します。もう一方の 2 つは `Float`（binary64）を使用します。

自然指数関数 `exp(x)` は $e$ の $x$ 乗を計算します。2 を底とする指数関数 `exp2(x)` は 2 の $x$ 乗を計算します。どちらも binary64 を使用します。対応する binary32 関数は `expf(x)` と `exp2f(x)` です。4 つすべてにおいて、どちらの符号のゼロに対しても 1 を、負の無限大に対しては 0 を、正の無限大に対しては正の無限大を返します。NaN 入力は NaN を生成します。

$e$ の $x$ 乗引く 1 には `expm1(x)` を、binary32 には `expm1f(x)` を使用します。これらの関数は丸める前に 1 を減算します。これにより、先に指数を丸めるとちょうど 1 になってしまうようなゼロ付近の微小な結果が保たれます。どちらもゼロの符号を保持します。負の無限大は −1 に、正の無限大は正の無限大に、NaN は NaN に写像されます。

実装では整数演算を用いて結果の境界を挟み込みます。自然指数関数では、まず $\ln(2)$ の倍数を減算した後の剰余を区間として囲い込みます。両端点が非正規化数の結果も含め同じ値に丸められるまで精度を上げていきます。両端点が一致する前に精度予算を使い切った場合、演算はパニックします。

残りの三角関数（`sin`、`cos`、`tan`、`asin`、`acos`、`atan`、`atan2`）、双曲線関数（`sinh`、`cosh`、`tanh`）、対数関数（`ln`、`log2`、`log10`、`ln1p`）、およびべき乗関数（`pow`）と、それらの binary32 版 `*f` も同様に `core/math/ieee754_deterministic.vr` で純粋な Verum として実装されています。登録済みの `sqrt_f64`/`sqrt_f32` および `f{32,64}_{to,from}_bits` 組み込み関数のみを基盤とした適応型固定小数点包含演算を用いています。厳密なビット一致丸めを必要としない高速な汎用超越関数については、`core.math.libm` または `core.math.elementary` を参照してください。

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory が mod_pow を提供
```

`gcd`、`gcd_binary`、および `lcm` は非負の符号付き整数を返します。結果が `Int.MAX` を超えるとパニックします。チェック付き形式の `try_gcd` と `try_lcm` は `Maybe<Int>` を返します。たとえば、`try_gcd(Int.MIN, -12)` は `Some(4)` を返し、`lcm(0, Int.MIN)` は 0 を返します。

`gcd_magnitude(a, b)` は正確な約数を `UInt64` として返します。これは `core.math.number_theory.gcd` としても利用可能です。`(Int.MIN, 0)` に対する約数は 9223372036854775808 です。`UInt64` の結果で最小公倍数を計算するには `try_lcm_magnitude(a, b)` を使用します。積が `UInt64.MAX` を超えると `None` を返します。

`core.math.number_theory.prime_factors` は絶対値を素因数分解し、各素数をその重複度に応じて繰り返します。`Int.MIN` に対しては 63 個の 2 を返します。`IntFraction.try_new(p, q)` は符号付き範囲を検査する前に両成分を約分します。分母がゼロの場合、または約分後の分数が両成分を `Int` 内に収めた正の分母を持てない場合は `None` を返します。

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

オーバーフロー安全な算術ラッパー（組み込み関数上の薄いレイヤーですが、篩型を用いて不変条件を文書化しています）。

### `math.big_uint` {#math-biguint}

任意精度符号なし整数（`BigUint`）は、末尾のゼロリムを持たない正規化されたリトルエンディアン `List<UInt32>` リムとして格納されます（`BigUint.zero()` のリム数は 0 です）。固定 64 ビット整数では不足する公開鍵 RSA/DH 検証および剰余算術向けに設計されています。

| 項目 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | 加法単位元および乗法単位元 |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | 64 ビット符号なし整数から構築 |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | ビッグエンディアンのワイヤバイト列をデコード（先頭のゼロバイトを除去） |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | `target_len` まで左側をゼロ埋めしてビッグエンディアンでエンコード；負の値または `bit_len()` を収めるのに小さすぎる場合は `Maybe.None` を返す |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `self` がリムを持たない場合にのみ `true` |
| `BigUint.bit_len` | `fn(&self) -> Int` | 最上位セットビットの位置（ゼロの場合は `0`） |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | 3 値比較（`-1`、`0`、`+1`）および値等価判定 |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 厳密な符号なし加算 |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | アンダーフロー（`a < b`）時に `Maybe.None` を返す |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 筆算方式 `O(n · m)` リム乗算 |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | 正規化基数 `2^32` 長除法（Algorithm D）；`m.is_zero()` の場合は `BigUint.zero()` を返す |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | `n` ビットの論理左シフト |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | 各ステップで `modulus` を法として簡約する右から左へのバイナリ二乗・乗算法 |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="定数時間ではない"}
`core.math.big_uint` は可変時間（variable-time）の筆算乗算と分岐依存の冪剰余を実行します。公開鍵の検証および公開指数には適していますが、機密指数を扱う秘密鍵の署名や復号には適していません。
:::

### `math.libm` {#math-libm}

上記のビットレベルプリミティブ上に C ライブラリ依存なしで実装された純粋 Verum スカラー数学ライブラリ（`sin`、`cos`、`exp`、`log`、`pow` など）です。`core.math.libm.atan` および `atan2` は `|x| = 1` 付近で短い多項式級数を使用するため、範囲縮小付きの `atan`/`atan2` には `core.math.elementary`、正しく丸められた結果には `core.math.ieee754_deterministic` を選択してください。

---

## Layer 1 — スカラー数学 {#layer-1-scalar-math}

### 複素数乗算 {#complex-multiplication}

`core.math.complex.Complex<T>` は、成分が `Copy` を実装し、加算・減算・乗算がそれぞれ `T` を返す場合に `left * right` をサポートします。たとえば、`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` は `Complex<Int>.new(-7, 22)` と等しくなります。

`Clone` を実装する成分に対しては、`left.product(&right)` が両オペランドを借用し、クローンされた成分同士を乗算します。成分型がクローンのレシーバから借用できる場合は、オペランドの生存期間を保ってください。`left.scale(&factor)` は、両成分に `T` 型の借用スカラーを掛けます。

:::note{title="スカラー数学の挙動と精度"}

記録されている `core.math.elementary` の対照値では、選択された関数とデフォルト値の返却とを区別するために非ゼロ入力を使用しています。

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

いずれも正しい数値です。残りのわずかな誤差は呼び出し先の誤りではなく通常の精度範囲によるものです。`exp`、`expm1`、`log` は約 9 桁の有効数字に着地しますが、これはプラットフォームの libm ではなく本スタックの純粋 Verum 実装によるものです。

`atan` は `(−π/2, π/2)` の値域を保ち、`|x| = 1` 付近での短いテイラー級数の遅い収束を避けるために値域縮小（range reduction）を行います。記録された比較結果は以下のとおりです。

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

`[−40, 40]` 上で記録された最大誤差は `1.65e-10` です。これは有界な数値対照であり、すべての浮動小数点入力に対する保証ではありません。`atan2` も同じ実装を使用します。

**3 つの `atan` 実装。** `core.math.elementary.atan` / `atan2` は範囲縮小を用いて約 `1.65e-10` の精度を達成します（`atan(1.0) ≈ 0.7853981636`）。`core.math.libm.atan` / `atan2` は `|x| = 1` 付近で短いテイラー級数を評価します（`atan(1.0) ≈ 0.7543`）。そして `core.math.ieee754_deterministic.atan` / `atan2` は適応的な固定小数点包含区間を用いて正しく丸められた binary64 結果を返します（`atan(1.0) = 0.7853981633974483`）。裸の `mount core.math.*` は `core.math.elementary` に解決されます。厳密な丸めが重要な場合はモジュール名を明示してください。

`core.math.elementary.asin` および `acos` は `[−1, 1]` の値を受け取り、ラジアンを返します。`0.5` における結果は浮動小数点精度で π/6 および π/3 になります。`1` の付近では、`acos` は微小角を直接計算します。値域が不明な入力に対しては、`asin_safe` および `acos_safe` が NaN または区間外の値に対して `None` を返します。
:::

### `math.constants` {#math-constants}

基本的な binary64/binary32 定数および数学的定義域向けの篩型エイリアス：

| シンボル | 定義 / 値 | 定義域または役割 |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | `Float` 定数 | 円周率、自然対数の底、黄金比定数（加えて `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`） |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | `Float` IEEE 754 定数 | Binary64 の特殊値および限界値（加えて `Float32` 用の `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32`） |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | 開区間 `(0, 1)`（`Probability` は `MathProbability` のエイリアス） |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | 閉区間 `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | 主値角 `[-π, π)`（ラジアン） |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | 非負の角度 `[0, 2π)`（ラジアン） |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | 相関係数 `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | 非負整数、正整数、および正の行列次元 |

### `math.elementary` {#math-elementary}

```verum
// 三角関数
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// 指数・対数関数
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// べき乗・冪根
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// 丸め
floor / ceil / round / rint / trunc / fract

// 最小値・最大値・クランプ
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// 融合演算
fma(a, b, c)                            // 単一丸めによる (a*b + c)
lerp(a, b, t)                            // 線形補間
inverse_lerp(a, b, x) -> Float           // [a, b] における x の位置
remap(x, lo1, hi1, lo2, hi2) -> Float    // x を [lo1, hi1] から [lo2, hi2] へ再マップ
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// 安全バリアント — Maybe<T> を返す
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

`core.math.elementary`（`exp`、`log`、`sqrt`）上に構築された純粋 Verum の双曲線関数および逆双曲線関数です。

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

`core.math.elementary` 上に構築された純粋 Verum の特殊関数（Lanczos／Stirling 近似および級数展開）です。

---

## Layer 2 — 線形代数 {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` は行優先のリストを受け取ります。両次元は非負でなければならず、その積は `Int` に収まる必要があり、リストはその個数分の要素を持たなければなりません。空のリストは 0 行または 0 列の行列を表現できます。`get(row, col)` および `set(row, col, value)` は両座標がそれぞれの軸の範囲内にあることを要求します。範囲外の座標はパニックします。

`transpose()` は行数と列数を入れ替えます（いずれかが 0 の場合も含みます）。`m` 行 `k` 列の行列と `k` 行 `n` 列の行列に対する `matmul()` は、行優先順の `m` 行 `n` 列の行列を返します。`k` が 0 の場合、すべての出力要素は加法単位元になります。`matvec()` も各出力行について同じ規則に従います。

`Vector.get(i)` および `Matrix.get(row, col)` は要素を値で返します。どちらも範囲外インデックスでパニックします。それらの `@noescape &self` レシーバは、コンテナの共有借用をその呼び出し期間に限定します。返された要素内に格納されている参照は、元の生存期間を維持します。

`Vector.get_ref(i)` および `Matrix.get_ref(row, col)` は格納された要素への共有参照を返します。どちらも下限を含めて各インデックスを検査します。所有者経由でアフィン要素を調べるにはこれらのアクセサを使用します。コピー可能な要素に対しては、`Vector.get_or(i, default)` はインデックスが範囲内のときにその要素を返し、範囲外のときは指定された値を返します。

どちらのコンテナでも `clone()` には `T: Clone` が必要であり、要素のクローン実装を呼び出します。`Vector.swap(&mut other)` は等長ベクトルのバッキングリストを交換します。`Matrix.swap_rows(i, j)` は 2 つの行をインプレースで交換します。どちらのスワップもクローン実装を持たない要素をサポートしています。

`gemv` は `Transpose.NoTrans`、`Transpose.Trans`、および `Transpose.ConjTrans` を受け付けます。`m` 行 `n` 列の行列に対して、転置乗算は `m` 個の入力要素を読み取り、`n` 個の出力要素を更新します。形状の不一致はパニックします。

`gemm` は `C = α op(A) op(B) + β C` を計算します。2 つの転置フラグはそれぞれ独立して元の行列、その転置、または複素共役転置を選択します。内側次元は一致していなければならず、`C` は結果の行数と列数を持たなければなりません。内側次元が空の場合、この演算は `C` を `β` 倍にスケーリングします。

`trsm` は左から掛ける `op(A) X = α B` または右から掛ける `X op(A) = α B` の解で `B` を上書きします。三角フラグは転置前の格納された正方行列 `A` を表します。`DiagonalType.Unit` はその対角成分を 1 として扱います。

`syrk` は正方出力の選択された三角部分を `α A Aᵀ + β C` または `α Aᵀ A + β C` で更新します。反対側の三角部分は元の要素を保持します。この対称積は、呼び出し元が `Transpose.ConjTrans` を渡した場合でも通常の転置を使用します。

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` と `Matrix<T>` は実行時次元を持ちます。`StaticVector<T, N>` と `StaticMatrix<T, M, N>` は正の次元を `meta USize` パラメータとして保持します。`StaticMatrix.from_rows` はちょうど `M` 行 × `N` 要素を受け取ります。`into_rows()` を呼び出すと行列を消費し、元の順序で行を返します。VBC（Verum バイトコード）インタプリタはこれらの固定行の抽出をサポートしています。これらを抽出してインデックス参照するプログラムのネイティブコンパイルでは、制御フローをまたいで返却配列のストレージを証明する途中で停止する場合があります。

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Level 1（ベクトル演算）
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // max |element| のインデックス
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Level 2（行列・ベクトル演算）
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // 三角行列ソルバ
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // 対称ランク 1 更新

// Level 3（行列・行列演算）
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// 分解
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// ソルバ
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` は各列で絶対値最大のピボットを選択します。`T` は行列要素型であり、`R` はそのノルムが返す実数型です。連続する右辺ベクトルに対して同じ正方分解因子を使うには `lu_solve` を使用します。上三角因子の対角成分に厳密なゼロがあると `lu_solve` はパニックします。`solve<T, R>` は特異正方行列に対して `Maybe.None` を返します。`inverse<T, R>` は 1 回の LU 分解で逆行列の全列を解き、こちらも特異行列に対して `Maybe.None` を返します。

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` は下三角部分を用いて対称正定値正方行列を分解します。非正のピボットが現れると `Maybe.None` を返します。同じ行列で別の連立方程式を解くには、この分解因子を `cholesky_solve` に渡します。

列数以上の行数を持つ実行列に対して、`qr_solve` はハウスホルダー QR 分解を用いて最小二乗解を求めます。列フルランクの場合、残差は入力の列空間と直交します。三角因子の対角要素の絶対値が計算機イプシロン以下の場合、`qr_solve` はその解成分をゼロに設定します。

`m` 行 `n` 列の有限実行列に対して、`svd(&a).into_factors()` は `(u, values, vt)` を返します。`k = min(m, n)` とすると、`u` は `k` 本の正規直交列を持ち、`values` は降順の `k` 個の非負特異値を含み、`vt` は完全な `n` 行 `n` 列の転置済み右因子です。`u`、`values` の対角行列、および `vt` の先頭 `k` 行を乗算すると `a` が再構成されます。

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` は最大特異値と最小特異値の比を `Maybe.Some` として返します。スペクトルが空であるか最小特異値がゼロの場合は `Maybe.None` になります。`cond(&a)` は空スペクトルでパニックします。特異行列に対しては、スカラー型で 1 を 0 で除算します。`Float` および `Float32` は正の無限大を返します。`rank(&a, tol)` は非負の絶対許容誤差を厳密に上回る特異値の個数を数えます。`null_space(&a, tol)` の列は、対応する右零空間の正規直交基底を成します。

有限対称正方行列に対して、`eigh(&a).into_eigenpairs()` は降順の固有値と、その列が対応する固有ベクトルである行列を返します。非対称入力はアサーションを発火させます。`into_eigenvalues()` は同じ分解を消費し、固有値のみを `List<T>` として返します。

有限実正方行列に対して、`schur(&a).into_factors()` は `(t, z)` を返します。`z` の直交列は `a z = z t` を満たします。`t` の対角には 1×1 の実ブロックと共役対のための 2×2 ブロックが並びます。`eig(&a).into_parts()` はブロック順で実部と虚部の平行ベクトルを返します。各共役対は正の虚部を先に並べます。Schur 反復が反復上限に達するとパニックします。

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` は正規化された全要素 1 のベクトルから開始します。`a v − λ v` のユークリッドノルムが `tol` 以下になるか、反復予算が尽きると停止します。`inverse_iteration(&a, sigma, max_iter, tol)` は `a − sigma I` の分解を再利用します。符号だけが異なる連続する単位ベクトルは同じ方向を表します。シフト後の連立方程式が特異な場合はパニックします。

---

## Layer 3 — 数値解析と乱数 {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// 微分
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // 2 階微分, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5 点ステンシル, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // optimal_h を用いた中心差分
richardson(f, x, h, order: USize) -> Float   // order は 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// 積分
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // 正の偶数 n が必要
simpson38(f, a, b, n: USize) -> Float        // 3 で割り切れる正の n が必要
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2、3、または 5 点（デフォルトは 5）
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// 常微分方程式（ODE）ソルバ — 連立方程式 dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// 求根
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // 最後の近似値を保持

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // 明示的な導関数 df
newton(f, x0, tol, max_iter: USize) -> RootResult               // 導関数不要（中心差分）
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// 最適化
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

`newton` と `newton_raphson` の違いに注意してください。`newton` は導関数を必要とせず `optimal_h(x)` を用いた中心差分で `f'(x)` を近似するのに対し、`newton_raphson` は解析的な導関数 `df` を受け取ります。すべての求根関数は `RootResult`（`Found(x)` または `NoConvergence(last)`）を返し、すべての最適化関数は `OptimResult`（最終点 `x`、目的関数値 `f_val`、収束フラグ `converged`、および `iterations` を保持）を返します。

### ランダムサンプリング（`core.random.deterministic`） {#mathrandom}

決定論的な擬似乱数生成器およびスカラー／リスト分布は `core.random.deterministic`（Ring 1.5）にあります。`core.math.linalg.Vector<Float>` を返却または借用するベクトル値サンプラーは、独立して `core.math.random_vec`（Ring 3、下記参照）に配置されています。

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// 生の生成器 — ビット列のみであり、それ以上の機能は持たない
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // 2 ワード: seed と stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// サンプリング — `Rng` はキーを保持するレコードであり、
// 状態を持つ分布メソッドを所有する。上記の生の生成器はこれらを持たない
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="core.random.deterministic におけるキー受け取り型のスカラーおよびリストサンプラー"}
`Rng` は `RandomKey`（`{ high: UInt64, low: UInt64 }`）を包む状態付きラッパーであり、`XorShift128` や `PCG` などの生の生成器は別の型です。`core.random.deterministic` のキーを受け取るステートレスな自由関数には、`uniform_01`、`uniform`、`uniform_int`、`uniform_int_range`、`normal_01`、`normal`、`truncated_normal`、`exponential`、`bernoulli`、`bernoulli_vec`（`List<Bool>` を返す）、`geometric`、`poisson`、`gamma_sample`、`beta_sample`、`chi_squared`、`student_t`、`cauchy`、`permutation`、`shuffle_vec`、`choice`、`choice_with_replacement`、および `choice_without_replacement` があります。

`categorical`、`categorical_logits`、`multinomial`、および `*_vec` ベクトル生成器を含む `Vector<Float>` サンプラーは、`core.random.deterministic` ではなく `core.math.random_vec` に配置されています。
:::

### ベクトルサンプラー（`core.math.random_vec`、Ring 3） {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` は `core.random.deterministic.RandomKey`（Ring 1.5）と `core.math.linalg.Vector<Float>`（Ring 2）の橋渡しを行うため、厳格な下向きリング依存関係を維持すべく **Ring 3（`runtime`）** に配置されています。すべての関数は、渡された `RandomKey` を `key.split_n(...)` 経由で要素ごとの独立したサブキーへ分割します。

| 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | `[0.0, 1.0)` 上の独立した値を `n` 個サンプリング |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | `[low, high)` 上の独立した値を `n` 個サンプリング |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 標準正規分布 `N(0, 1)` から `n` 個サンプリング |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | 正規分布 `N(mean, std²)` から `n` 個サンプリング |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | レート `rate` の指数分布から `n` 個サンプリング |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | 正規化された確率分布から `0..probs.len()` のカテゴリインデックスを 1 つサンプリング |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | 非正規化対数確率からの数値的に安定した Gumbel-max サンプリング |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | `n` 回の独立したカテゴリカルサンプリングを行い、カテゴリごとの出現回数を返す |

---

## Layer 4 — テンソルシステム {#layer-4-tensor-system}

`DynTensor<T>` は実行時に決まる要素型と形状を持ちます。`Tensor<T>` と `RuntimeShapedTensor<T>` は同じ型のエイリアスです。`DynTensor<USize>` はインデックスを保持でき、`DynTensor<Bool>` は要素ごとの比較で生成された述語を保持できます。そのマスクを `where_tensor(&mask, &x, &y)` に渡すと、`true` の位置では `x` から、`false` の位置では `y` から要素を選択します。3 つのテンソルはすべて同じ形状とデバイスを持たなければなりません。結果は `x` の形状と要素型を引き継ぎます。CPU 上では、`ge(&scores, &zero)` は 0 と等しいスコアも含めます。スコア `[-1, 3, 0, -2]` に対して、マスクは `x` から 2 番目と 3 番目の値を、`y` から 1 番目と 4 番目の値を選択します。各オペランドは自身のストライドを使用します。

形状クエリはどの要素型に対しても同じインターフェースを使用します。`rank()` と `ndim()` は軸の数を返します。`dim(axis)` は 1 つの軸の長さを読み取り、`axis < rank()` を要求します。算術関数はそれぞれ独自の要件を宣言しています。たとえば、`tensor_sqrt` は `RealField` 要素を要求します。

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

コンパイラはインデックステンソルに対するランククエリを受け付けます。そのテンソルに `tensor_sqrt` を適用すると、呼び出し箇所で境界エラー（bound error）が発生します。要素型に対してジェネリックな関数でも同じ区別が成り立ちます。

`core.math.tensor.Device.from_device_id(id)` はレジストリ識別子を `Maybe<Device>` に変換します。CPU 識別子は `Maybe.Some(Device.CPU)` を返します。インデックス付き GPU はそのインデックスを保持します。TPU 識別子は `Maybe.None` を返します。`Device.current()` は供給された `ComputeDevice` からこの配置先を読み取ります。2 つの CPU 配置は等しいと判定されます。2 つの GPU 配置はデバイスインデックスが一致するときに等しいと判定されます。CPU 配置と GPU 配置は等しくないと判定されます。`core.math.simple.device()` はレジストリのデフォルト配置を読み取ります。選択された識別子を表現できない場合、どちらもサポートされていない配置エラーを報告します。

`core.math.simple` のコンストラクタである `zeros`、`ones`、`full`、`arange`、`linspace`、`eye`、および `tensor` は、呼び出し元の `ComputeDevice` を要求します。`layer_norm(shape)` はスケールおよびバイアスのテンソルを作成するために同じコンテキストを使用します。`rms_norm(width)` はスケールテンソルを作成するためにこれを使用します。サンプリング関数 `rand` と `randn`、およびレイヤーコンストラクタ `linear` と `linear_no_bias` は、`Random` と `ComputeDevice` の両方を要求します。呼び出し元はシグネチャでこれらのコンテキストを宣言するか、呼び出し前に `provide` できます。たとえば、次の宣言は型チェックを通過します。

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` は符号付き軸長を受け付けます。1 個の `-1` は、入力要素数を保つ一意な長さを指定します。要素数 24 の場合、`[2, -1, 3]` は `[2, 4, 3]` に解決されます。空の形状は 1 個のスカラーを表します。空テンソルの場合、`[3, -1]` は `[3, 0]` に解決されますが、`[0, -1]` は推論される軸が曖昧なままになります。形状計算は、複数の推論軸、その他の負の長さ、`USize` を超える積、および要素数の変化を拒否します。

値埋めされたテンソルは、呼び出し元の `ComputeDevice` によって選択された CPU ストレージを使用します。`full<Float>` は 64 ビット値を、`full<Float32>` は 32 ビット値を格納します。`zeros_like`、`ones_like`、および `full_like` は入力テンソルと同じデバイス・同じ形状で割り当てを行います。空の形状は 1 個のスカラーを含みます。長さゼロの軸はテンソルを空にし、他の軸長はそのまま保持します。CPU ストレージは最大 8 軸までサポートします。GPU 上での埋め込み要求は割り当て前に失敗します。

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

CPU プロバイダを使用すると、`make_sheet().get(&[1, 2])` は `-3.5` を読み取り、他の 5 座標は `7.25` を保持します。CPU ファクトリ `eye`、`arange`、および `linspace` は計算されたストレージの形状と要素型を公開します。たとえば、`eye(2)` の形状は `[2, 2]` で、対角線上に 1 が並びます。

`core.math.tensor.mm` は 2 つのランク 2 テンソルを乗算します。たとえば、`[[1, -2, 3], [4, 0, -1]]` と `[[2, 1], [-1, 3], [0, 2]]` の積は `[[4, 1], [8, 2]]` になります。`bmm` は同じバッチサイズを持つ 2 つのランク 3 テンソル内の行列同士をペアで乗算します。`matmul` は先頭のバッチ次元をブロードキャストし、左オペランドの末尾軸と右オペランドの行列行軸を縮約します。サイズ 1 のバッチ軸は独立して拡張できます。2 つのベクトルはスカラー内積を生成します。ベクトルと行列の組み合わせはベクトルを生成します。空の縮約はゼロを生成します。縮約次元またはバッチ次元に互換性がない場合はエラーが発生します。

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` は、`source` の論理的な順序に従って要素を数えます。オフセットはビューの先頭要素を指定します。形状が `[2, 2]`、ストライドが `[3, -1]`、オフセットが `2` の場合、選択される要素のインデックスは `[[2, 1], [5, 4]]` です。ビューは元のテンソルを保持します。`to_tensor()` は選択した値を新しいテンソルに格納します。

`core.math.advanced.tensor_with_buffer` は要素をコピーせずに書き込み可能なスライスを借用します。形状が `[2, 2]`、ストライドが `[3, 1]` の場合、各行は位置 `0, 1` と `3, 4` を使い、位置 `2` は変更しません。次のアクセスには `write` が返すビューを使います。行の順序を逆にするには、`HostTensorView<Float>.at_offset` にストライド `[-3, 1]` と開始位置 `3` を指定します。書き込むには各軸の範囲が重ならないことが必要です。

`core.math.internal.tensor_debug_info` は `DynTensor` のスナップショットを返します。`id` はランタイム内で結果を識別します。`storage_size` はデータ用に確保したバイト数を示します。論理要素数と要素型のサイズの積とは異なる場合があります。

CPU 上で行列を 2 つ掛け合わせるときは、要素型に応じて `PrecisionMode` の実装を選びます。`Float32` には `MatrixFloat32`、`Float` には `MatrixFloat64` を使います。どちらも非正規化数を保持し、最近接値に丸めます。中間値では偶数を選びます。`core.math.advanced.matmul_precise` のタイルサイズは各軸とも 32 です。`matmul_tiled` には正のタイルサイズを 3 つ指定し、`ComputeDevice` で CPU を選びます。どちらの関数も `Float16`、`BFloat16`、`TensorFloat32` と、要素型に一致しない精度を拒否します。

`core.math.advanced` の `CpuStream.new(DeviceId.cpu(), initial, tasks)` は、`CpuTask` のバッチの所有権を受け取ります。`record_event(&work, 2)` はタスクを実行せずに 2 番目のタスクの直後に目印を付けます。`wait_event(work, &event)` は完了済みのタスクを飛ばして目印まで実行します。以後は戻り値のストリームを使ってください。`stream_synchronize` は残りのタスクを実行し、ストリームを返します。`with_stream` は残りのタスクを実行して最終状態をコールバックに渡します。このストリームは別のバッチのイベントを拒否し、GPU へのタスク送信には対応しません。

`core.math.advanced` では、`register_kernel` が成功時に返す新しい `KernelRegistry<T>` を使います。元のレジストリは変わりません。`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` は名前が完全に一致するカーネルを検索し、入力テンソルを借用します。対象は CPU 上の `Float` または `Float32` のテンソルです。登録した 2 つの関数を呼ぶ前に、ターゲットの SIMD 対応と入力数を確認します。まず形状関数で期待する形状を求めます。結果のランクまたはいずれかの軸の長さが異なると、`KernelError.ShapeMismatch` を返します。

インデックスのテンソル `indices: DynTensor<USize>` に対して `indices.cast<Float32>()` を呼び出すと、形状を保ったまま各整数を直接 binary32 に丸めます。たとえば `16777217` は `16777216` になります。正確な位置を参照するには元のテンソルを使ってください。

### リダクションと分類 {#reductions-and-classification}

VBC（Verum バイトコード）では、`core.math.simple.sum`、`mean`、`min`、および `max` がテンソル全体をスカラーに縮約します。`sum_dim` と `mean_dim` は選択された軸を削除し、残りの軸を元の順序で保持します。負の軸は末尾から数えます。形状 `[2, 3, 4]` に 0 から 23 の整数を格納したテンソルでは、軸 1 に沿った和の形状は `[2, 4]` となり、`[1, 2]` の要素は 54 になります。`core.math.tensor.sum_keepdim` はその軸を長さ 1 として保持します。テンソルのランク外の軸を指定するとエラーが発生します。macOS ネイティブバックエンドでは、形状 `[2, 3]` に対する軸リダクションで、3 つの列和が必要な箇所に 1 要素テンソルが生成される場合があります。

VBC では、`core.math.tensor.softmax` と `log_softmax` が選択された軸に沿って各レーンを正規化します。軸が `-1` の場合、各行は独立です。ロジット `[[1000, 1001], [1000, 999]]` に対して、1 行目の確率は `[0.26894142, 0.73105858]` になります。軸 `0` に沿った 1 列目の確率は `[0.5, 0.5]` です。どちらの関数もテンソルの形状と要素型を保持します。ネイティブの softmax は軸ごとではなくすべての要素をまとめて正規化します。

`core.math.tensor.one_hot<Float32>(labels, 3)` は、VBC において `[2, 0, 1]` を含む `DynTensor<USize>` を 3 行 `[0, 0, 1]`、`[1, 0, 0]`、`[0, 1, 0]` に変換します。`one_hot<Float>` は倍精度要素を生成します。ラベルはランク 1 テンソルでなければならず、クラス数は正でなければならず、各ラベルはそのクラス数より小さくなければなりません。空のラベルベクトルは形状 `[0, classes]` を返します。ネイティブの one-hot 演算はエラーを送出します。

`core.math.tensor.accuracy` は同じ形状のテンソル内で等しい要素数を数えます。`top_k_accuracy` は形状 `[rows, classes]` のスコアと各行 1 個のクラスインデックスを受け取ります（`argmax_axis` から取得できます）。スコアが同点の場合、より小さいクラスインデックスが上位になります。クラスインデックスは範囲内でなければならず、`k` は 1 以上クラス数以下でなければなりません。符号付きスコアおよびラベルに対して、`true_positives`、`false_positives`、および `false_negatives` は 0 より大きい値を正クラスとして扱います。

CPU コンピュートプロバイダを備えた VBC では、`bernoulli<Float>(shape, p)` は要素ごとに有効な `Random` プロバイダから一様乱数を 1 回引きます。乱数値が `p` 未満なら 1.0、`p` 以上なら 0.0 になります。`p` の許容範囲は 0 以上 1 以下です。形状 `[rows, classes]` のロジットに対して、`categorical_sample<Float>(&logits)` は各ロジットについて 1 回サンプリングし、各行につき 1 つの整数クラスインデックスを返します。

---

## Layer 5 — GPU {#layer-5-gpu}

`get_registry()` は初回呼び出し時にデバイスを検出し、共有スナップショットを返します。CPU はインデックス 0 を占めます。`get_registry().get_device(DeviceId.cpu())` はプロセッサ情報を返し、`select_device(DeviceSelector.ByIndex(i))` はレジストリ範囲外のインデックスに対して `None` を返します。デフォルトインタプリタでは、`DeviceId.cpu()` 上の割り当てとコピーはホストメモリを使用します。このレジストリを通じた物理 GPU の列挙は、Metal、CUDA、ROCm、Vulkan では利用できません。

| 演算 | 結果 |
|---|---|
| `get_registry().device_count()` | CPU を含む登録済みデバイス数 |
| `GPUBuffer.allocate(count, device)` | 宣言されたバッファ型の `count` 要素分の所有ストレージ |
| `to_device(&values[..], device)` | ホストスライスの要素を格納した所有バッファ |
| `to_host(&buffer)` | 元の要素順による新しい `List<T>` |
| `buffer.free()` | バッファを消費して割り当てを解放 |
| `parallel_devices(&ids[..], &data[..], f)` | デバイス順に `f(device, &element)` を適用し、結果をリストで返す |

転送はマシンサイズ整数、8・16・32・64 ビット整数、`Float32`、および `Float` を受け付けます。コピー前に要素型とバイト数を検査します。空の数値スライスは空のバッファを生成し、読み戻すと空リストになります。デバイスマッピングには、要求されたデバイスあたり少なくとも 1 つの入力要素が必要です。

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` は `DevicePtr<T>` を `n` 要素分進めます。元のハンドルは元のアドレスを保持します。3 要素分進めると、`UInt8` では 3 バイト、`UInt16` では 6 バイト移動します。バイトオフセットは `ISize` に収まらなければなりません。結果は同じ割り当て内にとどまるか、末尾の 1 つ先を指す必要があります。範囲内のポインタのみが参照外しできます。

`MemorySpace` は配置先を表し、`PinnedBuffer<T>` はピン留めされたホスト領域を識別します。カーネル API は `launch(config, kernel, args)` と `device_synchronize()` を宣言しています。そのストリーム、イベント、グラフ型は `GpuStream`、`GpuEvent`、および `CudaGraph` です。

デバイス側の組み込み関数については、[`simd.gpu`](/ja/docs/stdlib/simd#gpu-simd-gpu) および [`intrinsics → gpu`](/ja/docs/stdlib/intrinsics#gpu) を参照してください。

---

## Layer 6 — 自動微分 {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// output_dim > input_dim のとき ForwardMode を選び、それ以外は ReverseMode を選ぶ

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// 勾配
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// ベクトル・ヤコビアン積
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// 高階微分
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // ヘッセ・ベクトル積
gnvp(f, &x, &v) -> Vector<Float>            // ガウス・ニュートン積

// 制御
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// メモリ
core.math.autodiff.checkpoint(f, x)         // 有効な勾配テープにマークを付ける
recompute(values)
```

`ComputeGraph.new()` は空のグラフを作成します。`record_op` はオペランドの順に依存関係を記録します。外部入力には辺を追加しません。計算済みの値を 2 回使うと、辺が 2 本追加されます。既に割り当てた出力 ID を再利用したり、入力 ID を出力に指定したりすると、グラフを変更せずにエラーを返します。グラフを記録するだけでは勾配は計算されません。

`core.math.autodiff.TensorTape` では CPU の演算を明示的に記録します。グラフの各葉に対して `watch(&w)` を呼びます。`apply` は `Add`、`Sub`、`Mul`、`Div`、`Neg` と全要素の総和 `Sum` に対応します。独自の演算には同じテープで `register_vjp` と `apply_custom` を呼びます。`backward(&loss)` には記録済みの要素数 1 の損失テンソルを渡します。`get_grad(&w)` で勾配を取得できるのは損失の計算に使った葉だけです。

2 ステップの勾配を平均するには、`accumulated_backward(&first, 2, false)` を呼び、同じ重みにもう一度 `watch` を適用して 2 番目のグラフを記録し、`accumulated_backward(&second, 2, true)` を呼びます。ローカルの平均は最終ステップで初めて取得できます。`w = 3` で損失が `w²` と `4w` の場合、勾配は `(6 + 4) / 2 = 5` です。次のバッチには新しいテープを作成します。

### 記録スコープ {#recording-scopes}

`GradientScope.no_grad()` は現在のテープへの記録を一時停止します。`GradientScope.enable_grad()` は `no_grad` スコープ内で記録を再開できます。`GradientScope.inference_mode()` は、ネストされた `enable_grad` 呼び出しがあっても記録を一時停止したまま保ちます。ガードを破棄すると外側のモードが復元されます。検査済み例外は、リカバリブロックの `try` 式に入った時点で有効だったモードを復元します。

記録モードは実行中の計算に適用され、`AutodiffContext` の提供は不要です。`with_no_grad(f)` および `with_inference(f)` は `f` の実行中に対応するガードを保持します。記録が一時停止されている間に微分を開始するとエラーが報告されます。記録が一時停止されている間に実行されたスカラー計算は、結果へは値を寄与させつつ、その微分へはゼロを寄与させます。

### チェックポイント位置 {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` は、レイヤー位置を昇順で返します。空のシーケンスには位置がありません。空でないシーケンスでは、位置 0 が初期入力を表します。`budget` はスケジュールが保持する追加位置の最大数を制限します。9 層で追加スロット 1 つの場合は `[0, 5]` になります。8 スロットでは平方根間隔により `[0, 3, 6]` になります。

### テンソルチェックポイント {#tensor-checkpoints}

バイトコードインタプリタでは、`core.math.advanced.checkpoint(segment, inputs)` がテンソルセグメントを 1 回実行します。その `GradientCheckpoint` はセグメントと入力テンソルを所有します。順伝播の結果には `value()` を、入力順の入力勾配リストには `pullback(seed)` を呼び出します。各プルバックはセグメントを再計算します。保存された入力からリプレイで同じ結果が生成されるように `CheckpointSegment.forward` を実装してください。その `pullback` は、保存された入力、再計算された出力、および入力勾配（シード）を受け取ります。自身の演算に対するベクトル・ヤコビアン積を提供してください。シードは出力の形状およびデバイスと一致している必要があり、返される各勾配は対応する入力と一致していなければなりません。

3 の 2 乗に対して、シード −2 を与えると勾配 −12 が得られます。

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

単項セグメントの列に対して、`optimal_checkpoint(layers, input)` は各ブロック境界の入力を保持します。各ブロックは最大 `ceil(sqrt(layers.len()))` 個のレイヤーを含みます。逆伝播パスはブロックを逆順に辿り、各ブロックの出力を再計算し、末尾から先頭へセグメントのプルバックを適用します。空のシーケンスは入力をそのまま返し、シードをそのまま通します。別修飾の `core.math.autodiff.checkpoint` はインタプリタ内の有効な勾配テープにマークを付けます。逆伝播パスで指定されたセグメントをリプレイする必要がある場合は上記のテンソル API を使用してください。

### 混合精度の損失スケーリング {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` は正の有限 `Float` を受け取ります。`scale_loss` は結果をテンソルの格納精度へ丸める前にそのスケールを適用します。たとえばスケール 4 の場合、格納された Float32 勾配 −10 は −2.5 にアンスケールされます。`unscale_and_check(&mut grads)` はストライド付きビューを含むリスト内のすべてのテンソルを更新します。いずれかの結果が無限大または NaN の場合、`false` を返します。そのステップはスケールを半減し、成長カウンタをリセットします。2,000 回連続して有限ステップが続くとスケールは 2 倍になります。新しい値が 0 へアンダーフローするか無限大へオーバーフローする場合、更新は直前のスケールを保持します。

### スカラー関数のヘッセ行列 {#hessians-of-scalar-functions}

`hessian(f)(&point)` はコールバックを 1 回評価し、行優先順の正方 `Matrix<Float>` を返します。等しい値を持つ座標も含め、各入力座標は独自の導関数を持ちます。空の点に対しては 0×0 行列を返します。コールバックは共有 `Vector<Float>` を受け取り、有限の `Float` を返します。座標を読み取るには `point.get_or(i, 0.0)` を使用してください。

`hvp(f, &point, &direction)` は 1 回の方向パスでヘッセ行列と方向ベクトルの積を計算します。入力座標ごとに 1 つの有限方向成分を受け取ります。`(-2, 3)` における `f(x, y) = x³ + 2xy + xy²` に対して、ヘッセ行列の行は `[-12, 8]` および `[8, -4]` になります。方向 `(2, -3)` を与えると `(-48, 28)` が得られます。

どちらの演算もコールバックが到達したスカラー命令を微分します。有限でない入力座標は拒否し、コールバックが微分対象の座標をレコードフィールドに格納した場合はエラーを報告します。

### スカラーの前進モード微分 {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` は `JVPResult` を返します。`f(x)` の値を借用するには `primal()` を、方向微分を借用するには `tangent()` を呼び出します。コールバックは 1 回実行されます。3 の 2 乗に対して方向 −2 を与えると、主値（primal）は 9、接ベクトル（tangent）は −12 になります。ゼロ方向を与えると接ベクトルは 0 になります。常に 3 を返す関数に対しては、入力が同じく 3 であっても接ベクトルは 0 になります。

インタプリタと macOS ネイティブバックエンドは、独立した係数をキャプチャするコールバックを含め、これらの `Float` 多項式をサポートします。ネストされた勾配記録は高階微分エラーを発生させます。独自の `Differentiable` 実装を持つレコードを渡すと、スカラー前進微分中に未サポートキャリアエラーが発生します。

### インタプリタにおけるスカラー勾配 {#scalar-gradients-in-the-interpreter}

`grad(f)` は導関数を返します。`value_and_grad(f)` は主値を 1 回評価し、その値と導関数の両方を返す関数を返します。これら同期関数の入力型は `Differentiable` と `Copy` を実装します。`Copy` 証人により、入力の破棄時にユーザーデストラクタが走らないことが保証されます。一般的な `vjp` および `jvp` インターフェースは `Differentiable` 入力を受け取ります。それらのスカラーテープはインタプリタ上で `Float` 算術を実行します。

`f(x) = (x − 2)⁴ + x` に対して、`value_and_grad(f)(4.0)` は `(20.0, 33.0)` を返し、`value_and_grad(f)(-1.0)` は `(80.0, -107.0)` を返します。

`grad_argnums(f, positions)` は 1 つの位置引数を持つコールバックを受け取ります。`[0]` を指定するとその引数の余接ベクトル（cotangent）を含むリストを返します。`[]` を指定するとコールバックを 1 回評価し空のリストを返します。重複した位置やコールバックのパラメータリスト外のインデックスを指定すると、変換構築時にエラーが発生します。

`jacobian` および `gnvp` は `fn(&Vector<Float>) -> Vector<Float>` 型のコールバックを受け取ります。入力と導関数はいずれもベクトルです。空でないベクトル上でこれらの積を実行するには集約記録が必要ですが、スカラーインタプリタテープはこれをサポートしていません。

`vjp(f, x)` は `f` を 1 回評価します。結果は主値と記録された演算を保持します。その値を借用するには `primal()` を、導関数に余接シードを掛けるには `pullback(seed)` を呼び出します。各プルバックは渡されたシードから開始されるため、別の入力を微分した後でも同じ結果を再利用できます。

`f(x) = x³ − 4x + 1` に対して、2 における主値は 1、導関数は 8 です。シード −0.5 を与えると −4 が得られます。−1 における主値は 4、導関数は −1 です。ここでシード 3 を与えると −3 が得られます。インタプリタは結果がスコープを外れた後も記録されたスカラーテープを保持するため、記録を繰り返すとメモリが増加する可能性があります。

インタプリタでは、各スカラー記録は最大 65,536 個のテンソルノードを保持できます。入力、中間結果、および個別に記録されたオペランドはこの上限に計上されます。テープがそれ以上演算を格納できない場合、インタプリタはその微分を拒否します。新しい記録は独自の容量で開始されます。

スカラー `Float` 勾配記録中、選択された数値ソースメソッドはその本体で実行される算術演算を寄与させます。レシーバと明示的引数は呼び出しをまたいで勾配接続を維持し、返されるスカラーも同様です。これには値渡しの `self` に渡される直接値やローカル参照が含まれます。勾配テープ上の起点を復元できない参照レシーバは、未サポート勾配エラーを生成します。`sin` などの組み込み名に対する組み込み微分ルールは、その組み込み演算が実行されたときに適用されます。同じ名前を持つソースメソッドは自身の本体に従います。

このインタプリタの挙動は、テンソル微分やネイティブ微分を成立させるものではなく、`@differentiable` 関数に対する別個のコンパイラ変換を検証するものでもありません。[自動微分コンパイル](/ja/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)を参照してください。

### スケール付きドット積アテンション {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` は、形状 `[B,H,Q,D]` のクエリ、形状 `[B,H,K,D]` のキー、および形状 `[B,H,K,V]` のバリューを受け取ります。出力は形状 `[B,H,Q,V]` になります。3 つのテンソルはすべて同じデバイスを共有します。各バッチと各ヘッドは、スケール `1 / sqrt(D)` を用いてキーに対する独自の softmax を計算します。特徴幅は正でなければならず、空でないクエリ列には少なくとも 1 つのキーが必要です。

`memory_efficient_attention_pullback(q, k, v, dy)` は出力形状を持つ余接ベクトルを受け取り、クエリ、キー、バリューの順で 3 つの入力勾配を返します。プルバックはアテンション重みを 1 行ずつ再計算します。どちらの関数もインタプリタ上で CPU の `Float` および `Float32` テンソルをサポートしています。この演算にはテンソルプルバックを直接呼び出してください。

1 バッチ 1 ヘッドで、クエリ `[0, ln(3)]` とキー `[0, 1]` を与えると、行確率は `[1/2, 1/2]` および `[1/4, 3/4]` になります。バリューが `[[2, -1], [6, 3]]` の場合、出力は `[[4, 1], [5, 2]]` になります。出力余接ベクトルが `[[2, -1], [-3, 2]]` の場合、クエリ勾配は `[1, -0.75]` になります。

### 接ベクトル値とスカラー係数 {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` は `Differentiable` と `AutodiffScalar` を定義しています。どちらも `core.math` および `core.math.autodiff` を通じて利用できます。加法単位元を得るには `primal.zero_tangent()` を呼び出します。ベクトルはその長さを保ち、行列はその行数と列数を保ち、動的テンソルは主値テンソルの形状とデバイスを使用します。

`Float`、`Vector<Float>`、および `Matrix<Float>` は `Differentiable` を実装しています。それらの接ベクトルは主値と同じ型を持ちます。`scale_tangent` は各要素に指定された係数を掛け、スケーリングされた接ベクトルを返します。動的テンソルは、`RealField` を `from_float(value: Float) -> Self` で拡張した `AutodiffScalar` を満たす要素に対してこのプロトコルを実装しています。

`Float` への変換は係数をそのまま保持します。`Float32` への変換は binary32 に丸めます。たとえば、16777217 は `Float32` としては 16777216 に変換され、`Float` としては 16777217 のまま残ります。これらの変換により、テンソルルールは要素型で定数を表現できます。スタンドアロンのスカラー向け `Differentiable` 実装は `Float` 用です。ユーザー定義レコードはこのプロトコルを直接実装できます。`@derive(Differentiable)` はコンパイラがそのプロトコルのジェネレータを持たないため警告 `W0507` を報告します。

---

## Layer 7 — ニューラルネットワーク {#layer-7-neural-networks}

レイヤーが必要とする依存関係に応じて順伝播の契約を選択します。`Module<In, Out>` はコンテキストフリーな `forward(&self, input: In) -> Out` を持ちます。`StochasticModule<In, Out>` は同じ演算上で `using [Random, ComputeDevice]` を宣言します。`Random` は `core.context.random` から、`ComputeDevice` は `core.math.gpu` からインポートしてください。どちらのプロトコルもテンソル重みを借用するための `parameters()` および `parameters_mut()` を公開しています。

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`、`Embedding`、`Conv1d`、`Conv2d`、および正規化レイヤーは `Module` を実装しています。それらのコンストラクタは、順伝播パスがコンテキストフリーであってもデバイスやランダム初期化を要求する場合があります。`Dropout`、`MultiHeadAttention`、`FeedForward`、および `TransformerBlock` は `StochasticModule` を実装しています。アテンションブロックとトランスフォーマーブロックは `AttentionInput(input, mask)` を受け取ります。アテンションを含む状態空間モデルでは、`Jamba`、`JambaLayer`、または `MoETransformerBlock` を呼び出す際に確率的境界（stochastic bound）を使用してください。

`Dropout.new(p)` は `0 ≤ p < 1` を受け付け、学習モードで開始します。`eval()` は推論モードへ切り替えます。推論時および `p == 0` での学習時は、入力を変更せず返し、乱数生成を 0 回行います。`p` が正の場合、順伝播演算はマスクをサンプリングし、保持された要素を `1 / (1 - p)` 倍にスケーリングします。通常のレコードメソッドで実装された注入済み `Random` プロバイダの呼び出しは、プロバイダメソッドの選択時に実行時エラーとなる場合もあります。

勾配状態を持つパラメータレコードには `Parameterized.params()` および `params_mut()` を使用します。`Parameter.from_tensor(data)` は既存の浮動小数点テンソルを受け取ります。`Parameter.new(shape)` はゼロ初期化テンソルを作成し、`ComputeDevice` を要求します。オプティマイザは `step` および `zero_grad` で可変のパラメータ参照を受け取ります。`SGD.simple(lr)` と `AdamW.new(lr, weight_decay)` はどちらも `Optimizer` を通じて学習率の読み取りと変更をサポートしています。

`core.math.simple.train` は `Trainable<SimpleTensor, SimpleTensor>` と `Parameterized` の両方を実装するモデルを受け取ります。モデルの勾配をクリアする `zero_grad` と、渡された微分値をパラメータに累積する `backward` を実装してください。空でない各バッチはロジットの各行につき 1 つの整数クラスインデックスを供給します。学習ループは勾配をクリアし、モデルの順伝播および逆伝播パスを実行した後、`params_mut()` を `AdamW.step` に渡します。オプティマイザは同じ `train` 呼び出し内のエポック間でモーメントを保持します。空のエポックでは重みは変更されません。

たとえば、ゼロ入力に対してクラスごとに 1 つのバイアスを加算する 2 クラスモデルを考えます。両方のバイアスを `1.0` から開始し、エポックごとに 1 回、クラス `1` で学習します。CPU の VBC（Verum バイトコード）インタプリタ上で組み込みの学習率 `0.001` および重み減衰 `0.01` を用いて 2 エポック実行すると、バイアスはおおよそ `0.9979800363` と `1.0019799639` になります。報告される損失は `0.6931` から `0.6921` へと下がります。

学習モードでは、`BatchNorm.new(channels).forward(input)` はチャネル軸として軸 1 を保ち、バッチ軸およびすべての空間軸にわたって各チャネルの平均と母分散を計算します。出力は入力と同じ形状を持ちます。初期スケール 1 およびオフセット 0 の場合、定数入力を持つチャネルはすべて 0 を出力します。

| 演算 | 入力 |
| --- | --- |
| `Linear.new` | 入力幅、出力幅、バイアスフラグ |
| `Embedding.new` | 語彙サイズ、埋め込み幅 |
| `Conv2d.new` | 入力チャネル数、出力チャネル数、`(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | 形状スライス / 幅 / 特徴量数 |
| `MultiHeadAttention.new` | 埋め込み幅、ヘッド数、ドロップアウト確率 |
| `FeedForward.new` | 幅、隠れ層幅、ドロップアウト確率、活性化関数 |
| `TransformerBlock.new` | 幅、ヘッド数、隠れ層幅、ドロップアウト確率 |
| `RoPE.new` | 正の偶数幅と正の周波数基数 |
| `SGD.new` | 学習率、モメンタム、重み減衰 |
| `CosineScheduler.new` | 初期レート、最小レート、ウォームアップステップ数、総ステップ数 |
| `LinearWarmup` | `target_lr` と `warmup_steps` |
| `cross_entropy_loss` | 浮動小数点ロジット `[batch, classes]` と整数クラスインデックス `[batch]` |
| `mse_loss` / `binary_cross_entropy` | 予測テンソルとターゲットテンソル |
| `clip_grad_norm` | 可変パラメータリストと非負の最大ノルム |

活性化関数には `relu`、`gelu`、`silu`、`sigmoid`、`softmax_axis`、および `softplus` が含まれます。

---

## Layer 8 — SSM と分散処理 {#layer-8-ssm-distributed}

### `math.ssm` — 状態空間モデル {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

バイトコードインタプリタでは、`DataParallel<M, I, O>.new(model, devices)` はクローン可能な `Module<DynTensor<I>, DynTensor<O>>` を行バッチ処理向けに構成します。`I` と `O` のデフォルトは `Float` です。`Device.CPU` エントリの空でないスライスを渡してください。CPU エントリが 1 つの場合、`forward` は元のモデルを 1 回呼び出します。複数エントリがある場合は空でないシャードを順に巡回し、それぞれにモデルのクローンを渡します。シャードサイズの差は最大 1 行であり、余分な行は先頭のシャードに割り当てられます。たとえば、5 行と 2 エントリではサイズ 3 と 2 のバッチが作られます。出力は入力順で軸 0 に沿って連結されます。空のバッチは元のモデルを 1 回通ります。

`parameters()` と `parameters_mut()` は元のモデルの重みを公開します。そこで行われた変更は、次の `forward` で作成されるクローンに反映されます。ラッパーの構築時に GPU エントリは拒否されます。macOS では、分岐をまたぐパック済み配列のストレージをコンパイラが決定できない場合、マルチレプリカ `forward` のネイティブコンパイルが実行前に停止することがあります。

`ProcessGroup.world()` は起動済みワーカーの `WORLD_SIZE` と `RANK`、あるいは Open MPI の `OMPI_COMM_WORLD_SIZE` と `OMPI_COMM_WORLD_RANK` を読み取ります。各ペアは揃って指定される必要があります。両方のペアが存在する場合は、それらのサイズとランクが一致しなければなりません。どちらのペアもない場合、プロセスはワールドサイズ 1 におけるランク 0 になります。`ProcessGroup.from_ranks(ranks)` は重複のないワールドランクの空でない順序付きリストを受け取ります。その `rank()` はそのリスト内での呼び出し元の位置です。グループ外の呼び出し元は参加できません。[Worker 環境](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open MPI 環境](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

シングルトングループでは、リダクションは渡された値をそのまま保持します。`all_gather` と `gather` は長さ 1 の先頭軸を追加します。`broadcast` と `gather` はワールドランクで送信元または送信先を識別します。第 2 のプロセスを必要とするコレクティブ演算は、プロセス間トランスポートが利用できない旨を報告します。

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)` は出力特徴量をグループ全体で分割します。ギャザーが無効の場合、各ランクは自身の出力列のみを返します。`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)` は入力特徴量を分割します。どちらのコンストラクタも `Random` と `ComputeDevice` を要求し、分割対象の特徴量はグループサイズで割り切れなければなりません。`with_bias()` はゼロ初期化された学習可能なバイアスを追加します。`parameters_mut()` はローカル重み行列に続いて任意のバイアスを公開します。

`RowParallelLinear.local_contribution(input)` は総和およびバイアス加算前のローカル積を計算します。完全入力 `[1, 2, 3, 4]` とローカル重み行 `[1, 2]` および `[3, 4]` に対して、2 つの寄与は `5` と `25` になります。`input_is_parallel` が有効な場合は、このランクの入力特徴量のみを渡してください。完全な行並列 `forward` は寄与を合計してバイアスを 1 回加算します。ギャザー付きの列並列 `forward` と同様に、グループコレクティブを必要とします。

`DistributedDataParallel` はモデルとプロセスグループを受け取ります。

`PipelineParallel.new(stages, stage_devices, num_microbatches)` は単項 `CheckpointSegment<T>` ステージの順序付きリストと、それらのワールドランクを受け取ります。ローカルの `OneFOneBSchedule` に対して、`forward_backward_1f1b(inputs, &objective)` は各マイクロバッチを全ステージに通し、スカラー目的関数を適用した後、各ステージの `pullback` を逆順に呼び出します。リモート配置は最初のステージが実行される前に失敗します。他のスケジュールバリアントにはエグゼキュータがありません。

目的関数は出力要素が 1 個の単項 `CheckpointSegment<T>` です。そのプルバックは `1 / num_microbatches` のシードを受け取ります。返される `PipelineStep<T>` は `mean_loss()` を通じて平均損失を、`input_gradients()` を通じて入力順のマイクロバッチごとの入力勾配を公開します。入力 `2` と `−1`、ステージ `x²` と `3x + 1`、および 2 乗目的関数に対して、平均損失は `92.5`、入力勾配は `156` と `−24` になります。

`FSDP<M, In, Out>` は `Module<In, Out>` をラップします。入力型と出力型のデフォルトは `DynTensor<Float>` です。シングルトングループでは、各パラメータとその勾配は元の形状と値を保ちます。`parameters_mut()` の呼び出しは次の `forward` で使用されるモデルを変更します。`NoShard` と `ShardGradOp` はレプリケートされた順伝播をローカルで実行できます。複数の参加者がいる場合、`FullShard` はパラメータ交換を、`reduce_scatter_grads()` は勾配交換を必要とします。いずれかの交換を要求するか混合精度を設定すると、モデル呼び出しやパラメータ更新の前にエラーが発生します。

`ActorMesh.spawn(dims, init, capacity)` はローカルアクターと有界 FIFO メールボックスを作成します。ランチャーは 1 ホストをサポートします。論理 GPU およびパイプラインスロットごとにランク順で `init(rank)` を 1 回呼び出します。たとえば、`MeshDims.new(1, 2, 2)` はランク 0〜3 の 4 つのアクターを作成します。アクターの現在状態を読むには `mesh.state_at(rank)` を使用します。

アクター型のクローン可能なメッセージで `mesh.broadcast(message)` を呼び出します。返される `List<Bool>` は各メールボックスがメッセージを受理したかどうかをランク順で記録します。満杯またはクローズ済みのメールボックスは `false` を返します。`mesh.process_one(rank)` を呼び出すと、そのアクターに最も古いメッセージを配信し、任意の応答を返します。空のメールボックスはオープン中は `TryRecvError.Empty` を、クローズ後は `TryRecvError.Disconnected` を報告します。

`mesh.slice_mesh(selector)` はホスト、GPU、およびパイプラインの各軸に沿ってランクを選択します。重複する 2 つの選択は同じアクターを指します。選択結果の `broadcast`、`process_one`、または `close` メソッドには元のメッシュを渡してください。2 つの GPU と 2 つのパイプラインスロットを持つメッシュで GPU 1 と全パイプラインスロットを選択すると、ランク 2 と 3 が対象になります。

`RdmaRef<T>.from_local(value, actor)` は値の所有権を転送層に渡します。一意のドメイン ID を持つ信頼できる `RdmaContext` を用意し、値の型に `RdmaPayload` を実装してください。領域トークンは登録の世代を識別します。`fetch` と `write` は転送前にドメインと登録の有効性を確認します。`is_valid()` の後に登録が取り消される可能性があるため、プロバイダーは読み書きの時点で所有者と世代を再確認する必要があります。標準ライブラリに RDMA ハードウェア用ドライバーは含まれません。

---

## Layer 9 — エージェント、RAG、ガードレール {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` はシステムメッセージを受け取り、`T.json_schema()` が返す JSON Schema を供給します。結果型に `JsonSchemaType` および `TryFrom<JsonValue, Error = AgentParseError>` を実装してください。`add_example` に渡す例には `core.encoding.json.JsonValue` を使用します。`parse_response` は完全な JSON ドキュメントまたはコードフェンスで囲まれた JSON 回答を受け付け、重複するオブジェクトキーを拒否し、結果型の変換エラーを伝播します。構文エラーにはレスポンス内のバイトオフセットが含まれます。

`FunctionCall.parse_arguments<T>()` は呼び出しから 1 つの完全な JSON ドキュメントを読み取ります。デコードされた引数を検証するために `T` に `TryFrom<JsonValue, Error = AgentParseError>` を実装してください。後続のテキスト、Markdown フェンス、および変換によって拒否される値はエラーを返します。

`PromptTemplate<Params>` は `Params.to_map()` によって供給されるテキスト値を使用します。`é {name}, {name}` のようなテンプレートを名前 `Ada` でレンダリングすると `é Ada, Ada` が生成されます。レンダリングは未知のプレースホルダおよび置換値内の波括弧を保持します。各プレースホルダに値が供給されているかを検査するには `validate(&params)` を使用します。

`Agent.think(&mut self, observation: Text)` は `Text` 応答を返します。`Agent.act(&mut self, action: Text)` は `Result<JsonValue, Error>` を返します。成功値は `core.encoding.json.JsonValue` を使用します。どちらのメソッドも所有権付きのリクエストを受け取るため、状態を持つエージェントは呼び出しが返った後もそれを保存できます。

`LLMAgent.with_tool(tool)` または `ReActAgent.with_tool(tool)` で `Tool` を登録し、返されたエージェントを使用します。`Tool.execute` は共有 `Map<Text, JsonValue>` を受け取り、`Result<JsonValue, Error>` を返します。ラベルの文字数を数値に加算するツールは、`score(label="é,к", count=7)` からテキスト `é,к` と整数 `7` を受け取り、`JsonValue.JsonInt(10)` を返すことができます。JSON 形式 `{"name":"score","arguments":{"label":"x","count":3}}` も同じ引数型を渡します。未知のツールや不正な名前付き引数はエラーを返します。

成功したツール呼び出しは、その JSON 結果を会話に追加します。ReAct 実行はその結果を次の観測（observation）としてモデルに提示し、ツールが失敗した場合はエラーを提示します。最終回答が出るとループが終了します。`with_max_iterations(n)` を使い切るとエラーが返ります。同じ名前でツールを置き換えても、そのツールを依然として所有している他のエージェント内のツールは保持されます。同じ登録済み `LLMAgent` に対して直接 `act` を連続呼び出しすると、型チェック中に保存済み参照の診断が報告される場合があります。

`LLMAgent` は応答を生成する際、システムプロンプトと過去のターンを含めます。`generate(&prompt)` は会話履歴を読み取ります。`think(observation)` はユーザーメッセージとアシスタントの応答を 1 ターンとして保存も行います。`reset()` を呼び出すとターンが消去され、システムプロンプトは保持されます。

`with_max_tokens(n)` は各応答を生成トークン数 `n` 個までに制限します。予算 0 はモデル呼び出しをスキップします。正の予算では、トークナイザが空でないプレフィックスを供給しなければなりません。モデルは各ステップで完全なプレフィックスを受け取り、形状 `[1, prefix length, vocabulary]` のロジットを返します。生成は応答に EOS（トークン ID 2）を追加する前に停止します。

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` は、入力用と出力用で別々の `Guardrail` 実装を受け付けます。たとえば、入力側の `LengthGuardrail.max_only(3).with_truncation()` は観測 `"éclair"` に対してエージェントへ `"écl"` を渡します。出力ルールは `think` からの応答を検査します。ブロックされたアクションは `act` が配下のエージェントに到達する前にエラーを返します。

`GuardedAgent<A>` は両方のポリシー型のデフォルトを `GuardrailChain` としています。異種のルールを所有するチェーンは、型消去されたルールを解放する際に実行時エラーを発生させます。これらのチェーンを持つエージェントに対する繰り返しの可変呼び出しも、型チェック中に保存済み参照の診断を生成する場合があります。具象ルール型はその所有権情報を保持します。

`LlmTokenizer.encode(&text)` は `List<U32>` を返し、`decode(tokens)` は `&[U32]` を受け取ります。トークン ID をモデルに供給するには、`DynTensor.from_indices(values, shape)` で CPU テンソルを構築します。入力値は行優先の `&[USize]` であり、その要素数は各次元の積と等しくなければなりません。`to_indices()` は正確な整数値を行優先順で返します。

`SpeculativeDecoder.new(draft, target, k)` は `Module<DynTensor<USize>, DynTensor<Float>>` を実装する 2 つの因果モデルを受け取ります。形状 `[1, length]` の空でない CPU トークンテンソルを `generate_step(&ids)` に渡してください。各モデルは完全なプレフィックスを受け取り、形状 `[1, prefix length, vocabulary]` のロジットを返します。ドラフトモデルは `k` 個のグリーディトークンを提案します。1 回のターゲット呼び出しで、先行する入力位置からの予測に対して提案を検証します。

結果は出力された `List<U32>` とその長さのペアになります。最初の不一致箇所で、リストはターゲットの修正トークンで終了します。すべての提案が一致した場合、リストには追加のターゲットトークンが 1 つ含まれます。予算 0 はターゲットを 1 回呼び出して 1 トークンを返します。

`ContinuousBatcher.new(model, max_batch_size)` は正のバッチサイズを受け付けます。`add_request` でトークン ID と生成予算を投入し、返されたリクエスト ID を保持します。各 `step()` は到着順にキュー内のリクエストを受け入れ、トークンを必要とするアクティブなリクエストに対して 1 回のモデル呼び出しを行い、完了した `(id, tokens)` のペアを返します。リクエストはトークン予算に達するか EOS（トークン ID 2）で完了します。予算 0 のリクエストは空のリストを返します。正の予算では空でないプレフィックスが必要です。

モデルは右パディングされた形状 `[batch, time]` の CPU テンソルを受け取り、形状 `[batch, time, vocabulary]` のロジットを返します。スケジューラはそのリクエストの最終トークン位置で各予測を取得します。予算 0 のリクエストのみを含むステップはモデル呼び出しをスキップします。

インタプリタでは、`sample_top_p(logits, p)` は空でない `DynTensor<Float>` の要素を 1 つの確率分布として扱います。トークン確率を高い順にソートし、確率の和が `p` 以上になる最短のプレフィックスを保持して、そのプレフィックス内からサンプリングします。返される `U32` は論理的な行優先順でのインデックスです。確率質量がゼロの場合、サンプラーは最も可能性の高いトークンを選択します。空のテンソルや `[0, 1]` 範囲外の `p` はエラーを送出します。ネイティブバックエンドはすべての `p` に対してこの演算を argmax にローワリングします。

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` は `Linear` から推論レイヤーを構築し、その任意のバイアスを保持します。重み行列の各出力行は独自のスケールとゼロポイントを持ちます。サポートされている 4 ビットおよび 8 ビットの両方の符号幅は符号付きバイトストレージを使用します。インタプリタ上で、`forward` は入力ベクトル、または最終次元が入力幅と一致するベクトルのバッチを受け付けます。

`CallableTool<Params, Output>` は 1 つの JSON ドキュメントをパースし、`Params.try_from` がその値を受理したときに指定された関数を呼び出します。パラメータ型に `JsonSchemaType` と `TryFrom<JsonValue, Error = AgentParseError>` を、出力型に `Into<JsonValue>` を実装してください。たとえば、非負整数を 2 倍にするツールは引数テキスト `7` に対して `JsonValue.JsonInt(14)` を返します。不正な JSON やパラメータ型によって拒否された値はエラーを生成します。

`FunctionCallingAgent.with_tool(tool)` は `ExecutableTool` を登録します。そのスキーマはモデルに送信される名前、説明、およびパラメータスキーマを提供します。`generate_with_tools(messages)` は `tool_calls` 配列を含むモデル応答を受け付けます。各エントリは ID、名前、および JSON 引数値を供給します。たとえば、次の応答は 2 つの算術ツールを順番に呼び出します。

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

`offset` が 3 を加算し `scale` が 3 を掛ける場合、次のモデル入力には `first` の下に `5`、`second` の下に `12` が含まれます。ツールエラーも自身の呼び出し ID を保持します。その後、モデルは最終テキストを返すことができます。残り予算を超えるバッチは 0 回呼び出しを行います。引数の欠落または空のバッチはエラーを返します。`ToolChoice.Required` は初回呼び出しを必須とし、`Specific(name)` はバッチ全体がその名前と一致するかを検査し、`None` はツールディスパッチをスキップします。

`FunctionCallResult.success(id, value).to_message_content()` は `MessageContent.FunctionResultContent` を返します。その公開 `name` フィールドには呼び出し ID が含まれ、公開 `content` フィールドには結果の JSON テキストが含まれます。

`MemoryStore.new(model, dimension)` は、各テキストに対して指定された次元の有限な非ゼロベクトルを 1 つ返す埋め込みモデルを受け取ります。`add(content, metadata)` は 1 つのエントリを格納します。`add_batch(contents, metadata_list)` は各テキストを同じ位置のメタデータマップとペアにするため、等しい長さのリストを要求します。

`retrieve(&query, k)` はテキストとコサイン類似度のペアを最大 `k` 個、スコア順（同点の場合は先のエントリを優先）で返します。空のストアまたは上限 0 の場合は、モデルを呼び出さずに空のリストを返します。`remove(predicate)` はメタデータが述語を満たす各エントリを削除します。

### `math.guardrails` {#math-guardrails}

空の結果を作成するには `ClassificationResult.new()` を使用します。0 以上 1 以下の信頼度を記録または置換するには `set_score(label, score)` を呼び出します。`get(&label)` は `Maybe<Float>` を返します。存在しないラベルは `Maybe.None` を返します。スコア 0 は `Maybe.Some(0.0)` を返します。`exceeds_threshold(&label, threshold)` は等値を受け入れ、存在しないラベルに対しては `false` を返します。

| API | 目的 |
|---|---|
| `ContentClassifier.new(model)` | デフォルトのカテゴリスレショルドでモデルをラップする |
| `Guardrail` | 入力および出力テキストを検査するためのプロトコル |
| `PIIFilter.with_patterns(patterns, replacement)` | 呼び出し元が指定した伏せ字パターンと置換テキストを使用する |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | 設定されたリストに対してトピックスコアを検査する |
| `GuardrailChain.new(mode)` | `GuardrailMode` の下で入力および出力チェックを組み立てる |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | エージェントの入力と出力に別々のチェックを取り付ける |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight のデフォルトは 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` はドキュメントの借用スライスを受け取ります。呼び出し元はローカルの `List<Document>` を構築し、そのスライスをジェネリックストアに渡すことができます。呼び出しを越えてドキュメントを保持するストアは、保持するデータを所有しなければなりません。HNSW 実装は埋め込みを持つドキュメントをクローンします。

`TextChunker.chunk` はサイズとオーバーラップを Unicode スカラー値単位で計測します。セパレータは目標サイズに算入されます。目標サイズ 4、オーバーラップ 1、セパレータ `|` の場合、`A𝄞|λ|界` は `A𝄞|λ` と `λ|界` を生成します。段落は分割されないため、チャンクが目標サイズを超えることがあります。

`TextChunker.chunk_with_metadata(&text, &metadata)` はドキュメントのリストを返します。各ドキュメントは、指定されたエントリ、0 始まりの `chunk_index`、および `total_chunks` 数を備えたメタデータマップを所有します。テキスト型の `source` はドキュメント ID のプレフィックスを提供します。たとえば、`source` が `manual` の場合は `manual_0` と `manual_1` になります。`source` が欠落しているか別の型である場合、プレフィックスは `doc` になります。入力マップは元の内容を維持します。

`Document.clone()` はコピーに独自のメタデータマップを与えます。元のドキュメントが自身のエントリを維持したまま、コピー上のメタデータエントリを置換または追加できます。

`HNSWIndex.search(&query, k)` はユークリッド距離によって近傍をランク付けし、ドキュメント ID と類似度スコアのペアを最大 `k` 個返します。スコアは `1 / (1 + distance)` であるため、より近い近傍が先に現れます。`k = 0` での検索は空のリストを返します。

---

## 純粋数学 {#pure-mathematics}

検証システムおよび `theory_interop` によって使用されるインターフェース、実行可能モデル、および明示的な数学的仮定群です。サポート状況はブランチによって異なります。宣言されたプロトコル、真偽値による法則チェック、およびカーネル検証済み証明はそれぞれ異なる保証を提供します。

- **`algebra`** — 群、環、体、束、加群。
- **`graph`** — 圏論的／単体的／スペクトルグラフ構造。
  `graph.dijkstra` は非負の辺重みを持つ有向グラフにおいて、ある頂点からの最小重みを計算します。返される `Map` は、始点頂点がグラフに存在しない場合でもそれに 0 を割り当て、その他の到達不能頂点は省略します。多重辺や重み 0 の辺も同じ経路計算に参加します。インタプリタは `AdjacencyList` 上でこのアルゴリズムを実行します。macOS では、最小距離スキャン内の整数範囲イテレータを解決する途中でネイティブコンパイルが停止します。
- **`category`** — 圏、関手、自然変換、随伴、モナド、極限、余極限。
- **`topology`** — 点集合位相、多様体、ホモロジー。
- **`analysis`**（および `analysis_axioms`） — 実解析、関数解析、測度論。
- **`logic`** — 型としての命題、証明項、決定可能性。
- **`hott`** — キュービカル HoTT：`I`、`HottPath`、`refl`、`transport`、`hcomp`、`Equiv`、`IsContr`、`IsProp`、`ua`、`funext`、`S1`、`Susp`、`Trunc`、`Quotient`、および具象 `PathInt` キャリア（`refl_int`、`path_trans`、`path_inv`、`path_is_refl`）。商プロバイダ `Q` は `QuotientRelation<A>` を実装する関係 `R` を使用します。順序対 `(a, b)` に対して、`R.at(a, b)` はその証拠の型を与えます。その型の証人が与えられると、`Q.relate(a, b, witness)` は `Q.class(a)` から `Q.class(b)` へのパスを返します。
- **`hott_theorems`** — 証明済みの HoTT 輸送、パス亜群（path-groupoid）、`ap`、および具象 `PathInt` 定理群（下記参照）。
- **`cubical`** — 区間演算、`Face`、`comp`、`Glue`。
- **`simplicial`** — `SimplicialSet`、`KanComplex`、`InfinityGroupoid`。
- **`infinity_category`** — `QuasiCategory`、`InfinityFunctor`、`MappingSpace`。
- **`infinity_topos`** — `Sieve`、`GrothendieckTopology`、`InfPresheaf`、`InfSheaf`、`InfinityTopos`、`GeometricMorphism`、`DescentObstruction`。
- **`kan_extension`** — `InfLeftKanExtension`、`InfRightKanExtension`、`PointwiseKanExtension`。
- **`fibration`** — `GrothendieckFibration`、`CartesianMorphism`。
- **`model_category`** — `QuillenModelStructure`、`WeakEquivalenceClass`、`CofibrationClass`、`FibrationClass`、`TrivialCofibration`、`TrivialFibration`、`CofibrantObject`、`FibrantObject`、`ModelHomotopyCategory`、`QuillenAdjunction`、`QuillenEquivalence`。
- **`operad`** — オペラド、$E_n$ オペラド、∞-オペラド。
- **`number_theory`**（および `number_theory_axioms`） — ペアノ自然数、素数、整除性、剰余算術。
- **`coding`** — 二元 `[7, 4, 3]` ハミング符号およびファノ平面 `PG(2, 2)`（下記参照）。

### ホモトピー型理論の定理（`core.math.hott_theorems`） {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` は、`axiom` 宣言を一切含まずに、`core.math.hott` のプリミティブ上で輸送、パス亜群、関手性、および整数パスの諸性質を証明します：

| グループ | 証明タクティック | 証明済み定理 |
| --- | --- | --- |
| 輸送補題（`@verify(formal)`） | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| 型の亜群構造（`@verify(formal)`） | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| `ap` の関手性（`@verify(formal)`） | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| 具象 `PathInt` および等価則 | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### 代数的符号理論（`core.math.coding`） {#algebraic-coding-core-math-coding}

`core.math.coding` は、純粋なビット演算により体 `F_2` 上の完全 `[7, 4, 3]` 二元ハミング符号、およびその重み 3 層である 7 本の直線からなるファノ平面 `PG(2, 2)` を実装しています。語は `Int` ビットマスクであり、座標 `j ∈ 1..=7` はビット `j - 1` に対応し、パリティ検査行列 `H` の第 `j` 列は `binary(j)` となるため、座標 `j` における単一ビット誤りのシンドロームは `j` に等しくなります。

| 項目 | シグネチャ / 値 | セマンティクス |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | `[7, 4]` ハミング符号のパリティ検査行マスク |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | ループなしの SWAR ポピュレーションカウント（`result >= 0`） |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | 重みの 2 を法とする剰余（`0` または `1`） |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | 符号語では `0`、それ以外は一意な最近傍単一ビット誤りの座標 `1..=7` |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `hamming_syndrome(w) == 0` のときにのみ `true` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | 任意の単一ビット誤りを訂正（符号語に対しては恒等） |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | 座標 `3, 5, 6, 7` に `d0..d3`、座標 `1, 2, 4` にパリティビットを配置する組織符号器 |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | 符号語から 4 ビットのデータニブル（`0..15`）を抽出 |
| `hamming_codewords` | `fn() -> List<Int>` | 全 16 個の符号語を昇順で返す |
| `fano_lines` | `fn() -> List<Int>` | 7 ビット重み 3 の符号語マスクとしての `PG(2, 2)` の 7 つのファノ直線 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | `{0..6}` の 3 点部分集合 `{p, (p + 1) % 7, (p + 3) % 7}` としての 7 つのファノ直線 |

`core.math.coding` における証明済み定理（`proof by auto`）：
`hamming7_perfect_tiling`（16 個の符号語を中心とする半径 1 の球が全 128 個の 7 ビット語を一意にタイリングする）および `hamming7_weight_census`（正確な重み分布 `1, 0, 0, 7, 7, 0, 0, 1`）。

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // 座標 5 を反転させる
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### 圏論的モデルと法則の証拠 {#categorical-models-and-law-evidence}

`InfinityCategory` は対象型 `Object`、射型 `Arrow`、および純粋な端点演算 `source` と `target` を宣言します。`F: InfPresheaf<C>` を満たす `p: &F` に対して、`p.sections(c)` は対象 `c` におけるその前層の切断の型です。`f: C.Arrow` に沿った制限は、`p.sections(C.target(f))` 型の切断を受け取り、`p.sections(C.source(f))` 型の切断を返します。別の前層または別の端点からの切断には、2 つの型が一致することの証拠が必要です。

サイト（site）は圏とその圏上の位相を対にしたものです。`category: C` および `J: GrothendieckTopology<C>` となる `topology: J` が与えられたとき、`Site.new(category, topology)` は `Site<C, J>` を構築します。その `category()` および `topology()` メソッドは供給された値を借用します。たとえば、1 つの対象とその恒等射のみを持つ圏において、最も粗い位相は篩（sieve）が恒等射を含むことを要求します。すべての篩が被覆となる位相では、空の篩も受け入れられます。

終端モデル `point_simplicial_set()` は、ともに `()` 型である 1 つの対象と 1 つの射で `InfinityTopos` を実装します。その前層表現は空圏を使用します。各次数において、空の成分族ただ 1 つが頂点 0 における定数単体に対応します。面写像または退化写像を取る操作は、異なる頂点の単体を拒否します。このモデルでは、`is_presentable()` は `true` を返し、`is_cocartesian_closed()` は一意な射上で評価写像と転置の 2 つの合成を検査します。どちらのメソッドも `Bool` を返します。
[終端ポイントモデル](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

`SheafInfinityTopos<C>` モデルは、その `Topology`、各前層に対する層化（sheafification）型、および米田埋め込みに対する表現可能層型を宣言します。`site: Site<C, X.Topology>` に対して、`construct_sheaf_topos<C, X>(site)` は `X.from_site(site)` を呼び出し、呼び出し元が選択したモデル `X` を返します。
[層とサイトの宣言](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

幾何学的射 `f: X → Y` および `g: Y → Z` に対して、`compose_geometric(f, g)` は `X` から `Z` への射を返します。`apply_direct_image(&simplex)` を呼び出すと `f` に続いて `g` の順像作用を適用します。`apply_inverse_image(&simplex)` を呼び出すと `g` に続いて `f` の逆像作用を適用します。中間の 2 つの圏は一致していなければなりません。`id_geometric<X>()` は入力単体を保存する恒等作用を提供します。ライブラリは随伴と左完全性の宣言を真偽値として格納します。単体写像の評価は、その入力における作用を検査します。
[幾何学的射の宣言](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
は明示的な対象キャリアと射キャリアを持つ `Category<Obj, Mor>` を公開しています。`Mor` は平坦な型であり、`source` と `target` は射がどの対象を結ぶかを制限する添字ではなく演算です。`compose(f, g)` は **f の後に g**（g after f）を意味します。そのシグネチャは `target(f) == source(g)` を強制しないため、一般的なモデルではその定義域条件を明示的に処理する必要があります。

`left_identity`、`right_identity`、および `associativity` メソッドは `Bool` を返します。これらは診断クエリです。プロトコル適合性および返却値 `true` は、全称的な圏の法則を確立するものでも、証明カーネルの値を提供するものでもありません。

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
は `Category<(), ()>` を実装する `TerminalCategory` を提供します。対象が 1 つ、射が 1 つであるため、すべての射の対が合成可能です。その恒等射、合成、`source`、`target` 演算は実行可能であり、法則クエリはそれらの演算から構築された式を比較します。ソースチェック、汎用圏コンシューマ、および VBC シリアライズ/実行がこの具象モデルを検証します。これは Set、Cat、または Top の実装ではなく、このモジュールは普遍的到達可能性（accessibility）やグロタンディーク構成の証人を提供しません。

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
は `AccessibleCategory<Obj, Mor, kappa>` と `LambdaPresentable<Obj, Mor, C, lambda>` にキャリアを保持しており、ここで `C` は `Category<Obj, Mor>` を実装していなければなりません。到達可能対象の `underlying_object` は `Obj` を返します。これらのインターフェースはモデル要件を記述するものであり、それらの真偽値クエリは正則性、到達可能性（presentability）、またはアクセシビリティの証明ではありません。`axiom` として書かれた宣言は明示的な仮定のまま残ります。

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
は有限表示を格納します。`FiniteCategory` を構築したりテーブルエントリを追加したりしても、その法則が認定されるわけではありません。その恒等射および合成のルックアップ API は欠落エントリに対して空の `Text` を返すため、呼び出し元は欠落エントリを確立された恒等射や合成と解釈してはなりません。

別個の[ネイティブ有限圏チェッカー](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)は有限表示のスナップショットを検証します。すべての対象に対する恒等射とすべての合成可能対に対する合成を要求し、端点を確認し、恒等律および結合律の方程式を検査します。また、射の置換によって影響を受けたものを含め、格納されたテーブルエントリを再検査します。このチェッカーは Verum の表示 API によって自動的に呼び出されることはなく、列挙された有限モデルでの成功は無限圏に関する主張を証明するものではありません。

### ∞-トポス基盤 {#topos-foundations}

トップレベルの `core.math` モジュールは、`core.math.algebra` から `OrthomodularLattice`、`core.math.analysis` から `MeasurableSpace`、および `core.math.category` から `SymmetricMonoidalCategory` を再エクスポートしています。

- **`quantum_logic`** — `EpistemicHilbertSpace`、測度、交換子。
- **`giry`** — `ProbabilityMeasure`、Giry モナド、`LlmOracle`。
  語彙順でスコアを供給するには `FunctorProposal.new(name, log_prob)` を使用します。オラクルの `softmax_probs(&proposals)` は同じ順序で提案ごとに 1 つの確率を返します。温度 2 において、スコア `2 * ln(3)`、0、および負の無限大は確率 0.75、0.25、および 0 を与えます。負の無限大は提案をマスクします。空のリストは空のリストを生成します。空でないリストは少なくとも 1 つの有限スコアを含まなければなりません。このメソッドは NaN と正の無限大を拒否し、オラクルには正の有限温度が必要です。
- **`epistemic`** — 有限主張グラフおよびステータス被覆。
  `Theory.is_covered_by(&witnesses)` は主張 ID から `EpistemicStatus` へのマップのリストを受け取ります。各ターゲット主張は少なくとも 1 つのマップ内にそのステータス以上で出現しなければなりません。異なるマップが異なる主張を証言しても構いません。空のターゲットは空の族によって被覆されます。撤回された（retracted）ターゲット主張であっても、自身の ID の下に証人が必要です。
  [理論とステータスの宣言](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — 凝集構造：Π ⊣ Disc ⊣ Γ ⊣ coDisc。
- **`day_convolution`** — 有限 Day 畳み込み、米田単位、および `CognitiveExtension`。
- **`sdg`** — 総合微分幾何（synthetic differential geometry）：`D`、`TangentBundle`、`JetBundle`、`DifferentialForm`、`DeRhamComplex`、`SdgConnection`（`flat_connection`、`curvature`、`parallel_transport`）、およびモーダルラッパー `ImModality` / `RhModality`。

#### 期待値と相対エントロピー {#expectations-and-relative-entropy}

`MeasuredSpace` は参照測度上でスカラー観測量を積分する `integrate_reference` を提供します。`Shared.new(space)` を 1 回使用し、同じ参照測度上の密度へそのハンドルのクローンを渡してください。`ProbabilityMeasure.new(density, reference)` は `fn(Float) -> NonNegative` 型の密度を要求します（ここで `NonNegative` は `core.math.constants` に由来します）。コンストラクタは積分された質量と 1 との差が最大 `1e-12` であることを検査します。`measure.expect(&observable)` は密度で観測量を重み付けします。密度がゼロの点は、そこで観測量が無限大であっても 0 を寄与させます。

たとえば、点 0 と点 1 に参照重み 2 と 1 を与えます。密度 `p = (1/8, 3/4)` および `q = (1/4, 1/2)` は、確率 `(1/4, 3/4)` および `(1/2, 1/2)` を与えます。`p` の平均は 0.75 です。自然対数を用いると、`kl_divergence(&p, &q)` は約 0.130812、逆向きは約 0.143841 になります。`q` が消失する箇所に正の `p` 質量を持つ集合があると正の無限大になります。`RadonNikodym.new(q, p)` は `q` に対する `p` の密度を与え、ここでは点 0 で 0.5、点 1 で 1.5 になります。コンストラクタは `q`-零集合上の正の `p` 質量を拒否します。その導関数は共通の零点上で値 0 を取ります。

ディラック測度はその点において観測量を評価します。`giry_unit(reference, point)` で構築するか、密度に対して `measure.into_giry()` を使用します。`giry_map(mu, f, target)` は観測量を `f` と合成することで期待値を計算します。`giry_bind(mu, kernel)` はカーネルの条件付き期待値を `mu` に対して積分します。カーネルは `mu` と同じ共有ソースを用いて `MarkovKernel.new(source, target, conditional)` で構築します。2 つのカーネルを合成するには、1 つ目のターゲットを 2 つ目のソースと共有します。

`core.math.quantum_logic.axiom_antitone(a, b)` および `axiom_orthomodular_law(a, b)` は `PartialEq` を持つ `OrthomodularLattice` を受け付けます。どちらも `a.meet(b).eq(a)` から順序を導出します。`a ≤ b` のとき、前者は `b⊥ ≤ a⊥` を、後者は `a ∨ (a⊥ ∧ b) = b` を検査します。`a ≤ b` が偽のときはどちらの含意も成り立ちます。`core.math.examples` の `Bool2` と `Pow2` がこの等価性を提供します。

`core.math.day_convolution` において、`Presheaf<C>` は基底圏 `C: Category<Int, Int>` 上の切断集合ハンドル、制限、および関手性関数を保持します。その圏上の 2 つの前層を対にするには `day_conv(base, f, g)` を呼び出します。`convolve` への 5 つの引数は、借用された畳み込み、`SmcFull<C>` を実装する借用された証人、ターゲット対象、およびある対象における `f` と `g` の切断を列挙する 2 つの関数です。`a ⊗ b` からターゲットへの各射に対して、結果は切断の対ごとに 1 つの `FactorizationTriple` を含みます。その公開フィールドは `obj_a`、`obj_b`、`mor`、`fa`、および `gb` です。このリストはコエンドの自由表示です。コエンド自体を計算するには、射に沿った再添字付けで商を取る必要があります。
[Day 畳み込みの宣言](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` は `CohesiveStructure<H>` を実装するモデルを受け取り、その基底トポス、4 つの関手、3 つの合成モダリティ、および 3 つの随伴証人を `CohesiveToposData<H>` レコードに収集します。`differentially_cohesive_data<H, M>` は `DifferentiallyCohesive<H>` モデルを受け取り、その 3 つの無限小モダリティとさらに 2 つの随伴を `DifferentiallyCohesiveData<H>` に含めます。どちらも `H: InfinityTopos` を要求します。モデルは整数対象ハンドル上の同期関数を供給します。

`composed_apply<H>(&modality, &handle)` は内側の関数を 1 回適用し、その結果を外側の関数に渡します。モダリティは宣言された環境トポス `H` を保持します。内側の関数が 4 を加算し、外側の関数が結果を 3 倍する場合、合成された形モダリティはハンドル `5` を `27` に写像します。
[凝集構造の宣言](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

変換された対象を構築し、ペイロードに対する凝集法則を証明するには、具体的な環境モデルと検証済みの比較写像が必要です。`sdg` 内のモダリティラッパーは配下の値を公開します。
[SDG の宣言](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### 有限 Čech 被覆 {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)` は `Result<CechNerve, CechNerveError>` を返します。レベル `k` において、1 つの成分は被覆内の `k + 1` 個の順序付き位置から成ります。このインデックスはレベル 0〜5 を表し、要求されたレベル全体で最大 `MAX_CECH_COMPONENTS`（1,000,000）個の成分を受け付けます。被覆のコピーを割り当てる前に個数を検査し、要求に応じて個別のタプルを計算します。

`component_count(level)` はタプル数を返します。`component(level, ordinal)` は辞書式位置順でメンバーハンドルを返します。`face(level, ordinal, position)` は 1 つの位置を削除し、`degeneracy(level, ordinal, position)` はそれを重複させます。これらの演算は `Maybe` を返します。異なる位置にある等しいハンドルは別個の序数を保持します。被覆 `[1001, -12]` に対して、レベル 1 における序数 2 は `[-12, 1001]` を表します。その面は序数 0 と 1 を持ちます。

`check_descent(&restrictions, &local_sections, &nerve, candidate)` は、有限集合値前層の提案された大域整数切断を検査します。`to_member` が候補を被覆メンバーへ制限する `CechRestrictions` 実装を供給してください。その `from_first` と `from_second` は 2 つの局所切断を同じ順序付き重なりへ制限します。空でない被覆にはレベル 1 が必要です。この検査はすべての局所切断とあらゆる順序付き重なりを厳密に比較します。失敗時は欠落データまたは最初の不一致を特定します。成功はこの候補を検証します。すべての整合族に対する切断の存在、一意性、および高次降下には追加の数学的証拠が必要です。

呼び出し元は最初に制限写像を供給し、候補を検査する前に `compute_cech_nerve` が返す `Result` を処理します。
[有限 Čech 被覆の宣言](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### その他 {#miscellaneous}

- **`complex`** — 複素数（`Complex<T>`）。
- **`category_finite`** — 有限圏表示：対象、射、恒等射および合成テーブル。
- **`bitvec`** — 検証済みハードウェアおよび暗号向けの固定幅ビットベクトル。
- **`observational`** — 観測型理論（`OttType`、`OttValue`、`OttEqResult`）。
- **`examples`** — 代数、圏、単体、および位相レイヤーを網羅する動作するリファレンス実装集。
- **`internal`** — `core.math.bytecode.FunctionBody` は、スカラー演算、ビット数のカウント、テンソルのメタデータの読み取りに使える分岐のない VBC を生成します。`core.math.mlir.MLIRBuilder` はスカラー演算の MLIR を生成します。`emit` は結果の型を推論し、`emit_typed` は指定された型と照合します。どちらのビルダーも命令の追加前に、オペランドの型と、そのオペランドが自身に属することを確認します。`finish` は生成したコードを実行せずにバイト列またはモジュールのテキストを返します。

  `core.math.internal` の `ffi_symbol` は、指定された `FFIExport` の中からライブラリ名とシンボル名が両方とも完全に一致する項目を探します。該当する項目がない場合や複数ある場合はエラーを返します。`ffi_call_raw` は引数の数を検査してから、登録済みのアダプターを呼び出します。アダプターは `USize` の引数を 0～3 個受け取り、`USize` の値を 1 つ返します。検索時にライブラリを読み込んだり、整数を関数のアドレスとして扱ったりすることはありません。

  `copy_bytes` と `fill_bytes` は書き込み前に範囲全体を検証します。同じ可変バイトスライス内でコピー元とコピー先が重なる場合は `copy_bytes_within` を使います。`compare_bytes` はゼロを含む各バイトを符号なし整数として比較します。範囲が無効な場合は `Result.Err(ByteSpanError)` を返します。

  `Value.from_int(n)` は `IntegerValue` を返します。符号付き 48 ビット整数の範囲に収まる値は VBC の 1 ワードに直接格納されます。範囲外の値は `IntegerValue` が所有する `I64` に格納されます。`to_int()` で元の整数を取り出せます。VM のテーブルを参照するインデックスは、インライン形式のワードとしては無効です。

- **`simple` / `advanced`** — 利便性 API / きめ細かな制御 API。
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` は既存の `List<Byte>` の範囲を借用します。範囲が初期化済みリストに収まり、そのバイト列が連続したアドレスを占める場合に `Maybe.Some(workspace)` を返します。空の範囲は有効です。範囲外の位置およびワードサイズ・バイトスロットの空でないスパンは `Maybe.None` を返します。ワークスペースは供給されたホストアドレス可能なストレージを使用します。

  `workspace.alloc(size, alignment)` はちょうど `size` バイトの可変スライスを返します。アライメントはサブスライスの開始位置を含む実際のストレージアドレスで計測された正の 2 のべき乗です。空き容量不足および無効なアライメントは `Maybe.None` を返し、カーソルを保持します。0 バイトの要求はアライメントパディングを消費することがあります。バイトアドレスを持たない空のストレージはアライメント 1 をサポートします。`capacity()` は元の長さを報告し、`used()` はパディングを含み、`remaining()` はまだ利用可能な空間を報告します。返されたスライスの最終使用後、`reset()` はバッファ全体を再利用可能にし、その内容を保持します。

  連続して予約を行うには、`&mut Workspace` を受け取る関数にワークスペースを渡してください。`Maybe.Some` から取り出したローカルのワークスペースに対して 2 回目の直接 `alloc` を行うと、最初のスライスの最終使用後であっても `E312` が報告される場合があります。
- **`tactics`** — 証明自動化のためのタクティックライブラリ。

---

## 基盤・フレームワークパッケージ {#foundational-and-framework-packages}

科学技術計算および純粋数学の各レイヤーと並行して、`core.math` には 4 つのサブディレクトリと、形式的なメタ分類、証明境界監査、およびフレームワーク間相互運用を支援する一群のトップレベル MSFS および Diakrisis モジュールが配置されています。

:::info{title="証明済み定理と @framework 公理の区別"}
このブランチのモジュールは、性質の異なる 2 種類の宣言を組み合わせています：

- **証明済み `theorem` 宣言**は、Verum の検証スタック（`proof by auto`、`proof by cubical` など）によって証明され、引用するシンボル以外の新たな外部仮定を導入しません。
- **`@framework(<corpus>, "<citation>")` `axiom` 宣言**は、外部の数学文献の結果を引用する明示的な信頼境界の公準です。`@framework` 公理へのすべての推移的依存関係は証明証明書に記録され、`verum audit --framework-axioms` によって列挙されます。
:::

### `core/math/` 配下のサブディレクトリ {#subdirectories-under-core-math}

| サブディレクトリ | Ring | 内容 | 証明済み定理と `@framework` 公理 |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5（`frameworks.msfs.key_symbols` は Ring 2） | 外部引用パッケージ：`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`diakrisis`（メタ分類器）、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`；入れ子サブディレクトリ `owl2_fs/`（`types`、`count`、`object_property`、`data_range`、`class_expr`、`class_axiom`、`object_property_axiom`、`data_property_axiom`、`datatype_definition`、`key`、`assertion` にわたる W3C OWL 2 直接意味論）、`msfs/`（`baseline`、`key_symbols`、`self_containment`、`strcat`、`axis_surface`）、`bounded_arithmetic/`（`v_0`、`v_1`、`s_2_1`、`v_np`、`v_ph`、`i_delta_0`）；およびランタイムカタログ `registry`（`FrameworkClass`、`FrameworkRecord`、`FrameworkRegistry`、`populate_canonical_standard`、`populate_diakrisis_extensions`、`populate_msfs_catalogue`、`populate_bounded_arithmetic_family`、`populate_full_canonical`、`registry_meta_classifier_unique`）。 | ほぼすべてが純粋なランタイムレジストリヘルパー（`registry.vr`）と対になった `@framework` 公理。 |
| `foundations/` | Ring 5 | `self_recognition` — Verum カーネル規則の証人パラメータ化されたミラー（`k_refine_depth_strict_comprehension`、`k_univ_predicative_hierarchy`、`k_pos_strict_positivity_blocks_berardi`、`k_norm_strong_normalisation_under_prop_axioms`、`k_fwax_prop_only_admission`、`k_adj_unit_identity`、`k_adj_counit_identity`、`ladder_nu_strict_monotonicity`、`articulation_hygiene_no_overlap`）。 | `@framework(diakrisis, ...)` 公理のみ（証明済み `theorem` 宣言なし）。 |
| `rich_s/` | Ring 2 | 妥当なリッチメタ理論 `(R1)`–`(R5)` キャリア（`conditions`: `RichS`、`RobinsonQInterpretation`、`ModelInU2`、`GodelCoding`、`AccessibilityWitness`、`LambekScottAdjunction`）、標準メンバー（`examples`: ZFC、NBG、MLTT、CIC、HoTT、Cubical HoTT、linear+!、Eff、Lurie ∞-topos、cohesive、NCG、motivic）、および独立性反証（`non_examples`）。 | `@framework(msfs, ...)` 公理のみ。 |
| `s_definable/` | Ring 2 | S-定義可能構造のクラス `S_S`（`class_s_s`: `SSMembership`、`RefinedSSMembership`）、補題 3.4 の公理とキャリア（`axioms`、`lemma_3_4`: `FormallySDefinable`）、および `theorems`。 | 混在：`class_s_s` と `axioms` は `@framework(msfs, ...)` 公理を宣言し、`lemma_3_4.vr` はそれらの公理を再エクスポートして `msfs_lemma_3_4_outputs_in_s_s_global` を証明し、`theorems.vr` は `msfs_ss_local_implies_global`、`msfs_ss_either_flag_implies_global`、および `msfs_refined_ss_depth_nonneg` を証明。 |

### トップレベルの Diakrisis および MSFS モジュール {#top-level-diakrisis-and-msfs-modules}

| モジュール | Ring | 主な型と実行可能キャリア | 証明済み `theorem` と `@framework` `axiom` の境界 |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`、`Stratum`（`L_Fnd`、`L_Cls`、`L_Cls_top`、`L_Abs`）、`math_stratum_tag`、構成的証人（`StratumDefinabilityWitness`、`StratumMembershipWitness`、`StratumExclusionWitness`、`EmptyStratumRefutation`、`NonCollapseWitness`、`StrictInclusionWitness`、`ConcreteStrictInclusionWitness`、`infty_cosmoi_no_max1_witness`、`strata_non_vacuity_witness`） | `@framework(msfs, ...)` 公理のみ（命題 2.2 / 2.3 および `L_Abs = ∅` 反証） |
| `core.math.stack_model` | Ring 3 | `Universe`、`universe_as_text`、`universe_eq`、`universe_lt`、`StackArticulation` | `@framework(diakrisis, ...)` 公理のみ（宇宙上昇 `κ_1 → κ_2`、Drake 反射、非表現可能性、タイトな 2-到達不可能基数境界） |
| `core.math.meta_cls` および `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`、`MetaClsTopWitness`、`CanonicalMaxClassifierWitness`、`CanonicalPhiFWitness`、`EssentialSurjectivityPhiFWitness`、`FullFaithfulPhiFWitness`、`WhiteheadLiftWitness`、`MetaCategoricityWitness`、`StructuralMultiplicityWitness` | 分割：`meta_cls.vr` は `@framework(msfs, ...)` ステップ公理を宣言し、`meta_cls_theorems.vr` はそれらの証人上で `msfs_theorem_9_3_meta_categoricity_full`、`msfs_theorem_9_4_structural_multiplicity_full`、および `msfs_theorem_9_6_meta_classification_stabilization_full` を `theorem` として証明 |
| `core.math.syn_mod_axioms` および `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` 圏論的キャリアおよび到達可能性ブリッジ | 分割：`syn_mod_axioms.vr` は `@framework(msfs, ...)` 公理を宣言し、`syn_mod.vr` は `msfs_definition_3_3_o2_via_accessibility` および `syn_mod_lemma_3_4_steps_2_3` を `theorem` として証明 |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`、`Pi4Witness`、`Pi3MaxWitness`、`RefinedLAbsWitness`、`sample_fs_non_vacuity_witness` | `@framework(msfs, ...)` 公理のみ（定義 4.4 および AFN-T ステップブリッジ） |
| `core.math.dual_absolute_layer` および `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`、`DualConditionPi4`、`DualConditionPi3Max`、`DualLAbsCandidate`、`AcOcMoritaDualityWitness`、および証人ステッププロトコル | 分割：`dual_absolute_layer.vr` は `@framework(msfs, ...)` 公理を宣言し、`dual_absolute_layer_theorems.vr` は `msfs_theorem_10_4_ac_oc_morita_duality_full` を `theorem` として証明 |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`、`RefinedDiakrisisPrimitive`、`CanonicalDiakrisisPrimitive`、`canonical_diakrisis_primitive`、`canonical_refined_diakrisis_primitive` | 証明済み `theorem`（`diakrisis_refined_t_alpha_rank_nonneg`）；`axiom` 宣言ゼロ |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus`（`OqClosed`、`OqOpen`、`OqClosedByLP`）、`OpenQuestion`、`ConcreteOpenQuestion`、`open_question_is_closed_status`、`open_question_is_open_status`、`msfs_open_question_q1`..`q5`、`msfs_open_questions_registry` | 証明済み `theorem`（`open_question_status_dichotomy`）；`axiom` 宣言ゼロ |

---

## 関連項目 {#see-also}

- **[simd](/ja/docs/stdlib/simd)** — `math.tensor` が内部で使用する SIMD ベクトル。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — 生の CPU/GPU 組み込み関数。
- **[theory_interop](/ja/docs/stdlib/theory-interop)** — `math.infinity_topos`、`math.kan_extension`、および `math.giry` を利用する理論レジストリ、翻訳、整合性監査、および MSFS 座標。
- **[action](/ja/docs/stdlib/action)** — `core.math` と対になる DC 側エレクトメントおよび Kleisli モナドカタログ。
- **[architecture](/ja/docs/stdlib/architecture)** — `@arch_module` 基盤および MSFS 階層アノテーション。
- **[proof](/ja/docs/stdlib/proof)** — 数学モジュールの証明責務を検証する証明証明書。
- **[Verification → cubical & HoTT](/ja/docs/verification/cubical-hott)** — `math.hott` および `math.hott_theorems` がモデル化するキュービカルパス型。
- **[Verification → framework axioms](/ja/docs/verification/framework-axioms)** — `core.math.frameworks` における `@framework` 公準の監査。
