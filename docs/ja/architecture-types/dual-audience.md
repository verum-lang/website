---
sidebar_position: 14
title: "デュアルオーディエンス・サーフェス"
description: "すべての ATS-V 成果物は 2 つの対象に向けて同時にレンダリングされます：簡潔な開発者向けエルゴノミクスと、網羅的で機械可読な監査者向けサーフェス。"
slug: "/ja/docs/architecture-types/dual-audience"
locale: "ja"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# デュアルオーディエンス・サーフェス {#dual-audience-surface}

ATS-V は、大きく異なるニーズを持つ 2 つの対象（オーディエンス）に奉仕します。

- **開発者（Developers）** — 簡潔でエルゴノミックな構文、1 行のフィードバック、高速な反復を望みます。1 日に何百回もコードを読み書きするためです。
- **監査者（Auditors）** — 網羅的で機械可読な JSON、安定した識別子を持つ列挙可能な主張、長期保管に耐えるレポートを望みます。数週間あるいは数か月間隔の承認イベントにおいて同じコードをレビューするためです。

両方のニーズを単一のアノテーション表現で満たそうとすれば、日常利用には冗長すぎるか、承認審査には情報不足かのどちらかになってしまいます。ATS-V は、*同一のソースから両方の対象に向けてすべての成果物をレンダリングする*ことで、この非対称性を解決します。本ページではその規律を解説します。

## 1. 同一の Shape に対する 2 つのビュー {#1-two-views-of-the-same-shape}

cog は自身の `Shape` を 1 度だけ宣言します。ツールチェーンは、その Shape と推論されたケイパビリティサーフェスを 2 つのビューとしてレンダリングします。

### 1.1 開発者ビュー — ソースコード {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

このアノテーションは、開発者が編集中に読むものです。すべてのフィールドが名前付きであり、省略されたオプションフィールドのデフォルト値は暗黙化され、厳格（strict）モードでは CVE 閉包および CVE-AH 宣言の存在が検査されます。

### 1.2 監査者ビュー — JSON {#1-2-auditor-view-the-json}

