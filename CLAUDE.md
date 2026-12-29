# 디렉터스 컷

- 제안하거나 묻기 전에 `docs/decisions.md`를 먼저 읽는다. 실제 영화와 이 게임이 다른 점, 사용자가 이미 정한 것이 있다. 적힌 것은 다시 묻지 않고, 새로 정해지면 바로 적는다 (사용자 결정)

## 실제 사실과 게임 설정 나누기

- 개발 중에 역사적 사실이나 실무 요소(영화·연극 제작 절차, 직무, 용어 등)가 나오면 바로 만들지 않는다. 먼저 사실관계를 조사할지 사용자에게 묻는다 (사용자 결정)
- 조사한 뒤에는 어디까지 실제대로 하고 어디부터 게임 설정으로 할지 사용자가 정한다. 에이전트가 정하지 않는다 (사용자 결정)
- 조사는 원문을 열어 확인한 내용만 쓴다. 검색 요약만 본 것, 열지 못한 것은 그렇다고 적는다
- 조사 결과는 `docs/research/`에 주제별 파일로 남긴다. 같은 주제를 다시 다루면 그 파일부터 읽는다
  - `docs/research/film-theater-production.md` — 실제 영화·연극 제작 과정, 부서장 역할과 지시 체계
  - `docs/research/camera-and-shooting.md` — 카메라, 샷, 동선 평면도, 조명, 컷신 (촬영 화면 설계의 근거)
  - `docs/research/actor-role-preparation.md` — 배우의 배역 준비 방법 (AI 배우 맥락 설계의 근거)
  - `docs/research/screen-acting-detail.md` — 화면 연기의 세부: 시선, 웃음, 깜빡임, 울음, 말투 (배우 표정과 목소리의 근거)
  - `docs/research/actor-look-methods.md` — 배우를 반실사 그림처럼 보이게 하는 방법 비교 (배우 겉모습의 근거)
  - `docs/research/actor-personas-public.md` — 실존 배우의 공개된 배역 이력 (배우 페르소나 시험용)
