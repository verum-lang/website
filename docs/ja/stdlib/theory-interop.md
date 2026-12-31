---
sidebar_position: 3
title: "理論間相互運用"
description: "理論レジストリ、Kan 拡張翻訳、降下整合性監査、JSON-RPC 相互交換プロトコル、MSFS 座標、Nieuwenhuis-Oliveras 一致閉包、およびフレームワーク横断 Morita ブリッジ。"
status: partial
status_detail: "core-tests/theory_interop の全 5 サブモジュールでインタープリタ適合性テストが通過しています：bridges は complete（oc_dc_bridge は独自の partial スイートを保持）、core、protocol、congruence_closure、coord、および coord_ordinal は partial カバレッジを持ち、ネイティブ AOT パリティおよび MsfsCoord/MsfsTheoremCoord スイートは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/ja/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 理論相互交換プリミティブ {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` は、**形式的に表現された理論**を ∞-トポスの対象として整理・翻訳・監査します。システムをまたいで形式理論を交換または比較する証明基盤および外部ツール（定理証明器ブリッジ、IDE プラグイン、LLM 支援翻訳器）を対象としています。

- **リング層:** `core/rings.toml` では Ring 5（`domain`）；依存関係の軽い `core.theory_interop.coord` サブモジュールはより下位の **Ring 3（`runtime`）** に配置されているため、`core.math.frameworks.registry` や監査ツールは ∞-トポス全体や JSON-RPC 層を引き込むことなく座標を解決できます。
- **マウントパス:** `core.theory_interop`（サブモジュール `core`、`protocol`、`coord`、`congruence_closure`、`bridges`）。

:::caution{title="対象読者"}
一般的なアプリケーションコードを記述している場合、このモジュールは必要ありません。Verum 上に検証ツール、証明支援系ブリッジ、または自動理論比較サービスを構築する場合に読み進めてください。
:::

## モジュール構成 {#module-layout}

| サブモジュール | リング | 操作 |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | 理論のロード、主張の翻訳（手動またはオラクル支援）、降下整合性の検査、依存グラフの監査、および判定の分類 |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC 2.0 ワイヤ型、型付きパラメータパーサー、ステートフルサーバー、およびメソッドディスパッチャ |
| `core.theory_interop.coord` | Ring 3 | 障害判定の分類（`TranslationVerdict`）、可算順序数 `Ordinal` 代数、および MSFS `(framework, ν, τ)` 座標 |
| `core.theory_interop.congruence_closure` | Ring 5 | 有限基底項 DAG 上の Nieuwenhuis–Oliveras 一致閉包 |
| `core.theory_interop.bridges` | Ring 5 | フレームワーク横断 Morita ブリッジレジストリ（`MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT`）および有向翻訳マーカー |

## アーキテクチャスタック {#architecture-stack}

`core.theory_interop` は [`core.math`](/ja/docs/stdlib/math) の数学的基礎の上に位置する**アプリケーション層**です。`core.math` の他の利用者（検証、カーネル健全性メタ定理、分離論理）は、JSON-RPC サーバーやブリッジレジストリのインポートコストを負担しません。

```text
理論相互運用アプリケーション層 (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC サーバー (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras 基底項一致閉包
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair レジストリ
        │
        ▼
数学的基礎 (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, ステータス伝播
 ├── infinity_topos.vr  — ∞-トポス, 降下, 整合性違反
 ├── kan_extension.vr   — Lan/Ran, コンマ圏, 障害
 ├── quantum_logic.vr   — 量子認識状態, 密度行列
 ├── giry.vr            — Giry モナド, LlmOracle, sample_above
 ├── cohesive.vr        — 凝集様相 (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, 認知的拡張
 └── hott.vr            — キュービカル HoTT, パス型, 同値
```

