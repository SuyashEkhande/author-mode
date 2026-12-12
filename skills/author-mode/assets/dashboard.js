const names = {
  Overview:"Overview", Read:"Manuscript", Resume:"Session recap", Blueprint:"Story map",
  "Characters and world":"Characters & world", "Author’s desk":"Author’s desk",
  Voice:"Voice notes", References:"Reference library", Publishing:"Publishing", Review:"Review queue"
};
const glyphs = {
  Overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Read:"M5 3h11l3 3v15H5z M8 9h8 M8 13h8 M8 17h5",
  Resume:"M4 11a8 8 0 1 1 2 7 M4 4v7h7 M12 8v5l3 2",
  Blueprint:"M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",
  "Characters and world":"M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M5 21v-2a7 7 0 0 1 14 0v2",
  "Author’s desk":"M4 20l2-6L16 4l4 4L10 18z M13 7l4 4",
  Voice:"M3 12h3l2-7 4 14 3-11 2 4h4", References:"M4 4h5v16H4z M12 5l5-1 3 16-5 1z",
  Publishing:"M12 15V3 M7 8l5-5 5 5 M4 14v6h16v-6", Review:"M4 5h16v14H4z M7 12l3 3 6-7",
  Notes:"M4 4h16v12l-5 4H4z M8 9h8 M8 13h5"
};
function icon(parent,key){
  const wrap=el("span",parent,undefined,"icon");
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.6","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"}))svg.setAttribute(k,v);
  const path=document.createElementNS(ns,"path");path.setAttribute("d",glyphs[key]||glyphs.Notes);
  svg.append(path);wrap.append(svg);
}
function link(parent,text,tab,cls){
  const a=el("a",parent,text,cls);a.href="#"+encodeURIComponent(tab);return a;
}
const sections=[
  ["WORKSPACE",["Overview","Read","Resume","Review"]],
  ["STORY DEVELOPMENT",["Blueprint","Characters and world","Author’s desk","Voice"]],
  ["PRODUCTION",(live?["References","Publishing"]:["References","Publishing","Exchange"])]
];
tabs.push("Review"); if(!live)tabs.push("Exchange"); names.Exchange="Agent exchange";
for(const [group,items] of sections){
  el("span",nav,group,"nav-caption");
  for(const tab of items){
    const a=link(nav,undefined,tab);a.dataset.tab=tab;icon(a,tab);el("span",a,names[tab]);
  }
}
const rail=document.querySelector("#rail"),menu=document.querySelector("#menu");
function closeMenu(){rail.classList.remove("open");menu.setAttribute("aria-expanded","false")}
menu.onclick=()=>menu.setAttribute("aria-expanded",String(rail.classList.toggle("open")));
nav.onclick=()=>closeMenu();
document.addEventListener("click",event=>{if(!rail.contains(event.target)&&!menu.contains(event.target))closeMenu()});
const format=new Intl.NumberFormat();
const sceneData=new Map(book.chapters.flatMap(c=>c.scenes.map(s=>[s.id,s])));
const wordCounts=book.chapters.map(c=>c.scenes.reduce((n,s)=>n+(s.text.trim().match(/\S+/gu)||[]).length,0));
const totalWords=wordCounts.reduce((a,b)=>a+b,0);
const approved=Array.from(sceneData.values()).filter(s=>s.release_digest===s.digest).length;
const questions=book.notes.filter(n=>n.state==="question");
const cited=book.notes.filter(n=>n.evidence.length);
const externalSources=[];
for(const n of book.notes){
  for(const raw of n.body.match(/https?:\/\/[^\s<>"’]+/g)||[]){
    try{const url=new URL(raw.replace(/[.,;)]+$/,""));
      if(!externalSources.some(s=>s.url===url.href&&s.note===n.id))externalSources.push({url:url.href,note:n.id});
    }catch{}
  }
}
function panel(parent,title,desc){
  const box=el("section",parent,undefined,"panel");
  const head=el("div",box,undefined,"panel-head"),copy=el("div",head);
  el("h2",copy,title);if(desc)el("p",copy,desc,"desc");return {box,head};
}
function metric(parent,label,value,detail,tab,glyph){
  const tile=link(parent,undefined,tab,"metric"),top=el("div",tile,undefined,"metric-top");
  icon(top,glyph);el("span",top,label);el("strong",tile,format.format(value));el("small",tile,detail);
}
function countRow(parent,label,count,tab,glyph){
  const a=link(parent,undefined,tab,"review-row");icon(a,glyph);el("span",a,label);el("strong",a,format.format(count));
}
let chartMode="words";
function chapterChart(parent){
  const {box,head}=panel(parent,"Manuscript profile","Chapter length in reading order");
  const scroll=el("div",box,undefined,"chart-scroll");
  function plot(){
    scroll.replaceChildren();
    if(!book.chapters.length){el("p",scroll,"Add a scene to see chapter lengths.","hint");return}
    const vals=chartMode==="words"?wordCounts:book.chapters.map(c=>c.scenes.length);
    const peak=vals.reduce((m,v)=>Math.max(m,v),1);
    const bars=el("div",scroll,undefined,"bars"),axis=el("div",scroll,undefined,"axis");
    for(const [i,v] of vals.entries()){
      const a=el("a",bars,undefined,"bar");a.href="#item/"+book.chapters[i].id;
      a.title=book.chapters[i].title+" · "+format.format(v)+" "+chartMode;a.setAttribute("aria-label",a.title);
      el("span",a,format.format(v));el("i",a).style.height=(v/peak*76)+"%";
      el("span",axis,String(i+1).padStart(2,"0"));
    }
    const width=Math.max(0,vals.length*33-6)+"px";bars.style.minWidth=width;axis.style.minWidth=width;
  }
  select(head,"Chart measure",[["words","Words"],["scenes","Scenes"]],chartMode,value=>{chartMode=value;plot()});plot();
}
const coverageGroups=["Characters and world","Blueprint","Voice","Resume","Author’s desk","Publishing"];
const coverage=new Map(coverageGroups.map(g=>[g,book.chapters.map(()=>[])]));
for(const n of cited){
  const cells=coverage.get(n.section);if(!cells)continue;
  const indices=new Set(n.evidence.map(e=>chapters.get(e.scene)));
  for(const i of indices)cells[i].push(n);
}
function heatmap(parent){
  const {box}=panel(parent,"Editorial coverage","Notes citing each chapter, grouped by editorial area. Select a count to inspect its sources.");
  if(!book.chapters.length){el("p",box,"Chapter citations will appear as you link notes to scenes.","hint");return}
  const scroll=el("div",box,undefined,"grid-scroll"),table=el("table",scroll,undefined,"heat");
  table.setAttribute("aria-label","Number of notes citing each chapter");
  const header=el("tr",el("thead",table));el("th",header,"Area / chapter");
  book.chapters.forEach((c,i)=>{const th=el("th",header,String(i+1).padStart(2,"0"));th.title=c.title;th.scope="col"});
  const tbody=el("tbody",table),detail=el("div",box);detail.setAttribute("aria-live","polite");
  for(const group of coverageGroups){
    const tr=el("tr",tbody);el("th",tr,names[group]).scope="row";
    coverage.get(group).forEach((notes,i)=>{
      const td=el("td",tr),b=button(td,notes.length?String(notes.length):"·",()=>{
        detail.replaceChildren();detail.className="drill";
        el("strong",detail,book.chapters[i].title+" · "+names[group]);const list=el("div",detail);
        for(const n of notes)jump(list,n.id);
      });
      b.className="cell";b.dataset.tone=String(Math.min(3,notes.length));b.disabled=!notes.length;
      b.title=names[group]+" · "+book.chapters[i].title+" · "+notes.length+" notes";b.setAttribute("aria-label",b.title);
    });
  }
}
function reviewList(parent){
  const {box}=panel(parent,"Continuity checks",book.warnings.length?"Source changes and reading-order issues to inspect.":"All registered source and reading-order checks are clear.");
  for(const w of book.warnings){
    const row=el("div",box,undefined,"note");el("p",row,w.message);const refs=el("div",row,undefined,"evidence-list");for(const id of w.targets)jump(refs,id);
  }
}
function overview(){
  const heading=el("div",view,undefined,"page-head"),group=el("div",heading);
  el("h1",group,"Manuscript overview");el("p",group,(book.title||"Untitled book")+(book.author?" · "+book.author:""));
  link(heading,book.chapters.length?"Open manuscript →":"Open author’s desk →",book.chapters.length?"Read":"Author’s desk","primary");
  if(!book.chapters.length){
    const {box}=panel(view,"Start your book","Bring a line, a memory, or a scene to your next writing session.");
    const prompt="Use Author Mode with this book folder. Interview me about what I already have, and keep my original wording.";
    el("p",box,prompt,"starter-prompt");
    const copy=button(box,"Copy starting prompt",async()=>{
      try{await navigator.clipboard.writeText(prompt);copy.textContent="Copied"}catch{
        const text=box.querySelector(".starter-prompt"),range=document.createRange();
        range.selectNodeContents(text);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        copy.textContent="Prompt selected for copying";
      }
    });
  }
  authorTools(view);
  const metrics=el("div",view,undefined,"metrics");
  metric(metrics,"Manuscript words",totalWords,format.format(book.chapters.length)+" chapters","Read","Read");
  metric(metrics,"Scenes",sceneData.size,approved+" approved for release","Blueprint","Blueprint");
  metric(metrics,"Editorial notes",book.notes.length,cited.length+" with scene evidence","References","Notes");
  metric(metrics,"Open questions",questions.length,"Editorial decisions to make","Review","Review");
  const pair=el("div",view,undefined,"pair");chapterChart(pair);
  const review=panel(pair,"Review queue","The decisions behind the next revision").box;
  countRow(review,"Continuity alerts",book.warnings.length,"Review","Resume");
  countRow(review,"Open questions",questions.length,"Review","Review");
  countRow(review,"Scenes awaiting approval",sceneData.size-approved,"Publishing","Publishing");
  heatmap(view);
  const work=el("div",view,undefined,"pair");
  targetCard(work);
  {
    const session=panel(work,"Session handoff","Most recent recap entries in project order").box;
    if(!book.notes.some(n=>n.section==="Resume"))el("p",session,"A saved recap will take you back to its source scenes.","hint");
    for(const n of book.notes.filter(n=>n.section==="Resume").slice(-2).reverse()){const a=jump(session,n.id);a.className="source"}
  }
  inventory(view);
}
function references(){
  const sources=panel(view,"External sources",externalSources.length+" source links in project notes").box;
  for(const s of externalSources){
    const row=el("div",sources,undefined,"note");const a=el("a",row,s.url,"source");a.href=s.url;a.target="_blank";a.rel="noopener noreferrer";
    el("small",row,"From ");jump(row,s.note);
  }
  const evidence=panel(view,"Scene evidence","Follow a note to the passage it cites.").box;
  if(!cited.length)el("p",evidence,"Link a note to a scene to build the reference index.","hint");
  for(const n of cited){
    const row=el("div",evidence,undefined,"note");jump(row,n.id);const refs=el("div",row,undefined,"evidence-list");
    for(const e of n.evidence){const a=jump(refs,e.scene);if(e.digest!==sceneData.get(e.scene).digest)a.append(" · revised")}
  }
}
function approvals(){
  const box=panel(view,"Manuscript approvals",approved+" of "+sceneData.size+" scenes approved for release").box;
  if(!sceneData.size)el("p",box,"Scenes and their release approvals appear here.","hint");
  for(const s of sceneData.values()){const row=el("div",box,undefined,"review-row");jump(row,s.id);el("strong",row,s.release_digest===s.digest?"Approved":"Awaiting approval")}
}
const search=document.querySelector("#search"),query=document.querySelector("#query"),results=document.querySelector("#results");
const searchIndex=[
  ...book.chapters.map(c=>({id:c.id,title:c.title,type:"Chapter",body:""})),
  ...Array.from(sceneData.values(),s=>({id:s.id,title:s.title,type:"Scene",body:s.text})),
  ...book.notes.map(n=>({id:n.id,title:n.title,type:names[n.section],body:n.body}))
];
function searchResults(){
  results.replaceChildren();const q=query.value.trim().toLocaleLowerCase();
  const matches=searchIndex.filter(r=>!q||(r.title+" "+r.body).toLocaleLowerCase().includes(q));
  for(const r of matches.slice(0,60)){const a=jump(results,r.id);a.className="result";el("small",a,r.type);a.onclick=()=>search.close()}
  if(!matches.length)el("p",results,"No matching passages or notes.","hint");
  if(matches.length>60)el("p",results,"Showing 60 matches. Type more to narrow your search.","hint");
}
function openSearch(){query.value="";searchResults();search.showModal();query.focus()}
document.querySelector("#find").onclick=openSearch;document.querySelector("#close-search").onclick=()=>search.close();
query.oninput=searchResults;
document.addEventListener("keydown",e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(!search.open)openSearch()}
  if(e.key==="Escape")closeMenu();
});

