---
sidebar_position: 8
title: 証明コーパス
description: "Verum 上での大規模証明コーパスの構成 — レイアウト、階層化、ステータス追跡、リリースゲート CI。"
locale: "ja"
canonicalId: "verification/proof-corpora"
canonicalSha256: "a11516a24f50859d"
slug: "/ja/docs/verification/proof-corpora"
---

# 証明コーパス {#proof-corpora}

Verum の検証基盤 — 階層化された `@verify(...)` ディスパッチ、`@framework(name, "citation")` 公理帰属、LCF スタイルの `verum_kernel`、`verum audit --framework-axioms`、および `verum export --to {dedukti, coq, lean, metamath}` — は、**あらゆる**大規模証明コーパスをサポートするように設計されています。

このページでは、Verum 上の証明コーパスがどのようなものかを説明します。具体的には、cog レイアウト、信頼度による定理の階層化、CI ゲートが強制するステータス追跡マップ、そしてコーパスを複数ツール間で検証可能な成果物へと変換する公開ワークフローについて解説します。

## 証明コーパスとは {#what-a-proof-corpus-is}

証明コーパスとは、Verum のパッケージレジストリにおける 1 つの cog として構成される外部プロジェクトであり、次の要件を満たすものです。

1. 定義された数学分野または科学分野にまたがる定理、補題、および系の集合を宣言する。
2. `verum audit --framework-axioms` によって信頼境界を列挙できるように、`@framework(name, …)` タグによって定理を階層化する。
3. リリースゲート対象の定理には `@verify(certified)` 戦略を選択し、内部補題にはそれより下位の戦略（Fast / Static / Formal / Thorough）を選択する。
4. 少なくとも 1 つの外部証明支援系（Lean / Coq / Dedukti / Metamath）で交差検証可能な、カーネルリプレイ済みの証明書を出力する。

コーパスは標準ライブラリの拡張ではなく、Verum の*利用者*です。Verum の標準ライブラリはプリミティブ（`core.math`、`core.theory_interop`、`core.proof.tactics`、`core.verify`）を提供し、コーパスはそれらを組み合わせて専門分野ごとの定理ライブラリを構築します。

## 標準的なレイアウト {#typical-layout}

Verum の証明コーパスは、いくつかの構成規約を備えた通常の cog です。

- 研究プロファイルのマニフェスト（タイムアウト、`@verify` のデフォルト、許可されたフレームワーク公理セット）を含む `verum.toml`。
- 基礎から段階的に階層化された内容へと分割された `src/` サブディレクトリ群。物理系・圏論系コーパスで使われる代表的な層名は次のとおりです。
    - **foundations** — コーパスの基本型、不変条件、収支方程式。
    - **combinatorial** — 解析層を下支えする数え上げまたは有限構造の内容。
    - **analytical** — 指数、漸近挙動、収束（Banach 以上）。
    - **statistical** — エントロピー、計量、情報理論的内容。
    - **categorical** — Grothendieck サイト、cohesive モダリティ、∞-トポス閉包（フレームワーク条件付き）。
    - **hott** — Lawvere 不動点流の自己言及、パス値定理、HoTT 固有の同一性推論。
    - **core_theorems** — コーパスの中心となる最上位の結果。
    - **fundamental_closures** — 下流の利用者が引用するリリースゲート対象の主要定理。
- 回帰テストおよび数値リファレンスとの交差検証を含む `tests/` ツリー。
- `verum export --to {coq, lean, dedukti, metamath}` によって生成される `coq/`、`lean/`、`dedukti/`、`metamath/` サブディレクトリを含む `certificates/` ツリー。
- 各定理とその厳密性タグおよびフレームワーク公理への依存関係を記録した、自動再生成されるステータスマップ `theorem_index.md`。

このレイアウトに従うコーパスはいずれも、後述するリリースゲート CI の対象となります。

## 階層化 {#stratification}

