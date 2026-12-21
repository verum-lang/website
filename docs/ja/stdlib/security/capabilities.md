---
sidebar_position: 14
title: "capabilities — サポートされる境界"
description: "値レベルのケイパビリティ制限、実行時パーミッションゲーティング、未サポートの認可アノテーション、および実行時分類ラベルとの違い。"
locale: "ja"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/ja/docs/stdlib/security/capabilities"
---

# ケイパビリティと分類境界 {#capabilities-and-classification-boundaries}

`core.security.capabilities` は利用可能な標準ライブラリモジュールではなく、`@cap(...)` も組み込みの認可契約ではありません。誰が関数を呼び出せるか、あるいは機密データを公開できるかを定めるためにこれらを使用しないでください。未認識の属性は警告付きで受理される場合がありますが、コンパイルが成功しても、そのアノテーションがポリシーを強制することにはなりません。[属性レジストリ](/ja/docs/reference/attribute-registry)を参照してください。

システムコールおよびリソーススコープに対する明示的な実行時パーミッションチェックのために、標準ライブラリは別個のモジュール `core.security.permission`（`check_permission`、`PermissionScope`、`PermissionDenied`）を提供しています。これは値レベルのケイパビリティ型やコンパイラの分類アノテーションとは独立して動作します。

## 値に対するケイパビリティ制限 {#capability-restrictions-on-values}

この言語には、これとは別のケイパビリティ制限型構文 `T with [Read, Write]` があります。これは関数に権限を付与するのではなく、値に対する制限を記述します。サポートされる型関係とその限界については、[ケイパビリティの減衰](/ja/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)を参照してください。

これらの制限は、ユーザー認証を実装するものでも、実行時セキュリティラベルから権限を導出するものでもありません。アプリケーションコードは、保護された操作の前に資格情報を検証し、認可ポリシーを適用する必要があります。

## 実行時ラベルと機密解除 {#runtime-labels-and-declassification}

[`core.security.labels`](/ja/docs/stdlib/security/labels) は実行時の分類タグを提供します。`Labeled<T>` は実行時の `Label` フィールドを持ちますが、ラベル型パラメータは持ちません。その API には `declassify(Labeled<T>)` 関数、ケイパビリティで保護された抽出機能、およびラベル変更の自動監査はありません。

このモジュールの `combine` コールバックは生の値を受け取ります。その出力タグは、コールバックがログや他の出力先に何を送信できるかを制約しません。`@cap` アノテーションや推論された機密解除レポートに頼るのではなく、それらの操作を直接レビューしてください。

## コンパイラの分類アノテーション {#compiler-classification-annotations}

`@classification` および `@declassify` に対するコンパイラの処理は、実行時の `Labeled<T>` タグとは独立しています。分類ダウンフローウォーカーにおいて、関数に `@declassify` を付けると、その関数の本体がスキップされます。これは `Labeled<T>` を抽出するわけでも、`@cap` の付与を要求するわけでも、データの公開が安全であることを証明するわけでもありません。

通常のコンパイルパイプラインでは、昇格された `mls_level` の下で宣言チェックおよびコンテキスト境界チェックが強制されます。呼び出し分類ウォーカーはそのパイプラインに統合されておらず、その分類サイドカーはレキシカル追跡やインポートされたシグネチャの追跡を提供しません。したがって、宣言チェックに合格しても、非干渉性（noninterference）が確立されたり、プロシージャ間の情報漏洩がすべて防止されたりするわけではありません。

アノテーションリーダーおよびウォーカーは、[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs) および [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs) で定義されています。実行時ラベルはこの解析を自動的に構成しません。データフローをレビューする際は、アノテーション処理、アプリケーション認可、および実行時ラベルの比較をそれぞれ別の関心事として扱ってください。

## 関連ガイダンス {#related-guidance}

- [ラベル](/ja/docs/stdlib/security/labels) — エクスポートされた API、タグの順序、およびコールバックの制限。
- [セキュリティガイド](/ja/docs/guides/security) — アプリケーションセキュリティの実践。
- [ケイパビリティ制限型](/ja/docs/language/types#capability-restricted-types) — 値レベルの型構文。
