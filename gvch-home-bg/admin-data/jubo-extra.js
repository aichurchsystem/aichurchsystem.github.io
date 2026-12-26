/* 글로벌비전교회 관리자 — 손으로 덧붙이는 주보 (선택)
 *
 *  - 주보를 아주 급히 한 건만 덧붙일 때, 관리자 페이지 「새 주보 올리기」에서 [JSON 내려받기]로 받은
 *    파일의 issue 를 아래 issues 배열에 그대로 넣으면 관리자 페이지 목록에 바로 붙는다.
 *  - images 는 발행본 이미지 경로(앞·뒤·썸네일)다. 보통은 build/make_jubo_images.py 가 만든
 *    jubo-images.js 에 함께 들어가므로 여기에는 적지 않아도 된다.
 *  - 주일 헌금(성명)은 이 파일에 적지 않는다(공개 파일!). 헌금은 build/offering-extra.json 에 넣고
 *    python3 build/make_admin_offering.py 를 돌려 admin-data/offering-enc.js 를 새로 만든다.
 */
window.JUBO_EXTRA = { issues: [], images: {} };
