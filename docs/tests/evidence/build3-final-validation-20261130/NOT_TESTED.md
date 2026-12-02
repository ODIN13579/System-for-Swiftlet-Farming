# Phạm vi thiếu bằng chứng ngày 30/11/2026

| Ca | Trạng thái | Cách tiếp tục |
|---|---|---|
| Wokwi → Telemetry/STORED/Online/DOM | NOT TESTED | Mở staging đã build, khớp SHA-256, ghi RFC2217 và MQTT trước khi bắt đầu. Dùng runbook B3-30. |
| Wokwi Command, expired/replay, safe-state, Config ACK và bảy tình huống | NOT TESTED | Chạy từ UI QA như runbook, đối chiếu hash, ID, version, reported state, WS/DOM và raw log. Edge IoT trong thư mục này dùng stimulus MQTT fixture. |
| Wokwi soak ≥120 phút | NOT TESTED | Chạy chính thức theo runbook B3-33, bàn giao manifest, timeline, serial, MQTT, các checkpoint RESOURCE và kiểm toán. |
| Rat được nhận diện đúng, split AI độc lập, đếm chim MAE | NOT TESTED ở phạm vi nghiệm thu | Cần clip rat và hộp do người duyệt gán nhãn, manifest nhóm nguồn và crossing đã duyệt trước khi tính sai số. Smoke offline 80 frame đã chạy. |
| False alerts/hour | NOT TESTED | Cần video âm tính đủ dài, được duyệt và ngưỡng/thời lượng do Lead/GV xác nhận. Dùng `ai/tools/eval_negative_video.py`. |
| Video bandwidth/upload load và Predator clip mới đến DOM | NOT TESTED | Với nguồn hợp lệ và Backend QA, đo CPU/RAM theo chu kỳ, số frame và monotonic wall time. Đối chiếu bytes Snapshot nhận tại Backend và số request upload/retry. CountLog từ clip thật đã được đối chiếu riêng; thời gian full clip có gián đoạn host. |
| Native notification; Reports các ca còn lại | NOT TESTED trong lượt này | Dùng Edge/Chrome máy người vận hành, quyền hệ điều hành thật. Xem checklist trong báo cáo và giữ bằng chứng theo Alert ID. |
| Freeze và các quyết định nghiệp vụ | OPEN | Chờ xác nhận của đúng người phê duyệt trong bảng freeze, xem báo cáo. |

[Runbook B3-30](../../firmware-alerts-build3.md) · [Runbook B3-33](../../firmware-soak-build3.md) · [Đánh giá AI](../../../ai/eval-v2.md)
