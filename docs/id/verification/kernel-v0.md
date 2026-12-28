---
sidebar_position: 6
title: "kernel_v0 — meta-teori bootstrap Verum"
description: "Deskripsi aturan bootstrap sisi-Verum, manifesnya, dan batas antara kebijakan audit serta pemeriksa swahosting (self-hosted) yang dapat dieksekusi."
slug: "/id/docs/verification/kernel-v0"
locale: "id"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — meta-teori bootstrap Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` adalah cermin **berbahasa-Verum** dari
pemeriksa suku-pembuktian basis-tepercaya implementasi-host. Modul ini berada
di `core/verify/kernel_v0/` dan mengirimkan deskripsi 10-aturan
yang dapat diaudit secara manual, digunakan oleh manifes bootstrap beserta auditnya. Keberadaannya
tidak membuktikan setiap aturan kernel lainnya maupun implementasi pemeriksaan
swahosting (self-hosted).

Tujuan arsitekturalnya adalah pemeriksa Verum yang dapat dieksekusi dengan rantai
bootstrap yang dapat diverifikasi. Slot registri saat ini adalah pembungkus Rust: slot ini memanggil
pemeriksa langsung lalu memeriksa manifes aturan dan kebijakan. Swahosting (self-hosting)
memerlukan implementasi tambahan dan argumen kepercayaan kompilasi.

Untuk arsitektur berlapis tiga-tingkat-aturan lihat
[Kernel tepercaya](./trusted-kernel.md). Untuk pengujian diferensial
tiga-kernel — termasuk `kernel_v0` sebagai slot
algoritmik ketiga — lihat
[Arsitektur tiga-kernel](./two-kernel-architecture.md).

## Mulai cepat {#quick-start}

Verifikasi lema pelestarian-urutan minimal yang diperiksa secara bersih di bawah batas kepercayaan kernel:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Gambaran arsitektur {#1-the-architectural-picture}

```text
Deskripsi aturan sisi-Verum → manifes bootstrap dan sitasi
                                           ↓
.vproof → Certificate::verify langsung → pemeriksaan manifes/kebijakan
                                           ↓
                              keputusan slot-registri kernel_v0
```

Manifes mengklasifikasikan aturan sebagai tuntas secara struktural, diatribusikan ke suatu
kerangka kerja, atau membawa kewajiban yang tertunda. Daftar IOU-tertunda yang kosong
merupakan properti dari klasifikasi tersebut. Hal itu tidak berarti setiap hasil yang dikutip
telah diputar ulang sebagai bukti lokal atau bahwa keabsahan implementasi
mengikuti daftar tersebut.

## 2. 10 aturan minimal {#2-the-10-minimal-rules}

| Aturan | Berkas | Status | Deskripsi |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | Pencarian variabel dalam konteks: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — stratifikasi semesta, polimorfik terhadap ekspresi tingkat (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Pembentukan tipe-Π: `(A:U(n)) → (B:U(m))` di `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Pengenalan λ: tipe badan di bawah pengikat menghasilkan tipe Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Eliminasi penerapan + substitusi |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | Reduksi-β `(λx.M) N ⤳ M[N/x]` mempertahankan tipe |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | Ekuivalensi-η `λx.(f x) ≡ f` ketika `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Subpengetikan (kumulativitas semesta) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Penerimaan aksioma sadar-fondasi (khusus-Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Pemeriksaan positivitas (Berardi 1998 — non-positif ⇒ ⊥) |

Manifes bootstrap sepuluh-aturan menggunakan `DischargeStatus` miliknya sendiri.
Manifes ini mengklasifikasikan empat aturan sebagai tuntas secara struktural dan enam sebagai
`DischargedByFramework`. Label tersebut mencatat sebuah sitasi. Inventaris skema
aturan-kernel yang terpisah menggunakan `UnverifiedFrameworkReference` untuk
sitasi yang belum diverifikasi dan melacak keputusan model yang hilang secara eksplisit.
[Aksioma kerangka kerja](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Gerbang audit `verum audit --kernel-v0-roster` menelusuri
manifes dan memastikan setiap aturan memiliki berkas `.vr` yang sesuai.
Penyimpangan antara manifes dan sistem berkas merupakan kegagalan build.

## 3. Basis kepercayaan — apa yang dibaca auditor {#3-trust-base-what-the-auditor-reads}

Basis tepercaya cukup kecil bagi auditor untuk dibaca dari awal
hingga akhir:

| Komponen | Kontribusi kepercayaan |
|---|---|
| Modul `proof_checker` | pemeriksa CoC yang diperluas (Π/Σ/Id, tipe induktif terindeks orde pertama, dan definisi lokal transparan dengan polimorfisme semesta) — 17 aturan, `infer` + `check` dua arah |
| Sumber Verum `kernel_v0/` | cermin 10-aturan yang dapat diaudit manual; satu berkas per aturan beserta lema keabsahan |
| Pemverifikasi manifes | pemeriksaan-tipe struktural + kebersihan-audit manifes + jejak meta-keabsahan + penyaluran intrinsik-ketat per aturan |

Deskripsi sisi-Verum membuat keputusan dan kewajiban dapat diperiksa di dalam
bahasa tersebut. Klaim swahosting (self-hosting) yang lengkap selain itu memerlukan eksekusi
pemeriksa, pelestarian melalui kompilatornya, dan rantai kepercayaan bootstrap
yang eksplisit. Mengubah bahasa implementasi saja tidak menuntaskan
kewajiban tersebut.

## 4. Peran kernel diferensial {#4-the-differential-kernel-role}

`kernel_v0` adalah **slot ketiga** dalam
`verum audit --differential-kernel`:

| Slot | Implementasi | Status |
|------|----------------|--------|
| 1 | `proof_checker` (Algoritma A — dua arah + WHNF) | aktif |
| 2 | `proof_checker_nbe` (Algoritma B — NbE) | aktif |
| 3 | `KernelV0Kernel` (Algoritma C — pemverifikasi berbasis manifes yang mengonsumsi manifes sumber-Verum `kernel_v0/`) | aktif |

Invarian gerbang diferensial menguat: setiap sertifikat
dibandingkan di seluruh slot registri yang dipilih. Slot ketiga bergantung
pada slot pertama; ketidaksepakatan memerlukan pemeriksaan atas hasil pemeriksaan-suku
maupun hasil kebijakan.

## 5. Tata letak berkas {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← ikhtisar arsitektur
├── mod.vr                    ← agregator modul
├── core_term.vr              ← induktif CoreTerm (mencerminkan proof_checker::Term)
├── context.vr                ← Context (tumpukan tipe berindeks de Bruijn)
├── judgment.vr               ← keputusan Γ ⊢ t : T (keterbentukan-tipe yang baik)
├── soundness.vr              ← lema keabsahan tingkat atas
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← ikhtisar lema
    ├── mod.vr                ← agregator lema
    ├── beta.vr               ← konfluensi-β (lema Newman)
    ├── eta.vr                ← konfluensi-η
    ├── sub.vr                ← refl/trans subpengetikan
    ├── subst.vr              ← lema substitusi
    └── cartesian.vr          ← ketertutupan Kartesian konteks
```

