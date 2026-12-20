// Background music for the starting, break and ending scenes (state.music), from StreamOverlay. Nothing is stored on the server: presets are YouTube
// channels/playlists from libraries that allow use on streams, played through YouTube's embed player (controlled with
// postMessage, so no extra script), or a custom YouTube link / direct audio URL (mp3, ogg, Icecast...).
// Presets use ordinary PL... playlists: YouTube's embed stopped playing channel-uploads playlists (UU...) and live_stream?channel=
// ("This content isn't available"), without reporting an error to the page.
// state.music = {src:''|preset id|'custom', url, credit, vol:0-100, starting:bool, hosts:bool (Hosts, played quieter), brk:bool (Break), ending:bool, shuffle:bool, show:bool, paused:bool}
const MUSIC_PRESETS=[
  {id:'streambeats',name:'StreamBeats by Harris Heller',genre:'lofi, chill, synthwave, hype mixes',credit:'Music: StreamBeats by Harris Heller',
   terms:'Free for streams. No sign-up and no credit needed.',more:'https://www.streambeats.com/',yt:['list:PLhIzey5JOsYHEnJ_xTu2OMUbJHi8TcB27']}, // StreamBeats Originals
  {id:'ncs',name:'NCS (NoCopyrightSounds)',genre:'EDM, electronic, upbeat',credit:'Music provided by NoCopyrightSounds',
   terms:'Free for streams. Credit is required: put "Music provided by NoCopyrightSounds, ncs.io" in your stream description.',more:'https://ncs.io/usage-policy',yt:['list:PLRBp0Fe2GpgnRZpKULnyDQv9e_q41M6St','list:PLRBp0Fe2Gpgm_u2w2a2isHw29SugZ34cD']}, // Background Music, Top 100
  {id:'lofigirl',name:'Lofi Girl (live radio)',genre:'lofi hip hop',credit:'Music provided by Lofi Girl',
   terms:'Lofi Girl asks streamers to credit them in the stream description. Plays their live radios, or their Study Sessions playlist if those won\'t play.',more:'https://lofigirl.com/',
   yt:['list:PL6NdkXsPL07Il2hEQGcLI4dg_LTg7xA2L','list:PL6NdkXsPL07LBOz-XhgCJJGlI4jarMKzp']}, // Radios, Study Sessions
];
const MUSIC0={src:'',url:'',credit:'',vol:35,starting:true,hosts:true,brk:true,ending:true,shuffle:true,show:true,paused:false};
const musicKey=scene=>scene==='break'?'brk':scene; // which tickbox a scene follows
// A YouTube link becomes 'list:ID', 'video:ID', 'vlist:VIDEO:LIST' or 'live:CHANNEL'. A channel link (/channel/UC...) plays its uploads.
function ytParse(u){
  if(/^UC[\w-]{22}$/.test(u.trim()))return'list:UU'+u.trim().slice(2); // a bare channel ID plays its uploads
  let x;try{x=new URL(u.trim())}catch{return null}
  const h=x.hostname.replace(/^(www|m|music)\./,''),q=x.searchParams,id=s=>/^[\w-]{6,}$/.test(s||'')?s:'';
  if(h==='youtu.be'){const v=id(x.pathname.slice(1));return v&&(id(q.get('list'))?'vlist:'+v+':'+q.get('list'):'video:'+v)}
  if(h!=='youtube.com'&&h!=='youtube-nocookie.com')return null;
  const p=x.pathname.split('/').filter(Boolean),list=id(q.get('list'));
  if(p[0]==='channel'&&/^UC[\w-]{22}$/.test(p[1]||''))return p[2]==='live'?'live:'+p[1]:'list:UU'+p[1].slice(2);
  const v=p[0]==='watch'?id(q.get('v')):['live','shorts','embed'].includes(p[0])&&p[1]!=='videoseries'?id(p[1]):'';
  if(v)return list?'vlist:'+v+':'+list:'video:'+v;
  return list?'list:'+list:null;
}
// what to play for a music setting: {yt:[...]} or {audio:url} or null
function musicSource(m){
  if(!m||!m.src)return null;
  const pr=MUSIC_PRESETS.find(p=>p.id===m.src);if(pr)return{yt:pr.yt,credit:pr.credit};
  if(m.src!=='custom'||!m.url)return null;
  const y=ytParse(m.url);if(y)return{yt:[y],credit:m.credit||''};
  if(/^https?:\/\/([\w-]+\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(m.url.trim()))return null; // e.g. an @handle: needs the /channel/UC... link
  return /^https?:\/\//i.test(m.url.trim())?{audio:m.url.trim(),credit:m.credit||''}:null;
}
function ytEmbed(s){
  const [k,a,b]=s.split(':'),base='https://www.youtube.com/embed/',o='enablejsapi=1&controls=0&playsinline=1&rel=0&origin='+encodeURIComponent(location.origin);
  if(k==='list')return base+'videoseries?list='+a+'&loop=1&'+o;
  if(k==='vlist')return base+a+'?list='+b+'&loop=1&'+o;
  if(k==='live')return base+'live_stream?channel='+a+'&'+o;
  return base+a+'?playlist='+a+'&loop=1&'+o; // a single video loops via playlist=itself
}
// nmjMusic(box, {onTitle, onBlocked}) -> {set(m, active), unlock()}: plays m while active is true, fading in and out.
// The player is kept (paused) while inactive so the music carries on where it left off.
function nmjMusic(box,cb={}){
  let key='',src=null,el=null,tries=0,errs=0,vol=0,want=0,fade=0,playing=false,yReady=false,fresh=false,jump=false,plen=0,yState=-1,yMuted=false,guard=0,lastM=null,dog=0,blocked=false,sawBuf=false,okSrc=false;
  const yt=(func,...args)=>{if(el&&el.tagName==='IFRAME'&&el.contentWindow)el.contentWindow.postMessage(JSON.stringify({event:'command',func,args,id:1,channel:'widget'}),'*')};
  const apply=v=>{vol=v;if(!el)return;if(el.tagName==='AUDIO')el.volume=Math.max(0,Math.min(1,v/100));else yt('setVolume',Math.round(v))};
  function ramp(to,done){ // ~1.5 s volume fade
    clearInterval(fade);want=to;const from=vol,t0=performance.now();
    fade=setInterval(()=>{const k=Math.min(1,(performance.now()-t0)/1500);apply(from+(to-from)*k);if(k>=1){clearInterval(fade);if(done)done()}},50);
  }
  function drop(){clearInterval(fade);clearTimeout(guard);clearTimeout(dog);yState=-1;yMuted=false;if(el){if(el.tagName==='AUDIO')el.pause();el.remove()}el=null;yReady=false;playing=false;vol=0;if(cb.onTitle)cb.onTitle('')}
  function build(){
    drop();if(!src)return;
    if(src.audio){
      el=document.createElement('audio');el.src=src.audio;el.loop=true;el.preload='auto';el.volume=0;box.append(el);
      el.onerror=()=>{if(cb.onTitle)cb.onTitle('')};
      return;
    }
    el=document.createElement('iframe');el.allow='autoplay;encrypted-media';el.referrerPolicy='strict-origin-when-cross-origin';
    el.src=ytEmbed(src.yt[tries%src.yt.length]);fresh=true;okSrc=false;jump=false;plen=0;
    // YouTube only reports events (ready, title, errors) once it has been told someone is listening
    const f=el,hello=setInterval(()=>{if(el!==f||yReady)return clearInterval(hello);f.contentWindow&&f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*')},500);
    box.append(el);
  }
  addEventListener('message',e=>{
    if(!el||el.tagName!=='IFRAME'||e.source!==el.contentWindow)return;
    let d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}
    if(!d||!d.event)return;
    if(d.info&&Array.isArray(d.info.playlist)&&d.info.playlist.length){plen=d.info.playlist.length;if(jump){jump=false;yt('playVideoAt',Math.floor(Math.random()*plen))}}
    if(d.event==='onReady'&&!yReady){yReady=true;yt('setVolume',Math.round(vol));if(playing)start()}
    if(d.event==='infoDelivery'&&d.info){
      const v=d.info.videoData;if(v&&v.title&&cb.onTitle)cb.onTitle(v.title);
      if(typeof d.info.playerState==='number')yState=d.info.playerState;
      if(typeof d.info.muted==='boolean')yMuted=d.info.muted;
      if(yState===1){errs=0;okSrc=true}if(yState===3)sawBuf=true;
    }
    if(d.event==='onError')skip(); // a video that can't be embedded
  });
  // skip a track that won't play: the next one in a playlist, else the preset's next source (after 8 in a row, give up on this source)
  function skip(){
    if(!el||el.tagName!=='IFRAME')return;
    if(isList()&&++errs<(okSrc?8:2)){yt('nextVideo');watch();return} // a source that never played anything is dropped sooner
    if(src.yt.length>1&&tries<src.yt.length-1){const was=playing;tries++;errs=0;build();if(was)play()}
  }
  // (blocked sound looks like 'unstarted' or 'muted'; a track that won't load goes through 'buffering', so it isn't mistaken for a block)
  // YouTube doesn't always report an error ("This content isn't available" just sits there buffering): if nothing has started
  // playing 15 s after we asked, skip. Not while the browser is blocking sound (that's the 'Click for sound' case, a click fixes it).
  function watch(){clearTimeout(dog);dog=setTimeout(()=>{if(playing&&!blocked&&el&&el.tagName==='IFRAME'&&yState!==1&&yState!==2)skip()},15000)}
  const isList=()=>src&&src.yt&&/^(list|vlist):/.test(src.yt[tries%src.yt.length]);
  function start(){ // YouTube: the first play of a shuffled playlist jumps to a random track (once the player has told us how many there are)
    yt('unMute');sawBuf=false;
    if(fresh&&isList()&&lastM&&lastM.shuffle){yt('setShuffle',true);if(plen)yt('playVideoAt',Math.floor(Math.random()*plen));else{jump=true;yt('playVideo')}}else yt('playVideo');
    fresh=false;
    // a browser tab blocks sound until the page has had a click (OBS doesn't): YouTube then stays unstarted, or plays muted.
    // Tell the page (it shows "Click for sound"; the click calls unlock(), which plays again with the page's permission).
    clearTimeout(guard);guard=setTimeout(()=>{if(playing&&el&&el.tagName==='IFRAME'&&(yMuted||(!sawBuf&&(yState===-1||yState===5||yState===2)))){blocked=true;if(cb.onBlocked)cb.onBlocked()}},4000);
    watch();
  }
  function play(){
    playing=true;
    if(el&&el.tagName==='AUDIO')el.play().catch(()=>{if(cb.onBlocked)cb.onBlocked()});
    else if(yReady)start();
    ramp(lastM?+lastM.vol||0:0);
  }
  return{
    set(m,on){
      lastM=m;const s=musicSource(m),k=JSON.stringify(s&&[s.yt,s.audio]);
      if(k!==key){key=k;src=s;tries=0;errs=0;drop()}
      if(!src)return;
      src.credit=s.credit;
      if(on){if(!el)build();if(!playing)play();else if(want!==(+m.vol||0))ramp(+m.vol||0)}
      else if(playing){playing=false;ramp(0,()=>{if(playing)return;if(el&&el.tagName==='AUDIO')el.pause();else yt('pauseVideo')})}
    },
    unlock(){blocked=false;if(playing)play()},
    credit:()=>src?src.credit:'',
  };
}
