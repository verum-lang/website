---
sidebar_position: 1
title: meta
description: "編譯期程式設計 — 語彙記號、AST、反射、準引用（quote）、能力上下文。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/zh-tw/docs/stdlib/meta"
---

# `core.meta` — 編譯期元程式設計 {#core-meta-compile-time-metaprogramming}

`core.meta` 提供標準程式庫的編譯期元程式設計介面：語彙記號串流（token streams）、準引用（quasi-quotation）、原始碼區間（source spans）、型別與項目反射、屬性與 `@cfg` 剖析、能力上下文（capability contexts），以及策略元程式設計（tactic metaprogramming）。

## 模組對照表 {#module-map}

| 模組 | 職責 | 主要項目 |
|---|---|---|
| `core.meta.token` | 語彙記號串流與詞法樹 | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | 準引用與語法建構器 | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | 零開銷編譯期反射 | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | 屬性與 `@cfg` 中繼資料 | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | 原始碼區間與位置 | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | 編譯期能力上下文與 AST 控制代碼 | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | 針對 `MetaTerm` 的策略元程式設計 | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | 針對 `@framework` 與 `@enact` 的編譯期檢查 | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | 建議性基礎分類屬性 | Diakrisis 軸線標註 |
| `core.meta.oracle` | 實驗性證明建議 Oracle 介面 | 不可信的建議於接受前須經過驗證 |

## 讀取組態述詞 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` 接受一個帶有單一引數的 `cfg` 屬性。位置識別碼代表一個旗標（flag）；具名字串代表一個鍵及其值。對於 `@cfg(target_os = "linux")`，在剖析後的述詞上呼叫 `as_key_value()` 會回傳包含配對 `("target_os", "linux")` 的 `Maybe.Some`。這些欄位保持私有。旗標與複合述詞從此存取器會回傳 `Maybe.None`。

建構中繼資料時，請將 `AttributeArg.named` 搭配 `MetaAttributeValue.string` 用於具名條件。具名識別碼無法替代字串。格式錯誤的子節點會使整個 `all`、`any` 或 `not` 表達式無效。中繼資料讀取器在任何路徑上最多接受 128 個述詞節點（含根節點）。

## 另請參閱 {#see-also}

- **[語言 → 元程式設計](/zh-tw/docs/language/meta/overview)** — 使用者介面。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** — 本模組支援的 `@` 形式。
- **[proof](/zh-tw/docs/stdlib/proof)** — 證明反射取用 `TypeInfo` / `FunctionInfo`。
- **[參考 → 策略](/zh-tw/docs/reference/tactics)** — `Custom` 所解析到的已註冊策略名稱。
