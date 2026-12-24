// Can a page on another origin tell a camera's "ok" from its "refused"? Stand-in only.
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const camera = createServer((q, a) => {
  const cmd = new URL(q.url, 'http://x').searchParams
  if (cmd.get('cmd') === 'snapPicture2' && cmd.get('pwd') === 'right') return a.writeHead(200, { 'content-type': 'image/png' }).end(png)
  const ok = cmd.get('pwd') === 'right'
  a.writeHead(200, { 'content-type': 'text/xml' }).end(`<CGI_Result><result>${ok ? 0 : -2}</result></CGI_Result>`)
}).listen(18088, '127.0.0.1')
const page = `<pre id=o></pre><script>
const url=(cmd,pwd)=>'http://127.0.0.1:18088/cgi-bin/CGIProxy.fcgi?cmd='+cmd+'&usr=admin&pwd='+pwd+'&t='+Math.random()
const el=(tag,at,u)=>new Promise(d=>{const e=document.createElement(tag);e.onload=()=>d('load');e.onerror=()=>d('error');e[at]=u;if(tag=='link')e.rel='stylesheet';document.body.append(e)})
const nocors=u=>fetch(u,{mode:'no-cors'}).then(async r=>r.type+' status='+r.status+' body='+JSON.stringify(await r.text()),e=>'rejected')
const cors=u=>fetch(u).then(()=>'read',()=>'blocked')
;(async()=>{const out=[]
for(const [n,f] of [['fetch',cors],['fetch no-cors',nocors],['img',u=>el('img','src',u)],['script',u=>el('script','src',u)],['link',u=>el('link','href',u)],['iframe',u=>el('iframe','src',u)]])
 for(const cmd of ['getFtpConfig','snapPicture2']) out.push(n.padEnd(14)+cmd.padEnd(14)+' right password: '+(await f(url(cmd,'right'))).padEnd(34)+' wrong password: '+await f(url(cmd,'wrong')))
o.textContent=out.join('\\n');document.title='done'})()</script>`
const site = createServer((q, a) => a.writeHead(200, { 'content-type': 'text/html' }).end(page)).listen(18080, '127.0.0.1')
import { spawn } from 'node:child_process'
const c = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--no-proxy-server', '--user-data-dir=' + process.cwd() + '/prof', '--timeout=8000', '--virtual-time-budget=6000', '--dump-dom', 'http://127.0.0.1:18080/'])
let s = ''; c.stdout.on('data', d => s += d); c.stderr.on('data', () => {})
c.on('close', () => { console.log(s.match(/<pre[^>]*>([^]*?)<\/pre>/)?.[1] ?? s.slice(0, 500)); camera.close(); site.close(); process.exit() })
