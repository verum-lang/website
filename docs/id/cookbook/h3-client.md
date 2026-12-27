---
title: Klien HTTP/3
description: "Kirim permintaan HTTP/3 melalui QUIC dengan core.net.http3.Http3Client serta konfigurasikan pengaturan, pembingkaian, dan permintaan HTTP/3 tingkat rendah dengan core.net.h3."
locale: "id"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/id/docs/cookbook/h3-client"
---

# Klien HTTP/3 {#http-3-client}

Verum menyediakan perkakas klien HTTP/3 pada dua lapisan:

- **`core.net.http3.client.Http3Client`** — klien HTTP/3 Verum murni ujung-ke-ujung di atas `QuicConnection` (RFC 9114 + RFC 9204 QPACK), siap menghubungi server QUIC aktif serta bertukar permintaan dan respons HTTP/3.
- **`core.net.h3`** — pembingkaian HTTP/3 tingkat kawat kanonis (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection`, dan fasad dalam-memori `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` adalah ekspor ulang langsung dari
`core.net.h3.error.H3ErrorCode`, sedangkan konstanta kawat bingkai /
`SETTINGS` berada di `core.net.h3.frame`.

## Mulai cepat {#quick-start}

Konfigurasikan `H3Settings` RFC 9114, bangun `H3Request`, enkode ke dalam bidang
header QPACK, lalu urai kembali dengan `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Permintaan HTTP/3 ujung-ke-ujung dengan `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` membangun koneksi QUIC
(menambahkan ALPN `"h3"` secara otomatis jika `config.alpn` kosong), membuka
ketiga aliran searah RFC 9114 §6.2 (kontrol dengan `SETTINGS`, enkoder
QPACK, dan dekoder QPACK), lalu mengembalikan *handle* klien yang dapat
digunakan kembali.

Kirim permintaan dengan
`client.request(method, &path, &headers, body_slice).await?` dan tutup secara
rapi dengan `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Permintaan GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Permintaan POST dengan payload JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Periksa `Http3Response` secara langsung melalui field publiknya:

| Field | Tipe | Deskripsi |
| --- | --- | --- |
| `status` | `StatusCode` | Status HTTP terdekode (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Header respons dalam urutan kawat (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | *Payload* respons lengkap yang dirakit ulang dari bingkai `DATA`. |
| `trailers` | `List<HeaderField>` | Header penutup (*trailing*) yang dikirim setelah `DATA`, jika ada. |

## Menangani `Http3Error` dan kode kesalahan kawat {#handling-http3error-and-wire-error-codes}

Operasi `Http3Client` mengembalikan `Result<T, Http3Error>`
(`core.net.http3.error`). Cocokkan varian `Http3Error` dan bandingkan
`Http3ErrorCode` terhadap konstanta RFC 9114 §8.1 dan RFC 9204 §6:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

Varian `Http3Error` meliputi `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore`, dan `Closed`.

## Pengaturan, permintaan, dan pembingkaian `core.net.h3` tingkat rendah {#low-level-core-net-h3-settings-requests-and-framing}

Gunakan `core.net.h3` secara langsung saat membangun mesin status HTTP/3
kustom, menguji kodek kawat QPACK / bingkai, atau menggerakkan `H3Connection`
di atas transport Anda sendiri.

### Mengonfigurasi batas bagian field {#configure-a-field-section-limit}

Iklankan batas 32 KiB untuk bagian field tak terkompresi yang dikirim oleh
rekan. `H3Settings.defaults()` tidak menyertakan pengaturan tersebut
(`field_section_limit()` mengembalikan `Maybe.None`). Meneruskan `0_u64`
mengiklankan batas nol byte yang terbatas; nilai di atas `QUIC_VARINT_MAX`
(`2⁶² − 1`) mengembalikan `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Teruskan pengaturan yang dikembalikan ke
`ClientOptions.default().with_settings(settings)` saat mengonfigurasi
struct opsi `core.net.h3.client`. `ClientOptions.default()` dimulai dengan
penyimpanan kepercayaan kosong (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` 30 detik, `connect_timeout` 10 detik, dan
`verify_hostname: true`; panggil `ClientOptions.with_system_trust()` untuk
memuat jangkar kepercayaan sistem jika tersedia.

### Menyusun `H3Request` dan memeriksa `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` membangun permintaan HTTPS GET. Gunakan
`H3Request.post(authority, path, body)` untuk badan `List<Byte>` milik
sendiri dan rangkai `with_header(name, value)` untuk menambahkan header
reguler. `to_field_list()` memancarkan keempat pseudo-header permintaan
(`:method`, `:scheme`, `:authority`, `:path`) terlebih dahulu, diikuti oleh
header reguler sesuai urutan penyisipan.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Pada `H3Response`, `status` bertipe `UInt16`, `body` adalah `List<Byte>`, dan
`headers` / `trailers` berupa `List<QpackHeaderField>`. Bangun respons dengan
`H3Response.ok(body)` atau `H3Response.status(code)` ditambah
`.with_header(name, value)`.

### Fasad dalam-memori `H3Client` dan pemeriksaan pelanjutan {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client vs. core.net.h3.client.H3Client"}

Gunakan `core.net.http3.client.Http3Client` (bagian pertama di atas) untuk
permintaan jaringan langsung melalui QUIC. `core.net.h3.client.H3Client`
meresolusi alamat rekan dan menyiapkan `H3Connection.new_client(opts.settings)`
dalam-memori (mengekspos `authority()`, `peer_addr()`, dan `selected_alpn()`),
sementara *hook* kirim/terima transport QUIC-nya belum dihubungkan untuk
bertukar byte rekan — memanggil `send`, `get`, atau `post` akan menunggu
hingga `opts.idle_timeout` dan mengembalikan `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` memvalidasi URL `https`
(mengembalikan `H3ClientError.UnsupportedScheme` untuk skema lainnya) dan
meresolusi rekan melalui `core.net.dns.resolve_async` (atau mengurai literal
IPv6 berkurung siku secara langsung).
`H3Client.connect_resumed(url_text, opts, session, early_data).await`
pertama-tama memeriksa `early_data.len()` terhadap
`session.early_data_limit()`, mengembalikan `H3ClientError.EarlyDataTooLarge`
jika melampaui batas sebelum mendelegasikan ke `connect`.

```verum
public type H3ClientError is
      UrlParse(UrlError)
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

## Lihat juga {#see-also}

- [Ikhtisar modul HTTP/3](/id/docs/stdlib/net/http3/) — kode kesalahan dan mesin status koneksi.
- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — pengkodean bingkai kawat dan konstanta `SETTINGS`.
- [QPACK](/id/docs/stdlib/net/http3/qpack) — bagaimana header permintaan dan respons dikompresi.
- [Klien QUIC](/id/docs/cookbook/quic-client) — transport `QuicConnection` yang mendasarinya.
- [Server HTTP/3](/id/docs/cookbook/h3-server) — pasangannya di sisi server.
