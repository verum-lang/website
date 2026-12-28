---
sidebar_position: 5
title: "Lifecycle — taksonomi 7 simbol CVE"
description: "Bagaimana Verum mengodekan kematangan setiap artefak arsitektural: sembilan varian yang dipetakan ke tujuh glif CVE kanonis."
slug: "/id/docs/architecture-types/primitives/lifecycle"
locale: "id"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — taksonomi 7 simbol CVE {#lifecycle-cve-7-symbol-taxonomy}

Setiap cog Verum mendeklarasikan `ModuleShape.lifecycle`-nya (kernel
`Shape.lifecycle`) — posisi artefak tersebut dalam
[taksonomi tujuh simbol CVE](../cve/seven-symbols.md). Deklarasi
ini dibaca oleh mekanisme audit, oleh linter, oleh
katalog anti-pola kompilator, dan oleh permukaan audiens ganda
yang merender tampilan baik bagi pengembang maupun bagi auditor.

Halaman ini adalah referensi operasional. Untuk kisah konseptual
di balik ketujuh simbol tersebut, baca
[CVE — Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi](../cve/overview.md);
untuk tabel glif kanonis, baca
[CVE — tujuh simbol kanonis](../cve/seven-symbols.md). Halaman ini
mengasumsikan keduanya.

## 1. Varian Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

Sembilan varian — tujuh di antaranya berkorespondensi dengan glif CVE kanonis;
dua (`Plan` dan `Obsolete`) adalah varian warisan ATS-V yang dipertahankan demi
kompatibilitas mundur.

| Varian | Glif CVE (`lifecycle_cve_glyph`) | Tag (`lifecycle_tag`) | Peringkat (`lifecycle_rank`) | Diizinkan dalam korpus matang? |
|--------|----------------------------------|-----------------------|------------------------------|--------------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | ya (memerlukan penutupan CVE lengkap) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | ya |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | ya |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | ya |
| `Plan(target_completion)` | `"Plan"` (warisan) | `"plan"` | 3 | bawaan warisan saat tidak beranotasi |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | kernel mewajibkan `@plan(...)` (`AP-034`, saat ini aktif tanpa syarat di kompilator/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | tidak — dilarang dalam `strict: true` (`AP-035`; flag korpus belum terhubung) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | tidak — mengutipnya memicu `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, warisan) | `"obsolete"` | 0 | tidak — ganti sebelum penghapusan |

## 2. Lokasi deklarasi {#2-declaration-sites}

Sebuah cog mendeklarasikan Lifecycle sekali, di dalam atribut `@arch_module(...)`
pada pernyataan `module …;`-nya:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Dua akibat langsung:

1. **Satu Lifecycle per cog.** Lifecycle adalah klaim tingkat modul, bukan
   atribut per fungsi. Granularitas verifikasi tingkat fungsi
   dinyatakan melalui `@verify(strategy)` (tangga verifikasi).
   (Di `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   saat ini dinormalisasi ke `ConfidenceLevel.Medium`, `Conditional(...)`
   menormalisasi daftar kondisinya menjadi kosong, dan `Retracted(...)`
   menormalisasi `replacement` menjadi `Maybe.None`; `@plan(...)` belum
   diurai ke dalam `DiagnosticContext.has_plan_attribute`.)
2. **Nilai bawaan dan keketatan.** Ketika `lifecycle` dihilangkan dari
   `@arch_module(...)`, `shape_default_for_unannotated()` menjadikannya secara bawaan
   `Lifecycle.Plan("unspecified")`. Ketika `strict: true` disetel,
   parser mewajibkan penutupan CVE lengkap (`cve_closure` atau tiga
   bidang datar `cve_closure_*`), `AP-035` menolak
   `Lifecycle.Interpretation`, `AP-037` mewajibkan `declarations.purpose`,
   dan untuk `Lifecycle.Theorem(...)`, `AP-038` mewajibkan
   `declarations.substrate`.

## 3. Pengurutan Lifecycle dan disiplin kutipan {#3-lifecycle-ordering-and-citation-discipline}

Poset pada `Lifecycle` bersifat *penumpu beban* dalam pemeriksa arsitektural.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
menegakkan satu ketidaksamaan peringkat yang ketat pada setiap kutipan langsung:

> Sebuah cog dengan Lifecycle berperingkat `R` hanya boleh mengutip cog dengan
> Lifecycle berperingkat `≥ R` (pelanggaran terjadi kapan pun
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Pengurutan peringkatnya adalah:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Konsekuensi dari poset peringkat ini:

- Cog `[T]` `Theorem` (peringkat 6) boleh mengutip cog `[T]` (peringkat 6); mengutip
  cog berperingkat lebih rendah secara ketat (seperti `[D]`/`[C]` pada 5, `[P]` pada 4, atau
  `[H]` pada 2) memicu `AP-009`.
- Cog `[D]` `Definition` atau `[C]` `Conditional` (peringkat 5) boleh mengutip
  `[T]` (6), `[D]` (5), atau `[C]` (5), tetapi tidak `[P]` (4), `Plan` (3),
  `[H]` (2), `[I]` (1), atau `[✗]`/`[O]` (0).
- Cog `[P]` `Postulate` (peringkat 4) boleh mengutip peringkat `≥ 4`, dan seterusnya ke bawah
  poset.

Jebakan yang umum adalah regresi lifecycle *transitif*: cog `A` (peringkat 6)
mengutip cog `B` (peringkat 6), yang pada gilirannya mengutip cog `C` (peringkat 2 `[H]`). Sisi
langsung `A → B` memenuhi `AP-009`, tetapi rantai 2-lompatan `A → B → C`
memicu
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
melalui `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Panduan operasional varian demi varian {#4-variant-by-variant-operational-guide}

Setiap varian memiliki disiplin yang direkomendasikan mengenai *kapan menggunakannya*,
*atribut tambahan apa yang perlu ditambahkan*, dan *bagaimana mematangkannya*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Kapan:** cog telah dibuktikan sepenuhnya, klaim verifikasinya terlunasi pada
`VerifyStrategy` yang dideklarasikan, dan ketiga sumbu CVE (Konstruktif,
Dapat Diverifikasi, Dapat Dieksekusi) telah tertutup.

**Atribut pendamping:** `@verify(certified)` (atau strategi kuat
lainnya) pada fungsi publik, `cve_closure` penuh (baik rekaman
`cve_closure: CveClosure { ... }` maupun datar `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`), dan secara opsional
penanda `@framework(...)` untuk hasil eksternal yang dikutip. Dalam **mode
ketat**, cog tersebut juga harus mendeklarasikan:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — ambang batas yang dideklarasikan
  untuk membatasi audit
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  pengungkapan substrat kognitif
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — diwajibkan kapan pun
  `Foundation` berada **di luar** enam profil domain CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Pengertian sumbu E.** Sebuah Theorem `[T]` mensyaratkan E dalam pengertian
**`StructuralReadiness`**, sesuai
[tiga sumbu CVE §3.0](../cve/three-axes.md#three-senses). "Sedang
berjalan di produksi" (`CurrentExecution`) dan "pernah berjalan di masa lalu"
(`PostFactumChronicle`) adalah konsep yang berbeda; mencampuradukkannya dengan
kesiapan struktural adalah tabrakan register.

**Penegakan.** Mendeklarasikan `Lifecycle.Theorem(...)` tanpa
rangkap tiga CVE yang tertutup penuh memicu
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) pada tingkat keparahan
`Error` di `verum_kernel::arch_anti_pattern` **terlepas dari
flag `strict`** (penutupan AT-2 `check_theorem_cve_required_v`). Karena
`CveIncomplete` diklasifikasikan sebagai kewajiban yang belum terpenuhi
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), kompilasi biasa
menampilkannya sebagai peringatan yang membawa `ATS-V-AP-010` agar utang pembuktian tidak
merambat ke para bergantung, sementara `verum arch check --strict` dan
`verum audit` memperlakukannya sebagai galat yang menggagalkan (dan `strict: true` mewajibkan
ketiga bidang CVE pada saat penguraian). Itulah sebabnya tajuk pustaka standar
secara bawaan menggunakan `Lifecycle.Definition`: sebuah modul yang mendefinisikan
permukaannya tanpa mengklaim teorema menyatakannya secara jujur dan meningkatkannya menjadi
`Theorem` bersama dengan penutupan CVE-nya.

**Jalur pematangan:** tidak ada — `[T]` adalah status terminal. Untuk *menarik kembali*
sebuah `[T]`, bertransisilah ke `Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Contoh:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Kapan:** cog menetapkan sebuah *batas* — tipe, entri ontologi
kapabilitas, konstanta konfigurasi. Tidak ada teorema yang perlu
dibuktikan; definisi itu sendirilah kontennya.

**Atribut pendamping:** `@derive(...)` untuk derivasi protokol,
`@repr(C)` untuk rekaman yang relevan dengan FFI.

**Jalur pematangan:** tidak ada — `Definition` bersifat terminal. Jika batas tersebut
mendapatkan teorema yang memerlukan pelunasan formal, tingkatkan ke `Conditional` atau
`Theorem` bersama penutupan CVE lengkap.

**Contoh:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Kapan:** cog dibuktikan *di bawah asumsi yang tercantum*. Di luar
asumsi tersebut, klaim cog tidak berlaku. Berguna ketika pembuktian bergantung pada
invarian eksternal (jaminan OS, perilaku perangkat keras, atau prakondisi
protokol eksplisit).

**Atribut pendamping:** `@verify(formal)` (atau lebih kuat) pada fungsi
yang melunasi properti kondisional tersebut.

**Jalur pematangan:** lunasi kondisi-kondisinya (pindah ke `[T]`) atau
turunkan ke `[H]` jika kondisi tidak dapat dipenuhi.

**Contoh:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Catatan: `parse_lifecycle` saat ini menerima `Lifecycle.Conditional(...)`
dan menyimpan daftar kondisi kosong di dalam `Shape` yang diurai.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Kapan:** cog diterima *tanpa* pembuktian internal, berdasarkan
kekuatan kutipan eksternal: makalah peer-reviewed,
korpus pembuktian terpublikasi, atau aksioma pelunasan kernel.

**Atribut pendamping:** `@framework(name, "citation")` atau
`@kernel_discharge("...")` pada aksioma yang dipostulatkan agar `verum audit
--framework-axioms` dan `verum audit --arch-discharges` memerincinya.

**Jalur pematangan:** umumnya terminal. Untuk menginternalisasi suatu postulat
(mengganti kepercayaan eksternal dengan pembuktian internal), naikkan ke `[C]` atau
`[T]` dan hapus kutipan aksioma kerangka kerja.

**Contoh:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(warisan)* {#4-5-plan-targetcompletion-text-legacy}

**Kapan:** pekerjaan yang telah dikomitmenkan, belum diimplementasikan. Berbeda dengan `[P]`
Postulate (yang membawa dukungan kutipan eksternal). Juga digunakan sebagai
`lifecycle` bawaan di `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Alasan dipertahankan.** Deklarasi `@arch_module(lifecycle: Lifecycle.Plan(...))`
yang sudah ada tetap didukung demi kompatibilitas mundur.

**Panduan penggantian.** Kode baru sebaiknya memilih
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` yang dipasangkan dengan
rencana pematangan eksplisit (dengan catatan bahwa `@plan(...)` belum
dihubungkan ke `DiagnosticContext.has_plan_attribute`), `Postulate` untuk
asumsi berkutipan, dan `Conditional` untuk pembuktian kondisional.

**Perlakuan audit.** `Plan` memiliki peringkat `3` (di atas `Hypothesis` pada 2
dan di bawah `Postulate` pada 4) serta tag `"plan"` / glif `"Plan"`. Varian ini
tidak memicu galat dengan sendirinya, meskipun cog berperingkat lebih tinggi (`Theorem`,
`Definition`, `Conditional`, `Postulate`) tidak dapat mengutip cog `Plan`
tanpa memicu `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Kapan:** spekulasi atau desain aktif tanpa pembuktian atau pengujian. Di
dalam predikat kernel `check_hypothesis_without_maturation_plan`, cog
`[H]` tanpa `ctx.has_plan_attribute` memicu
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` dalam mode ketat, `Warning` dalam mode lunak). Pada pass
kompilator dan CLI saat ini, `@plan(...)` belum diurai ke dalam
`has_plan_attribute`, sehingga `AP-034` aktif pada setiap cog
`Lifecycle.Hypothesis` (dan `parse_lifecycle` menormalisasi tingkat
kepercayaan yang diurai ke `ConfidenceLevel.Medium`).

**Atribut pendamping:** `@plan(target: "...", milestones: [...])`
(konvensi dokumentasi hingga terhubung ke `has_plan_attribute`).

**Jalur pematangan:** seiring cog matang, bertransisilah ke:

- `Conditional(...)` setelah ada pembuktian di bawah hipotesis eksplisit,
- `Theorem(...)` setelah ada pembuktian tanpa syarat dengan penutupan CVE lengkap, atau
- `Retracted(...)` jika hipotesis ditinggalkan atau dibantah.

**Contoh:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Kapan:** cog telah dituliskan dengan ketiga sumbu CVE absen
dan tanpa rencana pematangan. *Hanya transisional*. Korpus yang matang berisi
nol entri `[I]` — setiap Interpretation harus dimatangkan ke
status yang lebih tinggi atau dihapus sebelum dirilis.

Dalam mode `strict: true` (atau ketika `ctx.in_mature_corpus` disetel
dalam pemeriksaan kernel — `phase_ats_v` dan `verum audit --arch-corpus`
saat ini membiarkan `in_mature_corpus` bernilai `false`, sehingga hanya
`strict: true` yang memicunya pada jalur kompilator/CLI), mendeklarasikan
`Lifecycle.Interpretation(...)` memicu
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), dan `lifecycle_is_mature_corpus_forbidden` mengembalikan `true`
secara eksklusif untuk `Interpretation`.

**Jalur pematangan:** buktikan (`→ [T]` / `[C]`), turunkan dengan rencana
(`→ [H]` + `@plan(...)`), atau hapus.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Kapan:** artefak telah ditarik kembali secara sengaja — dibantah,
diusangkan, atau dihapus dari cakupan. Catatan tetap disimpan sebagai *contoh
negatif* dalam kronik audit.

Mengutip cog `[✗]` dari lifecycle mana pun yang bukan retracted memicu
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
pada tingkat keparahan `Error` terlepas dari peringkat cog pengutip. (Cog `[✗]`
yang mengutip cog `[✗]` lain diizinkan untuk penautan kronik.)

**Contoh:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Catatan: `parse_lifecycle` saat ini menangkap argumen string pertama
sebagai `reason` dan menyetel `replacement` ke `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(warisan)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Kapan:** diusangkan dan dijadwalkan untuk dihapus. Tidak seketat `[✗]`
Retracted: artefak masih berfungsi selagi pemanggil bermigrasi, dan
mengutipnya tidak memicu `AP-033` (meskipun cog berperingkat lebih tinggi yang mengutip
cog `Obsolete` berperingkat 0 tetap memicu `AP-009 LifecycleRegression`).

**Panduan penggantian.** Kode baru sebaiknya memilih
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` untuk penarikan
eksplisit dan `Lifecycle.Definition` untuk modul batas `[D]`.

## 5. Ringkasan pemeriksaan waktu kompilasi {#5-compile-time-checks-summary}

Pemeriksa tipe arsitektural menegakkan pemeriksaan terkait Lifecycle berikut
di `verum_kernel::arch_anti_pattern` dan `verum_kernel::arch_parse`:

| Pemeriksaan | Kode / Galat | Kapan aktif |
|-------------|--------------|-------------|
| Cog pengutip berperingkat lebih tinggi secara ketat daripada cog yang dikutip | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | kutipan langsung |
| Rantai transitif (`depth ≥ 2`) mencapai cog berperingkat lebih rendah | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | penelusuran rekan transitif |
| `Lifecycle.Theorem(...)` tanpa penutupan CVE lengkap (atau `strict: true` kehilangan sumbu CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | deklarasi / arch-check |
| Cog aktif mengutip cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | kutipan langsung |
| `[H]` `Hypothesis` tanpa `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | lokasi deklarasi (`@plan` belum terhubung, sehingga saat ini aktif pada semua cog `Hypothesis`) |
| `[I]` `Interpretation` dalam `strict: true` (atau `in_mature_corpus` kernel) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | lokasi deklarasi (`strict: true` di kompilator/CLI) |
| `[T]` `Theorem` ketat tanpa `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | lokasi deklarasi |
| `[T]` `Theorem` di bawah fondasi non-CHL tanpa `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | lokasi deklarasi |

Semua pemeriksaan ini berjalan secara statis pada waktu kompilasi atau audit tanpa
overhead runtime sedikit pun.

## 6. Pencacahan waktu audit {#6-audit-time-enumeration}

`verum audit --arch-corpus` menelusuri setiap cog beranotasi, menjalankan seluruh 46
pemeriksaan anti-pola di seluruh korpus, mencetak tabel per cog, dan
menulis `target/audit-reports/arch-corpus.json` (yang mencatat
`lifecycle_tag`, `foundation`, `stratum`, `mount_count`, dan
`violations` milik setiap cog):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Berikan `--format json` untuk memancarkan payload JSON terstruktur langsung ke
stdout guna pengarsipan hilir atau kueri distribusi lifecycle.

## 7. Akses terprogram {#7-programmatic-access}

Kedua sisi mengekspos pengakses data murni yang selaras dan dipasak oleh
[`cross-side-pin`](../cross-side-pin.md):

**Sisi Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — tag token tunggal
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — glif kanonis
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — peringkat bilangan bulat `0..=6` yang digunakan oleh
  `AP-009` dan `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` jika dan hanya jika `Interpretation(_)`.

**Sisi kernel (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — sumber kebenaran tunggal yang mengembalikan
  `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()`, dan
  `lifecycle.is_mature_corpus_forbidden()` — proyeksi atas `meta()`.

## 8. Referensi silang {#8-cross-references}

- [Ikhtisar CVE](../cve/overview.md) — kerangka kebenaran
  universal.
- [CVE — tujuh simbol kanonis](../cve/seven-symbols.md) —
  referensi glif.
- [CVE — tujuh lapis](../cve/seven-layers.md) — posisi Lifecycle
  dalam penerapan berlapis CVE.
- [Shape](./shape.md) — pembawa agregat dengan Lifecycle
  sebagai salah satu bidangnya.
- [Anti-pola AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-pola AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Anti-pola AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Anti-pola AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-pola AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-pola AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
