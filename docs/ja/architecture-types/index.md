---
sidebar_position: 1
title: "型としてのアーキテクチャ（ATS-V）"
description: "Verum のアーキテクチャ型システム — アーキテクチャそのものを型付けされコンパイラが検査する成果物へと引き上げます。8 つのプリミティブ、46 のアンチパターン、デュアルオーディエンス・サーフェス。"
slug: "/ja/docs/architecture-types"
locale: "ja"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# 型としてのアーキテクチャ（ATS-V） {#architecture-as-types-ats-v}

**Verum アーキテクチャ型システム（ATS-V：Architectural Type System for Verum）** は、アーキテクチャ上の意図——*誰が、どの境界を越えて、どのような規律のもとで何を行えるか*——を散文の記述から型システムそのものへと昇格させるフレームワークです。図表はある時点のスクリーンショットにすぎませんが、ATS-V の `Shape` はコードとともに移動する、コンパイラによって検査される責務です。

本ページは概念的な入口として、8 つのプリミティブ、それらの合成規律、正規の 46 パターン・アンチパターンカタログ、そして ATS-V が提供するデュアルオーディエンス・サーフェス（開発者向けのエルゴノミクス＋監査者向けの厳密性）を紹介します。

## クイックスタート {#quick-start}

モジュールに `@arch_module(...)` をアノテーションし、CLI からそのアーキテクチャ上の形状（Shape）を検査・確認します：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # 推論されたケイパビリティと @arch_module ピン留めの比較
verum arch check src/config_loader.vr              # @arch_module に対してアンチパターンカタログを実行
verum arch explain [COG]                           # 人間が読める Shape の要約（現在はデフォルト Shape のスタブ）
verum arch catalog                                 # 正規の ATS-V-AP-NNN コード一覧を表示
```

## 1. 乖離問題 {#1-the-drift-problem}

長期にわたって運用されるシステムには、常に 2 つのアーキテクチャ成果物が存在します。

- **地図（map）** — 図表（C4 / UML / ArchiMate）、散文の README、ホワイトボードの図。
- **領土（territory）** — 稼働するコード、すなわち関数シグネチャ、モジュール境界、実行時ケイパビリティ、配備済みバイナリ。

チームが出荷を始めた瞬間から、両者は乖離し始めます。地図はリファクタリングに追従できず、リファクタリングは地図が成文化していた不変条件を破壊します。結果としてコードベースが唯一の信頼できる情報源になりますが、コードベース自体は*なぜ*そのような形をしているのかを語りません。レビュアーは grep、blame、そして属人的な記憶から意図を再構築しなければなりません。

ATS-V は、**地図を領土へと折り畳む（collapse）**ことでこの乖離を根絶します。アーキテクチャ上の意図は、通常の型と同じ表層構文——バリアント、レコード、プロトコル、属性——で表現され、`Int + Int : Int` を検査するのと同じコンパイラによって検査されます。真実の情報源はただ 1 つであり、それはコードそのものです。

## 2. 8 つのアーキテクチャプリミティブ {#2-the-eight-architectural-primitives}

すべての ATS-V アノテーションは cog ごとの 8 つのコアプリミティブ（および対となる CVE 証明サーフェスとコーパスレベル・サーフェス）から構築され、それぞれが既存の Verum 構文を通じて表現されます。新たな文法生成規則は一切導入されません。言語に既存のバリアント、レコード、属性、およびプロトコルがすべての負荷を担います。

| プリミティブ | 担い手（Carrier） | 答える問い |
|-----------|---------|---------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …`（バリアント） | この cog は何を*行ってよい*か？ |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }`（レコード） | cog の境界を何が越え、どのような規律のもとにあるか？ |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | 他のどの cog がこの cog と合法的に合成できるか？ |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …`（バリアント） | この成果物は成熟度のどの段階にあるか？ |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …`（バリアント） | 証明コーパスはどのメタ理論的プロファイルに属するか？ |
| **[Tier](./primitives/tier.md)** | `type Tier is …`（バリアント） | このコードはどこで実行されるか？ |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …`（バリアント） | どの論理的許容性階層（構成的 → 古典的 → +反映 → 絶対的）に属するか？ |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }`（カーネル `Shape`） | 集約担い手 — `Shape` *そのもの*が型付けされたアーキテクチャ指紋である。 |

cog（コンパイル単位）は、`module …;` 文に付与された `@arch_module(...)` 属性を通じて自身の `Shape` を宣言します。

### 最小形式 {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

コンパイラはこれを責務として読み取ります。*「私はこれらのケイパビリティを要求し、それらを合成のために公開し、これらの境界不変条件を保持し、この Tier で動作し、私の証明コーパスはこの基盤に依拠する」* という記述されたすべての主張が、実際のコード本体および周囲の cog グラフに対して検査されます。

### 本番グレードの厳格形式 {#production-grade-strict-form}

厳格モード（strict mode）の本番 cog では、`@arch_module(...)` 属性内で正準の `Capability.<Variant>(...)` コンストラクタを使用しつつ、`declarations:` 配下の [CVE プリミティブ](./primitives/cve.md)と合わせて完全な CVE 閉包を提供します。

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**主要フィールド概要**（詳細は [primitives/overview](./primitives/overview.md) を参照してください）：

| フィールド | 型 | 参照先 |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | cog ごとのプリミティブ | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | ケイパビリティリストおよび境界不変条件 | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | 合成グラフのエッジ | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE 証明サーフェス | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`（またはレコード `cve_closure`） | 軸ごとの充足引用（strict モードで必須） | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | cog が完全な CVE 閉包および CVE-AH 宣言の存在を強制するかどうか | [audit-protocol](./audit-protocol.md) |

