---
sidebar_position: 2
title: "從 TypeScript 遷移"
description: "寫給網頁開發者的指南 —— TypeScript 概念與 Verum 的高階對照。"
locale: "zh-tw"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/zh-tw/docs/migrating/from-typescript"
---

# 從 TypeScript 遷移 {#migrating-from-typescript}

Verum 與 TypeScript 同樣出於對靜態型別的直覺追求，但更進一步：型別是由 SMT 求解器進行檢查，而不僅止於結構化型別系統；且型別在執行期不會殘留任何成本 —— 驗證完成後即會被完全抹除。

:::tip{title="TypeScript 開發者最常碰到的前 5 個編譯器錯誤"}
1. **借用的 `&Text` 參數（`E400`）：** `"hello"` 是擁有所有權的 `Text`；當函式簽章預期 `&Text` 時，請傳入 `&"hello"`。
2. **沒有 `null` 或 `undefined`：** 選用值請使用 `Maybe.Some(v)` / `Maybe.None`，而可能失敗的呼叫則回傳 `Result.Ok(v)` / `Result.Err(e)` 並搭配 `?`。
3. **保留的短識別字（`E071`）：** 諸如 `view`、`checked`、`is` 與 `match` 等字詞在變數位置不可繫結。
4. **OS / 環境輔助函式需明確匯入：** `List`、`Map`、`Set`、`Text`、`Maybe` 與 `Result` 已包含在 prelude 中，而 CLI 引數則位於 `mount core.base.env;`。
5. **執行 SMT 驗證：** `verum check` 僅檢查型別；請執行 `verum verify` 以證明精化型別與契約。
:::

## 快速入門 {#quick-start}

執行此範例，了解 Verum 如何以名義和型別與 `Maybe<T>` 取代 TypeScript 的可辨識聯集及 `T | null | undefined`：

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## 快速參考 {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };`（相同的語法形式） |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` —— 真正的和型別 |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await`（相同） |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>`（相同） |
| `Set<T>` | `Set<T>`（相同） |
| `Array<T>`, `T[]` | `List<T>`，固定長度陣列使用 `[T; N]` |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | 不存在 `null`；請使用 `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` —— 頂層型別，使用前必須限縮型別 |
| `unknown` | `unknown`（相同意圖） |
| `never` | `!` —— never 型別 |
| `keyof T`, `T[K]` | 透過 `meta fn` 中的 `core.meta.contexts.TypeInfo` 進行編譯期反射 |
| `as const` | 於繫結處使用 `const NAME: T = ...;` |
| `readonly` | `&T` —— 參考預設即為不可變；可變時使用 `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")`（於宣告 `throws` 的函式內） |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo`（或 `mount bar.{foo, baz}`） |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>`（或使用擁有所有權的 `Text` 呼叫 `parse_json(s) -> Result<Data, DataError>`） |
| `JSON.stringify(v)` | `json.stringify(&v)`（或 `json.stringify_pretty(&v)` / `data.to_json()`） |
| 樣板字面值 `` `hi ${x}` `` | `f"hi {x}"`（格式化字面值） |

---

## 型別不只是文件註解 {#types-aren-t-just-documentation}

在 TypeScript 中，`x: number` 是編譯器用來核對使用方式的提示。在 Verum 中，`x: Int { self > 0 }` 則是 SMT 求解器會在每個呼叫點證明其成立的**命題**。執行期成本完全相同（為零 —— 一切都會被抹除），但提供的保證卻強大得多。

範例：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // 錯誤：無法證明 x != 0
    if x != 0 {
        divide(10, x);                        // OK；資料流分析會限縮 x 的型別
    }
}
```

---

## 沒有 `null` / `undefined` {#no-null-undefined}

請使用 `Maybe<T>`：

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

`?.` 可選鏈結的運作方式相同：

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## 可辨識聯集 ↔ 和型別 {#discriminated-unions-sum-types}

TypeScript：

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum：

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Verum 的變體始終支援窮舉式模式比對（無需檢查 `.kind` 字串），且編譯器會拒絕未窮舉的比對。

---

## 類別 ↔ type + implement {#classes-type-implement}

Verum 沒有類別。請使用記錄型別加上 `implement` 區塊：

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` 是明確傳入的（`&self`、`&mut self`、`self`）—— 不存在隱藏的 `this`。

---

## 介面 ↔ 協定 {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

介面可以擴充其他介面 —— `extends Base1 + Base2`。

---

## 泛型與實用型別 {#generics-utility-types}

