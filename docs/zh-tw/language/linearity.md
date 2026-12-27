---
sidebar_position: 8
title: "線性與仿射型別"
description: "型別層級的恰一次與至多一次資源，於編譯期強制執行且零執行期成本。"
locale: "zh-tw"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/zh-tw/docs/language/linearity"
---

# 線性度 — 線性與仿射型別 {#linearity-linear-and-affine-types}

> **TL;DR.** *線性（linear）*值必須被消耗**恰一次**。*仿射（affine）*值可被消耗**至多一次**。一般值則是**無限制的（unrestricted）**（使用零次或多次）。線性度是編譯期屬性——它在執行期會完全消失。

```verum
type affine FileHandle is { fd: Int };   // 可被捨棄（drop），不可複製
type linear Promise<T> is { pending: Shared<Cell<T>> }; // 必須被解析
type Point is { x: Int, y: Int };        // 一般型別 — 可自由複製與捨棄
```

:::caution{title="資源清理"}
資源修飾詞限制了一個值可以被如何使用；它們本身並不保證其解構子（destructor）會在每條執行路徑上正確執行。直譯器與原生 AOT 皆支援具所有權的仿射與線性元組解構（`let (key, value) = entry;`，包含部分模式 `(key, _)`），且直譯器支援將已解析的仿射區域變數轉移至記錄與變體中。泛型呼叫、池所有權（pool ownership），以及原生程式中的一般自動解構目前仍未完整。在依賴作用域結束來關閉控制代碼或釋放鎖之前，請先確認相關 API 的清理契約。請參閱[實作狀態](#implementation-status)。
:::

## 快速開始 {#quick-start}

宣告一個 `affine` 資源（在作用域結束時安全捨棄），並搭配一個必須由 `redeem` 恰消耗一次的 `linear` 資源（`OneTimeTicket`）：

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## 為什麼需要線性度？ {#why-linearity}

大多數型別系統追蹤的是值是**什麼**。線性度增加了一個正交的問題：你可以使用它**幾次**。當一個值代表某種*資源*時，這正是你需要問的問題：

| 資源 | 沒有線性度時的問題 | 預期的資源契約 |
|---|---|---|
| 檔案控制代碼 | 重複關閉 / 洩漏 | 關閉操作**恰執行一次**（線性）或**至多一次**（仿射） |
| 鎖定守衛 | 解鎖兩次 / 從未解鎖 | `MutexGuard` 無法逃逸出取得鎖的區域 |
| 網路連線 | Socket 洩漏 | 每個 `Connection` 必定以 `.close()` 結尾 — 於靜態時期保證 |
| 資料庫交易 | 不小心重複提交 | `Tx` 由 `commit()` 或 `rollback()` 消耗，絕不會兩者皆執行 |
| 密碼學 Nonce | Nonce 重複使用 | `Nonce` 為線性型別 — 重複使用即構成型別錯誤 |
| 實體權能（Physical capability） | 意外複製 | `AdminToken` 每次操作僅使用一次 |
| GPU 緩衝區 | 解除映射後釋放（Free-after-unmap） | 映射消耗緩衝區，解除映射將其還原 |
| 一次性傳送端 | 傳送兩次 | `oneshot.Sender<T>` 移入 `.send(v)` 後隨即消失 |

Verum 的答案——靈感來自**亞結構型別理論（substructural type theory）**（Girard、Wadler）與 **Linear Haskell**——是在型別定義上提供一等屬性。編譯器會拒絕讓你複製或捨棄不該被複製或捨棄的值。

### 與其他方案的比較 {#compared-with-alternatives}

| 方法 | 限制 | Verum |
|---|---|---|
| Rust 移動/借用 | 線性度是隱式的 — 每個非 `Copy` 型別都是仿射型別，無法禁止捨棄（drop）。`Drop` trait 會在作用域結束時執行。 | 明確的 `linear` 強制要求消耗；`affine` 則對應 Rust 的預設行為。 |
| C++ `unique_ptr` | 不允許複製，但編譯器自動插入解構子意味著你**總是**會 drop — 沒有「必須被消耗」的檢查。 | `linear` 靜態證明資源確實被消耗。 |
| Haskell `LinearTypes` | 線性度標註在箭頭上（`a %1 -> b`），而非型別上。傳遞起來很繁瑣。 | 線性度標註在**型別**上 — 會透過記錄與變體自動傳播。 |
| 對話型別（Session types，例如 `session-haskell`） | 獨立的 DSL，難以與一般程式碼混用。 | 對話型別直接成為一般的線性值 — 單一統一模型。 |
| 執行期資源管理器 | 重複關閉要到執行期才會被抓到，甚至根本抓不到。 | 在程式執行前即由型別檢查器攔截。 |

## 三種資源種類 {#the-three-resource-kinds}

Verum 中的每個型別都擁有一個**資源種類（resource kind）**——由編譯器從型別定義推導出的分類。

```
ResourceKind = Copy      // 無限制使用
             | Affine    // 至多一次
             | Linear    // 恰一次
```

規則：

- 一般型別具有**無限制（unrestricted）**的使用權。針對 `T: Copy` 約束邊界，檢查器會根據儲存的欄位與變體 payload 來驗證標準的 `Copy` 實作。不可變參考可以被複製。獨佔參考以及仿射或線性 payload 則會被拒絕。型別為 `T` 的泛型欄位需要 `T: Copy` 的證據。當 `Drop` 特化的型別引數排除了所有被 `Copy` 涵蓋的情況時，兩者可以並存。
- 若型別宣告為 `affine` **或**其任何欄位為 Affine，則該型別為 **Affine**。
- 若型別宣告為 `linear` **或**其任何欄位為 Linear，則該型別為 **Linear**。

這就是*傳染規則（contagion rule）*：結構性容器會**繼承**其任何 payload 中最嚴格的資源紀律。正是這條規則讓線性度無須額外標註即可自由組合。

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile 自動成為 Affine — 因為 Some 的 payload 是 Affine
```

## 語法 {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

雖然 Verum 僅將 `let`、`fn` 與 `is` 指定為其核心詞彙關鍵字，但 `linear` 與 `affine` 兩者在詞法分析器中皆為保留語彙基元，在變數繫結位置會遭到拒絕（`E071`）。

### 語法範例 {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// 帶有線性感知內容的泛型
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> 會因傳染規則自動成為 Linear。
```

## 第一個範例 — 不可未關閉的檔案 {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f 已被移動（moved）進此呼叫中；它已被消耗。
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

使用方式：

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // 借用，不會消耗
    close(f);                    // 恰好在此處消耗
    // close(f); // ERROR: f has already been consumed
}
```

如果你忘了呼叫 `close(f)`，`f` 只會被*捨棄（dropped）*——這是 `affine` 所允許的。如果你想讓關閉檔案成為**強制性**的要求，請將它宣告為 `linear`：

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // 作用域結束時發生錯誤：f 是線性值且尚未被消耗
}
```

