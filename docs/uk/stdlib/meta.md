---
sidebar_position: 1
title: meta
description: "Програмування під час компіляції — токени, AST, рефлексія, quote, контексти повноважень."
status: partial
locale: "uk"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/uk/docs/stdlib/meta"
---

# `core.meta` — метапрограмування під час компіляції {#core-meta-compile-time-metaprogramming}

`core.meta` надає інтерфейс метапрограмування під час компіляції зі стандартної бібліотеки: потоки токенів, квазіцитування, діапазони вихідного коду, рефлексію типів і елементів, розбір атрибутів та `@cfg`, контексти повноважень і метапрограмування тактик.

## Карта модулів {#module-map}

| Модуль | Призначення | Ключові елементи |
|---|---|---|
| `core.meta.token` | Потоки токенів і лексичні дерева | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Квазіцитування й конструктори синтаксису | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Рефлексія під час компіляції з нульовими накладними витратами | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Метадані атрибутів і `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Діапазони й позиції у вихідному коді | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Контексти повноважень компіляції та дескриптори AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Метапрограмування тактик над `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Перевірки під час компіляції для `@framework` і `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Дорадчі атрибути класифікації засад | Анотації осей Diakrisis |
| `core.meta.oracle` | Експериментальний інтерфейс оракула підказок доведень | Недовірені підказки, що перевіряються перед прийняттям |

## Читання предиката конфігурації {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` приймає атрибут `cfg`
з одним аргументом. Позиційний ідентифікатор позначає прапорець. Іменований рядок
позначає ключ і його значення. Для `@cfg(target_os = "linux")` виклик
`as_key_value()` на розібраному предикаті повертає `Maybe.Some`, що містить
пару `("target_os", "linux")`. Поля залишаються приватними. Прапорці та
складені предикати повертають `Maybe.None` з цього методу доступу.

Під час конструювання метаданих використовуйте `AttributeArg.named` разом із
`MetaAttributeValue.string` для іменованої умови. Іменований ідентифікатор
не може заміняти рядок. Некоректний дочірній вузол робить недійсним увесь
вираз `all`, `any` або `not`. Зчитувач метаданих приймає щонайбільше
128 вузлів предикатів уздовж будь-якого шляху, враховуючи корінь.

## Див. також {#see-also}

- **[Мова → метапрограмування](/uk/docs/language/meta/overview)** — користувацький інтерфейс.
- **[Мова → атрибути](/uk/docs/language/attributes)** — форми `@`, які підтримує цей модуль.
- **[proof](/uk/docs/stdlib/proof)** — рефлексія доведень споживає `TypeInfo` / `FunctionInfo`.
- **[довідник → тактики](/uk/docs/reference/tactics)** — імена зареєстрованих тактик, до яких розв'язується `Custom`.
