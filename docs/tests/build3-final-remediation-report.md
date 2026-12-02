# SwiftletCare Build 3 — Báo cáo hoàn thiện ngày 30/11/2026

**PARTIAL.** Branch `integration/full-system-local`, HEAD đầu lượt `b2cd3f6639796ada4017860f1e74689f90e511fb`. Đã đọc tài liệu phân công trong Downloads. DOCX nằm ngoài workspace. Ma trận đầy đủ, thứ tự ưu tiên và các bằng chứng lịch sử nằm trong [completion audit](build3-completion-audit.md). Source Alerts, Dashboard, CountLog test, OpenAPI và ba file class đã có thay đổi tại đầu lượt. Phần kiểm thử trình duyệt dùng Vite của workspace trên 14180 và Backend QA trên 18094. Cấu hình launcher demo trỏ cùng source local và dùng cổng 5173/18085. Không ghi fixture vào demo.

## Lỗi sửa và kết quả

- Reports nhận giờ nhập là UTC+7 cho API nhưng phần tóm tắt định dạng trực tiếp chuỗi `datetime-local`. Trên Edge timezone UTC, khoảng 08:00–10:00 bị hiển thị 15:00–17:00 ngày 29/11. `Reports.tsx` dùng cùng phép chuyển UTC+7 với request trước khi định dạng tóm tắt. Test thực đối chiếu mẫu 20/30 °C trong PostgreSQL với giờ và số liệu trên DOM, JSON và CSV.
- Bổ sung kiểm thử workflow PREDATOR qua UI thật, đối chiếu trạng thái và hai chuyển tiếp trong lịch sử Backend. Tái chạy bài CountLog realtime bằng kết quả suy luận đã lưu. Các ca này sử dụng Backend và PostgreSQL QA.
- Đồng bộ [Contract Alerts](../api/alerts-v1.2.md), [traceability](../../traceability.md), tài liệu kiểm thử, triage và freeze. Các mục OPEN do owner phụ trách vẫn chờ quyết định.

| Nhóm | Lệnh / phương pháp | Kết quả |
|---|---|---|
| Backend | `mvn -B -f backend/pom.xml -Dswiftletcare.build.directory=<temp> verify` | 86 PASS, 0 FAIL, 0 SKIPPED, PostgreSQL QA 55439 và broker QA 51889. Bao gồm các suite B3-21, Alert, Account, ZoneConfig, Telemetry và Command/ACK. |
| Frontend | `npm run build` và `npm run lint` | Hai lệnh thành công, có cảnh báo. JS chính 745 kB trước gzip, 215 kB sau gzip, theo số làm tròn trong build. |
| Playwright fixture | `npx playwright test tests/build3.spec.ts tests/device-control.spec.ts --workers=1` | 23 PASS, 0 FAIL, 0 SKIPPED. Có kiểm tra responsive 360/768/1024/1440 theo fixture. |
| Playwright Backend thật | `npx playwright test tests/build3-real.spec.ts --workers=1` | 5 PASS, 0 FAIL, 0 SKIPPED. ADMIN/OWNER/VIEWER, gallery, Reports, CountLog và Predator workflow. |
| AI | `.venv/Scripts/python.exe -B -m pytest tests` trong `ai` | 41 PASS, 0 FAIL, 0 SKIPPED. Gồm counting, Predator, outbox và đánh giá video âm tính. |
| Firmware | `pio run -d firmware -e esp32dev -e esp32demo`; MSVC x64 `cl /EHsc /std:c++17 /W4 /I<firmware/include> firmware/tests/command_expiry.cpp` và chạy executable | Hai build ESP32 PASS, native expiry PASS với cảnh báo MSVC C4996. Wokwi NOT TESTED trong lượt này. |
| NFR MQTT | 2 burst, mỗi burst 50 kết nối × 3 bản tin trên 51889 | Hai lượt đều có 150 commit, 150 STORED khớp ID, 0 timeout. Lượt lặp p50/p95/max lần lượt 5.038/7.099/7.314 ms. [Chi tiết và raw log](nfr-build3-v2.md) |
| Contract | `python -m openapi_spec_validator docs/api/openapi.yaml` | PASS. |
| Công cụ soak và NFR | `python -B -m unittest discover -s scripts -p 'test_*firmware_soak.py'` và `-p test_measure_build3.py` | Soak 17 PASS, NFR tooling 6 PASS. Đây là kiểm thử công cụ. |

