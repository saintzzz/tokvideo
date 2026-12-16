# Pipeline Watchdog - 2026-12-16 12:58 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **3 tập**.

## Đã tự xử lý
- run 49534954243 job pipeline-watchdog: lỗi tạm thời (TTS/mạng/asset-vừa-fix) - rerun failed jobs
- tick bị drop/delay: upload mới nhất đã 808 phút trước - tự dispatch `xac-song-tap-03`

## Cần người xem
- **QUEUE LOW**: chỉ còn 3 tập chưa đăng (< 5) - queue-refill cần chạy
- Shorts stall 18h nhưng teaser-ahead picker trả rỗng - mọi tập chưa đăng đã có teaser; cần arc mới từ queue-refill
