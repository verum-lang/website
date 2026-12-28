---
sidebar_position: 5
title: "Lifecycle — CVE 7 シンボル分類体系"
description: "Verum がすべてのアーキテクチャ成果物の成熟度をどのようにコード化するか：7 つの正準 CVE グリフにマッピングされた 9 つのバリアント。"
slug: "/ja/docs/architecture-types/primitives/lifecycle"
locale: "ja"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — CVE 7 シンボル分類体系 {#lifecycle-cve-7-symbol-taxonomy}

すべての Verum cog は自身の `ModuleShape.lifecycle`（カーネル側の `Shape.lifecycle`） — すなわち [CVE 7 シンボル分類体系](../cve/seven-symbols.md)におけるその成果物の位置付け — を宣言します。この宣言は監査機構、リンター、コンパイラのアンチパターンカタログ、および開発者向けビューと監査者向けビューの両方を描画するデュアルオーディエンスサーフェスによって読み取られます。

本ページは運用リファレンスです。7 つのシンボルの背後にある概念的背景については [CVE — 構成的 / 検証可能 / 実行可能](../cve/overview.md) を、正準グリフ表については [CVE — 7 つの正準シンボル](../cve/seven-symbols.md) を参照してください。本ページは両者を前提としています。

## 1. Lifecycle バリアント {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

9 つのバリアントがあり、そのうち 7 つが正準 CVE グリフに対応し、2 つ（`Plan` と `Obsolete`）は後方互換性のために残された ATS-V レガシーバリアントです。

| バリアント | CVE グリフ（`lifecycle_cve_glyph`） | タグ（`lifecycle_tag`） | ランク（`lifecycle_rank`） | 成熟コーパスでの許容性 |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]`（`"T"`） | `"theorem"` | 6 | 可（完全な CVE 閉包が必須） |
| `Definition` | `[D]`（`"D"`） | `"definition"` | 5 | 可 |
| `Conditional(conditions)` | `[C]`（`"C"`） | `"conditional"` | 5 | 可 |
| `Postulate(citation)` | `[P]`（`"P"`） | `"postulate"` | 4 | 可 |
| `Plan(target_completion)` | `"Plan"`（レガシー） | `"plan"` | 3 | 未注釈時のレガシーデフォルト |
| `Hypothesis(confidence)` | `[H]`（`"H"`） | `"hypothesis"` | 2 | カーネルでは `@plan(...)` が必須（`AP-034`、現在はコンパイラ／CLI で無条件に発火） |
| `Interpretation(reason)` | `[I]`（`"I"`） | `"interpretation"` | 1 | 不可 — `strict: true` で禁止（`AP-035`、コーパスフラグ未接続） |
| `Retracted(reason, repl)` | `[✗]`（`"✗"`） | `"retracted"` | 0 | 不可 — 引用すると `AP-033` |
| `Obsolete(reason, repl)` | `[O]`（`"O"`、レガシー） | `"obsolete"` | 0 | 不可 — 削除前に置換が必要 |

## 2. 宣言箇所 {#2-declaration-sites}

cog は Lifecycle を 1 回、`module …;` 文に付与する `@arch_module(...)` 属性の中で宣言します。

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

ここから 2 つの系が導かれます。

1. **cog ごとに 1 つの Lifecycle。** Lifecycle はモジュールレベルの主張であり、関数単位の属性ではありません。関数レベルの検証粒度は `@verify(strategy)`（検証ラダー）によって表現します。（`verum_kernel::arch_parse::parse_lifecycle` では現在、`Hypothesis(...)` は `ConfidenceLevel.Medium` に正規化され、`Conditional(...)` は条件リストが空に正規化され、`Retracted(...)` は `replacement` が `Maybe.None` に正規化されます。また、`@plan(...)` はまだ `DiagnosticContext.has_plan_attribute` にパースされません。）
2. **デフォルトと厳格性。** `@arch_module(...)` で `lifecycle` が省略された場合、`shape_default_for_unannotated()` はデフォルトで `Lifecycle.Plan("unspecified")` を設定します。`strict: true` が設定されている場合、パーサは完全な CVE 閉包（`cve_closure` または 3 つのフラットフィールド `cve_closure_*`）を要求し、`AP-035` が `Lifecycle.Interpretation` を拒否し、`AP-037` が `declarations.purpose` を要求し、さらに `Lifecycle.Theorem(...)` に対しては `AP-038` が `declarations.substrate` を要求します。

## 3. Lifecycle の順序と引用規律 {#3-lifecycle-ordering-and-citation-discipline}

`Lifecycle` 上の半順序（poset）はアーキテクチャ検査器において*不可欠な（load-bearing）*役割を果たします。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) はすべての直接引用に対して単一の厳格なランク不等式を強制します。

> ランク `R` の Lifecycle を持つ cog は、ランク `≥ R` の Lifecycle を持つ cog のみを引用できる（`citing.lifecycle.rank() > cited.lifecycle.rank()` のときに違反が発火する）。

ランクの順序は次のとおりです。

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

ランク半順序の帰結：

- `[T]` `Theorem` cog（ランク 6）は `[T]` cog（ランク 6）を引用できます。厳密に低いランクの cog（ランク 5 の `[D]`/`[C]`、ランク 4 の `[P]`、ランク 2 の `[H]` など）を引用すると `AP-009` が発火します。
- `[D]` `Definition` または `[C]` `Conditional` cog（ランク 5）は `[T]`（6）、`[D]`（5）、または `[C]`（5）を引用できますが、`[P]`（4）、`Plan`（3）、`[H]`（2）、`[I]`（1）、または `[✗]`/`[O]`（0）は引用できません。
- `[P]` `Postulate` cog（ランク 4）はランク `≥ 4` を引用でき、以下半順序に沿って同様です。

よくある落とし穴として*推移的（transitive）*ライフサイクル退行があります。cog `A`（ランク 6）が cog `B`（ランク 6）を引用し、さらに `B` が cog `C`（ランク 2 の `[H]`）を引用している場合です。直接の辺 `A → B` は `AP-009` を満たしますが、2 ホップの連鎖 `A → B → C` は `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` を通じて [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) を発火させます。

## 4. バリアント別運用ガイド {#4-variant-by-variant-operational-guide}

各バリアントには、*いつ使うか*、*どの追加属性を付けるか*、*どのように成熟させるか*についての推奨規律があります。

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**使用時期：** cog が完全に証明され、その検証主張が宣言された `VerifyStrategy` で証明履行され、3 つの CVE 軸（Constructive、Verifiable、Executable）すべてが閉じているとき。

**併用属性：** 公開関数に `@verify(certified)`（または別の強力な戦略）、完全な `cve_closure`（レコード記法 `cve_closure: CveClosure { ... }` またはフラットフィールド `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`）、および任意で引用する外部結果のための `@framework(...)` マーカー。**厳格モード**では、cog はさらに以下を宣言しなければなりません。

- `declarations.purpose: Maybe.Some(Purpose { ... })` — 監査を境界付ける宣言された閾値（[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)）。
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` — 認知基質の開示（[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)）。
- `declarations.anchoring: Maybe.Some(...)` — `Foundation` が 6 つの CHL ドメインプロファイル `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` の**外**にある場合に必須（[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)）。

