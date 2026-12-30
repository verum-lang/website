---
sidebar_position: 9
title: "トランスポート — バイト全二重プロトコル"
description: "WeftTransport — キャンセル対応の読み取り、フェーズデッドライン、および TcpStream に対する具象実装を備えた、List<Byte> ベースの抽象バイト全二重プロトコル。"
status: partial
status_detail: "core-tests/net/weft/transport はインタプリタ下で通過し、read_deadline、read_deadline_elapsed の境界セマンティクス、および WeftReadError のフォーマットをカバーしています。ライブソケットの WeftTransport I/O およびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/ja/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 コネクションパイプラインが、プレーン TCP、TLS でラップされた TCP、およびその他のバイト全二重キャリアの上で一様に動作するための基盤です。

ソース：`core/net/weft/transport.vr`。

## クイックスタート {#quick-start}

`read_deadline` でオプションのフェーズデッドラインを計算し、`Instant.now()` に対して経過したかどうかを確認します：

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — バイト全二重プロトコル {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// ログ記録、トレーシング、アクセスリスト用のピアアドレス。
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// ノンブロッキング読み取りを 1 回試行します。Pending は `buf` を変更せずに
    /// 再ポーリングを要求し、試行間でキャンセルと期限を観測可能に保ちます。
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// キャンセル可能な読み取り。外側の Result はキャンセルチャネル、
    /// 内側の Result は通常の読み取り結果です。コネクションパイプラインが
    /// これを駆動することで、リスナーのシャットダウントークンが
    /// 利用可能な読み取りに有界時間内に到達できます。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 書き込みを 1 回試行し、受理されたバイト数を報告します。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// フレームの所有権を取得し、全バイトが書き込まれた時点で成功を返します。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 書き込み方向をハーフクローズします。意味のあるシャットダウンを持たない
    /// トランスポート（vsock ループバック、インメモリモック）では no-op が許容されます。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

実装者は `read_cancellable` においてキャンセル対応で**なければなりません**。これにより、リスナーのシャットダウントークンが利用可能な読み取りに有界時間内に到達できるようになります。

`write_async` と `write_frame` はキャンセルを無視**しても構いません** — 開始されたレスポンスは最後まで書き込みを終えるべきです。グレースフルシャットダウンのハードストップフェーズが、停滞した書き込みに対する安全弁となります。

## フェーズデッドラインと `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

`WeftTransport` と並んで、`core.net.weft.transport` は明示的なデッドライン対応・キャンセル可能なポーリングプリミティブを提供します。

```verum
// `Display` と `Debug` を実装します。
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// 4 つのフィールドはすべて非公開です。`read_until(...)` を介して構築します。
// `Future<Output = Result<Int, WeftReadError>>` を実装します。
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

`read_deadline(ms)` は正のミリ秒予算を絶対単調 `Instant` に変換します（`0` または負の値は `Maybe.None` を返し、予算を無効化します）。`read_until` を介した `WeftReadFuture` の構築は I/O を実行しません。各 `poll` では最初に `token.throw_if_cancelled()` を、次に `read_deadline_elapsed(deadline, Instant.now())` を確認し、その後にのみ `poll_transport_read` を呼び出すため、準備完了や期限満了と同時にキャンセルが発生した場合はキャンセルが優先されます。`transport_read_cancellable` は `Maybe.None` を伴う `read_until` をネストされた `Result<Result<Int, IoError>, CancellationError>` 形状へ適合させます。

## `TcpStream` 実装 {#blanket-impl-for-tcpstream}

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

プロトコルを `core.net.tcp` とは別に定義することで、`TcpStream` が具象実装を介して `WeftTransport` を採用できると同時に、TLS アダプタやカスタムトランスポートに単一の結合ポイントを提供できます。

## その他の実装 {#other-implementors}

| 型 | モジュール | 備考 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | `core.net.weft.transport` 内の具象実装。 |
| `TlsTransport` | `core.net.weft.tls` | 確立された `TlsStream` を HTTP および WebSocket ランナーへ公開。 |
| カスタム / モックトランスポート | ユーザーまたはテストコード | `WeftTransport` を実装する任意の型（テスト用インメモリパイプなど）が `serve_http1` および `WsSession` と動作します。 |

Unix ドメインソケット（`UnixStream`）、vsock、および QUIC 双方向ストリームの `WeftTransport` 実装は `core.net.weft` には含まれていません。

## バイト型バッファ {#byte-typed-buffers}

`WeftTransport` は `poll_transport_read`、`read_cancellable`、`write_async`、および `write_frame` の全体にわたって `List<Byte>` をエンドツーエンドで受け渡し、await ごとの要素変換を一切伴わずに `AsyncRead` および `AsyncWrite` と直接一致します。

## キャンセルコントラクト {#cancellation-contract}

`read_cancellable` では、外側の `Result<_, CancellationError>` がキャンセルを運びます。トークンが発火すると、`WeftReadFuture.poll` は `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` を返し、`transport_read_cancellable` はそれを `Result.Err(reason)` に写像します。内側の `Result<Int, IoError>` は通常の読み取り結果（読み取ったバイト数または I/O エラー、`0` は EOF / 正常クローズを示す）を運びます。

pending ポーリングの間、`WeftReadFuture` は呼び出し元の `Waker` を起床させるため、トランスポートの準備完了イベントが到着しない場合でも協調的ポーリングの下でキャンセルとフェーズデッドラインが観測可能に保たれます。この協調的再ポーリングはパークされたリアクタの起床ではなく、特定の起床レイテンシを保証するものではありません。

`write_async` と `write_frame` は外側のキャンセルチャネルを公開しません。ランタイムがバッファをカーネルへ渡した後にそれを取り消すことは競合を招くためです。ハードシャットダウン中に書き込みを中断する必要がある場合、リスナーは `shutdown_write` を呼び出してソケットをハーフクローズし、後続の書き込みを失敗させてコネクションタスクを終了させます。

## 既知の制限事項 {#known-limitations}

- Unix ドメインソケット、vsock、および QUIC 双方向ストリーム向けの組み込み `WeftTransport` アダプタは `core.net.weft` に含まれていません。
- `WeftReadFuture` は、pending 読み取り間でデッドラインとキャンセルを確認する際、パークされたリアクタ起床ではなく協調的再ポーリングに依存しています。

## 関連ドキュメント {#related-documentation}

- [コネクション — HTTP/1.1 パイプライン](./connection)
- [TLS](../tls/)
- [リスナー](./listener)
