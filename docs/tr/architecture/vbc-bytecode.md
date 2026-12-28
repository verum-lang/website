---
sidebar_position: 3
title: VBC Bayt Kodu
description: "Verum belgeleri: VBC Bayt Kodu."
locale: "tr"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/tr/docs/architecture/vbc-bytecode"
---

# VBC — Verum Bayt Kodu {#vbc-verum-bytecode}

VBC, Verum'un birleşik ara temsilidir. Her program VBC'ye indirgenir;
buradan yorumlayıcı onu doğrudan çalıştırır (Katman 0) veya AOT arka
ucu onu LLVM IR'ye indirger (Katman 1). Aynı modül biçimi, MLIR
üzerinden PTX / HSACO / SPIR-V / Metal hedeflerine indirgenen GPU
çekirdeklerini de taşır.

## Hızlı başlangıç {#quick-start}

Katman 0 (`verum run --interp`) üzerinden kısa bir döngü ve dallanma çekirdeğini çalıştırın veya `verum build --emit-vbc` ile alçaltılmış yazmaç bayt kodunu inceleyin:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Tasarım hedefleri {#design-goals}

1. **Tek IR** — VBC hem bayt kodu hem de indirgeme hedefidir; ana
   derleme hattında ayrı bir MIR yoktur.
2. **Türlü** — her değer ve yazmaç, doğrulayıcının denetleyebileceği
   bir türe sahiptir.
3. **CBGR farkındalıklı** — nesil / dönem / yetki denetimleri açık
   işlem kodlarıdır (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), dolayısıyla katman kararları arka uca kadar
   korunur.
4. **Kübik farkındalıklı** — yol türleri ve aktarımlar (transports),
   sürüm (release) derlemelerinde kod üreticinin birim (identity)
   işlemine sildiği işlem kodlarına sahiptir.
5. **Taşınabilir** — dağıtım için serileştirilebilir (derlenmiş `.vbca`
   arşivleri VBC + üst veri + isteğe bağlı kanıt sertifikalarını taşır).

## VBC'yi uygulamada inceleme {#inspecting-vbc}

| Amaç | Komut | Notlar |
|---|---|---|
| Doğrudan Katman 0 VBC yorumlayıcısı üzerinde çalıştırın | `verum run --interp src/main.vr` | Saniye altı düzenle-çalıştır döngüleri için LLVM kod üretimini atlar |
| Derleyicinin VBC biçim sürümünü ve arşiv uyumluluğunu denetleyin | `verum vbc-version <ARCHIVE>` | Bir `.vbca` arşivinin VBC şema/biçim sürümünü yazdırır |
| Aşama bazlı derleme sürelerini ölçün (VBC indirgeme dahil) | `verum build --timings` | Ayrıştırma, tür denetimi, VBC indirgeme ve LLVM kod üretimini dökümler |
| CBGR referans katmanı yükseltme kararlarını inceleyin | `verum analyze --escape` | Hangi `&T` referanslarının `Ref`'ten `RefChecked`'a yükseltildiğini gösterir |

## İşlem kodu haritası {#opcode-map}

VBC tablolarında **249 birincil işlem kodu** ve **20 genişletme tablosuna** dağılmış **973 alt işlem kodu** tanımlıdır (`crates/verum_vbc/src/instruction.rs`).
Bu sayılara ayrılmış girdiler de dahildir.

Birincil işlem kodları tablosunda `0x82` baytı ayrılmıştır. Önbellek yuvası çağrılacak işlevi belirleyemez.

| Aralık         | Aile                         | Temsili işlem kodları |
|----------------|------------------------------|------------------------|
| 0x00 – 0x0F    | Yükleme / taşıma / dönüştürme | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Tamsayı aritmetiği ve genişletilmiş | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Kayan nokta aritmetiği ve genişletilmiş | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bit düzeyinde + jenerik aritmetik | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Karşılaştırma                | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Kontrol akışı                | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Nesneler / koleksiyonlar     | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR referansları**        | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / metin / türlü ref.ler | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Jenerik dağıtım (dispatch)   | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Örüntü eşleme ve mantık      | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Asenkron / yapılandırılmış eşzamanlılık | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Bağlam / yetki / meta        | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Yineleme / metin / küme      | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | İstisnalar / sözleşmeler / kübik / kanallar | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Sistem çağrıları / atomikler / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Sistem / zaman / Mach / eşzamanlılık | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensör / ML            | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

`0xF4–0xF7` ve `0xFE–0xFF` işlem kodu yuvaları atanmamıştır. Eski
üst düzey tensör işlem kodları `TensorExtended` (`0xFC`) altında
birleştirilmiş, böylece `0xF0–0xF3` platform zamanı, işletim
sistemi/çalışma zamanı, Mach VM ve eşzamanlılık uzantıları için serbest
bırakılmıştır.

### Genişletilmiş işlem kodu tabloları {#extended-opcode-tables}

Birincil ön ek işlem kodları ikinci bayt alt işlem kodu tablolarına
dağıtım yapar:

- **`TimeExtended` (0xF0)** — monotonik, gerçek zamanlı, ham
  monotonik, iş parçacığı/süreç CPU saatleri, nanosaniye/milisaniye
  uykusu ve `Rdtscp` (`TimeSubOpcode`, 8 işlem).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropi ve RNG, Linux sinyal izleme, yürütme katmanı sorgusu, yığın
  izi (backtrace) çerçeveleri, ortam/argv, bağlam yuvası işlemleri ve
  G/Ç hazırlık beklemeleri (`SysSubOpcode`, 32 işlem).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), Mach semaforları, hata dizgileri ve
  `SleepUntil` (`MachSubOpcode`, 9 işlem).
