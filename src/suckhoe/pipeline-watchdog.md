# Pipeline Watchdog - 2026-12-05 14:47 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **11 tập**.

## Đã tự xử lý
- tick bị drop/delay: upload mới nhất đã 201 phút trước - tự dispatch `ong-tho-duc-tap-05`
- Shorts stall 14h: tự dispatch teaser-ahead cho `hom-go-so-tap-01` (cron teaser bị drop)

## Cần người xem
- run 47099422173 job suckhoe-teaser-ahead: lỗi tạm thời nhưng đã rerun 3 lần - cần xem tay
