---
sidebar_position: 2
title: TypeScript からの移行
description: "Web 開発者向け — TypeScript の概念を Verum へ大まかにマッピングします。"
locale: "ja"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/ja/docs/migrating/from-typescript"
---

# TypeScript からの移行 {#migrating-from-typescript}

Verum は静的型を活用したいという TypeScript の発想を共有しつつ、さらに先へと進みます：
型は単なる構造的型システムではなく SMT ソルバによって検査され、実行時には一切残りません —
検証後は完全に消去されます。

:::tip{title="TypeScript 開発者が最初に遭遇しやすい 5 つのコンパイルエラー"}
1. **借用された `&Text` パラメータ（`E400`）:** `"hello"` は所有された `Text` です。関数シグネチャが `&Text` を期待する場合は `&"hello"` を渡してください。
2. **`null` や `undefined` がない:** オプショナルな値には `Maybe.Some(v)` / `Maybe.None` を使用し、失敗しうる呼び出しは `Result.Ok(v)` / `Result.Err(e)` を返して `?` で処理します。
3. **予約された短い識別子（`E071`）:** `view`、`checked`、`is`、`match` などの単語は変数位置に束縛できません。
4. **OS / 環境変数ヘルパーの明示的インポート:** `List`、`Map`、`Set`、`Text`、`Maybe`、`Result` はプレリュードに含まれますが、CLI 引数ヘルパーは `mount core.base.env;` にあります。
5. **SMT 検証の実行:** `verum check` は型のみを検査します。篩型と契約を証明するには `verum verify` を実行してください。
:::

## クイックスタート {#quick-start}

この例を実行して、TypeScript の判別共用体や `T | null | undefined` を置き換える Verum の公称直和型と `Maybe<T>` を確認してみましょう。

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

## クイックリファレンス {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };`（同じ構文形式） |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — 本格的な直和型 |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await`（同じ） |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>`（同じ） |
| `Set<T>` | `Set<T>`（同じ） |
| `Array<T>`, `T[]` | `List<T>`、固定長配列には `[T; N]` |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | `null` は存在しません；`Maybe<T>` を使用 |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — トップ型、絞り込み（narrowing）が必須 |
| `unknown` | `unknown`（同じ意図） |
| `never` | `!` — never 型 |
| `keyof T`, `T[K]` | `meta fn` 内での `core.meta.contexts.TypeInfo` を介したコンパイル時リフレクション |
| `as const` | 束縛箇所で `const NAME: T = ...;` |
| `readonly` | `&T` — 参照はデフォルトで不変；可変には `&mut T` を使用 |
| `throw new Error("msg")` | `throw Error.new("msg")`（`throws` 宣言された関数内） |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo`（または `mount bar.{foo, baz}`） |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>`（または所有権付き `Text` を渡す `parse_json(s) -> Result<Data, DataError>`） |
| `JSON.stringify(v)` | `json.stringify(&v)`（または `json.stringify_pretty(&v)` / `data.to_json()`） |
| テンプレートリテラル `` `hi ${x}` `` | `f"hi {x}"`（フォーマットリテラル） |

---

## 型は単なるドキュメントではありません {#types-aren-t-just-documentation}

TypeScript では、`x: number` はコンパイラが使用箇所と照合するためのヒントです。Verum では、`x: Int { self > 0 }` は SMT ソルバがすべての呼び出し箇所で成立することを証明する**命題**です。実行時コストは同じ（ゼロ — すべて消去されます）ですが、保証ははるかに強力です。

例：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // エラー: x != 0 を証明できない
    if x != 0 {
        divide(10, x);                        // OK; フロー解析が x を絞り込む
    }
}
```

---

## `null` / `undefined` は存在しません {#no-null-undefined}

`Maybe<T>` を使います：

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

`?.` オプショナルチェイニングも同様に動作します：

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## 判別共用体 ↔ 直和型 {#discriminated-unions-sum-types}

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

Verum のバリアントは常に網羅的にパターンマッチ可能であり（`.kind` 文字列の検査は不要です）、コンパイラは網羅的でないマッチを拒否します。

---

## クラス ↔ type + implement {#classes-type-implement}

クラスは存在しません。レコード + `implement` ブロックを使います：

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` は明示的です（`&self`, `&mut self`, `self`）— 暗黙の `this` はありません。

---

## インターフェース ↔ プロトコル {#interfaces-protocols}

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

プロトコルは他のプロトコルを拡張できます — `extends Base1 + Base2`。

---

## ジェネリクスとユーティリティ型 {#generics-utility-types}

