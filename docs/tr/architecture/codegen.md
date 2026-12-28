---
sidebar_position: 6
title: "Kod Üretimi"
description: "Verum belgeleri: Kod Üretimi."
locale: "tr"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/tr/docs/architecture/codegen"
---

# Kod Üretimi {#code-generation}

`verum_codegen`, VBC (Verum bayt kodu) bayt kodunu iki AOT arka ucu
aracılığıyla yerel makine koduna çevirir: önceden CPU derlemesi
(Katman 1) için **LLVM** ve GPU yolu (`@device(gpu)` işlevleri ve tensör
çekirdekleri) için **MLIR**. Verum'un iki **üretim yürütme katmanı**
Katman 0 VBC yorumlayıcısı ve Katman 1 AOT ile derlenmiş yerel ikili
dosyalardır. Deneysel JIT kipleri (LLVM `ExecutionEngine` aracılığıyla
`CompilationMode::Jit` ve MLIR `ExecutionEngine` aracılığıyla
`CompilationMode::MlirJit`) üretim yürütülebilir dosyaları dağıtmak için
değil, etkileşimli geliştirme ve sıcak yeniden yükleme (hot-reload)
için bulunur.

## Hızlı başlangıç {#quick-start}

Katman 0 yorumlayıcısı ve Katman 1 LLVM arka ucu üzerinden VBC'den özdeş biçimde alçaltılan saf bir sayısal döngüyü çalıştırın:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM arka ucu {#llvm-backend}

