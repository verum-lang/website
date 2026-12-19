---
sidebar_position: 1
title: "アンチパターンカタログ — 概要"
description: "ATS-V がコンパイル時に検出する 40 個の正規アーキテクチャ欠陥。正規アンチパターンカタログに対応する 4 つのバンドに分類される。"
slug: "/ja/docs/architecture-types/anti-patterns"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# アンチパターンカタログ — 概要 {#anti-pattern-catalog-overview}

Verum のアーキテクチャ型システム（Architectural Type System for Verum, ATS-V）は**アーキテクチャ欠陥の正規カタログ**を管理しており、各項目はコンパイラが検査する篩レベル（refinement-level）の述語として登録されている。本ページはこのカタログの索引であり、その構造を解説する。各アンチパターンの詳細な項目は、4 つのバンド別ページのいずれかに記載されている。

カタログ自体——正規アンチパターンの閉じた列挙——が唯一の正規ソース（canonical source）である。Web サイトはカタログを厳密にミラーリングしており、新しいパターンを追加することがサーフェスを拡張する唯一の方法であり、ドキュメントがカタログに従う（その逆は決してない）。

カタログは*列挙可能（enumerable）*である——`verum audit --arch-discharges` は、対象プロジェクトにおける現在の判定とともにすべてのエントリを出力する。また、カタログは*追記専用（append-only）*である。将来の Verum バージョンでパターンが追加されることはあっても、既存のパターンが番号付けし直されたり削除されたりすることはない。

## 1. 4 つのバンド {#1-the-four-bands}

40 個のパターンは、*どの種類のアーキテクチャ上の関心事を扱うか*によって 4 つのバンドに分けられる。バンドはドキュメント上の分類であり、すべて同じ診断インフラストラクチャ、同じ RFC コード形式（`ATS-V-AP-NNN`）、および同じ監査パイプラインを共有している。

| バンド | 範囲 | 関心事 | ページ |
|------|-------|---------|------|
| **ケイパビリティ／合成コア（Capability / composition core）** | AP-001 .. AP-010 | ケイパビリティ規律、合成代数、ライフサイクル順序、Foundation ドリフト、レジスタ混在、トランザクション／リソース跨ぎ、CVE 閉包の完全性 | [classical](./classical.md) |
| **境界／ライフサイクル／ケイパビリティオントロジー（Boundary / lifecycle / capability ontology）** | AP-011 .. AP-026 | 階層許容性、境界不変条件、ワイヤエンコーディング、認証、決定論的テスト規律、線形／アフィン／関連ケイパビリティ種別、永続性と時間制約契約、推移的ライフサイクル、宣言と本体の乖離、Foundation と内容の整合性 | [ontology](./articulation.md) |
| **様相時間アーキテクチャ計算（Modal-temporal architectural calculus）** | AP-027 .. AP-032 | 時間的安定性、反事実的脆弱性、リファクタリング随伴、普遍性の一意性、進化トリガーの充足可能性、米田観測者関手の不変性 | [mtac](./mtac.md) |
| **CVE 明確化衛生（CVE articulation-hygiene）** | AP-033 .. AP-040 | [CVE-architecture](../cve/overview.md) プリミティブを運用化：撤回済み引用の使用、成熟計画のない仮説、成熟コーパス内の解釈、観測者のなりすまし、無境界監査、暗黙の認知基盤、アンカリングの過剰拡張、演算子＋不動点のない自己参照 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

`classical` バンドと `ontology` バンドは合わせて、ATS-V 仕様で*静的アーキテクチャ欠陥（static-architecture defects）*と呼ばれる領域——時間や反事実をシミュレートせずにコンパイラが決定できる違反——をカバーする。MTAC バンドは様相時間サーフェス（仕様 §20–§23 に準拠）を扱う。すなわち、非線形束としての時間、対になった決定スワップとしての反事実、随伴としてのリファクタリング、米田関手としての観測者である。CVE-AH バンドは、正規の 32 パターンリリースで省略されていた cve-architecture 仕様の要となる概念を運用化する。すなわち、E の 3 つの意味（§2.3.0）、監査終了のための宣言済み目的（§14.6）、認知基盤の開示（§1.5）、形式的アンカリング境界（§4.5）、および `[I]` / `[H]` / `[✗]` の CVE 違反規律（§3.5）である。

## 2. カタログ一覧 {#2-the-catalog-at-a-glance}

