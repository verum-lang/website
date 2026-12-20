---
sidebar_position: 1
title: meta
description: "Программирование на этапе компиляции — токены, AST, рефлексия, quote, контексты возможностей."
status: partial
locale: "ru"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/ru/docs/stdlib/meta"
---

# `core.meta` — метапрограммирование на этапе компиляции {#core-meta-compile-time-metaprogramming}

`core.meta` предоставляет интерфейс метапрограммирования на этапе компиляции из стандартной библиотеки: потоки токенов, квазицитирование, диапазоны исходного кода, рефлексию типов и элементов, разбор атрибутов и `@cfg`, контексты возможностей и метапрограммирование тактик.

## Карта модулей {#module-map}

| Модуль | Назначение | Ключевые элементы |
|---|---|---|
| `core.meta.token` | Потоки токенов и лексические деревья | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Квазицитирование и построители синтаксиса | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Рефлексия на этапе компиляции с нулевыми накладными расходами | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Метаданные атрибутов и `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Диапазоны и позиции в исходном коде | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Контексты возможностей этапа компиляции и дескрипторы AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Метапрограммирование тактик над `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Проверки этапа компиляции для `@framework` и `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Рекомендательные атрибуты классификации оснований | Аннотации осей Diakrisis |
| `core.meta.oracle` | Экспериментальный интерфейс оракула подсказок доказательств | Недоверенные подсказки, проверяемые до принятия |

## Чтение предиката конфигурации {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` принимает атрибут `cfg`
с одним аргументом. Позиционный идентификатор представляет флаг. Именованная строка
представляет ключ и его значение. Для `@cfg(target_os = "linux")` вызов
`as_key_value()` у разобранного предиката возвращает `Maybe.Some`, содержащий
пару `("target_os", "linux")`. Поля остаются приватными. Флаги и
составные предикаты возвращают из этого метода доступа `Maybe.None`.

При конструировании метаданных используйте `AttributeArg.named` со значением
`MetaAttributeValue.string` для именованного условия. Именованный идентификатор
не может заменять строку. Некорректный дочерний элемент делает недействительным всё
выражение `all`, `any` или `not`. Читатель метаданных принимает не более
128 узлов предиката вдоль любого пути, включая корень.

## См. также {#see-also}

- **[Язык → метапрограммирование](/ru/docs/language/meta/overview)** — пользовательский интерфейс.
- **[Язык → атрибуты](/ru/docs/language/attributes)** — формы `@`, поддерживаемые этим модулем.
- **[proof](/ru/docs/stdlib/proof)** — рефлексия доказательств использует `TypeInfo` / `FunctionInfo`.
- **[справочник → тактики](/ru/docs/reference/tactics)** — имена зарегистрированных тактик, в которые разрешается `Custom`.
