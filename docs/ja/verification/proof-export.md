---
sidebar_position: 9
title: 証明のエクスポート
description: "verum export でサポートされるエクスポート形式、外部証明ターゲットの拒否、出力パス、プロベナンスサイドカー、および受理要件。"
locale: "ja"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/ja/docs/verification/proof-export"
---

# 証明のエクスポート {#proof-export}

`verum export`（およびそのエイリアス `verum export-proofs`）は、有効化されている 2 つのエクスポートターゲット — **バージョン管理された型付き IR**（`typed-ir`）および **OWL 2 Functional-Style Syntax**（`owl2-fs`） — を提供する一方で、外部の証明ターゲット（`lean`、`coq`、`dedukti`、`agda`、および `metamath`）については、出力ファイルを探索または作成する前にフェイルクローズで**拒否**します。

:::warning{title="外部証明ターゲットはファイル I/O の前に拒否されます"}
プロジェクトのエクスポータは、型付けされた正確なソース言明を外部の証明支援系レンダラまでまだ伝播できていません。`axiom name : Prop`、`sorry`、`Admitted`、`postulate`、または `$= ? $.` を出力してもソース言明を確立したことにはならず、ソースの出典情報やプロベナンスサイドカーによって欠落した翻訳を修復することもできません。`lean`、`coq`、`dedukti`、`agda`、または `metamath` を指定すると終了コード `106`（`FeatureNotImplemented`）で終了し、ユーザーが指定した既存の出力ファイルには一切触れずに残します。
:::

## クイックスタート {#quick-start}

`verum export --to typed-ir`（またはエイリアス `verum export-proofs`）で型付き証明 IR をエクスポートする前に、クリーンな算術定理をローカルで検証します。

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## コマンド概要 {#command-synopsis}

`verum export` と `verum export-proofs` はどちらも `crates/verum_cli/src/commands/export.rs` 内の同一の実装を経由します。

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| フラグ / 引数 | 必須 | 動作 |
|---|---|---|
| `--to <FORMAT>` | はい | ターゲット形式を選択します（下記のターゲット表を参照）。 |
| `[FILE]` | `typed-ir` のみ | 型検査およびエクスポートを行う単一の `.vr` ソースファイル。`Verum.toml` をルートとしてプロジェクトを走査する `owl2-fs` では使用されません。 |
| `-o`, `--output <PATH>` | いいえ | 出力先ファイルパス。デフォルトは `typed-ir` で `<source>.vtir`、`owl2-fs` で `certificates/owl2-fs/export.ofn` です。親ディレクトリは自動的に作成されます。 |
| `--with-provenance` | いいえ | `owl2-fs` の場合、`<output>.provenance.json` に帰属サイドカーを書き出します。`typed-ir` では無視されます。拒否された外部証明ターゲットを有効化することはなく、証明権限も持ちません。 |

## ターゲット形式 {#target-formats}

| ターゲット (`--to`) | 受理される別名 | 拡張子 | 状態 | デフォルト出力パス | 終了時の挙動 |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | 有効 | `<source>.vtir` | 検査済みエクスポート成功時に `0`；型検査が失敗した場合または `<FILE>` が省略された場合は非ゼロ |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | 有効 | `certificates/owl2-fs/export.ofn` | エクスポート成功時に `0`；マニフェストが見つからない場合またはファイル I/O が失敗した場合は非ゼロ |
| `lean` | `lean4` | `.lean` | 拒否 | 書き出しなし | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | 拒否 | 書き出しなし | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | 拒否 | 書き出しなし | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | 拒否 | 書き出しなし | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | 拒否 | 書き出しなし | `106` (`FeatureNotImplemented`) |

認識されない形式名（例: `isabelle`）は、引数解析の段階で無効な引数の診断メッセージと終了コード `1` により拒否されます。

## 型付き IR のエクスポート（`--to typed-ir`） {#exporting-typed-ir-to-typed-ir}

`typed-ir` は、フロントエンドの型検査後かつバイトコードまたはネイティブローワリング前に、検査済みの単一 Verum モジュールの正準でバージョン管理された自己記述的 JSON シリアライズ（`verum_compiler::typed_export`、スキーマ `verum-typed-ir` バージョン `2.0.0`）を出力します。