Luồng QA thực cuối gồm hai mẫu Reports có AVG/MIN/MAX **25/20/30 °C** theo đúng UTC+7, gallery **5 ảnh hợp lệ** từ 7 bản ghi xếp mới trước (ảnh mới nhất bị lỗi giải mã), CountLog **0/0/15** tự cập nhật, và Alert PREDATOR ID 13 vào DOM sau **113 ms** với hai chuyển trạng thái ở lịch sử. Quản trị viên QA tạo và vô hiệu hóa người dùng thử. OWNER và House VIEWER bị từ chối API Global Admin. Người dùng thử đổi mật khẩu, thông tin cũ và tài khoản bị vô hiệu hóa đều bị từ chối đăng nhập. Các ảnh fixture của gallery được dùng để kiểm tra truy xuất và thứ tự, còn đường upload/event thật xác minh riêng trong bài Predator.

SHA-256 binary build trong thư mục tạm. Cần đối chiếu lại nếu bản nạp vào simulator được build ở đường dẫn khác.

| Binary | SHA-256 |
|---|---|
| esp32dev | `47B4AA836A744E863ACCF817D029B8994B6869B9CC368373F2F669715E5C4A7B` |
| esp32demo | `048628CBF0FD24FD4AC58B56DC53FF0F2A473F0F7915DC78131616E1F143D246` |

## Jira Must còn mở và phạm vi đã có bằng chứng