## 3. アーキテクチャ型検査 — コンパイラが行うこと {#3-architectural-type-checking-what-the-compiler-does}

通常の型チェッカーは、*「このスロットに流れ込む値は正しい型を持っているか？」* と問います。アーキテクチャ型チェッカーは、1 つ上のレベルで同じ問いを立てます。*「この合成スロットに流れ込む cog は正しい Shape を持っており、かつ cog 本体はその宣言されたケイパビリティ制約の内側にとどまっているか？」*

この検査は公称的（nominal）ではなく構造的（structural）です。

- **本体対 `requires`** — 行ベースの推移的ケイパビリティ推論が、cog 本体内の認識済み呼び出しによって行使されるケイパビリティを抽出し、明示的に記述された `requires` リストと照合します（`AP-001 CapabilityEscalation`）。`requires` を省略した場合は制約を課さず、`requires: []` は本体を要求ケイパビリティゼロに固定します。
- **合成（`B.requires ⊆ A.exposes`）** — cog A の `Shape.exposes` に `Capability.Read(ResourceTag.Database("ledger"))` が含まれ、cog B の `Shape.requires` にそれが列挙されていれば、構造的合成検査はそのハンドオフを許容します。そうでなければ合成は安定した RFC コード（`AP-018 MissingHandoff`、`AP-005 FoundationDrift`、…）とともに拒否され、双方の cog が名前で指し示されます。

推論されたサーフェスと固定（pin）されたサーフェスを直接確認するには `verum arch query --at FILE [--json]` を、ファイルを検査するには `verum arch check FILE [--strict]` を使用します（[ATS-V-2 推論ファースト・アーキテクチャ](./ats-v2-direction.md)を参照してください）。

アーキテクチャ上の診断は、通常の型エラーと同じ診断基盤のもとで表面化します——同じスパンポインタ、同じ LSP 統合、同じ `verum check` ワークフローです。アーキテクチャはもはや別個のレビュー工程ではなく、コンパイラの一部なのです。

ATS-V フェーズ（`phase_ats_v`）は、モジュールの宣言が存在した瞬間に、**モジュールをパースするすべてのパス**——`verum check`、`verum build`、`verum run`、単一ファイルモードおよびプロジェクトモード——で実行されます。不正な形式の `@arch_module(...)` はそれ自体がコンパイルエラーとなり、沈黙することはありません。未知のフィールド（`UnknownField`、スペル修正候補付き）、未知の列挙値（`UnknownVariant`——例：`{LFnd, LCls, LClsTop, LAbs}` 以外の stratum）、または必須引数の欠落は、それぞれパーサが受理できなかった要素を正確に名指しします。`@arch_module(...)` をまったく持たないモジュールは自明に（vacuously）通過します——アノテーションの付与自体は任意ですが、いったん付与した内容に対する判定は免除されません。

