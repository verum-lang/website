---
sidebar_position: 11
title: "Kod üretimi tasdiki — CompCert tarzı doğrulanmış derleme"
description: "Altı kod üretimi geçişi için geçiş başına çekirdek kapatma tasdiki; Discharged, DischargedByFramework, AdmittedWithIou ve NotYetAttested durumlarını izler."
slug: "/tr/docs/verification/codegen-attestation"
locale: "tr"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Kod üretimi tasdiki — CompCert tarzı doğrulanmış derleme {#codegen-attestation-compcert-style-verified-compilation}

`theorem T` kanıtı, ancak çalışan ikili dosyayı üreten *derleyicinin*
sağlam olduğu ölçüde sağlamdır. Verum'un doğrulama hattı kanıtları
`verum_kernel` üzerinden geçirir; kod üretimi hattı (VBC → LLVM →
makine kodu) ise onları altı kanonik geçişten geçirir. **Kod üretimi
tasdiki**, *geçiş başına* anlambilim koruma değişmezinin çekirdek
tarafından kapatılıp kapatılmadığını, yayımlanmış bir IOU ile kabul
edilip edilmediğini veya tasdiksiz (`NotYetAttested`) olup olmadığını
izleyen denetim yüzeyidir.

Bu disiplin, her derleyici aşamasının gözlemlenebilir davranışı
koruduğunu kanıtlayan geçiş başına *simülasyon teoremleri* ekleyen
**CompCert** (Leroy 2009) yaklaşımını yansıtır. Verum'un
`verum_kernel::codegen_attestation` içindeki tasdik bildirimi
(manifest), geçişlerin kabul edilmiş IOU'lardan atıflı çerçeve
kanıtlarına veya çekirdek tarafından kapatılmış kanıtlara tek tek
ilerleyebilmesi için her geçişin değişmezini, kanıt yükümlülüğünü ve
kapatma durumunu kaydeder.

Bu sayfa altı geçiş tanımlayıcısını, dört tasdik durumunu,
`PassAttestation` kaydını ve JSON şemasını ve denetim kapısını belgeler.

## Hızlı başlangıç {#quick-start}

Verum'un kanonik kod üretimi geçişleri boyunca kaydedilen geçiş başına tasdik durumunu modelleyin:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Altı kanonik kod üretimi geçişi {#1-the-six-canonical-codegen-passes}

Verum'un AOT kod üretimi hattı altı kanonik geçişten geçer:

```text
   VBC bayt kodu
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  genel yazmaç atama değişmezi
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  doğrusal taramalı atayıcı
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR son biçimi
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM kara kutu sınırı
   └──────────────────────────┘
        ↓
   yerel ikili dosya
```

`CodegenPassId` içindeki her girdi, geçişin gözlemlenebilir davranışı
koruduğunu öne süren bir *simülasyon değişmezi* taşır; buna
`kernel_<pass_tag>_preserves_semantics` adlı çekirdek kapatma
içseli ve `core/verify/codegen_soundness/<pass_tag>.vr` altındaki
bir atıf modülü eşlik eder.

| Geçiş | Etiket | Uygulama | Çekirdek içseli |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (devredilmiş) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | genel değişmez | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | varsayılan atayıcı | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | AOT hattının sonu | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | LLVM arka ucu (kara kutu) | `kernel_machine_code_emission_preserves_semantics` |

`MachineCodeEmission` sınırı *güven geçişidir* — bu noktadan sonra
iş Verum'un güvenilir hesaplama tabanının (TCB) dışındaki LLVM içinde
gerçekleşir. Bu geçişteki tasdik bu nedenle dahili bir kapatma
kanıtından ziyade bir *sınır işaretçisidir* (yükü "bu noktada LLVM'e
güveniyoruz" der).

## 2. Dört tasdik durumu {#2-the-four-attestation-statuses}

`AttestationStatus`, `kernel_v0` bildirimiyle paylaşılan kanonik
[`DischargeStatus`](./trusted-kernel.md) enumu için bir tür takma
adıdır. Sağlamlık kapatmasını izleyen her Verum bildiriminde tek
doğruluk kaynağıdır.

`DischargeStatus` dört yapıcıya sahiptir:

| Durum | Yük | Anlam |
|-------------------------|---------|---------|
| `Discharged` | — | Çekirdek tarafından dahili olarak kanıtlandı. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — örn. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Kayıtlı bir üst çerçeve tarafından çözüldü. |
| `AdmittedWithIou` | `{ iou }` — adlandırılmış ancak çözülmemiş yükümlülüğün tanımlayıcısı. | Açıkça kabul edilmiş boşluk; denetim-temiz değil. |
| `NotYetAttested` | — | Kayıtlı tasdik yok; yalnızca kod incelemesiyle güvenilir. |

| Durum | Denetim-temiz | Anlam |
|--------|:-----------:|---------|
| `Discharged` | Evet | Geçiş, *çekirdek tarafından kapatılmış* bir simülasyon kanıtı taşır. İlişkili kanıt yükümlülüğü mekanize edilmiş ve güvenilir taban üzerinden yeniden denetlenmiştir. |
| `DischargedByFramework` | Evet | Geçişin IOU'su, kayıtlı bir çerçevedeki (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy) incelenmiş bir üst kanıtla **çözülmüştür**. `(lemma_path, framework, citation)` atıf üçlüsü, bir gözden geçirenin bağımsız olarak doğrulayabileceği belirli bir üst yapıtı sabitler. **L4-kabul edilebilir.** |
| `AdmittedWithIou { iou }` | Hayır | Geçiş, *adlandırılmış ancak çözülmemiş* bir yapısal özellik IOU'su ile kabul edilmiştir. `iou` yükü eksik lemmayı adlandırır — boşluk konusunda açıktır ve sabitlenmiş bir üst atıf ya da çekirdek kanıtı olmadan L4-kabul edilebilir değildir. |
| `NotYetAttested` | Hayır | Geçişin *hiçbir* tasdiki yoktur — yalnızca kod incelemesiyle güvenilir. |

### 2.1 Kapatma yaşam döngüsü {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (kanıt yok)        (adlandırılmış ama  (atıflı üst kanıtla       (kanıtlandı,
                       çözülmemiş IOU)     çözüldü)                 çekirdek denetimli)
   kod incelemesiyle  eksik lemmalı       L4-kabul edilebilir       yük taşıyan
   güvenilir          dürüst boşluk       güven devri               CompCert denkliği
