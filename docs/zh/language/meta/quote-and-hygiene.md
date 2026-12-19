---
sidebar_position: 4
title: 引用模板、拼接与卫生性
description: "`quote { ... }` 模板语言、拼接形式以及基于标记的卫生性模型。"
locale: "zh"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "d7a5786e9ba9bb75"
slug: "/zh/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`、拼接与卫生性 {#quote-splicing-and-hygiene}

元函数最核心的任务就是生成代码。Verum 提供了两种在编译期构造代码的机制：命令式的 `TokenStream` 构造器（详见[Token 流 API](./token-api)页面），以及声明式的 `quote { ... }` 模板——几乎所有宏体都会采用后者。

本页介绍 `quote` 形式、拼接操作符，以及防止经典的“宏引入的变量遮蔽了我的变量”错误的**卫生性模型（hygiene model）**。

## `quote { ... }` —— 以 AST 为值的表达式 {#quote-an-ast-valued-expression}

`quote { tokens }` 是一个表达式，其求值结果为一个 `TokenStream`——即一串将由编译器在宏展开期间拼接回程序中的 Token 序列。`quote` 内部的 Token **不会**对照外围元函数进行类型检查；它们会在拼接之后、于展开位置进行一次性的类型检查。

```verum
meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

`simple()` 的结果是一个 `TokenStream`。当它被拼接到程序中时，解析器会看到这三条语句，并对照拼接点的上下文对其进行类型检查。

### 多 Token 引用模板 {#multi-token-quotes}

`quote` 可以包含目标位置文法允许的任何形态：

- **表达式引用**：`quote { x + 1 }`
- **语句引用**：`quote { let y = f(); }`
- **条目引用**：`quote { pub fn g(x: Int) -> Int { x * 2 } }`
- **代码块引用**：`quote { { let a = 1; a + 1 } }`

编译器会在拼接时检查拼接点是否与该形态兼容；若不匹配，则会发出 **E0410 unexpected token in splice** 诊断，并回指产生这些 Token 的 `quote { ... }`。

## 拼接形式 {#splice-forms}

只有当 `quote` 能够引用其周围环境时，它才真正有用。Verum 提供了五种拼接形式，每种都有明确的语义。

### `${expr}` —— 将值拼接进 AST {#expr-value-into-ast-splice}

在元期对 `expr` 求值，并将其结果拼接到外围的 `quote` 中。被拼接的值必须是编译器能够还原为 Token 的类型：`TokenStream`、字面量、`Ident`，或者作用域内任意实现了 `Quotable` 的类型。

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }          // 拼接字面量 `42`
}
```

编译器提供的表达式、类型、条目或模式都可以通过 `ToTokens` 输出其 Token。输入节点会保留其原始 Token 顺序与源码位置；经过转换的节点则会输出其当前语法。作为类型语法参数时请使用 `core.meta.contexts.Type`；裸写 `Type` 表示的是宇宙（universe）。

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` —— 标识符上 `${var}` 的简写 {#var-shorthand-for-var-on-identifiers}

一种便捷写法。以下两行代码完全等价：

```verum
fn both_spellings(name: Text) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

`$var` 形式要求 `var` 的名称在目标位置能够解析为标识符。对于其他任何内容（表达式、路径、类型表达式），请使用 `${...}`。

### `$[ for ... ]` —— 迭代生成 {#for-iteration}

通过迭代产生一系列 Token。推导式的主体本身是一个类 `quote` 形式，可以包含进一步的拼接。

```verum
meta fn derive_get<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_name = TypeInfo.name_of<T>();
    quote {
        implement ${type_name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> ${f.ty} {
                    self.${f.name}.clone()
                }
            }]
        }
    }
}
```

当需要生成以逗号分隔的列表（例如参数列表）时，可以使用 `$[ for ..., sep = "," ]` 输出分隔符。

### 条件发射 {#conditional-emission}

`quote` 体本身没有专用的 `$[if ...]` 形式。要按条件输出 Token，请在元期构造引用片段：

```verum
let emit_trace = debug_mode;
let trace = if emit_trace {
    quote { CompileDiag.emit_note(&"generated fn foo", Span.current()); }
} else {
    TokenStream.empty()
};
quote {
    fn foo() {
        let x = 1;
        ${trace}
        x
    }
}
```

条件判断留在 Verum 语言本身，而不是塞进拼接语法中，这使得表面语法保持精简且易于组合。

### `$$var` —— 原始拼接（多阶段转义） {#var-raw-splice-multi-stage-escape}

在多阶段引用模板（`quote(2) { ... }`、`quote(3) { ... }`）中，来自外层阶段的引用必须写成 `$$` 才能跨越一层阶段边界，`$$$` 跨越两层，依此类推。这是双美元符号唯一出现的地方。何时需要使用该形式，请参见[多阶段引用模板](./staging)页面。

## 构造 Token 流 {#building-token-streams}

