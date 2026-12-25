---
sidebar_position: 1
title: net
description: "透過 Verum 網路與平台執行時期介面進行 TCP、UDP、HTTP、TLS 與 DNS 通訊。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/zh-tw/docs/stdlib/net"
---

# `core.net` — 網路通訊 {#core-net-networking}

網路 API 使用 Verum 的系統介面。主機直譯器處理常式可使用
Rust `std::net` 與 libc；產生的 AOT 網路程式碼則必須遵守嚴格的
無 libc 目標邊界。兩條路徑必須實作相同的 API 語意。
請參閱[主機與 AOT 相依性需求](/zh-tw/docs/architecture/no-libc-architecture)。

`core.net.url.Url.parse` 會將 URL 剖析為各個組成部分。`host()`
方法會從其授權（authority）部分回傳主機名稱。對於諸如
`https://user@example.org:443/path` 的 URL，回傳的主機名稱為 `example.org`。
不含授權部分的 URL 則回傳 `None`。請從 `core.net` 掛載 `Url`
以取得通用 URL 型別，並掛載 `HttpUrl` 以取得 HTTP 用戶端專用的 URL 型別。

剖析後的 URL 亦會透過 `scheme()` 公開其小寫協定方案（scheme），
並透過 `port()` 公開其明確指定的數值連接埠。當 URL 省略連接埠時，
連接埠為 `None`。

實作 `core.net.http.HttpClient` 的 HTTP 傳輸層可使用
`request.into_parts()` 消耗請求。該元組包含方法、URL、HTTP
版本、標頭與可選的具所有權主體。`None` 與明確提供的空主體仍可區分。

複製（clone）`core.net.http.Cookie` 會保留其可選的 `SameSite` 原則。
沒有原則的 Cookie 會在 `to_set_cookie_header()` 中省略該屬性。
明確的 `SameSite.None` 會產生 `SameSite=None`。`SameSite.Lax`
與 `SameSite.Strict` 則保留其各自對應的標頭值。

## DNS 記錄 {#dns-records}

`core.net.dns.DnsRecord.record_type()` 回傳一個具所有權的 `Text`，
其中包含記錄的助記詞，例如 `A`、`AAAA` 或 `MX`。即使該記錄離開作用域後，
此標籤仍可繼續使用。

## TCP 連線逾時 {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` 接受一個
`ToSocketAddrs` 端點與一個正數的毫秒逾時值。候選連線會共用同一個
單調計時預算（monotonic budget）。同步名稱解析亦會消耗此預算，
並可能在期限過後才回傳。成功呼叫會回傳支援標準 `Read` 與 `Write`
協定的阻塞式串流。

當您呼叫 `with_port(port)` 時，`SocketAddr` 會保留其 IP 位址、
IPv6 流量資訊與介面作用域。連接埠範圍為 0 至 65535。綁定新 Socket 時，
請使用 `address.with_port(0)` 要求一個可用的連接埠。

## Socket 逾時與流量類別 {#socket-timeouts-and-traffic-class}

在 TCP 串流與 UDP Socket 上，`set_read_timeout` 與 `set_write_timeout`
每次僅影響單一方向。傳入 `Maybe.None` 可清除該逾時設定。
在 Windows 上，逾時值必須符合無號 32 位元毫秒數值範圍。

對於 UDP，`set_ip_tos` 與 `set_ipv6_tclass` 用於要求外送流量類別
（traffic class）。對應的 `set_ip_recvtos` 與 `set_ipv6_recvtclass`
呼叫則用於要求接收資料報的輔助資料（ancillary data）。請檢查每個回傳結果。
Socket 提供者可能會拒絕某個選項，且單純呼叫成功並無法確認對端實際收到的流量類別。

## Socket 所有權 {#socket-ownership}

`TcpStream` 或 `UdpSocket` 擁有其 Socket 控制代碼（handle）。
在 Linux 與 macOS 上，`try_clone()` 會回傳指向同一端點的第二個控制代碼。
每個控制代碼皆獨立關閉，因此複本在原始控制代碼離開作用域後仍可傳送與接收。
在 Windows 上，這兩個方法皆會回傳種類為 `Unsupported` 的 I/O 錯誤。

