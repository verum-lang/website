---
sidebar_position: 1
title: 语法（EBNF）
description: Verum 的完整词法与句法语法——权威规范。
locale: "zh"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/zh/docs/reference/grammar-ebnf"
---

# 语法 — EBNF {#grammar-ebnf}

形式化语法（`grammar/verum.ebnf`）定义了 Verum 的完整表层语法；项目中的每一个解析器、IDE 集成和证明工具都遵循该规范，保持一致性。

:::info{title="权威规范"}
版本 3.0 — 形式化语法规范。
所有解析器、IDE 工具链和证明工具链均遵循 `grammar/verum.ebnf`。
:::

## 快速开始 {#quick-start}

查看 Verum 核心 EBNF 产生式（`type ... is` 和类型、`match` 表达式、格式化字面量 `f"..."` 以及 `fn main()`）如何在单个文件中协同工作：

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## 阅读约定 {#reading-conventions}

本语法采用 **ISO 风格 EBNF**，包含以下元符号：

| 记号 | 含义 |
|---|---|
| `=` | 规则定义 |
| `,` | 连接（顺序拼接） |
| `\|` | 备选（或） |
| `[...]` | 可选（零次或一次） |
| `{...}` | 重复（零次或多次） |
| `(...)` | 分组 |
| `'literal'` 或 `"literal"` | 终结符 |
| `..` | 字符范围（例如 `'a'..'z'`） |
| `(* ... *)` | 源码中的注释 |
| `epsilon` | 空产生式 |

规则名采用 **`snake_case`** 命名。终结符使用引号括起。

## 语法中体现的设计原则 {#design-principles-encoded-in-the-grammar}

每一条产生式都体现了审慎的语言设计决策，其中有六条原则贯穿全局：

1. **极简的核心保留词汇表** — `let`、`fn` 和 `is` 是仅有的 3 个核心保留关键字，另有 51 个词法单元在变量绑定位置被拒绝（共 54 个不可绑定标识符）；其余所有关键字均为上下文关键字。参见[关键字](/zh/docs/reference/keywords)。
2. **统一的类型定义** — `type T is …` 统一涵盖记录、变体、协议、Sigma 类型、归纳/余归纳类型、类型别名以及存在类型。
3. **显式上下文系统** — `using [...]` 声明函数所依赖的运行时上下文。
4. **三层引用模型** — `&T`、`&checked T`、`&unsafe T`。
5. **无 `!` 后缀宏** — 所有编译期构造统一使用 `@` 前缀。
6. **`is` 运算符替代模式测试宏** — 模式在表达式中是一等公民（`value is Some(x)`）。

---

## 第 1 层 — 词法语法 {#layer-1-lexical-grammar}

### 1.1 空白符与注释 {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

块注释支持**任意深度嵌套**（`/* outer /* inner */ still outer */`），由纯 Rust 实现的原生扫描器（`crates/verum_lexer/src/scanner.rs`、`Scanner::skip_trivia`）以 `O(1)` 栈空间迭代跟踪。文档注释属于表层语法糖（`///` → `@doc("…")`）。

### 1.2 标识符 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

除 ASCII 外，`letter` 与 `digit` 还支持 Unicode（`unicode_letter`、`unicode_digit`）— Verum 源码对 Unicode 完全透明。类型参数名按惯例采用大驼峰（UpperCamelCase）命名。

### 1.3 关键字 {#1-3-keywords}

#### 核心保留关键字（3 个） {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

这三个核心词法单元在所有位置均被保留，永远不能用作标识符。

#### 语法关键字分组与 `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* 在绑定位置被保留、但不属于上述分组的词法单元 *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

在变量绑定位置（`let <name> = ...`、函数参数以及模式绑定），**共有 54 个标识符不可绑定**：