**E 軸の意味。** `[T]` Theorem は、[CVE 3 つの軸 §3.0](../cve/three-axes.md#three-senses) に従い、**`StructuralReadiness`** の意味での E を要求します。「現在本番で稼働中」（`CurrentExecution`）と「過去に実行された」（`PostFactumChronicle`）は異なる概念であり、これらを構造的準備完了と混同することはレジスタ衝突となります。

**強制。** 完全に閉じた CVE 三つ組なしに `Lifecycle.Theorem(...)` を宣言すると、**`strict` フラグに関わらず** `verum_kernel::arch_anti_pattern` において `Error` 重大度で [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) が発火します（AT-2 閉包 `check_theorem_cve_required_v`）。`CveIncomplete` は未履行義務（`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`）として分類されるため、通常のコンパイルでは証明負債が依存先に連鎖しないよう `ATS-V-AP-010` を伴う警告として表面化させ、一方で `verum arch check --strict` および `verum audit` はこれを失敗エラーとして扱います（また `strict: true` ではパース時に 3 つの CVE フィールドすべてが必須となります）。標準ライブラリ自身のヘッダがデフォルトで `Lifecycle.Definition` になっているのはこのためです。定理を主張せずに自身のサーフェスを定義するモジュールはその旨を率直に示し、CVE 閉包が整った段階でともに `Theorem` へ昇格します。

**成熟パス：** なし — `[T]` は終端ステータスです。`[T]` を*撤回*するには、`Lifecycle.Retracted(reason, Maybe.Some(replacement))` へ遷移します。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**使用時期：** cog が*境界（boundary）* — 型、ケイパビリティ存在論エントリ、設定定数 — を確立するとき。証明すべき定理はなく、定義そのものが内容となります。

**併用属性：** プロトコル導出用の `@derive(...)`、FFI 関連レコード用の `@repr(C)`。

**成熟パス：** なし — `Definition` は終端です。境界に形式的証明履行を必要とする定理が加わった場合、完全な CVE 閉包とともに `Conditional` または `Theorem` へ昇格します。

**例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**使用時期：** cog が*列挙された仮定の下で*証明されているとき。それらの仮定の外側では、cog の主張は適用されません。証明が外部の不変条件（OS の保証、ハードウェアの振る舞い、または明示的なプロトコル事前条件）に依拠している場合に有用です。

**併用属性：** 条件付き性質を証明履行する関数に `@verify(formal)`（またはそれ以上）。

**成熟パス：** 条件を証明履行する（`[T]` へ移行する）か、条件を満たせない場合は `[H]` へ降格します。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(注: `parse_lifecycle` は現在 `Lifecycle.Conditional(...)` を受理し、パースされた `Shape` には空の条件リストを格納します。)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**使用時期：** cog が内部証明*なしに*、外部の出典（査読付き論文、公開済み証明コーパス、またはカーネル証明履行公理）の強度に基づいて受け入れられるとき。

**併用属性：** `verum audit --framework-axioms` および `verum audit --arch-discharges` で列挙できるよう、公準化された公理に `@framework(name, "citation")` または `@kernel_discharge("...")` を付与します。

**成熟パス：** 通常は終端です。公準を内部化する（外部信頼を内部証明に置き換える）には、`[C]` または `[T]` へ昇格させてフレームワーク公理出典を削除します。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(レガシー)* {#4-5-plan-targetcompletion-text-legacy}

**使用時期：** コミット済みの作業であるが、まだ実装されていないとき。`[P]` Postulate（外部出典の裏付けを持つ）とは異なります。また、`shape_default_for_unannotated()` のデフォルト `lifecycle`（`Lifecycle.Plan("unspecified")`）としても使用されます。

**残されている理由。** 既存の `@arch_module(lifecycle: Lifecycle.Plan(...))` 宣言は後方互換性のために引き続きサポートされています。

**置換指針。** 新規コードでは、未形式化の意図に対しては `Lifecycle.Hypothesis(ConfidenceLevel.Medium)` と明示的な成熟計画（`@plan(...)` はまだ `DiagnosticContext.has_plan_attribute` に接続されていない点に留意）の組み合わせを、出典付き仮定には `Postulate` を、条件付き証明には `Conditional` を優先して使用してください。

**監査上の扱い。** `Plan` はランク `3`（ランク 2 の `Hypothesis` より高く、ランク 4 の `Postulate` より低い）およびタグ `"plan"` / グリフ `"Plan"` を持ちます。それ自体でエラーを発火させることはありませんが、上位ランクの cog（`Theorem`、`Definition`、`Conditional`、`Postulate`）は `AP-009 LifecycleRegression` を発火させずに `Plan` cog を引用することはできません。

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**使用時期：** まだ証明もテストもない推測または設計段階にあるとき。カーネル述語 `check_hypothesis_without_maturation_plan` では、`ctx.has_plan_attribute` を持たない `[H]` cog に対して [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) が発火します（厳格モードでは `Error`、ソフトモードでは `Warning`）。現行のコンパイラおよび CLI パスでは、`@plan(...)` はまだ `has_plan_attribute` にパースされないため、すべての `Lifecycle.Hypothesis` cog で `AP-034` が発火します（また `parse_lifecycle` はパースされた確信度レベルを `ConfidenceLevel.Medium` に正規化します）。

**併用属性：** `@plan(target: "...", milestones: [...])`（`has_plan_attribute` に接続されるまでのドキュメント上の規約）。

**成熟パス：** cog が成熟するにつれ、以下のいずれかへ遷移します。

- 明示的な仮説の下で証明が成立した時点で `Conditional(...)`、
- 完全な CVE 閉包とともに無条件の証明が成立した時点で `Theorem(...)`、または
- 仮説が放棄または反証された場合は `Retracted(...)`。

**例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**使用時期：** 3 つの CVE 軸すべてが不在であり、成熟計画も伴わずに cog が書き下されたとき。*過渡的な用途のみ*です。成熟したコーパスには `[I]` エントリがゼロでなければなりません — すべての Interpretation は出荷前により高いステータスへ成熟するか削除されなければなりません。

`strict: true` モード（またはカーネル検査で `ctx.in_mature_corpus` が設定されている場合 — `phase_ats_v` と `verum audit --arch-corpus` は現在 `in_mature_corpus` を `false` のままにするため、コンパイラ／CLI パスでは `strict: true` のみがトリガとなります）で `Lifecycle.Interpretation(...)` を宣言すると [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`Error`）が発火し、`lifecycle_is_mature_corpus_forbidden` は `Interpretation` に対してのみ `true` を返します。

**成熟パス：** 証明する（`→ [T]` / `[C]`）、計画を付けて降格する（`→ [H]` + `@plan(...)`）、または削除する。

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**使用時期：** 成果物が意図的に撤回されたとき — 反証された、非推奨になった、あるいはスコープから除外されたとき。記録は監査クロニクルにおける*負の例（negative example）*として保存されます。

撤回されていない任意のライフサイクルから `[✗]` cog を引用すると、引用元の cog のランクに関わらず `Error` 重大度で [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) が発火します（クロニクル上の連結のため、`[✗]` cog が別の `[✗]` cog を引用することは許可されます）。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(注: `parse_lifecycle` は現在、第 1 文字列引数を `reason` として取得し、`replacement` には `Maybe.None` を設定します。)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(レガシー)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**使用時期：** 非推奨となり削除が予定されているとき。`[✗]` Retracted より緩やかであり、呼び出し元の移行中は成果物が引き続き機能し、引用しても `AP-033` は発火しません（ただし上位ランクの cog がランク 0 の `Obsolete` cog を引用すると、引き続き `AP-009 LifecycleRegression` が発火します）。

**置換指針。** 新規コードでは、明示的な撤回には `Lifecycle.Retracted(reason, Maybe.Some(replacement))` を、`[D]` 境界モジュールには `Lifecycle.Definition` を優先して使用してください。

## 5. コンパイル時検査のまとめ {#5-compile-time-checks-summary}

アーキテクチャ型検査器は、`verum_kernel::arch_anti_pattern` および `verum_kernel::arch_parse` において以下の Lifecycle 関連検査を強制します。

| 検査内容 | コード / エラー | 発火タイミング |
|-------|--------------|---------------|
| 引用元の cog が引用先より厳密に高いランクを持つ | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)（`ATS-V-AP-009`） | 直接引用時 |
| 推移的連鎖（`depth ≥ 2`）がより低ランクの cog に到達する | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)（`ATS-V-AP-024`） | 推移的ピア走査時 |
| 完全な CVE 閉包を欠く `Lifecycle.Theorem(...)`（または CVE 軸が欠落した `strict: true`） | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)（`ATS-V-AP-010`）/ `ArchParseError.MissingRequired` | 宣言 / arch-check 時 |
| アクティブな cog が `[✗]` `Retracted` cog を引用する | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)（`ATS-V-AP-033`） | 直接引用時 |
| `has_plan_attribute` のない `[H]` `Hypothesis` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)（`ATS-V-AP-034`） | 宣言箇所（`@plan` 未接続のため、現在はすべての `Hypothesis` cog で発火） |
| `strict: true`（またはカーネルの `in_mature_corpus`）内の `[I]` `Interpretation` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`ATS-V-AP-035`） | 宣言箇所（コンパイラ／CLI では `strict: true`） |
| `declarations.substrate` のない厳格 `[T]` `Theorem` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)（`ATS-V-AP-038`） | 宣言箇所 |
| `declarations.anchoring` のない非 CHL 基盤下の `[T]` `Theorem` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（`ATS-V-AP-039`） | 宣言箇所 |