## 理論相互運用サブモジュールの選択 {#choosing-a-theory-interop-submodule}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| 主張グラフのロード、手動またはオラクル支援による翻訳の実行、降下整合性の検査、および循環／ダングリング参照の監査 | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| 厳格な JSON-RPC 2.0 境界を介した理論レジストリ、翻訳、監査、および整合性検査の公開 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Ring 3 での MSFS `(framework, ν, τ)` 座標の解決、可算順序数の比較、または障害判定の分類 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| 停止性が保証された有限 DAG 上での基底項等価性の決定 | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| 双方向 Morita ブリッジレジストリ（`OC ↔ DC`、`OWL 2 ↔ HTT`）の検査、または構成的なゲージ判定の実行 | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| JSON-RPC やブリッジを使わずに基盤の数学プリミティブや単独のカーネル証明検証を利用 | [`core.math`](/ja/docs/stdlib/math), [`core.proof`](/ja/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## クイックスタート {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## コア操作 (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### レジストリと理論のロード {#registry-and-theory-loading}

`new_registry()` は空の `TheoryRegistry` を返します。`list_theories(&registry)` は登録済み名前をロード順で返します。`find_theory(&registry, &name)` は `Maybe<&LoadedTheory>` を返します。`load_theory(&mut registry, theory)` は空名または重複名に対してハンドルを消費せず `Maybe.None` を返し、受理された各理論には `1` から始まる連番の整数ハンドルが割り当てられます。

`Theory.new(name)` は空の名前付き主張グラフを作成します。`add_claim(claim)` は空でない各主張識別子を挿入順で一度ずつ受理します（この順序が主張マッピングで使われる整数インデックスを定義します）。`add_dependency(source, target)` は既知の主張からの前提エッジを記録し、空のターゲットや重複エッジを拒否する一方で、欠落したターゲットは監査ツールがダングリング参照として報告できるよう保持します。

| 型 / 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | ロード済み理論および記録済み翻訳のインメモリレジストリ |
| `new_registry` | `fn() -> TheoryRegistry` | 空のレジストリを作成（`next_handle: 1`） |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | メソッド：`handle(&self) -> Int`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | 一意かつ空でない理論名を登録 |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | 名前で登録済み理論エントリを借用 |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | 登録順の名前一覧 |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `(source, target)` の翻訳記録が存在する場合に限り `true` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 主張マッピングを検証して記録（またはアトミックに置換）；不正なマッピングは既存の記録を保持 |

### 翻訳とオラクル支援マッピング {#translation-and-oracle-assisted-mapping}

各ターゲット主張は `TranslationResult` 内のスロットを受け取ります。`optimistic_rank(index)` はそのターゲットにマップされた最強のソースステータスランクを返し、`conservative_rank(index)` は最弱のランクを返します（どちらも未マップのターゲットまたは範囲外インデックスでは `Maybe.None` を返します）。`target_count()` は未マップのものを含むすべてのターゲット主張をカウントします。

マップされた各ターゲットについて、局所障害（local obstruction）は `min(|conservative - original| / max(original, 1), 1.0)` です。未マップのターゲットはそれぞれ `1.0` として寄与します。`quality()` は `1.0 - average_obstruction()` に等しく、空のターゲット理論の品質は `1.0` になります。

| 型 / 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | 2 つの名前付き理論間の格納済み対応関係 |
| `TranslationResult` | メソッド：`target_count(&self) -> Int`、`optimistic_rank(&self, index: Int) -> Maybe<Int>`、`conservative_rank(&self, index: Int) -> Maybe<Int>`、`average_obstruction(&self) -> Float`、`maximum_obstruction(&self) -> Float`、`quality(&self) -> Float` | ターゲットごとのステータス境界および集約障害統計 |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | `(source_idx, target_idx)` ペアの部分関数を評価；ソースインデックスの重複または範囲外インデックスで `Maybe.None` を返す |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | 各ソース主張について主張 ID から導出した `ContextEmbedding` を用いて `sample_above(oracle, &ctx, confidence)` を問い合わせ、一致するターゲット主張 ID を解決し、語彙外または低信頼度エントリをスキップして `translate` へ委譲 |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | `verdict_of` を介して `result.average_obstruction()` を分類 |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `TranslationVerdict.Untranslatable` 以外のすべての判定で `true` |

### 整合性チェック {#coherence-checking}

`check_coherence(&registry, &pairs)` は指定された順序付き理論名ペアに対する記録済み翻訳を検査します。記録の欠落は違反を生成します。合成可能なペアについては、マップされた主張が次の理論へと継続しているかを確認し、直接翻訳と合成翻訳および偏差を比較します。

