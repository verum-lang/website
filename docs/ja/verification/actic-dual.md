---
sidebar_position: 19
title: "OC / DC 双対標準ライブラリ (Actic)"
description: "Verum ドキュメント: OC / DC 双対標準ライブラリ (Actic)。"
locale: "ja"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/ja/docs/verification/actic-dual"
---

# Object-Centric 対 Dependency-Centric — 双対標準ライブラリ {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Diakrisis 108.T（AC/OC 森田双対性）に従い、あらゆるアーティキュレーション α は正準な発動（enactment）ε(α) を持ちます。Verum はこの双対をファーストクラスの標準ライブラリ層として提供します：`core.math.*`（OC、アーティキュレーション）および `core.action.*`（DC、発動）です。随伴 α ⊣ ε は `epsilon` / `alpha_of` の対によって実現され、単位（unit）の恒等式はカーネルによって強制され、余単位（counit）の恒等式はゲージ正準化（gauge canonicalisation）を法として証人付きで満たされます。

---

## 1. 双対性の概要 {#1-the-duality-briefly}

**数学的理論**は相補的な 2 つの仕方で提示できます：

- **Object-centric (OC)** — 何が*存在するか*：対象、射、公理、議論領域（universe of discourse）。
- **Dependency-centric (DC)** — 何が*なされるか*：実践、エージェントが踏むステップ、導出の操作的記録。

古典的な証明支援系（Coq、Lean、Agda、F\* など）が提供するのは OC 側（定理、型、タクティク）です。DC 側 — どの ε プリミティブ（math、compute、observe、prove、decide、translate、construct）がどのアーティキュレーションに対して活性化されたかのトレース — は、ユーザー／IDE／ツールに委ねられています。Diakrisis 108.T（AC/OC 森田双対定理）は、この両側が圏論的に同値であること、すなわち、あらゆるアーティキュレーションが正準な発動を自動的に誘導し、あらゆる発動が一意なアーティキュレーションを担うことを示しています。

Verum はこの双対の**両方**を標準ライブラリとして提供する初の証明支援系です。DC 側により次が可能になります：

- 関数単位の ε 座標監査（`verum audit --epsilon`）。
- 定理単位の MSFS 座標 `(Framework, ν, τ)` 射影。
- 連鎖のどのステップで*どの* ε プリミティブが活性化されたかについての合成的推論 — 純粋な OC システムでは得られない粒度です。

---

## 2. 8 つの ε プリミティブ {#2-the-eight-ε-primitives}

`core.action.primitives` は Diakrisis の 7 つの正準プリミティブ行為と、オントロジーの分類および包摂検査のためのカタログ拡張 `ε_classify` を提供します。これら 8 つすべてが Actic 双対の葉（leaf）です：

| プリミティブ | 表面名 | Diakrisis における意図 |
|---|---|---|
| `EpsilonMath` | `ε_math` | 純粋な数学的推論（直観主義的、型としての命題）。 |
| `EpsilonCompute` | `ε_compute` | 全域計算可能関数の評価。 |
| `EpsilonObserve` | `ε_observe` | 外部状態の読み取り専用観測。 |
| `EpsilonProve` | `ε_prove` | タクティク／カーネル再検証を通じた証明証人の生成。 |
| `EpsilonDecide` | `ε_decide` | 決定可能述語による分岐。 |
| `EpsilonTranslate` | `ε_translate` | フレームワーク横断的なアーティキュレーション翻訳（Kan 拡張）。 |
| `EpsilonConstruct` | `ε_construct` | 証人を生成する構成的存在証明。 |
| `EpsilonClassify` | `ε_classify` | オントロジー分類／包摂／インスタンス検査（検証サーフェス拡張）。 |

