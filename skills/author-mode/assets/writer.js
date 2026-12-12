async function deskApi(path, body){
  const options={headers:{"X-Author-Mode":live.content},cache:"no-store"};
  if(body!==undefined){
    options.method="POST";
    options.headers["Content-Type"]="application/json";
    options.body=JSON.stringify(body);
  }
  let response;
  try{response=await fetch(path,options)}catch{throw new Error("The desk is offline. Reopen it to save or ask.")}
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"The desk could not finish. Try again.");
  return data;
}

function watchDesk(){
  document.querySelector("#folder-status").textContent="Book folder connected";
  async function refresh(){
    if(document.hidden||document.querySelector("dialog[open]"))return;
    try{
      const {version}=await deskApi("/api/version");
      if(version!==live.dataset.version&&!document.querySelector("dialog[open]"))location.reload();
    }catch{/* The open page stays readable if the local process stops. */}
  }
  window.addEventListener("focus",refresh);
  setInterval(refresh,4000);
}

function writeChapter(chapter){
  const modal=document.querySelector("#editor-dialog");
  const id=chapter?.id||newId("ch");
  const defaultTitle=chapter?.title||"Chapter "+(book.chapters.length+1);
  let savedTitle=chapter?.title, wrote=false, timer, poll;
  let dirty=false, sequence=0, saving=Promise.resolve(), closing=false;
  const scenes=[];
  modal.replaceChildren();
  modal.classList.add("writer");
  modal.setAttribute("aria-label","Write chapter");
  const header=el("header",modal,undefined,"writer-head");
  const title=el("input",header);
  title.setAttribute("aria-label","Chapter title");
  title.value=defaultTitle;
  const saveState=el("span",header,chapter?"Saved":"","save-state");
  saveState.setAttribute("role","status");
  const done=button(header,"Done",close);
  const body=el("div",modal,undefined,"writer-body");
  const draft=el("section",body,undefined,"writer-draft");
  const fields=el("div",draft);
  const margin=el("aside",body,undefined,"writer-margin");
  el("h2",margin,"Ask about a passage");
  const quote=el("blockquote",margin,"Select a passage in your chapter.","margin-quote");
  const question=field(margin,"Your question","",true);
  question.rows=2;question.maxLength=3000;
  const actions=el("div",margin,undefined,"ask-actions");
  let lastAgent="codex";
  try{lastAgent=localStorage.getItem("author-mode/last-agent")||lastAgent}catch{}
  const agent=select(actions,"Agent",[["codex","Codex"],["claude","Claude"]],lastAgent,()=>{});
  const ask=button(actions,"Ask",send);
  el("p",margin,"Ask sends the selected words and your question to this agent.","send-hint");
  const notice=el("p",margin,"","ask-notice");
  notice.setAttribute("role","status");
  const history=el("div",margin,undefined,"feedback-list");
  let selection=null, sending=false, visibleHistory="", lastRequest=null;
  const cards=new Map();
  function enableAsk(){ask.disabled=sending||!selection||!question.value.trim()}
  question.addEventListener("input",enableAsk);
  function selected(row){
    const {selectionStart:start,selectionEnd:end,value}=row.input;
    const passage=value.slice(start,end);
    selection=passage.trim()?{scene:row.id,start:Array.from(value.slice(0,start)).length,passage}:null;
    quote.textContent=selection?passage:"Select a passage in your chapter.";
    markPassage();
    enableAsk();
  }
  function markPassage(){
    for(const [card,note] of cards){
      const found=selection?.scene===note.scene&&locate(note);
      const active=found&&found.row.input.selectionStart<found.at+note.passage.length&&found.row.input.selectionEnd>found.at;
      card.classList.toggle("for-passage",Boolean(active));
    }
  }
  function addScene(scene,added=false){
    const row={id:scene?.id||newId("sc"),before:scene?.digest,original:scene?.text||""};
    row.name=scene?.title||(added?"Scene "+(scenes.length+1):"Opening scene");
    row.input=field(fields,row.name,row.original,true);
    row.input.className="chapter-prose";
    row.input.spellcheck=true;
    for(const event of ["select","keyup","pointerup","focus"])row.input.addEventListener(event,()=>selected(row));
    row.input.oninput=()=>{selected(row);changed()};
    const jumpToAsk=button(fields,"Ask about selection",()=>{question.focus();question.scrollIntoView({block:"center"})});
    jumpToAsk.className="mobile-ask";
    scenes.push(row);
    return row;
  }
  for(const s of chapter?.scenes||[])addScene(s);
  if(!scenes.length)addScene(null);
  button(draft,"Add scene",()=>{
    const name=window.prompt("Scene title","Scene "+(scenes.length+1));
    if(!name?.trim())return;
    const row=addScene({id:newId("sc"),title:name.trim()},true);row.input.focus();changed();
  });
  title.oninput=changed;
  const recovery=button(draft,"Keep a copy and reopen",()=>{
    const lines=[title.value,...scenes.flatMap(r=>[r.name,r.input.value])];
    const url=URL.createObjectURL(new Blob([lines.join("\n\n")],{type:"text/plain;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="chapter-draft.txt";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
    if(window.confirm("Keep the downloaded draft and reopen the saved chapter?")){
      dirty=false;location.reload();
    }
  });
  recovery.hidden=true;
  function changed(){
    dirty=true;sequence++;
    saveState.textContent="Saving…";
    clearTimeout(timer);
    timer=setTimeout(()=>save().catch(()=>{}),750);
  }
  let pendingSave=null;
  async function prepareSave(){
    if(!dirty)return;
    const revision=sequence, name=title.value.trim();
    const snapshots=scenes.map(row=>({row,text:row.input.value,label:row.name}));
    if(!name)throw new Error("Give the chapter a title to save.");
    const ops=[], hashes=await Promise.all(snapshots.map(s=>digest(s.text)));
    for(const [i,{row,text,label}] of snapshots.entries()){
      const hash=hashes[i];
      if(!savedTitle&&i===0)ops.push({type:"chapter",id,scene:row.id,title:name,text,digest:hash});
      else if(!row.before)ops.push({type:"scene",chapter:id,id:row.id,title:label,text,digest:hash});
      else if(text!==row.original)ops.push({type:"prose",id:row.id,before:row.before,text,digest:hash});
    }
    if(savedTitle&&savedTitle!==name)ops.push({type:"rename",id,before:savedTitle,title:name});
    return {batch:ops.length?envelope([{id:crypto.randomUUID(),time:Date.now(),ops}]):null,name,snapshots,hashes,revision};
  }
  async function flush(){
    while(dirty){
      if(!pendingSave)pendingSave=await prepareSave();
      const {batch,name,snapshots,hashes,revision}=pendingSave;
      if(batch){await deskApi("/api/save",batch);wrote=true}
      pendingSave=null;
      savedTitle=name;recovery.hidden=true;
      snapshots.forEach(({row,text},i)=>{
        row.before=hashes[i];row.original=text;
      });
      dirty=sequence!==revision;
      saveState.textContent=dirty?"Saving…":"Saved";
    }
  }
  function save(){
    clearTimeout(timer);
    saving=saving.catch(()=>{}).then(flush).catch(err=>{
      saveState.textContent="Unsaved";recovery.hidden=false;
      notice.textContent=err.message;
      throw err;
    });
    return saving;
  }
  async function close(){
    if(closing)return;
    closing=true;done.disabled=true;
    try{
      draft.inert=true;title.readOnly=true;
      await save();
      modal.close();
      if(wrote)focusRoute("item/"+id);
    }catch{/* Keep the author's draft open after a failed save. */}
    finally{draft.inert=false;title.readOnly=false;done.disabled=false;closing=false}
  }
  function locate(note){
    const row=scenes.find(s=>s.id===note.scene);
    if(!row)return null;
    const value=row.input.value;
    let at=Array.from(value).slice(0,note.start).join("").length;
    if(value.slice(at,at+note.passage.length)!==note.passage){
      at=value.indexOf(note.passage);
      if(at<0||at!==value.lastIndexOf(note.passage))return null;
    }
    return {row,at};
  }
  function showNote(note){
    const item=el("article",history,undefined,"feedback-card");
    cards.set(item,note);
    const by=el("div",item,undefined,"feedback-by");
    el("strong",by,note.agent==="codex"?"Codex":"Claude");
    const reveal=button(by,"Find passage",()=>{
      const found=locate(note);
      if(!found){notice.textContent="This passage has changed. Its earlier words are shown below.";return}
      found.row.input.focus();found.row.input.setSelectionRange(found.at,found.at+note.passage.length);
      selected(found.row);
    });
    reveal.type="button";
    el("blockquote",item,note.passage);
    el("h3",item,note.question);
    el("p",item,note.state==="waiting"?"Reading your passage…":note.reply,"feedback-answer");
    if(note.state==="error")button(item,"Try again",()=>{
      const found=locate(note);
      if(found){found.row.input.focus();found.row.input.setSelectionRange(found.at,found.at+note.passage.length);selected(found.row)}
      else {selection=null;quote.textContent="Select the revised passage."}
      question.value=note.question;agent.value=note.agent;enableAsk();question.focus();
    });
  }
  async function refresh(){
    clearTimeout(poll);
    if(!modal.open||!margin.isConnected)return;
    try{
      const notes=await deskApi("/api/feedback?chapter="+encodeURIComponent(id));
      if(!margin.isConnected||!modal.open)return;
      const key=JSON.stringify(notes);
      if(visibleHistory!==key){
        visibleHistory=key;history.replaceChildren();cards.clear();notes.forEach(showNote);markPassage();
      }
      if(notes.some(n=>n.state==="waiting"))poll=setTimeout(refresh,1100);
    }catch(err){notice.textContent=err.message;poll=setTimeout(refresh,5000)}
  }
  async function send(){
    if(sending||!selection||!question.value.trim())return;
    const details={...selection,agent:agent.value,question:question.value.trim(),chapter:id};
    const key=JSON.stringify(details);
    if(lastRequest?.key!==key)lastRequest={key,id:crypto.randomUUID()};
    const request={...details,id:lastRequest.id};
    try{localStorage.setItem("author-mode/last-agent",agent.value)}catch{}
    sending=true;enableAsk();notice.textContent="";
    try{
      await save();
      await deskApi("/api/ask",request);
      lastRequest=null;
      if(question.value.trim()===request.question)question.value="";
      await refresh();
    }catch(err){notice.textContent=err.message}
    finally{sending=false;enableAsk()}
  }
  const unload=e=>{if(dirty){e.preventDefault();e.returnValue=""}};
  window.addEventListener("beforeunload",unload);
  modal.oncancel=e=>{e.preventDefault();close()};
  modal.onclose=()=>{
    clearTimeout(poll);clearTimeout(timer);
    window.removeEventListener("beforeunload",unload);
    modal.classList.remove("writer");modal.removeAttribute("aria-label");
  };
  enableAsk();modal.showModal();scenes[0].input.focus();refresh();
}