同一段程式現在會拒絕編譯，直到你在每一條控制流程路徑上都呼叫了 `close(f)` 為止。

## 移動、借用與消耗 {#moving-borrowing-consuming}

任何值都存在三種操作；線性度會改變其中哪些操作是被允許的。

| 操作 | Copy | Affine | Linear |
|---|---|---|---|
| 隱式複製 `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| 移動 `let b = a; use(b)` | ✓ | ✓ | ✓ |
| 捨棄（作用域結束時無消耗者） | ✓ | ✓ | ✗ |
| 借用 `&a` / `&mut a` | ✓ | ✓ | ✓ |
| 不帶繫結的模式匹配 | ✓ | ✓ | ✗ |

無論線性度為何，借用**永遠**是被允許的。參考永遠不會消耗其目標：

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` 接收一個共享參考；在呼叫傳回後，呼叫端依然擁有該線性連線。

## 透過模式匹配消耗 {#consuming-by-pattern-matching}

解構一個線性記錄會消耗它，並分別產生各個欄位，每個欄位各自帶有自己的資源種類：

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o 已被消耗；slot 為 Linear
    slot.take().unwrap()         // slot 在此被消耗
}
```

對於線性*變體*型別，`match` 的每一個分支都必須消耗該 payload：

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // 消耗 sock
    Live(conn)      => conn.shutdown(),  // 消耗 conn
    Closed          => {},                // 沒有需要消耗的項目
}
```

