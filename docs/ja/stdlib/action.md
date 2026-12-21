---
sidebar_position: 25
title: "core.action — DC 側の Diakrisis エンアクトメント"
description: "AC/OC 双対性の依存関係中心（DC）側の半分。アーティキュレーション、エンアクトメント、ε プリミティブ、モナド、ルディクス、およびゲージ正規化。"
status: regression-only
slug: "/ja/docs/stdlib/action"
locale: "ja"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — DC 側の Diakrisis エンアクトメント {#core-action-the-dc-side-diakrisis-enactments}

`core.action` モジュールは、Verum の AC/OC 双対性における**依存関係中心（DC: Dependency-Centric）**側の半分です。`core.math` が*対象*（アーティキュレーション、定理、数学的構造）を提供するのに対し、`core.action` は*アクション*（各アーティキュレーションに対して*どの ε プリミティブが活性化されたか*という操作的記録）を提供します。

この両者は Diakrisis 定理 108.T（AC/OC 森田双対性）によって結び付けられています。すなわち、すべてのアーティキュレーション `α` には規範的なエンアクトメント `ε(α)` が存在し、すべてのエンアクトメントは一意なアーティキュレーションを担います。随伴 α ⊣ ε は Verum において `epsilon` / `alpha_of` 演算子ペアとして実現されており、単位恒等式はカーネルによって強制され、余単位恒等式はゲージ正規化を法として証人が与えられます。

概念的な背景については[検証 → actic-dual](../verification/actic-dual.md) を参照してください。このページでは実際の標準ライブラリ（stdlib）のサーフェスを解説します。

## 1. 8 つの ε プリミティブ {#1-the-eight-ε-primitives}

DC 側は、7 つの規範的な Diakrisis Actic プリミティブにオントロジー分類用の `EpsilonClassify` を加えた 8 つの ε プリミティブを認識します。

```verum
public type Primitive is
    EpsilonMath        // 数学的主張を明文化する
  | EpsilonCompute     // 計算を実行する
  | EpsilonObserve     // 観測を記録する
  | EpsilonProve       // 証明を構築する
  | EpsilonDecide      // 決定を行う（アルゴリズム的）
  | EpsilonTranslate   // 表現間を写像する
  | EpsilonConstruct   // 証人を構築する
  | EpsilonClassify;   // 対象を分類体系に配置する
```

すべてのバリアントには `Epsilon` 接頭辞が付き、全部で 8 つ存在します — 網羅的な `match` では、古典的な 7 つのプリミティブとあわせて `EpsilonClassify` も処理する必要があります。

システム内のすべてのアクションは*厳密に 1 つ*のプリミティブへ持ち上げられます。監査ゲート `verum audit --epsilon` は、すべての `@enact(epsilon = ...)` マーカーをプリミティブごとにグループ化して列挙します — これは `--framework-axioms` に対する DC 側の対応物です。

## 2. 4 つのコア型 {#2-the-four-core-types}

上記の `Primitive` に加えて、`core.action` は `Enactment`（`core.action.enactments`）、`Articulation`（`core.action.articulation`）、`EffectKind`（`core.action.effects`）の 3 つのコアデータ型を定義します。

```verum
// エンアクトメントは、活性化ランクとそれが遂行するアーティキュレーションを持つ
// プリミティブの名前付き列です。
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // 例: "lurie_htt"
    citation:  Text,                // 例: "HTT 6.2.2.7"
    lineage:   Text,
};

// それぞれが表すモナド族にちなんで名付けられた 8 つのエフェクト。
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` は `Articulation`（何が主張されているか）を、順序付きの `steps: List<Primitive>`（どのように遂行されるか）および `activation_rank: Int` と対にします。余単位恒等式に対するゲージ正規化は、`core.action.gauge.canonicalise` によって別途提供されます。

## 3. モナドプロトコル — 圏論的基盤 {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` は、Kleisli エフェクトカタログが使用する 3 つのモナドプロトコルを提供します。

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

具体的なモナドデータ型と独立した演算子は `core/action/monads/` に配置されています。

| ファイル | 型 | 役割 |
|------|-------|--------------|
| `monads/pure.vr` | `Pure<A>` | 恒等モナド `Identity(A)`（可換） |
| `monads/reader.vr` | `Reader<R, A>` | 読み取り専用環境 `R` をエンアクトメントへ引き回す（可換） |
| `monads/writer.vr` | `Writer<W, A>` | エンアクトメント連鎖にわたってモノイド出力 `W` を蓄積する（`W` が可換なとき可換） |
| `monads/state.vr` | `State<S, A>` | 型 `S` の状態をある計算から次の計算へ受け渡し、型 `A` の値を生成する（非可換） |
| `monads/probability.vr` | `Probability<A>` | 重み付き有限離散分布（独立テンソル下で可換） |
| `monads/quantum.vr` | `Quantum<A>` | 振幅重み付き量子エフェクトモナド |
| `monads/nondeterm.vr` | `Nondeterm<A>` | 有限個の選択肢を順序通りに列挙する（可換） |
| `monads/exception.vr` | `Exception<E, A>` | 短絡失敗モナド `Throw(E) \| Done(A)`（非可換） |
| `monads/io.vr` | `Io<A>` | 遅延実行時 I/O エフェクト（非可換） |

`state_run` は計算された値に続いて最終状態を返します。次の例では、`state_modify` が入力をインクリメントし、`state_bind` が更新後の状態を `state_get` に渡します。`value_and_state(18)` を呼び出すと `(20, 20)` が返ります。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` は `Clone` 実装を通じて入力値を複製します。クローンは、その値の中にすでに格納されている共有参照を保持できます。状態のインラインフィールドへの参照を返すと、呼び出しの生存期間を超えてしまうため拒否されます。同じローカル計算を `state_run` に 2 回渡すと、2 回目の呼び出しで書き込みの可能性が報告される場合があります。コピー可能な計算の場合は、最初の呼び出しの前に 2 つ目のコピーを束縛してください。

`nondeterm_map(m, f)` は候補ごとに 1 回 `f` を呼び出し、それらの順序を保持します。`nondeterm_bind(m, f)` は各呼び出しが返した選択肢を同じ順序で連結します。空の選択肢は値を寄与しません。どちらの関数も、名前付き関数またはクロージャから呼び出し可能型を推論します。入力またはキャプチャから返された参照は、それを格納する結果よりも長く生存する必要があります。

`nondeterm_strength` および `prob_strength` は共有入力を借用し、各選択肢に対してその `Clone` 実装を呼び出します。選択肢は元の順序を保ち、各確率はその重みを保持します。クローンにソースへの参照が含まれている場合は、結果を使用している間ソースを生かし続けてください。`prob_bind` は外側の各重みに、対応する内側の結果の重みを掛け合わせます。`writer_bind` は先行する出力とコールバックの出力をその順序で結合します。

## 4. ルディクス — 対話的証明構造 {#4-ludics-interactive-proof-structure}

`core.action` は、*ゲーム*を第一級オブジェクトとして表に出す**ルディクス（ludics）**層（ジラールの相互作用に基づく証明論）を提供します。

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// 2 つの位置（locus）と、生産性チェックが走査する余再帰サイト。
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

`core.action.ludics_lazy` における 2 つの有界深さ判定結果：

| 判定結果 | バリアントと意味 |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — `bounded_cut_elim` の結果（デフォルト深さ `CUT_ELIM_DEFAULT_DEPTH = 1000`）。 |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — `orthogonal` の結果。 |

ルディクス層は、α/ε 双方向ゲームを認識するために `coherent` 検証戦略（[gradual-verification](../verification/gradual-verification.md)）によって使用されます。

## 5. ゲージ正規化 — 余単位の証人 {#5-gauge-canonicalisation-the-counit-witness}

正規化は、連続する `EpsilonObserve` ステップの各並びを 1 つの観測に置き換え、他のプリミティブの順序を保持します。空のエンアクトメントは、元のアーティキュレーションに対するランク 0 の恒等要素になります。空でないエンアクトメントは、そのランクとアーティキュレーションを保持します。

`gauge_equivalent` は、2 つの正規形の活性化ランクと順序付きプリミティブ列を比較します。ランクは `activation_rank()`、長さは `step_count()`、個々のプリミティブは `step(index)` で読み取ります。インデックスは 0 から始まります。列の範囲外のインデックスに対しては `Maybe.None` が返されます。

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

監査ゲート `verum audit --round-trip` はすべての定理の α ⊣ ε ラウンドトリップを走査し、ゲージ正規同値類への所属を報告します。

## 6. AuditVerdict、ConsistencyReport、および CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` が DC 側の*監査*層を公開します。

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// どちらも 1 つの epsilon にスコープされ、収集ではなくカウントを行います。
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // 最初の一貫したエンアクトメント
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

どちらの型もプリミティブをまたいだ集計は行いません。レポートは独自の `epsilon` フィールドで指定された単一の ε に関するものであり、カウントはプリミティブ別やフレームワーク別の集計リストではなく `Int` です。`gauge_violations` リストは存在しません — 乖離すると `divergent_count` がインクリメントされ、保持されるエンアクトメントは、残りを判定する基準となった最初の一貫したエンアクトメントである `representative` です。

## 7. 相互参照 {#7-cross-references}

- [検証 → actic-dual](../verification/actic-dual.md) —
  双対性定理。
- [検証 → gradual-verification](../verification/gradual-verification.md)
  — `core.action` を消費する `coherent_static` / `coherent_runtime` / `coherent` 戦略。
- [ツール → CLI](../tooling/cli.md#audit-subcommands) —
  `--epsilon` および `--coherent` 監査ゲート。
- [検証 → coherence](../verification/coherence.md) —
  操作的一貫性（coherence）層。
- [標準ライブラリ → math](./math.md) — AC 側の対になるモジュール（エンアクトメントが対象とする*オブジェクト*）。
