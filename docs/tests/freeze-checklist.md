# BUILD3-03 — Freeze gate 06/11

Chưa có biên bản hoặc bằng chứng lịch sử để xác nhận feature freeze ngày 06/11 đã diễn ra. Cần Lead/nhóm xác nhận biên bản cuối sprint và owner của các lỗi mở.

- [ ] B3-20 review số liệu đối chứng PostgreSQL và CSV cùng timezone, xác nhận policy CountLog với P4/P5.
- [ ] B3-21 review báo cáo test, các lần retry và link bug mở.
- [ ] B3-22 burst 50 client và PREDATOR-to-DOM đã đo. Chờ đủ ENV_THRESHOLD, DEVICE_OFFLINE, SENSOR_FAULT tới DOM, đo từng mốc ACK và lưu lượng video. [NFR](nfr-build3-v2.md)
- [ ] B3-23 chốt các mục OPEN trong hợp đồng với P1/P2/P4/P5.
- [ ] B3-24 xác nhận owner, quyết định hoãn và biên bản freeze.
- [ ] B3-33 theo dõi riêng ở P1. Pre-flight ACK hỗ trợ phối hợp và không thay cho bằng chứng soak.

B3-25 PDF **DEFERRED** cho đến khi B3-20/21/22 đạt. Đề xuất để Should/Could chưa đạt ở INT/DOC chờ Lead duyệt. [Bug đang mở](bug-tracker.md) · [Risk](risk-log.md)

## Current decision

Build 3 PARTIAL. Keep the gate open for live IoT, labelled AI evaluation, P2/P4/P5 evidence and Lead review. This entry records the engineering assessment. Formal freeze/approval and forward Jira ticket IDs are pending. See [completion audit](build3-completion-audit.md).

| Quyết định | Phương án hiện tại | Bằng chứng | Người phê duyệt | Trạng thái |
|---|---|---|---|---|
| P35/P36 | Kiểm tra độ phủ trước khi dùng baseline, chờ quy tắc đa camera | [Contract](../api/alerts-v1.2.md) | Lead và nghiệp vụ | OPEN |
| Ngưỡng nhiệt độ/CO₂ | Giữ cấu hình hiện tại và các fixture QA đã ghi | [Threshold review](build3-threshold-review.md) | Lead/GV và P1 | OPEN |
| Quy tắc Alert | Duy trì rule hiện hành, review chuỗi Wokwi thực | [Runbook](firmware-alerts-build3.md) | Lead, P1 và P4 | OPEN |
| Retention Snapshot | 7 ngày là đề xuất, truy xuất hiện tại theo House | [Contract](../api/alerts-v1.2.md) | Lead và phụ trách dữ liệu | OPEN |
| Dataset license | Chờ manifest nguồn, attribution và quyền sử dụng | [Dataset](../ai/dataset.md) | Lead và chủ dữ liệu | OPEN |
| Chỉ tiêu AI | Chờ tập độc lập, video âm tính và nhãn đã xác nhận | [Eval](../ai/eval-v2.md) | Lead/GV | OPEN |
| Điều kiện nghiệm thu | Thu bằng chứng còn thiếu và rà lại Jira Must | [Báo cáo](build3-final-remediation-report.md) | Lead/GV | OPEN |
