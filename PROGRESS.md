# Latest revision — 2026-12-09

## 한국식 당구장 환경

- 약 6×5m 고정 실내와 어두운 천장, 회색 바닥·벽, 주황색 천장 조명, 큐대 거치대, 초크, 점수판, 시계, 테이블·높은 의자를 추가했다. 당구대와 물리·조준 코드는 변경하지 않았다.
- PC Chrome에서 조준·일어서기·외곽 이동 화면을 확인했다. 벽/가구는 일반 발 위치 바깥에 배치했다. 전체 경로의 카메라 충돌과 실제 모바일 GPU 성능은 측정하지 않았다. 임시 검토 전용 카메라로 전체 배치도 확인했으며 이 카메라는 게임에 포함하지 않았다.
- 외부 이미지 에셋 대신 로컬 Canvas 절차적 재질과 정적 메시를 사용했다. 광원 메시에는 발광 재질을 사용하며, 실제 면광원 및 사진 수준의 표면 디테일은 아니다.

## 일반 자세와 시선 전환

- 낮은 큐 각도의 후보 점수에 몸통 굽힘, 목의 지나친 하향 각도, 머리와 수구의 지나치게 짧은 수평 거리를 반영한다. 후보는 기존 발 고정·팔·목·머리·손 충돌 제약을 통과해야 한다. 전방/측면 확장은 유지되며 실제 사람 전원의 자세를 증명하는 모델은 아니다.
- 시선 전환은 발·몸·큐·당점을 변경하지 않고 목 범위 안에서 시선만 변경한다. 시선 모드에서는 타격과 당점/각도/손잡이 변경을 비활성화한다. 복귀 시 기존 시점으로 보간한다.
- PC Chrome에서 시선 전환·드래그·복귀 및 타격 비활성화를 확인했다. Chrome iPhone 16 가로 터치 에뮬레이션에서 일어서기, 이동, 조준 전환, 시선 이동·복귀, 당점, 타격을 확인했다. 실제 휴대전화는 검증하지 않았다.
- lookFocus 단위 검사는 입력 좌표와 큐 방향/당점 불변을 확인하며, 실제 타격 전후 물리 방향을 실측한 검사는 아니다.

## 2인 4구 경기

- 브라우저에서 두 차례 실제 타격하여 무득점, 흰색→노란색→흰색 수구 전환을 확인했다. 재현 배치에서 빡 -1, 득점 +1·연속 공격 및 목표 1점 승리를 확인했다.
- 경기 규칙 단위 검사는 빡 우선, 음수 점수, 적구 직접 접촉, 턴 전환, 목표점 종료와 공 이탈을 검사한다. 물리 엔진 코드는 변경하지 않았다.
- `case=match-score`, `case=match-foul`, `case=match-miss`는 연습실에도 표시되는 재현 배치이며 `target=1`로 승리 검증이 가능하다.
- 기존 타격 입력은 버튼을 당겼다 놓고 계산된 스트로크를 재생하는 방식이며, 완전 수동 큐 스트로크가 아니다. 기타 공식 대회 반칙 및 공 재배치는 구현하지 않았다. 공 이탈은 경기를 잠그고 새 배치를 요구한다.

## 2026-12-09 가상 신체·측면 조준 개선

- 몸통 링크·어깨 전진·골반/목 회전으로 일반/전방/측면 자세를 계산하고, 실제 가상 눈과 큐 방향을 분리했다. 발 고정과 기존 물리 엔진은 유지했다.
- 저각도 클로즈드, 높은 각도/맛세이 오픈 지지, 코너 천 위 변형을 수정했다. 정적 손·손목 페이드 유지, 팔/전완 없음.
- `npm test`: 76/76 통과. 고정 발 세 자세·단쿠션 깊은 수구·목/머리 여유·카메라 독립적인 접촉/속도/스트로크·스킨 지지를 검사했다.
- 실제 Windows Chrome에서 세 자세 각각 1인칭/측면/상단 9장과 단쿠션/맛세이 1인칭을 확인했다. 직접 타격은 수행하지 않았다.
- 동일 브라우저 비교 최종 FPS: 정지 58.01, 조준 56.63, 기울기 55.25. 기존 2회는 각각 58.38–58.62 / 56.00–56.99 / 57.13–58.13. 기울기는 소폭 낮아 성능 완전 동등·안정 60FPS라고 주장하지 않는다.
- 모델의 신체 치수는 추정값이며 실제 관절/균형/연부조직의 실험 검증은 아니다. 실사 손 형태와 원시 마우스 수동 스트로크는 남은 한계다.
- 자세 규칙·실제 캡처·원본 성능 수치·재현 절차: [BODY_POSTURE.md](BODY_POSTURE.md).

Removed rendered forearm/arm joints and elbow IK. Runtime uses the pre-authored hand pose library, a bounded latest-request posture worker, input coalescing, cached skin correction and frozen stroke skin. Closed thumb/index contact and high-angle wrist rotation were revised against the actual PoolDawg reference images. Physics equations and coefficients are unchanged; the contact module now imports pure cue-axis math without importing the hand subsystem.

71 automated tests pass. Browser measurements compare original/updated, hand ON/OFF in four scenarios. The original 11.40 FPS aim and 23.64 FPS elevation cases now average approximately 60 FPS in the measured 60 Hz environment. See [the full methodology, raw data and remaining limits](BRIDGE_PERFORMANCE.md). Final Pages CI and public verification are recorded in TEST_RESULTS.md after deployment.

The following phases describe the earlier development history.

# Implementation progress

## Phase 1 — player and viewpoint

Implemented and executed before extending contact physics: ground perimeter position, two-arm reach search, handedness affecting the whole pose, automatic bridges, shared procedural hand/collision pose, bounded eye and a frozen shot stance. The browser was used to shoot and observe. Subsequent visual inspection corrected the high-angle eye offset. Pelvis is a virtual ground-constrained point; no full body is rendered.

## Phase 2 — coupled constraints

Implemented and tested: tapered cue swept volume, hand/ball/support clearance, dynamic minimum and feasible angles, tip feasibility map, gripped stroke bounds, maximum/comfortable speed, exact chosen impact speed in the stroke, reason for blocked shots and compact practice controls. Fixed 12° legacy clearance expectations remain tested explicitly under the former limit.

## Phase 3 — advanced physics

