---
sidebar_position: 20
title: SMT 証明書の検査
description: "Verum ドキュメント: SMT 証明書の検査 — フォーマット、構造的リプレイパイプライン、バックエンド、JSON スキーマ、および権威境界。"
locale: "ja"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/ja/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT 証明書の検査 {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` は SMT 証明書エンベロープ（`SmtCertificate`）を検査し、Verum の組み込み構造チェッカ（`kernel_only`）を実行して、認識された検証器スロットごとのリプレイ判定を収集します。

`kernel_only` アダプタは、内容の整合性（BLAKE3 の `body_hash`）、SMT-LIB 理論への所属、フォーマット固有のステップ分解、および正規ルールレジストリ内の規則名所属を検査します。前提から結論への各推論ステップの論理的妥当性は**検証しません**。そのため、成功時の結果は `Accepted` ではなく `StructuralOnly` となります。

証明書には、偽の結論と、新しく計算されて一致する BLAKE3 ハッシュの両方を含めることが可能です。同様に、`refl` のような規則名を認識したとしても、そのステップの結論にある 2 つの項が等しいことを確立するわけではありません。整合性と規則名のカバレッジは、破損した出力や不正な形式のソルバ出力を検出するための有用な診断情報ですが、どちらも SMT ソルバを信頼計算基盤（TCB）から排除するものではありません。

Verum の信頼できるネイティブチェッカによって厳密な命題に対して検証されるネイティブ証明項については、[ネイティブ証明リプレイ](./native-proof-replay.md)を使用してください。

## クイックスタート {#quick-start}

外部のリプレイバックエンドを呼び出す前に、`verum cert-replay` が返す `StructuralOnly` と `Rejected` のエンベロープ判定をモデル化します。

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### 入力モード（`--cert` 対インラインフラグ） {#input-modes-cert-vs-inline-flags}

`replay` と `cross-check` のいずれも、排他的な 2 通りの方法で証明書を受け付けます。

- **ファイル入力（`--cert <FILE>`）**: ディスクから JSON シリアライズされた `SmtCertificate` を読み込み、格納されている `body_hash` を `body` の BLAKE3 ダイジェストと照合します。永続化された証明書や改ざん検出にはこちらが推奨されます。
- **インライン入力（`--format`、`--theory`、`--conclusion`、`--body`）**: メモリ上で `SmtCertificate` を構築し、`--body` から `body_hash` を自動計算します。`--format`、`--theory`、`--conclusion`、`--body` のすべてを空でない値として指定する必要があります。

`--cert` が渡された場合、インラインフラグは無視されます。

### 共通オプション {#common-options}

| フラグ | デフォルト | 意味 |
| --- | --- | --- |
| `--backend <BACKEND>` | *(`replay` では必須、`cross-check` では任意・複数指定可)* | 呼び出すバックエンドスロット。`cross-check` で `--backend` を省略すると、常時有効な `kernel_only` ベースラインとともにすべての外部バックエンドスロットを実行します。 |
| `--cert <FILE>` | — | JSON 形式の `SmtCertificate` ファイルへのパス（例: `proof.cert.json`）。 |
| `--format <FMT>` | `""` | インライン証明書のフォーマットタグ（`--cert` 省略時に必須）。 |
| `--theory <TH>` | `""` | インラインの SMT-LIB 理論名（`--cert` 省略時に必須）。 |
| `--conclusion <C>` | `""` | インラインの定理形状の結論文字列（`--cert` 省略時に必須）。 |
| `--body <BODY>` | `""` | インラインの生証明書本文テキスト（`--cert` 省略時に必須）。 |
| `--require-consensus` | `false` | `cross-check` において、`ToolMissing` 以外のすべてのバックエンドが `Accepted` を返したことも追加でアサートします。 |
| `--output <FMT>` | `plain` | レポート形式: `plain`、`json`、または `markdown`。 |

## 証明書 JSON スキーマ（`proof.cert.json`） {#certificate-json-schema-proof-cert-json}

`--cert` に渡されるファイルは `verum_verification::cert_replay::SmtCertificate` に直接デシリアライズされます。

| フィールド | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `format` | string | はい | 正規の `snake_case` フォーマット識別子（`verum cert-replay formats` を参照）。 |
| `theory` | string | はい | 宣言された SMT-LIB 理論タグ（20 エントリの `KNOWN_THEORIES` 許可リストで検証）。 |
| `conclusion` | string | はい | 証明書が主張する定理形状の結論（非空でなければならない）。 |
| `body` | string | はい | フォーマット固有の生の証明トレースペイロード（非空でなければならない）。 |
| `body_hash` | string | はい | `body` の小文字 64 桁 16 進 BLAKE3 ダイジェスト。出力後の改変を検出するため `kernel_only` が検査します。 |
| `source_solver` | string \| `null` | いいえ | 元の検証器ビルドを識別する任意の自由形式プロベナンス文字列。 |

バックエンド非依存の `verum_canonical` フォーマットを用いた `proof.cert.json` の例:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## サポートされている証明書フォーマット（`verum cert-replay formats`） {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` は、構造分解器が認識する **6 つ**の証明書フォーマット（4 つのバックエンド中立またはクロスソルバなトレースフォーマットと、プライマリおよびセカンダリ SMT バックエンド向けの 2 つのネイティブ証明フォーマット）を列挙します。

| フォーマット / エイリアス | `decompose_cert` によってパースされるトレース構文 | コメント構文 |
| --- | --- | --- |
| `verum_canonical`（エイリアス: `canonical`、`verum`） | 行指向: `step <id> <rule> [<premise>...] : <conclusion>` | `;` から行末まで |
| `alethe` | 括弧付き形式: `(assume <id> <expr>)`、`(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`、`(anchor ...)` | `;` から行末まで |
| `lfsc_pattern`（エイリアス: `lfsc`） | リスト先頭アトムが正規ルールレジストリで解決される入れ子の S 式 | `;` から行末まで |
| `open_smt`（エイリアス: `opensmt`、`opensmt2`） | 行指向: `<id> := <rule> [<premise>...] : <conclusion>` | `;` から行末まで |
| `mathsat`（エイリアス: `mathsat5`） | 行指向: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` から行末まで |
| プライマリソルバのネイティブ証明フォーマット | 深さ優先で走査される入れ子の S 式木 `(rule_name <subproof>* <conclusion>)` | `;` から行末まで |

お使いのツールチェーンビルドに登録されている正確な 6 つのフォーマット識別子を確認するには、`verum cert-replay formats --output json` を実行します。

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

フォーマットが一覧に表示されていることは、構造分解器がそのステップ構文をパースし規則名を検査できることを意味しますが、意味的な推論リプレイをサポートしていること**ではありません**。

## 認識されているリプレイバックエンド（`verum cert-replay backends`） {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` は、認識されている **6 つ**のバックエンドスロットを列挙します。

- **`kernel_only`**（エイリアス: `kernel`、`is_intrinsic: true`）: Verum の組み込み構造検査ベースラインです。`replay` と `cross-check` の双方で常に最初に実行されます。`StructuralOnly` または `Rejected` を返します（`Accepted` は返しません）。
- **外部アダプタスロット**（`is_intrinsic: false`）: `verit`、`open_smt`（エイリアス: `opensmt`、`opensmt2`）、`mathsat`（エイリアス: `mathsat5`）、および `verum cert-replay backends` によって出力されるプライマリとセカンダリの SMT ソルバスロット。

:::warning{title="外部推論リプレイアダプタは実装されていません"}
任意の外部バックエンドを選択すると、`certificate inference replay adapter for <backend> is not implemented` というメッセージとともに `ReplayVerdict::Error` が生成されます。`PATH` 上にソルバの実行ファイルをインストールしてもアダプタが実装されるわけでは**ありません**。テストダブル（`MockReplayEngine`）はクレートのユニットテストにのみ存在し、CLI からは選択できません。
:::

`verum cert-replay backends --output json` の出力例:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## 構造検査ステージと `Rejected` 診断 {#structural-inspection-stages-and-rejected-diagnostics}

すべての `replay` および `cross-check` 実行では、最初に `KernelOnlyReplayEngine` が 6 つの連続チェックを実行します。いずれかのチェックに失敗すると、ステージ固有の `reason` を伴う `ReplayVerdict::Rejected` を返します。

| ステージ | 実行されるチェック | 拒否時の `reason` |
| --- | --- | --- |
| 1. 本文の存在 | `body` が非空であること | `empty body` |
| 2. 結論の存在 | `conclusion` が非空であること | `empty conclusion` |
| 3. 理論の許可リスト | `theory` が `KNOWN_THEORIES`（20 種類の SMT-LIB ロジック: `QF_BV`、`QF_LIA`、`QF_LRA`、`QF_NIA`、`QF_NRA`、`QF_UF`、`QF_UFLIA`、`QF_UFLRA`、`QF_UFNIA`、`QF_UFNRA`、`LIA`、`LRA`、`NIA`、`NRA`、`UF`、`UFLIA`、`UFLRA`、`UFNIA`、`UFNRA`、`ALL`）に含まれていること | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 整合性 | `body` から再計算した BLAKE3 16 進ダイジェストが `body_hash` と一致すること | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. ステップ分解 | `decompose_cert` が `format` に従って `body` を 1 つ以上の `InferenceStep` レコードにパースできること | `cert body malformed (line N): <detail>` または `cert body decomposed to zero steps` |
| 6. 規則名レジストリ | すべてのステップの `rule` が `KERNEL_RULE_REGISTRY` 内のエントリ（命題/導出、ド・モルガン/ITE/XOR、等式、モーダスポネンス/仮定、量化子/束縛子、線形/非線形算術、配列、書き換え、定義、および終了マーカー）に対応すること | `rules not in canonical kernel-rule registry: <sorted list>` |

6 つのチェックすべてを通過すると、`kernel_only` は次の `detail` とともに `StructuralOnly` を出力します。

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## 実例 {#worked-examples}

### インライン構造検査（プレーンテキスト） {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

構造検査だけでは証明権威を確立しないため、このコマンドは完全なレポートを出力した上で非ゼロの終了コードを返します。

### JSON レポート（`--output json`） {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown レポート（`--output markdown`） {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### 拒否された証明書（未登録の規則） {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### クロスチェックレポート（`verum cert-replay cross-check`） {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## 結果の権威性と終了ステータス {#result-authority-and-exit-status}

| 結果 | 意味 | 証明権威を確立するか？ |
| --- | --- | --- |
| `StructuralOnly` | 整合性、理論、構文、および規則名を検査済み。論理的な推論の妥当性は未検証。 | いいえ |
| `Accepted` | 選択されたアダプタが証明ステップを再検査し、証明書を受理した（明示的な信頼境界を持つ実装済み推論リプレイアダプタが必要）。 | アダプタ依存 |
| `Rejected` | 検査またはリプレイが成果物を拒否した。失敗ステージについては `reason` を確認すること。 | いいえ |
| `ToolMissing` | 要求された外部リプレイ実行ファイルが `PATH` 上で利用できなかった。 | いいえ |
| `Error` | リプレイアダプタが未実装、または内部エラー／トランスポートエラーで失敗した。 | いいえ |

### 終了コード契約 {#exit-code-contract}

- `verum cert-replay formats` および `verum cert-replay backends` は、`--output` が有効な場合に終了コード `0` で終了します。
- `verum cert-replay replay` および `verum cert-replay cross-check` は、ステータスを返す前に常にレポート（`plain`、`json`、または `markdown`）を出力します。`kernel_only` が `StructuralOnly` を返した場合、外部バックエンドが `Error` や `ToolMissing` を返した場合、または `--require-consensus` なしで `cross-check` を実行した場合を含め、証明権威が存在しないときは常に**非ゼロ**で終了します。`--require-consensus` を外しても、構造検査や未実装のアダプタが合格終了コードに変わることはありません。

ネイティブ定理の認証には、整形式の命題、その命題に対して検証された証明項、明示的な仮定、およびソースからの忠実なエラボレーションが必要です。クロスフォーマット認証にはさらに、命題を保存する変換と、変換先システムによる検証が必要です。証明書のファイル名も構造検査の通過も、これらの義務が満たされたことを確立するものではありません。

## 検証契約 {#validation-contract}

| 規則 | エラー |
| --- | --- |
| `--output` が `plain` / `json` / `markdown` でない | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| 未知の `--format` | 認識されているフォーマット名とエイリアスを列挙した不正引数エラー |
| 未知の `--backend` | 認識されているバックエンド名を列挙した不正引数エラー |
| インラインの `--theory`、`--conclusion`、または `--body` が空 | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` ファイルが読み取り不可または不正な JSON | I/O 失敗または `cert file <path> must be valid SmtCertificate JSON: ...` |

## 関連項目 {#see-also}

- **[ネイティブ証明リプレイ](./native-proof-replay.md)** — カーネル検証済みネイティブ判断（`verum-native/1`）およびソース証明キャリア。
- **[検証 → 証明のエクスポート](../verification/proof-export.md)** — 成果物の区別表と現在のエクスポート境界。
- **[検証 → 信頼カーネル](../verification/trusted-kernel.md)** — ポータブルなネイティブ `proof_checker` と信頼計算基盤。
- **[CLI リファレンス](./cli.md#smt-certificate-replay)** — トップレベル CLI サマリー。
