---
sidebar_position: 13
title: 証明修復
description: "Verum ドキュメント: 証明修復。"
locale: "ja"
canonicalId: "tooling/proof-repair"
canonicalSha256: "318c2c8ea9536530"
slug: "/ja/docs/tooling/proof-repair"
---

# `verum proof-repair` — 構造化された修復提案 {#verum-proof-repair-structured-repair-suggestions}

カーネルが項を拒否したとき、または型チェッカーが証明責務（obligation）で失敗したとき、下流ツール（IDE / REPL / CLI）には単なるエラーメッセージ以上のものが必要です。可能性順にランク付けされ、関連定理のヒント、詳細ドキュメントへのディープリンク、および IDE のコードアクションに適した構造化フィールドを備えた**実行可能な修復提案**が求められます。

`verum proof-repair` は、そのエンジンの CLI サーフェスです。

## メンタルモデル {#mental-model}

証明またはカーネルの失敗は、9 つの型付き**失敗種別（failure kind）**のいずれかに分類されます。

| 種別 | 原因 |
|---|---|
| `refine-depth`  | K-Refine が拒否: 深さ厳密な内包表記が `dp(P) < dp(A) + 1` を満たしていません。 |
| `positivity`    | K-Pos が拒否: 帰納型における厳密正値性（strict positivity）違反です。 |
| `universe`      | K-Univ が拒否: 宇宙レベルの不整合です。 |
| `fwax-not-prop` | K-FwAx が拒否: フレームワーク公理の本体が `Prop` に属していません。 |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit が拒否: ラウンドトリップの失敗です。 |
| `type-mismatch` | 型の単一化（unification）に失敗しました。 |
| `unbound-name`  | 未束縛の名前参照です。 |
| `apply-mismatch`| apply 対象のシグネチャがゴールと一致しません。 |
| `tactic-open`   | タクティックが `Open` を返しました — 証明責務を閉じられませんでした。 |

エンジンは各種別に対して、ランク付けされた 1〜4 個の**修復提案**を出力します。各提案には以下が含まれます。

- `snippet` — そのまま挿入できるコード断片（IDE がコードアクションとして適用します）。
- `rationale` — 1 行の根拠説明。
- `applicability` — `machine_applicable` / `maybe_incorrect` / `has_placeholders` / `speculative`。
- `score` — `[0, 1]` 範囲の可能性スコア。
- `doc_link` — オプションのディープリンク。

## サブコマンド {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` は複数回指定できます。種別ごとの必須フィールドは事前に検証され、エラーメッセージには不足しているキー名が表示されます。

### 種別ごとのフィールドスキーマ {#field-schema-per-kind}

| 種別 | 必須の `--field` キー |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side`（`unit` または `counit` である必要があります） |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### 例 {#examples}

```bash
$ verum proof-repair --kind unbound-name --field name=foo_lemma
Failure kind: unbound-name
Suggestions (2):

  1. [0.80 | has_placeholders] mount <module>.{foo_lemma};
     ↪ unbound name — add a `mount` declaration importing the symbol from its defining module
     📖 https://docs.verum.lang/kernel/module-system
  2. [0.50 | speculative]      // `foo_lemma` is undefined.  Did you mean a lemma in scope?
     ↪ unbound name — query the suggestion engine for near-miss alternatives
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

## 検証契約 — `verum proof-repair` {#validation-contract}

