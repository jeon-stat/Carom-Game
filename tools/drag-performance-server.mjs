// Development-only profiling. No animation-clock/visibility overrides.
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),evidence=path.join(root,'review-evidence');
await mkdir(evidence,{recursive:true});
createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://localhost');
  if(req.method==='POST' && ['/__perf','/__record'].includes(url.pathname)) {
   const id=url.searchParams.get('id');if(!/^[a-z0-9-]+$/.test(id))throw Error('id');
   const chunks=[];for await(const c of req)chunks.push(c);
   await writeFile(path.join(evidence,id+(url.pathname==='/__perf'?'.json':'.webm')),Buffer.concat(chunks));
   res.end('saved');return;
  }
  const before=url.pathname.startsWith('/before/');
  const base=before?path.join(evidence,'drag-before'):root;
  let resource=before?url.pathname.slice('/before'.length):url.pathname;
  if(resource.endsWith('/'))resource+='index.html';
  const file=path.resolve(base,'.'+decodeURIComponent(resource));
  if(!file.startsWith(base+path.sep))throw Error('path');
  let data=await readFile(file);const ext=path.extname(file);
  if(ext==='.html')data=Buffer.from(data.toString().replace('</body>',
    '<script type="module" src="/tools/drag-capture.js"></script></body>'));
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'})[ext]||'application/octet-stream');
  res.end(data);
 }catch{res.writeHead(404);res.end();}
}).listen(8023,'127.0.0.1');
console.log('Native RAF profiling: http://127.0.0.1:8023/');
