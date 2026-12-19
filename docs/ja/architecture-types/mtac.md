---
sidebar_position: 12
title: "様相時間アーキテクチャ計算（MTAC）"
description: "アーキテクチャ上の決定が「いつ」下され、「誰が」それを観測し、「どの」様相のもとで成り立つかを推論します。6 つの様相演算子、5 つの観測者ロール、6 つのアンチパターン。"
slug: "/ja/docs/architecture-types/mtac"
locale: "ja"
canonicalId: "architecture-types/mtac"
canonicalSha256: "25f5111d951d49d6"
---

# 様相時間アーキテクチャ計算（MTAC） {#modal-temporal-architectural-calculus-mtac}

静的なアーキテクチャ型付けは、*今この瞬間に何が許可されているか* に答えます。実際のシステムではさらに、*それはいつ決定されたのか？*、*誰がそれを見たのか？*、そして *どのような様相のもとでそれが成り立つのか？* への答えも必要になります。**様相時間アーキテクチャ計算（MTAC：Modal-Temporal Architectural Calculus）** は、時間、観測者ロール、および様相修飾へと ATS-V を拡張するものです。

MTAC は、静的チェッカーが*新しいクラス*のアンチパターン——*何を*ではなく*いつ*および*誰によって*に関わる欠陥——を強制するためのプリミティブを追加します。6 つの MTAC アンチパターン（AP-027 .. AP-032）はこのレイヤーに属します。

本ページでは、プリミティブ、様相演算子、5 つの正規観測者ロール、および監査ゲートがそれらをどのように消費するかを解説します。

## 1. なぜ時間・様相レイヤーが必要なのか？ {#1-why-a-temporal-modal-layer}

純粋な静的型付けだけでは捕捉できない 3 つの具体的なバグクラスがあります。

### 1.1 時間的不整合 {#1-1-temporal-inconsistency}

サンプリングされた 2 つの時点にまたがって、あるアーキテクチャ不変条件が成り立たなくなる現象です。cog の宣言された性質が時間的に安定しておらず、`t₀` で真だったものが `t₁` ではもはや成り立ちません。

例：セッション開始時の cog の `requires` セットには `Read(Session)` が含まれていたのに、セッション終了時には同じ cog が `Persist(Session)` を読み取っている——「この cog は一時状態のみを読み取る」という不変条件が `t₀` では真であり、`t₁` では偽になっています。

これが [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027) です。

### 1.2 反事実的脆弱性 {#1-2-counterfactual-brittleness}

反事実的な決定の入れ替えのもとで、判定が脆く崩れる現象です。1 つの決定だけを変えた同じシナリオで判定が反転し、アーキテクチャが意思決定の小さな変動に対して頑健ではありません。

例：「同じ脅威モデルのもとで、AES-256 を選べば監査に合格するが、AES-128 を選ぶと不合格になる」——脅威モデルが自由変数として扱うパラメータに対して判定が脆弱です。

これが [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028) です。

### 1.3 普遍性違反 {#1-3-universal-property-violation}

一意性の証人を提示することなく、普遍性（universal-property）の一意性主張がなされる現象です。「P を満たす X が一意に存在する」——証人を提示しなければ、その主張は検証不能です。

例：ある cog が自然変換を提示することなく「我々の圏においてフロベニウス随伴は一意な単位と余単位の証人を持つ」と主張している場合です。

これが [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030) です。

## 2. MTAC プリミティブセット {#2-the-mtac-primitive-set}

Verum の証明カーネルは 7 つの MTAC プリミティブを備えています。

