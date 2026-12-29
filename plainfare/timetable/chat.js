// The chat window for Buffer. `app` gives it the trip on screen and runs searches on the page.
import { rulesFor, resolve, basic } from './ask.js';
const FACE = `<svg viewBox="0 0 96 96" aria-hidden="true"><ellipse cx="48" cy="90" rx="27" ry="4" fill="#0f273322"/>
<path d="M30 78h36l5 12H25z" fill="#0d4460"/><path d="M48 78l-6 12h12z" fill="#fff"/><path d="M45.500 80h5l1.500 10h-7z" fill="#e8361c"/>
<rect x="8" y="48" width="9" height="17" rx="4.500" fill="#8fa3ad"/><rect x="79" y="48" width="9" height="17" rx="4.500" fill="#6f858f"/>
<rect x="14" y="33" width="68" height="46" rx="17" fill="#dfe8eb"/><path d="M65 33a17 17 0 0 1 17 17v12a17 17 0 0 1-17 17h-8c10-8 14-30 8-46z" fill="#b9c8ce"/>
<rect x="21" y="43" width="54" height="26" rx="12" fill="#0f2733"/>
<g class="eyes"><circle cx="37" cy="54" r="5.500" fill="#8be4f4"/><circle cx="59" cy="54" r="5.500" fill="#8be4f4"/><circle cx="39" cy="52" r="1.700" fill="#fff"/><circle cx="61" cy="52" r="1.700" fill="#fff"/></g>
<path class="mouth" d="M41 62q7 5 14 0" fill="none" stroke="#8be4f4" stroke-width="2.600" stroke-linecap="round"/>
<path d="M19 32c-1-15 10-24 29-24s30 9 29 24z" fill="#e8361c"/><path d="M62 10c10 4 15 11 15 22H64c3-8 2-16-2-22z" fill="#b8260f"/>
<rect x="17" y="25" width="62" height="9" rx="2" fill="#0f2733"/><path d="M13 34h70c3 0 3 5-1 6-22 5-46 5-68 0-4-1-4-6-1-6z" fill="#1c3d4d"/>
<circle cx="48" cy="19" r="6.500" fill="#f6c945"/><path d="M44.500 20.500h7M44.500 17.500h7" stroke="#8a5200" stroke-width="1.700" stroke-linecap="round"/></svg>`;
const CSS = `.bot{position:fixed;right:16px;bottom:16px;z-index:30}#ask{display:flex;align-items:center;gap:8px;min-height:68px;background:#fff;box-shadow:0 10px 34px #0f273347;padding:4px 20px 4px 6px;font-size:16px;font-weight:700;transition:transform .25s var(--ease)}#ask:hover{transform:translateY(-3px);background:#fff}#ask svg{width:58px;height:58px}
.bot.on #ask{display:none}.chat{width:392px;height:min(640px,calc(100dvh - 224px));min-height:min(420px,calc(100dvh - 32px));background:#fff;border-radius:28px;box-shadow:0 18px 50px #0f273347;display:none;flex-direction:column;overflow:hidden}.bot.on .chat{display:flex;animation:up .35s var(--ease)}
.chat header{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 14px;background:var(--deep);color:#fff}.chat header svg{width:52px;height:52px;flex:none}.chat header h2{font-size:19px;letter-spacing:-.01em;line-height:1.2}.chat header p{font-size:14px;line-height:1.3}.chat header button{margin-left:auto;flex:none;width:44px;padding:0;background:none;color:#fff;font-size:26px;font-weight:400}.chat header button:hover{background:#ffffff26}
.log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}.log>*{flex:none;animation:up .3s var(--ease)}.say{background:var(--tint);border-radius:6px 20px 20px 20px;padding:11px 15px;max-width:88%;align-self:start;white-space:pre-line;overflow-wrap:anywhere}.me{background:var(--deep);color:#fff;border-radius:20px 20px 6px 20px;padding:11px 15px;max-width:85%;align-self:end;overflow-wrap:anywhere}
.hits{display:grid;gap:8px}.hits button{display:grid;grid-template-columns:1fr auto;gap:0 10px;text-align:left;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line);border-radius:16px;padding:11px 14px;font-weight:500;font-size:14px;color:var(--soft)}.hits button:hover{background:#fff;box-shadow:inset 0 0 0 2px var(--ink)}.hits b{font-size:17px;color:var(--ink)}.hits b+span{color:var(--ink);font-weight:700}
.try{display:flex;flex-wrap:wrap;gap:8px}.try button{background:#fff;box-shadow:inset 0 0 0 1.5px var(--line);font-size:14px;text-align:left;padding:8px 14px;border-radius:16px}.dots i{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--soft);margin-right:4px;animation:dot 1s infinite alternate}.dots i:nth-child(2){animation-delay:.2s}.dots i:nth-child(3){animation-delay:.4s}@keyframes dot{to{opacity:.2}}
.chat form{display:flex;gap:8px;padding:10px 12px 4px}.chat form input{flex:1;height:48px;border:0;border-radius:999px;background:var(--tint);padding:0 18px}.chat form button{width:48px;height:48px;padding:0;background:var(--hotd);color:#fff;flex:none}.chat form button:hover{background:#ad270a}.chat form button:disabled{opacity:.45}.chat form svg{width:20px;display:block;margin:auto}.chat small{font-size:13px;color:var(--soft);padding:2px 18px 12px;line-height:1.35}
.eyes{transform-origin:48px 54px;animation:blink 5s infinite}@keyframes blink{0%,94%,100%{transform:none}97%{transform:scaleY(.1)}}
@media(max-width:860px){.bot.on{inset:0}.bot.on .chat{width:auto;height:100dvh;border-radius:0;min-height:0}#ask{padding:4px;min-height:0;width:68px;height:68px;display:grid;place-items:center}#ask span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
@media(prefers-reduced-motion:reduce){.bot *{animation:none!important}}`;

