---
title: "TCP エコーサーバー"
description: "完全なブロッキングエコーサーバーとクライアント、バイトストリームのフレーミング、部分 I/O、およびソケットエラーの扱い。"
locale: "ja"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/ja/docs/cookbook/tcp"
---

# TCP エコーサーバー {#tcp-echo-server}

TCP は順序付けられたバイトストリームを伝送します。1 回の書き込みが複数回の読み込みに分かれて届くこともあれば、複数回の書き込みが 1 回の読み込みにまとまって届くこともあります。メッセージ境界はアプリケーションプロトコル側で定義する必要があります。

以下のプログラムはブロッキングソケットを使用し、単一の接続のみを処理します。トランスポートの挙動を理解するための出発点としてご覧ください。並行接続の受け入れ制御、リクエストデッドライン、キャンセル、およびドレイン処理には追加のサーバーロジックが必要です。[Weft のリスナー](/ja/docs/stdlib/net/weft/listener)を参照してください。

非同期リスナーでは、`accept_async().await` で 1 件の接続を待機します。エグゼキュータや `select` アームから明示的に accept をポーリングする必要がある場合は、`accept_future()` を使用してください。待機中の接続がないリスナーは `Pending` を返します。保留中のフューチャーをドロップしてもリスナーは開いたままとなり、キューに入った接続はその後の accept で引き続き受け取れます。`Ready` を返した後は次の接続用に新しいフューチャーを作成してください。完了済みの `TcpAcceptFut` を再度ポーリングするとパニックします。キャンセルに対応した accept には `accept_cancellable(&token)` を使用します。

## サーバー {#server}

この完全なプログラムを cog の `src/main.vr` に保存し、`verum run --tier interpret` を実行します。ループバックインターフェースにバインドしてクライアント 1 件を受け入れ、受信したチャンクをそのままエコーバックし、クライアントが書き込み側を閉じると終了します。

```verum
mount core.net.tcp.{TcpListener, TcpStream};
mount core.io.protocols.{Read, Write, StreamError};

fn echo_once() -> Result<(), StreamError> {
    let listener = TcpListener.bind("127.0.0.1:7777")?;
    print("listening on 127.0.0.1:7777");
    let (accepted, _) = listener.accept()?;
    let mut stream: TcpStream = accepted;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;

    let mut buffer: List<Byte> = List.with_capacity(4096);
    while buffer.len() < 4096 { buffer.push(0); }
    loop {
        let count = stream.read(buffer.as_mut_slice())?;
        if count == 0 { break; }
        stream.write_all(&buffer.as_slice()[..count])?;
    }
    Result.Ok(())
}

fn main() {
    echo_once().unwrap();
}
```

`read` が書き込むのは先頭 `count` バイトのみです。サーバーはバッファの未使用部分ではなく、その先頭部分だけを書き戻します。したがって、接続中に送受信されるバイト数が増えてもメモリ使用量は増加しません。

## クライアント {#client}

サーバーが待機している間に、別の cog から次の完全なプログラムを実行します。

```verum
mount core.net.tcp.{TcpStream, Shutdown};
mount core.io.protocols.{Read, Write, StreamError};

fn ping() -> Result<(), StreamError> {
    let mut stream = TcpStream.connect("127.0.0.1:7777")?;
    stream.set_read_timeout(Maybe.Some(5000))?;
    stream.set_write_timeout(Maybe.Some(5000))?;
    stream.write_all("ping\n".as_bytes())?;
    stream.shutdown(Shutdown.Write)?;

    let mut reply: [Byte; 5] = [0; 5];
    stream.read_exact(&mut reply[..])?;
    assert_eq(Text.from_utf8(&reply[..]).unwrap(), "ping\n");
    Result.Ok(())
}

fn main() {
    ping().unwrap();
    print("echo received");
}
```

クライアントは応答の長さを知っているため `read_exact` を使っています。書き込み側だけをシャットダウンすることで、応答を受け取る読み込み側を維持したままサーバーに入力終了を通知できます。接続を維持し続けるプロトコルでは、代わりに長さプレフィックスや区切り文字などの別の境界方式が必要です。

## 部分的な操作と空バッファ {#partial-operations-and-empty-buffers}

`write` はトランスポートに受け入れられたバイト数を返します。この値は渡したスライスの長さより小さい場合があります（1 回のブロッキング呼び出しでステージングされるのはシステムコールあたり最大 4096 バイトです）。`Write.write_all` はすべてのバイトが書き込まれるかエラーが発生するまで操作を繰り返し、1 バイトも進まない書き込みに対しては `WriteZero` を返します。書き込みの成功はローカルトランスポートがデータを受け入れたことを意味するだけであり、リモートアプリケーションが処理または永続化したことを保証するものではありません。

