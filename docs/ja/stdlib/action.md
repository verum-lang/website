---
sidebar_position: 25
title: "core.action — DC 側の Diakrisis エンアクトメント"
description: "AC/OC 双対性の依存関係中心（DC）側の半分。ε プリミティブ、アーティキュレーション、エンアクトメント、ゲージ正規化、Kleisli モナド、有界ルディクス、および整合性監視。"
status: partial
status_detail: "core.action の全 9 サブモジュール（primitives、articulation、enactments、gauge、verify、effects、ludics、ludics_lazy、および 7 つのモナドスイート：candidates、exception、nondeterm、probability、pure、quantum、writer）にわたってインタプリタ適合性テストが合格しており、gauge と verify はネイティブ LLVM 証跡も備えています。monads/io および monads/reader_state は関数ポインタのエフェクト境界によりブロックされたままです。"
slug: "/ja/docs/stdlib/action"
locale: "ja"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — DC 側の Diakrisis エンアクトメント {#core-action-the-dc-side-diakrisis-enactments}

`core.action` は、Verum の AC/OC 双対性における**依存関係中心（DC: Dependency-Centric）**側の半分です。[`core.math`](./math.md) が*対象*（アーティキュレーション、定理、数学的構造）を定義するのに対し、`core.action` は*アクション*を定義します。すなわち、どの ε プリミティブが活性化（enact）されたかという操作的記録、エンアクトメントがゲージを法としてどのように合成・正規化されるか、Kleisli モナドファミリーがどのように並行整合性を分類するか、そして有界ルディクス相互作用がどのように直交性を決定するかを定義します。

- **Ring レイヤー:** `core/rings.toml` の Ring 3（`runtime`）。
- **マウントパス:** `core.action`（サブモジュール `primitives`、`articulation`、`enactments`、`gauge`、`verify`、`effects`、`ludics`、`ludics_lazy`、および `monads`）。
- **`core.action` と代替手段の使い分け:** 操作上のエンアクトメント記録、ゲージ同値性、ε プリミティブ監査、Kleisli モナド則モデル、およびルディクスカット除去には `core.action` を使用してください。アプリケーションの依存性注入には [`core.context`](./context.md) を、日常的なコンテナおよびエラー処理には [`core.base`](./base.md) の `List`、`Maybe`、および `Result` を使用してください。

AC/OC 双対性の両半分は Diakrisis 定理 108.T（AC/OC 森田双対性）によって結び付けられています。すなわち、すべての `Articulation` α には正準な構文的自己エンアクトメント `epsilon(α)` が存在し、すべての `Enactment` は `alpha_of(e)` によって復元される一意な `Articulation` を担います。`α ⊣ ε` の単位恒等式は直接成り立ち、余単位恒等式は `core.action.gauge` を介してゲージ正規化を法として証人が与えられます。

概念的な背景については[検証 → actic-dual](../verification/actic-dual.md) を参照してください。

## `core.action` サブモジュールの選択 {#choosing-an-action-submodule}

| 目的 | 最初に参照するモジュール | 主な型とエントリポイント |
|---|---|---|
| ε プリミティブの記録、エンアクトメントの合成、ゲージ整合性の検証 | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| エフェクトの可換性と Kleisli モナド則の分類 | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, 具象モデル `Pure`/`Reader`/`Writer`/`State`/`Io` |
| 有界 Girard 式ルディクス直交性とカット除去の検査 | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| 日常的なアプリの DI やエラー処理（Diakrisis 記録ではない） | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## モジュール概要 {#module-overview}

| サブモジュール | 役割 |
| --- | --- |
| `core.action.primitives` | 8 つの ε プリミティブ（`Primitive`）、正準テキストタグ、および 6 つの分類述語 |
| `core.action.articulation` | `Articulation` レコード、生の Actic コンストラクタ、構造的等値性、およびフォーマット |
| `core.action.enactments` | `Enactment` の合成（`compose`、`enact_then`、`enact_par`）、活性化様相、オートポイエーシス、および `α ⊣ ε` 随伴演算子 |
| `core.action.gauge` | ゲージ正規化（`canonicalise`）、同値性判定（`gauge_equivalent`）、およびべき等性述語 |
| `core.action.verify` | 監査判定（`AuditVerdict`）、バッチ `gauge_consistency`、およびストリーミング `CoherenceMonitor` |
| `core.action.effects` | Kleisli モナドプロトコル（`EffectMonad`、`StrongMonad`、`Commutative`）、`EffectKind`、`EffectEpsilon`、および可換性定理 |
| `core.action.ludics` | Girard 式ルディクスプロトコル（`Locus`、`Design`、`Dessein`）、有界カット除去ゲート、および直交性定理 |
| `core.action.ludics_lazy` | 余帰納的 `LazyDesign`、`CUT_ELIM_DEFAULT_DEPTH`、`bounded_cut_elim`、および 3 値 `OrthogonalityVerdict` |
| `core.action.monads` | 1 階法則モデルを備えた具象強モナド（`Pure`、`Reader`、`Writer`、`State`、`Probability`、`Quantum`、`Exception`、`Nondeterm`、`Io`） |

## クイックスタート {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. α ⊣ ε 随伴のラウンドトリップを証人化する
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. プリミティブエンアクトメントを合成し、連続する観測を正規化する
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. エンアクトメントのストリーム全体にわたってゲージ整合性を追跡する
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. プリミティブとアーティキュレーション {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC 側は、7 つの正準 Diakrisis Actic プリミティブにオントロジー分類タスク（包摂判定、インスタンス検査、およびタクソノミ走査）向けの `EpsilonClassify` を加えた 8 つの ε プリミティブを認識します。すべてのバリアントは `Epsilon` プレフィックスを持ち、網羅的な `match` で処理しなければなりません。

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` は `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（`primitive_as_text` による正準 ε タグを出力）、および `Debug`（バリアント名を出力）を実装します。

| バリアント | `primitive_as_text` | `true` を返す分類述語 | 役割 |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | 数学的主張を明文化する |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | 計算を実行する |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | 観測を記録する |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | 証明を構築する |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | アルゴリズム的決定を実行する |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | 表現間の写像を行う |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | 明示的な証人を構築する |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | オントロジーまたはタクソノミ内で分類する |

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | 正準 Unicode ε タグ（`"ε_math"`、`"ε_compute"`、…） |
| `is_observational` | `fn(e: Primitive) -> Bool` | `EpsilonObserve` に対してのみ `true` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `EpsilonConstruct`、`EpsilonMath`、および `EpsilonCompute` に対して `true` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `EpsilonProve` に対してのみ `true` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `EpsilonDecide` に対してのみ `true` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `EpsilonTranslate` に対してのみ `true` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `EpsilonClassify` に対してのみ `true` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | 正準 ε タグ比較による等値判定 |

CLI 監査ゲート `verum audit --epsilon` は、すべての `@enact(epsilon = ...)` マーカーをプリミティブごとにグループ化して列挙します（`--framework-axioms` に対する DC 側の対となる機能です）。

### `core.action.articulation` {#core-action-articulation}

`Articulation` はフレームワーク公理または Actic プリミティブの実行時構文射影であり、フレームワーク名、引用、および系譜（lineage）を対にします。`Clone`、`PartialEq`、`Eq`、`Hash`、`Display`（`"<framework>:<lineage>"` を出力）、および `Debug` を実装します。

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | アーティキュレーションを直接構築する |
| `raw_actic_articulation` | `fn() -> Articulation` | 裸のエンアクトメントに使用される中立な Actic アーティキュレーション（`framework: "actic.raw"`、`lineage: "actic.raw"`） |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | `lineage` が `primitive_as_text(p)` である生 Actic アーティキュレーション |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | `framework`、`citation`、および `lineage` にわたるフィールド単位の構造的等値性 |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | `"<framework>:<lineage>"` を出力する |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `a.framework == "actic.raw"` のときに限り `true` |

## 2. エンアクトメントと α ⊣ ε 随伴 {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` は `Enactment`、その合成および活性化演算子、オートポイエーシス閉包、および `α ⊣ ε` 随伴の証人を定義します。`Enactment` は `Clone`、`PartialEq`、`Eq`、`Display`、および `Debug` を実装します。

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### `Enactment` のメソッド {#methods-on-enactment}

| メソッド | シグネチャ | 振る舞い |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | `steps` に記録されたプリミティブの数 |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | 0 始まりのプリミティブアクセサ。範囲外の場合は `Maybe.None` を返す |
| `activation_rank` | `fn(&self) -> Int` | 現在の活性化ランク |

### コンストラクタ、合成、活性化、および随伴 {#constructors-composition-activation-and-adjunction}

| 項目 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | `primitive_articulation(e)` を担うランク `0` の単一ステップエンアクトメント |
| `identity_enact` | `fn() -> Enactment` | 空のエンアクトメント（`name: "id_ε"`、ランク `0`、`raw_actic_articulation()`） |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | 逐次合成（`"a ∘ b"`）：`steps` を連結し、`activation_rank` の `max` を取り、下記の吸収規則により `articulation` を解決する |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | `compose` の Diakrisis 綴りエイリアス |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | 並列合成（`"a ∥ b"`）：現在は `name` に並列セマンティクス意図を保持しつつ、ステップ、ランク、およびアーティキュレーションを `compose` に委譲する |
| `activation` | `fn(e: Enactment) -> Enactment` | `activation_rank` を `1` インクリメントする |
| `activate` | `fn(e: Enactment) -> Enactment` | `activation` のエイリアス |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | `activation_rank` に `k` を加算する。`k <= 0` のときは `e.clone()` をそのまま返す |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | `activation_iterate` のエイリアス |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | オートポイエーシス閉包に必要な最小 `activation_rank` |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `e.activation_rank >= AUTOPOIETIC_THRESHOLD` のときに限り `true` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | `is_autopoietic(e)` が成り立つ場合は `e` のゲージ正規形を返し、そうでなければ `e` をそのまま返す |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | 空の `steps`、ランク `0`、および `articulation: alpha` を持つ構文的自己エンアクトメント `ε(α)` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | `e.articulation` を返す左随伴 |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | 単位／余単位の証人：`articulation_eq(alpha, alpha_of(e))` のときに限り `true` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | `articulation_eq(alpha, alpha_of(epsilon(alpha)))` を検査する |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | `e` が `activation_rank` および `articulation` において `epsilon(alpha_of(e))` と一致することを検査する |

**`compose` および `enact_par` におけるアーティキュレーション吸収:** いずれかのオペランドが生 Actic アーティキュレーション（`is_raw_actic`）を担う場合、アーティキュレーション付きのオペランドが優先されます。両方のオペランドが等しい非生アーティキュレーションを担う場合はそのアーティキュレーションが保持されます。両方が異なる非生アーティキュレーションを担う場合、合成されたエンアクトメントはアーティキュレーション間の不一致を示すために `raw_actic_articulation()` にリセットされます。

## 3. Kleisli モナドカタログ（`core.action.effects`） {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Kleisli モナドと計算プロパティ"}
Verum には代数的エフェクト（algebraic effects）は存在**しません**。コンパイラはコンパイル時の副作用を**計算プロパティ（computational properties）**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）を通じて追跡します。`core.action.effects` は Diakrisis 定理 17.T1 および系 17.C2 に基づく圏論的 Kleisli モナドカタログであり、`@verify(coherent)` 推論のためにテンソル可換性と ε 座標によってモナドファミリーを分類します。
:::

### モナドプロトコル {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### 実行時分類器型および関数 {#runtime-classifier-types-and-functions}

`EffectKind` は 8 つの標準モナドファミリーを列挙し、`Clone`、`Copy`、`PartialEq`、`Eq`、`Display`、および `Debug` を実装します。`EffectEpsilon` はそれらの構造的 Diakrisis ε 座標バケット（`EpsZero`、`EpsOmega`、または `EpsOmegaPlusOne`）を分類します。

| `EffectKind` バリアント | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | 5 つの可換ファミリーに対して `true`、`StateEffect`・`ExceptionEffect`・`IoEffect` に対して `false` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | 構造的 ε 座標バケット |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode 文字列表現（`"0"`、`"ω"`、`"ω + 1"`） |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | 監査および JSON-RPC 出力向けの正準タイトルケース名 |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `k1` と `k2` の双方が可換であるときに限り `true` |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | すべての要素が `is_commutative_effect` を満たすときに限り `true`（空リストは `true` を返す） |

### 証明済み分類定理 {#proved-classification-theorems}

ファミリーごとの分類主張および対ごとの並行整合性系はすべて、`@framework(diakrisis, ...)` でタグ付けされ、`is_commutative_effect` および `effect_epsilon` に対して構造的に証明されています（`proof by auto`）：

- `effect_pure_is_commutative`（`PureEffect`: 可換、`EpsZero`）
- `effect_reader_is_commutative`（`ReaderEffect`: 可換、`EpsOmega`）
- `effect_writer_commutative_iff_monoid_commutative`（`WriterEffect`: 可換、`EpsOmega`）
- `effect_probability_is_commutative`（`ProbabilityEffect`: 可換、`EpsOmega`）
- `effect_list_is_commutative`（`ListEffect`: 可換、`EpsOmega`）
- `effect_state_is_not_commutative`（`StateEffect`: 非可換、`EpsOmegaPlusOne`）
- `effect_exception_is_not_commutative`（`ExceptionEffect`: 非可換、`EpsOmegaPlusOne`）
- `effect_io_is_not_commutative`（`IoEffect`: 非可換、`EpsOmegaPlusOne`）
- `concurrent_coherence_under_commutativity`（任意の可換ペアに対する対称的な `parallel_pair_coherent`）

## 4. 具象強モナド（`core.action.monads`） {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` は、カタログ内のすべてのモナドファミリーおよび `Quantum<A>` に対する具象データ型、独立した Kleisli コンビネータ、および証明済みモナド則定理（`proof by auto`）を備えた決定可能な 1 階法則モデルを提供します。

### 具象モナドリファレンス {#concrete-monad-reference}

| サブモジュール | 型と表現 | 可換性 / ν | 独立コンビネータ | 1 階法則モデルと証明済み定理 |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | 可換 / `0` | `pure_unit`、`pure_bind`、`pure_strength`、`pure_extract`、`pure_eq` | `PureInt`（`pure_int_unit`、`pure_int_extract`、`pure_int_bind_add`）；`pure_left_identity`、`pure_right_identity`、`pure_associativity`、`pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | 可換 / `ω` | `reader_unit`、`reader_ask`、`reader_bind`、`reader_strength`、`reader_run`、`reader_local` | `ReaderAffine`（`reader_affine_unit`、`reader_affine_run`、`reader_affine_bind`）；`reader_left_identity`、`reader_right_identity`、`reader_associativity`、`reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | `W` が可換なとき / `ω` | `writer_unit`、`writer_tell`、`writer_bind`、`writer_strength`、`writer_run`、`writer_censor` | `WriterInt`（`writer_int_unit`、`writer_int_bind`）；`writer_left_identity`、`writer_right_identity`、`writer_associativity`、`writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | 非可換 / `ω + 1` | `state_unit`、`state_get`、`state_put`、`state_modify`、`state_bind`、`state_strength`、`state_run`、`state_eval`、`state_exec` | `StateRes`（`state_unit_m`、`state_get_m`、`state_put_m`、`state_bind_shift`）；`state_left_identity`、`state_right_identity`、`state_associativity`、`state_is_not_commutative`、`state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | 可換 / `ω` | `prob_unit`、`prob_bernoulli`、`prob_bind`、`prob_strength`、`prob_total_weight`、`prob_float_eq` | 整数ベーシスポイント代数（`prob_unit_weight_bps`、`prob_product_weight_bps`、`prob_mass_mul`）；`prob_left_identity`、`prob_right_identity`、`prob_associativity`、`prob_commutativity`、`prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | 測定前のみ可換 / `ω` または `ω + 1` | `quantum_unit`、`quantum_bind`、`quantum_strength` | `QuantumState`（`q_unit_m`、`q_bind_shift`、`q_project_zero`、`q_dagger_m`）；`quantum_left_identity`、`quantum_right_identity`、`quantum_associativity`、`quantum_tensor_commutativity`、`quantum_sequential_non_commutativity`、`quantum_dagger_compact_structure`、`quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | 非可換 / `ω + 1` | `exception_unit`、`exception_throw`、`exception_bind`、`exception_strength`、`exception_catch`、`exception_map_err`、`exception_is_done`、`exception_is_throw`、`exception_eq` | `ExcModel`（`exc_unit_m`、`exc_throw_m`、`exc_bind_m`、`exc_catch_m`）；`exception_left_identity`、`exception_right_identity`、`exception_associativity`、`exception_is_not_commutative`、`exception_catch_throw`、`exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | 可換（多重集合）/ `ω` | `nondeterm_unit`、`nondeterm_zero`、`nondeterm_bind`、`nondeterm_strength`、`nondeterm_combine`、`nondeterm_from_list`、`nondeterm_to_list`、`nondeterm_count`、`nondeterm_is_empty`、`nondeterm_guard`、`nondeterm_map`、`nondeterm_count_eq` | 濃度モデル（`nd_unit_count`、`nd_zero_count`、`nd_bind_count`、`nd_combine_count`）；`nondeterm_left_identity`、`nondeterm_right_identity`、`nondeterm_associativity`、`nondeterm_left_zero`、`nondeterm_combine_zero_left`、`nondeterm_combine_zero_right`、`nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | 非可換 / `ω + 1` | `io_unit`、`io_bind`、`io_strength`、`io_map`、`io_then`、`io_defer`、`io_run`、`io_from_thunk` | `IoTraceModel`（`io_unit_m`、`io_emit_m`、`io_seq_m`）；`io_left_identity`、`io_right_identity`、`io_associativity`、`io_is_not_commutative`、`io_then_is_bind_discard` |

### 例：`State<S, A>` による状態の受け渡し {#example-threading-state-with-state}

`state_run` は計算結果の値に続いて最終状態を返します。この例では、`state_modify` が入力を増加させ、`state_bind` が更新された状態を `state_get` へ渡します。`value_and_state(18)` を呼び出すと `(20, 20)` が返ります。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### 借用、クローン、および順序付けセマンティクス {#borrowing-cloning-and-ordering-semantics}

- `state_get` はその `Clone` 実装を通じて入力値を複製します。クローンは、すでにその値に格納されている共有参照を保持できます。状態のインラインフィールドへの参照を返すことは、呼び出しよりも長く生存することになるため拒否されます。同じローカル計算を `state_run` に 2 回渡すと、2 回目の呼び出しで書き込みの可能性が報告される場合があります。コピー可能な計算については、1 回目の呼び出しの前に 2 つ目のコピーを束縛してください。
- `nondeterm_map(m, f)` は候補ごとに 1 回 `f` を呼び出し、その順序を保持します。`nondeterm_bind(m, f)` は各呼び出しが返す代替候補を同じ順序で連結し、空の代替候補は値を寄与しません。どちらも名前付き関数またはクロージャから呼び出し可能オブジェクト型を推論します。入力またはキャプチャから返される参照は、それを格納する結果よりも長く生存しなければなりません。
- `nondeterm_strength` および `prob_strength` は共有入力（`&A`）を借用し、候補順序および確率の重みを保持したまま各代替候補に対してその `Clone` 実装を呼び出します。クローンがソースから借用する場合は、結果を使用している間ソースを生かし続けてください。
- `prob_bind` は重複する値をマージすることなく、各外側の重みに各内側結果の重みを乗算します。`prob_bernoulli(p)` は `p` を `[0.0, 1.0]` にクランプします。
- `writer_bind(m, f, combine)` は先の出力を `combine` の第 1 引数として、コールバック出力を第 2 引数として渡します。

## 5. ルディクスと有界遅延カット除去 {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` は、`coherent` 検証戦略（[段階的検証](../verification/gradual-verification.md)）によって利用される 2 部構成の**ルディクス（ludics）**層（Girard の相互作用ベース証明意味論）を提供します。

### プロトコルサーフェス（`core.action.ludics`） {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| 項目 | シグネチャ / 種別 | セマンティクス |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | デザイン上の正の予算とローカス極性を検査する |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | 両デザインのカット除去ゲートの論理積 |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | 両デザインに `cut_elim_admits_normal_form_at` を適用する |
| `cut_elim_normal_form_exists` | 証明済み `theorem` | `steps_used <= depth_budget` を満たす正の予算は簡約を許容する |
| `cut_elim_commutes_with_composition` | 証明済み `theorem` | 正の予算は許容性を保ったまま加法的に合成される |
| `orthogonal_iff_cut_succeeds` | 証明済み `theorem` | 左右の正の予算は `ludics_pair_orthogonal` を含意する |
| `ludics_perf_equivalence` | 証明済み `theorem` | 極性双対性は対合的（involutive）である |
| `ludics_lazy_evaluation_required` | 証明済み `theorem` | 遅延余不動点（cofix）モードは先行評価を除外する |

### 有界遅延カット除去（`core.action.ludics_lazy`） {#bounded-lazy-cut-elimination-core-action-ludicslazy}

ルディクスデザインは無限に分岐し得るため、`core.action.ludics_lazy` は `core.base.coinductive` の観測トレースおよび生産性証人を介して戦略を遅延表現します。

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` は `Clone`、`PartialEq`、`Eq`、`Display`（`"normalised after <N> steps"`、`"depth-exceeded"`、`"not-bisimilar"`）、および `Debug` を実装します。`OrthogonalityVerdict` は `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（`"orthogonal"`、`"non-orthogonal"`、`"depth-bound-reached"`）、および `Debug` を実装します。

| 項目 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | 遅延ルディクスデザインを構築する |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | `core.base.coinductive.check_productivity` を介して `corec_calls` のガード性を検査する |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | デフォルトの有界簡約深度 |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | 生産性ゲート付きカット除去：いずれかのデザインが非生産的であれば即座に `DepthExceeded` を返し、そうでなければ `bisimilar_up_to(trace1, trace2, depth_bound)` を実行する |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | `Normalised` を `Orthogonal` に、`NotBisimilar` を `NonOrthogonal` に、`DepthExceeded` を `DepthBoundReached` に写像する |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `Orthogonal` と `NonOrthogonal` に対して `true`、`DepthBoundReached` に対して `false` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `DepthBoundReached` に対してのみ `true` |

`core.action.ludics_lazy` 内の証明済み定理（`proof by auto`）：`bounded_cut_elim_sound`、`depth_bound_reached_distinct_from_non_orthogonal`、および `productivity_gate_necessary`。

## 6. ゲージ正規化（`core.action.gauge`） {#6-gauge-canonicalisation-core-action-gauge}

正規化（canonicalisation）は、連続する `EpsilonObserve` ステップの各並びを単一の観測に置換し、他のすべてのプリミティブの順序を保持します。空のエンアクトメントは元のアーティキュレーションに対するランク 0 の恒等元（`name: "id_ε"`）になり、空でないエンアクトメントは `name: "ε_canonical"` のもとで自身の活性化ランクとアーティキュレーションを保持します。

`gauge_equivalent` は 2 つの正規形の活性化ランクと順序付きプリミティブ列を比較します。ランクは `activation_rank()` で、長さは `step_count()` で、個々のプリミティブは `step(index)`（0 始まり、範囲外は `Maybe.None` を返す）で読み取ります。

| 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | `e` をゲージ正規形へ簡約する |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `canonicalise(a)` と `canonicalise(b)` がランクとプリミティブ列を共有するときに限り `true` |
| `canonical_size` | `fn(e: Enactment) -> Int` | `canonicalise(e)` のステップ数 |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `e` がランクとステップ列においてすでにその正規形と等しいときに限り `true` |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | `canonicalise(canonicalise(e))` が `canonicalise(e)` と一致することの実行時チェック |

監査ゲート `verum audit --round-trip` は、すべての定理の `α ⊣ ε` ラウンドトリップを走査し、ゲージ正準同値類への所属を報告します。

## 7. 監査判定と整合性監視（`core.action.verify`） {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` は、単一エンアクトメントの ε 検査、バッチのゲージ整合性レポート、およびストリーミング `CoherenceMonitor` を提供します。

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | `"consistent"`、`"too-weak"`、`"too-strong"`、または `"gauge-mismatch"` を出力する |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | `observed` を正規化し、`declared` に対して検証する（下記規則を参照） |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | `observed` 内の各エントリを、正規化された先頭エントリと `gauge_equivalent` で比較する |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | `is_autopoietic(e)` に委譲する |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | `representative: Maybe.None` およびカウント 0 で空のモニターを作成する |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | 初回観測は `representative` を設定して `true` を返す。後続の観測は `consistent`（`true`）または `divergent`（`false`）をインクリメントする |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | モニターの状態を `ConsistencyReport` にスナップショットする |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `m.divergent == 0` のときに限り `true`（空のときは空虚に `true`） |

**`verify_epsilon` が強制する規則：**

- `Primitive.EpsilonObserve`: 正規化されたエンアクトメントのいずれかのステップが非観測的であれば `AuditVerdict.TooWeak` を返し、そうでなければ `Consistent` を返します。
- `Primitive.EpsilonProve`: `is_proof_producing` を満たすステップが 1 つもなければ `AuditVerdict.TooStrong` を返し、そうでなければ `Consistent` を返します。
- `Primitive.EpsilonConstruct`: 正規化されたエンアクトメントが空でなく、かつ `is_constructive` を満たすステップを含まない場合は `AuditVerdict.TooStrong` を返し、そうでなければ `Consistent` を返します。
- `EpsilonMath`、`EpsilonCompute`、`EpsilonDecide`、`EpsilonTranslate`、および `EpsilonClassify`: `AuditVerdict.Consistent` を返します。

`ConsistencyReport` も `CoherenceMonitor` も複数のプリミティブを跨いで集約することはありません。それぞれ単一の `epsilon` をスコープとし、整合したエンアクトメント数と乖離したエンアクトメント数を `Int` フィールドとして数え、最初に正規化されたエンアクトメントのみを `representative` として保持します。

:::tip{title="verdict_as_text の同名衝突を避ける"}
`core.theory_interop.coord` も `TranslationVerdict` に対して `verdict_as_text` という名前の公開関数を定義しています。同じファイル内で両方のモジュールをインポートする場合は、呼び出しを修飾する（`core.action.verify.verdict_as_text`）か、必要なバリアントのみをインポートしてください。
:::

## 現在の制限事項 {#current-limitations}

- **構造的並列合成:** `enact_par` は現在、`compose` と同様にステップおよび活性化ランクをマージします。個別のインターリーブやプロセス計算によるゲージ正規化はまだ実装されていません。
- **具象モナド担体:** `Quantum<A>` は現在、複素ヒルベルト空間の振幅ベクトル、ゲート、または物理測定プリミティブではなく、不透明な `state_tag: Text` と値担体 `A` をラップしています。`Probability<A>` は有限離散台のみをモデル化します（連続分布はありません。参照測度密度については `core.math.giry` を参照してください）。
- **1 階モナド則モデル:** `core.action.monads.*` における証明済みモナド則定理は、高階の関数的外延性等値ではなく、決定可能な 1 階担体モデル（`PureInt`、`ReaderAffine`、`WriterInt`、`StateRes`、ベーシスポイント質量、`QuantumState`、`ExcModel`、候補数、`IoTraceModel`）上で放電されます。
- **有界ルディクス:** `core.action.ludics_lazy` におけるカット除去および直交性は `depth_bound` を上限とする有限深度の観測トレース上で動作します。いずれかのデザインが生産性ゲート（`!lazy_design_is_productive(...)`）を通過できない場合は `DepthExceeded` / `DepthBoundReached` が報告され、`depth_bound` まで一致する生産的なトレースは `Normalised { steps_taken: depth_bound }`（`Orthogonal`）を返します。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads)（`candidates`、`exception`、`nondeterm`、`probability`、`pure`、`quantum`、および `writer` はインタプリタ下で合格；`io` および `reader_state` は未検証のまま） |

## 関連項目 {#see-also}

- [検証 → actic-dual](../verification/actic-dual.md) — AC/OC 双対性定理。
- [検証 → gradual-verification](../verification/gradual-verification.md) — `coherent_static`、`coherent_runtime`、および `coherent` 検証戦略。
- [検証 → coherence](../verification/coherence.md) — 操作的整合性保証。
- [ツール → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon`、`--round-trip`、および `--coherent` 監査ゲート。
- [Stdlib → math](./math.md) — エンアクトメントが対象とする OC 側の対となるモジュール。
- [Stdlib → theory interop](./theory-interop.md) — `oc_dc_bridge` ラウンドトリップブリッジおよび MSFS 座標。
