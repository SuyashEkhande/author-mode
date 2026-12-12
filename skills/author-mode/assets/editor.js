// The browser keeps a private overlay until the agent acknowledges each batch.
const live = document.querySelector('meta[name="author-mode-local"]');
const embedded = JSON.parse(document.querySelector("#book-data").textContent);
const bookKey = "author-mode/v2/" + embedded.workspace_id + "/";
const batchPrefix = bookKey + "batch/";
let editorError = "", directory = null, importing = false;
let base = embedded;
if(!live)try {
  const cached = JSON.parse(localStorage.getItem(bookKey+"snapshot") || "null");
  if(cached && cached.workspace_id===embedded.workspace_id && cached.snapshot_at>base.snapshot_at)base=cached;
  for(const id of base.dashboard_receipts||[])localStorage.removeItem(batchPrefix+id);
} catch { editorError="This browser could not restore the saved workspace."; }

function pendingBatches(){
  if(live)return [];
  const received=new Set(base.dashboard_receipts||[]), items=[];
  let count;try{count=localStorage.length}catch{editorError="Browser storage is unavailable. Open this book in a browser with local storage enabled.";return []}
  for(let i=0;i<count;i++){
    const k=localStorage.key(i);
    if(k?.startsWith(batchPrefix)){
      const item=JSON.parse(localStorage.getItem(k));
      if(!received.has(item.id))items.push(item);
    }
  }
  return items.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
}
function applyBrowser(data,batch){
  const allScenes=data.chapters.flatMap(c=>c.scenes);
  const byId=new Map([...data.chapters,...allScenes,...data.notes].map(r=>[r.id,r]));
  const need=(ok,msg)=>{if(!ok)throw new Error(msg)};
  for(const op of batch.ops){
    if(op.type==="chapter"){
      need(!byId.has(op.id)&&!byId.has(op.scene),"Chapter identifier already in use.");
      const sc={id:op.scene,title:"Opening scene",file:"manuscript/"+op.scene+".txt",text:op.text,digest:op.digest};
      const c={id:op.id,title:op.title,scenes:[sc]};data.chapters.push(c);byId.set(c.id,c);byId.set(sc.id,sc);
    }else if(op.type==="scene"){
      const c=byId.get(op.chapter);need(c?.scenes&&!byId.has(op.id),"The selected chapter or scene changed.");
      const sc={id:op.id,title:op.title,file:"manuscript/"+op.id+".txt",text:op.text,digest:op.digest};
      c.scenes.push(sc);byId.set(sc.id,sc);
    }else if(op.type==="rename"||op.type==="prose"){
      const r=byId.get(op.id);need(r,"Edited record was removed.");
      if(op.type==="rename"){need(r.title===op.before,"The chapter title changed in the source files.");r.title=op.title}
      else{need(r.digest===op.before,"Both you and the agent changed “"+r.title+"”. Your version is retained in the handoff.");r.text=op.text;r.digest=op.digest}
    }else if(op.type==="record"){
      need(!byId.has(op.id),"Record already exists.");
      const r={id:op.id,title:op.title,body:op.body,kind:op.kind,section:({character:"Characters and world",thread:"Blueprint",request:"Author’s desk"})[op.kind],origin:"Author · dashboard",state:op.kind==="request"?"question":"intention",evidence:[]};
      data.notes.push(r);byId.set(r.id,r);
    }else if(op.type==="link"){
      need(byId.has(op.from)&&byId.has(op.to),"A linked record was removed.");
      need(op.label.trim(),"Name the relationship.");
      if(op.label==="must precede")need(byId.get(op.from).file&&byId.get(op.to).file,"An order constraint requires two scenes.");
      if(!data.links.some(l=>l.from===op.from&&l.to===op.to&&l.label===op.label))data.links.push({from:op.from,to:op.to,label:op.label});
    }
  }
}
function projectedBook(){
  let value=structuredClone(base);
  try{
    for(const b of pendingBatches()){const next=structuredClone(value);applyBrowser(next,b);value=next}
  }catch(err){editorError=err.message}
  const scenes=value.chapters.flatMap(c=>c.scenes), byId=new Map(scenes.map((s,i)=>[s.id,{s,i}]));
  value.warnings=(value.warnings||[]).filter(w=>!w.targets.length);
  for(const n of value.notes)for(const ref of n.evidence){
    if(byId.get(ref.scene)?.s.digest!==ref.digest)value.warnings.push({message:"Reread the cited scene for “"+n.title+"”.",targets:[ref.scene,n.id]});
  }
  for(const edge of value.links)if(edge.label==="must precede"&&byId.get(edge.from)?.i>=byId.get(edge.to)?.i)
    value.warnings.push({message:"Reading order contradicts the registered sequence.",targets:[edge.from,edge.to]});
  return value;
}
async function digest(prose){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(prose));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
const newId=prefix=>prefix+"-"+crypto.randomUUID();
function downloadDoc(name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function envelope(batches){return {format:"author-mode-edits/1",workspace:base.workspace_id,batches}}
async function sendToFolder(batches){
  if(!batches.length)return;
  const inbox=await directory.getDirectoryHandle(".author-mode-inbox",{create:true});
  for(const b of batches){
    const handle=await inbox.getFileHandle(b.time+"-"+b.id+".json",{create:true});
    const writer=await handle.createWritable();await writer.write(JSON.stringify(envelope([b])));await writer.close();
  }
}
function focusRoute(route){
  location.hash=route;location.reload();
}
async function commitOps(ops,route){
  if(!ops.length)throw new Error("There are no changes to save.");
  if(editorError)throw new Error(editorError+" Open Agent exchange to recover your changes.");
  const batch={id:crypto.randomUUID(),time:Date.now(),ops};
  const latest=projectedBook();if(editorError)throw new Error(editorError);
  applyBrowser(latest,batch);
  if(live){await deskApi("/api/save",envelope([batch]));focusRoute(route);return}
  localStorage.setItem(batchPrefix+batch.id,JSON.stringify(batch));
  if(directory){
    try{await sendToFolder([batch])}catch{sessionStorage.setItem(bookKey+"notice","Saved on this device. Reconnect your book folder in Agent exchange to send changes.")}
  }
  focusRoute(route);
}
function field(form,name,value="",multi=false){
  const label=el("label",form,name,"form-label");const input=el(multi?"textarea":"input",label);
  input.value=value;input.required=true;if(multi)input.rows=7;return input;
}
function newForm(title){
  const modal=document.querySelector("#editor-dialog");modal.replaceChildren();
  const form=el("form",modal,undefined,"editing-form");
  const header=el("div",form,undefined,"panel-head");el("h2",header,title);
  let dirty=false;
  form.oninput=()=>{dirty=true};
  const allowClose=()=>!dirty||window.confirm("Discard the unsaved changes in this editor?");
  const close=button(header,"Close",()=>{if(allowClose())modal.close()});close.type="button";
  modal.oncancel=e=>{if(!allowClose())e.preventDefault()};
  const unload=e=>{if(dirty&&modal.open){e.preventDefault();e.returnValue=""}};
  window.addEventListener("beforeunload",unload);
  modal.onclose=()=>window.removeEventListener("beforeunload",unload);
  const area=el("div",form,undefined,"editing-fields"),error=el("p",form,undefined,"form-error");
  error.setAttribute("role","alert");const save=el("button",form,"Save changes","primary");save.type="submit";
  modal.showModal();
  return {area,submit(handle){
    form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{dirty=false;await handle()}catch(err){dirty=true;error.textContent=err.message||String(err);save.disabled=false}};
  }};
}
function editChapter(c){
  if(live)return writeChapter(c);
  const f=newForm(c?"Edit chapter":"New chapter");
  const title=field(f.area,"Chapter title",c?.title||"");
  el("p",f.area,"Open your local writing desk to ask Codex or Claude about a passage.","desc");
  const original=c?.scenes||[];
  const inputs=(c?original:[{title:"Opening scene",text:""}]).map(s=>{
    const t=field(f.area,s.title,s.text,true);t.required=false;t.className="chapter-prose";return t;
  });
  const additions=[];
  if(c){
    const add=button(f.area,"Add scene",()=>{
      const title=field(f.area,"New scene title"),prose=field(f.area,"New scene prose","",true);
      prose.required=false;prose.className="chapter-prose";additions.push({title,prose});
    });add.type="button";
  }
  f.submit(async()=>{
    if(!title.value.trim())throw new Error("Enter a chapter title.");
    const ops=[];
    if(!c){
      const id=newId("ch"),scene=newId("sc"),prose=inputs[0].value;
      await commitOps([{type:"chapter",id,scene,title:title.value,text:prose,digest:await digest(prose)}],"item/"+id);return;
    }
    if(c.title!==title.value)ops.push({type:"rename",id:c.id,before:c.title,title:title.value});
    for(const [i,t] of inputs.entries()){
      const s=original[i];if(t.value!==s.text)ops.push({type:"prose",id:s.id,before:s.digest,text:t.value,digest:await digest(t.value)});
    }
    for(const {title,prose} of additions){
      if(!title.value.trim())throw new Error("Enter a scene title.");
      ops.push({type:"scene",chapter:c.id,id:newId("sc"),title:title.value,text:prose.value,digest:await digest(prose.value)});
    }
    await commitOps(ops,"item/"+c.id);
  });
}
function recordForm(kind){
  const f=newForm(kind==="character"?"Add character":"Add plot thread");
  const title=field(f.area,kind==="character"?"Character name":"Thread title");
  const body=field(f.area,kind==="character"?"Character notes":"What is the thread?", "",true);
  el("label",f.area,"Connect to","form-label");
  const dest=select(f.area,"Connect to",[["","Choose later"],...labels],"",()=>{});
  const relation=field(f.area,"Relationship",kind==="character"?"appears in":"develops in");
  f.submit(async()=>{
    const id=newId(kind);
    const ops=[{type:"record",kind,id,title:title.value.trim(),body:body.value.trim()}];
    if(!ops[0].title||!ops[0].body)throw new Error("Give the record a name and a description.");
    if(dest.value)ops.push({type:"link",from:id,to:dest.value,label:relation.value.trim()});
    await commitOps(ops,"map/"+id);
  });
}
function linkForm(){
  const f=newForm("Connect story records"),opts=[...labels];
  el("label",f.area,"From","form-label");const from=select(f.area,"From",opts,filter||opts[0][0],()=>{});
  const label=field(f.area,"Relationship","connects to");
  el("label",f.area,"To","form-label");const to=select(f.area,"To",opts,(opts.find(([id])=>id!==from.value)||opts[0])[0],()=>{});
  f.submit(async()=>{
    if(from.value===to.value||!label.value.trim())throw new Error("Choose two distinct records and name their relationship.");
    if(book.links.some(l=>l.from===from.value&&l.to===to.value&&l.label===label.value.trim()))throw new Error("This connection already exists.");
    if(label.value.trim()==="must precede"&&(!sceneData.has(from.value)||!sceneData.has(to.value)))throw new Error("Reading order requires two scenes.");
    await commitOps([{type:"link",from:from.value,to:to.value,label:label.value.trim()}],"map/"+from.value);
  });
}
function agentRequest(){
  const f=newForm("Question for your agent");
  const subject=field(f.area,"Subject"),body=field(f.area,"What should Codex or Claude help you with?","",true);
  const dest=select(f.area,"Related scene or record",[["","No specific scene"],...labels],"",()=>{});
  f.submit(async()=>{
    const id=newId("request"),ops=[{type:"record",kind:"request",id,title:subject.value.trim(),body:body.value.trim()}];
    if(!ops[0].title||!ops[0].body)throw new Error("Enter a subject and a question.");
    if(dest.value)ops.push({type:"link",from:id,to:dest.value,label:"asks about"});
    await commitOps(ops,"Exchange");
  });
}
function authorTools(parent){
  const row=el("div",parent,undefined,"author-tools");
  button(row,"New chapter",()=>editChapter(null));button(row,"Add character",()=>recordForm("character"));
  button(row,"Add plot thread",()=>recordForm("thread"));
  if(labels.size>1)button(row,"Connect records",linkForm);
  if(!live)link(row,"Agent exchange →","Exchange");
}
async function importSnapshot(snapshot){
  if(snapshot.workspace_id!==embedded.workspace_id||!Number.isFinite(snapshot.snapshot_at)||!Array.isArray(snapshot.chapters)||!Array.isArray(snapshot.notes)||!Array.isArray(snapshot.links)||snapshot.version!==1)throw new Error("Choose a snapshot rendered from this book folder.");
  if(snapshot.snapshot_at<=base.snapshot_at)return false;
  localStorage.setItem(bookKey+"snapshot",JSON.stringify(snapshot));
  for(const id of snapshot.dashboard_receipts||[])localStorage.removeItem(batchPrefix+id);
  return true;
}
function handleStore(action,value){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open("author-mode-folders",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("handles");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction("handles",action==="get"?"readonly":"readwrite");
      const store=tx.objectStore("handles"),request=action==="get"?store.get(bookKey):store.put(value,bookKey);
      tx.oncomplete=()=>{db.close();resolve(request.result)};tx.onerror=()=>{db.close();reject(tx.error)};
    };
  });
}
async function folderSnapshot(handle){
  const file=await (await handle.getFileHandle("author-mode.snapshot.json")).getFile();
  const snapshot=JSON.parse(await file.text());
  if(snapshot.workspace_id!==embedded.workspace_id)throw new Error("This folder belongs to a different book. Open its book.html to work on it.");
  return snapshot;
}
async function refreshFolder(){
  if(!directory||importing||document.querySelector("dialog[open]"))return;
  importing=true;
  try{
    const snapshot=await folderSnapshot(directory);
    if(await importSnapshot(snapshot)){location.reload();return}
    await flushMissing();
  }catch(err){directory=null;document.querySelector("#folder-status").textContent="Folder disconnected · open Agent exchange";}finally{importing=false}
}
const delivered=new Set();
async function flushMissing(){
  const unsent=pendingBatches().filter(b=>!delivered.has(b.id));
  await sendToFolder(unsent);for(const b of unsent)delivered.add(b.id);
}
async function restoreFolder(){
  if(!window.showDirectoryPicker)return;
  try{
    const h=await handleStore("get");
    if(h&&await h.queryPermission({mode:"readwrite"})==="granted"){
      directory=h;document.querySelector("#folder-status").textContent="Book folder connected";
      await refreshFolder();
    }
  }catch{}
}
function exchangeView(){
  const batches=pendingBatches(),box=panel(view,"Author → agent → workspace","Saved edits stay on this device until the agent merges them into your book files.").box;
  let notice="";try{notice=sessionStorage.getItem(bookKey+"notice")||"";sessionStorage.removeItem(bookKey+"notice")}catch{}
  const status=el("p",box,editorError||notice||batches.length+" edit batches awaiting agent merge.","exchange-status");
  status.setAttribute("role","status");
  const tools=el("div",box,undefined,"author-tools");
  if(window.showDirectoryPicker)button(tools,directory?"Reconnect book folder":"Connect book folder",async()=>{
    try{
      const h=await window.showDirectoryPicker({mode:"readwrite"});
      const snapshot=await folderSnapshot(h);directory=h;
      try{await handleStore("put",h)}catch{}
      await flushMissing();if(await importSnapshot(snapshot)){location.reload();return}
      status.textContent="Folder connected. Ask your agent to sync this book. Incoming snapshots refresh automatically.";
      document.querySelector("#folder-status").textContent="Book folder connected";
    }catch(err){if(err.name!=="AbortError")status.textContent=err.message}
  });
  const exp=button(tools,"Download edits",()=>downloadDoc("author-mode-edits.json",envelope(batches)));exp.disabled=!batches.length;
  const pick=el("input",tools);pick.type="file";pick.accept=".json";pick.hidden=true;
  button(tools,"Load agent snapshot",()=>pick.click());
  pick.onchange=async()=>{try{const s=JSON.parse(await pick.files[0].text());if(await importSnapshot(s))location.reload();else status.textContent="You already have this snapshot."}catch(err){status.textContent=err.message}};
  button(tools,"Prepare agent question",agentRequest);
  for(const n of book.notes.filter(n=>n.kind==="request"&&n.state==="question")){
    const row=el("div",box,undefined,"note");jump(row,n.id);el("p",row,n.body);
  }
  const instructions=panel(view,"Continue in Codex or Claude","Use an agent session open in this book’s folder.").box;
  const prompt="Use Author Mode. Sync my dashboard edits into this book, reread the changed scenes and story links, and rebuild the workspace. Review my queued questions and linked passages with me before changing the story.";
  el("p",instructions,prompt,"starter-prompt");button(instructions,"Copy agent prompt",async()=>{
    try{await navigator.clipboard.writeText(prompt);status.textContent="Agent prompt copied."}catch{status.textContent="Select the prompt above and copy it into your agent."}
  });
  el("p",instructions,"With a linked folder, the agent reads the inbox and this tab picks up its next render. Otherwise give the downloaded edits JSON to your agent, then load the returned author-mode.snapshot.json.","desc");
  if(batches.length){
    const history=panel(view,"Pending edits").box;
    for(const b of batches){const item=el("details",history,undefined,"chapter-details");el("summary",item,new Date(b.time).toLocaleString()+" · "+b.ops.map(o=>o.type).join(", "));el("pre",item,JSON.stringify(b.ops,null,2))}
  }
}
