---
sidebar_position: 9
title: "CVE — 構成的 / 検証可能 / 実行可能プリミティブ"
description: "ATS-V の CVE 側：K/V/E 閾値を持つ Purpose 宣言、ShapeDeclarations 担い手、CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 分類器、FixpointClass を伴う SelfReferenceWitness。cog が declarations: ShapeDeclarations { ... } の下に記述できるすべての値。"
slug: "/ja/docs/architecture-types/primitives/cve"
locale: "ja"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — 構成的 / 検証可能 / 実行可能プリミティブ {#cve-constructive-verifiable-executable-primitives}

ATS-V の 8 つの cog 単位プリミティブ（[Capability](./capability.md) … [Shape](./shape.md)）は、**cog が何を行うか**を記述します。本ページで説明する **CVE プリミティブ**は、**cog が自身の証明履行（discharge）をどのように証言するか** — 何が構成的に*存在する*と主張し、何が検証可能に*検査された*と主張し、何が実行可能に*準備完了している*と主張するか — を記述します。

CVE の仕組みこそが、アーキテクチャ上の意図を監査可能な義務へと変えるものです。`lifecycle: Lifecycle.Theorem("v1.0")` を宣言する cog は 1 つの主張を行っており、その `CveClosure` と `ShapeDeclarations` が、その主張の監査を境界付ける証明履行出典と K / V / E 閾値を記録します。

このページは CVE の**プリミティブ入門点**であり、`core.architecture.types`（`verum_kernel::arch` にミラーリング）にあるすべてのバリアント、すべてのスマートコンストラクタ、およびすべての閾値ラダーを網羅します。概念的枠組み（7 シンボルの Lifecycle 分類体系、7 層の監査プロトコル、および 3 軸 CVE 閉包）については、[`cve/`](../cve/overview.md) サブディレクトリを参照してください。

## 1. 担い手 — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

すべての `@arch_module(...)` 宣言は、トップレベルの `declarations: ShapeDeclarations { ... }` フィールドを含むことができます。担い手レコードは次のとおりです。

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

5 つのフィールドはすべて `Maybe<...>` であり、ソフトモードではどの CVE 宣言も**任意（オプション）**です（`shape_declarations_empty()` はすべてのスロットを `Maybe.None` で埋めます）。初期の Lifecycle 段階（`Hypothesis`、`Postulate`）にある cog は `declarations` を省略できます。一方、`strict: true` モードで `purpose` を省略すると [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) が発火し、厳格な `[T]` `Theorem` cog で `substrate` を省略すると [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) が発火します。

5 つのフィールドは、5 つの異なる関心事に対応しています。

| フィールド | 答える問い |
|---|---|
| `purpose`        | この cog の役割は何か、またどの最小 K/V/E 閾値でその監査が終了するか？ |
| `substrate`      | この cog はどの認知的表現様式を採用しているか — 分析分解的（analytic-decompositional）、全体関係的（holistic-relational）、行為中心的（action-centric）、または伝統伝達的（tradition-transmitting）か？ |
| `anchoring`      | どの形式伝統が 3 軸閉包を裏付けているか — Curry-Howard-Lawvere、オートマトン理論、制御理論、分散プロトコル、機能システム、または制度設計か？ |
| `e_sense`        | どの意味の「実行可能（executable）」が適用されるか — 構造的準備完了（CVE-E の正準）、現在実行中、または事後クロニクルか？ |
| `self_reference` | cog が自己参照的形状を示す場合、どの演算子 `T_X`、不動点 `Fix(T_X)`、および不動点定理（`Banach` / `Tarski` / `Adamek` / `Custom`）がそれを証明履行するか？ |

## 2. `Purpose` — 役割 + K/V/E 閾値 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` は、cog の**監査終了契約（audit-termination contract）**です。`role` フィールドはその cog の役割を表す簡潔な人間向けラベルであり、3 つの閾値フィールドはその役割の監査を閉じるために十分な最小 K / V / E レベルを示します。ソフトモードで省略された場合、`purpose_default()` が `role: "unspecified"` と閾値 `(FullWitness, TypecheckPlusTests, StructurallyReady)` を供給します。

### 2.1 K 軸 — 構成的（Constructive） {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // 明示的で計算可能な第一級のウィットネス
    | TypedSchema            // パラメータ付きの型付きスキーマで十分
    | ReferenceImplBounded;  // 有界な参照実装で十分
```

読み方：その成果物は役割に対してどの程度*構成的に存在して*いなければならないか？

| K 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `FullWitness`            | 穴のない、明示的で計算可能な第一級の構成的ウィットネス。 | 形式ウィットネスを伴う Theorem グレードの cog |
| `TypedSchema`            | 型付きパラメータを持つスキーマで十分（例：型制約の下にあるジェネリックインターフェース）。 | ほとんどの本番用標準ライブラリ cog |
| `ReferenceImplBounded`   | 明示されたドメインに有界な参照実装で十分。 | 初期段階またはドメイン有界な cog |

### 2.2 V 軸 — 検証可能（Verifiable） {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

読み方：どの検証閾値によって V 軸の監査が閉じるか？

| V 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `FullFormalProof`     | 選択したメタ理論におけるカーネル検査済みの機械証明が cog の主張を証明履行する。 | 暗号プリミティブ、カーネル健全性 |
| `TypecheckPlusTests`  | Verum の型検査器に加え、カバレッジが宣言された名前付きテストバッテリー。 | ほとんどの標準ライブラリ cog |
| `NamedCertification`  | 名前付きの外部監査または適合性スイート（FIPS や Common Criteria など）の通過。 | コンプライアンスグレードのプリミティブ |

### 2.3 E 軸 — 実行可能（Executable） {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

読み方：（正準の `StructuralReadiness` フレーム内で）どの実行可能性の意味によって cog が E 軸を閉じる必要があるか？

| E 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `StructurallyReady`  | 宣言されたクラスの任意の環境にデプロイ可能。 | ポータブルなライブラリおよび本番用 cog |
| `DeployedInOneEnv`   | 特定の 1 つのターゲット環境へのデプロイ可能性で十分。 | 環境に紐づくサービスおよび統合 |
| `FunctorialOnly`     | 圏における関手で十分であり、独立した実行時デプロイは不要。 | 純粋数学またはメタ理論の cog |

### 2.4 3 つの閾値の合成 {#2-4-composing-the-three-thresholds}

3 つの閾値は合わせて、監査を境界付ける **(K, V, E) の三つ組**を形成します。`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }` を宣言する cog は、最も強力なポータブル証明履行にコミットしたことになります。

慣例的な組み合わせ：

| cog の種類 | 典型的な (K, V, E) |
|---|---|
| 標準ライブラリの本番用 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 環境に紐づくサービス | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 暗号プリミティブ | `(FullWitness, FullFormalProof, StructurallyReady)` |
| 純粋理論 cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| 探索的 cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — 説明スタイル {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

4 つの正準基質（substrate）。CVE 自体は `AnalyticDecompositional` の下で動作します。代替基質もそれぞれの固有の妥当領域において対等であり、基質を自己開示することは CVE の運用衛生規律の一部です。

| 基質 | 解釈 | 監査の焦点 |
|---|---|---|
| `AnalyticDecompositional` | 成果物を個別の K / V / E 射影に分解し、それらの判定を統合する。 | 型構造、分解の規律（CVE デフォルト） |
| `HolisticRelational`      | 成果物を関係のネットワーク内の分解不可能なノードとして評価する。 | cog 横断合成、観測者間の合意 |
| `ActionCentric`           | 行為そのものが一次対象である（熟達、パフォーマンス）。 | ケイパビリティ規律、観察可能な実行時挙動 |
| `TraditionTransmitting`   | 系譜にわたる多世代の再現を通じて同一性が保存される。 | 引用規律、系譜の整合 |

デフォルトヘルパー：

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

厳格モードでは、`substrate` を宣言していない `[T]` `Lifecycle.Theorem` cog は [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) を発火させます。

## 4. `FormalAnchoring` — 証明論的基盤 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

7 つのバリアント（6 つの名前付き伝統と 1 つの開いたエスケープハッチ）。それぞれが cog の K / V / E 閉包を支える形式的 3 レジスタアンカリングを名指しします。

| アンカリング | 3 レジスタ装置 |
|---|---|
| `CurryHowardLawvere`   | 論理 ↔ 型 ↔ 圏 — 数学およびソフトウェア工学成果物の正準アンカリング |
| `AutomataTheory`       | 文法 ↔ オートマトン ↔ 言語 — 形式言語とパーサ |
| `ControlTheory`        | 状態方程式 ↔ 伝達関数 ↔ 実現 — 動的システム |
| `DistributedProtocols` | 仕様 ↔ 実行モデル ↔ 観察可能なトレース — 分散システム |
| `FunctionalSystems`    | 求心性統合 ↔ 行動プログラム ↔ 結果受容器 — 行動・認知生理システム |
| `InstitutionalDesign`  | 規範構造 ↔ 決定手続き ↔ 安定化した慣行 — 社会およびガバナンス制度 |
| `CustomAnchoring(name)`| 6 つの名前付き伝統の外側にあるユーザー登録アンカリング |

デフォルト：

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

`[T]` `Lifecycle.Theorem` cog が 6 つの CHL ドメインプロファイル（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）の外側にある `Foundation` を使用し、かつ `anchoring` を宣言していない場合、[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) が発火します（厳格モードでは `Error`、ソフトモードでは `Warning`）。なお、`@arch_module(declarations: ShapeDeclarations { anchoring: ... })` は serde の名前解決を通じて 6 つのユニットバリアントを直接パースします。

## 5. `ExecutabilitySense` — 「実行可能」が意味するもの {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

CVE-E 軸の曖昧さを解消する 3 つの意味（[CVE 3 つの軸 §3.0](../cve/three-axes.md#three-senses)を参照）：

| 意味 | 解釈 |
|---|---|
| `StructuralReadiness`  | 成果物が適切な環境にデプロイ可能な動作表現を許容する。CVE-E の**唯一の正準な意味**。 |
| `CurrentExecution`     | 成果物が宣言時点で本番環境において現在稼働している。E より強いが、構造的な再デプロイ可能性とは同値ではない。 |
| `PostFactumChronicle`  | 過去の実行の蓄積された履歴（反脆弱性クロニクルの材料であり、CVE-E の証拠ではない）。 |

ヘルパー `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`（`executability_sense_canonical_unique()` で固定）は、`StructuralReadiness` に対してのみ `true` を返します。

## 6. `SelfReferenceWitness` — 不動点証明履行 {#6-selfreferencewitness-fixed-point-discharge}

cog の `ModuleShape` が自己参照的パターンを示すとき — すなわち自身のモジュールパスが `composes_with` に現れるか、自身のパスが `exposes` または `requires` 上のケイパビリティ対象に現れるとき — その cog は再帰を証明履行する演算子 `T_X`、不動点 `Fix(T_X)`、および不動点定理クラスを名指しする `SelfReferenceWitness` を宣言しなければなりません。

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

3 つの下位分類器が普遍性の三つ組 `(category, endomorphism_class, theorem)` を符号化します。

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` は `verum_kernel::arch::FixpointClass` をミラーリングする 4 つのスマートコンストラクタを提供します。

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

