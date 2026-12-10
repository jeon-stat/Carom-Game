// Save the visible profiler result only, to the local development server.
let previous='';
new MutationObserver(()=>{
 const text=document.getElementById('perf-results')?.textContent;
 if(!text || text===previous)return;
 try {
  const result=JSON.parse(text),id=new URLSearchParams(location.search).get('run')||'drag-review';
  previous=text;
  fetch('/__perf?id='+id,{method:'POST',body:JSON.stringify(result,null,2)});
 }catch{}
}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});

if(new URLSearchParams(location.search).has("record"))import("/tools/review-record.js");