| ルール | エラーメッセージ |
|---|---|
| `--kind` が不明 | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| 必須 `--field` が欠落 | `--kind X requires --field <key>=<value>` |
| `--field` の形式が不正（`=` がない） | `--field must be 'key=value', got '...'` |
| `--field` のキーが空 | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` が `plain`/`json` 以外 | `--format must be 'plain' or 'json'` |

## ランキング契約 {#ranking-contract}

提案はスコアの降順にソートされ、同点の場合はソース順で決定されます。すべての種別で 1 件以上の提案が生成されるため、IDE 利用側が空のリストを受け取ることはありません。

## 種別ごとの提案カタログ {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine は、述語のモーダル深さが台型（carrier type）の深さ + 1 より厳密に小さくない場合、深さ厳密な篩（refinement）を拒否します。修復エンジンは次の提案を提示します。

1. **述語の深さを下げる**（スコア 0.85、`has_placeholders`）— 原則に沿った修正です。`dp(P) < dp(A) + 1` を満たすように述語を再定式化します。
2. **K-Refine-omega をオプトインする**（スコア 0.45、`speculative`）— 有限深さの篩が真に制約的すぎる場合、`@require_extension(vfe_7)` によって順序数（ordinal）値の深さ規則を要求します。

### `positivity` {#positivity}

K-Pos は厳密に正値でない再帰を拒否します（Berardi 1998 は任意の負の出現から `False` を導出します）。

1. **再帰参照の位置を変更する**（スコア 0.9、`has_placeholders`）— 再帰型を厳密に正の位置（すべての矢印の右側、関数型引数の内部ではない位置）へ移動します。
2. **`@coinductive` に変換する**（スコア 0.35、`speculative`）— 整礎的（well-founded）ではなく生産的（productive）な自己参照を意図している場合、代わりに余帰納型（coinductive）として宣言します。

### `universe` {#universe}

K-Univ は、ソースの宇宙レベルが期待される宇宙レベル以下（≤）であることを要求します。

1. **明示的な宇宙昇格（universe ascent）を追加する**（スコア 0.8）— `Lift<T>(_)` でラップするか、型注釈を追加して宇宙レベルを引き上げます。

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx は、`Prop` 型を持つフレームワーク公理の本体のみを許容します。それ以外を許すと、利用者が任意の計算可能関数を公理として仮定できてしまいます。

1. **`Prop` 値の述語として再定式化する**、または
2. **定義束縛（definitional binding）が必要な場合は `@def` にダウングレードする**。

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit は、α ⊣ ε のラウンドトリップ恒等式を強制します。

1. **ラウンドトリップ恒等式を確認する**（スコア 0.7）— `alpha_of(epsilon(α)) ≡ α`（または余単位側の双対）がゲージ同値（gauge equivalence）のもとで成り立つかを検証します。

### `type-mismatch` {#type-mismatch}

推論された型と期待される型が一致しません。

1. **明示的な変換・型強制（coercion）を追加する**（スコア 0.75）、または周囲の項を修正します。

### `unbound-name` {#unbound-name}

参照された識別子が現在のスコープ内で解決できません。

1. **`mount` を追加する**（スコア 0.8）— `mount <module>.{name};`。
2. **`verum proof-draft --suggest` を通じて提案エンジンに照会**し、近似候補を取得します。

### `apply-mismatch` {#apply-mismatch}

適用された補題の結論が現在のゴールと単一化できません。

1. **明示的な引数で補題をインスタンス化する**（スコア 0.78、`has_placeholders`）— `apply X with [a, b]` を参照してください。
2. **`apply auto;` にフォールバックする**（スコア 0.35、`maybe_incorrect`）— ポートフォリオ SMT 探索によってゴールが自動的に解消される場合があります。

### `tactic-open` {#tactic-open}

タクティックがゴールを閉じられませんでした。代替手段を連鎖させるか、手動証明へステップインしてください。

1. **より厳格な戦略を連鎖させる**（スコア 0.55、`speculative`）— `apply <tactic> || apply auto || apply lia`。

## 一般的な IDE 統合 {#typical-ide-integration}

```bash
# verify の実行がカーネル規則の拒否で失敗した場合、IDE は構造化された失敗データを使って
# CLI を呼び出し、上位の提案をコードアクションとして描画します。
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

各提案に含まれる doc-link は、ユーザーがコードアクションの「詳細（More info）」を選択した際にブラウザで開かれます。

## カスタム修復エンジンの合成 {#composing-custom-repair-engines}

プロジェクト固有のエンジンをデフォルトのカタログと並べてプラグインできます — LLM 修復アダプタ、MSFS コーパス対応アダプタ、プロジェクト固有のショートカットカタログなどです。CLI サーフェスは変わらず、統合された提案はスコア順に再ランク付けされます（同点はソース順で決定）。

## 将来の統合 {#future-integration}

現在の CLI では、利用者が `--kind` と構造化フィールドを手動で指定する必要があります。自然な本番パスは自動射影（automatic projection）です。`verum verify` 中のあらゆるカーネル拒否が型付き失敗種別にマッピングされ、診断エミッタがインラインで修復エンジンを呼び出し、IDE の利用者はオプトインなしですべての型エラー／篩失敗／カーネル拒否診断の中にランク付けされた修復提案を見られるようになります。

その射影は進行中ですが、外部ツールが安定した JSON スキーマに対して今すぐ連携できるよう、CLI サーフェスは先行して提供されています。

## 相互参照 {#cross-references}

- **[検証 → 反例](/ja/docs/verification/counterexamples)** — SMT が SAT を返したとき、そのモデルが失敗の詳細となります。この修復エンジンはそれに対する*構成的（constructive）*な補完です。
- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — 多くの修復スニペットがタクティック呼び出し（`apply auto;`、`mount X;`）を参照しています。タクティックの形式についてはこのカタログが信頼できる唯一の情報源です。
- **[リファレンス → 用語集](/ja/docs/reference/glossary)** — エラーコードの説明への相互リンクです。
