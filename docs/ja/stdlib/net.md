---
sidebar_position: 1
title: "net — ネットワーキング"
description: "Verum のネットワーキングおよびプラットフォームランタイムインターフェースを通じた TCP、UDP、HTTP、TLS、および DNS。"
status: partial
locale: "ja"
canonicalId: "stdlib/net"
canonicalSha256: "d2f3f6856b9d6413"
slug: "/ja/docs/stdlib/net"
---

# `core.net` — ネットワーキング {#core-net-networking}

ネットワーク API は Verum のシステムインターフェースを使用します。ホストインタプリタのハンドラは Rust の `std::net` および libc を使用できますが、生成される AOT ネットワーキングコードは厳格な libc 非依存ターゲット境界に従わなければなりません。どちらのパスも同じ API セマンティクスを実装する必要があります。[ホストおよび AOT 依存関係要件](/ja/docs/architecture/no-libc-architecture)を参照してください。

`core.net.url.Url.parse` は URL をその構成要素へパースします。`host()` メソッドは authority からホストを返します。`https://user@example.org:443/path` のような URL に対して、返されるホストは `example.org` です。authority を持たない URL は `None` を返します。汎用 URL 型には `core.net` から `Url` を、HTTP クライアントの URL 型には `HttpUrl` をマウントしてください。

パースされた URL は、`scheme()` を通じて小文字のスキームを、`port()` を通じて明示的な数値ポートも公開します。URL でポートが省略されている場合、ポートは `None` になります。

`core.net.http.HttpClient` を実装する HTTP トランスポートは、`request.into_parts()` によってリクエストを消費できます。返されるタプルには、メソッド、URL、HTTP バージョン、ヘッダー、およびオプションの所有権付きボディが含まれます。`None` と明示的に指定された空ボディは引き続き区別可能です。

`core.net.http.Cookie` をクローンすると、そのオプションの `SameSite` ポリシーが保持されます。ポリシーを持たないクッキーは `to_set_cookie_header()` から属性を省略します。明示的な `SameSite.None` は `SameSite=None` を生成します。`SameSite.Lax` と `SameSite.Strict` はそれぞれに対応するヘッダー値を保持します。

## DNS レコード {#dns-records}

`core.net.dns.DnsRecord.record_type()` は、`A`、`AAAA`、`MX` などのレコードのニーモニックを含む所有権付き `Text` を返します。そのラベルはレコードがスコープを抜けた後も利用可能です。

## TCP 接続タイムアウト {#tcp-connection-timeout}

`core.net.tcp.TcpStream.connect_timeout(address, timeout_ms)` は、`ToSocketAddrs` エンドポイントとミリ秒単位の正のタイムアウトを受け取ります。接続候補は単一の単調増加時間バジェットを共有します。同期的な名前解決もこのバジェットを消費するため、デッドライン後に返ることがあります。呼び出しが成功すると、標準の `Read` および `Write` プロトコルをサポートするブロッキングストリームが返されます。

`SocketAddr` に対して `with_port(port)` を呼び出しても、IP アドレス、IPv6 フロー情報、およびインターフェーススコープは保持されます。ポートの範囲は 0 から 65535 です。新しいソケットをバインドする際に利用可能なポートを要求するには、`address.with_port(0)` を使用してください。

## ソケットのタイムアウトとトラフィッククラス {#socket-timeouts-and-traffic-class}

TCP ストリームおよび UDP ソケットでは、`set_read_timeout` と `set_write_timeout` が一度に片方向ずつ作用します。そのタイムアウトを解除するには `Maybe.None` を渡してください。Windows では、タイムアウトは符号なし 32 ビットミリ秒値に収まる必要があります。

UDP では、`set_ip_tos` と `set_ipv6_tclass` が送信時のトラフィッククラスを要求します。対応する `set_ip_recvtos` および `set_ipv6_recvtclass` 呼び出しは、受信データグラムの補助データを要求します。各戻り値を必ず検査してください。ソケットプロバイダがオプションを拒否する場合があります。要求が成功しただけでは、ピアが実際に受け取ったトラフィッククラスまでは確定できません。

## ソケットの所有権 {#socket-ownership}

`TcpStream` または `UdpSocket` は自身のソケットハンドルを所有します。Linux および macOS では、`try_clone()` が同じエンドポイントへの 2 つ目のハンドルを返します。各ハンドルは独立してクローズされるため、元のハンドルがスコープを抜けた後でも複製側で送受信できます。Windows では、どちらのメソッドも種別 `Unsupported` の I/O エラーを返します。

