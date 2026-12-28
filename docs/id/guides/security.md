---
sidebar_position: 6
title: Keamanan
description: "Membangun program Verum yang aman — dan hal-hal yang perlu diwaspadai."
locale: "id"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/id/docs/guides/security"
---

# Keamanan {#security}

Sistem tipe dan alur verifikasi Verum menghilangkan seluruh kelas kerentanan.
Panduan ini meninjau perkakas yang tersedia beserta risiko sisanya.

:::caution{title="Apa yang direkomendasikan panduan ini, dan apa yang dijalankan build ini"}

Tabel berikut mencantumkan tingkat eksekusi yang tersedia untuk setiap primitif.

| Direkomendasikan di sini | Status di build ini |
|---|---|
| Tanda tangan ML-DSA, pertukaran ML-KEM-768 | Implementasi FIPS 203 / 204 / 205 murni-Verum dalam `core.security.pq` (verifikasi tingkat eksekusi target per algoritma). |
| Pertukaran kunci X25519 | Penurunan kunci publik dan penghitungan rahasia bersama berjalan di penerjemah. Kompilasi asli untuk panggilan publik ini dapat berhenti selama penurunan larik tetap (fixed-array lowering). |
| HKDF, HMAC, SHA-2 | Verum murni; terverifikasi di bawah penerjemah; eksekusi AOT asli memiliki keterbatasan penurunan larik tetap. |
| Sandi blok AES-128 / AES-256 | Terverifikasi terhadap vektor FIPS-197 pada AOT Tingkat 0 maupun Tingkat 1. |
| ChaCha20, Poly1305, AEAD | Verum murni; terverifikasi di bawah penerjemah; eksekusi AOT asli memiliki keterbatasan penurunan larik tetap. |

Jadi saran AEAD tetap berlaku secara desain dan, saat ini, hanya berjalan di
bawah `verum run`. Periksa [`security/overview`](/id/docs/stdlib/security/overview)
sebelum merencanakan berdasarkan baris mana pun di sini — halaman tersebut memuat
pengukuran per primitif dan diperbarui seiring ditutupnya cacat yang ada.

:::

## Apa yang dicegah Verum berdasarkan konstruksi {#what-verum-prevents-by-construction}

| Kelas | Mekanisme |
|---|---|
| Use-after-free | Pemeriksaan generasi [CBGR](/id/docs/language/cbgr) (referensi generasional berbasis kapabilitas) |
| Double-free | CBGR melacak generasi saat ini |
| Dereferensi null | Tidak ada `null`; `Maybe<T>` memaksa penanganan |
| Luapan penyangga (buffer overflow) | Pengindeksan terperiksa-batas; tipe penyempurnaan membuktikan dalam-rentang |
| Luapan bilangan bulat | API `checked_*` / `saturating_*` / `wrapping_*` eksplisit |
| Pembacaan memori tak terinisialisasi | `MaybeUninit<T>` + pemeriksaan pelolosan |
| Kebingungan tipe | Tipe nominal; konversi eksplisit |
| Balapan data (data race) | `Send` / `Sync` menegakkan keamanan utas pada waktu kompilasi |
| Injeksi perintah shell | `sh#"..."` melakukan escape otomatis pada argumen terinterpolasi; `Command.new(...).arg(...)` menghindari penguraian shell |
| Injeksi SQL / HTML | API kueri terparameter (`core.database`) dan penyandi HTML eksplisit (hanya `json#` dan `sh#` yang menjalankan pemeriksaan waktu-penguraian pada pipeline CLI bawaan) |
| Ketidakcocokan deserialisasi | Implementasi `Deserialize` eksplisit yang digabungkan dengan tipe penyempurnaan |
| Masukan pengguna tak tervalidasi | Tipe penyempurnaan memaksa validasi di batas |

## Apa yang tetap memerlukan disiplin {#what-still-requires-discipline}

- **Ketepatan kriptografis** — gunakan primitif kriptografi stdlib yang sudah
  teruji di bawah [`core.security`](/id/docs/stdlib/security/overview):
  [`aead`](/id/docs/stdlib/security/aead) untuk enkripsi terautentikasi,
  [`ecc`](/id/docs/stdlib/security/ecc) untuk X25519, [`pq`](/id/docs/stdlib/security/pq)
  untuk ML-KEM / ML-DSA, [`kdf`](/id/docs/stdlib/security/kdf) untuk HKDF.
  Jangan merancang primitif Anda sendiri — memilih mode yang salah atau
  memotong tag melemahkan keamanan secara fatal.
