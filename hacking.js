// The Hacking deck: a casino chip that opens, and playing cards, one for each subject. A card shows a
// card sharp's tool that works like its subject. Our own drawing.
// A quiz takes a card with `deck: '<key>'` in its site.js; until then the card lies face down.
// build.js writes the cards to dist/cards/hacking/. No style attributes: the security header blocks them.

import { cardHtml, deck } from './public/deck.js';

export { deck };

const S = { spade: 'M0-46C18-28 46-10 46 14C46 29 35 37 24 37C15 37 8 33 4 27C5 36 9 43 16 48L-16 48C-9 43-5 36-4 27C-8 33-15 37-24 37C-35 37-46 29-46 14C-46-10-18-28 0-46Z' };
const F = 'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif"';
const text = (x, y, s, t, fill = '#17150f', more = '') => `<text x="${x}" y="${y}" font-size="${s}" font-weight="800" text-anchor="middle" fill="${fill}" ${F} ${more}>${t}</text>`;
const ink='#17150f',ivory='#fbf7ec',red='#a3142a',dred='#6e0d1c',brass='#c99a2e',lb='#ecd07a',db='#86641a',grey='#b9b4a6';
const spade=(x,y,s,f=ink)=>`<path d="${S.spade}" transform="translate(${x} ${y}) scale(${s/100})" fill="${f}"/>`;
const heart='M0 42C-18 26-46 8-46-16C-46-32-34-42-22-42C-12-42-4-36 0-27C4-36 12-42 22-42C34-42 46-32 46-16C46 8 18 26 0 42Z';
const hp=(x,y,s,f=red)=>`<path d="${heart}" transform="translate(${x} ${y}) scale(${s/100})" fill="${f}"/>`;
const DEFS=`<defs><radialGradient id="gl" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".6" stop-color="#8fb0d0" stop-opacity=".25"/><stop offset="1" stop-color="#3a4d7a" stop-opacity=".75"/></radialGradient><linearGradient id="br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".45" stop-color="${brass}"/><stop offset="1" stop-color="#6f5214"/></linearGradient>
<linearGradient id="bk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a463b"/><stop offset="1" stop-color="#0c0b08"/></linearGradient>
<linearGradient id="rd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d23a4e"/><stop offset="1" stop-color="#6e0d1c"/></linearGradient></defs>`;
const shadow=(x,y,rx,ry=12)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#000" opacity=".14"/>`;
// a small playing card lying somewhere, with a soft shadow instead of an outline
const pc=(x,y,w,h,turn,inner,face=ivory)=>`<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="${-w/2+5}" y="${-h/2+7}" width="${w}" height="${h}" rx="10" fill="#000" opacity=".18"/><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="10" fill="${face}"/><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="10" fill="none" stroke="#d9d0b6" stroke-width="2"/>${inner}</g>`;
const back=(w,h)=>{let o=`<rect x="${-w/2+9}" y="${-h/2+9}" width="${w-18}" height="${h-18}" rx="6" fill="${red}"/>`;for(let y=-h/2+30;y<h/2-18;y+=28)for(let x=-w/2+30;x<w/2-18;x+=28)o+=`<path d="M${x} ${y-10}L${x+10} ${y}L${x} ${y+10}L${x-10} ${y}Z" fill="${ivory}" opacity=".55"/>`;return o};
const chip=(x,y,r,c,inner='')=>`<g transform="translate(${x} ${y}) scale(${r/100})"><circle r="98" fill="${c}"/><circle r="85" fill="none" stroke="${ivory}" stroke-width="26" stroke-dasharray="30 36.76" stroke-dashoffset="15"/><circle r="70" fill="${c}"/><circle r="59" fill="${ivory}"/>${inner}</g>`;