`core.meta.quote.QuoteBuilder` 用于以编程方式构造 Token 流。使用 `ident` 构造名称，使用 `keyword` 构造由 `core.meta.token.Keyword` 表示的源码拼写。拼写区分大小写。例如，`"fn"`、`"Some"` 和 `"mount"` 会产生三个不同的关键字 Token。对于无法识别的拼写，`Keyword.from_name(&name)` 返回 `Maybe.None`；如果直接将其传给 `QuoteBuilder.keyword` 则会触发 panic。

`new_spanned(span)` 和 `with_span(span)` 为新发出的叶节点和分组定界符设置源码跨度。`splice(stream)` 会保留传入的 Token 树及其原始跨度。`operator("->")` 会发出两个标点 Token，第一个间距为 `Joint`，第二个间距为 `Alone`。

```verum
fn declaration() -> TokenStream {
    let body = QuoteBuilder.new().let_binding("copy", TokenStream.ident("input")).build();
    QuoteBuilder.new().function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body).build()
}
```

`core.meta.quote.join_with(streams, separator)` 会在相邻的流之间插入分隔符的副本，并保留它们各自的分组边界。若输入为空，则返回空流；若只有一个元素，则保留其原始 Token。

在编译期，`QuoteBuilder.interpolate` 会通过 `to_tokens` 转换一个 `T: ToTokens` 并拼接所得的流。`QuoteBuilder.join` 接受带有相同约束的 `List<T>`，并在各条目之间以标点形式输出分隔符文本。这两个方法都需要 `AstAccess` 上下文。

## 卫生性模型 {#the-hygiene-model}

宏所要解决的问题——“用那段展开代码替换这段源码模式”——伴随一个众所周知的隐患：展开代码引入的名称可能会意外地与调用者预期的名称发生冲突。Verum 的卫生性模型通过在每个标识符上追踪一个**展开上下文**（一组*标记（marks）*）来彻底消除这一隐患。

### 标记 {#marks}

标记是编译器每次进入 `quote` 块时生成的不透明令牌。在 `quote` 内部引入的每个标识符都会被盖上当前的标记。只有当两个标识符拥有兼容的标记集合时，它们才被视为同一个绑定。

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    let result = @opaque_bind();    // 展开代码中的 `y` 不是 caller 中的 `y`
    // result 为 200；caller 中的 `y` 仍然是 100
}
```

展开代码中的 `y` 与调用者中的 `y` 拥有不同的标记集合，因此即便它们同名，编译器也会将它们视为两个不同的绑定。

### 被拼接的标识符保留调用者标记 {#spliced-identifiers-keep-caller-marks}

当你通过 `${expr}` 将一个标识符拼接到 `quote` 中时，该标识符携带的是*其创建位置*的标记，而不是*被拼接位置*的标记：

```verum
meta fn assign_to(name: Ident, val: Int) -> TokenStream {
    quote {
        let $name = ${val};   // $name 携带调用者的标记
    }
}