`CoherenceResult` は `Display` と `Debug` を実装します（`Obstruction` が `List<CoherenceViolation>` を保持するため、`Eq` は意図的に省略されています）。

| 型 / 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | メソッド：`violation_count(&self) -> Int`、`obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | 記録済み翻訳に対する降下整合性チェック |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `Coherent` で `true`、`Obstruction` で `false`（`severity == 0.0` でも同様） |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | `Coherent` の場合は `global_quality`、`Obstruction` の場合は `max(0.0, 1.0 - severity)` を返す |

### 依存関係監査 (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` は主張グラフ全体にわたってステータスを伝播させ（前提がより弱いステータスを持つ主張を格下げする）、反復的にグラフを走査して循環およびダングリング参照を検出します。健全性は `1.0 - min(total_issues / claim_count, 1.0)`（`claim_count == 0` のときは `1.0`）として計算されます。`audit_meta()` は組み込みの 3 主張メタ理論 `T_meta` を監査します。

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

`AuditResult`（フィールドはモジュール非公開）のアクセサメソッド：`name(&self) -> Text`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`status_change_count(&self) -> Int`、`cycle_count(&self) -> Int`、`dangling_count(&self) -> Int`、および `health(&self) -> Float`。

`core.theory_interop.core` でモジュール非公開の内部証明済み形式定理（`@verify(formal)`、`proof by auto`）：`yoneda_fully_faithful`、`translation_quality_bounded`、`coherent_translations_compose`、`meta_audit_succeeds`、および `zero_obstruction_exact`。

## JSON-RPC ワイヤプロトコル (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### エンベロープ型とレスポンスヘルパー {#envelope-types-and-response-helpers}

| 型 / 関数 | シグネチャ / フィールド | セマンティクス |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(非公開フィールド)* | コンストラクタ `JsonRpcRequest.new(id, method, params)`；`id = -1` は通知を表す |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(非公開フィールド)* | アクセサ `id(&self) -> Int`、`result(&self) -> Maybe<Text>`；`result` と `error` のちょうど一方のみが設定される |
| `JsonRpcError` | `{ code: Int, message: Text }` *(非公開フィールド)* | `Display`、`Debug`、`PartialEq`、`Eq` を実装 |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | `id = 1` を割り当てる簡易コンストラクタ |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.result` が `Maybe.Some(_)` の場合に限り `true` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.error` が `Maybe.Some(_)` の場合に限り `true` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | 数値エラーコードを返す。エラーがない場合は `0` |

### 型付きパラメータレコードとパーサー {#typed-parameter-records-and-parsers}

パラメータデコーダは厳格な JSON パース（`core.encoding.json.parse_strict`）を通じて 1 つの完全な JSON ドキュメントをパースし、重複するオブジェクトキー、理論本体内の未知フィールド、または空の識別子を拒否します。ロードの `body` またはペア配列（`map` / `pairs`）は、JSON として直接渡すことも、JSON エンコード済み文字列としてネストして渡すこともできます。

| レコード | フィールド | パーサー関数 |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(非公開フィールド)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — `name` および `body`（`claims` および／または `dependencies`）を期待 |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(非公開フィールド)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — `source`、`target`、および任意の `map` を期待 |
| `AuditParams` | `{ theory_name: Text }` *(非公開フィールド)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — `theory` を期待 |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(非公開フィールド)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — `pairs` を期待 |

`body.claims` 内の各主張オブジェクトは、ちょうど 4 つのフィールド `id`、`claim_type`（`ClaimType` バリアント名）、`content`、および `status`（`EpistemicStatus` バリアント名）を持つ必要があります。

### サーバーとメソッドカタログ {#server-and-method-catalogue}

`new_server()` は空の `TheoryInteropServer` を返します。`handle_request(&mut server, req)`（アンブレラルート `core.theory_interop` で再エクスポートされる `serve_request` によってラップ）は 1 件のリクエストをディスパッチし、そのレスポンスを返します。

