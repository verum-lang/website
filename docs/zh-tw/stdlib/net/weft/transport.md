---
sidebar_position: 9
title: Transport — 位元組雙向傳輸協定
description: "WeftTransport — 基於 List<Byte> 的抽象位元組雙向傳輸協定，具備可取消讀取、階段期限，以及 TcpStream 的全域實作。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/zh-tw/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

讓 HTTP/1.1 連線管線能統一運作於純 TCP、包裹 TLS 的 TCP 以及其他位元組雙向載體之上的底層管線機制。

原始碼：`core/net/weft/transport.vr`。

## `WeftTransport` — 位元組雙向傳輸協定 {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// 用於日誌記錄、追蹤與存取清單的對端位址。
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// 執行單次非阻塞讀取嘗試。回傳 Pending 時會保持 `buf`
    /// 不變並請求再次輪詢，使取消狀態與期限在各次嘗試之間
    /// 維持可觀察性。
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// 可取消的讀取。外層 Result 為取消通道；
    /// 內層 Result 為一般讀取結果。連線管線會驅動此操作，
    /// 使監聽器的關閉權杖能在有界時間內觸及可用的讀取。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 執行單次寫入嘗試並回報已接受的位元組數。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 取得訊框所有權，並在所有位元組皆寫入完成後回傳成功。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 半關閉寫入方向。對於不具實質關閉語意的傳輸層
    ///（vsock 迴環、記憶體內模擬），允許實作為空操作（no-op）。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

實作者在 `read_cancellable` 上**必須**具備取消感知能力——這正是讓監聽器的關閉權杖能在有界時間內觸及可用讀取的機制。

`write_async` 與 `write_frame` **可以**忽略取消——回應一旦開始寫入便應完成寫入。優雅關閉中的強制停止（hard-stop）階段是處理卡住寫入作業的安全閥。

## 階段期限與 `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

除了 `WeftTransport` 之外，`core.net.weft.transport` 還提供了明確的期限感知與可取消輪詢原語：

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

`read_deadline(ms)` 會將正數毫秒預算轉換為絕對單調 `Instant`（`0` 或負值會回傳 `Maybe.None`，藉此停用該預算）。透過 `read_until` 建構 `WeftReadFuture` 不會執行任何 I/O。在每次 `poll` 時，它會先檢查 `token.throw_if_cancelled()`，接著檢查 `read_deadline_elapsed(deadline, Instant.now())`，最後才呼叫 `poll_transport_read`——因此若取消與就緒或期限屆滿同時發生，取消操作將優先處理。`transport_read_cancellable` 則透過傳入 `Maybe.None` 將 `read_until` 配接為巢狀的 `Result<Result<Int, IoError>, CancellationError>` 形態。

## `TcpStream` 的全域實作 {#blanket-impl-for-tcpstream}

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

將此協定與 `core.net.tcp` 分開定義，可讓 `TcpStream` 透過全域實作（blanket implementation）採用 `WeftTransport`，同時為 TLS 配接器與自訂傳輸層提供單一繫結點。

## 其他實作者 {#other-implementors}

| 型別 | 模組 | 備註 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | 位於 `core.net.weft.transport` 的全域實作。 |
| `TlsTransport` | `core.net.weft.tls` | 將已建立的 `TlsStream` 公開給 HTTP 與 WebSocket 執行器使用。 |
| 自訂 / 模擬傳輸層 | 使用者或測試程式碼 | 任何實作 `WeftTransport` 的型別（例如用於測試的記憶體內管道）皆可搭配 `serve_http1` 與 `WsSession` 使用。 |

Unix 網域 socket（`UnixStream`）、vsock 與 QUIC 雙向串流的 `WeftTransport` 實作並未包含於 `core.net.weft` 中。

## 位元組型別緩衝區 {#byte-typed-buffers}

`WeftTransport` 會在 `poll_transport_read`、`read_cancellable`、`write_async` 與 `write_frame` 之間端對端傳遞 `List<Byte>`，直接對應 `AsyncRead` 與 `AsyncWrite`，且在每次 `await` 之間完全不會進行逐元素的轉換。

## 取消契約 {#cancellation-contract}

在 `read_cancellable` 中，外層的 `Result<_, CancellationError>` 負責傳遞取消狀態：當權杖觸發時，`WeftReadFuture.poll` 會回傳 `WeftReadError.Cancelled(reason)`，而 `transport_read_cancellable` 會將其對應至 `Result.Err(reason)`。內層的 `Result<Int, IoError>` 則承載正常的讀取結果：已讀取的位元組數或 I/O 錯誤，其中 `0` 代表 EOF／正常關閉。

在待決（pending）輪詢之間，`WeftReadFuture` 會喚醒呼叫端的 `Waker`，使取消狀態與階段期限在協作式輪詢下即使未收到傳輸就緒事件仍維持可觀察性；此協作式重新輪詢並非停駐於反應器（parked reactor）的喚醒機制，亦不保證特定的喚醒延遲。

`write_async` 與 `write_frame` 並未公開外層取消通道——一旦執行時期將緩衝區交給核心，撤回它會產生競態條件。當必須在強制關閉期間中斷寫入時，監聽器會呼叫 `shutdown_write` 來半關閉 socket，使後續寫入失敗並讓連線任務得以結束。

## 狀態 {#status}

- **實作**：`WeftTransport` 協定、`WeftReadFuture` / `read_until` / `read_deadline` 輔助函式、`TcpStream` 全域實作，以及 `TlsTransport` 配接器。
- **限制**：未提供 Unix 網域 socket、vsock 與 QUIC 雙向串流的內建 `WeftTransport` 配接器；`WeftReadFuture` 依賴協作式重新輪詢，而非反應器停駐機制。

## 相關文件 {#related-documentation}

- [連線 — HTTP/1.1 管線](./connection)
- [TLS](../tls/)
- [監聽器](./listener)