fn caller() {
    let counter = 0;
    @assign_to(counter, 99);
    // caller.counter 现在是 99 —— 被拼接的 `counter`
    // 如预期一样解析到了调用者的绑定。
}
```

正是这一性质使得宏具备可组合性：宏作者可以从调用者处接收一个标识符，将其编织进 `quote` 中，而该标识符在拼接点处仍会指向调用者的绑定。

### 显式捕获 —— 逃逸通道 {#explicit-capture-the-escape-hatches}

默认的不透明行为拦截了整类意外捕获错误。当你确实*希望*宏访问调用者的绑定时——例如编写一个真正的类内联宏——请将该标识符作为参数传入，并用 `${name}` 或 `$name` 拼接进去。拼接操作会保留调用者的标记，因此即使 `quote` 体从未声明它，该标识符也会解析到调用者的绑定。

当 `quote` 内的某个标识符既不是在 `quote` 中引入的，也不是拼接进来的时，编译器会抛出一个**卫生性违例**（归类为 `MacroError`），并附带两个源码跨度：

- 主跨度：`quote` 内部违规的标识符。
- 次跨度：调用者作用域中该标识符原本会解析到的最近绑定。

该诊断的帮助提示行总是会给出安全修复方案——将标识符作为参数传入，或使用 `Hygiene.gensym` 生成全新绑定。

### `Hygiene.gensym` {#hygiene-gensym}

当你需要一个全新的标识符——例如循环计数器或用于借用的临时变量——请使用 `Hygiene.gensym`：

```verum
meta fn with_lock(body: BlockAst) -> TokenStream using [Hygiene] {
    let g = Hygiene.gensym("_lock_guard");
    quote {
        let $g = self.lock.acquire();
        let _result = ${body};
        drop($g);
        _result
    }
}
```

`gensym("foo")` 会生成一个渲染为 `foo_{N}`（`N` 为全新编号）的标识符，并带有全新的标记。它保证不会与调用者编写的任何内容冲突，也不会与同一个或任何其他宏中的其他 `gensym` 冲突。

### `Hygiene.call_site()` 与 `def_site()` {#hygiene-callsite-and-defsite}

诊断中经常需要用到两个源码跨度：

- `Hygiene.call_site()` —— 宏被调用位置的跨度。
- `Hygiene.def_site()` —— 宏被定义位置的跨度。

对于调用方的错误（“你的类型缺少 `name` 字段”）请使用 `call_site()`；对于宏自身的内部错误（“内部错误：向 my_helper 传入了格式错误的 AST”）请使用 `def_site()`。

## 引用模板调试 {#quote-debugging}

向 `verum build`（或 `verum check`）传入 `--show-expansions` 会转储构建中每个宏展开后的源码，并保留跨度和卫生性标记，以便你精确查看哪个标识符携带哪个上下文。当你在 LSP 中将鼠标悬停在宏调用上时，LSP 也会内联展示相同的展开输出。

当卫生性问题比较微妙时，可以通过 `CompileDiag.emit_note(...)` 从宏内部直接发出一条结构化诊断——该注释会进入标准诊断流水线，且其源码跨度会携带编译器赋予的卫生性上下文。

### 编程式展开跟踪 {#programmatic-expansion-trace}

对于直接驱动展开器的工具（LSP 端宏检查器、自定义展开框架、集成测试），只要通过 `ExpansionConfig.debug_bindings = true` 开启选项，展开器就会按顺序记录每一个绑定事件的轨迹。该选项默认为 `false`，以保证生产代码生成的热路径保持零分配。

六个关键节点会按时间顺序被记录下来：

| 事件种类 | 触发时机 |
|------------|------|
| `EnterQuote` | `enter_quote` 增加了嵌套深度。 |
| `ExitQuote` | `exit_quote` 减少了嵌套深度。 |
| `Binding(BindingKind)` | 通过 `process_binding` 注册了绑定。该变体携带 `Variable` / `Parameter` / `Function` / `Type` / `Macro` / `Pattern` / `Label`，使消费方能够区分 `let` 绑定与参数、函数、类型、宏、模式或标签。 |
| `Reference` | 通过 `process_reference` 处理了标识符引用。 |
| `Splice` | 拼接（`$name`）解析为一次绑定查找。 |
| `Lift` | 处理了 `lift(expr)`（无论是否配置了求值器）。 |

每个事件都携带 `kind`、`name`（进入/退出 quote 时为空）、`span` 以及 `depth`（`EnterQuote` 为更新后的深度，`ExitQuote` 为更新前的深度）。有两个访问器用于暴露该轨迹：

- `debug_bindings_log() -> &List<DebugBindingEvent>` —— 在不消费轨迹的情况下借用已记录的日志。
- `take_debug_bindings_log() -> List<DebugBindingEvent>` —— 排空缓冲区（零克隆），适合希望在各遍之间刷新事件的流式消费方。

具体来说，工具消费方可以构造一个将 `debug_bindings = true` 的 `ExpansionConfig`，将其交给一个全新的 `QuoteExpander`，驱动其自身的 AST 走完展开器的 `enter_quote` / `process_binding` / `process_reference` / `exit_quote` 生命周期，然后通过 `debug_bindings_log()` 读回结果轨迹。每条记录的事件都包含绑定种类、绑定名称、其源码跨度以及观察到该事件时的 `quote` 深度。

当 `debug_bindings = false` 时，记录逻辑会在任何内存分配发生前短路返回——生产环境调用方无需付出任何开销。

## 实战示例 — 带卫生性的 getter/setter 派生宏 {#worked-example-a-getter-setter-derive-with-hygiene}

```verum
@proc_macro_derive(Accessors)
pub meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement ${name} {
            $[for f in fields.iter() {
                pub fn ${Ident.from(&f"get_{f.name}")}(&self) -> &${f.ty} {
                    &self.${f.name}
                }

                pub fn ${Ident.from(&f"set_{f.name}")}(&mut self, value: ${f.ty}) {
                    self.${f.name} = value;
                }
            }]
        }
    }
}
```

生成的每一个标识符（`get_*`、`set_*`、参数 `value`、引用 `self`）都携带了该宏的卫生上下文。即使调用者定义了名为 `self` 或 `value` 的字段，也不会受到影响；getter 和 setter 看到的始终是*它们自己的*绑定，而不是调用者的绑定。

## 参见 {#see-also}

- **[编译模型](./compilation-model)** — 引用展开在何时运行。
- **[宏种类](./macro-kinds)** — `quote` 如何在各种宏形式中使用。
- **[多阶段引用模板](./staging)** — 多阶段引用、`$$` 转义。
- **[Token 流 API](./token-api)** — 代码构造的命令式接口。
- **[诊断信息](./error-codes)** — 卫生性错误的形式及阅读方法。
