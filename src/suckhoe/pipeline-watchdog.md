# Pipeline Watchdog - 2026-12-03 09:18 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **10 tập**.

## Đã tự xử lý
- tick bị drop/delay: upload mới nhất đã 884 phút trước - tự dispatch `can-nha-rong-tap-05`
- Shorts stall 19h: tự dispatch teaser-ahead cho `dan-oc-den-tap-01` (cron teaser bị drop)

## Cần người xem
- run 46934854594 job suckhoe-long-next: lỗi cố định `black-gate` nhưng không trích được slug - xem log