編譯器會驗證**每一個**分支都妥善處理了 payload。若有任何分支未消耗 payload 就結束，會產生型別錯誤（針對 linear）或警告（針對 affine + `@must_use`）。

## 分裂線性值 {#splitting-a-linear-value}

有時一個線性值需要一分為二，例如將一條全雙工連線拆分為讀取端與寫入端：

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

傳回的兩半皆會繼承線性度，因此呼叫端仍然必須分別消耗它們。

解構具名且具所有權的仿射或線性元組（`let (key, value) = entry;`，包含部分模式如 `let (key, _) = entry;` 與透明型別別名）會直接轉移每個已繫結成員的所有權而不進行複製，並在作用域結束時同時針對 Tier 0 與 Tier 1 AOT 退休（retire）被略過的成員。從已解參考的借用中移出仿射或線性成員，或透過未經授權的欄位移動來移出，則依然會被拒絕。

## 借用線性值 {#borrowing-a-linear-value}

線性度**不會**破壞參考機制。指向線性 `T` 的 `&T` 或 `&mut T` 在其生命週期內依然是可以自由複製的借用：

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db 依然存活且為線性；必須在下方消耗
    db.close();
}
```

經驗法則：**線性度管轄所有權，參考管轄生命週期。** 兩者正交組合，而 CBGR（基於權能與世代的參考系統）則在無需 GC 的情況下確保生命週期側的安全性。

## 線性函式箭頭 {#linear-function-arrows}

Verum 採用型別層級的線性度，而非箭頭層級。但有一種情況下箭頭會很重要：**高階消耗者**。一個消耗線性引數的閉包本身不能被複製，否則其單一引數就會被消耗兩次。編譯器會自動推導出這一點：

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// 若傳入的閉包將線性值移入其捕獲環境中，它就會被視為線性捕獲（linear-capturing）。
```

你很少需要刻意去思考這件事；閉包捕獲規則會自動推導出正確的種類。

## 線性度與非同步 {#linearity-and-async}

接收線性參數的 `async fn` 會在被呼叫時消耗該參數一次。衍生一個捕獲線性資料的工作（task），會產生一個無法被多次 `await` 或複製的工作控制代碼：

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // 錯誤：task 捕獲了線性資料且已被 await 過
}
```

捕獲了線性資料的工作或 `Future<T>` 會繼承線性度，並且必須被消耗一次。

## 設計模式：經典線性 API {#patterns-canonical-linear-apis}

### 透過線性 self 參數實作型別狀態 {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

每一次狀態轉換都會**消耗**舊狀態並**產生**新狀態。編譯器會證明你永遠不可能對已關閉的連線傳送資料，也不可能關閉兩次。

### 具備編譯期完整性的建構器 {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

只有在呼叫過 `.host(..)` 與 `.auth(..)` 之後才能呼叫 `.build()`。中間的建構器皆為線性型別，因此你無法在中途將它們捨棄。

### 一次性通道 {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // 消耗 Sender，無法傳送兩次
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### 權能權杖 {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n 已被消耗；不可能重複使用
    ...
}
```

Nonce 重複使用——密碼學中最經典的失誤陷阱——直接變成了一個*型別錯誤*。不需要執行期檢查，也不必依賴程式碼審查的紀律。

## 與其他特性的互動 {#interaction-with-other-features}

### 與精化型別結合 {#with-refinement-types}

線性度與精化是正交的。你可以擁有一個帶有精化條件的線性型別：

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

精化條件由 SMT 檢查；線性度則由資源追蹤器檢查。兩者互不取代。

### 與上下文系統結合 {#with-context-system}

