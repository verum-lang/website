---
sidebar_position: 10
title: Bellek Güvenliği (CBGR)
description: Katman 0, Katman 1 ve Katman 2 referanslarını anlamak için üç farklı yoldan çift yönlü bağlı liste oluşturun.
locale: "tr"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/tr/docs/tutorials/memory-safety"
---

# Eğitim: CBGR ile Bellek Güvenliği {#tutorial-memory-safety-with-cbgr}

CBGR — yetki tabanlı nesil referansları (Capability-Based Generational
References) — Verum'un bellek güvenliği sistemidir. Tek bir sahiplik modeli
(Rust gibi) veya çöp toplayıcı (Go gibi) yerine, CBGR farklı maliyet/güvenlik
dengelerine sahip **üç referans katmanı** sunar.

Bu eğitim küçük bir projeyi adım adım işler: her katman için bir tane olmak
üzere üç farklı biçimde uygulanmış **çift yönlü bağlı liste (DLL)**. Sonunda
her katmanın ne zaman uygun olduğunu ve derleyicinin bunlar arasında otomatik
olarak nasıl yükseltme yaptığını göreceksiniz.

**Süre: 45 dakika.**

**Önkoşullar:** [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
`&T` konusunda temel aşinalık.

## Bir bakışta referans katmanları {#the-reference-tiers-at-a-glance}

| Katman | Sözdizimi | Çalışma zamanı maliyeti | Değişmezi sağlayan |
|--------|-----------|-------------------------|--------------------|
| 0 | `&T` | < 15 ns tasarım hedefi | CBGR nesil sayacı |
| 1 | `&checked T` | 0 ns | Derleyici kaçış analizi (escape analysis) |
| 2 | `&unsafe T` | 0 ns | `// SAFETY: …` ile siz |

Normatif başvuru belgesi için [language/references](/tr/docs/language/references)
sayfasına bakın.

## Adım 1 — Projeyi kurma {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

`src/lib.vr` dosyasını oluşturun:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // katman 0 — baştan sona yalın &T
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Çift yönlü bağlı bir listede düğüm başına *iki* bağlantı bulunur (ileri ve
geri) — tek sahipli işaretçi grafiklerinin hantal kaldığı klasik bir
örnektir. Düğümleri dizin bağlantılarıyla destekleyici bir `List<Node<T>>`
içinde saklamak sahipliği tekil ve belirsizlikten uzak tutarken, her
dolaşma işlemi yalın Katman 0 `&Node<T>` ve `&T` referansları üretir.

## Adım 2 — Katman 0: yönetilen DLL {#step-2-tier-0-the-managed-dll}

Varsayılan `DllT0` türünü `src/t0.vr` içinde uygulayın:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Projenin derlenip çalışması için modülleri `src/main.vr` içinde birbirine
bağlayın:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Çalıştırın:

```bash
$ verum run
len = 3, sum = 60
```

`node_iter` içindeki her `&self` ve her `&Node<T>` bir **Katman 0
referansıdır** — CBGR nesil ve dönem (epoch) denetimiyle korunur (< 15 ns
tasarım hedefiyle). Bir DLL dolaşması için bu, elle yaşam süresi
ek açıklamaları gerektirmeden sizi serbest bırakma sonrası kullanım
(use-after-free) ve geçersiz kılma hatalarından korur.

### Üretilen kodu denetleme {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Analizin yerel olduğunu kanıtlayabildiği her referans ücretsiz olarak
**Katman 1'e yükseltilir**; Katman 0'da tuttuklarıysa neden yükseltemediği
gerekçesiyle gelir — burada kapsamdan kaçıyorlar. Rapor işlev bazındadır ve
tek bir dosya üzerinde değil bir proje üzerinde çalışır.

## Adım 3 — Katman 1: açık `&checked` {#step-3-tier-1-explicit-checked}

Bazen kaçış analizini (escape analysis) görünür kılmak için Katman 1'i
açıkça bildirmek istersiniz:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>`, derleyicinin kaçış analizinin referansın kapsamından
kaçamayacağını kanıtlamasını gerektirir. Kaçış analizi yerelliği
kanıtlayamazsa derleme bir tanı ile başarısız olur; bir referansın neden
Katman 0'da kaldığını incelemek için `verum analyze --escape` çalıştırın.

## Adım 4 — Katman 2: C-ABI yolu için `&unsafe` ve ham işaretçiler {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

C-ABI uyumlu bir yapıya derlenen bir DLL yerleşimi için ham işaretçilere
(`*mut T`) ve Katman 2 `&unsafe` referanslarına inin:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: `self` üzerinde münhasır erişimle çağrılır; hiçbir harici
    //         işaretçi `self.head` ile takma ad (alias) oluşturmaz; ayrılan
    //         düğümler `Drop` içinde `cbgr_dealloc` ile geri kazanılır.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: Listedeki her düğüm `cbgr_alloc` ile ayrılmış ve
            //         `ptr_write` ile başlatılmıştır; `RawDll` her düğüme
            //         münhasıran sahiptir, dolayısıyla düğümü okuyup çıkarmak
            //         destek bloğunu `cbgr_dealloc` ile serbest bırakmadan
            //         önce `T` yıkıcısını çalıştırır.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Katman 2 `&unsafe T` / `&unsafe mut T` referansları ve ham `*const T` / `*mut T`
işaretçileri çalışma zamanında sıfır CBGR denetimi taşır. Her referans çözme
işlemi bir `unsafe` bloğu veya `unsafe fn` gerektirir ve güvenlik değişmezini
`// SAFETY:` yorumlarıyla belgelersiniz.

Katman 2'yi şu durumlarda kullanın:

- FFI için belirli bir bellek yerleşimine (`@repr(C)`) ihtiyacınız olduğunda.
- CBGR denetiminin *yerine geçmeye çalıştığınız* düşük düzeyli bir veri
  yapısı (ör. kilitsiz bir kuyruk) uyguladığınızda.
- Güvenlik kanıtının sorumluluğunu üstlendiğinizde ve bunu açıkça ifade
  edebildiğinizde.

## Adım 5 — Derleyici ne zaman otomatik yükseltme yapar {#step-5-when-the-compiler-promotes-automatically}

Verum'un CBGR geçişi her `&T` üzerinde kaçış analizi çalıştırır. Referans
kendisini çevreleyen işlevin kapsamından kaçamıyorsa sessizce Katman 1'e
yükseltilir:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // otomatik olarak katman 1
    *r
}                            // r kaçamaz — 0 ns
```

buna karşılık:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // kaçış — ancak ödünç alma değil, taşıma yoluyla
}
```

