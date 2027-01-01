---
sidebar_position: 4
title: "Prioritas HTTP (RFC 9218)"
description: "Nilai H3Priority bertipe, penguraian Priority Structured-Header, bingkai PRIORITY_UPDATE, dan pengurutan penjadwal."
status: partial
status_detail: "Penguraian prioritas RFC 9218, pengenkodean, dan tipe PRIORITY_UPDATE di core.net.h3.priority memiliki cakupan kesesuaian interpreter parsial di core-tests/net/h3/priority; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/id/docs/stdlib/net/http3/priority"
---

# Prioritas HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 mendefinisikan skema prioritisasi HTTP lintas versi yang menggantikan pohon dependensi HTTP/2 yang sudah usang. `core.net.h3.priority` menyediakan pengurai kawat, pengenkode, model `H3Priority` bertipe, dan struktur data bingkai `PRIORITY_UPDATE`.

## Mulai cepat {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Urai header Priority Structured Field dan bandingkan dengan bawaan RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // Pengenkodean kawat kanonis melakukan round-trip dengan bersih.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Urgensi di luar rentang dijepit ke MAX_URGENCY (7); PRIORITY_UPDATE menyematkan bita header.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` adalah `3_u8` dan `MAX_URGENCY` adalah `7_u8`.

- `H3Priority.default()` mengembalikan urgensi `3_u8` dengan pengiriman inkremental `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` menjepit `urgency > 7_u8` ke `7_u8` (`0_u8` adalah urgensi tertinggi; `7_u8` adalah latar belakang).
- `p.urgency() -> UInt8` dan `p.is_incremental() -> Bool` membaca field privat.
- `p.beats(&other) -> Bool` mendefinisikan urutan preferensi penjadwal: urgensi lebih rendah menang; pada urgensi yang sama, non-inkremental (`false`) mengalahkan inkremental (`true`).

### Ringkasan API {#api-summary}

| Simbol | Tanda tangan / Peran | Perilaku |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Mengembalikan urgensi bawaan RFC 9218 `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Menjepit urgensi di atas `7_u8` (`MAX_URGENCY`) turun ke `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Pengakses baca-saja atas bidang prioritas privat. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Preferensi penjadwal ketat (`u` lebih rendah lebih dulu, lalu non-inkremental). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Mengurai kamus Structured Field RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Mengenkode bita nilai header `Priority` kanonis (`u=<d>`, ditambah `, i` bila inkremental). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Membangun muatan `PRIORITY_UPDATE` yang menargetkan aliran permintaan atau ID push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Mendekode `field_value` tertanam kembali menjadi `H3Priority`. |

## Header `Priority` (§4) {#priority-header-4}

Header kawatnya berupa kamus Structured Field:

```text
priority: u=3, i
priority: u=0               // urgensi tertinggi, non-inkremental
priority: u=6, i=?0         // non-inkremental eksplisit
```

Gunakan `parse_header` dan `encode_header` untuk melakukan round-trip nilai header (lihat [Mulai cepat](#quick-start)).

### Aturan penguraian (`parse_header`) {#parsing-rules-parseheader}

- Kunci `u` atau `i` yang dihilangkan secara bawaan bernilai `urgency = 3_u8` dan `incremental = false`.
- Nilai urgensi satu digit di luar `0..=7` (`u=8`, `u=9`) mengembalikan `PriorityParseError.UrgencyOutOfRange(Int)`.
- Mendukung subhimpunan RFC 9218 ringkas (`u=<digit>`, `i`, `i=?1`, `i=?0`, pemisah koma/spasi putih); kunci tak dikenal atau token cacat mengembalikan `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` milik Weft mengekspos fungsi bebas `extract(&req)` bersama `PrioritySlot.from_header_value(bytes)`, yang kembali ke `PrioritySlot.default()` kapan pun header absen atau gagal diurai, dengan `is_explicit()`, `into_h3_priority()`, dan `before(&other)`.

## Bingkai `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Klien dan server dapat memprioritaskan ulang aliran aktif atau push pada aliran kontrol melalui tipe bingkai ekstensi RFC 9218 `0xF0700` (aliran permintaan) dan `0xF0701` (ID push):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 tidak memiliki pohon dependensi RFC 7540, sehingga `core.net.h3.frame` tidak mencadangkan konstanta khusus untuk `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`) milik HTTP/2; entri `0x09` apa pun yang diberikan rekan dipertahankan di dalam `H3Settings` (dapat diamati melalui `to_entries(&self)`; bidang `extras` di baliknya bersifat privat).

## Integrasi penjadwal {#scheduler-integration}

`core.net.h3.priority` memodelkan dan mengurai sinyal prioritas tanpa melakukan pengurutan ulang antrean kirim secara langsung. `core.net.h3.server` dan `core.net.h3.client` saat ini memancarkan respons dalam urutan penyelesaian; penjadwal dan middleware Weft mengonsumsi `H3Priority.beats(&other)` atau `PrioritySlot.before(&other)` secara eksplisit:

1. Urgensi lebih rendah dikirim terlebih dahulu.
2. Dalam urgensi yang sama, aliran non-inkremental dikirim sebelum aliran inkremental.
3. Seri antara urgensi dan bendera inkremental yang sama dipecahkan oleh kebijakan penjadwal pemanggil (misalnya round-robin).

## Lihat juga {#see-also}

- [Ikhtisar `core.net.h3`](/id/docs/stdlib/net/http3/) — peta modul dan status kesesuaian.
- [Bingkai HTTP/3](/id/docs/stdlib/net/http3/frames) — bingkai ekstensi aliran kontrol.
- [`core.net.weft`](/id/docs/stdlib/net/weft/overview) — integrasi `core.net.weft.h3_priority.PrioritySlot`.
