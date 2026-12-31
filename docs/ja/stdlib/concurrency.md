---
sidebar_position: 5
title: concurrency
description: "π計算のプロセスとセッション型 — 形式並行性の基盤。"
status: partial
status_detail: "core-tests/concurrency/{process,session} 全体でインタプリタ適合性テストがパスしており、π 計算の項、自由名、変数捕獲を回避する代入、α 同値性、Clone/Eq、セッション Protocol 双対性、互換性、および構造的等価性をカバーしています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/ja/docs/stdlib/concurrency"
---

# `core.concurrency` — プロセス代数とセッション型 {#core-concurrency-process-algebra-session-types}

並行計算のための形式モデルです。**π計算**（プロセス意味論向け）と**セッション型**（構造化されたプロトコル記述向け）を提供します。どちらのモジュールもコンパイラの `verum_types::pi_calculus` コアおよび `verum_types::session_types` コアのユーザー向けミラーであり、Verum 上で並行プロトコルを直接モデル化して推論するための代数的データ型を提供します。

| ファイル | 内容 |
|---|---|
| `process.vr` | `Process`（π計算）、スマートコンストラクタ、`free_names`、`substitute`、`alpha_eq` |
| `session.vr` | `Protocol`（セッション型）、スマートコンストラクタ、`dual`、`compatible`、`protocols_equal` |

ランタイム並行処理（スレッド、タスク、チャネル）については、[`async`](/ja/docs/stdlib/async) および [`sync`](/ja/docs/stdlib/sync) を参照してください。

## 並行処理モジュールの選択 {#choosing-a-concurrency-module}

| 目的 | モジュール | 提供される機能 |
|---|---|---|
| 非同期タスクの起動、構造化キャンセル、チャネル、select | [`core.async`](./async.md) | `Nursery`、`Future`、`Stream`、有界／無界チャネル、`select` |
| OS スレッドロック、アトミック操作、バリア、待機フリープリミティブ | [`core.sync`](./sync.md) | `Mutex`、`RwLock`、`AtomicInt`、`Once`、`Barrier`、`Condvar` |
| π計算の並行プロセスのモデル化と比較 | `core.concurrency.process` | `Process` AST、`free_names`、変数捕獲を回避する `substitute`、`alpha_eq` |
| 二者間通信プロトコルの仕様記述と検証 | `core.concurrency.session` | セッション `Protocol` AST、`dual`、`compatible`、構造的な `protocols_equal` |

## クイックスタート {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π計算の α同値性は束縛チャネル名の綴りの違いを無視します
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. セッション型の双対性により相補的なクライアント／サーバプロトコルを検証します
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π計算 — `process.vr` {#π-calculus-process-vr}

### `Process` 項代数 {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — 不活性プロセス
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — 並列合成
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — 名前制限
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — x 上で値 y を送信
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — x 上で受信し z に束縛
    | Replicate { inner: Heap<Process> };                                // !P      — 無限複製
```

`Process` は `PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装しています。`PartialEq` / `Eq` は**構造的（構文的）**等価性を検査する点に注意してください。`(νx) P` と `(νy) P[x:=y]` は `==` では不等と判定されます。α同値性には `alpha_eq` を使用してください。

### スマートコンストラクタ {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### 自由名、代入、および α同値性 {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // 変数捕獲を回避する代入
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // ド・ブラウン・レベルに基づく α同値性
```

- `free_names` は、囲んでいる `Restrict` または `Recv` の束縛子のスコープ外に現れるすべてのチャネル名、メッセージ名、オブジェクト名を収集します。
- `substitute` は `from` の自由出現を `to` で置き換え、`to` を捕獲してしまう束縛子（`Restrict` または `Recv`）を αリネームします。
- `alpha_eq` はド・ブラウン・レベルを用いて両方の木を並列に走査し、束縛名の一貫した名前付け替えのもとで 2 つのプロセスを比較します。

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // 構造的 Eq は束縛子の綴りをそのまま比較する
```

### COMM 規則 {#comm-rule}

π計算の特徴的な簡約規則です。

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

これはそのまま次のように対応します。チャネル名が一致する場合、`proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))` は `proc_par(p, substitute(q, "z", "y"))` に簡約されます。

---

## セッション型 — `session.vr` {#session-types-session-vr}

型レベルで通信プロトコルを記述します。セッション型は、チャネルの端点が従うことを約束する「契約」です。

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — T を送信し、その後 Rest を実行
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — T を受信し、その後 Rest を実行
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — 選択肢を提示
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — 選択を行う
    | End;                                                    // プロトコルの終了
```

`Protocol` は `PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装しています。

### スマートコンストラクタ {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### 双対性と互換性 {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // protocols_equal(dual(a), b) のとき、かつそのときに限り互換
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### 例 — ログイン後にクエリを実行するプロトコル {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// クライアント側の視点
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // 成功分岐
                 recv("ErrorCode", end())));       // 失敗分岐