`TcpListener` と `UnixListener` はアフィン型です。リスナーをムーブすると所有権が移転します。所有者がドロップされるとディスクリプタはクローズされます。`as_raw_fd()` が返す値は借用されたものです。別の所有者に独立してクローズ可能なハンドルを渡す前に複製してください。

## 継承されたリスナー {#inherited-listeners}

Linux および macOS では、ディスクリプタを再利用したりスレッドを起動したりする前の起動時に `core.net.shutdown.listen_fds()` を呼び出してください。この関数は `LISTEN_PID` を現在のプロセスと照合し、正の 10 進数 `LISTEN_FDS` を読み取ります。スーパーバイザが `LISTEN_PIDFDID` を供給する場合、プロセスは自身の Linux pidfd アイデンティティも検証できなければなりません。呼び出しが成功すると、3 番から始まる通知されたすべてのディスクリプタに対して close-on-exec が有効化されます。後続のディスクリプタでエラーが発生した場合、それより前のディスクリプタが close-on-exec としてマークされたままになることがあります。

`listen_fd(index)` は 0 始まりの位置を参照します。いずれかのディスクリプタをクローズする前にすべての位置を取得してください。環境変数は保持され、繰り返し参照しても同じディスクリプタ番号が返されます。

ディスクリプタを排他的に所有しており、並行するクローズや置き換えを防げる場合にのみ、`unsafe` ブロック内で `core.net.shutdown.tcp_listener_from_raw_fd(fd)` または `core.net.shutdown.unix_listener_from_raw_fd(fd)` を使用してください。この関数はソケットファミリ、ストリーム種別、リスニング状態を検査し、close-on-exec を有効化します。成功時は返されたリスナーのみを使用してください。`Err(IoError)` の場合、ディスクリプタの所有権は依然として呼び出し元にあります。Unix リスナーのアドレスは UTF-8 として表現可能でなければなりません。その他のプラットフォームでは、これらの関数は未サポート操作エラーを返します。

## Unix ドメインストリーム {#unix-domain-streams}

Linux および macOS では、`core.net.unix.UnixListener.bind(&path)` がローカルストリームリスナーを作成します。クライアントは `UnixStream.connect(&path)` を使用します。`listener.accept()` と `listener.accept_async().await` はいずれも、ピアストリームとそのオプションのパス名を返します。同じパス名を再利用する必要がある場合は、リスナーをクローズした後にファイルシステムソケットのパス名を削除してください。

`UnixStream.read_async(&mut bytes).await` は、読み取り用に領域を確保した `List<Byte>` へ追記します。結果は追記されたバイト数を表します。ピアが `shutdown(ShutdownKind.Write)` を呼び出した後は、以前に送信されたバイト列が消費された時点で読み取りは 0 を返します。

接続中のピアについてカーネルへ問い合わせるには `stream.peer_cred()` を使用してください。成功した結果には、プロセス ID（`pid: Int32`）、実効ユーザー ID（`uid: UInt32`）、および実効グループ ID（`gid: UInt32`）を持つ `PeerCred` レコードが含まれます。負の PID は不明なプロセスを示します。アイデンティティを検査する際はこの問い合わせ結果を使用してください。アプリケーションコードは任意の数値を持つレコードを構築できてしまうためです。

### ファイルディスクリプタの受け渡し {#passing-file-descriptors}

`core/net/unix.vr` の `SCM_RIGHTS` 実装はリトルエンディアン 64 ビット Linux および macOS を対象としています。両メソッドとも `Result<Int, FdPassingError>` を返します。ディスクリプタ型には `core.sys.common.FileDesc` を使用してください。戻り値のカウントは転送されたペイロードのバイト数を示します。空でないバイトスライスを指定してください。1 回の呼び出しで最大 4096 バイトおよび 253 個のディスクリプタを扱えます。

- `stream.send_fds(buf, fds)` は `&[Byte]` と `&[FileDesc]` を借用します。送信側は所有権を保持します。正のショートライト（部分書き込み）が発生した後は、ディスクリプタを繰り返さずに残りのバイト列を送信してください。
- `stream.recv_fds(buf, fds)` は `&mut [Byte]` へ書き込み、新しいディスクリプタを `&mut List<FileDesc>` へ追記します。呼び出し元が各新規ディスクリプタの所有権を持ち、厳密に 1 回クローズしなければなりません。ピアがデータのみを送信した場合、リストは変更されません。`Ok(0)` はストリーム終端を示します。

