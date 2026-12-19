---
sidebar_position: 5
title: "Lifecycle — CVE 7 シンボル分類体系"
description: "Verum がすべてのアーキテクチャアーティファクトの成熟度をどのようにコード化するか：7 つの標準 CVE グリフにマッピングされた 9 つのバリアント。"
slug: "/ja/docs/architecture-types/primitives/lifecycle"
locale: "ja"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — CVE 7 シンボル分類体系 {#lifecycle-cve-7-symbol-taxonomy}

すべての Verum cog は自身の `Shape.lifecycle` — すなわち [CVE 7 シンボル分類体系](../cve/seven-symbols.md)におけるそのアーティファクトの位置付け — を宣言します。この宣言は監査機構、リンター、コンパイラのアンチパターンカタログ、および開発者向けビューと監査者向けビューの両方を描画するデュアルオーディエンスサーフェスによって読み取られます。

本ページは運用リファレンスです。7 つのシンボルの背後にある概念的背景については [CVE — 構成的 / 検証可能 / 実行可能](../cve/overview.md) を、標準グリフ表については [CVE — 7 つの標準シンボル](../cve/seven-symbols.md) を参照してください。本ページは両者を前提としています。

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

9 つのバリアントがあり、そのうち 7 つが標準 CVE グリフ、2 つ（`Plan` と `Obsolete`）は後方互換性のために残された ATS-V レガシーバリアントです。

| バリアント | CVE グリフ | ランク | 成熟コーパスでの許容性 |
|---------|-----------|------|---------------------------|
| `Theorem(since)` | `[T]` | 6 | 可（yes） |
| `Definition` | `[D]` | 5 | 可（yes） |
| `Conditional(conditions)` | `[C]` | 5 | 可（yes） |
| `Postulate(citation)` | `[P]` | 4 | 可（yes） |
| `Plan(target_completion)` | (legacy) | 3 | 非推奨（discouraged） |
| `Hypothesis(confidence)` | `[H]` | 2 | `@plan(...)` 付きのみ可 |
| `Interpretation(reason)` | `[I]` | 1 | 不可 — strict モードでフラグ |
| `Retracted(reason, repl)` | `[✗]` | 0 | 不可 — 引用するとエラー |
| `Obsolete(reason, repl)` | (legacy) | 0 | 不可 — 削除前に置換が必要 |

## 2. 宣言箇所 {#2-declaration-sites}

cog は Lifecycle を厳密に 1 回、`module …;` 文に付与する `@arch_module(...)` 属性の中で宣言します。

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

ここから 2 つの系が導かれます。

1. **cog ごとに 1 つの Lifecycle。** Lifecycle は関数単位の属性ではありません。関数レベルの粒度は、`@verify(strategy)`（検証ラダー）や、そうでなければ成熟した cog 内の宣言をラップする `@plan(...)` / `@retracted(...)` マクロによって表現します。
2. **`strict: true` の cog では Lifecycle が必須。** `strict: true` を設定した cog は Lifecycle を宣言*しなければなりません*。デフォルト（`strict` が省略または `false` の場合）では、Lifecycle の欠落は `Lifecycle.Plan("unspecified")` として扱われます — これは初期開発に適した許容的なデフォルトです。

## 3. Lifecycle の順序と引用規律 {#3-lifecycle-ordering-and-citation-discipline}

Lifecycle 上の半順序（poset）は型システムにおいて*不可欠な（load-bearing）*役割を果たします。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) アンチパターンは次の単一の規則を強制します。

> ランク R の Lifecycle を持つ cog は、ランク ≥ R の Lifecycle を持つ cog のみを引用できる。

言い換えれば、`[T]` Theorem の cog は `[T]`、`[D]`、`[C]`、`[P]` の cog を引用できますが、`[H]`、`[I]`、`[✗]` の cog は引用*できません*。この規律により「成熟したアーティファクトは成熟したアーティファクトに依存する」ことが保証されます。`[H]` Hypothesis を引用する `[T]` cog は実質的に `[H]` 程度の強度しか持ちませんが、開発者はそれが `[T]` であると主張しているため、型検査器はこの不整合を拒否します。