```bash
# デフォルト出力: src/main.vtir
verum export --to typed-ir src/main.vr

# 明示的な出力パス
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### 契約と正準バイト表現 {#contract-and-canonical-bytes}

1. **エクスポート前検査。** フロントエンドは成果物を構築する前に、完全な構文解析、登録、および型推論（`check_only`）を実行します。型エラーを 1 つでも含むファイルは拒否され、`.vtir` ファイルは書き出されません。
2. **明示的なスキーマ境界。** ワイヤ型は内部 AST 構造体から直接シリアライズされるのではなく、明示的に変換されます。
3. **バイト決定性。** マップはソートされたキーを使用し、宣言は名前順にソートされ、ネストした項目はソース順を保持し、出力は末尾に改行を伴う整形済み JSON になります。タイムスタンプ、絶対ファイルシステムパス、および環境値はファイルに入りません。
4. **ロスレスフォールバックを備えた構造化式。** 契約（`requires`、`ensures`、`decreases`）、属性、および本体はカバーされている箇所では構造的に出力され、カバーされていない形式については正準なプリティプリンタによって描画される明示的な `Opaque { source }` ノードにフォールバックします。
5. **逐語的な属性保持。** 外部バックエンドが属性をキーとして処理できるよう、属性はその名前とソースレンダリングされた引数とともに保持されます。

代表的なトップレベルエンベロープ：

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## OWL 2 オントロジーのエクスポート（`--to owl2-fs`） {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` は現在のプロジェクトマニフェストディレクトリ配下のすべての `.vr` ファイルを走査し（隠しディレクトリ、`target/`、および `node_modules/` をスキップ）、`verum audit --owl2-classify` と共有される正準の `Owl2Graph` を構築し、決定的な CI 差分のためにソートされた W3C OWL 2 Functional-Style Syntax の `.ofn` ドキュメントを書き出します。

