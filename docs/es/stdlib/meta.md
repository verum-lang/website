---
sidebar_position: 1
title: meta
description: "Programación en tiempo de compilación: tokens, AST, reflexión, quote y contextos de capacidades."
status: partial
locale: "es"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/es/docs/stdlib/meta"
---

## Leer un predicado de configuración {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` acepta un atributo `cfg`
con un argumento. Un identificador posicional representa una bandera. Una
cadena con nombre representa una clave y su valor. Para `@cfg(target_os = "linux")`,
llamar a `as_key_value()` sobre el predicado analizado devuelve `Maybe.Some` con
el par `("target_os", "linux")`. Los campos permanecen privados. Las banderas y
los predicados compuestos devuelven `Maybe.None` desde este descriptor de acceso.

Al construir metadatos, utilice `AttributeArg.named` con un
`MetaAttributeValue.string` para una condición con nombre. Un identificador con
nombre no puede sustituir a una cadena. Un hijo mal formado invalida toda la
expresión `all`, `any` o `not`. El lector de metadatos acepta como máximo 128
nodos de predicado a lo largo de cualquier ruta, contando la raíz.

## Véase también {#see-also}

- **[Lenguaje → metaprogramación](/es/docs/language/meta/overview)** — superficie de usuario.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — las formas `@` que admite este módulo.
- **[proof](/es/docs/stdlib/proof)** — la reflexión de pruebas consume `TypeInfo` / `FunctionInfo`.
- **[referencia → tácticas](/es/docs/reference/tactics)** — nombres de las tácticas registradas a las que resuelve `Custom`.