厳密コアの内容とフレームワーク条件付きの内容が混在するコーパスでは、定理を 4 つの層（Stratum）に階層化します。

| 層（Stratum）                 | 説明 |
|-------------------------------|------|
| **厳密コア（Rigorous core）** | Verum の依存型 / 篩型 / キュービカル型理論の内部で第一原理から証明可能。最高厳密性の層であり、定理自体に `@framework` タグは付かない。 |
| **フレームワーク条件付き（Framework-conditional）** | 外部数学フレームワーク（例: Lurie HTT、Schreiber DCCT、Connes 再構成、Petz 分類、Arnold–Mather カタストロフィー、Baez–Dolan コヒーレンス）から仮定された結果に依存する。このような依存関係はすべて `@framework(name, "citation")` で宣言される。 |
| **階層化 / 解釈的（Stratified / interpretive）** | 厳密性が混在する内容 — 一部は厳密で、一部は解釈的であり、将来の形式化に委ねられる。 |
| **その他（Miscellaneous）**   | 歴史的注記、系、定義の展開。 |

`@framework` マーカーにより、これらの層は機械的に検査可能になります。`verum audit --framework-axioms` は、コーパス内のすべてのフレームワーク条件付き定理をその引用とともに列挙します。

## コーパスにおいて Verum の各機能が重要な理由 {#why-every-verum-feature-matters-for-a-corpus}

| Verum の機能            | コーパスでの利用箇所 |
|-------------------------|----------------------|
| **篩型**                | `type FiniteDim is Dimension { self == 7 };` によって領域制約を型レベルに固定し、実行時チェックなしで SMT がすべての呼び出し箇所の整合性を検証します。 |
| **依存 Σ / Π**          | 長さ添字付き配列（例: Kraus 演算子列）、タワー構成のための Π 型、スペクトル三つ組データのための Σ 型。 |
| **キュービカル HoTT**   | パス値定理（`Path<A>(ρ*, φ(ρ*))` は公理的ではなく計算的です）。難問のメタ論証（Gödel-Lawvere 正値性）にはパス型が必要です。 |
| **`@framework(...)`**   | Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan からのすべての引用が型付き属性になります。`verum audit --framework-axioms` がその正確な集合を列挙します。 |
| **`verum verify`**      | SMT ケイパビリティルータ経由で篩型および `ensures` の証明義務を解消します。ステップが失敗すると、診断情報に反例が自動的に表示されます。 |
| **`verum export`**      | 各フレームワーク公理マーカーをコメントとしてインラインに保持したまま Lean / Coq / Dedukti / Metamath 証明書を出力します。外部レビュアは独自の公理化の下で証明をリプレイできます。 |
| **`verum audit`**       | リリースゲートの監査ツール。コーパスの公開 API から到達可能な任意の定理が使用するフレームワーク公理の完全な集合を一覧化します。 |

## ステータス追跡 {#status-tracking}

`docs/theorem_index.md` に配置される形式化ステータスマップ（現在は未生成 — ファイルは存在しません）は、`verum audit` に基づくスクリプトによって自動再生成され、定理ごとに以下を追跡します。

- 厳密性ティア（上記の 4 つの層のいずれか）。
- `@framework` 依存関係（ある場合）。
- 証明が成立する検証戦略（`fast` / `static` / `formal` / `thorough` / `certified`）。
- ターゲット証明支援系ごとのエクスポートステータス。

リリースゲート CI は、*厳密コア*の定理が `@verify(fast)` 以下に後退した場合にビルドを失敗させ、*フレームワーク条件付き*の定理がフレームワークタグを失った場合（宣言されたフレームワーク外の何かに意図せず依存していることを示唆）に警告を出します。

## リリースゲート CI 連携 {#release-gate-ci-integration}

Verum 上の証明コーパスにおける典型的な CI パイプラインは、4 つのゲートを実行します。

