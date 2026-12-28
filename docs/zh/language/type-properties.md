---
sidebar_position: 30
title: 类型属性
description: "通过 T.size、T.alignment、T.name 等获取编译期类型元数据。"
locale: "zh"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/zh/docs/language/type-properties"
---

# 类型属性 {#type-properties}

Verum 在编译期将类型视为一等值。任何类型表达式都携带一组**属性**——用于描述其形状、身份标识和边界的常量——并可通过普通的点号表示法访问：

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

无需圆括号，也无需内建函数（intrinsic）。属性是附加在类型自身之上的值；编译器会根据声明及其类型参数将其解析出来。解释执行的泛型调用会将这些参数保留为见证（witness）。

布局和身份标识直接使用这些属性；标准库中不存在平行的 `size_of<T>()`、`align_of<T>()`、`stride_of<T>()`、`bits_of<T>()`、`type_id<T>()` 或 `type_name<T>()` 函数。这些名称并非隐式的编译器内建函数。项目可以自行声明同名的函数；普通的签名和参数检查同样适用。`@size_of(T)` 和 `@align_of(T)` 形式会被拒绝：请使用 `T.size` 和 `T.alignment`，或在计算数组元素间隔时使用 `T.stride`。

## 完整属性集合 {#the-full-property-set}

根据语法定义：

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| 属性         | 类型     | 含义                                                 |
|--------------|----------|------------------------------------------------------|
| `T.size`     | `Int`    | `T` 类型值的大小（单位：字节）。                     |
| `T.alignment`| `Int`    | 所需的对齐要求（单位：字节）。                       |
| `T.stride`   | `Int`    | 向上舍入至对齐边界的大小——即数组中的步幅（stride）。 |
| `T.min`      | `T`      | 数值标量类型的最小有限值。                           |
| `T.max`      | `T`      | 数值标量类型的最大有限值。                           |
| `T.bits`     | `Int`    | 数值类型、`Bool` 或 `Char` 的存储位宽。              |
| `T.name`     | `Text`   | 作为编译期字符串的规范类型名称。                     |
| `T.id`       | `UInt64` | 单个已链接程序内完整类型的受检身份标识。             |

编译器从声明元数据中解析属性。泛型查询会保留其类型见证，直到特化或解释执行时为止。缺少元数据属于错误；属性并不意味着任意反射都能在常量表达式上下文中执行。

## 适用于任意类型表达式 {#works-on-any-type-expression}

适用的属性取决于解析后的类型。布局属性既适用于基础类型，也适用于用户定义类型。