- **Kode waktu-konstan** — kompilator tidak menjamin ketahanan saluran-samping
  (side-channel) secara bawaan. Primitif kriptografi stdlib bersifat waktu-konstan
  secara konstruksi, dan
  [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle)
  wajib untuk setiap perbandingan byte rahasia. Jangan melakukan percabangan
  berdasarkan byte rahasia di kode Anda sendiri.
- **Kepercayaan rantai pasok** — lihat [model kepercayaan](/id/docs/tooling/cog-packages#trust-model)
  untuk tanda tangan cog dan buletin keamanan.
- **Kehabisan sumber daya** — DoS melalui memori, FD terbuka, antrean tugas.
  Gunakan kanal berbatas, semafor, batas `nursery`.
- **Kutu logika bisnis** — verifikasi membuktikan *apa yang Anda tulis*; jika
  spesifikasinya salah, pembuktian tidak membantu. Pasangkan kode terverifikasi
  dengan pengujian yang baik.

## Daftar periksa praktis {#practical-checklist}

### Masukan {#inputs}

- Semua masukan eksternal diurai melalui implementasi `Deserialize` bertipe dengan
  tipe penyempurnaan atau, untuk bentuk JSON sembarang, `Data` + validasi eksplisit.
- Validasi regex secara eksplisit melalui `core.text.regex` (pipeline CLI bawaan
  tidak menjalankan validasi `rx#` secara otomatis).
- Gunakan kueri terparameter melalui `core.database` alih-alih menginterpolasi
  teks tak tepercaya ke dalam string SQL.
- Jalankan perintah shell melalui `Command.new(...).arg(...)` atau literal
  bertag `sh#"..."` (yang melakukan escape otomatis pada nilai terinterpolasi)
  — jangan pernah menggabungkan string secara langsung.
- Lakukan escape pada teks tak tepercaya secara eksplisit sebelum merender HTML.

### Contoh pemeriksaan waktu-konstan dan penghapusan rahasia {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Autentikasi / otorisasi {#authentication-authorisation}

- Operasi sensitif memerlukan `using [Auth]` — tidak ada auth global.
- Gunakan tipe terbatas-kapabilitas: `Database with [Read]` untuk tampilan yang
  tidak boleh menulis.
- [`security.labels`](/id/docs/stdlib/security/labels) menyediakan tag
  klasifikasi waktu-jalan dan perbandingan eksplisit. Terapkan hasil
  perbandingan label dalam kebijakan aplikasi Anda; membungkus nilai dalam
  `Labeled<T>` tidak secara otomatis membatasi ke mana nilai itu dapat mengalir.

- Identitas beban kerja (K8s / multi-klaster / multi-cloud) —
  [`security.spiffe`](/id/docs/stdlib/security/spiffe) memberi Anda mTLS
  berbasis SPIFFE-ID dengan rotasi otomatis.

### Rahasia {#secrets}

- Jauhkan rahasia dari log dan respons publik. Tag waktu-jalan `Labeled<T>`
  tidak membuat pencatat (logger) menolak data sensitif.
- Untuk tipe yang menyimpan materi kunci, implementasikan `Drop` untuk
  menolkan penyangga sebelum dilepaskan menggunakan [`core.subtle.zeroize`](/id/docs/stdlib/subtle)
  (`secure_zero` untuk irisan byte, `secure_zero_text` untuk `Text`).
- Tarik rahasia dari penyimpanan khusus, bukan variabel lingkungan: HashiCorp
  Vault, AWS Secrets Manager, atau GCP Secret Manager melalui
  [`security.secrets`](/id/docs/stdlib/security/secrets).
- Variabel lingkungan lebih baik daripada teks biasa di disk; rahasia kontainer
  lebih baik daripada variabel lingkungan bila penyimpanan rahasia tidak tersedia.

### Kriptografi {#crypto}

- **Enkripsi terautentikasi** — gunakan lapisan AEAD:
  [AES-128/256-GCM atau ChaCha20-Poly1305](/id/docs/stdlib/security/aead).
  Jangan pernah AES mentah / ChaCha20 mentah — keduanya tidak memiliki autentikasi.
- **Tanda tangan** — [ML-DSA (pasca-kuantum)](/id/docs/stdlib/security/pq)
  untuk penandatanganan pasca-kuantum; [Ed25519 dan ECDSA-P256](/id/docs/stdlib/security/ecc)
  murni-Verum untuk interoperabilitas klasik dan warisan.
- **Pertukaran kunci** — [X25519](/id/docs/stdlib/security/ecc) dipasangkan
  dengan [ML-KEM-768](/id/docs/stdlib/security/pq) untuk hibrida-PQ adalah
  bawaan TLS 1.3 / QUIC.
- **KDF** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/id/docs/stdlib/security/kdf)
  untuk derivasi kunci dari IKM berentropi tinggi.
  [Antarmuka Argon2id](/id/docs/stdlib/security/auth-primitives#argon2id-support)
  memvalidasi profil, tetapi fungsi derivasinya mengembalikan
  `PasswordHashError.UnsupportedBackend`.
- **MAC** — [HMAC-SHA-256](/id/docs/stdlib/mac) adalah bawaan yang tepat untuk
  penandatanganan cookie / MAC token. Selalu verifikasi tag dengan
  `constant_time_eq`, jangan pernah `==`.
- **Jangan pernah** melakukan `unsafe`-cast antara `[Byte; N]` dan tipe lain
  tanpa penolan (zeroisation) terlebih dahulu.

### Jaringan {#network}

- **Hanya TLS 1.3.** Tumpukan TLS murni-Verum di
  [`core.net.tls13`](/id/docs/stdlib/net/tls/) hanya untuk 1.3 secara desain;
  tidak ada flag `tls12_fallback`. Klien mendeteksi sentinel penurunan versi
  RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) pada
  `ServerHello.random` dan membatalkan dengan `ProtocolVersion`.
