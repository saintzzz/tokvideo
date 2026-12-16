# Pipeline Watchdog - 2026-12-17 00:16 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **1 tập**.

## Đã tự xử lý
- tick bị drop/delay: upload mới nhất đã 642 phút trước - tự dispatch `xac-song-tap-05`

## Cần người xem
- **QUEUE LOW**: chỉ còn 1 tập chưa đăng (< 5) - queue-refill cần chạy
- Shorts stall 11h nhưng teaser-ahead picker trả rỗng - mọi tập chưa đăng đã có teaser; cần arc mới từ queue-refill