- **`SyncExtended` (0xF3)** — futex bekleme/uyandırma, spinlock'lar,
  park/unpark, waitgroup'lar, atomik RMW, iş parçacığı/derleyici
  çitleri (fences) ve TLS yuvası erişimi (`SyncSubOpcode`, 23 işlem).
- **`TensorExtended` (0xFC)** — `TensorSubOpcode` (152 işlem: matmul,
  toplu matmul, evrişim, einsum, softmax, katman normalizasyonu, toplu
  normalizasyon, indirgemeler, indeksleme, düzenli ifade/geometri
  yardımcıları) ve taşma tablosu `TensorExtSubOpcode` (17 işlem:
  `RmsNorm`, `FlashAttention`, `Fft`, `Scatter`, bitişik görünümler,
  izin kancaları) tarafından desteklenen birleşik tensör komut ad
  uzayı.
- **`GpuExtended` (0xF8)** — çekirdek başlatma, eşzamanlama, bellek
  kopyalama, akış ve olay yönetimi, aygıt tahsisi (`GpuSubOpcode`, 97
  işlem).
- **`CubicalExtended` (0xDE)** — yol / aralık / tek değerlilik
  (univalence) (`CubicalSubOpcode`, 19 işlem): `PathRefl`,
  `PathLambda`, `PathApp`, `PathSym`, `PathTrans`, `PathAp`,
  `Transport`, `Hcomp`, `IntervalI0`, `IntervalI1`, `IntervalMeet`,
  `IntervalJoin`, `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`,
  `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — `VecSplat`, `VecLoad`, `VecAdd`,
  `VecFma`, `VecShuffle`, `VecReduce`, gather / scatter dahil 67 SIMD
  işlemi. Varyant sayısı `SimdSubOpcode::ALL` üzerindeki
  `simd_meta_count_pinned_at_sixty_seven` regresyon testi ile
  sabitlenmiştir.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — aile başına uzantılar.
- **`Extended` (0x1F)** — tek bir aile ad alanına sığmayan birinci
  sınıf komutlar için genel amaçlı uzantı baytı (`ExtendedSubOpcode`,
  109 işlem). İletim biçimi `[0x1F] [sub_op:u8] [operands...]`
  şeklindedir. `0x00` alt işlem kodu ileriye dönük uyumluluk çıpası
  olarak ayrılmıştır; kodlayıcılar onu üretmez ve kod çözücüler onu
  etkisiz işlem (no-op) olarak kabul eder.

#### Genişletilmiş işlenen uzunluk ön eki {#extended-operand-length-prefix}

Uzunluk ön ekli aileler aritmetik, FFI, bellek, CBGR, tensörler ve GPU
işlemlerini içerir. İletim yerleşimleri şu şekildedir:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Bayt sayısı, yapısal bir kod çözücünün yalnızca yükü kopyalaması
gerektiğinde bile sonraki komutu bulmasını sağlar. Genel amaçlı
`Extended` işlem kodu ise alt işlem kodunun işlenenleri doğrudan
belirlediği farklı bir biçim kullanır.

Yürütme zamanında her yazmaç, tamsayı ve kayan nokta işleneni geçerli
işlevin sınırları içine sığmalıdır. Eksik kalmış (truncated) bir
işlenen, modülde hemen ardından başka bir işlev gelse bile başlangıç
program sayacında `InvalidBytecode` hatası fırlatır.

### Dilim işlem kodları (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC'de dilimler, `reserved` alanında `(ptr, len, elem_size)` üst
verisini (`0 = NaN-boxed Value`, `1/2/4/8 = ham tamsayı adımı`,
`0x84/0x88 = paketlenmiş kayan noktalılar`) taşıyan `FatRef`
değerleridir. Karşılık gelen alt işlemler:

| Alt işlem          | Kod   | Biçim                                    | Notlar |
|--------------------|-------|------------------------------------------|--------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Bir dizi/listeden alt referans; adımı kaynak ObjectHeader'dan çıkarır. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Yapı içi referans. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Dizi elemanı referansı. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Nitelik nesnesi geniş işaretçisi (fat pointer). |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Ham işaretçiyi çıkarır. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | `metadata` değerini FatRef'ten okur. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Adım duyarlı (`reserved` alanını dikkate alır). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Aynı işlem, sınır denetimsiz. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Adım duyarlı alt dilimleme. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | İki FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Belirtilen eleman adımıyla (1, 2, 4 veya 8 bayt) ham işaretçiden başlayan bir FatRef oluşturur. |

`TextSubOpcode::AsBytes` (`0x34`, `TextExtended` 0x79 altında),
değerin NaN-boxed küçük bir dizge veya yığında tahsis edilmiş bir
`Text` olmasından bağımsız olarak `text.as_bytes()` için dağıtım
hedefidir. Döndürülen referansın kararlı bir adrese sahip olması için
küçük bir dizgenin altı satır içi baytını yeni bir yığın tamponuna
kopyalayarak `elem_size = 1` değerine sahip bir bayt dilimi `FatRef`
somutlaştırır.

En büyük tablolar `TensorSubOpcode` (152), `ExtendedSubOpcode` (109),
`GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) ve
`CbgrSubOpcode` (60) tablolarıdır.

