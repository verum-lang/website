---
sidebar_position: 5
title: "concurrency（並行模型）"
description: "π-演算行程與會談型別——形式化並行基礎。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/concurrency/{process,session} 全面通過，涵蓋 π-演算項、自由名稱、避免捕捉的代換、α-等價、Clone/Eq、會談 Protocol 對偶性、相容性與結構相等性。原生 AOT 一致性將另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/zh-tw/docs/stdlib/concurrency"
---

# `core.concurrency` — 行程代數與會談型別 {#core-concurrency-process-algebra-session-types}

並行計算的形式化模型：**π-演算（π-calculus）**（用於行程語意）與**會談型別（session types）**（用於結構化協定描述）。這兩個模組皆為編譯器 `verum_types::pi_calculus` 與 `verum_types::session_types` 核心的使用者端鏡像，提供代數資料型別，讓您能直接在 Verum 中對並行協定進行建模與推理。

| 檔案 | 內容 |
|---|---|
| `process.vr` | `Process`（π-演算）、智慧建構子、`free_names`、`substitute`、`alpha_eq` |
| `session.vr` | `Protocol`（會談型別）、智慧建構子、`dual`、`compatible`、`protocols_equal` |

如需執行時期並行機制（執行緒、工作、通道），請參閱 [`async`](/zh-tw/docs/stdlib/async) 與 [`sync`](/zh-tw/docs/stdlib/sync)。

## 選擇並行模組 {#choosing-a-concurrency-module}

| 目標 | 模組 | 提供內容 |
|---|---|---|
| 衍生非同步工作、結構化取消、通道、`select` | [`core.async`](./async.md) | `Nursery`、`Future`、`Stream`、有界／無界通道、`select` |
| 作業系統執行緒鎖定、原子操作、屏障、無等待原語 | [`core.sync`](./sync.md) | `Mutex`、`RwLock`、`AtomicInt`、`Once`、`Barrier`、`Condvar` |
| 對 π-演算並行行程進行建模與比較 | `core.concurrency.process` | `Process` AST、`free_names`、避免捕捉的 `substitute`、`alpha_eq` |
| 規格化並驗證雙方通訊協定 | `core.concurrency.session` | 會談 `Protocol` AST、`dual`、`compatible`、結構 `protocols_equal` |

## 快速入門 {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-演算 α-等價會忽略已繫結通道的拼字差異
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. 會談型別對偶性可驗證互補的用戶端／伺服器協定
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-演算 — `process.vr` {#π-calculus-process-vr}

### `Process` 項代數 {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — 靜止行程
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — 並行
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — 名稱限制
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — 於 x 傳送值 y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — 於 x 接收並繫結 z
    | Replicate { inner: Heap<Process> };                                // !P      — 無限複製
```

`Process` 實作了 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`。請注意，`PartialEq` / `Eq` 檢查的是**結構（語法）**相等性：`(νx) P` 與 `(νy) P[x:=y]` 在 `==` 下會比較為不相等。若需檢查 α-等價，請使用 `alpha_eq`。

### 智慧建構子 {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### 自由名稱、代換與 α-等價 {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // 避免捕捉的代換
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // de Bruijn 層級 α-等價
```

- `free_names` 會收集所有出現在外圍 `Restrict` 或 `Recv` 繫結詞作用域之外的通道、訊息或物件名稱。
- `substitute` 會將自由出現的 `from` 替換為 `to`，並對任何可能會捕捉 `to` 的繫結詞（`Restrict` 或 `Recv`）進行 α-重新命名。
- `alpha_eq` 透過以 de Bruijn 層級並行走訪兩棵樹，在一致重新命名已繫結名稱的意義下比較兩個行程。

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // 結構 Eq 會依字面比對繫結詞拼字
```

### COMM 規則 {#comm-rule}

典型的 π-演算歸約規則：

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

可直接翻譯為：當通道名稱相符時，`proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))` 會歸約為 `proc_par(p, substitute(q, "z", "y"))`。

---

## 會談型別 — `session.vr` {#session-types-session-vr}

在型別層級描述通訊協定。會談型別是通道端點承諾遵守的契約。

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — 傳送 T，接著執行 Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — 接收 T，接著執行 Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 提供選擇
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 做出選擇
    | End;                                                    // 協定結束
```

`Protocol` 實作了 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`。

### 智慧建構子 {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### 對偶性與相容性 {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv、offer ↔ select、end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // 若且唯若 protocols_equal(dual(a), b) 時相容
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### 範例 — 先登入後查詢協定 {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// 用戶端視角
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 成功分支
                 recv("ErrorCode", end())));       // 失敗分支

