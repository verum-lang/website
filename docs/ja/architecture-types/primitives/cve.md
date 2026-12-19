---
sidebar_position: 9
title: "CVE — 構成的 / 検証可能 / 実行可能プリミティブ"
description: "ATS-V の CVE 側：K/V/E 閾値を持つ Purpose 宣言、ShapeDeclarations キャリア、CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 分類器、FixpointClass を伴う SelfReferenceWitness。cog が `declarations: ShapeDeclarations { ... }` の下に記述できるすべての値。"
slug: "/ja/docs/architecture-types/primitives/cve"
locale: "ja"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — 構成的 / 検証可能 / 実行可能プリミティブ {#cve-constructive-verifiable-executable-primitives}

ATS-V の 8 つの cog ごとのプリミティブ（[Capability](./capability.md) … [Shape](./shape.md)）は、**cog が何をするか**を記述します。本ページで説明する **CVE プリミティブ**は、**cog が自身の解除（discharge）をどのように証言するか** — 何が構成的に*存在する*と主張し、何が検証可能に*検査された*と主張し、何が実行可能に*実証できる*と主張するか — を記述します。

CVE の仕組みこそが、アーキテクチャ上の意図を監査可能な義務へと変えるものです。`lifecycle: Theorem("v1.0")` を宣言する cog は 1 つの主張を行っており、その `Purpose` と `ShapeDeclarations` が、その主張を裏付ける K / V / E 解除の正確な閾値を記録します。

このページは CVE の**プリミティブ入門点**であり、すべてのバリアント、すべてのスマートコンストラクタ、すべての閾値ラダーを網羅します。より深い思想（7 シンボルの Lifecycle 分類体系、7 層の監査プロトコル、3 軸 CVE 閉包）については、[`cve/`](../cve/overview.md) サブディレクトリを参照してください。

## 1. キャリア — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

すべての `@arch_module(...)` 宣言は、トップレベルの `declarations: ShapeDeclarations { ... }` フィールドを含むことができます。キャリアレコードは次のとおりです。

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

5 つのフィールドはすべて `Maybe<...>` であり、どの CVE 宣言も**任意（オプション）**です。初期の Lifecycle 段階（Hypothesis、Postulate）にある cog はいずれも宣言しない場合があります。一方、Theorem 段階の cog は通常、少なくとも `purpose` と `substrate` を宣言します。監査ゲートは欠落した宣言を K 軸におけるダウングレード信号として扱います（`purpose` がない場合 → K 軸はデフォルトで `ReferenceImplBounded` になります）。

5 つのフィールドは、5 つの異なる関心事に対応しています。

| フィールド | 答える問い |
|---|---|
| `purpose`        | この cog の役割は何か、またどの最小 K/V/E 閾値にコミットするか？ |
| `substrate`      | この cog はどの説明上の認知スタイルを採用しているか — 分析的（analytic） / 関係論的（relational） / 行為中心的（action-centric） / 伝統伝達的（tradition-transmitting）か？ |
| `anchoring`      | どの形式数学的装置が証明を裏付けているか — Curry-Howard か？ オートマトンか？ 制御理論か？ 分散プロトコルか？ |
| `e_sense`        | どの意味の「実行可能（executable）」が適用されるか — 構造的に準備完了か、現在実行中か、事後的記録か？ |
| `self_reference` | cog が自己参照的である場合、どの不動点演算子が閉包を名指しし、どの標準不動点定理（Banach / Tarski / Adámek）がそれを解除するか？ |

## 2. `Purpose` — 役割 + K/V/E 閾値 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` は、監査ゲートに対する cog の**宣言的契約**です。`role` フィールドは人間向けの散文（「OCSP client end-to-end: request encode + HTTP fetch + signature verify + freshness check」など）であり、3 つの閾値フィールドは「監査ゲートはこの cog が少なくともこれらの K/V/E レベルを遵守しているものとして扱ってよい」ことを示します。

### 2.1 K 軸 — 構成的（Constructive） {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // 明示的な構成的証明アーティファクト
    | TypedSchema            // 型付きサーフェスだが証明は外部化
    | ReferenceImplBounded;  // 参照実装がウィットネスとして機能
```

読み方：そのアーティファクトはどの程度*構成的に存在している*か？

| K 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `FullWitness`            | 完全な構成的証明または実行可能なウィットネスが cog と共に提供される。 | 形式証明を伴う Theorem グレードの cog |
| `TypedSchema`            | インターフェースは完全に型付けされているが、構成的証明は cog の外部（例：姉妹となる `verification/` アーティファクト内）に存在する。 | ほとんどの本番用標準ライブラリ cog |
| `ReferenceImplBounded`   | （場合によっては部分的な）参照実装がウィットネスとして機能する。逸脱する実装が存在し得る。 | 初期段階の cog、探索的な作業 |

### 2.2 V 軸 — 検証可能（Verifiable） {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

読み方：cog はどのような手段によって*検証可能*であるか？

| V 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `FullFormalProof`     | 機械検査された証明アーティファクト（Lean / Coq / Isabelle）が cog の主張を解除する。 | 暗号プリミティブ、カーネル健全性 |
| `TypecheckPlusTests`  | Verum の型検査器とテストスイートが検証の根拠となる。 | ほとんどの標準ライブラリ cog |
| `NamedCertification`  | 外部の認証機関が cog を監査済み（FIPS、Common Criteria など）。 | コンプライアンスグレードのプリミティブ |

### 2.3 E 軸 — 実行可能（Executable） {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

読み方：cog はどのような意味で*実行可能*であるか？

| E 閾値 | 解釈 | 典型的な用途 |
|---|---|---|
| `StructurallyReady`  | cog はクリーンにコンパイルでき型も解決されるが、まだ本番環境にデプロイされていない。 | 新規の cog、ライブラリコード |
| `DeployedInOneEnv`   | cog は少なくとも 1 つの本番環境にデプロイされている。 | 実戦で検証済みの本番コード |
| `FunctorialOnly`     | cog は圏論的関手としてのみ存在し、実行セマンティクスは主張されない。 | `verification/` 内の純粋理論 cog |

### 2.4 3 つの閾値の合成 {#2-4-composing-the-three-thresholds}

3 つの閾値は合わせて **(K, V, E) の三つ組**を形成し、監査ゲートはこれを cog の実際の解除状態と比較します。`Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }` を宣言した cog は最強の解除にコミットしたことになります — 実際の解除がいずれか 1 つの閾値でも下回ると、監査ゲートがフラグを立てます。

慣例的な組み合わせ：

| cog の種類 | 典型的な (K, V, E) |
|---|---|
| 標準ライブラリの本番用 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 標準ライブラリの実戦検証済み cog | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 暗号プリミティブ | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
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

4 つの標準基質（substrate）。これは主観的な哲学ではなく、監査バンドルと IDE のための*読解ヒント（consumption hint）*です。`substrate: ActionCentric` を宣言する cog は、内部オントロジーよりも観察可能な振る舞いに焦点を当てるよう監査者に求め、一方 `substrate: AnalyticDecompositional` を宣言する cog は、その構成要素の構造的なレビューを求めます。

| 基質 | 解釈 | 監査の焦点 |
|---|---|---|
| `AnalyticDecompositional` | 「構成要素に分解することで理解せよ。」 | 型構造、分解の規律 |
| `HolisticRelational`      | 「要素間の関係を読むことで理解せよ。」 | cog 横断合成、観測者間の合意 |
| `ActionCentric`           | 「何をするかによって理解せよ。」 | ケーパビリティ規律、実行時の振る舞い |
| `TraditionTransmitting`   | 「何を引用しているかを読むことで理解せよ。」 | 引用規律、フレームワーク整合性 |

デフォルトヘルパー：

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…これは型付きサーフェスの分解優先の読解という Verum の指向を反映しています。

## 4. `FormalAnchoring` — 証明論的基盤 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

7 つの標準アンカリング。それぞれが cog の検証上の主張が依拠する形式装置を名指しします。監査者はこれを用いて適切な証明検査規律を選択します。

| アンカリング | 形式装置 |
|---|---|
| `CurryHowardLawvere`   | Curry-Howard 対応 + Lawvere 普遍性 — 標準の Verum 基質 |
| `AutomataTheory`       | 有限状態 / プッシュダウン / チューリング機械 |
| `ControlTheory`        | 安定性、可制御性、可観測性 |
| `DistributedProtocols` | クォーラム、合意形成、全順序、ビザンチン耐性 |
| `FunctionalSystems`    | ラムダ計算、型理論、モナド理論 |
| `ProcessAlgebra`       | π 計算、CSP、CCS — 並行性ファースト |
| `CustomAnchoring(...)` | 出典付きのエスケープハッチ |

デフォルト：

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — 「実行可能」が意味するもの {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

3 つの意味（sense）。これは `Purpose` の E 閾値に対するよりきめ細かい相棒です。閾値が「少なくとも `DeployedInOneEnv`」と述べるのに対し、`ExecutabilitySense` は「そしてこの cog が実行可能を*意味する*流儀は … である」と述べます。

| 意味 | 解釈 |
|---|---|
| `StructuralReadiness`  | cog は実行に向けて*構造的に*準備が整っている — 型が解決し、依存関係が満たされている。標準のデフォルト。 |
| `CurrentExecution`     | cog は宣言時点で本番環境において*現在実行中*である。 |
| `PostFactumChronicle`  | cog は過去に*実行されたことがある*。現在の宣言はその過去の実行の記録（クロニクル）である。 |

ヘルパー `executability_sense_is_canonical_e(s) -> Bool` は `StructuralReadiness` に対してのみ `true` を返します — カーネルは標準の E 軸を実行時の存在ではなく*構造的準備完了（structural readiness）*として扱います。`CurrentExecution` の主張は（ある時点での `verum run` のスナップショットとして）弱くしか検査できず、`PostFactumChronicle` は純粋に記述的です。

## 6. `SelfReferenceWitness` — 不動点解除 {#6-selfreferencewitness-fixed-point-discharge}

cog が自身の機能的コミットメントの中で*自身を参照する*とき（レジストリ自体を公開するレジストリ、監査バンドル自体を監査する監査バンドルなど）、cog はその再帰を解除する不動点演算子と標準定理を宣言しなければなりません。ウィットネスは次のとおりです。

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

3 つの下位分類器 — 任意の不動点定理における普遍性の三つ組です。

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

### 6.1 3 つの標準定理 {#6-1-the-three-canonical-theorems}

| 圏（Category） | 自己準同型（Endomorphism） | 定理（Theorem） | 使用する場面 |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | 再帰がある距離空間における縮小写像である場合（ほとんどの工学的再帰：反復ごとに収束する） |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | 再帰が束順序において単調である場合（論理スタイルの再帰：最小／最大不動点） |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | 再帰が余完備圏上の連続関手である場合（始代数としての代数的データ型） |

cog が `self_reference: Some(witness)` を提供するとき、監査ゲートは名指しされた定理が名指しされた演算子に実際に適用可能であることを検証します。例えば、レジストリの自己公開閉包（"`registry.publish(registry-cog)` rebuilds `registry-cog`"）は、semver の単調性によってすべての再公開が縮小写像となる（バージョンは前方へしか進まない）ため、`FixpointClass { CompleteMetricSpace, Contracting, Banach }` を宣言すべきです。

### 6.2 非自己参照的な cog {#6-2-non-self-referential-cogs}

自己参照的でない cog は `self_reference: None` のままにします。これが一般的なケースです。アンチパターン AP-040 `SelfReferenceWithoutOperator` は、cog がウィットネスを提供せずに*暗黙的に*自己参照している場合（`composes_with` が推移的に自身に到達する、または自身の公開サーフェスを捕捉している場合）に発火します。

## 7. `CveAxisMode` — 軸ごとの存在フラグ {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

監査バンドル出力において cog ごとの解除ステータスを要約するために使用されます。K / V / E のそれぞれが、完全に解除済み（`Positive`）、部分的に解除済み（`Partial`）、または不在（`Absent`）として報告されます。監査ゲートは cog ごとに 3 つの `CveAxisMode` 値を読み取り、その cog が宣言した `Purpose` の閾値ラダーを適用します。

## 8. `CveClosure` — 二重形式レコード {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

3 つの CVE 軸に対する解除形式です。各フィールドはその軸を裏付ける出典を保持します。

| フィールド | 保持する内容 |
|---|---|
| `constructive`          | 構成的ウィットネスの出典（例：証明アーティファクトのパス） |
| `verifiable_strategy`   | V を解除する `VerifyStrategy` アームへのポインタ（9 種類のうちの 1 つ：`BasicTypecheck`、`RefinementTypecheck`、`SmtBacked`、`KernelDischarge`、`MetaProgrammatic`、`RuntimeContract`、`ExternalProver`、`ManualReview`、`NoProof`） |
| `executable`            | 実行時アーティファクトの出典（デプロイ URL、バイナリハッシュ、リプレイログ） |

`verifiable_strategy: Maybe<VerifyStrategy>` は、Verum 既存の 9 戦略検証ラダーへのブリッジです — [監査プロトコル](../audit-protocol.md) §3 を参照してください。

## 9. CVE の読み書き — 完全な例 {#9-reading-and-writing-cve-full-example}

パッケージを公開するレジストリハンドラ cog の例です。

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

この宣言の読み方：

- この cog の役割は「publish-flow handler」であり、`(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` の閾値にコミットしています。
- 基質は `ActionCentric` です — レビューは内部の型ではなく、何を行うかに焦点を当てます。
- アンカリングは `DistributedProtocols` です — 証明は Curry-Howard ではなく Sigstore / OIDC プロトコル保証に依拠します。
- E センスは `CurrentExecution` です — この cog は宣言時点で本番運用中です。
- 自己参照ウィットネスは「レジストリがレジストリを公開する」閉包であり、semver の単調性によって演算子が縮小写像になるため Banach によって解除されます。

## 10. 安定した診断タグ {#10-stable-diagnostic-tags}

すべての CVE プリミティブは、監査バンドル出力用の `_tag` ヘルパーを提供しています。

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

すべてのタグは Verum のバージョン間で安定しており、[`cross-side-pin`](../cross-side-pin.md) によってピンテストされています。監査バンドルの JSON はこれらのタグを直接使用するため、新しいバリアントを追加する際にはタグ関数も歩調を合わせて更新する必要があります。

## 11. デフォルト — CVE が省略された場合に何が起こるか {#11-defaults-what-happens-when-cve-is-omitted}

`declarations:` フィールドをまったく持たない `@arch_module(...)` を宣言した cog は、以下のデフォルト値を受け取ります。

| フィールド | デフォルト |
|---|---|
| `purpose`        | `None`（監査ゲート：K 軸 = `ReferenceImplBounded` 下限） |
| `substrate`      | `None`（監査時にデフォルトの `AnalyticDecompositional` として描画） |
| `anchoring`      | `None`（監査時にデフォルトの `CurryHowardLawvere` として描画） |
| `e_sense`        | `None`（監査時にデフォルトの `StructuralReadiness` として描画） |
| `self_reference` | `None`（監査ゲート：暗黙の自己参照が検出された場合にのみ AP-040 が発火） |

これは、最小限の `@arch_module(lifecycle: Theorem("v0.1"))` 宣言であっても監査可能ではあるものの保守的に扱われ、すべての CVE 軸が最も弱いデフォルトにフォールバックすることを意味します。より強力な解除を望む cog は、各フィールドを明示的に宣言してオプトインしなければなりません。

## 12. 自己適用 — CVE 機構は自身を型付けする {#12-self-application-the-cve-machinery-types-itself}

あらゆる ATS-V プリミティブと同様に、CVE 機構も自身を型付けします。[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) は `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))` を宣言しています — `Purpose` を定義する cog が自身の `Purpose` を*持ち*、`CognitiveSubstrate` を定義する cog が自身の基質を宣言します。ウィットネスの規律は、それを検証するために使われる仕組みそのものです。

検証器が自身を検証することを可能にする再帰演算子フレームワークについては、[自己適用](../self-application.md)を参照してください。

## 13. 相互参照 {#13-cross-reference}

- [CVE 7 シンボル Lifecycle 分類体系](../cve/seven-symbols.md)
- [CVE 7 層監査プロトコル](../cve/seven-layers.md)
- [CVE 7 つの構成](../cve/seven-configurations.md)
- [CVE 3 軸閉包](../cve/three-axes.md)
- [表現の衛生規律 — `FixpointClass` 深掘り](../cve/articulation-hygiene.md)
- [アーキテクチャ改訂クロニクル](../cve/architectural-revisions.md)
- [監査プロトコル — V 軸検証ラダー](../audit-protocol.md)
- [自己適用](../self-application.md)
- [クロスサイドピンテスト](../cross-side-pin.md)
