/*
 * fillmycheque - test fixture: the offline tool's (V1) layout and wording code, for regression tests
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// This file mirrors V1 (cheque-printer.html) for regression testing only.
// The functions inside runV1() are copied verbatim from V1's script; only
// the page they talk to is replaced by a small fake (elements with a style
// object, a canvas context supplied by the test) so it runs in Node. Do not
// "improve" the copied code: the point is to compare the online engine with
// V1 exactly as V1 behaves.

function fakeElement() {
  const el = {
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    children: [],
    appendChild(child) {
      el.children.push(child);
      return child;
    }
  };
  // V1 clears the cheque with innerHTML = "".
  return new Proxy(el, {
    set(target, prop, value) {
      if (prop === 'innerHTML' && value === '') target.children = [];
      target[prop] = value;
      return true;
    }
  });
}

/**
 * Runs V1's render() once with the given inputs and returns what it drew.
 * @param {{ ctx: { font: string, measureText: (t: string) => { width: number } }, fields?: object,
 *   nudge?: { x: number, y: number }, date?: string, payee?: string, amount?: string,
 *   printDate?: boolean, printPayee?: boolean, printAmount?: boolean, unlocked?: boolean,
 *   sample?: boolean, customWords?: { amount: string, text: string }|null, hlField?: string|null }} env
 * @returns {{ items: Array<{ field: string, text: string, pt: number, left: string, top: string, className: string }>,
 *   crosses: Array<{ left: string, top: string }>, usedPt: object, wordsOutHtml: string }}
 */