よくある落とし穴として、*推移的（transitive）*ライフサイクル退行があります。`[T]` cog が `[D]` Definition cog をインポートし、その `[D]` cog 自身が `[H]` Hypothesis cog をインポートしている場合です。直接の関係は問題ありません（`[T] → [D]` で両者ともランク ≥ 5）が、推移的な連鎖を見ると `[T]` が最終的に `[H]` に依拠していることが明らかになります。[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) アンチパターンはインポートグラフを走査してこの連鎖にフラグを立てます。

## 4. バリアント別運用ガイド {#4-variant-by-variant-operational-guide}

各バリアントには、*いつ使うか*、*どの追加属性を付けるか*、*どのように成熟させるか*についての推奨規律があります。

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**使用時期：** cog が完全に証明され、すべての公開関数が `@verify(certified)`（またはそれ以上）を持ち、証明コーパスが信頼カーネルを通じて再検査済みであるとき。

**併用属性：** 各公開関数に `@verify(certified)`、必要に応じて引用された公理のための `@framework(...)` マーカー。**strict モード**では、cog はさらに以下を宣言しなければなりません（MUST）。

- `declarations.purpose: Some(Purpose { ... })` — 監査を境界付ける宣言された閾値（[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)）。
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` — 認知基質の開示（[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)）。
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` — `Foundation` が CHL ドメイン `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` の**外**にある場合にのみ必須（[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)）。