## Modül biçimi {#module-format}

Bir VBC modülü kendini tanımlayan bir yerleşime sahiptir:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bit alanı
  module_name_offset: dizge tablosu konumu
string_table:   0 konumunda boş dizge bulunan benzersiz UTF-8 dizgileri
type_table:     dahili (interned) türlerin listesi
const_table:    dahili (interned) sabitlerin listesi
function_table: işlev tanımlarının listesi
  her işlev:
    ad, imza, yerel türler, bayt kodu, hata ayıklama bilgisi
proof_certificates:  isteğe bağlı — @verify(certified) için
metadata:            modül düzeyi öznitelikler
```

Modül bayt kodu LZ4 ve Zstd sıkıştırmasını destekler. Yükleme işlemi
kodu çözülmüş tabloları ve bayt kodunu oluşturur; biçim sıfır kopyalı
seriden çıkarmayı (zero-copy deserialisation) garanti etmez.

### Arşiv uyumluluğu ve alan görünürlüğü {#archive-compatibility-and-field-visibility}

Geçerli VBC ikili modül biçimi **`2.157`** sürümüdür
(`crates/verum_vbc/src/format.rs` içinde `VERSION_MAJOR = 2`,
`VERSION_MINOR = 157`). Dış `.vbca` arşiv kapsayıcısı kendi sürümü olan
**`1.2`** sürümünü taşır (`crates/verum_vbc/src/archive.rs` içinde
`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2`); bu sürüm,
bir arşiv içindeki modüllerin özdeş baytları yeniden saklamadan ortak
tablo ön eklerini yeniden kullanabilmesi için tersinir bayt öngörücü
delta dizileriyle sıkıştırılmış paylaşımlı sabit/tür bayt aralığı
sayfalarını (`ArchiveFlags::SHARED_BASE`,
`crates/verum_vbc/src/archive/compact.rs` üzerinden çözülür) ekler.

Derleyici üst veri yardımcı dosyaları (sidecars), parçalı ve isteğe
bağlı yüklenen **`VRMETA2`** biçimini (`b"VRMETA2\0"`, şema **v51**,
`crates/verum_types/src/core_metadata.rs` ve
`core_metadata_index.rs` içinde `CORE_METADATA_VERSION = 51`) kullanır.
64 baytlık bir başlık O(1) BLAKE3 içerik özetini ve ardından zstd ile
sıkıştırılmış bir üst veri dizinini ve modül başına zstd parçalarını
açar; bu parçalar kendi parça başı BLAKE3 özetlerine göre doğrulanır ve
ilk erişimde tembel olarak çözülür. Şema sürümü tüketen derleyiciyle
eşleşmeyen üst veri önbellekleri reddedilir ve kaynaktan yeniden
üretilmelidir.

Sıfır dizge konumu her zaman boş dizgeyi tanımlar. Boş olmayan adların
farklı konumları vardır; modül başlığı adını `module_name_offset`
aracılığıyla tanımlar. Dizge girdileri benzersiz, bitişik bayt
konumlarına sahiptir. Yükleme işlemi, bir konumun hangi bildirimi
adlandırmak istediğini tahmin etmek yerine eksik boş dizge girdisi,
yinelenen dizgiler veya tutarsız konumlar içeren tabloları reddeder.
Etkilenen arşivleri geçerli araç zinciriyle kaynaktan yeniden derleyin;
sürüm başlığını değiştirmek belirsiz kimlikleri onaramaz.

VBC 2.25'ten bu yana alan tanımlayıcıları, bir cog veya modül kapsamına
yönelik kısıtlamalar dahil olmak üzere bildirilmiş tüm görünürlüğü
taşır. VBC 2.25 öncesindeki modüller bu bildirim politikası olmadan
çözülür; mevcut olmayan bir politika bilinmeyen olarak kalır çünkü
eski kaba görünürlük bayrağı onu yeniden oluşturamaz. Bu nedenle bir
biçim uyumluluğu denetimini geçmek, derleyicinin gereksinim duyduğu
alan erişim politikasını doğrulamaz.

Derleyici bilinmeyen arşivlenmiş veya bildirim görünürlüğü bildirir ve
bildiren cog'un yeniden derlenmesini isterse, söz konusu cog'u
[`verum cog precompile`](/tr/docs/reference/cli-commands#verum-cog-precompile)
kullanarak geçerli araç zinciriyle kaynaktan yeniden derleyin. Yeniden
derleme, kaynak bildirimlerin politikalarını yeni arşivde korur; bir
arşivin sürüm başlığını değiştirmek eksik üst veriyi sağlamaz.

### Çağrılabilir bildirimler ve ortamlar {#callable-declarations-and-environments}

Kaynak üst verisi `F: fn(A) -> B` çağrılabilir gereksinimini
`where F = fn(A) -> B` tam tür denkleminden ayırt eder. Bir
çağrılabilir gereksinimi bir argümanın bildirilmiş çağrı sözleşmesini
sağlayıp sağlamadığını denetler; o argümanın kimliğini imzayla
değiştirmez. VBC bu ayrımı korunan işlev, tür ve uygulama
bildirimlerinde saklar (VBC 2.64'te tanıtılmış ve 2.155'te
sürdürülmüştür). Bu ayrımı tesis edemeyen eski taşıyıcılar reddedilir;
ilişkisiz, belirsizlik içermeyen bildirimler bu daha yeni kaynak
temsilini gerektirmez.

Kapamalar (closures) oluşturulurken bildirilmiş yakalama türlerini,
sözlüksel tür argümanlarını ve açık bir ortam sahipliği sözleşmesini
taşır (VBC 2.63'te eklenmiştir). Tek başına bir işlev imzası
yakalamalarının kime ait olduğunu belirlemez. Yorumlayıcı değişmez
yakalamaları paylaşılan türlü kopya işlemi aracılığıyla kopyalar ve
ortaya çıkan ortamı çağrılabilir kopyalar boyunca tutar (retain); son
sahip yakalamalarını yok eder. Eksik, tutarsız veya desteklenmeyen
kanıtlar ret sebebidir. Yerel ve değiştirilebilir yakalama sınırları
için [kapamalar](/tr/docs/language/functions#closures) bölümüne bakın.

### Kapsamlı çok biçimli işlev türleri {#scoped-polymorphic-function-types}

Derece-2 (Rank-2) tür parametrelerinin açık sözlüksel kapsamı vardır.
`N` parametre tanıtan bir bağlayıcı altında `N`'den küçük kimlikler
yerel parametrelere atıfta bulunur; `N + k` kimliği çevreleyen kapsamın
`k` parametresine atıfta bulunur. İç içe bağlayıcılar da aynı kuralı
uygular. Yerine koyma (substitution), yerel olarak nicelenmiş
parametreleri korur ve bir bağlayıcıdan geçerken serbest parametreleri
kaydırır, böylece bir dış tür yerel bir türü yakalayamaz.

VBC 2.35'ten bu yana `0x0C` tür etiketi bu temsili hem modül
imzalarında hem de komut işlenenlerinde kodlar. Modül tablolarındaki
`0x09` ve komutlardaki `0x08` olan daha önceki derece-2 etiketleri, bu
kapsamları ayırt etmedikleri için reddedilir. Bir başlığı değiştirmek
eksik ayrımı onaramaz: cog ve standart kütüphane yapıtlarını eşleşen
derleyiciyle kaynaktan yeniden derleyin. Diğer desteklenen eski tür
kodlamaları anlamlarını korur.

JSON tür taşıyıcıları `ScopedRank2Function` adını kullanır; eski
`Rank2Function` adı reddedilir. Sürümlenmemiş ikili serde kodlamaları
iki anlamı ayırt edemez ve derece-2 türleri için reddedilir. İkili
araçlar sürümlenmiş VBC kodeğini kullanmalıdır. Kaynak kullanımı imza
mühürleri (signature seals) de bu kanonik tür kodlamasını ve özel bir
özet alanını kullanır; daha eski bir mühür değişmiş kapsam
semantiğini yetkilendiremez.

### Kaynak gövde varlığı {#source-body-presence}

VBC 2.24'ten bu yana işlev tanımlayıcıları, kaynak bildirimin bir
gövdeye sahip olup olmadığını kaydetmek için bayrak biti 3'ü kullanır.
Boş bir blok gövde sayılır; bir ileri bildirim (forward declaration)
sayılmaz. Yapay tanımlayıcılar ve eski biçim sürümlerinden gelen
modüller bu olguyu tesis etmez. Okuyucular bunu boş olmayan bayt
kodundan çıkarmaya çalışmaz: bir ileri bildirim üretilmiş bir dönüş
komutu içerebilir.

Arşiv yükleme bu bilgiyi sayısal yöntem seçimi için korur. Dönüş
depolamasını, sahiplik davranışını veya doğruluğunu tesis etmeksizin
bildirilmiş bir kaynak gövdesini tanımlar. Bkz.
[sayısal yöntem dağıtımı](/tr/docs/stdlib/base#method-dispatch-surface).

## Modül yükleme güven sınırı {#module-load-trust-boundary}

Bir `.vbc` modülünü yüklemek bir güven sınırından geçer: baytlar bu
sürecin kendi derleyicisinden (güvenilir) veya diskten, ağdan ya da
paylaşılan bir cog arşivinden (güvenilmez) gelmiş olabilir. Çalışma
zamanı, her çağrı noktasının güven varsayımını açıkça beyan etmesi
için **iki yükleme katmanı** sunar.

### Esnek yükleme (güvenilir kaynak) {#lenient-load-trusted-source}

Esnek katman yapısal kod çözme + V-LLSI "yorumlanabilir mi?" bayrak
denetimi yapar, başka bir şey yapmaz. Bunu bayt kodu tam şu anda
çalışan derleyiciden geldiğinde kullanın — örneğin `verum run` bir
programı süreç içinde derleyip yeni üretilen bayt kodunu doğrudan
yorumlayıcıya teslim ettiğinde. Kaynağı zaten güvenilir olan bayt kodu
üzerinde doğrulayıcıyı çalıştırmak boşa iş yapmak olurdu.

### Doğrulanmış yükleme (güvenilmez kaynak) {#validated-load-untrusted-source}

Doğrulanmış katman, modülün çalıştırılmasına izin vermeden önce dört
geçiş çalıştırır:

1. **Yapısal kod çözme** — esnek katmanla aynıdır.
2. **İçerik özeti doğrulaması.** Başlık, başlıktan sonraki baytlar
   üzerinden hesaplanan bir BLAKE3 parmak izi taşır. Yükleme
   zamanında çalışma zamanı parmak izini yeniden hesaplar ve herhangi
   bir uyuşmazlığı reddeder. Bu, disk yapıtındaki tek bitlik
   kurcalamaları yakalar. Özet ham iletim baytlarını kapsadığı için
   denetim **sıkıştırmayı açmadan önce** çalışır — böylece kurcalama
   önce sıkıştırma açma maliyeti ödenmeden yakalanır.
3. **Bağımlılık özeti doğrulaması.** Cog dağıtımı bağımlılık
   grafiğinin bağımsız bir parmak izidir (birleştirilmiş bağımlılık
   özetleri üzerinden bir BLAKE3). Bir derleme önbelleğinin,
   tekrarlanabilirlik denetleyicisinin veya cog çözümleyicisinin iki
   modülün bağımlılık ağaçlarını tam bağımlılık tablosunu gezmeden
   `O(1)` karmaşıklığında karşılaştırmasını sağlar.
4. **Komut başına bayt kodu doğrulaması.** Her işlevin bayt kodunu
   gezer ve şunları reddeder:
   - `Call` / `TailCall` / `CallG` / `NewClosure` içinde aralık dışı
     işlev referansları.
   - **Çağrı üyesi sayısı (arity) uyuşmazlıkları** — her çağrı
     noktasının argüman sayısı hedefin bildirilmiş parametre sayısıyla
     eşleşmelidir.
   - İşlevin bildirilmiş yazmaç dosyası boyutunu aşan yazmaç
     referansları.
   - İşlevin bayt kodu bölgesinin dışına düşen veya başka bir komutun
     işlenen akışının ortasına denk gelen dallanma konumları (`Jmp` /
     `JmpIf` / `JmpNot` / `JmpCmp` / `Switch` / `TryBegin`).
   - Aralık dışı sabit havuzu, dizge tablosu veya tür tablosu
     referansları.
   - Akış ortasında kod çözücü hataları (bir işlevin bayt kodu bayt
     sayısının kodlanmış komut dizisi için çok küçük olması).

Doğrulayıcı birden fazla kusur bulduğunda, tanılama mesajı yalnızca
sayı belirten bir özet yerine tam adli ayrıntı sunacak şekilde
numaralı bir liste olarak oluşturulur.

Bayt kodu bu süreçteki derleyici dışında bir yerden geldiğinde
doğrulanmış katmanı kullanın: diskten yüklenen arşivler, bir cog
kayıt defterinden çekilen modüller, komut satırından geçirilen
dosyalar, ağ üzerinden yüklenen bayt kodu veya IPC ile paylaşılan
modüller. Maliyet toplam bayt cinsinden `O(N)` (özet) + komut sayısı
cinsinden `O(M)` olup yükleme sırasında bir kez ödenir. Yürütme her
işleneni etkin işleve göre denetler.

### Kodlama katmanı savunmaları {#encoding-layer-defenses}

Yukarıdaki dört geçişli doğrulanmış yükleme önceden kodu çözülmüş
baytlar üzerinde çalışır. Diğer savunmalar bir katman aşağıda —
doğrudan bayt kod çözücü ve arşiv okuyucunun kendisinde — yer alır:

#### Tam genişlikte değişken uzunluklu tamsayılar {#full-width-variable-length-integers}

İşaretsiz bir VBC tamsayısı en fazla on bayt kullanır. İlk dokuz
baytın her biri yedi yük biti katkıda bulunur. Onuncu bayt mevcutsa,
yalnızca `0x00` ve `0x01` değerleri geçerlidir. Daha büyük bir yük 64
biti aşar ve bir devam biti on birinci baytı gerektirir. Dokuz adet
`0xff` baytını izleyen `0x01` baytı `u64::MAX` değerini kodlar. Komut
ZigZag işaretli tamsayı gerektirdiğinde aynı baytlar `i64::MIN`
değerini kodlar.

Arşiv ve yorumlayıcı bu genişlik kuralını uygular. Kısa değerler hâlâ
daha uzun kodlamalara sahip olabilir (örneğin hem `00` hem de `80 00`
sıfır olarak çözülür). Benzersiz bir bayt temsiline gereksinim duyan
sistemler kodlayıcının en kısa biçimini kullanmalıdır.

#### Düşmanca boyut tahsis korumaları {#hostile-size-allocation-guards}

Bayt kodu işlenenlerinden bir tahsis `Layout` oluşturan yorumlayıcı
dağıtım işleyicileri (`ffi_extended.rs` içindeki `CbgrAlloc`; `gpu.rs`
içindeki `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free`),
`isize::MAX` yakınındaki düşmanca boyutları paniklemeden veya sessizce
daha küçük bir yerleşime düşürmeden ele alır:

- **Tahsis yolları** yerleşim hatasında boş (null) işaretçi döndürür
  (standart tahsis hatası sözleşmesi).
- **Serbest bırakma yolları** uyuşmayan bir yerleşimle `dealloc`
  çağırmayı reddeder ve yerleşim yeniden oluşturma başarısız olursa
  güvenli biçimde geri çekilir.

#### Arşiv bellek büyütme sınırları {#archive-memory-amplification-bounds}

Diskteki derlenmiş bir `.vbca` arşivi modül girdilerinden oluşan bir
dizindir; başlık `module_count` taşır ve her dizin girdisi
`name_len`, `dep_count` ve `data_size` bildirir. Sınırlar olmadan,
saldırgan tarafından kontrol edilen bu boyutlar 32 baytlık düşmanca
bir başlığı daha yük okunmadan çok terabaytlık bir tahsis isteğine
dönüştürebilir.

[`verum cog precompile`](/tr/docs/reference/cli-commands#verum-cog-precompile)
derlenmiş `.vbca` arşivleri üretir.
[`verum package publish`](/tr/docs/tooling/cog-packages#source-archive)
ise ayrı bir yayımlama biçimi kullanarak sıkıştırılmış kaynak
tarball'ları gönderir.

Seriden çıkarıcı (deserializer) **herhangi bir tahsisten önce**
mimari üst sınırları zorunlu kılar (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — `u32::MAX` iddia eden bir
  başlık dahil bu modül sayısını aşan arşivler başlık kapısında
  reddedilir.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — modül adları noktalı
  yollardır; 16 KB yaklaşık 1 000 bölüm tutar.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — makul olmayan modül başına
  bağımlılık sayılarını reddeder.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 1 GB üzerindeki tek modül
  bayt kodu reddedilir.

Her ret hatası anında önceliklendirme için ihlal eden alanı adlandırır.

#### Modül tablosu bellek büyütme sınırları {#module-table-memory-amplification-bounds}

Modül başına seriden çıkarıcı aynı savunma sınıfını bir katman
aşağıda zorunlu kılar (`crates/verum_vbc/src/deserialize.rs`): bir
modül başlığı dört `*_count` alanı bildirir — `type_table_count`,
`function_table_count`, `constant_pool_count` ve
`specialization_table_count` — ve herhangi bir tablo tamponu tahsis
edilmeden önce her biri **`1 048 576`** (`MAX_*_ENTRIES = 1 << 20`)
ile sınırlandırılır. İhlaller türlendirilmiş bir
`TableTooLarge { field, count, max }` hatası döndürür.

#### Tanımlayıcı düzeyi bellek büyütme sınırları {#descriptor-level-memory-amplification-bounds}

Her tür, işlev ve özelleştirme tanımlayıcısı, herhangi bir
tanımlayıcı başına koleksiyon tahsis edilmeden önce sınırlandırılan
varint kodlu sayımlar taşır:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — ön uç özyineleme
  sınırıyla eşleşir.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

İç içe parametre başına, varyant başına ve tür referansı başına
sayımlar daha sıkı sınırlar taşır:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — bir tür parametresi
  üzerindeki protokol sınırları (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — varyant başına
  yapı alanları (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — jenerik örnekleme
  üyesi sayısı (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — işlev türü imza
  parametre sayısı.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — işlev türü bağlam
  listesi (`using [Logger, Database, …]`).

#### Bayt kodu bölümü sınırları {#bytecode-section-bounds}

Sıkıştırılmış bayt kodu bölümleri sıkıştırma açma tahsisinden önce
`uncompressed_size` değerini sınırlar:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — sıkıştırma açma
  tamponlarını ayırmadan önce şişirilmiş uzunluk başlıklarını
  reddeder.

Sıfır boyutlu bayt kodu bölümleri girişte reddedilir ve bölüm konum
aritmetiği baştan sona denetimli toplama kullanır.

### Uygulama yüzeyi (Rust) {#implementation-surface-rust}

Güven sınırı `verum_vbc` sandığı üzerinde esnek/doğrulanmış çiftleri
(`deserialize_module` / `deserialize_module_validated` ve
`Interpreter::try_new` / `try_new_validated`) olarak sunulurken,
`VbcArchive::load_module` koşulsuz olarak
`deserialize_archive_member_validated` işlevini çağırır. Doğrulama başarısızlığı `reason` alanının
oluşturulmuş kusur listesini taşıdığı
`InterpreterError::ValidationFailed { module_name, reason }` olarak
yüzeye çıkar.

### Kod üretimi zamanı doğrulaması {#codegen-time-validation}

Yükleme zamanı doğrulamasına ek olarak, kod üretim hattı yeni
oluşturulan her modülü çağırana döndürmeden önce aynı yapısal
doğrulayıcıyı çalıştırır. Kapı `CodegenConfig.validate` alanıdır ve
üretim derlemelerinin her zaman bu güvenlik ağına sahip olması için
varsayılan değeri `true` olarak ayarlanmıştır:

| Alan | Varsayılan | Ne yapar |
|------|------------|----------|
| `validate` | `true` | `build_module()` biriken kod üretimi durumundan son `VbcModule` modülünü oluşturduktan sonra, `finalize_module` `validate::validate_module(&module)` (katı kip) çağrısı yapar. Doğrulayıcı hataları mesajın içine gömülü modül adı ve altta yatan tanılama ile `CodegenError::internal` olarak yüzeye çıkar. |

`config.validate = false` üzerinden yalnızca çağıran yukarı akışta
zaten doğrulama yapmışsa kapatın (örneğin önceden doğrulanmış bir
modülü yeniden kullanan artımlı bir yeniden derleme). Doğrulayıcı
`O(module-size)` karmaşıklığında çalışır.

## Yorumlayıcı {#interpreter}

Bayt kodu yorumlayıcısı (`verum_vbc::interpreter`),
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` altında
**89 işleyici dosyasına** bölünmüş bir tablo (`mod.rs` dahil 75 üst düzey
dosya ve ayrıca `arith_extended/`, `extended/`, `memory_collections/`,
`scalar_leaf/` ile `scalar_run/` dizinlerine dağılmış 14 iç içe dosya)
aracılığıyla aileye göre gruplanmış dağıtım yapar:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / katman
  denetimleri ve `CbgrExtended` (`0x78`).