veya:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // REDDEDİLDİ — &x kaçar, x düşer
}                            // derleyici bunu yakalar
```

Derleyici, yükseltme/ret nedenlerini `verum analyze --escape` aracılığıyla
yazdırır.

## Adım 6 — Derleme ve performans ölçümü {#step-6-build-and-benchmark}

`verum run`, `verum test` ve `verum bench` komutlarının Katman 0, Katman 1
(`sum_t1`) ve Katman 2 (`RawDll`) yapılarını çalıştırması için üç katmanın
tamamını bir birim testi ve performans testiyle birlikte `src/main.vr`
dosyasına bağlayın:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` münhasıran `main` tarafından sahiplenilir; düğümler `Drop` ile geri kazanılır.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Projenin CBGR ilkesini `verum.toml` dosyasında `[runtime]` altında
yapılandırın veya CLI üzerinden `--refs` / `--cbgr` ile geçersiz kılın:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Üç güvenli kipi `verum build` ve `verum bench` ile karşılaştırın:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed`, çalışma zamanı CBGR doğrulamasıyla (< 15 ns denetim tavanı için
  tasarlanmış) her `&T` referansını Katman 0'da tutar.
- `mixed` (varsayılan), kaçmadığı kanıtlanabilen referansları otomatik olarak
  Katman 1'e (`0 ns`) yükseltirken kaçan referansları Katman 0'da bırakır.
- `checked`, kaçış analizinin derleme zamanında her `&T` referansının
  güvenli olduğunu kanıtlamasını gerektirir ve yükseltilemeyen referansları
  reddeder.

## Neler öğrendiniz {#what-you-learned}

- **Katman 0** (`&T`) varsayılandır — çalışma zamanı CBGR nesil/dönem
  doğrulaması (< 15 ns tasarım hedefi), elle yaşam süresi ek açıklamaları
  olmadan genel kod için uygundur.
- **Katman 1** (`&checked T`), kaçış analizi başarılı olduğunda Katman 0'ın
  **derlendiği** biçimdir. Bir işlev imzasının sıfır maliyetli olduğunu
  garanti etmek istediğinizde açık biçimi kullanın.
- **Katman 2** (`&unsafe T`) ve ham işaretçiler (`*const T` / `*mut T`)
  FFI ve kendi güvenlik kanıtının sorumluluğunu taşıyan düşük düzeyli kod
  içindir.
- Derleyicinin **CBGR geçişi**, güvenli olduğu yerlerde yükseltme yapar ve
  sonucu `verum analyze --escape` üzerinden raporlar.
- `[runtime].cbgr_mode` bildirim alanı ve `--refs` / `--cbgr` CLI bayrakları
  her derleme veya performans ölçütü çalıştırması için ilkeyi seçer.

## İleri okuma {#further-reading}

- **[language/memory-model](/tr/docs/language/memory-model)** —
  sahiplik hikâyesi.
- **[language/references](/tr/docs/language/references)** — tam referans
  dilbilgisi ve anlambilimi.
- **[language/cbgr](/tr/docs/language/cbgr)** — CBGR mekanizması.
- **[architecture/cbgr-internals](/tr/docs/architecture/cbgr-internals)** —
  `ThinRef` / `FatRef` yerleşimi, nesil sayacı anlambilimi.
- **[cookbook/references](/tr/docs/cookbook/references)** — görev odaklı
  referans tarifleri.
- **[cookbook/arenas](/tr/docs/cookbook/arenas)** — düğüm başına yığın
  ayırmaya alternatif olarak, parçalı sabitleme büyümesine ve O(1) nesil
  sıfırlamasına sahip bayt artırma arenaları (byte bump arenas).
- **[cookbook/shared-ownership](/tr/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
