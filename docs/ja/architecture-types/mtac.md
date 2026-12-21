---
sidebar_position: 12
title: "様相時間アーキテクチャ計算（MTAC）"
description: "アーキテクチャ上の決定が「いつ」下され、「誰が」それを観測し、「どの」様相のもとで成り立つかを推論します。6 つの MAL 演算子、5 つの正規観測者、6 つのアンチパターン。"
slug: "/ja/docs/architecture-types/mtac"
locale: "ja"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# 様相時間アーキテクチャ計算（MTAC） {#modal-temporal-architectural-calculus-mtac}

静的なアーキテクチャ型付けは、*今この瞬間に何が許可されているか* に答えます。実際のシステムではさらに、*それはいつ決定されたのか？*、*誰がそれを観測しているのか？*、そして *どのような様相のもとでそれが成り立つのか？* への答えも必要になります。**様相時間アーキテクチャ計算（MTAC：Modal-Temporal Architectural Calculus）** は、分岐時間、アーキテクチャ決定、Yoneda 観測者、および様相・時間修飾へと ATS-V を拡張するものです。

古典的な静的記法はアーキテクチャを形状空間（shape-space）内の 1 点として扱います。MTAC はアーキテクチャを関手（functor）として扱います。

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC は `core.architecture.mtac`（`crates/verum_kernel/src/arch_mtac.rs` に対応）にプリミティブを追加し、専用のアンチパターン群——*何を*ではなく*いつ*、*どの決定分岐のもとで*、そして*どの観測者に対して*に関わる欠陥——を強制します。6 つの MTAC アンチパターン（`AP-027` .. `AP-032`）はこのレイヤーに属します。

本ページでは、プリミティブ、5 つの正規観測者、6 つの様相アーキテクチャ論理（MAL：Modal Architectural Logic）演算子、および監査ゲートがそれらをどのように消費するかを解説します。

## 1. なぜ時間・様相レイヤーが必要なのか？ {#1-why-a-temporal-modal-layer}

純粋な静的型付けだけでは捕捉できない 3 つの具体的なバグクラスがあります。

### 1.1 時間的不整合 {#1-1-temporal-inconsistency}

サンプリングされた複数の時点にまたがって、cog のアーキテクチャ特性が安定して保たれない現象です。`t₀` で成り立っていたものが `t₁` までにドリフトしています。

例：ある cog の `temporal_samples` が、`TimePoint.Now` で `Foundation.Hott` を記録し、`TimePoint.Future(...)` で明示的な基盤ブリッジなしに `Foundation.Cubical` を記録している場合、軌跡全体にわたって `Always(FoundationStable)` 不変条件が破綻します。

これが [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027) です。

### 1.2 反事実的脆弱性 {#1-2-counterfactual-brittleness}

反事実的な決定ペアが明示的な安定性不変条件なし（`stability_invariants: []`）で宣言されているか、あるいは安定性不変条件が入れ替えの片方の分岐でのみ成り立つ（`HoldsBaseOnly` / `HoldsAltOnly`）現象です。

例：2 つのトランスポート選択または基盤選択の入れ替えを評価する際に、どの `ArchProposition`（`PublicApiUnchanged` や `FoundationStable` など）が入れ替えを生き延びなければならないかを宣言しない場合、証拠の不在から安定性を主張していることになります。

これが [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028) です。

### 1.3 普遍性違反 {#1-3-universal-property-violation}

一意性の証人を提示することなく、普遍性（universal-property）の一意性主張がなされる現象です（`claimed_universal_property` が設定されているのに `uniqueness_witness: None`）。証人を提示しなければ、その cog は Yoneda 正規モデルとして機能できません。

例：ある cog が因子分解（factorisation）に対する普遍性の一意性保証を主張しているにもかかわらず、一意性を解消する `uniqueness_witness` 識別子を提供していない場合です。

これが [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030) です。

## 2. MTAC プリミティブセット {#2-the-mtac-primitive-set}

Verum の `core.architecture.mtac` モジュール（`verum_kernel::arch_mtac` に対応）は、正規の MTAC 型を定義します。