| Jira | Code | Test | E2E | Evidence | Status | Owner |
|---|---|---|---|---|---|---|
| B3-30, B3-10 | Firmware, Gateway, Engine | Maven và native/build | Thiếu chuỗi Wokwi → Serial/MQTT → DB → DOM | [Runbook](firmware-alerts-build3.md) | PARTIAL | P1/P4 |
| B3-32 | Wiring, BOM | Đối chiếu GPIO, hai build | Thiếu mã linh kiện, giá tổng và đo bench | [Wiring](../hardware/wiring.md), [BOM](../hardware/bom.md) | PARTIAL | P1 |
| B3-40, B3-43 | YOLO/ByteTrack, gate và công cụ evaluation | 41 Python tests, bằng chứng cũ 87 ảnh | Thiếu rat có nhãn, split độc lập theo nguồn, video âm tính đại diện và mục tiêu GV | [AI report](../ai/build3-ai-fix-report.md) | PARTIAL | P2/GV |
| B3-44, B3-45 | Counting line, tracker, dataset/model card | Geometry, A/B và provenance hiện có | CountLog QA có, còn thiếu crossing do người duyệt gán nhãn và giấy phép xác minh | [AI report](../ai/build3-ai-fix-report.md) | PARTIAL | P2/Lead |
| B3-20, B3-21 | Reports và suite hồi quy | SQL/JSON/CSV, 86 Maven | Có đối chiếu QA theo phạm vi test | [Regression](build3-p3-integration.md) | PASS kỹ thuật | P3 |
| B3-22 | Collector NFR, bounded ACK | Burst 50 thiết bị và PREDATOR-to-DOM | Thiếu đủ loại Alert đến DOM, tải video và phân rã ACK latency | [NFR](nfr-build3-v2.md) | PARTIAL | P3/P4 |
| B3-23, B3-24 | Contract, traceability, bug/risk/freeze | Review tài liệu | Chờ owner chốt schema WS, P35/P36, duyệt freeze | [Freeze](freeze-checklist.md) | PARTIAL | P3/Lead |
| B3-11, B3-12, B3-13, B3-41 | REST/WS, RBAC, Snapshot, Account, retry | Maven/Python | Workflow, Snapshot và replay QA | [Audit](build3-completion-audit.md) | PASS kỹ thuật | P4/P2 |
| B3-50 | Alert Center và trạng thái | Fixture lỗi/quyền và workflow | Predator và workflow trên Backend QA. Thiếu nguồn IoT thật | [Real browser spec](../../frontend/tests/build3-real.spec.ts) | PARTIAL | P5/P1 |
| B3-51 | AlertSession và quyền notification | Edge dùng fixture grant/deny/toggle/dedup | Thiếu thao tác thông báo native trên máy người vận hành | [Frontend fixture](../../frontend/tests/build3.spec.ts) | PARTIAL | P5 |
| B3-52 | Dashboard, thư viện ảnh và AiCounts | Fixture năm ảnh, kiểm tra quyền Backend | Snapshot/CountLog realtime và giới hạn năm ảnh đã xác nhận trên Backend QA | [Gallery fixture](build3-gallery-browser-fixture.sql) | PARTIAL cho demo với nguồn thực đang chạy | P5/P2 |
| B3-53 | Reports, Export | Đối chiếu SQL/DOM/JSON/CSV và fixture UTC+7 | Phạm vi test theo giờ và khu vực. Còn thiếu review demo đầy đủ | [Reports fixture](build3-reports-browser-fixture.sql) | PARTIAL | P5/P3 |
| B3-54 | Admin UI và Profile | Account integration, 401/403 | ADMIN/OWNER/VIEWER, tạo/vô hiệu hóa, đổi mật khẩu trên Edge QA | [Real browser spec](../../frontend/tests/build3-real.spec.ts) | PASS kỹ thuật, chờ review | P5/P4 |

B3-31 đã có tài liệu rationale để review. Ngưỡng vận hành và biên bản vẫn do Lead/GV phê duyệt. B3-33 và B3-55 giữ PARTIAL vì cần lượt soak chính thức và 3–5 người dùng thật. Các mục Could B3-25/35/46/56 hoãn. Các Should còn lại xem ma trận chính.

## Hướng dẫn demo và bàn giao

1. **P1** chạy [runbook Wokwi](firmware-alerts-build3.md) trên broker/DB QA. Đối chiếu firmware SHA với file cấu hình Wokwi, lưu Serial và MQTT, khớp event/command ID và ảnh UI cho các ca alert, recovery, safe-state, SNTP, AUTO/MANUAL và ZoneConfig. B3-33 cần cửa sổ 120 phút theo [runbook soak](firmware-soak-build3.md).
2. **P2** tải clip được phép sử dụng, chạy offline theo [AI report](../ai/build3-ai-fix-report.md). Duyệt crossing, nhãn rat và thời lượng clip âm tính. Dùng database QA cho mọi lần gửi CountLog/Predator test.
3. **P3** dùng [đo NFR](nfr-build3-v2.md) và ba fixture [Reports](build3-reports-browser-fixture.sql), [gallery](build3-gallery-browser-fixture.sql), [Admin](build3-admin-browser-fixture.sql). Tên DB browser fixture bắt đầu bằng `swiftletcare_remediation_browser_` và cần seed profile local. Với gallery, truyền JPEG fixture hợp lệ vào biến psql `jpeg_base64`. Sau khi cài từng fixture, bật các biến tương ứng `BUILD3_E2E_REPORT_SQL=1`, `BUILD3_E2E_GALLERY_SQL=1`, `BUILD3_E2E_ADMIN_SQL=1` khi chạy real spec. Giữ mật khẩu và service key QA trong biến môi trường.
4. **P4** chạy Maven verify trên QA cô lập. Xác nhận chủ nhà, nhà khác, token hết hạn, trạng thái Account và lịch sử Alert trước khi review các mục OPEN.
5. **P5** mở website demo tại `http://localhost:5173` bằng [launcher từ source](full-source-local-integration.md). Kiểm tra năm ảnh Dashboard, CountLog, Reports/CSV, quyền quản trị, native notification trong Edge/Chrome và khảo sát UX. Chạy thao tác phát sinh dữ liệu kiểm thử trên môi trường QA theo hướng dẫn.