`TcpListener` 與 `UnixListener` 屬於仿射型別（affine）。移動（move）
監聽器會轉移所有權；捨棄（drop）擁有者則會關閉其檔案描述元。
`as_raw_fd()` 回傳的值屬於借用性質。在交給另一個擁有者成為可獨立關閉的
控制代碼之前，請先複製該描述元。

## 繼承的監聽器 {#inherited-listeners}

在 Linux 與 macOS 上，請於啟動時、尚未重複使用描述元或啟動執行緒之前
呼叫 `core.net.shutdown.listen_fds()`。它會比對 `LISTEN_PID` 與目前行程，
並讀取正十進位數值 `LISTEN_FDS`。若監管程式（supervisor）提供
`LISTEN_PIDFDID`，行程也必須能夠驗證其 Linux pidfd 身分。
呼叫成功會對從 3 開始的每個已公告描述元啟用 close-on-exec。
若後續描述元發生錯誤，先前已處理的描述元仍可能保留 close-on-exec 標記。

`listen_fd(index)` 用於查詢以零為起始的位置。請在關閉任何描述元之前
先取得所有位置。環境變數會被保留，且重複查詢會回傳相同的描述元編號。

僅當您獨佔擁有該描述元並能防止並行關閉或替換時，才在 `unsafe` 區塊中使用
`core.net.shutdown.tcp_listener_from_raw_fd(fd)` 或
`core.net.shutdown.unix_listener_from_raw_fd(fd)`。該函式會檢查 Socket
家族、串流型別與監聽狀態，並啟用 close-on-exec。若成功，請僅使用回傳的監聽器；
若回傳 `Err(IoError)`，您仍擁有該描述元。Unix 監聽器位址必須能以 UTF-8 表示。
在其他平台上，這些函式會回傳不支援操作的錯誤。

## Unix 網域串流 {#unix-domain-streams}

在 Linux 與 macOS 上，`core.net.unix.UnixListener.bind(&path)` 會建立
本機串流監聽器。用戶端則使用 `UnixStream.connect(&path)`。
`listener.accept()` 與 `listener.accept_async().await` 皆會回傳對端串流
及其可選的路徑名稱。若您需要重複使用同一個路徑名稱，請在關閉監聽器後
移除該檔案系統 Socket 的路徑名稱。

`UnixStream.read_async(&mut bytes).await` 會將資料附加到已預留讀取空間的
`List<Byte>`，其結果為附加的位元組數。在對端呼叫
`shutdown(ShutdownKind.Write)` 後，一旦先前傳送的位元組已被消耗完畢，
讀取即會回傳零。

使用 `stream.peer_cred()` 向核心查詢已連線的對端資訊。成功結果會包含一個
`PeerCred` 記錄，內含行程 ID（`pid: Int32`）、有效使用者 ID（`uid: UInt32`）
與有效群組 ID（`gid: UInt32`）。負的 PID 表示未知行程。檢查身分時
請使用此查詢的結果，因為應用程式碼可以任意數字建構記錄。

### 傳遞檔案描述元 {#passing-file-descriptors}

`core/net/unix.vr` 中的 `SCM_RIGHTS` 實作目標為小端序（little-endian）
64 位元 Linux 與 macOS。兩個方法皆回傳 `Result<Int, FdPassingError>`。
描述元型別請使用 `core.sys.common.FileDesc`。計數值代表所傳輸的有效負載位元組數。
請提供非空的位元組切片；每次呼叫最多可處理 4096 位元組與 253 個描述元。

- `stream.send_fds(buf, fds)` 借用 `&[Byte]` 與 `&[FileDesc]`。
  傳送方保留所有權。若發生正數的部分寫入（short write），
  請傳送剩餘位元組而不要重複傳送描述元。
