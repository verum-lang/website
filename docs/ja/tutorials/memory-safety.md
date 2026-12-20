---
sidebar_position: 10
title: メモリ安全性 (CBGR)
description: Tier 0、Tier 1、Tier 2 参照を理解するために、双方向連結リストを 3 通りの方法で実装します。
locale: "ja"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
slug: "/ja/docs/tutorials/memory-safety"
---

# チュートリアル: CBGR によるメモリ安全性 {#tutorial-memory-safety-with-cbgr}

CBGR（ケイパビリティ付き世代参照: Capability-Based Generational References）は、Verum のメモリ安全性システムです。単一の所有権モデル（Rust のような）やガベージコレクタ（Go のような）ではなく、CBGR はコストと安全性のトレードオフが異なる**3 つの参照階層**を提供します。

このチュートリアルでは、1 つの小さなプロジェクトを通じて進めます。すなわち**双方向連結リスト (DLL)** を階層ごとに 1 つずつ、計 3 通りの方法で実装します。最後には、各階層がいつ適しているのか、そしてコンパイラがどのように階層間を自動昇格させるのかが理解できるでしょう。

**所要時間: 45 分。**

**前提条件:** [Hello, World](/ja/docs/getting-started/hello-world)、`&T` に関する基本的な知識。

## 参照階層の概要 {#the-reference-tiers-at-a-glance}

| 階層 | 構文            | 実行時コスト                              | 不変条件の保証元           |
|------|-----------------|-------------------------------------------|----------------------------|
| 0    | `&T`            | 1.2–1.7 ns（設計目標 15 ns 以下）         | CBGR 世代カウンタ          |
| 1    | `&checked T`    | 0 ns                                      | コンパイラのエスケープ解析 |
| 2    | `&unsafe T`     | 0 ns                                      | 開発者（`// SAFETY: …` 付き） |

規範的リファレンスについては [language/references](/ja/docs/language/references) をご覧ください。

## ステップ 1 — プロジェクトをセットアップする {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

`src/lib.vr` を作成します。

```verum
public type Node<T> is {
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Tier 0 — 全体を通して通常の &T を使用
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

双方向連結リストはノードごとに（前方と後方の）*2 つ*のポインタを持つため、所有権が曖昧になりがちな典型例です。

## ステップ 2 — Tier 0: 管理された DLL {#step-2-tier-0-the-managed-dll}

デフォルトの `DllT0` を実装します。

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

実行します。

```bash
$ verum run
```

`node_iter` 内のすべての `&self` とすべての `&Node<T>` は **Tier 0 参照** であり、間接参照あたり 1.2–1.7 ns です。DLL の走査ではこれで十分であり、世代チェックによって解放後使用（use-after-free）や反復途中の変更から保護されます。

### 生成されたコードを確認する {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

解析によってローカルであると証明できたすべての参照は、追加コストなしで **Tier 1 に昇格** されます。Tier 0 に留まった参照については、昇格できなかった理由（ここではスコープからエスケープしていること）が示されます。このレポートは関数単位で出力され、単一ファイルではなくプロジェクト全体に対して実行されます。

## ステップ 3 — Tier 1: 明示的な `&checked` {#step-3-tier-1-explicit-checked}

エスケープ解析の結果を明確にするため、明示的に Tier 1 を表明したい場合があります。

```verum
// src/t1.vr
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` は、参照がエスケープしないことをコンパイラに強制的に証明させます。エスケープ解析に失敗した場合、コンパイルは診断メッセージを出して失敗するはずです。なお、このページにあったその際の出力記録は、修正ではなく削除されました。このサイト内の他の箇所で確認された `error[V####]: ... --> file:line:col` 形式の出力記録はすべて架空の形式であることが判明しており（実際の `verum verify` の出力は、ソース位置に紐づいた診断ではなく、生の反例を伴う関数ごとのレポートです。実測例については [tooling → LSP](/ja/docs/tooling/lsp#diagnostics) を参照してください）、この特定のケースはそのパターンが見つかる前に独立して再現されたものではなかったためです。

## ステップ 4 — Tier 2: 生ポインタ経路のための `&unsafe` {#step-4-tier-2-unsafe-for-the-raw-path}

C-ABI 互換の構造体へとコンパイルされる DLL 実装にするには、Tier 2 に落とします。

```verum
// src/t2.vr
@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` は読み取り可能でなければならず、排他的アクセスモードでのみ
    //         呼び出され、`self.head` への外部参照が存在してはならない。
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

`&unsafe mut` 参照では実行時チェックが一切行われません。すべての間接参照は `unsafe` ブロック内で行う必要があり、安全性の不変条件を `// SAFETY:` コメントで文書化します。

Tier 2 を使用すべき場面:

- FFI のために特定のメモリレイアウト（`@repr(C)`）が必要な場合。
- CBGR のチェック自体を*置き換えること*が目的であるような低レベルデータ構造（例: ロックフリーキュー）を実装している場合。
- 安全性の証明を開発者自身が担い、それを明確に言語化できる場合。

## ステップ 5 — コンパイラが自動的に昇格させる条件 {#step-5-when-the-compiler-promotes-automatically}

Verum の CBGR パスは、すべての `&T` に対してエスケープ解析を実行します。参照がそれを囲む関数のスコープからエスケープできない場合、暗黙的に Tier 1 へ昇格されます。

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // 自動的に Tier 1
    *r
}                            // r はエスケープできない — 0 ns
```

対照的な例:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // エスケープ — ただし借用ではなくムーブによる
}
```