分類述語（`is_observational`、`is_constructive`、`is_proof_producing`、`is_decision_point`、`is_translation`、`is_classification`）は各プリミティブを Bool へ持ち上げるため、ユーザーコードは 8 つのケースすべてを列挙せずに ε の*種類*でパターンマッチできます。

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Articulation 型 {#3-the-articulation-type}

`core.action.articulation` は Articulation の構文上の射影 — フレームワーク名、引用文献（citation）、および系譜（lineage）を保持するフラットなレコード — を提供します：

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

中立元 `raw_actic_articulation()` は、素の ε プリミティブから直接持ち上げられた発動によって使用されます — 「これは Diakrisis Actic §1（正準プリミティブ）であり、特定の基礎体系はまだ選択されていない」ことを表します。`primitive_articulation(p)` はプリミティブごとの Actic アーティキュレーションを生成し、`articulation_eq(a, b)` は構造的等価性を判定します。

これは Diakrisis の 2-圏論的概念の*構文上の*射影です。真の Articulation は `⟨⟨·⟩⟩`（Rich 基礎体系の分類 2-スタック `𝔐`、MSFS）の対象です。標準ライブラリレベルの算術にはフラットなレコードで十分であり、完全な 2-圏論的構造は [`core.theory_interop`](msfs-coord.md) に存在します。

---

## 4. 発動（Enactments） {#4-enactments}

`core.action.enactments` は Enactment 型 — ε プリミティブの列と A 様相活性化ランク（activation rank）に、それが発動する Articulation を紐付けたもの — を提供します：

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 コンストラクタと基本演算 {#4-1-constructors-and-elementary-operations}

| 演算 | Diakrisis 正準エイリアス | 意味論 |
|---|---|---|
| `primitive_enact(p)` | — | 1 つの ε プリミティブを `articulation = primitive_articulation(p)` を持つ Enactment へ持ち上げます。 |
| `identity_enact()` | — | 空の発動；活性化ランク 0；`articulation = raw_actic_articulation()`。 |
| `compose(a, b)` | `enact_then(a, b)` | 逐次合成 `a then b`。ステップリストは連結され、活性化ランクは最大値、アーティキュレーションは吸収されます（raw は非 raw に吸収され、非 raw 同士の不一致はゲージ衝突を知らせるために raw へフォールバックします）。 |
| `enact_par(a, b)` | — | 並列合成 `a ‖ b`。標準ライブラリ層では観測上 `compose` と同一であり、将来 CCS スタイルの並列性を呼び出し箇所を壊さずに特殊化できるよう独立した公開サーフェスとして維持されています。 |
| `activation(e)` | `activate(e)` | A 様相を 1 回適用し、`activation_rank` を 1 増加させます。 |
| `activation_iterate(e, n)` | `activate_n(e, n)` | 有限の n による A 様相の有界反復。 |
| `is_autopoietic(e)` | — | 述語：`activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`。 |
| `autopoiesis(e)` | — | 閉包演算：オートポイエティックであれば `canonicalise(e)`、そうでなければ `e` をそのまま返します。 |

Diakrisis 正準名（`enact_then`、`enact_par`、`activate`、`activate_n`、`autopoiesis`）と Verum 歴史的名称（`compose`、`activation`、`activation_iterate`、`is_autopoietic`）の両方が公開されており安定しているため、ユーザーコードはどちらを選んでも構いません。

### 4.2 随伴 α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

随伴 `α ⊣ ε` は*コアデータ*のレベルで実現されています：

- **単位（unit）の恒等式** `η_α : α ≡ alpha_of(epsilon(α))` は**定義的（definitional）**です — カーネルは正準化後に等式を出力します。型付け規則 `K-Adj-Unit` がこの地位を与えます：

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **余単位（counit）の恒等式** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)` は一般的な `e` に対して**真の緩い 2-セル（proper lax 2-cell）**です — `epsilon(alpha_of(e))` は `e` のアーティキュレーションの構文上の自己発動であってステップを持ちませんが、一般的な `e` には独自のステップがあります。両者は、`e` が自身の構文上の自己発動とゲージ同値（`gauge_equivalent` によって決定）であるときに限り*ゲージ同値（gauge-equivalent）*となります。両者が一致するとき：

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T はこの双対性を厳密な (∞, ∞)-圏論的同値として定式化していますが、Verum の標準ライブラリでの実現は単位方向で忠実（厳密な等式）であり、余単位方向では緩やか（ゲージ同値）です。この緩い余単位こそが、一階型を離れることなく標準ライブラリデータ層で証人を立てられる限界であり、厳密な形式へ強化するにはカーネルレベルの 2-関手機構が必要になるため、この層は意図的にそこへ踏み込みません。

### 4.3 ゲージ正準化 {#4-3-gauge-canonicalisation}

`core.action.gauge` は、どの発動が「ゲージを法として同一」であるかを決定する正準化を提供します：

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` は隣接する観測の連続を縮約し（`ε_observe ∘ ε_observe = ε_observe` のべき等性）、`steps` が非空のときには `activation_rank` を保存し（`steps` が空のときは `activation_rank = 0` にリセットします）、アーティキュレーションを保存します。`gauge_equivalent` は両辺を正準形へ還元することで同値性を判定します。

### 4.4 ε-監査 {#4-4-ε-audit}

`core.action.verify` は運用上の ε-監査を提供します：

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` は、*宣言された* ε 座標（ユーザーが `@enact(epsilon = "ε_prove")` で注記したもの）が、*観測された*発動（実際に実行されたプリミティブの連鎖）と整合しているかを検査します。たとえば、`ε_prove` を宣言しながら証明証人を一度も生成しない場合は `TooStrong` となり、構成的プリミティブを実行しながら `ε_observe` を宣言した場合は `TooWeak` となります。監査は `verum audit --epsilon` 経由で CLI に組み込まれています。

---

## 5. `@enact` 注釈 {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

3 つの等価な表面構文形式があります：

| 形式 | ローワリング |
|---|---|
| `@enact(epsilon: "...")` | 名前付き引数コロン ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | 名前付き引数イコール ⇒ 同じ Binary Assign 形状 |
| `@enact("...")` | 位置引数 ⇒ 裸の文字列リテラル |

`EnactAttr::from_attribute` パーサーは 3 つすべてを受け付けます。正準化は、8 つのプリミティブ名（`epsilon_prove` や `epsilon_decide` などの ASCII フォールバックを `ε_prove`、`ε_decide`、… へ写像）と、カントール標準形の順序数座標（`"0"`、`"ω"`、`"ω+k"`、`"ω·n+k"`、`"ω²"`、`"Ω"`、および `"omega"` や `"omega^2"` といった ASCII 表記）の両方を受け付けます。

`verum audit --epsilon`（オプションで `--format json` を指定可能）は `verum.toml` をルートとするプロジェクトを走査し、ε 分布（各 ε バケットにいくつの宣言が存在するか）を表示します。不正な形式のマーカー（未知のプリミティブまたは順序数、引数の欠落）には、修正案として正準プリミティブ一覧とともにフラグが立てられます。

---

## 6. Diakrisis 仕様との照合 {#6-cross-checking-against-the-diakrisis-specification}

DC レイヤーの Diakrisis 仕様は 6 つの章で構成されています：基本双対プリミティブ（Ch 02）、7 つの正準演算（Ch 03–05）、Actic 側の定理（Ch 06）、健全性の議論（Ch 07–08）、および Verum 標準ライブラリへのマッピング（Ch 09）です。Verum の実装は 7 つのプリミティブと正準演算名について Ch 09 のマッピングと一字一句一致しており、次の 3 点で意図的に異なります：

| 観点 | Diakrisis スケッチ | Verum 実装 |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n は超限順序数 | n は有限の `Int` |
| `enact_par` の意味論 | 「真の並列合成」（CCS スタイル） | 観測上 `compose`（逐次）と同一 — 観測可能トレースは同じで、CCS スケジューリング層はない |
| α ⊣ ε 余単位恒等式 | 108.T に従う厳密な (∞, ∞)-圏論的同値 | ゲージ正準化を法とする緩い 2-セル |

これらの相違は意図的な階層化によるものです。標準ライブラリ層は一階型と有限算術で証人を立てられる限りの双対性を提供し、厳密形式や超限形式のための機構はカーネル層が担います。

---

## 7. 具体例 — `prove_yoneda` の発動 {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Lurie HTT アーティキュレーション上で証明を生成する発動を構築する。
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // 図式を観測する
        compose(
            primitive_enact(EpsilonMath),   // 数学的推論ステップ
            primitive_enact(EpsilonProve),  // 証人を生成する
        ),
    );

    // 生のプリミティブから連鎖を構築したため alpha_of は "actic.raw" を返す —
    // Lurie HTT アーティキュレーションを紐付けるには epsilon(alpha) と合成する：
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // 随伴の単位：alpha_of はアーティキュレーションを往復保存する。
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-監査：宣言された ε_prove は観測された連鎖と一致しなければならない。
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

この例は 3 つの運用レイヤーを示しています：

1. **プリミティブ合成** — ε プリミティブの逐次 `then` 連鎖。
2. **アーティキュレーション紐付け** — `compose(epsilon(α), e)` により、生の連鎖を特定の Rich 基礎体系に紐付いた連鎖へ持ち上げます。
3. **監査** — `verify_epsilon` により、宣言された意図（`ε_prove`）が観測された連鎖と整合するかを判定します。

---

## 8. 標準ライブラリ内の参照箇所 {#8-where-to-look-in-the-standard-library}

| サーフェス | ソース |
|---|---|
| `core.action.*` 骨格 — 型、コンストラクタ、走査 | `core/action/` |
| Articulation ＋ α ⊣ ε 対（`epsilon`、`alpha_of`） | `core/action/articulation.vr`、`core/action/enactments.vr` |
| `@enact` 属性と `verum audit --epsilon` | `audit` モジュール |
| `core.theory_interop` Yoneda / Kan / 降下 — [MSFS 座標](msfs-coord.md) も参照 | `core/theory_interop/` |
| Diakrisis 正準エイリアス（`enact_then`、`enact_par`、`activate`、`activate_n`、`autopoiesis`） | `core/action/enactments.vr` |

---

## 9. 関連資料 {#9-further-reading}

- [操作的コヒーレンス](coherence.md) — `core/verify/coherence.vr`：`@verify(coherent)` 戦略レイヤーで AC/OC 双対性を運用化する `CoherenceCert` キャリアプロトコル。`verum audit --coherent` が消費する双方向 α-cert ⟺ ε-cert 証人を提供します。
- [座標整合性 ＋ フレームワーク健全性監査](coord-consistency-audit.md) — コーパス監査時に Articulation の引用をクロスチェックする監査ウォーカー。
- [MSFS 座標](msfs-coord.md) — Articulation を消費する `core.theory_interop` および `(Framework, ν, τ)` 束射影。
- [アーティキュレーション衛生](articulation-hygiene.md) — 型レベルで OC/DC 標準ライブラリと対になる表面衛生検査。
- [フレームワーク公理](framework-axioms.md) — `@framework(name, citation)` 公理がどのように Articulation をカーネルへ組み込むか。

## 実装サーフェス — カーネルモジュール {#implementation-surface-kernel-modules}

α/ε 双方向システムは 3 つのカーネルモジュールに実装されています（信頼レイアウトの全体像は [kernel-module-map](./kernel-module-map.md) を参照してください）：

| モジュール | 役割 |
|---|---|
| `verum_kernel::eps_mu` | ε-μ スタイルのコヒーレンス機構；`@verify(coherent_*)` 戦略が呼び出す `check_eps_mu_coherence`（厳密フェイルクローズド）、`check_eps_mu_coherence_with_witness`、および `check_eps_mu_coherence_v3_final`（監査記録付き）述語を提供します。 |
| `verum_kernel::diakrisis_bridge` | K-Round-Trip の普遍的正準化のための信頼境界。各 `BridgeId` admit は特定の Diakrisis プレプリント結果（段落＋定理番号）を指定します — 例：`BridgeId::ConfluenceOfModalRewrite` は Diakrisis Theorem 16.10 を引用します。プレプリントが確定しその結果が構造的アルゴリズムとして実装されると、対応する admit は削除され、呼び出し箇所は導出可能になった補題に対して再検証されます。 |
| `verum_kernel::adjoint_functor` | 随伴対 L ⊣ R — α ⊣ ε 対がインスタンス化する圏論的基盤。 |

`verum audit --bridge-admits` ゲートはアクティブなすべての `BridgeId` admit（`verum_kernel::round_trip::enumerate_bridge_admits`）を列挙し、リリースごとに IOU マニフェストを可視化することで、どの Diakrisis プレプリント結果がまだ admit されており、どれが解決（discharge）されたかをユーザーが追跡できるようにします。これとは別に、`verum audit --bridge-discharge` は `apply kernel_*_strict(args)` の呼び出し箇所を走査し、リテラル引数の呼び出しを `verum_kernel::dispatch_intrinsic` を通じてリプレイします。[監査プロトコル](../architecture-types/audit-protocol.md)を参照してください。

- Diakrisis Ch 12-actic — このレイヤーが実装する上流仕様。主要章：Ch 02（AC プリミティブと ε プリミティブ一覧）、Ch 04（108.T 双対定理）、Ch 09（このモジュールが一字一句従っている Verum 標準ライブラリマッピング処方）。