| メソッド | パラメータ | 成功時の JSON 結果 |
| --- | --- | --- |
| `theory/list` | JSON オブジェクト (`{}`) | ロード順の登録済み理論名の配列 |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`、カウント（`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`）、および `health`（所有されたスナップショットを監査） |
| `claim/translate` | `source`, `target`, 任意の `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` または `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON オブジェクト (`{}`) | 組み込み `T_meta` の監査結果 |

**ディスパッチャが返すエラーコード：**

| コード | 意味 |
| --- | --- |
| `-32601` | 未知のメソッド |
| `-32602` | 不正または形式誤りのパラメータ、重複理論名、あるいは範囲外の主張マッピング |
| `1001` | 指定された理論がレジストリ内に見つからない |
| `1002` | `theory/coherence` 実行時に要求された理論ペアの翻訳記録が存在しない |

`theory/load` パラメータペイロードの例：

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## フレームワーク横断ブリッジ (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` は、有向翻訳マーカーパッケージを `verum audit --bridge-discharge` によって監査される統一された `MoritaBridgePair` エントリとして登録します。

| 項目 | シグネチャ / 値 | セマンティクス |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | 双方向ブリッジペアのメタデータレコード |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.verdict` が `TranslationVerdict.Morita` の場合に限り `true` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | `verdict_admits(pair.verdict)` へ委譲 |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.forward_markers == pair.inverse_markers` の場合に限り `true` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | バランスの取れたペアリングと許容可能な往復変換を主張する汎用健全性主張 |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` マーカー | 登録済み AC/OC Morita ペア |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` マーカー | DL 決定可能フラグメントに対する登録済み OWL 2 ↔ HTT Morita ペア |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` を返す |

### `bridges.owl2_to_htt` と `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

順方向ブリッジ（`owl2_to_htt.vr`）は OWL 2 Direct Semantics 演算子（`core.math.frameworks.owl2_fs`）を Lurie HTT 圏論的像（前層、モノ射、随伴対、極限／余極限、および豊穣関手）へ写像し、逆方向ブリッジ（`htt_to_owl2.vr`）は DL 決定可能フラグメントに対してそれらの HTT 像を OWL 2 原像へ戻します。両ブリッジとも 6 つの階層にわたって `MORITA_PAIR_OWL2_HTT`（`forward_markers: 31`、`inverse_markers: 31`）と一致する **31 組の対になった公開翻訳公理**を宣言しています：クラスレベル公理 5 個、オブジェクトプロパティ公理 6 個、特性フラグ公理 8 個、クラス式公理 7 個、個体公理 2 個、データプロパティ公理 3 個（`DataProperty`、`DataSomeValuesFrom`、および `DataAllValuesFrom`）。

`owl2_to_htt.vr` と `htt_to_owl2.vr` の両方におけるすべての公理は、OWL 2 の `Interpretation` プロトコルおよびソース式上で証人パラメータ化されており、空虚でない `Interpretation` ゲート付きの `ensures` 節を備えています。

:::note{title="OWL 2 ↔ HTT フラグメント適用範囲"}
Morita 同値は閉世界仮定を注入することなく OWL 2 DL Direct Semantics フラグメントに対して忠実です。DL 決定可能フラグメント外の高次 HTT 対象は近似のみとなります。
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

`core.action` の `Articulation` および `Enactment` 上で動作します：

| 項目 | 種別 / シグネチャ | セマンティクス |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | 左随伴 `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | 右随伴 `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | 現在のフラグメント上の恒等正規代表元 |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | 構成的同値／分離証人 |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | 正規化された分節を構成的に比較 |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | 操作的決定可能性分類 |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | 現在はすべてのペアに対して保守的に `GaugeVerdict.SemiDecidable` を返す |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | 証人レコード | Diakrisis 第 16 章の公理（`round_trip_property`、`gauge_decidability_finite`、`gauge_semi_decidability_recursive`、`gauge_undecidable_general`）のための構造化証人 |

## MSFS 座標と順序数代数 (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` は `{ public omega_coefficient: Int, public finite_offset: Int }` を用いて $\varepsilon_0$ 未満の `ω · n + k` 形式の可算順序数をエンコードし、辞書式順序で比較します。両成分とも非負でなければなりません。コンストラクタは診断用に生の `Int` 入力をそのまま保持する一方、無効な負のペアは順序数上の順序や有効なラベルを持ちません。

