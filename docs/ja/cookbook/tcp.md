---
title: "TCP エコーサーバー"
description: "完全なブロッキングエコーサーバーとクライアント、バイトストリームのフレーミング、部分 I/O、およびソケットエラー。"
locale: "ja"
canonicalId: "cookbook/tcp"
canonicalSha256: "8cb669eb7ed45edc"
slug: "/ja/docs/cookbook/tcp"
---

# TCP エコーサーバー {#tcp-echo-server}

TCP は順序付けられたバイトストリームを転送します。1 回の書き込みが複数回の読み込みで届くこともあれば、複数回の書き込みが 1 回の読み込みで届くこともあります。アプリケーションプロトコルは独自のメッセージ境界を規定しなければなりません。

以下のプログラムはブロッキングソケットを使用し、1 つの接続を処理します。これらはトランスポートの挙動を理解するための出発点です。並行受け入れ、リクエストデッドライン、キャンセル、およびドレインには追加のサーバーロジックが必要です。[Weft のリスナー](/ja/docs/stdlib/net/weft/listener)を参照してください。

非同期リスナーでは、`accept_async().await` が 1 つの接続を待機します。エグゼキュータや `select` アームが accept を明示的にポーリングする必要がある場合は、`accept_future()` を使用してください。空のリスナーは `Pending` を返します。ペンディング中の future をドロップしてもリスナーは開いたままとなり、キューに溜まった接続は後続の accept で取得できます。`Ready` になった後は、次の接続のために新しい future を作成してください。

## サーバー {#server}

この完全なプログラムを cog の `src/main.vr` に保存し、`verum run --tier interpret` を実行してください。ループバックインターフェースにバインドし、1 つのクライアントを受け入れて受信したチャンクをそのままエコーバックし、クライアントが書き込み側を閉じると終了します。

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

`read` は先頭の `count` バイトのみを初期化します。サーバーはバッファの未使用部分ではなくそのプレフィックスだけを書き戻すため、接続中に送信されるバイト数に応じてメモリ使用量が増えることはありません。

## クライアント {#client}

サーバーが待機している状態で、別の cog からこの 2 つ目の完全なプログラムを実行してください。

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

クライアントは応答の長さを知っているため、`read_exact` を使用しています。書き込み側をシャットダウンすることで、応答を受け取るための読み込み側を開いたままサーバーに入力の終了を通知できます。接続を開いたまま維持するプロトコルでは、代わりに長さプレフィックスやデリミタなどの別の境界方式が必要です。

## 部分的な操作と空のバッファ {#partial-operations-and-empty-buffers}

`write` はトランスポートに受け入れられたバイト数を返します。この数値は渡したスライスより小さい場合があります。`Write.write_all` はすべてのバイトが書き込まれるかエラーが発生するまで操作を繰り返し、進捗ゼロの書き込みはエラーとします。書き込みの成功はローカルのトランスポートがデータを受け入れたことを意味するだけであり、リモートのアプリケーションがそれを処理または永続化したことを保証するものではありません。

`read` は要求より少ないバイト数を返すことがあります。空でない宛先バッファに対して `Ok(0)` が返された場合、ピアが書き込み側を閉じたことを意味します。空の宛先バッファに対してもゼロが返されるため、切断の検出には使用できません。`Read.read_exact` は宛先全体を満たすか、予期しない入力終了を含むエラーを報告します。

同期操作は `List<Byte>` や固定長配列へのスライスを含むバイトスライスを受け付けます。観測可能な単位はコンテナの内部表現に依存しないバイトです。ゼロバイトを含むバイナリデータをテキスト経由で変換してはなりません。

## タイムアウトとエラー処理 {#timeouts-and-error-handling}

`set_read_timeout` と `set_write_timeout` は `Maybe.Some(milliseconds)` を受け取り、`Maybe.None` で対応するソケットタイムアウトを無効にします。これらは個々のブロッキング操作に対するソケットレベルの制限であり、リクエスト全体にデッドラインを課すものではなく、接続（connect）操作には別のライフサイクルがあります。

エラーは `StreamError` 値です。`error.kind()` を調べて `IoErrorKind` を取得してください。架空の `IoError.Timeout` や `IoError.Cancelled` バリアントでパターンマッチしてはいけません。ソケットタイムアウトは、オペレーティングシステムに応じて `WouldBlock` または `TimedOut` として表面化することがあります。

| エラー種別 | 意味と対処 |
|---|---|
| `WouldBlock`、`TimedOut` | ソケットの動作制約内に進捗がありませんでした。アプリケーションのリトライまたはデッドライン方針を適用します。 |
| `ConnectionReset`、`BrokenPipe` | 試行した操作において接続がもはや使用できません。そのセッションを終了します。 |
| `ConnectionRefused` | 接続先が接続を拒否しました。リトライ回数とバックオフを制限します。 |
| `AddrInUse` | バインドアドレスがすでに使用中です。別の空きアドレスを選ぶか、リスナー共有を意図的に構成します。 |
| `Interrupted` | システムコールが割り込まれました。アプリケーションがまだ操作を許可している間のみリトライします。 |
| `UnexpectedEof` | `read_exact` が完了する前にピアがストリームを終了しました。メッセージは途中で切り詰められたものとして扱います。 |

## ソケットオプションと並行サービス {#socket-options-and-concurrent-services}

`set_nodelay(true)` は Nagle のアルゴリズムを無効にします。プロトコルのレイテンシとパケットサイズの要件に基づいて選択してください。`set_keepalive(true)` は TCP キープアライブを有効にしますが、アプリケーションのデッドラインを置き換えるものではありません。

`TcpListener` はバインドされたソケットを所有します。リスナーを値渡しすると所有権が移動します。接続の受け入れやローカルアドレスの参照を行うには借用してください。所有者をドロップするとリスナーは閉じられます。

バックログとリスナー共有は、バインド時に `TcpListener.bind_with_backlog(address, backlog)` または `TcpListener.bind_reuseport(address)` で指定します。リッスンバックログはカーネルのキュー上限であり、アクティブなアプリケーションハンドラ数の上限ではありません。後者は別途強制してください。

非同期 I/O プロトコルは `List<Byte>` バッファを使用します。その読み込み操作は受信バイトを末尾に追記しますが、上記の同期 `Read` 操作は渡された可変スライスを上書きします。これらのバッファ契約を取り違えないでください。また、ブロッキングな accept ループを並行サービスへ書き換える前に、[先行実行される非同期呼び出しとタスクハンドル](/ja/docs/cookbook/async-basics)も確認してください。`async` 修飾子だけでは並行処理、キャンセル時のクリーンアップ、および有界ドレインは実現されません。

## 関連項目 {#see-also}

- [ネットワーク API](/ja/docs/stdlib/net)
- [Weft リスナーと接続制限](/ja/docs/stdlib/net/weft/listener)
- [async / await の基本](/ja/docs/cookbook/async-basics)
- [エラー処理](/ja/docs/language/error-handling)