const recon=()=>`${shadow(-20,124,110)}${pc(-34,-6,170,240,-10,back(170,240))}<g transform="translate(40 26)"><path d="M56 56L108 108" stroke="url(#bk)" stroke-width="30" stroke-linecap="round"/><path d="M46 46L66 66" stroke="${brass}" stroke-width="32"/>
<clipPath id="lens"><circle r="72"/></clipPath><g clip-path="url(#lens)"><rect x="-80" y="-80" width="160" height="160" fill="url(#rd)"/><path d="M0-58L58 0L0 58L-58 0Z" fill="${ivory}" opacity=".75"/><circle r="15" fill="${red}"/><circle cx="30" cy="-30" r="13" fill="url(#br)"/></g>
<circle r="77" fill="none" stroke="url(#br)" stroke-width="14"/><path d="M-54-26Q-40-54-10-59" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/></g>`;
const web=()=>`${shadow(0,128,112)}<g transform="scale(1.3)">${chip(0,0,100,red,'')}<circle r="59" fill="#8d8a80"/><circle r="44" fill="none" stroke="#716e66" stroke-width="4"/><circle r="10" fill="#716e66"/>
<path d="M-59 0A59 59 0 0 1 30-51C14-34 26-16 8-2C-10 12-6 38-22 55A59 59 0 0 1-59 0Z" fill="${ivory}"/>${text(-24,6,34,'$100',ink,'transform="rotate(-8 -24 6)"')}
<g><path d="M36-43C20-26 32-8 14 6C-4 20 0 44-14 61C14 52 16 30 36 22C58 12 50-18 72-30Z" fill="#000" opacity=".25"/><path d="M30-51C14-34 26-16 8-2C-10 12-6 38-22 55C8 46 10 22 30 14C52 4 44-26 66-38Z" fill="#fffdf6"/></g></g>`;
const network=()=>`${pc(0,-62,148,176,8,text(-48,-42,40,'K',red)+hp(4,8,88))}${shadow(0,132,96)}<ellipse cy="86" rx="74" ry="46" fill="none" stroke="url(#br)" stroke-width="22"/>
<ellipse cy="36" rx="104" ry="62" fill="url(#br)"/><ellipse cy="32" rx="90" ry="50" fill="#b9d3df"/><clipPath id="mir"><ellipse cy="32" rx="90" ry="50"/></clipPath><g clip-path="url(#mir)"><g transform="translate(4 40) scale(1 -.62) rotate(8)">${hp(0,0,92,'#b0354a')}${text(-56,-26,40,'K','#b0354a')}</g><path d="M-96 20L-10-30H26L-80 46Z" fill="#fff" opacity=".55"/></g>`;
const keyShape=(f)=>`<circle cy="-66" r="34" fill="none" stroke="${f}" stroke-width="20"/><path d="M-10-36H10V74L0 88L-10 74Z" fill="${f}"/><path d="M8 34H38V48H26V56H40V70H8Z" fill="${f}"/>`;
const identity=()=>`${shadow(0,128,130)}<g transform="translate(-52 8) rotate(-7)"><path d="M-68-104C-30-128 44-122 66-98C88-62 74-20 82 20C92 70 78 118 40 124C4 130-42 132-68 108C-94 78-76 36-80-6C-84-50-94-86-68-104Z" fill="url(#rd)"/><g transform="translate(3 4)" opacity=".55">${keyShape('#e58796')}</g>${keyShape('#54071a')}</g>
<g transform="translate(70 2) rotate(11)"><g transform="translate(8 9)" opacity=".3">${keyShape('#000')}</g>${keyShape('url(#br)')}<path d="M-4-26V66" stroke="#fff" stroke-width="3" opacity=".6"/></g>`;
const escalation=()=>`${pc(86,-10,116,164,78,text(-34,-44,38,'A')+spade(-34,-22,28)+spade(6,14,62))}
<path d="M-232-66C-170-72-110-56-42-58V52C-108 60-164 46-232 62Z" fill="url(#bk)"/><path d="M-200-24C-150-8-112-34-66-22C-108-22-148 8-200-24Z" fill="#000" opacity=".5"/><path d="M-232-52C-170-58-112-42-52-46" stroke="#6d6a62" stroke-width="5" fill="none" opacity=".7"/>
<path d="M-48-52L8-48Q18-4 8 44L-48 48Z" fill="${ivory}"/><path d="M-48-52L8-48Q18-4 8 44L-48 48Z" fill="none" stroke="#c9bd9b" stroke-width="3"/><circle cx="-18" cy="20" r="18" fill="url(#br)"/><circle cx="-18" cy="20" r="7" fill="${db}"/>`;
const social=()=>`${shadow(0,134,80)}<path d="M-118-92H118L8 30V112L62 130H-62L-8 112V30Z" fill="#cfe0e4" opacity=".75"/><path d="M-96-66H96L0 40Z" fill="#dcc96a" opacity=".85"/><path d="M-118-92H118" stroke="#f4fbfd" stroke-width="8" stroke-linecap="round"/><path d="M-92-74L-20 6" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/>
<path d="M-6-24L84-132" stroke="url(#br)" stroke-width="8" stroke-linecap="round"/><g transform="translate(-14-16) rotate(40)"><ellipse rx="38" ry="48" fill="#6f7f2c"/><ellipse cx="-8" cy="-12" rx="16" ry="20" fill="#94a545"/><circle cy="-8" r="25" fill="url(#bk)"/><path d="M-19-18H19M-24-8H24M-19 2H19M-10-30V14M4-32V16M16-26V8" stroke="${grey}" stroke-width="2.5"/></g>`;
const cloud=()=>`${shadow(0,132,140)}<path d="M-120-18L-100-128H100L120-18Z" fill="url(#bk)"/><path d="M-104-28L-88-114H88L104-28Z" fill="url(#rd)"/><path d="M-136-18H136V34H-136Z" fill="#3a362c"/><path d="M-120-18H120L104 8H-104Z" fill="${red}"/>
<g transform="translate(0 8) rotate(-4)"><path d="M-112 0H112L124 30H-100Z" fill="#c24557"/></g><path d="M-136 34H136V124H-136Z" fill="url(#bk)"/><rect x="-112" y="50" width="224" height="56" rx="6" fill="#000"/>${pc(-54,78,90,42,-4,spade(0,0,28))}${pc(30,80,90,42,5,hp(0,0,28))}<rect x="-30" y="-140" width="60" height="16" rx="8" fill="url(#br)"/><rect x="-100" y="34" width="26" height="12" fill="${brass}"/><rect x="74" y="34" width="26" height="12" fill="${brass}"/>`;
const detect=()=>`<path d="M-150-118H150V-90H-150Z" fill="#c8c1ab"/><ellipse cy="-90" rx="126" ry="24" fill="url(#br)"/><path d="M-104-88A104 104 0 0 0 104-88Z" fill="url(#bk)"/><circle cy="-44" r="34" fill="#000"/><circle cy="-44" r="34" fill="none" stroke="#6d6a62" stroke-width="5"/><circle cy="-44" r="14" fill="url(#rd)"/><circle cx="-7" cy="-52" r="6" fill="#fff"/><path d="M-82-66Q-74-20-34 2" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".45"/>
<path d="M-26 10L-92 120H92L26 10Z" fill="${lb}" opacity=".28"/>${shadow(0,130,90)}${pc(-22,104,62,40,-8,spade(0,0,26))}${pc(30,106,62,40,10,hp(0,0,26))}`;
const malware=()=>`${shadow(0,128,120)}<path d="M-104-60L-52-118H120L72-60Z" fill="#e4f3f8"/><path d="M72-60L120-118V66L72 124Z" fill="#8fb9cc"/><rect x="-104" y="-60" width="176" height="184" fill="#bfe0ec"/>
<g opacity=".9">${pc(-16,32,104,146,-9,text(-30,-36,34,'A',red)+hp(4,12,58))}</g><rect x="-104" y="-60" width="176" height="184" fill="#cfeaf5" opacity=".45"/><path d="M-90-46H-24L-90 40Z" fill="#fff" opacity=".7"/><path d="M26 124L72 60V124Z" fill="#fff" opacity=".35"/><path d="M-104-60H72L120-118M72-60V124" stroke="#fff" stroke-width="5" fill="none"/><path d="M-60 124q8 24 16 0M30 124q6 16 12 0" fill="#bfe0ec"/>`;
const supply=()=>`${shadow(0,134,100)}<g transform="rotate(-6)"><path d="M62-108L96-128V96L62 124Z" fill="${dred}"/><path d="M-82-108L-48-128H96L62-108Z" fill="#c24557"/><rect x="-82" y="-108" width="144" height="232" fill="url(#rd)"/><rect x="-66" y="-92" width="112" height="200" rx="8" fill="none" stroke="${lb}" stroke-width="3"/>${spade(-10,6,88,ivory)}
<path d="M-26-124L6-124L6-62L-26-62Z" fill="${ivory}"/><circle cx="-10" cy="-62" r="30" fill="url(#br)"/><circle cx="-10" cy="-62" r="19" fill="${brass}"/><path d="M-22-92L-4-70L-16-56L2-34" stroke="${ink}" stroke-width="5" fill="none"/></g>`;
const crypto=()=>`${shadow(0,126,130)}<g transform="translate(-14 0)"><path d="M-102-54L-26-102L100-74L24-24Z" fill="#d23a4e"/><path d="M-102-54L24-24V112L-102 78Z" fill="url(#rd)"/><path d="M24-24L100-74V60L24 112Z" fill="#54071a"/>
<path d="M36-16L88-50V54L36 90Z" fill="#e3dac0"/><ellipse cx="62" cy="52" rx="22" ry="31" transform="rotate(24 62 52)" fill="url(#br)"/><ellipse cx="55" cy="41" rx="6" ry="11" transform="rotate(24 55 41)" fill="#fff" opacity=".6"/>
<g fill="${ivory}"><ellipse cx="-13" cy="-64" rx="19" ry="10"/><ellipse cx="-74" cy="-18" rx="12" ry="15"/><ellipse cx="-38" cy="27" rx="12" ry="15"/><ellipse cx="-2" cy="72" rx="12" ry="15"/></g></g>`;
const binary=()=>`${shadow(0,134,96)}<path d="M-112-52H112Q96 30 0 36Q-96 30-112-52Z" fill="#cfe0e4" opacity=".75"/><path d="M-96-44H96Q80 18 0 22Q-80 18-96-44Z" fill="${lb}"/><ellipse cy="-52" rx="112" ry="18" fill="#f1dc8c"/><path d="M-7 36H7V112L58 128H-58L-7 112Z" fill="#cfe0e4"/>
<path d="M-108-50Q-128-20-118 40Q-112 66-102 40Q-110 0-88-40ZM104-50Q128-24 122 10Q116 34 108 12Q112-18 88-40Z" fill="${lb}"/><g fill="${lb}"><circle cx="-112" cy="84" r="9"/><circle cx="-104" cy="116" r="6"/><circle cx="114" cy="52" r="8"/><circle cx="-26" cy="-96" r="9"/><circle cx="12" cy="-118" r="6"/><circle cx="34" cy="-86" r="11"/></g><path d="M-30-56Q-16-92 0-66Q16-96 30-56Z" fill="#fff"/><path d="M-86-30Q-70 2-36 12" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".8"/>`;
const ai=()=>`${shadow(0,132,110)}<path d="M-62 52H62L72 78Q74 96 104 106V126H-104V106Q-74 96-72 78Z" fill="url(#br)"/><path d="M-104 118H104V130H-104Z" fill="${db}"/>
<circle cy="-34" r="102" fill="#b9d3df"/><circle cy="-34" r="102" fill="url(#gl)"/>${text(0,-20,48,'SURE','#14204a')}<path d="M-76-66Q-60-112-12-124" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round" opacity=".9"/><circle cx="-80" cy="-40" r="7" fill="#fff" opacity=".9"/><path d="M-66 44Q0 66 66 44L62 60H-62Z" fill="${brass}"/>`;
const code=(ch)=>{const i=ch.charCodeAt(0)-65;if(i<9)return[0,i+3];if(i<18)return[1,i-9+3];return[2,i-18+4]};
const punched=()=>{const cw=34,x0=-102;let o=`<path d="M-108-104H134V104H-134V-78Z" fill="#000" opacity=".16" transform="translate(5 8)"/><path d="M-108-104H134V104H-134V-78Z" fill="#e9d08c"/>`;
 for(let r=2;r<12;r++)for(let c=0;c<7;c++)o+=`<text x="${x0+c*cw}" y="${-66+r*15}" font-size="11" text-anchor="middle" fill="#8a7530" font-family="ui-monospace,Menlo,monospace">${r-2}</text>`;
 [...'HISTORY'].forEach((ch,c)=>{o+=text(x0+c*cw,-82,22,ch);for(const r of code(ch))o+=`<rect x="${x0+c*cw-8}" y="${-66+r*15-12}" width="16" height="15" rx="2" fill="${ink}"/>`});return `<g transform="rotate(-9)">${o}</g>`};
