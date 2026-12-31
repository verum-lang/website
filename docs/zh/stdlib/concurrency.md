---
sidebar_position: 5
title: "concurrency（并发形式模型）"
description: "π-演算进程与会话类型——形式化并发基础。"
status: partial
status_detail: "解释器一致性测试已在 core-tests/concurrency/{process,session} 全面通过，涵盖 π-演算项、自由名、避免变量捕获的替换、α-等价、Clone/Eq、会话 Protocol 对偶性、兼容性及结构相等性。原生 AOT 对等性将另行跟踪。"
locale: "zh"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/zh/docs/stdlib/concurrency"
---

# `core.concurrency` — 进程代数与会话类型 {#core-concurrency-process-algebra-session-types}

面向并发计算的形式化模型：**π-演算**（用于进程语义）与**会话类型**（用于结构化协议描述）。这两个模块都是编译器 `verum_types::pi_calculus` 与 `verum_types::session_types` 核心面向用户的镜像，为你提供代数数据类型，让你能够直接在 Verum 中对并发协议进行建模与推理。

| 文件 | 内容说明 |
|---|---|
| `process.vr` | `Process`（π-演算）、智能构造器、`free_names`、`substitute`、`alpha_eq` |
| `session.vr` | `Protocol`（会话类型）、智能构造器、`dual`、`compatible`、`protocols_equal` |

关于运行时并发（线程、任务、通道），请参阅
[`async`](/zh/docs/stdlib/async) 与 [`sync`](/zh/docs/stdlib/sync)。

## 选择并发模块 {#choosing-a-concurrency-module}

| 目标 | 模块 | 提供的能力 |
|---|---|---|
| 派生异步任务、结构化取消、通道、`select` | [`core.async`](./async.md) | `Nursery`、`Future`、`Stream`、有界/无界通道、`select` |
| 操作系统线程锁、原子操作、屏障、无等待原语 | [`core.sync`](./sync.md) | `Mutex`、`RwLock`、`AtomicInt`、`Once`、`Barrier`、`Condvar` |
| 对 π-演算并发进程进行建模与比较 | `core.concurrency.process` | `Process` AST、`free_names`、避免变量捕获的 `substitute`、`alpha_eq` |
| 规范并验证两方通信协议 | `core.concurrency.session` | 会话 `Protocol` AST、`dual`、`compatible`、结构化 `protocols_equal` |