Linux はディスクリプタを割り当てる際に close-on-exec を設定します。macOS では `recv_fds` が受信後にこのフラグを設定します。その間に子プロセスがディスクリプタを継承するのを防ぐため、呼び出しを `fork` および `exec` と直列化してください。

受信エラーが発生した場合、メソッドは回収できたディスクリプタをすべてクローズし、既存のエントリはそのまま残します。ソケットが関連するバイト列をすでに消費している可能性があります。

| `FdPassingError` バリアント | 意味 |
| --- | --- |
| `Os(code)` | システムコールがプラットフォームの `errno` で失敗しました。 |
| `Malformed(message)` | 空のバイトスライスや過多なディスクリプタなど、無効な入力または制御データです。 |
| `ControlBufferTooSmall { need, have }` | 公開フィールドが必要スペースと利用可能スペースをバイト単位で示します。切り詰め時には `need` が下界となる場合があります。 |
| `NotImplemented(message)` | このビルドでは対象ターゲット向けのディスクリプタ受け渡しが実装されていません。 |

パッケージ版 macOS インタプリタを用いたライブソケット検証ではディスクリプタ転送をカバーしています。Linux での実行およびネイティブバイナリは未検証のままです。

## TLS トランスポート {#tls-transport}

`core.net.tls` は、外部 C 製 TLS ライブラリや別個のホスト TLS プロバイダを必要とせず、[`core.net.tls13`](/ja/docs/stdlib/net/tls/)（RFC 8446）の上に純粋 Verum で TLS 1.3 トランスポートを実装します。`SystemCerts.load()` は、（設定済みかつ読み取り可能な場合の）`SSL_CERT_FILE` および macOS、Linux、Windows、FreeBSD の正規システム PEM バンドルから信頼済みルート証明書を読み込みます。

`core.net.tls.TlsStream.connect` は接続済み TCP ストリーム、サーバー名（SNI）、およびクライアント用 `TlsConfig` を消費します。サーバーは自身のストリームとアイデンティティ付きの設定（`with_identity`）を `TlsStream.accept` へ渡します。`TlsConfig.is_server()` は設定されたロールを報告します。確立されたストリームは `local_addr()` を通じてローカルアドレスを公開し、`set_read_timeout()` を通じてソケットタイムアウトを受け付けます。

MySQL および PostgreSQL アダプタは、ハンドシェイクが成功した後にのみ暗号化 I/O へ切り替わります。Weft の `Server.serve_tls` は TCP 接続を受け付け、HTTP を呼び出す前に各接続を純粋 Verum の TLS 1.3 サーバーハンドシェイクに通します。

## 関連項目 {#see-also}

- **[`core.net.tls13`](/ja/docs/stdlib/net/tls/)** — 純粋 Verum の TLS 1.3 プロトコルエンジン（RFC 8446）。
- **[`core.net.quic`](/ja/docs/stdlib/net/quic/)** — 純粋 Verum の QUIC v1 トランスポート（RFC 9000 / 9001 / 9002）。
- **[`core.net.http3` / `core.net.h3`](/ja/docs/stdlib/net/http3/)** — 純粋 Verum の HTTP/3 および QPACK（RFC 9114 / 9204）。
- **[`core.net.http2`](/ja/docs/stdlib/http2)** — 純粋 Verum の HTTP/2 フレーミング、HPACK、およびフロー制御。
- **[io](/ja/docs/stdlib/io)** — `Read`/`Write`/`AsyncRead`/`AsyncWrite` プロトコル。
- **[async](/ja/docs/stdlib/async)** — ネットワーク I/O を駆動するエグゼキュータ。
- **[sys](/ja/docs/stdlib/sys)** — ネットワークスタックの下層にある V-LLSI システムコール。
- **[encoding](/ja/docs/stdlib/encoding)** — JSON / CBOR / MessagePack / Base64 / Base32 / Base58 / hex / PEM / JCS / JSON Pointer / varint / DER。
- **[security/auth-primitives](/ja/docs/stdlib/security/auth-primitives)** — JWT / COSE / TOTP / パスワードハッシュ化 / CSPRNG トークン / HPKE / Merkle。
- **[Weft リバースプロキシ](/ja/docs/stdlib/net/weft/overview)** — コネクションプール、ヘルスチェック、ロードバランサ、サーキットブレーカ、リトライ、およびレートリミッタミドルウェア。
