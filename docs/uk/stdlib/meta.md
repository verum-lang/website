---
sidebar_position: 1
title: meta
description: "Програмування під час компіляції — токени, AST, рефлексія, quote, контексти повноважень."
status: partial
locale: "uk"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/uk/docs/stdlib/meta"
---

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
