---
title: "&checked T・&T・&unsafe T の使い分け"
description: "3 つの参照ティア、1 つの判断基準。"
locale: "ja"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/ja/docs/cookbook/references"
---

# 参照ティア — 判断フローチャート {#reference-tiers-a-decision-flowchart}

**順番に自問してください：**

### 1. 参照外し 1 回あたり 1.2–1.7 ns のコストを気にするか？ {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **いいえ** → `&T` を使用します。90% 以上のコードでのデフォルトです。
- **はい** → 次に進みます。

### 2. コンパイラは参照がターゲットより長生きしないことを証明できるか？ {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **はい（自動）** — エスケープ解析が `&T` を `&checked T` に昇格させます。コスト：0 ns。開発者が何かする必要はありません。
- **はい（ただし保証したい）** — 明示的に `&checked T` を要求します。エスケープ解析が非エスケープを証明できない場合、コンパイラは暗黙に実行時チェックへフォールバックするのではなく昇格を拒否します。
- **いいえ（ただし自分で安全性を証明できる）** → `&unsafe T`。

### 3. それ以外の場合 {#3-otherwise}

`&T` を使います。**1.2–1.7 ns**（15 ns の目標を大きく下回る水準）であれば、ほぼすべてのコードでチェックのコストは見えません。

## クイックスタート {#quick-start}

通常の API にはデフォルトの `&T` 参照を使用し、ゼロオーバーヘッドのコンパイル時エスケープ検証を保証したい箇所には明示的な `&checked T` を使用します：

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## 3 ティアの比較 {#three-tier-comparison}

| ティア | 構文 | 参照外し 1 回あたりのコスト | 安全性の根拠 | 典型的なトリガー / ユースケース |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | 約 1.2–1.7 ns（目標 &lt; 15 ns） | 実行時の CBGR 世代 + エポックチェック | コードの 90% 以上におけるデフォルト。コレクションへの格納、関数からの返却、不透明な境界を越える参照 |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | コンパイル時のエスケープ解析 | 借用が誤ってエスケープした際にコンパイルエラーとしたいホットな内側ループや数値演算カーネル |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | 呼び出し側が文書化する `// SAFETY:` 証明 | FFI 境界、`core.mem` 内のカスタムアロケータ、検証済みロックフリーデータ構造 |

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

エスケープ解析によって `&checked T` 参照がターゲットの生存期間内に収まることを確立できない場合 — たとえば、可変フィールドに格納される、スコープ外へエスケープする、あるいは不透明な境界を越えるといった場合 — コンパイラは昇格を拒否します。そのような箇所では `&T` のまま維持するか、借用がエスケープしないようコードを再構成するか、明示的な安全性根拠を添えて `&unsafe T` を使用してください。コンパイラ診断の表示形式については [ツール → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください。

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

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = 実行時の CBGR チェックを伴う `&T`。
- **Tier 1** = `&checked T`（明示的または自動昇格）。
- **Tier 2** = `&unsafe T`。

ホットな関数で昇格率が低い場合、コンパイラがチェックを残さざるを得なかったことを意味します。調査してください — `--escape` が報告するよくある原因は次のとおりです：

- 参照がスコープ外へエスケープしている、または可変フィールドに格納されている。
- `async`/`await` や例外処理の境界を越えている。
- 外部関数や不透明な境界（クロージャ、プロトコルオブジェクト）に渡されている。
- アロケーションがすべての使用箇所を支配していない、または信頼度が昇格しきい値を下回っている。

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

`Shared<T>` は参照カウント付きのヒープハンドルを格納します。一方、`&T` は 16 バイトの `ThinRef`（ポインタ + 世代 + エポック／ケイパビリティ）または 32 バイトの `FatRef` を保持します。長命なレコードでは、`Shared<T>` を所有することで所有権境界を明確に表現でき、参照が Tier 0 のまま残るのを避けられます。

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