これらはすべてコンパイル時または監査時に静的に実行され、実行時オーバーヘッドはゼロです。

## 6. 監査時の列挙 {#6-audit-time-enumeration}

`verum audit --arch-corpus` は注釈付きのすべての cog を走査し、コーパス全体にわたって 46 個のアンチパターン検査すべてを実行し、cog ごとの表を出力した上で、`target/audit-reports/arch-corpus.json`（各 cog の `lifecycle_tag`、`foundation`、`stratum`、`mount_count`、および `violations` を記録）を書き出します。

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

下流のアーカイブやライフサイクル分布クエリ向けに構造化 JSON ペイロードを標準出力へ直接出力するには、`--format json` を指定します。

## 7. プログラムからのアクセス {#7-programmatic-access}

両側で [`cross-side-pin`](../cross-side-pin.md) によって固定された整合済み純粋データアクセサが公開されています。

**Verum 側（`core.architecture.types`）：**

- `lifecycle_tag(lc: Lifecycle) -> Text` — 単一トークンのタグ（`"theorem"`、`"definition"`、`"conditional"`、`"postulate"`、`"plan"`、`"hypothesis"`、`"interpretation"`、`"retracted"`、`"obsolete"`）。
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — 正準グリフ（`"T"`、`"D"`、`"C"`、`"P"`、`"Plan"`、`"H"`、`"I"`、`"✗"`、`"O"`）。
- `lifecycle_rank(lc: Lifecycle) -> Int` — `AP-009` と `AP-024` で使用される整数ランク `0..=6`。
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` — `Interpretation(_)` のときに限り `true`。

**カーネル側（`verum_kernel::arch::Lifecycle`）：**

- `lifecycle.meta() -> LifecycleMeta` — `{ tag, cve_glyph, rank }` を返す単一の信頼源。
- `lifecycle.tag()`、`lifecycle.cve_glyph()`、`lifecycle.rank()`、および `lifecycle.is_mature_corpus_forbidden()` — `meta()` 上の射影。

## 8. 相互参照 {#8-cross-references}

- [CVE 概要](../cve/overview.md) — 普遍的な正当性フレーム。
- [CVE — 7 つの正準シンボル](../cve/seven-symbols.md) — グリフリファレンス。
- [CVE — 7 つの層](../cve/seven-layers.md) — CVE の階層適用における Lifecycle の位置付け。
- [Shape](./shape.md) — Lifecycle を 1 つのフィールドとして含む集約担い手。
- [アンチパターン AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [アンチパターン AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [アンチパターン AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [アンチパターン AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [アンチパターン AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [アンチパターン AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
