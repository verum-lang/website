---
sidebar_position: 7
title: "Tier — yürütme yerleşimi"
description: "Tier ilkelinin tanıtımı: bir cog'un kodunun nerede çalıştığı (Interp, Aot, Gpu, Check, MultiTier). Açık köprüler olmadan katman uyuşmazlıkları AP-004 tetikler."
slug: "/tr/docs/architecture-types/primitives/tier"
locale: "tr"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — yürütme yerleşimi {#tier-execution-placement}

ATS-V'de **tier (katman)**, bir cog'un kodunun yürütme yerleşimidir:
çalışma zamanı bayt kodu gerçekte nerede çalıştırır? Verum'un yürütme
modeli, kurallı ara temsil olarak VBC (Verum bayt kodu) bayt kodunu
paylaşırken derleme ve dağıtım biçiminde farklılaşan birden fazla
katman taşır:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Beş varyant:

- **Interp** — Katman 0 yorumlayıcısı. Anında başlatma, derleme yok.
- **Aot** — LLVM üzerinden Katman 1 önceden derlenmiş (ahead-of-time)
  yerel ikili dosya.
- **Gpu** — GPU indirme arka ucu üzerinden GPU hedefli derleme.
- **Check** — yalnızca tür denetimi ve statik analiz; yürütülebilir kod
  üretilmez.
- **MultiTier(...)** — listelenen birden fazla katmanı aynı anda
  hedefleyen kod.

Bir cog kendi katmanını `@arch_module(at_tier: Tier.Aot)` ile bildirir.
Uyumsuz katman bileşimleri ve katmanlar arası çağrılar
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004) tetikler.

:::note{title="Taraflar arası hizalama"}
Yalnızca-denetim varyantı hem `core.architecture.types.Tier` hem de
`verum_kernel::arch::Tier::Check` içinde `Tier.Check` olarak yazılır
ve `verum_kernel::arch_parse::parse_tier` tarafından ayrıştırılır. Tanınmayan
herhangi bir varyant adı ayrıştırmada `ArchParseError.UnknownVariant`
ile başarısız olur. Hizalama disiplini için
[taraflar arası sabitleme testine](../cross-side-pin.md) bakın.
:::

## 1. Yürütme katmanı manzarası {#1-the-execution-tier-landscape}

