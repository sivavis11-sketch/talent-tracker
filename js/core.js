// ================= data: setup, players, day sheets, scoring =================
const LIB={jspdf:"https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js",auto:"https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js"};

const pad2=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());
let TODAY=iso(new Date());   // refreshed when the app comes back, so an app left open overnight moves to the new day
const addDays=(s,n)=>{const d=new Date(s+"T00:00");d.setDate(d.getDate()+n);return iso(d)};
const monday=s=>{const d=new Date(s+"T00:00");const w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return iso(d)};
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

const DEFAULT_CFG={
  domains:["Daily","Juggling","Flexibility","Core","Crossbar","Foot tennis","Special"],
  nototal:["Juggling"],
  acts:{
    Daily:[{id:"pts",name:"Points",max:null}],
    Juggling:[{id:"leg",name:"Leg",max:null},{id:"thigh",name:"Thigh",max:null},{id:"head",name:"Head",max:null},{id:"free",name:"Free",max:null}],
    Flexibility:[{id:"f1",name:"Standing toe touch",max:10},{id:"f2",name:"Ground touch: finger",max:15},{id:"f3",name:"Ground touch: fist",max:20},{id:"f4",name:"Ground touch: palm",max:30},{id:"f5",name:"Standing head to knee",max:30},{id:"f6",name:"Sitting toe touch",max:15},{id:"f7",name:"Sitting head to knee",max:30},{id:"f8",name:"All-done bonus",max:50}],
    Core:[{id:"c1",name:"Plank (1 min)",max:100},{id:"c2",name:"Leg raise (30 sec)",max:50},{id:"c3",name:"Sit-ups (15×3)",max:50}],
    Crossbar:[{id:"pts",name:"Points",max:null}],
    "Foot tennis":[{id:"pts",name:"Points",max:null}],
    Special:[]
  },
  teams:[]   // {id,name,s:"Morning"|"Evening",members:[playerId]}
};
let CFG=clone(DEFAULT_CFG);
let PLAYERS=[];          // {id,name,adm,group,gender,dob,active,source,ag}
let DAYS={};             // date -> {date,marks:{domain:{pid:{actId:pts}}},specials:[{id,name,max}]}
let NOTES={};            // pid -> text
let SYNCINFO=null;       // {at,count}
const LOADED={players:false,days:false};
let ver=0;
const bump=()=>{ver++};

// ---------- age group from date of birth (age on 1 Jan this year, in two-year bands) ----------
function ageGroup(dob){
  const y=parseInt(String(dob||"").slice(0,4),10);if(!y)return "No DOB";
  const age=new Date().getFullYear()-y-1;let n=age+1;if(n%2)n++;
  if(n<8)n=8;return n>18?"Senior":"U"+n;
}
const active=()=>PLAYERS.filter(p=>p.active!==false&&!p.hidden).sort((a,b)=>a.name.localeCompare(b.name));
const pById=id=>PLAYERS.find(p=>p.id===id);
// players are only ever compared inside their own group; players with no group in the sheet share one "No group" group
const NOGRP="No group";
const grpOf=p=>p.group||NOGRP;
const groups=()=>[...new Set(active().map(grpOf))].sort((a,b)=>(a===NOGRP)-(b===NOGRP)||a.localeCompare(b,undefined,{numeric:true}));
const inGrp=g=>active().filter(p=>grpOf(p)===g);
// the group on screen: shared by Home, Mark Points and the Leaderboard, remembered on this device
// (left alone while the player list is still loading, so the remembered group survives opening the app)
function curGrp(){const gs=groups();if(gs.length&&!gs.includes(S.grp))S.grp=gs[0];return S.grp}
// Mark Points can also open a combined list of groups that train together. Only for marking:
// Home, the leaderboard, ranks and report cards always stay one group at a time.
const COMBOS=[["GROUP 2","GROUP 3"]];
const comboName=gs=>gs.join(" + ");
const markLists=()=>{const gs=groups();return [...gs,...COMBOS.filter(c=>c.every(x=>gs.includes(x))).map(comboName)]};
const listGroups=L=>COMBOS.find(c=>comboName(c)===L)||[L];
const listPlayers=L=>{const gs=listGroups(L);return active().filter(p=>gs.includes(grpOf(p)))};
// the list on Mark Points: a remembered combined list while it still exists, otherwise the shared group
function curList(){return S.mlist&&markLists().includes(S.mlist)?S.mlist:curGrp()}
// the list whose special challenges Mark Points shows: the session's teams in team mode, otherwise the group list
const spList=()=>S.pmode==="teams"?teamList(S.sess):curList();

