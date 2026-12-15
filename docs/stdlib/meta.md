---
sidebar_position: 1
title: meta
description: Compile-time programming — tokens, AST, reflection, quote, capability contexts.
status: partial
---

## Read a configuration predicate

`core.meta.attribute.CfgPredicate.from_attribute` accepts a `cfg` attribute
with one argument. A positional identifier represents a flag. A named string
represents a key and its value. For `@cfg(target_os = "linux")`, calling
`as_key_value()` on the parsed predicate returns `Maybe.Some` containing
the pair `("target_os", "linux")`. The fields stay private. Flags and
compound predicates return `Maybe.None` from this accessor.

When constructing metadata, use `AttributeArg.named` with a
`MetaAttributeValue.string` for a named condition. A named identifier
cannot stand in for a string. A malformed child invalidates the entire
`all`, `any` or `not` expression. The metadata reader accepts at most
128 predicate nodes along any path, counting the root.

## See also

- **[Language → metaprogramming](/docs/language/meta/overview)** — user surface.
- **[Language → attributes](/docs/language/attributes)** — the `@` forms this module supports.
- **[proof](/docs/stdlib/proof)** — proof reflection consumes `TypeInfo` / `FunctionInfo`.
- **[reference → tactics](/docs/reference/tactics)** — names of the registered tactics that `Custom` resolves to.
