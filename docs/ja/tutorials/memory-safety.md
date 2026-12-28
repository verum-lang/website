---
sidebar_position: 10
title: メモリ安全性 (CBGR)
description: Tier 0、Tier 1、Tier 2 参照を理解するために、双方向連結リストを 3 通りの方法で実装します。
locale: "ja"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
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
| 0    | `&T`            | 15 ns 未満の設計目標                      | CBGR 世代カウンタ          |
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
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tier 0 — 全体を通して通常の &T を使用
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

双方向連結リストはノードごとに（前方と後方の）*2 つ*のリンクを持つため、単一所有者のポインタグラフでは扱いにくくなる典型例です。ノードをバッキング用の `List<Node<T>>` に格納しインデックスリンクで結ぶことで、所有権を単一かつ明確に保ちつつ、すべての走査で通常の Tier 0 参照である `&Node<T>` と `&T` を返せます。

## ステップ 2 — Tier 0: 管理された DLL {#step-2-tier-0-the-managed-dll}

`src/t0.vr` にデフォルトの `DllT0` を実装します。

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

`src/main.vr` でモジュールを接続し、プロジェクトをビルドして実行できるようにします。

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

実行します。

```bash
$ verum run
len = 3, sum = 60
```

`node_iter` 内のすべての `&self` とすべての `&Node<T>` は **Tier 0 参照** であり、CBGR の世代およびエポックチェックによって保護されています（15 ns 未満の設計目標）。DLL の走査において、手動のライフタイム注釈を避けながら、解放後使用（use-after-free）や無効化から安全に保護されます。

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
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` は、参照がスコープ外へエスケープしないことをコンパイラのエスケープ解析で証明することを要求します。エスケープ解析で局所性を証明できない場合、コンパイルは診断メッセージを出して失敗します。参照が Tier 0 に留まった理由を確認するには `verum analyze --escape` を実行してください。

## ステップ 4 — Tier 2: C-ABI 経路のための `&unsafe` と生ポインタ {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

C-ABI 互換の構造体へとコンパイルされる DLL レイアウトにするには、生ポインタ（`*mut T`）と Tier 2 の `&unsafe` 参照に落とします。

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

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
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: `self` への排他的アクセス下で呼び出され、`self.head` をエイリアスする外部ポインタは
    //         存在せず、確保されたノードは `Drop` 内で `cbgr_dealloc` により解放される。
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: リスト内の各ノードは `cbgr_alloc` によって確保され、`ptr_write` で
            //         初期化されている。`RawDll` がすべてのノードを排他所有しているため、
            //         読み出しによって `T` のデストラクタを実行してから `cbgr_dealloc` で
            //         バッキングブロックを解放できる。
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Tier 2 の `&unsafe T` / `&unsafe mut T` 参照および生の `*const T` / `*mut T` ポインタでは、実行時の CBGR チェックが一切行われません。すべての間接参照には `unsafe` ブロックまたは `unsafe fn` が必要であり、安全性の不変条件を `// SAFETY:` コメントで文書化します。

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

`verum run`、`verum test`、および `verum bench` で Tier 0、Tier 1（`sum_t1`）、および Tier 2（`RawDll`）を実行できるよう、単体テストおよびベンチマークとあわせて 3 つの階層すべてを `src/main.vr` に組み込みます。

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` は `main` が排他的に所有しており、ノードは `Drop` によって回収される。
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

プロジェクトの CBGR ポリシーは `verum.toml` の `[runtime]` セクションで設定するか、CLI から `--refs` / `--cbgr` で上書きします。

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

3 つの安全モードを `verum build` と `verum bench` で比較します。

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` は、すべての `&T` を実行時 CBGR 検証付きの Tier 0 に維持します（チェック上限 15 ns 未満を目標として設計）。
- `mixed`（デフォルト）は、エスケープしないことが証明できる参照を自動的に Tier 1（`0 ns`）へ昇格し、エスケープする参照のみを Tier 0 に留めます。
- `checked` は、エスケープ解析によってすべての `&T` の安全性をコンパイル時に証明することを要求し、昇格できない参照を拒否します。

## 学んだこと {#what-you-learned}

- **Tier 0**（`&T`）はデフォルトであり、実行時の CBGR 世代・エポック検証（15 ns 未満の設計目標）により、手動のライフタイム注釈なしで一般的なコードに適しています。
- **Tier 1**（`&checked T`）は、エスケープ解析が成功したときに Tier 0 が**コンパイルされる先**の形態です。関数シグネチャがゼロコストであることを保証したい場合は明示的な形式を使用します。
- **Tier 2**（`&unsafe T`）と生ポインタ（`*const T` / `*mut T`）は、開発者自身が安全性の証明を担う FFI や低レベルコード向けです。
- コンパイラの **CBGR パス** は安全な箇所を昇格させ、その結果を `verum analyze --escape` でレポートします。
- マニフェストの `[runtime].cbgr_mode` フィールドと CLI の `--refs` / `--cbgr` フラグによって、ビルドやベンチマーク実行ごとにポリシーを選択できます。

## さらに読む {#further-reading}

- **[language/memory-model](/ja/docs/language/memory-model)** — 所有権の全体像。
- **[language/references](/ja/docs/language/references)** — 参照の完全な文法と意味論。
- **[language/cbgr](/ja/docs/language/cbgr)** — CBGR の内部機構。
- **[architecture/cbgr-internals](/ja/docs/architecture/cbgr-internals)** — `ThinRef` / `FatRef` のレイアウトと世代カウンタの意味論。
- **[cookbook/references](/ja/docs/cookbook/references)** — タスク指向の参照レシピ集。
- **[cookbook/arenas](/ja/docs/cookbook/arenas)** — チャンク固定拡張と O(1) 世代リセットを備えたバイトバンプアリーナ（ノード単位のヒープ割り当ての代替手段）。
- **[cookbook/shared-ownership](/ja/docs/cookbook/shared-ownership)** — `Shared<T>`、`Weak<T>`。
