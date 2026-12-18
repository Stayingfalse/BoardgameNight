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