function targetCard(parent){
  const key="author-mode/word-target/"+location.pathname;
  let target=0;
  try{target=Number(localStorage.getItem(key))||0}catch{}
  const {box,head}=panel(parent,"Draft target","A word-count goal for this book on this device");
  const content=el("div",box);
  const edit=button(head,"Set target",form);
  function display(){
    content.replaceChildren();edit.textContent=target?"Edit target":"Set target";
    if(!target){el("p",content,"Choose a target to see how much of your planned draft is on the page.","desc");return}
    const pct=Math.min(100,Math.round(totalWords/target*100));
    const summary=el("div",content,undefined,"target-summary");el("strong",summary,pct+"%");
    el("span",summary,format.format(totalWords)+" / "+format.format(target)+" words");
    const bar=el("progress",content);bar.max=target;bar.value=Math.min(totalWords,target);bar.setAttribute("aria-label","Draft progress");
    el("p",content,totalWords>=target?"Target reached":format.format(target-totalWords)+" words remaining","desc");
  }
  function save(value){
    try{if(value)localStorage.setItem(key,String(value));else localStorage.removeItem(key)}catch{
      el("p",content,"Device storage is unavailable. Your manuscript is still readable.","hint");return;
    }
    target=value;display();
  }
  function form(){
    content.replaceChildren();const f=el("form",content,undefined,"goal-form");
    const label=el("label",f,"Target word count");const input=el("input",label);input.type="number";input.min="1";input.max="10000000";input.step="1";input.required=true;input.value=target||"";
    const apply=el("button",f,"Save");apply.type="submit";
    button(f,"Cancel",display).type="button";if(target)button(f,"Clear",()=>save(0)).type="button";
    f.onsubmit=e=>{e.preventDefault();if(f.reportValidity())save(input.valueAsNumber)};input.focus();
  }
  display();
}
function inventory(parent){
  const {box}=panel(parent,"Chapter index","Scene count and release approval by chapter");
  if(!book.chapters.length){el("p",box,"Your first chapter will appear here.","hint");return}
  const scroll=el("div",box,undefined,"grid-scroll"),table=el("table",scroll,undefined,"inventory");
  const head=el("tr",el("thead",table));for(const t of ["Chapter","Words","Scenes","Release approvals"])el("th",head,t);
  const body=el("tbody",table);
  book.chapters.forEach((c,i)=>{
    const tr=el("tr",body),name=el("td",tr);el("span",name,String(i+1).padStart(2,"0"),"idx");jump(name,c.id);
    el("td",tr,format.format(wordCounts[i]));el("td",tr,c.scenes.length);
    const done=c.scenes.filter(s=>s.release_digest===s.digest).length;el("td",tr,done+" / "+c.scenes.length);
  });
}
