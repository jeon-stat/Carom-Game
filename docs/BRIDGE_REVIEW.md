# 브리지 비교 검토 · 2026-12-09

실제 실행 1280×720, 같은 WebGL 설정입니다. 오른손잡이의 왼손 브리지와 대칭 오른손 브리지를 모두 캡처했습니다. 20개 배치 × 양손 × 눈/측면/상단 = 120개 원본 화면을 검토했습니다. 측면/상단은 개발자 전용이며 실제 플레이 시점이 아닙니다.

각 비교 이미지는 왼쪽 위: 오른손잡이 눈, 오른쪽 위: 왼손잡이 눈, 왼쪽 아래: 측면, 오른쪽 아래: 상단입니다. 이미지를 클릭하면 크게 볼 수 있습니다. 실제 사진의 관절·지지 형태와 비교한 관찰은 각 링크 아래에 기록했습니다. 참고 원본은 해당 저작자의 페이지에서 확인하며 게임 자산에 포함하지 않습니다.

## 일반 클로즈드

[실제 레퍼런스](https://www.pooldawg.com/article/the-bridge-to-victory/) — 클로즈드 단계 5: 검지 루프와 엄지/중지, 천의 지지점. 게임도 검지와 엄지의 안내를 유지하지만 피부 주름은 단순합니다.

![일반 클로즈드 비교](screenshots/bridge-review/closed.jpg)

## 높은

[실제 레퍼런스](https://www.pooldawg.com/article/the-right-bridge-for-the-job/) — 손끝으로 지지점을 들어 올리는 Elevated Bridge 사진. 게임은 같은 손 크기에서 손바닥 회전·손끝 지지를 변화시킵니다.

![높은 비교](screenshots/bridge-review/elevated.jpg)

## 뒤 장애물

[실제 레퍼런스](https://www.pooldawg.com/article/the-right-bridge-for-the-job/) — 장애물 공 위/옆으로 손끝을 놓는 사진과 비교. 게임의 공·큐·피부 간격은 별도 정점 검사하며 37° 일부에는 전완 끝면이 남습니다.

![뒤 장애물 비교](screenshots/bridge-review/over-ball.jpg)

## 쿠션

[실제 레퍼런스](https://www.pooldawg.com/article/the-right-bridge-for-the-job/) — Closed Rail Bridge의 낮은 안내 관계. 손가락을 일반 루프로 억지로 감지 않고 프레임과 각 손끝의 높이를 검사합니다.

![쿠션 비교](screenshots/bridge-review/rail.jpg)

## 쿠션 완전 밀착

[실제 레퍼런스](https://www.pooldawg.com/article/the-right-bridge-for-the-job/) — Open Rail Bridge의 제한된 상단 접촉과 비교. 게임도 상단 0.4R에서 낮은 7° 지지를 선택합니다. 중앙 당점은 현 인체/손 모델에서 약 24°가 필요합니다.

![쿠션 완전 밀착 비교](screenshots/bridge-review/frozen.jpg)

## 코너

[실제 레퍼런스](https://www.pooldawg.com/article/the-right-bridge-for-the-job/) — 쿠션 지지를 두 축 경계로 확장합니다. 두 레일의 교차와 각 손끝 지지 높이/손목 회전을 함께 검사합니다. 해당 페이지에 별도의 4구 코너 사진이 있는 것으로 주장하지 않습니다.

![코너 비교](screenshots/bridge-review/corner.jpg)

## 맛세이

[실제 레퍼런스](https://drdavepoolinfo.com/faq/masse/technique/) — 페이지의 실제 시연과 비교해 세운 큐, 지지 손과 눈의 관계를 확인했습니다. 고각의 피부 접힘과 일부 전완 끝은 남은 시각적 한계입니다.

![맛세이 비교](screenshots/bridge-review/masse.jpg)

## 수치 요약

실제 UI에서 수집한 40개 조준 상태는 모두 유효했고 FOV는 58°였습니다. 정점 검사 수치는 천/프레임 및 큐 간격이 0.1mm 반올림 이내에서 음수가 아니며, 공 간격 최솟값은 약 7mm였습니다. 이는 관찰한 배치의 결과이며 모든 배치에 대한 보장은 아닙니다.

[전체 요약 JSON](bridge-measurements.json). 원본 수치 진단과 120개 원본 JPEG는 작업 산출물 `outputs/bridge-review/`에 보관합니다. 브라우저는 경고/오류를 보고하지 않았습니다.

| 배치            | 손잡이 | 유형               | 실제 각도 | 높이 mm | 길이 mm | 전완 끝면 |
| --------------- | ------ | ------------------ | --------: | ------: | ------: | --------- |
| b-closed        | left   | CLOSED_BRIDGE      |        5° |    45.6 |   140.0 | 시야 밖   |
| b-closed        | right  | CLOSED_BRIDGE      |        5° |    45.6 |   140.0 | 시야 밖   |
| b-combined      | left   | RAIL_BRIDGE        |       37° |   108.5 |   160.0 | 시야 밖   |
| b-combined      | right  | RAIL_BRIDGE        |       37° |   108.5 |   160.0 | 시야 밖   |
| b-corner-frozen | left   | CORNER_BRIDGE      |       18° |    58.9 |   180.0 | 시야 밖   |
| b-corner-frozen | right  | CORNER_BRIDGE      |       18° |    58.9 |   180.0 | 시야 밖   |
| b-corner        | left   | CORNER_BRIDGE      |       12° |    41.7 |   200.0 | 시야 밖   |
| b-corner-masse  | left   | MASSE_BRIDGE       |       70° |   151.8 |   100.0 | 시야 밖   |
| b-corner-masse  | right  | MASSE_BRIDGE       |       70° |   151.8 |   100.0 | 시야 밖   |
| b-corner        | right  | CORNER_BRIDGE      |       12° |    41.7 |   200.0 | 시야 밖   |
| b-frozen-long   | left   | FROZEN_RAIL_BRIDGE |       24° |    55.1 |   120.0 | 시야 밖   |
| b-frozen-long   | right  | FROZEN_RAIL_BRIDGE |       24° |    55.1 |   120.0 | 시야 밖   |
| b-frozen-short  | left   | FROZEN_RAIL_BRIDGE |       24° |    55.1 |   120.0 | 시야 밖   |
| b-frozen-short  | right  | FROZEN_RAIL_BRIDGE |       24° |    55.1 |   120.0 | 시야 밖   |
| b-frozen-top    | left   | FROZEN_RAIL_BRIDGE |        7° |    28.1 |   120.0 | 시야 밖   |
| b-frozen-top    | right  | FROZEN_RAIL_BRIDGE |        7° |    28.1 |   120.0 | 시야 밖   |
| b-high-15       | left   | ELEVATED_BRIDGE    |       15° |    80.1 |   160.0 | 시야 밖   |
| b-high-15       | right  | ELEVATED_BRIDGE    |       15° |    80.1 |   160.0 | 시야 밖   |
| b-high-24       | left   | ELEVATED_BRIDGE    |       24° |   124.6 |   200.0 | 시야 밖   |
| b-high-24       | right  | ELEVATED_BRIDGE    |       24° |   124.6 |   200.0 | 시야 밖   |
| b-high-30       | left   | ELEVATED_BRIDGE    |       30° |   126.1 |   160.0 | 일부 노출 |
| b-high-30       | right  | ELEVATED_BRIDGE    |       30° |   126.1 |   160.0 | 일부 노출 |
| b-masse-45      | left   | ELEVATED_BRIDGE    |       45° |   121.4 |   100.0 | 일부 노출 |
| b-masse-45      | right  | ELEVATED_BRIDGE    |       45° |   121.4 |   100.0 | 일부 노출 |
| b-masse-60      | left   | MASSE_BRIDGE       |       60° |   159.0 |   120.0 | 일부 노출 |
| b-masse-60      | right  | MASSE_BRIDGE       |       60° |   159.0 |   120.0 | 일부 노출 |
| b-masse-70      | left   | MASSE_BRIDGE       |       70° |   151.2 |   100.0 | 시야 밖   |
| b-masse-70      | right  | MASSE_BRIDGE       |       70° |   151.2 |   100.0 | 시야 밖   |
| b-masse-80      | left   | MASSE_BRIDGE       |       80° |   158.2 |   100.0 | 시야 밖   |
| b-masse-80      | right  | MASSE_BRIDGE       |       80° |   158.2 |   100.0 | 시야 밖   |
| b-over-25       | left   | OVER_BALL_BRIDGE   |       25° |   128.3 |   200.0 | 시야 밖   |
| b-over-25       | right  | OVER_BALL_BRIDGE   |       25° |   128.3 |   200.0 | 시야 밖   |
| b-over-37       | left   | OVER_BALL_BRIDGE   |       37° |   121.5 |   120.0 | 일부 노출 |
| b-over-37       | right  | OVER_BALL_BRIDGE   |       37° |   121.5 |   120.0 | 일부 노출 |
| b-over-45       | left   | OVER_BALL_BRIDGE   |       45° |   123.2 |   100.0 | 일부 노출 |
| b-over-45       | right  | OVER_BALL_BRIDGE   |       45° |   123.2 |   100.0 | 일부 노출 |
| b-rail-long     | left   | RAIL_BRIDGE        |       10° |    23.4 |   140.0 | 시야 밖   |
| b-rail-long     | right  | RAIL_BRIDGE        |       10° |    23.4 |   140.0 | 시야 밖   |
| b-rail-short    | left   | RAIL_BRIDGE        |       10° |    23.4 |   140.0 | 시야 밖   |
| b-rail-short    | right  | RAIL_BRIDGE        |       10° |    23.4 |   140.0 | 시야 밖   |

45° 맛세이 테스트가 ELEVATED_BRIDGE를 선택하거나 쿠션+장애물에서 RAIL_BRIDGE를 선택하는 것은 오류가 아닙니다. 유형명보다 실제 지지면·공간·신체 조건을 우선하며 복합 조건은 선택 이유에 남습니다.

정적 검토용 백스윙/팔로우스루 캡처는 손·큐 관계를 확인하는 도구입니다. 수구가 고정된 이 검토 화면을 실제 타격 후 공 운동으로 해석하지 않습니다. 실제 Worker 샷과 타격 후 동일 자리 기립은 별도로 실행했습니다. 물리 계수와 공 운동 커널은 변경하지 않았습니다.