export function makeChat(app) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  document.head.append(el('style', '', CSS));
  const box = el('div', 'bot');
  box.innerHTML = `<button id="ask" aria-expanded="false">${FACE}<span>Ask Buffer</span></button><section class="chat" role="dialog" aria-label="Ask Buffer, the robot conductor"><header>${FACE}<div><h2>Buffer</h2><p>Your robot conductor</p></div><button type="button" id="shut" aria-label="Close chat">×</button></header><div class="log" role="log" aria-live="polite"></div><form><label class="sr" for="q">Ask about your journey</label><input id="q" maxlength="500" autocomplete="off" placeholder="Where to, and what to avoid?"><button aria-label="Send"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17V3M4 9l6-6 6 6"/></svg></button></form><small></small></section>`;
  document.body.append(box);
  const $ = s => box.querySelector(s), log = $('.log'), input = $('#q'), send = $('form button'), note = $('small');
  let sample = null, busy = false, turns = [], asked = false;
  const mode = () => { note.textContent = sample ? 'Buffer uses AI and can misread you. Trains come from the timetable, not the AI.' : 'Basic mode: Buffer understands simple trip requests. AI chat isn\'t available here.'; };
  mode(); (async () => { try { sample = await window.claude?.use('sample') || null; } catch { sample = null; } mode(); })();
  const add = e => { log.append(e); log.scrollTop = log.scrollHeight; return e; }, say = t => add(el('div', 'say', t));
  const suggest = items => { const d = el('div', 'try'); for (const t of items) { const b = el('button', '', t); b.type = 'button'; b.onclick = () => ask(t); d.append(b); } return add(d); };
  const toggle = on => { box.classList.toggle('on', on); $('#ask').setAttribute('aria-expanded', on); app.opened(on);
    if (on && !asked) { asked = true; say("All aboard! I'm Buffer. Tell me where you're going and what you'd rather avoid, and I'll check the timetable."); suggest(['Brighton to Edinburgh, avoiding London', 'Fewest changes for this trip', "I've got heavy luggage, make it easy", "What's my cheapest option?"]); }
    if (on) input.focus({ preventScroll: true }); else $('#ask').focus({ preventScroll: true }); };
  $('#ask').onclick = () => toggle(true); $('#shut').onclick = () => toggle(false);
  $('.chat').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false); } });
  const GONE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

  async function think(text) {
    const ctx = app.context();
    if (sample) try {
      const a = await sample.json([{ role: 'user', content: rulesFor(ctx) }, ...turns.slice(-8), { role: 'user', content: text }], { cache: false, effort: 'low' });
      if (a && typeof a.say === 'string' && a.say.trim()) return { say: a.say.slice(0, 700), search: a.search };
      throw { code: 'invalid_json' };
    } catch (e) {
      if (GONE.includes(e?.code)) { sample = null; mode(); }
      else if (e?.code === 'refused') return { say: "I can't help with that one. Ask me about a train journey instead.", search: null };
      const b = basic(text, ctx, app.places(), app.operators()), why = e?.code === 'rate_limited' ? "I've hit a usage limit" : "My AI side isn't answering";
      return { ...b, say: (sample ? why + ", so I'm working from basics. " : '') + b.say };
    }
    return basic(text, ctx, app.places(), app.operators());
  }
  async function ask(text) {
    text = text.trim(); if (!text || busy) return;
    if (!app.places().length) { say('The timetable is still loading. Give me a moment.'); return; }
    busy = send.disabled = true; input.value = ''; log.querySelectorAll('.try').forEach(t => t.remove()); add(el('div', 'me', text));
    const wait = add(el('div', 'say dots')); wait.append(el('i'), el('i'), el('i')); wait.setAttribute('aria-label', 'Buffer is thinking');
    try {
      const a = await think(text); wait.remove(); say(a.say); let after = '';
      if (a.search) {
        const q = resolve(a.search, app.places(), app.operators(), app.central());
        if (q?.problem !== undefined) say(after = q.problem ? `I couldn't find a station called "${q.problem}". Try the nearest town, or check the spelling.` : q.which === 'from' ? 'Where are you starting from?' : 'Where are you going?');
        else if (q) after = show(q, await app.search(q));
      }
      turns.push({ role: 'user', content: text }, { role: 'assistant', content: JSON.stringify({ say: a.say, search: a.search ?? null, found: after }) });
    } catch (e) { wait.remove(); console.error(e); say('Something went wrong on my side. Please try again.'); }
    busy = send.disabled = false; if (box.classList.contains('on') && matchMedia('(hover:hover)').matches) input.focus({ preventScroll: true });
  }
  function show(q, r) {
    const wish = q.notes.length ? `, ${q.notes.join(', ')}` : '', trip = `${q.from.name} to ${q.to.name}${wish}`;
    if (r.problem) { say(r.problem); return r.problem; }
    if (!r.journeys.length) { const t = `No trains found for ${trip}, on ${r.day}.`; say(t); suggest(q.notes.length && sample ? ['Drop the last condition', 'Try the next day'] : ['Try the next day', 'Try a later time']); return t; }
    const t = `${r.journeys.length === 1 ? 'One option' : r.journeys.length + ' options'} for ${trip}, on ${r.day}.${r.wide ? ' Nothing left within three hours, so these are later in the day.' : ''}`;
    say(t); if (r.warn) say(r.warn); const d = el('div', 'hits');
    for (const j of r.journeys.slice(0, 3)) { const b = el('button'), [time, long, how] = app.describe(j); b.type = 'button'; b.append(el('b', '', time), el('span', '', long), el('span', '', how)); b.onclick = () => { app.pick(j); if (matchMedia('(max-width:860px)').matches) toggle(false); }; d.append(b); }
    add(d); return t;
  }
  $('form').onsubmit = e => { e.preventDefault(); ask(input.value); };
}
