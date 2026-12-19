---
sidebar_position: 1
title: meta
description: "Программирование на этапе компиляции — токены, AST, рефлексия, quote, контексты возможностей."
status: partial
locale: "ru"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/ru/docs/stdlib/meta"
---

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
