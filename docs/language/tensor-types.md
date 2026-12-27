---
sidebar_position: 11
title: Tensor types
description: CPU tensor literals, shape inference and early diagnostics for elementwise arithmetic.
---

# Tensor types

A tensor stores values along one or more axes. On the CPU, write `tensor<2,3> Float32` before the values to specify two rows and three columns.

## Why shape-typed tensors?

The compiler tracks the shape through `let` bindings. It can flag a mismatched pair of axes at the expression that combines the values.

## The type

The shape `[2,3]` has rank 2. Literals allow up to 8 axes. Choose `Float32`, `Float64` or `Float` and use the same element type for both operands.

## First example: shape-checked dot product

Multiply each row by the weights. The second row starts at flat index 3. Its products add up to `4 + 10 + 18 = 32`. The program returns 0 if the sum matches.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Tensor operations quick reference {#tensor-ops-reference}

| Operation | Shape rule | Example | Diagnostic on mismatch |
|---|---|---|---|
| Elementwise `+`, `-`, `*`, `/` | Right-aligned broadcasting; size `1` expands | `[2,3] * [3] → [2,3]` | `E405` on incompatible extents &gt; 1 |
| Matrix multiplication | Contracts inner dimension | `[2,3] × [3,4] → [2,4]` | Shape mismatch before execution |
| Axis reduction | Drops reduced axis | `[2,3] → [2]` | Axis out of rank bounds |
| Reshape | Preserves total element count | `[2,3] → [6]` | Element-count mismatch |
| Zero-filled literal | Empty `{}` initializes all elements to `0.0` | `tensor<2,3> Float32 {}` | Rank &gt; 8 rejected |

## Shape arithmetic

Multiply the extents to count the elements. Both `[2,3]` and `[3,2]` hold six values, but their axes differ.

## Broadcasting

For `+`, `-`, `*` and `/`, align axes from the right. Missing leading axes count as size 1. Equal sizes match and size 1 expands to the other size. Two different sizes greater than 1 trigger `E405` before execution.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Matrix multiplication

Matrix multiplication contracts an axis. The `*` operator above multiplies corresponding elements and keeps both axes.

```text
[2,3] × [3,4] → [2,4]
```

## Reductions

Summing each row gives two values. The example reads only the three products needed for the second sum.

```text
[2,3] → [2]
```

## Reshape

A reshape preserves the element count. Changing the shape does not transpose the rows and columns.

```text
[2,3] → [6]
```

## Tensor literals

Write floating-point values explicitly, such as `1.0`. An empty initializer fills the tensor with zeros.

```text
tensor<2,3> Float32 {}
```

## Interaction with dependent types

Shape inference here starts from concrete extents. It does not prove identities involving symbolic dimensions.

## Interaction with autodiff

Check the gradient shape separately. A forward sum can hide an incorrect choice of axis.

## Cookbook

The following shapes show where a bias or mask applies.

### A fully-connected layer

Add one bias per output column across four samples.

```text
[4,3] + [3] → [4,3]
```

### A multi-head attention head

Reuse one square mask across batches and heads.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Convolution (simplified)

For channels first, use a bias per channel and singleton spatial axes.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interaction with other features

Name intermediate values with `let` to isolate the operation that introduces a mismatch.

## Common pitfalls

### "The compiler says `[3, 4]` and `[A, B]` don't unify"

Use concrete sizes in the literal and inspect each operand separately.

### "My `reshape` fails even though the products match"

Check the requested layout and axis order as well as the element count.

### "Broadcasting says 'dimension 2: 7 vs 7' and still fails"

Compare every axis. The trailing sizes agree here, but the leading sizes conflict.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` compiled, but `shape[i]` complains"

Check dynamic indices against the rank before reading an axis.

## Shape verifier configuration

Save the example as `tensor_example.vr` and run `verum check tensor_example.vr`. Replace the weights with `tensor<2> Float32 { 1.0, 2.0 }` to see `E405`.

## Implementation status

This check covers CPU literals and their elementwise expressions. Type annotations and dynamic tensor APIs have separate rules.

## FAQ

**How do I scale rows instead of columns?** Use `[2,1]` for one weight per row. A vector of shape `[2]` would align with the three columns.

## See also

- [Types](./types.md)
- [Refinement types](./refinement-types.md)
- [Dependent types](./dependent-types.md)
- [Small neural net tutorial](../tutorials/small-nn.md)
- [Grammar reference — Types](../reference/grammar-ebnf.md#2-7-types)