- **3 个核心保留关键字**：`let`、`fn`、`is`。
- **45 个在 `crates/verum_fast_parser/src/pattern.rs` 中被拒绝并报出 `error<E071>` 的附加关键字**（共 48 个 `E071` 关键字，包括控制流关键字、`view`、`checked`、`async`、`move`、`in`、`as`、`type`、`where`、`with`、`const`、`static`、`unsafe`、`public`、`pub`、`private`、`mount`、`try`、`throw`、`throws`、`defer`、`errdefer`、`finally`、`ffi`、`extern`、`affine`、`linear`、`tensor`、`inductive`、`coinductive`、`cofix`、`decreases`、`inject`、`quote`、`lift`、`typeof`、`unknown`）。
- **6 个特殊模式、字面量或接收者词法单元**：`mut`、`ref`、`true`、`false`、`self`、`Self`。

所有保留、不可绑定和上下文关键字的完整三层分类，请参见[关键字](/zh/docs/reference/keywords)。

`default` 不是词法关键字 — 它作为普通标识符被解析，并在 `impl_item` 内部按上下文检查，因此 `fn default()` 与 `T.default()` 均可干净地解析。`cog` 是规范的根模块关键字；为保持兼容，`crate_alias = 'crate'` 词法分析后对应同一词法单元。

### 1.4 字面量 {#1-4-literals}

#### 1.4.1 数值字面量 {#1-4-1-numeric}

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

数字内部任意位置均允许使用下划线（`1_000_000`）；十进制、八进制或二进制后缀前无需下划线（`42i32`）。十六进制字面量在后缀前使用下划线（`0xFF_u8`），以避免与十六进制数字产生歧义。词法分析器还支持不带小数点的科学计数法浮点数（`1e10`）以及 IEEE 754 十六进制浮点数（`0x1.8p10`）。

#### 1.4.2 文本、字节与字符 {#1-4-2-text-bytes-and-characters}

Verum 具有**两种文本字面量形式**（刻意保持极简）：

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

三引号（`"""..."""`）**始终是原始且支持多行的**。若需在其中嵌入字面量 `"""`，请将引号加倍（`"""" ... """"`）。Rust 风格的 `r#"…"#` 原始字符串不属于规范语法。单字节字面量（`b'x'`、`b'\n'`、`b'\x41'`）生成 `Byte`（`UInt8`），在表达式与模式中均有效。

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 格式化字符串（插值） {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

可插值任意表达式：`f"x = {x}, y = {y + 1:.3}"`。三引号 `f"""..."""` 将原始多行文本与 `{...}` 插值结合在一起。

#### 1.4.4 带标签字面量 {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

格式标签按类别分配专属的名义语义类型：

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
| 代码 / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| 科学计算 | `chem`, `music`, `geo` |
| 自定义 | 任意 `identifier` |

在类型检查期间，`json#"…"`、`sql#"""…"""`、`rx#"…"` 和 `url#"…"` 等标签会获得对应的语义类型（`JsonValue`、`SqlQuery`、`Regex`、`Url` 等），而不是 `Text`。通过 `LiteralRegistry` 进行的编译期内容校验运行在 `MacroExpansionPhase`（`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`）中，而默认的 CLI `verum check` / `verum run` 流水线当前仅分配名义类型而不校验字面量内容；请参阅[带标签字面量](/zh/docs/language/tagged-literals)。

#### 1.4.5 复合字面量与上下文自适应字面量 {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 布尔值 {#1-4-6-boolean}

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
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` 与 `<->` 是规范连接词，可用于 `requires`、`ensures` 以及证明命题中。在普通运行时表达式中，请使用 `!a || b` 表示蕴含。

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

完整优先级请参见[运算符](/zh/docs/reference/operators)。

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

**层（layer）** 是一组具名的 `provide` 绑定，多个层可使用 `+` 进行组合：

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

组合形式按从左到右的顺序接收各个层；初始化顺序由所提供上下文之间的依赖关系推导得出，因此书写顺序并非运行顺序。

### 2.2 可见性与属性 {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` 选择的是**语义策略**而非特定求解器 — 编译器会根据路由器选择适配器或求解器组合。参见 [SMT 路由](/zh/docs/verification/smt-routing)。

`verify_strategy` 中的十三种规范策略排列在一条严格单调的 ν-序数阶梯上（完整阶梯参见[渐进式验证](/zh/docs/verification/gradual-verification)）。列表形式用于串联回退序列：`@verify([proof, static, runtime])` 会先运行 `proof`，失败后回退至 `static`，再回退至 `runtime`。链条按最可信到最不可信的顺序书写；内核会拒绝违反单调性的链条（如 `@verify([runtime, proof])`）。

#### 属性分类 {#attribute-classification}

Verum 的属性分为两个架构类别：

**1. 编译器内置类型化属性** — 由解析器按名称识别；其语义结构位于 `verum_ast::attr::typed::*`，因为编译器各遍（TCB、管线、审计遍历器和 CLI 驱动）会在编译期对其进行分派：

| 属性 | 作用 | 分派位置 |
|---|---|---|
| `@verify(strategy)` | 验证阶梯选择 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | 可信边界框架公理 | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | 跨框架翻译桥接 | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | 程序、见证与契约提取 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | 行动实施标注 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis 可达性标记 | 审计遍历器 |
| `@quantity(0 \| 1 \| omega)` | 定量类型多重性 | 类型检查器 |
| `@derive(Protocol, ...)` | 协议派生 | 派生宏 |
| `@cfg(...)` | 条件编译（覆盖单个项，或 `@cfg(...) { ... }`） | 条件编译遍 |
| `@inline` / `@cold` / `@repr(C)` 等 | 代码生成与布局提示 | 代码生成 |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) 架构模块形态 | `verum_kernel::arch` 与 ATS-V 编译器阶段 |