```verum
// 基础类型
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (Unicode 标量值)

// 用户定义类型
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// 数组与切片
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// 引用 — 每个层级的编译期常量
&Int.size                      // 16  (ThinRef: 指针 + 代际 + 能力)
&checked Int.size              // 8   (Tier 1: 裸指针)
&unsafe Int.size               // 8   (Tier 2: 裸指针)
&[Int].size                    // 32  (FatRef: ThinRef + 元数据 + 偏移量 + 保留字段)

// 多态函数中的泛型类型
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

普通的和类型（sum type）会为变体标签（variant tag）和字段计数预留 8 个字节。最大变体的每个字段会增加一个 8 字节的值槽位。仅包含单元变体的和类型大小为 8 字节。最大变体携带三个字段的和类型，其大小和步幅均为 32，对齐为 8。泛型负载（payload）占用相同的槽位。这些属性不包含分配头（allocation header）。

当带有显式无符号判别式（discriminant）的和类型中每个变体都携带数据时，可以使用这种布局。编译器会检查每个标签是否能容纳在指定的位宽内。例如，`@repr(UInt8)` 允许 0 到 255 的序数。负载仍然从下一个 8 字节槽位开始。因此，包含两个字段的变体仍然需要 24 字节。

布局查询在此类支持负载的和类型上支持单个 `@repr(UInt8)`、`@repr(UInt16)` 或 `@repr(UInt32)` 指令。如果存在单元变体、额外的布局指令或不受支持的表示方式，仅凭显式标签位宽无法确定大小和对齐。

在 `describe<T>` 内部，每次单态化都会代入具体的 `T`——对于调用方提供的每个 `T` 都会生成对应版本，其中的 `T.size` 会被折叠为其常量值。

## 数值属性 {#numeric-properties}

`T.min` 和 `T.max` 给出已注册的整数或浮点标量类型的最小和最大有限值。解析后的声明提供表示方式、位宽和符号性。透明别名会保留这些边界，包括 `Int128` 和 `UInt128` 的全部 128 位。

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

此处 `probe` 返回 `2^128 - 1`。仅仅在命名上类似数值类型的类型并不会获得其表示方式。仅实现 `Numeric` 也不提供标量边界：记录类型、`Bool` 和 `Char` 无法使用 `min` 或 `max`。不受支持的具体类型查询会导致编译错误。

对于浮点类型，`min` 是负向绝对值最大的有限值，`max` 是正向最大的有限值。两个属性都不会返回无穷大；`min` 也不表示最小的正数值。

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

这将返回 `Float32` 的有限下界，约为 `-3.4028235e38`。对应的 `Float64` 边界约为 `-1.7976931348623157e308` 和 `1.7976931348623157e308`。

泛型查询会推迟到特化或解释执行提供完整类型见证时再行解析：

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

特化后的 `probe` 返回 `-2^127`。如果解释执行的调用缺少见证，或者解析为一个没有标量边界的类型，则会失败。

`T.bits` 描述存储位宽，也适用于 `Bool` 和 `Char`；但这并不赋予这两种类型数值极值。

## 名称与标识符 {#names-and-identifiers}

`T.name` 是从解析后的声明派生的诊断文本。名义类型（nominal type）会包含其所在模块；别名使用目标名称，且泛型参数保持可见。诊断名称并不授权类型转换，也不确立类型身份。

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` 用于**在单个已链接程序内**标识一个完整的已解析类型。在记录值上，`entry.id` 会以字段自身的类型读取所声明的字段。通过解引用所有者进行的字段查找遵循相同的规则。别名会规范化为其目标类型。不同的名义声明、泛型参数、数组长度以及引用可变性或安全层级仍保持相互区分。显示名称并不确立身份标识。单元类型（unit type）可作为身份标识查询中的泛型参数。身份标识查询需要已链接程序的声明信息；独立的元编程（meta）求值器无法仅凭源码拼写物化出一个身份标识。

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

每个紧凑标识符都会针对其完整的规范键（canonical key）进行校验。发生冲突时会报错失败，而不是将两个类型视为相等。未解析的见证、缺失声明、循环别名和过度嵌套也会失败。元数据中省略了完整计算契约的可调用类型无法被标识。

请使用身份标识在程序内部比较已解析的类型。它们在跨构建、分别链接的程序或编译器版本之间并不稳定；请勿将它们存储为数据库模式标识符或网络协议标签。仅凭两个数字相等并不能授权类型转换或替代受检的类型见证。

## 引用、切片与元组 {#references-slices-and-tuples}

引用类型在每个层级上都有明确定义的大小：

| 引用形式             | 大小    | 说明                                                   |
|----------------------|---------|--------------------------------------------------------|
| `&T`（Tier 0，定长） | 16 字节 | ThinRef — 指针 + 代际（generation） + 能力（capabilities） |
| `&T`（Tier 0，不定长） | 32 字节 | FatRef — ThinRef + 元数据 + 偏移量 + 保留字段          |
| `&checked T`（Tier 1） | 8 字节 | 裸指针                                                 |
| `&unsafe T`（Tier 2）  | 8 字节 | 裸指针                                                 |

切片 `&[T]` 始终采用 FatRef 形式（32 字节）。

元组按匿名记录的方式进行布局：

```verum
(Int, Bool).size               // 16 — Int 占 8 字节 + Bool 占 1 字节 + 7 字节填充
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## 在精化与类型中的使用 {#use-in-refinements-and-types}

类型属性可以参与精化谓词和数组边界：

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

由于属性是常量，SMT 求解器在验证期间会将其视为具体的数值字面量。

## 示例 {#examples}

### 区域内存大小计算 {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### 反射式调试输出 {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### 编译期断言 {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## 另请参阅 {#see-also}

- **[类型](/zh/docs/language/types)** — 类型语法规范。
- **[精化类型](/zh/docs/language/refinement-types)** — 在谓词中使用 `T.size`。
- **[`stdlib/mem`](/zh/docs/stdlib/mem)** — 内存操作。
- **[元编程](/zh/docs/language/meta/overview)** — 编译期编程。
