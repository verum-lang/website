---
title: "&checked T・&T・&unsafe T の使い分け"
description: "3 つの参照ティア、1 つの判断基準。"
locale: "ja"
canonicalId: "cookbook/references"
canonicalSha256: "4c2f3beb60e872c1"
slug: "/ja/docs/cookbook/references"
---

# 参照ティア — 判断フローチャート {#reference-tiers-a-decision-flowchart}

**順番に自問してください：**

### 1. 参照外し 1 回あたり 1.2–1.7 ns のコストを気にするか？ {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **いいえ** → `&T` を使用します。90% 以上のコードでのデフォルトです。
- **はい** → 次に進みます。

### 2. コンパイラは参照がターゲットより長生きしないことを証明できるか？ {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **はい（自動）** — エスケープ解析が `&T` を `&checked T` に昇格させます。コスト：0 ns。開発者が何かする必要はありません。
- **はい（ただし保証したい）** — 明示的に `&checked T` を要求します。コンパイラが証明できない場合、何が問題かを正確に伝えるエラーが出ます。
- **いいえ（ただし自分で安全性を証明できる）** → `&unsafe T`。

### 3. それ以外の場合 {#3-otherwise}

`&T` を使います。**1.2–1.7 ns** であれば、ほぼすべてのコードでチェックのコストは見えません。

---

## デフォルトのケース {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // CBGR でチェックされる参照外し
}
```

95% のケースではこれで十分です。通常、AOT コンパイル時にエスケープ解析がこのチェックを除去します。

---

## 明示的な `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

次の場合に `&checked T` を使用します：

- 関数がパフォーマンスクリティカルなパス上にある（プロファイルで確認済み）。
- 実行時チェックを必要とするコードをコンパイラに拒否させたい。
- 呼び出し元が呼び出し期間中ずっと自然に参照を保持している（スタックローカルで、途中に格納先がない）。

コンパイラが安全性を証明できない場合、その関数は拒否されます — これが仕様上の主張です。このページに以前掲載されていたエラー出力例は修正ではなく削除されました。このサイト上の他所で確認された `error[V####]: ... --> file:line:col` 形式の出力例はすべて形状が架空のものであることが判明したためです（実際の `verum verify` の出力は、ソース位置にアンカーされた診断ではなく、生の反例を伴う関数ごとのレポートです — 実測例については [ツール → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください）。この特定の例も、そのパターンが判明する前に独立して再現されていませんでした。

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: 呼び出し元は dst.len() >= src.len() かつ
    // 領域が重複しないことを保証する。
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

次の場合に `&unsafe T` を使用します：

- FFI ラッパーを記述している — ポインタが C コードから渡される。
- `core.mem` 内のプリミティブを実装している。
- ゼロコストが必要であり、かつコンパイラが安全性を証明できず、かつ開発者が安全な理由をコメントで明文化できる。

すべての `&unsafe T` の使用には正当化の記述が必要です。規約：

```verum
// SAFETY: <依存する不変条件と、それがどのように保証されるか>.
let out: &unsafe T = ...;
```

---

## 昇格の検査 {#promotion-inspection}

```bash
verum analyze --escape
```

```
function             total   tier0   tier1   tier2   promoted
process                  42       3      39       0     39/42 (92.9%)
tight_loop                8       0       8       0      8/8  (100%)
vec_sum                  64      44      18       2     18/64 (28.1%)
```

- **tier0** = 実行時の CBGR（ケイパビリティ付き世代参照）チェックを伴う `&T`。
- **tier1** = `&checked T`（または昇格済み）。
- **tier2** = `&unsafe T`。

ホットな関数で昇格率が低い場合、コンパイラがチェックを残さざるを得なかったことを意味します。調査してください — 多くの場合、原因は次のいずれかです：

- 参照がレコードに格納されている（エスケープ追跡が途切れる）。
- すべての入力が所有権付き（owned）の関数から返されている（借用元がない）。
- 不透明な関数境界を越えている（クロージャ、プロトコルオブジェクト、非同期サスペンション）。

---

## イディオム {#idioms}

### ループ内の短命な借用 {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item は &Item、昇格される
    process(item);
}
```

ほぼ常にゼロコストの `&checked` になります。

### 格納された参照 → 代わりに所有する {#stored-reference-own-it-instead}

```verum
// パースは通るが、'a は破棄される — 何も保証しない
type Cache<'a> is { data: &'a Map<Key, Value> };

// 意図をそのまま表現する: レコードが参照カウント付きハンドルを所有する
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` はポインタ + 参照カウントになります。`&T` はポインタ + 世代 + エポック・ケイパビリティになります。実際には、`Shared` 版の方がより適切にインライン展開されます。

### メソッドチェーン {#chained-methods}

```verum
user.address.city.name       // 昇格されない限り、各 `.` 参照外しは 1.2–1.7 ns
```

オプティマイザは通常、隣接する CBGR チェックをチェーン先頭での 1 回の検証に統合します。

---

## 関連項目 {#see-also}

- **[言語 → CBGR](/ja/docs/language/cbgr)** — チェックの仕組み。
- **[アーキテクチャ → CBGR 内部構造](/ja/docs/architecture/cbgr-internals)**
  — データ構造、エスケープ解析、昇格アルゴリズム。
- **[パフォーマンス](/ja/docs/guides/performance)** — 1.2–1.7 ns さえ重要になるとき。