```

Her geçiş, güven-genişletme yüzeyini bir düzey azaltır.
`is_audit_clean()` yüklemi en sağdaki iki durum için `true`
döndürür; her ikisi de denetim kapısının *temiz* kararı için
L4-kabul edilebilirdir.

`verum_kernel::codegen_attestation::manifest()` içindeki her geçiş,
somut bir literatür IOU'su (CompCert §5.2, Beringer-Stark 2002 §3,
George-Appel 1996 §6, Poletto-Sarkar 1999 §3, Mössenböck-Pfeiffer
2002 §4, Vellvm POPL 2012 §4–5 ve Wang-Wilke-Leroy POPL 2020 §6) ile
eşleşen bir `core/verify/codegen_soundness/<tag>.vr` bildirimi ve
`AdmittedWithIou` taşır. `DischargedByFramework` durumuna yükseltme,
her üst atfın yapılandırılmış bir `(lemma_path, framework, citation)`
üçlüsü olarak sabitlenmesini gerektirir.

`DischargedByFramework` girdilerinin çözümlü bir örneği olarak
`kernel_v0` bildirimi, altı çerçeve kapatmalı kuralını — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` ve `K-Sub` — `mathlib4` /
`lean4_stdlib` atıflarıyla kaydeder. Bkz. [kernel_v0](./kernel-v0.md) §7.

## 3. PassAttestation kaydı {#3-the-passattestation-record}

`verum_kernel::codegen_attestation::manifest()` içindeki her girdi,
dört alan taşıyan bir `PassAttestation` kaydıdır (`kernel_intrinsic`,
`pass.kernel_intrinsic_name()` üzerinden türetilir ve JSON denetim
raporuna dahil edilir):