**2. 元系统建议性属性** — 通过通用的 `identifier(args)` 形式解析；语义校验位于 `core/meta/diakrisis_attrs.vr`（及其他元模块）中。无需扩展解析器，用户也可在自己的元模块中定义类似的分类器：

| 属性 | 作用 | 元函数 |
|---|---|---|
| `@effect(kind)` | 行动计算类别标记 | `parse_effect_attr` |
| `@infinity_category(level)` | 高阶范畴层级标记 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | 自维持系统标注 | `parse_autopoietic` |
| `@ludic_design` | 博弈论（Ludics）设计分类 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | 切消归约界限 | `parse_cut_elimination` |

**架构原则**：*类型化属性保留给对性能或 TCB 约束敏感的编译器内部分派*。不参与编译器内部分派的建议性标记应归属元系统 — 语法零膨胀、支持用户扩展，并在 `.vr` 源码中保持单一真源。

#### ATS-V `@arch_module(...)` — 架构类型系统 {#ats-v-archmodule-architectural-type-system}

`@arch_module(...)` 类型化属性接收**具名参数**，通过通用的 `attribute_args = named_arg_list` 形式解析（无需新增语法产生式）。每个字段均复用规范的 Verum 语法：枚举类型字段使用变体构造器，集合使用列表字面量，引用使用标识符路径。

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — 构造性
    cve_closure_V_strategy = certified,          // V — @verify 阶梯
    cve_closure_E = AuthenticationServer,        // E — 可执行入口点
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V 阶段会将 `@arch_module(...)` 的具名参数解析为规范的 `Shape` 记录，在目录范围内运行架构反模式检查，并输出同时面向机器和人类用户的结构化诊断信息。

有关完整的架构类型系统概览，请参见[架构即类型 (Architecture-as-Types)](../architecture-types/index.md)；有关模式参考，请参见[反模式目录](../architecture-types/anti-patterns/overview.md)。

### 2.3 模块与导入 {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog` 是规范的根模块拼写（`cog.math.Vector`、`public(cog)`）；为保持兼容，`crate` 词法分析后对应同一词法单元。带有 `public` 可见性的 `mount` 会将导入项重新导出为外层模块公开接口的一部分。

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

