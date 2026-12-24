(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
function fmt(n){return "$"+Math.round(n).toLocaleString("en-US")}
function fmtK(n){return n>=1000000?"$"+(n/1000000).toFixed(2).replace(/0$/,"")+"M":fmt(n)}

var state={
  step:1,maxStep:1,submitted:false,
  beds:3,baths:2,sqft:1850,type:"Single-family",condition:"average",
  path:null,timeline:null,reason:null,hasAgent:null,pref:"Email",consent:false
};
var CONDITIONS={
  needs:{label:"Needs work",desc:"Deferred maintenance, dated systems, or repairs a buyer would price in.",mult:0.88,prep:18000,offerPct:0.89},
  average:{label:"Average",desc:"Lived-in and functional; typical wear for its age.",mult:1.00,prep:9000,offerPct:0.92},
  updated:{label:"Updated",desc:"Kitchen/baths refreshed in the last decade, systems maintained.",mult:1.06,prep:4500,offerPct:0.93},
  renovated:{label:"Renovated",desc:"Recently remodeled throughout; move-in ready.",mult:1.12,prep:1500,offerPct:0.94}
};
var TYPES={"Single-family":1.00,"Townhouse":0.97,"Condo":0.94,"Multi-family":1.03};
var TIMELINES={
  asap:{label:"As soon as possible",desc:"Within about 30 days. Speed and certainty matter most.",points:40,sla:"immediate"},
  soon:{label:"1–3 months",desc:"A real plan is forming; I want numbers to lock it in.",points:32,sla:"fast"},
  later:{label:"3–6 months",desc:"Selling this year, timing still flexible.",points:20,sla:"standard"},
  exploring:{label:"Just exploring",desc:"Curious what it could fetch. No calls unless I ask.",points:8,sla:"nurture"}
};

/* ---------- chip builders ---------- */
function chipGroup(el,options,get,set){
  el.innerHTML="";
  options.forEach(function(o){
    var b=document.createElement("button");
    b.type="button";b.className="chip";b.textContent=o.label;
    b.setAttribute("aria-pressed",get()===o.value?"true":"false");
    b.addEventListener("click",function(){set(o.value);render();});
    el.appendChild(b);
  });
}
function optGroup(el,options,get,set){
  el.innerHTML="";
  options.forEach(function(o){
    var b=document.createElement("button");
    b.type="button";b.className="opt";
    b.setAttribute("aria-pressed",get()===o.value?"true":"false");
    var t=document.createElement("b");t.textContent=o.label;
    var s=document.createElement("span");s.textContent=o.desc;
    b.appendChild(t);b.appendChild(s);
    b.addEventListener("click",function(){set(o.value);render();});
    el.appendChild(b);
  });
}
function buildControls(){
  chipGroup($("bedsChips"),[1,2,3,4,5].map(function(n){return{label:n+(n===5?"+":""),value:n}}),
    function(){return state.beds},function(v){state.beds=v});
  chipGroup($("bathsChips"),[1,1.5,2,2.5,3,4].map(function(n){return{label:String(n),value:n}}),
    function(){return state.baths},function(v){state.baths=v});
  chipGroup($("typeChips"),Object.keys(TYPES).map(function(t){return{label:t,value:t}}),
    function(){return state.type},function(v){state.type=v});
  optGroup($("condOpts"),Object.keys(CONDITIONS).map(function(k){
      return{label:CONDITIONS[k].label,desc:CONDITIONS[k].desc,value:k}}),
    function(){return state.condition},function(v){state.condition=v});
  optGroup($("tlOpts"),Object.keys(TIMELINES).map(function(k){
      return{label:TIMELINES[k].label,desc:TIMELINES[k].desc,value:k}}),
    function(){return state.timeline},function(v){state.timeline=v;$("err4").className="err";});
  chipGroup($("reasonChips"),
    ["Relocating","Upsizing","Downsizing","Life change","Investment exit","Just curious"].map(function(r){return{label:r,value:r}}),
    function(){return state.reason},function(v){state.reason=state.reason===v?null:v});
  chipGroup($("agentChips"),
    [{label:"No agent yet",value:"no"},{label:"Yes, I have an agent",value:"yes"},{label:"Not sure",value:"unsure"}],
    function(){return state.hasAgent},function(v){state.hasAgent=v});
  chipGroup($("prefChips"),
    ["Email","Call","Text"].map(function(p){return{label:p,value:p}}),
    function(){return state.pref},function(v){state.pref=v});
}

/* ---------- estimate model (illustrative) ---------- */
function zipBaseline(zip){
  var w=[3,5,7,11,13],sum=0;
  for(var i=0;i<5;i++){sum+=(parseInt(zip[i],10)||0)*w[i]}
  return 150+(sum%140); /* $150–$289 /sq ft */
}
function estimate(){
  var zip=$("zip").value.trim();
  var zipOk=/^\d{5}$/.test(zip);
  var ppsf=zipBaseline(zipOk?zip:"75214");
  var cond=CONDITIONS[state.condition];
  var base=state.sqft*ppsf;
  var typeAdj=base*(TYPES[state.type]-1);
  var condAdj=base*cond.mult-base;
  var bbPct=Math.max(-0.06,Math.min(0.06,(state.beds-3)*0.015+(state.baths-2)*0.02));
  var bbAdj=base*bbPct;
  var mid=base+typeAdj+condAdj+bbAdj;
  var conf=58;
  if(zipOk)conf+=8;
  if($("addr").value.trim().length>=6)conf+=10;
  if(state.sqft>=900&&state.sqft<=3500)conf+=8;
  if(state.beds>=2&&state.beds<=5&&state.baths>=1&&state.baths<=4)conf+=6;
  if(state.condition!=="average")conf+=2;
  conf=Math.min(92,conf);
  var half=0.04+(92-conf)*0.0022;
  return{zip:zip,zipOk:zipOk,ppsf:ppsf,base:base,typeAdj:typeAdj,condAdj:condAdj,bbAdj:bbAdj,
    mid:mid,low:mid*(1-half),high:mid*(1+half),conf:conf,cond:cond};
}
function mortgageVal(){
  var v=parseFloat($("mortgage").value.replace(/[^0-9.]/g,""));
  return isNaN(v)?0:Math.max(0,v);
}
function nets(est,value){
  var cond=est.cond,mort=mortgageVal();
  var feePct=parseFloat($("serviceFee").value)/100;
  var commPct=parseFloat($("commission").value)/100;
  var months=parseInt($("holdMonths").value,10);
  var holdPerMo=Math.round(est.mid*0.0045/10)*10;
  var offer=value*cond.offerPct;
  var instant={price:offer,fee:offer*feePct,closing:offer*0.01,mort:mort};
  instant.net=instant.price-instant.fee-instant.closing-mort;
  var list={price:value,commission:value*commPct,concessions:value*0.01,prep:cond.prep,
    holding:months*holdPerMo,closing:value*0.01,mort:mort,months:months,holdPerMo:holdPerMo};
  list.net=list.price-list.commission-list.concessions-list.prep-list.holding-list.closing-mort;
  return{instant:instant,list:list};
}

/* ---------- render: estimate ---------- */
function renderEstimate(est){
  $("estRange").textContent=fmt(est.low)+" – "+fmt(est.high);
  $("estMid").textContent=fmt(est.mid);
  $("estPerSqft").textContent=fmt(est.mid/state.sqft)+"/sq ft";
  $("estHomeLine").textContent=state.beds+" bed · "+state.baths+" bath · "+state.sqft.toLocaleString()+" sq ft · "+
    est.cond.label.toLowerCase()+" · ZIP "+(est.zipOk?est.zip:"—");
  $("confFill").style.width=est.conf+"%";
  $("confPct").textContent=est.conf+"%";
  $("confTxt").innerHTML="Confidence <span>"+(est.conf>=82?"— strong inputs":est.conf>=72?"— decent inputs":"— thin inputs, wider range")+"</span>";

  var factors=[
    {label:"Local baseline ("+fmt(est.ppsf)+"/sq ft × "+state.sqft.toLocaleString()+" sq ft)",val:est.base},
    {label:"Condition: "+est.cond.label,val:est.condAdj},
    {label:"Bed / bath layout ("+state.beds+" bd / "+state.baths+" ba)",val:est.bbAdj},
    {label:"Home type: "+state.type,val:est.typeAdj}
  ];
  var maxAbs=Math.max.apply(null,factors.map(function(f){return Math.abs(f.val)}).concat([1]));
  $("factors").innerHTML=factors.map(function(f){
    var pct=Math.max(2,Math.abs(f.val)/maxAbs*100);
    var sign=f.val>0?"+":f.val<0?"−":"";
    return '<div class="factor"><div class="factor-head"><b>'+f.label+'</b>'+
      '<span class="fv">'+sign+fmt(Math.abs(f.val))+'</span></div>'+
      '<div class="factor-bar"><i class="'+(f.val<0?"neg":"")+'" style="width:'+pct+'%"></i></div></div>';
  }).join("");

  /* sample comps derived from inputs */
  var seeds=[{d:"0.3 mi",sq:0.94,f:0.985,when:"Sample · sold 2 mo ago"},
             {d:"0.6 mi",sq:1.05,f:1.012,when:"Sample · sold 4 mo ago"},
             {d:"0.9 mi",sq:0.88,f:0.962,when:"Sample · sold 6 mo ago"}];
  $("compBody").innerHTML=seeds.map(function(s,i){
    var sq=Math.round(state.sqft*s.sq/10)*10;
    var price=est.mid*s.f*(sq/state.sqft);
    return "<tr><td data-l=\"Comp\"><b>Sample comp "+String.fromCharCode(65+i)+"</b><br><span style=\"color:var(--muted);font-size:12.5px\">"+s.when+"</span></td>"+
      "<td data-l=\"Sold\">"+fmt(price)+"</td><td data-l=\"Size\">"+sq.toLocaleString()+" sq ft</td>"+
      "<td data-l=\"$/sq ft\">"+fmt(price/sq)+"</td><td data-l=\"Distance\">"+s.d+"</td></tr>";
  }).join("");
}

/* ---------- render: compare ---------- */
function ledgerRows(rows){
  return rows.map(function(r){
    return '<li class="'+(r.total?"total":"")+'"><span>'+r.label+'</span><b>'+r.val+'</b></li>';
  }).join("");
}
function renderCompare(est){
  var n=nets(est,est.mid),nLow=nets(est,est.low),nHigh=nets(est,est.high);
  var cond=est.cond;
  $("netInstant").textContent=fmt(n.instant.net);
  $("netInstantRange").textContent="Range across estimate: "+fmt(nLow.instant.net)+" – "+fmt(nHigh.instant.net);
  $("netList").textContent=fmt(n.list.net);
  $("netListRange").textContent="Range across estimate: "+fmt(nLow.list.net)+" – "+fmt(nHigh.list.net);
  var mort=n.instant.mort;
  var iRows=[
    {label:"Instant offer price ("+Math.round(cond.offerPct*100)+"% of midpoint)",val:fmt(n.instant.price)},
    {label:"Service fee ("+$("serviceFee").value+"%)",val:"−"+fmt(n.instant.fee)},
    {label:"Closing costs (est. 1%)",val:"−"+fmt(n.instant.closing)}
  ];
  var lRows=[
    {label:"Expected sale price (midpoint)",val:fmt(n.list.price)},
    {label:"Agent commission ("+$("commission").value+"%)",val:"−"+fmt(n.list.commission)},
    {label:"Seller concessions (est. 1%)",val:"−"+fmt(n.list.concessions)},
    {label:"Prep & repairs ("+cond.label.toLowerCase()+")",val:"−"+fmt(n.list.prep)},
    {label:"Holding costs ("+n.list.months+" mo × "+fmt(n.list.holdPerMo)+")",val:"−"+fmt(n.list.holding)},
    {label:"Closing costs (est. 1%)",val:"−"+fmt(n.list.closing)}
  ];
  if(mort>0){
    iRows.push({label:"Mortgage payoff",val:"−"+fmt(mort)});
    lRows.push({label:"Mortgage payoff",val:"−"+fmt(mort)});
  }
  iRows.push({label:"Net to you",val:fmt(n.instant.net),total:true});
  lRows.push({label:"Net to you",val:fmt(n.list.net),total:true});
  $("ledgerInstant").innerHTML=ledgerRows(iRows);
  $("ledgerList").innerHTML=ledgerRows(lRows);
  $("holdPerMo").textContent=fmt(n.list.holdPerMo);

  var diff=n.list.net-n.instant.net;
  var months=n.list.months;
  if(diff>=0){
    $("diffText").innerHTML="<b>Listing nets about "+fmt(diff)+" more</b> under these assumptions — the price of instant is roughly "+
      fmt(diff)+" for certainty, no showings, and closing in 14–30 days instead of about "+months+" month"+(months===1?"":"s")+
      ". If your timeline is tight or the home needs work you don&rsquo;t want to manage, that trade can still be the right one.";
  }else{
    $("diffText").innerHTML="<b>Under these assumptions the instant offer nets about "+fmt(-diff)+" more</b> — holding costs, prep, and commission have eaten the list-price advantage. "+
      "Try shortening the months-to-sell or lowering prep to see where the lines cross.";
  }
  $("pathInstant").classList.toggle("picked",state.path==="instant");
  $("pathList").classList.toggle("picked",state.path==="list");
  $("pickInstant").setAttribute("aria-pressed",state.path==="instant"?"true":"false");
  $("pickList").setAttribute("aria-pressed",state.path==="list"?"true":"false");
  $("pickInstant").textContent=state.path==="instant"?"✓ Leaning instant offer":"I lean instant offer";
  $("pickList").textContent=state.path==="list"?"✓ Leaning list with agent":"I lean list with agent";
  $("pathHint").textContent=state.path?
    "Lean saved — it routes your lead and can change anytime.":
    "Pick a lean, or continue undecided — both stay open.";
  return n;
}

/* ---------- lead scoring ---------- */
function emailOk(){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($("cemail").value.trim())}
function scoreLead(est){
  var parts=[];
  var tl=state.timeline?TIMELINES[state.timeline].points:0;
  parts.push({label:"Timeline",pts:tl,max:40,
    why:state.timeline?"Seller said: "+TIMELINES[state.timeline].label.toLowerCase()+".":"Not answered yet — step 4."});
  var lean=state.path?20:(state.maxStep>=3?10:0);
  parts.push({label:"Intent / path lean",pts:lean,max:20,
    why:state.path?"Leaning "+(state.path==="instant"?"instant offer":"list with agent")+" after seeing both ledgers.":
      state.maxStep>=3?"Viewed the comparison; no lean chosen yet.":"Has not reached the comparison yet."});
  var mort=mortgageVal(),eq=0,eqWhy="";
  if(state.maxStep<2){eqWhy="No estimate viewed yet."}
  else if(mort>0){
    var ratio=(est.mid-mort)/est.mid;
    eq=ratio>=0.5?20:ratio>=0.35?16:ratio>=0.2?12:ratio>=0.05?7:3;
    eqWhy="Estimated equity "+fmt(Math.max(0,est.mid-mort))+" ("+Math.round(ratio*100)+"% of midpoint) after payoff.";
  }else{eq=8;eqWhy="Mortgage payoff not shared — neutral placeholder, never penalized for privacy."}
  parts.push({label:"Equity signal",pts:eq,max:20,why:eqWhy});
  var comp=0,compBits=[];
  if(state.maxStep>=2){comp+=6;compBits.push("home facts")}
  if(state.timeline){comp+=4;compBits.push("timeline")}
  if($("cname").value.trim()){comp+=3;compBits.push("name")}
  if(emailOk()){comp+=4;compBits.push("email")}
  if($("cphone").value.trim()){comp+=2;compBits.push("phone")}
  if(state.consent){comp+=1;compBits.push("consent")}
  parts.push({label:"Data completeness",pts:comp,max:20,
    why:compBits.length?"Captured: "+compBits.join(", ")+".":"Nothing captured yet."});
  var total=parts.reduce(function(a,p){return a+p.pts},0);
  var grade=total>=75?"Hot":total>=55?"Warm":"Nurture";
  return{parts:parts,total:total,grade:grade};
}
function renderAgent(est,n){
  var s=scoreLead(est);
  $("scoreNum").textContent=s.total;
  $("ringFill").style.strokeDashoffset=(314.2*(1-s.total/100)).toFixed(1);
  $("ringFill").style.stroke=s.grade==="Hot"?"var(--red)":s.grade==="Warm"?"var(--amber)":"var(--blue)";
  var started=state.maxStep>=2||state.timeline||state.submitted;
  $("gradeTxt").textContent=!started?"Incomplete":s.grade+" lead";
  $("gradeSub").textContent=!started?
    "Finish the funnel above and this panel fills in. Partial sessions still score — that is the point of progressive capture.":
    s.grade==="Hot"?"Serious and near-term. This lead jumps the queue; the seller was promised a fast, briefed follow-up.":
    s.grade==="Warm"?"Real intent, some unknowns. A prompt, helpful follow-up converts; a hard sell repels.":
    "Early or exploring. Send the report, stay useful, and let intent mature — no call pressure.";
  $("routeTag").textContent=!state.submitted?"In funnel — not routed yet":
    s.grade==="Hot"?"Routed · senior acquisitions":s.grade==="Warm"?"Routed · acquisitions queue":"Routed · nurture track";
  $("routeTag").className="tag "+(!state.submitted?"amber":s.grade==="Hot"?"amber":s.grade==="Warm"?"blue":"teal");
  $("scoreParts").innerHTML=s.parts.map(function(p){
    return '<div class="score-part"><div class="score-part-head"><b>'+p.label+'</b>'+
      '<span class="sv">'+p.pts+' / '+p.max+'</span></div>'+
      '<div class="score-bar"><i style="width:'+(p.pts/p.max*100)+'%"></i></div>'+
      '<p class="score-why">'+p.why+'</p></div>';
  }).join("");

  var addr=$("addr").value.trim();
  var rows=[
    ["Name",$("cname").value.trim()||"—"],
    ["Email",$("cemail").value.trim()||"—"],
    ["Phone",$("cphone").value.trim()||"Not shared (email-only ok)"],
    ["Property",(addr?addr+" · ":"")+"ZIP "+(est.zipOk?est.zip:"—")],
    ["Home",state.beds+" bd / "+state.baths+" ba · "+state.sqft.toLocaleString()+" sq ft · "+est.cond.label],
    ["Estimate (illustrative)",fmt(est.low)+" – "+fmt(est.high)],
    ["Net · instant / list",fmt(n.instant.net)+" / "+fmt(n.list.net)],
    ["Path lean",state.path==="instant"?"Instant offer":state.path==="list"?"List with agent":"Undecided"],
    ["Timeline",state.timeline?TIMELINES[state.timeline].label:"—"],
    ["Reason",state.reason||"—"],
    ["Existing agent",state.hasAgent==="yes"?"Yes — route around":state.hasAgent==="no"?"No":state.hasAgent==="unsure"?"Not sure":"—"],
    ["Preferred contact",state.pref],
    ["Consent",state.consent?"Yes — explicit opt-in":"Not yet"],
    ["Lead score",s.total+" / 100 · "+(started?s.grade:"Incomplete")],
    ["Source","OfferPath funnel (prototype)"]
  ];
  $("crmDl").innerHTML=rows.map(function(r){
    return "<dt>"+r[0]+"</dt><dd>"+r[1]+"</dd>";
  }).join("");
  $("crmDl").dataset.text=rows.map(function(r){return r[0]+": "+r[1]}).join("\n");

  var sla=!state.submitted?["SLA starts at submit","The clock below starts the moment consent is captured — never before."]:
    s.grade==="Hot"?["First touch ≤ 5 min","Senior acquisitions, seller's preferred channel first."]:
    s.grade==="Warm"?["First touch ≤ 1 business hour","Acquisitions queue; lead with the breakdown they already saw."]:
    ["Report within 1 business day","Nurture track: value updates monthly, calls only if requested."];
  $("slaRow").innerHTML='<span class="tag '+(s.grade==="Hot"&&state.submitted?"amber":"blue")+'">'+sla[0]+'</span>'+
    '<span class="tag teal">Channel: '+state.pref+'</span>';
  $("slaText").textContent=sla[1]+" Follow-up continues the seller's session — same numbers, same lean — instead of restarting the conversation.";
  return s;
}

/* ---------- analytics (sample) ---------- */
function renderAnalytics(){
  var rows=[
    {label:"Landing session",pct:100,step:"—"},
    {label:"Home facts complete",pct:64,step:"64% of landing"},
    {label:"Estimate viewed",pct:58,step:"91% step-to-step"},
    {label:"Paths compared",pct:47,step:"81% step-to-step"},
    {label:"Timeline answered",pct:39,step:"83% step-to-step"},
    {label:"Contact captured (consented)",pct:21,step:"54% step-to-step"},
    {label:"Qualified lead (score ≥ 60)",pct:13,step:"62% of contacts"}
  ];
  $("funnelBars").innerHTML=rows.map(function(r,i){
    return '<div><div class="fbar-head"><b>'+r.label+'</b><span class="fv">'+r.pct+'% · '+r.step+'</span></div>'+
      '<div class="fbar"><i class="'+(i===5?"drop":"")+'" style="width:'+r.pct+'%"></i></div></div>';
  }).join("");
}

/* ---------- navigation ---------- */
var STEP_NAMES=["Your home","Estimate","Compare paths","Timeline","Contact","Confirmed"];
function goStep(n){
  state.step=n;
  if(n<=5)state.maxStep=Math.max(state.maxStep,n);
  document.querySelectorAll(".fstep").forEach(function(el){
    el.classList.toggle("active",parseInt(el.dataset.step,10)===n);
  });
  var shown=Math.min(n,5);
  $("stepLabel").textContent=n===6?"Complete · Confirmation":"Step "+n+" of 5 · "+STEP_NAMES[n-1];
  $("progressFill").style.width=(shown/5*100)+"%";
  $("progressBar").setAttribute("aria-valuenow",shown);
  var dots=$("stepDots").children;
  for(var i=0;i<dots.length;i++){
    dots[i].className=n===6||i<shown-1?"done":i===shown-1?"now":"";
  }
  render();
  var h=document.querySelector('.fstep[data-step="'+n+'"] h4');
  if(h)h.focus({preventScroll:true});
  $("funnel").scrollIntoView({behavior:"smooth",block:"start"});
}
function showErr(id,msg){var e=$(id);e.textContent=msg;e.className="err show"}

document.querySelectorAll("[data-next]").forEach(function(b){
  b.addEventListener("click",function(){
    var to=parseInt(b.dataset.next,10);
    if(state.step===1){
      if(!/^\d{5}$/.test($("zip").value.trim())){
        showErr("err1","Enter a 5-digit ZIP code so the estimate can use a local baseline.");
        $("zip").focus();return;
      }
      $("err1").className="err";
    }
    if(state.step===4&&!state.timeline){
      showErr("err4","Pick a timeline — “just exploring” is a perfectly good answer.");
      return;
    }
    goStep(to);
  });
});
document.querySelectorAll("[data-back]").forEach(function(b){
  b.addEventListener("click",function(){goStep(parseInt(b.dataset.back,10))});
});
$("pickInstant").addEventListener("click",function(){
  state.path=state.path==="instant"?null:"instant";render();
});
$("pickList").addEventListener("click",function(){
  state.path=state.path==="list"?null:"list";render();
});
$("consentBtn").addEventListener("click",function(){
  state.consent=!state.consent;
  this.setAttribute("aria-pressed",state.consent?"true":"false");
  $("consentBox").textContent=state.consent?"✓":"";
  render();
});
$("submitBtn").addEventListener("click",function(){
  if(!$("cname").value.trim()){showErr("err5","Add your name so the follow-up can address you properly.");$("cname").focus();return}
  if(!emailOk()){showErr("err5","Enter a valid email — that is where the full breakdown goes.");$("cemail").focus();return}
  if(!state.consent){showErr("err5","Consent is required before anyone contacts you. Your estimate is yours either way.");$("consentBtn").focus();return}
  $("err5").className="err";
  state.submitted=true;
  renderConfirmation();
  goStep(6);
});
function renderConfirmation(){
  var est=estimate(),n=nets(est,est.mid),s=scoreLead(est);
  var first=$("cname").value.trim().split(" ")[0]||"there";
  $("confirmH").textContent="Thanks, "+first+" — here’s what happens next";
  $("confirmLede").textContent="Prototype confirmation — nothing was sent or stored. In production this screen confirms receipt, sets the follow-up expectation ("+
    (s.grade==="Hot"?"within 5 minutes":s.grade==="Warm"?"within 1 business hour":"report within 1 business day")+
    ", by "+state.pref.toLowerCase()+"), and repeats your numbers so nothing feels like a bait-and-switch.";
  var cells=[
    ["Estimated value range",fmt(est.low)+" – "+fmt(est.high)],
    ["Net · instant offer",fmt(n.instant.net)],
    ["Net · list with agent",fmt(n.list.net)],
    ["Your lean",state.path==="instant"?"Instant offer":state.path==="list"?"List with agent":"Undecided — both open"],
    ["Timeline",state.timeline?TIMELINES[state.timeline].label:"—"],
    ["Follow-up","By "+state.pref.toLowerCase()+" · "+(s.grade==="Hot"?"≤ 5 min":s.grade==="Warm"?"≤ 1 business hour":"report ≤ 1 business day")]
  ];
  $("confirmSummary").innerHTML=cells.map(function(c){
    return '<div class="sum-cell"><span>'+c[0]+'</span><b>'+c[1]+'</b></div>';
  }).join("");
  var steps=state.path==="instant"?[
    ["Verify the home","A short walkthrough (virtual or in person) confirms condition — the step that turns the illustrative range into a firm cash offer."],
    ["Firm offer, in writing","You see the exact price, fee, and net before deciding. Declining costs nothing."],
    ["Pick your close date","14–30 days out, on your schedule. No showings, no repairs, no listing agreement."]
  ]:state.path==="list"?[
    ["Agent introduction","A local partner agent reviews your numbers with you and validates the list-price strategy against real comps."],
    ["Prep plan, priced","Only the prep that pays for itself — each item tied to expected return, nothing cosmetic by default."],
    ["List when ready","Your timeline leads. The instant-offer path stays open as a fallback until you sign a listing agreement."]
  ]:[
    ["Your full breakdown","Both paths, verified against real local comps, sent by "+state.pref.toLowerCase()+" — no obligation attached."],
    ["A short decision call (optional)","Walk the trade-off with a human if useful; skip it and decide from the report alone."],
    ["Either path stays open","Choosing later costs nothing. The estimate refreshes if the market moves."]
  ];
  $("nextSteps").innerHTML=steps.map(function(st,i){
    return '<li><span class="n">'+(i+1)+'</span><p><b>'+st[0]+'.</b> '+st[1]+'</p></li>';
  }).join("");
  $("confirmRef").textContent="Reference OP-"+Math.random().toString(36).slice(2,8).toUpperCase()+
    " · Illustrative estimate — not an offer or appraisal. A binding number requires verification.";
}
$("restartBtn").addEventListener("click",function(){
  state.submitted=false;state.path=null;state.timeline=null;state.reason=null;
  state.hasAgent=null;state.consent=false;state.maxStep=1;
  $("cname").value="";$("cemail").value="";$("cphone").value="";
  $("consentBtn").setAttribute("aria-pressed","false");$("consentBox").textContent="";
  buildControls();goStep(1);
});

/* ---------- agent view toggle ---------- */
function setView(agent){
  $("viewSeller").setAttribute("aria-pressed",agent?"false":"true");
  $("viewAgent").setAttribute("aria-pressed",agent?"true":"false");
  $("sellerNote").hidden=agent;
  $("agentPanel").hidden=!agent;
  if(agent)render();
}
$("viewSeller").addEventListener("click",function(){setView(false)});
$("viewAgent").addEventListener("click",function(){setView(true)});
$("copyCrm").addEventListener("click",function(){
  var text="OfferPath CRM handoff (prototype)\n"+($("crmDl").dataset.text||"");
  function done(){$("copyNote").textContent="Copied ✓";
    setTimeout(function(){$("copyNote").textContent=""},2600)}
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done,function(){fallback()});
  }else fallback();
  function fallback(){
    var ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);
    ta.select();try{document.execCommand("copy");done()}catch(e){}
    document.body.removeChild(ta);
  }
});

/* ---------- inputs ---------- */
["addr","zip","cname","cemail","cphone","mortgage"].forEach(function(id){
  $(id).addEventListener("input",render);
});
$("sqft").addEventListener("input",function(){state.sqft=parseInt(this.value,10);render()});
$("commission").addEventListener("input",render);
$("serviceFee").addEventListener("input",render);
$("holdMonths").addEventListener("input",render);

/* ---------- master render ---------- */
function render(){
  buildControls();
  $("sqftVal").textContent=state.sqft.toLocaleString()+" sq ft";
  $("commissionVal").textContent=$("commission").value+"%";
  $("serviceFeeVal").textContent=$("serviceFee").value+"%";
  var hm=parseInt($("holdMonths").value,10);
  $("holdVal").textContent=hm+" mo";
  var est=estimate();
  renderEstimate(est);
  var n=renderCompare(est);
  renderAgent(est,n);
}
renderAnalytics();
render();
})();
