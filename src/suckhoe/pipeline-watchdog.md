# Pipeline Watchdog - 2026-12-24 17:25 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **10 tập**.

## Đã tự xử lý
- ngày trống (tick sáng bị drop): tự dispatch arc-start `ong-dat-cop-tap-01` dù ngoài khung giờ

## Cần người xem
- Shorts stall 9h nhưng teaser-ahead picker trả rỗng - mọi tập chưa đăng đã có teaser; cần arc mới từ queue-refill
