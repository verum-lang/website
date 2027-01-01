---
sidebar_position: 4
title: "Jadwal kunci TLS 1.3 (RFC 8446 §7)"
description: "HKDF-Expand-Label, Derive-Secret, dan rantai rahasia bertipe EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret."
status: partial
status_detail: "core-tests/net/tls13/keyschedule dan rangkaian submodul khusus keyschedule/{hkdf_label, derive_secret, schedule} lulus di bawah interpreter, mencakup pengodean HKDF-Expand-Label, Derive-Secret, penurunan EarlySecret -> HandshakeSecret -> MasterSecret -> TrafficSecret, derive_keys, finished_key, dan rotasi KeyUpdate di SHA-256 serta SHA-384; kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/tls/keyschedule"
canonicalSha256: "2956b3d9563d5f60"
slug: "/id/docs/stdlib/net/tls/keyschedule"
---

# Jadwal kunci TLS 1.3 — RFC 8446 §7 {#tls-1-3-key-schedule-rfc-8446-7}

`core.net.tls13.keyschedule` mengimplementasikan rantai rahasia early → handshake → application
RFC 8446 §7.1 secara lengkap menggunakan tipe berbeda untuk setiap tahap (`EarlySecret`,
`HandshakeSecret`, `MasterSecret`, `TrafficSecret`) yang ditopang oleh `SecretBytes`:

```text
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

Transisi tahap merupakan metode eksplisit pada tipe tahap saat ini: peroleh
salt penerusan untuk `HandshakeSecret.derive(...)` melalui `EarlySecret.to_handshake_input()`
dan untuk `MasterSecret.derive(...)` melalui `HandshakeSecret.to_master_input()`.
`SecretBytes` membungkus `List<Byte>` sebagai pembawa rahasia bertipe; penimpaan
nol otomatis saat pelepasan (zeroization on drop) belum dipancarkan oleh kompiler,
sehingga pemanggil harus menimpa buffer sensitif secara eksplisit apabila diperlukan.

## Mulai cepat {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.schedule.{
    EarlySecret, HandshakeSecret, MasterSecret,
};

fn main() {
    let sh_hash: [Byte; 32] = [0x20_u8; 32];
    let sf_hash: [Byte; 32] = [0x30_u8; 32];
    let dhe_shared: [Byte; 32] = [0x50_u8; 32];

    // 1. Rantai rahasia Early -> Handshake -> Master (SHA-256).
    let early = EarlySecret.derive_no_psk(HashKind.Sha256).unwrap();
    let hs_in = early.to_handshake_input().unwrap();
    let hs = HandshakeSecret.derive(HashKind.Sha256, hs_in.as_slice(), &dhe_shared[..]).unwrap();
    let c_hs = hs.client_traffic(&sh_hash[..]).unwrap();
    assert_eq(c_hs.finished_key().unwrap().len(), 32);

    let master_in = hs.to_master_input().unwrap();
    let master = MasterSecret.derive(HashKind.Sha256, master_in.as_slice()).unwrap();
    let c_ap = master.client_traffic(&sf_hash[..]).unwrap();

    // 2. Turunkan kunci AES-128-GCM (16B) + IV (12B), lalu rotasi melalui KeyUpdate.
    assert(c_ap.derive_keys(16, 12).is_ok());
    let next_gen = c_ap.next_generation().unwrap();
    assert(next_gen.derive_keys(16, 12).is_ok());
    print("tls13 full key schedule ok\n");
}
```

## `HKDF-Expand-Label` (§7.1) {#hkdf-expand-label-7-1}

```text
HkdfLabel {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " ++ Label;
    opaque context<0..255> = Context;
}
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)
```

