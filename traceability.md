# Traceability BUILD3-03

| Nguồn yêu cầu | Implementation | Kiểm thử hoặc bằng chứng | Jira |
| --- | --- | --- | --- |
| FR-REP thống kê môi trường/CountLog/CSV | StatisticsController, DeviceController và CountReadController | StatisticsIntegrationTest, SQL đối chứng và CSV từ QA DB | B3-20 |
| Alert engine, workflow, House READ/WRITE | AlertEngine, AlertController, HouseAlertRealtime, Access | AlertEngineIntegrationTest, AlertWorkflowIntegrationTest, HouseRoleReassignmentIntegrationTest | B3-21 |
| Ảnh, Predator retry, ownership | AiPredatorController/Service | AiPredatorIntegrationTest | B3-21 |
| Account/expiry/role/revocation | SecurityConfig, Access, AccountController | AccountManagementIntegrationTest, IngestionIntegrationTest | B3-21 |
| Regression Command/ACK, ZoneConfig, Telemetry ACK, AI CountLog | ControlCommands, DeviceConfigSync, MqttGateway, CountController | ControlCommandsIntegrationTest, ConfigAckIntegrationTest, IngestionIntegrationTest, Build2ManagementIntegrationTest | B3-21 |
| Alert ≤5s tới React, tải 50, auth và AI traffic | Backend/React, measure-build3.py | [NFR v2](docs/tests/nfr-build3-v2.md) | B3-22 |
| Hợp đồng và trình tự | [Alert v1.2](docs/api/alerts-v1.2.md), [sequence](docs/sequence/build3-alerts.md) | Đối chiếu REST/WS/MQTT, trạng thái OPEN trong hợp đồng | B3-23 |
| Bug, rủi ro, freeze | [Bug](docs/tests/bug-tracker.md), [Risk](docs/tests/risk-log.md), [Freeze](docs/tests/freeze-checklist.md) | Review owner và bằng chứng | B3-24 |
| PDF khớp số liệu | DEFERRED | Gate B3-20/21/22 | B3-25 |
| Alert Center, ảnh riêng tư, Dashboard và CountLog realtime | AlertSnapshot, DashboardSnapshots, AiCounts và AlertController | Edge với Backend và PostgreSQL QA; chứng cứ theo Alert/CountLog ID trong [completion audit](docs/tests/build3-completion-audit.md#qa-follow-up-2026-11-29) | B3-41, B3-50, B3-52 |
| Wokwi staging, MQTT control evidence và IoT Alert DOM | stage-wokwi-qa, capture-firmware-soak, build3-iot-dom | Build và Edge trên MQTT fixture đạt; runtime Wokwi chờ operator. [Runbook](docs/tests/firmware-alerts-build3.md) | B3-30, B3-10, B3-50 |
| Thời gian từ MQTT callback đến PUBACK | MqttGateway, TelemetryAckPublisher, audit-ack-timing | 150 ID QA khớp PostgreSQL và collector. [NFR](docs/tests/nfr-build3-v2.md#xác-minh-có-instrumentation) | B3-22 |
