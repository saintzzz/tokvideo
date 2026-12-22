# Pipeline Watchdog - 2026-12-22 09:42 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **10 tập**.

## Đã tự xử lý
- ngày trống (tick sáng bị drop): tự dispatch arc-start `khuc-song-trang-tap-01` dù ngoài khung giờ

## Cần người xem
- Shorts stall 16h nhưng teaser-ahead picker trả rỗng - mọi tập chưa đăng đã có teaser; cần arc mới từ queue-refill
