/* =========================================================================
   「대나무 숲」 설정 — 여기 한 곳만 고치면 됩니다.

   1) appsScriptUrl
      · 지금 값(2026-12-23): 「대나무 숲」 사연 저장 서버 — Netlify Function + Blobs
          https://reeds-api.netlify.app/api
        (서버 소스·배포: work/reeds-api-20261223/ · 에스더 관리)
      · 비워 두면: 이 브라우저(localStorage)에만 임시 저장 — 테스트·검수용.
   2) showSamples
      · true  : 예시 사연(58건)을 실제 사연 아래에 보여 줍니다.
      · false : 예시를 감춥니다. 실제 사연이 쌓이면 false 로 바꿔 주세요.
                (지금은 2026-12-23 서버 연결 직후 실제 사연이 0건이라 true 로 둡니다.)
   4) links — 하단 연결 버튼 3개 주소

   ※ 전체 사연 열람·사연별 비밀번호 재설정은 관리자 페이지(admin/)에서만 합니다.
      관리자 비밀번호 해시는 admin/admin-key.js 한 곳에만 두었습니다 — 이 파일에는 두지 않습니다.
      서버의 전체 조회 열쇠는 관리자 페이지에서 넣은 비밀번호로 그 자리에서 만들어 씁니다(파일에 두지 않음).
   ========================================================================= */
window.REEDS_CONFIG = {
  appsScriptUrl: 'https://reeds-api.netlify.app/api',
  showSamples: true,
  links: {
    // 릴스 — GV청소년선교회 인스타그램(@gv_youthmission) 릴스 탭
    reels: 'https://www.instagram.com/gv_youthmission/reels/',
    // 유튜브 「청소년 고민 시리즈」 — 청소년 사역 유튜브 채널의 '청소년 고민' 검색 결과. 재생목록이 생기면 그 주소로 바꿔 주세요.
    youtube: 'https://www.youtube.com/@%EB%B0%95%EC%9E%AC%EC%9A%A9%EB%AA%A9%EC%82%AC%EC%B2%AD%EC%86%8C%EB%85%84%EC%82%AC%EC%97%AD/search?query=%EC%B2%AD%EC%86%8C%EB%85%84%20%EA%B3%A0%EB%AF%BC',
    // 웹툰 『빛을 삼킨 소년』 1화
    webtoon: 'https://aichurchsystem.github.io/Church/webtoon/app/'
  }
};

/* 예시 사연 58건 — 2026년 1월부터 12월까지 달마다 5건. 그중 12건은 어른의 사연(엄마 6·아빠 3·기타 3: 조부모 등).
   · 모두 새로 지은 가상의 닉네임·제목·답변입니다(실제 상담 기록을 옮긴 것이 아닙니다).
   · 날짜는 2026년 한 해에 걸쳐 달마다 겹치지 않게 흩어 두었습니다 — 실제 목록이 들어오면 이 배열을 교체하세요.
   · answered: true → 목록에 「상담 완료」로 표시. answer 에는 가상 답변을 저장해 두지만 화면에는 배지만 보입니다.
   · 실제로 남긴 사연은 answered: false → 「상담 중」. 목사님이 답변을 달면 그 사연만 true 로 바뀝니다.
   · body 는 넣지 않습니다(열람 화면에서는 '예시 사연이라 본문이 없어요'로 표시).
   · 배열은 최신이 앞 — 목록도 이 순서대로 보입니다(연번은 오래된 것이 1번). */