```verum
public type TimePoint is { value: Int };

public type Decision is {
    point:           TimePoint,
    by_observer:     Observer,
    proposition:     ArchProposition,
    modality:        ModalAssertion,
};

public type Observer is
    | Architect
    | Auditor
    | Developer
    | Operator
    | Adversary;

public type ModalAssertion is
    | Necessarily(prop: ArchProposition)        // □ P
    | Possibly(prop: ArchProposition)           // ◇ P
    | Before(point: TimePoint, prop: ArchProposition)
    | After(point: TimePoint, prop: ArchProposition)
    | Counterfactually(prop: ArchProposition)
    | Intentionally(prop: ArchProposition);

public type ArchProposition is
    | InvariantHolds(name: Text)
    | CapabilityGranted(cap: Capability)
    | LifecycleAt(stage: Lifecycle)
    | Composes(a: Text, b: Text);

public type ArchEvolution is {
    decisions: List<Decision>,
};

public type CounterfactualPair is {
    base:           ArchEvolution,
    counterfactual: ArchEvolution,
};

public type AdjunctionWitness is {
    left:  Text,
    right: Text,
    proof: Text,
};
```

これら 7 つのプリミティブが一体となって、*いつ、誰によって、どの様相のもとで* を表現するための語彙を形成します。

## 3. 5 つの観測者ロールセット {#3-the-five-roster-observer-set}

MTAC の 5 つの正規観測者ロールは網羅的です。すべてのアーキテクチャ上の決定は、次のいずれか 1 つだけに帰属します。

| 観測者 | 役割 |
|----------|--------------|
| **Architect** | トップレベルのアーキテクチャ決定を下し、正規の Shape ポリシーを設定する。 |
| **Auditor** | 監査プロトコルに照らして決定を検証し、承認クロニクルを生成する。 |
| **Developer** | アーキテクチャのもとでコードを実装し、作業範囲内の不変条件を精緻化する。 |
| **Operator** | 配備されたシステムを運用し、実行時状態を観測する。 |
| **Adversary** | 不変条件の破壊を試みる。脅威モデル上のペルソナ。 |

これらのロールは権限システム*ではなく*、**物語的（ナラティブ）規律**です。同じ命題を主張していても、「by Operator」とタグ付けされた決定は「by Architect」とタグ付けされた決定と区別されます。監査クロニクルは*誰が*各判断を下したかを記録し、レビュアーが責任の所在を帰属できるようにします。

観測者ロールの不整合は、CVE-AH 帯の [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) によって捕捉されます。これはロール A がロール B のレジスタで主張を行ったとき——たとえば、Developer レベルの決定が明示的な昇格なしに Architect レベルの権限を主張したとき——に発火します。[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) とは区別されます：AP-029 はアーキテクチャ決定そのもの（逆随伴を伴わずにリファクタリングが主張されている場合）に対して発火するのに対し、AP-036 は観測者レジスタと主張内容が食い違う監査クロニクルの記述に対して発火します。

## 4. 6 つの様相演算子 {#4-the-six-modal-operators}

6 つの様相演算子は、様相論理の小さな断片に 2 つのアーキテクチャ領域固有の演算子を加えたものに対応します。

| 演算子 | 読み方 | 運用上の意味 |
|----------|---------|---------------------|
| `Necessarily(P)` (□P) | 「P はすべての世界で成り立たなければならない」 | 強い不変条件。すべての実行パスを通じて構造を支える。 |
| `Possibly(P)` (◇P) | 「P はある世界で成り立つ」 | 到達可能性。「この設計は X を許容する」といった表現に有用。 |
| `Before(t, P)` | 「P は時刻 t より前に成り立つ」 | 時間的先行関係。 |
| `After(t, P)` | 「P は時刻 t より後に成り立つ」 | 時間的後続関係。 |
| `Counterfactually(P)` | 「反事実のもとで P が成り立つであろう」 | [反事実エンジン](./counterfactual.md)への橋渡し。 |
| `Intentionally(P)` | 「P は設計によって意図的に成り立つ」 | 意図的な性質と偶発的な性質を区別する。 |

最初の 4 つは標準的な様相論理に由来します。最後の 2 つは領域固有であり、`Counterfactually` は MTAC を反事実エンジンと統合し、`Intentionally` は「意図された設計」を「偶然の観測事実」から区別します。

