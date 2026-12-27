---
sidebar_position: 8
title: 証明コーパス
description: "Verum 上での大規模証明コーパスの構成 — レイアウト、階層化、ステータス追跡、リリースゲート CI。"
locale: "ja"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/ja/docs/verification/proof-corpora"
---

# 証明コーパス {#proof-corpora}

Verum の検証基盤 — 階層化された `@verify(...)` ディスパッチ、`@framework(name, "citation")` 公理帰属、LCF スタイルの `verum_kernel`、`verum audit --framework-axioms`、`verum audit --proof-honesty`、および `verum check-proof` — は、**あらゆる**大規模証明コーパスをサポートするように設計されています。

このページでは、Verum 上の証明コーパスがどのようなものかを説明します。具体的には、cog レイアウト、信頼度による定理の階層化、CI で強制される監査インベントリ、そしてすべての信頼仮定と証明書をリプレイ可能に保つ公開ワークフローについて解説します。

## クイックスタート {#quick-start}

基底補題とそこから導出される定理をまとめて検証する、最小構成の階層化コーパスファイルを実行してみましょう。

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## 証明コーパスとは {#what-a-proof-corpus-is}

証明コーパスとは、Verum のパッケージレジストリにおける 1 つの cog として構成される外部プロジェクトであり、次の要件を満たすものです。

1. 定義された数学分野または科学分野にまたがる `theorem`、`lemma`、`corollary`、および `axiom` 項目の集合を宣言する。
2. `verum audit --framework-axioms` によって信頼境界を列挙でき、`verum audit --framework-conflicts` によって相互整合性を検査できるように、`@framework(name, …)` タグによって宣言を階層化する。
3. リリースゲート対象の定理には `@verify(certified)` 戦略を選択し、内部補題にはそれより下位の戦略（`fast` / `static` / `formal` / `proof` / `thorough`）を選択する。
4. 信頼カーネル（`verum check-proof`）を通じてネイティブ証明証明書（`verum-native/1`、`.vproof`）をリプレイし、認められたすべての仮定およびソースとの対応関係を明示的に保つ。

コーパスは標準ライブラリの拡張ではなく、Verum の*利用者*です。Verum の標準ライブラリはプリミティブ（`core.math`、`core.theory_interop`、`core.proof.tactics`、`core.verify`）を提供し、コーパスはそれらを組み合わせて専門分野ごとの定理ライブラリを構築します。

## 標準的なレイアウト {#typical-layout}

Verum の証明コーパスは、いくつかの構成規約を備えた通常の cog です。

- 研究プロファイルのマニフェスト（タイムアウト、`[verify]` のデフォルトと名前付きプロファイル、許可されたフレームワーク公理セット）を含む `Verum.toml`。
- 基礎から段階的に階層化された内容へと分割された `src/` サブディレクトリ群。物理系・圏論系コーパスで使われる代表的な層名は次のとおりです。
    - **foundations** — コーパスの基本型、不変条件、収支方程式。
    - **combinatorial** — 解析層を下支えする数え上げまたは有限構造の内容。
    - **analytical** — 指数、漸近挙動、収束（Banach 以上）。
    - **statistical** — エントロピー、計量、情報理論的内容。
    - **categorical** — Grothendieck サイト、cohesive モダリティ、∞-トポス閉包（フレームワーク条件付き）。
    - **hott** — Lawvere 不動点流の自己言及、パス値定理、HoTT 固有の同一性推論。
    - **core_theorems** — コーパスの中心となる最上位の結果。
    - **fundamental_closures** — 下流の利用者が引用するリリースゲート対象の主要定理。
- 回帰テスト、数値リファレンスとの交差検証、および改変された結論が拒否されることを確認するネガティブコントロールを含む `tests/` ツリー。
- `verum check-proof` で検査されるネイティブ `.vproof` 証明書（および `verum export --to typed-ir` や `verum export --to owl2-fs` で生成される型付き IR・OWL 2 オントロジー出力）を格納する `certificates/` ツリー。
- `verum audit` および `verum verify --ladder --ladder-format json` から出力される機械生成の監査レポート。

このレイアウトに従うコーパスはいずれも、後述するリリースゲート CI の対象となります。

## 階層化 {#stratification}

厳密コアの内容とフレームワーク条件付きの内容が混在するコーパスでは、定理を 4 つの層（Stratum）に階層化します。