- `stream.recv_fds(buf, fds)` 會寫入 `&mut [Byte]` 並將新描述元附加到
  `&mut List<FileDesc>`。呼叫端擁有每個新描述元，且必須恰好關閉一次。
  若對端僅傳送資料，該清單將維持不變。`Ok(0)` 表示串流結束。

Linux 會在安裝描述元時設定 close-on-exec。在 macOS 上，`recv_fds`
會在接收後設定該旗標。請將此呼叫與 `fork` 及 `exec` 序列化，
以防止子行程在該空檔期間繼承描述元。

發生接收錯誤時，該方法會關閉它已回收的任何描述元，並保持既有條目不變，
但 Socket 可能已經消耗了相關聯的位元組。

| `FdPassingError` 變體 | 意義 |
| --- | --- |
| `Os(code)` | 系統呼叫失敗，並帶有平台的 `errno`。 |
| `Malformed(message)` | 無效的輸入或控制資料，包括空的位元組切片或過多的描述元。 |
| `ControlBufferTooSmall { need, have }` | 公開欄位提供所需與可用的空間（單位為位元組）。發生截斷時，`need` 可能僅為下界。 |
| `NotImplemented(message)` | 此建置版本缺少針對該目標平台的描述元傳遞實作。 |

即時 Socket 檢查涵蓋透過封裝版 macOS 直譯器進行的描述元傳輸；
Linux 執行與原生二進位檔則尚未驗證。

## TLS 傳輸 {#tls-transport}

`core.net.tls` 在 [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)（RFC 8446）
之上以純 Verum 實作 TLS 1.3 傳輸，無需外部 C TLS 程式庫或獨立的主機 TLS
提供者。`SystemCerts.load()` 會從 `SSL_CERT_FILE`（若有設定且可讀取）
以及 macOS、Linux、Windows 與 FreeBSD 作業系統的標準 PEM 憑證套件中
載入受信任的根憑證。

`core.net.tls.TlsStream.connect` 會消耗已連線的 TCP 串流、伺服器名稱
（SNI）與用戶端 `TlsConfig`。伺服器則將其串流與具身分的組態
（`with_identity`）傳入 `TlsStream.accept`。`TlsConfig.is_server()`
會回報所設定的角色。已建立的串流透過 `local_addr()` 公開其本機位址，
並透過 `set_read_timeout()` 接受 Socket 逾時設定。

MySQL 與 PostgreSQL 配接器僅在交握成功後才切換至加密 I/O。
Weft 的 `Server.serve_tls` 會接受 TCP 連線，並在呼叫 HTTP 處理前，
讓每條連線通過純 Verum TLS 1.3 伺服器交握。

## 另請參閱 {#see-also}

- **[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)** — 純 Verum TLS 1.3
  協定引擎（RFC 8446）。
- **[`core.net.quic`](/zh-tw/docs/stdlib/net/quic/)** — 純 Verum QUIC v1
  傳輸（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/zh-tw/docs/stdlib/net/http3/)** — 純 Verum
  HTTP/3 與 QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/zh-tw/docs/stdlib/http2)** — 純 Verum HTTP/2
  訊框封裝、HPACK 與流量控制。
- **[io](/zh-tw/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` 協定。
- **[async](/zh-tw/docs/stdlib/async)** — 驅動網路 I/O 的執行器（executor）。
- **[sys](/zh-tw/docs/stdlib/sys)** — 網路堆疊底層的 V-LLSI 系統呼叫。
- **[encoding](/zh-tw/docs/stdlib/encoding)** — JSON / CBOR / MessagePack /
  Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer /
  varint / DER。
- **[security/auth-primitives](/zh-tw/docs/stdlib/security/auth-primitives)**
  — JWT / COSE / TOTP / 密碼雜湊 / CSPRNG 權杖 /
  HPKE / Merkle。
- **[Weft 反向代理](/zh-tw/docs/stdlib/net/weft/overview)** —
  連線池、健康檢查、負載平衡器、斷路器、
  重試與速率限制器中介軟體。