1. **構文解析 + 型検査** — `verum check --strict`。あらゆる型エラーで失敗します。
2. **完全検証** — `verum verify --mode proof --strategy certified`。未証明の検証義務またはカーネルリプレイの不一致で失敗します。
3. **フレームワーク公理監査** — `verum audit --framework-axioms --format json`。出力はコミット済みのベースラインと比較され、公理セットが暗黙のうちに変化した場合に CI が失敗します。
4. **他ツールへのエクスポート往復検証** — `verum export --to lean` を実行し、エクスポートされたファイルに対して `lean` を呼び出します。専用マトリクス上で週次実行され、失敗は報告されますがブロッキングにはしません。

標準的な GitHub Actions ランナー上で最大約 300 定理規模のコーパスであれば一連のチェックは 30 分未満で完了します。より大規模なコーパスでは、1 時間の CI 予算内に収めるために分散検証キャッシュ（`--distributed-cache`）が必要です。

## 公開と再検証 {#publication-and-re-check}

コーパスは 3 つの成果物として配布されます。

1. **Verum ソース**（cog そのもの）。Verum ツールチェインを持つ誰もが検証を再実行でき、同一の `sat/unsat/verified` 判定を得られます。
2. **エクスポートされた証明書**（`certificates/` ツリー）。ターゲット証明支援系のカーネルを持つ誰もが、Verum を実行することなく命題集合を再検証できます。
3. **監査レポート**（`verum audit --framework-axioms --format json` から生成）。読む人は誰でも、完全な信頼境界を一目で把握できます。

これらを組み合わせることで、コーパスの主張は 3 つの独立した層（Verum のカーネル、各ターゲット証明支援系のカーネル、そして人間がレビュー可能な公理列挙）で検証可能になります。

## 昇格の進捗: `@axiom` → `@theorem` {#promotion-progress-axiom-theorem}

コーパスの主要指標は、カーネルで再検証された構造化証明本体を持つ*誠実な `@theorem`* の割合と、`() -> Bool ensures true` というプレースホルダのまま残っている割合です。`verum audit --proof-honesty` はすべての公開定理 / 公理を 5 種類のいずれかに分類し、行ごとおよび系譜ごとの集計を `audit-reports/proof-honesty.json` に出力します。

トートロジー的な `@axiom` を証拠（Witness）パラメータ付きの `@theorem` へ変換する昇格パターンは次のとおりです。

1. その公理が*何についてのものか*を表す**自然なキャリアプロトコルを見つける** — `verum-msfs-corpus` では `&LAbsCandidate`、`&DualLAbsCandidate`、`&DiakrisisPrimitive`、`&SSMembership`、`&StrictInclusionWitness`、`&OpenQuestion` に対してこれを実践しています。
2. **公理シグネチャを強化し**、`(p: &Carrier) -> Bool [requires <prereq>] ensures p.<accessor>()` の形式にする。
3. **下流の定理を**構造化証明本体を持つ `@theorem` へ昇格させる: `proof { apply <ax_n>(p); apply <ax_m>(p); }`。カーネルリプレイの証跡は、すべての箇所で引用されたすべての公理を辿ります。

監査ウォーカー、分類セマンティクス、JSON スキーマ、および `core.math.*` 配下で提供される完全なキャリアプロトコル一覧については、**[証明誠実性監査](./proof-honesty.md)** を参照してください。

## 関連項目 {#see-also}

- **[信頼カーネル](./trusted-kernel.md)** — すべてのコーパスの定理が通過する LCF コア。
- **[フレームワーク公理](./framework-axioms.md)** — `@framework(name, "citation")` がどのように階層化を明示するか。
- **[証明エクスポート](./proof-export.md)** — ターゲットごとの証明書形式と往復検証。
- **[証明誠実性監査](./proof-honesty.md)** — `@axiom` → `@theorem` 昇格のための `verum audit --proof-honesty` ウォーカーと `core.math.*` キャリアプロトコル群。
- **[CLI ワークフロー](./cli-workflow.md)** — `verum audit`、`verum verify`、`verum export` コマンドリファレンス。
