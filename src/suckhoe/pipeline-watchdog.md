# Pipeline Watchdog - 2026-12-05 05:32 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **10 tập**.

## Đã tự xử lý
- gỡ quarantine `can-nha-rong-tap-05` (black-gate) - nguyên nhân đã hết, tập quay lại queue
- run 47018635006 job suckhoe-long: lỗi cố định `black-gate` lần 1 ở `can-nha-rong-tap-05` - rerun thử 1 lần
- tick bị drop/delay: upload mới nhất đã 443 phút trước - tự dispatch `dan-oc-den-tap-05`

## Cần người xem
- run 47099422173 job suckhoe-teaser-ahead: lỗi tạm thời nhưng đã rerun 3 lần - cần xem tay
