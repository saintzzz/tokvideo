# Pipeline Watchdog - 2026-12-29 05:29 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **10 tập**.

## Đã tự xử lý
- tick bị drop/delay: upload mới nhất đã 1201 phút trước - tự dispatch `cai-chu-sau-tap-01`
- Shorts stall 20h: tự dispatch teaser-ahead cho `cai-chu-sau-tap-01` (cron teaser bị drop)

## Cần người xem
- **STALL 20h**: còn 10 tập chưa đăng mà upload mới nhất đã 20h trước - auto-heal không cứu được, cần người xem
