---
sidebar_position: 5
title: concurrency
description: "π-kalkülüs süreçleri ve oturum türleri — eşzamanlılığın biçimsel temelleri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/concurrency/{process,session} genelinde geçmektedir; pi-kalkülüs terimleri, serbest adlar, yakalamadan kaçınan yerine koyma, alfa-denklik, Clone/Eq, oturum Protocol ikiliği, uyumluluk ve yapısal eşitlik kapsanmaktadır. Yerel AOT eşdeğerliği ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/tr/docs/stdlib/concurrency"
---

# `core.concurrency` — Süreç cebiri ve oturum türleri {#core-concurrency-process-algebra-session-types}

Eşzamanlı hesaplama için biçimsel modeller: (süreç anlambilimi için)
**π-kalkülüs** ve (yapılandırılmış protokol açıklamaları için) **oturum türleri**.
Her iki modül de derleyicinin `verum_types::pi_calculus` ve
`verum_types::session_types` çekirdeklerinin kullanıcıya bakan yansımasıdır ve
doğrudan Verum içinde eşzamanlı protokolleri modellemeniz ve üzerinde akıl
yürütmeniz için cebirsel veri türleri sunar.

| Dosya | İçeriği |
|---|---|
| `process.vr` | `Process` (π-kalkülüs), akıllı yapıcılar, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (oturum türleri), akıllı yapıcılar, `dual`, `compatible`, `protocols_equal` |

Çalışma zamanı eşzamanlılığı (iş parçacıkları, görevler, kanallar) için
[`async`](/tr/docs/stdlib/async) ve [`sync`](/tr/docs/stdlib/sync) modüllerine bakın.

## Eşzamanlılık modülü seçimi {#choosing-a-concurrency-module}

| Amaç | Modül | Sağladıkları |
|---|---|---|
| Eşzamansız görevler başlatma, yapılandırılmış iptal, kanallar, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, sınırlı/sınırsız kanallar, `select` |
| İşletim sistemi iş parçacığı kilitleri, atomikler, bariyerler, beklemesiz ilkeller | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| π-kalkülüs eşzamanlı süreçlerini modelleme ve karşılaştırma | `core.concurrency.process` | `Process` AST, `free_names`, yakalamadan kaçınan `substitute`, `alpha_eq` |
| İki taraflı iletişim protokollerini belirtme ve doğrulama | `core.concurrency.session` | Oturum `Protocol` AST, `dual`, `compatible`, yapısal `protocols_equal` |

## Hızlı başlangıç {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. π-kalkülüs α-denkliği bağlı kanal yazımlarını yok sayar
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Oturum türü ikiliği tamamlayıcı istemci/sunucu protokollerini doğrular
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-kalkülüs — `process.vr` {#π-calculus-process-vr}

### `Process` terim cebiri {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — etkisiz süreç
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — paralel
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — ad kısıtlama
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — x üzerinden y değerini gönder
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — x üzerinden al, z'ye bağla
    | Replicate { inner: Heap<Process> };                                // !P      — sonsuz çoğaltma
```

`Process`; `PartialEq`, `Eq`, `Clone`, `Display` ve `Debug` protokollerini gerçekler.
`PartialEq` / `Eq` **yapısal (sözdizimsel)** eşitliği denetler: `(νx) P` ve
`(νy) P[x:=y]` `==` altında eşit değildir. α-denkliği için `alpha_eq` kullanın.

### Akıllı yapıcılar {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Serbest adlar, yerine koyma ve α-denklik {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // yakalamadan kaçınan
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // de Bruijn düzeyinde α-denklik
```

- `free_names`, kapsayan bir `Restrict` veya `Recv` bağlayıcısının kapsamı
  dışında geçen her kanal, ileti veya nesne adını toplar.
- `substitute`, `from` için geçen serbest görünümleri `to` ile değiştirir;
  aksi halde `to`'yu yakalayacak herhangi bir bağlayıcıyı (`Restrict` veya
  `Recv`) α-yeniden adlandırır.
- `alpha_eq`, her iki ağacı de Bruijn düzeyleriyle paralel olarak dolaşıp
  bağlı adların tutarlı yeniden adlandırılmasına göre iki süreci karşılaştırır.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // yapısal Eq bağlayıcı yazımlarını birebir karşılaştırır
```

### COMM kuralı {#comm-rule}

Karakteristik π-kalkülüs indirgemesi:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Doğrudan çevrilir: eşleşen kanal adları için
`proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))` terimi
`proc_par(p, substitute(q, "z", "y"))` terimine indirgenir.

---

## Oturum türleri — `session.vr` {#session-types-session-vr}

İletişim protokollerini tür düzeyinde tanımlayın. Bir oturum türü, bir kanal
uç noktasının uymayı taahhüt ettiği bir sözleşmedir.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — T gönder, ardından Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — T al, ardından Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — bir seçim sun
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — bir seçim yap
    | End;                                                    // protokol sonu
```

`Protocol`; `PartialEq`, `Eq`, `Clone`, `Display` ve `Debug` protokollerini gerçekler.

### Akıllı yapıcılar {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### İkilik (Duality) ve uyumluluk {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // ancak ve ancak protocols_equal(dual(a), b) ise uyumludur
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Örnek — oturum açma ve ardından sorgulama protokolü {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// İstemcinin görünümü
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // başarı dalı
                 recv("ErrorCode", end())));       // başarısızlık dalı

// Sunucunun görünümü dual(client) değeridir:
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Derleyicinin `verum_types::session_types` modülü; kilitlenmeleri (deadlock),
unutulan el sıkışmaları ve protokol uyumsuzluklarını statik olarak yakalamak
için bu oturum türü cebirini kullanarak kanal protokollerini çözümler.