// ---------- teams: morning and evening sessions each have their own teams ----------
// A team point goes to every player in the team as that player's own points. It is stored twice on the day:
// day.team[domain][teamId][actId] is what was typed for the team, and each member gets it in day.marks under the
// activity id "T~teamId~actId", next to (never instead of) their individual points, so every total, rank, report
// and PDF counts it without knowing about teams. Members are copied when the team's points are typed, so changing
// a team later never rewrites past days.
const SESSIONS=["Morning","Evening"];
const teamsIn=s=>(CFG.teams||[]).filter(t=>t.s===s).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
const teamById=id=>(CFG.teams||[]).find(t=>t.id===id);
const teamMembers=t=>(t?t.members:[]).map(pById).filter(p=>p&&p.active!==false&&!p.hidden).sort((a,b)=>a.name.localeCompare(b.name));
const teamOf=(pid,s)=>(CFG.teams||[]).find(t=>t.s===s&&t.members.includes(pid));
const playerTeams=pid=>(CFG.teams||[]).filter(t=>t.members.includes(pid));
const TKEY="T~",tkey=(tid,aid)=>TKEY+tid+"~"+aid;
const isTeamKey=k=>String(k).startsWith(TKEY);
const teamList=s=>"Teams · "+s;   // the "list" a session's team challenges belong to
function applyTeam(date,dom,tid){
  const d=dayOf(date),vals=((d.team||{})[dom]||{})[tid]||{},m=(d.marks[dom]=d.marks[dom]||{}),pre=TKEY+tid+"~";
  Object.keys(m).forEach(pid=>{const r=m[pid]||{};Object.keys(r).forEach(k=>{if(k.startsWith(pre))delete r[k]});if(!Object.keys(r).length)delete m[pid]});
  teamMembers(teamById(tid)).forEach(p=>Object.entries(vals).forEach(([aid,v])=>{(m[p.id]=m[p.id]||{})[pre+aid]=v}));
  if(!Object.keys(m).length)delete d.marks[dom];
}
// team score: what was typed for the team (once, not once per player)
function teamScore(tid,dom,rg){let s=0;
  for(const [date,dd] of Object.entries(DAYS)){if(!inR(date,rg))continue;
    Object.entries(dd.team||{}).forEach(([d,byT])=>{if(dom==="Overall"?counts(d):d===dom)s+=sumRow((byT||{})[tid])})}
  return s}
function teamRanks(s,dom,rg){
  const arr=teamsIn(s).map(t=>({t,s:teamScore(t.id,dom,rg)})).sort((a,b)=>b.s-a.s||a.t.name.localeCompare(b.t.name));
  let r=0,prev=null;arr.forEach(x=>{if(x.s!==prev){r++;prev=x.s}x.r=r});return arr;
}

// ---------- day sheets ----------
const dayOf=date=>(DAYS[date]=DAYS[date]||{date,marks:{},specials:[]});
// Special challenges belong to one group on one date (morning and evening groups can do different ones).
// day.specials is one flat list; each challenge carries its group (or combined list) in "g". Older days saved
// before this have challenges with no group, shared by every group: spOf falls back to those until a group makes its own list.
// A combined list has its own challenges; each of its groups also shows them, since those players took part.
const spFor=(s,L)=>!!s.g&&(s.g===L||(listGroups(L).length===1&&listGroups(s.g).includes(L)));
const spOf=(day,g)=>{const all=day.specials||[],own=all.filter(s=>spFor(s,g));return own.length?own:all.filter(s=>!s.g)};
function specials(date=S.date,g=spList()){
  const d=dayOf(date);d.specials=d.specials||[];
  // a team challenge that has team points but lost its name row (an older copy of the day overwrote it): bring its box back
  const ses=SESSIONS.find(x=>teamList(x)===g);
  if(ses){const have=new Set(d.specials.map(s=>s.id)),ts=(d.team||{}).Special||{};
    teamsIn(ses).forEach(t=>Object.keys(ts[t.id]||{}).forEach(id=>{if(!have.has(id)){have.add(id);d.specials.push({id,name:"",max:null,g})}}))}
  if(!d.specials.some(s=>spFor(s,g))){
    // first time this group opens the date: copy any shared challenges under new ids for this group only,
    // and move this group's points onto the copies, so renaming or removing one leaves other groups alone
    const shared=d.specials.filter(s=>!s.g),ids=new Set(listPlayers(g).map(p=>p.id)),m=(d.marks||{}).Special||{};
    shared.forEach(s=>{const id="s"+uid();d.specials.push({id,name:s.name,max:s.max,g});
      Object.keys(m).forEach(pid=>{const r=m[pid];if(ids.has(pid)&&r&&r[s.id]!=null){r[id]=r[s.id];delete r[s.id]}})});
    if(shared.length){bump();queueDay(date,300)}else d.specials.push({id:"s"+uid(),name:"",max:null,g});
  }
  return d.specials.filter(s=>spFor(s,g));
}
const acts=(dom,date=S.date)=>dom==="Special"?specials(date):(CFG.acts[dom]||[]);
const sumRow=r=>Object.values(r||{}).reduce((a,v)=>a+(+v||0),0);
const counts=d=>!CFG.nototal.includes(d);
const outOf=dom=>acts(dom).reduce((a,x)=>x.max==null||a==null?null:a+x.max,0);
const markedOn=date=>{const m=(DAYS[date]||{}).marks||{};return Object.keys(m).filter(d=>Object.values(m[d]||{}).some(r=>Object.keys(r||{}).length))};
// Mark Points opens on a date showing only what was saved for it: its marked domains, or a clean Daily sheet when nothing is saved yet
function openPoints(date){S.date=date;S.saved=null;const m=markedOn(date);S.doms=m.length?CFG.domains.filter(d=>m.includes(d)):[CFG.domains[0]||"Daily"]}