**Checklist vận hành P5.** Trên Edge hoặc Chrome thật, giữ tab mở. Thử Grant, Deny và tắt thông báo trong ứng dụng theo từng lượt. Tạo một Alert QA có ID đã ghi, kiểm tra đúng một thông báo khi được phép, bấm vào để đối chiếu ID trong chi tiết, rồi xác minh không có thông báo khi Deny hoặc tắt. Để kiểm tra UX, chạy ở 360/768/1024/1440 px và mời 3–5 người thực hiện chọn House/Zone, tìm Alert, mở ảnh, đổi trạng thái và xuất CSV. Lưu kích thước viewport, lỗi thao tác và kết quả theo từng ca.

**Generated artifacts.** Đã thêm quy tắc ignore `/.build/` và `/backend/target/`. Tại đầu lượt có 391 file theo dõi trong hai cây này, gồm class, jar, resource được copy và Surefire reports. Giữ nguyên index và file local, bao gồm ba class sửa sẵn trước lượt này. Khi được phép sửa index, lưu riêng reports cần giữ và đối chiếu bản sao trước khi untrack. Source nằm trong `*/src`, bằng chứng có chủ đích nằm ngoài hai cây build.

File sửa trong lượt này gồm `Reports.tsx`, `build3-real.spec.ts`, ba SQL fixture QA, `.gitignore`, OpenAPI, Contract Alerts, sequence, traceability, wiring/BOM, ma trận Build 3, NFR, triage, risk/freeze và báo cáo này. Raw MQTT nằm trong hai thư mục `evidence/build3-remediation-20261130-mqtt*`. Chưa có phê duyệt để đóng Build 3. Cửa nghiệm thu còn phụ thuộc bằng chứng IoT thực, chất lượng AI độc lập, các ca browser/NFR còn thiếu và quyết định của Lead/GV.

## Xác minh cuối Wokwi, AI và NFR

Branch và HEAD vẫn như đầu báo cáo. Các thay đổi vốn có được giữ lại. [Evidence mới](evidence/build3-final-validation-20261130/) có build log, manifest nguồn/SHA, ba Alert ID từ Edge và PostgreSQL, burst MQTT, log đơn mốc JVM và kết quả AI offline.

