---
sidebar_position: 5
title: concurrency
description: "π計算のプロセスとセッション型 — 形式並行性の基盤。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/ja/docs/stdlib/concurrency"
---

# `core.concurrency` — プロセス代数とセッション型 {#core-concurrency-process-algebra-session-types}

並行計算のための形式モデルです。**π計算**（プロセス意味論向け）と**セッション型**（構造化されたプロトコル記述向け）を提供します。コンパイラ内部でのデッドロック自由性解析や、型レベルでプロトコルを推論するユーザーコードで利用されます。

| ファイル | 内容 |
|---|---|
| `process.vr` | `Process`（π計算）、`substitute` |
| `session.vr` | `Protocol`（セッション型）、`dual`、`compatible` |

ランタイム並行処理（スレッド、タスク、チャネル）については、[`async`](/ja/docs/stdlib/async) および [`sync`](/ja/docs/stdlib/sync) を参照してください。

---

## π計算 — `process.vr` {#π-calculus-process-vr}

### `Process` 項代数 {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — 不活性プロセス
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — 並列合成
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — 名前制限
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — x 上で値 y を送信
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — x 上で受信し z に束縛
    | Replicate{ inner: Heap<Process> };                                 // !P      — 無限複製
```

### スマートコンストラクタ {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### 代入 {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // 変数捕獲を回避する代入
```

### COMM 規則 {#comm-rule}

π計算の特徴的な簡約規則です。

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

これはそのまま次のように対応します。チャネル名が一致する場合、`proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))` は `proc_par(P, substitute(Q, "z", "y"))` に簡約されます。

---

## セッション型 — `session.vr` {#session-types-session-vr}

型レベルで通信プロトコルを記述します。セッション型は、チャネルが従うことを約束する「契約」です。

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — T を送信し、その後 Rest を実行
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — T を受信し、その後 Rest を実行
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 選択肢を提示
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 選択を行う
    | End;                                                  // プロトコルの終了
```

### スマートコンストラクタ {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### 双対性と互換性 {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // b == dual(a) のとき、かつそのときに限り互換
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### 例 — ログイン後にクエリを実行するプロトコル {#example-login-then-query-protocol}

```verum
// クライアント側の視点
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 成功分岐
                 recv("ErrorCode", end())));       // 失敗分岐

// サーバ側の視点は厳密に dual(client) である必要があります:
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

コンパイラは `verum_types.session_types` モジュール内でセッション型を使用して `async` コードにおけるチャネル使用を型検査し、デッドロック、ハンドシェイク漏れ、プロトコル違反をコンパイル時に検出します。

---

## なぜここに形式モデルがあるのか {#why-formal-models-live-here}

π計算とセッション型はランタイムプリミティブではなく、**意味論的基盤**です。これらは Verum のデータ型として公開されているため、次のことが可能です。

- 実装前に並行システムを記号的に**モデル化**する。
- 具体的な実装がその仕様を詳細化していることを**検証**する。
- 異なる並行計算体系（CSP ↔ π計算 ↔ アクター）を用いるシステム間で**変換**する。
- 項代数と標準的な双模倣タクティクスを用いて**性質を証明**する（デッドロック自由性、クローズ後のチャネル不使用、進行性）。

コンパイラ自身の `verum_types.session_types` モジュールもこのデータを用いて `async` コード内の**チャネル使用を型検査**しており、プログラマがチャネルのプロトコルを宣言した箇所では、デッドロック、ハンドシェイク漏れ、プロトコル違反がコンパイル時に検出されます。

## よくあるパターン {#common-patterns}

### 再帰を伴うクライアント・サーバプロトコル {#a-client-server-protocol-with-recursion}

```verum
// エコーサーバ: Int を受信し、Int を送り返す操作を繰り返す。
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* tail */) };
    // 真の再帰プリミティブがない場合、繰り返し回数は複製（replication）
    // または展開された有限プレフィックスとして表現します。
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 分岐：「成功または失敗のいずれか」 {#branching-either-succeed-or-fail}

```verum
// クライアントが認証情報を送信し、続いてサーバが以下を提示します:
//   - 成功: ユーザーデータを送信して終了
//   - 失敗: エラーコードを送信して終了
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` と `select` の違いは次のとおりです。

- **`offer(a, b)`** — 「相手側が選択し、こちらはどちらが選ばれても処理する」（外部選択）。
- **`select(a, b)`** — 「こちらが選択し、相手側はどちらが選ばれても処理する」（内部選択）。

`dual` は、この向きの反転に合わせて `offer` ↔ `select` を入れ替えます。

### 線形性検査 {#linearity-checking}

セッション型は**線形性**をエンコードします。つまり、各チャネルハンドルは消費されるまでに厳密に 1 回だけ使用できます。チェッカは以下を保証します。

- `end` の後にチャネルが使用されないこと。
- 未使用のチャネルが残されないこと（`End` プロトコルを除く）。
- 単一のハンドルに対して二重送信や二重受信が行われないこと。

## ランタイムとの相互作用 {#interaction-with-the-runtime}

実行時には、セッション型付きのコードは通常のチャネル操作（`send`、`recv`、`Select`/`Offer` タグに対するパターンマッチ）にコンパイルされます。セッション型は**消去**され、残るのは通常の（`Sender<T>`, `Receiver<T>`）ペア以上のオーバーヘッドを伴わない率直な型付きチャネルプロトコルだけです。

ランタイム層については [`stdlib/async`](/ja/docs/stdlib/async)、日常的な利用法については [cookbook/channels](/ja/docs/cookbook/channels) を参照してください。

## 拡張形式 {#extended-forms}

### π計算の簡約 {#π-calculus-reductions}

COMM 規則は唯一の構造的簡約であり、合同関係（congruence）がそれを拡張します。

```
P | 0 ≡ P                                (恒等則)
P | Q ≡ Q | P                            (交換則)
(P | Q) | R ≡ P | (Q | R)                (結合則)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (スコープ押し出し)
(νx)(νy)P ≡ (νy)(νx)P                    (制限の交換)
!P ≡ P | !P                              (複製の展開)
```

これらの合同関係は定義的なものです。本モジュールが提供するのは項代数と変数捕獲を回避する `substitute` であり、簡約器や合同判定オラクルは提供しません。それらの操作は `substitute` と `Process` 上のパターンマッチから構築してください。

### マルチパーティセッション型 {#multi-party-session-types}

2 者間プロトコルには単一の双対性で十分ですが、N 者間プロトコルには**グローバル型**を用います。グローバル型は各ロールのローカル型へと射影されます。Verum の現在のモデルは二者間（バイナリ）セッション型のみをサポートしており、マルチパーティ拡張は実験的です（`vcs/specs/L3-extended/multi_party/` を参照）。

## 相互参照 {#cross-references}

- **[async](/ja/docs/stdlib/async)** — チャネル（`Sender`/`Receiver`）のランタイム実装。
- **[sync](/ja/docs/stdlib/sync)** — より低レベルな同期プリミティブ。
- **[logic](/ja/docs/stdlib/logic)** — 線形論理。セッション型の背後にあるメタ理論（セッション型はカリー＝ハワード風の対応における線形論理の命題です）。
- **[control](/ja/docs/stdlib/control)** — 限定継続。セッションプロトコルのエンコードに使用できます。
- **[cookbook/channels](/ja/docs/cookbook/channels)** — 日常的なチャネルの使い方。
- **[language/async-concurrency](/ja/docs/language/async-concurrency)** — ランタイムの公開インタフェース。