**归纳**类型由其构造器定义，且是良基的（well-founded）— 每个值都是有限的，因此对其上的结构递归必定终止：

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**余归纳**类型由其析构器（destructor）— 即对其可进行的观察（observation）— 定义，其值可以是无限的。它是 `cofix` 函数的产物，按生产性（productivity）而非终止性进行判定：

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` 是记录形式下的同一概念的可接受拼写，其中每个字段即是一项观察。在词法分析器看来它只是普通标识符，而非关键字：

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### 记录、变体与高阶归纳类型 {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* 类型位置中的记录类型接受可选的尾部行扩展以支持行多态。
   封闭记录省略 `| r`；可扩展记录将额外字段捕获到行变量中。 *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

高阶归纳类型（HITs）既可以通过范围端点（`= a..b`，对更高维胞腔可嵌套带括号的范围）声明路径构造器，也可以使用 `core/math/hott.vr` 中采用的路径类型标注：

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

变体名称位于各自的命名空间（`Type.Variant`）中，因此上下文词与构造器名称不会与局部变量发生冲突。

#### Sigma（依赖对）类型 {#sigma-dependent-pair-types}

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
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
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

(* 运行时函数契约：签名之后的一系列子句，独立于返回类型。
   `@ghost` 标记仅用于证明并在运行期擦除的子句。 *)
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

**修饰符顺序**是固定的，并由语法强制约束：`pure → meta(N) → async → cofix → unsafe`。

| 修饰符 | 语义 |
|---|---|
| `pure` | 编译器验证的纯计算属性（无 I/O 或外部状态变更） |
| `meta`, `meta(N)` | 编译期执行；分阶段置于第 `N` 阶段 |
| `async` | 允许在函数体中使用 `.await` 的异步函数上下文（调用立即执行并返回声明的结果类型；需要延迟执行时请使用 `spawn` 或显式的 `Future<Output = T>` 值） |
| `cofix` | 余归纳不动点；函数体必须为 `copattern_body` |
| `unsafe` | 允许需要手动安全证明的不安全操作 |

#### 参数 {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

安全的同步函数可以对具名托管引用或托管接收者应用 `@noescape`。借用在调用边界结束。协议重写会在对应的接收者或参数上继承该要求。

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
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* 上下文多态 *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### 类型级特性 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 类型 {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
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

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### 引用（三层模型）、裸指针与生命周期 {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Tier 0 托管 CBGR（基于能力与代际的引用）引用（`ThinRef` 16 字节或 `FatRef` 32 字节）。
- `&checked T` / `&checked mut T` — Tier 1 经逃逸分析验证的引用（0 ns 运行时检查开销）。
- `&unsafe T` / `&unsafe mut T` — Tier 2 未经检查的引用（0 ns，需手动提供安全证明）。
- `*const T`、`*mut T`、`*volatile T`、`*volatile mut T` — 用于 FFI 与裸机系统编程的裸指针及 MMIO 指针。
- `lifetime`（`'a`、`'static`）— 为保持兼容与诊断信息而进行词法与句法解析，随后**被 CBGR 丢弃**；生命周期标注不施加任何类型检查约束，因为内存安全通过 CBGR 代际机制来强制保证。

#### 函数类型 {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* 2-阶多态：函数类型量化其自身的类型参数 *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

`callable_input` 中的具名参数作用域覆盖后续参数类型及返回类型，从而支持依赖函数签名。

#### 静态与动态协议类型 {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` 是规范的静态协议类型（在编译期单态化，与项级别的 `implement P for T` 相对应）；`impl P` 在同一位置作为上下文标识符同样被接受。`dyn P` 则选择动态分派。

#### 依赖函数类型 (Π) {#dependent-function-types-π}

不存在 `Pi` 产生式，因为语言没有 `Pi` 表层语法。`Π` 是内核中对依赖函数类型的称呼；程序直接编写依赖函数本身，并由编译器对其进行繁饰（elaborate）：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