Setiap berkas adalah sumber Verum yang dapat dibaca secara manual.

## 6. Kerincian per aturan — contoh pengerjaan `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Sebuah berkas representatif (`rules/k_var.vr`) mengirimkan:

- Keputusan (judgment): `Γ ⊢ Var(n) : Γ[n]` untuk konteks yang terbentuk dengan baik.
- Pengkodean Verum `introduce_var` (didefinisikan di `judgment.vr` dan
  diekspor ulang oleh `rules/k_var.vr`), mengembalikan `Maybe<Derivation>` —
  derivasi variabel ketika pencarian berhasil, dan `None` jika sebaliknya.
- Teorema keabsahan batas-indeks aritmetika `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  yang dianotasi dengan `@verify(formal)` dan `@kernel_discharge("kernel_var_strict")`
  serta dituntaskan melalui `proof by auto;`.

Masing-masing dari 10 berkas aturan memiliki struktur yang sama — keputusan +
pengkodean + lema + penuntasan atau admit. Auditor membaca berkas tersebut
secara menyeluruh tanpa ketergantungan eksternal.

## 7. Membaca daftar bootstrap {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` mencantumkan nama aturan,
simbol lema, berkas sumber, dan status bootstrap dari setiap entri manifes. Baris yang diklasifikasikan
sebagai `discharged_by_framework` juga menyertakan jalur lema lokal, pengidentifikasi
kerangka kerja, dan sitasi hulu. Audit memeriksa daftar tersebut terhadap
berkas-berkas sumber. Memeriksa bukti yang dikutip dan korespondensinya dengan
aturan bootstrap memerlukan bukti terpisah.

## 8. Mengapa cermin sisi-Verum terpisah {#8-why-a-separate-verum-side-mirror}

Cermin ini menyingkap keputusan yang dimaksud, ketergantungannya, dan
penyajian tingkat-sumbernya. Ia mendukung pemeriksaan penyimpangan-manifes dan menyediakan
antarmuka bagi pemeriksa Verum yang pada akhirnya dapat dieksekusi.

Gerbang diferensial yang ada membandingkan algoritma langsung dan NbE;
slot bootstrap-nya menambahkan pemeriksaan pada manifes cermin sembari menggunakan kembali
keputusan langsung. Ini adalah infrastruktur audit yang berguna dengan batas yang jelas,
bukan bukti bahwa implementasi kedua sudah berjalan di dalam Verum.

## 9. Referensi silang {#9-cross-references}

- [Kernel tepercaya](./trusted-kernel.md) — arsitektur aturan
  tiga lapisan.
- [Arsitektur tiga-kernel](./two-kernel-architecture.md) —
  lapisan diferensial tempat `kernel_v0` didaftarkan sebagai
  slot algoritmik ketiga (Algoritma C).
- [Menara refleksi](./reflection-tower.md) — lapisan meta-keabsahan
  di atas kernel.
- [Gerbang keabsahan](./soundness-gates.md) — formalisasi
  tingkat predikat.
- [Protokol audit](../architecture-types/audit-protocol.md) —
  gerbang `--kernel-v0-roster` dan `--soundness-iou`.