同一のコンパイル済み `Shape` に対する正規化 JSON 射影の例を示します（実際の単一ファイル向けケイパビリティクエリ JSON 契約は `verum arch query --at FILE --json` によって出力され、[ATS-V-2 クエリ契約](./ats-v2-direction.md#what-ships-today)に文書化されています）。

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

この JSON は、監査者が消費するものです。すべてのフィールドが明示され、すべてのデフォルトが実体化されており、すべてのバリアントに関連メタデータ（rank、glyph、安定した tag）が付随しています。

## 2. 同一の診断に対する 2 つのビュー {#2-two-views-of-the-same-diagnostic}

以下の例示的レンダリングは、ケイパビリティ診断が保持すべき情報を示しています。現在の機械可読なケイパビリティクエリは[クエリ契約](./ats-v2-direction.md#what-ships-today)に文書化されています。

### 2.1 開発者ビュー — メッセージ {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

コンパクトで、スパンが明示され、修復ガイダンスと安定したドキュメントリンクを備えています。開発者は数秒で修正できます。

### 2.2 監査者ビュー — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

すべてのフィールドが列挙可能です。監査者はコード、cog、フェーズによってフィルタリングでき、リビジョン間の差分を計算でき、JSON を恒久的な記録としてアーカイブできます。

## 3. 同一の監査ゲートに対する 2 つのビュー {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` は両方のビューを同時に生成します（JSON バンドルペイロードを標準出力へ直接表示するには `--format json` を指定してください）。

### 3.1 開発者ビュー — サマリー {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

PR 説明欄に向けた、ゲートごとの合否行と並ぶ 1 行のサマリーです。

### 3.2 監査者ビュー — バンドル {#3-2-auditor-view-the-bundle}

`verum audit --bundle` は `bundle.json` を書き出し、`target/audit-reports/` 配下で各ゲートランナーを実行します。

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # 集約実行レシート
```

スタンドアロンの監査フラグ（`--arch-coverage`、`--framework-axioms`、`--kernel-rules`、`--kernel-recheck`、および `kernel-soundness/` 配下に Coq / Lean スキーマファイルを出力する `--kernel-soundness` など）は、直接呼び出された際に同じディレクトリへ追加レポートを書き出します。

バンドルには、実行とゲートによって識別された現在の実行レシートが格納されます。各ゲートの個別ファイルは独立した診断結果であり、正確な入力および実行へのバインディングを欠くため、バンドルはそれらを証明の証拠としては読み取りません。その `l4_load_bearing` フィールドは `false` です。信頼境界については[監査プロトコル](./audit-protocol.md)を参照してください。

## 4. 規律 — 1 つのソース、2 つのレンダリング {#4-the-discipline-one-source-two-renderings}

デュアルオーディエンス・サーフェスを支える 3 つの原則があります。

1. **単一の真実源（One source of truth）。** 両方のビューは*同じ*コンパイル済み `Shape` および行解決済み推論サマリーから計算されます。乖離の恐れがある「開発者用フォーマット」と「監査者用フォーマット」が並存することはありません。
2. **安定したコード（Stable codes）。** すべての診断、すべての Lifecycle、すべてのケイパビリティ、すべてのアンチパターンには、安定した RFC コードまたはバリアントタグ（`ATS-V-AP-001` .. `ATS-V-AP-046`）が付与されています。コードは解説文が書き換えられても不変であり、ツール群はこれらを恒久的な識別子として利用します。
3. **スキーマバージョニングされた JSON（Schema-versioned JSON）。** すべての機械可読レポートには `schema_version` フィールド（または `verum arch query --at <FILE> --json` のような追記専用契約）が含まれます。スキーマ変更は下流コンシューマを暗黙に壊すのではなく、明示的にバージョン管理されます。

その結果、開発者は簡潔なテキストを読み、監査者は構造化された JSON を読み、しかも両方のビューが*同一の*基盤成果物を記述することになります。

## 5. レンダラ {#5-the-renderers}

コンパイラと CLI は、同じカーネル型（`verum_kernel::arch::Shape`、`verum_kernel::arch_anti_pattern::AntiPatternViolation`、および `verum_compiler::arch_query::ArchQueryReport`）に対して双方のオーディエンス・サーフェスを公開しています。

- **プレーン / 開発者サーフェス** — `phase_ats_v` が出力するコンパイラ診断、ケイパビリティの正準 `Display` 表記（`@arch_module(...)` へそのままラウンドトリップ可能）、および `verum arch check` / `catalog` / `explain` と `verum audit` の `--format plain` 出力（`verum arch query --at FILE` はデフォルトでプレーンテキストを出力し、JSON 出力には `--format` ではなく `--json` を使用します）。
- **JSON / 監査者サーフェス** — `verum audit` および `verum arch check` / `catalog` / `explain` 全体での `--format json`、ならびに `verum arch query --at FILE --json`。

どちらもコンパイル済み `Shape`、推論された行、および違反構造体に対する純粋な射影です。共有された可変のレンダリング状態は存在しないため、プレーン出力の書式調整が JSON スキーマに影響を与えることはなく、その逆も同様です。

## 6. CI 統合パターン {#6-ci-integration-patterns}

デュアルサーフェスを活用する推奨 CI パターンを 2 つ紹介します。

### 6.1 PR 説明欄には開発者ビューを掲載する {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

PR 説明欄にはサマリー行とゲートごとの判定結果が記載されます。レビュアーは一目で判定を把握できます。

### 6.2 監査クロニクルには監査者ビューを保存する {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

構造化された JSON はコミットごとにアーカイブされます。監査クロニクルはプロジェクトの判定に関する時系列記録を形成し、監査者はリビジョン間の差分をとることでプロジェクトの主張がどのように変遷したかを確認できます。

## 7. なぜ単一のフォーマットにしないのか？ {#7-why-not-a-single-format}

設計上の自然な疑問として、*「オプションの詳細度フラグを持つ単一のフォーマットではいけないのか？」* という問いがあります。これには 2 つの理由があります。

- **消費者が異なる。** 開発者向け出力に `--verbose` フラグを付けてもレンダリングされるのはテキストのままですが、監査者が望むのは JSON です。一方、JSON 出力に `--format json` フラグを設けても開発者は満足しません。インライン診断としては JSON は冗長すぎるからです。
- **安定性保証が異なる。** テキストフォーマットは人間の可読性に最適化されており、リリースをまたいで書式（タイポグラフィ、配色、スパンポインタのスタイル）が変更されることがあります。これに対し JSON フォーマットは*スキーマ固定（schema-locked）*であり、フィールドはバージョン管理または追記専用とされ、スキーマバージョンの引き上げなしに削除したり改名したりすることはできません。

2 つのフォーマットは、その*安定性保証において*意図的に区別されています。開発者ビューは自由に進化し、監査者ビューは明示的なスキーマバージョニングを伴う場合にのみ進化します。

## 7.5. CVE ゾーン境界 {#7-5-the-cve-zone-boundary}

デュアルオーディエンス・サーフェスは、あらゆる成果物が持つ**伝達可能で分節可能な輪郭（transmissible articulable contour）**を機械化します。すべての知識成果物には、同一性を失うことなく実行者間で伝達できる部分（**CVE ゾーン**）と、個々の熟練者の仕事の中にのみ立ち現れ、指示によっては伝達できない部分（**CVE ゾーン外**）があります。正規の区別については[CVE — CVE ゾーンと CVE ゾーン外](./cve/overview.md#cve-zone)を参照してください。

| | CVE ゾーン | CVE ゾーン外 |
|---|----------|------------------|
| **基層（Substrate）** | `AnalyticDecompositional`（デフォルト）、および `HolisticRelational`、`ActionCentric`、`TraditionTransmitting` の分節可能な輪郭 | それらの基層の非分節的側面——審美的感覚、固有のスタイル、前例のない状況における一回性の判断 |
| **ATS-V が監査する対象** | ケイパビリティ規律、ライフサイクル、CVE 閉包、宣言された目的、宣言された基層、宣言された基盤付け | なし——これらの側面は正当なものであるが、構成上 ATS-V の監査対象外である |
| **伝達可能性** | 第 2 の実行者が、宣言された `Shape` と文書化された手続きから成果物を再現できる | 再現には個別の熟練作業が必要であり、成果物のみからは導出できない |
| **成熟した実践の姿勢** | 何が伝達可能か（CVE ゾーン）と何が熟練に結びついているか（CVE ゾーン外）を弁別し、レジスタを混同しない | — |

宣言されたライフサイクルが `[T]` 定理である実践 cog は、その CVE ゾーンが完全に閉じている（プロトコル、測定可能なマーカー、認証サーフェスが揃っている）必要があります。CVE ゾーンの外側に位置する側面（熟練者固有のタイミングや独自の審美的調整）は**正当なもの**ですが、ATS-V 監査の対象ではありません。デュアルオーディエンス・サーフェスがレンダリングするのは CVE ゾーンのみです——監査者ビューが非分節的な熟練を省略しているのは欠陥ではなく、正しく境界付けられていることの証です。

これら 2 つのレジスタを混同すること——成果物の同一性が実際には CVE ゾーン外にあるにもかかわらず `[T]` を主張すること——は、[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（基層が省略されている場合）または [`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)（`[T]` の主張にもかかわらず成果物が暗黙に `[I]` である場合）を発火させます。

## 8. 相互参照 {#8-cross-references}

- [監査プロトコル](./audit-protocol.md) — 両方のビューを生成するゲートランナー。
- [ATS-V-2 クエリ契約](./ats-v2-direction.md#what-ships-today) — 機械可読な `verum arch query --at <FILE> --json` 契約。
- [アンチパターン概要](./anti-patterns/overview.md) — 診断が二重レンダリングされる 46 パターンのカタログ。
- [自己適用](./self-application.md) — ATS-V 自身による自己証明（同様に二重レンダリングされます）。
- [CVE 概要 — 認知的基層の開示](./cve/overview.md#substrate-disclosure) — CVE ゾーンを画定する仕様プリミティブ。