```verum
public type TimePoint is
    | Past(Int)              // Unix エポック秒（具体的な過去）
    | Now                    // 現在の時点
    | Future(Int)            // 予測タイムスタンプ
    | Counterfactual(Text);  // 代替歴史分岐タグ

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // 種別
    | PeerCog(Text)          // モジュールパス
    | Stakeholder(Text)      // ロール
    | Auditor(Text)          // 監査種別
    | Adversary(Text);       // 脅威モデル

public type ArchProposition is
    | HasCapability(Text)    // ケイパビリティタグ
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // 許容時間幅（秒）

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` は（厳密な全順序ではなく）非線形の半順序を形成します。`time_point_precedes` は `Past(a) <= Past(b) < Now < Future(c) <= Future(d)` のように順序付けますが、異なる `Counterfactual(branch)` ラベル同士は比較不能です（`time_counterfactual_branches_isolated()`）。

カーネル側（`verum_kernel::arch_mtac`）では、`ModalAssertion::Counterfactual` と `ArchProposition::Custom` が同じタグ（`"counterfactual"` および `"custom"`）に一致する名前付き構造体フィールドを使用しており、双方の整合性は `crates/verum_kernel/tests/k_arch_v_alignment.rs` によってピン留めされています。

## 3. 5 つの正規観測者セット {#3-the-five-roster-observer-set}

MTAC の 5 つの正規観測者種別は網羅的であり、`observer_full_canonical_roster()` によって返されます（サイズは `observer_roster_size_invariant()` により 5 にピン留めされています）。アーキテクチャに適用されたアルゴリズム的 Yoneda の補題により、cog の `ModuleShape` は 5 つの観測者すべてへの射影によって一意に特徴付けられます（`core.architecture.yoneda.ShapeObservation` を参照してください）。

| 観測者 | タグ | 射影サーフェス |
|----------|-----|--------------------|
| **`EndUser(kind)`** | `end_user` | 公開インターフェース：`exposes` + `lifecycle`。 |
| **`PeerCog(module_path)`** | `peer_cog` | 合成メンバーシップ + 境界ケイパビリティ（`requires`、`exposes`）。 |
| **`Stakeholder(role)`** | `stakeholder` | 配備レベルのプロファイル：`at_tier`、`foundation`、`lifecycle`、永続化ケイパビリティ。 |
| **`Auditor(audit_kind)`** | `auditor` | 完全な `ModuleShape` 射影（最も厳格な観測者）。 |
| **`Adversary(threat_model)`** | `adversary` | 攻撃対象面：`exposes` + アウトバウンドネットワーク／実行ケイパビリティ。 |

これらの観測者は実行時権限システムでは*なく*、Yoneda 同値性および監査帰属のために用いられる表現可能関手（representable-functor）の射影です。リファクタリングが Yoneda 同値となるのは、5 つの正規観測者セットの全員が一致する場合のみです（`AT-3` 閉包 `kernel_arch_yoneda_canonical_roster_complete` は恣意的に選んだ部分集合を拒否します）。

監査クロニクルの散文における観測者レジスタの不一致は、CVE-AH 帯の [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) によって捕捉されます。これは観測者ロールが矛盾するレジスタで主張を行ったとき（たとえば `EndUser` の観測が監査者またはアーキテクチャ法則のレジスタで主張を行ったとき）に発火します。これは逆随伴なしに宣言されたアーキテクチャリファクタリングに対して発火する [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) とは区別されます。

## 4. 6 つの様相演算子 {#4-the-six-modal-operators}

6 つの `ModalAssertion` 演算子は**様相アーキテクチャ論理（MAL：Modal Architectural Logic）**を形成します——2 つの S4/S5 様相演算子、3 つの LTL 時間演算子、および 1 つの反事実条件法を組み合わせたものです。