## 4. 46 のアンチパターンカタログ {#4-the-forty-six-anti-pattern-catalog}

上記の検査を基盤として、ATS-V はその上に**46 個**のアーキテクチャ上の欠陥に関する正規カタログを重ねています。各項目は `verum_kernel::arch_anti_pattern` に述語として登録され、`core.architecture.anti_patterns` にミラーリングされています。カタログは 5 つの帯域（band）に分かれています。

- **ケイパビリティ / 合成コア（`AP-001` .. `AP-010`）** — ケイパビリティ昇格、ケイパビリティ漏洩、依存循環、Tier 混在、基盤ドリフト、レジスタ混在、トランザクション／リソースまたぎ、ライフサイクル退行、CVE 閉包の完全性。[古典的アンチパターン](./anti-patterns/classical.md)を参照してください。

- **境界 / ライフサイクル / ケイパビリティ存在論（`AP-011` .. `AP-026`）** — 階層許容性、境界不変条件、宙ぶらりんのメッセージ型、未認証ネットワーク横断、`@deterministic` 規律、線形／関連（linear / relevant）ケイパビリティ種別、欠落ハンドオフ、基盤ダウングレード、永続化および時間有界契約、ケイパビリティロンダリング、推移的ライフサイクル、宣言と本体の乖離、基盤と内容の整合性。[境界 / ライフサイクル / ケイパビリティ存在論アンチパターン](./anti-patterns/articulation.md)を参照してください。

- **様相・時間（`AP-027` .. `AP-032`）** — 時間的不整合、反事実的脆弱性、随伴欠落、普遍性違反、幻影進化、Yoneda 非同値リファクタリング。[様相・時間アンチパターン](./anti-patterns/mtac.md)および [MTAC プリミティブセット](./mtac.md)を参照してください。

- **CVE 表現衛生（`AP-033` .. `AP-040`）** — [CVE アーキテクチャ](./cve/overview.md)を支える重要概念を運用化します。撤回済み引用の使用、成熟計画なき仮説、成熟コーパス内の解釈、観測者なりすまし、無境界監査、暗黙の基層、基盤付けの過剰拡張、演算子＋不動点を欠く自己言及。[CVE 表現衛生帯](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)を参照してください。

- **証明誠実性および報酬ハッキング防止（`AP-041` .. `AP-046`）** — 空虚な契約（`ensures true`、`requires == ensures`、充足不能な前提）、サイレントな `admit`/`sorry` の漏洩、裸の `Bool` 証人フィールド、非空虚性（non-vacuity）証人の欠落、未認証の組み込みや公理、意味論的ネガティブコントロールの欠落。[証明誠実性帯](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046)を参照してください。

各アンチパターンは以下の情報を公開します。

1. **安定した RFC コード**（`ATS-V-AP-NNN`） — 解説文が書き換えられてもコードは決して変わりません。
2. **検査述語** — パターンが発火する形式的条件。
3. **実行可能なプローブ** — `verum_kernel::arch_probe` においてクリーンなベースラインと対になる最小の合成 `Shape` + `DiagnosticContext` 反例。
4. **修復レシピ** — 欠陥を解消する具体的なコード変換。

カタログ全体は `verum audit --arch-discharges` および `verum arch catalog` を通じて列挙可能であり、したがって非公開のコンパイラ内部事情ではなく、コーパスの外部インターフェースの一部となっています。

## 5. CVE 整合 — 構成的 / 検証可能 / 実行可能 {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-V の `Lifecycle` プリミティブは、**CVE 7 記号正規分類体系**を担っています。

| 記号 | バリアント | 構成的 | 検証可能 | 実行可能 |
|-------|---------|--------------|------------|------------|
| `[T]` | `Theorem(since)` | はい | はい | はい |
| `[D]` | `Definition` | はい | 自明 | はい |
| `[C]` | `Conditional(conds)` | 条件付き | 条件付き | 条件付き |
| `[P]` | `Postulate(citation)` | はい | 外部 | はい |
| `[H]` | `Hypothesis(confidence)` | 部分的 | 不在 | 不在 |
| `[I]` | `Interpretation(reason)` | 不在 | 不在 | 不在 |
| `[✗]` | `Retracted(reason, repl)` | 非該当（撤回済み） | — | — |

