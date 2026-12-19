---
title: HTTP/3 クライアント
description: 'pure-Verum 製 QUIC スタック上の `core.net.h3.client.H3Client` を使用して HTTP/3 リクエストを発行します。'
locale: "ja"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/ja/docs/cookbook/h3-client"
---

# HTTP/3 クライアント {#http-3-client}

HTTP/3 のメッセージおよびフレーム API は QUIC ストリームのバイト列上で動作します。現在の高レベルクライアントはピアの名前解決と制御ストリームのキューイングまでを行いますが、そのトランスポートはまだアプリケーションバイト列を交換しません。以下の例では、接続の設定とメモリ上でのレスポンスデータの扱いを解説します。

## フィールドセクション上限の設定 {#configure-a-field-section-limit}

ピアが送信する非圧縮フィールドセクションに対して 32 KiB の上限を通知します。デフォルトではこの設定は省略されます。値 0 は有限の上限として扱われます。

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

クライアントを作成する前に、返された設定を `ClientOptions.default().with_settings(settings)` に渡してください。

## リクエストの構築 {#build-a-request}

`H3Request.get(authority, path)` は GET リクエストを構築します。所有権を持つバイト列ボディには `H3Request.post(authority, path, body)` を使用し、Content-Type などのフィールドを指定するには `with_header(name, value)` をチェーンします。`to_field_list()` はリクエストの擬似ヘッダを先に出力し、通常のヘッダは追加した順に出力されます。構築したリクエストを `client.send(&req)` に渡してください。クライアントの `get(path)` および `post(path, content_type, body)` ヘルパーは、接続 URL からオーソリティを取得して使用します。

## レスポンスの読み取り {#read-a-response}

フィールドを直接読み取ります。`status` は `UInt16`、および `body` は所有権を持つ `List<Byte>` です。`headers` と `trailers` の各リストには、`name` と `value` テキストを持つ `QpackHeaderField` 値が格納されます。同じ名前のヘッダが複数回現れることが重要な場合は、リストの順序で反復処理してください。空の `trailers` リストは、トレーリングフィールドセクションを持たないレスポンスを表します。

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

レスポンスを構築する際は、ステータス 200 には `H3Response.ok(body)` を、ステータスを明示的に指定するには `H3Response.status(code)` を使用します。`with_header(name, value)` でヘッダを追加できます。レスポンスを `H3Connection.send_response` に渡す前に、ボディを設定したりトレーラを追加したりすることが可能です。[HTTP/3 レスポンスの例](/ja/docs/stdlib/net/http3/)。

## トランスポートとセッション再開 {#transport-and-resumption}

`H3Client.connect` は HTTPS URL をパースし、ピアのアドレスを解決します。`connect_resumed` はそれに加えて、TLS セッションチケットに対してアーリーデータの長さをチェックします。どちらのコンストラクタもメモリ内の HTTP/3 接続を構築します。ピアとの間でリクエストの送信、レスポンスの受信、およびアーリーデータ受け入れの確認を行うには、QUIC ストリームトランスポートが必要です。フィールドセクション上限は、チケットのアーリーデータ上限とは独立して HTTP/3 ヘッダのサイズを制御します。

## エラー {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` は RFC 9114 §8.1 のエラーコードをラップします。[`h3_error_variants`](/ja/docs/stdlib/net/http3/) を参照してください。

## 関連項目 {#see-also}

- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — `H3Client` が出力するワイヤレイヤ。
- [QPACK](/ja/docs/stdlib/net/http3/qpack) — リクエストヘッダの圧縮方法。
- [`core.net.quic.api.QuicClient`](/ja/docs/cookbook/quic-client) — 基盤となるトランスポート。