| 演算子 | 記法 | 分類 | 運用上の意味 |
|----------|----------|----------------|---------------------|
| `Necessity(A)` | `□ A` | 様相（`modal_is_modal`） | すべての可能な未来／決定分岐において `A` が成り立たなければならない。 |
| `Possibility(A)` | `◇ A` | 様相（`modal_is_modal`） | 少なくとも 1 つの可能な未来／決定分岐において `A` が成り立つ。 |
| `Eventually(A)` | `◇F A` | 時間（`modal_is_temporal`） | ある将来の `TimePoint` において `A` が成り立つ。 |
| `Always(A)` | `□G A` | 時間（`modal_is_temporal`） | すべての将来の `TimePoint` において `A` が成り立つ。 |
| `Until(A, B)` | `A U B` | 時間（`modal_is_temporal`） | `B` が成り立つまで `A` が成り立ち続ける。 |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | 反事実（様相でも時間でもない） | 代替決定のもとで `A` が成り立っていたならば `B` が成り立つであろう。[反事実エンジン](./counterfactual.md)へ橋渡しする。 |

健全性ピン `modal_temporal_disjoint()` は、6 つのバリアント全体にわたって `modal_is_modal` と `modal_is_temporal` が厳密に互いに素であり、`CounterfactualImpl` が独自の分岐を占めることを強制します。

## 5. 診断コンテキスト {#5-the-diagnostic-context}

カーネルの `verum_kernel::arch_anti_pattern::DiagnosticContext` は、バンドルフェーズのチェッカーが消費する MTAC 入力スロットを保持します。

| `DiagnosticContext` 内のフィールド | 型（カーネル） | 追跡対象 |
|------------------------------|---------------|----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | 時間的安定性のために複数時点でサンプリングされた Shape。 |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | 決定の入れ替えと、宣言された `stability_invariants`。 |
| `refactorings_without_adjoint` | `Vec<String>` | 逆随伴の証人なしに主張されたリファクタリング。 |
| `claimed_universal_property` | `Option<String>` | cog に付与された普遍性の一意性主張。 |
| `uniqueness_witness` | `Option<String>` | `claimed_universal_property` を解消する証人項。 |
| `declared_evolutions` | `Vec<ArchEvolution>` | 宣言された将来の進化とそのトリガ文字列。 |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Yoneda 同値と主張されたリファクタリングに対する観測者ごとの一致フラグ。 |

各 MTAC アンチパターンは専用のスロットを消費し、CVE-AH 帯の `AP-036` は `observer_role_register_mismatches` を消費します。