| 関数 | シグネチャ | セマンティクス |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0`（`omega_coefficient: 0, finite_offset: 0`） |
| `ord_finite` | `fn(n: Int) -> Ordinal` | 有限順序数 `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω`（`omega_coefficient: 1, finite_offset: 0`） |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 辞書式の狭義順序（`omega_coefficient` の次に `finite_offset`）；いずれかのオペランドが負の成分を持つ場合は `false` |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 構造的な成分ごとの等価性（無効なペアを含む） |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | 辞書式の最大値；片側が無効な場合は無効なオペランドを伝播 |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `o` が有効かつ `o.omega_coefficient == 0` である場合に限り `true` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `o` が有効かつ `o.omega_coefficient > 0` である場合に限り `true` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` などを描画、またはいずれかの成分が負の場合は `"invalid"` を描画 |

### `MsfsLabel`、`MsfsCoordOrigin`、`MsfsCoord`、および `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

座標宣言は、未知のフレームワークに対してフォールバックラベルを捏造する代わりに、フレームワークの `(ν, τ)` ラベル（`tau == true` が内包的、`false` が外延的）の出所（provenance）を区別します：

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — 有効な `(ν, τ)` 座標ラベル。
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`。
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — フレームワーク名とその出所を組み合わせます（`msfs_coord(framework, ordinal, tau)` は `MsfsCoordOrigin.Supplied` エントリを構築し、`coord_of(articulation)` は組み込みカタログからアーティキュレーションのフレームワークを検索します）。
- アクセサ：`coord_framework(c) -> Text`、`coord_origin(c) -> MsfsCoordOrigin`、`coord_label(c) -> Maybe<MsfsLabel>`（`Unregistered`、`MetaClassifier`、または供給された無効な負の順序数に対しては `Maybe.None` を返します）、`coord_as_text(c) -> Text`、および `coord_eq(a, b) -> Bool`。
- `auto_induced_epsilon_coord(c)` は同じ `MsfsCoord` を保持します（`auto_induced_epsilon_coord_preserves(c)` により検証済み）。

| フレームワーク | Origin / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier`（ラベル非適用） | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | 外延的 (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | 外延的 (`false`) |
| `owl2_fs` | `Catalogue(1)` | 内包的 (`true`) |
| `petz_classification` | `Catalogue(2)` | 外延的 (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | 内包的 (`true`) |
| `lurie_htt` | `Catalogue(ω)` | 内包的 (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | 外延的 (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | 内包的 (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | 内包的 (`true`) |
| その他のフレームワーク名 | `Unregistered`（`coord_label` は `Maybe.None` を返す） | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }` は `theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` を通じて定理のマルチフレームワーク依存関係を集約し、`theorem_coord_as_text(t)` で文字列化します：

- `dependency_coords(t) -> List<MsfsCoord>` は入力座標を順序通りに（重複および出所を含めて）返します。
- `dependency_label(t) -> Maybe<MsfsLabel>` は、`coords` が空でなく、すべての依存関係が有効な `coord_label` を持つ場合に、すべての入力にわたる順序数の最大値（`ord_max`）と `tau` の論理積を持つ `Maybe.Some` を返します。空の入力やラベルなし／無効な依存関係がある場合は `Maybe.None` を返します。この畳み込みは依存関係の上界を計算するものであり、判断の下界を確立するものではありません（`minimum_status=unproven`）。

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict`（`Morita`、`Strong`、`Moderate`、`Weak`、`Untranslatable`；`PartialEq`、`Eq`、`Clone`、`Copy`、`Display`、`Debug` を実装）は `verdict_of(obstruction: Float)` を通じて障害スコアを分類します。`verdict_as_text` は小文字タグ（`"morita"`、`"strong"`、`"moderate"`、`"weak"`、`"untranslatable"`）を描画し、`verdict_admits` は `Untranslatable` 以外のすべてのバリアントで `true` を返します。

| 障害スコア | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## 一致閉包 (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` は、`core.collections.union_find.UnionFindInt` 上で **Nieuwenhuis–Oliveras** の基底項一致閉包手続きを実装します。Knuth–Bendix 完備化は発散する可能性があるため意図的に避けており、有限基底項 DAG 上のシグネチャテーブル一致閉包は必ず最大 `O(|terms|)` ラウンドで停止します（各ラウンドは定数でない項シグネチャ `"symbol|c0,c1,..."` を `O(|terms| · α(|terms|) · arity_avg · log|terms|)` でハッシュ化します）。

### API リファレンス {#api-reference}

| 型 / 関数 | シグネチャ / フィールド | セマンティクス |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(非公開フィールド)* | 整数インデックス付き基底項 DAG（`0..n`）内のノード |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | 項を構築し `arity` をキャッシュ |
| `term_is_constant` | `fn(t: Term) -> Bool` | `t.arity == 0` の場合に限り `true` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | `symbol`、`arity`、および `args` 上の閉包前構文的等価性 |
| `Equation` | `{ lhs: Int, rhs: Int }` *(非公開フィールド)* | 項 ID 上の入力等式 `lhs ≡ rhs` |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | 等式を構築 |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(非公開フィールド)* | 閉包対象となる完全な有限項宇宙および等式群 |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | 等式集合を構築 |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(非公開フィールド)* | 最終的な同値類と収束反復回数 |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | `eqs.equations` で `UnionFindInt` を初期化し、不動点までシグネチャテーブルのマージを反復 |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | `t_id` が属する同値類の正規代表元 ID |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `t1_id` と `t2_id` が代表元を共有している場合に限り `true` |

`congruence_closure.vr` における信頼境界の `@framework(diakrisis, ...)` 公理：`congruence_close_terminates`、`congruence_close_sound`、`congruence_close_complete`、および `gauge_decidability_via_congruence_closure`。

### 例：`a ≡ b` から `f(a) ≡ f(b)` を導出する {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## ステータス {#status}

| ファイル | ステータス | 注記 |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) が `TheoryRegistry`、`load_theory`、`translate`、`check_coherence`、`audit_theory`、`audit_meta`、および判定ヘルパーをカバー |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) が JSON-RPC 2.0 パラメータパーサー、全 6 つのサーバーメソッド、および `-32601`/`-32602`/`1001`/`1002` のエラーパスをカバー |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) が `Term` コンストラクタ、構文的等価性、Nieuwenhuis–Oliveras 一致伝播、および不動点収束をカバー |
| `coord.vr` | **partial** | `TranslationVerdict`（[core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)）および `Ordinal`（[core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)）がインタープリタ下で通過；`MsfsCoord` / `MsfsTheoremCoord` スイートは別途追跡 |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) が `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT`、および `registered_morita_pairs()` をカバーし、[core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) が `translate`、`inverse`、`canonicalize`、および `decide_gauge_on_fragment` をカバー；`htt_to_owl2` は DL 決定可能フラグメントに対して忠実であり、`owl2_to_htt` と 1 対 1 で対になる 31 個の証人パラメータ化済み逆方向マーカーを備えています |