CVE は、アーキテクチャだけでなくあらゆる命題に対して Verum が適用する*普遍的な正当性フレーム*です。関数本体も CVE 型付けされています：*構成子（C）を備えているか、検査（V）を許容するか、実行可能コード（E）へと簡約されるか？* 定理の命題も CVE 型付けされています。アーキテクチャの Shape も CVE 型付けされています。7 つの記号は、どのスロットが成熟しており（`[T]`/`[D]`）、どのスロットがまだ充足を要するか（`[H]`/`[I]`）を監査者が記号ごとに正確に列挙できるようにする横断的分類体系です。

CVE フレームワークの全体像——3 つの軸、7 つの構成、7 つのレイヤー L0..L6——は以下の文書に詳述されています。

- [CVE — 3 つの軸](./cve/three-axes.md) — 直交する次元としての構成的・検証可能・実行可能。
- [CVE — 7 つの構成](./cve/seven-configurations.md) — 3 つの軸上の真理値表と各セルの意味。
- [CVE — 7 つの正規記号](./cve/seven-symbols.md) — Lifecycle、監査レポート、およびデュアルオーディエンス・サーフェスで用いられる正規記号体系。
- [CVE — 7 つのレイヤー](./cve/seven-layers.md) — L0（対象）から L6（反哲学的）まで、および ATS-V の内部サブレイヤー L0..L7 が CVE-L4 のみに属する理由。
- [表現衛生](./cve/articulation-hygiene.md) — CVE-L6 のレジスタ禁止規律。

## 6. 3 つの直交軸 — Capability、Property、Context {#6-three-orthogonal-axes-capability-property-context}

Verum には日常的に混同されがちな 3 つの独立した次元が存在します。ATS-V はこの直交性を明示的かつ検査可能にします。

| 軸 | 担い手（Carrier） | フェーズ | コスト | 追跡対象 |
|------|---------|-------|------|----------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`、`Capability` 列挙型 | コンパイル時アーキテクチャ検査 | 0 ns | cog が何を行うことを*許可されている*か |
| **Property** | `PropertySet`（`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …） | 関数型上のコンパイル時検査 | 0 ns | 関数の*本体*が実際に何を行うか |
| **Context** | `using [Database, Logger, Clock]` | 実行時 DI | ~5–30 ns のルックアップ | 関数が*今*どのプロバイダを必要としているか |

これら 3 つは自由に合成できます。1 つの関数は同時に次のすべてを持ち得ます。

- `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]` によって制約された cog に属する（アーキテクチャ上アウトバウンド TCP 接続を開くことが許可されている）。
- 計算特性 `{Async, Fallible, IO}` を持つ（本体が失敗し得る非同期 I/O を実際に実行する）。
- 実行時コンテキスト `using [Logger, MetricsSink]` を要求する（呼び出し元がこれらの依存関係を `provide` する必要がある）。

各失敗はそれぞれの固有レイヤーに属します。

