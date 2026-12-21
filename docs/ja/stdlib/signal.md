---
title: "signal"
description: "Linux および macOS でのプロセスシグナルの購読"
status: partial
locale: "ja"
canonicalId: "stdlib/signal"
canonicalSha256: "815ca6cc3481298b"
slug: "/ja/docs/stdlib/signal"
---

# `core.signal` {#core-signal}

Linux および macOS では、`core.signal` を使用してプロセスシグナルを待機したり、複数回の配送にわたって購読を開いたまま維持したりできます。シグナル名は `core.sys.signal.Signal` で定義されています。

## 単一シグナルの待機 {#wait-for-one-signal}

| 関数 | 成功時の結果 |
| --- | --- |
| `ctrl_c()` | `Signal.Int` 受信後に `()` |
| `terminate()` | `Signal.Term` 受信後に `()` |
| `hup()` | `Signal.Hup` 受信後に `()` |
| `shutdown_signals()` | 最初に観測された `Signal.Int`、`Signal.Term`、または `Signal.Hup` |
| `wait_for(signals)` | 指定されたスライスから受信した 1 つのシグナル |

各関数は非同期であり、エラー型 `SignalStreamError` を持つ `Result` を返します（`ctrl_c`・`terminate`・`hup` は `Result<(), SignalStreamError>`、`shutdown_signals`・`wait_for` は `Result<Signal, SignalStreamError>`）。`wait_for` は空のスライスに対して `SignalStreamError.EmptySubscription` を返します。

## 購読の継続 {#keep-a-subscription-open}

`signal_stream(signals)` は要求されたシグナルを登録し、`Result<SignalStream, SignalStreamError>` を返します。ターミナルアプリケーションはウィンドウサイズ変更を一度購読すれば、他の入力と並べてそのストリームを保持し続けることができます。

```verum
mount core.signal.{signal_stream, SignalStream, SignalStreamError};
mount core.sys.signal.Signal;

fn window_changes() -> Result<SignalStream, SignalStreamError> {
    let signals = [Signal.Winch];
    signal_stream(&signals)
}
```

- `stream.try_next()` は保留中の通知があれば `Result.Ok(Maybe.Some(signal))` を、なければ `Result.Ok(Maybe.None)` を返します。レジストリロックを取得し、配送を待たずに戻ります。
- `stream.next().await` は配送時に `Maybe.Some(Result.Ok(signal))` を、ポーリング失敗時に `Maybe.Some(Result.Err(error))` を返します。空のストリームは即座に `Maybe.None` を返します。アクティブなストリームは保留中の通知がない場合、非同期の 20 ms スリープ後に再ポーリングします。
- `SignalStream` は要素型 `Result<Signal, SignalStreamError>` で `AsyncIterator` を実装します。

各購読は現在の配送状態から開始します。2 つの重複する購読はどちらも後の配送を観測でき、一方をポーリングしても他方の通知は利用可能なまま残ります。入力内で同じシグナルを繰り返すと、そのシグナルに対する 1 つの購読が作成されます。複数回の配送が 1 つの通知に統合される場合があります。

## 登録とエラー {#registration-and-errors}

プロセスは各カーネルウォッチを自身の生存期間中保持し、個々のストリームがドロップされた後も維持します。同じシグナルの処理方法（disposition）を直接変更する場合は、その所有者と調整してください。セットの登録が途中で失敗した場合、すでに成功した登録はプロセスによって所有されたまま残ります。

`SignalStreamError.Uncatchable(signal)` は `Signal.Kill` または `Signal.Stop` を識別します。`SignalStreamError.OperatingSystem(signal, error)` はウォッチの登録またはポーリング時のプラットフォームエラーを保持します。`SignalStreamError.Poisoned` は破損したレジストリロックを報告します。`SignalStreamError.SequenceExhausted(signal)` はそのシグナルの通知シーケンスが枯渇したことを報告します。

## 自動コールバック {#automatic-callbacks}

macOS および Linux では、`core.sys.signal.on_signal(signal, handler)` がキャプチャなしの同期 `fn()` を登録します。ランタイムワーカーが OS からの通知を受け取り、現在のコールバックを呼び出します。ワーカーが実行される前にプロセスが同じシグナルを複数回受信する場合があります。コールバックはそのバッチに対して 1 回実行されます。後続の登録は、以降の配送に対するコールバックを置き換えます。

`raise_signal` はワーカーがコールバックを呼び出す前に戻ることがあります。完了を観測する必要がある呼び出し元は、ハンドラによって更新されるアトミックカウンタまたは `core.sys.signal.SignalFlag`（`set()`、`clear()`、`take()`、`is_set()`）を待機できます。

`core.shell.signal.SignalGuard.install(signal, handler)` はコールバックをガードに関連付けます。現在のガードを解放すると以前の OS の処理方法が復元されます。古いガードを解放しても、その置き換え先がアクティブなまま残ります。データをキャプチャするコールバックを `on_signal` に渡すと `SignalError.RequiresOwnedRegistration(signal)` が返されます。そのようなコールバックがいつどこで実行されるかを制御するには、スコープ付き登録を使用してください。

## スコープ付きコールバック配送 {#scoped-callback-delivery}

macOS および Linux では、`core.sys.signal.SignalRegistration.install(signal, handler)` がウォッチを取得し、同期 `fn()` を `affine` な登録オブジェクトに格納します。ハンドラはその登録の間有効なデータをキャプチャできます。ハンドラを実行すべきスレッドで `dispatch_pending()` を呼び出してください。空でないシグナルバッチに対して 1 回コールバックを実行した後は `Result.Ok(true)` を、ウォッチが静かなときは `Result.Ok(false)` を返します。

`registration.replace(handler)` は新しいコールバックを持つ登録を返します。新しいコールバックは保留中の通知を受信します。`close()`（または登録のドロップ）は以前の処理方法を復元します。スコープ付き登録は、他のウォッチおよび生の `ignore_signal`・`reset_signal` 操作がその処理方法を変更するのを防ぎます。アクティブなウォッチがない場合、`ignore_signal` は OS の無視アクションを設定し、`reset_signal` はデフォルトアクションを復元します。どちらも `Signal.Kill` と `Signal.Stop` を拒否します。

キャプチャ付きハンドラをインストールするスタンドアロンのネイティブ Linux AArch64 アプリケーションは、現在リンク時に停止します。その割り当て経路および例外経路がメモリ関数・I/O 関数および POSIX スレッドローカルストレージ API を参照しているためです。
