---
sidebar_position: 7
title: Diakrisis Köprü Listesi
description: "Güvenilir sınır yüzeyi — ön baskıya bağlı tür kuramsal sonuçları Verum çekirdeğine görünür kılan açık, adlandırılmış kabuller."
locale: "tr"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/tr/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis Köprü Listesi {#diakrisis-bridge-roster}

**Diakrisis köprü** mekanizması, Verum çekirdeğindeki ön baskı
bağımlılıklarını kanıt gövdelerinde sessiz bırakmak yerine **çekirdek
yüzeyinde açık** hale getirir. Her köprü kabulü belirli bir Diakrisis
sonucunu (paragraf + teorem numarası) adlandırır ve [`BridgeAudit`](#bridgeaudit-api)
denetim izi aracılığıyla yüzeye çıkarılır.

## Hızlı başlangıç {#quick-start}

Her köprü tanımlayıcısını kapatma kararıyla eşleştiren bir köprü listesi kaydını modelleyin:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Neden Köprüler? {#why-bridges}

Bir kanıt çekirdeği karar verilebilir parçasının dışında kalan bir tür
kuramsal yükümlülükle karşılaştığında, **reddetme** (kanıt başarısız
olur) ile **sessizce kabul etme** (örtük bir varsayım hedefi çözer)
arasındaki ikili bir seçim, denetlenebilir bir kanıt yardımcısı için
tatmin edici değildir.

Adlandırılmış köprü kabulleri üçüncü bir seçenek sunar: çekirdek HANGİ
Diakrisis sonucunun kabul edildiğini kaydeder, bunun algoritmik karar
verilebilirlik rejimini sınıflandırır, yapılandırılmış bir denetim izi
üretir ve bağımlılığı `verum audit --bridge-admits` aracılığıyla alt
akım denetçilerine sunar.

## Liste {#roster}

`verum_kernel::diakrisis_bridge::BridgeId` içindeki köprü kabullerinin
tam envanteri, Diakrisis §16 karar verilebilirlik üçlü ayrımına
(`DecidableOnDConv`, `UndecidableRequiresWitness` ve `ConditionalAxiom`)
uyar:

| `BridgeId` | Denetim dizgisi | Karar verilebilirlik rejimi | Diakrisis sonucu | Çekirdek tüketicisi |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Teorem 16.5 ve 16.10 (`D_conv` üzerinde kipli yeniden yazma birleşimliliği) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Teorem 16.5 ve 16.10 (`D_conv` ile kapılı bölüm kanonik temsilcisi) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Teorem 16.7 (genel `~_gauge` karar verilemezliği) + Teorem 16.6 (`Σ₁` tanık denetimi) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Teorem 14.3 (uyumlu üçlü eşleniklik `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Önerme 5.1 [C] / MSFS `(O-AC2)` / Aksiyom A-3 (`σ_α / π_α` `τ`-tanığı) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lemma 131.L4 (`κ_2` ötesinde genişletilmiş Drake yansıması) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Kipli Yeniden Yazma Birleşimliliği {#diakrisis-16-10-confluence-of-modal-rewrite}

**İfade** (ön baskı, özetlenerek): `Box`, `Diamond`, `Shape`, `Flat`,
`Sharp` kipli işleçleri (uyumlu kiplikler) üzerindeki yeniden yazma
sistemi, yakınsak `D_conv` parçası üzerinde birleşimli (confluent) ve
kanonikleştirilebilirdir (Tanım 16.3a, Teorem 16.5 ve 16.10). `D_conv`
içindeki kip taşıyan bir terimin iki farklı indirgemesi ortak bir ileri
indirgenmişte buluşur.

**Neden ön baskıya bağlı**: kanıt, `Box`/`Diamond` zorunluluğu ile uyumlu
üçlü eşleniklik `(∫ ⊣ ♭ ⊣ ♯)` etkileşimine dayanır ve bunun için
çekirdek içi yapısal bir ortak-indirgenmiş algoritması eksiktir. Diakrisis
ön baskısı kanıtı içerir; yapısal algoritma dışarıda kaldığı sürece
çekirdek açık bir köprü kabulü kaydeder.

**Nerede çağrılır**: `verum_kernel::round_trip::canonical_form` — yineleme
bütçesi (`CANONICALIZE_ITERATION_BUDGET = 64`) tükendiğinde,
`admit_confluence_of_modal_rewrite` işlevi `BridgeId::ConfluenceOfModalRewrite`
(`diakrisis-16.10`) kaydını düşer.

**Yükseltme yolu**: `admit_confluence_of_modal_rewrite` gövdesini yapısal
ortak-indirgenmiş hesaplamasıyla değiştirmek, daha önce kabul edilmiş
çağrı noktalarını `audit = {diakrisis-16.10}` durumundan `audit = {}`
durumuna geçirerek güvenilir sınırı monoton biçimde daraltır.

### Diakrisis 16.10 (`D_conv`) — Bölüm Kanonik Temsilcisi {#diakrisis-16-10-dconv-quotient-canonical-representative}

**İfade**: `Quotient(base, equiv)` için **kesinlikle yakınsak `D_conv`
parçasına kapılanmış** karar verilebilir kanonik-temsilci seçimi
(Tanım 16.3a, Teorem 16.5 ve 16.10).

**Önemli sınır**: bu köprü Teorem 16.7'ye ATIFTA BULUNMAMALIDIR. Teorem
16.7 bunun tersini kanıtlar — sonlu aksiyomatikleştirilmiş kuramlar için
bile genel `~_gauge` denkliğinin algoritmik olarak karar verilemez
olduğunu (Novikov–Boone / Adian–Rabin yoluyla). Genel sonlu
aksiyomatikleştirilmiş ve özyinelemeli sayılabilir sunumlar,
`BridgeAudit` yapısını değiştirmeden `QuotientSelectionError::UndecidableOutsideDConv`
hatasıyla reddedilir.

**Ön koşullar (`ConvergentFragmentCert`)**: `check_d_conv_membership` ve
`admit_quotient_canonical_representative`, `diakrisis-16.10-dconv`
kaydını düşmeden önce üç Tanım 16.3a gereksiniminin tümünü doğrular:

1. `presentation`, `EquationalPresentation::GroundCongruenceClosure`
   veya sertifikalı bir `EquationalPresentation::ConvergentTrs` (yönlendirilmiş
   kurallar, boş olmayan birleşimlilik sertifikası ve iyi temellendirilmiş
   sonlanma ölçüsü) biçimindedir — asla `GeneralFinitelyAxiomatized` veya
   `RecursivelyEnumerable` değildir.
2. `finite_skeleton_objects`, `Syn_fin(α)` için boş olmayan sonlu bir
   nesne iskeletidir.
3. `gauge_orbit_bound`, `|Orb_D(α)|` üzerinde pozitif ve sonlu bir üst
   sınırdır.

**Nerede çağrılır**: `admit_quotient_canonical_representative` ve
`QuotientSelectionGate::ConvergentDConv` altında birleşik giriş noktası
`select_quotient_representative`.

### Diakrisis 16.7 / 16.6 — Genel Ayar Denkliği Tanığı {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**İfade**: `D_conv` dışında genel `~_gauge` denkliği algoritmik olarak
karar verilemezdir (Teorem 16.7) ve açık bir sonlu denklik sertifikasının
doğrulanması yoluyla en çok `Σ₁` yarı karar verilebilirdir (Teorem 16.6).

**Doğrulama (`GaugeEquivalenceWitness`)**: `D_conv` dışındaki çağıranlar;
`(lhs, rhs)` uç noktalarını, boş olmayan `forward_morphism` /
`inverse_morphism` morfizmlerini ve tersinir 2-hücre tanıkları olan
`left_round_trip_cell` / `right_round_trip_cell` öğelerini taşıyan bir
`GaugeEquivalenceWitness` sağlar (`BridgeAudit` yapısını değiştirmeden,
kanıtlanmamış `CoreTerm::PathTy` oluşumlarını ve uyuşmayan `Refl(_)` uç
noktalarını `QuotientSelectionError::InvalidGaugeWitness` yoluyla reddeder).

**Nerede çağrılır**: `admit_general_gauge_equivalence_with_witness` ve
`QuotientSelectionGate::ExplicitGaugeWitness` altında
`select_quotient_representative`; `BridgeId::GeneralGaugeEquivalenceWitness`
(`diakrisis-16.7-witness`) kaydını düşer.

### Diakrisis 14.3 — Uyumlu Eşleniklik Birim/Eşbirimi {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**İfade**: `(∫ ⊣ ♭ ⊣ ♯)` uyumlu eşleniklik üçlüsü için birim/eşbirim
doğallığı (unit/counit naturality).

**Neden ön baskıya bağlı**: uygun eşleniklik tarafında `Flat(Sharp(x))` ve
`Sharp(Flat(x))` çöküşü için gereklidir. Diakrisis 14.3 kanıtı içerir.

**Nerede çağrılır**: `admit_cohesive_adjunction_unit_counit`
(`canonical_form` içinde henüz bağlanmamıştır; uyumlu-eşleniklik yeniden
yazmaları için ayrılmıştır).

### Diakrisis A-3 — K-Eps-Mu τ-Tanığı {#diakrisis-a-3-k-eps-mu-τ-witness}

**İfade**: `K-Eps-Mu` doğallık kuralı (Önerme 5.1 [C] / MSFS `(O-AC2)` /
Aksiyom A-3) için `σ_α / π_α` `τ`-tanığı inşası. Somut olarak: bir
2-izleç `M` ve bir eklemleme `α` verildiğinde, `τ : ε ∘ M ≃ A ∘ ε` doğal
denkliğini inşa edin.

**Neden ön baskıya bağlı**: tanık, Aksiyom A-3 aracılığıyla
`Perform_{ε_math}` doğallığıyla birleştirilmiş `Code_S` morfizmidir. Ön
baskı tam inşayı içerir; çekirdek içi makineleştirme beklemektedir.

**Nerede çağrılır**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`,
karar verilebilir yapısal geçitler kabul ettikten sonra özdeşlik olmayan
kanonik doğallık kareleri için `EpsMuTauWitness` (`diakrisis-A-3`) kaydını
düşer.

**Karar verilebilir geçit kapsamı**: derinlik koruma, serbest değişken
koruma ve β-normalleştirme değişmezliği geçitleri karar verilebilirdir ve
köprüye başvurmaz — çekirdek karar verilebilir parçasını ve
`K-Adj-Unit/Counit` özdeşlik alt durumlarını kapsarlar.

### Diakrisis 131.L4 — Genişletilmiş Drake Yansıması {#diakrisis-131-l4-extended-drake-reflection}

**İfade**: Teorem 134.T'nin sıkı `κ_2` sınırının ötesinde, keyfî erişilmez
`n ≥ 3` düzeylerinde `κ_n → κ_n` Drake yansıması.

**Neden ön baskıya bağlı**: Teorem 134.T, `(∞,2)`-yığın modeli için
`κ_2` evreninin yeterli olduğunu kurar; Lemma 131.L4, çekirdekte
makineleştirilmemiş kalan çok adımlı bir yükseliş savı aracılığıyla
Drake-yansıma kapanışını daha yüksek `κ`-kulesi düzeylerine genişletir.

**Nerede çağrılır**: `verum_kernel::universe_ascent::check_universe_ascent_v2`,
`n ≥ 3` ile `KappaN(n)` içeren her yükseliş veya `t > s + 1` ile çok
adımlı `κ_s → κ_t` sıçramaları için bunu kabul eder.

## BridgeAudit API'si {#bridgeaudit-api}

Denetim izi `verum_kernel::diakrisis_bridge::BridgeAudit`'dir. Yüzeyi:

`BridgeAudit`, aşağıdaki işlemlere sahip opak bir denetim toplayıcısıdır:

| İşlem           | Etki |
|-----------------|------|
| `new()`         | Boş bir denetim oluştur. |
| `record(bridge, context)` | `bridge` köprüsünün `context` bağlamında kabul edildiğini günlüğe kaydet. `(bridge, context)` çiftleri üzerinde eşgüçlüdür (idempotent). |
| `admits()`      | Kaydedilen `BridgeAdmit` girdilerini ekleme sırasıyla döndür. |
| `is_decidable()`| Denetim izi boşsa (hiç köprü kabulü kaydedilmemişse) ancak ve ancak o zaman `true` döndür. |
| `bridges()`     | Bu denetim izinde kaydedilen sıralanmış, yinelenenleri kaldırılmış `as_audit_str()` tanımlayıcılarını döndür. |

**Eşgüçlülük değişmezi**: `record(bridge, ctx)`, `(bridge, context)`
çiftleri üzerinde eşgüçlüdür. Aynı çağrı noktasından çağrılan aynı köprü
bir kez kaydedilir.

**Karar verilebilirlik değişmezi**: `audit.is_decidable() == audit.admits().is_empty()`.
Karar verilebilir parça içinde tamamlanan bir çalıştırma denetimi boş
bırakır.

## Kesin-Daha-Güçlü Değişmezi {#strict-stronger-invariant}

Köprüyle genişletilmiş her denetleyici, çekirdek karar verilebilir
parçadan **kesin olarak daha güçlüdür**:

> Çekirdek karar verilebilir denetleyici tarafından kabul edilen her `p`
> çifti için `p`, köprüyle genişletilmiş denetleyici tarafından da boş bir
> denetimle (`audit.is_decidable() == true`) kabul edilir.

Bir köprü kabulü gerektiren çiftler **boş olmayan denetim izleri** üretir.
Köprüler çekirdek içi yapısal algoritmalarla değiştirildikçe güvenilir
sınır monoton biçimde daralır.

## Denetçi İş Akışı {#auditor-workflow}

Dış denetçiler, bir derlemde köprü kabulüne dayanan her teoremi listelemek
için `verum audit --bridge-admits` (şema sürümü 1 JSON) komutunu
kullanır. Temiz bir çalıştırma şunu bildirir:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Boş olmayan bir ayak izi:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Dış Kanıt Dışa Aktarım Sınırı {#foreign-proof-export-boundary}

`verum export` şu anda tam ifade koruyucu proje çevirisi henüz etkinleştirilmediği
için herhangi bir çıktı dosyası oluşturmadan veya değiştirmeden önce dış kanıt
hedeflerini (`lean`, `coq`, `agda`, `dedukti` ve `metamath`) **reddeder**
(çıkış kodu `106`). Kabul gereksinimleri ve şu anda etkin olan hedefler
(`typed-ir` ve `owl2-fs`) için [Kanıt Dışa Aktarımı](proof-export.md)
sayfasına bakın.

Dahili `verum_codegen::proof_export` işleme bileşenlerinin içinde köprü
kabulleri gizli türetimler yerine açık hedef düzeyi varsayımlar olarak
temsil edilir:

| Hedef işleyici | Bir köprü kabulünün temsili |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (gövdesiz sembol) |
| Metamath | İlgili etikette `$a` aksiyom deyimi |

Dış kanıt dışa aktarımı tam ifade korumayı ve hedef denetleyici yeniden
oynatımını sağlayana kadar köprü varsayımları için yetkili denetim izi
`verum audit --bridge-admits` komutudur.

## Bir Köprüyü Yapısal Algoritmaya Yükseltme {#v3-promotion-roadmap}

Bir Diakrisis köprüsü makineleştirilebilir hale geldiğinde, onu çekirdek
içi bir algoritmaya yükseltmek yerelleştirilmiş bir değişikliktir:

1. `admit_<bridge>` gövdesini yapısal algoritmayla değiştirin.
2. `BridgeAudit` mekanizması değişmez — daha önce kabul kaydeden her
   çağrı noktası `audit.record` çağırmadan tamamlanır.
3. `verum audit --bridge-admits` gezgini, çözülen köprü için `0` bildirir.
4. Aşağı akım denetim izleri ve gelecekteki herhangi bir dış kanıt dışa
   aktarıcısı artık o kural için bir köprü varsayımı taşımaz.

Güvenilir sınır monoton biçimde daralır.

## Denetim Raporları {#audit-reports}

`--format json` ile çağrıldığında köprü kabulleri denetimi standart çıktıya
makine tarafından ayrıştırılabilir JSON (`schema_version: 1`) yayar
(`audit-reports/bridge-admits.json` gibi bir dosyaya yönlendirilebilir). Örnek:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

CI içinde tüketim:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Ayrıca Bkz. {#see-also}

- [Güvenilir Çekirdek](trusted-kernel.md) — çekirdek K-kuralı başvurusu
- [Kanıt Dürüstlüğü](proof-honesty.md) — derlem genelinde teorem gövdesi denetimi
- [Kanıt Dışa Aktarımı](proof-export.md) — etkin dışa aktarım hedefleri, dış kanıt hedefi reddi ve sertifika sınırları
- [Çerçeve Aksiyomları](framework-axioms.md) — `@framework(name, "citation")` atfı