---

## Biçimsel modeller neden burada yer alır? {#why-formal-models-live-here}

π-kalkülüs ve oturum türleri çalışma zamanı temel öğeleri değil,
**anlamsal temellerdir**. Verum veri türleri olarak sunulurlar ki şunları
yapabilesiniz:

- Eşzamanlı sistemleri gerçeklemeden önce sembolik olarak **modellemek**.
- Somut bir gerçeklenimin belirtimini iyileştirdiğini **doğrulamak**.
- Farklı eşzamanlılık kalkülüsleri kullanan sistemler arasında (CSP ↔
  π-kalkülüs ↔ aktörler) **çeviri yapmak**.
- Terim cebirini ve standart eş-benzetim (bisimulation) tekniklerini kullanarak
  **özellikler kanıtlamak** (kilitlenmesizlik, kapatma sonrası kanal kullanımı
  olmaması, ilerleme).

## Yaygın örüntüler {#common-patterns}

### Sonlu açılımlı bir istemci-sunucu protokolü {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Bir yankı sunucusunun açılmış sonlu ön eki: Int al, Int geri gönder, tekrarla.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Dallanma: "ya başarılı ol ya da başarısız ol" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` ile `select` farkı:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "diğer tarafa bir seçim sun; hangisini
  seçerse o dalı ben işlerim" (dış seçim).
- **`select(a, b)`** (`S₁ & S₂`) — "dalı ben seçerim; diğer taraf benim
  seçtiğimi işler" (iç seçim).

`dual`, yön tersine çevrimini eşleştirmek için `offer` ↔ `select` ve
`send` ↔ `recv` değişimini yapar ve `dual(dual(p)) == p` olur.

### Doğrusallık denetimi {#linearity-checking}

Oturum türleri **doğrusallığı** kodlar — her kanal tutamacı, devam
protokolüne ilerlemeden önce adım başına tam olarak bir kez kullanılır:

- `End` sonrasında hiçbir kanal kullanılmaz.
- Adımlar kaldığı sürece hiçbir kanal kullanılmadan bırakılmaz.
- Tek bir adım tutamacı üzerinde çift gönderme veya çift alma yapılmaz.

## Çalışma zamanı ile etkileşim {#interaction-with-the-runtime}

Çalışma zamanında oturum türlü kod, olağan kanal işlemlerine — `send`,
`recv` ve `Select`/`Offer` etiketleri üzerinde eşleştirmeye — derlenir. Oturum
türü **silinir**; geriye kalan, olağan bir (`Sender<T>`, `Receiver<T>`)
çiftinin ötesinde ek yükü olmayan tür güvenli bir kanal protokolüdür.

Çalışma zamanı katmanı için [`stdlib/async`](/tr/docs/stdlib/async), günlük
kullanım için ise [cookbook/channels](/tr/docs/cookbook/channels) belgesine
bakın.

## Genişletilmiş biçimler {#extended-forms}

### π-kalkülüs eşleşiklikleri {#π-calculus-congruences}

COMM kuralı çekirdek yapısal indirgemedir; standart yapısal eşleşiklikler
bunu genişletir:

```
P | 0 ≡ P                                (birim eleman)
P | Q ≡ Q | P                            (değişme)
(P | Q) | R ≡ P | (Q | R)                (birleşme)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (kapsam genişletme)
(νx)(νy)P ≡ (νy)(νx)P                    (kısıtlama değişir)
!P ≡ P | !P                              (çoğaltma açılır)
```

Bu eşleşiklikler tanımsaldır. `core.concurrency.process`, terim cebirini,
`free_names`, yakalamadan kaçınan `substitute` ve `alpha_eq` işlevlerini sağlar;
`Process` üzerinde desen eşleştirme yaparak bu temel öğelerin üzerine
indirgeyiciler veya eşleşiklik denetimleri inşa edebilirsiniz.

### İkili (binary) ve çok taraflı (multi-party) oturum türleri {#binary-vs-multi-party-session-types}

`core.concurrency.session`, tek taraflı ikiliğin (`dual`) uyumluluğu
belirlediği **ikili** (iki taraflı) oturum türlerini modeller. Çok taraflı
(N-taraflı) protokoller, küresel bir protokol belirtiminin rol başına yerel
oturum türlerine izdüşürülmesiyle ele alınır.

## Durum {#status}

| Dosya | Durum | Uyumluluk paketi |
|---|---|---|
| `mod.vr` | **partial** | — (şemsiye yeniden dışa aktarmalar) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Çapraz başvurular {#cross-references}

- **[async](/tr/docs/stdlib/async)** — kanalların çalışma zamanı
  gerçeklenimi (`Sender`/`Receiver`).
- **[sync](/tr/docs/stdlib/sync)** — daha alt düzey eşitleme (synchronisation)
  temel öğeleri.
- **[logic](/tr/docs/stdlib/logic)** — doğrusal mantık; oturum türlerini
  destekleyen üstkuram (oturum türleri, Curry–Howard yazışması altında
  doğrusal mantık önermelerine karşılık gelir).
- **[control](/tr/docs/stdlib/control)** — sınırlı devamlılıklar; oturum
  protokollerini kodlamak için kullanılabilir.
- **[cookbook/channels](/tr/docs/cookbook/channels)** — günlük kanal
  kullanımı.
- **[language/async-concurrency](/tr/docs/language/async-concurrency)** —
  çalışma zamanı yüzeyi.