两种形式都会繁饰为同一个 `Ty::Pi` 节点。`type X is Pi (n: Int) . T;` 会触发解析错误 — 解析器会在 `.` 处停止。参见[依赖类型](../language/dependent-types.md#the-two-surface-forms-of-π)。

#### 宇宙层级 {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` 构成直谓层级（predicative hierarchy）。
- `Prop : Type(1)` 用于分类命题；仅靠宇宙层级检查并不能确立证明擦除（proof erasure）。
- `max(u, v)` 保留两个层级操作数。不支持 `imax`。
- 层级多态在泛型中使用 `universe u` 或 `u: Level`。

参见 [language/universes.md](../language/universes.md)。

#### 张量字面量与标准库张量 {#tensor-literals-and-standard-library-tensors}

定长 CPU 张量字面量使用 `tensor<shape> Element { ... }` 表达式产生式（`tensor_literal_expr`，§2.11），其具体维度范围会被自动推导并在 `let` 绑定和逐元素运算之间进行形状检查。标准库中动态定形的张量使用 `core.math.tensor.Tensor<T>`（`DynTensor<T>` 的别名）：

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

参见 [language/tensor-types.md](../language/tensor-types.md)。

#### 类型定义上的线性性 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

附着于 `type_def`（参见 §2.4）。`linear T` 必须恰好被消费一次；`affine T` 至多被消费一次。无限定词的类型为非受限类型。传染规则会将线性性沿字段与变体向上传播；参见 [language/linearity.md](../language/linearity.md)。

#### 立方类型 / 依赖类型 {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* 将 Path<A>(a, b) 推广至由运行时值索引的任意依赖类型构造器：
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### 能力受限类型 {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

子类型规则：当能力集合为超集时，`T with [A, B, C] <: T with [A, B]`。

### 2.8 协议与实现 {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* 实现块 — 支持特化、默认项与公理证明 *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (固有实现) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* 履行所实现协议中声明的具名公理 *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* `implement` / `protocol` 块内部的关联类型绑定。
   顶层类型定义始终使用 `is`；仅关联类型绑定使用 `=`。 *)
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

上下文协议既可以作为类型约束（`T: Logger`，0 ns）使用，**也可以**作为可注入的上下文（`using [Logger]`，5–30 ns）使用。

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
        Database.transactional(),               // 经转换的上下文
        Logger as primary,                      // 带别名的上下文
        Analytics if cfg.analytics_enabled,     // 条件上下文
        !Random,                                // 否定上下文 — 禁止 Random
    ]
{ ... }
```

#### 上下文组与 `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // 层展开
provide Database = db;                              // 语句作用域绑定
provide Database = db in { fetch_user(id) };        // 显式块作用域
provide Db = prod_db, Logger = stderr_log { run() } // 多重 provide 块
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

