---
sidebar_position: 2
title: Pola Elm
description: Model / update / view / subscriptions di Verum, dengan integrasi asinkron penuh.
locale: "id"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/id/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Panduan konseptual untuk arsitektur Model / Command / Subscription pada core.term.app; core-tests/term/app/command berstatus stable dan core-tests/term/app/accessibility berstatus complete, sementara loop event penuh dan prompt masih unverified di INVENTORY.md."
---

# Pola Elm di Verum {#the-elm-pattern-in-verum}

Kerangka kerja TUI Verum dibangun di atas The Elm Architecture (TEA): fungsi
transisi status yang murni, fungsi tampilan yang murni, dan deskripsi tereifikasi
mengenai tindakan runtime berefek samping (perintah) yang harus dijalankan runtime
— berbeda dari properti komputasional waktu-kompilasi milik Verum. TEA bukan sekadar pilihan gaya —
arsitektur inilah yang memungkinkan kerangka kerja memberikan konkurensi
terstruktur, pengujian deterministik, dan pembatalan yang aman secara cuma-cuma.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Papan ketik / Tetikus / Ubah ukuran"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Status baru)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Render]
    end
```

## Mulai cepat {#quick-start}

Jalankan mesin status `update` TEA murni secara langsung di `main()` dan verifikasi nilai `Command` yang dipancarkan:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## Protokol `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

Hanya `update` dan `view` yang wajib. Yang lainnya memiliki bawaan yang masuk akal.

### `init` {#init}

Mengembalikan `Command` pertama untuk dikirim saat startup. Gunakan untuk memuat
status tersimpan, menyiapkan cache, atau mendaftarkan tik penyapa satu kali.

### `update` {#update}

Harus **murni**. Diberi sebuah `Msg`, perbarui `self` dan kembalikan `Command`
yang menjelaskan *apa yang harus dilakukan runtime selanjutnya*. Jangan lakukan I/O
di sini; reifikasikan sebagai `Command.Async(future)` atau `Command.Tick(duration, thunk)`.

### `view` {#view}

Harus **murni** dan **deterministik** terhadap `self`. Dipanggil paling banyak
sekali per bingkai; tidak ada mutasi di luar `Frame` yang diberikan.

### `handle_event` {#handleevent}

Memetakan `Event` tingkat rendah menjadi `Msg` tingkat tinggi. Kembalikan `None`
untuk mengabaikan event. Metode ini juga merupakan tempat untuk menyaring event
yang tidak Anda perlukan — misalnya mengembalikan `None` untuk `Event.Mouse(_)`
ketika aplikasi Anda khusus papan ketik.

### `subscriptions` {#subscriptions}

Secara deklaratif mendeskripsikan sumber pesan yang harus di-poll runtime pada setiap bingkai: pewaktu (`interval`, `every`, `once`) dan adaptor `AppStream<Msg>` kustom (`sub_from_stream`). Loop melacak langganan aktif di dalam antrean `AppPlan` kooperatifnya dan melepaskannya secara otomatis saat keluar.

### `on_quit` {#onquit}

Dipanggil setelah loop event keluar dan sebelum terminal dipulihkan.
Gunakan untuk mengosongkan status ke penyimpanan, mencatat ringkasan akhir, dan sebagainya.

## Perintah — tindakan runtime keluar {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // thunk sinkron
    | Async(Heap<dyn AppFuture<Msg>>)               // future asinkron
    | Batch(List<Command<Msg>>)                     // fan-out paralel
    | Sequence(List<Command<Msg>>)                  // rantai serial
    | Tick(Duration, fn() -> Msg)                   // thunk tertunda
    | Quit;                                         // keluar dari runtime
```

### Pembangun {#builders}

| Pabrik | Contoh |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | menjalankan keduanya secara paralel |
| `sequence([a, b])` | `a` selesai sebelum `b` dimulai |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | satu kali |
| `quit()` | penghentian halus |

### Kombinator {#combinators}

`Command` menyediakan DSL bergaya aplikatif:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // serial
```

`and` menyerap `Noop` dan meratakan `Batch` bersarang; `then` meratakan `Sequence`
bersarang. Keduanya mempertahankan semantik pengurutan.

## Langganan — aliran masuk {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Untuk tik animasi setiap 60 ms, teruskan callback bertipe `fn() -> Msg`
ke `interval(Duration.from_millis(60), on_tick)`.
Untuk menggabungkan jam dan pemantau sistem berkas, teruskan aliran yang dimiliki
pemantau tersebut ke langganan.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Model eksekusi {#execution-model}

Baik `run(model)` maupun `run_async(model)` menggerakkan `run_loop(model)` kooperatif yang sama (`core/term/app/app.vr`). Loop menyemai antrean `List<AppPlan<M.Msg>>` aktif dengan `model.init()` dan `model.subscriptions()`, lalu berulang:

```mermaid
flowchart LR
    R[Render Bingkai] --> S[Jalankan AppPlan<br/>≤64 langkah / plan]
    S --> U[model.update → antrekan AppPlan]
    U --> P[Poll event<br/>anggaran 16ms]
    P --> R
    P --> E[handle_event → update]
    E --> S
```

Setiap `AppPlan` aktif di-poll dengan `noop_context()` hingga 64 langkah per tik (mencegah banjir pesan membuat render kelaparan), dan masukan terminal di-poll dengan anggaran bingkai 16 ms (≈ 60 FPS).

Saat keluar — `Command.Quit`, `Ctrl+C`, EOF masukan, atau galat I/O terminal — runtime:

1. keluar dari loop tik dan berhenti mem-poll simpul `AppPlan` yang aktif;
2. memanggil `model.on_quit()`;
3. memulihkan status terminal (keluar layar alternatif, matikan mode mentah, tampilkan kursor);
4. melepaskan simpul `AppPlan` yang tersisa saat loop kembali dan menyerahkan `IoResult<()>` ke pemanggil.

## Menguji `update` {#testing-update}

Karena `update` murni, pengujian unit sangat mudah dilakukan:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Fungsi `view` sama mudahnya diuji terhadap `Frame`/`Buffer` tiruan.
Pengujian cuplikan membandingkan `Buffer.to_lines()` yang dihasilkan dengan
keluaran yang diharapkan yang disimpan di repositori — lihat [panduan pengujian](../guides/testing-tui.md).
