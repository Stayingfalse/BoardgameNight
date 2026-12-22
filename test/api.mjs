// API smoke test: start test/fake-bga.js and the server first (see CLAUDE.md), then: node test/api.mjs
const B=process.env.APP||'http://127.0.0.1:3100',F=process.env.FAKE||'http://127.0.0.1:4100';
const j=async(u,o)=>{const r=await fetch(B+u,o?{method:'POST',body:JSON.stringify(o)}:{});const t=await r.text();let v;try{v=JSON.parse(t)}catch{v=t}return{s:r.status,v}};
const ctl=o=>fetch(F+'/_ctl',{method:'POST',body:JSON.stringify(o)});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{console.log(c?'PASS':'FAIL',m);if(!c)process.exitCode=1};
let r=await j('/rooms',{name:'Friday',hostName:'Cez'});ok(r.s===200&&/^[A-Z2-9]{6}$/.test(r.v.code),'create room '+r.v.code);
const C=r.v.code,OK=r.v.key;
r=await j('/rooms/'+C.slice(0,3)+'-'+C.slice(3).toLowerCase());ok(r.s===200&&r.v.name==='Friday','lookup with dash/lowercase');
r=await j('/rooms/ABCDEF');ok(r.s===404,'unknown code 404');
r=await j(`/r/${C}/state`);ok(r.s===200&&!JSON.stringify(r.v).includes(OK),'state has no keys');
// join + admit
r=await j(`/r/${C}/join`,{name:'Alice'});const AK=r.v.key,AID=r.v.id;ok(r.v.status==='waiting','alice waiting');
r=await j(`/r/${C}/host`,{key:AK,action:'scene',scene:'game'});ok(r.s===403,'waiting person cannot host');
r=await j(`/r/${C}/host`,{key:OK,action:'admit',id:AID});ok(r.s===200,'owner admits alice');
r=await j(`/r/${C}/join`,{name:'Bob'});const BK=r.v.key,BID=r.v.id;await j(`/r/${C}/host`,{key:OK,action:'admit',id:BID});
r=await j(`/r/${C}/me`,{key:AK});ok(r.v.status==='in'&&r.v.role==='player','alice in');
r=await j(`/r/${C}/host`,{key:AK,action:'scene',scene:'game'});ok(r.s===403,'player cannot host');
r=await j(`/r/${C}/host`,{key:OK,action:'role',id:AID,role:'host'});r=await j(`/r/${C}/host`,{key:AK,action:'scene',scene:'game'});ok(r.s===200,'co-host can set scene');
{let X;r=await j(`/r/${C}/host`,{key:OK,action:'scene',scene:'hosts'});X=(await j(`/r/${C}/state`)).v;ok(r.s===200&&X.scene==='hosts'&&X.prevScene==='game','Hosts scene, remembers the scene before: '+X.prevScene);
r=await j(`/r/${C}/host`,{key:OK,action:'music',hosts:false});X=(await j(`/r/${C}/state`)).v;ok(X.music.hosts===false,'music tickbox for Hosts');}
await j(`/r/${C}/host`,{key:OK,action:'music',hosts:true});await j(`/r/${C}/host`,{key:OK,action:'scene',scene:'game'});
r=await j(`/r/${C}/host`,{key:AK,action:'remove',id:(await j(`/r/${C}/state`)).v.ownerId});ok(r.s===409,'cannot remove owner');
// link previews: Open Graph tags on the room page say who's in (escaped), the start page and a room that isn't open have their own
{const og=async u=>{const h=await(await fetch(B+u)).text(),g=k=>(h.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`))||[])[1]||'';return{t:g('og:title'),d:g('og:description'),i:g('og:image'),u:g('og:url'),h}};
let o=await og(`/r/${C}`);ok(o.t.startsWith('Friday · 3 people in')&&/Cez, Alice and Bob/.test(o.d)&&o.i===B+'/assets/og.png'&&o.u===B+'/r/'+C,'room preview: '+o.t+' / '+o.d);
r=await j(`/r/${C}/join`,{name:'Eve "<b>"'});await j(`/r/${C}/host`,{key:OK,action:'admit',id:r.v.id});const EID=r.v.id;
o=await og(`/r/${C}`);ok(o.d.includes('Eve &quot;&lt;b&gt;&quot;')&&!o.h.includes('"<b>"'),'names escaped in the preview');
await j(`/r/${C}/host`,{key:OK,action:'remove',id:EID});
o=await og('/r/Nowhere42');ok(/Nowhere42 isn&#39;t open/.test(o.d)&&o.t.startsWith('Nowhere42'),'preview of a room that is not open');
o=await og('/');ok(o.t==='Boardgame Night'&&o.d&&o.i,'start page preview');
ok((await fetch(B+'/assets/og.png')).headers.get('content-type')==='image/png','preview picture served');}
// signing OBS in to BGA: while on, the BGA source's link goes to BGA's sign-in page
r=await j(`/r/${C}/host`,{key:BK,action:'obs',cmd:'login',on:true});ok(r.s===403,'players cannot sign OBS in');
await j(`/r/${C}/host`,{key:OK,action:'obs',cmd:'login',on:true});
r=await fetch(B+`/r/${C}/bga`,{redirect:'manual'});ok(r.status===302&&r.headers.get('location')==='https://boardgamearena.com/account','BGA source opens the sign-in page');
await j(`/r/${C}/host`,{key:OK,action:'obs',cmd:'login',on:false});
r=await fetch(B+`/r/${C}/bga`,{redirect:'manual'});ok(r.status===200,'and goes back to the table (none yet) when done');
// table
await ctl({id:'123456',status:'open',players:[{id:'11',name:'AliceBGA',order:1},{id:'22',name:'bob_b',order:2},{id:'33',name:'Stranger',order:3}]});
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://example.com/table?table=123456'});ok(r.s===400,'rejects non-BGA link');
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://boardgamearena.com/table?table=123456'});ok(r.s===200,'table posted');
await sleep(600);let S=(await j(`/r/${C}/state`)).v;ok(S.table.status==='recruiting'&&S.seats.length===3,'roster read: '+S.table.status+' seats '+S.seats.length);
r=await j(`/r/${C}/act`,{key:AK,action:'claim',bgaId:'11'});ok(r.s===200,'alice claims');
r=await j(`/r/${C}/act`,{key:BK,action:'claim',bgaId:'11'});ok(r.s===409,'bob cannot take alice seat: '+r.v.error);
await j(`/r/${C}/act`,{key:BK,action:'claim',bgaId:'22'});await j(`/r/${C}/act`,{key:BK,action:'opened'});
await j(`/r/${C}/host`,{key:OK,action:'scene',scene:'break'});
// game starts -> live turns over the websocket
await ctl({id:'123456',status:'play',active:['11']});
await sleep(1500);S=(await j(`/r/${C}/state`)).v;ok(S.table.status==='playing'&&S.scene==='game','playing + auto Game: '+S.scene+' turns '+S.table.turns);
ok(JSON.stringify(S.active)==='["11"]','active from page: '+JSON.stringify(S.active));
await ctl({id:'123456',active:['22']});await sleep(300);S=(await j(`/r/${C}/state`)).v;ok(JSON.stringify(S.active)==='["22"]','ws turn change: '+JSON.stringify(S.active)+' '+S.table.turns);
await ctl({id:'123456',active:['11','22']});await sleep(300);S=(await j(`/r/${C}/state`)).v;ok(S.active.length===2,'multiactive');
// finish
await ctl({id:'123456',status:'finished',result:[{id:'22',name:'bob_b',rank:1,score:80},{id:'11',name:'AliceBGA',rank:2,score:70},{id:'33',name:'Stranger',rank:3,score:10}]});
await sleep(800);S=(await j(`/r/${C}/state`)).v;ok(S.games.length===1&&S.games[0].standings[0].personId===BID&&S.table.ended,'game recorded, winner bob');
await sleep(1300);S=(await j(`/r/${C}/state`)).v;ok(S.scene==='break','auto break after finish: '+S.scene);
// next game with remembered names
r=await j(`/r/${C}/host`,{key:OK,action:'nextGame'});await ctl({id:'777777',status:'open',game:'azul',server:'3',players:[{id:'22',name:'bob_b',order:1}]});
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'Play Azul for free with me: https://en.boardgamearena.com/3/azul?table=777777.'});await sleep(500);S=(await j(`/r/${C}/state`)).v;
ok(S.table.url.endsWith('/3/azul?table=777777')&&S.seats.length===1&&S.known[BID].includes('bob_b'),'next table, known names kept');
r=await fetch(B+`/r/${C}/bga`,{redirect:'manual'});ok(r.status===302&&r.headers.get('location').includes('777777'),'bga redirect');
// login wall on the game page -> turns over the websocket with the table page's visitor credentials; whose turn shows from the next move
await ctl({id:'777777',status:'play',login:true});await sleep(800);S=(await j(`/r/${C}/state`)).v;ok(S.table.turns==='live'&&S.table.status==='playing'&&/next move/.test(S.table.note),'login wall: live turns from the table page: '+S.table.turns+' / '+S.table.note);
await ctl({id:'777777',active:['22']});await sleep(500);S=(await j(`/r/${C}/state`)).v;ok(JSON.stringify(S.active)==='["22"]'&&!S.table.note,'login wall: the next move shows whose turn it is: '+JSON.stringify(S.active));
// and with no credentials on the table page either -> turns off
r=await j(`/r/${C}/host`,{key:OK,action:'nextGame'});await ctl({id:'888888',status:'play',game:'azul',server:'3',players:[{id:'22',name:'bob_b',order:1}],login:true,tablepage:false});
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://boardgamearena.com/table?table=888888'});await sleep(1500);S=(await j(`/r/${C}/state`)).v;ok(S.table.turns==='off'&&S.table.status==='playing','login wall, no table page: turns '+S.table.turns);
r=await j(`/r/${C}/host`,{key:OK,action:'finish',winners:['22']});S=(await j(`/r/${C}/state`)).v;ok(S.games.length===2&&S.games[1].standings[0].rank===1,'manual finish');
// BGA shows nothing to visitors who aren't signed in: the server signs in with BGA_USERNAME / BGA_PASSWORD and follows turns as that account
{ const acc=async o=>o?fetch(F+'/_acct',{method:'POST',body:JSON.stringify(o)}):(await fetch(F+'/_acct')).json(), adm=async()=>(await fetch(B+'/admin',{headers:{Authorization:'Basic '+Buffer.from('x:adm').toString('base64')}})).text();
  ok(/Signed in as <b>BotAcct/.test(await adm()),'admin: the server signed in to BGA at startup');
  const TB=String(900000+Math.floor(Math.random()*90000));
  r=await j(`/r/${C}/host`,{key:OK,action:'nextGame'});await ctl({id:TB,status:'play',game:'azul',server:'3',players:[{id:'22',name:'bob_b',order:1}],account:true});
  r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://boardgamearena.com/table?table='+TB});await sleep(1200);S=(await j(`/r/${C}/state`)).v;
  ok(S.table.status==='playing'&&S.table.turns==='live'&&S.seats.length===1,'signed-in table: status, players and live turns: '+S.table.turns+' '+S.table.note);
  await ctl({id:TB,active:['22']});await sleep(500);S=(await j(`/r/${C}/state`)).v;ok(JSON.stringify(S.active)==='["22"]','signed-in table: whose turn it is');
  // the session expires: the next look at the table signs in again
  const n0=(await acc()).signins;await sleep(3200);await acc({logout:true});await j(`/r/${C}/host`,{key:OK,action:'refresh'});await sleep(1200);
  S=(await j(`/r/${C}/state`)).v;ok((await acc()).signins===n0+1&&S.table.status==='playing'&&!S.table.error,'expired session: signed in again ('+(await acc()).signins+')');
  // a wrong password: the error shows on /admin and the table, tries are spaced out, and it recovers once the password is right again
  await sleep(3200);await acc({pass:'changed',logout:true});const t0=(await acc()).tries;
  for(let i=0;i<4;i++){await j(`/r/${C}/host`,{key:OK,action:'refresh'});await sleep(300);}
  await sleep(1500);S=(await j(`/r/${C}/state`)).v;const a1=await adm(),t1=(await acc()).tries;
  ok(/failed:<\/span> Wrong password/.test(a1)&&t1-t0===1,'wrong password: shown on /admin, one try for 4 looks: '+(t1-t0));
  ok(/sign-in failed: Wrong password/.test(S.table.error||''),'wrong password: the table says why: '+S.table.error);
  ok(!a1.includes('changed')&&!a1.includes('>pw<')&&!JSON.stringify(S).includes('changed'),'the password is never shown');
  await acc({pass:'pw'});await sleep(4500);await j(`/r/${C}/host`,{key:OK,action:'refresh'});await sleep(1200);S=(await j(`/r/${C}/state`)).v;
  ok(/Signed in as/.test(await adm())&&!S.table.error,'right password again: signed in after the wait');
  r=await j(`/r/${C}/host`,{key:OK,action:'finish',winners:['22']});S=(await j(`/r/${C}/state`)).v;ok(S.games.length===3,'signed-in game recorded'); }
// Codenames: the same journey with a codenames.game room (fake at CN_LOBBY)
const CNR='juzaf-'+Math.random().toString(36).replace(/[^a-z]/g,'').slice(0,6);
const cnc=o=>fetch(F+'/_cn',{method:'POST',body:JSON.stringify(o)});
await cnc({room:CNR,players:[{id:0,name:'Alice'},{id:1,name:'bob_b'},{id:2,name:'Carol'}]});
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'Join us: https://codenames.game/r/'+CNR+' !'});ok(r.s===200,'codenames room posted');
await sleep(800);S=(await j(`/r/${C}/state`)).v;
ok(S.table.kind==='codenames'&&S.table.status==='recruiting'&&S.seats.length===3&&!S.seats.some(x=>/Boardgame Night/.test(x.bgaName)),'codenames roster read (bot left out): '+S.table.status+' '+S.seats.map(x=>x.bgaName));
ok(S.table.url==='https://codenames.game/r/'+CNR,'codenames link kept');
r=await fetch(B+`/r/${C}/bga`,{redirect:'manual'});ok(r.status===200,'OBS fallback never sends OBS into a Codenames room');
await j(`/r/${C}/act`,{key:AK,action:'claim',bgaId:'0'});await j(`/r/${C}/act`,{key:BK,action:'claim',bgaId:'1'});
await cnc({room:CNR,teams:{0:'red/spymasters',1:'blue/operatives'}});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(S.seats[0].team==='red'&&S.seats[0].role==='spymasters'&&S.seats[1].team==='blue'&&S.seats[2].team===null,'teams read: '+S.seats.map(x=>x.team+'/'+x.role));
await j(`/r/${C}/host`,{key:OK,action:'scene',scene:'break'});
await cnc({room:CNR,phase:'game',active:'red/spymasters'});await sleep(400);S=(await j(`/r/${C}/state`)).v;
ok(S.table.status==='playing'&&S.scene==='game'&&JSON.stringify(S.active)==='["0"]'&&S.table.cn.board.length===25,'codenames playing, red spymaster to act, auto Game: '+JSON.stringify(S.active));
await cnc({room:CNR,active:'blue/operatives',clue:{word:'ocean',number:2}});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(JSON.stringify(S.active)==='["1"]'&&S.table.cn.clue&&S.table.cn.clue.word==='ocean'&&S.table.cn.guessesLeft===3,'clue and operatives: '+JSON.stringify(S.table.cn.clue));
await cnc({room:CNR,tip:{i:3,pid:1}});await cnc({room:CNR,tip:{i:1,pid:1}});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(JSON.stringify(S.table.cn.board[3].t)==='["1"]'&&JSON.stringify(S.table.cn.board[1].t)==='["1"]'&&S.table.cn.last===null,'operative marks read, no flip yet');
await cnc({room:CNR,tip:{i:3,pid:1,on:false}});
await cnc({room:CNR,reveal:1});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(S.table.cn.last===1&&!S.table.cn.board[1].t&&!S.table.cn.board[3].t,'last flip is card 1, marks cleared: '+S.table.cn.last);
ok(S.table.cn.board[1].r&&S.table.cn.board[1].c==='blue'&&S.table.cn.remaining.blue===7,'card revealed, blue left '+S.table.cn.remaining.blue);
// clue history: each clue with the cards guessed for it (from reveals we see, or the log's guessCard), kept through a resync with or without the log
{const L=()=>S.table.cn.log,show=()=>JSON.stringify(L());
ok(L().length===1&&L()[0].word==='ocean'&&L()[0].team==='blue'&&L()[0].g.length===1&&L()[0].g[0].w==='BANK'&&L()[0].g[0].c==='blue','clue log: ocean got BANK '+show());
await cnc({room:CNR,reveal:3,logGuess:true});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(L()[0].g.length===2&&L()[0].g[1].w==='DRAGON'&&L()[0].g[1].c==='neutral','a bystander, logged once '+show());
await cnc({room:CNR,active:'red/spymasters'});await cnc({room:CNR,active:'red/operatives',clue:{word:'tower',number:1},by:'Alice'});await cnc({room:CNR,reveal:4});await sleep(300);S=(await j(`/r/${C}/state`)).v;
ok(L().length===2&&L()[1].team==='red'&&L()[1].by==='Alice'&&L()[1].g[0].w==='EAGLE'&&L()[1].g[0].c==='blue','red clue, a wrong guess (blue card) '+show());
const before=show();await j(`/r/${C}/host`,{key:OK,action:'refresh'});await sleep(500);S=(await j(`/r/${C}/state`)).v;
ok(show()===before,'resync with the whole log: the same history '+show());
await cnc({room:CNR,noLog:true});await j(`/r/${C}/host`,{key:OK,action:'refresh'});await sleep(500);S=(await j(`/r/${C}/state`)).v;
ok(show()===before&&S.table.cn.clue&&S.table.cn.clue.word==='tower','resync without the log: history and clue kept');
await cnc({room:CNR,noLog:false});}
await cnc({room:CNR,gameover:{team:'blue',reason:'assassin'}});await sleep(400);S=(await j(`/r/${C}/state`)).v;
const cg=S.games.find(g=>g.game==='codenames');
ok(cg&&cg.winner==='blue'&&cg.standings.find(x=>x.rank===1).personId===BID&&cg.standings.length===2&&S.table.cn.board.every(c=>c.c),'codenames recorded: blue won, key shown');
await sleep(1300);S=(await j(`/r/${C}/state`)).v;ok(S.scene==='break','auto break after Codenames');
await cnc({room:CNR,next:true});await sleep(800);S=(await j(`/r/${C}/state`)).v;
ok(!S.table.ended&&S.table.status==='recruiting'&&S.seats.find(x=>x.bgaId==='0').personId===AID,'play again: new game, claims kept');
ok(!S.table.cn.log||S.table.cn.log.length===0,'play again: the clue log starts empty');
await cnc({room:CNR,phase:'game',active:'red/operatives'});await sleep(400);await cnc({room:CNR,gameover:{team:'red',reason:'cards'}});await sleep(400);
S=(await j(`/r/${C}/state`)).v;ok(S.games.filter(g=>g.game==='codenames').length===2,'second Codenames game recorded');
let fk=await(await fetch(F+'/_cn?room='+CNR)).json();ok(fk.players.filter(p=>/Boardgame Night/.test(p.name)).length===1,'one spectator seat in the room (credentials reused)');
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://codenames.game/r/no-such-room'});await sleep(600);S=(await j(`/r/${C}/state`)).v;
ok(S.table.status==='gone'&&/doesn't exist/.test(S.table.error),'unknown Codenames room: '+S.table.error);
r=await j(`/r/${C}/host`,{key:OK,action:'nextGame'});await sleep(200);fk=await(await fetch(F+'/_cn?room='+CNR)).json();ok(fk.watchers===0,'watcher leaves when the table changes');
{const {createRequire}=await import('node:module');const cnm=createRequire(import.meta.url)('../codenames.js');
const sh=[[['p#2',3],'2,3'],[{'p#4':true,'p#5':false},'4'],[[{playerID:'6'}],'6'],[null,''],['x','']];
ok(sh.every(([v,e])=>cnm.tipIds(v).join()===e),'marks: the likely shapes of tips are read');}
// named rooms: the same room (and OBS links) every week
{const NM='Potato'+Math.random().toString(36).replace(/[^a-z]/g,'').slice(0,5),NU=NM.toUpperCase(),raw=u=>fetch(B+u,{redirect:'manual'});
let n=await j('/rooms',{name:'Potato night',hostName:'Cez',slug:NM});ok(n.s===200&&n.v.code===NU&&n.v.slug===NM&&n.v.show===NM,'named room created: '+n.v.slug);
const NK=n.v.key;
r=await j('/rooms/'+NM.toLowerCase());ok(r.s===200&&r.v.slug===NM,'found by name, any case');
let h=await raw('/r/'+NU);ok(h.status===302&&h.headers.get('location')==='/r/'+NM,'address bar shows the name as typed');
h=await raw('/r/'+NM+'/overlay');ok(h.status===200,'overlay at /r/'+NM+'/overlay');
r=await j('/rooms',{name:'Mine now',hostName:'Eve',slug:NM.toLowerCase()});ok(r.s===409,'the name is taken for anyone else');
r=await j('/rooms',{name:'x',hostName:'Cez',slug:NM,key:NK});ok(r.s===200&&r.v.again&&r.v.code===NU&&r.v.key===NK,'the owner gets the same room back');
r=await j('/rooms',{name:'x',hostName:'Cez',slug:'ab'});ok(r.s===400,'too short a name refused');
r=await j('/rooms',{name:'x',hostName:'Cez',slug:'Ben!well'});ok(r.s===400,'only letters and numbers');
h=await raw('/r/Nobodyhere42/overlay');ok(h.status===200&&(await h.text()).includes('noRoom'),'overlay page served for a room not open yet');
r=await j('/r/Nobodyhere42/state');ok(r.s===404&&r.v.placeholder&&r.v.placeholder.name==='Nobodyhere42'&&r.v.placeholder.scene==='starting'&&!r.v.placeholder.vdo,'a room that is not open: 404 with a stand-in for the overlay');
r=await j(`/r/${NU}/host`,{key:NK,action:'close'});r=await j('/rooms/'+NM);ok(r.s===404,'owner closes: the name is free');
r=await j('/rooms',{name:'Mine now',hostName:'Eve',slug:NM});ok(r.s===200,'and someone else can take it');await j(`/r/${NU}/host`,{key:r.v.key,action:'close'});
// empty for NAMED_IDLE (8 s in the test, 3 h for real): the room closes and the name is free
const N2='Empty'+Math.random().toString(36).replace(/[^a-z]/g,'').slice(0,5);r=await j('/rooms',{name:'Quiet',hostName:'Cez',slug:N2});ok(r.s===200,'second named room');
await sleep(11000);r=await j('/rooms/'+N2);ok(r.s===404,'an empty named room closes after NAMED_IDLE');}
// music and banner
r=await j(`/r/${C}/host`,{key:OK,action:'music',src:'ncs',vol:250,brk:false,url:'javascript:alert(1)'});S=(await j(`/r/${C}/state`)).v;
ok(S.music.src==='ncs'&&S.music.vol===100&&S.music.brk===false&&S.music.url==='','music settings clamped');
r=await j(`/r/${C}/host`,{key:BK,action:'banner',title:'Hi'});ok(r.s===403,'player cannot banner');
r=await j(`/r/${C}/host`,{key:OK,action:'banner',title:'',sub:''});ok(r.s===409,'empty banner refused');
r=await j(`/r/${C}/host`,{key:OK,action:'banner',title:'Back in 5',color:'amber'});ok(r.s===200,'banner sent');
// background: settings clamped, bad links refused, upload by a host only, the old upload deleted when replaced
r=await j(`/r/${C}/host`,{key:OK,action:'bg',mode:'gradient',zoom:9,x:-5,dim:3,blur:99,game:true});S=(await j(`/r/${C}/state`)).v;
ok(S.bg.mode==='gradient'&&S.bg.zoom===2.5&&S.bg.x===0&&S.bg.dim===0.85&&S.bg.blur===20&&S.bg.game===true,'background settings clamped');
r=await j(`/r/${C}/host`,{key:OK,action:'bg',url:'javascript:alert(1)'});ok(r.s===409,'bad background link refused');
r=await j(`/r/${C}/host`,{key:BK,action:'bg',mode:'default'});ok(r.s===403,'player cannot change the background');
const PNG=Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1e1c6f30000000049454e44ae426082','hex');
const up=k=>fetch(`${B}/r/${C}/bgimg`,{method:'POST',headers:{'X-Key':k},body:PNG});
ok((await up(BK)).status===403,'player cannot upload a background');
const u1=(await(await up(OK)).json()).url;S=(await j(`/r/${C}/state`)).v;
ok(/\/av\/bg-\w+\.png$/.test(u1)&&S.bg.url===u1&&S.bg.mode==='custom','background uploaded');
ok((await fetch(B+u1)).status===200,'uploaded background served');
const u2=(await(await up(OK)).json()).url;await sleep(200);
ok(u2!==u1&&(await fetch(B+u1)).status===404,'replaced background deleted');
r=await j(`/r/${C}/host`,{key:OK,action:'bg',url:'https://example.com/pic.jpg'});await sleep(200);S=(await j(`/r/${C}/state`)).v;
ok(S.bg.url==='https://example.com/pic.jpg'&&(await fetch(B+u2)).status===404,'link replaces the upload');
await j(`/r/${C}/host`,{key:OK,action:'bg',mode:'default',zoom:1,x:50,dim:0,blur:0,game:false,url:''});
// Secret Hitler (needs SH_BASE on the server and our copy of Secret Hitler Online running there): played in the room page
S=(await j(`/r/${C}/state`)).v;
if((S.gm||[]).some(g=>g.kind==='secrethitler')){
  r=await j(`/r/${C}/act`,{key:BK,action:'shJoin'});ok(r.s===409||r.s===400,'shJoin needs a Secret Hitler game');
  r=await j(`/r/${C}/host`,{key:BK,action:'shNew'});ok(r.s===403,'players cannot start a lobby');
  r=await j(`/r/${C}/host`,{key:OK,action:'shNew'});ok(r.s===200,'host opens a Secret Hitler lobby');
  const a=(await j(`/r/${C}/act`,{key:AK,action:'shJoin'})).v,b=(await j(`/r/${C}/act`,{key:BK,action:'shJoin'})).v,a2=(await j(`/r/${C}/act`,{key:AK,action:'shJoin'})).v;
  ok(/^[A-Z]{4}$/.test(a.lobby)&&b.lobby===a.lobby&&/^https?:/.test(a.base),'shJoin: lobby and server');
  ok(a.name==='Alice'&&b.name==='Bob'&&a2.name==='Alice','shJoin: own name, the same each time');
  r=await j(`/r/${C}/act`,{action:'shJoin'});ok(r.s>=400,'shJoin needs a key');
  const ws=new WebSocket(a.base.replace(/^http/,'ws')+`/game?name=Alice&lobby=${a.lobby}`);await new Promise(x=>ws.onopen=x);await sleep(600);
  const raw=(await j(`/r/${C}/state`)).v;S=raw;
  ok(!JSON.stringify(raw).includes(a.lobby)&&S.table.id==='sh'&&S.table.url===''&&S.table.kind==='secrethitler','the lobby code is never public');
  ok(S.table.sh&&S.table.sh.state==='LOBBY'&&S.seats.some(x=>x.bgaId==='Alice'&&x.personId===AID),'Alice in the lobby, seated as herself');
  ws.close();
  r=await j(`/r/${C}/host`,{key:OK,action:'finish',team:'liberal'});S=(await j(`/r/${C}/state`)).v;const g=S.games.at(-1);
  ok(g.game==='secrethitler'&&g.winner==='liberal'&&!g.tableId.includes(a.lobby),'result recorded by hand, without the code: '+g.tableId);
  r=await j(`/r/${C}/host`,{key:OK,action:'nextGame'});
} else console.log('SKIP Secret Hitler: start the server with SH_BASE');
// owner handover, leave, close
r=await j(`/r/${C}/host`,{key:OK,action:'owner',id:AID});S=(await j(`/r/${C}/state`)).v;ok(S.ownerId===AID&&S.people.find(p=>p.id===AID).role==='owner','owner handed to alice');
r=await j(`/r/${C}/act`,{key:BK,action:'leave'});ok(r.s===200,'bob leaves');
r=await j(`/r/${C}/host`,{key:OK,action:'close'});ok(r.s===409,'non-owner cannot close');
r=await fetch(B+'/admin');ok(r.status===401,'admin needs password');
r=await fetch(B+'/admin',{headers:{Authorization:'Basic '+btoa('x:adm')}});ok((await r.text()).includes(C.slice(0,3)),'admin lists room');
r=await j(`/r/${C}/host`,{key:AK,action:'close'});ok(r.s===200,'owner closes');r=await j(`/r/${C}/state`);ok(r.s===404,'room gone');
console.log('code',C);