// サーバ側の視点は dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

コンパイラの `verum_types::session_types` モジュールはこのセッション型代数を用いてチャネルプロトコルを解析し、デッドロック、ハンドシェイク漏れ、プロトコル不一致を静的に検出します。

---

## なぜここに形式モデルがあるのか {#why-formal-models-live-here}

π計算とセッション型はランタイムプリミティブではなく、**意味論的基盤**です。これらは Verum のデータ型として公開されているため、次のことが可能です。

- 実装前に並行システムを記号的に**モデル化**する。
- 具体的な実装がその仕様を詳細化していることを**検証**する。
- 異なる並行計算体系（CSP ↔ π計算 ↔ アクター）を用いるシステム間で**変換**する。
- 項代数と標準的な双模倣技法を用いて**性質を証明**する（デッドロック自由性、クローズ後のチャネル不使用、進行性）。

## よくあるパターン {#common-patterns}

### 有限展開によるクライアント・サーバプロトコル {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// エコーサーバの有限プレフィックス展開: Int を受信し、Int を送り返す操作を繰り返す。
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### 分岐：「成功または失敗のいずれか」 {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` と `select` の違いは次のとおりです。

- **`offer(a, b)`**（`S₁ ⊕ S₂`） — 「相手側に選択肢を提示し、どちらが選ばれてもこちらが処理する」（外部選択）。
- **`select(a, b)`**（`S₁ & S₂`） — 「こちらが分岐を選択し、相手側が選ばれた側を処理する」（内部選択）。

`dual` はこの向きの反転に合わせて `offer` ↔ `select` および `send` ↔ `recv` を入れ替え、`dual(dual(p)) == p` が成り立ちます。

### 線形性検査 {#linearity-checking}

セッション型は**線形性**をエンコードします。つまり、各チャネルハンドルは後続プロトコルへ進む前に、ステップごとに厳密に 1 回だけ使用されます。

- `End` の後にチャネルが使用されないこと。
- ステップが残っているのにチャネルが未使用のまま放置されないこと。
- 単一ステップのハンドルに対して二重送信や二重受信が行われないこと。

## ランタイムとの相互作用 {#interaction-with-the-runtime}

実行時には、セッション型付きのコードは通常のチャネル操作（`send`、`recv`、`Select`/`Offer` タグに対するパターンマッチ）にコンパイルされます。セッション型は**消去**され、残るのは通常の（`Sender<T>`, `Receiver<T>`）ペア以上のオーバーヘッドを伴わない型付きチャネルプロトコルだけです。

ランタイム層については [`stdlib/async`](/ja/docs/stdlib/async)、日常的な利用法については [cookbook/channels](/ja/docs/cookbook/channels) を参照してください。

## 拡張形式 {#extended-forms}

### π計算の合同関係 {#π-calculus-congruences}

COMM 規則は中核となる構造的簡約であり、標準的な構造的合同関係（congruence）がそれを拡張します。

```
P | 0 ≡ P                                (恒等則)
P | Q ≡ Q | P                            (交換則)
(P | Q) | R ≡ P | (Q | R)                (結合則)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (スコープ押し出し)
(νx)(νy)P ≡ (νy)(νx)P                    (制限の交換)
!P ≡ P | !P                              (複製の展開)
```

これらの合同関係は定義的なものです。`core.concurrency.process` は項代数、`free_names`、変数捕獲を回避する `substitute`、および `alpha_eq` を提供します。簡約器や合同判定は、これらのプリミティブと `Process` 上のパターンマッチから構築してください。

### 二者間セッション型とマルチパーティセッション型 {#binary-vs-multi-party-session-types}

`core.concurrency.session` は、単一相手の双対性（`dual`）によって互換性を決定する**二者間（バイナリ）**セッション型をモデル化します。マルチパーティ（N 者間）プロトコルは、グローバルなプロトコル仕様をロールごとのローカルセッション型へ射影することで扱います。

## ステータス {#status}

| ファイル | ステータス | 適合性スイート |
|---|---|---|
| `mod.vr` | **partial** | —（アンブレラ再エクスポート） |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## 相互参照 {#cross-references}

- **[async](/ja/docs/stdlib/async)** — チャネル（`Sender`/`Receiver`）のランタイム実装。
- **[sync](/ja/docs/stdlib/sync)** — より低レベルな同期プリミティブ。
- **[logic](/ja/docs/stdlib/logic)** — 線形論理。セッション型の背後にあるメタ理論（セッション型はカリー＝ハワード対応における線形論理の命題に対応します）。
- **[control](/ja/docs/stdlib/control)** — 限定継続。セッションプロトコルのエンコードに使用できます。
- **[cookbook/channels](/ja/docs/cookbook/channels)** — 日常的なチャネルの使い方。
- **[language/async-concurrency](/ja/docs/language/async-concurrency)** — ランタイムの公開インタフェース。
