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
r=await j(`/r/${C}/host`,{key:AK,action:'remove',id:(await j(`/r/${C}/state`)).v.ownerId});ok(r.s===409,'cannot remove owner');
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
r=await j(`/r/${C}/host`,{key:OK,action:'table',url:'https://en.boardgamearena.com/3/azul?table=777777'});await sleep(500);S=(await j(`/r/${C}/state`)).v;
ok(S.table.url.endsWith('/3/azul?table=777777')&&S.seats.length===1&&S.known[BID].includes('bob_b'),'next table, known names kept');
r=await fetch(B+`/r/${C}/bga`,{redirect:'manual'});ok(r.status===302&&r.headers.get('location').includes('777777'),'bga redirect');
// login wall -> turns off
await ctl({id:'777777',status:'play',login:true});await sleep(800);S=(await j(`/r/${C}/state`)).v;ok(S.table.turns==='off'&&S.table.status==='playing','login wall: turns '+S.table.turns);
r=await j(`/r/${C}/host`,{key:OK,action:'finish',winners:['22']});S=(await j(`/r/${C}/state`)).v;ok(S.games.length===2&&S.games[1].standings[0].rank===1,'manual finish');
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
await cnc({room:CNR,gameover:{team:'blue',reason:'assassin'}});await sleep(400);S=(await j(`/r/${C}/state`)).v;
const cg=S.games.find(g=>g.game==='codenames');
ok(cg&&cg.winner==='blue'&&cg.standings.find(x=>x.rank===1).personId===BID&&cg.standings.length===2&&S.table.cn.board.every(c=>c.c),'codenames recorded: blue won, key shown');
await sleep(1300);S=(await j(`/r/${C}/state`)).v;ok(S.scene==='break','auto break after Codenames');
await cnc({room:CNR,next:true});await sleep(800);S=(await j(`/r/${C}/state`)).v;
ok(!S.table.ended&&S.table.status==='recruiting'&&S.seats.find(x=>x.bgaId==='0').personId===AID,'play again: new game, claims kept');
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
h=await raw('/r/Nobodyhere42/overlay');ok(h.status===200&&(await h.text()).includes('waitForRoom'),'overlay page served for a room not open yet (it waits)');
// a new night: the room was empty for NIGHT_GAP (2 s in the test) and someone comes back → tonight's games, table and scene start again
await j(`/r/${NU}/host`,{key:NK,action:'table',url:'https://boardgamearena.com/table?table=424242'});await j(`/r/${NU}/host`,{key:NK,action:'scene',scene:'game'});
const visit=async()=>{const ac=new AbortController(),rs=await fetch(B+`/r/${NM}/events?k=${NK}`,{signal:ac.signal}),rd=rs.body.getReader();let t='';while(!/event: state\ndata: .*\n/.test(t)){const x=await rd.read();if(x.done)break;t+=new TextDecoder().decode(x.value)}ac.abort();return JSON.parse(t.match(/event: state\ndata: (.*)\n/)[1])};
let st=await visit();ok(st.table&&st.scene==='game','same night: table and scene kept');
await sleep(2600);st=await visit();ok(!st.table&&st.scene==='starting'&&st.games.length===0&&st.people.length===1&&st.named,'new night after the room was empty: table, games and scene reset, people kept');
r=await j(`/r/${NU}/host`,{key:NK,action:'close'});r=await j('/rooms/'+NM);ok(r.s===404,'owner closes: the name is free');
r=await j('/rooms',{name:'Mine now',hostName:'Eve',slug:NM});ok(r.s===200,'and someone else can take it');await j(`/r/${NU}/host`,{key:r.v.key,action:'close'});}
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
// owner handover, leave, close
r=await j(`/r/${C}/host`,{key:OK,action:'owner',id:AID});S=(await j(`/r/${C}/state`)).v;ok(S.ownerId===AID&&S.people.find(p=>p.id===AID).role==='owner','owner handed to alice');
r=await j(`/r/${C}/act`,{key:BK,action:'leave'});ok(r.s===200,'bob leaves');
r=await j(`/r/${C}/host`,{key:OK,action:'close'});ok(r.s===409,'non-owner cannot close');
r=await fetch(B+'/admin');ok(r.status===401,'admin needs password');
r=await fetch(B+'/admin',{headers:{Authorization:'Basic '+btoa('x:adm')}});ok((await r.text()).includes(C.slice(0,3)),'admin lists room');
r=await j(`/r/${C}/host`,{key:AK,action:'close'});ok(r.s===200,'owner closes');r=await j(`/r/${C}/state`);ok(r.s===404,'room gone');
console.log('code',C);