window.REEDS_SAMPLES = [
  { id: 'auto-20270102', title: '겨울방학인데 만날 친구가 없어요', nickname: '붕어빵', gender: '남', school: '고', createdAt: '2027-01-02T20:00:00+09:00', answered: false },
  { id: 'auto-20261228', title: '새 학기 반 배정이 벌써부터 떨려요', nickname: '구름양말', gender: '남', school: '중', createdAt: '2026-12-28T04:29:00+09:00', answered: true, answer: '새 반이 낯설어 떨리는 마음은 자연스러워요. 먼저 짝에게 이름을 한 번 물어보는 작은 인사부터 시작해 보면 좋겠어요.' },
  { id: 'auto-20261220', title: '연말인데 나만 아무것도 안 한 것 같아요', nickname: '겨울귤', gender: '여', school: '고', createdAt: '2026-12-20T18:59:10+09:00', answered: true, answer: '연말에는 유독 남들 것만 커 보이기 쉬워요. 올해 버텨 온 하루하루도 분명 쌓여 있으니, 작은 것 하나만 스스로 칭찬해 주세요.' },
  /* 12월 (5) */
  { id: 's01', title: '친구랑 싸웠는데 먼저 말 못 걸겠어요', nickname: '연필심',      gender: '여', school: '중', createdAt: '2026-12-16T20:00:00+09:00', answered: true, answer: '먼저 말을 거는 건 지는 게 아니에요. 용기가 필요한 쪽이 먼저 하는 거예요. 하루만 마음 편히 두고 인사 한마디부터 해 보세요.' },
  { id: 's02', title: '오늘은 이유 없이 좀 싱숭생숭해요',     nickname: '새벽3시',    gender: '여', school: '고', createdAt: '2026-12-14T18:20:00+09:00', level: 'phone', answered: true, answer: '이유 없이 마음이 흔들리는 날도 있어요. 그런 날은 그냥 그런 날이에요. 따뜻한 것 한 잔 하고 일찍 자 보세요.' },
  { id: 's03', title: '엄마한테 숨긴 비밀이 하나 있어요',     nickname: '대나무잎',   gender: '여', school: '중', createdAt: '2026-12-11T21:10:00+09:00', level: 'urgent', answered: true, answer: '말하기 어려운 비밀 하나쯤은 누구나 있어요. 지금은 숨겨 두어도 괜찮아요. 언젠가 말할 수 있는 날이 올 거예요.' },
  { id: 's04', title: '하고 싶은 게 없어요',                  nickname: '무명',       gender: '남', school: '고', createdAt: '2026-12-07T19:40:00+09:00', level: 'urgent', answered: true, answer: '아무것도 하고 싶지 않은 마음도 충분히 그럴 수 있어요. 억지로 좋아하는 걸 찾지 않아도 돼요. 조금 쉬어 가세요.' },
  { id: 's05', title: '야구부에서 벤치만 앉아 있어요',        nickname: '99번',       gender: '남', school: '중', createdAt: '2026-12-02T17:30:00+09:00', level: 'phone', answered: true, answer: '벤치에 앉아 있는 시간도 훈련이에요. 실력이 느는 건 눈에 안 보이는 곳에서 먼저 와요. 오늘 연습 하나만 챙겨 보세요.' },

  /* 11월 (5) */
  { id: 's06', title: '좋아하는 애가 생겼어요',               nickname: '꿈꾸는감자', gender: '여', school: '고', createdAt: '2026-11-25T22:05:00+09:00', answered: true, answer: '좋아하는 마음이 생긴 건 자연스러운 일이에요. 그 마음을 어떻게 할지 서두르지 않아도 돼요. 스스로를 아끼면서 지켜보세요.' },
  { id: 's07', title: '시험 결과 보기가 무서워요',            nickname: '떠는중',     gender: '남', school: '고', createdAt: '2026-11-18T20:15:00+09:00', answered: true, answer: '결과를 보기 전 마음이 제일 무거워요. 그동안 해 온 건 점수와 상관없이 남아 있어요. 결과는 결과일 뿐이에요.' },
  { id: 's55', title: '손녀가 밥을 잘 안 먹어요', nickname: '고2할머니', gender: '여', school: '기타', createdAt: '2026-11-14T19:35:00+09:00', answered: true, answer: '먹는 걸로 다그치면 더 멀어질 수 있어요. 함께 앉아 조금만 먹어 보자고 해 주세요. 마음이 편해지면 밥도 따라와요.' },
  { id: 's08', title: '내일 발표인데 잠이 안 와요',           nickname: '눈감은개구리', gender: '여', school: '중', createdAt: '2026-11-11T23:40:00+09:00', level: 'phone', answered: true, answer: '긴장돼서 잠이 안 오는 건 잘하려는 마음 때문이에요. 숨을 다섯 번 천천히 쉬어 보세요. 내일은 준비한 것만 해도 충분해요.' },
  { id: 's09', title: '친구가 나를 피하는 것 같아요',         nickname: '귤껍질',     gender: '여', school: '중', createdAt: '2026-11-04T18:50:00+09:00', answered: true, answer: '느낌만으로 단정하기는 일러요. 한 번만 담담하게 물어봐 주세요. 생각보다 가벼운 이유일 때도 많아요.' },

  /* 10월 (5) */
  { id: 's10', title: '게임만 하고 싶은 나, 괜찮을까요',      nickname: '레벨7',      gender: '남', school: '중', createdAt: '2026-10-23T16:25:00+09:00', answered: true, answer: '쉬고 싶은 마음은 나쁘지 않아요. 다만 하루에 한 시간은 정해 두면 마음이 더 편해져요. 스스로와 약속해 보세요.' },
  { id: 's11', title: '좋아하는 가수 콘서트 가고 싶어요',     nickname: '노래방1번',  gender: '여', school: '고', createdAt: '2026-10-16T20:35:00+09:00', answered: true, answer: '좋아하는 게 있다는 건 멋진 일이에요. 부모님께 어떻게 말씀드릴지 정리해서 이야기해 보세요. 함께 방법을 찾아보면 좋겠어요.' },
  { id: 's54', title: '진로를 정했다는데 걱정이에요', nickname: '세아이엄마', gender: '여', school: '엄마', createdAt: '2026-10-12T21:25:00+09:00', answered: true, answer: '아이가 정한 길을 먼저 들어 주세요. 걱정은 그다음에 나눠도 늦지 않아요. 응원이 오래 남아요.' },
  { id: 's12', title: '꿈이 자꾸 바뀌어요',                   nickname: '멈추지않는파도', gender: '남', school: '고', createdAt: '2026-10-09T19:05:00+09:00', answered: true, answer: '꿈이 바뀌는 건 여러 가지를 겪고 있다는 뜻이에요. 지금 마음에 끌리는 걸 하나씩 해 보세요. 서두르지 않아도 괜찮아요.' },
  { id: 's13', title: '중간고사 끝나고 나서 더 힘들어요',     nickname: '시험기간',   gender: '여', school: '중', createdAt: '2026-10-02T21:45:00+09:00', answered: true, answer: '시험이 끝나면 힘이 빠지는 게 당연해요. 잘 버텨 낸 자신을 먼저 칭찬해 주세요. 오늘은 아무것도 안 해도 괜찮아요.' },

  /* 9월 (5) */
  { id: 's14', title: '교회 가는 게 요즘 부담스러워요',       nickname: '창가자리',   gender: '여', school: '고', createdAt: '2026-09-25T17:10:00+09:00', answered: true, answer: '부담을 느끼는 마음도 솔직하게 괜찮아요. 억지로 마음을 만들지 않아도 돼요. 편하게 이야기할 수 있는 어른과 한 번 나눠 보세요.' },
  { id: 's15', title: '짝이 바뀌고 나서 말을 안 해요',        nickname: '자리바꿈',   gender: '남', school: '중', createdAt: '2026-09-18T20:20:00+09:00', answered: true, answer: '어색해서 말을 못 거는 경우가 많아요. 먼저 한 가지만 물어보는 것만으로도 달라져요. 작게 시작해 보세요.' },
  { id: 's16', title: '용돈이 모자라서 아르바이트 하고 싶어요', nickname: '주머니',    gender: '남', school: '고', createdAt: '2026-09-11T18:05:00+09:00', answered: true, answer: '스스로 벌어 보고 싶은 마음은 대단해요. 다만 지금은 공부와 균형이 먼저예요. 부모님과 함께 계획을 세워 보세요.' },
  { id: 's57', title: '손주와 대화가 끊겼어요', nickname: '고3할아버지', gender: '남', school: '기타', createdAt: '2026-09-08T20:05:00+09:00', answered: true, answer: '물어보는 것보다 들어 주는 게 먼저예요. 관심 있는 걸 하나 배워 두시면 이야깃거리가 생겨요. 조금만 기다려 주세요.' },
  { id: 's17', title: '거울 보는 게 싫어요',                  nickname: '반달',       gender: '여', school: '중', createdAt: '2026-09-03T22:30:00+09:00', level: 'urgent', answered: true, answer: '지금 모습이 마음에 안 드는 날도 있어요. 그래도 당신은 지금 그대로 괜찮은 사람이에요. 거울보다 마음을 먼저 봐 주세요.' },

  /* 8월 (5) */
  { id: 's18', title: '친한 친구가 다른 애랑만 다녀요',       nickname: '이어폰',     gender: '여', school: '고', createdAt: '2026-08-27T19:55:00+09:00', answered: true, answer: '친구에게도 다른 친구가 생길 수 있어요. 그건 당신이 부족해서가 아니에요. 다른 자리에서도 마음을 나눠 보세요.' },
  { id: 's19', title: '여름방학 숙제를 하나도 못 했어요',     nickname: '오후네시',   gender: '남', school: '중', createdAt: '2026-08-19T15:40:00+09:00', answered: true, answer: '남은 날이 있다면 오늘 하나만 시작해 보세요. 다 못 해도 괜찮아요. 시작한 사람이 결국 끝내요.' },
  { id: 's20', title: '전학 간 학교에서 아직 친구가 없어요',  nickname: '세번째교실', gender: '여', school: '중', createdAt: '2026-08-12T20:50:00+09:00', answered: true, answer: '새 학교에서 친구를 만드는 데는 시간이 걸려요. 하루에 한 번 웃어 보는 것부터 해 보세요. 마음이 통하는 사람은 꼭 나타나요.' },
  { id: 's53', title: '방학 동안 하루 종일 누워 있어요', nickname: '중3아빠', gender: '남', school: '아빠', createdAt: '2026-08-08T17:45:00+09:00', answered: true, answer: '쉬는 시간이 필요한 걸 수도 있어요. 다만 밖에 나가는 작은 약속을 하나 만들어 보세요. 함께 걸어 주는 것도 좋아요.' },
  { id: 's21', title: '기도하면 정말 들리나요',               nickname: '조용한책상', gender: '남', school: '고', createdAt: '2026-08-04T23:15:00+09:00', answered: true, answer: '확신이 서지 않아도 괜찮아요. 그냥 이야기한다는 마음으로 해 보세요. 마음이 조금 가벼워지는 것만으로도 의미가 있어요.' },

  /* 7월 (5) */
  { id: 's22', title: '부모님이 내 얘기를 자꾸 남한테 해요',  nickname: '홍차',       gender: '여', school: '고', createdAt: '2026-07-24T18:40:00+09:00', level: 'phone', answered: true, answer: '자랑하고 싶은 마음이 앞선 걸 수도 있어요. 불편한 점은 차분하게 말씀드려 보세요. 한 번에 다 이해받기 어려워도 시작이에요.' },
  { id: 's56', title: '손자가 저를 무서워하는 것 같아요', nickname: '중1할머니', gender: '여', school: '기타', createdAt: '2026-07-20T18:10:00+09:00', answered: true, answer: '목소리와 표정만 조금 부드럽게 해 보세요. 무섭다는 마음은 금방 풀려요. 짧게라도 자주 웃어 주시면 좋아요.' },
  { id: 's23', title: '동생만 예뻐하는 것 같아요',            nickname: '두부',       gender: '남', school: '중', createdAt: '2026-07-17T21:05:00+09:00', answered: true, answer: '서운한 마음은 당연해요. 비교하지 않아도 되는 존재예요. 그 마음을 부모님께 한 번 말해 보면 좋겠어요.' },
  { id: 's52', title: '아이가 교회 가기를 싫어해요', nickname: '고3엄마', gender: '여', school: '엄마', createdAt: '2026-07-12T20:55:00+09:00', answered: true, answer: '억지로 데려가는 것보다 이유를 들어 주세요. 신앙은 함께 이야기하며 자라는 거예요. 조금 기다려 주셔도 좋아요.' },
  { id: 's24', title: '다이어트를 한다고 했더니 놀림을 받았어요', nickname: '샤프심',  gender: '여', school: '중', createdAt: '2026-07-08T19:25:00+09:00', answered: true, answer: '놀림은 상처가 될 수 있어요. 당신의 선택은 존중받아야 해요. 건강을 먼저 생각하는 방법으로 천천히 해 보세요.' },

  /* 6월 (5) */
  { id: 's25', title: '친구가 제 물건을 자꾸 빌려 가요',      nickname: '우유곽',     gender: '남', school: '고', createdAt: '2026-06-26T17:35:00+09:00', answered: true, answer: '빌려주기 어렵다고 말해도 괜찮아요. 거절은 미안한 일이 아니에요. 한 번은 정중하게 말해 보세요.' },
  { id: 's26', title: '수행평가에서 잘못했다고 혼났어요',     nickname: '연습장',     gender: '여', school: '고', createdAt: '2026-06-20T20:10:00+09:00', answered: true, answer: '실수는 누구나 해요. 잘못한 부분만 고치면 돼요. 당신 전체가 틀린 건 아니에요.' },
  { id: 's27', title: '축구부에서 저만 빠집니다',             nickname: '자전거',     gender: '남', school: '중', createdAt: '2026-06-13T22:55:00+09:00', level: 'urgent', answered: true, answer: '빠지는 자리에 있는 마음이 제일 무거워요. 이유를 한 번 물어봐도 괜찮아요. 실력은 기회가 왔을 때 빛나요.' },
  { id: 's51', title: '친구 문제로 힘들어하는데 어떻게 도울까요', nickname: '두아이엄마', gender: '여', school: '엄마', createdAt: '2026-06-09T18:25:00+09:00', answered: true, answer: '해결해 주려 하기보다 먼저 들어 주세요. 아이가 말할 수 있는 자리를 만들어 주는 것만으로도 충분해요.' },
  { id: 's28', title: '선생님께 장난이 너무 심해요',          nickname: '발끝',       gender: '여', school: '중', createdAt: '2026-06-05T16:45:00+09:00', level: 'urgent', answered: true, answer: '장난이 지나치면 힘들 수 있어요. 웃는 얼굴로 한 번 말해 보세요. 그래도 계속되면 믿을 만한 어른께 도움을 청해도 돼요.' },

  /* 5월 (5) */
  { id: 's29', title: '친구가 저를 부려먹는 것 같아요',       nickname: '스마일',     gender: '여', school: '고', createdAt: '2026-05-28T19:30:00+09:00', level: 'phone', answered: true, answer: '불편한데 웃고 있다면 그건 배려가 아니에요. 싫은 건 싫다고 말해도 괜찮아요. 관계는 그렇게 조금씩 건강해져요.' },
  { id: 's30', title: '학원을 그만두고 싶다고 했더니 혼났어요', nickname: '잠꾸러기',  gender: '남', school: '중', createdAt: '2026-05-21T18:15:00+09:00', answered: true, answer: '하고 싶지 않다는 마음도 소중해요. 왜 그런지 정리해서 다시 이야기해 보세요. 함께 방법을 찾을 수 있어요.' },
  { id: 's58', title: '딸이 밤늦게 다녀요', nickname: '중3엄마', gender: '여', school: '엄마', createdAt: '2026-05-18T21:40:00+09:00', answered: true, answer: '걱정되는 마음을 먼저 말해 주세요. 잔소리보다 걱정이 전해질 때 아이도 마음을 열어요. 몇 시까지인지 함께 정해 보셔도 좋아요.' },
  { id: 's31', title: '제 마음이 이상한 건가요',              nickname: '첫눈',       gender: '여', school: '중', createdAt: '2026-05-14T23:20:00+09:00', answered: true, answer: '마음은 이상한 게 아니에요. 느끼는 그대로가 당신이에요. 혼자 판단하지 말고 한 번 이야기해 봐요.' },
  { id: 's32', title: '장래희망을 아직 못 정했어요',          nickname: '책갈피',     gender: '남', school: '고', createdAt: '2026-05-06T20:40:00+09:00', answered: true, answer: '지금 못 정하는 게 자연스러워요. 좋아하는 걸 하나씩 해 보며 찾아가면 돼요. 늦지 않았어요.' },

  /* 4월 (5) */
  { id: 's33', title: '단톡방에서 말을 걸 수가 없어요',       nickname: '문단속',     gender: '여', school: '고', createdAt: '2026-04-24T21:35:00+09:00', level: 'phone', answered: true, answer: '대화에 끼기 어려운 날도 있어요. 짧은 이모티콘 하나로 시작해 보세요. 생각보다 환영받을 거예요.' },
  { id: 's34', title: '시험을 망쳤는데 아무도 안 알아줘요',   nickname: '모래시계',   gender: '남', school: '중', createdAt: '2026-04-16T17:20:00+09:00', answered: true, answer: '망친 날의 마음은 혼자 감당하기 어려워요. 그래도 당신은 최선을 다했어요. 스스로를 먼저 위로해 주세요.' },
  { id: 's50', title: '휴대폰 때문에 매일 싸워요', nickname: '중1아빠', gender: '남', school: '아빠', createdAt: '2026-04-11T22:40:00+09:00', answered: true, answer: '규칙을 함께 정하면 싸움이 줄어요. 아이가 스스로 정한 규칙이 더 오래 지켜져요. 한 번 같이 앉아 이야기해 보세요.' },
  { id: 's35', title: '짝사랑을 그만하고 싶어요',             nickname: '텀블러',     gender: '여', school: '중', createdAt: '2026-04-07T22:10:00+09:00', answered: true, answer: '좋아하는 마음을 정리하는 데도 시간이 필요해요. 억지로 지우지 않아도 돼요. 서서히 마음이 가벼워질 거예요.' },

  /* 3월 (5) */
  { id: 's36', title: '새 학기인데 자리를 못 잡았어요',       nickname: '우리반막내', gender: '남', school: '고', createdAt: '2026-03-29T19:00:00+09:00', answered: true, answer: '새 반에서 자리를 잡는 데는 시간이 걸려요. 한 명씩 천천히 알아가면 돼요. 조급해하지 않아도 괜찮아요.' },
  { id: 's37', title: '친구들 앞에서 실수해서 너무 창피했어요', nickname: '겨울코트', gender: '여', school: '중', createdAt: '2026-03-20T20:25:00+09:00', answered: true, answer: '창피한 기억은 오래 남지만 친구들은 금방 잊어요. 그 자리에서 웃어 넘긴 당신이 이미 씩씩해요.' },
  { id: 's49', title: '성적보다 마음이 걱정돼요', nickname: '고2엄마', gender: '여', school: '엄마', createdAt: '2026-03-16T19:20:00+09:00', answered: true, answer: '그 마음이 가장 큰 힘이에요. 점수 이야기보다 오늘 하루 어땠는지 먼저 물어봐 주세요. 아이는 그걸 오래 기억해요.' },
  { id: 's38', title: '휴대폰을 뺏겨서 연락을 못 해요',       nickname: '비밀번호',   gender: '남', school: '중', createdAt: '2026-03-12T18:30:00+09:00', level: 'phone', answered: true, answer: '답답한 마음 충분히 이해해요. 약속을 지키는 모습을 보여 주면 다시 돌아올 거예요. 지금은 할 수 있는 대화를 해 보세요.' },
  { id: 's39', title: '기도를 하면 할수록 죄책감이 들어요',   nickname: '해바라기',   gender: '여', school: '고', createdAt: '2026-03-04T23:05:00+09:00', answered: true, answer: '죄책감은 마음이 예민하다는 뜻이에요. 스스로를 너무 몰아붙이지 마세요. 있는 그대로 이야기해도 괜찮아요.' },

  /* 2월 (5) */
  { id: 's40', title: '친구가 저를 따돌리는 것 같아요',       nickname: '소나기',     gender: '남', school: '중', createdAt: '2026-02-25T21:50:00+09:00', level: 'urgent', answered: true, answer: '혼자 감당하지 않아도 돼요. 믿을 만한 어른께 꼭 말해 주세요. 도움을 청하는 건 약한 게 아니에요.' },
  { id: 's41', title: '신앙이 없는 저도 괜찮은 걸까요',       nickname: '별명없음',   gender: '여', school: '고', createdAt: '2026-02-19T19:15:00+09:00', answered: true, answer: '믿음은 서두른다고 생기지 않아요. 지금 마음 그대로여도 괜찮아요. 궁금할 때 한 번씩 물어보는 것부터 해 보세요.' },
  { id: 's42', title: '졸업하고 친구들과 헤어지는 게 무서워요', nickname: '칠판앞',   gender: '남', school: '고', createdAt: '2026-02-11T17:55:00+09:00', answered: true, answer: '헤어짐이 무서운 건 그만큼 소중하다는 뜻이에요. 연락은 생각보다 오래 이어져요. 마지막까지 마음을 나눠 보세요.' },
  { id: 's48', title: '며칠째 문을 닫고만 있어요', nickname: '고1아빠', gender: '남', school: '아빠', createdAt: '2026-02-07T21:15:00+09:00', answered: true, answer: '혼자 있고 싶은 마음일 수 있어요. 문 앞에서 조용히 한 번 말을 걸어 주세요. 오래 힘들어 보이면 전문가 도움도 함께 생각해 주세요.' },
  { id: 's43', title: '엄마가 제 옷을 자꾸 버려요',           nickname: '목도리',     gender: '여', school: '중', createdAt: '2026-02-03T20:45:00+09:00', answered: true, answer: '고르는 기준이 다를 뿐이에요. 아끼는 옷은 한 번 말씀드려 보세요. 대화로 풀 수 있는 일이에요.' },

  /* 1월 (5) */
  { id: 's44', title: '새 학기 걱정이 너무 많아요',           nickname: '셔틀콕',     gender: '남', school: '중', createdAt: '2026-01-27T22:20:00+09:00', answered: true, answer: '걱정이 많다는 건 기대도 있다는 뜻이에요. 하나만 골라 준비해 보세요. 나머지는 그때 해도 돼요.' },
  { id: 's47', title: '아이가 말을 안 해요', nickname: '중2엄마', gender: '여', school: '엄마', createdAt: '2026-01-22T20:30:00+09:00', answered: true, answer: '말을 아끼는 시기도 있어요. 다그치기보다 옆에 있어 주는 것만으로도 달라져요. 짧게 한 번 물어보고 기다려 주세요.' },
  { id: 's45', title: '부모님께서 제 꿈을 못 믿으세요',       nickname: '안경',       gender: '여', school: '고', createdAt: '2026-01-18T18:35:00+09:00', level: 'phone', answered: true, answer: '믿어 주지 않아도 괜찮아요. 지금 하는 걸 조금씩 쌓아 보여 주세요. 보여 주는 마음이 가장 강해요.' },
  { id: 's46', title: '성적표를 숨겼어요',                    nickname: '초코우유',   gender: '남', school: '중', createdAt: '2026-01-09T21:00:00+09:00', answered: true, answer: '숨기고 싶은 마음은 이해해요. 하지만 말했을 때 다음이 편해져요. 용기를 내어 꺼내 보면 좋겠어요.' }
];
