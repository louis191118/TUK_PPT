# 단계 `review` — 독립 평가 — 새 맥락의 reviewer가 채점 기준으로 점수를 매기고, 사용자가 반영할 개선안을 고른다

부르는 법: `/tuk-ppt review`

CLI는 `node "$KIT/scripts/deck.mjs"`.

1. 최신 `deck/reviews/<날짜>/`에 모든 단계 캡처가 있는지 확인한다(없으면 `/tuk-ppt check`부터).
2. `reviewer` 에이전트를 띄운다. 프롬프트에는 **파일 경로만** 준다(brief, 캡처 폴더, slides/, deck.json). 만든 이유·고민은 주지 않는다.
3. `evaluation.md`를 읽고 개선안을 사용자에게 보여 준 뒤 **V1·V2**를 묻는다.
4. 반영하기로 한 것을 `decisions.md`에 원문과 함께 쌓고, outline·slides 기획부터 고친 뒤 `/tuk-ppt build <slug>`로 다시 만든다.
5. 남은 일(발표자 이름, 리허설, 실물 확인 등)을 `STATE.md`의 열린 문제로 옮긴다.
6. 완성된 웹 덱을 넘긴다: `deck.mjs serve` 주소(로컬 호스트), 배포했으면 그 주소를 주면서 **E1**("PPT 파일로도 만들까요?")을 묻는다. 한계(글자는 그림이라 PPT에서 못 고침, 상호작용은 녹화본, 파일이 큼)를 같이 말한다. 만든다면 [pptx.md](pptx.md)를 따른다. 답은 `decisions.md`에.
   - 이 질문은 `review` 밖에서도 덱을 최종으로 띄우거나 배포 주소를 줄 때마다 한 번 한다(이미 답했으면 다시 묻지 않는다. 덱을 크게 고친 뒤 PPT를 이미 만들었다면 "PPT도 다시 만들까요?").