`verum_codegen::llvm` içinde yer alır. İlgi alanlarına göre
düzenlenmiştir: yönerge alçaltması (`instruction.rs` ve `instruction/`),
VBC çevirisi (`vbc_lowering.rs`), üretim sahipliğinde yerleşik bağlamalar
(`native_intrinsic.rs`), çalışma zamanı IR yardımcıları (`runtime.rs`),
FFI sıçrama köprüleri (trampolines) (`ffi.rs`), tensör / SIMD yerleşik
eşlemesi (`tensor_ir.rs`, `simd.rs`), platforma özgü IR
(`platform_ir.rs`), sistem çağrısı kayıt defteri
(`syscall_registry.rs`) ve hedef üçlüsü geçidi (`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` VBC işlevlerini dolaşır ve LLVM IR üretir:

- **Değerler** SSA yazmaçlarına dönüşür.
- **Denetim akışı** LLVM temel bloklarına + `br` / `br-cond`
  yönergelerine eşlenir.
- **İşlev çağrıları** `call` / `invoke` yönergelerine eşlenir (ikincisi
  istisna yayan bağlamlar içindir).
- **CBGR denetimleri** `[ptr - 24]` adresindeki `header.generation`
  değerine karşı bir yükleme-karşılaştırma-dallanma dizisine alçaltılır,
  ardından LLVM geçişleri tarafından eniyilenir.
- **Kübik işlem kodları** kimlik / etkisiz işlem (noop) olarak
  alçaltılır (kanıt silme — proof erasure).

### VBC yerleşik alçaltması ve LLVM `.ll` modülleri {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum tüm yürütme katmanlarında katı bir kaynak sınırı uygular: Verum
dil veya standart kütüphane ilkellerini **hiçbir proje yapımı C/C++
ara katmanı (shim) veya derlenmiş C ara katmanı** gerçeklemez.

- VBC yerleşik kayıt defteri (`crates/verum_vbc/src/intrinsics/`) her
  ilkelin kurallı kimliğinin sahibidir.
- Katman 0 yorumlayıcısı her ilkeli doğrudan VBC dağıtım işleyicisi
  aracılığıyla yürütür.
- Katman 1 LLVM arka ucu her VBC işlemini doğrudan hedef yönergelere,
  programatik olarak oluşturulmuş LLVM IR'ye veya gömülü LLVM IR
  (`.ll`) yerleşik modüllerine alçaltır.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`), her kurallı yerleşik kimliği
  üretilen yerel gövdesine bağlarken tam LLVM işlev ABI eşleşmesini ve
  tek sahip benzersizliğini zorunlu kılar.

El yazımı IR'den yararlanan karmaşık düşük düzeyli çalışma zamanı
yordamları `crates/verum_codegen/src/llvm/` altında gömülü LLVM IR
modülleri olarak bulunur ve doğrudan alçaltma modülüne bağlanır:

| LLVM `.ll` modülü | Amaç | Yükleyici modül |
|-------------------|------|-----------------|
| `context_slots.ll` | VBC çalışma zamanı bağlam yuvası araması ve çerçeve bağlamaları | `platform_ir.rs` |
| `float_math.ll` | Kayan noktalı matematik yerleşikleri | `instruction/float_math.rs` |
| `x25519.ll` | X25519 eliptik eğri skaler aritmetiği | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux çekirdeği sinyal izleme işleyici tutkalı (doğrudan sistem çağrıları, atomik sayaç) | `linux_signal.rs` |
| `static_initialization.ll` | Modül statikleri için tek seferlik başlatma koordinasyonu | `static_initialization.rs` |
| `recording_guards.ll` | Otomatik türev (autodiff) gradyan kayıt koruyucuları | `recording_guards.rs` |
| `dense_hessian.ll` | Yoğun Hessian otomatik türev yardımcıları | `dense_hessian.rs` |
| `reverse_tape.ll` | Skaler ters-kip otomatik türev şerit kaydı ve VJP yeniden oynatması | `dense_hessian.rs` |

Yerleşik dağıtım yetkisi, döndürülen referans taşıyıcı kuralları ve FFI
bayt tamponu sözleşmelerinin tamamı için bkz.
**[Yerleşik ve ABI sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts)**.

### Hedef üçlüsü geçidi (çapraz derleme sözleşmesi) {#target-triple-gating-cross-compilation-contract}

LLVM IR üretimindeki platforma bağlı her karar — sistem çağrısı
numaraları, `sockaddr` yerleşimi, errno işlev adları, soket seçeneği
sabitleri, yerel futex alçaltması ve yığın işaretçisi makuliyet tabanları
— derleme konağının `#[cfg(target_os = "...")]` yönergelerini **asla**
değil, `module.get_triple()` (**hedef** üçlüsü) değerini okur. Konak
`cfg` geçitleri `verum_codegen` derlendiği anda bağlanır ve çapraz
derlemeleri sessizce yanlış derler (örneğin bir Linux ikili dosyasına
Darwin `libSystem` çağrıları veya bir macOS ikili dosyasına Linux
`syscall` yönergeleri üretir).

Kurallı inceleme API'si `crates/verum_codegen/src/llvm/target_triple.rs`
içinde yer alır:

- **LLVM modülü yüklemleri** (`module.get_triple()` okur):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` ve `heap_floor`.
- **Ham üçlü dizesi yüklemleri** (modül öncesi bağlayıcı ve sürücü
  yapılandırması için): `triple_str_is_linux`, `triple_str_is_darwin`,
  `triple_str_is_windows`, `triple_str_is_freebsd`, `triple_str_is_bsd`
  ve `triple_str_os_family`.

### Dizi çağrı sonuçlarının depolanması {#storage-of-array-call-results}

Sabit boyutlu bir `[T; N]` sonuç türü, eleman türünü ve uzunluğunu
belirtir. Döndürülen değer, seçilen üreticiye bağlı olarak liste
depolaması veya paketlenmiş sayısal depolama kullanabilir. Hem çıkarımlı
hem de açıkça türlenmiş çağrı bağlamaları bu ayrımı korur: imza tek
başına paketlenmiş bir yükleme seçmez veya sonucu bitişik bir tampona
kopyalamaz.

Yerel alçaltma, çağrı için seçilen son yürütülebilir gövdeyi inceler.
Desteklenen düz hat ayırmalarını ve değer taşımalarını döndürülen
yazmaca kadar izleyebilir; iki işlev özdeş dizi imzalarına sahip olsa
bile liste ve paketlenmiş sonuçları birbirinden ayırt eder. Dizinleme,
dizinli atama ve uzunluk aynı depolama kanıtını kullanır. Bir bildirimin
kaynak-gövde bayrağı fiziksel sonuç yerleşimini değil, gövde varlığını
belirler.

Bu analiz muhafazakârdır. Bilinmeyen üreticiler, başka bir çağrıdan
iletilen sonuçlar, karma dönüş yolları ve seçilen gövdenin belirsiz
sahipliği depolama kanıtı sağlamaz. Dallanmalar ve döngüler dâhil
desteklenmeyen denetim akışına ve genel eleman veya uzunluk erişimine
sahip bir işlevdeki paketlenmiş ya da bilinmeyen dizi sonuçları yerel
derlemenin başarısız olmasına yol açar. Sabit dizi parametresini
(birine referans dâhil) genel eleman veya uzunluk erişimiyle birleştiren
bir işlev de argüman depolaması kesinleşene kadar reddedilir. Bu
retler `Unproven native array storage` hatasını bildirir; başarılı bir
sıfır-sonuç taslağıyla (stub) değiştirilemezler.

Gerçekleme `crates/verum_vbc/src/codegen/statements.rs` ve
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`
içinde yer alır. Kaynak ve çözülmüş bayt kodu denetimleri; hem liste hem
de paketlenmiş üreticiler için dizinleme, değiştirme ve uzunluk dâhil
çıkarımlı ve açık `Byte`, `UInt32` ve `Float` sonuç bağlamalarını
kapsar. Olağan yorumlayıcı denetimleri ayrıca
[bayt sırası (endian) dönüşümünü](/tr/docs/stdlib/intrinsics#byte-conversion-limitations)
ve bir [SHA-256 bilinen yanıt girdisini](/tr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
kapsar. Bu sonuçlar genel çağrı sınırı dönüşümlerini veya dağıtılmış
bir AOT yürütülebilir dosyasını doğrulamaz. Paketlenmiş bir diziyi
büyütülebilir bir liste olarak döndürmek,
[kendi sınırlarına sahip ayrı bir dönüşüm](/tr/docs/language/types#returning-an-array-as-a-list)
olmaya devam eder.

### Çalışma zamanı desteği {#runtime-support}

`runtime.rs` şunları üretir:
- CBGR yardımcı işlevleri (hızlı yol satır içi açık kodlanır; yavaş yol
  aynı modülde IR yardımcıları olarak üretilir).
- `Heap.new(value)` yığın ayırıcısını kullanır. İşletim sistemi ayırma
  yardımcıları `verum_os_alloc` ve `verum_os_free` işlevleridir. Her
  ikisi de `platform_ir.rs` tarafından Unix üzerinde `mmap` / `munmap`,
  Windows üzerinde `VirtualAlloc` / `VirtualFree` karşısında üretilir.
  Bu yardımcılar ayırıcının işletim sistemi sınırını gerçekler; tüm
  yürütülebilir dosyanın bağımlılık kümesini belirlemez — bkz.
  **[libc'siz mimari](/tr/docs/architecture/no-libc-architecture)**.
- Bağlam yığını ilkelleri (itme, çıkarma, arama).
- Panik ve yığın çözme (unwind) mekanizması.

### FFI sıçrama köprüleri {#ffi-trampolines}

`ffi.rs`, `extern "C"` işlevleri için sıçrama köprüleri (trampolines)
üretir:
- Argüman düzenleme (Verum türleri ↔ C türleri).
- Dönüş değeri işleme.
- İstisna dönüşümü (C errno / dönüş kodları → Verum `Result`).
- Dışarı giden işaretçilerin CBGR koruması (`&unsafe T` olarak sarılır).

### Tensör ve SIMD {#tensor-and-simd}

`tensor_ir.rs` ve `simd.rs`, tensör ve SIMD işlem kodlarını LLVM IR ve
platform yerleşiklerine eşler — x86_64 üzerinde SSE / AVX / AVX-512,
aarch64 üzerinde NEON ve diğer hedeflerde skaler geri dönüşler. Kaynaşık
hedef biçimine sahip tensör işlemleri (flash attention, layer norm, RMS
norm, …) en alta kadar tek bir VBC işlemi olarak kalır; böylece ilkel
döngülerden yeniden kurulmak yerine hedef yerleşikleri doğrudan
üretilebilir.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs`, `@kernel` işlevleri için Metal gölgelendirme dili IR'si
üretir.

### Satır içi assembly {#inline-assembly}

`asm.rs`, Verum'un `@asm(...)` özniteliğini ve satır içi assembly
çağrılarını çekirdekler ve sürücüler için `@cfg(target_arch = ...)` ve
`@llvm_only(...)` ile eşleştirilmiş hedefe özgü yönerge şablonlarıyla
doğrudan LLVM satır içi assembly'sine alçaltır:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Bellek eşlemeli G/Ç (MMIO) için bit alanı yerleşimi, `mmio.rs` ve
`interrupt.rs` ile eşleştirilmiş `bitfield.rs` tarafından yönetilir.

## MLIR arka ucu {#mlir-backend}

`verum_codegen::mlir` içinde yer alır. GPU yolunu (`@device(gpu)`
işlevleri ve tensör çekirdekleri) yönetir. CPU AOT işini LLVM arka ucu
üstlenir; MLIR GPU hedef ailesinin sahibidir.

Üretim AOT derlemelerinde (`verum build`) MLIR kesinlikle önceden
çalışır — GPU çekirdekleri hedef IR'lerine (PTX, HSACO, SPIR-V veya
Metal AIR) derlenir ve son yürütülebilir dosyaya gömülür. Çalışma
zamanı bir çekirdeği kimliğine göre arar ve MLIR'yi çağırmadan başlatır.

### Diyalekt yığını {#dialect-stack}

VBC sabit bir diyalekt merdiveni üzerinden aşamalı olarak alçaltılır:

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU işlem kodları"]]
    VT["verum.tensor<br/><i>özel · Verum semantiğini korur</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

`passes/` içindeki geçişler her alçaltma adımını sürer. Standart
diyalektler (`arith`, `cf`, `math`, `memref`) tesisatı yönetir;
`verum.tensor` yüksek düzeyli şekil bilgisini, `linalg` diyalektine
düşmeden önce kaynaştırma (fusion) geçişlerinin çalışabilmesine yetecek
kadar uzun süre canlı tutar.

### VBC → diyalekt eşlemesi (seçilmiş) {#vbc-dialect-mapping-selected}

Tüm tensör işlemleri birincil `TensorExtended` (`0xFC`) işlem kodu
üzerinden akar ve `crates/verum_vbc/src/instruction.rs` içinde
tanımlanan ikinci baytlık bir `TensorSubOpcode` üzerine dağıtılır.
`TensorExtSubOpcode` içindeki taşma işlemleri, uzunluk ön ekli bir
zarf içinde ayrılmış kaçış baytı `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF`
kullanır (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`,
aşağıda `0xFC 0xFF <ext_sub_op>` işlem kodu ön ekiyle gösterilmiştir):

| VBC alt işlem kodu (`TensorExtended`, `0xFC`) | Kodlama | `verum.tensor` / MLIR işlemi | Hedef alçaltma |
|-----------------------------------------------|---------|------------------------------|----------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | örtük GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | toplu MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | hedefe özgü daraltma (contraction) |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | çevrimiçi softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | özel | kaynaşık çekirdek |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | özel | kaynaşık çekirdek |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | özel | kaynaşık çekirdek |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | üretici yerleşiği |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`),
hedefe kadar tek bir `verum.tensor.flash_attention` işlemi olarak kalır
— alçaltma, örüntüyü `linalg` üzerinden yeniden kurmak yerine doğrudan
üretici yerleşiklerini üretir.

### GPU hedefleri {#gpu-targets}

Dört arka uç MLIR boru hattını paylaşır. Kurallı eşleme
`crates/verum_codegen/src/mlir/vbc_lowering.rs` içindeki `GpuTarget`
numaralandırmasıdır — aşağıdaki her satır bu numaralandırmanın
`target_triple()` / `dialect()` / `memory_space()` erişimcilerinin
doğrudan bir izdüşümüdür:

| Hedef | MLIR hedef üçlüsü         | Birincil diyalekt | memref bellek alanı |
|-------|---------------------------|-------------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (aygıt geneli)    |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1 (aygıt geneli)    |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (konak paylaşımlı)|
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (konak paylaşımlı)|

`GpuTarget` yüzeyinde iki doğal ayrım vardır:

* **Aygıt-genel bellek** (`memory_space == 1`): CUDA + ROCm. Bu hedefler
  ayrı bir aygıt adres alanı taşır; memref öznitelikleri ayırmaları
  aygıt genel belleğine sabitler.
* **Konak paylaşımlı bellek** (`memory_space == 0`): Vulkan + Metal.
  Adres alanı 0 varsayılandır; konak paylaşımlı model, CPU ve GPU'nun
  açık bir kopyalamaya gerek kalmadan aynı ayırmaya erişmesine olanak
  tanır. Bu eksendeki yanlış bir sınıflandırma memref özniteliklerini
  sessizce yanlış derler — `crates/verum_codegen/src/mlir/vbc_lowering.rs`
  içindeki `meta_pin_gpu_target_round_trip_unique_and_classification`
  testiyle sabitlenmiştir.

Matmul karo (tile) boyutları her hedef için statik olarak bildirilmek
yerine algılanan aygıt yeteneğine göre MLIR GPU alçaltması sırasında
seçilir — sayılar CUDA SM sürümüne, ROCm CDNA varyantına, Vulkan
sürücüsüne ve Metal GPU ailesine göre değişir ve hedef başına tek
satırlık bir tablo olarak listelenemez.

### AOT derlemesi {#aot-compilation}

`aot/` tam geçiş boru hattını çalıştırır ve LLVM tarafından üretilen
konak koduyla birlikte bağlanan bir nesne dosyası üretir. Bir Verum
üretim ikili dosyasındaki her GPU çekirdeği bu şekilde — çalışma
zamanında değil, `verum build` sırasında — üretilir. Çıktı, yürütülebilir
dosyaya gömülen ve çalışma zamanı tarafından ilk çekirdek başlatmada
yüklenen hedefe özgü bir ikili dosyadır (PTX, HSACO, SPIR-V veya Metal
AIR).

### Önbellekleme {#caching}

Derlenen çekirdek ikili dosyaları `(vbc_fingerprint, target, opt_level)`
anahtarıyla önbelleğe alınır; böylece artımlı bir yeniden derleme
yalnızca VBC'si gerçekten değişen çekirdeklere dokunur. İlk derleme
çekirdek derleme maliyeti program çalıştırma başına değil, düzenleme
başına bir kez ödenir.

### JIT neden bir üretim yürütme katmanı değildir {#why-jit-is-not-a-production-execution-tier}

Verum'un iki **üretim** yürütme katmanı Katman 0 VBC yorumlayıcısı ve
Katman 1 AOT ile derlenmiş yerel ikili dosyadır. Derleyicide deneysel
JIT kipleri mevcuttur — LLVM'in `ExecutionEngine` motorunu kullanan
`CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) ve
MLIR'nin `ExecutionEngine` motorunu kullanan `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) — ve bunlar üretim kodu
dağıtmak için *değil*, etkileşimli sıcak yeniden yükleme ve artımlı
geliştirme için tasarlanmıştır.

JIT'i üretim katman listesinin dışında tutma gerekçesi:

* Katman 0 yorumlayıcısı zaten milisaniyeler içinde başlar ve tam VBC
  yönerge kümesini (kübik, HoTT ve otomatik türev işlem kodları dâhil)
  yönetir.
* Katman 1 AOT yolu tam LLVM eniyilemesi ve sıfır ısınma gecikmesiyle
  yerel kod üretir.
* JIT'i üçüncü bir üretim katmanına yükseltmek, mevcut iki katmanın
  zaten karşılamadığı bir üretim iş yüküne hizmet etmeden arka uç
  doğrulama matrisini (yorumlayıcı × JIT × AOT; her biri kendi
  CBGR-katman alçaltmalarıyla) genişletirdi.

Deneysel JIT giriş noktalarına yalnızca `CompilationMode::Jit` veya
`CompilationMode::MlirJit` açıkça seçildiğinde ulaşılabilir; kurallı
`verum run` ve `verum build` akışları sırasıyla Katman 0 yorumlayıcısı
ve Katman 1 AOT arka ucu üzerinden yönlendirilir.

### GPU ikili dosyaları {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs`, GPU alçaltma boru hattı
tarafından üretilen `gpu.binary` ve `#gpu.object` öznitelikleri üzerinde
MLIR inceleme ve doğrulama yardımcıları (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) sunarak yerel bağlama öncesinde
dışarı çıkarılmış (outlined) aygıt modüllerini denetler.

## Otomatik türev (autodiff) alçaltması {#autodiff-lowering}

Otomatik türev alma ayrı derleyici ve yorumlayıcı yollarına sahiptir.
Derleyicinin [`@differentiable` evresi](/tr/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
kaynak AST'den türev bildirimleri oluşturur. Skaler yorumlayıcı kaydı
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)
içinde gerçeklenir; burada yürütülen aritmetik bir gradyan bandına
(gradient tape) işlemler ekler.

Seçili sayısal kaynak yöntemleri olağan yorumlayıcı çağrılarını
kullanır ve [desteklenen skaler alıcı ve argüman yolları](/tr/docs/stdlib/math#scalar-gradients-in-the-interpreter)
için gradyan bağlantılarını korur. Bu, MLIR GPU alçaltmasından
ayrıdır. CPU AOT, tensör gradyanları ve GPU çekirdek türev alması kendi
doğrulamalarını gerektirir; skaler yorumlayıcı denetimleri kaynaştırma
(fusion) veya yerel gradyan desteğini doğrulamaz.

## Bağlama {#linking}

`link.rs`, ağaç içi LLD sarmalayıcısını (`verum_llvm_sys::lld`) sürer
ve her platform için **libc'siz** bağlama yapılandırmasını tanımlar.
Gereken üretilen AOT çalışma zamanı sınırları şunlardır:

- **Linux**: `lld` (ELF çeşidi). libc yok, libm yok, libpthread yok —
  çalışma zamanı işlemleri doğrudan sistem çağrılarını kullanmalıdır.
- **macOS**: `lld` (Mach-O çeşidi), Apple'ın desteklenen sistem sınırı
  olan yalnızca `libSystem.B.dylib` kitaplığına bağlanır.
- **Windows**: `lld-link`, yalnızca `ntdll.dll` + `kernel32.dll`
  kitaplıklarına bağlanır — MSVC CRT yok, UCRT yok.
- **FreeBSD**: Doğrudan sistem çağrıları ile `lld` (ELF çeşidi).
- **Çapraz derleme**: Platforma bağlı her kod üretimi kararı konağın
  `#[cfg(target_os)]` yönergesini asla değil, `target_triple.rs`
  aracılığıyla **hedef** üçlüsünü okur — bunun neleri garanti ettiği ve
  nelerin hâlâ açık olduğu için bkz.
  [libc'siz mimari](/tr/docs/architecture/no-libc-architecture). `verum`
  sistem köklerini (sysroot) veya çapraz bağlayıcıları **paketlemez**;
  son bağlama için hedefin ayrı olarak kurulmuş kendi araç zinciri
  gerekir.

Derleyici-sürücü geri dönüşü tam libc'siz yapılandırmayı henüz varsayılan
olarak etkinleştirmez. Üretilen bazı çalışma zamanı işlemleri de libc
çağrılarını korur. Son AOT yürütülebilir dosyasını denetleyin;
`NoLibcConfig` varlığı her bağlamanın uyumlu olduğunun kanıtı değildir.
Konak CLI/yorumlayıcısı kendi ayrı temiz-hedef uyumluluk gereksinimi
altında libc kullanabilir.

LTO seçenekleri:
- `thin` (varsayılan): hızlı, iyi satır içi yerleştirme.
- `full`: daha yavaş, azami modüller arası eniyileme.

Tam kural kümesi ve platforma göre bağlama denetim yordamı (`readelf` /
`otool` / `dumpbin`) için bkz.
**[libc'siz mimari](/tr/docs/architecture/no-libc-architecture)**.

## Hata ayıklama bilgisi {#debug-information}

- Linux / macOS üzerinde **DWARF**.
- Windows üzerinde **PDB**.
- Kaynak düzeyinde hata ayıklama: değişkenler, türler, ifadeler.
- **CBGR başlığı farkındalığı**: hata ayıklayıcılar nesil ve dönemi
  okunaklı biçimde yazdırabilir.

## Yapıt yerleşimi {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (derlenmiş yerel yürütülebilir dosya)
├── release/
│   └── <name>         (eniyilenmiş yerel yürütülebilir dosya)
└── cog-vbca/
    └── <name>.vbca    (`verum cog precompile` ile önceden derlenmiş cog arşivi)
```

Metin biçimli VBC ayrıştırma dökümü (`<input>.vbc.txt`), her derlemede
koşulsuz olarak üretilmek yerine `verum build --emit-vbc` ile isteğe
bağlı olarak açılır. Önceden derlenmiş cog arşivleri (`.vbca`), modüller
arasında yeniden kullanım için VBC bayt kodunu ve üst veriyi paketler.

## Ayrıca bakınız {#see-also}

- **[Yerleşik ve ABI sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC yerleşik dağıtım yetkisi, sıfır-C-ara-katmanlı alçaltma ve ABI
  sözleşmeleri.
- **[VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — kod
  üretiminin girdisi.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** —
  her arka ucun ne zaman çalıştığı.
- **[Libc'siz mimari](/tr/docs/architecture/no-libc-architecture)** —
  AOT işletim sistemi sınırları ve bağlama denetimi.
- **[Dil → FFI](/tr/docs/language/ffi)** — kullanıcıya yönelik FFI
  sınırı.