| Alan | Rol |
|---------------------|------|
| `pass` | Tasdik edilen kod üretimi geçişinin `CodegenPassId` tanımlayıcısı (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| Geçişin koruduğu gözlemlenebilir davranışın tek satırlık ifadesi. |
| `proof_obligation` | Değişmezi kapatmak için gereken somut simülasyon teoremi veya sınır yükümlülüğü. |
| `status` | Tasdik durumu (`AttestationStatus`, `DischargeStatus` için takma ad). |

`proof_obligation`, denetim raporunda biçimsel simülasyon hedefini
birebir ifade eder:

- **VBC Lowering**: iyi türlenmiş her AST terimi `e` ve değerlendirme
  bağlamı `K` için, VBC işlemsel anlambiliminde `K[e] ⇓ v` ancak ve
  ancak `lower(K)[lower(e)] ⇓ lower(v)`.
- **SSA Construction**: bir SSA değeri `v` içine yükseltilen her
  alloca konumu `a` için, `a`'nın tanımlayıcı saklamasının baskın
  olduğu yüklemeler `mem2reg` sonrasında `store(v)` olarak
  değerlendirilir.
- **Register Allocation**: her sanal yazmacın yaşam aralığı kapsama
  alanı, her program noktasında girdi veri akışıyla uyuşur.

Değişmezler ve yükümlülükler denetim çıktısında birebir görünür;
böylece denetçiler bunları çeviri olmadan doğrudan inceleyebilir.

## 4. Denetim kapısı — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation`,
`verum_kernel::codegen_attestation::manifest()` bildirimini okur,
beklemede olmayan her girdinin hem eşleşen bir
`core/verify/codegen_soundness/<tag>.vr` atıf dosyasına hem de kayıtlı
bir `kernel_<tag>_preserves_semantics` içsel dağıtıcısına sahip
olduğunu çapraz denetler, düz metin veya JSON özeti (`--format plain|json`)
yazdırır ve `target/audit-reports/codegen-attestation.json`
(`schema_version: 2`) dosyasını yazar:

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

JSON raporu `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed` ve tam geçiş başına
diziyi (`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`) kaydeder. Eksik `.vr` atıfları veya
eksik çekirdek dağıtıcıları çapraz denetimi başarısız kılar.

## 5. Güven devri diyagramı {#5-the-trust-delegation-diagram}

Kod üretimi tasdik katmanı, `theorem T` kanıtının çekirdek tarafı ile
çalışan ikili dosya *arasında* yer alır:

```text
   theorem T ─[ çekirdek yeniden denetimi ]─► kanıt kabul edildi
                                                   │
                                                   │ kullanıcı verum build çağırır
                                                   ▼
   T programının VBC bayt kodu
                │
                │  her biri bir anlambilim koruma tasdiki taşıyan
                │  altı kod üretimi geçişi
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → çekirdek    │
                │  DischargedByFramework → atıflı kanıt│
                │  AdmittedWithIou       → adlandırılmış IOU │
                │  NotYetAttested        → yalnızca inceleme │
                └──────────────────────────────────────┘
                │
                ▼
   T'yi işlemsel olarak sağlayan çalışan ikili dosya
```

Bir ikili dosya ancak ve ancak *her* geçiş kapatıldığında tam olarak
doğrulanmıştır. Aksi takdirde denetim günlüğü boşluğu açıkça kaydeder
— hangi geçişlerin kapatıldığı, hangilerinin atıflı çerçevelere
devredildiği, hangilerinin IOU taşıdığı ve hangilerinin yalnızca
incelemeye dayandığı belirtilir — böylece güven sınırı sayılabilir kalır.

## 6. Uygulamada bu neden önemlidir {#6-why-this-matters-in-practice}

Kod üretimi tasdiki olmadan "çekirdek `T`'yi kabul etti ama LLVM
onu yanlış derleyebilir" boşluğu denetim günlüğünde görünmezdir.
Örneğin SSA inşasındaki bir hata, `verum verify` başarı bildirse bile
sessizce `T`'yi ihlal eden bir ikili dosya üretirdi.

CompCert, bu boşluğun gerçekçi bir C derleyicisi için geçiş başına
izlenip kapatılabileceğini göstermiştir. Verum, aynı geçiş başına
tasdik disiplinini VBC → LLVM → makine kodu hattına uygular.

Denetim kapısının rolü, güven sınırının açık muhasebesidir: Verum ile
derlenmiş bir ikili dosyanın günlüğünü okuyan denetçiler hangi
geçişlerin kapatılmış kanıtlara sahip olduğunu, hangilerinin adlandırılmış
IOU'lar taşıdığını ve hangilerinin kod incelemesine dayandığını görür.

## 7. İlgili mekanizasyon denetim kapıları {#7-the-mechanisation-roadmap}

Alan başına mekanizasyon takibi `verum_kernel::mechanisation_roadmap`
ve `verum_kernel::codegen_attestation` içinde yer alır ve üç denetim
bayrağıyla sunulur:

- `verum audit --htt-roadmap` — Lurie Higher Topos Theory mekanizasyon
  kapsam tablosu (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — Adámek-Rosický yerel olarak sunulabilir
  kategori mekanizasyon kapsam tablosu.
- `verum audit --codegen-attestation` — geçiş başına kod üretimi
  tasdik izleyicisi (bu kapı).

## 8. Çapraz başvurular {#8-cross-references}

- [Güvenilir çekirdek](./trusted-kernel.md) — kod üretimi tasdikinin
  üzerine kurulduğu çekirdek kapatma katmanı.
- [Üç çekirdekli mimari](./two-kernel-architecture.md) — çekirdek
  üzerindeki diferansiyel denetim.
- [Yansıma kulesi](./reflection-tower.md) — meta-sağlamlık katmanı.
- [Sağlamlık kapıları](./soundness-gates.md) — yüklem düzeyinde
  biçimselleştirme.
- [Denetim protokolü](../architecture-types/audit-protocol.md) — tam
  denetim kapısı kataloğu.
- [Mimari → kod üretimi](../architecture/codegen.md) — uygulama
  düzeyindeki kod üretimi hattı.
- [Mimari → VBC bayt kodu](../architecture/vbc-bytecode.md) —
  VbcLowering girdisi.