**E 軸の意味。** `[T]` Theorem は、[cve-architecture 仕様 §2.3.0](../cve/three-axes.md#three-senses) に従い、**`StructuralReadiness`** の意味での E を要求します。「現在本番で稼働中」と「過去に実行された」は近接していますが異なる概念であり、これらを混同することはレジスタ衝突（register collision）となります。

**強制。** 完全に閉じた CVE 三つ組なしに `Theorem(…)` を宣言すると、**`strict` フラグに関わらずコンパイルエラー**になります — `[T]` は無条件の CVE⁺ コミットメントであるため、[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) が Error 重大度で発火します。標準ライブラリ自身のヘッダがデフォルトで `Definition` になっているのはこのためです。自身のサーフェスを定義しつつ証明を主張しないモジュールはその旨を明示し、ステータスが名指しする証拠が揃った段階で初めて `Postulate` / `Conditional` / `Theorem` へと昇格します。

**成熟パス：** なし — `[T]` は終端ステータスです。`[T]` を*撤回*するには、`Retracted("reason", Some(replacement))` へ遷移します。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**使用時期：** cog が*境界（boundary）* — 型、ケーパビリティオントロジーのエントリ、設定定数 — を確立するとき。証明すべき定理はなく、定義そのものが内容となります。

**併用属性：** トレイト導出用の `@derive(...)`、FFI 関連レコード用の `@repr(C)`。

**成熟パス：** なし — `Definition` は終端です。境界に証明が必要になった場合（例：篩の充足可能性）、証明が追加された時点で cog は `Theorem` に昇格します。

**例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**使用時期：** cog が*列挙された仮定の下で*完全に証明されているとき。それらの仮定の外側では cog は未定義です。証明が外部の不変条件（OS の保証、ハードウェアの振る舞い、暗号標準）に依拠している場合に有用です。

**併用属性：** `@verify(formal)` が典型的です。`@condition(...)` マーカーで個々の条件を呼び出し箇所にピン留めできます。

**成熟パス：** 条件を解除する（`[T]` へ移行する）か、条件を満たせない場合は `[H]` へ降格します。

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

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**使用時期：** cog が内部証明*なしに*、外部の出典（査読付き論文、公開済み証明コーパス、またはカーネル解除公理）の強度に基づいて受け入れられるとき。

**併用属性：** `@framework(name, "citation")` または `@kernel_discharge` が必須です。監査ゲートがこれらを列挙します。

**成熟パス：** 通常は終端です。公理を「内部化」する（外部信頼を内部証明に置き換える）には、`[C]` または `[T]` に昇格させてフレームワーク引用を削除します。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(レガシー)* {#4-5-plan-targetcompletion-text-legacy}

**使用時期：** コミット済みの作業であるが、まだ実装されていないとき。`[P]` Postulate（出典の裏付けを持つ）とは異なります。

**残されている理由：** 既存コーパス内の cog がすでに `Plan(...)` ライフサイクルエントリを引用しており、このバリアントを削除するとそれらの引用が壊れるためです。`Plan` を `Hypothesis(...)` と `@plan(...)` 属性に統合する将来の RFC まで、レガシー形式として維持されています。

**置換指針：** 新規コードでは、同じ意図（「コミット済みだが未実装」）を標準の成熟ペアで表現する `Hypothesis(ConfidenceLevel.X)` + `@plan(target: "...", milestones: [...])` を優先して使用すべきです（SHOULD）。

**監査上の扱い：** エラーではなくリンター警告です。監査ゲートは監査バンドル出力内で `Plan(...)` 宣言を「legacy」としてフラグ付けしますが、リリースはブロックしません。文書化された移行計画を持つ cog 向けには、cog ごとの `@suppress("legacy_lifecycle")` オプトアウトが存在します。

**併用属性：** `@plan(target: "...", milestones: [...])`。

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**使用時期：** 仮説・検討段階。cog は設計中であり、実装も証明もテストもありません。成熟計画を伴わなければならず（MUST）、`@plan(...)` 属性のない仮説は [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) となります。

**併用属性：** `@plan(target: ..., milestones: [...])`。

**成熟パス：** cog が成熟するにつれ、以下のいずれかへ遷移します。

- 仮説の下で証明が存在するようになったら `Conditional(...)`、または
- 無条件に証明が存在するようになったら `Theorem(...)`、または
- 見込みが外れた場合は `Retracted(...)`。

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

**使用時期：** cog が書き起こされたものの、まだ実現も検査も抽出もされていないとき。*過渡的な用途のみ*です。成熟したコーパスには `[I]` エントリが 0 個でなければなりません — すべての Interpretation はコーパスが出荷される前に、より高いステータスへ成熟するか削除されなければなりません。

`strict: true` モードでは、`Interpretation` アノテーションは [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) となります。

**成熟パス：** アーティファクトが C、V、または E の内容を獲得したら直ちに遷移します。

**なぜ存在するのか：** 探索段階では、C/V/E のいずれも実現される前にアーティファクトが書き下されることがあります。「todo」や「draft」ではなく `[I]` というステータス名を付けることで、暗黙の風化ではなく明示的な遷移を強制します。

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**使用時期：** アーティファクトが意図的に撤回されたとき — 反証された、非推奨になった、スコープから除外されたなど。記録は監査クロニクルにおける*負の例（negative example）*として保存されます。

`[✗]` の cog を引用するとコンパイル時エラーになります（[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)）。

**併用属性：** 任意で `@retracted_as_of(date: "YYYY-MM-DD")` を付けると、監査年表のために撤回日を固定できます。

**例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(レガシー)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**使用時期：** 削除が予定されているとき。`[✗]` Retracted よりも*緩やか*であり、アーティファクトはまだ機能しますが、置き換えられることが期待されています。

**残されている理由：** 段階的削除のためのライフサイクルステージは実用上非常に有用です — `Retracted` は「引用するな」、`Obsolete` は「まだ呼び出せるが、今後は代替を引用せよ」を意味します。既存の cog は、1 回のリリースで呼び出し元を破壊するのが現実的でない場合に、段階的な移行パスとして `Obsolete` を使用しています。`Obsolete` を `@migration_window(release: "...")` アノテーション付きの `Retracted` に統合する将来の RFC まで維持されています。

**置換指針：** 新規コードでは、明示的な撤回に対して `Retracted(reason, Some(replacement))` を優先して使用すべきです（SHOULD）。最終削除までの 1 つ以上のリリースサイクルの間アーティファクトを呼び出し可能に保つ必要がある移行パスについては、`reason` フィールドに移行期間を明示的に文書化し、代替ポインタ付きの `Retracted(...)` を使用してください — ほとんどのコンシューマは `reason` を読んで移行します。

**監査上の扱い：** エラーではなくリンター警告です。`Obsolete(...)` を宣言している cog は監査バンドルの `legacy_status` セクションに列挙され、監査ゲートは警告を出しますがリリースはブロックしません。`Obsolete(...)` な cog を引用することはコンパイル時に許可されます（AP-033 を生成する `Retracted` とは異なります）。

## 5. コンパイル時検査のまとめ {#5-compile-time-checks-summary}

Verum コンパイラは以下の Lifecycle 関連検査を強制します。

| 検査内容 | アンチパターン | 発火タイミング |
|-------|--------------|---------------|
| 引用元の cog が引用先より低いランクを持つ | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | 直接引用時 |
| 引用連鎖に低ランクのリンクが露出する | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | 推移走査時 |
| `[✗]` の cog を引用する | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | 直接引用時 |
| `@plan` のない `[H]` Hypothesis | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | 宣言箇所 |
| `strict: true` 内での `[I]` Interpretation | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | 宣言箇所 |
| `strict: true` の cog で Lifecycle が欠落 | `ATS-V-LIFECYCLE-MISSING`（宣言エラー） | 宣言箇所 |
| 本体から `@verify(...)` が欠落している `Lifecycle.Theorem` の cog | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | 宣言箇所 |

これらはすべて*コンパイル時*に出力されます。実行時コストはありません。

## 6. 監査時の列挙 {#6-audit-time-enumeration}

`verum audit --arch-corpus` は、アノテーションが付与されたすべての cog をその CVE グリフ、ランク、および引用グラフと共に列挙します。出力は監査クロニクルへのアーカイブに適した形式です。

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

「mature corpus」バッジは `[I]` の数が 0 のときに表示されます。`strict` モードで `[I]` の数が非ゼロの場合はビルド失敗となり、許容モードではヒントとなります。

## 7. プログラムからのアクセス {#7-programmatic-access}

Lifecycle バリアントは、監査パイプラインやツールから使用されるアクセサメソッドを公開しています。

- `lifecycle.tag()` — 安定した単一トークンの文字列（`"theorem"`、`"definition"`、`"conditional"`、`"postulate"`、`"plan"`、`"hypothesis"`、`"interpretation"`、`"retracted"`、`"obsolete"`）を返します。
- `lifecycle.cve_glyph()` — 標準グリフを文字列（`"T"`、`"D"`、`"C"`、`"P"`、`"Plan"`、`"H"`、`"I"`、`"✗"`、`"O"`）として返します。
- `lifecycle.rank()` — `LifecycleRegression` で使用される整数ランクを返します。

監査出力を消費するツールは、バリアントタグから値を再導出するのではなく、これらのアクセサを優先して使用すべきです。

## 8. 相互参照 {#8-cross-references}

- [CVE 概要](../cve/overview.md) — 普遍的な正当性フレーム。
- [CVE — 7 つの標準シンボル](../cve/seven-symbols.md) — グリフリファレンス。
- [CVE — 7 つの層](../cve/seven-layers.md) — CVE の階層適用における Lifecycle の位置付け。
- [Shape](./shape.md) — Lifecycle を 1 つのフィールドとして含む集約キャリア。
- [アンチパターン AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [アンチパターン AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [アンチパターン AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [アンチパターン AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [アンチパターン AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
