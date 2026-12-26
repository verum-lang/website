---
sidebar_position: 8
title: 一个服务，用遍核心特性
description: 用 Verum 独有而大多数语言不具备的特性构建软件包注册表——每项特性都立足于一条真实规则。
locale: "zh"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/zh/docs/guides/one-service-every-feature"
---

# 一个服务，用遍核心特性 {#one-service-every-feature}

软件包注册表是展示 Verum 适用场景的绝佳示例。它具备一系列重要且易于表述的业务规则：已发布的版本号绝不倒退、上传令牌只能消费一次、审计签名必须被记录、时间是显式输入而非隐含环境事实。下文的每一条规则都在类型系统中表达或由编译器证明，并且每一节都说明了替代方案会付出何种代价。

这里没有任何空想——下方的代码片段节选自一个已编译且可运行的软件包注册表服务，略去了与所展示特性无关的存储与辅助样板代码。

## 不变量存在于类型之中 {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

*精化类型*自身携带谓词。`Component` 并不是“我们在构造函数里校验过的 `Int`”——它就是非负整数本身，且编译器在该类型出现的任何地方都知晓这一点。

若采用替代方案，你就只能写一个智能构造函数再配上一句注释，且由于类型已经遗忘了这一不变量，不得不在每个使用处反复重新建立约束。

## 核心规则靠证明，而非靠测试 {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` 由形式化验证引擎针对**所有**输入加以消解。测试套件只能抽样；而这种方式不会。

这两个函数都将记录层面的事实带过了证明边界：

- `rank` 接收一个其*字段*携带精化条件的记录（`v.major >= 0`、`v.minor >= 0`、`v.patch >= 0`）。验证器会将每条字段精化传播进证明上下文，从而无需在 `requires` 中重复书写约束，即可证明该线性组合非负。
- `bump_patch` 返回一个记录字面量，并在 `result` 的字段上声明后置条件。返回记录字面量中显式的 `field: value` 初始化项会直接绑定 `result` 的各个字段，因此 `result.patch > v.patch` 同样可以在静态阶段完成消解。

当后置条件不成立时，编译器不只是简单拒绝——它还会把破坏该条件的反例值交还给你：

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

这就是“你的证明失败了”与“这是你的反例”之间的区别。

## 消费令牌是一项编译期属性 {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

重放发布令牌是一种典型的供应链攻击。`affine` 让第二次使用直接成为**编译错误**，在写下错误的那一刻就被拦截——而不是等到跨过一次网络调用、在第二次请求已被接收之后才发现唯一性约束遭到破坏。

## 丢失审计记录同样是编译错误 {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum 将多数语言混为一谈的两种义务区分开来：

| 修饰符 | 义务 | 丢弃行为 |
|---|---|---|
| `affine` | 至多使用一次 | 允许 —— 客户端放弃了操作 |
| `linear` | 必须恰用一次 | **拒绝** —— 审计记录将会丢失 |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rust 的移动语义为你提供了第一行。而第二行——绝不可被静默丢弃的值——正是透明性日志所需要的，它是一种截然不同的保证。

## 由编译器判定什么是纯函数 {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

