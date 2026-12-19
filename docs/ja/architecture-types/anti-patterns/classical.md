---
sidebar_position: 2
title: "ケイパビリティ / 合成コア（AP-001 .. AP-010）"
description: "最初の 10 個の ATS-V アンチパターン: ケイパビリティ規律、合成代数、ライフサイクル順序、基盤ドリフト、レジスタ混在、トランザクション / リソースの跨ぎ、CVE 閉包の完全性。"
slug: "/ja/docs/architecture-types/anti-patterns/classical"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "0d81ed9a9e7166f5"
---

# ケイパビリティ / 合成コア（AP-001 .. AP-010） {#capability-composition-core-ap-001-ap-010}

バンド 1 では、8 つの [ATS-V プリミティブ](../primitives/overview.md)および [CVE 閉包](../cve/overview.md)規律から直接導かれるアーキテクチャ上の欠陥を扱います。このバンドのすべてのパターンは **arch-check** フェーズ（合成が考慮される前の cog ごとのチェック）で発火し、すべてのパターンには周囲のアーキテクチャを再設計することなく適用できる是正策が用意されています。

本ページは運用リファレンスであり、各エントリには正準アンチパターンカタログおよびそのパターン別述語から言い換えた正確な述語、具体例、コンパイラが出力する診断メッセージ、および正準的な是正策を記載しています。

カタログの全体構造については[アンチパターン概要](./overview.md)を、述語レベルの形式化については[検証 → 健全性ゲート](../../verification/soundness-gates.md)を参照してください。

---

## AP-001 — CapabilityEscalation {#ap-001}

**重大度:** strict モードではエラー、soft モードでは警告 · **フェーズ:** arch-check · **安定版導入:** v0.1

**述語.** `forall c ∈ inferred_used_capabilities(cog).
c ∈ Shape.requires`. cog の本体は、`@arch_module(requires: [...])` で宣言されていないケイパビリティを呼び出してはなりません。

**重要な理由.** ケイパビリティ宣言はアーキテクチャの監査証跡です。*宣言していない*ものを*使用する* cog は、未監査のサーフェスとなります。`@arch_module` 属性を読む監査者はその cog を無害と判断しますが、ランタイムはそれと矛盾することになります。

**診断メッセージ.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**是正策.** 推論されたケイパビリティを `requires` リストに追加するか、本体での使用を削除します。

