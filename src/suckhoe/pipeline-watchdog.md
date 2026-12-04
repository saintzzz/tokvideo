# Pipeline Watchdog - 2026-12-04 21:52 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **11 tập**.

## Đã tự xử lý
- run 47099422173 job suckhoe-teaser-ahead: lỗi tạm thời (TTS/mạng/asset-vừa-fix) - rerun failed jobs
- tick bị drop/delay: upload mới nhất đã 178 phút trước - tự dispatch `dan-oc-den-tap-04`

## Cần người xem
- run 47018635006 job suckhoe-long: lỗi cố định `black-gate` lần 2 ở `can-nha-rong-tap-05` - ĐÃ QUARANTINE, picker bỏ qua tới khi hết nguyên nhân
- run 46934854594 job suckhoe-long-next: lỗi cố định `black-gate` nhưng không trích được slug - xem log