穿越上下文邊界的線性值依然保持線性：

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx 由 action 消耗，或 action 發生錯誤
}
```

### 與 CBGR（三層參考）結合 {#with-cbgr-three-tier-references}

無論哪個層級，參考都不會消耗其目標：

| 參考 | 與線性 `T` 的互動 |
|---|---|
| `&T` | 借用線性 `T` 而不消耗它。生命週期由 CBGR（基於權能與世代的參考）管理。 |
| `&mut T` | 獨佔借用；借用結束後呼叫端重新取回所有權。 |
| `&checked T` | 語意相同；具編譯期生命週期證明。 |
| `&unsafe T` | 呼叫端必須手動註明為何該借用不會違反線性度。 |

### 與餘模式結合 {#with-copatterns}

若消費者以線性方式驅動 `cofix` 串流，該串流就能產生線性值。這正是 `async` 產生器保留一次性（one-shot）語意的方式。

## 常見陷阱 {#common-pitfalls}

### 「因為每個分支都會移動值，所以我沒辦法使用 `match`」 {#i-can-t-use-match-because-every-arm-moves-the-value}

這正是它的設計目的。如果每個分支都將線性值移出，編譯器就會滿意。如果某些分支沒有消耗它，你就會收到錯誤——而那正是一個真實的 bug：該路徑上發生了資源洩漏。

### 「我需要在工作之間共享一個線性值」 {#i-need-to-share-a-linear-value-between-tasks}

你做不到——那會違反單次消耗原則。請將它包裝進 `Shared<Cell<T>>`，或透過通道將它傳遞給消費者工作。「共享所有權」與「線性度」本身互相矛盾；線性值恰屬於單一消費者。

### 「我想要線性型別，但我的欄位是 `Int`，它是 Copy」 {#i-want-linear-but-my-field-is-int-which-is-copy}

線性度是**向上**傳播，而不是**向下**傳播。線性記錄可以包含 Copy 欄位；透過模式匹配讀取這些欄位會消耗該記錄並釋出其中的基本型別值，之後這些基本型別值即可自由使用。

### 「在 Rust 中 Drop 會幫我執行解構子，為什麼 Verum 不一樣？」 {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Verum 的 `linear` 刻意禁止這項便利性，因為**無聲的捨棄會隱藏 bug**。如果你希望在作用域結束時自動清理，請改用 `affine` 加上 `@must_use` 屬性——編譯器會警告你，但不會阻止你。

### 「我忘了在 `if` 的其中一個分支中消耗」 {#i-forgot-to-consume-in-one-branch-of-an-if}

資源檢查器要求線性值必須沿著**每一條**可達到的控制流程路徑被消耗。若其中一個分支消耗了 `tx`（例如 `tx.commit()`），而另一個分支沒有消耗就繼續往下執行，編譯器會拒絕該函式。請在每個分支都消耗 `tx`（`tx.commit()` 或 `tx.rollback()`），或將消耗的呼叫移至 `if` 運算式之後。

## 線性度與泛型 {#linearity-and-generics}

無論 `T` 的資源種類為何，對 `T: Any` 進行泛型化都是允許的，但編譯器會傳播種類約束：

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

若以線性的 `T` 呼叫，引數 `v` 必須恰流向單一使用處——在此例中即流向 `Some(v)`，這算作一次使用。泛型程式碼本身不在意這點；具體具現化才會檢查。

若要明確要求某個種類，請使用**線性度約束邊界（linearity bound）**：

```verum
fn drop_silently<T: Affine>(_: T) {}
// 僅在 T 為 Copy 或 Affine 時可呼叫，絕不可為 Linear
```

需要對未知參數進行隱式複製的函式可以要求 `T: Copy`。呼叫端必須提供相符的宣告。

已編譯的宣告介面會將原始碼參數與回傳型別與被抹除的呼叫慣例分開保留。因此，建構子結果與可呼叫約束邊界在經過序列化、連結與特化之後，依然能夠提供泛型所有權見證。缺少宣告證據的項目則維持未知狀態；被抹除的回傳型別或純文字型別提示無法授權所有權轉移。這項中繼資料保留本身並不代表已具備完整的泛型清理或原生解構子覆蓋率。

## 線性度與協定 {#linearity-and-protocols}

協定方法可以接收 `self`、`&self` 或 `&mut self`。在線性型別上，`fn(self)` 會**消耗**接收者：

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // 消耗
    fn size(&self) -> Int { fs_size(self.fd) } // 借用
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

希望讓線性型別也能實作的協定，必須謹慎宣告接收者型態——否則實作者將無法提供該方法。

## 實作狀態 {#implementation-status}

| 特性 | 狀態 | 備註 |
|---|---|---|
| `linear` / `affine` type_def | **穩定（Stable）** | 於型別層級宣告 |
| 資源種類追蹤 | **穩定（Stable）** | 三種種類：Copy / Affine / Linear |
| 傳染規則（欄位驅動種類） | **穩定（Stable）** | 記錄會繼承最嚴格欄位的種類 |
| 線性 `self` 的單次消耗檢查 | **穩定（Stable）** | 於型別推導階段強制執行 |
| 跨 `if`/`match` 分支的捨棄檢查 | **趨於成熟（Maturing）** | 每個分支必須以等價方式消耗 / 移動 |
| 跨迴圈的捨棄檢查 | **實驗性（Experimental）** | 已由線性度測試套件涵蓋 |
| 泛型中的 `Linear` / `Affine` 種類約束邊界 | **實驗性（Experimental）** | 解析器已支援，推導僅部分完成 |
| 仿射與線性元組解構 | **已支援（Supported）** | 支援具名具所有權的區域變數、參數、部分模式 `(k, _)`，以及跨 Tier 0 與 Tier 1 AOT 的透明別名 |
| 轉移至記錄與變體中的仿射轉移 | 部分支援（Partial） | 支援直譯器中已解析的區域宣告；泛型所有權仍未完整 |
| 自動原生解構 | 未完成（Incomplete） | 資源修飾詞並不保證原生解構子會執行 |
| 線性度多型箭頭 | 不支援（Not supported） | — |

一致性測試夾具位於 `vcs/specs/L0-critical/memory-safety/`（包含 `cbgr-analysis/linear_types.vr` 與 `linear_unconsumed_on_one_branch.vr`）。編譯期使用檢查與執行期清理是兩項獨立的要求；通過其中一項並不代表另一項也成立。

## 常見問題 {#faq}

**`&T` 會繼承線性度嗎？** 不會。參考永遠是無限制的；只有底層的所有者會被追蹤。

**我可以為線性型別實作 `Clone` 嗎？** 可以。明確的 `clone` 可以建構一個全新的資源，並由它自行承擔消耗義務。若對同一個線性儲存空間宣告標準 `Copy` 標記，則會觸發 E405。

**線性度會影響執行期效能嗎？** 不會。它是一項編譯期紀律。產生的程式碼與程式設計師手寫資源管理時完全相同。

**`Shared<T>` 與 `Heap<T>` 的情況如何？** `Shared<T>` 採用參考計數，因此可被複製，無法直接包裝線性 payload。`Heap<T>` 是獨佔所有權的盒裝指標（owning box），可自由承載線性 payload。

**與 Rust 的所有權有什麼不同？** Rust 的非 `Copy` 型別本身就已經是仿射的——僅能移動、可被捨棄。Verum 額外加入了必須被消耗的**線性（linear）**層級，並讓這兩個層級都成為型別上的一等宣告。

**可以混用線性與非線性欄位嗎？** 可以。記錄的種類取其所有欄位中最嚴格者。透過模式匹配讀取非線性欄位時會消耗該記錄。

## 延伸閱讀 {#see-also}

- [參考與 CBGR](./references.md) — 借用如何與線性度互動。
- [記憶體模型](./memory-model.md) — Verum 中的移動/複製/捨棄語意。
- [型別狀態實戰指南](../cookbook/shape-safe.md) — 完整的型別狀態範例。
- [上下文系統](./context-system.md) — 對線性度友善的依賴注入。