## 5. 診断コンテキスト {#5-the-diagnostic-context}

Verum の `DiagnosticContext` は、既存の診断状態に加えて 7 つの MTAC 固有フィールドを保持します。

| フィールド | 追跡対象 |
|-------|----------------|
| `current_observer` | 現在その診断を駆動している観測者。 |
| `time_point_lower_bound` | 診断が適用される最も早い時刻。 |
| `time_point_upper_bound` | 診断が適用される最も遅い時刻。 |
| `modal_assertion` | この箇所で有効な様相修飾。 |
| `proposition` | 診断が対象とする命題。 |
| `arch_evolution` | 検査対象の決定列。 |
| `counterfactual_pair` | （存在する場合）`(base, counterfactual)` のペア。 |

これらのフィールドは、6 つの MTAC アンチパターン検査によって消費されます。

| アンチパターン | 消費されるフィールド |
|--------------|-----------------|
| AP-027 TemporalInconsistency | `current_observer`, `time_point_*`, `proposition` |
| AP-028 CounterfactualBrittleness | `counterfactual_pair`, `modal_assertion` |
| AP-029 MissedAdjoint | `arch_evolution` |
| AP-030 UniversalPropertyViolation | `modal_assertion`, `proposition` |
| AP-031 PhantomEvolution | `arch_evolution`, `time_point_*` |
| AP-032 YonedaInequivalentRefactor | `counterfactual_pair`, `proposition`, `current_observer` |
| AP-036 ObserverImpersonation (CVE-AH) | `current_observer` |

## 6. 随伴 — 体系化された `Counterfactually` {#6-adjunctions-counterfactually-made-systematic}

`Counterfactually(P)` 様相演算子は、[随伴アナライザ](./adjunctions.md)への入口です。このアナライザは **4 つの正規アーキテクチャ随伴** を認識し、それらの保存・獲得マニフェストを報告します。

- **Inline ⊣ Extract** — 関数をインライン展開して畳み込む操作（左随伴）対 メソッドを独立モジュールへ抽出する操作（右随伴）。
- **Specialise ⊣ Generalise** — ジェネリックなインターフェースを具体化する操作（左）対 具体的なものをジェネリックへ持ち上げる操作（右）。
- **Decompose ⊣ Compose** — cog をサブ cog へと分割する操作（左）対 サブ cog を 1 つへ統合する操作（右）。
- **Strengthen ⊣ Weaken** — 事前条件を厳格化する操作（左）対 事前条件を緩和する操作（右）。

認識された各ペアについて、アナライザは**保存・獲得マニフェスト**——その移動においてどの不変条件が保存され、どの責務が解除され、どの責務が新たに獲得されるか——を生成します。監査クロニクルはこれらのマニフェストをアーカイブし、プロジェクトのアーキテクチャ進化履歴そのものを監査可能にします。

## 7. MTAC アンチパターン帯 {#7-the-mtac-anti-pattern-band}

6 つの MTAC アンチパターン（AP-027 .. AP-032）はすべて**バンドルフェーズ**で発火します——これらは監査クロニクルにおける決定の時間的順序を含め、プロジェクトグラフ全体を入力として必要とするため、インクリメンタルコンパイル中には発火できません。

概要は次のとおりです。

- **AP-027 TemporalInconsistency** — サンプリングされた 2 つの時点にまたがってアーキテクチャ不変条件が成り立たず、cog の宣言された性質が時間的に安定していない。
- **AP-028 CounterfactualBrittleness** — 反事実的な決定の入れ替えのもとで判定が脆弱である（1 つの決定だけを変えた同一シナリオで判定が反転する）。
- **AP-029 MissedAdjoint** — 対になる逆随伴が文書化されないままリファクタリングが主張されており、その変更が不可逆である。
- **AP-030 UniversalPropertyViolation** — 一意性の証人なしに普遍性の一意性主張がなされている。
- **AP-031 PhantomEvolution** — 宣言された進化パスが充足不能なトリガを通過している（到達不可能な条件に依存するステップがある）。
- **AP-032 YonedaInequivalentRefactor** — Yoneda のもとで観測者同値と主張されたリファクタリングが実際には観測者関手（observer-functor）を変化させており、外見の Shape は同じでも観測者間で判定が食い違っている。

