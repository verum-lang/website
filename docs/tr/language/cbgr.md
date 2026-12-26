---
sidebar_position: 12
title: CBGR
description: "Verum belgelendirmesi: CBGR."
locale: "tr"
canonicalId: "language/cbgr"
canonicalSha256: "ddaa91b5cbf15823"
slug: "/tr/docs/language/cbgr"
---

# CBGR — Yetki Tabanlı Nesil Referansları {#cbgr-capability-based-generational-references}

**CBGR** (yetki tabanlı nesil referansları), Verum'un `&T` referansları için
varsayılan bellek güvenliği mekanizmasıdır. Serbest bırakma sonrası kullanımı
(use-after-free) ve çift serbest bırakmayı (double-free) çalışma zamanında
referans çözme başına kabaca **15 nanosaniye** ek yükle algılar — bir
malloc'tan daha hızlı, bir yazmaç erişiminden daha yavaş.

Bu sayfa temel fikri açıklar. Veri yapısı ayrıntıları için bkz.
**[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)**.

## Sorun {#the-problem}

Elle bellek yönetimi, bir nesne serbest bırakıldıktan sonra işaretçisini
çözdüğünüzde çöker. Çöp toplama (garbage collection) bunu nesneye kimse
ulaşmayana kadar serbest bırakmayı reddederek çözer; bedeli ise gecikme
sıçramaları ve denetim kaybıdır.

Verum denetimi _ve_ güvenliği birlikte ister. CBGR bu uzlaşıdır.

## Tek paragrafta temel fikir {#the-idea-in-one-paragraph}

Her yığın (heap) tahsisi, bir **nesil sayacı** (generation counter) içeren küçük
bir **başlık** taşır. Her referans, kendisine verildiği neslin bir kopyasını
içerir. Referansı çözdüğünüzde, çalışma zamanı ikisini karşılaştırır. Eşleşirlerse
nesne hâlâ referansını aldığınız nesnedir ve erişim devam eder. Farklılarsa
nesne serbest bırakılmıştır (veya iptal edilmiştir) ve erişim reddedilir.

## Bir referans nasıl görünür {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 bayt:**

| Ofset | Boyut | Alan            | Amaç                                 |
|------:|------:|-----------------|--------------------------------------|
|     0 | 8 B   | `pointer`       | nesne adresi                         |
|     8 | 4 B   | `generation`    | verildiği anın sayacı                |
|    12 | 4 B   | `epoch / caps`  | kapsam dönemi (epoch) + yetki bit vektörü |

Boyutsuz türler, dilimler, protokol nesneleri ve iç referanslar için çalışma
zamanı toplam 32 baytlık `FatRef<T>` kullanır. Bir `ThinRef` üzerine üç alan
ekler: 8 baytlık bir üst veri sözcüğü (dilimler için uzunluk, `dyn` için vtable
işaretçisi), 4 baytlık bir ofset (iç referanslar için) ve hizalama ile gelecekteki
kullanım için 4 baytlık ayrılmış bir alan.

## Bir başlık nasıl görünür {#what-a-header-looks-like}

**`AllocationHeader` — 32 bayt, `@repr(C, align(32))`, nesne yükünün hemen önüne yerleştirilir (`core/mem/header.vr`):**

| Ofset | Tür | Alan | Amaç |
|------:|-----|------|------|
| 0 | `UInt32` | `size` | bayt cinsinden yük boyutu (başlık hariç) |
| 4 | `UInt16` | `alignment` | istenen kullanıcı hizalaması (≤ 4096 olarak doğrulanır) |
| 6 | `UInt16` | `base_offset` | başlık adresi − malloc tabanı (ön hizalama boşluğu) |
| 8 | `UInt32` | `generation` | geçerli nesil sayacı (atomik; serbest bırakmada/iptalde artırılır) |
| 12 | `UInt32` | `epoch_and_caps` | paketlenmiş atomik sözcük: `UInt16` dönem (ofset 12, alt 16 bit) + `UInt16` yetkiler (ofset 14, üst 16 bit) |
| 16 | `UInt32` | `type_id` | çalışma zamanı tür tanımlayıcısı |
| 20 | `UInt32` | `flags` | tahsis durumu bayrakları |
| 24 | `UInt32` | `ref_count` | atomik referans sayacı (1 ile başlar) |
| 28 | `UInt32` | `total` | tam malloc kapsamı (ön boşluk + 32 baytlık başlık + kullanıcı boyutu) |