Implemented and executed: 3D velocity/spin, ballistic flight, slate impulse, finite spatial rail collision, 3D airborne sphere impulse, natural cloth-friction swerve/massé, deterministic estimated chalk-slip onset and timed contact-interval reports. Tests cover mirrored massé, high-angle bounce, changed angle/speed and close thin cuts. The original planar solver remains independently comparable.

The allowed interim contact model is explicitly approximate: double-hit/push reports do not integrate leather-tip compliance or secondary force into the trajectory. Exact ni-kkŭ/post-foul physics is **not completed**. Spatial coefficients and human strength/reach are not experimentally calibrated.

## Phase 4 — visual and interaction refinement

Implemented: separate left/right procedural hand articulation, open/closed/rail/raised/compact/massé configurations, pose smoothing/hysteresis, stable bridge during stroke, accelerated cue and finite follow-through, hand withdrawal, grounded observation transition, high-angle eye/cue clearance, responsive controls and local synthesized impact sound. A panel provides 20 required layouts, editable coordinates and geometry/velocity/spin/friction/trajectory diagnostics.

The hand is a lightweight procedural asset; photo-level skin anatomy and deformable hand transitions are not completed. No full-body character or unnecessary external renderer/backend was introduced.

## Remaining evidence and work

- Fit friction, slate bounce, cushion and cue parameters to measured trajectories on a real carom table.
- Add a compliant finite-contact tip solver for true secondary impulses and calibrated foul adjudication.
- Validate reach/strength against people of the specified stature and improve joint-limit modeling.
- Refine the licensed hand’s high-angle skin folds and wrist fade; arms and forearms are now removed.
- Model cushion launch, exact sloped rail contact, shaft flex and lost-ball floor motion if those become required.

These are specific remaining physical/visual limitations, not claims hidden by scripted ball motion. GitHub Pages remains the entire runtime; local files and a running PC are not required after deployment.

## Release verification

