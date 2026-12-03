// ================= screens: Volt colours (light grey ground, white and black cards, lime shapes) with the premium controls, colour player cut-outs =================
const S={tab:"home",date:TODAY,doms:["Daily"],grp:(()=>{try{return localStorage.getItem("tt-grp")||""}catch(_){return ""}})(),mlist:(()=>{try{return localStorage.getItem("tt-mlist")||null}catch(_){return null}})(),setDom:"Daily",setMode:"acts",newAct:"",newMax:"",newDom:"",
  hdom:"Daily",htop:"This week",rdomain:"Overall",period:"All time",dlPeriod:"This month",player:null,dlp:"",notes:true,np:{name:"",group:"",dob:""},sync:null,busy:"",
  pmode:(()=>{try{return localStorage.getItem("tt-pmode")==="teams"?"teams":"players"}catch(_){return "players"}})(),
  sess:(()=>{try{return localStorage.getItem("tt-sess")==="Evening"?"Evening":"Morning"}catch(_){return "Morning"}})(),
  team:null,tq:"",tfocus:null,rmode:"players",delArm:null};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// big "points saved" sign after Save day: a lime tick on success, a clock when kept offline, red on failure
const TICKI='<svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const WAITI='<svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>';
function done(kind,head,sub){const d=$("#done");d.className="done "+kind;
  d.innerHTML=`<div class="card"><span class="mark">${kind==="ok"?TICKI:kind==="wait"?WAITI:"!"}</span><b>${esc(head)}</b><span>${esc(sub)}</span></div>`;
  d.hidden=false;clearTimeout(done.h);done.h=setTimeout(()=>d.hidden=true,kind==="ok"?2600:4200)}