```verum
mount core.net.tls13.cipher_suite.{HashKind};
mount core.net.tls13.keyschedule.derive_secret.{LABEL_CLIENT_HS_TRAFFIC};
mount core.net.tls13.keyschedule.hkdf_label.{hkdf_expand_label};
mount core.security.kdf.hkdf.{HkdfError};

fn derive_client_hs(
    secret_bytes: &[Byte],
    transcript_hash: &List<Byte>,
) -> Result<List<Byte>, HkdfError> {
    hkdf_expand_label(
        HashKind.Sha256,
        secret_bytes,
        &LABEL_CLIENT_HS_TRAFFIC,  // "c hs traffic"
        transcript_hash.as_slice(),
        32,
    )
}

fn main() {
    let secret: [Byte; 32] = [0x11 as Byte; 32];
    let mut hash: List<Byte> = [];
    let mut i = 0;
    while i < 32 {
        hash.push(0x22 as Byte);
        i = i + 1;
    }
    let key = derive_client_hs(&secret, &hash).unwrap();
    assert_eq(key.len(), 32);
    print(f"tls13 keyschedule ok: {key.len()}B\n");
}
```

Pengodean wire dari `HkdfLabel` untuk `"c hs traffic"` dengan ringkasan
transkrip SHA-256 32-byte:

```text
[0x00 0x20]                                    // length = 32
[0x12]                                         // len("tls13 c hs traffic") = 18
["tls13 c hs traffic"]                         // 18 byte
[0x20]                                         // panjang konteks = 32
[Hash(ClientHello || ServerHello)]             // 32 byte konteks
```

## `Derive-Secret` (§7.1) {#derive-secret-7-1}

```text
Derive-Secret(Secret, Label, Messages) =
    HKDF-Expand-Label(Secret, Label, Transcript-Hash(Messages), Hash.length)
```

Label kanonik yang didefinisikan di `core.net.tls13.keyschedule.derive_secret`
(semuanya saling berbeda untuk pemisahan domain):

| Label | Tujuan |
| --- | --- |
| `"ext binder"` | Kunci pengikat (binder key) PSK eksternal |
| `"res binder"` | Kunci pengikat PSK kelanjutan (resumption) |
| `"c e traffic"` | Lalu lintas awal klien (0-RTT) |
| `"e exp master"` | Master pengekspor awal |
| `"c hs traffic"` | Lalu lintas jabat tangan klien |
| `"s hs traffic"` | Lalu lintas jabat tangan server |
| `"c ap traffic"` | Lalu lintas aplikasi klien |
| `"s ap traffic"` | Lalu lintas aplikasi server |
| `"exp master"` | Rahasia master pengekspor |
| `"res master"` | Rahasia master kelanjutan |
| `"derived"` | Label penerusan antar-tahap jadwal kunci |
| `"finished"` | Derivasi kunci MAC `Finished` |
| `"key"` / `"iv"` | Kunci AEAD per rekaman dan IV statis |
| `"traffic upd"` | Rotasi rahasia `KeyUpdate` |
| `"resumption"` | Derivasi `NewSessionTicket` ke PSK |

## Rahasia awal, jabat tangan, dan master (§7.1) {#early-handshake-and-master-secrets-7-1}

### `EarlySecret` {#earlysecret}

```text
EarlySecret  = HKDF-Extract(0x00.., PSK?)          (PSK serba-nol jika tidak ada)
binder_key   = Derive-Secret(EarlySecret, "res binder" or "ext binder", "")
c_e_traffic  = Derive-Secret(EarlySecret, "c e traffic", ClientHello)
e_exp_master = Derive-Secret(EarlySecret, "e exp master", ClientHello)
derived_es   = Derive-Secret(EarlySecret, "derived", "")
```

- Bangun dengan `EarlySecret.derive_no_psk(hash)` atau `EarlySecret.derive_with_psk(hash, psk)`.
- `early.early_exporter_master(&client_hello_hash)` menerima ringkasan transkrip hingga `ClientHello` lengkap (termasuk pengikat PSK) dan mengembalikan 32 byte untuk SHA-256 atau 48 byte untuk SHA-384. `core.net.tls13.handshake.early_data.derive` menghitung baik `client_early_traffic` maupun `early_exporter_master`.
- Turunkan kunci pengikat PSK dengan `core.net.tls13.handshake.psk.derive_binder_key(&early, flavor)` menggunakan `BinderFlavor.ResumptionBinder` atau `BinderFlavor.ExternalBinder`.

### `HandshakeSecret` {#handshakesecret}

