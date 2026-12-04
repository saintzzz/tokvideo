# Pipeline Watchdog - 2026-12-04 11:18 VN

Tự động quét mỗi 3h bởi job `pipeline-watchdog`. Queue chưa đăng: **9 tập**.

## Đã tự xử lý
- run 47099422173 job suckhoe-teaser-ahead: lỗi tạm thời (TTS/mạng/asset-vừa-fix) - rerun failed jobs
- run 47018639749 job suckhoe-teaser-ahead: lỗi tạm thời (TTS/mạng/asset-vừa-fix) - rerun failed jobs
- run 47018635006 job suckhoe-long: lỗi cố định `black-gate` lần 1 ở `can-nha-rong-tap-05` - rerun thử 1 lần
- ngày trống (tick sáng bị drop): tự dispatch arc-start `dan-oc-den-tap-01` dù ngoài khung giờ
- Shorts stall 14h: tự dispatch teaser-ahead cho `dan-oc-den-tap-02` (cron teaser bị drop)

## Cần người xem
- run 46934854594 job suckhoe-long-next: lỗi cố định `black-gate` nhưng không trích được slug - xem log