`@arch_module(declarations: ShapeDeclarations { self_reference: ... })` の内部では、`verum_kernel::arch_parse::parse_fixpoint_class` がこれら 4 つのスマートコンストラクタ呼び出し（例：`fixpoint_class: fixpoint_class_banach()`）を受け付けます。

### 6.1 3 つの正準定理 {#6-1-the-three-canonical-theorems}

| 圏（Category） | 自己準同型（Endomorphism） | 定理（Theorem） | スマートコンストラクタ | 使用する場面 |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | 距離空間における縮小自己準同型（一意に収束する不動点） |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | 完備束上の単調演算子（最小／最大不動点） |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | 余完備圏上の連続自己関手（始代数不動点） |

カスタム不動点定理（`fixpoint_class_custom_fixpoint("...")`）については、`verum audit --framework-axioms` が引用された根拠を列挙できるよう、出典を `@framework(...)` と組み合わせて記述します。（なお、`check_self_reference_without_operator` 自体は `ctx.self_module_path` が非空のときに `d.self_reference.is_some()` のみを検査し、演算子 cog のライフサイクル検査や `@framework(...)` との自動相互チェックは行いません。）

### 6.2 非自己参照的な cog {#6-2-non-self-referential-cogs}

非自己参照的な cog は `self_reference: Maybe.None` のままにします。`verum_kernel::arch_anti_pattern` において、[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) は `ctx.self_module_path` が非空であり、かつ `self_reference` が `Maybe.None` の状態で `composes_with` または `exposes` / `requires` のケイパビリティ対象に現れたときに発火します（厳格モードでは `Error`、ソフトモードでは `Warning`）。（`ctx.self_module_path` はカーネルテストおよび `arch_probe` で実行されますが、`phase_ats_v`、`verum arch check`、または `verum audit --arch-corpus` ではまだ設定されません。）

