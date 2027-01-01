---
sidebar_position: 1
title: core.net.quic — Giao vận QUIC v1
description: "Triển khai thuần Verum cho RFC 9000, RFC 9001 và RFC 9002 với các pha kết nối định kiểu, bơm UDP nhận biết hủy bỏ và điều khiển tắc nghẽn có thể cắm ghép."
status: partial
status_detail: "Các mô-đun version, connection_id và error đã ổn định dưới trình thông dịch; bộ kiểm thử bao quát QUIC cùng ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} và connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} có độ bao phủ một phần, trong khi connection_sm.aead vẫn chưa được kiểm chứng."
locale: "vi"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/vi/docs/stdlib/net/quic"
---

# `core.net.quic` — Giao vận QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` là ngăn xếp giao vận QUIC phiên bản 1 thuần Verum (**Vòng 5 — domain** trong `core/rings.toml`), được xây dựng không phụ thuộc vào thư viện C QUIC bên ngoài. Ngăn xếp kết hợp mặt tiền runtime bất đồng bộ cấp cao (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) với một động cơ giao thức mô-đun hóa không phụ thuộc I/O (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Chọn tầng QUIC {#choosing-a-quic-layer}

| Nhu cầu | Mô-đun | Các kiểu & điểm vào chính |
| --- | --- | --- |
| Kết nối và luồng QUIC máy khách/máy chủ bất đồng bộ cấp cao | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Phân tích gói tin sans-I/O, bộ mã hóa/giải mã khung 24 biến thể và tham số giao vận | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Máy trạng thái kết nối định kiểu, lắp ghép luồng và bơm UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Phát hiện mất mát, ước lượng RTT, điều tốc và điều khiển tắc nghẽn | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Bảo vệ gói tin, bảo vệ header, cập nhật khóa và token Retry/địa chỉ | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Xác thực đường dẫn, DPLPMTUD, CID QUIC-LB và lập lịch đa đường | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Bắt đầu nhanh {#quick-start}

Kiểm chứng các hằng số thương lượng phiên bản QUIC và khởi tạo một `ConnectionId` an toàn trên đường truyền mà không cần mở socket UDP:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Đối chiếu đặc tả {#specification-alignment}

| Đặc tả | Tên | Phạm vi |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Đóng khung gói tin, luồng, điều khiển luồng, xác thực đường dẫn, xoay vòng CID, thời gian chờ nhàn rỗi |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Bảo vệ gói tin Initial / Handshake / 1-RTT, bảo vệ header, cập nhật khóa |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Hạch toán gói tin gợi ACK, bộ ước lượng RTT, PTO, NewReno, bộ điều tốc (pacer) |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Khung `DATAGRAM` (`0x30`/`0x31`) và `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Bộ điều khiển tắc nghẽn `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Máy trạng thái DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Hằng số phiên bản & GREASE (cùng RFC 9369 `VERSION_2`, RFC 8701) | Các hằng số `version` và xử lý GREASE |

## Bản đồ mô-đun {#module-map}

| Mối quan tâm | Mô-đun | Kiểu & hàm chính |
| --- | --- | --- |
| Tay cầm runtime | `core.net.quic` & `core.net.quic.{connection, stream}` | `QuicConfig` (gốc), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Lỗi | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Phiên bản | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| ID kết nối | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Nhóm CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID bộ cân bằng tải | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (định tuyến QUIC-LB) |
| Tầng gói tin | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Bộ mã hóa/giải mã khung | `core.net.quic.frame` | `QuicFrame` (24 biến thể), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Dải ACK | `core.net.quic.ack_ranges` | `AckRanges` (không chồng lấn, giảm nghiêm ngặt, khoảng cách ≥ 2) |
| Tham số giao vận | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Mật mã học | `core.net.quic.crypto` & `core.net.quic.connection_sm.{keys, aead}` | Khóa bí mật/khóa Initial, bảo vệ header, thẻ Retry (`crypto`); dẫn xuất khóa Handshake/1-RTT và AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Xác thực đường dẫn | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, chống khuếch đại |
| Khám phá Path MTU | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Lập lịch đa đường | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Máy trạng thái luồng | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Máy trạng thái kết nối | `core.net.quic.connection_sm` | Các pha định kiểu (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Đặt lại không trạng thái | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Mất mát & khôi phục | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Điều khiển tắc nghẽn | `core.net.quic.recovery.cc` | Giao thức `CongestionCtrl` + tái xuất `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Cập nhật khóa (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Bộ điều tốc (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` theo thùng token, `PacerDecision` |
| Bộ định giờ nhàn rỗi (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Token địa chỉ (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Giao vận / bơm UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Mặt tiền cấp cao | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Khả năng quan sát | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` trả về `Maybe<PathId>`, chọn đường dẫn hợp lệ có tỉ lệ giữa số lần chọn trước đó trên trọng số là nhỏ nhất (khi hòa sẽ theo thứ tự đường dẫn). Các đường dẫn đã thu hồi và đường dẫn có trọng số bằng 0 bị bỏ qua; tập hợp hợp lệ rỗng trả về `Maybe.None`.

## Kiến trúc {#architecture}

Mỗi kết nối vận hành việc lắp ghép và điều tốc gói tin TX, giải mã và điều phối khung RX, cùng các bộ định giờ phát hiện mất mát / PTO bên trong một `loop` + `select` `ConnectionPump.run` duy nhất có nhận biết hủy bỏ (ghép kênh hủy bỏ, `sleep_until` và `UdpRecvFuture`) thay vì các tác vụ tách rời:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── Callback PTO / OnAck        │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app ghi    ──> ┌─────────────────┐   điều tốc ┌───────────────┐          │
│                   │  TX: pump       │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app đọc   <───  │  RX: pump       │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (định kiểu) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Ba cam kết thiết kế định hình mọi tầng:

1. **Các bất biến giao thức được kiểm tra** — hàm tạo và chuyển đổi trạng thái cưỡng chế tính rời rạc của dải ACK (`AckRanges`), giới hạn chống khuếch đại (`sent <= 3 * received` trước khi xác thực đường dẫn), trần CID hoạt động (`CidPool`), cửa sổ tắc nghẽn tối thiểu NewReno (`2 * MAX_DATAGRAM_SIZE`) và các biên tham số giao vận theo RFC 9000 §18.2.
2. **Chuyển đổi pha định kiểu** — `QuicConnectionSm<S>` tiến qua `Initial`, `Handshake`, `OneRtt`, `Closing` và `Draining` bằng cách tiêu thụ trạng thái trước đó để các khung 1-RTT không thể phát ra trước khi hoàn tất bắt tay.
3. **Hủy bỏ một vòng lặp duy nhất** — `ConnectionPump.run` vận hành hợp tác TX, RX và các bộ định giờ khôi phục trong một vòng lặp `select` duy nhất được bảo vệ bởi một `CancellationToken` để việc tắt máy dừng gọn gàng cả ba cùng lúc.

### Lắp ghép lại luồng và xoay vòng CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` trả về tiền tố liên tiếp bắt đầu từ byte chưa đọc kế tiếp cùng với một cờ cho biết luồng đã chạm tới kích thước cuối cùng hay chưa. Các khoảng trống giữ các đoạn sau trong bộ đệm, và các phân mảnh chồng lấn hoặc lặp lại chỉ giao mỗi byte đúng một lần.
- `CidPool.on_new_connection_id(...)` kiểm tra giới hạn CID hoạt động sau khi tính các lượt thu hồi được đề xuất, trả về các số thứ tự cần thu hồi khi tiếp nhận và giữ nguyên các ID hoạt động cùng mực nước thu hồi khi từ chối.

## Các bất biến giao thức {#protocol-invariants}

Các bất biến chính của RFC 9000 / 9001 / 9002 được cưỡng chế xuyên suốt cây mô-đun:

| Bất biến | Được cưỡng chế trong |
| --- | --- |
| `VERSION_1`, `VERSION_2` và `VERSION_NEGOTIATION` đôi một phân biệt; phiên bản GREASE khớp `0x?A?A?A?A` | `core.net.quic.version` |
| Độ dài `ConnectionId` nằm nghiêm ngặt trong `0..=20` byte | `core.net.quic.connection_id` |
| `AckRanges` luôn không chồng lấn, giảm nghiêm ngặt, với khoảng cách ≥ 2 | `core.net.quic.ack_ranges` |
| Cấp phát số thứ tự gói tin theo từng không gian là đơn điệu tăng nghiêm ngặt (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| Cửa sổ tắc nghẽn NewReno luôn từ `2 * MAX_DATAGRAM_SIZE` trở lên (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Số lượng CID đối tác hoạt động không bao giờ vượt quá `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Đầu ra máy chủ trước xác thực thỏa mãn chống khuếch đại (`sent <= 3 * received`) | `core.net.quic.path` |
| Tham số giao vận thỏa mãn toàn bộ biên RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Hạn chót thời gian chờ nhàn rỗi tăng đơn điệu theo RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API máy khách/máy chủ cấp cao và giao vận UDP {#high-level-client-server-api-and-udp-transport}

Đối với mã ứng dụng, `core.net.quic` xuất `QuicConfig`, `QuicConnection`, `QuicListener` và `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` còn cung cấp thêm các bộ dựng tùy chọn điểm cuối (`QuicClientOptions`, `QuicServerOptions`) và các nửa luồng tách rời (`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` bảo toàn ID luồng). Các bộ dựng tùy chọn phơi bày `transport_params()` (cửa sổ kết nối máy khách 1 MiB, cửa sổ kết nối máy chủ 10 MiB); lưu ý rằng `QuicClient.connect` và `QuicServer.bind` trong `core.net.quic.api` hiện là các stub chưa nối dây trả về `Result.Err(...)` (hãy dùng `core.net.quic.{QuicConnection, QuicListener}` hoặc `connection_sm` + `RealUdpTransport` / `ServerListener`).

Ở tầng giao vận:

- `RealUdpTransport.bind` gắn kết một địa chỉ UDP (`local_addr()` trả về cổng tạm được cấp phát khi gắn vào cổng `0`), trả về các datagram hoàn chỉnh (`bytes()`, `peer_address()`, `ecn()`), từ chối datagram vượt quá `max_datagram_size()` với `TransportError.TooLarge`, và giải phóng cổng khi `close()`. `core.net.quic.transport.batch_io` định nghĩa giao diện UDP theo lô (`RealBatchUdp`, `BatchCapabilities`), tuy nhiên các hook nhân Linux `recvmmsg`/`sendmmsg` hiện chưa được nối dây và quay về I/O từng datagram đơn lẻ.
- `ServerListener.bind` ghép kênh một socket UDP qua các kết nối đến bằng `receive_one().await` và `accept().await`, định tuyến các gói Initial phát lại của máy khách gửi tới DCID ban đầu hoặc SCID do máy chủ chọn.
- `SimNetwork` cung cấp một mạng datagram trên bộ nhớ tất định với tỷ lệ mất gói có thể cấu hình cho các bài kiểm thử mô phỏng (`with_reorder_rate_bp` được lưu trên `SimNetwork`, trong khi mô phỏng đảo thứ tự và độ trễ hiện chưa được áp dụng trong `SimUdpTransport`).

:::note{title="Ghi chú trình thông dịch cho chứng chỉ TLS động"}
Việc giải phóng phiên máy chủ cuối cùng trên `ServerListener` hiện có thể báo lỗi hủy trên một chứng chỉ TLS đóng hộp (boxed) sau khi cổng UDP đã được giải phóng.
:::

## Hạ tầng xuống `connection_sm` {#dropping-down-to-connectionsm}

Hãy dùng `core.net.quic.connection_sm` khi tích hợp QUIC với một tầng datagram tùy chỉnh hoặc `SimNetwork`. `QuicConnectionSm<S>` tiến lên qua các chuyển đổi tiêu thụ (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver` tiếp nhận các phân mảnh TLS qua `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk` nằm trong `core.net.quic.connection_sm.dispatch`) và phơi bày trạng thái hoàn tất đã xác thực qua `completion()`.

| Bước vòng lặp sự kiện | Điểm vào |
| --- | --- |
| Phân tích gói tin đến | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Rút các khung đi ra | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Kiểm tra hoàn tất bắt tay | `HandshakeDriver.handshake_complete() -> Bool`, sau đó `promote_to_app` |
| Thúc đẩy bộ định giờ đường dẫn | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Điều khiển tắc nghẽn {#congestion-control}

Cả ba bộ điều khiển đều triển khai `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — thuật toán tham chiếu RFC 9002, mặc định trong `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — bộ điều khiển tăng trưởng bậc ba theo RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — máy trạng thái BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) với các bộ lọc băng thông theo cửa sổ và min-RTT.

## Khả năng quan sát {#observability}

Điền dữ liệu cho `QuicStats` qua `set_counter` (tổng tích lũy) và `set_gauge` (giá trị tức thời như RTT đã làm mịn) bằng các tên chỉ số định kiểu từ `core.net.quic.stats`. `EndpointStats.merge_connection` cộng dồn các bộ đếm qua các ảnh chụp (tránh gộp cùng một ảnh chụp tích lũy hai lần) và giữ giá trị gauge khác không mới nhất.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Các mẫu điểm cuối không mang nhãn kết nối; các mẫu kết nối tổng hợp dùng `conn="aggregate"`.

## Các trang chuyên sâu {#deep-dive-pages}

- [Khung (RFC 9000 §19)](/vi/docs/stdlib/net/quic/frames) — toàn bộ 24 biến thể `QuicFrame`, mã hóa varint, quy tắc gợi ACK và thăm dò.
- [Gói tin (RFC 9000 §17)](/vi/docs/stdlib/net/quic/packets) — Tiêu đề dài Initial / Handshake / 0-RTT / Retry, Tiêu đề ngắn 1-RTT, Thương lượng phiên bản, gộp gói tin.
- [Mật mã học (RFC 9001)](/vi/docs/stdlib/net/quic/crypto) — Khóa bí mật Initial, niêm phong/mở AEAD, bảo vệ header, thẻ toàn vẹn Retry, cập nhật khóa.
- [Tham số giao vận (RFC 9000 §18)](/vi/docs/stdlib/net/quic/transport-params) — danh mục tham số đầy đủ, kiểm tra biên, bố cục dây.
- [Khôi phục (RFC 9002)](/vi/docs/stdlib/net/quic/recovery) — phát hiện mất mát, bộ ước lượng RTT, lùi PTO, NewReno / CUBIC / BBR, điều tốc, khám phá PMTU.

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.quic` (bao quát) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Xem thêm {#see-also}

- [`core.net.h3` / `core.net.http3`](/vi/docs/stdlib/net/http3/) — HTTP/3 và QPACK xếp lớp trên QUIC.
- [`core.net.tls13`](/vi/docs/stdlib/net/tls/) — Bắt tay TLS 1.3 được truyền bên trong các khung `CRYPTO` của QUIC.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — Khung máy chủ HTTP tích hợp các điểm cuối QUIC/HTTP/3.