| 層（Stratum）                 | 説明 |
|-------------------------------|------|
| **厳密コア（Rigorous core）** | Verum の依存型 / 篩型 / キュービカル型理論の内部で第一原理から証明可能。最高厳密性の層であり、定理自体に `@framework` タグは付かない。 |
| **フレームワーク条件付き（Framework-conditional）** | 外部数学フレームワーク（例: Lurie HTT、Schreiber DCCT、Connes 再構成、Petz 分類、Arnold–Mather カタストロフィー、Baez–Dolan コヒーレンス）から仮定された結果に依存する。このような依存関係はすべて `@framework(name, "citation")` で宣言される。 |
| **階層化 / 解釈的（Stratified / interpretive）** | 厳密性が混在する内容 — 一部は厳密で、一部は解釈的であり、認証済みコアから明確に分離される。 |
| **その他（Miscellaneous）**   | 歴史的注記、系、定義の展開。 |

`@framework` マーカーにより、これらの層は機械的に検査可能になります。`verum audit --framework-axioms` はコーパス内のすべてのフレームワーク条件付き宣言をその引用とともに列挙し、`verum audit --framework-conflicts` は両立しない基礎の組合せ（UIP と一価性（univalence）の併用など）を拒否します。

## コーパスにおいて Verum の各機能が重要な理由 {#why-every-verum-feature-matters-for-a-corpus}

| Verum の機能            | コーパスでの利用箇所 |
|-------------------------|----------------------|
| **篩型**                | `type FiniteDim is Dimension { self == 7 };` によって領域制約を型レベルに固定し、実行時チェックなしで検証エンジンがすべての呼び出し箇所の整合性を証明解消します。 |
| **依存 Σ / Π**          | 長さ添字付き配列（例: Kraus 演算子列）、タワー構成のための Π 型、スペクトル三つ組データのための Σ 型。 |
| **キュービカル HoTT**   | パス値定理（`Path<A>(ρ*, φ(ρ*))` は公理的ではなく計算的です）。難問のメタ論証（Gödel-Lawvere 正値性）にはパス型が必要です。 |
| **`@framework(...)`**   | Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan からのすべての引用が型付き属性になります。`verum audit --framework-axioms` がその正確な集合を列挙します。 |
| **`verum verify`**      | 検証ケイパビリティルータ経由で篩型および `ensures` の証明義務を解消し、13 戦略のラダー全体にわたって `@verify(...)` 注釈を評価します（`--ladder`）。ステップが失敗すると、診断情報に反例が自動的に表示されます。 |
| **`verum check-proof`** | 閉じた `.vproof` 証明書を `verum_kernel` を通じてリプレイします（宇宙持ち上げメタ検査 `--meta-mode` を含む）。 |
| **`verum export`**      | バージョン付き型付き IR（`--to typed-ir`）および OWL 2 関数構文オントロジー（`--to owl2-fs`）を出力します。外部証明ターゲット（`coq`、`lean`、`dedukti`、`agda`、`metamath`）は命題を厳密に保存する証明変換が有効になるまで拒否されます。詳細は **[証明エクスポート](./proof-export.md)** を参照してください。 |
| **`verum audit`**       | リリースゲートの監査ツール。フレームワーク公理を列挙し（`--framework-axioms`）、基礎の衝突を検出し（`--framework-conflicts`）、構文上の証明本体の形状を検査し（`--proof-honesty`）、`@verify(...)` ラダーの単調性を検証します（`--verify-ladder`）。 |

## ステータス追跡 {#status-tracking}

コーパスは手作業で保守する一覧表ではなく、機械可読な CLI 出力から定理ステータスを直接追跡します。

- `verum audit --framework-axioms --format json` — すべての `@framework` 依存関係とその引用。
- `verum audit --proof-honesty --format json` — すべてのトップレベル `axiom`、`theorem`、`lemma`、`corollary` の構文分類（構文解析およびソース診断を含む）。
- `verum verify --ladder --ladder-format json` — 検証ラダー全体における宣言ごとの `@verify(strategy)` ディスパッチ判定。

コーパスの CI スクリプトはこれらの JSON レポートをコミット済みのベースラインと比較します。これにより、厳密コアの定理がより粗い `@verify(...)` 戦略へ後退したり、新しい `@framework` 依存が暗黙に増えたり、想定外の `axiom` や `admit` が混入したりといったリグレッションでビルドを明示的に失敗させることができます。

## リリースゲート CI 連携 {#release-gate-ci-integration}

Verum 上の証明コーパスにおける典型的な CI パイプラインは、4 つのゲートを実行します。

