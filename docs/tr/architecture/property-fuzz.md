---
sidebar_position: 13
title: Özellik Tabanlı Bulanıklaştırma (Property Fuzz)
description: "Kanonik test seti tohum listesi üzerinde mutasyon tabanlı ve üretken özellik bulanıklaştırması. Her yineleme bir tohum seçer, 1–3 öğelik bir mutasyon zinciri örnekler, bunu uygular ve elde edilen mutantı varsayılan çekirdek kayıt defteri (Yuva A / B / C) üzerinden çalıştırır. Uyuşmazlıklar otomatik olarak en küçük başarısız duruma indirgenir; örnekleme yanlılığı mutasyon başına, tohum başına ve zincir uzunluğu dağılımı kapsam ölçümleriyle gözlemlenebilir."
locale: "tr"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/tr/docs/architecture/property-fuzz"
---

# Özellik Tabanlı Bulanıklaştırma (Property Fuzz) {#property-fuzz}

> Durum: yük taşıyan CI kapısı. Her sürümde 500 bulanıklaştırma yinelemesi.
> Uyuşmazlıklar inceleme için otomatik olarak en küçük başarısız duruma
> indirgenir; kapı geçtiğinde kapsam ölçümü örnekleme yanlılığını görünür
> kılar.

## Hızlı başlangıç {#quick-start}

Verum'un özellik testi ve bulanıklaştırma değişmezlerini temsil eden deterministik bir cebirsel involüsyon özelliğini (`reverse(reverse(xs)) == xs`) çalıştırın:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Bu kapı neden var? {#1-why-this-gate-exists}

Kanonik 24 sertifikalık set, özenle seçilmiş yüzeyi — çekirdek yazarının
test etmeyi düşündüğü biçimleri — çalıştırır. Ancak bir çekirdek, seçilmiş
her sertifikada eşleşebilirken küratörün hiç düşünmediği bir köşe
durumda sapabilir. Hızlı bir ret yolunu paylaşan algoritmik olarak farklı
iki çekirdek klasik kör noktadır: ikisi de aynı bozuk terim ailesini erkenden
reddederek özdeş görünür, oysa neredeyse iyi türlendirilmiş biçimlerde ince
farklılıklar gösterirler.

**Özellik tabanlı bulanıklaştırma (property fuzz)**, uzun kuyruklu
tamamlayıcıdır: kabul yolundaki kanonik sertifikaları **tohum** olarak alır,
yapısal mutasyonlar (yineleme başına 1–3) uygular ve her mutantı kayıtlı tüm
çekirdekler üzerinden çalıştırır. Özellik değişmezi şudur:

> *Her mutant için, kayıtlı her çekirdek aynı karara (kabul veya ret) ulaşır.*

Uyuşmazlık, denetim başarısızlığı sinyalidir — bir çekirdek gerçeklenimi
hatası tam olarak bu durumdur. 500 yinelemenin tamamı dış bağımlılık
olmadan bütünüyle süreç içinde yürütülür ve kapıyı CI içinde hafif tutar.

Bu kapı, (aynı kayıt defteri üzerinden *özenle seçilmiş* kanonik seti
çalıştıran) [`--differential-kernel`](./three-kernel-differential.md) ve
(özenle seçilmiş seti diller arası Rust↔Lean olarak çalıştıran)
[`--differential-lean-checker`](./differential-lean-checker.md)
araçlarını tamamlar.

## 2. Mimari {#2-architecture}

```
        seed_certificates() (15 kabul-yolu kanonik sertifikası +
                             1 elle oluşturulmuş K-birleştirici derin tohumu = 16 tohum)
                       ↓
     [yineleme N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 11'lik dilbilgisinden 1–3 mutasyon
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (kararlar + küçültme raporları + kapsam)
```

## 3. Tohum listesi {#3-seed-roster}

Tohum kümesi **kanonik setin kabul yolu sertifikalarından** — kayıtlı her
çekirdeğin kabul ettiği 15 sertifikadan — alınır. Bu, tohum listesini
`--differential-kernel` ile paylaşır: her iki kapıdaki bir gerileme aynı
terim yüzeyini çalıştırır.

Buna elle oluşturulmuş bir ek tohum — **K birleştiricisi**
(`ΠA. ΠB. Πa. Π_. A` türünde `λA. λB. λa. λ_. a`) — eklenmiştir; bu tohum
kanonik setteki her şeyden daha derin olan 4 bağlayıcılı iç içe geçmişliğe
sahiptir. Bu da mutasyon zincirlerine, sığ kanonik tohumların tek başına
üretemeyeceği yeni biçimlere ulaşma alanı sağlar.