あるいは:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // 拒否 — &x がエスケープし、x は破棄される
}                            // コンパイラがこれを検出する
```

コンパイラは `verum analyze --escape` を通じて昇格や拒否の理由を出力します。

## ステップ 6 — ビルドとベンチマーク {#step-6-build-and-benchmark}

3 つのビルドを設定します。

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # すべての参照を Tier 0 に維持

[profile.checked]
runtime.cbgr_mode = "checked"     # 積極的に昇格

[profile.mixed]
runtime.cbgr_mode = "mixed"       # デフォルト
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

上記の数値は裸の参照チェック単体ではなく `push_front` 全体の値です。参照チェック単体は 1.2–1.7 ns であり、15 ns は実測コストではなく設計上の**上限**です。`managed` プロファイルは常にチェックを実行し、`mixed`（デフォルト）は安全と証明できる箇所のチェックを除去し、`checked` はすべての `&T` の安全性を証明するか失敗するかをコンパイラに強制します。

## 学んだこと {#what-you-learned}

- **Tier 0**（`&T`）はデフォルトであり、1.2–1.7 ns の安全性チェックによって既定でほぼすべての用途に適しています。
- **Tier 1**（`&checked T`）は、エスケープ解析が成功したときに Tier 0 が**コンパイルされる先**の形態です。関数シグネチャがゼロコストであることを保証したい場合は明示的な形式を使用します。
- **Tier 2**（`&unsafe T`）は、開発者自身が安全性の証明を担う FFI や低レベルコード向けです。
- コンパイラの **CBGR パス** は安全な箇所を昇格させ、その結果を `verum analyze --escape` でレポートします。
- マニフェストの `[runtime].cbgr_mode` フィールドによって、プロファイルごとにポリシーを選択できます。

## さらに読む {#further-reading}

- **[language/memory-model](/ja/docs/language/memory-model)** — 所有権の全体像。
- **[language/references](/ja/docs/language/references)** — 参照の完全な文法と意味論。
- **[language/cbgr](/ja/docs/language/cbgr)** — CBGR の内部機構。
- **[architecture/cbgr-internals](/ja/docs/architecture/cbgr-internals)** — `ThinRef` / `FatRef` のレイアウトと世代カウンタの意味論。
- **[cookbook/references](/ja/docs/cookbook/references)** — タスク指向の参照レシピ集。
- **[cookbook/arenas](/ja/docs/cookbook/arenas)** — DLL の一般的な代替手段である型付きアリーナ。
- **[cookbook/shared-ownership](/ja/docs/cookbook/shared-ownership)** — `Shared<T>`、`Weak<T>`。
