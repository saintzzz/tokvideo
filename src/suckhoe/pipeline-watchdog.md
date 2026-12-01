# Pipeline Watchdog - 2026-12-01 12:48 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **9 tập**.

## Đã tự xử lý
- ngày trống (tick sáng bị drop): tự dispatch arc-start `can-nha-rong-tap-01` dù ngoài khung giờ
- Shorts stall 16h: tự dispatch teaser-ahead cho `ong-tho-duc-tap-03` (cron teaser bị drop)

## Cần người xem
- **STALL 26h**: còn 9 tập chưa đăng mà upload mới nhất đã 26h trước - auto-heal không cứu được, cần người xem
