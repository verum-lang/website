---
sidebar_position: 1
title: 语法（EBNF）
description: Verum 完整的词法与句法语法——权威规范。
locale: "zh"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/zh/docs/reference/grammar-ebnf"
---

# 语法 — EBNF {#grammar-ebnf}

本页是 Verum 具体语法的权威规范。完整的 EBNF 略少于两千五百行（版本 **3.0**）；项目中的每一个解析器、IDE 集成和证明工具都必须与之保持一致。

:::info{title="状态"}
版本 3.0 — 生产就绪 · 形式化规范。
所有解析器、IDE 工具链和证明工具链**必须**符合本语法规范。
:::

## 阅读约定 {#reading-conventions}

本语法采用 **ISO 风格 EBNF**，包含以下元符号：

| 记法 | 含义 |
|---|---|
| `=` | 规则定义 |
| `,` | 连接 |
| `\|` | 选择 |
| `[...]` | 可选（零次或一次） |
| `{...}` | 重复（零次或多次） |
| `(...)` | 分组 |
| `'literal'` 或 `"literal"` | 终结符 |
| `..` | 字符范围（例如 `'a'..'z'`） |
| `(* ... *)` | 源码注释 |
| `epsilon` | 空产生式 |

规则名称使用 **`snake_case`**。终结符用引号括起。

## 编码在语法中的设计原则 {#design-principles-encoded-in-the-grammar}

每一条产生式都体现了审慎的语言设计决策。以下六项原则贯穿始终：

1. **保留关键字恰好只有三个** —— `let`、`fn`、`is`。其余均为上下文关键字。
2. **统一的类型定义** —— `type T is …` 涵盖记录、变体、协议、Sigma 类型、别名以及存在类型。
3. **显式上下文系统** —— 函数所依赖的上下文必须通过 `using [...]` 显式声明。
4. **三层引用** —— `&T`、`&checked T`、`&unsafe T`。
5. **不使用 `!` 后缀宏** —— 所有编译期构造均使用 `@`。
6. **`is` 运算符取代 `matches!()`** —— 模式在表达式中为一等公民。

---

## 第 1 层 — 词法语法 {#layer-1-lexical-grammar}

### 1.1 空白符与注释 {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

块注释**不支持**嵌套（有意为之——使词法分析器保持极简）。
文档注释是表面语法糖（`///` → `@doc("…")`）。

### 1.2 标识符 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

除 ASCII 外，`letter` 和 `digit` 也接受 Unicode（`unicode_letter`、`unicode_digit`）——Verum 源码完全支持 Unicode。类型参数名按惯例使用大驼峰命名（UpperCamelCase）。

### 1.3 关键字 {#1-3-keywords}

#### 保留关键字（3 个） {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

在任何情况下，这些词都*绝不能*用作标识符。

#### 上下文关键字（约 60 个） {#contextual-60}

按 EBNF 源码中的分组列出：