```verum
// 変更前 — 本体は Database を使用するが、属性で宣言していない。
@arch_module(requires: [Logger])
module my_app.checkout;
fn process() -> Bool using [Database, Logger] { ... }

// 変更後 — 宣言が推論されたサーフェスと一致している。
@arch_module(requires: [Database, Logger])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.1

**述語.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
線形 / アフィンケイパビリティ（`@quantity(1)` の下にあるもの）は、発行スコープ内で厳密に 1 回消費されなければなりません。

**重要な理由.** 線形ケイパビリティは複製してはならないリソース（ワンショットトークン、クローズすべきファイルハンドル、行使すべき認可）をエンコードします。発行スコープの外へ漏洩させると多重度契約が破られ、呼び出し側が誤って二重使用してしまう恐れがあります。

**診断メッセージ.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**是正策.** スコープ内でケイパビリティを消費するか、複製が許容される場合は `@quantity(1)` を `@quantity(omega)` に変更します。

---

## AP-003 — DependencyCycle {#ap-003}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.1

**述語.** `acyclic(composes_with_graph)`. cog は `@arch_module(composes_with: [...])` 宣言のいかなる循環にも関与してはなりません。

**重要な理由.** アーキテクチャ合成はグラフではなく森（forest）です。循環は、アーキテクチャに整礎な構築順序が存在しないことを意味します — cog 群が基底ケースなしに相互依存しています。これは多くの場合、循環を断ち切るべきプロトコル境界が欠落していることを示します。

**検出.** Tarjan スタイル: 当該 cog を含むいかなる循環（自己ループ、または強連結成分を形成する 2 つ以上の cog）もトリガーとなります。下流にある*何らかの*循環成分への単なる到達可能性はトリガーに**なりません** — 問題となるのは「この cog が循環に関与しているか？」であり、「下流に循環を観測しているか？」ではありません。

**診断メッセージ.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**是正策.** プロトコル境界（両方の cog が使用する `type ... is protocol { ... }`）を導入するか、共有される関心事を第 3 の cog に抽出して循環を断ち切ります。

---

## AP-004 — TierMixing {#ap-004}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.1

**述語.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
ティア互換性（`Tier::compatible_with` に基づく）:

- 同一ティアの合成は常に互換性があります。
- `MultiTier { allowed }` は `allowed` に含まれるすべてのティアと互換性があります。
- `Check` ティアは、いかなる実ランタイムティアとも互換性がありません（型チェック専用であり、何も実行されません）。
- `@arch_tier_bridge` のない異なるティア間は互換性がありません。

**重要な理由.** Tier 0（インタプリタ）、Tier 1（AOT）、および Tier 2（GPU）は、異なる実行セマンティクス、呼び出し規約、およびランタイム不変条件を持ちます。ブリッジなしでティアを跨ぐと、暗黙のうちに未定義動作を引き起こします。

**是正策.** `at_tier` を呼び出し先ティアを含む `MultiTier` に変更するか、ブリッジの保存契約を記述する明示的な `@arch_tier_bridge` アノテーションを導入します。

---

## AP-005 — FoundationDrift {#ap-005}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.1

**述語.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
2 つの cog が合成できるのは、それらの基盤が同一であるか、一方が他方に*直接包含されている*場合（正準包含のみ: CIC ⊃ MLTT、Cubical ⊃ HoTT）に限られます。パラダイムを跨ぐ合成には、`@framework(bridge_corpus, ...)` によって引用される明示的な関手ブリッジ（functor-bridge）が必要です。

**重要な理由.** 基盤にはメタ理論的強度の仮定が伴います。HoTT の cog と ZFC のみの cog を合成すると、明確に異なる宇宙上昇（universe ascent）/ 累積性（cumulativity）規律が混在することになり、ブリッジなしでは一方の基盤で証明された定理を他方で引用できません。

**是正策.** 基盤を揃える（合成する cog を同じ基盤に移す）か、述語を忠実に翻訳する関手ブリッジ宣言を追加します。

---

## AP-006 — RegisterMixing {#ap-006}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
CVE §6.7（L6 反哲学的（antiphilosophical）不変条件）に従い、形式定理は権威への訴え、現象学的、伝統的、解釈的、または存在論的宣言のソースを荷重を担う正当化根拠として引用してはなりません。禁止レジスタの分類法は [`ForbiddenRegisterKind`](../../reference/glossary) です。

**重要な理由.** 形式証明の荷重を担う正当化根拠は、構造的 / カーネル解消済み / 形式引用済みでなければなりません。権威への訴え（「X がそう言った」）は証明レベルにおけるアーキテクチャ上の欠陥であり、推移的引用規律の下で合成できません。

**是正策.** 禁止レジスタの引用を、構造的 / カーネル解消済み / 形式引用済みの参照に置き換えます。監査ツールの `verum audit --arch-discharges` レポートに正確な引用箇所が記録されます。

---

## AP-007 — TxStraddling {#ap-007}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall tx : Affine. !crosses_async(tx)`.
アフィントランザクション（`@quantity(1)` の下で保持されるもの）は、その非同期スコープを超えて存続してはなりません。

**重要な理由.** `await` ポイントを跨いで保持されるトランザクションは曖昧になります — 一時停止したタスクは引き続きトランザクションのロックを保持しているのでしょうか？ 非同期ランタイムによって答えが異なるため、アーキテクチャ規則は構造的禁止によってこの曖昧さを排除します。

**是正策.** await ポイントの前にコミット / ロールバックするか、構造化並行性によってスコープが強制されるよう `nursery { ... }` 内にトランザクション保持ブロックを再構成します。

---

## AP-008 — ResourceStraddling {#ap-008}

**重大度:** エラー · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `forall h : LinearResource. !escapes_scope(h)`.
ファイルハンドル、データベース接続、ミューテックスなど、すべての線形リソースは発行スコープ内で解放されなければなりません（明示的にクローズするか、スコープ終了時にドロップします）。

