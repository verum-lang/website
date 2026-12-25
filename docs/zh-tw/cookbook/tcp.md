---
title: TCP 回應伺服器
description: "完整的阻塞式回應伺服器與用戶端、位元組串流分幀、部分 I/O 與 Socket 錯誤處理。"
locale: "zh-tw"
canonicalId: "cookbook/tcp"
canonicalSha256: "d0ed4cd7d99ee834"
slug: "/zh-tw/docs/cookbook/tcp"
---

# TCP 回應伺服器 {#tcp-echo-server}

TCP 傳輸的是有序的位元組串流。單次寫入可能在數次讀取中到達，而多次寫入也可能在單次讀取中一併到達。應用層協定必須自行定義訊息邊界。

下方程式使用阻塞式 Socket 並處理單一連線，可作為理解傳輸行為的起點。並行連線接收、請求期限（deadline）、取消與排空（draining）則需要額外的伺服器邏輯；請參閱 [Weft 的接聽器](/zh-tw/docs/stdlib/net/weft/listener)。

對於非同步接聽器，`accept_async().await` 會等待單一連線。當執行器或 `select` 分支需要明確輪詢 accept 時，請使用 `accept_future()`。空的接聽器會回傳 `Pending`。捨棄待處理的 future 會保留接聽器開啟，且排隊中的連線仍可供後續的 accept 使用。在回傳 `Ready` 之後，請為下一個連線建立新的 future — 再次輪詢已完成的 `TcpAcceptFut` 會觸發 panic。若需要可取消的 accept，請使用 `accept_cancellable(&token)`。

## 伺服器 {#server}

將這段完整程式儲存至某個 cog 的 `src/main.vr`，然後執行 `verum run --tier interpret`。它會繫結迴路介面（loopback interface）、接受一個用戶端、將每個收到的資料區塊原樣回傳，並在用戶端關閉其寫入端時結束。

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

`read` 只會初始化前 `count` 個位元組。伺服器只寫回該前綴，而非緩衝區中未使用的剩餘部分。其記憶體需求不會隨著連線期間傳送的位元組數增加而成長。

## 用戶端 {#client}

在伺服器等待連線時，從另一個 cog 執行這段第二個完整程式：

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

用戶端已知回覆長度，因此使用 `read_exact`。關閉寫入端半部會向伺服器發出輸入結束訊號，同時保留讀取端半部以接收回覆。若協定需要維持連線開啟，則必須使用其他邊界機制，例如長度前綴或分隔符號。

## 部分操作與空緩衝區 {#partial-operations-and-empty-buffers}

`write` 會回傳傳輸層所接受的位元組數。該數值可能小於傳入的切片（單次阻塞式呼叫每次系統呼叫最多暫存 4096 個位元組）。`Write.write_all` 會重複執行寫入，直到所有位元組都寫入完畢或發生錯誤；若寫入進度為零，則會回傳 `WriteZero`。寫入成功僅代表本機傳輸層已接收該資料，並不表示遠端應用程式已處理或持久化該資料。

`read` 回傳的位元組數可能少於請求的數量。當目的緩衝區非空時，`Ok(0)` 代表對端已關閉其寫入端。空的目的緩衝區同樣會回傳零，因此不能用來偵測斷線。`Read.read_exact` 會填滿整個目的緩衝區或回報錯誤，包括在預期外遇到輸入結束時回傳 `UnexpectedEof`。

同步操作接受位元組切片，包括指向 `List<Byte>` 與固定陣列的切片。它們的可觀察單位是位元組，與容器的內部表示法無關。二進位資料（包括零位元組）絕不可透過文字型別進行轉換。

## 逾時與錯誤處理 {#timeouts-and-error-handling}

`set_read_timeout` 與 `set_write_timeout` 接受 `Maybe.Some(milliseconds)`；`Maybe.None` 則會停用對應的 Socket 逾時。這些是針對單次阻塞式操作的 Socket 層級上限，並不會對整個請求施加期限。若要為初始連線交握本身設定上限，請使用 `TcpStream.connect_timeout(address, timeout_ms)`，它會對解析後的端點套用單一毫秒預算（同步位址解析亦計入此預算）並回傳阻塞式 `TcpStream`。

錯誤值為 `StreamError`（在 `core.io` 中重新匯出為 `IoError`）。請檢查 `error.kind()` 以取得 `IoErrorKind`；切勿對虛構的 `IoError.Timeout` 或 `IoError.Cancelled` 變體進行模式比對。依作業系統而異，Socket 逾時可能會以 `WouldBlock` 或 `TimedOut` 的形式呈現。

| 錯誤種類 | 含義與處置方式 |
|---|---|
| `WouldBlock`、`TimedOut` | 在 Socket 的操作限制內沒有進展。套用應用程式的重試或期限原則。 |
| `ConnectionReset`、`BrokenPipe` | 該連線已無法用於所嘗試的操作。結束該工作階段。 |
| `ConnectionRefused` | 目的地拒絕了連線。限制重試次數並搭配退避機制。 |
| `AddrInUse` | 繫結位址已被佔用。改選可用位址或刻意設定接聽器共享。 |
| `Interrupted` | 系統呼叫遭到中斷。僅在應用程式仍允許該操作時進行重試。 |
| `UnexpectedEof` | 對端在 `read_exact` 完成前結束了串流。將該訊息視為已截斷。 |

## Socket 選項與並行服務 {#socket-options-and-concurrent-services}

`set_nodelay(true)` 會停用 Nagle 演算法。請依據協定的延遲與封包大小需求決定是否啟用。`set_keepalive(true)` 會啟用 TCP keepalive；它無法取代應用程式層級的期限控制。

`TcpListener` 與 `TcpStream` 皆為 `affine` 資源型別，擁有其所繫結或連線的 Socket。以值傳遞任一控制代碼會轉移所有權；請借用接聽器以接受連線或檢查 `local_addr()`。捨棄擁有者將會關閉底層的檔案描述子。

在繫結時可透過 `TcpListener.bind_with_backlog(address, backlog)`（預設 backlog 為 1024）或 `TcpListener.bind_reuseport(address)` 選擇積壓佇列大小與接聽器共享模式。接聽 backlog 是核心佇列的上限，而非作用中應用程式處理常式的上限；後者請另行強制控管。

非同步 I/O 介面（`AsyncRead`、`AsyncWrite`、`read_async`、`write_async`、`write_all_bytes`、`read_cancellable`、`write_cancellable`）操作的是 `List<Byte>` 緩衝區（`write_all_bytes` 則使用 `&[Byte]`）。`AsyncRead.poll_read` 與 `read_async` 最多會讀取 `buf.capacity()` 個位元組（每次輪詢上限為 64 KiB）並將收到的位元組附加至 `buf`，因此請使用 `List.with_capacity(...)` 預先配置容量；相對地，同步的 `Read.read` 會直接覆寫傳入的可變切片。切勿混用這兩種緩衝區合約。在將阻塞式 accept 迴圈改寫為並行服務前，也請先檢視[急切非同步呼叫與任務控制代碼](/zh-tw/docs/cookbook/async-basics)。單靠 `async` 修飾詞本身並不會建立並行處理、取消清理或有界排空機制。

## 延伸閱讀 {#see-also}

- [網路 API](/zh-tw/docs/stdlib/net)
- [Weft 接聽器與連線限制](/zh-tw/docs/stdlib/net/weft/listener)
- [Async / await 基礎](/zh-tw/docs/cookbook/async-basics)
- [錯誤處理](/zh-tw/docs/language/error-handling)