Verum'un çalışma zamanı yolları kurallı ara temsil olarak VBC bayt
kodunu paylaşır:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (katman 0)(katman 1)(GPU)      (çalıştırma yok)
```

Bayt kodu temsili ortakken dağıtım, başlatma gecikmesi ve çalışma
zamanı özellikleri arka uca göre değişir. Güncel arka uç yürütme
sınırları ve bilinen yorumlayıcı/AOT eşdeğerlik boşlukları için
[Çalışma Zamanı Katmanları ve Profilleri](../../architecture/runtime-tiers.md)
belgesine bakın.

## 2. `Tier.Interp` — yorumlayıcı {#2-tier-interp-the-interpreter}

Katman 0 yorumlayıcısı VBC bayt kodunu doğrudan yürütür:

- **Başlatma:** LLVM derleme adımı olmadan anında.
- **Kararlı durum hızı:** etkileşimli çalışmaya uygun yorumlayıcı verimi.
- **Kullanım alanları:** geliştirme yinelemeleri, REPL, betikler ve
  hızlı geri bildirim döngüleri.

`Tier.Interp` olarak bildirilen cog'lar mimari yerleşimleri olarak
yorumlamalı yürütmeyi ifade eder.

## 3. `Tier.Aot` — AOT derleyicisi {#3-tier-aot-the-aot-compiler}

Katman 1 yolu VBC bayt kodunu LLVM IR'a indirir ve yerel bir ikili
dosya üretir:

- **Başlatma:** artımlı derlemelerle amorti edilen önceden LLVM derlemesi.
- **Kararlı durum hızı:** yerel C eşdeğerliği hedefi (1× çıta).
- **Kullanım alanları:** üretim ikilileri, uzun süre çalışan servisler
  ve performansa duyarlı kod.

Açıklanmamış cog'lar varsayılan olarak
`Tier.MultiTier([Tier.Interp, Tier.Aot])` değerini alır
(`shape_default_for_unannotated()` ile eşleşir); oysa hiçbir zaman
yorumlamalı yürütmeye düşmemesi gereken üretim modülleri `Tier.Aot`'u
açıkça sabitler. AOT çalışma zamanı
[libc’siz sözleşmeye](/tr/docs/architecture/no-libc-architecture)
uymalıdır: Linux/FreeBSD'de doğrudan sistem çağrıları, macOS'ta
`libSystem`, Windows'ta `kernel32`/`ntdll` ve gömülü hedeflerde çıplak
donanım olanakları. `Tier.Aot` seçmek tek başına uyumluluğu kanıtlamaz:
çalışma zamanı ve bağlayıcı boşlukları hâlâ vardır ve ortaya çıkan
yapıtın incelenmesi gerekir.

## 4. `Tier.Gpu` — GPU indirmesi {#4-tier-gpu-gpu-lowering}

GPU katmanı, GPU hedefli derleme ve yürütmeyi belirtir:

- **Başlatma:** GPU arka uç derleme süresi.
- **Kararlı durum:** paralel, vektörleştirilmiş, GPU'ya özgü yürütme.
- **Kullanım alanları:** tensör işlemleri, paralel benzetimler ve
  veri-paralel iş yükleri.

GPU katmanı VBC işlemlerinin bir alt kümesini destekler. Katman 0
yorumlayıcısında `GpuSubOpcode::Launch` ve
`GpuSubOpcode::LaunchCooperative` `0` döndüren CPU yedekleme saplamaları
olarak çalışır, `GpuSubOpcode::LaunchMultiDevice` bir CPU iş parçacığı
benzeticisi çalıştırır ve bilinmeyen GPU alt işlem kodları
`NotImplemented` döndürür; yerel GPU iş yükleri AOT/GPU arka uç yoluyla
(`verum run --aot --gpu` veya `verum build`) derlenir.

## 5. `Tier.Check` — yalnızca soyut yorumlama {#5-tier-check-abstract-interpretation-only}

Check katmanı, yürütülebilir kod üretmeden cog'u statik olarak
denetler. Şu amaçlarla kullanılır:

- Rolü bir arayüzü veya kuramı belgelemek olan belirtim cog'ları.
- Çalışma zamanı gerçeklemesini bekleyen taslak (stub) cog'lar.
- Çalışma zamanında hiçbir zaman çalışmayan statik doğrulama iskelesi.

`Tier.Check` bir cog denetim ve gözetim zamanında kabul edilebilir,
ancak hiçbir çalışma zamanı yapıtı üretmez. `tier_compatible_with(Tier.Check, other)`
her yürütülebilir katman (`Interp`, `Aot`, `Gpu`) için `false`
döndürdüğünden, bir `Tier.Check` cog'unu yürütülebilir bir cog ile
bileştirmek `AP-004` tetikler.

## 6. `Tier.MultiTier([...])` — çok katmanlı hedefler {#6-tier-multitier-multi-tier-targets}

Birden fazla katmanı meşru biçimde hedefleyen bir cog — örneğin hem
Katman 0'da (REPL değerlendirmesi için) hem de Katman 1'de (üretim için)
kullanılan bir matematik kütüphanesi — `Tier.MultiTier([Tier.Interp,
Tier.Aot])` bildirir.

`tier_compatible_with` (ve çekirdekte `verum_kernel::arch::Tier::compatible_with`)
altında bir `MultiTier` cog, izin verilenler listesinde katmanı yer
alan herhangi bir cog ile `AP-004` tetiklemeden doğrudan bileşir. İki
`MultiTier` şekli `A ⊗ B` altında bileştiğinde izin verilen katman
listelerinin kesişimi alınır.

## 7. Katman karıştırma denetimi {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`), `T1` katmanındaki bir cog
uyumsuz `T2` katmanındaki bir cog'a bağımlı olduğunda veya onunla
bileştiğinde (yani `!tier_compatible_with(T1, T2)`) tetiklenir:

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // repl_helpers Tier.Interp olduğunda AP-004 tetikler
}
```

`AP-004` tetiklendiğinde uyuşmazlığı şu yollardan biriyle çözün:

1. Katmanlar arası bağımlılığı kaldırmak (üretim kodu yalnızca
   yorumlayıcıya özgü yardımcılara bağımlı olmamalıdır).
2. Her iki katman gerçekten desteklendiğinde çağrılan cog'u
   `Tier.MultiTier([Tier.Interp, Tier.Aot])` düzeyine yükseltmek.
3. `@bridge_tier(...)` ile açık bir köprü sınırını belgelemek (güncel
   derleyici bağlantısı için aşağıdaki §8'e bakın).

## 8. `@bridge_tier(...)` özniteliği {#8-the-bridgetier-attribute}

Katmanlar arası bir sınır kasıtlı olduğunda Verum türlenmiş
`@bridge_tier(from: ..., to: ...)` özniteliğini tanır:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Öznitelik ayrıştırıcısı (`verum_kernel::arch_parse::parse_bridge_tier`)
her iki zorunlu adlandırılmış argümanı (`from` ve `to`) `Tier` türüne
göre doğrular ve bir `verum_kernel::arch::BridgeTier` değeri üretir (şu
anda çekirdek birim testlerinde çalıştırılmaktadır; henüz derleyici
veya CLI çağıranı yoktur).

:::caution{title="Güncel sınırlama"}
`parse_bridge_tier` henüz derleyici veya CLI sürücüsüne
bağlanmamıştır, derleyici çağrı yerinde otomatik olarak bir çalışma
zamanı AOT'tan-yorumlayıcıya geçiş saplaması (thunk) sentezlemez ve
`check_tier_mixing` bildirilen modül şekilleri ile çözümlenen eş
`callee_tiers` üzerinde `@bridge_tier(...)` özniteliğine bakmadan
`verum_kernel::arch::Tier::compatible_with` denetimi yapar.
Yorumlayıcı ve yerel derlemeler arasında paylaşılan kod için
`Tier.MultiTier([Tier.Interp, Tier.Aot])` tercih edin.
:::

## 9. Tier ve CVE Lifecycle etkileşimi {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` yürütülebilir kod üretmezken, `Lifecycle.Theorem(...)`
üç eksenin tamamında — İnşacı (`C`), Doğrulanabilir (`V`) ve
Yürütülebilir (`E`) — tam CVE+ kapanışı taahhüt eder.

