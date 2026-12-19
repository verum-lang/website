---
sidebar_position: 5
title: "concurrency（并发形式模型）"
description: "π-演算进程与会话类型——形式化并发基础。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/zh/docs/stdlib/concurrency"
---

# `core.concurrency` — 进程代数与会话类型 {#core-concurrency-process-algebra-session-types}

面向并发计算的形式化模型：**π-演算**（用于进程语义）与**会话类型**（用于结构化协议描述）。编译器内部使用它们进行无死锁分析，用户代码也可以在类型层面推理协议。

| 文件 | 内容说明 |
|---|---|
| `process.vr` | `Process`（π-演算）、`substitute` |
| `session.vr` | `Protocol`（会话类型）、`dual`、`compatible` |

关于运行时并发（线程、任务、通道），请参阅
[`async`](/zh/docs/stdlib/async) 与 [`sync`](/zh/docs/stdlib/sync)。

---

## π-演算 — `process.vr` {#π-calculus-process-vr}

### `Process` 项代数 {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — 惰性进程
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — 并行组合
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — 名称限制
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — 在 x 上发送值 y
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — 在 x 上接收并绑定 z
    | Replicate{ inner: Heap<Process> };                                 // !P      — 无限复制
```

### 智能构造器 {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### 替换 {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // 避免变量捕获的替换
```

### COMM 规则 {#comm-rule}

典型的 π-演算归约规则：

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

直接对应为：对于匹配的通道名称，`proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))`
归约为 `proc_par(P, substitute(Q, "z", "y"))`。

---

## 会话类型 — `session.vr` {#session-types-session-vr}

在类型层面描述通信协议。会话类型是通道承诺遵守的“契约”。

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — 发送 T，然后继续 Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — 接收 T，然后继续 Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 提供选择分支
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 做出选择分支
    | End;                                                  // 协议结束
```

### 智能构造器 {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### 对偶性与兼容性 {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // 当且仅当 b == dual(a) 时兼容
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### 示例 — 先登录再查询协议 {#example-login-then-query-protocol}

```verum
// 客户端视角
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 成功分支
                 recv("ErrorCode", end())));       // 失败分支

// 服务端视角应严格等于 dual(client)：
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

编译器在 `verum_types.session_types` 模块中使用会话类型对 `async` 代码中的通道使用进行类型检查——在编译期检测死锁、遗漏握手以及协议违规。

---

## 为什么形式化模型放在这里 {#why-formal-models-live-here}

π-演算与会话类型属于**语义基础**，而非运行时原语。它们以 Verum 数据类型的形式暴露出来，以便你能够：

- **建模**：在实现并发系统之前对其进行符号化建模。
- **验证**：验证具体实现确实精化了其规范。
- **转换**：在使用不同并发演算（CSP ↔ π-演算 ↔ Actor）的系统之间进行转换。
- **证明性质**：利用项代数与标准的互模拟（bisimulation）策略证明无死锁、关闭后不再使用通道、进展性（progress）等性质。

编译器自身的 `verum_types.session_types` 模块也使用这些数据对 `async` 代码中的**通道使用进行类型检查**——当程序员声明通道协议时，死锁、遗漏握手和协议违规都会在编译期被检出。

## 常见模式 {#common-patterns}

### 带递归的客户端-服务端协议 {#a-client-server-protocol-with-recursion}

```verum
// 回显服务端：接收 Int，发回 Int，循环执行。
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* 尾部 */) };
    // 在没有真正递归原语的情况下，可将重复次数表示为复制，
    // 或表示为展开后的有限前缀。
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 分支：“要么成功要么失败” {#branching-either-succeed-or-fail}

```verum
// 客户端发送凭证，随后服务端提供两个分支：
//   - 成功：发送用户数据并结束
//   - 失败：发送错误码并结束
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` 与 `select` 的区别：

- **`offer(a, b)`** —— “由对方选择；无论对方选哪一个，我都处理”（外部选择）。
- **`select(a, b)`** —— “由我选择；对方负责处理我选的那一个”（内部选择）。

`dual` 会将 `offer` ↔ `select` 互换，以匹配方向的翻转。

### 线性检查 {#linearity-checking}

会话类型编码了**线性性**——每个通道句柄在被消耗前只能使用一次。检查器确保：

- 通道在 `end` 之后不会被再次使用。
- 不会留下未使用的通道（`End` 协议除外）。
- 不会在同一个句柄上发生重复发送或重复接收。

## 与运行时的交互 {#interaction-with-the-runtime}

在运行时，带有会话类型的代码会编译为普通的通道操作——`send`、`recv` 以及对 `Select`/`Offer` 标签的模式匹配。会话类型会被**擦除**；最终剩下的只是一个直接的强类型通道协议，除了普通的（`Sender<T>`, `Receiver<T>`）配对之外没有额外开销。

运行时层请参阅 [`stdlib/async`](/zh/docs/stdlib/async)，日常用法请参阅 [cookbook/channels](/zh/docs/cookbook/channels)。

## 扩展形式 {#extended-forms}

### π-演算归约 {#π-calculus-reductions}

COMM 规则是唯一的结构性归约；结构同余（congruence）对其进行了扩展：

```
P | 0 ≡ P                                (单位元)
P | Q ≡ Q | P                            (交换律)
(P | Q) | R ≡ P | (Q | R)                (结合律)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (作用域外延)
(νx)(νy)P ≡ (νy)(νx)P                    (限制可交换)
!P ≡ P | !P                              (复制展开)
```

这些同余关系属于定义性规则。本模块提供项代数与避免变量捕获的 `substitute`，但不提供归约器或同余判定器。你可以基于 `substitute` 和对 `Process` 的模式匹配来构建这些操作。

### 多方会话类型 {#multi-party-session-types}

两方协议只需使用双方对偶性即可；对于 N 方协议，则需要使用**全局类型**（global types）——它们会投影为每个角色的本地类型。Verum 当前的模型仅支持二元会话类型；多方扩展处于实验阶段（参见 `vcs/specs/L3-extended/multi_party/`）。

## 交叉引用 {#cross-references}

- **[async](/zh/docs/stdlib/async)** —— 通道（`Sender`/`Receiver`）的运行时实现。
- **[sync](/zh/docs/stdlib/sync)** —— 更底层的同步原语。
- **[logic](/zh/docs/stdlib/logic)** —— 线性逻辑，支撑会话类型的元理论（在 Curry–Howard 对应下，会话类型即线性逻辑命题）。
- **[control](/zh/docs/stdlib/control)** —— 定界延续；可用于编码会话协议。
- **[cookbook/channels](/zh/docs/cookbook/channels)** —— 日常通道使用方式。
- **[language/async-concurrency](/zh/docs/language/async-concurrency)** —— 运行时语言表面。
