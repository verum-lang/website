---
sidebar_position: 10
title: 列多型
description: "開放式記錄型別語法、函式式記錄更新，以及目前的型別檢查限制。"
locale: "zh-tw"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/zh-tw/docs/language/row-polymorphism"
---

# 列多型 {#row-polymorphism}

> **摘要。** 開放式記錄**型別** `{ x: Int | r }` —— 「至少包含 `x: Int` 的記錄，其中 `r` 代表其餘欄位」—— 已納入語法並可在型別位置解析。型別檢查器**尚未**強制執行列約束：即使缺少 `x` 的記錄，在需要該欄位的場合仍會被接受。運算式層級的另一半功能（匿名記錄字面值、pipe-splat 更新與 lacks 述詞）尚未實作。

:::warning{title="目前的型別檢查限制"}
下表中的每項限制都可以透過對本頁對應的程式碼片段執行 `verum check` 來直接重現。在依賴開放式記錄型別提供結構安全性之前，請先閱讀狀態表。
:::

## 快速開始 {#quick-start}

在列多型開放式記錄逐步成熟的同時，目前可先使用窄協定投影（narrow protocol projection）來接受任何公開共享欄位的記錄：

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## 設計理念 {#the-idea}

封閉式記錄型別 `{ x: Int, y: Int }` 精確指定了兩個欄位。**開放式**記錄型別 `{ x: Int | r }` 的設計意圖則是表達「至少包含 `x: Int`；`r` 擷取其餘所有欄位」，讓單一函式能服務所有具備其實際讀取欄位的記錄：

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

這就是整體設計。以下說明目前的實作進度。

## 可解析與可運作的部分 {#what-parses-and-works}

**簽章中的開放式記錄型別。** `grammar/verum.ebnf`（`record_type` 產生式）給出

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

因此 `{ x: Float, y: Float | r }` 在任何型別位置皆符合語法，且解析器會為其建構 AST（`TypeKind::Record { fields, row_var }`）。以此方式宣告的函式可通過編譯，傳入 `Point` 也會被接受。

請注意，語法僅允許**單一**列變數，而非清單：`{ x: Int | r, s }` 不屬於此語言的語法。

**使用逗號寫法的記錄更新。** 函式式更新已可使用 —— `field_inits` 以選擇性的 `'..' , expression` 結尾：

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // 正確：b 來自 base
```

這要求前方必須有**具名型別**，且在 `..` 之前必須有**逗號**。

## 目前的限制 {#current-limitations}

**開放式記錄型別目前不施加任何約束。** 以下兩種寫法都會被接受：

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // 被接受 —— 正確
dist(Only { z: 1.0 });            // 也被接受 —— 尚未拒絕
```

第二次呼叫傳入了一個既沒有 `x` 也沒有 `y` 的記錄。列型別目前僅為沒有檢查機制的語法，因此它僅用於記錄意圖，而非強制執行約束。

**匿名記錄字面值不存在。** `record_expr = path , '{' ,
field_inits , '}'` 需要一個具名型別，因此

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

大括號會被解析為一個**區塊**，而 `a` 則被解析為運算式。

**Pipe-splat 語法不是記錄更新。** 在具名型別前方寫下 `{ a: 5 | ..base }` 會被解析為 `5` 與*範圍* `..base` 的*位元 OR*：

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

請使用上方所示的逗號寫法（`P { a: 5, ..base }`）。

**Lacks 述詞會產生解析錯誤。** `where r # y` 不在語法或解析器中：

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## 狀態 {#status}

| 功能 | 狀態 | 行為 |
|---|---|---|
| 開放式記錄型別解析（`{ x: T \| r }`） | **可運作** | 在型別簽章中被接受 |
| 開放式記錄型別*檢查* | **尚未實作** | 缺少指定欄位的記錄仍會被接受 |
| 記錄更新 `P { a: 5, ..base }` | **可運作** | 編譯無錯誤（0 個錯誤） |
| 匿名記錄字面值 `{ a: 1 }` | **尚未實作** | `E100` — 被解析為區塊 |
| Pipe-splat `{ a: 5 \| ..base }` | **尚未實作** | 被解析為與範圍的位元 OR |
| Lacks 述詞 `where r # y` | **尚未實作** | `E032` 解析錯誤 |
| 兩個列變數 `{ x: T \| r, s }` | **不在語法中** | 僅支援單一列變數 |
| 基於列的協定分派 | **尚未實作** | — |

## 延伸閱讀 {#see-also}

- [型別](./types.md) — 記錄及其封閉形式。
- [泛型](./generics.md) — 型別參數。
- [語法參考 — 型別](../reference/grammar-ebnf.md#2-7-types) — 正式的 `record_type` 產生式，此處以此為準。