**重要な理由.** 線形リソースには型システムが追跡する不変条件があります。クローズされたファイルハンドルは読み取り可能であってはならず、解放されたミューテックスは二度保持されてはなりません。リソースをスコープ外へ漏洩させることは、それらの不変条件を強制できないコンテキストへと漏洩させることを意味します。

**是正策.** リソースを `using { ... }`（Verum の RAII 構文）でラップするか、すべての成功パスで解放されるように再構成します。

---

## AP-009 — LifecycleRegression {#ap-009}

**重大度:** エラー · **フェーズ:** post-arch · **安定版導入:** v0.1

**述語.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≥ cited.lifecycle.rank()`.
より成熟した成果物は、成熟度の低い成果物を引用してはなりません。順位は固定されています（`Lifecycle::rank` に基づく）:
`[T] > [D] = [C] > [P] > [H] > [I] > [✗] > Obsolete`。

**重要な理由.** 引用は荷重を担う強度を伝播します。定理 `[T]` が仮説 `[H]` を引用すると、その定理の強度は仮説と同程度にしかなりません。成熟したコーパスであることを謳う文書が、後方引用によって暗黙のうちに自身を弱めてはなりません。

**診断メッセージ.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle regression: Theorem("v1.0") cites Hypothesis(Medium)
  cited cog `my_app.experimental.zk_proof` lifecycle is below citing.
  Maturity rank diff = 4 (Theorem ranks 6, Hypothesis ranks 2).
```

**是正策.** 引用先の成果物を少なくとも引用元の順位まで成熟させるか、引用元の成果物を明示的にダウングレードします。監査記録（audit chronicle）はすべての意図的なダウングレードを記録します。

---

## AP-010 — CveIncomplete {#ap-010}

**重大度:** strict モードおよび `Lifecycle.Theorem` ではエラー、soft モードでは警告 · **フェーズ:** arch-check · **安定版導入:** v0.2

**述語.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`、および無条件に `Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`。
いずれかの前提を満たす cog は、3 つの CVE 閉包軸すべてを宣言しなければなりません。

- **C** — 構成的証人（Constructive witness: 関数またはコンストラクタパス）。
- **V** — 検証戦略（Verification strategy: 9 つの `@verify(...)` ラダー段階のいずれか）。
- **E** — 実行可能成果物（Executable artefact: エントリポイントまたは監査コマンド）。

soft モードの cog は欠落した軸があってもかまいません（警告） — **ただし** `Lifecycle.Theorem(…)` を宣言している場合を除きます。`[T]` ステータスは定義上 CVE⁺ のコミットメントであるため（[Lifecycle §4.1](../primitives/lifecycle.md) を参照）、いずれかの軸が欠落した Theorem は **`strict` フラグにかかわらずエラー**となります（[AT-2 レッドチーム閉包](../red-team.md)）。不在の基盤の上に置かれた荷重を担う主張を拒否することこそ、このチェックが存在する理由です。まだその段階に達していない cog は、代わりに `Definition`、`Conditional(…)`、または `Postulate(…)` でその旨を示します。

**重要な理由.** CVE 閉包は運用上のエンジニアリング契約です。すべての主張には構成的証人、検証メカニズム、および実行可能成果物が伴います。軸が 1 つでも欠けていると、その主張は CVE 規律の下で合成できません。

**是正策.** 欠落している軸を追加します — レコード表記

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

またはフラットフィールド `cve_closure_C: "…", cve_closure_V_strategy: Certified, cve_closure_E: "…"`（どちらの表記も同じ 3 つ組を生成します）のいずれかを使用します — **あるいは**、正直なステータス（`Definition` / `Conditional` / `Postulate` / `Plan` / `Hypothesis`）へとライフサイクルを降格させます。意図的に部分的である非 Theorem の cog については、`strict: false` にすることで警告レジームが維持されます。

---

## 関連項目 {#see-also}

- [アンチパターンカタログ概要](./overview.md) — 全 32 エントリの表を含む索引ページ。
- [境界 / ライフサイクル / ケイパビリティ存在論（AP-011..AP-026）](./articulation.md)
- [様相・時相アンチパターン（AP-027..AP-032）](./mtac.md)
- [CVE 3 軸閉包](../cve/overview.md)
- [ATS-V プリミティブ — ケイパビリティ、基盤、ティア、ライフサイクル](../primitives/overview.md)