1. **構文解析 + 型検査** — `verum check`。あらゆる構文エラーまたは型エラーで失敗します。
2. **完全検証** — `verum verify --mode proof`（および宣言ごとに指定された `@verify(...)` 戦略を強制する `verum verify --ladder --ladder-format json`）。未証明の検証義務または検証失敗で失敗します。
3. **フレームワーク公理・衝突監査** — `verum audit --framework-axioms --format json` および `verum audit --framework-conflicts`。出力はコミット済みのベースラインと比較され、信頼公理セットがずれたり両立しない基礎の組が導入された場合に CI が失敗します。
4. **証明誠実性インベントリ + 証明書リプレイ** — 証明本体の欠落、admit、または空虚な契約を検出する `verum audit --proof-honesty --format json` に加え、コーパスがコミットしている `.vproof` 証明書に対する `verum check-proof`、および改変された結論が拒否されることを確認するネガティブコントロールテストを実行します。

大規模なコーパスでは、定理ごとの閉包ハッシュキャッシュ（`verum verify --closure-cache`）や共有の分散検証キャッシュ（`verum verify --distributed-cache <URL>`）を有効にして、CI 実行間で検証結果を再利用できます。

## 公開と再検証 {#publication-and-re-check}

コーパスは 3 つの成果物として配布されます。

1. **Verum ソース**（cog そのもの）。Verum ツールチェインを持つ誰もが `verum check` と `verum verify` を再実行し、同一の検証判定を再現できます。
2. **ネイティブ証明証明書**（`.vproof` / `verum-native/1` 成果物を収めた `certificates/` ツリー）。レビュアは `verum check-proof`（`--meta-mode` を含む）を通じてリプレイし、付属する `typed-ir` や `owl2-fs` エクスポートと照合できます。
3. **監査レポート**（`verum audit --framework-axioms --format json` および `verum audit --proof-honesty --format json` から生成）。読む人は誰でも、完全な信頼境界と宣言インベントリを一目で把握できます。

これらを組み合わせることで、すべての主張が Verum の検証パイプライン、信頼カーネルチェッカ、および人間がレビュー可能な公理インベントリ全体を通じて検証可能になります。

## 昇格の進捗: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` は**構文のみ**のインベントリ（`schema_version: 3`、`evidence: "syntax-only"`、`kernel_replayed: false`）を提供し、すべてのトップレベル `axiom`、`theorem`、`lemma`、`corollary` を 9 種類（`axiom-placeholder`、`theorem-admitted`、`theorem-vacuous`、`theorem-no-proof-body`、`theorem-trivial-true`、`theorem-axiom-only`、`theorem-single-application`、`theorem-single-step`、`theorem-multi-step`）に分類してプレーンテキストまたは JSON（`--format json`）で標準出力へ書き出します。証明書をリプレイするのではなく構文を検査する仕組みであるため、証明の権威としてではなくレビューの整理に利用してください。

仮定された `axiom` を真の `theorem` へ昇格させるには、次の手順が必要です。

1. **数学的主張を完全に記述する** — 空虚な `ensures true` や真偽値アクセサ検査に潰すのではなく、量化子、スコープ、および明示的な仮定をそのまま保持する。
2. **形式キャリアと関係を定義する** — 定理の項を、`core.math.*` 配下で提供されるインターフェース（またはコーパス独自の基礎モジュール）と実質的な不変条件によって結び付ける。
3. **その正確な命題に対する検証済み証明項を構築する** — 残る前提をすべて定理のシグネチャ上で可視化したまま、暗黙の admit なしに証明を解消する。
4. **証明書リプレイとネガティブコントロールで検証する** — カーネルを通じて証明書をリプレイし、実質的に改変された結論や弱められた前提が拒否されることを確認する。

監査ウォーカー、全 9 種類の分類、v3 JSON スキーマ、および構文インベントリと証明書リプレイの境界については、**[証明誠実性監査](./proof-honesty.md)** を参照してください。

## 関連項目 {#see-also}

- **[信頼カーネル](./trusted-kernel.md)** — すべてのコーパスの証明書が通過する LCF コア。
- **[フレームワーク公理](./framework-axioms.md)** — `@framework(name, "citation")` がどのように階層化を明示するか。
- **[証明エクスポート](./proof-export.md)** — 許可されているエクスポートターゲット、ネイティブ証明書形式、および外部証明エクスポートの条件。
- **[証明誠実性監査](./proof-honesty.md)** — `verum audit --proof-honesty` ウォーカー、9 種類の分類、および `axiom` → `theorem` 昇格の規律。
- **[CLI ワークフロー](./cli-workflow.md)** — `verum audit`、`verum verify`、`verum check-proof`、および `verum export` コマンドリファレンス。