Code release `94b4021` passed [independent numerical CI and Pages deployment](https://github.com/jeon-stat/Carom-Game/actions/runs/48013301967). The public page was played directly. A subsequent short-backswing feasibility-map boundary correction has its own regression tests; see TEST_RESULTS.md. The production architecture remains static Pages only.

## First-person correction · 2026-12-08

The earlier camera/body arrangement could show the bridge side-on at high elevation. It has been replaced by a prescribed eye in the cue sagittal plane; body candidates must fit it. Aim and cue update together. Standing interpolates head offset at the same feet, and the target is frozen through the stroke. No lateral hand-showcase camera is used.

The primitive hand was replaced by a CC0 anatomical skinned mesh with a connected partial forearm. Metric bone lengths, mirrored handedness, finger support, bounded skin contacts and finite rounded tip tangency are checked. Shaft taper now matches its clearance envelope. Backswing cannot withdraw the tip behind the bridge. Ball physics modules and the physical coefficients were not changed.

The required scenarios were played and captured in [18 screenshots](docs/VISUAL_REVIEW.md). A visible forearm cut is suppressed by omitting hand rendering in affected rail/high poses while retaining support constraints and the same eye. This is an explicit remaining visual limitation. High-angle skin folds still need refinement; see FIRST_PERSON.md.

## AimFrame 통합 검증

카메라 주시점과 큐 축의 수평 방향 분리를 제거했습니다. 자세 선택의 화면/FOV 의존 점수를 제거하고, 물리 초기 속도와 실제 카메라 방향을 개발자 좌표 도식으로 비교합니다. 신규 yaw/초기 진행/FOV 독립성 회귀와 브라우저의 9개 실행 캡처는 [AIM_SYSTEM.md](AIM_SYSTEM.md)에 있습니다. 기존 물리 엔진 파일과 물성 계수는 변경하지 않았습니다. 각도/당점 맵은 취소 가능한 Worker에서 계산합니다.

## 이전 릴리스: 시선과 조준 조작 통합 (아래 분리 방식으로 대체)

일어서기와 조준하기에서 화면 드래그가 같은 조준 방향을 변경합니다. 일어선 상태에서 방향을 바꾸면 해당 자세를 찾아 외곽을 따라 이동하며, 타격 직후에는 사용자가 방향을 바꾸기 전까지 발 위치를 유지합니다. 테이블 외관은 파란 천, 짙은 레일 및 둥근 프레임으로 수정했습니다. 물리 충돌 규격은 변경하지 않았습니다.

## 일어서기 이동 / 고정 발 조준 분리 · 2026-12-08

일어서기 드래그는 외곽 경로의 발 위치만 이동하고, 조준 드래그는 고정된 발에서 yaw만 조절합니다. 자세 솔버·각도/당점 Worker 모두 같은 `fixedFeet`를 받습니다. 몸과 양팔/그립·브리지·큐 충돌 조건으로 연결된 가능한 범위의 경계를 찾으며, 자동 보행·드래그 중 자동 큐 각도 상승은 제거했습니다. 같은 당점·큐 각도에서 눈높이·수구 거리와 FOV를 유지합니다. 신규 조작 키는 없습니다. 물리 엔진/계수는 변경하지 않았습니다.

- Node 회귀 66/66 통과. 신규 검사는 고정 발 보존, 내부/과도한 도달 거부, 물리 경계에서 정지 및 역방향 복귀, 눈높이/거리 보존, 같은 발에서 양손 경계 차이, 16cm 이동한 새 자리의 자세 재계산을 포함합니다.
- 실제 브라우저 1280×720: 20px 드래그 시 yaw 1.2900→1.2780 rad, 눈높이 0.2073m와 FOV 58° 유지. 발 (-1.705, -0.75, -0.5312)m 고정.
- 일어서기 40px 드래그 후 발 z=-0.6912m로 16cm 이동. 서 있는 눈의 지상 높이 1.59m. 그 자리에서 다시 숙이고 오른손/왼손을 바꿔도 발 위치 유지.
- 왼손으로 큰 드래그 시 요청 yaw 약 0.654rad 대신 실제 가능 경계 0.7484rad에서 멈춤. 발·눈높이·FOV 유지.
- 실제 Worker 샷 뒤에도 같은 발에서 기립. 이동한 수구에 닿지 않는 자리에서는 조준 전환을 거부하고 자리 이동 안내. 관찰한 콘솔 오류/경고 없음.
- 정적 빌드 성공. 원시 좌표 기록은 [fixed-stance-measurements.json](docs/fixed-stance-measurements.json), 화면과 규칙은 [AIM_SYSTEM.md](AIM_SYSTEM.md).

인체 범위는 설정 치수와 자세 후보에 근거한 추정이며 실측 검증은 아닙니다. 0.25° 이하 샘플과 이분 탐색은 모든 미세한 불연속 충돌 구간의 수학적 증명을 뜻하지 않습니다. 기존 고각 손 피부/전완 가시성 제한은 유지됩니다.

## 브리지 7종 개선 · 2026-12-09

전완 끝면을 이유로 손을 숨기던 처리를 제거하고 클로즈드를 기본으로 변경했습니다. 같은 해부학 모델의 연속 관절 포즈, 지지면별 손끝 높이, 손목/벌림 후보, 회전된 손바닥, 실제 스킨 6,768개 정점 및 머리/팔 간격을 후보 선택에 반영했습니다. 시선은 큐/눈의 상대 관계로 유도합니다. 공 운동 커널과 물성 계수는 변경하지 않았습니다.

신규 검사는 20개 브리지 배치·양손의 실제 스킨/공/천/큐 간격, 축 일치, 손가락 링크 길이, 경계각 연속성, 엄지/검지의 실제 눈 시야 포함 및 스트로크 중 뼈 고정을 확인합니다. 일반 선택/포즈 검사는 불필요한 전체 각도 열거를 생략하도록 테스트를 정리했고, 모든 배치의 전체 각도 범위 검사와 독립 물리 회귀는 그대로 유지합니다.

같은 1280×720에서 120개 실행 프레임과 추가 스트로크 프레임을 캡처했습니다. 40개 UI 수치 기록은 모두 유효, FOV 58°, 수구와 손 간격 최솟값 약 7mm입니다. 실제 Worker 샷 후 같은 발에서 기립했으며 일반 조준 드래그에서 발/눈높이/FOV를 유지했습니다. 브라우저 경고/오류는 관찰하지 않았습니다. [비교 이미지와 수치](docs/BRIDGE_REVIEW.md), [구조·한계](BRIDGE_SYSTEM.md).

남음: 일부 30–60° 전완 끝면, 극단 관절 피부 접힘, 실측 인체/테이블 보정과 연속 접촉 반작용. 현재 저장소에 완전 수동 마우스 속도 기반 스트로크는 없으며 기존 당기기/놓기 타격을 유지했습니다.

최종 로컬 검증: **69/69 Node 테스트 통과**, 정적 빌드 성공, `git diff --check` 통과. 선택한 샷만 확인하는 검사와 실제 전체 각도 열거 검사를 분리하여 중복 계산을 줄였고 전체 각도 회귀는 유지했습니다. 후보 탐색의 비음수 하한으로 결과를 바꾸지 않는 조기 종료를 추가했습니다.

## 스틱맨 전신 시제품 보정 · 2026-12-10

170cm 가상 신체의 0.53m 흉곽과 견갑 전진을 분리해 전신 형상을 조정하고, 타격 팔꿈치 후보와 외곽 발 배치를 보정했다. 1인칭 팔의 기존 계산은 유지했다. 전신 검토에서 팔 구간과 테이블의 대략적인 충돌을 샘플링해 팔꿈치 후보를 고른다. 이 충돌 검사는 시각 모델만을 위한 휴리스틱이며 샷 허용 판정으로 연결되지 않는다. 전신 피부의 완전한 충돌 방지, 발을 고정한 정확한 IK, 자연스러운 연결 메시, 최대 도달 시 균형 다리, 모든 포즈의 3방향 검증은 미완성이다. 플레이어 신체 추정과 물리, 조작 및 1인칭 카메라는 변경하지 않았다.

## CC0 리깅 마네킹 적용 시제품 · 2026-12-10

Sketchfab PolyOne Studio 에셋은 CC BY 4.0이나 공식 다운로드 API가 인증을 요구했다. 대신 EvonX가 CC0로 제공하는 24관절 스킨 마네킹을 사용해 전신 렌더링을 교체하고 기존 자세 좌표를 골격에 연결했다. 기존 1인칭 브리지 팔은 그대로다. 공개 에셋의 자세는 여전히 개발 중이다. 마네킹 팔의 실측 길이와 기존 가상 신체 도달 길이가 다르며, 손목이 큐 지지점에 항상 닿는다는 보장과 자연스러운 관절 연결 및 자세 전환은 아직 없다. 서기와 일반 조준 이외 동작은 검증하지 않았다. 자동 판정이나 물리는 변경하지 않았다.

## PolyOne 리깅 에셋 교체 · 2026-12-10

사용자가 제공한 `free_pack_-_stick_man_rigged.glb`를 바이트 그대로 보존해 `polyone-stickman.glb`로 포함했다. GLB 내부의 PolyOne Studio CC BY 4.0 표기와 출처를 제3자 고지에 기록했다. 기존 에셋의 메시와 색상, 스킨 및 골격을 유지하고 170cm 기준으로 스케일해 가상 신체의 어깨, 팔, 다리를 연결한다. 1인칭 팔은 기존 방식을 유지한다. 모델 관절의 길이와 기존 가상 신체 계산은 차이가 있어 브리지·그립 목표에 항상 닿는 것은 아니다. 정교한 접촉과 테이블 충돌 해결, 자세 전환 보간은 미완료다.

## 1인칭 스틱맨 손 교체 · 2026-12-10

기존 1인칭 도형 팔을 숨기고 PolyOne GLB의 스킨 가중치에서 전완·손 삼각형을 선택해 원본 골격과 재질로 렌더링한다. 오른손/왼손에 맞는 반대쪽 브리지 팔을 사용한다. 물리 손/브리지 제약은 그대로다. 스킨 분리는 표시용이며 손과 큐의 실제 지지·간격 및 모든 시점 가시성을 보증하지 않는다.

## 캐릭터 크기와 1인칭 팔 두께 조정 · 2026-12-10

원본 GLB는 그대로 유지하고 표시 크기를 신장 1.60m에 맞췄다. 1인칭용으로 분리한 스킨 메시에서 전완 축에 수직인 방향만 60%로 줄인다. 가상 신체 및 물리 판정은 유지한다. 손과 큐가 모든 배치에서 정확히 닿는다는 보장은 없다.

## 160cm 표시 크기와 조준 팔 · 2026-12-10

스틱맨 메시 표시 신장을 1.60m로 줄이고 척추 관절에 굽힘을 나눠 골반의 급격한 접힘을 완화했다. 1인칭에서는 짧은 표시용 골격이 기존 1.70m 물리 신체의 브리지에 닿도록 보이지 않는 표시용 골격을 지지점 방향으로 재배치한다. 실제 샷 조건, 물리 신체 및 카메라 위치는 그대로다. 재배치는 시각적 보정이며 완전한 160cm 신체 도달 판정이나 모든 포즈의 충돌 방지를 보장하지 않는다.

## 1인칭 손끝 접촉과 팔 연결 · 2026-12-10

에셋의 상완까지 1인칭 스킨에 포함해 팔 절단면이 화면에 나타나는 경우를 줄였다. 표시용 스킨 손끝 정점 후보를 현재 큐 브리지 축의 아랫면으로 맞춘다. 손끝 맞춤은 렌더링만을 위한 보정이며 샷 물리, 3인칭 신체, 카메라는 변경하지 않는다. 정점 후보를 표본으로 사용하므로 전체 메시의 큐 관통이나 실제 물리적 지지를 보장하지 않는다.

## 조준 팔 안정화와 샷 후 이동 · 2026-12-10

매 프레임 손끝 후보를 바꾸던 방식을 원본 자세의 고정 손끝 정점으로 바꾸고 관절 회전을 시간 기준으로 보간해 드래그 중 화면상 급격한 자세 변경을 완화했다. 실제 물리 계산과 큐 방향은 변경하지 않았다. 샷 결과가 확정되면 다음 선수의 수구에서 가장 가까운 쿠션의 바깥쪽을 선택하고, 고정된 외곽 경로를 부드럽게 따라 이동한다. 사용자가 드래그하거나 모드를 변경하면 이동을 중단한다. 공 이탈 시에는 자동 이동하지 않는다.

## 일반 조준 정렬과 자세 연속성 · 2026-12-10

낮은 각도에서는 신체와 목의 제약을 만족하는 눈의 큐 축 정렬 후보를 우선한다. 정렬이 불가능한 경우 기존 확장 자세를 유지한다. 코너 근처라도 실제 손 지지면이 천이면 코너 브리지를 강제하지 않는다. 비동기 자세 계산의 연속성 기준을 폐기된 작업 결과가 아닌 실제 표시된 이전 자세로 변경했다. 공 물리와 조작은 변경하지 않았다.

## 가까운 수구 조준 진입 및 표시 일관성 · 2026-12-10

조준 진입 때에만 발 주변의 최대 약 27cm 이동 후보를 기존 신체·큐·손 제약으로 검사한다. 낮은 샷에서는 큐 뒤쪽 눈 거리와 낮은 시선을 평가해 가까운 수구 위로 엎어지는 자세보다 편한 자세를 선택하고 발을 고정한다. 진입 이동은 숙이는 전환에 연결한다. 연속 드래그 중 완료된 유효 자세가 모두 폐기되는 경로를 제거하고, 대기 작업은 방금 표시한 자세를 이어받는다. 기존 허리·몸통 자세도 다음 탐색 후보로 재사용한다. 1인칭 팔과 눈의 독립적인 지연 보간을 제거해 같은 계산 결과를 표시한다. 물리·경기 규칙·에셋 외형은 유지한다.

## 로컬 조준 재검토와 화면용 팔 분리 · 2026-12-10

배포판을 먼저 실행해 21개 이동 지점에서 조준 진입을 시도했다(진입 거부 포함). 고정 스크린샷을 떨림 해결의 증거로 사용하지 않고, 로컬의 변경 전 버전과 수정본에서 같은 10px 드래그 12회 왕복을 실제 UI로 실행해 Canvas 영상과 프레임별 좌표를 기록했다. 원본 파일은 review-evidence에 있다. 이전 관절/손끝 수치 검사만으로는 화면에서 번갈아 바뀌는 스킨 표면을 검출하지 못했다.

화면용 팔은 에셋의 한 포즈를 손잡이별로 한 번 계산해 큐 좌표계에 고정하고 재사용한다. 매 프레임 신체 IK와 손끝으로 전체 골격을 재정렬하던 경로를 제거했다. 물리 브리지 탐색의 길이/유형이 표시용 손을 이동시키지 않게 분리했다. 큐 축에서 22cm 뒤, 오른손잡이는 왼쪽 2.2cm(반대 손은 대칭)를 시각 기준으로 사용한다. 스트로크 pull은 표시용 브리지 팔에 적용하지 않는다.

조준 진입 이동 후보를 앞뒤 72cm 및 좌우 18cm까지 확장했다. 낮은 큐에서는 눈이 최소 38cm 뒤에 있고 내려다보는 각도가 약 26도 이하인 정렬 후보를 우선한다. 기존 신체/충돌 검사는 유지한다. 일반 자세에서 시작한 저각 조준 드래그가 부적절한 측면/상단 자세로 전환되기 전에 조준 경계에서 멈추도록 했다. 이 경계는 신체 탐색 모델에 의존하므로 실제 사람의 모든 가능 자세를 표현하는 것은 아니다.

네트워크 배포나 push는 하지 않았다. 카메라 FOV, 물리 계수, 경기 규칙, 캐릭터 메시 외형은 변경하지 않았다.

## 조준 중 버튼 상태와 고정 눈 시야 · 2026-12-10

조준 worker의 pending 여부를 타격/시선/모드 버튼의 표시 상태에서 분리했다. 마지막으로 확정된 자세의 실제 가능 여부와 경기 상태를 표시하며, 신규 배치 준비와 실제 타격 중에는 기존 제한을 유지한다. 타격 pointerdown과 strike 진입부에서는 여전히 미완료 계산을 거부한다. 동일한 텍스트/disabled/pressed 상태를 반복 쓰지 않도록 하여 불필요한 DOM 갱신을 줄였다. 원래 버튼 요소를 재생성하는 구조는 없었다.

당구대 모서리를 모두 담도록 위치별 FOV를 산출하던 standingView를 고정 수직 FOV로 변경했다. 같은 위치의 45/50/55/60도 화면을 비교하여 서 있기와 조준 모두 55도를 사용한다. 눈/발을 뒤로 옮기는 동작은 추가하지 않았다. canvas의 실제 CSS 크기로 aspect와 렌더링 크기를 계산하고 visualViewport 크기 변경도 반영한다. world-up을 명시해 카메라가 옆으로 기울지 않게 한다. 원근 투영에서 화면 가장자리의 형태 변화 자체를 완전히 제거하는 방식은 아니다.

정확한 크기의 로컬 iframe 검토에서 좁은 세로 화면의 당점 패드와 시선 버튼 겹침, 점수판과 안내문 겹침을 발견해 해당 비율에만 배치를 보정했다. 손/팔/브리지 모델과 물리 엔진, 경기 규칙, 공간은 수정하지 않았다. 이번 변경은 아직 배포하지 않았다.

## 쿠션 근접 시 눈 거리와 조준 시야 · 2026-12-10

기존 선택은 수평 정렬을 낮은 큐 각도에서만 우선하고, 눈–수구 최소 거리와 측면 이탈을 함께 평가하지 않았다. body/posture/shotConstraints 후보 순위에 viewComfort를 추가하여 45도 이하 대표 샷에서 눈 거리 45cm 이상, 수구 뒤쪽 거리 35cm 이상, 큐 축 측면 이탈 6cm 이하인 유효 신체 후보를 먼저 선택한다. 허용 내려다보기 각도는 기본 0.6rad에 큐 기울기를 더해 쿠션 밀착구의 불가피한 큐 상승을 반영한다. 이 값은 실측 보정값이 아닌 시야/자세 선택을 위한 공학적 기준이며 player-profile의 aimView에 저장했다.

조준 진입에서 기존 발 이동 후보를 사용해 이 기준에 맞는 몸통/눈 자세를 찾는다. 편한 후보가 없으면 근접 시점으로 강제 진입하지 않고 자리를 옮기도록 안내한다. 편한 자세에서 시작한 드래그는 시야를 유지하는 유효 구간으로 제한한다. 카메라 오프셋, FOV, near plane, 공 크기, 표시용 손/팔, 물리 계산과 경기 규칙은 변경하지 않았다. 이전 UI/FOV 수정 배포(930e082)는 성공했음을 확인했다. 이번 눈 거리 수정은 로컬에 있다.


## 방향별 자동 큐 각도와 일어서기 수구 시야 · 2026-12-10

사용자 기본 각도를 실제 각도로 덮어쓰던 worker 응답/드래그/조준 진입 코드를 제거했다. automaticElevation.js는 고정 발과 요청 방향에서 기본값부터 최대값까지 0.25도 단위로 올라가며 기존 큐 스윕, 몸/브리지, 실제 스트로크 속도 및 시야 검사를 모두 통과하는 첫 각도를 선택한다. 방향 제한 검사도 이 탐색을 사용하므로 낮은 각도가 막혀도 높은 각도에서 가능하면 회전한다. 가능 각도에 구멍이 있을 수 있어 이분 탐색의 단조성은 가정하지 않는다. 각도 최소값 탐색은 이전 자세와 독립적이며, 확정 각도의 신체 후보 선택에만 연속성을 적용한다. UI는 실제 각도와 기본값을 구분하고 샷은 기존 geometry.elevation을 사용한다.

자동 상승 시 큐 아래에 머리가 남는 문제를 실제 화면에서 발견했다. 자동 각도 경로의 가상 목만 큐 높이에 맞춰 신장시키고 기존 목 길이/높이/회전 검사를 유지한다. 기존 고정 각도 자세 경로와 손 표현은 변경하지 않았다. 일어서기 초점은 테이블 크기 기반 가짜 거리 대신 실제 수구를 바라보는 고개 각도로 계산하며 공을 중앙보다 조금 아래에 유지한다. 눈 위치, FOV 55도, near 1.5cm, 캐릭터 외형, 당구장, 물리 커널과 경기 규칙은 유지했다.

로컬 브라우저의 작은 왕복 드래그와 큰 드래그, 장애물/쿠션 제약, 직접 설정한 35도, 자동 각도의 실제 타격, 장/단쿠션 및 코너 밀착구 일어서기 이동을 확인했다. 검토 동영상과 UI 샘플은 review-evidence에 보관했다. 이번 변경은 로컬이며 배포하지 않았다.


## 배포 초기 Worker 요청 유실 수정 · 2026-12-10

배포판에서 연습 메뉴는 열리지만 일어서기/타격이 계산 대기 때문에 반응하지 않는 현상을 재현했다. postureWorker의 정적 solver import가 handPoseLibrary의 top-level await(fetch)까지 기다린 다음 onmessage를 등록하여, 느린 로딩 중 첫 요청이 유실되는 초기화 회귀였다. 수신기를 즉시 등록하고 핸들러 안에서 동적 import 완료를 기다리는 방식으로 수정했다. 느린 의존성에서도 첫 요청이 처리되는 실행 회귀 검사와 로컬 일어서기/이동/조준/시선 전환/타격 입력을 확인했다.


## 드래그 입력 지연과 자동 각도 탐색 병목 · 2026-12-10

CPU 프로파일과 원래 RAF의 브라우저 전후 측정을 수행했다. 중간 방향마다 각도·자세·전체 스트로크를 중복 탐색하고, 33ms 입력 제한 및 서서 이동 중 불필요한 샷 계산이 남아 있었다. 최종 요청 방향 우선 검사, 이전 유효 자세 재사용과 실패 시 전체 탐색, 최소 스트로크 후보 검사 후 최종 최대 범위 검사, 폐기 요청 취소, 프레임별 입력/UI 통합으로 변경했다. 숨겨진 구형 시각 모델의 갱신을 제거했으며 실제 표시 손/팔, 물리 커널, 그래픽 품질, FOV와 경기 규칙은 유지한다.

동일 1280×720/DPR1/8초 재현에서 입력 처리→렌더 제출 p95는 1,225.2→21.1ms, 완료된 자세 요청 평균은 476.1→2.32ms였다. FPS는 양쪽 약60으로, 기존에는 높은 FPS에서도 조준 결과가 늦게 반영됐음을 구분한다. 취소 작업과 표본 수, GPU 시간 및 재현 한계는 DRAG_PERFORMANCE.md에 기록했다. 실제 마우스 왕복, 정지/재개, 서서 이동, 쿠션 근접 자동 각도와 타격을 실행하고 연속 영상을 보관했다. 실물 모바일은 미검증이며 모바일 화면 비율과 공통 touch 입력 경로를 에뮬레이션했다. 배포하지 않았다.


## 국내식 4구 중대 규격과 코너 정합성 · 2026-12-10

기존 대대 2840×1420/61.5mm 구성을 국내식 중대2448×1224/65.5mm·255g로 변경했다. 제조사 사진과 총판 규격을 대조했으며 외곽2720×1500, 프레임 상단790mm, 코40mm를 사용한다. 기존 메시의 bevel이 외곽을3140×1720으로 늘려 물리 경계와 달랐던 것을 제거했다. 단면을 둘레를 따라 연결해 코너 틈과 겹침을 없애고 내부 직각과 외부 마감, 목재·에이프론·석판·받침을 구분했다. tableGeometry를 큐 충돌/브리지 지지/진단과 공유한다. 기존 반사 알고리즘을 유지하고 비행용 박스는 새 단면을 분할·캐시한다. 일부 단면과 모따기는 실측 도면 없이 추정/보수 근사한 범위다.

실제 게임에서 장/단쿠션 및 코너 밀착구 조준·타격과 턴 전환을 확인했고 녹화/전후 이미지를 보관했다. 두 쿠션의11ms 간격 연속 접촉은 실제 엔진 프레임을 별도로 표시해 대조했다. 새109개 전체 검사와 정적 빌드 통과, 드래그 스트레스 측정60FPS/p99 17.8ms. 이전 손 안정화·자동 각도·카메라·경기 규칙은 유지했다. 한 수 전 복원 후 배치/시점이 남는 사례는 별도 미해결 문제로 TABLE_AUDIT.md에 기록했다. 이번 변경은 로컬이며 배포하지 않았다.


## 조준 자세의 불연속 선택 수정 · 2026-12-10

배포판 실제 드래그에서 시점/팔 위치의 재선택을 확인했다. 초기 solveShot과 Worker 자동 각도의 경로 차이, 이전 자세 실패 후 전역 후보 교체, 이산 목 후보/정렬 나눗셈과 머리 레일 높이의 계단 판정을 정리했다. 초기/진입 계산을 통일하고 드래그는 이전 몸 자세의 국소 연속 해를 사용한다. 이전 각도에서 연결된 구간을 따라 자동 각도를 바꾸며, 연결되지 않는 자세로 튀는 대신 방향 경계에서 멈춘다. 대기 입력의 이전 yaw도 표시된 몸 자세와 함께 갱신한다. 감도나 카메라 지연 보간을 추가하지 않았다.

일반·장애물·장쿠션·코너의 실제 마우스 드래그와 역방향 복귀를 확인했다. 새 검사는 정지 입력 드리프트, 실제 Worker 경계/왕복과 고정 발·큐 충돌을 포함한다. 전체112개와 빌드 통과, 8초 재현60FPS/프레임p99 17.3ms/입력→렌더p95 20.7ms. 자세가 연결되지 않는 방향을 막으므로 기존보다 조준 범위가 보수적일 수 있다. 상세와 영상 한계는 AIM_CONTINUITY.md에 기록했다. 이번 수정은 로컬이며 아직 배포하지 않았다.

## 2026-12-11 · PC FPS controls
- Implemented independent Pointer Lock head look, free gaze-relative standing WASD, constrained slow aim-body movement, Space posture toggle, Shift cue yaw/base elevation, Ctrl tip and direct left-held cue stroking. Legacy pointer aim drag and release-power inputs removed.
- Reused continuous posture/auto elevation, stable local arm and original simulation/match systems; no table, room, avatar or physics kernel changes. Removed forced cue-ball standing orbit/automatic return for deliberate FPS movement.
- Real Windows Chrome Pointer Lock and native input worked after fixing fullscreen activation order and trusted accessibility keys with empty scan codes. Actual left-held forward drag produced score +1 / continuation. Browser replay verified exact head-only shot invariants and full turn progression.
- See FPS_CONTROLS.md for input units, proof/limits and remaining long-hold/Ctrl+W/stress checks. Local work only; not deployed.

- Final local validation: `npm test` 120/120 passed; `node tools/build.mjs` passed; `git diff --check` clean. Local replay canvas recording: `review-evidence/fps-input-replay.webm` (explicit input replay, not native Pointer Lock recording).

## 2026-12-11 · PC FPS HUD
- Replaced the gameplay button/card layout with panel-free left controls, right cue angle/tip, and top-centre match information. Settings and diagnostic controls remain in the Esc/practice menu; no gameplay/camera/physics/avatar/room changes.
- Added F1 guide visibility, subtle current-input emphasis, context-specific guide rows, live applied angle/auto indicator, active cue-ball colour and final-result/streak feedback.
- HUD writes only changed text/attributes; no HUD node recreation. Standing guidance was compacted after visual inspection.
- Captured actual game standing/aim screens at 1920×1080, 2560×1440 and 3440×1440. In-app browser existing posture callbacks and explicit input replay were used; this turn did not repeat native Pointer Lock gameplay.
- Local checks: 124/124 tests passed, static build passed. HUD mean update 0.044–0.082ms across idle/aim/elevation profiling, approximately 60FPS. Input replay kept HUD bounds constant within each posture (0px drift; no root replacement). Not deployed.


## 2026-12-11 · Input/state recovery
- Reproduced a renderer-stopping error before changing gameplay: prolonged cue turn, reversal and elevated-cue input published a failed continuity result without `axis`; `update()` threw and Three.js animation stopped. Subsequent input still changed data, but the view/head transition never advanced.
- Pose publication is now transactional: validate complete, feasible geometry; retain the last certified pose and restore its yaw/tip/base angle on rejection/error. Changing to body/tip or standing cancels superseded work rather than discarding the recovery input. Reversing from a boundary starts at the displayed yaw rather than accumulated unreachable yaw.
- Posture jobs carry request IDs; cancelled same-key replies cannot overwrite a new aiming session. Worker errors/timeouts release the request; an 8s watchdog recreates a stalled worker. No ball physics kernels changed.
- Pointer unlock, blur and hidden-page transitions discard queued fine input, reset hold acceleration and release a manual stroke once. Space flushes pending fine input before changing posture. Reset/layout/undo invalidate posture work and delayed turn completion; failed shot computation releases the held stroke.
- Explicit elevation input contributes to the existing angular continuity envelope; automatic elevation during yaw retains the previous strict continuity rule. Hand/avatar rendering and HUD styling are unchanged by this stability task; prior uncommitted HUD work is retained.
- Browser evidence and limitations are recorded below in TEST_RESULTS.md. Local only; no deployment performed.


## 2026-12-11 · Look, aim movement and manual strokes
- Lowered head sensitivity to 70%, independently increased cue displacement to 1.8 mm/pixel. Aim walking is 30% of standing speed; removed the unrelated 18cm movement fence while retaining geometric feasibility and continuous pose reuse.
- Replaced 40ms signed-travel averaging with contact-segment velocity before follow-stop clipping. Existing speed/geometry caps remain. Added subminimum contact-plane rest, final-forward-leg metadata, and bounded velocity/acceleration samples. No technique force/rotation multipliers.
- Added a held-stroke-only transparent range HUD: back/front limits, fixed contact plane, current cue gap/follow and speed; narrow-space WASD advice. No room/rules/avatar/FOV changes.
- Background in-app browser only, with the production controller/renderer/worker driven by explicit input replay. Weak/medium/strong, rail/corner, smooth acceleration, short withdrawal, repeated practice, long follow and high-angle/noncentral contact were exercised. Native Chrome was not used; hardware mouse feel remains unverified. Local code only; not deployed.


## 2026-12-11 · Aim movement basis and extended local arm
- Standing movement retains head yaw. Aim movement now uses the accepted cue frame yaw, independent of head turns; 30% standing speed and modifier arbitration remain unchanged.
- The old local arm ignored virtual shoulders. A whole-arm rotation trial extrapolated the asset's shorter shoulder-hand reach above the head; rejected after actual browser inspection. The final arm uses a bounded two-link pose toward the virtual shoulder/hand with downward elbow, preserving original bone lengths and the fixed distal hand vertex. An analytic head-to-arm clearance blend retains the proven baked pose when the 160cm asset and 170cm virtual body's reach differ. Camera/eye/FOV are not moved and meshes are not hidden. Identical inputs reuse the pose; no candidate/vertex re-selection.
- Background in-app browser: inspected near entry, normal, forward extension, long-cushion deep and short-cushion deep layouts. The forward trial elbow changed from y=.348 (eye .246) to y=.098; screenshots then showed the arm below the view. A remaining short-end occlusion in the intermediate IK version was found and resolved with head-clearance blending. Final forward/short-end screens were rechecked.
- Head-turned S movement on a +Z cue moved x=0, z=-.13879 over ~.4s with unchanged tip. A new controller regression checks standing gaze vs aim cue basis, 30% speed, and head independence. Existing actual-GLB contact-vertex/joint continuity regression passed.
- These are real renderer/developer input replay checks, not native Pointer Lock hand-feel or exhaustive all-pose collision validation. Broader hardware performance remains unmeasured. Local checks are followed by Pages deployment at user request.


## 2026-12-11 · Horizontal stroke input
- Changed only the held-mouse adapter: -movementX feeds the unchanged stroke integrator. Left retracts, right advances; vertical-only events are fully ignored, including timing/history. Look input outside strokes, physical speed/range/impulse and follow logic are unchanged. Updated guide/menu/accessibility text and developer replay input axes. Regression checks horizontal reversal/contact, vertical isolation and frozen view.


## 2026-12-11 · Main game shell, modes, preferences and contact shadows
- Added a room-backed typographic main menu (practice, versus, settings, controls), local setup with names/target, AI/online explicitly marked coming soon, and an Esc pause menu. Main menu camera is presentation only; gameplay camera, body/aim and physical kernels are retained.
- Session mode is explicit. Practice resolves reference feedback while keeping the same cue/turn and no winner. Local retains the existing rules. Player records carry id/name/cue/color; the current avatar and both shared-material first-person arms are tinted with the cue color without changing rig/mesh/outline.
- Nine preferences (look, standing/aim movement, yaw, elevation, tip, stroke, graphics, volume) persist in localStorage with default restoration. Defaults retain current controls. Low/medium/high adjust render resolution/shadows; sound gain uses the saved volume, including safe mute.
- Pause freezes simulation playback and body transitions; focus/lock cleanup uses the existing controller. Restart aborts pending shots; practice repeat can abort an in-flight shot and restore its snapshot. Placement uses the existing validated coordinate editor; advanced diagnostic UI is collapsed.
- Actual background UI checks: main/settings/versus/local form, names 민수/지수 and target=3 in HUD, sensitivity changed 1.54->1.55 and persisted after reload, defaults restored, practice editor/coordinate entry, controls screen, menu return. Browser input actions sometimes timed out after taking effect; DOM state was checked instead of blindly repeating. The background browser denied Pointer Lock (not granted); native lock/fullscreen resumption and hardware feel are not claimed as verified this task.
- Real worker/controller/render replay: six shots across practice/local with foul, miss and score. Practice always kept white, winner=null; local foul/miss selected yellow player 지수/#e7b72d, score at target1 selected white winner. All shots completed with no uncaught errors. Practice restoration matched all four pre-shot positions; a 1.2s paused playback retained exactly the same positions. Replay uses subdivided 8ms mouse packets because background RAF throttling can otherwise turn an artificial one-packet replay into a false idle flick. Early coarse replays correctly produced additional fouls and were not counted as score verification. Evidence: ignored review-evidence/shell-modes.json.
- Contact shadows: preserved directional shadow maps and added a shared small radial opacity map with a dark filled center and feathered edge. It follows the projection of ball height along the actual directional light and fades/spreads in flight. A first centered blob still left a ring in a close-up and was corrected for light projection and stronger inner density; final near-cue screenshot showed a filled dark contact area. This changes rendering only.
- Unit suite and static build are run before Pages deployment; no AI/network gameplay implemented. Remaining limits include unverified native menu Pointer Lock interactions, hardware quality settings, and exact cross-device rendering appearance.

- Final local checks: 142/142 Node tests passed; build and whitespace checks passed. Additional mid-shot repeat replay restored the exact pre-shot ball positions with no errors (review-evidence/shell-midshot.json). Main/setup/settings/editor/controls were observed in the background browser; native Pointer Lock remains unverified in this environment.


### 2026-12-11 · Yellow opening and drag placement
- Practice now starts from the supplied photo layout: white and red on the left, the second red on the right with yellow slightly above it. Positions are proportional to the existing regulation-sized playing surface; ball size and physics are unchanged.
- New sessions and restarts begin with yellow (both practice and local). Practice HUD follows the yellow player; existing rule-resolution API and scoring logic remain unchanged.
- Replaced numeric coordinate entry with an overhead canvas editor. Select/drag balls, then apply. Pointer capture preserves the grab offset; cushion boundaries clamp the ball centre and overlapping placements are rejected. No placement work runs in the gameplay render loop.
- Background in-app browser: visually confirmed photo layout, yellow cue/HUD, dragged white and yellow, applied, closed/reopened to confirm positions, attempted overlap/outside drag, restored opening layout, and confirmed local yellow first turn. Native Pointer Lock remains unavailable in this browser; no stroke/hardware-play claim is made for this change.
- Existing 142 tests passed; 3 additional placement checks cover the photo layout, physical boundaries/overlap, and pointer capture/offset/end behavior. Build and whitespace checks passed.
### 2026-12-12 · Aim adjustment and live cue contact

- Manual movement, angle and tip edits request a worker pose at the current horizontal aim. Requested feet and angle are distinct from the committed pose. The solver prefers the requested stance and may try small reachable offsets for angle or tip edits. Previous bridge and body data seed the next pose.
- The worker now advances manual shots against the cue's rendered movement and generates a separate post-impact contact event. Match scoring deducts at most once and gives that event precedence over a score. Practice shows a cue foul and retains the player and score.

### 2026-12-12 · Direct cue keys and first-input response

- Q/E controls cue direction, R/F controls elevation and Shift+WASD controls the tip while aiming. The in-game guides and settings labels show these bindings.
- The first cue raise starts from the applied elevation. Keydown submits a fine step with subsequent hold travel integrated against elapsed time. Keyup submits the last input interval. Independent channels share a single worker request when used together.

### 2026-12-12 · Soft low-poly neighborhood billiards room

- Rebuilt the room around a single-table circulation loop. Rounded upholstery, wood mouldings, matte enamel, frosted entrance and windows, a suspended table light, soft seating, a cue rack and a drink counter use an original shared color palette. The wall-mounted score display reads the match's actual score and turn.
- The rounded boxes use 44 triangles each. Static geometry is merged by shared finish and the graphics share a sign atlas. Floor shading is baked into the tile texture to preserve wall, furniture and table contact on low quality. Existing quality controls still govern shadow maps and render scale.
- Large furniture uses common floor-plan data for geometry, floor shading and walking collision. Standing-to-aim candidate steps avoid furniture. No external 3D assets or textures were added.


### 2026-12-12 · Continuous Q/E aiming

- Q/E starts each adjustment from the last valid cue direction. Delayed worker replies cannot overshoot the current input after a reversal, and opposite taps that cancel preserve the current pose.
- Small horizontal changes reuse the existing stance and search a connected range around the last applied elevation. Each pose still passes the usual cue clearance and support checks.


### 2026-12-12 · Practice repeat and pause window

- Z restores the previous shot through the existing practice history, with a brief shortcut hint after the balls stop. Local matches and active strokes ignore the shortcut.
- Escape opens a centered pause dialog over the current room view. Settings and controls use the same dialog in a session, and the repeat action is disabled when no shot is available.


### 2026-12-12 · Single cue impact during follow-through

- Root cause was a second, normal-only impact scheduled at 1 ms during the original tip contact. The rigid cue reused full forward drive even though the first impulse had already transferred axial momentum to the ball.
- Preserve the original cue/ball impulse and classify the remaining closed contact as the same hit. Limit the original forward leg by axial recoil, keep the swept collider for separated hits and report its actual offset to the renderer.


### 2026-12-12 · Eye alignment during aim movement

- Position-only aim moves keep the applied cue elevation whenever it has a usable stroke and prefer a connected stance with the eye over the physical cue shaft. Camera comfort alone does not raise the cue. At a physical limit the solver may use the nearest valid elevation, and releases an elevation adjustment in connected steps toward the player's setting.
- Around corners, the stance rotates inward with foot travel. A disconnected pose or a stale result following a movement reversal leaves the last accepted shooting stance in place.

### 2026-12-12 · Aim entry and foot movement recovery

- Space favors a comfortable eye position close to the shaft, with a cost for extra foot travel. The default view follows the accepted aiming posture. Mouse motion releases the view and right-click restores it. The camera follows the virtual eyes and the physical cue heading remains independent.
- When a foot step has no pose inside the normal continuity budget, try the closest checked body at the same cue angle with bounded eye and shoulder travel. This recovers a valid short-rail step without choosing a steeper cue or allowing a collision.

### 2026-12-12 · Eye alignment during cue turns

- The aim entry score favors a centered eye with room for lateral neck movement. Small Q/E turns prefer a bounded neck movement toward the new axis. The torso can keep its prior heading if the cue rotation would move the eye farther from the shaft. The last physically feasible side view remains available when the neck reaches its limit.

### 2026-12-12 · Cue turns after a foot adjustment

- Carry the accepted stance base and usable viewing position into the next cue turn. When the fast cue-only search cannot continue after moving, reuse the local body search within the same continuity limits and verify the stroke envelope. Store the feet from the certified pose so a superseded movement target cannot become the next stance.

### 2026-12-12 · Sideways aim movement stops at eye alignment

- A/D preserves the shot axis and stops at the last stance with the eye within 3 mm of that axis. A stance that already starts off-axis can take steps that improve alignment. At the boundary, the HUD briefly points to Space for a larger stance change. A queued Q/E tap is evaluated from the accepted feet even when the lateral step was capped.

### 2026-12-12 · Readable stroke markers

- The stroke HUD marks cue-ball contact with a mint diamond above the track and the moving cue position with a larger outlined white circle on the track. The contact diamond stays visible when the cue reaches it.

### 2026-12-12 · Lowest angle on a fresh aim

- Entering aim with Space resets the requested angle to 0°. Nearby playable stances are ranked by view comfort, then by the smallest applied cue angle. The model searches upward only as needed for a usable shot. R/F can raise or lower the angle within the usual stance and collision constraints.

### 2026-12-12 · Near-vertical massé

- Raised the player and simulation cue elevation cap to 89°. The existing bridge, stroke envelope and collision checks still apply at high angles. Raised the overhead fixture 20 cm to clear the near-vertical backswing with the standard cue.

### 2026-12-12 · Strong steep draw strokes

- Ease out the low-angle strength penalty across 60–80° so a steep downward stroke can use the same axial acceleration budget. The bridge's stability and the verified backswing still constrain tip speed. The transition is a player-strength estimate. The strike and ball motion use the existing contact model.