(* 外部声明可以以 `...` 结尾，对应诸如
   `int open(const char *path, int oflag, ...)` 的可变参数 C 原型。 *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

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

每一道 FFI 边界都带有**类型化契约** — 前置条件、后置条件、内存效应标注、线程安全性、错误协议以及所有权转移。参见 [FFI](/zh/docs/language/ffi)。

### 2.11 表达式 {#2-11-expressions}

优先级阶梯，从上到下（结合性由松到紧）：

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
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
                    | '?' ;                      (* 错误传播 *)

(* `as` 不是后缀运算符：前缀运算符比它结合得更紧，因此
   `-a as Int` 解析为 `(-a) as Int`。 *)
```

`x |> .method(args)`（`pipe_method_call`）脱糖为 `x.method(args)`。

:::warning{title="不支持链式比较"}
`a < b < c` 会解析为 `(a < b) < c`（左结合）— 这是一个类型错误。请使用 `a < b && b < c`。为保证可预测性，语法刻意拒绝 Python 风格的链式比较。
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

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]` 使 `Log.note(...)` 可按名称调用；`inject Log` 则将所提供的上下文实例作为一个值来命名，以便继续传递或存储。

#### 控制流 {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let 链 *)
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
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 异步与结构化并发 {#async-structured-concurrency}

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
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote 与多阶段元编程 {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* 每逃逸一层阶段增加一个 $ *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` 拼接到紧邻的外层 quote（第 `N - 1` 阶段）；`$$var` 拼接到再上一层（`N - 2`）；`$$$var` 到 `N - 3`；依此类推。

#### 量词（规范与证明） {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

支持三种形式：基于类型（`x: Int`）、基于集合（`x in items`）以及组合形式（`x: Int in 0..100 where x > 0`）。

#### `typeof` 与模式测试 {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* 运行时类型信息 *)

(* `is` 是 comparison_expr（§2.11）的备选分支：它在比较优先级上结合，
   并在右侧接收一个模式。 *)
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

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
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
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### 活动模式（F# 风格） {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* 全模式，无参数 *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* 偏模式，无参数 *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* 带参数 *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

全模式（total pattern）返回 `Bool`；偏模式（partial pattern）返回 `Maybe<T>` 用于提取。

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

### 2.14 常量与静态量 {#2-14-constants-and-statics}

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

(* 宏调用 — 仅限 @ 前缀 *)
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
1. `@name item …` → `attribute_item`
2. `@builtin`（其中 `builtin ∈ meta_function_name`）→ `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. 裸 `@name` → `at_literal`

有关编译期 `@name(...)` 函数的完整注册表，请参见[元函数](/zh/docs/reference/meta-functions)。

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

类型属性是查询已声明布局与标识的规范表层语法。

### 2.17 内置函数（无 `!` 后缀） {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

这些是**函数**，而非宏。请使用普通函数调用语法编写 `print(f"x = {x}")`，不存在任何 `!` 后缀宏。参见[内置函数](/zh/docs/reference/builtins)。

### 2.18 形式化证明与验证 {#2-18-formal-proofs-and-verification}

```ebnf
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

(* 证明尾部可以是花括号定界、裸 `proof ...` 或无体 `;`。
   带花括号的证明体必须有成对括号（缺少 `}` 报 E029）。 *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* 公理可出现在模块作用域或协议体内部，在协议体内它们会成为
   在每个 `implement` 站点通过 `proof_clause` 履行的证明义务（§2.8）。 *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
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

(* 在结构化步骤中，未分组的分号会结束证明依据（justification）；
   对于中间步骤，请使用逗号或带圆括号/花括号的策略序列。 *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* 策略表达式与组合子 — 参见 验证 → 策略 DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* 演算式证明链 *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

带有演算式证明链的定理示例：

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## 第 3 层 — 错误恢复 {#layer-3-error-recovery}

解析器的恢复策略已编码在语法中，从而使各工具链实现的行为保持一致。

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

恢复点包括：`;`、`}`、`{`、`fn`、`type`、`implement`、`module`、`mount`。解析器会跳过词法单元直至到达上述恢复点之一并继续解析，每次恢复仅发出一条诊断信息而不会引发级联报错。

---

## 交叉引用 {#cross-references}

| 若您想了解…… | 请参见 |
|---|---|
| 这些产生式的通俗导览 | [语言 → 语法](/zh/docs/language/syntax) |
| 类型系统概览 | [语言 → 类型](/zh/docs/language/types)、[精化类型](/zh/docs/language/refinement-types)、[依赖类型](/zh/docs/language/dependent-types) |
| 深入理解模式 | [语言 → 模式](/zh/docs/language/patterns) |
| 函数与契约 | [语言 → 函数](/zh/docs/language/functions) |
| 引用与 CBGR（基于能力与代际的引用） | [语言 → 引用](/zh/docs/language/references)、[CBGR](/zh/docs/language/cbgr) |
| 上下文系统语义 | [语言 → 上下文系统](/zh/docs/language/context-system) |
| 异步 / nursery / select | [语言 → 异步并发](/zh/docs/language/async-concurrency) |
| 宏与 quote 系统 | [语言 → 元编程](/zh/docs/language/meta/overview) |
| FFI 边界契约 | [语言 → FFI](/zh/docs/language/ffi) |
| 证明 DSL 语义 | [验证 → 证明](/zh/docs/verification/proofs) |
| 运算符优先级表 | [参考 → 运算符](/zh/docs/reference/operators) |
| 完整关键字索引 | [参考 → 关键字](/zh/docs/reference/keywords) |
| 属性语义 | [参考 → 属性注册表](/zh/docs/reference/attribute-registry) |

## 工具链 {#tooling}

使用 `verum check` 针对实时解析器与类型检查器检查任意 `.vr` 源文件：

```bash
verum check path/to/file.vr
```

语法错误会报告精确的词法单元范围以及期望的语法构造。如需直接查看完整的机器可读语法源码，请在编译器仓库中打开 `grammar/verum.ebnf`。
