/* Wild Card "table" (Jack, 2026-11-28): scan once, then every game comes to you.
   - The hub (games.html) starts/joins a table: tables/{CODE}/members, saved in localStorage.
   - When anyone at the table hosts a game, the game page announces it at tables/{CODE}/current.
   - Every page at that table shows a banner "<name> started <game> - Join"; one tap joins with the
     saved name (?auto=1), no new QR code.
   Loaded after each page has called firebase.initializeApp. */
(function(){
  if(typeof firebase==='undefined' || !firebase.apps || !firebase.apps.length) return;
  var LS_T='wc_table', LS_N='wc_name';
  function get(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
  function put(k,v){ try{ if(v) localStorage.setItem(k,v); else localStorage.removeItem(k); }catch(e){} }
  var NAMES={'traitors2.html':'The Traitors','oddoneout.html':'Odd One Out','mostlikely.html':'Most Likely To'};
  var page=(location.pathname.split('/').pop()||'games.html');
  var isGamePage=!!NAMES[page];
  var db=firebase.database();
  var loadedAt=Date.now();

  var WC=window.WCTable={
    table:function(){ return get(LS_T); },
    name:function(){ return get(LS_N); },
    setTable:function(c){ put(LS_T,c); },
    setName:function(n){ put(LS_N,(n||'').trim()); },
    gameName:function(g){ return NAMES[(g||'').split('?')[0]]||'a game'; },
    joinUrl:function(cur){ var g=cur.game||''; return g+(g.indexOf('?')>=0?'&':'?')+'auto=1#'+cur.room; }
  };

  // --- banner (all pages) ---
  var bar=document.createElement('div');
  bar.id='wcBar';
  bar.style.cssText='position:fixed;left:10px;right:10px;bottom:12px;z-index:60;display:none;padding:12px 14px;border-radius:14px;background:#f4ead2;color:#1b1407;font:15px/1.3 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.45);align-items:center;gap:10px';
  bar.innerHTML='<div id="wcBarTxt" style="flex:1"></div><button id="wcBarGo" style="border:none;border-radius:10px;padding:10px 14px;background:#1b1407;color:#f4ead2;font-weight:700;cursor:pointer">Join</button><button id="wcBarX" style="border:none;background:none;color:#1b1407;font-size:18px;cursor:pointer;padding:4px 6px">✕</button>';
  document.body.appendChild(bar);
  var dismissed='';
  document.getElementById('wcBarX').onclick=function(){ bar.style.display='none'; dismissed=bar.dataset.room||''; };
  function myRoom(){ try{ return window.code||''; }catch(e){ return ''; } }
  function showBanner(cur){
    if(!cur || !cur.room || !cur.game){ bar.style.display='none'; return; }
    var fresh = !cur.ts || (Date.now()-cur.ts < 3*3600*1000);
    if(!fresh || cur.room===myRoom() || cur.room===dismissed){ bar.style.display='none'; return; }
    bar.dataset.room=cur.room;
    document.getElementById('wcBarTxt').innerHTML='<b>'+esc(cur.by||'Someone')+'</b> started <b>'+esc(WC.gameName(cur.game))+'</b>';
    document.getElementById('wcBarGo').onclick=function(){ location.href=WC.joinUrl(cur); };
    bar.style.display='flex';
  }
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  var lastCur=null;
  var watched=null;
  function watchTable(){ var t=WC.table(); if(watched){ watched.off(); watched=null; } if(!t) return;
    watched=db.ref('tables/'+t+'/current'); watched.on('value',function(s){ lastCur=s.val(); showBanner(lastCur); }); }
  setInterval(function(){ if(lastCur) showBanner(lastCur); },1500); // hides it once you are in that room
  window.WCTable.refresh=function(){ watchTable(); };

  if(!isGamePage){ return; } // the hub runs its own table UI and calls WCTable.refresh()

  // --- game pages ---
  firebase.auth().onAuthStateChanged(function(u){ if(u) watchTable(); });

  // prefill names from the table; remember any name typed
  function prefill(){ var n=WC.name(); if(!n) return; ['joinName','hostNameIn'].forEach(function(id){ var el=document.getElementById(id); if(el && !el.value) el.value=n; }); }
  setTimeout(prefill,300);
  document.addEventListener('click',function(e){ var id=e.target&&e.target.id;
    if(id==='joinGo'){ var n=document.getElementById('joinName'); if(n&&n.value.trim()) WC.setName(n.value); }
    if(id==='hostCreate'){ var h=document.getElementById('hostNameIn'); if(h&&h.value.trim()) WC.setName(h.value);
      // announce the new room to the table once the page has a code
      var tries=0, iv=setInterval(function(){ tries++; var c=myRoom();
        if(c && window.isHost){ clearInterval(iv); var t=WC.table(); if(t){ var g=page+location.search.replace(/[?&]auto=1/,'').replace(/^&/,'?');
          db.ref('tables/'+t+'/current').set({game:g,room:c,by:WC.name()||'',ts:firebase.database.ServerValue.TIMESTAMP}); } }
        if(tries>40) clearInterval(iv); },250); }
  },true);

  // ?auto=1 : join the room in the URL with the saved name, no typing
  if(/[?&]auto=1/.test(location.search) && WC.name()){
    var tries=0, iv=setInterval(function(){ tries++;
      var sj=document.getElementById('s-join'), go=document.getElementById('joinGo'), nm=document.getElementById('joinName');
      if(sj && sj.classList.contains('on') && go && nm && window.myUid){ clearInterval(iv); nm.value=WC.name(); go.click();
        try{ history.replaceState(null,'',location.pathname+location.search.replace(/[?&]auto=1/,'').replace(/^&/,'?')+location.hash); }catch(e){} }
      if(tries>60) clearInterval(iv); },250);
  }
})();

/* Required "How to play" before the lobby (Jack, 11/28): you join, your name is in, then the rules
   screen; tap "I'm ready" and your name gets a ✓ in everyone's lobby. */
(function(){
  var NAMES={'traitors2.html':1,'oddoneout.html':1,'mostlikely.html':1};
  if(!NAMES[(location.pathname.split('/').pop()||'')]) return;
  var lobby=document.getElementById('s-lobby'), rules=document.getElementById('s-rules'), back=document.getElementById('rulesBack');
  if(!lobby||!rules||!back||typeof window.show!=='function') return;
  var done=false, backText=back.textContent;
  function alreadyReady(){ try{ return !!(window.PLAYERS && window.myUid && window.PLAYERS[window.myUid] && window.PLAYERS[window.myUid].ready); }catch(e){ return false; } }
  new MutationObserver(function(){
    if(done || !lobby.classList.contains('on')) return;
    if(alreadyReady()){ done=true; return; }
    done=true; window.wcReading=true; back.textContent="Next — I'm ready to play"; window.show('s-rules');
  }).observe(lobby,{attributes:true,attributeFilter:['class']});
  // host sees how many are ready
  var rdy=document.createElement('div'); rdy.style.cssText='text-align:center;margin-top:6px;font-weight:700'; var ln=document.getElementById('lobbyNarr'); if(ln&&ln.parentNode) ln.parentNode.insertBefore(rdy,ln.nextSibling);
  setInterval(function(){ try{ if(!lobby.classList.contains('on')){ return; } var P=window.PLAYERS||{}; var ids=Object.keys(P).filter(function(u){return P[u]&&!P[u].captain;}); var r=ids.filter(function(u){return P[u].ready;}).length; rdy.textContent=ids.length?(r+' of '+ids.length+' ready ✓'):''; }catch(e){} },800);
  document.addEventListener('click',function(e){
    if(!window.wcReading || !e.target || e.target.id!=='rulesBack') return;
    e.stopImmediatePropagation(); e.preventDefault();
    window.wcReading=false; back.textContent=backText;
    try{ if(window.gref && window.myUid) window.gref.child('players/'+window.myUid+'/ready').set(true); }catch(err){}
    try{ window.show('s-lobby'); if(typeof window.renderLobbyView==='function') window.renderLobbyView(); }catch(err){}
  },true);
})();

/* In-game "How to play" as a pop-up (Jack, 11/28): opens over whatever screen you are on, closes
   back to it, so you never lose your place. Everyone has the same button, so tapping it gives
   nothing away. */
(function(){
  var page=(location.pathname.split('/').pop()||'');
  if(!{'traitors2.html':1,'oddoneout.html':1,'mostlikely.html':1}[page]) return;
  var rules=document.getElementById('s-rules'); if(!rules) return;
  var ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;z-index:80;display:none;background:rgba(5,8,10,.94);overflow:auto;padding:56px 20px 30px;color:#eee;font-size:1rem;line-height:1.45';
  ov.innerHTML='<div style="max-width:34em;margin:0 auto"><div id="wcHelpBody"></div><button id="wcHelpClose" style="display:block;width:100%;margin-top:18px;padding:15px;border:none;border-radius:13px;font:inherit;font-weight:700;background:#e9dfc6;color:#151006;cursor:pointer">Back to the game</button></div>';
  document.body.appendChild(ov);
  function open(){ var c=rules.cloneNode(true); var b=c.querySelector('#rulesBack'); if(b) b.remove(); c.removeAttribute('id'); c.className=''; c.style.display='block';
    var body=document.getElementById('wcHelpBody'); body.innerHTML=''; body.appendChild(c); ov.style.display='block'; ov.scrollTop=0; }
  document.getElementById('wcHelpClose').onclick=function(){ ov.style.display='none'; };
  var existing=document.getElementById('helpBtn');
  if(existing){ existing.onclick=function(e){ e.preventDefault(); open(); }; return; }
  var btn=document.createElement('button'); btn.type='button'; btn.textContent='How to play';
  btn.style.cssText='position:fixed;top:10px;right:10px;z-index:50;padding:7px 12px;border:1px solid rgba(255,255,255,.25);border-radius:10px;background:rgba(0,0,0,.45);color:#e8e0cc;font:inherit;font-size:13px;cursor:pointer;display:none';
  btn.onclick=open; document.body.appendChild(btn);
  setInterval(function(){ var on=document.querySelector('.scr.on'); var id=on&&on.id; btn.style.display=(id && ['s-land','s-rules','s-hostname','s-join'].indexOf(id)<0)?'block':'none'; },700);
})();