计算属性——包括 `Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`Divergent` 和 `FFI`——均**从函数体自动推导**。`pure` 并非编译器轻信的承诺，而是一项由它核验的声明：

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

注意什么情况*不会*被拒绝：`pure fn` 可以对其自身的局部变量赋值。一个向 `let mut acc` 累积结果的循环与由它改写而来的折叠（fold）同样纯净，因为没有任何调用方能观测到该局部变更。计算属性追踪的是可观测的副作用，而非语法上的可变性。

在 Haskell 中，这种分层需要借助 monad transformer 手动拼装。而在 Verum 中，它会被自动推导，且注解会与推导结果相互核验。

## 时间是显式输入，而非隐含环境事实 {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

`using [Clock]` 子句是函数签名的一部分：读者能直观看到函数需要哪些环境能力，而测试无需触碰被测代码即可提供一个固定时钟。

这是作为语言构造而非外部框架的依赖注入。没有容器、没有全局变量、没有反射——而且需求直接体现在类型中。

## 大小也是类型的一部分 {#a-size-is-part-of-the-type}

注册表需要存储摘要（digest）。完整摘要为 32 字节，展示预览为 8 字节，若将两者混用，最终会导致两个软件包共享同一地址的严重缺陷。

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

在需要长摘要的地方传入短摘要会直接引发编译错误，并且编译器会明确指出具体宽度：

```
error<E400>: Type mismatch: expected '32', found '8'
```

不是运行时断言，不是常量上方的注释，也不是代码审查约定。C++ 借助模板能触及这一点，但代价是晦涩的诊断信息；大多数语言则根本做不到。

## 关于设计的断言即一条声明 {#a-claim-about-the-design-is-a-declaration}

`requires` 和 `ensures` 描述的是单个函数的承诺。它们无法描述整个设计层面保证的性质——“重新发布绝不能使软件包版本倒退”是关于两个操作之间*关系*的论断，并不存在某个单一函数可以承载它。

在大多数语言中，这类论断只存在于设计文档中并逐渐过时失真。在这里，它是一条由编译器消解的声明：

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

第二条声明正是注册表在把版本号打包进空间不足的整数时最容易犯错的规则：`1.2.1000` 绝不能反超 `1.3.0`。写成定理后，字段位宽就成了编码方案的一项*已证明*属性，而不是常量旁的一句注释——只要改动 `rank` 中的 `1000`，构建就会立刻中止。

一个绝不会失败的证明什么也证明不了，因此这里给出对照测试。若将上界放宽到 `patch < 2000`，就会允许 `patch = 1500`，命题不再成立，定理随即被拒绝：

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

定理在编译期消解。运行时没有任何东西去执行它们；真正运行的是依赖其所确立性质的普通代码。

## 三级引用，按需逐处选择 {#three-tiers-of-reference-chosen-per-use}

注册表镜像需要分发软件包字节流。每次请求都复制一份既浪费，分发裸指针又是镜像站产生 CVE 漏洞的根源。大多数语言会针对整个程序一刀切地回答这个问题：

- 垃圾回收器 —— 安全，但每次分配都要永远付出代价；
- C —— 零开销，但安全性论证只存在于代码审查约定中；
- Rust —— 零开销且安全，但生命周期必须在每一步都可证明，因此无法证明的结构形态根本无法表达。

Verum 将其变为每次引用各自决策，并附带安全的默认选项：

```verum
type Blob is { name: Text, size: Int };

// Tier 0 —— 无需额外注解，引用带有代际检查
pure fn describe(b: &Blob) -> Text { b.name }

// Tier 1 —— 通过证明移除检查后的同一访问
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| 层级 | 语法 | 开销 | 由谁承担证明责任 |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` 预算 | 运行时 —— 解引用时进行代际比对 |
| 1 | `&checked T` | 0 | 编译器 —— 逃逸分析已证明其安全 |
| 2 | `&unsafe T` | 0 | 开发者，且显式落于源码之中 |

`&checked` 是比 `&T` 更强的断言，而非更弱：编译器无法证明安全的引用**根本无法用这种方式拼写出来**。

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

层级集合也是封闭的——`&totallyfake T` 是语法解析错误，而不会被当作未知修饰符静默忽略。

真正重要的是举证负担的方向。什么都不写得到的就是 Tier 0，因此未经深思的情况默认是安全的；而降级到更低开销的层级则是有意为之、局部可控且对读者显而易见的。

## 这合起来意味着什么 {#what-this-adds-up-to}

上述每一项特性都取代了原本的某种脆弱手段：校验注释、抽样测试、数据库约束、代码审查约定、mocking 框架、全局变量。这正是重点所在——并非语言堆砌了大量特性，而是每一项特性都接管了原本由替代方案勉强应付且做得糟糕的工作。
