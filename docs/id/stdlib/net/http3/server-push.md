---
sidebar_position: 5
title: "Server push HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Pelacakan anggaran PushEmitter, emisi PUSH_PROMISE, pembingkaian aliran push, MAX_PUSH_ID, dan CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation, dan kodek bingkai push di core.net.h3.{push, frame} memiliki cakupan kesesuaian interpreter parsial di core-tests/net/h3/push dan core-tests/net/h3/frame; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "432e449cc92a83cf"
slug: "/id/docs/stdlib/net/http3/server-push"
---

# Server push HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Server push HTTP/3 sepenuhnya bersifat ikut serta (*opt-in*): klien
mengiklankan anggaran push melalui `MAX_PUSH_ID`, server memesan dan
mengumumkan push melalui `PUSH_PROMISE` pada aliran permintaan yang ada,
dan server mengirimkan respons yang didorong pada aliran push searah khusus
(`0x01`).

## Siklus hidup {#lifecycle}

```text
Klien                     Server
------                    ------
MAX_PUSH_ID(n) --------->                           // menaikkan anggaran inklusif
                        <----- PUSH_PROMISE(id, H)  // diumumkan pada aliran permintaan
                        <----- push uni-stream (id) // jenis 0x01 + push_id + HEADERS + DATA
[opsional]
CANCEL_PUSH(id) -------->                           // tolak push yang tertunda
                        <----- CANCEL_PUSH(id)      // server menarik kembali push
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (diekspor ulang oleh `core.net.h3`) menyediakan
`PushEmitter`, `PushReservation`, `PushError`, dan `PUSH_STREAM_TYPE`
(`0x01_u8`).

### Ringkasan API {#api-summary}

| Simbol | Tanda tangan / Peran | Perilaku |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Bita prefiks aliran push searah (RFC 9114 §6.2.2; `Byte` mengaliaskan `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Membuat emiter tanpa anggaran push hingga `grant(...)` dipanggil. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Menaikkan batas atas inklusif `MAX_PUSH_ID` (tidak pernah menurunkan pemberian yang ada). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Mengalokasikan ID push berikutnya dalam anggaran atau mengembalikan `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Melacak bingkai `CANCEL_PUSH` sebelum membuka aliran push. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Membatasi pemesanan mendatang pada batas ID-push `GOAWAY` rekan. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Membaca ID push terpesan atau mengonversi menjadi `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` dimulai tanpa pemberian izin klien; memanggil `reserve(headers)` sebelum pemberian izin mengembalikan `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` menetapkan batas atas inklusif (`grant(0_u64)` mengizinkan ID push `0`). Pemberian yang lebih rendah atau duplikat mempertahankan batas tertinggi yang diterima.
- `reserve(encoded_headers)` mengembalikan `Result<PushReservation, PushError>`, mengekspos `id(&self) -> UInt64` dan `into_frame(self) -> H3Frame` (menghasilkan `H3Frame.PushPromiseFrame`).

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn emit_push_promise() -> Result<List<Byte>, PushError> {
    let mut emitter = PushEmitter.new();
    emitter.grant(3_u64);

    let headers: List<Byte> = [0xD1_u8]; // QPACK terindeks :method GET
    let reservation = emitter.reserve(headers)?;
    let _push_id = reservation.id();

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    Result.Ok(wire)
}

fn main() {
    let wire = emit_push_promise().unwrap();
    assert(wire.len() > 0);
    print(f"h3 push ok: {wire.len()}B\n");
}
```

- Catat pembatalan klien dengan `mark_cancelled(push_id)` dan uji dengan `is_cancelled(push_id)` sebelum membuka aliran push.
- Catat batas `GOAWAY` klien dengan `mark_client_goneaway(max_push_id)` sehingga pemesanan berikutnya pada atau di atas `max_push_id` mengembalikan `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` tersedia untuk penegakan pembatalan lapisan integrasi.
- `PushEmitter` melacak anggaran push, pembatalan, dan batas atas `GOAWAY` secara lokal; `H3Connection.on_control_frame` saat ini menerima `MAX_PUSH_ID` dan `CANCEL_PUSH` sebagai no-op tanpa memperbarui status push, sehingga pengkabelan `PushEmitter` serta pembukaan/penulisan aliran searah push ujung-ke-ujung ditangani oleh lapisan integrasi server.

## Pembingkaian kawat {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // tajuk permintaan tersimulasi terenkode QPACK
}
```

### Aliran searah push (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // cocok dengan PUSH_PROMISE
[HEADERS frame]                   // status + tajuk respons yang didorong
[DATA frame * N]                  // isi respons yang didorong
[opsional trailing HEADERS]
```

`core.net.h3.frame` menyediakan `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type`, dan
`decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) dan `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: dikirim oleh klien pada aliran kendalinya untuk mengizinkan ID push hingga dan termasuk `id`. Mengabaikan `MAX_PUSH_ID` membiarkan server push tetap nonaktif.
- **`H3Frame.CancelPushFrame(push_id)`**: dikirim oleh salah satu rekan untuk membatalkan push yang tertunda. Jika server sudah membuka aliran push, server mereset aliran tersebut dengan `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Lihat juga {#see-also}

- [Ikhtisar `core.net.h3`](/id/docs/stdlib/net/http3/) — peta modul dan status kesesuaian.
- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — aliran kendali dan tipe aliran searah.
- [QPACK](/id/docs/stdlib/net/http3/qpack) — pengkodean tajuk permintaan tersimulasi untuk `PUSH_PROMISE`.
