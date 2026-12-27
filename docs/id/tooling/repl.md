---
sidebar_position: 6
title: REPL
description: Sesi terminal Verum interaktif yang didukung oleh pemeriksa tipe penuh, pustaka standar, pendahuluan skrip, dan penerjemah VBC.
locale: "id"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/id/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` menyediakan sesi terminal interaktif yang didukung oleh alur
kompilasi Verum lengkap, pustaka standar tertanam, pendahuluan skrip
berbasis permintaan, dan penerjemah VBC (bytecode Verum). Gunakan
[Studio](/id/docs/tooling/studio) ketika Anda menginginkan ruang kerja
grafis dengan navigasi proyek, diagnostik editor, dan hasil yang
terekam.

## Mulai cepat {#quick-start}

Jalankan fungsi mandiri ini di dalam berkas atau tempel `fib` langsung ke
`verum repl` untuk mengevaluasi ekspresi secara interaktif:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Peluncuran {#launching}

```bash
verum repl
```

Masukkan ekspresi, pengikatan, atau deklarasi langsung di prompt:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Ekspresi murni secara otomatis mengevaluasi dan menampilkan nilainya.
Pemanggilan keluaran eksplisit (`print(...)`, `println(...)`) dan
pernyataan alur kendali dieksekusi tanpa pencetakan ganda.

## Ekspresi, pengikatan, dan pendefinisian ulang {#expressions-bindings-and-redefinition}

- **Pengikatan runtime persisten**: Pengikatan `let` (`let x = ...`,
  `let mut count = 0`) bertahan lintas prompt untuk nilai runtime apa
  pun (`List`, `Map`, `Text`, rekaman, penutup/*closure*, dan nilai yang
  dibuka dengan `?`) tanpa memerlukan anotasi tipe. Memasukkan ulang
  `let x = ...` membayangi (*shadow*) pengikatan sebelumnya dengan rapi.
- **Deklarasi yang dapat didefinisikan ulang**: Item tingkat atas `fn`,
  `type`, `protocol`, `const`, `static`, `implement`, `context`, dan
  `mount` bertahan lintas prompt. Mendefinisikan ulang `fn`, `type`,
  `protocol`, `const`, atau `static` bernama menggantikan definisi
  sebelumnya dengan rapi alih-alih menghasilkan kesalahan simbol ganda.
- **Masukan yang gagal tidak merusak sesi**: Kesalahan sintaks, tipe,
  atau runtime membatalkan sel yang gagal sambil mempertahankan semua
  pengikatan dan deklarasi valid sebelumnya.
- **Pendahuluan skrip berbasis permintaan**: Pembantu skrip (`args`,
  `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`,
  `glob`, `Duration`, `Instant`, `Http1Client`) tersedia secara otomatis
  tanpa pernyataan `mount` manual.

## Penyuntingan interaktif dan masukan multi-baris {#interactive-editing-and-multi-line-input}

Pada terminal Unix interaktif, `verum repl` menyediakan penyuntingan
baris bawaan:

- **Penyuntingan kursor dan baris**: Panah Kiri/Kanan, Home (`Ctrl-A`),
  End (`Ctrl-E`), Backspace, Delete, hapus-ke-akhir (`Ctrl-K`),
  hapus-ke-awal (`Ctrl-U`), hapus-kata (`Ctrl-W`), bersihkan layar
  (`Ctrl-L`), dan batalkan baris (`Ctrl-C`).
- **Riwayat persisten**: Panah Atas/Bawah menelusuri riwayat perintah
  yang disimpan lintas sesi di `~/.verum/repl_history`.
- **Pelengkapan Tab**: Melengkapi `:commands`, kata kunci Verum, nama
  pendahuluan skrip, serta pengikatan atau deklarasi sesi yang aktif.
- **Cadangan non-TTY**: Ketika stdin disalurkan dari berkas atau perintah
  shell, REPL beralih secara otomatis ke pembacaan baris biasa tanpa
  urutan escape.

Prompt beralih ke `...` selama tanda kurung `()`, kurung siku `[]`, atau
kurung kurawal `{}` masih terbuka (mengabaikan pembatas di dalam literal
string dan komentar). Gunakan `:clear` atau `Ctrl-C` untuk membuang
penyangga multi-baris yang tertunda.

## Perintah (`:`) {#commands}

| Perintah | Tindakan |
| --- | --- |
| `:help`, `:h` | Tampilkan bantuan perintah dan contoh. |
| `:quit`, `:q`, `:exit` | Keluar dari sesi REPL dan simpan riwayat. |
| `:type`, `:t <expr>` | Simpulkan dan tampilkan tipe Verum dari `<expr>` menggunakan pemeriksa tipe. |
| `:load`, `:l <file>` | Uraikan, validasi, dan muat deklarasi dari berkas `.vr` ke dalam sesi. |
| `:time <expr>` | Evaluasi `<expr>` dan laporkan durasi kompilasi serta eksekusi. |
| `:bindings`, `:b` | Daftarkan `mount`, deklarasi, dan pengikatan `let` sesi yang aktif. |
| `:history` | Cetak riwayat perintah sesi terbaru. |
| `:source` | Cetak sumber sesi yang dirangkai. |
| `:status` | Tampilkan ringkasan alur kompilasi dan sesi. |
| `:clear`, `:c` | Buang penyangga multi-baris yang tertunda. |
| `:reset`, `:r` | Hapus semua pengikatan, deklarasi, dan masukan tertunda sesi. |

Evaluasi REPL yang berhasil merupakan bukti eksekusi runtime, bukan
pembuktian formal. Gunakan [verifikasi CLI](../verification/gradual-verification.md)
untuk memverifikasi kontrak fungsi secara formal.

## Opsi CLI dan penimpaan fitur bahasa {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Bendera | Efek |
| --- | --- |
| `--preload FILE` | Uraikan, validasi, dan muat deklarasi dari `FILE` sebelum menampilkan prompt pertama. |
| `--skip-verify` | Mulai sesi dalam mode verifikasi runtime alih-alih mode verifikasi otomatis, melewati penyelesaian bukti statis untuk iterasi interaktif yang lebih cepat. |
| `--tier interpret\|aot\|check` | Timpa `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Timpa `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Timpa `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Alihkan pembuatan kode GPU dan pemilihan backend. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Alihkan gerbang fitur sistem tipe (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Timpa batasan keamanan (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Nonaktifkan evaluasi waktu kompilasi atau ekspansi `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Konfigurasi bendera integrasi DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Penimpaan bergaya manifes yang dapat diulang yang diterapkan di atas bendera tingkat tinggi (misalnya `-Z types.universe_polymorphism=true` atau `-Z runtime.cbgr_mode=checked`). |

`verum repl` menyintesis himpunan fitur garis dasar profil Application dan
menerapkan bendera tingkat tinggi apa pun diikuti oleh penimpaan `-Z` (dengan
`-Z` menang saat terjadi konflik).

## Memuat berkas sebelumnya {#preloading-files}

Muat deklarasi sebelum prompt pertama dengan `--preload`, atau secara
dinamis di dalam sesi dengan `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Menjalankan skrip di luar REPL {#running-scripts-outside-the-repl}

Untuk skrip satu baris, alur pipa stdin, atau skrip berkas tanpa masuk ke
sesi interaktif, gunakan `verum -e '<expr>'`, `verum -`,
`verum script.vr`, atau `verum watch script.vr`. Lihat
[mode skrip](../getting-started/script-mode.md) dan
[Jam Pertama Anda](../getting-started/first-hour.md).

## Lihat juga {#see-also}

- [Studio](./studio.md)
- [Referensi CLI](../reference/cli-commands.md)
- [Mode skrip](../getting-started/script-mode.md)