// ---------- scoring index: player -> domain -> [[date,sum,row]] ----------
let IX={v:-1,by:{}};
function index(){
  if(IX.v===ver)return IX.by;const by={};
  for(const [date,dd] of Object.entries(DAYS))for(const [d,m] of Object.entries(dd.marks||{}))for(const [pid,r] of Object.entries(m||{})){
    if(!r||!Object.keys(r).length)continue;((by[pid]=by[pid]||{})[d]=by[pid][d]||[]).push([date,sumRow(r),r]);}
  IX={v:ver,by};return by;
}
function range(period){
  if(period==="This week")return [monday(TODAY),TODAY];
  if(period==="This month")return [TODAY.slice(0,8)+"01",TODAY];
  if(period==="Last 3 months")return [addDays(TODAY,-91),TODAY];
  return ["0000","9999"];
}
const inR=(date,[a,b])=>date>=a&&date<=b;
const score=(pid,d,rg)=>((index()[pid]||{})[d]||[]).reduce((a,[dt,s])=>inR(dt,rg)?a+s:a,0);
const overall=(pid,rg)=>Object.keys(index()[pid]||{}).filter(counts).reduce((a,d)=>a+score(pid,d,rg),0);
const domScore=(pid,d,rg)=>d==="Overall"?overall(pid,rg):score(pid,d,rg);
function rankList(domain,grp,rg){
  const arr=inGrp(grp).map(p=>({p,s:domScore(p.id,domain,rg)})).sort((a,b)=>b.s-a.s||a.p.name.localeCompare(b.p.name));
  // Dense ranks: players on the same points share a rank and the next rank is the next number (1, 1, 2), never skipped.
  let r=0,prev=null;arr.forEach(x=>{if(x.s!==prev){r++;prev=x.s}x.r=r});return arr;
}
const rankOf=(pid,d,grp,rg)=>{const x=rankList(d,grp,rg).find(r=>r.p.id===pid);return x?x.r:0};
function weekly(pid,d,n=8){
  const end=monday(TODAY),keys=Array.from({length:n},(_,i)=>addDays(end,-7*(n-1-i)));
  return keys.map(k=>domScore(pid,d,[k,addDays(k,6)]));
}
function jugBest(pid,rg){
  const names={};(CFG.acts.Juggling||[]).forEach(a=>names[a.id]=a.name);const best={};
  ((index()[pid]||{}).Juggling||[]).forEach(([dt,,r])=>{if(!inR(dt,rg))return;Object.entries(r).forEach(([k,v])=>{const n=names[k]||k;best[n]=Math.max(best[n]||0,+v||0)})});
  return (CFG.acts.Juggling||[]).map(a=>[a.name,best[a.name]||0]);
}
const domainsWithData=()=>{const s=new Set(CFG.domains);Object.values(index()).forEach(m=>Object.keys(m).forEach(d=>s.add(d)));return [...s]};

// a day as stored: no blank, unused special rows; no timestamp (for comparing)
function normDay(x){const d=clone(x||{});delete d.updatedAt;d.marks=d.marks||{};const ts=(d.team||{}).Special||{};
  d.specials=(d.specials||[]).filter(s=>s.name||Object.values(d.marks.Special||{}).some(r=>r&&r[s.id]!=null)||Object.values(ts).some(r=>r&&r[s.id]!=null));
  if(d.team){Object.keys(d.team).forEach(k=>{Object.keys(d.team[k]||{}).forEach(t=>{if(!Object.keys(d.team[k][t]||{}).length)delete d.team[k][t]});if(!Object.keys(d.team[k]||{}).length)delete d.team[k]});if(!Object.keys(d.team).length)delete d.team}
  return d}
