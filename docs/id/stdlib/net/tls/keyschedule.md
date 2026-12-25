---
sidebar_position: 4
title: "Jadwal kunci TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret, dan rantai rahasia early → handshake → master → traffic."
locale: "id"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "987d812ed35cfcee"
slug: "/id/docs/stdlib/net/tls/keyschedule"
---

# Jadwal kunci TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` mengimplementasikan rantai rahasia early → handshake → application secara lengkap dengan tahap-tahap bertipe. Jadwal ini melewati empat tipe rahasia (`EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`), dengan menyimpan materi mentah di dalam `SecretBytes`:

```
PSK?                           DHE?
  │                             │
  ▼                             ▼
EarlySecret ──────► HandshakeSecret ──────► MasterSecret
  │                             │                │
  │ binder_key                  │ c_hs_traffic   │ c_ap_traffic
  │ res/ext binder              │ s_hs_traffic   │ s_ap_traffic
  │ c_e_traffic                 │                │ exporter_master
  │ e_exp_master                │                │ resumption_master
```

Setiap transisi tahap berupa metode pada tipe tahap saat ini: Anda menurunkan salt untuk `HandshakeSecret.derive(...)` melalui `EarlySecret.to_handshake_input()` dan salt untuk `MasterSecret.derive(...)` melalui `HandshakeSecret.to_master_input()`. `SecretBytes` membungkus `List<Byte>` sebagai pembawa rahasia bertipe; pengenalan nilai nol otomatis saat pelepasan (automatic zeroisation on drop) belum dipancarkan, sehingga pemanggil harus melepas atau menimpa buffer sensitif secara eksplisit bila diperlukan.

## HKDF-Expand-Label (§7.1) {#hkdf-expand-label-7-1}

```
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

API:

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};

let derived = hkdf_expand_label(
    HashKind.Sha256,
    secret_bytes,
    &LABEL_CLIENT_HS_TRAFFIC,      // "c hs traffic"
    transcript_hash.as_slice(),
    32,
)?;
```

Wire `HkdfLabel` tepat-byte RFC 8446 §7.1 untuk `"c hs traffic"`:

```
[0x00 0x20]                                    ← panjang = 32
[0x12]                                         ← panjang "tls13 " ++ label (0x12 = 18)
["tls13 c hs traffic"]                         ← 18 byte
[0x20]                                         ← panjang konteks = 32
[Hash(ClientHello || ServerHello)]             ← byte konteks
```

Lihat [`hkdf_expand_label_kat`](#references) dan [`derive_secret_label_bytes`](#references).

## Derive-Secret (§7.1) {#derive-secret-7-1}

```
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Katalog label (`core.net.tls13.keyschedule.derive_secret`):

| Label | Tujuan |
|-------|--------|
| `"ext binder"` | Kunci binder PSK eksternal |
| `"res binder"` | Kunci binder PSK pemulihan sesi |
| `"c e traffic"` | Lalu lintas awal klien (0-RTT) |
| `"e exp master"` | Master eksportir awal |
| `"c hs traffic"` | Lalu lintas jabat tangan klien |
| `"s hs traffic"` | Lalu lintas jabat tangan server |
| `"c ap traffic"` | Lalu lintas aplikasi klien |
| `"s ap traffic"` | Lalu lintas aplikasi server |
| `"exp master"` | Rahasia master eksportir |
| `"res master"` | Rahasia master pemulihan sesi |
| `"derived"` | Label penerusan antar-tahap |
| `"finished"` | Penurunan kunci MAC Finished |
| `"key"` / `"iv"` | Kunci / IV AEAD per rekaman |
| `"traffic upd"` | Rotasi KeyUpdate |
| `"resumption"` | Penurunan NST → PSK |

Lihat [`derive_secret_label_distinct`](#references) (dukungan V1).

## Rahasia awal (§7.1) {#early-secret-7-1}

```
EarlySecret = HKDF-Extract(0x00.., PSK?)         (PSK = 32/48 nol jika tanpa PSK)
binder_key    = Derive-Secret(EarlySecret, "{res|ext} binder", "")
c_e_traffic   = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master  = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es    = Derive-Secret(EarlySecret, "derived", "")
```

`early.early_exporter_master(&client_hello_hash)` mengambil ringkasan transkrip hingga `ClientHello` lengkap, termasuk binder PSK, dan mengembalikan `Result<SecretBytes, HkdfError>`. Keluarannya sepanjang 32 byte untuk SHA-256 dan 48 byte untuk SHA-384. Pembantu data awal (`core.net.tls13.handshake.early_data.derive`) memanggil metode ini dan menurunkan `client_early_traffic` bersamanya.

Pilih kunci binder PSK dengan `derive_binder_key(&early, flavor)` dari `core.net.tls13.handshake.psk`. Gunakan `BinderFlavor.ResumptionBinder` untuk tiket sesi dan `BinderFlavor.ExternalBinder` untuk PSK yang disediakan secara eksternal. Pilihan ini menentukan label HKDF yang dipakai jadwal kunci dan memisahkan kedua MAC binder untuk PSK serta transkrip yang sama.

`EarlySecret.derive_no_psk(hash)` menghasilkan varian tanpa-PSK di mana masukan PSK berupa vektor nol semua; `EarlySecret.derive_with_psk(hash, psk)` mengekstrak dari PSK yang diberikan. Lihat [`early_secret_paths`](#references) dan [`early_data_budget`](#references).

## Rahasia jabat tangan (§7.1) {#handshake-secret-7-1}

```
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

## Rahasia utama (§7.1) {#master-secret-7-1}

```
MasterSecret       = HKDF-Extract(derived_hs, 0x00..)        (32/48 nol)
c_ap_traffic       = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic       = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master    = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master  = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Rahasia lalu lintas → kunci AEAD {#traffic-secret-aead-keys}

Kunci dan IV per rekaman diturunkan oleh `TrafficSecret.derive_keys(key_len, 12)` melalui `HKDF-Expand-Label`:

```
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` menghasilkan 16 byte untuk AES-128-GCM / AES-128-CCM dan 32 byte untuk AES-256-GCM / ChaCha20-Poly1305. `CipherSuite.is_supported()` secara aktif menegosiasikan `TlsAes128GcmSha256`, `TlsAes256GcmSha384`, dan `TlsChaCha20Poly1305Sha256`.

## Rotasi KeyUpdate (§4.6.3 + §7.1) {#keyupdate-rotation-4-6-3-7-1}

`TrafficSecret.next_generation()` memajukan rahasia lalu lintas aplikasi:

```
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret,
                                        "traffic upd", "", Hash.len)