function toast(m){const t=$("#toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3200)}
const ord=n=>n?n+(["th","st","nd","rd"][(n%100-20)%10]||["th","st","nd","rd"][n%100]||"th"):"–";
const fmtDate=d=>new Date(d+"T00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
const initials=n=>n.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();
const splitName=n=>{const w=String(n).trim().split(/\s+/);return w.length>1?[w.slice(0,-1).join(" "),w.at(-1)]:["",w[0]||""]};
const firstName=n=>String(n).trim().split(/\s+/)[0]||"";
const shortGroup=g=>String(g||"").replace(/^group\s*/i,"G")||"All";
// each player gets one of Siva's cut-outs (girls' or boys' shots), always the same one for that player
const cutFor=p=>{const set=/^f/i.test(p.gender||"")?["celebrate","kick"]:["stand","header","juggle","dribble"];let h=0;for(const c of String(p.id))h=(h*31+c.charCodeAt(0))>>>0;return set[h%set.length]};
const cutImg=p=>`img/p-${cutFor(p)}.webp`;

// ---------- shared pieces ----------
const TABS=[["home","Home"],["points","Mark points"],["teams","Teams"],["rank","Leaderboard"],["downloads","Downloads"],["setup","Challenges"]];
// the app's logo (Siva's growth arrow, 3 Dec)
const LOGO="icons/logo.png";
const logo=()=>`<img class="logo" src="${LOGO}" alt="Talent Tracker">`;
const navBtns=()=>`<span class="nlogo">${logo()}</span>`+TABS.map(([t,l])=>`<button data-tab="${t}" aria-label="${l}" title="${l}" aria-current="${t===S.tab&&S.player==null?"page":"false"}">${NAVI[t]}</button>`).join("");
const when=(date,sm,input)=>{const d=new Date(date+"T00:00");
  return `<${input?"label":"div"} class="when"><span class="wd">${d.toLocaleDateString("en-IN",{weekday:"short"})}</span><span class="dt">${d.getDate()} ${d.toLocaleDateString("en-IN",{month:"short"})}</span>${input?CALI:""}${input||""}</${input?"label":"div"}>`};
const title=(a,b,side="")=>`<div class="title"><h1>${a}<span class="lm">${b}</span></h1>${side}</div>`;
const backBtn=attr=>`<button class="back" ${attr} aria-label="Back">${BACKI}</button>`;
const chips=(label,key,opts,cur,name=x=>x,cls="")=>`<div class="chips ${cls}">${label?`<span class="lb">${label}</span>`:""}${opts.map(o=>`<button data-set="${key}" data-val="${esc(o)}" aria-pressed="${o===cur}">${esc(name(o))}</button>`).join("")}</div>`;
// segmented switch (Players / Teams, Morning / Evening)
const seg=(key,opts,cur,name=x=>x,cls="")=>`<div class="seg ${cls}" role="group">${opts.map(o=>`<button data-set="${key}" data-val="${esc(o)}" aria-pressed="${o===cur}">${esc(name(o))}</button>`).join("")}</div>`;
const tinit=t=>initials(t.name)||"T";
const stat=(v,k,cls="")=>`<div class="card stat ${cls}"><div class="v num">${esc(v)}</div><div class="k">${k}</div></div>`;
const noPlayers=()=>`<div class="card pad stack"><div class="rowx"><span class="ldot wait"></span><h3>Add your players</h3></div><span class="small">${LOADED.players||!CONN?"Bring in your football players from your sports app sheet, or add them by hand.":"Loading your players…"}</span>${LOADED.players||!CONN?`<button class="gbtn" data-go="setup" data-mode="players">Players</button>`:""}</div>`;
// two columns on a computer; on a phone the wrappers vanish and everything stacks in this order
const cols=(a,b,cls="")=>`<div class="cols ${cls}"><div class="col">${a}</div><div class="col">${b}</div></div>`;
const saveLine=()=>`<div class="saved" id="savestate"></div>`;
const PERIODS=["This week","This month","Last 3 months","All time"];
const PSHORT={"This week":"Week","This month":"Month","Last 3 months":"3 months","All time":"All time"};

// this week's numbers for one domain: best single-day count per activity, top player, average per player
function domainWeek(d,g){
  const wk=range("This week"),best={},by=index();let sum=0,np=0;
  inGrp(g).forEach(p=>{let s=0;((by[p.id]||{})[d]||[]).forEach(([dt,v,r])=>{if(!inR(dt,wk))return;s+=v;Object.entries(r).forEach(([k,x])=>{best[k]=Math.max(best[k]||0,+x||0)})});if(s>0){sum+=s;np++}});
  const top=rankList(d,g,wk)[0];
  return {best,top:top&&top.s>0?top.p:null,avg:np?Math.round(sum/np*10)/10:0,sum};
}
// glowing lime ring with a dial of ticks around it, like the reference's charging gauge; the number sits on top in HTML
const gauge=(pct,size,label)=>{const c=size/2,r=c-size*.17,sw=size*.075,C=2*Math.PI*r,on=C*Math.max(0,Math.min(pct,100))/100;
  const ticks=Array.from({length:60},(_,i)=>{const a=i/60*2*Math.PI,r1=c-2,r2=c-size*.075;return `<line x1="${(c+r1*Math.sin(a)).toFixed(1)}" y1="${(c-r1*Math.cos(a)).toFixed(1)}" x2="${(c+r2*Math.sin(a)).toFixed(1)}" y2="${(c-r2*Math.cos(a)).toFixed(1)}"/>`}).join("");
  return `<svg class="gauge" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}"><g class="ticks">${ticks}</g><circle cx="${c}" cy="${c}" r="${r}" class="track" stroke-width="${sw}"/>${pct>0?`<circle cx="${c}" cy="${c}" r="${r}" class="arc" stroke-width="${sw}" stroke-dasharray="${on.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>`:""}</svg>`};
const dial=(pct,size,big,small,label)=>`<figure class="dial" style="width:${size}px;height:${size}px">${gauge(pct,size,label)}<figcaption><b class="num" style="font-size:${Math.round(size*.19)}px">${big}</b><span>${small}</span></figcaption></figure>`;

const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent);
function installRow(){
  if(standalone())return "";
  if(typeof installEvt!=="undefined"&&installEvt)return `<div class="card toggle"><span>Install Talent Tracker on this device</span><button class="sw" data-act="install" aria-pressed="false">Install</button></div>`;
  if(isIOS())return `<div class="card pad small">To install: tap the Share button in Safari, then <b>Add to Home Screen</b>.</div>`;
  return "";
}

// ---------- screens ----------
function connectView(){
  if(!S.c)S.c={api:CONN?CONN.api:"",key:CONN?CONN.key:""};
  return `
  ${title("Talent ","Tracker",`<img class="ball" src="${BALL_IMG}" alt="">`)}
  <div class="card pad stack">
    <div class="rowx"><span class="ldot wait"></span><h3>Connect your Google Sheet</h3></div>
    <span class="small">Paste the Web app URL and key from your Talent Tracker Apps Script. The README in your talent-tracker repo shows where to find them.</span>
    ${S.connErr?`<div class="pit banner"><span class="ldot wait"></span><span>${esc(S.connErr)}</span></div>`:""}
    <input type="url" id="c-api" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.c.api)}" autocomplete="off">
    <input type="text" id="c-key" placeholder="Key" value="${esc(S.c.key)}" autocomplete="off">
    <button class="gbtn wide" data-act="connect" ${S.busy==="connect"?"disabled":""}>${S.busy==="connect"?"Connecting…":"Connect"}</button>
    ${CONN&&S.tab==="connect"?`<button class="cbtn" data-tab="home">Cancel</button>`:""}
  </div>`;
}

function homeView(){
  const wk=range("This week");
  if(!CFG.domains.includes(S.hdom))S.hdom=CFG.domains[0];
  const g=curGrp(),ps=inGrp(g),n=ps.length,d=S.hdom,w=domainWeek(d,g),all=CFG.acts[d]||[],as=(all.filter(a=>a.id in w.best).length?all.filter(a=>a.id in w.best):all).slice(0,2);
  const box=(t,v,suf)=>`<div><div class="t">${esc(t)}</div><div class="b num">${v} <span>${suf}</span></div></div>`;
  const pair=as.length>=2?as.map(a=>box(a.name,w.best[a.id]||0,"best")).join(""):box(as[0]?as[0].name:"Points",as[0]?w.best[as[0].id]||0:0,"best")+box("This week",w.sum,"pts");
  // today and this week for the chosen group only
  const t=(DAYS[TODAY]||{}).marks||{},marked=markedOn(TODAY),ids=new Set(ps.map(p=>p.id));
  const touched=new Set();marked.forEach(x=>Object.entries(t[x]||{}).forEach(([id,r])=>{if(ids.has(id)&&Object.keys(r||{}).length)touched.add(id)}));
  const pct=n?Math.round(touched.size/n*100):0,weekPts=ps.reduce((a,p)=>a+overall(p.id,wk),0);
  const domPts=CFG.domains.map(x=>[x,ps.reduce((a,p)=>a+score(p.id,x,wk),0)]).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,2);
  const open=CFG.domains.filter(x=>!marked.includes(x));
  const tops=rankList("Overall",g,range(S.htop)).filter(r=>r.s>0).slice(0,5),star=tops[0]?tops[0].p:ps[0];
  const trow=r=>`<button class="card trow" data-player="${esc(r.p.id)}" aria-label="${esc(r.p.name)}, ${ord(r.r)}, ${r.s} points"><span class="rk">${r.r}</span><img src="${cutImg(r.p)}" alt=""><span class="nm"><span class="ell">${esc(r.p.name)}</span><small>${esc(r.p.ag)}</small></span><b class="num">${r.s}</b></button>`;
  return `
  <div class="hello">
    ${logo()}<div class="me"><span class="hi">Hello, Coach Siva · ${esc(fmtDate(TODAY))}</span><h1>${esc(g)} today</h1></div>
    <button class="rbtn" data-tab="setup" aria-label="Challenges and players">${GRIDI}</button>
  </div>
  ${active().length?seg("grp",groups(),g,x=>x,"wrap"):noPlayers()}
  ${cols(`<div class="vhero">
    <span class="blob"></span>
    ${star?`<img src="${cutImg(star)}" alt="">`:""}
    <div class="copy"><h2>Mark <mark>today's</mark> points</h2><p>${marked.length} of ${CFG.domains.length} domains done today.${open.length&&open.length<=3?" "+esc(open.join(" and "))+" still open.":""}</p></div>
    ${domPts.map(([x,v],k)=>`<span class="tag t${k}">${ARROWI}${esc(x)} <b class="num">${v}</b></span>`).join("")}
    <div class="big"><small>this week</small><b class="num">${weekPts}<sup>pts</sup></b></div>
    <button class="go" data-go="points">Open Mark Points<i>${NEXTI}</i></button>
  </div>
  <div class="pair">
    <div class="card dark mk"><span class="blob"></span><span class="k">Marked today</span><b class="num">${pct}<small>%</small></b><span class="s">${touched.size} of ${n} players</span></div>
    ${star&&tops[0]?`<button class="card topc" data-player="${esc(star.id)}" aria-label="Top in ${esc(g)}: ${esc(star.name)}, ${tops[0].s} points"><i class="arr">${ARROWI}</i><span class="k">Top in group</span><img src="${cutImg(star)}" alt=""><span class="who"><span>${esc(firstName(star.name))}</span><b class="num">${tops[0].s}</b></span></button>`:`<div class="card topc"><span class="k">Top in group</span><span class="who"><span class="small">Save points to see the leader</span></span></div>`}
  </div>
  ${installRow()}`,`<div class="sect"><span class="lbl2">Top in ${esc(shortGroup(g))}</span>${seg("htop",["This week","This month"],S.htop,x=>PSHORT[x],"sm")}</div>
  <div class="tops">${tops.map(trow).join("")||`<div class="card empty">Top players appear once you save points.</div>`}</div>
  ${homeTeams()}
  <div class="sect"><span class="lbl2">This week by domain</span></div>
  ${chips("","hdom",CFG.domains,d)}
  <div class="card fcard">${pair}
    <div class="m"><span>Top player</span><b class="ell">${w.top?esc(firstName(w.top.name)):"–"}</b></div>
    <div class="m"><span>Avg score</span><b>${w.avg||"–"}</b></div>
  </div>
`,"home")}`;
}

// Home: this month's team totals for each session that has teams
function homeTeams(){
  const rg=range("This month");
  return SESSIONS.filter(s=>teamsIn(s).length).map(s=>{const r=teamRanks(s,"Overall",rg),mx=Math.max(1,...r.map(x=>x.s));
    return `<button class="card pad tbars" data-go="teams" data-sess="${s}" aria-label="${s} teams this month"><span class="lbl2">${s} teams · this month</span>
      ${r.slice(0,4).map((x,i)=>`<span class="dom"><span>${esc(x.t.name)}</span><span class="tr pit"><i class="${i?"":"l"}" style="width:${Math.round(x.s/mx*100)}%"></i></span><span class="num">${x.s}</span></span>`).join("")}</button>`}).join("");
}

function pointsView(){
  if(S.pmode==="teams")return teamPointsView();
  const g=curList();
  const sel=CFG.domains.filter(d=>S.doms.includes(d));
  const ps=listPlayers(g);
  const marked=markedOn(S.date),cnt=sel.filter(counts),m=dayOf(S.date).marks;
  const rowTot=pid=>cnt.reduce((a,d)=>a+sumRow((m[d]||{})[pid]),0);
  const head=d=>acts(d).length||1;
  const table=!active().length?`<p class="small" style="margin:0 8px 8px">No players yet.</p>`:!sel.length?`<p class="small" style="margin:0 8px 8px">Tap one or more domains above.</p>`:`
    <div class="grid-wrap"><table class="grid">
      <thead><tr><th class="nm" rowspan="2">Player</th>${sel.map(d=>`<th colspan="${head(d)}" class="grp">${esc(d)}</th>`).join("")}${cnt.length?`<th rowspan="2" style="text-align:right">Total</th>`:""}</tr>
      <tr>${sel.map(d=>acts(d).length?acts(d).map(a=>`<th>${acts(d).length>1||d==="Special"?esc(a.name||"Special"):""}<b>${a.max==null?"pts":"/"+a.max}</b></th>`).join(""):`<th>No activities</th>`).join("")}</tr></thead>
      <tbody>${ps.map(p=>`<tr><td class="nm">${esc(p.name)}<small>${esc([p.group,p.ag].filter(Boolean).join(" · "))}</small></td>${sel.map(d=>{const r=(m[d]||{})[p.id]||{};
        return acts(d).length?acts(d).map(a=>{const v=r[a.id]??"";const over=a.max!=null&&+v>a.max;
          return `<td><input class="box${over?" over":""}" inputmode="numeric" data-cell="${esc(d)}|${esc(p.id)}|${esc(a.id)}" value="${esc(v)}" aria-label="${esc(p.name)} ${esc(d)} ${esc(a.name)}${a.max==null?"":" out of "+a.max}"></td>`}).join(""):`<td></td>`}).join("")}${cnt.length?`<td class="tt" data-tt="${esc(p.id)}">${rowTot(p.id)}</td>`:""}</tr>`).join("")||`<tr><td class="small" colspan="9">No players in this group.</td></tr>`}</tbody>
    </table></div>`;
  return `
  <div class="head">${backBtn('data-tab="home"')}${when(S.date,true,`<input type="date" id="date" value="${S.date}" max="${TODAY}" aria-label="Change date">`)}</div>
  ${title("Mark ","Points")}
  ${seg("pmode",["players","teams"],S.pmode,x=>x==="players"?"Players":"Teams","dark")}
  ${cols(`${active().length?chips("Group","mlist",markLists(),g):""}
  <div class="dgrid">${CFG.domains.map(d=>`<button data-dom="${esc(d)}" aria-pressed="${sel.includes(d)}">${esc(d)}${marked.includes(d)?'<span class="dot" aria-label="has points on this date"></span>':""}</button>`).join("")}</div>
  ${spCard(sel)}`,`<div class="card sheet">${table}${sel.some(d=>acts(d).some(a=>a.max!=null))?`<div class="hint">Red box: more than the "out of" points.</div>`:""}</div>
  <div class="savebar">${saveLine()}${sel.length&&ps.length?saveBtn():""}</div>`,"points")}`;
}
const saveBtn=()=>`<button class="gbtn${S.saved===S.date?" ok":""}" data-act="save" ${S.busy==="save"?"disabled":""}>${S.busy==="save"?"Saving…":S.saved===S.date?"Saved ✓":S.pmode==="teams"?"Save team points":"Save day"}</button>`;
const dgrid=(sel,marked)=>`<div class="dgrid">${CFG.domains.map(d=>`<button data-dom="${esc(d)}" aria-pressed="${sel.includes(d)}">${esc(d)}${marked.includes(d)?'<span class="dot" aria-label="has points on this date"></span>':""}</button>`).join("")}</div>`;
function spCard(sel){
  return sel.includes("Special")?`<div class="card pad stack"><h3>Special challenges${S.pmode==="teams"?" for "+esc(S.sess.toLowerCase())+" teams":""}</h3>
    ${specials().map((x,i)=>`<div class="rowx" style="align-items:flex-end"><div style="flex:2"><span class="small">Challenge ${i+1}</span><input type="text" data-spname="${x.id}" placeholder="What was it?" value="${esc(x.name)}"></div>
      <div style="flex:1"><span class="small">Out of</span><input type="text" inputmode="numeric" data-spmax="${x.id}" placeholder="No limit" value="${x.max??""}"></div>
      ${specials().length>1?`<button class="x" data-delsp="${x.id}" aria-label="Remove challenge ${i+1}">✕</button>`:""}</div>`).join("")}
    <button class="cbtn" data-act="addsp">+ Add another special challenge</button></div>`:"";
}
// Mark Points for teams: one row per team of the chosen session; what is typed goes to every player in that team
function teamPointsView(){
  const s=S.sess,ts=teamsIn(s),sel=CFG.domains.filter(d=>S.doms.includes(d)),marked=markedOn(S.date),cnt=sel.filter(counts),tm=dayOf(S.date).team||{};
  const each=tid=>cnt.reduce((a,d)=>a+sumRow((tm[d]||{})[tid]),0);
  if(!ts.some(t=>t.id===S.tfocus))S.tfocus=(ts.find(t=>t.members.length)||ts[0]||{}).id||null;
  const table=!ts.length?`<div class="empty">No ${s.toLowerCase()} teams yet. <button class="link" data-go="teams" data-sess="${s}">Make a team</button></div>`:!sel.length?`<p class="small" style="margin:0 8px 8px">Tap one or more domains above.</p>`:`
    <div class="grid-wrap"><table class="grid teams">
      <thead><tr><th class="nm" rowspan="2">Team</th>${sel.map(d=>`<th colspan="${acts(d).length||1}" class="grp">${esc(d)}</th>`).join("")}${cnt.length?`<th rowspan="2" style="text-align:right">Each<br>player</th>`:""}</tr>
      <tr>${sel.map(d=>acts(d).length?acts(d).map(a=>`<th>${acts(d).length>1||d==="Special"?esc(a.name||"Special"):""}<b>${a.max==null?"pts":"/"+a.max}</b></th>`).join(""):`<th>No activities</th>`).join("")}</tr></thead>
      <tbody>${ts.map(t=>{const n=teamMembers(t).length;return `<tr><td class="nm">${esc(t.name)}<small>${n} player${n===1?"":"s"}</small></td>${sel.map(d=>{const r=(tm[d]||{})[t.id]||{};
        return acts(d).length?acts(d).map(a=>{const v=r[a.id]??"",over=a.max!=null&&+v>a.max;
          return `<td><input class="box${over?" over":""}" inputmode="numeric" data-tcell="${esc(d)}|${esc(t.id)}|${esc(a.id)}" value="${esc(v)}" ${n?"":"disabled"} aria-label="${esc(t.name)} ${esc(d)} ${esc(a.name)}${a.max==null?"":" out of "+a.max}"></td>`}).join(""):`<td></td>`}).join("")}${cnt.length?`<td class="tt" data-tte="${esc(t.id)}">+${each(t.id)}</td>`:""}</tr>`}).join("")}</tbody>
    </table></div>`;
  return `
  <div class="head">${backBtn('data-tab="home"')}${when(S.date,true,`<input type="date" id="date" value="${S.date}" max="${TODAY}" aria-label="Change date">`)}</div>
  ${title("Mark ","Points")}
  ${seg("pmode",["players","teams"],S.pmode,x=>x==="players"?"Players":"Teams","dark")}
  ${cols(`${seg("sess",SESSIONS,s)}
  ${dgrid(sel,marked)}
  ${spCard(sel)}`,`<div class="card sheet">${table}</div>
  <div class="tnote"><span class="ok">${TICKI}</span><span><b>Team points go to every player in the team</b> as their own points, so they count in leaderboards and report cards. Points you mark under Players are separate and add on top.</span></div>
  <div id="tpanel">${teamPanel()}</div>
  <div class="savebar">${saveLine()}${sel.length&&ts.length?saveBtn():""}</div>`,"points tpoints")}`;
}
// who gets the focused team's points on this date
function teamPanel(){
  const t=teamById(S.tfocus);if(!t)return "";
  const tm=dayOf(S.date).team||{},e=CFG.domains.filter(d=>S.doms.includes(d)&&counts(d)).reduce((a,d)=>a+sumRow((tm[d]||{})[t.id]),0),ms=teamMembers(t);
  return `<div class="card pad who"><span class="lbl2">${esc(t.name)} · who gets the points</span>
    <div class="big"><b class="num">+${e}</b><span class="small">to each of ${ms.length} player${ms.length===1?"":"s"}</span></div>
    <div class="list">${ms.map(p=>`<div class="rowx"><img class="avi" src="${cutImg(p)}" alt=""><span class="grow"><span class="ell nmx">${esc(p.name)}</span><span class="small">${esc(grpOf(p))}</span></span><span class="plus num">+${e}</span></div>`).join("")||`<p class="small">No players in this team yet.</p>`}</div></div>`;
}

function setupView(){
  const mode=S.setMode;
  return `
  <div class="head">${backBtn('data-tab="home"')}${when(TODAY,true)}</div>
  ${title("Chal","lenges")}
  ${seg("setMode",["acts","players"],mode,x=>x==="acts"?"Activities":"Players")}
  ${mode==="players"?playersPanel():actsPanel()}
  ${saveLine()}`;
}
function actsPanel(){
  const d=S.setDom,isSp=d==="Special",tot=isSp?null:outOf(d),list=CFG.acts[d]||[];
  return `
  ${cols(`${chips("Domain","setDom",CFG.domains,d)}
  ${isSp?`<div class="card pad"><h3>Special</h3><p class="small" style="margin:6px 0 0">Special challenges are named on the day. Select Special on Mark Points, type what the challenge was, and add more if there were several.</p></div>`:`
  <div class="card" style="padding:6px 0;border-radius:24px">
    <div class="rowx" style="padding:12px 16px"><h3 class="grow">${esc(d)}</h3><span class="small">${tot==null?"No limit":"Total /"+tot}</span></div>
    <div class="list">${list.map(a=>`<div class="rowx"><span class="grow ell" style="color:var(--text);font-weight:600">${esc(a.name)}</span><span class="or num" style="font-weight:800">${a.max==null?"–":"/"+a.max}</span><button class="x" data-delact="${esc(a.id)}" aria-label="Remove ${esc(a.name)}">✕</button></div>`).join("")||`<p class="small" style="padding:0 16px">No activities yet.</p>`}</div>
  </div>`}`,`${isSp?"":`<div class="card pad stack">
    <h3>New activity in ${esc(d)}</h3>
    <div class="rowx"><input type="text" id="newact" placeholder="Activity name" value="${esc(S.newAct)}" style="flex:2"><input type="text" inputmode="numeric" id="newmax" placeholder="Out of" value="${esc(S.newMax)}" style="flex:1"></div>
    <button class="gbtn wide" data-act="addact">Add activity</button>
  </div>`}
  <div class="card toggle"><span>Add ${esc(d)} to the overall total</span><button class="sw" data-act="counts" aria-pressed="${counts(d)}">${counts(d)?"On":"Off"}</button></div>
  <div class="card toggle"><input type="text" id="newdom" placeholder="New domain, e.g. Passing" value="${esc(S.newDom)}" style="background:transparent;box-shadow:none;padding:6px 0"><button class="cbtn" data-act="adddom">Add</button></div>`,"setup")}`;
}
function playersPanel(){
  const on=p=>p.active!==false&&!p.hidden;const all=[...PLAYERS].sort((a,b)=>on(b)-on(a)||a.name.localeCompare(b.name));
  const st=S.sync;
  return `
  ${cols(`<div class="card pad stack">
    <div class="rowx"><span class="back" style="width:42px;height:42px;color:var(--lime)">${SYNCI}</span><div class="grow"><h3>From your sports app</h3><span class="small">${SYNCINFO?`Last read ${new Date(SYNCINFO.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})} · ${SYNCINFO.count} players`:"Not synced yet"}</span></div></div>
    <span class="small">The app reads football players straight from the Players tab each time it opens: name, admission number, group, gender and date of birth only. Contacts, medical notes and fees are never read.</span>
    ${st?`<div class="pit banner"><span class="ldot ${st.kind==="err"?"wait":""}"></span><span>${esc(st.msg)}</span></div>`:""}
    <button class="gbtn wide" data-act="sync" ${S.busy==="sync"?"disabled":""}>${S.busy==="sync"?"Reading…":"Refresh players"}</button>
  </div>
  <div class="card pad stack">
    <h3>Add a player by hand</h3>
    <input type="text" id="np-name" placeholder="Player name" value="${esc(S.np.name)}">
    <div class="rowx"><input type="text" id="np-group" placeholder="Group" value="${esc(S.np.group)}" list="grouplist" style="flex:1"><input type="date" id="np-dob" value="${esc(S.np.dob)}" aria-label="Date of birth" style="flex:1"></div>
    <datalist id="grouplist">${groups().map(g=>`<option value="${esc(g)}">`).join("")}</datalist>
    <button class="cbtn" data-act="addplayer">+ Add player</button>
  </div>
  <div class="card toggle"><span class="small" style="min-width:0">Connected to your Google Sheet</span><button class="cbtn mini" data-act="disconnect">Change</button></div>`,`<div class="card list" style="padding:4px 0;border-radius:24px">${all.map(p=>`<div class="rowx"><span class="av" style="width:34px;height:34px;font-size:12px">${esc(initials(p.name))}</span><span class="grow"><span class="ell" style="color:var(--text);font-weight:600">${esc(p.name)}</span><span class="small">${esc([p.group,p.ag,p.adm?"#"+p.adm:""].filter(Boolean).join(" · "))}</span></span>${p.active===false?'<span class="small">Inactive</span>':`<button class="sw" data-hide="${esc(p.id)}" aria-pressed="${!p.hidden}" aria-label="Show ${esc(p.name)} in the app">${!p.hidden?"On":"Off"}</button>`}</div>`).join("")||`<div class="empty">${LOADED.players||!CONN?"No players yet.":"Loading…"}</div>`}</div>`,"setup")}`;
}

function teamsView(){
  if(S.team&&teamById(S.team))return teamEditView();
  S.team=null;const s=S.sess,ts=teamsIn(s),rg=range("This month"),out=active().filter(p=>!teamOf(p.id,s)).length;
  const card=(t,i)=>{const n=teamMembers(t).length;return `<button class="card tcard" data-team="${esc(t.id)}" aria-label="${esc(t.name)}, ${n} players"><span class="tav t${i%3}">${esc(tinit(t))}</span><span class="grow"><b class="ell">${esc(t.name)}</b><small>${n} player${n===1?"":"s"}</small></span><span class="tp"><b class="num">${teamScore(t.id,"Overall",rg)}</b><small>pts this month</small></span></button>`};
  return `
  ${title("Te","ams",`<button class="rbtn plus" data-act="newteam" aria-label="New ${s.toLowerCase()} team">${PLUSI}</button>`)}
  ${seg("sess",SESSIONS,s)}
  ${cols(`<div class="tlist">${ts.map(card).join("")}</div>
  <button class="dashed" data-act="newteam">+ New ${s.toLowerCase()} team</button>
  ${active().length?`<p class="small" style="text-align:center;margin:0">${out?`${out} player${out===1?"":"s"} not in a ${s.toLowerCase()} team yet`:`Every player is in a ${s.toLowerCase()} team`}</p>`:""}`,
  `<div class="card pad stack"><h3>How team points work</h3><span class="small">Make teams for the morning and the evening session. On Mark Points, switch to <b>Teams</b> and type a team's points: every player in that team gets them as their own points. Individual points under <b>Players</b> stay separate and add on top.</span>
  <button class="gbtn" data-go="points" data-pmode="teams">Mark team points</button></div>
  ${ts.length?`<div class="card pad tbars"><span class="lbl2">${s} teams · this month</span>${teamRanks(s,"Overall",rg).map((x,i)=>`<span class="dom"><span>${esc(x.t.name)}</span><span class="tr pit"><i class="${i?"":"l"}" style="width:${Math.round(x.s/Math.max(1,...teamRanks(s,"Overall",rg).map(y=>y.s))*100)}%"></i></span><span class="num">${x.s}</span></span>`).join("")}</div>`:""}`,"teams")}
  ${saveLine()}`;
}
function teamEditView(){
  const t=teamById(S.team),ms=teamMembers(t);
  return `
  <div class="head">${backBtn('data-act="teamback"')}<span class="pill">${esc(t.s)}</span></div>
  ${cols(`<label class="card field"><span class="lbl2">Team name</span><input type="text" id="tname" value="${esc(t.name)}" maxlength="40" placeholder="Team name"></label>
  <div class="lbl2" style="padding:0 4px">In this team · ${ms.length}</div>
  <div class="card list">${ms.map(p=>`<div class="rowx"><img class="avi" src="${cutImg(p)}" alt=""><span class="grow"><span class="ell nmx">${esc(p.name)}</span><span class="small">${esc([grpOf(p),p.ag].join(" · "))}</span></span><button class="minus" data-tdel="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">−</button></div>`).join("")||`<div class="empty">No players yet. Add them from the list.</div>`}</div>
  <button class="cbtn danger" data-act="delteam">${S.delArm===t.id?"Tap again to delete "+esc(t.name):"Delete team"}</button>`,
  `<div class="lbl2" style="padding:0 4px">Add players</div>
  <input type="text" id="tq" placeholder="Search players" value="${esc(S.tq)}" autocomplete="off">
  <div class="card list" id="tcands">${teamCands(t)}</div>
  <button class="gbtn wide" data-act="teamback">Done</button>`,"tedit")}
  ${saveLine()}`;
}
function teamCands(t){
  const q=S.tq.trim().toLowerCase(),ps=active().filter(p=>!t.members.includes(p.id)&&(!q||p.name.toLowerCase().includes(q)||grpOf(p).toLowerCase().includes(q)));
  return ps.map(p=>{const o=teamOf(p.id,t.s);return `<div class="rowx"><img class="avi" src="${cutImg(p)}" alt=""><span class="grow"><span class="ell nmx">${esc(p.name)}</span><span class="small">${esc(grpOf(p))}${o?` · <span class="pill sm">in ${esc(o.name)}</span>`:""}</span></span><button class="addp" data-tadd="${esc(p.id)}" aria-label="Add ${esc(p.name)}">+</button></div>`}).join("")||`<div class="empty">${q?"No players match.":"Every player is in this team."}</div>`;
}

function rankView(){
  if(S.rmode==="teams")return teamRankView();
  const g=curGrp(),rg=range(S.period),list=rankList(S.rdomain,g,rg);
  // Tied players share the No. 1 poster and the 2nd and 3rd cards. Only players with points go on the podium;
  // anyone a crowded tie can't fit (more than 3) moves down to the rows so nobody is hidden.
  const tier=n=>list.filter(r=>r.r===n&&r.s>0),[t1,t2,t3]=[tier(1),tier(2),tier(3)],MAX=3;
  const shown=new Set([t1,t2,t3].flatMap(t=>t.slice(0,MAX)));
  const rows=list.filter(r=>!shown.has(r)),cnt={};list.forEach(r=>cnt[r.r]=(cnt[r.r]||0)+1);
  const more=t=>t.length>MAX?`<span class="more">+${t.length-MAX} more below</span>`:"";
  const lbl=r=>`${ord(r.r)}: ${esc(r.p.name)}, ${r.s} points`;
  const first=t=>{
    if(t.length===1){const a=t[0],[fa,sa]=splitName(a.p.name);return `<button class="pod first" data-player="${esc(a.p.id)}" aria-label="${lbl(a)}">
      <span class="slab"></span><img src="${cutImg(a.p)}" alt="">
      <span class="who"><small>No. 1 in ${esc(g)}</small><b>${fa?esc(fa)+"<br>":""}<em>${esc(sa)}</em></b></span>
      <span class="score"><sup>pts</sup><b class="num">${a.s}</b></span><i class="arr">${ARROWI}</i>
    </button>`}
    const ps=t.slice(0,MAX);
    return `<div class="pod first joint n${ps.length}"><span class="slab"></span>
      <small class="k">Joint No. 1 in ${esc(g)}</small>
      <div class="duo">${ps.map(r=>{const [fa,sa]=splitName(r.p.name);return `<button class="h" data-player="${esc(r.p.id)}" aria-label="${lbl(r)}"><span class="tag">${fa?esc(fa)+"<br>":""}<em>${esc(sa)}</em></span><img src="${cutImg(r.p)}" alt=""></button>`}).join("")}</div>
      <span class="score"><sup>pts</sup><b class="num">${t[0].s}</b><i>each</i></span>${more(t)}
    </div>`};
  const card=(t,n,cls)=>{
    if(!t.length)return "";
    if(t.length===1){const r=t[0];return `<button class="pod ${cls}" data-player="${esc(r.p.id)}" aria-label="${lbl(r)}"><span class="no">${n}<small>${ord(n).slice(-2)}</small></span><img src="${cutImg(r.p)}" alt=""><span class="foot"><b>${esc(firstName(r.p.name))}</b><span class="num">${r.s}</span></span></button>`}
    const ps=t.slice(0,MAX);
    return `<div class="pod ${cls} shared n${ps.length}"><span class="no">${n}<small>${ord(n).slice(-2)}</small></span>
      ${ps.map((r,i)=>`<button class="mate m${i}" data-player="${esc(r.p.id)}" aria-label="${lbl(r)}"><img src="${cutImg(r.p)}" alt=""><span class="ell">${esc(splitName(r.p.name).join(" ").trim().replace(/ (\S)\S*$/," $1."))}</span></button>`).join("")}
      <span class="foot"><span class="num">${t[0].s}</span></span><span class="badge">${t.length} players</span>
    </div>`};
  return `
  ${title("Leader","board")}
  ${seg("rmode",["players","teams"],S.rmode,x=>x==="players"?"Players":"Teams","dark")}
  ${seg("grp",groups(),g,x=>x,"wrap")}
  ${seg("period",PERIODS,S.period,x=>PSHORT[x],"sm")}
  ${cols(list.length?`<div class="podium">
    ${t1.length?first(t1):`<div class="card empty">No points in ${esc(g)} for this period yet.</div>`}
    ${t2.length||t3.length?`<div class="pair">${card(t2,2,"second")}${card(t3,3,"third")}</div>`:""}
  </div>`:noPlayers(),`${list.length?`<div class="ranks">${rows.map(r=>`<button class="card row" data-player="${esc(r.p.id)}"><span class="n">${r.r}</span><span class="nm"><span class="ell">${esc(r.p.name)}</span><small>${esc(r.p.ag)}</small></span>${cnt[r.r]>1?'<span class="eq">tied</span>':""}<span class="s num">${r.s}</span></button>`).join("")||`<div class="card empty">Everyone in ${esc(g)} is on the podium.</div>`}</div>`:""}
  <div class="filters" aria-label="Domain">${["Overall",...domainsWithData()].map(x=>`<button data-set="rdomain" data-val="${esc(x)}" aria-pressed="${x===S.rdomain}">${esc(x)}</button>`).join("")}</div>`,"rank")}`;
}

function teamRankView(){
  const s=S.sess,rg=range(S.period),list=teamRanks(s,S.rdomain,rg),top=list[0]&&list[0].s>0?list.filter(x=>x.r===1):[];
  const face=t=>{const m=teamMembers(t)[0];return m?`<img src="${cutImg(m)}" alt="">`:""};
  return `
  ${title("Leader","board")}
  ${seg("rmode",["players","teams"],S.rmode,x=>x==="players"?"Players":"Teams","dark")}
  ${seg("sess",SESSIONS,s)}
  ${seg("period",PERIODS,S.period,x=>PSHORT[x],"sm")}
  ${cols(!list.length?`<div class="card empty">No ${s.toLowerCase()} teams yet. <button class="link" data-go="teams" data-sess="${s}">Make a team</button></div>`:top.length?`<button class="pod first tpod" data-team="${esc(top[0].t.id)}" aria-label="No. 1 ${esc(s)} team: ${esc(top.map(x=>x.t.name).join(" and "))}, ${top[0].s} points">
    <span class="slab"></span>${face(top[0].t)}
    <span class="who"><small>${top.length>1?"Joint No. 1":"No. 1"} ${esc(s.toLowerCase())} team</small><b>${top.map(x=>esc(x.t.name)).join("<br>")}</b></span>
    <span class="score"><sup>pts</sup><b class="num">${top[0].s}</b>${top.length>1?"<i>each</i>":""}</span></button>`:`<div class="card empty">No team points for this period yet.</div>`,
  `<div class="ranks">${list.filter(x=>!top.includes(x)).map(x=>`<button class="card row" data-team="${esc(x.t.id)}"><span class="n">${x.r}</span><span class="nm"><span class="ell">${esc(x.t.name)}</span><small>${teamMembers(x.t).length} player${teamMembers(x.t).length===1?"":"s"}</small></span><span class="s num">${x.s}</span></button>`).join("")}</div>
  <div class="filters" aria-label="Domain">${["Overall",...domainsWithData()].map(x=>`<button data-set="rdomain" data-val="${esc(x)}" aria-pressed="${x===S.rdomain}">${esc(x)}</button>`).join("")}</div>
  <p class="small" style="margin:0">Team totals count each team point once. Every player in the team also gets those points on the player leaderboard.</p>`,"rank")}`;
}

function downloadsView(){
  const ps=active();if(!S.dlp&&ps[0])S.dlp=ps[0].id;const dp=pById(S.dlp);
  const dlrow=(kind,t,sub,ic)=>`<button class="dlr" data-pdf="${kind}" aria-label="Download ${t} PDF" ${S.busy?"disabled":""}><span class="ic">${ic}</span><span class="grow"><b>${t}</b><small>${sub}</small></span><span class="dl">${S.busy===kind?"…":DLI("#C6F432")}</span></button>`;
  return `
  ${title("Down","loads",`<img class="ball" src="${BALL_IMG}" alt="">`)}
  ${seg("dlPeriod",PERIODS,S.dlPeriod,x=>PSHORT[x])}
  <div class="dtiles">
    <button class="tile wide lime" data-pdf="card" aria-label="Download report card PDF${dp?" for "+esc(dp.name):""}" ${ps.length&&!S.busy?"":"disabled"}>
      ${dp?`<img src="${cutImg(dp)}" alt="">`:""}
      <span class="sub">One PDF per player</span>
      <span class="big">Player<br><em>report cards</em></span>
      <span class="dl">${S.busy==="card"?"…":DLI("#C6F432")}</span>
    </button>
    <div class="card pad stack pick">
      <select id="dlplayer" aria-label="Player for the report card">${ps.map(p=>`<option value="${esc(p.id)}" ${S.dlp===p.id?"selected":""}>${esc(p.name)} · ${esc(p.ag)}</option>`).join("")||"<option>No players yet</option>"}</select>
      <button class="cbtn" data-act="preview" ${ps.length?"":"disabled"}>Preview report card</button>
    </div>
  </div>
  <div class="card dlist">
    ${dlrow("overall","Group rankings","Every group, ranked",RANKI)}
    ${dlrow("teams","Team rankings","Morning and evening teams",TEAMI)}
    ${dlrow("domains","Domain ranking","Who leads each domain",LISTI)}
    ${dlrow("days","Day sheets","Points by date",CALI2)}
  </div>
  <div class="card toggle"><span>Include coach notes</span><button class="sw" data-act="note" aria-pressed="${S.notes}">${S.notes?"On":"Off"}</button></div>`;
}

function spark(vals){
  const w=160,h=56,pad=6,mx=Math.max(...vals,1),mn=Math.min(...vals,0),span=mx-mn||1;
  const pts=vals.map((v,i)=>[pad+i*(w-2*pad)/(vals.length-1),h-pad-(v-mn)/span*(h-2*pad)]);
  const d=pts.map((q,i)=>(i?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)).join(" ");const l=pts.at(-1);
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Weekly points ${vals.join(", ")}"><path d="${d} L${l[0].toFixed(1)} ${h-pad} L${pad} ${h-pad} Z" fill="rgba(198,244,50,.45)"/><path d="${d}" fill="none" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${l[0].toFixed(1)}" cy="${l[1].toFixed(1)}" r="3.5" fill="#C6F432" stroke="#111" stroke-width="1.5"/></svg>`;
}
function monthTotal(pid,offset){const d=new Date(TODAY+"T00:00");d.setDate(1);d.setMonth(d.getMonth()+offset);const a=iso(d);d.setMonth(d.getMonth()+1);d.setDate(0);return overall(pid,[a,iso(d)])}
function cardData(pid,period){
  const p=pById(pid),g=grpOf(p),rg=range(period),wk=range("This week"),peers=inGrp(g),n=peers.length;
  const oGrp=overall(pid,rg)>0?rankOf(pid,"Overall",g,rg):0;
  const ahead=n>1?Math.round(peers.filter(x=>overall(x.id,rg)<overall(pid,rg)).length/(n-1)*100):0;
  const doms=domainsWithData().map(d=>{const w=weekly(pid,d),pts=score(pid,d,rg);return {d,pts,week:score(pid,d,wk),best:Math.max(...w),rGrp:pts?rankOf(pid,d,g,rg):0,w,counts:counts(d)}});
  const days=new Set();Object.values(index()[pid]||{}).forEach(rows=>rows.forEach(([dt])=>{if(inR(dt,rg))days.add(dt)}));
  const cur=monthTotal(pid,0),prev=monthTotal(pid,-1),change=prev?Math.round((cur-prev)/prev*100):null;
  return {p,g,period,rg,oGrp,n,ahead,total:overall(pid,rg),doms,days:days.size,cur,change,jug:jugBest(pid,rg),note:NOTES[pid]||""};
}
function reportView(){
  const p=pById(S.player);if(!p){S.player=null;return homeView()}
  const c=cardData(p.id,S.period),mx=Math.max(1,...c.doms.map(x=>x.pts)),[first,sur]=splitName(p.name);
  const rows=c.doms.map(x=>`<tr><td>${esc(x.d)}${x.counts?"":' <span class="small">(not in total)</span>'}</td><td class="r">${x.pts}</td><td class="r">${x.week}</td><td class="r">${ord(x.rGrp)}</td></tr>`).join("");
  const trends=c.doms.map(x=>{const ch=x.w.at(-1)-x.w.at(-2);return `<figure class="pit"><figcaption><span>${esc(x.d)}</span><span class="${ch>=0?"or":"rd"}">${ch>=0?"+":""}${ch}</span></figcaption>${spark(x.w)}</figure>`}).join("");
  const chg=c.change==null?(c.cur?"New":"–"):(c.change>=0?"+":"")+c.change+"%";
  return `
  <div class="head">${backBtn('data-act="back"')}<button class="gbtn sm" data-pdf="card" data-pid="${esc(p.id)}" ${S.busy?"disabled":""}>${S.busy==="card"?"Making PDF…":"PDF report"}</button></div>
  ${cols(`<div class="hero">
    <span class="slab"></span><img src="${cutImg(p)}" alt="">
    ${dial(c.ahead,118,c.ahead+"%","ahead",`Ahead of ${c.ahead}% of ${c.g}`)}
    <div class="hl"><div class="cap">Report card</div>
    <div class="name">${first?esc(first)+"<br>":""}<em>${esc(sur)}</em></div>
    <div class="tags"><span>${c.oGrp?"#"+c.oGrp+" in ":""}${esc(c.g)}</span><span>${esc(p.ag)}</span>${playerTeams(p.id).map(t=>`<span class="lt">${esc(t.name)}</span>`).join("")}</div></div>
  </div>
  <div class="tiles three">
    ${stat(String(c.total),"Total pts","lime")}
    ${stat(String(c.days),"Days")}
    ${stat(chg,"vs last month")}
  </div>
  ${seg("period",PERIODS,S.period,x=>PSHORT[x],"sm")}
  <div class="card doms">
    <div class="lbl">Domains<small>${esc(S.period.toLowerCase())}</small></div>
    ${c.doms.map(x=>`<div class="dom"><span>${esc(x.d)}</span><div class="tr pit"><i style="width:${Math.round(x.pts/mx*100)}%"></i></div><span class="num">${x.pts}</span></div>`).join("")}
  </div>
  `,`<div class="pit note"><label for="note" class="or">Coach note</label><textarea id="note" rows="2" placeholder="Write a note for ${esc(firstName(p.name))}'s report">${esc(c.note)}</textarea></div>
  ${saveLine()}
  <div class="card" style="overflow-x:auto;padding:6px 0;border-radius:24px"><table class="t"><thead><tr><th>Ranks</th><th class="r">Points</th><th class="r">This wk</th><th class="r">In group</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="t"><thead><tr><th>Juggling best</th>${c.jug.map(([n])=>`<th class="r">${esc(n)}</th>`).join("")}</tr></thead><tbody><tr><td>Count</td>${c.jug.map(([,v])=>`<td class="r">${v}</td>`).join("")}</tr></tbody></table></div>
  <div class="card pad" style="border-radius:24px"><div class="lbl" style="margin-bottom:12px">Trend<small>last 8 weeks</small></div><div class="trend">${trends}</div></div>
  <div class="small">Ahead of ${c.ahead}% of ${esc(c.g)} · ${c.oGrp?ord(c.oGrp)+" of "+c.n+" in the group":"no points yet in this period"}</div>`,"report")}`;
}

// ---------- render ----------
function render(){
  const v=!CONN||S.tab==="connect"?"connect":S.player!=null?"report":S.tab;document.body.dataset.v=v;
  const g=$(".grid-wrap"),gx=g?g.scrollLeft:0,same=render.v===v,sy=scrollY;render.v=v;
  $("#view").innerHTML=({connect:connectView,home:homeView,points:pointsView,teams:teamsView,setup:setupView,rank:rankView,downloads:downloadsView,report:reportView}[v])();
  $("#tabs").innerHTML=navBtns();document.querySelector("nav.tabs").style.display=v==="connect"?"none":"";
  if(same){const g2=$(".grid-wrap");if(g2)g2.scrollLeft=gx;if(scrollY!==sy)scrollTo(0,sy)}
  showSave();
}