- Muat penyimpanan kepercayaan sistem secara eksplisit:
  `ClientOptions.with_system_trust()` (H3) atau
  `QuicClientOptions.with_system_trust()` — keduanya membungkus
  `TrustStore.system()` dengan cadangan deterministik ke penyimpanan kosong
  pada backend macOS / Windows yang gagal.
- Penyematan sertifikat (pinning): bangun `TrustStore` dari rantai DER yang
  disematkan melalui `TrustStore.from_der(&[...])` dan konfigurasikan pada
  `ClientConfig` handshake TLS 1.3 Anda (perhatikan bahwa `ClientOptions`
  dan `QuicClientOptions` saat ini menjaga field `trust` dan
  `verify_hostname` tetap privat serta mengekspos `with_system_trust()`
  sebagai builder kepercayaan publiknya).
- Verifikasi nama host — diaktifkan secara bawaan di dalam `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) melalui pencocokan SAN
  RFC 6125 §6.4. Cadangan CN **tidak didukung** (usang).
- [QUIC](/id/docs/stdlib/net/quic/) dibatasi anti-amplifikasi hingga
  3× byte yang diterima (§21.1) sebelum validasi jalur selesai; tidak
  perlu konfigurasi — batasnya ditegakkan langsung di `path.vr`.
- Batasi laju masuk: `Semaphore` untuk koneksi bersamaan, leaky bucket
  untuk throughput per-IP.

### Konkurensi {#concurrency}

- Gunakan `nursery` dengan `on_error: cancel_all` untuk membatasi pohon tugas.
- Kanal berbatas (`bounded(N)`) untuk membatasi kedalaman antrean.
- Hindari keadaan bersama yang dapat diubah; utamakan pengiriman pesan (message-passing).
- `@verify(static)` menangkap pelanggaran `Send` / `Sync` pada waktu kompilasi.

### FFI {#ffi}

- Setiap blok `extern "C"` disertai kontrak batas
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Pointer masukan: validasi tidak null, periksa batas panjang.
- Pointer keluaran: nolkan sebelum kembali jika mengembalikan saat galat.
- String yang melintasi batas: `Text.from_utf8` — mengembalikan
  `Result<Text, Utf8Error>`, sehingga masukan tidak valid menjadi nilai yang Anda tangani.

### Verifikasi {#verification}

- Kode kritis-keselamatan: `@verify(thorough)`.
- Lema kritis-keamanan: `@verify(certified)` dengan term bukti.
- `@verify(certified)` di CI untuk modul mana pun yang menyentuh kriptografi,
  autentikasi, atau memori mentah.

## Audit {#auditing}

```bash
verum audit                      # pindai dependensi terhadap basis data buletin
verum analyze --context          # permukaan konteks kapabilitas per fungsi
verum analyze --escape           # distribusi tingkat referensi
verum analyze --refinement       # cakupan penyempurnaan / verifikasi
verum analyze --all              # semuanya dalam satu lintasan
verum smt-stats                  # statistik perutean pemecah dari build terakhir
```

## Melaporkan kerentanan {#reporting-vulnerabilities}

Masalah keamanan di Verum itu sendiri: kirim surel ke `security@verum-lang.org`
disertai PoC. Tim mengikuti kebijakan pengungkapan terkoordinasi 90 hari.

## Lihat juga {#see-also}

- **[stdlib keamanan](/id/docs/stdlib/security)** — label, region.
- **[Perkakas → paket cog → kepercayaan](/id/docs/tooling/cog-packages#trust-model)** — kepercayaan rantai pasok.
- **[Verifikasi → strategi menyeluruh](/id/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — validasi silang pemecah.
- **[FFI](/id/docs/language/ffi)** — kontrak batas.