- `cubical.rs` — `0xDE` alt işlemleri (AOT kod üretiminde silinir;
  yorumlayıcıda / REPL'de doğrudan yürütülür).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — `0xF0–0xF3` zamanlama, işletim sistemi/çalışma
  zamanı, Mach VM ve eşzamanlılık alt işlem kodları.
- `tensor_extended.rs` — `0xFC` birleşik tensör alt işlem kodları
  (`TensorSubOpcode` ve `TensorExtSubOpcode`).
- `ml_extended.rs` — `0xFD` ML alt işlem kodları.
- `gpu.rs` — `0xF8–0xFB` GPU dağıtımı (yorumlayıcıda bir CPU
  simülatörü üzerinden yürütülür).
- `method_dispatch.rs` + `object_dispatch.rs` — protokol ve nesne
  yöntemi çözümlemesi.
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF`
  yapılandırılmış eşzamanlılık.
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` yetki ve bağlam
  yığını.
- `meta.rs` — `0xB8–0xBB` derleme zamanı yansıması (reflection) ve
  alıntılama (quoting).
- Kalan aile başına işleyiciler tamsayı/kayan nokta/jenerik
  aritmetiği, bit düzeyinde işlemleri, karşılaştırmaları, kontrol
  akışını, çağrıları, türlü kopyalama/tutmayı (retain), koleksiyonları
  (`list_storage.rs`, `deque_storage.rs`, `text_storage.rs`),
  yineleyicileri, üreteçleri, istisnaları, dosya/ağ/süreç/stdio/ortam/yol
  çalışma zamanı köprülerini ve SIMD'yi kapsar.

Yürütme durumu `interpreter::state` içinde yaşar — bir yazmaç dosyası,
bir çağrı yığını, CBGR yığını ve bağlam yığını.

## AOT indirgemesi {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` VBC'yi gezer ve eşdeğer LLVM IR
üretir. Katman farkındalıklı CBGR indirgemesi, referansın işlem
koduna (`Ref` karşısında `RefChecked` karşısında `RefUnsafe`) bağlı
olarak `verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`)
değerlerini `RefTier` (`Tier0` / `Tier1` / `Tier2`) katmanlarına
eşler. Kübik işlem kodları birim / doğrudan geçiş (kanıt silme)
işlemlerine indirgenir.