| コード | 名称 | バンド | 発火条件 |
|------|------|------|--------------|
| AP-001 | CapabilityEscalation | core | 本体が `requires` で宣言されていないケイパビリティを使用している |
| AP-002 | CapabilityLeak | core | 線形／アフィンケイパビリティが宣言されたスコープを超えて渡されている |
| AP-003 | DependencyCycle | core | `composes_with` グラフに循環が含まれている |
| AP-004 | TierMixing | core | tier-N の cog がブリッジなしで tier-M を呼び出している |
| AP-005 | FoundationDrift | core | 非互換な Foundation を持つ cog 同士をブリッジなしで合成している |
| AP-006 | RegisterMixing | core | 証明／解除が非互換な MSFS レジスタを混在させている |
| AP-007 | TxStraddling | core | トランザクションがスコープなしで `await` 境界を跨いで生存している |
| AP-008 | ResourceStraddling | core | 線形リソース（ファイルハンドル、DB 接続）がスコープを超えて生存している |
| AP-009 | LifecycleRegression | core | 引用チェーンが厳密に低いライフサイクルランクへ回帰している |
| AP-010 | CveIncomplete | core | strict モードの cog に少なくとも 1 つの CVE 閉包軸が欠落している |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog が `MsfsStratum::LAbs` を宣言している（AFN-T α 違反） |
| AP-012 | InvariantViolation | ontology | 宣言された `BoundaryInvariant` が境界のトラフィックによって保存されていない |
| AP-013 | DanglingMessageType | ontology | メッセージ型がワイヤエンコーディングなしで宣言されている |
| AP-014 | UnauthenticatedCrossing | ontology | `Network` 境界に `BoundaryInvariant::AuthenticatedFirst` がない |
| AP-015 | DeterministicViolation | ontology | DST／リプレイテストが非決定論的プリミティブに依存している |
| AP-016 | CapabilityDuplication | ontology | `Linear` ケイパビリティが 2 回使用されている（多重度違反） |
| AP-017 | OrphanCapability | ontology | `Relevant` ケイパビリティが宣言されているが一度も行使されていない |
| AP-018 | MissingHandoff | ontology | 合成ケイパビリティが `composes_with` に記載されていない |
| AP-019 | FoundationDowngrade | ontology | 強い Foundation がブリッジなしで弱い Foundation を通過している |
| AP-020 | TimeBoundLeakage | ontology | `TimeBound` ケイパビリティが宣言された TTL を超えて生存している |
| AP-021 | PersistenceMismatch | ontology | 実際には永続的でない操作に対する `Persist` ケイパビリティ |
| AP-022 | CapabilityLaundering | ontology | マークされていない境界を介したマルチホップの特権昇格 |
| AP-023 | FoundationForgery | ontology | 宣言された Foundation が引用された公理コーパスと矛盾している |
| AP-024 | TransitiveLifecycleRegression | ontology | 推移的な `[T] → … → [H]` 引用チェーン |
| AP-025 | DeclarationDrift | ontology | 宣言された `@arch_module(...)` の Shape が推論された Shape と乖離している |
| AP-026 | FoundationContentMismatch | ontology | コード本体が外部の Foundation の構文要素を使用している |
| AP-027 | TemporalInconsistency | mtac | 不変条件がサンプリングされた 2 つの時点間で成立しない |
| AP-028 | CounterfactualBrittleness | mtac | 反事実的決定スワップの下で判定が脆弱である |
| AP-029 | MissedAdjoint | mtac | リファクタリングが逆随伴ペアなしで主張されている |
| AP-030 | UniversalPropertyViolation | mtac | 証拠（witness）のない普遍性の一意性の主張 |
| AP-031 | PhantomEvolution | mtac | 宣言された進化パスが充足不可能なトリガーを通過している |
| AP-032 | YonedaInequivalentRefactor | mtac | リファクタリングが観測者関手を変更している（米田非同値） |
| AP-033 | RetractedCitationUse | cve-ah | `[✗]` 撤回済み成果物を引用している（cve-architecture 仕様 §3.5） |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `@plan(...)` のない `[H]` 仮説（cve-architecture 仕様 §3.5） |
| AP-035 | InterpretationInMatureCorpus | cve-ah | strict モード／成熟コーパス内の `[I]` 解釈（cve-architecture 仕様 §3.4） |
| AP-036 | ObserverImpersonation | cve-ah | 観測者の役割がアサーションレジスタと不一致（cve-architecture 仕様 §6.7 L6） |
| AP-037 | BoundlessAudit | cve-ah | 宣言された `Purpose` のない Shape に対する strict モード監査（cve-architecture 仕様 §14.6） |
| AP-038 | ImplicitSubstrate | cve-ah | 宣言された `CognitiveSubstrate` のない strict `[T]` cog（cve-architecture 仕様 §1.5） |
| AP-039 | AnchoringOverextension | cve-ah | 宣言された `FormalAnchoring` のない非 CHL Foundation 下の `[T]` cog（cve-architecture 仕様 §4.5） |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 宣言された `SelfReferenceWitness` のない自己参照 `Shape` パターン（self ∈ composes_with / ケイパビリティ対象）（cve-architecture 仕様 §16；アーキテクチャ改訂不変条件 R4 を閉じる） |