観測者ロールのレジスタ不一致（Developer が Architect のレジスタで主張するなど）は MTAC アンチパターンではなく CVE-AH 帯の [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) によって捕捉されます——AP-036 は散文レベルのレジスタ衝突で発火するのに対し、MTAC 帯はアーキテクチャ決定そのものに対して発火するため、この区別は重要です。

それぞれの完全な仕様は [様相・時間アンチパターン](./anti-patterns/mtac.md) に記載されています。

## 8. 具体例 — 時間契約 {#8-worked-example-a-temporal-contract}

実例として、*すべての鍵は作成から 90 日以内にローテーションされなければならない* と宣言する鍵ローテーションシステムを考えます。MTAC エンコーディングは次のようになります。

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@mtac(
    decision: Decision {
        point:       TimePoint { value: 0 },           // 作成時刻
        by_observer: Observer.Operator,
        proposition: ArchProposition.InvariantHolds("key_rotated"),
        modality:    ModalAssertion.Before(
            point: TimePoint { value: 90 * 86400 },    // 90 日後
            prop:  ArchProposition.InvariantHolds("key_rotated"),
        ),
    }
)
module my_app.crypto.key_rotation;
```

このアノテーションは次のように読めます：*90 日の期限前に `key_rotated` 不変条件が成り立つことを保証する責任は Operator にある*。監査ゲートは以下を検査します。

- Decision が `by_observer` を持っているか（`Operator` を持っている）。✓ AP-028 は発火しません。
- 様相が `Before(90d, P)` であり、時間的に整礎（well-founded）であるか。✓ AP-031 は発火しません。
- 命題がプロジェクト全体で一貫しているか。✓ AP-030 は発火しません。

もし Operator が 90 日以内にローテーションを怠れば、実行時観測によって期限*後*に不変条件違反が検出されます——しかし、アーキテクチャ型システムはすでにその責務を文書化済みです。時間契約は監査クロニクルの一部となっているのです。

## 9. なぜ MTAC は計算特性システムではなく ATS-V の一部なのか？ {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

自然な疑問として、*「なぜ MTAC は関数単位ではなくアーキテクチャレベルなのか？」* という点があります。理由は 2 つあります。

1. **粒度。** MTAC は*プロジェクトのライフタイム*にわたる決定を追跡します——v1.0 で下された決定が v3.5 でも構造を支え続けていることがあります。関数単位の様相アノテーションは、精度を高めることなくアノテーション負荷だけを増大させてしまいます。
2. **観測者への帰属。** 5 つの観測者ロールセットは、関数レベルではなく *cog* レベル（またはプロジェクトレベル）に適用される物語的概念です。Architect ロールは関数ごとに変化するものではありません。

したがって MTAC はアーキテクチャサーフェスに位置し、そこでは決定が *cog ごとに 1 度宣言* され、*決定ごとに 1 度帰属* されます。これにより物語的規律はスケールするのです。

## 10. 相互参照 {#10-cross-references}

- [MTAC アンチパターン（AP-027 .. AP-032）](./anti-patterns/mtac.md)
- [反事実推論](./counterfactual.md) — `Counterfactually` 様相が入力を与えるエンジン。
- [随伴](./adjunctions.md) — 4 つの正規アーキテクチャ随伴。
- [監査プロトコル](./audit-protocol.md) — MTAC プリミティブを消費するゲート。
- [3 つの直交軸](./orthogonality.md) — MTAC が関数単位ではなくアーキテクチャレベルである理由。
