---
sidebar_position: 31
title: 解構
description: "在 let、指派與參數中的元組、陣列、記錄及巢狀解構。"
locale: "zh-tw"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/zh-tw/docs/language/destructuring"
---

# 解構 {#destructuring}

Verum 允許在 `let` 繫結、指派、複合指派以及函式參數的左側使用模式。本頁為完整的語法與語意參考；關於模式形式本身，請參閱[模式](/zh-tw/docs/language/patterns)。

其共同原則是：凡是可使用繫結名稱的地方，皆可使用結構化模式。

## 快速開始 {#quick-start}

在單一獨立程式中解構元組、使用 `..` 的固定大小陣列、`let ... else` 變體以及具名記錄：

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## `let` 解構 {#destructuring-let}

### 元組 {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// 忽略成員：
let (first, _, _, fourth) = four_tuple();

// 單元素元組必須加上結尾逗號：
let (a,) = (5,);
```

對具名的擁有權仿射（affine）或線性（linear）元組進行解構（包含函式參數、例如 `let (key, _) = entry;` 等部分模式，以及透明型別別名），會直接轉移每個已繫結成分的所有權而不進行複製（clone），同時於 Tier 0 與 Tier 1 AOT 中在作用域結束時釋放被跳過的成分：

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // 移動 `first`；釋放被跳過的第二個元素
    first
}
```

無限制元組（unrestricted tuples）則繼續正常複製；嘗試透過解參考的借用移出仿射或線性元素將會遭到拒絕。

### 陣列與切片 {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // 捨棄其餘部分
let [.., last] = list;                      // 僅取最後一個元素
let [a, b, .., y, z] = list;                // 前綴與後綴

// 精確大小——由標註宣告長度：
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="長度檢查與初始化"}
**長度會受到檢查。** 若模式長度與 `[T; N]` 不符，會產生 `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`。

固定大小的陣列標註會保留初始化器，包含函式呼叫所回傳的值。

切片模式屬於**下界**限制，因此只有超過長度才會發生錯誤：針對 `[Int; 3]` 使用 `[first, ..]`、`[.., last]` 與 `[a, .., z]` 皆合法，而 `[a, b, c, d, ..]` 則會觸發 `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`。
:::

`..` 在每個模式中最多可出現**一次**。`..tail` 會繫結剩餘的切片；單獨的 `..` 則予以捨棄。

### 記錄 {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // 繫結同名欄位
let Point { x, y, .. } = origin();           // 取出兩個欄位，捨棄 z
let Point { x: px, y: py, .. } = origin();   // 繫結時重新命名
```

記錄解構必須指定型別路徑：

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### 變體 {#variants}

變體解構結合了記錄與元組形式。由於多變體和型別屬於**可反駁（refutable）**型別，單純的 `let` 會遭到拒絕——請使用 `let ... else`、`if let` 或 `match`：

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // 可反駁元組變體

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

單純的 `let` 僅適用於不可反駁的單一變體型別。

## 解構指派 {#destructuring-assignment}

左側既有的繫結可以使用相同模式進行**重新指派**：

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // 平行交換

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // 陣列位置指派
```

記錄解構指派會重新指派由模式具名繫結的既有可變變數：

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // 重新指派區域變數 `timeout`
cfg.timeout = timeout;
```

### 搭配解構的複合指派 {#compound-assignment-with-destructuring}

複合運算子會逐成分套用：

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

當解構可能會失敗時——亦即屬於可反駁（refutable）模式——請使用 `let else` 來強制提供一個發散（diverging）的後備分支：

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// `else` 區塊必須發散（return、continue、break、panic 等）
```

在 `let else` 之後，該繫結即進入作用域，且型別為**縮窄（narrowed）**後的型別：`user: User`（而非 `Maybe<User>`）。

`let ... else` 中的暫時受檢值（temporary scrutinees）在比對期間受到擁有權管理，且若執行進入發散的 `else` 區塊（包含展開堆疊 unwind 時）會被乾淨地釋放（drop）。當 `let ... else` 模式從即將釋放的暫時值或仿射／線性受檢值（例如儲存於仿射記錄內的變體酬載）中萃取出巢狀擁有權、仿射、具 drop 行為或泛型欄位時，所有權會單次轉移至已繫結的區域變數，不會重複釋放已萃取的欄位或觸發不合法的複製；同時，任何未比對或被跳過的兄弟欄位皆會在 Tier 0 與 Tier 1 AOT 中於作用域結束時單次釋放。

## If-let 鏈結 {#if-let-chains}

可在 `if`/`while` 中使用 `&&` 串接多個可反駁模式：

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

繫結會逐步累積：在求值 `b` 的模式時，`a` 已在作用域內，且兩者在主體區塊中皆可使用。而 `else` 分支則**完全看不到**這些繫結。

`while let` 的運作方式相同：

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## `for` 迴圈中的解構 {#destructuring-in-for}

迴圈變數使用完整的模式語法：

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## 函式參數中的解構 {#destructuring-in-function-parameters}

參數的模式可以是任何**不可反駁**的模式（元組、記錄、固定長度陣列）：

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// 遭到拒絕——多變體和型別的變體屬於可反駁模式：
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

參數上的模式必須是**不可反駁的（irrefutable）**——它們必須永遠都能比對成功。在參數位置使用可反駁模式（例如多變體和型別的變體）屬於編譯錯誤。當你需要比對可反駁形狀時，請改在函式主體內使用 `match`。

## 其餘與忽略 {#rest-and-ignore}

| 語法結構   | 在元組／陣列中    | 在記錄中          |
|------------|-------------------|-------------------|
| `_`        | 忽略單一位置      | 忽略單一欄位      |
| `..`       | 忽略中間部分      | 忽略其餘欄位      |
| `..name`   | 將其餘部分繫結為切片 | —（記錄中不適用） |

```verum
let [_, _, x, ..] = items;             // 忽略前兩個，繫結第三個
let [a, _, b, _, c] = five_slot();     // 跳過偶數位置
let Point { x, .. } = pt;              // 記錄使用 .. 來跳過其餘欄位
```

## 巢狀模式 {#nested-patterns}

模式可巢狀至任意深度：

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

解構、指派與 `let else` 皆支援巢狀形式。

## 模式上的屬性 {#attributes-on-patterns}

函式參數模式可以攜帶適用於參數的屬性，例如 `@unused`、`@noescape` 或 `@no_alias`：

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

諸如 `@must_use` 與 `@cold` 等針對函式或型別的屬性，應附加於函式或型別宣告上，而非個別參數（`W0401`）或 `let` 繫結（`let` 陳述式不允許在 `let` 與模式之間放置屬性）。

## 語法定義 {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* 元組 *)
                     | '[' , expression_list , ']'           (* 陣列 *)
                     | path , '{' , field_expr_list , '}'    (* 記錄 *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## 延伸閱讀 {#see-also}

- **[模式](/zh-tw/docs/language/patterns)** —— 模式語法與比對分支。
- **[主動模式](/zh-tw/docs/language/active-patterns)** —— 使用者自訂模式比對器。
- **[語法](/zh-tw/docs/language/syntax)** —— 運算式與陳述式。