## 3. アンチパターンの構造 {#3-the-anatomy-of-an-anti-pattern}

カタログの各エントリは同一の構造を持つ。カタログ自体が*篩型レベルの仕様*であり、すべてのパターンは述語、すべての診断は反例である。

```text
┌─ AP-NNN — name ──────────────────────────────────────────────┐
│                                                               │
│  Severity:    error / warning / hint                          │
│  Band:        core | ontology | mtac                          │
│  Phase:       arch-check | post-arch | bundle                 │
│  Stable:      yes (RFC-locked)                                │
│                                                               │
│  Predicate:   forall Shape s, DiagnosticContext ctx.          │
│               P(s, ctx) → defect                              │
│                                                               │
│  Diagnostic:  [error template with span pointers]             │
│                                                               │
│  Remediation: [canonical fix recipe]                          │
│                                                               │
│  Pin test:    smallest synthetic Shape that reproduces        │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

次の 3 つの特性が要（load-bearing）となる。

1. **RFC コードは安定している。** 文章による説明が書き直されても、`AP-001` は常に `CapabilityEscalation` を意味する。監査レポートを消費するツールは、このコードを永続的な識別子として信頼できる。
2. **述語は公開されている。** すべてのアンチパターンの述語は、カタログの外部から観測可能なサーフェスの一部である。このテーブルにエントリを持たない隠れたパターンが発火することはない。カタログの述語が正規のリファレンスであり、ドキュメントはそれを言い換えて説明している。
3. **ピンテスト（pin test）が存在する。** すべてのカタログエントリには、回帰ピン用の合成例が存在する。パターンがそのピンに対して発火しなくなった場合、監査ゲートは*偽陰性（false negative）*として検出する——このピンがカタログの静かな劣化を防ぐ。

## 4. 重大度レベル {#4-severity-levels}

パターンは次の 3 つの重大度レベルのいずれかで発火する。

- **Error** — ビルドが失敗する。cog が `strict` モードの場合、ほとんどのコアパターンとオントロジーパターンはエラーとなる。コンパイラはコードの出力を拒否する。
- **Warning** — ビルドは続行されるが、`verum audit` がそのパターンを報告する。ソフトモードで正当な回避策が存在し得るパターンに使用される（例：`AP-001 CapabilityEscalation` は `strict = false` のときは警告、strict モードではエラー）。
- **Hint** — 情報提供のみ。パターンは*候補*であり、追加のコンテキストによる確認待ちの状態にある。推論ヒント（例：「このケイパビリティを明示的に宣言することを検討せよ」）に使用される。

重大度は「パターン × cog」ごとに定まる。多くのパターンは `strict: true` でエラーに昇格し、ソフトモードでは警告にとどまる。この昇格は各 `check_*` 関数の `Severity` 選択にエンコードされている。`verum.toml` では `[ats_v.severity]` を通じてプロジェクト単位のオーバーライドが可能である。

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← error から降格
ap_019_foundation_downgrade = "error" # ← 常に error
```

一部のパターンは "warning" 未満に降格*できない*——それらを黙らせると健全性が損なわれるもの（信頼基盤に触れるほとんどのオントロジーパターン、およびすべての MTAC パターン）である。

## 5. フェーズ {#5-phases}

パターンはビルドの 3 つのフェーズで発火する。