const objects=[recon,web,network,identity,escalation,social,cloud,detect,malware,supply,crypto,binary,ai];

function face(rank,obj){const ix=`${text(52,68,rank.length>1?48:58,rank)}${spade(52,104,40)}`;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 700">${DEFS}<rect x="3" y="3" width="494" height="694" rx="34" fill="${ivory}" stroke="#bdb39b" stroke-width="4"/>${ix}<g transform="rotate(180 250 350)">${ix}</g><g transform="translate(250 282) scale(1.06)">${obj()}</g></svg>`}
const jokerFace=()=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 700">${DEFS}<rect x="3" y="3" width="494" height="694" rx="34" fill="#f0e2b6" stroke="#a8925a" stroke-width="4"/>${['J','O','K','E','R'].map((c,i)=>text(46,70+i*42,38,c,red)).join('')}<g transform="rotate(180 250 350)">${['J','O','K','E','R'].map((c,i)=>text(46,70+i*42,38,c,red)).join('')}</g><g transform="translate(250 282) scale(1.1)">${punched()}</g></svg>`;
// face down: a rich back, with one petal of one rosette wrong, in bright brass
function backFace(i){let o=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 700">${DEFS}<rect x="3" y="3" width="494" height="694" rx="34" fill="${ivory}" stroke="#bdb39b" stroke-width="4"/><rect x="28" y="28" width="444" height="644" rx="18" fill="none" stroke="${ink}" stroke-width="5"/><rect x="44" y="44" width="412" height="612" rx="10" fill="none" stroke="#b9a46c" stroke-width="3"/>`;
 const odd=[5,14,9,20,3,17,8,22,6,13,2,18,10][i%13];let n=0;
 for(let r=0;r<6;r++)for(let c=0;c<4;c++,n++){o+=`<g transform="translate(${107+c*95} ${110+r*96})">`;for(let k=0;k<8;k++){const w=n===odd&&k===1;o+=`<path d="${w?'M0-6Q24-28 0-54Q-24-28 0-6Z':'M0-6Q14-22 0-40Q-14-22 0-6Z'}" transform="rotate(${k*45+(w?22:0)})" fill="${w?red:'#b9a46c'}"/>`}o+=`<circle r="6" fill="#b9a46c"/></g>`}
 return o+'</svg>'}

export const cardSvg = (key) => {
  const i = deck.findIndex((c) => c.key === key);
  if (i < 0) throw new Error(`No Hacking card "${key}"`);
  return key === 'history' ? jokerFace() : face(deck[i].rank, objects[i]);
};
export const backSvg = (key) => backFace(deck.findIndex((c) => c.key === key));

// The opened chip is not round, so its hover and focus rings are drawn to its shape (learn/home.css):
// the base and the lid grown by `to`, less the two grown by `from`.
const ring = (name, from, to) => {
  const shape = (more, fill) => `<circle cx="-11" cy="11" r="${93 + more}" fill="${fill}"/><circle cx="10" cy="-10" r="${89.2 + more}" fill="${fill}"/>`;
  return `<mask id="hk-${name}" maskUnits="userSpaceOnUse" x="-130" y="-130" width="260" height="260">${shape(to, '#fff')}${shape(from, '#000')}</mask><rect class="ring ${name}" x="-130" y="-130" width="260" height="260" mask="url(#hk-${name})"/>`;
};

export const hackingChip = (say = (t) => t) => `<svg class="openchip" viewBox="-100 -100 200 200" aria-hidden="true">${DEFS.replace(/id="/g, 'id="hk-')}${ring('near', 0, 3.2)}${ring('far', 8.4, 11.6)}<g transform="translate(-11 11)"><circle r="92" fill="${ink}" stroke="#8d8a80" stroke-width="2"/><circle r="84" fill="url(#hk-rd)"/><g transform="translate(-50 50) rotate(45)"><circle cx="-24" r="10" fill="none" stroke="${lb}" stroke-width="8"/><path d="M-14 0H32M19 0V12M29 0V9" stroke="${lb}" stroke-width="8" fill="none"/></g></g>
<g transform="translate(10 -10)" class="lid">${chip(0,0,91,'#25231c',text(0, 9, 27, say('Hacking'), undefined, say('Hacking').length > 7 ? 'textLength="104" lengthAdjust="spacingAndGlyphs"' : ''))}<circle r="63.7" fill="none" stroke="#ffd12e" stroke-width="3.6"/></g></svg>`;

// The deck on /advanced/hacking/. `live` maps a card's key to its quiz's address; the others lie
// face down, and screen readers hear once how many they are.
export function deckHtml(live, say) {
  const first = deck.find((c) => !live[c.key])?.key;
  const cards = deck.map(({ key }) => (live[key]
    ? `<li class="up-card"><a href="${live[key]}">${cardHtml(key, say)}</a></li>`
    : `<li class="down-card${key === first ? ' first-down' : ''}" aria-hidden="true"><img src="/cards/hacking/back-${key}.svg" width="500" height="700" alt=""></li>`)).join('');
  const coming = deck.filter((c) => !live[c.key]).length;
  const note = coming === 1 ? say('One more subject is coming.') : say('{0} more subjects are coming.').replace('{0}', coming);
  return `<ul class="deck">${cards}</ul>${coming ? `<p class="unseen">${note}</p>` : ''}`;
}