```text
HandshakeSecret = HKDF-Extract(derived_es, (EC)DHE shared secret)
c_hs_traffic    = Derive-Secret(HandshakeSecret, "c hs traffic", CH..SH)
s_hs_traffic    = Derive-Secret(HandshakeSecret, "s hs traffic", CH..SH)
derived_hs      = Derive-Secret(HandshakeSecret, "derived", "")
```

### `MasterSecret` {#mastersecret}

```text
MasterSecret      = HKDF-Extract(derived_hs, 0x00..)
c_ap_traffic      = Derive-Secret(MasterSecret, "c ap traffic", CH..SF)
s_ap_traffic      = Derive-Secret(MasterSecret, "s ap traffic", CH..SF)
exporter_master   = Derive-Secret(MasterSecret, "exp master", CH..SF)
resumption_master = Derive-Secret(MasterSecret, "res master", CH..CF)
```

## Rahasia lalu lintas ke kunci AEAD dan `KeyUpdate` {#traffic-secret-to-aead-keys-and-keyupdate}

`TrafficSecret.derive_keys(key_len, 12)` menurunkan kunci AEAD per rekaman dan IV statis 12-byte:

```text
key = HKDF-Expand-Label(traffic_secret, "key", "", key_len)
iv  = HKDF-Expand-Label(traffic_secret, "iv",  "", 12)
```

`AeadKind.key_len()` menghasilkan 16 byte untuk AES-128-GCM / AES-128-CCM dan 32 byte untuk AES-256-GCM / ChaCha20-Poly1305. Paket sandi yang dinegosiasikan secara aktif (`CipherSuite.is_supported()`) adalah `TlsAes128GcmSha256`, `TlsAes256GcmSha384`, dan `TlsChaCha20Poly1305Sha256`.

### Rotasi `KeyUpdate` (§4.6.3) {#keyupdate-rotation-4-6-3}

`TrafficSecret.next_generation()` memajukan rahasia lalu lintas aplikasi:

```text
next_traffic_secret = HKDF-Expand-Label(current_traffic_secret, "traffic upd", "", Hash.len)
```

Invarian protokol pembaruan kunci RFC 8446 §4.6.3 yang dilacak oleh sesi/pemanggil (`TrafficSecret.next_generation()` menurunkan rahasia berikutnya tanpa menyimpan penghitung generasi):

- Setiap arah memajukan generasinya secara monotonik (`generation + 1`).
- Generasi kirim dan terima tetap berada dalam selisih paling banyak `1` satu sama lain.
- Memasang `AeadState` generasi baru melalui `AeadState.new` mengatur ulang penghitung urutan per rekaman ke `0`.

### Kunci MAC `Finished` dan pengekspor (§4.4.4, §7.5) {#finished-mac-key-and-exporters-4-4-4-7-5}

- `TrafficSecret.finished_key()` memperluas `"finished"` untuk menghasilkan kunci HMAC bagi verifikasi `Finished`.
- `MasterSecret.exporter_master(&transcript_after_server_fin)` dan `EarlySecret.early_exporter_master(&transcript_after_ch)` memaparkan rahasia master pengekspor RFC 8446 §7.5 untuk pengekspor materi kunci RFC 5705 (`derive_secret_with_empty_transcript` + `hkdf_expand_label`).
- Perlindungan paket QUIC **tidak** menggunakan pengekspor RFC 5705: sesuai RFC 9001 §5.1, `core.net.quic.connection_sm.keys.derive_space_keys` memperluas `TrafficSecret` TLS 1.3 secara langsung dengan `"quic key"`, `"quic iv"`, dan `"quic hp"`, sementara `rotate_space_keys` memajukan rahasia dengan `"quic ku"` sebelum menurunkan kunci dan IV berikutnya.

## Lihat juga {#see-also}

- [Ikhtisar `core.net.tls13`](/id/docs/stdlib/net/tls/) — peta modul dan status.
- [Lapisan rekaman](/id/docs/stdlib/net/tls/record-layer) — memasang `TrafficKeys` ke dalam `AeadState`.
- [Kriptografi QUIC](/id/docs/stdlib/net/quic/crypto) — derivasi kunci QUIC dari rahasia lalu lintas TLS 1.3.