```

Teorema V2 ([`v2_key_update_theorem`](#references)) memverifikasi:

- Monotonisitas penghitung: `generation_{N+1} = generation_N + 1` per arah.
- Batas selisih rekan: `|generation_tx - generation_rx| ≤ 1` setiap saat.
- Reset urutan per rekaman: `record_seq = 0` pada setiap generasi baru.

## Kunci MAC Finished {#finished-mac-key}

`TrafficSecret.finished_key()` menurunkan kunci MAC untuk pesan `Finished`:

```
finished_key = HKDF-Expand-Label(handshake_traffic_secret,
                                 "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything))
```

## Eksportir (RFC 5705 + §7.5) {#exporter-rfc-5705-7-5}

```
exporter(label, context, length) =
    HKDF-Expand-Label(
        Derive-Secret(exporter_master, label, ""),
        "exporter", Hash(context), length
    )
```

`MasterSecret.exporter_master(&transcript_after_server_fin)` dan `EarlySecret.early_exporter_master(&transcript_after_ch)` memaparkan rahasia master eksportir RFC 8446 §7.5. Pemanggil yang mengimplementasikan eksportir RFC 5705 kustom menyusunnya dengan `derive_secret_with_empty_transcript` dan `hkdf_expand_label`.

QUIC **tidak** menggunakan eksportir RFC 5705 untuk perlindungan paket: sesuai RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` mengekspansi `TrafficSecret` TLS 1.3 secara langsung dengan `HKDF-Expand-Label` menggunakan label `"quic key"`, `"quic iv"`, `"quic hp"`, dan `"quic ku"` (untuk pembaruan kunci).

## Teorema V1 {#v1-theorem}

`derive_secret` bersifat injektif terhadap label: label yang berbeda menghasilkan byte keluaran yang berbeda di bawah asumsi HMAC standar. V1 ([`v1_derive_secret_theorem`](#references)) memverifikasi keunikan katalog label dan kontrak panjang keluaran secara statis melalui `verum verify`.

## Referensi {#references}

- `vcs/specs/L2-standard/net/tls13/hkdf_expand_label_kat.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/early_secret_paths.vr`
- `vcs/specs/L2-standard/net/tls13/early_exporter_master_kat.vr`
- `vcs/specs/L2-standard/net/tls13/keyschedule_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_directional_separation.vr`
- `vcs/specs/L2-standard/net/tls13/traffic_phase_direction.vr`
- `vcs/specs/L2-standard/net/tls13/key_update_rotation_distinct.vr`
- `vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/hash_kind_output_len.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
