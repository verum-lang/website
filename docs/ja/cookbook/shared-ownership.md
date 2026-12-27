---
title: "Shared<T> と Weak<T> による循環参照の解消"
description: "複数所有者のヒープ管理、参照カウント、リークを防ぐ循環参照の解消方法。"
locale: "ja"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/ja/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` が単独所有権を表すのに対し、`Shared<T>` はアトミックな参照カウントによる複数所有権を表します。`Weak<T>` は循環参照を断ち切るために使います。

## クイックスタート {#quick-start}

単独所有されている `Shared<Int>` を `get_mut()` でインプレース変更したあと、クローンして複数のハンドル間で読み取り専用の所有権を共有し、`strong_count()` を確認します：

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### `Shared` を使うべき場面 {#when-to-reach-for-shared}

- 複数のタスクが同じデータを必要とする場合。
- どこからも参照されなくなったときにデータを自動的に解放したい場合。
- 単一の所有者を強制できない（または強制したくない）場合。

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // 強参照カウントを 2 に増やす
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

すべてのクローンは同じペイロードを指します。最後の強所有者がドロップされた時点でペイロードが破棄されます。弱ハンドルはそれより長く生存でき、参照カウント用のアロケーションを保持し続けます。

### `get_mut` による排他アクセス {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

共有読み取りには `borrow()`（または `get()`）を使用してください。`get_mut()` を通じた書き込みには、可変ハンドルであること、強所有者が 1 つであること、および弱ハンドルが 0 個であることが必要です。`is_unique()` が確認するのは強参照カウントのみです。

`core/base/memory.vr` の内部では、`get_mut()` が `strong_count == 1` を確認する間に、弱参照カウントワード上で比較交換（CAS）によりアトミックなロック状態（`WEAK_COUNT_LOCKED`）を取得し、並行する `downgrade()` 呼び出しと直列化します。`T: Clone` のコピーオンライト変更には `make_unique()` を、最後の強所有者であるときに `T` をムーブして取り出すには `try_unwrap()` を使用してください。複数タスクから並行に更新される値には、代わりにアトミックカウンタや同期コンテナを共有してください。

### `Weak` がないと循環参照でリークする {#cycles-leak-without-weak}

子から親へ `Shared` で参照すると、ARC（自動参照カウント）では解消できない循環参照が発生します。

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// 親が子を所有し、子が親を所有する。どちらも参照カウントが 0 にならない。
// メモリリークが発生する。
```

### `Weak` による循環参照の解消 {#break-with-weak}

次の宣言例では、子へのエッジを所有参照とし、親へのリンクを弱参照としています。

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // 非所有参照
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

共有ノードを更新するには明示的なミューテーション API が必要です。上記の所有権トポロジだけでは、クローンしたハンドルを通じた変更は有効になりません。元の強ハンドルが生存している間は、`clone().get_mut().unwrap()` によって一意アクセスを確立することはできないためです。

- `s.downgrade() -> Weak<T>` — 非所有ハンドルを作成します。
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — 対象がまだ生存していれば `Some` を返し、最後の `Shared` がドロップされていれば `None` を返します。
- `Weak` はアロケーションを生かし続けないため、`Shared` と `Weak` のみを含む循環構造は正しく解放されます。

### 典型的なケース {#typical-cases}

| 関係性 | パターン |
|---|---|
| ツリー（親が子を所有） | 親から子へ `Shared`、子から親への逆ポインタに `Weak` |
| オブザーバー | サブジェクトが `List<Weak<Observer>>` を保持し、オブザーバーが `Shared<Subject>`（または何も持たない）を保持 |
| ロード済み値への弱参照を持つキャッシュ | `Map<Key, Weak<Value>>` |
| 共有ノードを持つグラフ | `Shared<Mutex<GraphData>>` — データを一元管理し、循環自体を回避する |

### カウントの参照 {#count-inspection}

```verum
let strong = s.strong_count();      // 現在の Shared クローン数
let weak = s.weak_count();          // 現在の Weak クローン数
```

### スレッド安全性 {#thread-safety}

- `T: Send + Sync` のとき、`Shared<T>` は `Send` かつ `Sync` です。
- クローンおよびドロップはアトミックに行われます。
- **内部可変性には依然として同期が必要です** — マルチタスクからの書き込みには `Mutex<T>` / `RwLock<T>` でラップするか、アトミック型（`AtomicInt`、`AtomicU64`、`AtomicBool`、`AtomicPtr<T>`）を使用してください。

### 落とし穴 — 意図せず循環参照を作ってしまう {#pitfall-accidentally-constructing-a-cycle}

必ず **双方向** を監査してください。`Shared<Parent>` が `List<Shared<Child>>` を保持し、かつ `Shared<Child>` が `Shared<Parent>` を保持している場合、循環参照が発生します。2 本の矢印のうち **一方** は必ず `Weak` にしなければなりません。

### なぜシングルスレッド専用の `Rc<T>` が別に存在しないのか？ {#why-no-separate-single-threaded-rc}

Verum は、アトミックカウンタを備えた単一の参照カウント付きハンドル `Shared<T>` のみを公開しています。そのコストは `.clone()` 時の 1 回の atomic-fetch-add とドロップ時の 1 回の atomic-fetch-sub であり、現代の CPU では通常 1–2 ns 程度です。また、競合のない同一キャッシュライン上のアトミック操作は、周囲のメモリアクセスに比べればほぼ無視できるコストです。

タイトなシングルスレッドループ内でアトミック操作のコストが問題になる稀なケースでは、インラインの代替手段を優先してください。たとえば、`&T` 参照を渡す、親の `Heap<T>` の背後に所有権を保持する、あるいは `Cow.Borrowed` を使用します。こうすることで、並列な参照カウント型を別に設けて隠蔽するのではなく、コストモデルを型境界で明示できます。

### 関連項目 {#see-also}

- **[base → memory](/ja/docs/stdlib/base#heap-shared-cow-pin)** — `Heap`、`Shared`、`Weak`。
- **[mem](/ja/docs/stdlib/mem#shared-atomically-ref-counted)** — 実装の詳細。
- **[共有状態](/ja/docs/cookbook/shared-state)** — マルチタスクでのミューテーションパターン。
