---
sidebar_position: 9
title: "Transport — 位元組雙向傳輸協定"
description: "WeftTransport — 基於 List<Byte> 的抽象位元組雙向傳輸協定，具備可取消讀取、階段期限，以及 TcpStream 的具體實作。"
status: partial
status_detail: "core-tests/net/weft/transport 已於直譯器下通過，涵蓋 read_deadline、read_deadline_elapsed 邊界語意與 WeftReadError 格式化；實際通訊端 WeftTransport I/O 與原生 AOT 一致性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/zh-tw/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

讓 HTTP/1.1 連線管線能統一運作於純 TCP、包裹 TLS 的 TCP 以及其他位元組雙向載體之上的底層管線機制。

原始碼：`core/net/weft/transport.vr`。

## 快速入門 {#quick-start}

使用 `read_deadline` 計算選用的階段期限，並對照 `Instant.now()` 檢查該期限是否已屆滿：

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
    /// 使監聽器的關機權杖能在有界時間內觸及可用的讀取操作。
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// 執行單次寫入嘗試並回報已接受的位元組數量。
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// 接管訊框的所有權，並在每個位元組皆寫入後回傳成功。
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// 半關閉寫入方向。對於不具實質關閉語意的傳輸層
    ///（vsock 迴路、記憶體內模擬），允許實作為無動作（no-op）。
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

實作者在 `read_cancellable` 上**必須**具備取消感知能力——這正是讓監聽器的關機權杖能在有界時間內觸及可用讀取的關鍵。

`write_async` 與 `write_frame` **可以**忽略取消訊號——一旦開始寫入回應就應讓其寫完。優雅關機中的強制停止（hard-stop）階段才是處理卡住寫入的安全閥。

## 階段期限與 `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

除了 `WeftTransport` 之外，`core.net.weft.transport` 亦提供明確的期限感知、可取消輪詢原語：

```verum
// 實作 `Display` 與 `Debug`。
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// 四個欄位皆為私有；請透過 `read_until(...)` 建構。
// 實作 `Future<Output = Result<Int, WeftReadError>>`。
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

`read_deadline(ms)` 會將正數毫秒預算轉換為絕對單調的 `Instant`（`0` 或負值會回傳 `Maybe.None` 以停用預算）。透過 `read_until` 建構 `WeftReadFuture` 不會執行任何 I/O。在每次 `poll` 時，它會先檢查 `token.throw_if_cancelled()`，再檢查 `read_deadline_elapsed(deadline, Instant.now())`，最後才叫用 `poll_transport_read`——因此若取消與就緒或期限屆滿同時發生，取消會優先取得控制權。`transport_read_cancellable` 則以 `Maybe.None` 將 `read_until` 調整為巢狀的 `Result<Result<Int, IoError>, CancellationError>` 形狀。

## `TcpStream` 實作 {#blanket-impl-for-tcpstream}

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

將協定獨立於 `core.net.tcp` 之外定義，可讓 `TcpStream` 透過具體實作採用 `WeftTransport`，同時為 TLS 配接器與自訂傳輸層提供單一繫結點。

## 其他實作型別 {#other-implementors}

| 型別 | 模組 | 備註 |
|---|---|---|
| `TcpStream` | `core.net.tcp` | 位於 `core.net.weft.transport` 的具體實作。 |
| `TlsTransport` | `core.net.weft.tls` | 將已建立的 `TlsStream` 公開給 HTTP 與 WebSocket 執行器。 |
| 自訂／模擬傳輸層 | 使用者或測試程式碼 | 任何實作 `WeftTransport` 的型別（例如用於測試的記憶體內管道）皆可搭配 `serve_http1` 與 `WsSession` 使用。 |

`core.net.weft` 未包含 Unix 網域 Socket（`UnixStream`）、vsock 與 QUIC 雙向串流的 `WeftTransport` 實作。

## 位元組型別緩衝區 {#byte-typed-buffers}

`WeftTransport` 在 `poll_transport_read`、`read_cancellable`、`write_async` 與 `write_frame` 之間端到端傳遞 `List<Byte>`，與 `AsyncRead` 及 `AsyncWrite` 直接相符，且在每次 await 時皆無須進行元素型別轉換。

## 取消合約 {#cancellation-contract}

在 `read_cancellable` 中，外層 `Result<_, CancellationError>` 負責傳遞取消狀態：當權杖觸發時，`WeftReadFuture.poll` 會回傳 `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))`，而 `transport_read_cancellable` 會將其映射為 `Result.Err(reason)`。內層 `Result<Int, IoError>` 則傳遞正常的讀取結果：已讀取的位元組數或 I/O 錯誤，其中 `0` 代表 EOF／正常關閉。

在待定輪詢之間，`WeftReadFuture` 會喚醒呼叫端的 `Waker`，使即使沒有收到傳輸層就緒事件，取消狀態與階段期限在協作式輪詢下仍保持可觀察性；此協作式重新輪詢並非休眠反應器（reactor）喚醒，也不保證特定的喚醒延遲。

`write_async` 與 `write_frame` 不公開外層取消通道——一旦執行期將緩衝區交給核心，撤回它是具有競爭條件的。當強制關機期間必須中斷寫入時，監聽器會呼叫 `shutdown_write` 以半關閉 Socket，使後續寫入失敗並讓連線任務得以退出。

## 目前限制 {#known-limitations}

- `core.net.weft` 未內建 Unix 網域 Socket、vsock 與 QUIC 雙向串流的 `WeftTransport` 配接器。
- 在待定讀取之間檢查期限與取消狀態時，`WeftReadFuture` 仰賴協作式重新輪詢而非休眠反應器喚醒。

## 相關文件 {#related-documentation}

- [Connection — HTTP/1.1 管線](./connection)
- [TLS](../tls/)
- [Listener](./listener)