Toplam: 16 tohum. Kanonik sete yeni bir kabul yolu sertifikası eklendiğinde
bu sertifika otomatik olarak bulanıklaştırma tohum listesine de eklenir.

## 4. Mutasyon dilbilgisi {#4-mutation-grammar}

11 mutasyon, çekirdeğin yük taşıyan kenarlarını kapsar:

| Mutasyon | Ne yapar | Tipik etki |
|----------|----------|------------|
| `LiftAllUniverses { delta }` | `Level::Succ`/`Max` içindeki `Concrete` toplananları boyunca yürüyerek HEM terimdeki HEM de türdeki her `Universe(level)` öğesine `delta` ekler | Genellikle türlenebilirliği korur (kümülatiflik testi) |
| `LiftTermUniversesOnly { delta }` | Yalnızca terim tarafındaki evrenleri yükseltir | Genellikle bozar — her iki çekirdek de özdeş biçimde reddetmelidir |
| `LiftClaimedTypeUniversesOnly { delta }` | Yalnızca tür tarafındaki evrenleri yükseltir | Genellikle bozar — aynı |
| `ReplaceTermWithUniverseZero` | Terimi `Universe(Concrete(0))` ile değiştirir | Genellikle bozar |
| `ReplaceClaimedTypeWithUniverseZero` | Türü `Universe(Concrete(0))` ile değiştirir | Genellikle bozar |
| `ReplaceTermWithFreeVariable { idx }` | Terimi `Var(idx)` ile değiştirir (boş bağlamda serbest) | `UnboundVariable` olarak reddedilmelidir |
| `AppToNonFunction` | Terimi `App(term, Universe(0))` içine sarar | Reddedilmelidir (fonksiyon olmayana App) |
| `WrapTermInExtraLam { domain }` | Terimi fazladan bir lambda katmanıyla sarar | Genellikle bozar (terim türü değişir) |
| `SwapTermAndType` | `term` ve `claimed_type` alanlarını takas eder | Genellikle bozar |
| `PiDomainToUniverseZero` | En üstteki Pi-bağlayıcısının tanım kümesini `Universe(0)` ile değiştirir | Sıklıkla gövde uyumluluğunu bozar |
| `LamDomainToUniverseZero` | En üstteki Lam-bağlayıcısının tanım kümesini `Universe(0)` ile değiştirir | Sıklıkla bozar |

Bir **mutasyon zinciri**, sırayla uygulanan 1–3 mutasyondur. 3'ten uzun
zincirler doygunluğa ulaşır (mutasyonlar yeni biçimler üretmeyi durdurur)
ve CI bütçesini boşa harcar. `MAX_MUTATION_CHAIN_LEN = 3` sabitidir.

## 5. Belirlenimcilik + yeniden üretilebilirlik {#5-determinism-reproducibility}

PRNG, kampanyanın `base_seed` sabitiyle (`0xA174_F022_5EE7_DEAD`)
tohumlanmış xorshift64* algoritmasıdır. `rand` crate bağımlılığı yoktur —
çekirdek bağımlılık yüzeyini en aza indirger.

**Aynı tohum → aynı mutant dizisi.** CI içinde bulunan bir uyuşmazlık,
kaydedilen tohumla yerel olarak yeniden çalıştırılarak ikili arama ile
daraltılabilir; denetim raporundaki tam `(iteration, seed_index, chain_tags)`
üçlüsü başarısız olan mutantı benzersiz biçimde tanımlar.

## 6. Küçültme {#6-shrinking}

Bir uyuşmazlık bulunduğunda, test düzeneği zinciri **otomatik olarak en
küçük başarısız duruma indirger (shrink)**.

Algoritma: sabit noktaya kadar yinelenen açgözlü 1-öğe çıkarma. Her adımda
zincirden bir mutasyonu (her konumdan) çıkarmayı dener ve kayıt defteri
üzerinden yeniden çalıştırır. Uyuşmazlığı *koruyan* ilk çıkarma yeni zincir
olur; yinelenir. Tek bir öğenin çıkarılması artık uyuşmazlığı
korumadığında sonlanır.

`MAX_MUTATION_CHAIN_LEN = 3` için bu, küçültme başına en fazla 6 kayıt
defteri çağrısı alır — CI çalışma süresi bütçesine kıyasla ihmal edilebilir
bir maliyettir.

Boşa indirgenmiş bir zincir en yüksek öncelikli hata sınıfıdır: tohum tek
başına uyuşmazlık gösterir; yani çekirdek gerçeklenimi sapması *mutasyona
uğratılmamış* seçilmiş yüzeyde mevcuttur. Bu durum denetim çıktısında
ayrıca raporlanır.

## 7. Kapsam ölçümü {#7-coverage-instrumentation}

Her kampanya için üç kapsam ekseni kaydedilir:

