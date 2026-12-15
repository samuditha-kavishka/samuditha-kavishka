// Contribution City. Run with Node 22+, GH_TOKEN and GITHUB_REPOSITORY_OWNER.
// Only dates and aggregate counts are used. No third-party data services.
import { writeFileSync } from 'node:fs';

const owner = process.env.GITHUB_REPOSITORY_OWNER || 'samuditha-kavishka';
const N = 42;
async function calendar() {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `query($login:String!) {user(login:$login) {contributionsCollection {
        contributionCalendar {weeks {contributionDays {date contributionCount}}}
      }}}`,
      variables: { login: owner }
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw Error('GraphQL HTTP ' + response.status);
  const result = await response.json();
  if (result.errors) throw Error(result.errors[0].message);
  return result.data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount]);
}

// GitHub's public calendar supplies the same counts if a token cannot query the user.
async function publicCalendar() {
  const res = await fetch('https://github.com/users/' + encodeURIComponent(owner) + '/contributions',
    { headers: {'Accept-Language':'en-US'}, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error('Calendar HTTP ' + res.status);
  const html = await res.text();
  const tips = new Map([...html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on/gi)]
    .map(m => [m[1], m[2]==='No' ? 0 : Number(m[2].replaceAll(',', ''))]));
  return [...html.matchAll(/<td\b[^>]*data-date="([\d-]+)"[^>]*>/g)]
    .map(m => [m[1],tips.get(m[0].match(/\bid="([^"]+)"/)?.[1])]);
}

function validate(entries) {
  const days = entries.sort(([a],[b]) => a.localeCompare(b)).slice(-N);
  if (days.length !== N || days.some(([date,n],i) =>
      !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isSafeInteger(n) || n < 0 ||
      (i && Date.parse(date)-Date.parse(days[i-1][0])!==86400000))) {
    throw Error('Incomplete contribution data. Keeping previous city.');
  }
  return days;
}

const days = await calendar().then(validate).catch(err => {
  console.warn(err.message, 'Trying public calendar');
  return publicCalendar().then(validate);
});
const sum = days.reduce((s,[,n]) => s+n,0);
const peak = Math.max(1,...days.map(([,n]) => n));
const dateLabel = i => new Date(days[i][0]).toLocaleDateString('en-GB',
  { day:'2-digit', month:'short', timeZone:'UTC' }).toUpperCase();
const period = dateLabel(0)+' – '+dateLabel(N-1);
const title = sum+' contributions over 42 days, '+period;
const desc = days.map(([d,n])=>d+' ('+n+')').join(', ');

// Deterministic skyline. The distant silhouettes are scenery. Each foreground
// lot is one date, with a log scale so very busy days still fit the frame.
let seed = 751;
const r = n => Math.floor((seed=seed*16807%2147483647)/2147483647*n);
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const rect = (x,y,w,h,fill,attr='') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${attr}/>`;
const path = (d,fill,attr='') => `<path d="${d}" fill="${fill}" ${attr}/>`;
const light = (x,y,size,color) => `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}"/>`;
const shine = (x,y,w,h) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="url(#halo)"/>`;
const baseline = 310;
const columns = days.map(([date,n],i) => {
  const x = 33+i*27;
  const h = n ? 30+Math.round(180*Math.log1p(n)/Math.log1p(peak)) : 13;
  const y = baseline-h;
  const lit = n > 0;
  const neon = lit ? '#ff4250' : '#752638';
  const windows = repeat(Math.floor((h-5)/8),j=>{
    const ly = y+6+j*8;
    if (i%3===1) return rect(x+2,ly,14,3,j%5?'#ba1c37':'#ff957e');
    return repeat(3,k=>rect(x+2+k*5,ly,3,4,r(4)?(r(3)?'#f63047':'#ffa893'):'#5c101e'));
  });
  const antenna = lit ? rect(x+4,y-9,9,7,'#140813')+rect(x+9,y-25,2,19,'#210818')+
    `<g class="pulse" style="animation-delay:-${i%4}s">`+shine(x+10,y-25,14,14)+light(x+10,y-25,2,'#ffdfcd')+'</g>' : '';
  return `<g><title>${date} · ${n} contributions</title>`+
    (lit?shine(x+9,y+32,42,120):'')+antenna+
    rect(x,y,18,h,lit?'url(#wall)':'#100815')+
    path(`M${x+18} ${y}l7 -4v${h+4}h-7Z`,'#0c0511')+
    path(`M${x} ${y}l7 -4h18l-7 4Z`,neon)+
    rect(x+17,y,1,h,neon)+rect(x+21,y+4,2,h-4,lit?'#9c152f':'#2f0b1e')+
    (lit?`<g class="windows" style="animation-delay:-${i%5}s">${windows}</g>`+
       rect(x+1,y,17,2,'#ffc0ab')+rect(x+1,y+Math.floor(h*.35),16,4,'#ff645a'):
       rect(x+3,y+4,10,2,'#571125'))+'</g>';
}).join('');

function horizon(level) {
  return repeat(68,i=>{
    const x=i*18-6, w=11+r(26), h=30+r(65)+Math.round(78*Math.abs(Math.cos(i*.106+level)));
    const y=baseline-h+level*28;
    const ink=level?'#1c0719':'#520d24';
    return rect(x,y,w,h,ink)+rect(x+3,y-9,7,9,ink)+rect(x+5,y-18,1,17,ink)+
      (r(3)?'':light(x+5,y-18,1.4,'#ff9b90'))+
      rect(x+2,y+6,w-5,h,'url(#grid)')+rect(x,y,2,h,'#dc1e3c','opacity=".4"');
  });
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 424" width="1200" height="424" role="img" aria-labelledby="title desc">
<title id="title">${title}</title>
<desc id="desc">Foreground buildings represent daily contributions from left to right. ${desc}</desc>
<defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#09050e"/><stop offset=".3" stop-color="#37081d"/><stop offset=".65" stop-color="#df1534"/><stop offset="1" stop-color="#38061a"/></linearGradient>
  <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffdac2"/><stop offset=".58" stop-color="#ff5546"/><stop offset="1" stop-color="#e10835"/></linearGradient>
  <linearGradient id="wall" x2=".8" y2=".5"><stop stop-color="#170515"/><stop offset="1" stop-color="#711029"/></linearGradient>
  <radialGradient id="halo"><stop stop-color="#ff473e"/><stop offset="1" stop-color="#ff0035" stop-opacity="0"/></radialGradient>
  <linearGradient id="beam"><stop stop-color="#ff0e32" stop-opacity="0"/><stop offset=".92" stop-color="#ff3042"/><stop offset="1" stop-color="#fff1db"/></linearGradient>
  <pattern id="grid" width="13" height="17" patternUnits="userSpaceOnUse"><path fill="#ff475d" opacity=".4" d="M0 0h3v2H0zM6 5h5v2H6zM0 10h2v3H0z"/></pattern>
  <clipPath id="frame"><rect width="1200" height="424" rx="19"/></clipPath>
  <clipPath id="disc"><circle cx="795" cy="178" r="96"/></clipPath>
  <clipPath id="city"><rect y="12" width="1200" height="300"/></clipPath>
  <style>
    text{font-family:Arial,Helvetica,sans-serif;fill:#fff6f3}
    .mono{font-family:monospace;font-size:17px;letter-spacing:1px;fill:#ffb1ac}
    @keyframes pulse{50%{opacity:.26}}
    @keyframes windows{30%,80%{opacity:.6}33%,86%{opacity:1}}
    @keyframes zoom{from{transform:translateX(-410px)}to{transform:translateX(1250px)}}
    @keyframes fall{to{transform:translate(-20px,132px)}}
    .pulse{animation:pulse 3.7s ease-in-out infinite}
    .windows{animation:windows 6.3s linear infinite}
    .jet{animation:zoom 7s linear infinite}
    .rain{animation:fall 1.2s linear infinite}
    @media(prefers-reduced-motion: reduce){*{animation:none!important}}
  </style>
</defs>
<g clip-path="url(#frame)">
${rect(0,0,1200,424,'url(#sky)')}
${shine(795,190,345,203)}
${repeat(115,()=>light(r(1200),r(198),r(2)+.5,'#ffa094'))}
${light(795,178,96,'url(#sun)')}
<g clip-path="url(#disc)">${repeat(10,i=>rect(690,150+13*i,213,1+i,'#ab0e31'))}</g>
<g clip-path="url(#city)">
<g opacity=".62">${horizon(0)}</g>
${horizon(1)}
<g opacity=".44">${shine(780,251,670,82)}</g>
<g class="jet" style="animation-duration:13s;animation-delay:-6s">${rect(0,109,98,2,'url(#beam)')}${shine(97,110,8,5)}</g>
${columns}
<g stroke="#ffc4be" opacity=".24">${repeat(2,j=>`<g class="rain" style="animation-duration:${1.3-j*.5}s">`+
  path(repeat(72,()=>`M${r(1220)} ${r(132)-150}l-2 13m-18 119l-2 13m-18 119l-2 13m-18 119l-2 13`),'none')+'</g>')}</g>
</g>
${rect(0,310,1200,114,'#09060f')}
${rect(0,311,1200,2,'#a92137')}
${repeat(42,i=>rect(i*27+38,318,14,2,days[i][1]?'#ff5f55':'#391223'))}
${rect(0,326,1200,1,'#761529')}
<g class="jet" style="animation-delay:-3s">${shine(304,313,198,14)}${rect(0,310,323,3,'url(#beam)')}</g>
<g transform="translate(1200 0) scale(-1 1)"><g class="jet" style="animation-duration:5s">${rect(0,325,245,2,'url(#beam)')}</g></g>
<g fill="#ffd6cb" font-size="16" text-anchor="middle">
${repeat(6,i=>`<text x="${126+i*189}" y="353" class="mono">${dateLabel(i*7)}</text>`)}
</g>
${repeat(7,i=>rect(32+i*189,330,1,23,'#732039'))}
<path d="M36 27l10 10-10 10m15 0h13" fill="none" stroke="#ff394e" stroke-width="4"/>
<text x="82" y="48" font-size="32" font-weight="bold">${sum} contribution${sum===1?'':'s'}</text>
<text x="1166" y="46" class="mono" text-anchor="end">${period}</text>
<text x="34" y="400" font-size="20" font-weight="bold">Contribution City</text>
<text x="1166" y="400" text-anchor="end" font-size="19">42 days · Taller towers mean more contributions</text>
</g>
</svg>`;
writeFileSync('city.svg',svg);
console.log(title);