| 分组 | 关键字 |
|---|---|
| **核心** | `type`, `where`, `using` |
| **控制流** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **异步 / 并发** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **修饰符** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **模块系统** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **杂项** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **证明 DSL** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **AST 对齐** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` 不在语法的关键字列表中——它在 `impl_item` 中作为上下文标识符处理，从而确保 `fn default()` 和 `T.default()` 可以继续正常解析。

### 1.4 字面量 {#1-4-literals}

#### 1.4.1 数字字面量 {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

数字内部任意位置允许使用下划线（`1_000_000`）；后缀前不需要下划线（`42i32`）。

#### 1.4.2 文本字面量 {#1-4-2-text}

Verum 有**两种文本字面量形式**（有意保持极简）：

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

三引号 = **始终为原始字符串、支持多行**。要按字面量嵌入 `"""`，请使用四个引号（`"""" ... """"`）。Rust 风格的 `r#"…"#` 已被**有意移除**。

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 格式化字符串（插值） {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

可嵌入任意表达式：`f"x = {x}, y = {y + 1:.3}"`。

#### 1.4.4 带标签字面量 {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

格式标签按类别启用**编译期内容验证**：

| 类别 | 标签 |
|---|---|
| 数据交换 | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| 查询语言 | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| 模式匹配 | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| 标识符 | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| 时间 | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| 网络 | `ip`, `cidr`, `mac`, `host` |
| 版本 / 编码 | `ver`, `semver`, `b64`, `hex`, `pct` |
| 结构化 | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| 代码 / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| 科学 | `chem`, `music`, `geo` |
| 自定义 | 任意 `identifier` |

`json#"…"`、`sql#"""…"""`、`rx#"…"`、`url#"…"` —— 解析器会分发至对应标签的验证器，并在编译期构造相应的语义类型（`JsonValue`、`SqlQuery`、`Regex`、`Url` 等）。无效内容会导致**编译错误**，而非运行时异常。

#### 1.4.5 复合字面量与上下文自适应字面量 {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token       = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 布尔字面量 {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 运算符 {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` 和 `<->` 是**规范（specification）**连接词。它们可以在 `requires` 和 `ensures` 中使用；在普通表达式中 `a implies b` 会被拒绝——检查器会报告该运算符需要协议实现，而 `core/` 中没有任何类型提供该实现。运行时蕴含请写 `!a || b`。

```verum
fn f(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

完整优先级表请参阅[运算符](/zh/docs/reference/operators)。

### 1.6 标点符号 {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## 第 2 层 — 句法语法 {#layer-2-syntactic-grammar}

### 2.1 程序与项 {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

**层（layer）** 是一组具名的 `provide` 绑定，层之间可以通过 `+` 进行组合：

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

组合形式按从左到右的顺序接收层；初始化顺序根据所提供上下文之间的依赖关系推导得出，因此书写顺序并非运行顺序。

### 2.2 可见性与属性 {#2-2-visibility-and-attributes}

```ebnf
visibility      = ( 'public' | 'pub' ) , [ visibility_restriction ]
                | 'internal' | 'protected' | 'private' | epsilon ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute   = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` 选择的是**语义策略**而非特定求解器——编译器会根据路由器选择适配器或策略组合。参阅 [SMT 路由](/zh/docs/verification/smt-routing)。

所接受的十四种策略排列在一条严格单调的 ν-序数阶梯上（完整阶梯请参阅[渐进式验证](/zh/docs/verification/gradual-verification)）。列表形式用于串联回退序列：`@verify([proof, static, runtime])` 会先运行 `proof`；失败后回退到 `static`，然后回退到 `runtime`。链条按最左侧为最高信任度的顺序书写；内核会拒绝破坏单调性的链条，例如 `@verify([runtime, proof])`。`assume` 是阶梯之外的逃生舱口——在链条中使用它会禁用链条剩余部分的验证，并通过 `verum audit --assumptions` 进行审计追踪。

#### 属性分类（架构重构） {#attribute-classification-the-architecture-rework}

Verum 的属性分为两个架构类别：

**1. 编译器内部类型化属性** —— 由解析器按名称识别；其语义形态位于 `verum_ast::attr::typed::*`，因为 Rust 遍（TCB / 编译管线 / 审计遍历器 / CLI 驱动）需要在编译期对其分发：

| 属性 | 规范 | 分发位置 |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | 审计遍历器 |
| `@quantity(0 \| 1 \| omega)` | §7.6 | 类型检查器 |
| `@derive(Trait, ...)` | §8.7 | derive 宏 |
| `@cfg(...)` | §3.2 | 条件编译 |
| `@inline` / `@cold` / `@repr(C)` 等 | 杂项 | 代码生成提示 |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + ATS-V 第 6.5 阶段 |

**2. 元系统建议性属性** —— 通过通用的 `identifier(args)` 形式解析；语义验证在 `core/meta/diakrisis_attrs.vr`（以及其他元模块）中进行。无需扩展解析器；用户可以在自己的元模块中定义类似的分类器：

| 属性 | 规范 | 元函数 |
|---|---|---|
| `@effect(kind)` | Part B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Part B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Part B §5 | `parse_autopoietic` |
| `@ludic_design` | Part B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Part B §10 | `parse_cut_elimination` |

**架构原则（V8.1 META1）**：*类型化属性保留用于对性能或 TCB 约束有要求的编译器内部分发*。任何不参与编译期分发的建议性标记，都**更适合**通过元系统表达——零语法膨胀、用户可扩展、单一事实来源（定义 + 验证 + 文档注释 + 规范引用全部集中在一个 `.vr` 文件中）。

#### ATS-V `@arch_module(...)` — ATS-V 架构类型系统 {#ats-v-archmodule-ats-v-architectural-type-system}

`@arch_module(...)` 类型化属性（依据 ATS-V 规范 §8）接收通过通用 `attribute_args = named_arg_list` 形式解析的**命名参数**（无需新增语法产生式）。每个字段均复用规范的 Verum 语法：枚举类型字段使用变体构造器，集合使用列表字面量，引用使用标识符路径。

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — 构造性（Constructive）
    cve_closure_V_strategy = certified,          // V — @verify 阶梯
    cve_closure_E = AuthenticationServer,        // E — 可执行入口点
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V 阶段（编译器管线中的架构类型检查阶段）将 `@arch_module(...)` 的命名参数解析为规范的 `Shape` 记录（内核侧 `Shape` 类型的镜像），对照 40 个反模式目录（AP-001..AP-040）运行反模式检查，并在双受众设计（同一界面兼具机器可读与人类可读）下发出带有稳定 RFC 错误码的结构化诊断。

完整的架构类型系统界面请参阅[架构即类型](../architecture-types/index.md)，40 个反模式参考请参阅[反模式目录](../architecture-types/anti-patterns/overview.md)。

### 2.3 模块与导入 {#2-3-modules-and-imports}

```ebnf
mount_stmt       = visibility , ( 'mount' | 'link' ) , mount_tree
                 , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment    = identifier | 'self' | 'super' | 'cog' | crate_alias ;
```

### 2.4 类型定义 — 统一的 `is` 语法 {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

**归纳（inductive）**类型由其构造子给出，且是良基的——每个值都是有限的，因此在其上的递归必然终止：

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**余归纳（coinductive）**类型由其**析构子（DESTRUCTORS）**——即可对其进行的操作/观察——给出，其值可以是无限的。它是 `cofix` 函数所产生的类型，依据生产性（productivity）而非终止性来判定：

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` 是同一概念在记录形式下可接受的拼写，其中每个字段即为一个观察。对于词法分析器而言，它是一个普通标识符，而非关键字：

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### 记录 {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* 记录类型（作为类型表达式）接受一个可选的尾部行扩展，用于行多态（T1-E）。
   封闭记录省略该扩展；可扩展记录将额外字段捕获在行变量中。
   关于语义、`lacks` 谓词和展开（splat）语法，请参阅 language/row-polymorphism.md。 *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* 范围形式 *)
type Interval is Zero | One   | Seg()  = Zero..One;

// 类型注解形式 — 镜像整个 `core/math/hott.vr` 中使用的 `Path<C>(a, b)` 表面语法。
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

变体名称位于自己的命名空间（`Type.Variant`）中，因此 `loop`、`merid`、`trunc_path` 或 `push` 等保留/关键字均可用作合法的构造子标识符。

#### Sigma（依值对）类型 {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### 协议 {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### 精化 {#refinements}

```ebnf
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 函数 {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = 生成器 *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* 运行时函数契约：签名之后的一系列子句，独立于返回类型——
   标准库在普通 `public fn` 上广泛使用裸 `requires`/`ensures`。
   此前此处记录的旧形式 `ensures_clause = 'where' , …` 是语法糖变体，
   在规范语法中已重命名为 `where_ensures_clause`；
   `@ghost` 可置于任意子句前（仅用于证明，编译后擦除）。 *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**修饰符顺序**固定且由语法强制执行：`pure → meta(N) → async → cofix → unsafe`。

| 修饰符 | 效果 |
|---|---|
| `pure` | 编译器验证无副作用 |
| `meta`, `meta(N)` | 编译期执行；阶段层级为 N |
| `async` | 返回 `Future<T>` |
| `cofix` | 余归纳不动点；函数体必须为 `copattern_body` |
| `unsafe` | 绕过安全保证 |

#### 参数 {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

安全的同步函数可以对具名托管引用或托管接收者应用 `@noescape`。该借用在调用边界处结束。协议覆写会继承对应接收者或参数上的该要求。

### 2.6 泛型 {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* 上下文多态 *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### 类型级特性 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7：类型位置中的类型级字面量与元算术 *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 类型 {#2-7-types}

```ebnf
type_expr  = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;
never_type     = '!' ;
unknown_type   = 'unknown' ;
```

#### 引用（三层） {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### 函数类型 {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* 2 阶多态：函数类型自身量化其类型参数 *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### 依值函数类型（Π） {#dependent-function-types-π}

语法中没有 `Pi` 产生式，因为不存在 `Pi` 表面语法。`Π` 是内核对依值函数类型的称呼；程序直接编写依值函数本身并由编译器将其繁饰（elaborate）：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

两种形式都会繁饰为同一个 `Ty::Pi` 节点。`type X is Pi (n: Int) . T;` 会导致解析错误——解析器会在 `.` 处停止。请参阅 [依值类型](../language/dependent-types.md#the-two-surface-forms-of-π)。

#### 宇宙层级 {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` 是直谓层级（predicative hierarchy）。
- `Prop : Type(1)` 对命题进行分类；仅凭宇宙检查并不足以确立证明擦除。
- `max(u, v)` 保留两个层级操作数。不支持 `imax`。
- 层级多态在泛型中使用 `universe u` 或 `u: Level`。

参阅 [language/universes.md](../language/universes.md)。

#### 张量类型（形状类型化数组） {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params：逗号分隔的编译期维度；每一维可以是
   整数字面量、类型为 Nat 的绑定标识符，或元算术表达式。
   等价泛型形式：Tensor<T, [d1, d2, ...]>。 *)
```

两种等价形式：

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

底层表示均为单个 `Type::Tensor { element, shape, strides }`。reshape / matmul / broadcast 的形状校验由 `tensor_shape_checker` 执行。参阅 [language/tensor-types.md](../language/tensor-types.md)。

#### 类型定义上的线性性 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

附着于 `type_def`（见 §2.4）。`linear T` 必须恰好被消费一次；`affine T` 至多被消费一次。无限定词的类型是无约束的。传染规则会将线性性通过字段/变体向上传播；参阅 [language/linearity.md](../language/linearity.md)。

#### 立方 / 依值 {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* 将 Path<A>(a,b) 推广至由运行时值索引的任意依值类型构造子：
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### 能力受限类型 {#capability-restricted-types}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_name = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                | identifier ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

子类型规则：当能力集合为超集时，`T with [A, B, C] <: T with [A, B]`。

### 2.8 协议与实现 {#2-8-protocols-and-implementations}

```ebnf
protocol_item   = protocol_function
                | protocol_type
                | protocol_const
                | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type     = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , [ where_clause ] , [ default_type ] , ';' ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* 实现块 — 支持特化与默认项 *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T（固有实现） *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* `implement` / `protocol` 块内部的关联类型绑定。                         *)
(* 与顶层 `type_def`（§2.4）不同——只有关联类型绑定使用 `=`。                  *)
(* 顶层类型定义始终使用 `is`。                                              *)
(*                                                                          *)
(* 示例：                                                                   *)
(*   implement Iterator for Range {                                         *)
(*       type Item = Int;            (* 此产生式 *)                          *)
(*       fn next(&mut self) -> ... { ... }                                  *)
(*   }                                                                      *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 上下文 {#2-9-contexts}

#### 上下文定义 {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### 双重性质上下文协议 {#dual-kind-context-protocols}

```ebnf
(* 主形式 *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* 备选形式（与类型定义完全对称） *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

上下文协议**既可以**作为类型约束使用（`T: Logger`，0 ns），**也可以**作为可注入上下文使用（`using [Logger]`，5–30 ns）。

#### 上下文子句（`using [...]` 系统 — 5 种形式） {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // 已转换
        Logger as primary,                      // 起别名
        Analytics if cfg.analytics_enabled,     // 条件化
        !Random,                                // 否定 — 禁止 Random
    ]
{ ... }
```

#### 上下文组与 provide {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

```verum
using Pure = [!IO, !State<_>, !Random];
provide Database = db in { fetch_user(id) };
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* 外部声明可以以 `...` 结尾，镜像其所描述的 C 原型——
   `int open(const char *path, int oflag, ...)`。仅限于外部声明：
   Verum 函数体无法读取尾部可变参数，传入此类参数的调用将被拒绝。 *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

(* 边界契约 *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

每一条 FFI 边界都带有**类型化契约**——前置条件、后置条件、内存效应注解、线程安全性、错误协议以及所有权转移。参阅 [FFI](/zh/docs/language/ffi)。

### 2.11 表达式 {#2-11-expressions}

优先级阶梯，自上而下（从最松散绑定到最紧密绑定）：

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* 右结合 *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* 元组索引 *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* 传播 *)

(* `as` 不是后缀运算符：前缀运算符的绑定优先级高于它，因此 *)
(* `-a as Int` 解析为 `(-a) as Int`。参见 §2.10 中的 cast_expr。 *)
```

:::warning{title="不支持链式比较"}
`a < b < c` 会解析为 `(a < b) < c`（左结合）——这会导致类型错误。请改用 `a < b && b < c`。语法有意拒绝 Python 风格的链式比较以确保可预测性。
:::

#### 解构赋值 {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### 基本表达式 {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr     = 'inject' , path ;
```

`using [Log]` 使 `Log.note(..)` 可以按名称调用；`inject Log` 则用于指代该**实例（INSTANCE）**，以便将其向下传递或存储。

#### 控制流 {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let 链（RFC 2497 语义） *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### 闭包 {#closures}

```ebnf
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 异步 / 结构化并发 {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### 流字面量与推导式 {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### 引用（Quote）/ 分阶段元编程 {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* 每逃逸一层阶段增加一个 $ *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` 拼接到直接外层的 quote（阶段 N−1）；`$$var` 拼接到父级（N−2）；`$$$var` 拼接到 N−3；依此类推。

#### 量词（规范与证明） {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

支持三种形式：基于类型的、基于集合的、以及组合形式。

#### `typeof` 与模式测试 {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* 运行时类型信息 *)

(* `is` 是 comparison_expr（§2.10）的一个分支：它的绑定优先级与 *)
(* `==` 和 `<` 相同，且右侧接收一个 PATTERN。                    *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 模式 {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern   = range_bound , range_op , [ range_bound ]
                | range_op , range_bound ;
```

#### 活动模式（F# 风格） {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* 完全模式，无参数 *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* 部分模式，无参数 *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* 带参数 *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

完全模式返回 `Bool`；部分模式返回 `Maybe<T>` 用于提取。

### 2.13 语句 {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 常量与静态变量 {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 元编程 {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* 宏调用 — 仅使用 @ 前缀 *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* 内置编译期函数 *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

`@` 前缀解析优先级（由解析器裁决）：
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin`（其中 `builtin ∈ {const, cfg, file, …}`）→ **meta_function**
4. 裸 `@name` → **at_literal**

### 2.16 类型属性（编译期自省） {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

类型属性是查询已声明布局和身份的规范表面语法。

### 2.17 内置函数（无 `!` 后缀） {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

这些是**函数**，而非宏。请写 `print(f"x = {x}")` —— 切勿写 `print!()`。

### 2.18 形式化证明与验证（EBNF 中的第 2.19 节） {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma 共用同一表面语法：旧的固定顺序产生式仅覆盖了
   解析器和标准库实际用法的一小部分。注意 [ generics ] — 尖括号形式；
   旧文档中不带尖括号的 [ generic_params ] 引用是一个规范缺陷。 *)
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* 定理的证明有两种形式，且两者均在实际使用中——源码树中统计：
   381 个带花括号的证明体对 38 个不带花括号的。花括号必须成对；
   缺少右花括号会报 E029。 *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

axiom_decl     = 'axiom'     , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

(* 公理也可以出现在协议体内部（T1-R）——它们会在每个 `implement`
   处成为证明义务，从而实现协议的模型论语义：一个实现是该理论的
   模型，当且仅当每条公理在其具体操作上都成立。 *)
corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;
tactic_decl    = 'tactic'    , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                    , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;
proof_justification = 'by' , ( tactic_expr | identifier ) ;

(* 策略组合子 — 参见 Verification → Tactic DSL *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` 同时支持块形式和 Lean 风格的列表形式 *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* 等式/推导演算链 *)
calc_chain =
    'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step =
    calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

| | |
|---|---|
| `theorem sum_first_n(n: Int { self >= 0 })` |  |
| `-> sum(0..=n) == n * (n+1) / 2` |  |
| `{` |  |
| `proof by induction n {` |  |
| `case 0 => qed` |  |
| `case k + 1 => calc {` |  |
| `sum(0..=k+1)` |  |
| `== { by unfold sum }` |  |
| `sum(0..=k) + (k+1)` |  |
| `== { by ih }` |  |
| `k*(k+1)/2 + (k+1)` |  |
| `== { by ring }` |  |
| `(k+1)*(k+2)/2` |  |
| `}` |  |
| `}` |  |
| `}` |  |

---

## 第 3 层 — 错误恢复 {#layer-3-error-recovery}

解析器的恢复策略也编码在语法中，以确保各工具实现的行为一致。

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

恢复点：`;`、`}`、`{`、`fn`、`type`、`implement`、`module`、`mount`。解析器会跳过词元直到遇到其中之一后恢复解析，且每次恢复仅发出一条诊断信息（避免级联报错）。

---

## 交叉引用 {#cross-references}

| 想了解的内容… | 参阅 |
|---|---|
| 这些产生式的通俗导览 | [语言 → 语法](/zh/docs/language/syntax) |
| 类型系统界面 | [语言 → 类型](/zh/docs/language/types)、[精化类型](/zh/docs/language/refinement-types)、[依值类型](/zh/docs/language/dependent-types) |
| 深入理解模式 | [语言 → 模式](/zh/docs/language/patterns) |
| 函数、契约 | [语言 → 函数](/zh/docs/language/functions) |
| 引用、CBGR | [语言 → 引用](/zh/docs/language/references)、[CBGR](/zh/docs/language/cbgr) |
| 上下文系统语义 | [语言 → 上下文系统](/zh/docs/language/context-system) |
| Async / nursery / select | [语言 → 异步与并发](/zh/docs/language/async-concurrency) |
| 宏 / quote 系统 | [语言 → 元编程](/zh/docs/language/meta/overview) |
| FFI 边界契约 | [语言 → FFI](/zh/docs/language/ffi) |
| 证明 DSL 语义 | [验证 → 证明](/zh/docs/verification/proofs) |
| 运算符优先级表 | [参考 → 运算符](/zh/docs/reference/operators) |
| 完整关键字索引 | [参考 → 关键字](/zh/docs/reference/keywords) |
| 属性语义 | [参考 → 属性注册表](/zh/docs/reference/attribute-registry) |

## 工具链 {#tooling}

```bash
verum grammar dump            # 不存在 — 参见下方说明
verum grammar search <rule>   # 不存在 — 参见下方说明
verum grammar validate FILE   # 不存在 — 参见下方说明
verum disasm --show-tokens    # 不存在 — 参见下方说明
```

:::warning{title="这四条命令均不存在"}
可通过以下命令检查可用子命令：

```
$ verum grammar          # 不存在
error: unrecognized subcommand 'grammar'
$ verum disasm           # 不存在
error: unrecognized subcommand 'disasm'
verum --help    ->  neither name appears
```

如需对照语法检查文件，目前请使用 `verum check FILE` —— 它会执行解析与类型检查，并在语法错误时报告期望的产生式。如需阅读语法，请查阅 `grammar/verum.ebnf`；它是项目声明的单一事实来源，并通过实测与解析器保持同步。
:::

## 版本 {#version}

本页对应语法版本 **3.0** —— 共 2,423 行 EBNF。未来的修订将在博客中公布并在此处交叉链接。