`read` は要求より少ないバイト数を返すことがあります。空でない宛先バッファに対して `Ok(0)` が返された場合、ピアが書き込み側を閉じたことを意味します。空の宛先バッファでも `0` が返されるため、切断検出には使えません。`Read.read_exact` は宛先バッファ全体を満たすか、予期しない入力終了時の `UnexpectedEof` を含むエラーを報告します。

同期操作は、`List<Byte>` や固定長配列へのスライスを含むバイトスライスを受け取ります。観測される単位はコンテナの内部表現に依存しないバイトです。ゼロバイトを含むバイナリデータをテキスト経由で変換してはなりません。

## タイムアウトとエラー処理 {#timeouts-and-error-handling}

`set_read_timeout` と `set_write_timeout` は `Maybe.Some(milliseconds)` を受け取り、`Maybe.None` を渡すと対応するソケットタイムアウトを無効にします。これらは個々のブロッキング操作に対するソケットレベルの上限であり、リクエスト全体に対するデッドラインを設定するものではありません。最初の接続ハンドシェイク自体に時間制限を設けるには `TcpStream.connect_timeout(address, timeout_ms)` を使用します。この関数は解決されたすべてのエンドポイント全体に対して単一のミリ秒予算を適用し（同期的な名前解決も予算に算入されます）、ブロッキング `TcpStream` を返します。

エラーは `StreamError` 値です（`core.io` では `IoError` として再エクスポートされます）。`error.kind()` を調べて `IoErrorKind` を取得してください。存在しない `IoError.Timeout` や `IoError.Cancelled` バリアントでパターンマッチしてはいけません。ソケットタイムアウトは OS によって `WouldBlock` または `TimedOut` として現れます。

| エラー種別 | 意味と対処 |
|---|---|
| `WouldBlock`, `TimedOut` | ソケットの動作制約内で処理が進みませんでした。アプリケーションのリトライまたはデッドライン方針を適用します。 |
| `ConnectionReset`, `BrokenPipe` | 試みた操作に対して接続はもはや使用できません。そのセッションを終了します。 |
| `ConnectionRefused` | 接続先が接続を拒否しました。回数制限付きのリトライとバックオフを行います。 |
| `AddrInUse` | バインドアドレスが既に使用中です。空いているアドレスを選ぶか、意図的にリスナー共有を構成します。 |
| `Interrupted` | システムコールが割り込まれました。アプリケーションがその操作をまだ許可している間だけリトライします。 |
| `UnexpectedEof` | `read_exact` の完了前にピアがストリームを終了しました。メッセージが途中で途切れたものとして扱います。 |

## ソケットオプションと並行サービス {#socket-options-and-concurrent-services}

`set_nodelay(true)` は Nagle アルゴリズムを無効にします。プロトコルのレイテンシ要件とパケットサイズ要件に基づいて選択してください。`set_keepalive(true)` は TCP キープアライブを有効にしますが、アプリケーションレベルのデッドラインを置き換えるものではありません。

`TcpListener` と `TcpStream` は、バインド済みまたは接続済みのソケットを所有する `affine` リソース型です。いずれのハンドルも値渡しすると所有権が移動します。接続の受け入れや `local_addr()` の参照にはリスナーを借用してください。所有者がドロップされると、背後のファイルディスクリプタが閉じられます。

バックログとリスナー共有はバインド時に `TcpListener.bind_with_backlog(address, backlog)`（デフォルトのバックログは 1024）または `TcpListener.bind_reuseport(address)` で指定します。listen バックログはカーネルのキュー上限であり、アクティブなアプリケーションハンドラ数の上限ではありません。後者は別途強制してください。

非同期 I/O サーフェス（`AsyncRead`、`AsyncWrite`、`read_async`、`write_async`、`write_all_bytes`、`read_cancellable`、`write_cancellable`）は `List<Byte>` バッファ（`write_all_bytes` では `&[Byte]`）を扱います。`AsyncRead.poll_read` と `read_async` は最大 `buf.capacity()` バイト（1 回のポーリングあたり上限 64 KiB）を読み取り、受信バイトを `buf` の末尾に追記するため、あらかじめ `List.with_capacity(...)` で容量を確保してください。一方、同期の `Read.read` は渡された可変スライスを上書きします。これら 2 つのバッファ契約を混同しないでください。また、ブロッキングな accept ループを並行サービスへ書き換える前に、[先行評価される非同期呼び出しとタスクハンドル](/ja/docs/cookbook/async-basics)を確認してください。`async` 修飾子を付けるだけでは、並行処理・キャンセル時の後片付け・有界なドレイン処理は実現されません。

## 関連項目 {#see-also}

- [ネットワーク API](/ja/docs/stdlib/net)
- [Weft のリスナーと接続数制限](/ja/docs/stdlib/net/weft/listener)
- [async / await の基礎](/ja/docs/cookbook/async-basics)
- [エラー処理](/ja/docs/language/error-handling)