- **arch-check** — アーキテクチャ型検査フェーズ中に cog ごとに実行される。ほとんどのコアパターンはここで発火する。
- **post-arch** — すべての cog が arch-check された後に、cog 間グラフを走査して実行される。推移的パターン（`AP-024 TransitiveLifecycleRegression`、`AP-022 CapabilityLaundering`）およびコーパスレベルの不変条件はここで発火する。
- **bundle** — 監査時に `verum audit --bundle` がプロジェクト全体を走査するときに実行される。MTAC パターンはプロジェクト全体のグラフに加えて時間的／反事実的／観測者サンプルを入力として必要とするため、ここで発火する（`DiagnosticContext::temporal_samples` / `counterfactual_pairs` / `yoneda_observer_diff` を参照）。

パターンのフェーズは固定されている。監査パイプラインはフェーズを順番に実行し、判定を集約する。

## 6. 抑制と例外 {#6-suppressions-and-exceptions}

ATS-V は、監査から可視な単一の抑制機構を提供している。

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

`@suppress` 属性の特徴は次の通りである。

- 特定の RFC コードを指定する（ワイルドカードは不可）。
- *必須の根拠文字列（rationale string）*を伴う。この根拠は監査記録に保存される。
- `verum audit` からパターンを*隠すことはない*。監査レポートには、抑制されたパターンがその根拠とともに個別に表示される。

グローバルな抑制フラグは存在しない。`#[allow(...)]` も存在しない。アーキテクチャ欠陥は常に観測可能である。

## 7. カタログの拡張 {#7-catalog-growth}

カタログは追記専用である。

- 新しいパターンはどのリリースでも追加できる。その際、次の未使用の RFC コードを取得する。
- 既存のパターンは、その*解説文*を書き直したり、診断メッセージを改善したりすることがある。
- 既存のパターンは、より精密な 2 つのパターンに*分割*されることがある（元のコードは*非推奨エイリアス*として保持される）。
- 既存のパターンは*重大度を下げる*ことはあっても、削除されることは決してない。
- 既存のパターンを*警告からエラーへ昇格*できるのはメジャーリリースにおいてのみであり、かつ非推奨化サイクルを経る必要がある。

この規律により、下流のコードベースに安定したターゲットが提供される。今日 `verum audit --arch-discharges` を通過するビルドは、strict なオプトインパターンを除き、将来のバージョンでも引き続き通過する。

## 8. 監査ゲート {#8-the-audit-gate}

`verum audit --arch-discharges` はカタログを実行し、構造化 JSON レポートを出力する。

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

このレポートは監査記録へのアーカイブに適している。スキーマバージョン 2 が現行のスキーマであり、古いスキーマバージョンはアダプタとして保持される。

## 9. デフォルトの重大度一覧 {#9-default-severity-at-a-glance}

よくある質問として、*「40 個のうちデフォルトでエラーになるのはいくつか？」*というものがある。デフォルト値は各 `check_*` 関数にエンコードされており、多くのパターンは `Shape.strict == true` のときに昇格する。以下のサマリは *strict モード*での内訳である。

| 重大度 | 件数 | パターン |
|----------|-------|----------|
| Error | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning | 6 | AP-010 (ソフトモードでの CveIncomplete), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint | 2 | AP-030 (UniversalPropertyViolation 候補), AP-032 (YonedaInequivalentRefactor 候補) |

クリーンなデフォルトモードのビルドは警告を 0 件にし、クリーンな strict モードのビルドではヒントも 0 件になる。多くのコードベースは cog ごとに段階的に strict モードを採用している（`@arch_module(strict: true)` 経由）。

## 10. Verum 側サーフェス {#10-verum-side-surface}

40 パターンカタログは、Verum 側では `core.architecture.anti_patterns` のファーストクラスの直和型として公開されている。

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... さらに 30 個のバリアント
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // 全 32 件
public fn anti_pattern_roster_size_invariant() -> Bool            // ピン: == 32
```

Verum の cog は `anti_pattern_full_roster()` を反復して実行時ウォークを構築できる（たとえば、コードベースがどのパターンをクリアしたかを記録するインプロセス監査 cog など）。ロスターサイズは `crates/verum_kernel/tests/k_arch_v_alignment.rs`（`pin_anti_pattern_code_count_canonical`）のクロスサイドテストによって固定されている——コードを追加するには、同じ変更セット内でカーネル側の `AntiPatternCode::full_list()` と Verum 側のロスターの両方を更新し、さらに `verum_kernel::arch_probe` で新しいパターンに実行可能な反例を与える必要がある（`every_roster_code_has_a_probe` は、どの実行でも反証できないロスターエントリを拒否する）。

関連する補助型は次の通りである。

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};
```

