# Pipeline Watchdog - 2026-12-15 19:01 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **5 tập**.

## Đã tự xử lý
- ngày trống (tick sáng bị drop): tự dispatch arc-start `xac-song-tap-01` dù ngoài khung giờ
- Shorts stall 25h: tự dispatch teaser-ahead cho `xac-song-tap-03` (cron teaser bị drop)

## Cần người xem
- **STALL 25h**: còn 5 tập chưa đăng mà upload mới nhất đã 25h trước - auto-heal không cứu được, cần người xem