`generation` (ofset 8'deki `UInt32`) ve `epoch_and_caps` (ofset 12'deki
`UInt32`), sıcak yolda tek bir 64 bit `Acquire` atomik yüklemesine sığacak
şekilde 8 baytlık bir sınırda bitişik durur; bir nesneyi serbest bırakmak
veya iptal etmek bunları `Release`/`AcqRel` sıralamasıyla günceller. Tam bit
yerleşimi için bkz.
**[mimari → CBGR iç yapısı](/tr/docs/architecture/cbgr-internals#allocationheader)**.

## Denetim {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Üç yükleme, bir karşılaştırma, bir koşullu dallanma — Katman 0 doğrulamasını
Verum'un `< 15 ns` tasarım bütçesi (üç katmanlı referans modeli) içinde
tutmayı sağlar. Mekanizmanın kendisi
[Mimari → CBGR iç yapısı](/tr/docs/architecture/cbgr-internals) sayfasında
açıklanmıştır.

Katman 1 yerel AOT'ta çalışma zamanı doğrulaması (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) ve
iptali (`verum_cbgr_invalidate`), `generation`, `epoch` veya yetki alanlarını
okumadan önce tahsis kayıt defterinin kova kilidi (bucket lock) altında canlı
tahsis üyeliğini doğrular. Bu, eşlenmemiş veya serbest bırakılmış tahsislerdeki
(büyük İS-eşlenmemiş sayfalar dahil) hataları önler ve sinyal maskelemesi ya da
doğrulama sonrası denetimsiz başlık okumaları olmadan eşzamanlı emeklilik
TOCTOU yarış koşullarını ortadan kaldırır.

`ThinRef<T>.try_deref` veya `deref_thin` üzerinden denetimli referans çözme,
kapsamlı bir `affine` `ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`,
`as_ptr`, `release` ve `Drop`) döndürür. Boş işaretçileri ve eksik okuma
yetkisini reddettikten sonra, AOT dahil her yürütme katmanında tam nesil ve
dönem doğrulamasını çalıştırmadan önce (yalnızca boş işaretçi atlaması olmadan)
`SeqCst` sıralamasıyla bir tehlike işaretçisi (hazard pointer) yayınlar ve
düşürülene kadar tüm okumalar boyunca tehlike yuvasını tutarak türetilmiş ödünç
almaları statik olarak koruyucunun kapsamına bağlar. `Heap<T>.drop` ve
`cbgr_dealloc` nesli hemen iptal ederken, yükün yok edilmesini ve fiziksel
serbest bırakmayı etkin tehlike koruyucuları bırakılana kadar erteler ve koruyan
son koruyucu düştüğünde deterministik olarak geri kazanır.

## Neden yalnızca sınır denetimi değil? {#why-not-just-bounds-check}

Sınır denetimi aralık dışı indekslemeyi önler; serbest bırakma sonrası bayat
işaretçiler hakkında hiçbir şey yapmaz. Tersine, CBGR bayat işaretçi erişimini
önler ancak kendisi indeks sınırlarını denetlemez. Bunlar ortogonal güvenlik
mekanizmalarıdır — ve Verum ikisini de kullanır.

## Nesil taşması {#generation-wraparound}

Nesiller 32 bittir. Nanosaniye başına nesne başına bir tahsiste taşma ~4,3
saniye sürer. Eski referanslar hâlâ işaret ederken bir neslin yeniden
kullanılmasını önlemek için ayırıcı **dönemler** (epochs) kullanır: iş
parçacığı yerel bir dönem sayacı periyodik olarak ilerler ve referanslar dönem
sınırları boyunca geçersiz kılınır. Bu çalışma zamanı tarafından otomatik olarak
ele alınır.

## Yetki bitleri {#capability-bits}

Bir referansın `epoch / caps` sözcüğü, dönem kimliği ile **tekdüze daraltmalı**
(yetkiler referans elden ele geçirildikçe yalnızca kaldırılabilir) sabit bir
kümeden çekilen **sekiz yetki biti** arasında bölünür:

| Bit | Ad | Anlamı |
|-----|------|---------|
| 0 | `READ`       | okumalara izin verilir (her canlı referans için ayarlanır) |
| 1 | `WRITE`      | yazmalara izin verilir |
| 2 | `EXECUTE`    | hedef çağrılabilirdir |
| 3 | `DELEGATE`   | başka bir bağlama devredilebilir |
| 4 | `REVOKE`     | sahip olan kişi bekleyen kopyaları iptal edebilir |
| 5 | `BORROWED`   | bu bir ödünç almadır, sahip değildir |
| 6 | `MUTABLE`    | `&mut` anlambilimi (özel erişim) |
| 7 | `NO_ESCAPE`  | optimizasyon ipucu — kaçamaz |

`Database with [Read]` ifadesinin çalışma zamanında nasıl bir değere dönüştüğü
budur — `Database` referansının `Write` biti temizlenir ve `Database.write(...)`
çağrısı tek bir AND artı tek bir dallanma (~1 ns) olan bir yetki denetiminde
başarısız olur.

Derleme zamanında yetki alt türlemesi, tekdüze daraltmayı yalnızca tek bir
yönde zorunlu kılar:

    [Read] gereken yerde bir [ReadWrite] değeri    kabul edildi
    [ReadWrite] gereken yerde bir [Read] değeri    error<E411>

