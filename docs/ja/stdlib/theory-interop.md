---
sidebar_position: 3
title: "理論間相互運用"
description: "理論レジストリ、翻訳、コヒーレンス監査、および JSON-RPC 相互交換プロトコル。"
status: partial
locale: "ja"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/ja/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 理論相互交換プリミティブ {#core-theoryinterop-theory-interchange-primitives}

**形式的に表現された理論**を ∞-トポスの対象として整理・翻訳・監査するための、研究志向の標準ライブラリモジュールです。ツール間で理論を交換または比較する必要がある証明基盤や外部ツール（定理証明器ブリッジ、IDE プラグイン、LLM 駆動の翻訳器）を対象としています。

:::note{title="正規モジュールパス"}
理論間相互運用 API は `core.theory_interop`（またはそのサブモジュール `core.theory_interop.core`、`protocol`、`coord`、`congruence_closure`、`bridges`）からインポートしてください。
:::

:::caution{title="対象読者"}
一般的なアプリケーションコードを記述している場合、このモジュールは必要ありません。Verum 上に定理証明器を構築する場合や、外部の自動推論器を統合する場合に読み進めてください。
:::

## モジュール構成 {#module-layout}

| モジュール | 操作 |
|---|---|
| `core` | 理論のロード、主張の翻訳、コヒーレンス検証、依存関係の監査 |
| `protocol` | リクエストのディスパッチと JSON 結果のエンコード |
| `coord` | 公開されたフレームワークから座標への解決 |
| `congruence_closure` | 非解釈関数記号を含む項間の等価性判定 |
| `bridges` | サポートされる理論表現間の翻訳 |

## アーキテクチャスタック {#architecture-stack}

`core.theory_interop` は、[`math`](/ja/docs/stdlib/math) 配下にあるはるかに大きな数学的スタックの**アプリケーション層**です。呼び出し元にはワンライナーの API が提供され、圏論の詳細は呼び出し箇所から隠蔽されます。

この分離は意図的なものです。`core/math/` は数学的プリミティブの正規の格納場所であり、どこからでも再利用できます。一方、本モジュールは理論間相互運用のための限定的なユーザー向けサーフェスです。`core/math/` 上に構築される他の機能（検証、カーネル健全性メタ定理、分離論理など）が、JSON-RPC サーバーやブリッジレジストリのインポートコストを支払わずに済むようになっています。

```
理論相互運用アプリケーション層（本モジュール）
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC サーバー (theory/list, claim/translate, …)
        │
        ▼
数学的基盤 (core/math/)
 ├── epistemic.vr       — EpistemicStatus、Theory、有限主張被覆
 ├── infinity_topos.vr  — ∞-トポス、降下（descent）、コヒーレンス違反
 ├── kan_extension.vr   — Lan/Ran、コンマ圏、障害（obstruction）
 ├── quantum_logic.vr   — 量子認識状態、密度行列
 ├── giry.vr            — Giry モナド、LLM オラクル
 ├── cohesive.vr        — 凝集モダリティ (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day 畳み込み ⊗、認知拡張
 └── hott.vr            — 立方体 HoTT、道型、同値
```

## クイックスタート {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## コア型 {#core-types}

### レジストリ {#registry}

`new_registry()` は空のレジストリを返します。`list_theories(&registry)` はロード順で理論名を返します。`find_theory(&registry, &name)` は、その名前が存在する場合に借用エントリを返します。`load_theory` は名前が空、またはすでに登録済みである場合に `None` を返します。次のロード成功時には次のハンドルが割り当てられます。

### `LoadedTheory` {#loadedtheory}

`handle()` はエントリを識別します。`claim_count()` は言明の数を、`dependency_count()` は個々の有向エッジの数を数えます。`snapshot()` はステータス伝播などの操作用に所有権付きのグラフを返します。

### ロード処理 {#loading}

`Theory.new(name)` は空の名前付き主張グラフを作成します。`add_claim(claim)` は空でない各主張識別子を 1 回だけ受け入れます。識別子は挿入順を保持し、それが主張マッピングで使用されるインデックスを定義します。`add_dependency(source, target)` は既知の主張から前提条件へのエッジを記録します。空のターゲットや重複エッジは拒否されますが、欠落しているターゲットは監査器（auditor）のために保持されます。

## 翻訳 {#translation}

### `TranslationResult` {#translationresult}

各ターゲットには結果内にそれぞれの位置があります。`optimistic_rank(index)` はそこにマッピングされた主張の中で最も強いステータスを返し、`conservative_rank(index)` は最も弱いステータスを返します。ターゲットへの寄与がない場合やインデックスが範囲外の場合は、どちらも `None` を返します。`target_count()` にはマッピングされていないターゲットも含まれます。

マッピングされたターゲットに対する障害度（obstruction）は、保守的（conservative）ランクと元のステータスランクとの絶対距離を、1 と元のランクの大きい方で割った値であり、上限は 1 です。マッピングされていないターゲットは 1 として寄与します。`quality()` は 1 から平均障害度を引いた値に等しくなります。空のターゲットの品質は 1 です。

### 操作 {#operations}

`translate(&source, &target, &mapping)` は有効な部分関数に対して `Some(result)` を返します。各ペアはソースインデックスとターゲットインデックスを結びつけます。複数のソースを 1 つのターゲットにマッピングすることも可能です。重複したソースや範囲外のインデックスを指定すると `None` が返されます。

`registry.translate_claims(&source_name, &target_name, &mapping)` はさらに、コヒーレンス検証のためにその対応関係を記録します。呼び出しが成功すると、その順序付きペアに対する以前の対応関係が置き換えられます。無効なマッピングを渡した場合は、以前の記録がそのまま残ります。

## コヒーレンス {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` は判定結果を報告します。`coherence_quality(&result)` は全体的な品質を報告します。障害のある結果では、さらに `violation_count()` と `obstruction_severity()` が公開されます。

### 操作 {#operations-1}

`check_coherence(&registry, &pairs)` は、指定された順序付き理論名ペアに対して記録された翻訳を検査します。記録が欠落している場合は違反が生成されます。合成可能なペアについては、マッピングされた主張が次の理論へ継続できるかを確認します。直接の翻訳が存在する場合は、実際の主張ターゲットと、直接翻訳および合成翻訳間の偏差を比較します。

## 監査 {#auditing}

`audit_theory(&mut theory)` は主張グラフ全体にわたってステータスを伝播させます。より弱い前提条件を持つ主張は格下げされることがあります。結果はステータス変更数、検出された依存関係サイクルと未解決参照（ダングリング参照）の数、さらに主張数とエッジ数を報告します。RPC 操作は所有権付きのスナップショットを監査します。`audit_meta()` は組み込みの 3 主張グラフを監査します。

## JSON-RPC プロトコル (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### エンベロープ型 {#envelope-types}

`JsonRpcRequest.new(id, method, params)` でリクエストを構築します。ID は整数、パラメータは JSON オブジェクトテキストです。レスポンスは ID を保持します。成功したレスポンスは `result()` に JSON テキストを格納します。失敗時は `error_code(&response)` が数値コードを返します。

### 型付きパラメータレコード {#typed-parameter-records}

デコーダは完全な JSON ドキュメントを読み取り、デコード後のオブジェクトキーの重複を拒否します。ロード本体には任意の `claims` 配列と `dependencies` 配列を含めます。主張は `core.math.epistemic` のバリアント名を用いて、一意な `id`、`claim_type`、テキストの `content`、および `status` を指定します。各依存関係は主張識別子のペアです。翻訳マップには整数インデックスのペアを含めます。コヒーレンスリクエストには理論名のペアを含めます。本体やペア配列は JSON エンコードされた文字列として渡すこともできます。

### サーバー {#server}

`new_server()` は空のサーバーを返します。`handle_request(&mut server, request)`（アンブレラルートでは `serve_request` としても再エクスポートされています）はリクエストを消費し、そのレスポンスを返します。不正な主張、マッピング、または依存関係が含まれる場合、サーバーが新しい状態を公開する前にエラー `-32602` を返します。既存の名前をロードしようとした場合もエラーになります。未知の理論に対しては `1001`、記録された翻訳がないコヒーレンスリクエストに対しては `1002`、未知のメソッドに対しては `-32601` を返します。

### メソッドカタログ {#method-catalogue}

| メソッド | パラメータ | 結果 |
|---|---|---|
| `theory/list` | オブジェクト | ロード順に並んだ登録済み理論名 |
| `theory/load` | `name`、`body` | 登録された名前とハンドル |
| `theory/audit` | `theory` | 各種件数、ステータス変更数、サイクル数・未解決参照数、健全性 |
| `claim/translate` | `source`、`target`、任意の `map` | 拡張数、平均および最大障害度、品質 |
| `theory/coherence` | `pairs` | コヒーレンス判定結果と全体品質または重大度 |
| `meta/audit` | オブジェクト | 組み込み監査の結果 |

## 例 {#example}

ロードリクエストは、通常の JSON オブジェクトを本体として受け取ることができます。

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## フレームワーク間ブリッジ (`bridges/`) {#cross-framework-bridges-bridges}

名前付きの外部フレームワーク間の具体的な翻訳です。各ブリッジは `@framework(...)` マーカーで登録される中核的な成果物であり、`verum audit --bridge-discharge` によって監査されます。

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita 対 {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

OWL 2 Direct Semantics ↔ Higher Topos Theory の **Morita 同値対**です。順方向ブリッジ（`owl2_to_htt.vr`）はすべての OWL 2 演算子を HTT における圏論的像（前層 / モノ射 / 随伴対 / 関手圏）へ写像し、逆方向ブリッジ（`htt_to_owl2.vr`）はすべての HTT 像を OWL 2 の原像へ戻します。**各方向に 31 個のマーカー**があり、1 対 1 で対応付けられています。

**単一のレジストリエントリ。** このペアは `bridges/mod.vr` に `MORITA_PAIR_OWL2_HTT` として登録されており、Verum が提供するすべてのブリッジペアを表現する統一的な `MoritaBridgePair` レコードを利用します。ブリッジごとの `Fidelity` 分類器やブリッジごとの往復モジュールは存在せず、`core.theory_interop.coord` の正規 `TranslationVerdict` 列挙型がすべてのペアを一様に分類し、単一の `bridge_round_trip_property` 公理がすべてのペアの健全性主張を裏付けます。

**健全性の主張。** W3C OWL 2 Direct Semantics §5.6 に準拠した忠実な翻訳であり、閉世界仮説が暗黙のうちに注入されることはありません。Morita 同値は、統一されたマーカー対と、登録されたすべてのペアを裏付ける単一の `bridge_round_trip_property` 公理を通じて構造的に保証されています。

**相互参照:**

- [検証 → OWL 2 統合](/ja/docs/verification/owl2)
  — OWL 2 スタック全体。
- [クックブック → OWL 2 推論](/ja/docs/cookbook/owl2-reasoning)
  — Pizza スタイルのエンドツーエンドデモ。
- [`owl2_fs` フレームワークパッケージ](/ja/docs/verification/framework-axioms)
  — フレームワーク公理の一覧。

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

このブリッジは `core.action` の `Articulation` レコードおよび `Enactment` レコード上で動作します。`translate(articulation)` は指定されたアーティキュレーションを含むエンアクトメントを作成します。`inverse(enactment)` は保存されたそのアーティキュレーションを、フレームワーク、引用、および系譜を保持したまま返します。

`canonicalize(articulation)` は入力をそのまま返します。`decide_gauge_on_fragment` は正規化されたアーティキュレーション同士を比較し、構成的な `GaugeDecision`（`Equivalent { canonical_rep }` または `Distinct { left_normal, right_normal }`）を返します。ゲージ述語 `gauge_verdict_for(&left, &right)` は 2 つのアーティキュレーションを受け取り、すべてのペアに対して `GaugeVerdict.SemiDecidable` を返します。また本モジュールは、これらの型に対する Diakrisis フレームワーク公理とともに、証人レコード `RoundTripCertificate`、`Sigma1Certificate`、および `UndecidabilityReduction` を定義します。`bridges/mod.vr` は `MORITA_PAIR_OC_DC` と `MORITA_PAIR_OWL2_HTT` の双方を `registered_morita_pairs()` に登録しています。

---

## MSFS 座標 (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` は、フレームワーク名、順序数 ν、および真偽値 τ を含む `MsfsCoord` を返します。τ が true の場合は内包的（intensional）、false の場合は外延的（extensional）として表現されます。座標はフレームワーク名によって決まります。同じフレームワークを持ち異なる引用を持つ 2 つのアーティキュレーションは、同じ座標を持ちます。

| フレームワーク | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | 外延的 |
| `petz_classification` | 2 | 外延的 |
| `arnold_catastrophe` | 2 | 内包的 |
| `owl2_fs` | 1 | 内包的 |
| `lurie_htt` | ω | 内包的 |
| `connes_reconstruction` | ω | 外延的 |
| `baez_dolan` | ω + 1 | 内包的 |
| `schreiber_dcct` | ω + 2 | 内包的 |
| その他の任意のフレームワーク名 | 0 | 内包的 |

`Ordinal` は ω の整数係数と有限オフセットを保持します。`ord_omega_times_plus(n, k)` は ω·n + k を構築します。`ord_lt` は最初に係数を比較し、次にオフセットを比較します。`theorem_coord` はフレームワーク名を入力順で保持し、最大の順序数を採用します。すべての入力が内包的である場合に、その τ は内包的になります。空の入力では順序数が 0、τ は内包的になります。

`verdict_of(obstruction)` は障害度スコアによって翻訳を分類します。`verdict_admits` は表の先頭 4 つの判定を受け入れます。

| 障害度 | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| 0 より大きく 0.05 以下 | `Strong` |
| 0.05 より大きく 0.20 以下 | `Moderate` |
| 0.20 より大きく 0.50 以下 | `Weak` |
| 0.50 より大きい | `Untranslatable` |

---

## 合同閉包 (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

インポートされた理論の等式フラグメント向けの Union-Find ベースの合同閉包機構です。外部証明器の証明オブジェクトから持ち上げられた構造的等価性を信頼基盤が認識する必要がある際、SMT リプレイパスで使用されます。実装は標準的な Nelson-Oppen スタイルの E-graph と商集合の代表元に基づいています。

---

## ステータス {#status}

| ファイル | ステータス | 備考 |
|---|---|---|
| `core.vr` | **undocumented** | 完全な load / translate / check_coherence / audit — `core-tests/` に適合性スイートなし |
| `protocol.vr` | **undocumented** | 6 つの JSON-RPC メソッド（`theory/list`、`theory/load`、`theory/audit`、`claim/translate`、`theory/coherence`、`meta/audit`） — `core-tests/` に適合性スイートなし |
| `congruence_closure.vr` | **undocumented** | Union-Find + 合同規則 + 飽和 — `core-tests/` に適合性スイートなし |
| `coord.vr` | **unverified** | 完全なレジストリ + 順序数座標リゾルバ — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / 混在 | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) は `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT`、および `registered_morita_pairs()` をカバー。`htt_to_owl2` は ∞-亜群を含まない DL 決定可能フラグメントに対応 |

## 関連項目 {#see-also}

- **[math → infinity_topos](/ja/docs/stdlib/math)** — 基盤となる ∞-トポス構成。
- **[math → kan_extension](/ja/docs/stdlib/math)** — 定理保存関手翻訳。
- **[proof](/ja/docs/stdlib/proof)** — 翻訳された定理の証明証明書。
- **[検証 → proofs](/ja/docs/verification/proofs)** — 相互運用で翻訳された定理がどのように Verum の `theorem` 宣言になるか。
- **[検証 → MSFS coord](/ja/docs/verification/msfs-coord)** — 運用上の座標整合性機構。
- **[検証 → OWL 2](/ja/docs/verification/owl2)** — `owl2_to_htt` ブリッジの OWL 2 側。
- **[検証 → actic-dual](/ja/docs/verification/actic-dual)** — `oc_dc_bridge` が実現する AC/OC 双対性。