- `<T>` —— 運作方式相同。
- 約束：`<T extends Serializable>` → `<T: Serializable>`。
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`。
- **負向約束**：`<T: Send + !Sync>` —— TS 無對應功能。
- **高階型別（Higher-kinded）**：`<F<_>: Functor>` —— TS 只能透過條件型別勉強模擬；Verum 則直接提供原生支援。
- `keyof`、`typeof`、映射型別 → 在 `meta fn` 中透過 `core.meta.contexts.TypeInfo`（`TypeInfo.fields_of<T>()`、`TypeInfo.name_of<T>()` 等）進行編譯期反射。（運算式位置的 `@type_fields` 與 `@type_name` 簡寫目前尚未實作，於編譯時期會被拒絕。）

---

## 非同步 {#async}

幾乎完全相同：

- `async function` → `async fn`。
- `await` → `.await`（後綴形式）。
- `Promise<T>` → `Future<Output = T>`。
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` 或 `join(p1, p2).await`（傳回元組）。
- `Promise.race([p1, p2])` → `race(p1, p2).await`。

**全新特性**：透過 `nursery { ... }` 實現結構化並行 —— 再也不會出現「unhandled rejection」警告，因為 nursery 作用域保證每個子任務都會被 await 或取消。

---

## 模組 {#modules}

TypeScript ESM：

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum：

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

沒有預設匯出（default exports）—— 僅支援具名匯出。`self` 代表目前的模組；`super` 代表父模組；`cog` 代表目前的 cog 根模組。

---

## 錯誤處理 {#error-handling}

不以例外（exceptions）作為主要的錯誤處理機制：

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum：Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// 或在與 `throws` 混用時搭配 try/recover：
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## 工具鏈 {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test`（libtest 風格的旗標集） |
| `fast-check` | `@property`（內建 —— 精化型別會直接引導產生器） |
| `jest --coverage` | `verum test --coverage`（插入函式計數器儀表化；磁碟匯出尚未實作） |
| `jest-junit` | `verum test --format junit`（內建） |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml`（亦接受 `verum.toml`） |
| `package.json` | `Verum.toml`（同一個檔案） |

---

## 測試 {#testing}

測試置於 `tests/` 目錄下，絕不與原始碼放在一起。測試執行器會走訪該目錄、依屬性（`@test`、`@property`、`@test_case`）派發執行，並將每個測試回報為獨立項目：

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

顯著對照：

- **`describe` 區塊** → 拆分為獨立的 `tests/*.vr` 檔案。
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`。
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`。
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` 並斷言傳回的 `Result` 為 `Result.Err`。（`assert_panics` 看起來雖更接近，但目前無法正常運作 —— 請參閱測試指南。）
- **`test.each(...)`** → `@test_case(...)`（每列資料一個屬性）。
- **`fc.assert(fc.property(...))`** → 套用於具型別函式的 `@property`。
- **`it.skip` / `xit`** → `@ignore(reason = "…")`。
- **`it.only`** → `verum test --filter <name> --exact`。

CI 輸出：`verum test --format junit > results.xml` 可直接取代 `jest-junit`。另內建 SARIF 格式供 GitHub Code Scanning 使用。

完整參考：**[工具鏈 → 測試](/zh-tw/docs/tooling/testing)**。
實戰演練：**[教學 → 測試實戰演練](/zh-tw/docs/tutorials/testing-walkthrough)**。

---

## 常見的初期痛點 {#common-first-pain-points}

1. **「為什麼非要編譯不可？」** —— Verum 編譯為原生二進位檔，以提供可預測的效能並實現強大的靜態保證。
2. **「`any` 在哪裡？」** —— `unknown` 是頂層型別；使用前必須透過 `match` 或 `is` 進行型別限縮。語言刻意不提供 `any` —— 它會瓦解整個型別系統。
3. **「結構化型別（structural typing）在哪裡？」** —— Verum 為了安全性採用名義型別（nominal typing）。兩個結構完全相同的記錄仍然是不同的型別。請明確撰寫 `implement From<A> for B { fn from(value: A) -> B { ... } }` 區塊來進行轉換（這也會透過標準的覆蓋實作一併提供 `Into<B>`）。
4. **「字串上的方法鏈結（method chaining）要怎麼寫？」** —— `s.trim().to_uppercase().replace(&"A", &"B")`。形式相同；部分方法在 TS 接收一般字串的位置，在 Verum 則接收 `&Text`。
5. **「為什麼是 `List<T>` 而不是 `T[]`？」** —— `[T; N]` 是固定大小的陣列；`List<T>` 才是動態清單。這兩者之間的區分（「陣列 vs. 元組」）比 TS 更加鮮明。

---

## 延伸閱讀 {#see-also}

- **[語言導覽](/zh-tw/docs/getting-started/tour)** —— 10 分鐘快速了解。
- **[設計哲學 → 語意誠實](/zh-tw/docs/foundations/semantic-honesty)** —— 為何採用 `List` 與 `Text`，而非 `Vec` 與 `String`。
- **[精化型別](/zh-tw/docs/language/refinement-types)** —— TypeScript 一直以來夢寐以求的特性。
