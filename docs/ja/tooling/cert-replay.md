---
sidebar_position: 20
title: SMT 証明書の検査
description: "Verum ドキュメント：SMT 証明書の検査。"
locale: "ja"
canonicalId: "tooling/cert-replay"
canonicalSha256: "cf87163eeb12b70d"
slug: "/ja/docs/tooling/cert-replay"
---

# SMT 証明書の検査 {#smt-certificate-inspection}

`verum cert-replay` は SMT 証明書のフォーマットを検査し、アダプタの結果を収集します。カーネル専用（`kernel_only`）アダプタは、本体ハッシュ、認識された理論、構文、および登録済みの規則名を検査します。前提から結論への各推論の論理的妥当性は**検証しません**。成功時の結果は `Accepted` ではなく `StructuralOnly` となります。

証明書には偽の結論と、新しく計算されて完全に一致するハッシュの両方を含めることが可能です。同様に、`refl` という名前を認識したとしても、結論内の 2 つの項が等しいことを確立するわけではありません。整合性と規則名のカバレッジは有用な診断情報ですが、どちらも SMT ソルバを信頼コンピューティングベース（TCB）から排除するものではありません。

ネイティブ証明項については、両方の Verum ネイティブチェッカを使用して厳密な命題を検証する[ネイティブ判断リプレイ](./native-proof-replay.md)を使用してください。

## コマンド {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` および `cross-check` は常にカーネル検査の結果を保持します。構造的な証拠しか得られない場合（`--require-consensus` を指定しない `cross-check` を含む）、どちらも非ゼロの終了ステータスを返します。失敗時でも、レポートはプレーンテキスト、JSON、Markdown の各形式で取得できます。要求されたアダプタやツールが欠落している場合も成功しません。`--require-consensus` を外してもこれらの要件を回避することはできません。

外部推論リプレイアダプタは実装されていません。Z3、CVC5、veriT、OpenSMT、または MathSAT を選択すると、該当アダプタが存在しないことを示す `Error` が返ります。ソルバの実行ファイルをインストールしてもアダプタが実装されるわけではありません。テストダブルはユニットテストビルドにのみ存在し、CLI から選択することはできません。バックエンドやフォーマットが一覧に表示されていても、意味的な証明リプレイがサポートされていることを意味するわけではありません。

## 結果の権威性 {#result-authority}

| 結果 | 意味 |
| --- | --- |
| `StructuralOnly` | 整合性と構文を検査済み。推論の妥当性は確立されていない。 |
| `Accepted` | 選択されたアダプタがリプレイの成功を報告した。その実装と信頼境界を特定する必要がある。 |
| `Rejected` | 検査またはリプレイが成果物を拒否した。診断ステージを確認すること。 |
| `ToolMissing` | 要求されたアダプタを実行できなかった。 |
| `Error` | リプレイが利用可能な結果を生成しなかった。 |

ネイティブ定理の認証には、整形式の命題、その命題に対して検証された証明項、明示的な仮定、およびソースからの忠実なエラボレーションが必要です。クロスフォーマット認証にはさらに、命題を保存する変換と、変換先システムによる実際の検証が必要です。証明書のファイル名もエクスポートコマンドの成功も、これらの義務が満たされたことを証明するものではありません。
