---
sidebar_position: 33
title: script
description: "Penulisan skrip tertanam — program host Verum mengompilasi dan menjalankan skrip Verum pada waktu jalan, di dalam proses, pada interpreter VBC yang sama."
status: partial
status_detail: "Pengujian regresi interpreter mencakup callback host yang ditangkap dan generik, identitas host, serta masa hidup handle Engine. Session, Outcome, dan World masih mempertahankan jalur handle mentah warisan; hal ini tidak membuktikan isolasi sandbox penuh maupun paritas native."
locale: "id"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/id/docs/stdlib/script"
---

# `core.script` — Verum sebagai bahasa skripnya sendiri {#core-script-verum-as-its-own-scripting-language}

Program host Verum dapat mengompilasi dan menjalankan **skrip** Verum pada waktu jalan,
di dalam proses, pada interpreter VBC (bytecode Verum) yang sama tempat host itu sendiri berjalan.

`Engine` mengompilasi kode sumber melalui hook kompilator yang terpasang di host dan menjalankannya
di dalam interpreter. Tanpa hook tersebut, evaluasi sumber melaporkan
`CompilerUnavailable`; mengeksekusi modul yang sudah dikompilasi adalah operasi
yang terpisah. Penyematan native memerlukan integrasi kompilator/waktu jalan tersendiri.

Dalam kode native, mesin tingkat rendah `core.intrinsics.runtime.scripting`
melaporkan kegagalan ini secara langsung. `script_engine_eval` menghasilkan suatu keluaran yang membuat
`script_outcome_is_ok` bernilai false dan `script_engine_last_error_kind`
pada mesin mengembalikan `4` (`ErrorKind.Unavailable`). Setiap keluaran yang gagal
tetap dapat dibaca setelah mesin dibebaskan. Bebaskan setiap keluaran dengan
`script_outcome_free` dan setiap mesin dengan `script_engine_free`. Meneruskan
handle yang sudah kedaluwarsa atau jenis handle yang salah akan memicu galat waktu jalan.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Antarmuka API publik {#public-api-surface}

`core.script` mengekspor ulang enam tipe utama dari `core.script.engine`:

| Tipe | Peran |
|---|---|
| `Engine` | Antarmuka host kompilasi-dan-jalankan bertipe affine (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Handle affine kompilasi-sekali atas satu atau beberapa skrip tertaut yang berbagi heap (`Session.call(fn_name)`). |
| `World` | Lingkungan evaluasi persisten bertipe affine yang tabel bersama dan heap-nya bertahan di seluruh pemanggilan `World.eval(source)` (`World.new`, `World.eval`). |
| `ScriptValue` | Nilai batas host/skrip yang di-marshal: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Hasil evaluasi: `Ok(ScriptValue)` atau `Err(Text)`. |
| `ErrorKind` | Kategori kegagalan terstruktur yang dikembalikan oleh `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Buat mesin dengan batas sumber daya menggunakan
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (meneruskan `0`
membiarkan batas masing-masing tidak dibatasi). Teruskan nilai host ke dalam skrip sebelum
`eval` atau `call` menggunakan `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list`, dan `set_map`, lalu periksa keluaran skrip yang tertangkap melalui
`engine.stdout()`.

## Callback host {#host-callbacks}

`Engine.register(name, callback)` menerima `fn(Int) -> Int`. Sebuah callback mempertahankan
lingkungan yang ditangkapnya dan argumen generik leksikal yang diperlukan oleh
badannya, termasuk closure bersarang. Pendaftaran mempertahankan nilai yang dapat dipanggil tersebut;
pendaftaran tidak mengubah closure menjadi pengidentifikasi fungsi polos.

Sebuah callback terikat pada interpreter host dan modul asalnya. Host asing,
host yang kedaluwarsa, atau reset host akan membatalkan otoritas tersebut. Galat callback
merambat kembali melalui evaluasi skrip. Operasi mesin menggunakan
handle milik interpreter dan lease eksekusi eksklusif: handle usang
dan akses reentrant ke mesin yang sedang aktif akan ditolak.

## Tiga handle affine {#the-three-affine-handles}

`Engine`, `Session`, dan `World` dideklarasikan sebagai `affine`. `Engine` adalah
antarmuka kompilasi-dan-jalankan. `Session`, yang diperoleh melalui `load`, `link`, atau `link2`,
mempertahankan skrip yang telah dikompilasi dan status bersama di seluruh pemanggilan `Session.call`
tanpa mengompilasi ulang. `World` menyediakan lingkungan evaluasi bersama yang persisten
di seluruh pemanggilan `World.eval` skrip utuh.

Deklarasi ini dengan sendirinya tidak membuktikan keamanan handle pada waktu jalan.
Registri handle terperiksa hanya mencakup `Engine`; antarmuka `Session`, `World`, dan
outcome menggunakan jalur handle mentah yang memerlukan validasi masa hidup terpisah.

## Batas nilai dan cakupan validasi {#value-boundaries-and-validation-scope}

Callback host berjalan terhadap status host asalnya. Evaluasi skrip
menggunakan status interpreter tersendiri; model eksekusi bersama tidak menyiratkan
bahwa setiap nilai dapat melintasi heap tanpa konversi.

`Engine.call_args` mendukung argumen skalar mandiri. Argumen `Text`, `List`,
dan `Map` memerlukan rekonstruksi di sisi skrip (atau diteruskan melalui
setter global host `set_text`, `set_list`, dan `set_map`). Nilai yang terlihat
melalui `World` bersama menggunakan antarmuka terpisah dan tidak membuktikan dukungan
untuk argumen posisional komposit di `call_args`.

Penegakan kapabilitas juga bergantung pada titik masuknya. Jalur eksekusi outcome
milik engine memasang kebijakan kapabilitasnya (`ScriptCaps`); session yang dikompilasi
dan world bersarang tidak secara seragam mewarisi otoritas tersebut. Penggunaan ulang
interpreter tidak cukup untuk membuktikan isolasi sandbox. Lihat
[batas penegakan skrip](/id/docs/getting-started/script-mode#enforcement-limits).

Uji regresi callback dan handle interpreter berada di
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
Pengujian tersebut mencakup pembungkus `Engine`, callback yang ditangkap dan callback generik bersarang,
kepemilikan host yang tidak valid, kegagalan callback, dan handle usang. Pengujian ini tidak membuktikan
kesesuaian modul penuh, isolasi skrip tidak tepercaya, maupun paritas dengan penyematan native.

## Skrip mandiri dan pembantu shell {#standalone-scripts-and-shell-helpers}

`core.script` menyematkan eksekusi skrip di dalam program host Verum yang sedang berjalan.
Untuk skrip baris perintah mandiri — berkas `.vr` tanpa boilerplate yang dijalankan
dengan shebang `#!/usr/bin/env verum` atau frontmatter TOML `// /// script`,
yang dieksekusi baik di interpreter Tingkat 0 maupun AOT Tingkat 1 dengan caching
`ScriptCache` beralamat konten (`~/.verum/script-cache/` dan `~/.verum/script-aot-cache/`)
— lihat [Mode skrip](/id/docs/getting-started/script-mode).

Untuk argumen proses, fungsi bantu keluar, dan bootstrapping izin frontmatter
di dalam skrip shell (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), gunakan
`core.shell.script` — didokumentasikan di [core.shell](/id/docs/stdlib/shell).
