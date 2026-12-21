---
sidebar_position: 9
title: "トランスポート — バイト全二重プロトコル"
description: "WeftTransport — キャンセル対応の読み取り、フェーズデッドライン、および TcpStream に対するブランケット実装を備えた、List<Byte> ベースの抽象バイト全二重プロトコル。"
locale: "ja"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/ja/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 コネクションパイプラインが、プレーン TCP、TLS でラップされた TCP、およびその他のバイト全二重キャリアの上で一様に動作するための基盤です。

ソース: `core/net/weft/transport.vr`。

## `WeftTransport` — バイト全二重プロトコル {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// ログ記録、トレーシング、アクセスリスト用のピアアドレス。
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// ノンブロッキング読み取りを 1 回試行します。`Pending` は `buf` を変更せずに
    /// 再ポーリングを要求し、試行間でキャンセルと期限を観測可能に保ちます。
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// キャンセル可能な読み取り。外側の Result はキャンセルチャネル、
    /// 内側の Result は通常の読み取り結果です。コネクションパイプラインが
    /// これを駆動することで、リスナーのシャットダウントークンが
    /// 有界時間内に待機中の読み取りへ到達します。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 書き込みを 1 回試行し、受け入れられたバイト数を報告します。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// フレームの所有権を受け取り、すべてのバイトの書き込み完了後に成功を返します。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 書き込み方向のハーフクローズ。意味のあるシャットダウンを持たない
    /// トランスポート（vsock ループバック、インメモリモック）ではノーオペレーションが許可されます。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

実装型は `read_cancellable` においてキャンセル対応であることが**必須**です。これにより、リスナーのシャットダウントークンが有界時間内に待機中の読み取りへ到達できるようになります。

`write_async` および `write_frame` はキャンセルを無視**しても構いません**。一度書き込みを開始したレスポンスは完了まで書き切るべきです。書き込みが停止した場合の安全弁としては、グレースフルシャットダウンの強制停止（ハードストップ）フェーズが機能します。

## フェーズデッドラインと `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`WeftTransport` に加えて、`core.net.weft.transport` は明示的なデッドライン対応かつキャンセル可能なポーリングプリミティブを提供します。

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` は正のミリ秒バジェットを絶対的な単調時刻 `Instant` に変換します（`0` 以下の値は `Maybe.None` を返し、バジェットを無効化します）。`read_until` で `WeftReadFuture` を構築しても I/O は実行されません。各 `poll` では最初に `token.throw_if_cancelled()` を確認し、次に `read_deadline_elapsed(deadline, Instant.now())` を確認してから `poll_transport_read` を呼び出します。そのため、キャンセルが準備完了やデッドライン期限切れと同時に発生した場合でもキャンセルが優先されます。`transport_read_cancellable` は `Maybe.None` を指定した `read_until` をネストされた `Result<Result<Int, IoError>, CancellationError>` 形式に適合させます。

## `TcpStream` に対するブランケット実装 {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

プロトコルを `core.net.tcp` とは別に定義することで、`TcpStream` はブランケット実装を通じて `WeftTransport` を採用でき、同時に TLS アダプタやカスタムトランスポートに対して単一の結合点を提供できます。

## その他の実装型 {#other-implementors}

| 型 | モジュール | 備考 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport` 内のブランケット実装。 |
| `TlsTransport` | `core.net.weft.tls` | 確立済みの `TlsStream` を HTTP および WebSocket ランナーに公開します。 |
| カスタム / モックトランスポート | ユーザーまたはテストコード | `WeftTransport` を実装する任意の型（テスト用のインメモリパイプなど）が `serve_http1` および `WsSession` で動作します。 |

Unix ドメインソケット（`UnixStream`）、vsock、および QUIC 双方向ストリームに対する `WeftTransport` 実装は `core.net.weft` には含まれていません。

## バイト型バッファ {#byte-typed-buffers}

`WeftTransport` は `poll_transport_read`、`read_cancellable`、`write_async`、および `write_frame` の全体にわたって `List<Byte>` を受け渡します。これにより `AsyncRead` および `AsyncWrite` と直接一致し、await ごとの要素変換が一切不要になります。

## キャンセル契約 {#cancellation-contract}

`read_cancellable` では、外側の `Result<_, CancellationError>` がキャンセルを伝えます。トークンが発火すると `WeftReadFuture.poll` は `WeftReadError.Cancelled(reason)` を返し、`transport_read_cancellable` がそれを `Result.Err(reason)` に変換します。内側の `Result<Int, IoError>` は通常の読み取り結果であり、読み取ったバイト数または I/O エラーを示します。`0` は EOF / 正常クローズを意味します。

保留中（pending）のポーリング間では、`WeftReadFuture` が呼び出し元の `Waker` を起床させるため、トランスポートの準備完了イベントが到着しない場合でも協調的ポーリングの下でキャンセルとフェーズデッドラインが観測可能に保たれます。この協調的再ポーリングはリアクタによるパークからの起床ではなく、特定の起床レイテンシを保証するものではありません。

`write_async` および `write_frame` には外側のキャンセルチャネルがありません。ランタイムがバッファをカーネルに渡した後にそれを撤回すると競合が発生するためです。強制シャットダウン時に書き込みを中断する必要がある場合、リスナーは `shutdown_write` を呼び出してソケットをハーフクローズします。これにより後続の書き込みが失敗し、コネクションタスクが終了できるようになります。

## ステータス {#status}

- **実装**: `WeftTransport` プロトコル、`WeftReadFuture` / `read_until` / `read_deadline` ヘルパー、`TcpStream` ブランケット実装、および `TlsTransport` アダプタ。
- **制限事項**: Unix ドメインソケット、vsock、および QUIC 双方向ストリーム向けの組み込み `WeftTransport` アダプタは利用できません。`WeftReadFuture` はリアクタによるパークではなく協調的再ポーリングに依存しています。

## 関連ドキュメント {#related-documentation}

- [コネクション — HTTP/1.1 パイプライン](./connection)
- [TLS](../tls/)
- [リスナー](./listener)