## 7. `CveAxisMode` — 軸ごとの存在フラグ {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` は、3³ = 27 セルの構成空間 `CveAxisMode³` 全体にわたる軸ごとの 3 つの評価値をモデル化します。全 27 アームのヘルパー `seven_configurations_closure_witness(c, v, e) -> Text`（`seven_configurations_closure_exhaustive()` で固定）は、すべてのセルを正準の生産的 CVE グリフ（`"[T]"`、`"[D]"`、`"[C]"`、`"[P]"`、`"[H]"`、または `"[I]"`；`"[✗]"` Retracted は `CveAxisMode³` の外側にある撤回メタ状態）にマッピングします。

## 8. `CveClosure` — 二重形式レコード {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

3 つの CVE 軸に対する証明履行三つ組です。

| フィールド | 保持する内容 |
|---|---|
| `constructive`          | 構成的ウィットネスを生成する関数またはコンストラクタのパス |
| `verifiable_strategy`   | 厳密に順序付けられた 9 段階の `VerifyStrategy` ラダーから選択された戦略：`Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | ウィットネスを実証する実行可能エントリポイント、またはビルド／監査コマンド |

`@arch_module(...)` の内部では、`verum_kernel::arch_parse::parse_arch_module` がレコード記法 `cve_closure: CveClosure { ... }` と 3 つのフラットフィールド `cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E` の両方を受け付けます。ヘルパー `cve_closure_degree(cve) -> Int`（0..=3）および `cve_closure_is_fully_closed(cve) -> Bool` は閉包の完全性を直接検査します。検証ラダーのセマンティクスについては[段階的検証](../../verification/gradual-verification.md)を参照してください。

## 9. CVE の読み書き — 完全な例 {#9-reading-and-writing-cve-full-example}

`cve_closure` と完全な `ShapeDeclarations` の両方を宣言するレジストリハンドラ cog の例です。

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

この宣言の読み方：

- この cog は完全な `cve_closure`（`constructive`、`verifiable_strategy`、`executable`）を備えており、`AP-010` と厳格パース要件を満たしています。
- `purpose` は `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` の閾値にコミットしており、`AP-037` を満たしています。
- `substrate` は `ActionCentric` であり、`AP-038` を満たしています。
- `anchoring` は `DistributedProtocols` であり、プロトコルトレース検証規律を名指ししています。
- `e_sense` は正準の `StructuralReadiness` です。
- `self_reference` ウィットネスは演算子 cog、不動点 cog、および `fixpoint_class_banach()` を名指ししており、`AP-040`（`d.self_reference.is_some()`）を満たしています。

## 10. 安定した診断タグとヘルパー {#10-stable-diagnostic-tags-and-helpers}

すべての CVE プリミティブは、`core.architecture.types` に純粋データのタグおよびコンストラクタヘルパーを備えています（カーネル側の `verum_kernel::arch` にミラーリング）。

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

すべてのタグ文字列は [`cross-side-pin`](../cross-side-pin.md) によってクロスサイド整合のピンテストが行われています。

## 11. デフォルト — CVE が省略された場合に何が起こるか {#11-defaults-what-happens-when-cve-is-omitted}

`declarations:` フィールドなしで `@arch_module(...)` を宣言した cog は `declarations: Maybe.None` を受け取ります。監査時のデフォルトおよび厳格モードのルールは次のとおりです。

| フィールド | 省略時のデフォルト | 厳格モード / 検査の挙動 |
|---|---|---|
| `purpose`        | `Maybe.None`（フォールバック `purpose_default()`：`FullWitness` / `TypecheckPlusTests` / `StructurallyReady`） | `purpose` のない `strict: true` は `AP-037 BoundlessAudit`（`Error`）を発火 |
| `substrate`      | `Maybe.None`（デフォルト `AnalyticDecompositional`） | `substrate` のない `strict: true` + `Lifecycle.Theorem` は `AP-038 ImplicitSubstrate`（`Error`）を発火 |
| `anchoring`      | `Maybe.None`（デフォルト `CurryHowardLawvere`） | `anchoring` のない非 CHL 基盤下の `Lifecycle.Theorem` は `AP-039 AnchoringOverextension`（厳格で `Error`、ソフトで `Warning`）を発火；なお、現時点で `parse_foundation` は 6 つの CHL 基盤のみを受け付けるため、`AP-039` はプログラム的に実行される |
| `e_sense`        | `Maybe.None`（正準デフォルト `StructuralReadiness`） | 非正準の意味は `executability_sense_is_canonical_e` によって CVE-E から区別される |
| `self_reference` | `Maybe.None`（非自己参照） | `ctx.self_module_path` が指定された場合（コンパイラ／CLI では未接続）、ウィットネスのない自己参照形状は `AP-040 SelfReferenceWithoutOperator`（厳格で `Error`、ソフトで `Warning`）を発火 |

## 12. 自己適用 — CVE 機構は自身を型付けする {#12-self-application-the-cve-machinery-types-itself}

あらゆる ATS-V プリミティブと同様に、CVE 機構も自身を型付けします。[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) は `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` を宣言しています — `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`ExecutabilitySense`、`SelfReferenceWitness`、および `ShapeDeclarations` を定義する cog 自身が、同じアーキテクチャ型検査器によって検査されます。

ATS-V が自身の実装をどのように注釈しているかについては、[自己適用](../self-application.md)を参照してください。

## 13. 相互参照 {#13-cross-reference}

- [CVE 7 シンボル Lifecycle 分類体系](../cve/seven-symbols.md)
- [CVE 7 層監査プロトコル](../cve/seven-layers.md)
- [CVE 7 つの構成](../cve/seven-configurations.md)
- [CVE 3 軸閉包](../cve/three-axes.md)
- [表現の衛生規律 — `FixpointClass` 深掘り](../cve/articulation-hygiene.md)
- [アーキテクチャ改訂クロニクル](../cve/architectural-revisions.md)
- [監査プロトコル — 終了条件とゲート](../audit-protocol.md)
- [自己適用](../self-application.md)
- [クロスサイドピンテスト](../cross-side-pin.md)
