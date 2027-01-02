// key | zh | en | ja | ko | es
var ROWS=`
tag|附近有什麼，一點就知道|Everything useful around you|近くのものがすぐわかる|주변에 뭐가 있는지 한눈에|Lo útil que tienes cerca
map|地圖|Map|地図|지도|Mapa
report|回報|Report|報告|제보|Informar
card|溝通卡|Talk card|会話カード|소통 카드|Tarjeta
more|更多|More|その他|더보기|Más
need|我需要|I need|必要なこと|필요한 것|Necesito
wheel|輪椅可用|Wheelchair access|車いす対応|휠체어 이용|Silla de ruedas
blind|看不見也能用|Usable without sight|見えなくても使える|보지 않고 사용|Uso sin ver
lowv|大字好讀|Large, clear text|大きく見やすい文字|크고 선명한 글자|Texto grande
senior|慢慢操作|Extra time|ゆっくり操作|천천히 조작|Más tiempo
low|坐著碰得到所有按鍵|All buttons reachable when seated|座ったまま全ボタンに届く|앉아서 모든 버튼에 닿음|Todos los botones al alcance sentado
space|輪椅能靠近機器|Room for a wheelchair|車いすで近づける|휠체어로 접근 가능|Espacio para silla de ruedas
pay|坐著能付款、取單|Payment and receipt reachable seated|座ったまま支払いと受取ができる|앉아서 결제와 영수증 수령 가능|Pago y recibo al alcance sentado
voice|有語音或耳機孔|Speech or headphone jack|音声またはイヤホン端子|음성 안내 또는 이어폰 단자|Voz o toma de auriculares
keys|有實體按鍵|Physical keys|物理ボタン|물리 버튼|Teclas físicas
big|有大字模式|Large-text mode|大きな文字モード|큰 글씨 모드|Modo de texto grande
time|時間夠，不會太快跳掉|Enough time before it resets|時間切れが早すぎない|시간이 충분함|Tiempo suficiente
staff|可以找店員點餐|Staff can take the order|店員に注文できる|직원에게 주문 가능|El personal toma el pedido
yes|有|Yes|はい|예|Sí
no|沒有|No|いいえ|아니요|No
unk|不確定|Not sure|不明|모름|No sé
mixed|說法不一|Reports differ|報告が分かれる|의견 엇갈림|Opiniones distintas
f_ok|適合|Works|使える|사용 가능|Apto
f_staff|要找店員|Ask staff|店員に依頼|직원 도움|Con personal
f_bad|不適合|Doesn't work|使えない|사용 불가|No apto
f_part|部分可用|Partly works|一部使える|일부 사용 가능|Apto en parte
f_door|門口輪椅可能進不去|Entrance may not be wheelchair accessible|入口は車いす不可かもしれません|입구 휠체어 불가일 수 있음|La entrada puede no ser accesible
door_w|這是 OpenStreetMap 的公開資料。出發前先問店家。|This comes from OpenStreetMap public data. Ask the store before you go.|OpenStreetMap の公開データです。行く前にお店に確認してください。|OpenStreetMap 공개 자료입니다. 가기 전에 매장에 문의하세요.|Son datos públicos de OpenStreetMap. Pregunta a la tienda antes de ir.
f_unk|資料不足|Not enough info|情報不足|정보 부족|Sin datos
search|找地點或店名|Find a place or store|場所や店名を検索|장소 또는 매장 검색|Buscar lugar o tienda
go|搜尋|Search|検索|검색|Buscar
me|我的位置|My location|現在地|내 위치|Mi ubicación
load|顯示附近店家|Show nearby stores|近くの店を表示|주변 매장 표시|Ver tiendas cercanas
loading|讀取中…|Loading…|読み込み中…|불러오는 중…|Cargando…
zoom|請放大地圖再試。|Zoom in and try again.|地図を拡大してください。|지도를 확대해 주세요.|Acerca el mapa e inténtalo de nuevo.
found|找到 {n} 家店，點一家就能回報。|{n} stores found. Tap one to report.|{n}件の店。タップして報告。|매장 {n}곳. 눌러서 제보하세요.|{n} tiendas. Toca una para informar.
nofound|找不到結果。|No results.|見つかりません。|결과가 없습니다.|Sin resultados.
neterr|連線失敗，請稍後再試。|Connection failed. Try again later.|接続できません。後でお試しください。|연결 실패. 나중에 다시 시도하세요.|Falló la conexión. Inténtalo más tarde.
geo|無法取得位置，請確認瀏覽器已允許定位。|Location unavailable. Check that your browser allows it.|位置を取得できません。許可を確認してください。|위치를 가져올 수 없습니다. 권한을 확인하세요.|Ubicación no disponible. Revisa los permisos.
places|這個範圍的店|Stores in this area|この範囲の店|이 지역 매장|Tiendas en esta zona
empty|這裡還沒有回報。去店裡時花一分鐘，幫下一個人先看。|No reports here yet. Take a minute at the store to check for the next person.|まだ報告がありません。次の人のために1分だけ確認を。|아직 제보가 없습니다. 다음 사람을 위해 1분만 확인해 주세요.|Aún no hay informes. Dedica un minuto a comprobarlo para la próxima persona.
addone|回報一台機器|Report a kiosk|端末を報告|키오스크 제보|Informar de un quiosco
reports|{n} 人回報|{n} reports|{n}件の報告|제보 {n}건|{n} informes
last|最近 {d}|Latest {d}|最新 {d}|최근 {d}|Último {d}
old|超過一年，可能已改變|Over a year old, may have changed|1年以上前の情報|1년 이상 지난 정보|Más de un año, puede haber cambiado
s1|1. 哪一家店？|1. Which store?|1. どの店？|1. 어느 매장인가요?|1. ¿Qué tienda?
nearme|找我附近的店|Find stores near me|近くの店を探す|내 주변 매장 찾기|Buscar tiendas cerca
pickstore|選擇店家|Choose a store|店を選ぶ|매장 선택|Elige una tienda
usemap|用地圖中心點|Use map centre|地図の中心を使う|지도 중심 사용|Usar centro del mapa
name|店名|Store name|店名|매장 이름|Nombre
pos|位置|Location|位置|위치|Ubicación
nopos|還沒選位置|No location yet|位置が未選択|위치 미선택|Sin ubicación
needpos|請先選位置。|Choose a location first.|先に位置を選んでください。|먼저 위치를 선택하세요.|Elige primero una ubicación.
s2|2. 機器好不好用？|2. How usable is it?|2. 使いやすさは？|2. 사용하기 쉬운가요?|2. ¿Se puede usar?
s2h|點機器旁的按鈕，看哪裡要檢查。沒看到就選「不確定」。|Tap a button beside the kiosk to see what to check. Choose “Not sure” if you didn't look.|端末の横のボタンを押すと、確認する場所が分かります。未確認なら「不明」を。|기기 옆 버튼을 누르면 확인할 곳이 보입니다. 확인하지 못했다면 '모름'을 선택하세요.|Toca un botón junto al quiosco para ver qué comprobar. Si no lo miraste, elige «No sé».
height|最高的按鍵離地幾公分？（選填）|Height of the highest button in cm (optional)|一番高いボタンの高さ cm（任意）|가장 높은 버튼 높이 cm (선택)|Altura del botón más alto en cm (opcional)
hok|{h} 公分，在 122 公分內，已選「有」。|{h} cm is within 122 cm, so “Yes” is selected.|{h} cmは122 cm以内なので「はい」にしました。|{h} cm는 122 cm 이내라 '예'로 선택했습니다.|{h} cm no supera 122 cm: se marcó «Sí».
hbad|{h} 公分，超過 122 公分，已選「沒有」。有低位模式可改回「有」。|{h} cm is over 122 cm, so “No” is selected. Change it if there is a low mode.|{h} cmは122 cmを超えるため「いいえ」にしました。低位置モードがあれば変更を。|{h} cm는 122 cm를 넘어 '아니요'로 선택했습니다. 낮은 화면 모드가 있으면 바꾸세요.|{h} cm supera 122 cm: se marcó «No». Cámbialo si hay modo bajo.
photo|照片（選填，只存在這台裝置）|Photo (optional, stays on this device)|写真（任意、この端末のみ保存）|사진 (선택, 이 기기에만 저장)|Foto (opcional, solo en este dispositivo)
privacy|請勿拍到人臉、訂單或付款資料。|Avoid faces, orders and payment details.|顔、注文、支払い情報は写さないでください。|얼굴, 주문, 결제 정보는 찍지 마세요.|Evita rostros, pedidos y datos de pago.
save|送出回報|Submit report|報告を送信|제보 보내기|Enviar informe
one|至少回答一題。|Answer at least one question.|1つ以上回答してください。|한 가지 이상 답해 주세요.|Responde al menos una pregunta.
saved|已儲存，謝謝。|Saved. Thank you.|保存しました。ありがとうございます。|저장했습니다. 감사합니다.|Guardado. Gracias.
full|儲存失敗，裝置空間不足或瀏覽器不允許。|Could not save. Storage is full or blocked.|保存できません。容量不足か、許可されていません。|저장 실패. 공간이 부족하거나 차단되었습니다.|No se pudo guardar. Memoria llena o bloqueada.
bad|照片讀取失敗，回報沒有送出。|Could not read the photo. Report not submitted.|写真を読めず、送信していません。|사진을 읽지 못해 보내지 않았습니다.|No se pudo leer la foto. No se envió.
local|目前資料只存在這台裝置。|Data is stored only on this device.|データはこの端末にのみ保存されます。|데이터는 이 기기에만 저장됩니다.|Los datos solo se guardan en este dispositivo.
cloud|送出後所有人都看得到店名、位置和答案。|Everyone will see the store, location and answers.|店名、位置、回答は全員に公開されます。|매장, 위치, 답변이 모두에게 공개됩니다.|Todos verán la tienda, la ubicación y las respuestas.
cloudfail|連不上共用資料，先存在這台裝置。|Shared data unavailable. Saving on this device.|共有データに接続できません。端末に保存します。|공유 데이터에 연결할 수 없어 기기에 저장합니다.|Sin datos compartidos. Se guarda en el dispositivo.
upload|公開我這台裝置的 {n} 筆回報|Publish {n} reports from this device|この端末の{n}件を公開|이 기기의 제보 {n}건 공개|Publicar {n} informes de este dispositivo
update|回報這家店|Report on this store|この店を報告|이 매장 제보하기|Informar sobre esta tienda
del|刪除我的回報|Delete my report|自分の報告を削除|내 제보 삭제|Borrar mi informe
delq|要刪除你對這家店的回報嗎？|Delete your report for this store?|この店の報告を削除しますか？|이 매장 제보를 삭제할까요?|¿Borrar tu informe de esta tienda?
flag|檢舉錯誤|Flag as wrong|誤りを通報|오류 신고|Marcar como erróneo
flagged|已送出檢舉。|Flag sent.|通報しました。|신고했습니다.|Aviso enviado.
share|分享|Share|共有|공유|Compartir
nav|導航|Directions|経路|길찾기|Cómo llegar
letter|寫改善建議給店家|Write to the store|店への改善提案|매장에 개선 제안|Escribir a la tienda
copy|複製|Copy|コピー|복사|Copiar
copied|已複製。|Copied.|コピーしました。|복사했습니다.|Copiado.
close|關閉|Close|閉じる|닫기|Cerrar
l1|您好，我想反映貴店「{s}」的自助點餐機，有些顧客無法自己使用：|Hello. Some customers cannot use the self-ordering kiosk at {s} on their own:|{s}のセルフ注文端末について、自分で使えないお客様がいます。|안녕하세요. {s}의 키오스크를 혼자 사용할 수 없는 고객이 있습니다.|Hola. Algunos clientes no pueden usar solos el quiosco de {s}:
l2|希望可以改善，或在機器旁標示「可由店員協助點餐」。謝謝。|Please consider improving it, or add a sign saying staff can take orders. Thank you.|改善、または「店員が注文を承ります」の掲示をご検討ください。よろしくお願いします。|개선하거나 '직원이 주문을 도와드립니다' 안내를 붙여 주시기 바랍니다. 감사합니다.|Les pido mejorarlo o poner un cartel que diga que el personal toma pedidos. Gracias.
lack|缺少：|Missing: |未対応：|없음: |Falta: 
cardh|點一句，把畫面拿給店員看，或讓手機唸出來。沒網路也能用。|Tap a sentence, then show it to staff or play it aloud. Works offline.|文を選び、店員に見せるか読み上げてください。オフラインでも使えます。|문장을 눌러 직원에게 보여주거나 소리로 들려주세요. 오프라인에서도 됩니다.|Toca una frase y muéstrala al personal o reprodúcela. Funciona sin conexión.
cardl|店員看得懂的語言|Language staff can read|店員が読める言語|직원이 읽는 언어|Idioma del personal
c1|我無法使用點餐機，請幫我點餐。|I can't use the kiosk. Please take my order.|注文端末が使えません。注文をお願いします。|키오스크를 사용할 수 없습니다. 주문을 받아 주세요.|No puedo usar el quiosco. Por favor, tome mi pedido.
c2|我碰不到螢幕，請幫我按。|I can't reach the screen. Please press it for me.|画面に手が届きません。代わりに押してください。|화면에 손이 닿지 않습니다. 대신 눌러 주세요.|No alcanzo la pantalla. Por favor, púlsela por mí.
c3|我看不清楚，請唸菜單給我聽。|I can't see well. Please read me the menu.|よく見えません。メニューを読んでください。|잘 보이지 않습니다. 메뉴를 읽어 주세요.|No veo bien. Por favor, léame el menú.
c4|我需要多一點時間，請等我。|I need more time. Please wait for me.|少し時間がかかります。お待ちください。|시간이 더 필요합니다. 기다려 주세요.|Necesito más tiempo. Espéreme, por favor.
c5|我聽不到，請用寫的。|I can't hear. Please write it down.|耳が聞こえません。書いてください。|들리지 않습니다. 글로 써 주세요.|No oigo. Por favor, escríbalo.
speak|唸出來|Play aloud|読み上げる|소리로 듣기|Reproducir
nospeak|這台裝置沒有這個語言的語音。|No voice for this language on this device.|この言語の音声がありません。|이 언어의 음성이 없습니다.|No hay voz para este idioma.
disp|顯示|Display|表示|화면|Pantalla
lang|語言|Language|言語|언어|Idioma
size|字級|Text size|文字サイズ|글자 크기|Tamaño del texto
z0|標準|Standard|標準|보통|Normal
z1|大|Large|大|크게|Grande
z2|特大|Extra large|特大|아주 크게|Muy grande
hc|高對比|High contrast|ハイコントラスト|고대비|Alto contraste
data|我的資料|My data|データ|내 데이터|Mis datos
expj|匯出 JSON|Export JSON|JSON書き出し|JSON 내보내기|Exportar JSON
expc|匯出 CSV|Export CSV|CSV書き出し|CSV 내보내기|Exportar CSV
imp|匯入 JSON|Import JSON|JSON読み込み|JSON 가져오기|Importar JSON
imped|已匯入 {n} 筆。|{n} imported.|{n}件を読み込みました。|{n}건을 가져왔습니다.|{n} importados.
impbad|檔案格式不對。|Not a valid file.|ファイル形式が違います。|잘못된 파일입니다.|Archivo no válido.
about|關於|About|このサイトについて|소개|Acerca de
ab1|點餐機的回報來自使用者，可能過時，出發前請再確認。|Reports come from users and may be out of date. Confirm before you go.|利用者の報告です。古い場合があるため事前にご確認ください。|이용자 제보라 오래되었을 수 있습니다. 방문 전 확인하세요.|Los informes son de usuarios y pueden estar desactualizados. Confirma antes de ir.
ab2|找店和搜尋時，地圖範圍或關鍵字會送到公共查詢服務（Overpass、Nominatim、Photon）。打開地圖時會查一次目前範圍。|Finding stores and searching send the map area or your words to public services (Overpass, Nominatim, Photon). The area shown is looked up once when the map opens.|店の表示や検索では、地図範囲や語句が公共サービス（Overpass、Nominatim、Photon）に送られます。地図を開くと表示範囲を1回調べます。|매장 찾기와 검색 시 지도 범위나 검색어가 공용 서비스(Overpass, Nominatim, Photon)로 전송됩니다. 지도를 열면 표시 범위를 한 번 조회합니다.|Al buscar tiendas o lugares, la zona del mapa o tus palabras se envían a servicios públicos (Overpass, Nominatim, Photon). Al abrir el mapa se consulta una vez la zona visible.
ab3|122 公分採用美國 ADA 無障礙標準的無阻礙伸手高度上限（48 英吋），各國規定可能不同。|122 cm is the unobstructed high-reach limit in the US ADA Standards (48 in). Local rules may differ.|122 cmは米国ADA基準の上限（48インチ）です。国により異なります。|122 cm는 미국 ADA 기준의 최대 높이(48인치)입니다. 국가마다 다를 수 있습니다.|122 cm es el límite de alcance de las normas ADA de EE. UU. (48 pulgadas). Puede variar según el país.
door|店面輪椅通行（OpenStreetMap）|Store entrance, wheelchair (OpenStreetMap)|店の車いす対応（OpenStreetMap）|매장 휠체어 출입 (OpenStreetMap)|Entrada en silla de ruedas (OpenStreetMap)
only|只看可能適合我的|Only show what may work for me|使えそうな店だけ表示|나에게 맞을 만한 곳만 보기|Ver solo lo que puede servirme
noneok|這裡還沒有確定適合你的店。|No confirmed match for you here yet.|条件に合う店はまだありません。|아직 맞는 매장이 없습니다.|Aún no hay ninguna tienda apta confirmada aquí.
got|已加入別人分享的回報。|Shared report added.|共有された報告を追加しました。|공유받은 제보를 추가했습니다.|Informe compartido añadido.
badlink|分享連結不完整。|The share link is incomplete.|共有リンクが不完全です。|공유 링크가 올바르지 않습니다.|El enlace está incompleto.
own|自己打一句（用店員看得懂的語言）|Write your own (in a language staff can read)|自由に入力（店員が読める言語で）|직접 입력 (직원이 읽을 수 있는 언어로)|Escribe tu frase (en un idioma que lea el personal)
ownb|放大顯示|Show it large|大きく表示|크게 보기|Mostrar en grande
fav|收藏|Save place|保存|저장|Guardar
unfav|取消收藏|Remove saved|保存を解除|저장 취소|Quitar guardado
faved|已收藏|Saved|保存済み|저장됨|Guardado
shareall|分享我的回報（最近 20 筆）|Share my reports (latest 20)|自分の報告を共有（最新20件）|내 제보 공유 (최근 20건)|Compartir mis informes (últimos 20)
noown|你還沒有回報。|You have no reports yet.|まだ報告がありません。|아직 제보가 없습니다.|Aún no tienes informes.
osm|附近店家，還沒有點餐機回報|Nearby stores with no kiosk report yet|近くの店（端末の報告なし）|주변 매장 (키오스크 제보 없음)|Tiendas cercanas sin informe del quiosco
d_yes|門口輪椅可進|Entrance is wheelchair accessible|入口は車いす可|입구 휠체어 가능|Entrada accesible en silla de ruedas
d_limited|門口輪椅部分可進|Entrance is partly wheelchair accessible|入口は車いすで一部可|입구 휠체어 일부 가능|Entrada parcialmente accesible
d_no|門口輪椅進不去|Entrance is not wheelchair accessible|入口は車いす不可|입구 휠체어 불가|Entrada no accesible
d_unk|門口資料不明|Entrance access unknown|入口の情報なし|입구 정보 없음|Acceso de entrada desconocido
q_low|坐著或蹲低伸手，試按最上面的按鍵。|Sit or crouch and reach for the highest button.|座るかしゃがんで、一番上のボタンに手を伸ばす。|앉거나 몸을 낮춰 가장 위 버튼에 손을 뻗어 보세요.|Siéntate o agáchate e intenta alcanzar el botón más alto.
q_space|看機器前面有沒有桌椅、台階或立牌擋住。|Look for tables, steps or signs blocking the front.|前に机、段差、看板がないか見る。|앞을 막는 탁자, 계단, 입간판이 있는지 보세요.|Mira si hay mesas, escalones o carteles delante.
q_pay|看刷卡機、投幣口和取單口的高度。|Check the height of the card reader, coin slot and receipt slot.|カード端末、硬貨口、レシート口の高さを見る。|카드 단말기, 동전 투입구, 영수증 출구 높이를 보세요.|Comprueba la altura del lector, la ranura y el recibo.
q_voice|找耳機圖案、圓孔或「語音」按鍵。|Look for a headphone symbol, a round jack or a “speech” button.|イヤホンの印、丸い穴、「音声」ボタンを探す。|이어폰 표시, 둥근 단자, '음성' 버튼을 찾아보세요.|Busca un símbolo de auriculares, una toma redonda o un botón de voz.
q_keys|找摸得出來的按鍵，螢幕上的不算。|Look for keys you can feel. On-screen buttons don't count.|触って分かるボタンを探す。画面上は含まない。|만져지는 버튼을 찾으세요. 화면 버튼은 제외입니다.|Busca teclas que se noten al tacto. Las de pantalla no cuentan.
q_big|在首頁或角落找放大、無障礙圖示。|Look for a zoom or accessibility icon on the first screen or in a corner.|最初の画面や隅で拡大、バリアフリーの印を探す。|첫 화면이나 구석에서 확대, 접근성 아이콘을 찾아보세요.|Busca un icono de ampliar o de accesibilidad en la primera pantalla.
q_time|停 30 秒不按，看會不會跳回首頁。|Wait 30 seconds and see if it returns to the start.|30秒触らず、最初の画面に戻るか見る。|30초간 누르지 않고 첫 화면으로 돌아가는지 보세요.|Espera 30 segundos y mira si vuelve al inicio.
q_staff|看櫃台有沒有人，或直接問店員。|See if the counter is staffed, or ask.|カウンターに店員がいるか見るか、聞く。|카운터에 직원이 있는지 보거나 물어보세요.|Mira si hay personal en el mostrador o pregunta.
ord|先寫好餐點|Prepare your order|注文を先に書く|주문 미리 쓰기|Prepara tu pedido
ordi|餐點，一行一樣|Items, one per line|品名（1行に1つ）|메뉴 (한 줄에 하나)|Artículos, uno por línea
how|取餐方式|Eat in or take away|店内か持ち帰りか|매장 또는 포장|Para comer aquí o llevar
paym|付款方式|Payment|支払い方法|결제 방법|Pago
nosay|不寫|Leave out|書かない|표시 안 함|No indicar
o_lead|您好，我要點：|Hello, I would like:|こんにちは。注文です：|안녕하세요. 주문할게요:|Hola, quiero pedir:
o_in|內用|Eat in|店内で食べます|매장에서 먹을게요|Para comer aquí
o_out|外帶|Take away|持ち帰り|포장해 주세요|Para llevar
o_cash|付現金|Paying with cash|現金で払います|현금으로 낼게요|Pago en efectivo
o_card|刷卡|Paying by card|カードで払います|카드로 낼게요|Pago con tarjeta
o_phone|手機付款|Paying by phone|スマホで払います|휴대폰으로 결제할게요|Pago con el móvil
ordb|給店員看|Show to staff|店員に見せる|직원에게 보여주기|Mostrar al personal
ordk|會記在這台裝置，下次可以直接用。|Kept on this device for next time.|この端末に保存され、次回も使えます。|이 기기에 저장되어 다음에도 쓸 수 있습니다.|Se guarda en este dispositivo para la próxima vez.
sign|列印店家告示|Print a store sign|店の掲示を印刷|매장 안내문 인쇄|Imprimir un cartel
signh|給店家貼在機器旁，讓客人知道可以找店員。|For stores to put beside the kiosk, so customers know staff can help.|端末の横に貼り、店員に頼めることを伝えます。|키오스크 옆에 붙여 직원에게 부탁할 수 있음을 알립니다.|Para poner junto al quiosco y avisar de que el personal puede ayudar.
sg|點餐需要幫忙？請找店員。|Need help ordering? Please ask our staff.|注文でお困りの方は、店員にお声がけください。|주문이 어려우시면 직원에게 말씀해 주세요.|¿Necesita ayuda para pedir? Pregunte al personal.
hist|每一筆回報|Each report|報告の一覧|제보 목록|Cada informe
opt|加一張照片（選填）|Add a photo (optional)|写真を追加（任意）|사진 추가 (선택)|Añadir una foto (opcional)
act|其他操作|Other actions|その他の操作|기타 작업|Otras acciones
undo|復原|Undo|元に戻す|되돌리기|Deshacer
deled|已刪除你的回報。|Your report was deleted.|報告を削除しました。|제보를 삭제했습니다.|Tu informe se ha borrado.
start|按「我的位置」，看附近哪些店進得去，也能順手回報。|Tap “My location” to see nearby stores and report on them.|「現在地」を押すと、近くの店を確認して報告できます。|'내 위치'를 눌러 주변 매장을 보고 제보하세요.|Toca «Mi ubicación» para ver tiendas cercanas e informar.
youare|你在這裡|You are here|現在地|현재 위치|Estás aquí
notyet|還沒人確認：|Not checked yet: |未確認：|아직 확인 안 됨: |Sin comprobar: 
theme|外觀|Appearance|外観|화면 모드|Apariencia
th_auto|跟著手機|Match device|端末に合わせる|기기 설정|Según el dispositivo
th_light|淺色|Light|ライト|밝게|Claro
th_dark|深色|Dark|ダーク|어둡게|Oscuro
offline|目前沒有網路。溝通卡和你的回報還是能用。|You're offline. The help card and your reports still work.|オフラインです。会話カードと自分の報告は使えます。|오프라인입니다. 소통 카드와 내 제보는 쓸 수 있습니다.|Sin conexión. La tarjeta y tus informes siguen funcionando.
pick|選一個地點|Choose a place|場所を選ぶ|장소 선택|Elige un lugar
same|我在現場看過，都一樣|I checked in person, all still true|現地で確認、すべて同じ|현장에서 확인했고 모두 같아요|Lo comprobé allí y sigue igual
thanks|已更新確認日期，謝謝。|Date updated. Thank you.|確認日を更新しました。ありがとうございます。|확인 날짜를 갱신했습니다. 감사합니다.|Fecha actualizada. Gracias.
noyet|還沒有人在現場確認|No one has checked in person yet|現地での確認はまだありません|아직 현장에서 확인한 사람이 없습니다|Nadie lo ha comprobado en persona
br|品牌公布的點餐機功能|Kiosk features published by the brand|ブランドが公表した端末の機能|브랜드가 공개한 키오스크 기능|Funciones publicadas por la marca
b_low|畫面可以調低|Screen content can be moved lower|画面表示を下げられる|화면을 낮출 수 있음|La pantalla se puede bajar
b_voice|插耳機有語音|Speech through headphones|イヤホンで音声案内|이어폰 음성 안내|Voz con auriculares
b_keys|有實體按鍵|Physical keys|物理ボタン|물리 버튼|Teclas físicas
b_big|畫面可以放大|Screen can be magnified|画面を拡大できる|화면 확대 가능|La pantalla se puede ampliar
b_staff|也可以到櫃台點餐|Counter ordering is available too|カウンターでも注文できる|카운터 주문도 가능|También se puede pedir en el mostrador
sc_some|不是這家店的實測，機器可能不同。|Not checked at this store. Its kiosk may differ.|この店での確認ではありません。端末が異なる場合があります。|이 매장에서 확인한 것은 아닙니다. 기기가 다를 수 있습니다.|No comprobado en esta tienda. El quiosco puede ser distinto.
sc_own|公布範圍是韓國直營店，加盟店不一定有。|Published for company-run stores in Korea. Franchise stores may not have it.|韓国の直営店が対象です。加盟店にはない場合があります。|국내 직영 매장 기준입니다. 가맹점에는 없을 수 있습니다.|Publicado para tiendas propias en Corea. Las franquicias pueden no tenerlo.
sc_new|只有部分或較新的機器有，這家店還沒確認。|Only some or newer kiosks have it. Not checked at this store.|一部または新しい端末のみです。この店は未確認です。|일부 또는 새 기기에만 있습니다. 이 매장은 확인되지 않았습니다.|Solo en algunos quioscos o los más nuevos. No comprobado en esta tienda.
sc_world|日本麥當勞說這是各國共通的功能，這家店還沒確認。|McDonald's Japan says this feature is shared across countries. Not checked at this store.|日本マクドナルドによると各国共通の機能です。この店は未確認です。|일본 맥도날드는 각국 공통 기능이라고 밝혔습니다. 이 매장은 확인되지 않았습니다.|McDonald's Japón dice que es común a todos los países. No comprobado en esta tienda.
tip_tw|做法：按畫面右下角的「友善模式」。|How: tap 友善模式 at the bottom right of the screen.|方法：画面右下の「友善模式」を押す。|방법: 화면 오른쪽 아래 '友善模式'를 누르세요.|Cómo: toca 友善模式 abajo a la derecha.
tip_jp|做法：按開始鍵下面的「アクセシビリティ」。|How: tap アクセシビリティ below the start button.|方法：開始ボタンの下の「アクセシビリティ」を押す。|방법: 시작 버튼 아래 'アクセシビリティ'를 누르세요.|Cómo: toca アクセシビリティ debajo del botón de inicio.
srcl|看來源|See source|出典を見る|출처 보기|Ver fuente
see|查看|View|見る|보기|Ver
p_low|高度|Height|高さ|높이|Altura
p_space|空間|Space|広さ|공간|Espacio
p_pay|付款|Pay|支払い|결제|Pago
p_voice|語音|Speech|音声|음성|Voz
p_keys|按鍵|Keys|ボタン|버튼|Teclas
p_big|大字|Text|文字|글자|Texto
p_time|時間|Time|時間|시간|Tiempo
p_staff|店員|Staff|店員|직원|Personal
listall|改成一次列出全部|List all questions|すべて一覧で表示|한꺼번에 모두 보기|Ver todas las preguntas
onebyone|改成一題一題來|One question at a time|1問ずつ表示|한 문제씩 보기|Una pregunta cada vez
drag|可以拖動轉一轉|Drag to turn it|ドラッグで回せます|끌어서 돌려 보세요|Arrastra para girarlo
clus|這裡有 {n} 家店，點一下放大|{n} stores here, tap to zoom in|ここに{n}店。タップで拡大|여기 매장 {n}곳, 눌러서 확대|{n} tiendas aquí, toca para acercar
ansn|已答 {n} / 8|{n} of 8 answered|{n} / 8 回答済み|{n} / 8 답변 완료|{n} de 8 respondidas
st_h|你想做什麼？|What would you like to do?|何をしますか？|무엇을 하시겠어요?|¿Qué quieres hacer?
st_find|找我能用的店|Find a store I can use|使える店を探す|내가 쓸 수 있는 매장 찾기|Buscar una tienda que pueda usar
st_find2|點一下你的需求，直接推薦附近一家|Tap what you need and get one nearby suggestion|必要なことを選ぶと、近くの1店をすすめます|필요한 것을 누르면 가까운 한 곳을 추천합니다|Toca lo que necesitas y te sugerimos una cercana
st_help|我在店裡，需要幫忙|I'm in a store and need help|店内で手助けがほしい|매장에서 도움이 필요해요|Estoy en una tienda y necesito ayuda
st_help2|把一句話放大給店員看，或唸出來|Show staff a sentence in large text, or play it aloud|文を大きく見せるか、読み上げます|문장을 크게 보여주거나 소리로 들려줍니다|Muestra una frase en grande o reprodúcela
st_rep|回報一台點餐機|Report a kiosk|端末を報告する|키오스크 제보하기|Informar de un quiosco
st_rep2|點 3D 機器上的部位，約一分鐘|Tap the parts of a 3D kiosk, about a minute|3Dの端末をタップ、約1分|3D 기기의 부위를 눌러 약 1분|Toca las partes de un quiosco 3D, un minuto
st_first|先點你需要什麼，可以選好幾個。|Tap what you need. You can pick several.|必要なことを選んでください。複数選べます。|필요한 것을 누르세요. 여러 개 고를 수 있습니다.|Toca lo que necesitas. Puedes elegir varias.
st_again|再看一次開始畫面|Show the start screen again|最初の画面をもう一度見る|시작 화면 다시 보기|Ver otra vez el inicio
pk|推薦這家|Our suggestion|おすすめ|추천 매장|Sugerencia
pk_maybe|可能適合|May work|使えるかも|맞을 수 있음|Puede servir
pk_yes|有人在現場確認過|Someone checked it in person|現地で確認済み|현장에서 확인됨|Alguien lo comprobó en persona
pk_no|公開資料，還沒有人在現場確認|From public data, not checked in person yet|公開データ、現地では未確認|공개 자료, 현장 확인 전|Datos públicos, sin comprobar en persona
pk_none|這個範圍還找不到適合的店。可以移動地圖，或到店裡用溝通卡請店員幫忙。|No match in this area yet. Move the map, or use the help card to ask staff.|この範囲にはまだ合う店がありません。地図を動かすか、会話カードで店員に頼んでください。|이 지역에는 아직 맞는 매장이 없습니다. 지도를 옮기거나 소통 카드로 직원에게 부탁하세요.|Aún no hay ninguna apta en esta zona. Mueve el mapa o usa la tarjeta para pedir ayuda.
pk_part|有人確認過一部分，其他來自公開資料|Partly checked in person, the rest is public data|一部は現地で確認済み、残りは公開データ|일부는 현장에서 확인됨, 나머지는 공개 자료|Comprobado en parte, el resto son datos públicos
pk_next|換一家|Show another|別の店を見る|다른 매장 보기|Ver otra
pk_use|打開溝通卡|Open the help card|会話カードを開く|소통 카드 열기|Abrir la tarjeta
rp_h|店員請按一個回覆|Staff: tap a reply|店員の方：返事を押してください|직원분: 답을 눌러 주세요|Personal: toque una respuesta
rp1|好，我來幫你。|OK, I'll help you.|はい、お手伝いします。|네, 도와드리겠습니다.|Sí, le ayudo.
rp2|請稍等一下。|One moment, please.|少々お待ちください。|잠시만 기다려 주세요.|Un momento, por favor.
rp3|請到櫃台點餐。|Please order at the counter.|カウンターでご注文ください。|카운터에서 주문해 주세요.|Pida en el mostrador, por favor.
rp_s|店員回覆|Staff reply|店員の返事|직원 답변|Respuesta del personal
rp_b|回到我的話|Back to my words|自分の文に戻る|내 문장으로 돌아가기|Volver a mi frase
pk_say|到店裡，直接給店員看這句|In the store, show staff this|店内で、この文を店員に見せる|매장에서 직원에게 이 문장을 보여주세요|En la tienda, muestra esta frase
pk_far|最近一家可能適合的在 {d} 外|The nearest store that may work is {d} away|使えるかもしれない一番近い店は {d} 先です|맞을 수 있는 가장 가까운 매장은 {d} 거리에 있습니다|La más cercana que puede servir está a {d}
pk_farm|離地圖中間最近、可能適合的店在 {d} 外|The store nearest to the middle of the map that may work is {d} away|地図の中心から一番近い、使えるかもしれない店は {d} 先です|지도 가운데에서 가장 가까운, 맞을 수 있는 매장은 {d} 거리에 있습니다|La más cercana al centro del mapa que puede servir está a {d}
pk_go|帶我去看|Show me|地図で見る|지도에서 보기|Verla en el mapa
x_open|展開|Open|開く|펼치기|Abrir
x_close|收起|Hide|閉じる|접기|Ocultar
x_edit|更改|Change|変更|변경|Cambiar
map_b|放大地圖|Bigger map|地図を大きく|지도 크게|Ampliar mapa
map_s|縮小地圖|Smaller map|地図を小さく|지도 작게|Reducir mapa
more_n|再看 {n} 家|Show {n} more|あと {n} 店を見る|{n}곳 더 보기|Ver {n} más
nav_p|選單|Menu|メニュー|메뉴|Menú
nav_tip|選單先收起來了。往上滑，或點「選單」就會出現。|The menu is tucked away. Scroll up or tap "Menu" to bring it back.|メニューを隠しました。上にスクロールするか「メニュー」を押すと出ます。|메뉴를 숨겼습니다. 위로 스크롤하거나 "메뉴"를 누르면 나타납니다.|El menú se ha ocultado. Desplázate hacia arriba o toca "Menú".
navfix|底部選單固定顯示|Always show the bottom menu|下のメニューを常に表示|하단 메뉴 항상 표시|Mostrar siempre el menú inferior
ord_x|餐點先打好，到店直接給店員看|Write your order now, show it to staff later|注文を先に書いて、店員に見せます|주문을 미리 적어 직원에게 보여주세요|Escribe tu pedido y muéstralo al personal
own_t|自己打一句|Write your own sentence|自分で文を書く|직접 문장 쓰기|Escribe tu propia frase
own_x|上面沒有你要的話，就自己寫|If none of the sentences above fits|上の文に合うものがないとき|위에 맞는 문장이 없을 때|Si ninguna frase de arriba te sirve
data_x|分享、備份或匯入你的回報|Share, back up or import your reports|報告の共有、保存、読み込み|제보 공유, 백업, 가져오기|Comparte, guarda o importa tus informes
about_x|資料從哪裡來、會送出什麼|Where data comes from and what is sent|データの出どころと送信内容|자료 출처와 전송 내용|De dónde salen los datos y qué se envía
k_wc|廁所|Toilets|トイレ|화장실|Baños
k_conv|便利商店|Convenience|コンビニ|편의점|Tienda
k_food|吃的|Food|食事|음식|Comer
k_cafe|咖啡飲料|Coffee, tea|カフェ|카페|Café
k_atm|提款機|ATM, bank|ATM・銀行|ATM·은행|Cajero
k_park|停車|Parking|駐車場|주차|Aparcar
k_bike|共享單車|Shared bikes|シェア自転車|공유 자전거|Bicis
k_pharm|藥局|Pharmacy|薬局|약국|Farmacia
k_water|飲水機|Drinking water|給水|식수|Agua potable
k_charge|汽車充電|EV charging|EV充電|전기차 충전|Carga eléctrica
k_fuel|加油站|Fuel|給油|주유소|Gasolina
k_super|超市市場|Groceries|スーパー|마트·시장|Súper, mercado
k_hosp|醫院診所|Doctor|病院|병원|Médico
k_wash|自助洗衣|Laundry|洗濯|세탁|Lavandería
k_post|郵局寄件|Post|郵便|우체국|Correos
k_green|公園|Parks|公園|공원|Parques
k_lib|圖書館|Library|図書館|도서관|Biblioteca
k_aed|AED 急救|AED|AED|AED|Desfibrilador
k_see|景點故事|Sights|名所|명소|Qué ver
k_fav|我的地點|My places|保存した場所|내 장소|Mis sitios
k_spot|記住的位置|Remembered spot|記録した場所|기억한 위치|Sitio guardado
k_kiosk|點餐機|Order kiosks|注文端末|키오스크|Quioscos
k_kiosk2|誰都能用|For everyone|誰でも使える|누구나|Para todos
n_|{n} 個|{n}|{n}件|{n}개|{n}
nearby|附近|Nearby|近く|주변|Cerca
around|附近有什麼|What's nearby|附近|Nearby|近く|주변|Cerca
around|近くにあるもの|주변에 있는 곳|Qué hay cerca
morek|再看 {n} 種|{n} more kinds|あと{n}種類|{n}종류 더|{n} tipos más
more_p|再看 {n} 個|Show {n} more|あと{n}件を見る|{n}개 더 보기|Ver {n} más
near_1|最近的{k}|Nearest: {k}|一番近い {k}|가장 가까운 {k}|Más cerca: {k}
near_f|離你最近|Nearest to you|一番近い場所|가장 가까운 곳|El más cercano
other|另一個選擇|Another option|ほかの候補|다른 선택|Otra opción
pk_next2|換一個|Show another|ほかを見る|다른 곳 보기|Ver otra
detail|詳細|Details|くわしく|자세히|Detalles
walk|走路約 {n} 分|about {n} min walk|徒歩約{n}分|도보 약 {n}분|unos {n} min a pie
op_till|營業中，到 {h}|Open until {h}|営業中 {h}まで|영업 중, {h}까지|Abierto hasta las {h}
op_soon|快打烊了，到 {h}|Closing soon, {h}|まもなく閉店 {h}|곧 마감, {h}|Cierra pronto, {h}
op_all|24 小時|Open 24 hours|24時間|24시간|Abierto 24 horas
cl_today|休息中，{h} 開|Closed, opens {h}|営業時間外 {h}から|영업 종료, {h} 시작|Cerrado, abre a las {h}
cl_tom|休息中，明天 {h} 開|Closed, opens tomorrow {h}|営業時間外 明日{h}から|영업 종료, 내일 {h} 시작|Cerrado, abre mañana {h}
cl_day|休息中，{d} {h} 開|Closed, opens {d} {h}|営業時間外 {d}{h}から|영업 종료, {d} {h} 시작|Cerrado, abre {d} {h}
cl_now|休息中|Closed|営業時間外|영업 종료|Cerrado
wd|週一,週二,週三,週四,週五,週六,週日|Mon,Tue,Wed,Thu,Fri,Sat,Sun|月曜,火曜,水曜,木曜,金曜,土曜,日曜|월,화,수,목,금,토,일|lun,mar,mié,jue,vie,sáb,dom
daily|每天|Every day|毎日|매일|Cada día
rest|休息|Closed|休み|휴무|Cerrado
free|免費|Free|無料|무료|Gratis
paid|要收費|Paid|有料|유료|De pago
wc_ok|輪椅可用|Wheelchair access|車いす対応|휠체어 가능|Apto silla de ruedas
bb|有尿布台|Baby changing|おむつ台|기저귀 교환대|Cambiador
lv|樓層|Level|階|층|Planta
bk|可借 {f} · 可還 {e}|{f} bikes · {e} docks|自転車{f} · 返却{e}|대여 {f} · 반납 {e}|{f} bicis · {e} huecos
bk_f|可借|Bikes|借りられる|대여 가능|Bicis
bk_e|可還空位|Free docks|返却できる|반납 가능|Huecos libres
upd|{n} 分鐘前更新|Updated {n} min ago|{n}分前に更新|{n}분 전 업데이트|Actualizado hace {n} min
f_open|現在有開|Open now|営業中|영업 중|Abierto ahora
f_bike|有車可借|Has bikes|自転車あり|대여 가능|Con bicis
here_s|搜尋這一帶|Search this area|この辺りを探す|이 지역 검색|Buscar en esta zona
l_busy|正在自動找附近的資料…|Looking around for you…|周辺を自動で探しています…|주변을 자동으로 찾는 중…|Buscando a tu alrededor…
l_err|公開資料現在連不上。|Public data can't be reached right now.|公開データに今つながりません。|지금 공개 자료에 연결할 수 없습니다.|Ahora no se puede acceder a los datos públicos.
l_none|附近 6 公里內的公開資料沒有這種地方。|Public data has none within 6 km.|6km以内の公開データにはありません。|공개 자료에 6km 이내에는 없습니다.|Los datos públicos no muestran ninguno a menos de 6 km.
l_filter|照這些條件找不到，有些地方沒有標示時間或費用。|Nothing matches. Some places don't list hours or fees.|条件に合う場所がありません。時間や料金の情報がない場所もあります。|조건에 맞는 곳이 없습니다. 시간이나 요금 정보가 없는 곳도 있습니다.|Nada coincide. Algunos sitios no indican horario o precio.
l_nofav|還沒有收藏。點開任何地方按「收藏」，或按「記住現在位置」。|Nothing saved yet. Open any place and save it, or remember where you are now.|まだ保存がありません。場所を開いて保存するか、今の場所を記録してください。|저장한 곳이 없습니다. 장소를 열어 저장하거나 지금 위치를 기억하세요.|Aún no hay nada guardado. Abre un sitio y guárdalo, o recuerda dónde estás.
l_zoom|把地圖放大到一個街區，就會自動列出附近的地方。|Zoom in to a neighbourhood and places will appear.|地図を街の大きさまで拡大すると自動で表示します。|동네 크기로 확대하면 자동으로 표시됩니다.|Acerca el mapa a un barrio y aparecerán los sitios.
retry|再試一次|Try again|もう一度|다시 시도|Reintentar
clearf|清除條件|Clear filters|条件を消す|조건 지우기|Quitar filtros
src_w|每週自動更新，最近 {d}|Updated weekly, last {d}|毎週自動更新、最終 {d}|매주 자동 업데이트, 최근 {d}|Se actualiza cada semana, última vez {d}
src_s|沒連上網路，顯示 {d} 存的資料|Offline, showing data saved {d}|オフライン、{d} の保存データ|오프라인, {d} 저장 자료|Sin conexión, datos guardados el {d}
call|打電話|Call|電話する|전화|Llamar
hours|營業時間|Hours|営業時間|영업시간|Horario
fee|費用|Fee|料金|요금|Precio
addr|地址|Address|住所|주소|Dirección
level|樓層|Level|階|층|Planta
where|放在哪裡|Where it is|設置場所|설치 위치|Dónde está
cuis|種類|Kind|種類|종류|Tipo
wcr|輪椅通行|Wheelchair access|車いす|휠체어|Silla de ruedas
bbr|尿布台|Baby changing|おむつ台|기저귀 교환대|Cambiador
netr|網路|Internet|ネット|인터넷|Internet
capr|容量|Capacity|収容数|수용|Capacidad
opr|經營單位|Run by|運営|운영|Gestiona
web|網站|Website|サイト|웹사이트|Web
partly|部分可以|Partly|一部可|일부 가능|En parte
wiki|看維基百科|Read on Wikipedia|ウィキペディアで読む|위키백과에서 보기|Leer en Wikipedia
l_note|來自公開資料，可能和現場不同。重要的事先打電話問。|From public data and may differ on site. Call ahead if it matters.|公開データのため現地と違うことがあります。大事な用事は先に電話を。|공개 자료라 현장과 다를 수 있습니다. 중요하면 먼저 전화하세요.|Datos públicos, puede variar. Llama antes si es importante.
l_note2|來自公開資料，沒有標示營業時間，可能和現場不同。|From public data without opening hours. It may differ on site.|公開データです。営業時間の記載がなく、現地と違うことがあります。|공개 자료이며 영업시간 정보가 없습니다. 현장과 다를 수 있습니다.|Datos públicos sin horario. Puede variar.
spot|記住現在位置|Remember this spot|今の場所を記録|지금 위치 기억|Recordar este sitio
spot_x|停車、集合點，等一下直接帶你回來|For your parked car or a meeting point|駐車場所や待ち合わせに|주차한 곳이나 약속 장소|Para el coche o un punto de encuentro
spot_n|{d} 的位置|Spot at {d}|{d} の場所|{d} 위치|Sitio a las {d}
spot_at|{d} 記住的|Remembered {d}|{d} に記録|{d}에 기억함|Guardado {d}
spot_ok|記住了，在「我的地點」。|Remembered under "My places".|「保存した場所」に記録しました。|"내 장소"에 저장했습니다.|Guardado en "Mis sitios".
spot_del|已移除這個位置。|Spot removed.|この場所を削除しました。|위치를 삭제했습니다.|Sitio eliminado.
wx_rain|現在有雨，記得帶傘|It's raining, take an umbrella|今は雨、傘を忘れずに|지금 비가 와요, 우산 챙기세요|Está lloviendo, lleva paraguas
wx_soon|可能快下雨了，帶傘比較保險|Rain is likely soon, take an umbrella|もうすぐ雨かも、傘があると安心|곧 비가 올 수 있어요, 우산 챙기세요|Puede llover pronto, lleva paraguas
wx_at|{h} 左右可能下雨|Rain likely around {h}|{h}ごろ雨の可能性|{h}쯤 비가 올 수 있음|Puede llover hacia las {h}
wx_air|空氣不好，在外面久待戴口罩|Poor air, consider a mask outside|空気が悪いです、外ではマスクを|공기가 나빠요, 밖에서는 마스크를|Mala calidad del aire, mejor con mascarilla
wx_hot|很熱，記得喝水|Very hot, drink water|とても暑い、水分を|매우 더워요, 물을 드세요|Mucho calor, bebe agua
wx_uv|太陽很強，記得防曬|Strong sun, use sunscreen|日差しが強い、日焼け対策を|햇볕이 강해요, 자외선 차단|Sol fuerte, usa protección
wx_cold|有點冷，多穿一件|Chilly, bring a layer|肌寒い、上着を|쌀쌀해요, 겉옷 챙기세요|Hace fresco, lleva abrigo
wx_dry|12 小時內不太會下雨|Rain unlikely for 12 hours|12時間は雨の心配なし|12시간 동안 비 소식 없음|Sin lluvia en 12 horas
wx_feel|體感 {n}°|feels like {n}°|体感 {n}°|체감 {n}°|sensación {n}°
wx_12|12 小時|12 hours|12時間|12시간|12 horas
rainp|下雨機率|Chance of rain|降水確率|강수 확률|Prob. de lluvia
air|空氣|Air|空気|공기|Aire
a1|好|good|良い|좋음|bueno
a2|普通|fair|普通|보통|aceptable
a3|敏感的人要注意|poor for some|敏感な人は注意|민감군 주의|malo para algunos
a4|不好|poor|悪い|나쁨|malo
tokiosk|點餐機地圖|Kiosk map|注文端末の地図|키오스크 지도|Mapa de quioscos
tokiosk_x|哪家的點餐機好按、輪椅能不能進，也可以回報|Which kiosks are easy to use, entrances, and reporting|使いやすい端末、入口、報告|쓰기 쉬운 키오스크, 출입구, 제보|Qué quioscos son fáciles de usar, accesos e informes
tolife|回到附近|Back to What's nearby|附近|Nearby|近く|주변|Cerca
around|近くの情報に戻る|주변으로 돌아가기|Volver a lo cercano
ab4|「附近」的資料自動來自 OpenStreetMap（地點）、CityBikes（共享單車）、Open-Meteo（天氣和空氣）、維基百科（景點）。查詢時會送出大約的位置，不含你的身分。|"What's around" comes automatically from OpenStreetMap (places), CityBikes (bikes), Open-Meteo (weather, air) and Wikipedia (sights). An approximate location is sent with each lookup, not who you are.|「近く」の情報は OpenStreetMap（場所）、CityBikes（自転車）、Open-Meteo（天気・空気）、ウィキペディア（名所）から自動で取得します。検索時におおよその位置を送りますが、個人情報は送りません。|"주변" 정보는 OpenStreetMap(장소), CityBikes(자전거), Open-Meteo(날씨·공기), 위키백과(명소)에서 자동으로 가져옵니다. 조회할 때 대략적인 위치를 보내며 신원은 보내지 않습니다.|"Qué hay cerca" viene automáticamente de OpenStreetMap (sitios), CityBikes (bicis), Open-Meteo (tiempo, aire) y Wikipedia (lugares). Se envía una ubicación aproximada, no quién eres.
skip|跳到內容|Skip to content|本文へ|본문으로|Ir al contenido
typename|位置選好了，請打店名。|Location set. Type the store name.|位置を選びました。店名を入力してください。|위치를 정했습니다. 매장 이름을 입력하세요.|Ubicación elegida. Escribe el nombre de la tienda.
kept|位置選好了，答案還在。|Location set. Your answers are kept.|位置を選びました。回答は残っています。|위치를 정했습니다. 답변은 그대로 있습니다.|Ubicación elegida. Tus respuestas siguen aquí.
fresh|這是另一家店，已換成新的回報。|Different store, so this is a new report.|別の店なので、新しい報告にしました。|다른 매장이라 새 제보로 바꿨습니다.|Es otra tienda: informe nuevo.
had|你回報過這家店，沒回答的會保留原本答案。|You reported this store before. Answers you leave open stay as they were.|この店は報告済みです。答えない項目は前のまま残ります。|이미 제보한 매장입니다. 답하지 않은 항목은 그대로 남습니다.|Ya informaste de esta tienda. Lo que no respondas se queda como estaba.
`;
var LANGS=["zh","en","ja","ko","es"],LNAME={zh:"繁體中文",en:"English",ja:"日本語",ko:"한국어",es:"Español"},BCP={zh:"zh-TW",en:"en-US",ja:"ja-JP",ko:"ko-KR",es:"es-ES"};
var T={};LANGS.forEach(function(l){T[l]={}});
ROWS.trim().split("\n").forEach(function(r){var p=r.split("|");LANGS.forEach(function(l,i){T[l][p[0]]=p[i+1]})});