Bu sınırı iki bağımsız denetim zorlar:

- **`AP-004 TierMixing`:** `Tier.Check`, `Tier.Interp`, `Tier.Aot` ve
  `Tier.Gpu` ile uyumsuzdur; böylece yalnızca-denetim bir belirtim
  modülünün sessizce yürütülebilir bir bileşime girmesini önler.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):**
  `Lifecycle.Theorem(...)` bildiren herhangi bir cog, `strict`
  bayrağından bağımsız olarak üç CVE ekseninin tamamını (`constructive`,
  `verifiable_strategy` ve `executable`) sağlamak zorundadır.

Bu nedenle yürütülebilir bir yapıtı olmayan yalnızca-denetim bir
belirtim modülü `Lifecycle.Definition` veya `Lifecycle.Postulate(...)`
kullanır:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier ve Foundation ortogonalliği {#10-tier-and-foundation-orthogonality}

Tier ve [Foundation](./foundation.md) birbirine ortogonaldir — her
birleşim kabul edilebilir:

| Temel | Katman | Tipik kullanım |
|-------|--------|----------------|
| ZfcTwoInacc | Aot | Üretim kodu |
| ZfcTwoInacc | Interp | Geliştirme betikleri |
| Hott | Check | Yalnızca-teorem araştırması |
| Cic | Aot | Doğrulanmış üretim kodu |
| Cubical | Interp | Kübik-değerlendirici REPL |

Foundation ve Tier uyumluluk tabloları birbirinden bağımsızdır.
`(Foundation.Hott, Tier.Aot)` konumundaki bir cog, HoTT'un AOT
çıkarma kısıtlarına tabidir (inşacı parça çıkarmayı destekler).
Üretilen AOT çalışma zamanının libc’siz sözleşmesi ek bir gerçekleme
ve yapıt gereksinimidir; tek başına tür denetimi bağlanmış çıktının
bunu sağladığını kanıtlamaz.

## 11. Çapraz başvurular {#11-cross-references}

- [Stratum ilkelinin tanıtımı](./stratum.md) — `AP-011 AbsoluteBoundaryAttempt`
  (ve `CorpusInvariant.NoLAbsClaim`) tarafından zorunlu kılınan mantıksal
  kabul edilebilirlik katmanı.
- [Lifecycle ilkelinin tanıtımı](./lifecycle.md) — Tier ile etkileşen
  CVE 7 sembollü taksonomi.
- [Foundation ilkelinin tanıtımı](./foundation.md) — Tier'e ortogonal
  olan üst-kuramsal profil.
- [Anti-kalıp AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Mimari → çalışma zamanı katmanları](../../architecture/runtime-tiers.md)
  — her katmanın gerçekleme düzeyindeki ayrıntıları.
- [Mimari → VBC bayt kodu](../../architecture/vbc-bytecode.md) — ortak
  ara temsil.