- cog の記述された `requires` リスト外の認識済みケイパビリティを本体が行使した場合、[`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001) が発火します。
- `pure fn` が `{IO}` または `{Mutates}` 操作を呼び出した場合、計算特性検査（`E503`）に失敗します。
- 囲むスコープに `provide` がない状態で `using [...]` 関数を呼び出した場合、コンテキスト検査（`E600`）に失敗します。

詳細な議論については [3 つの直交軸](./orthogonality.md) を参照してください。

## 7. デュアルオーディエンス・サーフェス {#7-the-dual-audience-surface}

ATS-V には同時に 2 つの対象（オーディエンス）が存在し、生成されるすべての成果物は双方に向けてレンダリングされます。

**開発者サーフェス** — 簡潔でエルゴノミック、任意指定。

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

このアノテーションは数秒で読み取れます。本体が一致していればコンパイラは診断を一切出さず、開発者はコードから推論できる情報を重複して記述するよう求められることはありません。

**監査者サーフェス** — 網羅的で機械可読、必須。

```bash
$ verum arch query --at src/checkout.vr --json # 推論済み対固定済みケイパビリティ行
$ verum audit --arch-discharges                # 46 のアンチパターン + カーネルアーキテクチャ組み込み
$ verum audit --counterfactual                 # 決定を入れ替えると何が変わるか？
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3 スロット検査: 代入 + NbE + kernel_v0 ポリシーラッパー
$ verum audit --reflection-tower               # 構造的リフレクション診断（structural_only；定理リプレイなし）
$ verum audit --bundle                         # 現在のゲート実行診断（集約証明の主張は含まない）
```

監査者には安定した RFC コード、引用、推移的証明グラフ依存関係、フレームワーク公理インベントリが提示されます——開発者が手作業で保守する必要は一切ありません。同一のソースが両方のビューを生成します。

詳細なレイアウトは [デュアルオーディエンス・サーフェス](./dual-audience.md) に、監査ゲートのカタログは [監査プロトコル](./audit-protocol.md) にまとめられています。

## 8. 静的検査を超えて — 様相推論および反事実推論 {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V は単なる静的 Shape チェッカーにとどまりません。アーキテクチャグラフ上で動作する 3 つの推論エンジンを備えています。

- **[様相時間アーキテクチャ計算（MTAC）](./mtac.md)** — アーキテクチャ上の決定が*いつ*下されたか（`TimePoint`：`Past`、`Now`、`Future`、`Counterfactual`）、*誰が*それを観測したか、そして*どの様相のもとで*成り立つかを記述するためのプリミティブ。6 つの様相アーキテクチャ論理（MAL）演算子（`Necessity` □、`Possibility` ◇、`Eventually` ◇F、`Always` □G、`Until` U、`CounterfactualImpl` ⇨）が 5 つの正規 Yoneda 観測者（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）と組み合わされます。

- **[反事実推論エンジン](./counterfactual.md)** — アーキテクチャグラフに対して *what if?*（もし〜だったら？）という問いに答える非破壊的評価器です。決定を入れ替える、Foundation を変更する、ケイパビリティ集合を変更するといった操作に対し、エンジンは不変条件が両方のシナリオで成り立つか（`HoldsBoth` — 安定）、ベースのみで成り立つか（`HoldsBaseOnly` — 退行）、代替案のみで成り立つか（`HoldsAltOnly` — 改善）、あるいはどちらでも成り立たないか（`HoldsNeither` — 不安定）を報告します。反事実レポートは第一級の成果物であり、スキーマバージョニングされた JSON 形式を備え、監査クロニクルへの長期保管に適しています。

- **[随伴アナライザ](./adjunctions.md)** — 設計グラフにおける 4 つの正規の随伴（`Inline ⊣ Extract`、`Specialise ⊣ Generalise`、`Decompose ⊣ Compose`、`Strengthen ⊣ Weaken`、および `CustomAdjunction`）を認識します。各インスタンスには、その移動によってどの不変条件が保存され、どの責務が新たに獲得されるかを記述する保存・獲得マニフェストが付随します。

## 9. 自己適用 — ATS-V は自分自身を型付けする {#9-self-application-ats-v-types-itself}

*異物概念の排除（no-foreign-concepts）*規律に従い、ATS-V 自体が 1 つの Verum cog です。`core.architecture.types` は自身の `@arch_module(...)` アノテーションを宣言しています。`Capability`、`Boundary`、`Lifecycle`、`ModuleShape` などの型定義は、ほかならぬその型チェッカー自身が検証する `.vr` ファイル内に置かれています。特権的な抜け道はありません。ATS-V 型システムがある Shape を拒否するなら、自身の実装に属する Shape も例外なく拒否されます。

これは単なる美学にとどまりません。自己適用は、ATS-V のプリミティブが十分であることを示す*試金石*です。ATS-V 自身が自らのサーフェスで必要としながら表現できないプリミティブは、構成上、正規セットに属さないプリミティブということになります。

形式的な自己証明については [自己適用](./self-application.md) を参照してください。

## 10. 本セクションの構成 {#10-what-this-section-contains}

本カテゴリは、この概要から以下の本格的なドキュメント群へと分岐します。各文書は自己完結しており、どれを出発点として読んでも、内部の相互参照をたどって他の文書へ戻ることができます。

```text
architecture-types/
├── index.md                         (本ページ)
│
├── primitives/
│   ├── overview.md                  · プリミティブの要約
│   ├── capability.md                · 第一級の可能性
│   ├── boundary.md                  · cog を越える型付きトラフィック規律
│   ├── composition.md               · cog 合成代数
│   ├── lifecycle.md                 · CVE 7 記号分類体系
│   ├── foundation.md                · メタ理論的プロファイル
│   ├── tier.md                      · 実行配置
│   ├── stratum.md                   · 論理的許容性階層
│   ├── shape.md                     · 集約担い手
│   ├── cve.md                       · CVE 証明宣言
│   └── corpus.md                    · cog 横断コーパス不変条件
│
├── cve/
│   ├── overview.md                  · 普遍的正当性フレーム
│   ├── three-axes.md                · C / V / E 次元
│   ├── seven-configurations.md      · 真理値表意味論
│   ├── seven-symbols.md             · 正規記号分類体系
│   ├── seven-layers.md              · L0 .. L6 階層化
│   ├── articulation-hygiene.md      · CVE-L6 自己適用規律
│   └── architectural-revisions.md   · L4 改訂クロニクル
│
├── anti-patterns/
│   ├── overview.md                  · 46 パターン・カタログ + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · 全パターン索引 AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — 3 つの軸
├── mtac.md                          · 様相時間アーキテクチャ計算
├── counterfactual.md                · 反事実推論エンジン
├── adjunctions.md                   · 正規アーキテクチャ随伴
├── audit-protocol.md                · コーパス監査ワークフロー
├── dual-audience.md                 · 開発者サーフェスと監査者サーフェス
├── self-application.md              · ATS-V 自身による ATS-V のアノテーション
├── operationalisation.md            · 純粋データヘルパーと健全性ピン
├── ats-v2-direction.md              · 推論ファースト・アーキテクチャと verum arch query
├── red-team.md                      · 敵対的脅威モデリング — 攻撃ベクトルとその閉包
└── cross-side-pin.md                · カーネル ↔ Verum 整合規律
```

Verum 側の `core/architecture/` ライブラリには、`mod.vr` によって再エクスポートされ運用上の ATS-V レイヤーを提供する 11 個のサブモジュールファイルがあります：`types.vr`、`capability_ontology.vr`、`anti_patterns.vr`、`mtac.vr`、`counterfactual.vr`、`adjunction.vr`、`yoneda.vr`、`composition.vr`、`corpus.vr`、`phase.vr`、および `parse.vr` です。それぞれが自身の型、ヘルパー関数、および `crates/verum_kernel/src/arch*.rs` 内のカーネル側対応物への `@kernel_discharge(...)` 公理ブリッジを提供しています。完全なカタログについては [operationalisation](./operationalisation.md) を、双方を歩調を合わせて保持する整合保証については [cross-side-pin](./cross-side-pin.md) を参照してください。

アーキテクチャ型付けに初めて触れる読者は、**[primitives/overview](./primitives/overview.md) → [lifecycle](./primitives/lifecycle.md) → [anti-patterns/overview](./anti-patterns/overview.md) → [orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)** の順にたどることを推奨します。検証工学のバックグラウンドを持つ読者には、**[CVE/overview](./cve/overview.md) → [primitives/foundation](./primitives/foundation.md) → [mtac](./mtac.md) → [counterfactual](./counterfactual.md)** の順が適しています。

## 11. Verum 全体像における ATS-V の位置づけ {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V は、Verum が備える 3 つの交差する型システム次元のうちの 1 つです。

- **値型システム** — 篩型、依存型、線形性、行多相を備えた Hindley-Milner 型システム。[言語仕様 → 型システム](/ja/docs/language/types)で解説されています。
- **検証ラダー** — `runtime` から `certified` および `synthesize` までの順序付けられた意味論的戦略（`core.architecture.types` の順序付き 9 段階の `VerifyStrategy` レベルと、13 個の `@verify(...)` 文法キーワード）。[検証](/ja/docs/category/verification)で解説されています。
- **アーキテクチャ型システム** — *本*カテゴリが扱う領域です。

これら 3 つの次元は、同一のコンパイラ、同一の診断基盤、同一の信頼境界を共有しています。検証機構のバグが ATS-V を不健全にすることはなく、アーキテクチャチェッカーのバグが証明コーパスに偽の定理を注入することもありません。この直交性は単なるスタイル上のものではなく、構造的なものです。

3 つを統合する高水準のビジョンについては [設計思想 → 原則](/ja/docs/foundations/principles) を参照してください。
