// 하루 5문장씩 보여줄 생활 영어 문장 [영어, 한국어]
// 5문장씩 한 묶음이며, 날짜가 바뀌면 다음 묶음으로 넘어갑니다.
const SENTENCES = [
  // 1일차 — 아침
  ['I overslept this morning.', '오늘 아침에 늦잠 잤어.'],
  ['Can you give me a ride to school?', '학교까지 태워 줄 수 있어?'],
  ['I need a cup of coffee to wake up.', '잠 깨려면 커피 한 잔이 필요해.'],
  ['What time does the class start?', '수업 몇 시에 시작해?'],
  ['I will be there in ten minutes.', '10분 안에 도착할게.'],
  // 2일차 — 학교
  ['Could you explain that again?', '그거 다시 설명해 주실 수 있나요?'],
  ['When is the assignment due?', '과제 마감이 언제야?'],
  ['I am working on a team project.', '팀 프로젝트를 하고 있어.'],
  ['Let me check my schedule first.', '먼저 일정 좀 확인해 볼게.'],
  ['Do you want to study together?', '같이 공부할래?'],
  // 3일차 — 식사
  ['What do you feel like eating?', '뭐 먹고 싶어?'],
  ['I will have the same, please.', '저도 같은 걸로 주세요.'],
  ['Can I get this to go?', '이거 포장되나요?'],
  ['This place is always crowded.', '여기는 항상 사람이 많아.'],
  ['Let us split the bill.', '나눠서 계산하자.'],
  // 4일차 — 돈
  ['I am trying to save money.', '돈을 모으려고 노력 중이야.'],
  ['That is a little out of my budget.', '그건 내 예산을 조금 넘어.'],
  ['Is there a student discount?', '학생 할인 있나요?'],
  ['I spent too much this week.', '이번 주에 돈을 너무 많이 썼어.'],
  ['Can I pay by card?', '카드로 계산해도 되나요?'],
  // 5일차 — 약속
  ['Are you free this weekend?', '이번 주말에 시간 있어?'],
  ['Something came up, so I cannot make it.', '일이 생겨서 못 갈 것 같아.'],
  ['How about meeting at six?', '6시에 만나는 거 어때?'],
  ['Sorry I am late.', '늦어서 미안해.'],
  ['Let me know when you get there.', '도착하면 알려 줘.'],
  // 6일차 — 감정
  ['I am so stressed out these days.', '요즘 스트레스를 너무 많이 받아.'],
  ['That made my day.', '덕분에 오늘 하루가 즐거워졌어.'],
  ['I cannot wait for the vacation.', '방학이 너무 기다려져.'],
  ['Do not worry about it.', '신경 쓰지 마.'],
  ['I am proud of myself today.', '오늘은 내가 자랑스러워.'],
  // 7일차 — 건강
  ['I should go to bed early tonight.', '오늘 밤엔 일찍 자야겠어.'],
  ['I have been working out lately.', '요즘 운동하고 있어.'],
  ['I think I am catching a cold.', '감기에 걸리는 것 같아.'],
  ['Drink more water.', '물을 더 마셔.'],
  ['Take a break for a moment.', '잠깐 쉬어.'],
  // 8일차 — 일 / 알바
  ['I work part-time at a cafe.', '카페에서 아르바이트해.'],
  ['Can I take tomorrow off?', '내일 쉬어도 될까요?'],
  ['I will get it done by Friday.', '금요일까지 끝낼게요.'],
  ['Let me think about it.', '생각해 볼게.'],
  ['Thank you for your help.', '도와줘서 고마워.'],
  // 9일차 — 길 / 이동
  ['How do I get to the station?', '역까지 어떻게 가나요?'],
  ['Is it within walking distance?', '걸어갈 수 있는 거리예요?'],
  ['The bus is running late.', '버스가 늦게 오고 있어.'],
  ['I missed my stop.', '내릴 정류장을 놓쳤어.'],
  ['It takes about twenty minutes.', '20분 정도 걸려.'],
  // 10일차 — 계획
  ['My goal is to read one book a month.', '내 목표는 한 달에 책 한 권 읽기야.'],
  ['I keep putting it off.', '자꾸 미루게 돼.'],
  ['Let us start with something small.', '작은 것부터 시작하자.'],
  ['I finally finished it.', '드디어 끝냈어.'],
  ['Every day counts.', '하루하루가 소중해.'],
  // 11일차 — 대화
  ['What do you mean by that?', '그게 무슨 뜻이야?'],
  ['That makes sense.', '그거 말 되네.'],
  ['I totally agree with you.', '완전 동의해.'],
  ['Could you speak a little slower?', '조금만 천천히 말해 줄래요?'],
  ['How do you say this in English?', '이거 영어로 어떻게 말해?'],
  // 12일차 — 마무리
  ['It was a long day.', '긴 하루였어.'],
  ['I did my best.', '최선을 다했어.'],
  ['See you tomorrow.', '내일 봐.'],
  ['Have a good night.', '좋은 밤 보내.'],
  ['Tomorrow is another day.', '내일은 또 새로운 날이야.'],
];