| アンチパターン | 消費されるフィールド |
|--------------|-----------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. 随伴 — 型付き変換としてのリファクタリング {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` は[随伴アナライザ](./adjunctions.md)への入口であり、アナライザは **4 つの正規アーキテクチャ随伴**（および `CustomAdjunction(Text)`）を認識して保存・獲得マニフェストを報告します。

- **Inline ⊣ Extract**（`InlineExtract`） — モジュール／ヘルパーをインラインに畳み込む操作（左随伴）対 独立した cog へ抽出する操作（右随伴）。
- **Specialise ⊣ Generalise**（`SpecialiseGeneralise`） — ジェネリックなインターフェースを具体化する操作（左）対 具体的なものをジェネリックへ持ち上げる操作（右）。
- **Decompose ⊣ Compose**（`DecomposeCompose`） — cog をサブ cog へと分割する操作（左）対 サブ cog を 1 つへ統合する操作（右）。
- **Strengthen ⊣ Weaken**（`StrengthenWeaken`） — `preserves` 内の境界不変条件を厳格化する操作（左）対 緩和する操作（右）。

認識された各ペアについて、アナライザは鏡像対称性（`adjunction_witness_is_adjoint_of(f, g)`）を検証し、**保存・獲得マニフェスト**（`PreservedCoverage` および `GainedCoverage`）を出力します。監査クロニクルはこれらのマニフェストをアーカイブし、プロジェクトのアーキテクチャ進化履歴そのものを監査可能にします。

## 7. MTAC アンチパターン帯 {#7-the-mtac-anti-pattern-band}

6 つの MTAC アンチパターン（`AP-027` .. `AP-032`）はすべて**バンドルフェーズ**で発火します——これらは単一の静的モジュール AST ではなく、プロジェクトグラフ全体にわたって提供される複数時点の時間サンプル、決定ペア、リファクタリング証人、または観測者射影を必要とするためです。

概要は次のとおりです。

- **AP-027 TemporalInconsistency** — `temporal_samples` 内の 2 つ以上のサンプリング時点にまたがって基盤（Foundation）がドリフトしている（エラー）。
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair` が空の `stability_invariants` リストを宣言している（警告）。
- **AP-029 MissedAdjoint** — 対になる逆随伴なしにリファクタリングが宣言されている（警告）。
- **AP-030 UniversalPropertyViolation** — `uniqueness_witness: None` のまま普遍性の一意性主張がなされている（エラー）。
- **AP-031 PhantomEvolution** — 宣言された `ArchEvolution` が空または `"never"` のトリガを持っている（警告）。
- **AP-032 YonedaInequivalentRefactor** — Yoneda 同値と主張されたリファクタリングが、`yoneda_observer_diff` 内の少なくとも 1 つの観測者射影を変化させている（エラー）。

監査クロニクルの散文における観測者ロールのレジスタ不一致は、MTAC アンチパターンではなく CVE-AH 帯の [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) によって捕捉されます。

それぞれの完全な仕様は [様相・時間アンチパターン](./anti-patterns/mtac.md) に記載されています。

## 8. 具体例 — 進化と様相コミットメント {#8-worked-example-evolution-and-modal-commitments}

`core.architecture.mtac` のデータ型を Verum コード内で直接使用して、解決済みの鍵ローテーション決定、可逆的な進化パス、および反事実的安定性ペアを宣言する例を示します。

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

このデータに対して MTAC 検査が検証する内容は次のとおりです。

- `trigger` が空でなく `"never"` でもない（`"key_age_exceeds_90_days"`）ため、`AP-031 PhantomEvolution` は発火しません。
- `stability_invariants` が空ではない（`FoundationStable`、`PublicApiUnchanged`）ため、`AP-028 CounterfactualBrittleness` は発火しません。
- 双方の `Decision` 値が宣言済みオプションへ解決されているため、`decision_is_resolved` は `true` を返します。

属性レベルでは、`verum_kernel::arch_parse::parse_mtac_decision` により、パラメータなしのバリアント名（`TimePoint.Now`、5 つの `Observer` 名のいずれか、`ArchProposition.FoundationStable` / `PublicApiUnchanged`、および 6 つの MAL 様相のいずれか）を用いる補助的な `@mtac_decision(...)` 形式もパースできます。

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. なぜ MTAC は計算特性システムではなく ATS-V の一部なのか？ {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

自然な疑問として、*「なぜ MTAC は関数単位ではなくアーキテクチャレベルなのか？」* という点があります。理由は 2 つあります。

1. **粒度。** MTAC は*プロジェクトのライフタイム*にわたる決定と進化パスを追跡します——v1.0 で下された基盤や合成の決定が v3.5 でも構造を支え続けていることがあります。関数単位の様相アノテーションは、精度を高めることなくアノテーション負荷だけを増大させてしまいます。
2. **観測者射影。** 5 つの正規観測者セット（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）は、cog の `ModuleShape`（`exposes`、`requires`、`foundation`、`at_tier`、`lifecycle`、`composes_with`）を射影します。これらの射影は本質的に cog レベルおよびコーパスレベルのものです。

したがって MTAC はアーキテクチャサーフェスに位置し、そこでは決定・進化・観測者同値性が Shape 全体に対して検査され、監査クロニクルに記録されます。

## 10. 相互参照 {#10-cross-references}

- [MTAC アンチパターン（AP-027 .. AP-032）](./anti-patterns/mtac.md)
- [反事実推論](./counterfactual.md) — `CounterfactualPair` と `InvariantStatus` を評価するエンジン。
- [随伴](./adjunctions.md) — 4 つの正規アーキテクチャ随伴。
- [監査プロトコル](./audit-protocol.md) — MTAC プリミティブを消費するゲート（`--counterfactual`、`--adjunctions`、`--yoneda`、`--bundle`）。
- [操作的実装](./operationalisation.md) — `core.architecture.mtac` の純粋データヘルパーと健全性ピン。
- [3 つの直交軸](./orthogonality.md) — MTAC が関数単位ではなくアーキテクチャレベルである理由。
