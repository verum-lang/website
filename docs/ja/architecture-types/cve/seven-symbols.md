---
sidebar_position: 4
title: "CVE — 7 つの標準シンボル"
description: "あらゆる Verum 成果物を分類する 7 グリフ分類法：[T] [D] [C] [P] [H] [I] [✗]。"
slug: "/ja/docs/architecture-types/cve/seven-symbols"
locale: "ja"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — 7 つの標準シンボル {#cve-seven-canonical-symbols}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definition（7 つのグリフはここで定義され、下流の箇所はこの定義を使用します）。クロスサイド・ピン：`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_lifecycle_variants_aligned`。

すべての Verum 成果物は、7 つの標準 CVE ステータスのうち厳密に 1 つを保持し、コンパクトなグリフとして表面化されます。これらのグリフは、監査レポート、[`Lifecycle`](../primitives/lifecycle.md) ATS-V プリミティブ、およびコンパイラ・リンタ・LSP が出力する診断メッセージ全体で使用されます。

この 7 つは、[CVE 真理値表](./seven-configurations.md)の*すべての*生産的セルを網羅しています。表に示されていない構成が省略されているわけではありません — それらは暫定的であるか、実際には到達不能なのです（「検証可能だが構成的でない」という主張は安定ではありません）。

## 1. 分類法の一覧 {#1-the-taxonomy-at-a-glance}

| グリフ | バリアント名 | C | V | E | 一行要約 |
|---|---|---|---|---|---|
| `[T]` | Theorem（定理） | あり（present） | あり（present） | あり（present） | 完全閉包 — 証明済み、実行可能、最強の主張。 |
| `[D]` | Definition（定義） | あり（present） | 自明（trivial） | あり（present） | 取り決めによって定められた境界；証明すべきものはない。 |
| `[C]` | Conditional（条件付き） | 条件付き（cond.） | 条件付き（cond.） | 条件付き（cond.） | 列挙された仮定のもとで証明済み。 |
| `[P]` | Postulate（要請） | あり（present） | 外部（external） | あり（present） | 外部引用を通じて受け入れられる。 |
| `[H]` | Hypothesis（仮説） | 部分的（partial） | なし（absent） | なし（absent） | 思弁的、成熟計画を伴う。 |
| `[I]` | Interpretation（解釈） | なし（absent） | なし（absent） | なし（absent） | 記述的のみ；暫定ステータス。 |
| `[✗]` | Retracted（撤回） | 該当なし（n/a） | 該当なし（n/a） | 該当なし（n/a） | 取り下げ済み；記録は負の例として保持。 |

これとは別にレガシーステータス — `Obsolete`（`lifecycle_cve_glyph` によって `"O"` と表現） — が「非推奨、削除予定」を表すために維持されています。これは `[✗]` Retracted よりも*緩やか*であり、成果物はまだ機能するものの置き換えが予定されています。新しいコードでは意図的な取り下げに対して `[✗]` を優先すべきです。

### 1.1. E（実行可能性）の 3 つの意味 {#three-senses-of-e}

CVE-E 軸は、「実行可能（executable）」という語の運用上異なる 3 つの意味を明確に区別します — 標準的な曖昧性解消については [three-axes §3.0](./three-axes.md#three-senses) を参照してください。

| 意味 | 内容 | E 軸の標準か？ |
|---|---|---|
| **構造的準備完了（Structural readiness）** | 成果物が適切な環境にデプロイ可能な動作表現を許容する | はい — これこそが E 軸である |
| **現在の実行（Current execution）** | 成果物が現在本番環境で稼働している | より強い条件 — L0 の成熟度を特徴づけるものであり、E 軸ではない |
| **事後クロニクル（Post-factum chronicle）** | 過去の実行の蓄積された履歴 | §15 反脆弱性クロニクルの材料であり、E 軸ではない |

Verum 側の `ExecutabilitySense` 列挙型（`core.architecture.types.ExecutabilitySense`）はこの 3 つすべてを公開しています。健全性ピン `executability_sense_canonical_unique`（`core/architecture/types.vr`）は、そのうちの厳密に 1 つ（`StructuralReadiness`）が CVE-E をアンカーすることを強制します。これらの意味を混同することはレジスタ衝突であり、静かな監査クロニクル欠陥（監査では「実行可能」と読めるが成果物がデプロイ不可能である、あるいはその逆）を生み出します。

7 シンボル分類法は、**構造的準備完了の意味**で E を扱います。すなわち、`[T]` Theorem は、成果物が単に「今日動いている」あるいは「昨日動いた」のではなく、デプロイ可能であることを要求します。

## 2. Lifecycle 半順序（poset） {#2-the-lifecycle-poset}

7 つのシンボル（およびレガシーの `Plan` と `Obsolete`）は `rank` のもとで半順序を形成します。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) アンチパターンは、この順序を使用して、高ランクの成果物から厳密に低ランクの被引用成果物へ向かう引用を拒否します。

```text
  rank 6  [T] Theorem ─────────────────────────────────────┐
                                                            │
  rank 5  [D] Definition ── [C] Conditional ── (peers)     │
                                                            │
  rank 4  [P] Postulate                                    │
                                                            │
  rank 3  Plan (ATS-V legacy — committed but not built)    │
                                                            │
  rank 2  [H] Hypothesis                                   │
                                                            │
  rank 1  [I] Interpretation                               │
                                                            │
  rank 0  [✗] Retracted ── [O] Obsolete ── (peers)         │
                                                            │
   ↑ a high-rank artefact MAY cite a high-rank artefact ───┘
   ↓ a high-rank artefact MUST NOT cite a low-rank artefact
```

この半順序は全順序ではありません — `[D]` と `[C]` は同順位（ランク 5）であり、`[✗]` と `[O]` は同順位（ランク 0）です。この半順序はインポート、`mount`、および `composes_with` エッジを越えて保存されます。`[T]` cog が `[H]` cog を引用すると、引用元の cog 名、引用先の cog 名、およびランク差を伴うコンパイル時 `LifecycleRegression` 診断が生成されます。

## 3. グリフごとの仕様 {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Theorem — 完全な CVE 閉包 {#3-1-t-theorem-full-cve-closure}

**バリアント：** `Lifecycle.Theorem(since)`

**CVE：** C ∧ V ∧ E — 3 つの軸すべてが正。

**コンストラクタ：** 明示的、計算可能、第一級。
**検査：** アルゴリズム的、有界、カーネル検査可能。
**実行可能性：** 実行時検証へのフォールバックなしに実行可能コードへ抽出される。

**使用場面：** 成果物が完全に証明され、その証明が信頼カーネルによって再検査され、実行時の振る舞いが仕様と一致する場合。Verum が行い得る最強の主張です。`Theorem` cog は他のどのライフサイクルから引用されてもよく（*may*）、任意のターゲットへ抽出でき、「安全性重要（safety-critical）」のラベル付けに適した唯一のライフサイクルです。

**実例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

`@verify(certified)` デコレーションは、交差検証された検証エンジンによって事後条件を解消（discharge）し、証明証明書をエクスポートして、カーネルを通じて再検査します。`Lifecycle.Theorem("v1.0")` アノテーション（AT-2 / `AP-010` に準拠する必須の CVE 閉包フィールドと合わせて）は、この事実をアーキテクチャ層に固定します。

### 3.2 `[D]` Definition — 取り決めによる境界 {#3-2-d-definition-boundary-by-fiat}

**バリアント：** `Lifecycle.Definition`

**CVE：** C ∧ trivial ∧ E — コンストラクタあり、検査は自明（定義には検証すべき内容がない）、自明な意味で実行可能（定義は自分自身へ簡約される）。

**使用場面：** 成果物が*境界*を確立する場合 — 型宣言、ケイパビリティ・オントロジーのエントリ、基礎定数など。証明すべき定理はなく、定義そのものが内容です。

**実例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` は、このコードベースにおいてデータベース URL であるとは何を意味するかを定義しています。定義自体について証明すべき定理はありません。`DatabaseUrl` を生成する下流のコードはこの篩（refinement）を満たさなければなりませんが、定義の CVE ステータスは `[D]` です。

### 3.3 `[C]` Conditional — 仮定のもとで証明済み {#3-3-c-conditional-proven-under-hypotheses}

**バリアント：** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE：** C ∧ V ∧ E — *列挙された条件に相対的に*。条件の外側では成果物は未定義であり、内側では `[T]` Theorem として読まれます。

**使用場面：** 証明が、成果物自身では解消（discharge）しない仮定 — 典型的にはケイパビリティ制限、環境不変条件、または外部の健全性主張 — に依存している場合。下流の監査人が呼び出し箇所で条件を検証できるよう、条件は逐語的に列挙されます。

**実例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

この関数の正当性は、`fs.realpath` が正規化されたパスを返すことを条件としています — これは周囲の OS がプログラムに対して負う性質です。監査人は外部でこれらの条件を検証します。成果物自体は `[C]` です。

### 3.4 `[P]` Postulate — 引用を通じて受け入れられる {#3-4-p-postulate-accepted-via-citation}

**バリアント：** `Lifecycle.Postulate(citation: Text)`

**CVE：** C ∧ external ∧ E — コンストラクタあり、検査は外部の信頼基盤へ委譲、実行可能。

**使用場面：** 成果物が内部証明*なし*に、査読付き論文、公開された証明コーパス、カーネル解消公理などの外部引用の力によって受け入れられる場合。引用は必須であり、機械可読です。

**実例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

この cog は、その内容がカーネルの `K-Universe-Ascent` 規則に基づいており、その規則自体が信頼基盤によって受け入れられていることを宣言します。なお、`@framework(...)` は（`module` ヘッダ自体ではなく）モジュール内の `axiom` / `theorem` / `lemma` / `corollary` 宣言に付与されるため、`verum audit --framework-axioms` は引用された各項目を列挙します。

### 3.5 `[H]` Hypothesis — 計画を伴う思弁的状態 {#3-5-h-hypothesis-speculative-with-a-plan}

**バリアント：** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE：** C-部分的 ∧ V-なし ∧ E-なし — 定式化は存在し得ますが、検査も実行可能な形式もありません。

**使用場面：** 成果物がチームの立てている*賭け（bet）*である場合 — 定式化され、信頼度（`Low` / `Medium` / `High`）が段階付けられていますが、証明も実装もされていません。`[H]` 成果物は成熟計画と対になります。カーネルカタログでは、計画のない仮説は [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) をトリガーします。（現在のパーサ／コンパイラパスでは、`@plan(...)` はまだ `DiagnosticContext.has_plan_attribute` に配線されていないため、現在 `AP-034` はすべての `Lifecycle.Hypothesis` cog に対して発火します。また `parse_lifecycle` は `Hypothesis(...)` を `ConfidenceLevel.Medium` に、`Conditional(...)` を空の条件リストに、`Retracted(...)` を `replacement: Maybe.None` にそれぞれ正規化します。）

**実例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

この cog は活発な設計段階にあります。本番コードはこれを引用してはなりません（MUST NOT）。`[T]` Theorem（ランク 6）またはそれより上位ランクの任意の cog から `[H]`（ランク 2）を引用すると `AP-009 LifecycleRegression` が発火します（またマルチホップの連鎖は `AP-024 TransitiveLifecycleRegression` を発火します）。

### 3.6 `[I]` Interpretation — 記述的のみ {#3-6-i-interpretation-descriptive-only}

**バリアント：** `Lifecycle.Interpretation(reason: Text)`

**CVE：** C-なし ∧ V-なし ∧ E-なし — 3 つの軸のいずれも存在しません。成果物は記述的な散文として*のみ*存在します。

**使用場面：** *暫定的* — 成果物は書き留められていますが、まだより上位のステータスのいずれにも再分節化されていません。成熟したコーパスに含まれる `[I]` エントリはゼロでなければなりません（MUST）。[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) は、`strict: true` モードまたは成熟したコーパス内部で宣言された cog 上のあらゆる `[I]` アノテーションにフラグを立てます。この診断は、著者にアップグレード（計画を伴う `[H]`、条件を伴う `[C]`、あるいはそれ以上）かアノテーションの削除のいずれかを強制します。

**このステータスがそもそも存在する理由：** 初期のアーキテクチャ探索段階では、C/V/E の仕組みが実現される前に一部の成果物が書き留められます。「todo」ではなく `[I]` というステータスを名付けることで、チームは明示的に成熟させるか明示的に撤回するかのいずれかを強制されます — `[I]` から「本番稼働中」への静かな道筋は存在しません。

### 3.7 `[✗]` Retracted — 取り下げ済み {#37-retracted--withdrawn}

**バリアント：** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE：** 該当なし — 成果物は取り下げられました。

**使用場面：** 以前宣言された成果物が反駁された、非推奨になった、あるいは置き換えられた場合。記録は監査クロニクルに*負の例（negative example）*として保存されますが、アクティブな cog が `[✗]` を引用することはできません。

`[✗]` アノテーションは以下を保持しなければなりません（MUST）：

1. `reason` — なぜ撤回されたのか？（反駁、置き換え、スコープ除外など）
2. オプションの `replacement` — それを置き換える成果物の標準名（存在する場合）。

アクティブなライフサイクルから `[✗]` cog を引用するとコンパイル時エラーが発生します（[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)）。

## 4. レガシーな `Plan` と `Obsolete` バリアント {#4-the-legacy-plan-and-obsolete-variants}

後方互換性のために、さらに 2 つの `Lifecycle` バリアントが存在します。

- **`Plan(target_completion: Text)`** — 「コミット済みだが未実装」を表す ATS-V レガシーバリアント。`[P]` Postulate とは区別されます。`lifecycle_cve_glyph` はリテラル `"Plan"`（7 シンボルアルファベットの外側）を返します。新しいコードでは、`[H]` Hypothesis（成熟計画を伴うもの。なお `@plan(...)` はまだ `has_plan_attribute` に配線されていません）、またはスタブ実装を伴う `[D]` Definition を優先すべきです（SHOULD）。
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — 「非推奨、削除予定」を表すレガシーバリアント（`lifecycle_cve_glyph` によって `"O"` と表現；カーネル側フィールドは `deprecation_reason`）。`[✗]` Retracted とは区別されます：成果物はまだ機能しますが、置き換えられることが想定されています。歴史的な成果物はこのバリアントを保持しますが、新しい非推奨化では `[✗]` を優先すべきです。

7 つの標準グリフが*主要な*分類法であり、レガシーバリアントは移行のために存在します。

## 5. 各サーフェスにおけるグリフの表現 {#5-glyph-rendering-across-surfaces}

| サーフェス | `[T]` Theorem の表現 |
|---|---|
| ソースコード（Verum） | `Lifecycle.Theorem("v1.0")` |
| 診断メッセージ | `[T]` |
| カーネル `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`、`cve_glyph = "T"`、`rank = 6` |
| 監査コーパス JSON（`--arch-corpus`） | `"lifecycle_tag": "theorem"` |
| LSP ホバー（`verum_lsp/src/hover.rs`） | 未レンダリング（LSP ホバーは現在、アイテムの型やドキュメントを表示し、`@arch_module` / `Lifecycle` グリフは表示しません） |

`verum export` は `typed-ir` と `owl2-fs` のみをサポートしており、外部証明支援系への定理エクスポート（`coq`、`lean`、`agda`、`dedukti`、`metamath`）は終了コード `106` でフェイルクローズで拒否されます（抽象カーネル規則スキーマカタログのみが `verum audit --kernel-soundness` によって別途出力されます）。

これらの表現はバージョン間で安定しています。標準グリフトークンは `"T"`、`"D"`、`"C"`、`"P"`、`"H"`、`"I"`、`"✗"`（Unicode ballot X、U+2717）であり、さらにレガシーの `Obsolete` には `"O"`、レガシーの `Plan` には `"Plan"` が使われます。

## 6. cog の CVE グリフへのプログラム的アクセス {#6-programmatic-access-to-a-cog-s-cve-glyph}

**Rust カーネル側**では、`verum_kernel::arch::Lifecycle` が `.cve_glyph() -> &'static str`、`.tag() -> &'static str`、および `.rank() -> u8` を公開しています（いずれも `verum_kernel::arch::Lifecycle::meta()` に対する薄い射影です）。

**Verum 標準ライブラリ側**では、`core.architecture.types` が `ModuleShape.lifecycle` に対する対応する純粋データ関数 `lifecycle_cve_glyph`、`lifecycle_tag`、および `lifecycle_rank` を公開しています。

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

ツール群および Verum 側のコンシューマは、バリアント名からグリフを再導出するのではなく、これらの標準アクセサを呼び出すべきです。`Lifecycle` 型の完全な宣言とヘルパーロスターについては [`core.architecture.types.Lifecycle`](../primitives/lifecycle.md) を参照してください。

## 7. 相互参照 {#7-cross-references}

[three-axes §5](./three-axes.md#5-cross-references) で導入された規約による関係マーカー：

- *frame:* [3 つの軸](./three-axes.md) — その組み合わせがこれら 7 つのグリフを生み出す直交する C/V/E 軸。
- *frame:* [7 つの構成](./seven-configurations.md) — 各グリフの背後にある真理値表の意味論。
- *refinement:* [7 つの層](./seven-layers.md) — 対象 / 証明 / 手法 / 基盤 / 形状 / 伝達 / フレームにわたる CVE フレームの階層的適用。
- *refinement:* [分節衛生](./articulation-hygiene.md) — 自己適用における CVE-L6 レジスタ禁止則。
- *operationalisation:* [primitives/lifecycle](../primitives/lifecycle.md) — これらのグリフを保持する ATS-V `Lifecycle` プリミティブ。
- *operationalisation:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) および [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) — ライフサイクル順序を消費するアンチパターン。