- `<T>` — 同じように動作します。
- 境界：`<T extends Serializable>` → `<T: Serializable>`。
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`。
- **否定境界**：`<T: Send + !Sync>` — TS には相当するものがありません。
- **高カインド型**：`<F<_>: Functor>` — TS では条件型である程度模倣できますが、Verum は直接サポートしています。
- `keyof`、`typeof`、マップ型 → `meta fn` 内で `core.meta.contexts.TypeInfo`（`TypeInfo.fields_of<T>()`、`TypeInfo.name_of<T>()` など）を介したコンパイル時リフレクションを使用します。（式位置の `@type_fields` および `@type_name` 短縮構文は現在未実装であり、コンパイル時に拒否されます。）

---

## 非同期処理 {#async}

ほぼ同一です：

- `async function` → `async fn`。
- `await` → `.await`（後置）。
- `Promise<T>` → `Future<Output = T>`。
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` または `join(p1, p2).await`（タプルを返します）。
- `Promise.race([p1, p2])` → `race(p1, p2).await`。

**新機能**：`nursery { ... }` による構造化並行性 — nursery スコープがすべての子タスクの待機またはキャンセルを保証するため、「unhandled rejection」警告が発生しません。

---

## モジュール {#modules}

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

デフォルトエクスポートはありません — 名前付きエクスポートのみです。`self` は現在のモジュール、`super` は親モジュール、`cog` は現在の cog ルートを指します。

---

## エラーハンドリング {#error-handling}

主要なエラー機構としての例外はありません：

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
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// または `throws` と組み合わせる場合は try/recover を使用:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## ツーリング {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test`（libtest 風のフラグセット） |
| `fast-check` | `@property`（組み込み — 篩型がジェネレータへ情報を供給） |
| `jest --coverage` | `verum test --coverage`（関数カウンタを計装。ディスクへのエクスポートは未実装） |
| `jest-junit` | `verum test --format junit`（組み込み） |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml`（`verum.toml` も受理） |
| `package.json` | `Verum.toml`（同一ファイル） |

---

## テスト {#testing}

テストは `tests/` 配下に配置し、ソースコードの隣には置きません。ランナーがディレクトリを走査し、属性（`@test`, `@property`, `@test_case`）ごとにディスパッチし、それぞれを個別のエントリとして報告します：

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

主なマッピング：

- **`describe` ブロック** → 別々の `tests/*.vr` ファイルに分割します。
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`。
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`。
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` を呼び出し、`Result` が `Result.Err` であることをアサートします。（`assert_panics` はより近い名前に見えますが、現在動作しません — テストガイドを参照してください。）
- **`test.each(...)`** → `@test_case(...)`（1 行につき 1 属性）。
- **`fc.assert(fc.property(...))`** → 型付き関数上の `@property`。
- **`it.skip` / `xit`** → `@ignore(reason = "…")`。
- **`it.only`** → `verum test --filter <name> --exact`。

CI 出力：`verum test --format junit > results.xml` は `jest-junit` のドロップイン代替になります。GitHub Code Scanning 用の SARIF も組み込まれています。

完全なリファレンス：**[ツーリング → テスト](/ja/docs/tooling/testing)**。
ウォークスルー：**[チュートリアル → テスト実践ガイド](/ja/docs/tutorials/testing-walkthrough)**。

---

## 最初につまずきやすいポイント {#common-first-pain-points}

1. **「なぜそもそもコンパイルするのですか？」** — Verum は予測可能なパフォーマンスと強力な静的保証を実現するためにネイティブバイナリへコンパイルします。
2. **「`any` はどこですか？」** — `unknown` がトップ型です。値は使用前に `match` や `is` で絞り込む必要があります。`any` は意図的に省かれています — 型システムを骨抜きにしてしまうからです。
3. **「構造的型付けはどこですか？」** — Verum は安全性のために公称型付け（nominal typing）を採用しています。構造的に同一の 2 つのレコードであっても別の型になります。明示的に変換するには `implement From<A> for B { fn from(value: A) -> B { ... } }` ブロックを記述してください（これにより標準のブランケット実装を介して `Into<B>` も提供されます）。
4. **「文字列のメソッドチェーンはどこですか？」** — `s.trim().to_uppercase().replace(&"A", &"B")`。形式は同じですが、TS が素の文字列を受け取る箇所で一部のメソッドは `&Text` を受け取ります。
5. **「なぜ `T[]` ではなく `List<T>` なのですか？」** — `[T; N]` は固定長配列で、`List<T>` が動的配列です。この二重の区別（「配列対タプル」）は TS より明確になっています。

---

## 関連項目 {#see-also}

- **[言語ツアー](/ja/docs/getting-started/tour)** — 10 分で概要把握。
- **[哲学 → 意味的誠実さ](/ja/docs/foundations/semantic-honesty)** — なぜ `Vec` や `String` ではなく `List` と `Text` なのか。
- **[篩型](/ja/docs/language/refinement-types)** — TS が密かに望み続けてきた機能。