export function runV1(env) {
  const els = {};
  const $ = (id) => {
    if (!els[id]) els[id] = fakeElement();
    return els[id];
  };
  const document = { createElement: () => fakeElement() };
  const ctx = env.ctx;

  $('date').value = env.date || '';
  $('payee').value = env.payee || '';
  $('amount').value = env.amount || '';
  $('printDate').checked = env.printDate !== false;
  $('printPayee').checked = env.printPayee !== false;
  $('printAmount').checked = env.printAmount !== false;
  $('posUnlock').checked = !!env.unlocked;

  /* ----- copied from V1 ----- */
  function validPt(v){ v = (v===null || v===undefined || v==="") ? NaN : +v; return (isFinite(v) && v>=6 && v<=16) ? v : null; }
  const DEFAULT_FIELDS = {
    date:    { x:120.0, y:26.1, w:52,  pt:null },   // moved down 3.5 mm per test print
    payee:   { x:18.5,  y:35.6, w:144, pt:null },
    words1:  { x:14.5,  y:45.6, w:96,  pt:null },
    words2:  { x:3.5,   y:55.6, w:113, pt:null },
    figures: { x:136.5, y:54.4, w:37,  pt:null }
  };
  const FIELDS = JSON.parse(JSON.stringify(DEFAULT_FIELDS));
  const saved = env.fields || null;
  if (saved) for (const k in saved) if (FIELDS[k] && isFinite(saved[k].x) && isFinite(saved[k].y)) { FIELDS[k].x = +saved[k].x; FIELDS[k].y = +saved[k].y; FIELDS[k].pt = validPt(saved[k].pt); }
  const SCAN_DX = 3.45, SCAN_DY = 0.15;
  const PT = 11;               // font size in points
  const PT_MM = 25.4/72;
  const nudge = env.nudge || {x:0,y:0};

  const ONES=["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const TENS=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  function under1000(n){
    const out=[];
    if(n>=100){ out.push(ONES[Math.floor(n/100)]+" Hundred"); n%=100; if(n) out.push("and"); }
    if(n>=20) out.push(TENS[Math.floor(n/10)]+(n%10?"-"+ONES[n%10]:""));
    else if(n>0) out.push(ONES[n]);
    return out.join(" ");
  }
  function toWords(n){
    if(n===0) return "Zero";
    const parts=[];
    for(const [v,name] of [[1e9,"Billion"],[1e6,"Million"],[1e3,"Thousand"]]){
      if(n>=v){ parts.push(under1000(Math.floor(n/v))+" "+name); n%=v; }
    }
    if(n>0){ if(parts.length && n<100) parts.push("and"); parts.push(under1000(n)); }
    return parts.join(" ");
  }
  function parseAmount(s){
    s=(s||"").replace(/,/g,"").trim();
    if(!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const [d,f=""]=s.split(".");
    const a={dh:parseInt(d,10), fils:parseInt((f+"00").slice(0,2),10)};
    return (a.dh===0 && a.fils===0) ? null : a;
  }
  function amountWords(a){
    let w = a.dh ? toWords(a.dh) + (a.dh===1?" Dirham":" Dirhams") : "";
    if(a.fils) w += (w?" and ":"") + toWords(a.fils) + " Fils";
    return w + " Only";
  }
  let customWords = env.customWords || null;
  const amtKey = () => ($("amount").value||"").replace(/,/g,"").trim();
  const customActive = () => !!(customWords && customWords.text && customWords.amount===amtKey() && parseAmount(amtKey()));
  const effectiveWords = a => customActive() ? customWords.text : amountWords(a);
  const escapeHtml = t => t.replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const figures = a => "**" + a.dh.toLocaleString("en-US") + "." + String(a.fils).padStart(2,"0") + "**";
  function ddmmyyyy(v){ if(!v) return ""; const [y,m,d]=v.split("-"); return `${d}-${m}-${y}`; }

  function widthMM(t, pt){ ctx.font=`700 ${pt}pt Arial`; return ctx.measureText(t).width*25.4/96; }
  function fitPt(t, w, start){ let pt=start||PT; while(pt>7 && widthMM(t,pt)>w) pt-=0.5; return pt; }
  function splitTwoLines(text, pt){
    const ws=text.split(" "); let l1="";
    while(ws.length && widthMM((l1?l1+" ":"")+ws[0], pt) <= FIELDS.words1.w) l1=(l1?l1+" ":"")+ws.shift();
    return [l1, ws.join(" ")];
  }
  const usedPt = {};   // size actually used for each text on the last render (shown in Text positions)
  let hlField = env.hlField || null;
  function put(field, text, pt, ghost){
    const f=FIELDS[field], d=document.createElement("div");
    pt = pt || fitPt(text, f.w, f.pt);
    usedPt[field] = pt;
    d.className="f"+(ghost?" ghost":"")+(field===hlField?" hl":""); d.dataset.field=field; d.textContent=text; d.style.fontSize=pt+"pt";
    d.style.left=(f.x + SCAN_DX + +nudge.x)+"mm";
    d.style.top =(f.y + SCAN_DY - pt*PT_MM*0.78 + +nudge.y)+"mm";   // place baseline on the line
    $("cheque").appendChild(d);
  }
  function render(sample){
    for(const k in usedPt) delete usedPt[k];
    $("cheque").innerHTML="";
    if(sample){ cross(20,20,'A'); cross(175,75,'B'); }
    const payee = $("payee").value.trim() || (sample?"SAMPLE BENEFICIARY NAME":"");
    const a = parseAmount($("amount").value) || (sample?{dh:12345,fils:50}:null);
    const date = ddmmyyyy($("date").value) || (sample?"31-12-2026":"");

    const ua = parseAmount($("amount").value);
    $("wordsOut").innerHTML = ua
        ? "In words"+(customActive()?" (edited)":"")+": <b>"+escapeHtml(effectiveWords(ua))+"</b> &nbsp;·&nbsp; In figures: <b>"+figures(ua)+"</b>"
        : ($("amount").value ? "Enter a valid amount, for example 1500 or 1500.50" : "Amount in words will appear here.");

    const on = id => sample || $(id).checked;
    const editing = !sample && $("posUnlock").checked;   // show grey placeholders while positions are unlocked (never printed)
    if(date && on("printDate")) put("date", date); else if(editing) put("date", "31-12-2026", 0, true);
    if(payee && on("printPayee")) put("payee", payee); else if(editing) put("payee", "BENEFICIARY NAME", 0, true);
    if(!(a && on("printAmount")) && editing){
      put("words1", "Twelve Thousand Three Hundred Dirhams Only", PT, true);
      put("words2", "(line 2, used only for long amounts)", PT, true);
      put("figures", "**12,345.50**", 0, true);
    }
    if(a && on("printAmount")){
      const words = sample ? amountWords(a) : effectiveWords(a);
      let pt, l1, l2;
      const fixed = FIELDS.words1.pt;
      if(fixed){
        // Fixed size chosen in Text positions: one line if it fits at that size, otherwise wrap (same size on both lines).
        pt=fixed;
        if(widthMM(words,pt)<=FIELDS.words1.w){ l1=words; l2=""; } else [l1,l2]=splitTwoLines(words,pt);
      } else {
        // Auto: prefer one line, shrinking down to 8pt before wrapping onto the second line.
        pt=PT;
        while(pt>8 && widthMM(words,pt)>FIELDS.words1.w) pt-=0.25;
        if(widthMM(words,pt)<=FIELDS.words1.w){ l1=words; l2=""; }
        else {
          pt=PT;
          for(;;){ [l1,l2]=splitTwoLines(words,pt); if(widthMM(l2,pt)<=FIELDS.words2.w || pt<=7) break; pt-=0.5; }
        }
      }
      put("words1", l1, pt); if(l2) put("words2", l2, pt); else if(editing) put("words2", "(line 2, used only for long amounts)", pt, true);
      put("figures", figures(a));
    }
  }
  function cross(x,y,label){ const c=document.createElement('div'); c.className='cal'; c.style.left=(x-4)+'mm'; c.style.top=(y-4)+'mm'; c.style.width='8mm'; c.style.height='8mm';
    c.innerHTML='<i style="left:0;top:3.9mm;width:8mm;height:0.2mm"></i><i style="left:3.9mm;top:0;width:0.2mm;height:8mm"></i><span style="position:absolute;left:9mm;top:2.5mm;white-space:nowrap">'+label+'</span>';
    $('cheque').appendChild(c); }
  /* ----- end of copied code ----- */

  render(!!env.sample);

  const children = $('cheque').children;
  return {
    items: children.filter((c) => c.className.startsWith('f')).map((c) => ({
      field: c.dataset.field,
      text: c.textContent,
      pt: parseFloat(c.style.fontSize),
      left: c.style.left,
      top: c.style.top,
      className: c.className
    })),
    crosses: children.filter((c) => c.className === 'cal').map((c) => ({ left: c.style.left, top: c.style.top })),
    usedPt: { ...usedPt },
    wordsOutHtml: $('wordsOut').innerHTML,
    amountWords: (s) => {
      const a = parseAmount(s);
      return a ? amountWords(a) : null;
    },
    figures: (s) => {
      const a = parseAmount(s);
      return a ? figures(a) : null;
    }
  };
}
