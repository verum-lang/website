---
sidebar_position: 4
title: "Prioritas HTTP (RFC 9218)"
description: "Nilai Priority Structured-header, bingkai PRIORITY_UPDATE, dan integrasi penjadwal."
locale: "id"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/id/docs/stdlib/net/http3/priority"
---

# Prioritas HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 mendefinisikan skema prioritas kecil lintas versi yang menggantikan
pohon dependensi aliran HTTP/2. Skema yang sama berlaku untuk HTTP/2 (RFC 9113
§5.3.2) dan HTTP/3 (`core.net.h3.priority`).

## Prioritas bertipe {#typed-priority}

`DEFAULT_URGENCY` adalah `3_u8` dan `MAX_URGENCY` adalah `7_u8`.
`H3Priority.default()` mengembalikan urgensi `3_u8` dengan pengiriman
inkremental dinonaktifkan (`false`). `H3Priority.new(urgency, incremental)`
menjepit urgensi di atas `7_u8` menjadi `7_u8`, dengan `0_u8` sebagai prioritas
tertinggi dan `7_u8` untuk lalu lintas latar belakang. Gunakan `urgency()` dan
`is_incremental()` untuk membaca nilainya, serta `beats(&other)` untuk
membandingkan dua prioritas (urgensi lebih rendah menang; seri memihak lalu
lintas non-inkremental).

## Header Priority (§4) {#priority-header-4}

Bentuk wire-nya adalah kamus Structured Field yang dipancarkan dalam header
permintaan atau respons:

```
priority: u=3, i
priority: u=0               ← urgensi tertinggi, non-inkremental
priority: u=6, i=?0         ← eksplisit "bukan inkremental"
```

Pengurai dan penyandi:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // byte header tersandi
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Aturan penguraian pada `core.net.h3.priority.parse_header`:

- Kunci `u` atau `i` yang hilang jatuh kembali ke bawaan RFC 9218
  (`urgency = 3_u8`, `incremental = false`).
- Nilai urgensi satu digit di luar `0..=7` (`u=8`, `u=9`) mengembalikan
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Pengurai mengimplementasikan subset minimal RFC 9218 (`u=<digit>`, `i`,
  `i=?1`, `i=?0`, dan koma berpemisah spasi putih); kunci kamus yang tidak
  dikenal atau token yang cacat mengembalikan `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` milik Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) jatuh kembali ke
  `PrioritySlot.default()` kapan pun header tidak ada atau `parse_header`
  gagal. Gunakan `is_explicit()` untuk memeriksa apakah header yang diurai
  digunakan, `into_h3_priority()` untuk memperoleh `H3Priority`, dan
  `before(&other)` untuk membandingkan slot.

Lihat [`priority_rfc9218`](#references).

## Bingkai PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Klien dan server dapat memperbarui prioritas aliran atau push yang masih
berjalan kapan saja melalui bingkai aliran-kontrol:

```
PRIORITY_UPDATE (aliran permintaan) — tipe bingkai 0xF0700
PRIORITY_UPDATE (ID push)           — tipe bingkai 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id atau push_id
    Priority Field Value (..)       ← byte Structured-Header
}
```

Tipe bingkai tersebut adalah bilangan bulat panjang-variabel QUIC 4-byte yang
menandakan bingkai ekstensi yang boleh diabaikan oleh peer bila tidak didukung
(RFC 9114 §7.2.8).

Tipe dan konstanta di `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // byte nilai-bidang Priority mentah
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interaksi SETTINGS {#settings-interaction}

RFC 9218 §5.1 mendefinisikan `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, nilai
`1`) bagi peer HTTP/2 untuk menandakan bahwa pohon dependensi-aliran RFC 7540
lama dinonaktifkan demi RFC 9218. HTTP/3 tidak memiliki pohon dependensi-aliran
RFC 7540, sehingga `core.net.h3.frame` tidak mendefinisikan konstanta khusus
untuk `0x09`; setiap entri `0x09` yang diiklankan peer diteruskan apa adanya di
`H3Settings.extras`.

## Integrasi penjadwal {#scheduler-integration}

`core.net.h3.priority` adalah codec wire dan model prioritas — ia tidak
melakukan penjadwalan antrean kirim itu sendiri. Pengurutan dinyatakan oleh
`H3Priority.beats(&other)` (dan dibungkus untuk handler Weft oleh
`PrioritySlot.before(&other)`):

```
1. Urgensi lebih rendah dikirim lebih dulu.
2. Dalam urgensi yang sama, non-inkremental dikirim sebelum inkremental.
3. Seri antara urgensi dan flag inkremental yang sama diserahkan kepada penjadwal (mis. round-robin).
```

`core.net.h3.server` dan `core.net.h3.client` saat ini memancarkan respons
dalam urutan penyelesaian dan tidak mengurutkan ulang aliran keluar menurut
`H3Priority` secara otomatis; penjadwal dan lapisan Weft mengonsumsi
`H3Priority` / `PrioritySlot` secara eksplisit.

## Referensi {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
