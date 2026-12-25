---
sidebar_position: 5
title: Server push HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Emisi PUSH_PROMISE, siklus hidup push_id, anggaran MAX_PUSH_ID, dan CANCEL_PUSH.
locale: "id"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/id/docs/stdlib/net/http3/server-push"
---

# Server push HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Server push memungkinkan origin mengirim respons secara preemptif yang akan
dibutuhkan klien sebelum klien memintanya. HTTP/3 membatasi cakupan server
push secara eksplisit: klien ikut serta (opt in) dengan mengiklankan batas
atas `MAX_PUSH_ID`, server mengumumkan push dengan `PUSH_PROMISE` pada aliran
permintaan yang sudah ada, dan server mengirimkan respons yang didorong pada
aliran push searah khusus.

## Siklus hidup {#lifecycle}

```
Klien                     Server
─────                     ──────
MAX_PUSH_ID(n) ────────►                          ← menaikkan anggaran
                        ◄──── PUSH_PROMISE(id,H)   ← umumkan pada aliran permintaan
                        ◄──── push stream (id)   ← buka aliran searah (jenis 0x01)
                              [push_id][HEADERS][DATA...]
[opsional]
CANCEL_PUSH(id) ───────►                          ← tolak push yang tertunda
                        ◄──── CANCEL_PUSH(id)    ← server menolak
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (diekspor ulang oleh `core.net.h3.*`) menyediakan
`PushEmitter`, `PushReservation`, `PushError`, dan `PUSH_STREAM_TYPE`.

`PushEmitter.new()` dimulai tanpa izin (grant) dari klien. Memanggil
`reserve(headers)` sebelum ada izin mengembalikan
`PushError.BudgetExhausted { requested, limit }`. `grant(0)` mengizinkan satu
reservasi untuk push ID `0`; batas yang lebih tinggi bersifat inklusif
terhadap ID yang diiklankan. Mengulang izin atau memberikan nilai yang lebih
rendah akan mempertahankan batas tertinggi yang sudah diterima.

Pemanggilan `reserve(encoded_headers)` yang berhasil mengembalikan
`PushReservation`:

- `id(&self) -> UInt64` mengembalikan push ID yang dialokasikan.
- `into_frame(self) -> H3Frame` mengembalikan `H3Frame.PushPromiseFrame` yang
  menyimpan push ID dan header permintaan terkode QPACK yang diberikan ke
  `reserve`.

Teruskan frame yang dihasilkan ke `core.net.h3.frame.encode_frame(&frame, &mut out)`
untuk menserialisasikan `PUSH_PROMISE` pada aliran permintaan asal:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Ketika klien membatalkan suatu push ID, catat dengan `mark_cancelled(push_id)`
dan periksa `is_cancelled(push_id)` sebelum membuka atau menulis ke aliran
push. `mark_client_goneaway(max_push_id)` mencatat ambang batas `GOAWAY` klien
sehingga reservasi berikutnya pada atau di atas `max_push_id` gagal dengan
`PushError.ClientGoneAway`. `PushError` juga mendefinisikan
`AlreadyCancelled(UInt64)` bagi pemanggil yang menegakkan pemeriksaan
pembatalan di lapisan integrasi.

`PushEmitter` mengelola anggaran push-ID sisi server, himpunan pembatalan, dan
batas atas `GOAWAY` secara lokal; `H3Connection` menerima frame `CANCEL_PUSH`
dan `MAX_PUSH_ID` pada aliran kontrol, sedangkan pembukaan dan penulisan aliran
searah push secara ujung-ke-ujung digerakkan oleh pemanggil atau lapisan
integrasi server.

## Frame PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← bagian bidang QPACK
}
```

Dipancarkan pada *aliran permintaan* (bukan aliran push). `Push ID`
mengidentifikasi aliran push searah mana yang membawa respons.
`Encoded Field Section` adalah bagian bidang QPACK untuk header *permintaan*
yang disimulasikan oleh server.

## Badan aliran searah push (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← jenis aliran = Push Stream
[varint push_id]                ← cocok dengan PUSH_PROMISE
[HEADERS frame]                 ← status respons + header respons
[DATA frame × N]                ← badan respons
[opsional TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` mendefinisikan byte jenis aliran `0x01_u8`.
`core.net.h3.frame` juga menyediakan `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type`, dan
`decode_stream_type` untuk pembingkaian dan penguraian awalan aliran searah.

## Frame MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Klien menaikkan batas atas dengan mengirimkan `H3Frame.MaxPushIdFrame(id)` pada
aliran kontrolnya. Server dapat menggunakan push ID hingga dan termasuk nilai
maksimum yang diiklankan.

## Frame CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Salah satu rekan (peer) dapat mengirim `H3Frame.CancelPushFrame(push_id)`:
klien untuk menolak janji (promise) yang tertunda, atau server untuk
menariknya kembali sebelum membuka aliran push. Jika server sudah membuka
alirannya, server mereset aliran tersebut dengan
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Konfigurasi {#configuration}

Klien membiarkan server push tetap nonaktif dengan tidak menyertakan
`MAX_PUSH_ID`. Server dapat mengabaikan galat reservasi
`PushError.BudgetExhausted` atau `PushError.ClientGoneAway` dan terus
melayani permintaan asli tanpa melakukan push.

## Referensi {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — enkoder `PUSH_PROMISE` / `CANCEL_PUSH` /
  `MAX_PUSH_ID` dan `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT tepat-byte
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