// 伺服器端視角為 dual(client)：
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

編譯器的 `verum_types::session_types` 模組使用這套會談型別代數來分析通道協定，於靜態時期攔截死結、遺漏的握手與協定不符。

---

## 為何形式化模型位於此處 {#why-formal-models-live-here}

π-演算與會談型別是**語意基礎**，而非執行時期原語。將它們公開為 Verum 資料型別，讓您可以：

- 在實作之前，以符號方式對並行系統進行**建模**。
- **驗證**具體實作是否精化（refines）其規格。
- 在使用不同並行演算的系統之間進行**轉譯**（CSP ↔ π-演算 ↔ 演員模型）。
- 利用項代數與標準互模擬（bisimulation）技術**證明性質**（無死結、關閉後不再使用通道、推進性）。

## 常見模式 {#common-patterns}

### 有限展開的用戶端-伺服器協定 {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// 回應伺服器（echo server）的有限展開前綴：接收 Int、回傳 Int、重複。
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 分支：「成功或失敗」 {#branching-either-succeed-or-fail}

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

`offer` 與 `select` 的差異：

- **`offer(a, b)`**（`S₁ ⊕ S₂`）——「向對方提供選擇；對方選哪個分支，我就處理哪個分支」（外部選擇）。
- **`select(a, b)`**（`S₁ & S₂`）——「由我選擇分支；我選哪個，對方就處理哪個」（內部選擇）。

`dual` 會互換 `offer` ↔ `select` 與 `send` ↔ `recv` 以配合方向反轉，且滿足 `dual(dual(p)) == p`。

### 線性檢查 {#linearity-checking}

會談型別編碼了**線性性（linearity）**——在推進至接續協定之前，每個通道控制代碼（handle）在每一步驟皆恰好使用一次：

- 進入 `End` 後不得再使用通道。
- 當尚有後續步驟時，不得留下未使用的通道。
- 單一步驟控制代碼上不得重複傳送或重複接收。

## 與執行時期的互動 {#interaction-with-the-runtime}

在執行時期，具會談型別的程式碼會編譯為一般的通道操作——`send`、`recv` 與對 `Select`/`Offer` 標籤進行比對。會談型別本身會被**抹除**；留下的是一組具型別的通道協定，除了一般的（`Sender<T>`、`Receiver<T>`）配對之外沒有任何額外開銷。

執行時期層請參閱 [`stdlib/async`](/zh-tw/docs/stdlib/async)，日常使用方式請參閱 [cookbook/channels](/zh-tw/docs/cookbook/channels)。

## 擴展形式 {#extended-forms}

### π-演算同餘關係 {#π-calculus-congruences}

COMM 規則是核心結構歸約；標準結構同餘關係進一步擴展了它：

```
P | 0 ≡ P                                (單位元)
P | Q ≡ Q | P                            (交換律)
(P | Q) | R ≡ P | (Q | R)                (結合律)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (作用域擴張)
(νx)(νy)P ≡ (νy)(νx)P                    (限制可交換)
!P ≡ P | !P                              (複製展開)
```

這些同餘關係皆為定義性質。`core.concurrency.process` 提供了項代數、`free_names`、避免捕捉的 `substitute` 以及 `alpha_eq`；您可以藉由對 `Process` 進行模式比對，在這些原語之上建構歸約器或同餘檢查。

### 二方與多方會談型別 {#binary-vs-multi-party-session-types}

`core.concurrency.session` 建模的是**二方（binary）**會談型別，其中單方對偶性（`dual`）決定了相容性。多方（N 方）協定則是透過將全域協定規格投影（project）至各角色的區域會談型別來處理。

## 狀態 {#status}

| 檔案 | 狀態 | 一致性測試套件 |
|---|---|---|
| `mod.vr` | **partial** | —（傘狀重新匯出） |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## 交叉參考 {#cross-references}

- **[async](/zh-tw/docs/stdlib/async)** — 通道（`Sender`/`Receiver`）的執行時期實作。
- **[sync](/zh-tw/docs/stdlib/sync)** — 較底層的同步原語。
- **[logic](/zh-tw/docs/stdlib/logic)** — 線性邏輯，即會談型別背後的後設理論（在 Curry–Howard 對應下，會談型別對應至線性邏輯命題）。
- **[control](/zh-tw/docs/stdlib/control)** — 定界延續；可用於編碼會談協定。
- **[cookbook/channels](/zh-tw/docs/cookbook/channels)** — 通道的日常用法。
- **[language/async-concurrency](/zh-tw/docs/language/async-concurrency)** — 執行時期語言介面。