`AntiPatternViolation` は、人間が読めるテキストと機械可読な RFC コードという二重のペイロードを運び、ATS-V フェーズによって構造化されたコンパイラ診断として出力される。

## 11. 実装状況 {#11-implementation-status}

正規 40 パターンロスターの各コードには、カーネル側に対応する `check_*` 関数が存在する。対応関係は次の通りである。

| AP コード | 検査関数 | 実装ファイル |
|---|---|---|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

各検査関数は `Option<AntiPatternViolation>` を返す——`None` は述語が成立（違反なし）を意味し、`Some(v)` は構造化された診断情報を運ぶ。`check_all_anti_patterns` はすべての関数を走査して違反を集約する。`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function` にあるクロスサイドピンテストは、この表のすべてのエントリがソース内に対応する `pub fn check_*` を持つことを表明しており、列挙型と表が常に歩調を合わせて更新されるよう保証している。

## 12. パターンの解除方法 {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 引用は、あるパターンが強制されていることを証明するようカーネルに要請する。カーネルは、そのパターンの正規反例をライブチェッカー（アーキテクチャフェーズが呼び出すのと同じ `check_all_anti_patterns` エントリポイント）に対して**実行する**ことで応答し、その判定には次の両方の対照（control）が含まれる。

* 反例はそのパターンのコードとともに報告されなければならない。したがって、検査が削除されたり、未接続であったり、空虚（vacuous）であったりすると、解除は赤（失敗）になる。
* クリーンなベースラインは沈黙を保たなければならない。したがって、無差別に発火する検査も通過できない。

かつて単一の反証不能なスタンプを共有していた 40 個の主張は、こうして 40 個の個別に反証可能な事実となる。さらに判定には、引用によって受け入れられたのではなく*計算された*ことも明記される——これら 2 種類の証拠が何を意味し、監査でどのように集計されるかについては、[証明の誠実性（proof honesty）](/ja/docs/verification/proof-honesty#evidence-not-just-a-count)を参照のこと。

### 敵対的閉包公理 {#adversarial-closure-axioms}

宣言的パターンに加えて、Verum 側の cog `core.architecture.anti_patterns` は、宣言的サーフェスに対する既知の攻撃ベクトルを閉じるカーネル解除公理を宣言している。

- `kernel_arch_capability_ontology_check`（AT-1 を閉じる）——
  `Capability.CustomCapability(Text)` のレジストリ検証——このバリアントは `{ tag, schema }` レコードではなく 1 つの `Text` タグを保持する（`core/architecture/types.vr:241`）。
- `kernel_arch_theorem_cve_required`（AT-2 を閉じる）——
  `Lifecycle.Theorem(...)` は `strict` に関係なく CVE 閉包を要求する。
- `kernel_arch_yoneda_canonical_roster_complete`（AT-3 を閉じる）——
  米田判定には完全な正規 5-ロスターが必要である。
- `kernel_arch_consumes_format_check`（AT-5 を閉じる）——
  `consumes` フィールド形式の強制。

CVE 明確化衛生バンド（AP-033 .. AP-040）は独自のエンドポイントを持つ——`kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、および `kernel_arch_self_reference_check` である。

攻撃ベクトルの詳細な分析については、[敵対的脅威モデリング](../red-team.md)を参照のこと。

## 13. 相互参照 {#13-cross-references}

- [ケイパビリティ／合成コア（AP-001 .. AP-010）](./classical.md)
- [境界／ライフサイクル／ケイパビリティオントロジー（AP-011 .. AP-026）](./articulation.md)
- [様相時間アンチパターン（AP-027 .. AP-032）](./mtac.md)
- [監査プロトコル](../audit-protocol.md) ——ゲートの実行。
- [敵対的脅威モデリング](../red-team.md) ——10 個の攻撃ベクトルとその閉包公理。
- [運用化サーフェス](../operationalisation.md) ——アンチパターン列挙サーフェスを含む純粋データヘルパーの完全カタログ。
- [クロスサイドピンテスト](../cross-side-pin.md) ——ロスターサイズを 32 に固定するカーネル ↔ Verum 間の整合規律。
- [3 つの直交軸](../orthogonality.md) ——`AP-001` が計算特性システムとは異なるクラスの欠陥を捕捉する理由。