`ReadWrite`, `Read` ve `Write` yetkilerini verir ve `Admin` her şeyi verir;
bu nedenle bir yetkiyi devretmek tören gerektirmez — değeri aktarın. Bir yetki
edinmek ise reddedilir: "bir yetki devredilebilir, asla edinilemez".

Çağrı noktalarında daraltma doğrudan parametrenin bildirilen yetki kümesinden
gerçekleşir. Referanslar ayrıca `r.attenuate(Capability.ReadOnly)` veya
`r.attenuate(Capability.ReadWrite)` ile açıkça daraltılabilir; bu yetkili bir
CBGR yetki bit maskesi (`READ` veya `READ | WRITE`) kodlar ve `ThinRef`, `FatRef`,
yansıtılan yuvalar ve açığa çıkarılan alan ödünç almaları için hem Katman 0
(VBC yorumlayıcısı) hem de Katman 1 (yerel AOT) genelinde tekdüze
genişlememeyi zorunlu kılar. Salt okunur veya zaten daraltılmış bir referansı
`Capability.ReadWrite` ile daraltmak asla yazma iznini geri kazandırmaz ve
desteklenmeyen yetkiler ya da sahte kablo yetki maskeleri kod üretimi, bayt
kodu çözme, Katman 0 dağıtımı ve Katman 1 alt seviyeye indirme sırasında
açıkça reddedilir. Yerel salt okunur ödünç alma izinleri sabit genişlikli ham
kaydetmeler (`store_byte`, `store_i32`, `store_i64` ve ham `*ptr = value`)
genelinde de yerel olarak uygulanır; böylece değişmez bir ödünç almadan
türetilen bir işaretçi salt okunur korumayı aşamaz.

## Denetim ne zaman atlanır {#when-the-check-is-elided}

Derleyici `&T` için tam CBGR denetimini (`< 15 ns` hedefleyerek) üretir. `&checked T` için
**hiçbir şey** üretmez — kaçış analizi (escape analysis) (`verum_cbgr` içindeki
on bir derleme zamanı analizinden biri) denetimin gereksiz olduğunu kanıtlamıştır.
Kanıt derleme çıktılarında tanıklanır; hangi referansların terfi ettiğini
şununla inceleyebilirsiniz:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Veya `verum analyze --all` ile tam analiz paketini dökün. İdyomatik kodda
tipik terfi oranı %60–95'tir.

## Katmanlı yürütme {#tiered-execution}

VBC yorumlayıcısında CBGR denetimleri yazılımda çalışır. LLVM AOT arka ucunda
yerel yönergelere indirilir ve birbirine bitişik olduklarında veya sıkı
döngülerin içinde yer aldıklarında sıklıkla LLVM'in optimize edicisi tarafından
daraltılırlar. GPU çekirdeklerinde CBGR tasarım gereği devre dışıdır
(çekirdekler statik olarak denetlenen erişimlere sahip ayrı bir bellek alanı
üzerinde çalışır).

## Performans değerleri {#performance-numbers}

Modern 64 bit donanımda temsili maliyet profili (LTO ile release derlemesi):

| İşlem | Döngü | Nanosaniye |
|-----------|--------|-------------|
| Denetimsiz işaretçi çözme | 2 | 0.5 |
| `&checked T` çözme | 2 | 0.5 |
| `&T` CBGR denetimi + çözme | 55 | 13.8 |
| `&T` denetimi + başlıkta önbellek ıskalaması | 220 | 55 |
| Serbest bırakma + nesil artırma | 80 | 20 |

"Önbellek ıskalaması" satırı en kötü durumdur — başlık nesneyle bir önbellek
satırını paylaşacak şekilde tasarlanmıştır, bu nedenle tipik erişim
kalıplarında zaten sıcaktır.

## Zihinsel model {#mental-model}

CBGR'yi **tüm bir CVE sınıfının tamamen ortadan kaldırılması karşılığında her
referans çözmede küçük bir sabit faktör ek yükünü takas etmek** olarak düşünün.
Denetim başına birkaç nanosaniye düzeyinde bu ek yük çoğu kodda görünmezdir. Sıcak
döngüler için kaçış
analizi denetimi ortadan kaldırır. Kaldıramadığı kodlar için `&checked T`
istediğinizi açıkça belirtebilir ve neyin yeniden düzenlenmesi gerektiğini
derleyicinin size söylemesine izin verebilirsiniz.

## Ayrıca bkz. {#see-also}

- **[Referanslar](/tr/docs/language/references)** — kullanıcı perspektifinden
  üç katman.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** — çalışma zamanı,
  kaçış analizi algoritması ve uygulama ayrıntıları.
- **[Araçlar → analyze](/tr/docs/tooling/cli)** — CBGR terfi raporunu
  çalıştırma.
