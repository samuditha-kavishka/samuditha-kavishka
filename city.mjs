// Animated contribution bonsai. Run with Node 22+, GH_TOKEN and GITHUB_REPOSITORY_OWNER.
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
  const days = entries.filter(([date])=>date <= new Date().toISOString().slice(0,10)).sort(([a],[b]) => a.localeCompare(b));
  if (days.length < N || days.some(([date,n],i) =>
      !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isSafeInteger(n) || n < 0 ||
      (i && Date.parse(date)-Date.parse(days[i-1][0])!==86400000))) {
    throw Error('Incomplete contribution data. Keeping previous artwork.');
  }
  const year = days.at(-1)[0].slice(0,4);
  if (!days.some(([d])=>d === year+'-01-01')) throw Error('Missing start of year');
  return days;
}

const history = await calendar().then(validate).catch(err => {
  console.warn(err.message, 'Trying public calendar');
  return publicCalendar().then(validate);
});

const year = Number(history.at(-1)[0].slice(0,4));
const dates = history.filter(([date]) => Number(date.slice(0,4)) === year);
const firstDay = new Date(Date.UTC(year, 0, 1)).getUTCDay();
const yearLength = (Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000;
const weeks = Math.ceil((firstDay+yearLength)/7);
const pitch=20, tile=15, gridWidth=(weeks-1)*pitch+tile;
const left=(1200-gridWidth)/2, top=548;
const grid=[], months=[], active=[];
for(const [index,[date,count]] of dates.entries()){
  const slot=index+firstDay;
  const x=left+Math.floor(slot/7)*pitch, y=top+slot%7*pitch;
  const fill=count===0?'#30121e':count===1?'#802039':count<=3?'#b42c43':count<=7?'#e64d58':'#ff9688';
  grid.push(`<g><title>${date} · ${count} contributions</title><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="3" fill="${fill}"/></g>`);
  if(count) active.push([x+tile/2,y+tile/2,date]);
  if(date.endsWith('-01')) months.push(`<text x="${x}" y="${top-13}">${new Date(date).toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})}</text>`);
}
let seed=1907;
function random(){seed=seed*16807%2147483647;return seed/2147483647;}
const curve=(d,color,width)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
const clusters=[
  [610,90,69,22,'M620 146Q648 119 610 90'],
  [532,128,92,24,'M610 186C599 161 556 163 532 128'],
  [698,157,108,29,'M610 189C640 177 667 193 698 157'],
  [445,198,100,23,'M624 245C570 248 494 247 445 198'],
  [741,244,117,29,'M641 278C668 259 704 280 741 244'],
  [488,282,84,21,'M618 321C569 329 522 315 488 282'],
];
function canopy([cx,cy,w,h],index){
  let twigs='', leaves='';
  for(let i=0;i<115;i++){
    const angle=random()*Math.PI*2, radius=Math.sqrt(random()), dx=w*radius*Math.cos(angle);
    const x=cx+dx, y=cy+h*radius*Math.sin(angle)-10*(1-Math.abs(dx)/w);
    if(i%3===0)twigs+=curve(`M${cx} ${cy+10} Q${cx+dx*.68} ${cy+18} ${x} ${y}`,'#723544',1.7);
    const color=['#501425','#852238','#af3040','#de4751','#f66461','#ff9684'][Math.min(5,Math.max(0,Math.floor(2.7+(cy-y)/h+random()*2-1)))];
    const length=7+random()*8;
    leaves+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round(dx/w*40-25+random()*65)})"><path d="M-${length} 1Q-3 -7 ${length} -3Q4 6 -${length} 1Z" fill="${color}"/></g>`;
  }
  return `<g class="canopy" style="transform-origin:${cx}px ${cy+14}px;animation-delay:-${index*.9}s">${twigs}${leaves}</g>`;
}
const roots='M567 399C571 362 620 361 635 312C653 262 594 247 603 203C610 171 644 148 632 117C650 148 624 177 620 201C614 237 677 253 659 315C645 363 615 372 640 398Q623 404 601 398Q585 407 567 399Z';
const pathsToJoints=[
 'Q594 239 609 188Q622 163 620 146','Q596 239 610 186',
 'Q597 238 610 189','Q637 255 624 245','Q648 286 641 278','Q625 344 618 321'
];
const destOrder=[3,2,5,0,4,1];
const sources=active.slice(-6);
const beat=6, duration=sources.length*beat;
function healing([x,y],i){
  const k=destOrder[i], [cx,cy,,,branch]=clusters[k];
  const route=`M${x} ${y} C${x} ${y-38} 587 477 597 409 C601 365 624 357 643 311 ${pathsToJoints[k]}${branch.slice(branch.search(/[CQ]/))}`;
  const timing=`begin="${i*beat}s" dur="${duration}s" repeatCount="indefinite"`;
  const times=seconds=>seconds.map(n=>(n/duration).toFixed(6)).join(';');
  const fade=(values,sec)=>`<animate attributeName="opacity" values="${values}" keyTimes="${times(sec)};1" ${timing}/>`;
  const leafFade=fade('0;0;1;1;0;0',[0,3.45,4.25,4.95,5.9]);
  return `<g class="motion"><rect x="${x-8.5}" y="${y-8.5}" width="17" height="17" rx="4" fill="#ffab91" opacity="0">${fade('0;.9;0;0',[0,.5,1.6])}</rect>
    <g opacity="0"><animateMotion path="${route}" keyPoints="0;0;1;1" keyTimes="0;${times([.32,3.95])};1" calcMode="spline" keySplines="0 0 1 1;.42 0 .27 1;0 0 1 1" ${timing}/>
    ${fade('0;0;1;1;0;0',[0,.3,.65,3.68,4.05])}<circle r="13" fill="url(#spark)"/><circle r="3" fill="#ffe1bb"/></g>
    <g transform="translate(${cx} ${cy})"><g opacity="0">${leafFade}<g transform="rotate(-18)"><animateTransform attributeName="transform" type="rotate" values="32;32;-22;-18;-18" keyTimes="0;${times([3.45,4.55,5.1])};1" ${timing}/>
    <g><animateTransform attributeName="transform" type="scale" values=".16 .05;.16 .05;1 1;1 1" keyTimes="0;${times([3.45,4.8])};1" calcMode="spline" keySplines="0 0 1 1;.2 .7 .2 1;0 0 1 1" ${timing}/>
    <path d="M0 0Q4-23 32-23Q27-1 0 0Z" fill="#ff9583"/>${curve('M1 0Q12-9 28-20','#ffcab0',1.4)}</g></g></g></g></g>`;
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="716" viewBox="0 0 1200 716" role="img" aria-labelledby="title desc">
<title id="title">Contribution</title><desc id="desc">Red squares show daily GitHub contributions for ${year}. Light travels from active days to the roots, then a leaf unfurls.</desc>
<defs>
<radialGradient id="night" cx=".51" cy=".32" r=".78"><stop stop-color="#361321"/><stop offset=".54" stop-color="#170a14"/><stop offset="1" stop-color="#0c080f"/></radialGradient>
<radialGradient id="spark"><stop stop-color="#ffbaa0"/><stop offset=".35" stop-color="#ff3855" stop-opacity=".8"/><stop offset="1" stop-color="#ff284c" stop-opacity="0"/></radialGradient>
<linearGradient id="wood"><stop stop-color="#512630"/><stop offset=".42" stop-color="#c97f77"/><stop offset=".6" stop-color="#84484d"/><stop offset="1" stop-color="#351a27"/></linearGradient>
<linearGradient id="pot" x2=".2" y2="1"><stop stop-color="#9a5260"/><stop offset=".18" stop-color="#4b2638"/><stop offset="1" stop-color="#1b111b"/></linearGradient>
<style>@keyframes sway{0%,100%{transform:rotate(-.55deg)}50%{transform:rotate(.8deg)}}.canopy{animation:sway 7s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.canopy{animation:none}.motion{display:none}}</style>
</defs><rect width="1200" height="716" rx="18" fill="url(#night)"/>
<text x="${left}" y="67" font-family="Arial,sans-serif" font-weight="700" font-size="37" fill="#fff3f1">Contribution</text>
<circle cx="620" cy="193" r="149" fill="#e9a5aa" opacity=".033"/><circle cx="620" cy="193" r="141" fill="none" stroke="#ffb3b3" opacity=".09"/>
<ellipse cx="600" cy="446" rx="174" ry="12" fill="#08060c"/>
${clusters.map(c=>curve(c[4],'url(#wood)',10)).join('')}
<path d="${roots}" fill="url(#wood)"/>
${curve('M580 395Q583 378 602 369C673 317 657 276 625 244','#cf817c',2)}
${clusters.map(canopy).join('')}
<path d="M497 398Q599 382 702 398L680 435Q605 453 519 435Z" fill="url(#pot)" stroke="#a25b67" stroke-width="2"/>
<ellipse cx="600" cy="398" rx="103" ry="11" fill="#a76268"/><ellipse cx="600" cy="397" rx="97" ry="7" fill="#301922"/>
${curve('M601 379Q597 394 563 397M604 377Q607 393 635 397','#a97066',5)}
<path d="M${left} 485H${1200-left}" stroke="#522332"/>
<g font-family="Arial,sans-serif" font-size="16" fill="#e1afba">${months.join('')}</g>${grid.join('')}${sources.map(healing).join('')}</svg>`;
writeFileSync('city.svg',svg);

