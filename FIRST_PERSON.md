# First-person composition contract

> 최신 신체 자세·카메라 구조: [BODY_POSTURE.md](BODY_POSTURE.md). 이 문서의 이전 카메라/큐 축 강제 정렬·고정 눈 거리·기울기 반경 설명은 새 구조로 대체되었습니다.

> 2026-12-09 최신 변경: 팔·전완과 팔꿈치 IK를 제거하고 사전 정의 손 포즈·비동기 자세 탐색으로 교체했습니다. 아래의 팔/전완 관련 설명은 이전 구현 기록입니다. 현재 구조·FPS·스크린샷은 [BRIDGE_PERFORMANCE.md](BRIDGE_PERFORMANCE.md)를 보세요.

The camera is the virtual player's eye. The hand is not positioned in screen space, and the camera is never moved sideways to display the hand.

1. Ball contact, cue axis, bridge support, anatomical hand and eye use the same metric table coordinate system.
2. In aim, the eye lies behind the rounded tip’s shaft origin with a small superior offset in the cue's sagittal plane. Handedness changes the body/bridge, not a free camera orbit around the hand.
3. The stance search must fit both hands **and** this eye position. An unreachable eye rejects the candidate; a later camera clamp must not silently move the eye away from the cue axis.
4. A normal eye sits roughly 17–22 cm above the cloth, looking along the table. The bridge enters the lower foreground; seeing the entire hand is not a composition goal.
5. Raising the cue raises/rotates the same eye rig within the 170 cm player's head/reach envelope. There is no lateral high-bridge or massé spectator offset.
6. The visible cue tip's finite curved surface touches the selected spherical contact. The same cue axis passes through the thumb/index bridge channel. Neither the hand nor the ball is moved to repair a rendered mismatch.
7. During stroke the bridge and stance are fixed. After follow-through, the hand retracts and the same player straightens at the same ground position. The camera does not follow a ball or move to table centre.
8. Hand geometry uses a licensed skinned anatomical mesh and a connected partial forearm. Scene depth/occlusion naturally limits visibility; there is no separate hand camera, draw-on-top material, or decorative detached hand.

Visual references: user-provided bridge/aim screenshots; [Dr. Dave bridge instruction](https://drdavepoolinfo.com/faq/bridge/); [Virtual Pool 4 official screenshots](https://store.steampowered.com/app/336150/Virtual_Pool_4/); [ShootersPool official FOV demonstration](https://www.youtube.com/watch?v=1KvHDg9QTMA). These are visual references only; no commercial game imagery is shipped.

## 구현 기록 · 2026-12-08

- `firstPersonRig.js`의 눈이 기준입니다. 큐팁 접촉점에서 둥근 팁의 중심축을 구하고, 그 축의 수직 평면에서 일반 뒤쪽 520 mm에서 고각 680 mm·위쪽 115 mm에 눈을 둡니다. 위쪽 오프셋도 큐 각도에 맞춰 회전합니다. 카메라를 손 주위로 공전시키지 않습니다.
- 자세 탐색이 이 눈의 높이·머리/어깨 거리·발에서의 기울기를 만족해야 합니다. 나중에 카메라만 옆으로 제한하는 보정은 제거했습니다. 양손 모두 같은 시선 평면을 씁니다.
- 일반적인 2–5° 조준은 천 위 약 17–22 cm의 눈높이가 됩니다. 높은 각도는 같은 눈 리그를 들어 올리며 서 있을 때 눈높이 1.59 m를 넘지 않습니다. 손과 큐는 조준 자세로 숙이는 동안 숨기고, 눈이 맞춰지면 같은 프레임에 표시합니다.
- 브리지 채널과 큐 축은 일치합니다. 클로즈드 검지는 실제 뼈 길이를 유지하며 감고, 높은 자세는 손바닥 기울기와 손가락 지지 위치를 함께 바꿉니다. 손을 보기 좋게 화면 옆에 배치하지 않습니다.
- 185 mm 해부학 손, 270 mm의 연결된 전완 일부, 61.5 mm 공, 12 mm 샤프트, 1.45 m 큐를 미터 단위로 사용합니다. 전신·전체 팔 렌더링은 없습니다. 전완 후보는 신체·충돌 조건을 먼저 통과해야 하며, 그중 끝면이 시야 밖으로 이어지는 후보를 보조적으로 선호합니다. 화면 좌표로 손을 이동하지 않습니다.
- 큐팁은 곡률 반경 10.6 mm인 유한 구면입니다. 공과 팁의 접선점이 선택한 당점이며, 법선에 따른 팁 중심 이동을 큐·브리지·눈에 함께 적용합니다. 공 위치를 옮겨 맞추지 않습니다.
- 작은 피부 겹침에는 최대 약 5.2 mm의 제한된 접촉 보정을 적용합니다. 큐가 움직일 때 샤프트의 실제 두께에 맞춰 갱신하고, 손가락 뼈와 지지 위치는 고정합니다. 천 침투 보정은 3.1 mm 이내입니다. 이는 가죽/피부의 실제 탄성 물리 계산이 아닙니다.
- 타격 후 발을 고정하고 그 발에 대한 머리 오프셋만 서 있는 눈높이로 보간합니다. 공을 추적하거나 테이블 가운데로 이동하지 않습니다.

## 남은 시각적 한계

65–80°와 강한 손목 회전에서는 피부 주름·엄지 관절 주변이 각지거나 당겨 보일 수 있습니다. 사진을 이용한 피부 텍스처나 실측 손 관절 한계는 적용하지 않았습니다. 불가능한 자세를 가시성 점수로 허용하지 않습니다. 그래도 끝단이 화면에 들어오는 일부 쿠션 밀착·고각 배치에서 사용하던 손 렌더링 생략은 제거했습니다. 지지/샷 제약은 그대로 계산하며 카메라는 움직이지 않습니다. 이 가시성 제한을 없애려면 전완 메시와 자세 후보를 더 보완해야 합니다. 검사한 배치에서는 정점과 큐/천/공 간격을 확인했으며, 모든 삼각형과 모든 자세 전환의 연속 충돌을 보장하는 검사는 아닙니다.

[실행 화면과 비교 기록](docs/VISUAL_REVIEW.md)에서 일반·높은·쿠션·맛세이·양손·당점·타격 후 캡처를 볼 수 있습니다.

현재 조준 좌표계와 수평 방향 검증은 [AIM_SYSTEM.md](AIM_SYSTEM.md)에 기록했습니다. 주시점은 공 중심에서 별도로 만들지 않으며, `AimFrame`의 큐 축과 같은 수직 평면에 있습니다.

조작 모드는 [AIM_SYSTEM.md](AIM_SYSTEM.md)의 최신 분리 규칙을 적용합니다. 일어서기만 발을 옮기며 조준 중 발은 고정합니다. 모드 전환이나 도달 불가 조준이 발 위치를 자동으로 바꾸지 않습니다.

## 브리지 개선 · 2026-12-09

현재 규칙은 [BRIDGE_SYSTEM.md](BRIDGE_SYSTEM.md)와 [최신 비교 화면](docs/BRIDGE_REVIEW.md)을 우선합니다. 유효한 손을 전완 끝면 때문에 숨기지 않습니다. 큐/눈 관계에서 수직 시선을 계산하고 머리와 양팔의 간격을 검사합니다. 일부 고각 전완 끝면과 피부 접힘은 남은 한계입니다.