```bash
# デフォルト出力: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# カスタム出力パス＋プロベナンスサイドカー (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

属性から公理への正確なマッピング、ベース IRI 規則、および `verum import --from owl2-fs` との往復ワークフローについては、[OWL 2 統合](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)を参照してください。

### プロベナンスサイドカー（`--with-provenance`） {#provenance-sidecar-with-provenance}

`--to owl2-fs` とともに `--with-provenance` が指定されると、Verum は `.ofn` ファイルと並べて `<output>.provenance.json`を書き出します。各エントリはプロジェクト走査中に見つかった宣言の帰属情報を記録します。

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

付随ファイルには、検出されたソースファイルのトップレベルで宣言された公理、定理、補題、系が含まれます。`--with-provenance` を指定した場合、ファイルの走査や構文解析でエラーが発生したり、これらの宣言のいずれかで `@framework` マーカーの形式に誤りがあったり、ソース範囲が曖昧だったりすると、エクスポートが停止し、どちらの出力ファイルにも書き込まれません。

| サイドカーフィールド | 意味 |
|---|---|
| `schema_version` | 複数の `@framework` マーカーを持つ宣言が一つでもあれば、ファイル全体がバージョン `2` になります。それ以外は `1` です。 |
| `target_format` | 正準のターゲット文字列（`"owl2-fs"`）。 |
| `declaration_count` | 収集された `axiom`、`theorem`、`lemma`、および `corollary` 宣言の数。 |
| `declarations[].name`, `kind`, `source_file` | 宣言された識別子、キーワード種別、およびマニフェスト相対パス。 |
| `declarations[].framework_name`, `framework_citation` | マーカーが一つの場合にその内容を記録します。マーカーがない場合や複数ある場合は、両方とも `null` になります。 |
| `declarations[].frameworks` | バージョン `2` のみ。各宣言に `{name, citation}` の組をソースコード順に列挙し、重複や未知の名前も保持します。マーカーがなければ `[]` です。 |
| `declarations[].discharge_strategy` | 常に `"statement_only"` — ローワリングされた証明項を持たない帰属メタデータであることを示します。 |
| `declarations[].obligation_hash`, `proof_term` | 予約フィールド（`null`）；プロベナンスは証明を認証したりリプレイしたりしません。 |

## 外部証明ターゲットの拒否 {#refusal-of-foreign-proof-targets}

`lean`、`coq`、`dedukti`、`agda`、または `metamath` を指定して `verum export` または `verum export-proofs` を呼び出すと、プロジェクトファイルを走査したりファイルシステムを変更したりする前に即座に失敗します：

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

コマンドを繰り返し実行しても既存の成果物が上書きされることはなく、admitted なスキャフォールドで置き換えられることもありません。別の場所に保存された歴史的なスキャフォールドは、証明証明書ではなく未検証の移行用入力のまま残ります。

## 各種成果物の区別 {#distinct-artifacts}

| 成果物 | 意味 |
|---|---|
| `verum-native/1` 判断 | ポータブルチェッカーによってリプレイされる、正確なネイティブ言明および証明書 |
| `verum-native-funext/1` 判断 | 明示的に選択された依存関数外延性の下でのネイティブ証明リプレイ |
| `verum-source-pi-id/1` キャリア | 明示的な論理プロファイルの下でエラボレートされた、実際のソースおよび選択された宣言 |
| `verum-source-finite/1` キャリア | 全入力に対するネイティブ判断へとエラボレートされた、実際の有限関数本体および契約 |
| `.vproof` | 独自の入力契約の下で `verum check-proof` が受理する最小の閉じた証明書 |
| `SmtCertificate` | 不透明なトレースバイト列と検証義務ハッシュを運ぶ信頼されないソルバーエンベロープ。`replay_smt_cert` によって `UnsupportedSmtCertificate` として拒否される |
| 型付き IR (`.vtir`) | 正準の検査済みプログラム表現（`verum-typed-ir` v`2.0.0`）であり、外部定理の証明ではない |
| OWL 2 出力 (`.ofn`) | `@owl2_*` 属性から出力されるオントロジー表現であり、ソース契約の証明ではない |
| プロベナンスサイドカー (`.provenance.json`) | ソースおよび `@framework(...)` の帰属メタデータであり、定理の証明書ではない |

## 保持されている外部レンダラと有効化された受理パスの比較 {#retained-foreign-renderers-vs-enabled-admission-paths}

コードベースに保持されている内部の外部レンダラは、レンダリング回帰対照テストによって実行される実装コンポーネントであり、有効化されたプロジェクトの証明受理パスではありません。サポートされている適用（application）はすべての明示的な引数を保持し、レンダラは忠実に翻訳できない中間命題、スコープ付き束縛、またはジェネリック具象化を拒否します。それらのステップを省略して最終結論だけを証明することはできません。

フォーマットの検査だけでは、ターゲットチェッカーでの受理を確立したことになりません。ターゲットを絞った独立の Lean 対照テストでは、実際にレンダリングされた適用を検査し、引数を改変した同じ適用を拒否します。ただし、これは翻訳一般の健全性を主張するものではありません。

現時点でソースおよびネイティブの証明検査を行うには、[知識システムプロファイル](./knowledge-systems.md)または明示的な[有限ソース関数プロファイル](../tooling/native-proof-replay.md#finite-source-function-contracts)を使用してください。

## 証明ターゲットを有効化するための条件 {#conditions-for-enabling-a-proof-target}

プロジェクトの証明書エクスポータとして外部証明ターゲットを有効化するには、以下のすべてを満たす必要があります：

1. **完全な言明の保存。** 束縛子、宇宙レベル、依存型、前提、定義、および認められた公理は、言明を単なる `Prop` プレースホルダに潰すことなく忠実に翻訳されなければなりません。
2. **型に棲む証明項。** 証明項はその翻訳された言明を型として持たなければなりません。命題の言明そのものは自身の証明ではありません。
3. **ターゲットチェッカーによるリプレイ。** ターゲットチェッカーは、宣言されていない仮定や埋められていない穴（admitted hole）なしに出力された項をリプレイできなければなりません。
4. **プロベナンスと結果の保持。** ソース識別子、ターゲット識別子、およびチェッカーの結果が証明書とともに記録されなければなりません。

証明の保存は、基礎付けの保存性（conservativity）、忠実性（faithfulness）、または等価性よりも弱い性質です。これらのより強いメタ理論的性質にはそれぞれ独自の証明が必要であり、フレームワークラベルだけでそれらのいずれかを確立することはできません。

## 実装と関連ドキュメント {#implementation-and-related-documentation}

- プロジェクトのエクスポート受理ゲート:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- 型付き IR シリアライザ:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- 独立したソースエラボレータ:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI 検証ワークフロー](./cli-workflow.md): 終了コード（`101`、`105`、`106`）とコマンド契約。
- [知識システムプロファイル](./knowledge-systems.md): 再現可能なネイティブおよびソース連動リプレイ。
- [OWL 2 統合](./owl2.md): Functional-Style Syntax のエクスポートおよびインポートワークフロー。
