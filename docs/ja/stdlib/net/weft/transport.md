---
sidebar_position: 9
title: "トランスポート — バイト全二重プロトコル"
description: "WeftTransport — キャンセル対応の読み取りを備えた抽象バイト全二重プロトコル、TcpStream に対するブランケット実装、およびプレーン TCP、TLS、UDS、vsock、将来の QUIC 双方向ストリームキャリアの基盤。"
locale: "ja"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/ja/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

HTTP/1.1 コネクションパイプラインが、プレーン TCP、TLS でラップされた TCP、Unix ドメインソケット、そして（将来的に）QUIC 双方向ストリームの上で一様に動作するための基盤です。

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

    /// 書き込み — 部分的な書き込みになる場合があります。コネクションパイプラインは
    /// `buf` が完全に排出されるまでリトライします。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// フレームの所有権を受け取り、すべてのバイトの書き込み完了後に成功を返します。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 書き込み方向のハーフクローズ。意味のあるシャットダウンを持たない
    /// トランスポート（vsock ループバック、インメモリモック）ではノーオペレーションが許可されます。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

実装型は `read_cancellable` においてキャンセル対応であることが**必須**です。これにより、リスナーのシャットダウントークンが有界時間内に待機中の読み取りへ到達できるようになります。

`write_async` はキャンセルを無視**しても構いません**。一度書き込みを開始したレスポンスは常に完了まで書き切るべきです。書き込みが停止した場合の安全弁としては、グレースフルシャットダウンの強制停止（ハードストップ）フェーズが機能します。

## `TcpStream` に対するブランケット実装 {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` はここで期待されるメソッドをすでに公開しています。プロトコルを個別に定義することで、基盤となる TCP モジュールに手を加えることなくブランケット実装を追加でき、さらに TLS、UDS、vsock、および QUIC 双方向ストリームのアダプタに対する単一の結合点を提供できます。

## その他の実装型 {#other-implementors}

| 型 | モジュール | 備考 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | ブランケット実装（本ファイル）。 |
| `TlsTransport` | `core.net.weft.tls` | 確立済みの `TlsStream` を HTTP ランナーに公開します。 |
| `UnixStream` | `core.net.unix` | UDS — unix モジュール内のブランケット実装。 |
| `VsockStream` | （計画中） | VM-ホスト間のエッジケース向け vsock。 |
| `QuicBidiStream` | （計画中） | トランスポートとしての1本の双方向 QUIC ストリーム。 |
| `MemPipe` | テスト用 | ユニットテスト用のインメモリトランスポート。 |

## なぜ `List<Int>` バッファなのか {#why-list-buffers}

既存の標準ライブラリソケット層は `List<Int>` を通じてバイトをマーシャリングします（`core.net.tcp` を参照）。トランスポートプロトコルは標準ライブラリ全体への破壊的な書き換えを避けるため、この形式を維持しています。将来的な `List<Byte>` への移行（フェーズ 5 の最適化）では、コネクションパイプラインに触れることなくこの単一ファイルを変更するだけで済みます。

## キャンセル契約 {#cancellation-contract}

外側の `Result<_, CancellationError>` はキャンセルチャネルです。トークンがキャンセルされると、`read_cancellable` は無期限にブロックする代わりに `Err(CancellationError.Cancelled)` を返します。ランタイムは利用可能なカーネルの `recv` システムコールをキャンセルするキャンセルハンドラを登録します。

内側の `Result<Int, IoError>` は通常の読み取り結果であり、読み取ったバイト数または I/O エラーを示します。`0` は EOF / 正常クローズを意味します。

`write_async` には外側のキャンセルチャネルがありません。ランタイムがバッファをカーネルに渡した後にそれを撤回すると競合が発生し、その複雑さに見合わないためです。書き込みを中断する必要がある場合、リスナーは `shutdown_write` を呼び出してソケットをハーフクローズします。次の書き込みは失敗し、コネクションタスクは終了できます。

## ステータス {#status}

- **実装**: 完了（プロトコルおよび `TcpStream` ブランケット実装）。
- **適合性**: トランスポートを使用するすべてのスイートによって暗黙的にテストされています。
- **フェーズ**: 1 完了済み。UDS および vsock 実装はフェーズ 4 のフォローアップです。

## 関連ドキュメント {#related-documentation}

- [コネクション — HTTP/1.1 パイプライン](./connection)
- [TLS](../tls/)
- [リスナー](./listener)