Dizi çağrı bağlamaları, fiziksel depolama belirlenene kadar jenerik
eleman erişimini korur. LLVM indirgemesi bu depolamayı bildirilen
dizi biçiminden veya kaynak gövde bayrağından değil, seçilen
yürütülebilir üreticiden türetir. Sınırlı analizi, liste ve
paketlenmiş sonuçları ayırt eder ve desteklenmeyen parametre veya
kontrol akışı durumlarını reddeder; bkz.
[dizi çağrı sonuçlarının depolanması](/tr/docs/architecture/codegen#storage-of-array-call-results).

## GPU indirgemesi {#gpu-lowering}

`@device(gpu)` işlevleri LLVM yerine `verum_codegen::mlir` üzerinden
yönlendirilir — `BatchMatmul`, `Conv` ve `FlashAttention` gibi
`TensorExtended` (`0xFC`) işlemleri `verum.tensor` → `linalg` → `gpu`
lehçesi → PTX / HSACO / SPIR-V / Metal yolundan indirgenir. Bkz.
**[kod üretimi → MLIR arka ucu](/tr/docs/architecture/codegen#mlir-backend)**.

## Kanıt taşıyan kod {#proof-carrying-code}

`@verify(certified)` ayarlandığında, VBC kanıt sertifikaları içerir:

```
certificate:
  obligation:   SMT yükümlülük özeti
  proof_term:   serileştirilmiş kanıt (boyut değişir)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    derleme kimliği
```

Alt akış tüketicileri sertifikaya güvenip doğrulamayı atlayabilir,
kanıtı `verum_proof` aracılığıyla çevrimdışı olarak yeniden
denetleyebilir veya yeni bir çözücü çalıştırmasıyla yeniden
doğrulayabilir.

## İnceleme {#inspection}

Derlemenin bir parçası olarak insan tarafından okunabilir bir VBC
dökümü oluşturun:

```bash
verum build --emit-vbc
```

Döküm, girdi dosyasının yanına `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`) olarak yazılır. Aşama başına döküm
için `--timings` ekleyin.

## Ayrıca bkz. {#see-also}

- **[Derleme hattı](/tr/docs/architecture/compilation-pipeline)**
  — VBC, Aşama 5'te üretilir.
- **[Kod üretimi](/tr/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)**
  — Katman 0 yorumlaması ile Katman 1 AOT karşılaştırması.
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — ayrıntılı olarak 0x70–0x77 (ve türlü ref 0x7A–0x7D) işlem kodları.