* **`per_mutation_hits`** — mutasyon etiketi başına sayı. 500 yineleme
  boyunca sıfır isabet alan bir mutasyon şüphelidir (büyük olasılıkla bir
  `sample_mutation` hatası veya etiket yeniden adlandırmasıdır).
* **`per_seed_hits`** — tohum dizini başına sayı. 16 tohum üzerinde 500
  yinelemelik bir kampanyada her tohum ≈ 31 isabet almalıdır (döngüsel
  sıralı planlama).
* **`chain_length_distribution`** — gözlemlenen zincir uzunluklarının
  histogramı. `i` dizini, zincir uzunluğu `i+1` olan yinelemelerin
  sayısını tutar. Dağılım 1..=`MAX_MUTATION_CHAIN_LEN` aralığında kabaca
  tekdüze olmalıdır.

Kapı **geçtiğinde** düz metin biçimindeki çıktıda gösterilir — bir çekirdek
hatasını gizlemeden önce örnekleme yanlılığını yakalar.

## 8. Bu kapının yakalamak için tasarlandığı kusurlar {#8-defects-this-gate-is-designed-to-catch}

Bu kapının yakaladığı ancak `--differential-kernel` (seçilmiş set)
aracının yakalayamadığı hata sınıfları:

* **Bir çekirdekte hatalı de Bruijn kaydırması** — kendi içinde tutarlı
  olan ancak kapanış (closure) tabanlı bir çekirdekle uyuşmayan bir
  kaydırma. Evrenleri derinden yükselten mutasyon zincirleri kaydırma
  çağlayanını çalıştırır.
* **Evren aritmetiğinde bir-eksik/bir-fazla hatası** — `LiftAllUniverses`
  öncülüğündeki her zincir evren merdivenini yoklar.
* **η-eşdeğerlik sapması** — `WrapTermInExtraLam`, η-redex biçimleri
  üretir; η-eşdeğerliği eksik olan bir çekirdek sapma gösterir.
* **Gölgeleyen bağlayıcılarda ikame-yakalama** — zincirlenmiş tanım kümesi
  yeniden yazımları (`PiDomainToUniverseZero` ardından
  `WrapTermInExtraLam`) gölgeleme örüntüsünü oluşturur.

## 9. Yerel olarak çalıştırma {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON çıktısı (tam uyuşmazlık ayrıntıları + kapsam matrisi).
verum audit --differential-kernel-fuzz --format json
```

Çıktı (alıntı — geçen kapı):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. CI'da bağlama {#10-wiring-in-ci}

`verum audit --bundle` komutunun bir parçasıdır. Dış bağımlılık yoktur —
tamamen süreç içi Rust kodudur.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Bakım {#11-maintenance}

**Tohum ekleme**: kanonik sete kabul yolu bir sertifika ekleyin.
Bulanıklaştırma tohum listesi bunu otomatik olarak alır.

**Mutasyon ekleme**:

1. `differential-fuzz` modülündeki `Mutation` enum'ına bir varyant ekleyin.
2. `apply_mutation` kolunu gerçekleyin.
3. Varyantın kararlı tanılama etiketini genişletin.
4. Onu çekmesi için `sample_mutation` işlevini genişletin.
5. `verum audit --differential-kernel-fuzz` komutunu çalıştırın; yeni
   etiket kapsam matrisinde sıfır olmayan isabetlerle görünmelidir.

**Bir uyuşmazlığı inceleme**:

1. Denetim raporundan uyuşmazlık ayrıntılarını ve küçültülmüş en küçük
   zinciri okuyun.
2. En küçük zinciri `seed_certificates()[seed_index]` üzerine uygulayarak
   mutantı yeniden kurun.
3. Uyuşmayan çekirdekleri bağımsız olarak adım adım izleyin —
   `crates/verum_kernel/src/proof_tree.rs` ve
   `crates/verum_proof/src/proof_checker.rs` içindeki türleme kurallarına
   göre yanlış kararı üreten çekirdek hatalıdır.
4. Hatanın sessizce yeniden ortaya çıkmaması için en küçük mutantı
   yansıtan bir gerileme sertifikasını kanonik sete ekleyin.

## 12. Çapraz başvurular {#12-cross-references}

- [Güvenilir Çekirdek](./trusted-kernel.md) — Yuva A.
- [Üç Çekirdekli Diferansiyel](./three-kernel-differential.md) — seçilmiş
  set kardeş kapısı (aynı kayıt defteri, farklı girdi dağılımı).
- [Diferansiyel Lean Denetleyicisi](./differential-lean-checker.md) —
  diller arası tamamlayıcı.
- [`verum audit` CLI yüzeyi](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tam denetim bayrağı tablosu.