## 関連項目 {#see-also}

- **[Stdlib → math](/ja/docs/stdlib/math)** — 基盤となる ∞-トポス、Kan 拡張、認識論的構成、および Giry 構成。
- **[Stdlib → action](/ja/docs/stdlib/action)** — `oc_dc_bridge` と `coord` が消費する `Articulation` および `Enactment` 型。
- **[Stdlib → proof](/ja/docs/stdlib/proof)** — 翻訳された定理の証明証書。
- **[Verification → proofs](/ja/docs/verification/proofs)** — 翻訳された定理が Verum の `theorem` 宣言としてどのように現れるか。
- **[Verification → MSFS coord](/ja/docs/verification/msfs-coord)** — 操作的座標整合性監査。
- **[Verification → OWL 2](/ja/docs/verification/owl2)** — `owl2_to_htt` ブリッジの OWL 2 側。
- **[Verification → framework axioms](/ja/docs/verification/framework-axioms)** — `@framework` および `@framework_translate` 境界の監査。
- **[Verification → actic-dual](/ja/docs/verification/actic-dual)** — `oc_dc_bridge` によって実現される AC/OC 双対性。
- **[Cookbook → OWL 2 reasoning](/ja/docs/cookbook/owl2-reasoning)** — エンドツーエンドのオントロジー推論の例。