## 快速开始 {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-演算 α-等价会忽略绑定通道的名称拼写
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. 会话类型对偶性用于验证互补的客户端/服务端协议
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-演算 — `process.vr` {#π-calculus-process-vr}

### `Process` 项代数 {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — 惰性进程
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — 并行组合
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — 名称限制
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — 在 x 上发送值 y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — 在 x 上接收并绑定 z
    | Replicate { inner: Heap<Process> };                                // !P      — 无限复制
```

`Process` 实现了 `PartialEq`、`Eq`、`Clone`、`Display` 和 `Debug`。注意 `PartialEq` / `Eq` 检查的是**结构（语法）**相等性：在 `==` 下，`(νx) P` 与 `(νy) P[x:=y]` 会被判定为不相等。如需判定 α-等价，请使用 `alpha_eq`。

### 智能构造器 {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### 自由名、替换与 α-等价 {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // 避免变量捕获的替换
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // de Bruijn 层级 α-等价
```

- `free_names` 收集在任何外层 `Restrict` 或 `Recv` 绑定器作用域之外出现的所有通道、消息或对象名称。
- `substitute` 将 `from` 的所有自由出现替换为 `to`，并对任何否则会捕获 `to` 的绑定器（`Restrict` 或 `Recv`）执行 α-重命名。
- `alpha_eq` 借助 de Bruijn 层级并行遍历两棵树，在一致重命名绑定名称的意义下比较两个进程。

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // 结构相等 Eq 按字面拼写比较绑定器名称
```

### COMM 规则 {#comm-rule}

典型的 π-演算归约规则：

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

直接对应为：对于匹配的通道名称，`proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
归约为 `proc_par(p, substitute(q, "z", "y"))`。

---

## 会话类型 — `session.vr` {#session-types-session-vr}

在类型层面描述通信协议。会话类型是通道端点承诺遵守的契约。

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — 发送 T，然后继续 Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — 接收 T，然后继续 Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 提供选择分支
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 做出选择分支
    | End;                                                    // 协议结束
```

`Protocol` 实现了 `PartialEq`、`Eq`、`Clone`、`Display` 和 `Debug`。

### 智能构造器 {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### 对偶性与兼容性 {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // 当且仅当 protocols_equal(dual(a), b) 时兼容
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### 示例 — 先登录再查询协议 {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// 客户端视角
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 成功分支
                 recv("ErrorCode", end())));       // 失败分支

// 服务端视角即 dual(client)：
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

编译器的 `verum_types::session_types` 模块使用这套会话类型代数来分析通道协议——在静态阶段捕获死锁、遗漏握手和协议不匹配。

---

## 为什么形式化模型放在这里 {#why-formal-models-live-here}

π-演算与会话类型属于**语义基础**，而非运行时原语。它们以 Verum 数据类型的形式暴露出来，以便你能够：

- **建模**：在实现并发系统之前对其进行符号化建模。
- **验证**：验证具体实现确实精化了其规范。
- **转换**：在使用不同并发演算（CSP ↔ π-演算 ↔ Actor）的系统之间进行转换。
- **证明性质**：利用项代数与标准的互模拟（bisimulation）技术证明无死锁、关闭后不再使用通道、进展性（progress）等性质。

## 常见模式 {#common-patterns}

### 有限展开的客户端-服务端协议 {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// 回显服务端的有限展开前缀：接收 Int，发回 Int，重复执行。
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 分支：“要么成功要么失败” {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` 与 `select` 的区别：

- **`offer(a, b)`**（`S₁ ⊕ S₂`）—— “向对方提供选择；无论对方选哪一个分支，我都处理”（外部选择）。
- **`select(a, b)`**（`S₁ & S₂`）—— “由我选择分支；对方负责处理我选的那一个”（内部选择）。

`dual` 会将 `offer` ↔ `select` 与 `send` ↔ `recv` 互换以匹配方向翻转，且满足 `dual(dual(p)) == p`。

### 线性检查 {#linearity-checking}

会话类型编码了**线性性**——在推进到后续协议之前，每个通道句柄在每一步都必须恰好使用一次：

- 通道在 `End` 之后不会被再次使用。
- 尚有未完成步骤时，不会留下未使用的通道。
- 不会在单一步骤的句柄上发生重复发送或重复接收。

## 与运行时的交互 {#interaction-with-the-runtime}

在运行时，带有会话类型的代码会编译为普通的通道操作——`send`、`recv` 以及对 `Select`/`Offer` 标签的模式匹配。会话类型会被**擦除**；最终剩下的只是一个强类型通道协议，除了普通的（`Sender<T>`, `Receiver<T>`）配对之外没有任何额外开销。

运行时层请参阅 [`stdlib/async`](/zh/docs/stdlib/async)，日常用法请参阅 [cookbook/channels](/zh/docs/cookbook/channels)。

## 扩展形式 {#extended-forms}

### π-演算结构同余 {#π-calculus-congruences}

COMM 规则是核心结构归约；标准结构同余（congruence）对其进行了扩展：

```
P | 0 ≡ P                                (单位元)
P | Q ≡ Q | P                            (交换律)
(P | Q) | R ≡ P | (Q | R)                (结合律)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (作用域外延)
(νx)(νy)P ≡ (νy)(νx)P                    (限制可交换)
!P ≡ P | !P                              (复制展开)
```

这些同余关系属于定义性规则。`core.concurrency.process` 提供了项代数、`free_names`、避免变量捕获的 `substitute` 以及 `alpha_eq`；你可以通过对 `Process` 进行模式匹配，在这些原语之上构建归约器或同余检查器。

### 二元会话类型与多方会话类型 {#binary-vs-multi-party-session-types}

`core.concurrency.session` 建模的是**二元**（两方）会话类型，由单方对偶性（`dual`）决定兼容性。多方（N 方）协议则通过将全局协议规范投影为各角色的本地会话类型来处理。

## 状态 {#status}

| 文件 | 状态 | 一致性套件 |
|---|---|---|
| `mod.vr` | **partial** | —（伞形重导出） |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## 交叉引用 {#cross-references}

- **[async](/zh/docs/stdlib/async)** —— 通道（`Sender`/`Receiver`）的运行时实现。
- **[sync](/zh/docs/stdlib/sync)** —— 更底层的同步原语。
- **[logic](/zh/docs/stdlib/logic)** —— 线性逻辑，支撑会话类型的元理论（在 Curry–Howard 对应下，会话类型即线性逻辑命题）。
- **[control](/zh/docs/stdlib/control)** —— 定界延续；可用于编码会话协议。
- **[cookbook/channels](/zh/docs/cookbook/channels)** —— 日常通道使用方式。
- **[language/async-concurrency](/zh/docs/language/async-concurrency)** —— 运行时语言表面。
