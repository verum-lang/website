---
sidebar_position: 1
title: "meta — コンパイル時プログラミング"
description: "コンパイル時プログラミング — トークン、AST、リフレクション、quote、ケイパビリティコンテキスト。"
status: partial
locale: "ja"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/ja/docs/stdlib/meta"
---

# `core.meta` — コンパイル時メタプログラミング {#core-meta-compile-time-metaprogramming}

`core.meta` は標準ライブラリのコンパイル時メタプログラミング機能を提供します。トークンストリーム、準クォート（quasi-quotation）、ソーススパン、型および項目のリフレクション、属性および `@cfg` の解析、ケイパビリティコンテキスト、ならびにタクティク・メタプログラミングが含まれます。

## モジュールマップ {#module-map}

| モジュール | 役割 | 主な要素 |
|---|---|---|
| `core.meta.token` | トークンストリームと字句ツリー | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | 準クォートと構文ビルダー | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | ゼロオーバーヘッドのコンパイル時リフレクション | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | 属性および `@cfg` のメタデータ | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | ソーススパンと位置情報 | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | コンパイル時ケイパビリティコンテキストと AST ハンドル | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | `MetaTerm` 上のタクティク・メタプログラミング | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | `@framework` と `@enact` のコンパイル時チェック | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | 基礎分類に関する助言的属性 | Diakrisis 軸アノテーション |
| `core.meta.oracle` | 実験的な証明提案オラクルインターフェース | 受理前に検証される非信頼提案 |

## 構成述語を読み取る {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` は、1 つの引数を持つ `cfg` 属性を受け取ります。位置指定の識別子はフラグを表します。名前付き文字列はキーとその値を表します。`@cfg(target_os = "linux")` に対して解析済み述語の `as_key_value()` を呼び出すと、ペア `("target_os", "linux")` を含む `Maybe.Some` が返ります。フィールドは非公開のままです。フラグや複合述語に対してこのアクセサを呼び出すと `Maybe.None` を返します。

メタデータを構築する際、名前付き条件には `AttributeArg.named` と `MetaAttributeValue.string` を使用してください。文字列の代わりに名前付き識別子を使うことはできません。不正な形式の子要素があると、`all`、`any`、または `not` 式全体が無効になります。メタデータリーダーは、ルートを含め任意の経路に沿って最大 128 個の述語ノードを受け付けます。

## 関連項目 {#see-also}

- **[言語仕様 → メタプログラミング](/ja/docs/language/meta/overview)** — ユーザー向け仕様。
- **[言語仕様 → 属性](/ja/docs/language/attributes)** — このモジュールがサポートする `@` 構文。
- **[proof](/ja/docs/stdlib/proof)** — 証明リフレクションは `TypeInfo` / `FunctionInfo` を利用します。
- **[リファレンス → タクティク](/ja/docs/reference/tactics)** — `Custom` が解決先とする登録済みタクティクの名前一覧。