| Jira | Requirement | Code | Unit Test | Integration | E2E | Evidence | Status | Blocker |
|---|---|---|---|---|---|---|---|---|
| B3-30 / B3-10 | Telemetry, Alert, control, config | Staging script, capture thêm command/cfg | 18 tool tests | Maven verify 86 | 3 MQTT fixture tới DOM, Wokwi NOT TESTED | [Runbook](firmware-alerts-build3.md) | PARTIAL | P1/P4 vận hành Wokwi và cung cấp Serial/State |
| B3-40 / 43 | Nhận diện đúng, precision/recall và video âm tính | Gate giữ nguyên, tool evaluation hiện có | 41 pytest | Prior Predator Snapshot/retry QA | Smoke rat 80 frame, 0 event. Chưa có tập độc lập | [AI evaluation](../ai/eval-v2.md) | PARTIAL | P2/GV cung cấp nhãn, nguồn, false-alert test |
| B3-44 / 45 | Đếm chính xác hơn, dataset hợp lệ | CSV review mở rộng, overlay đã có | pytest counting | CountLog mới nhận HTTP 201 và đối chiếu SQL/REST | Clip thật 914 frame → CountLog → Edge khớp 0/0/15. Chưa có MAE theo nhãn | [Ground truth](../ai/bird-count-ground-truth.csv), [AI E2E](evidence/build3-final-validation-20261130/real-countlog-result.json) | PARTIAL | Nhãn crossing và giấy phép |
| B3-22 | Alert DOM và ACK dưới tải | Log monotonic, parser correlation | 2 parser tests | Burst 150/150, PostgreSQL đối chiếu đủ | n=1 mỗi loại IoT fixture; 59/102/62 ms | [NFR](nfr-build3-v2.md#xác-minh-có-instrumentation) | PARTIAL | Wokwi, tải đại diện và video bandwidth |
| B3-50/51/52/53 | Luồng FE còn mở | Edge IoT spec mới, FE giữ nguyên | Kết quả fixture prior | Build/lint đạt | Một bài Edge mới đạt, gồm ba loại IoT. Các ca native/Reports chưa mở rộng | [NOT TESTED](evidence/build3-final-validation-20261130/NOT_TESTED.md) | PARTIAL | P1/P5 kiểm tra native, Wokwi và demo |
| B3-23/24 | Contract, traceability và freeze | Đồng bộ report | OpenAPI kiểm tra lượt trước | Chưa có phê duyệt | Biên bản release chưa có | [Bảng quyết định](freeze-checklist.md) | PARTIAL | Lead/GV review |

**File bổ sung/sửa trong lượt xác minh:** `scripts/stage-wokwi-qa.ps1`, `docs/tests/build3-wokwi-qa-fixture.sql`, capture MQTT và test, `MqttGateway.java`, `TelemetryAckPublisher.java`, parser stage và test, `frontend/tests/build3-iot-dom.spec.ts`, CSV ground truth, các báo cáo AI/QA và evidence liên kết. Instrumentation thêm timestamp debug, giữ hành vi publish/retry, firmware, API và ngưỡng vận hành.

**Kiểm thử lượt xác minh:** Maven whole verify 86/86, AI pytest 41/41, test tool soak 18/18, parser 2/2, Edge trên Backend thật 1/1 với ba Alert, npm build/lint exit 0 và PlatformIO staging exit 0. Lần đầu chạy parser correlation dừng do đọc cùng iterator hai lần. Đã sửa, thêm regression test và chạy lại trên dữ liệu gốc, đủ 150 stage/ID. Lượt inference rat thoát 0, đã đối chiếu `video-run.json` và SQLite outbox từ thư mục chạy. Eclipse Paho callback→commit và PUBACK log dùng một JVM monotonic; không trừ trực tiếp số đo giữa các process.

**AI E2E mới:** Chạy toàn bộ `sample-02.mp4` qua Python YOLO/ByteTrack, HTTP 201, đối chiếu bản ghi CountLog 1 camera 2 và bảng Edge. Các giá trị **0/0/15** khớp trong kỳ HOURLY QA. Lượt này dùng inference mới và trang đọc sau upload. Bằng chứng realtime khi trang mở thuộc bài QA trước đó. Host có gián đoạn trong lúc chạy video đầy đủ, nên wall time được giữ như log vận hành và không dùng để xếp hạng hiệu năng.

**Thao tác giao nhận:** Dùng [runbook Wokwi QA](firmware-alerts-build3.md#lượt-qa-mới-dùng-broker-51889) tạo stage riêng và xác minh binary lúc mở simulator. Chạy UI cùng DB/QA broker, bắt Serial và MQTT control rồi đối chiếu cả bảy ca. Dùng [AI evaluation](../ai/eval-v2.md) để duyệt nhãn trước khi chấm điểm. [NOT TESTED](evidence/build3-final-validation-20261130/NOT_TESTED.md) liệt kê các ca còn thiếu. Tổng thể **PARTIAL**.
