import { getFile, putFile } from './files.js';
import { streamChat } from './providers.js';

const base = 'https://rea-official-browser.onrender.com/v1/movies';
const allowedId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const name = /blender|ब्लेंडर|ब्लेन्डर/i;
const video = /\bmp4\b|एमपी\s*[4४]|एमपी\s*फोर|वीडियो|विडियो|\bvideo\b/i;
const install = /इंस्ट[ॉा]ल|इन्स्ट[ॉा]ल|\binstall\b/i;
const request = /इंस्ट[ॉा]ल|इन्स्ट[ॉा]ल|बनाओ|बना\s*(?:दो|दें|देना|दीजिए)|बनाइ|बनाई|बनाएं|बनाएँ|चलाओ|चला\s*(?:दो|दें)|चलाइ|रेंडर|रेन्डर|install|render|make|create|generate|animate|execute|\brun\b/i;
const guide = 'Blender में लाल रंग का घूमता 3D घन बनाओ';
const grammar = 'Return only a Rea Blender scene script. One movie(seconds=1..6,background="#RRGGBB") and 1 to 12 shape calls. shape("cube"|"sphere"|"torus"|"cone"|"cylinder"|"crystal", at=(x,y,z), size=(x,y,z), color="#RRGGBB", spin=(x,y,z), move=(x,y,z), tilt=(x,y,z)). Spin and tilt are degrees, move is displacement. Use only literal arguments. No imports, variables, loops, comments to the user, filesystem, bpy calls or Markdown. Approximate the requested subject with these shapes and motion. If unsuitable, return only UNSUPPORTED.';
const colors = Object.assign(Object.create(null), {नीली:'#3885ff',हरे:'#3bbf74',हरी:'#3bbf74',पीली:'#ffcb4d',सफेद:'#ffffff',नारंगी:'#ff922e',purple:'#ab69ed',orange:'#ff922e',लाल:'#ef4848',नीला:'#3885ff',नीले:'#3885ff',हरा:'#3bbf74',पीला:'#ffcb4d',बैंगनी:'#ab69ed',गुलाबी:'#ff75a5',red:'#ef4848',blue:'#3885ff',green:'#3bbf74',yellow:'#ffcb4d'});
const shapes = Object.assign(Object.create(null), {रिंग:'torus',घन:'cube',क्यूब:'cube',गोला:'sphere',गेंद:'sphere',छल्ला:'torus',शंकु:'cone',बेलन:'cylinder',क्रिस्टल:'crystal',cube:'cube',sphere:'sphere',ball:'sphere',ring:'torus',torus:'torus',cone:'cone',cylinder:'cylinder',crystal:'crystal'});
export function blenderRequest(text, files=[], awaitingScene=false) {
  const first = String(text).split('\n')[0].trim();
  const usingBlender = name.test(first);
  const followup = awaitingScene && first.toLowerCase().split(/[^\p{L}\p{M}\d]+/u).some(word => shapes[word]);
  if (!followup && (!(usingBlender || video.test(first)) || !request.test(first))) return null;
  if (/कैसे|क्यों|मत |नहीं |how (?:do|can|to)|don't|do not/i.test(first)) return null;
  // Leave calls, editing existing footage and requests for scripts or advice in chat.
  if (!usingBlender && /कॉल|एडिट|संपाद|स्क्रिप्ट|स्क्रिप्टिंग|कहानी लिख|ट्यूटोरियल|\b(?:call|edit|script|tutorial)\b|https?:\/\//i.test(first)) return null;
  if (files.length) {
    if (files.length===1 && /\.py$/i.test(files[0].name) && files[0].size<=8192) return {file:files[0].id};
    return {notice:'रेंडर के लिए एक .py दृश्य फ़ाइल (8 KB तक) भेजें।'};
  }
  if (text.includes('\n') && /\S/.test(text.slice(text.indexOf('\n')))) {
    const body=text.slice(text.indexOf('\n')).trim();
    const block=/^```(?:python|py)?\s*\n([\s\S]+?)\n```$/i.exec(body);
    if (block) return {source:block[1]};
    if (body.startsWith('movie(') || body.startsWith('shape(')) return {source:body};
    if (/```/.test(body)) return {notice:'पूरा Python दृश्य एक कोड ब्लॉक में भेजें।'};
  }
  const normalized = text.toLowerCase().replace(/[०-९]/g, digit => String('०१२३४५६७८९'.indexOf(digit)));
  const numbers = {एक:1, दो:2, तीन:3, चार:4, पाँच:5, पांच:5, छह:6, छः:6, सात:7, आठ:8, नौ:9, दस:10};
  const duration = /(?:^|\s)(\d+(?:\.\d+)?|एक|दो|तीन|चार|पाँच|पांच|छह|छः|सात|आठ|नौ|दस)\s*(?:सेकंड|सेकण्ड|सेकेंड|seconds?\b|s\b)/i.exec(normalized);
  const seconds = duration ? Number(numbers[duration[1]] || duration[1]) : 3;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 6) return {notice:'एक वीडियो की अवधि 1 से 6 पूरे सेकंड रखें।'};
  const scene = duration ? normalized.replace(duration[0], ' ') : normalized;
  const words = scene.replace(/[।,.!?]/gu,' ').trim().split(/\s+/u);
  const simple = /^(?:blender|ब्लेंडर|ब्लेन्डर|में|एक|का|की|के|रंग|घूमता|घूमती|घूमते|हुआ|हुई|3d|3डी|वीडियो|विडियो|mp4|एमपी4|बनाओ|बना|दो|दे|दें|दीजिए|बनाएँ|बनाएं|बनाइए|कृपया|मुझे|मेरे|लिए|render|रेंडर|करो|करें|make|create|a|in|with|spinning|rotating|video|of|for|please)$/i;
  const objects = words.filter(w => shapes[w]);
  const groups = scene.split(/\s+(?:और|and)\s+/i);
  if (objects.length === groups.length && groups.length <= 2) {
    const calls = groups.map((group, i) => {
      const tokens = group.replace(/[।,.!?]/gu, ' ').trim().split(/\s+/u);
      const kinds = tokens.filter(word => shapes[word]);
      const palette = tokens.filter(word => colors[word]);
      if (kinds.length !== 1 || palette.length > 1 || !tokens.every(word => shapes[word] || colors[word] || simple.test(word))) return null;
      const color = colors[palette[0]] || '#24d7b1';
      const placement = groups.length === 2 ? `, at=(${i === 0 ? -1.2 : 1.2}, 0, 0), size=(0.7, 0.7, 0.7)` : '';
      return `shape("${shapes[kinds[0]]}", color="${color}"${placement}, tilt=(18, 8, 0), spin=(30, 0, 330))`;
    });
    if (calls.every(Boolean)) return {source:[`movie(seconds=${seconds})`, ...calls].join('\n')};
  }
  if (/^(?:(?:blender|ब्लेंडर|ब्लेन्डर|का|में|एक|the|a|please|रेंडर|render|चलाओ|करो|करें|बनाओ|बना|दो|दें|make|create|show|video|वीडियो|mp4|नमूना|उदाहरण|sample|demo)[\s।.!]*)+$/i.test(text.trim()) && /नमूना|उदाहरण|\bsample\b|\bdemo\b/i.test(text)) return {example:true};
  if ((usingBlender && install.test(text) && !video.test(text) && !objects.length && !/रेंडर|रेन्डर|render|बना|create|make|animate|स्क्रिप्ट/i.test(text)) ||
      (!objects.length && words.every(w => simple.test(w)))) {
    return {awaitingScene:true, notice:'Blender इसी चैट से सर्वर पर चलता है। किस चीज़ का वीडियो चाहिए? जैसे लिखें “दो सेकंड का नीला छल्ला घूमता हुआ MP4 बनाओ”।'};
  }
  return {prompt:text};
}

function owner() {
  const key='rea.movieDevice';
  let id=localStorage.getItem(key);
  if (!/^[0-9a-f]{64}$/.test(id||'')) {
    id=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(key,id);
  }
  return 'Movie '+id;
}
async function api(path, signal, body, binary=false) {
  const headers={Authorization:owner()};
  if(body) headers['Content-Type']='application/json';
  const timeout=AbortSignal.timeout(90000);
  const res=await fetch(base+path,{method:body?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',headers,signal:AbortSignal.any([signal,timeout]),...(body?{body:JSON.stringify(body)}:{})});
  if (!res.ok) throw Object.assign(new Error((await res.json().catch(()=>({}))).error || 'वीडियो सेवा उपलब्ध नहीं है।'),{status:res.status});
  if (!binary) return res.json();
  if (!res.headers.get('Content-Type')?.startsWith('video/mp4')) throw new Error('सर्वर से MP4 नहीं मिला।');
  return res.blob();
}
function pause(signal, ms=2200) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const cancel=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
    signal.addEventListener('abort',cancel,{once:true});
  });
}

export async function renderMovie(spec, msg, {connection, model, signal, progress, persist}) {
  msg.model='Blender · Python';
  let id=msg.movieJob;
  if (!id) {
    let source=spec.source;
    if (spec.file) source=await (await getFile(spec.file))?.text();
    if (spec.example) {
      const res=await fetch('media/blender-example.py',{signal});
      if (!res.ok) throw new Error('उदाहरण स्क्रिप्ट उपलब्ध नहीं है।');
      source=await res.text();
    }
    if (spec.prompt) {
      if (!connection || !model) throw new Error('इस वर्णन को स्क्रिप्ट में बदलने के लिए मॉडल चाहिए। बिना मॉडल के लिखें: '+guide+'। या अपनी movie()/shape() दृश्य स्क्रिप्ट भेजें।');
      progress('दृश्य की Python स्क्रिप्ट बन रही है…');
      let answer='';
      await streamChat({conn:connection,model,system:grammar,messages:[{role:'user',content:spec.prompt}],signal,onDelta:t=>{answer+=t;}});
      source=answer.trim().replace(/^```(?:python|py)?\s*\n/i,'').replace(/\n```$/,'');
      if (source==='UNSUPPORTED') throw new Error('इस दृश्य को उपलब्ध आकृतियों और गति से नहीं बनाया जा सकता।');
    }
    if (!source || new Blob([source]).size>8192) throw new Error('Python दृश्य स्क्रिप्ट खाली है या 8 KB से बड़ी है।');
    msg.movieSource=source;
    msg.movieExample=!!spec.example;
    progress('Blender सर्वर पर रेंडर शुरू हो रहा है…');
    const created=await api('',signal,{source});
    if (!allowedId.test(created.id)) throw new Error('रेंडर सेवा से काम का सही नंबर नहीं मिला।');
    msg.movieJob=id=created.id; persist();
  }
  if (!allowedId.test(id)) throw new Error('रेंडर नंबर मान्य नहीं है।');
  // A mobile page may lose its connection during navigation or a server wake.
  // Only retry reads. A repeated POST could start a second render.
  async function read(path, binary=false) {
    for (let attempt=0; ;attempt++) {
      try { return await api(path,signal,null,binary); }
      catch (err) {
        if (signal.aborted || (err.status && err.status<500)) throw err;
        if (attempt>=4) throw new Error('रेंडर का कनेक्शन टूट गया। “फिर से” दबाने पर इसी काम का परिणाम जाँचा जाएगा।');
        progress('रेंडर सर्वर से दोबारा जुड़ रहे हैं…');
        await pause(signal,Math.min(2000*(attempt+1),8000));
      }
    }
  }
  try {
    let frames = 0, lastProgress = '', lastChange = Date.now();
    for (;;) {
      const j=await read('/'+id);
      if (j.state==='done') { frames = j.total; break; }
      const progressKey = [j.state,j.frame,j.total].join('/');
      if (progressKey !== lastProgress) { lastProgress = progressKey; lastChange = Date.now(); }
      else if (Date.now() - lastChange > 180000) throw new Error('तीन मिनट से रेंडर आगे नहीं बढ़ा। “फिर से” दबाकर इसी रेंडर की स्थिति देखें।');
      if (!['queued','rendering','encoding'].includes(j.state)) { delete msg.movieJob; throw new Error(j.error || 'वीडियो रेंडर बंद हो गया।'); }
      progress(j.state==='encoding'?'फ़्रेम से MP4 बन रहा है…':j.total?'Blender: '+j.frame+' / '+j.total+' फ़्रेम पूरे':'Blender में Python दृश्य खुल रहा है…');
      await pause(signal);
    }
    progress('MP4 इस डिवाइस पर सहेजा जा रहा है…');
    const blob=await read('/'+id+'/video',true);
    if (blob.size<100 || (await blob.slice(4,8).text())!=='ftyp') throw new Error('पूरा MP4 नहीं मिला।');
    await putFile(id,blob); msg.movieVideo=id;
    const count = Number.isInteger(frames) && frames > 0 ? ' · '+frames+' फ़्रेम' : '';
    msg.content=(msg.movieExample ? 'आपका चुना हुआ नमूना' : 'आपका दृश्य') + ' Blender में रेंडर हुआ। रेंडर नंबर '+id.slice(0,8)+count+'।';
    delete msg.movieJob;
  } catch(e) {
    if (e.status===404) delete msg.movieJob;
    if (signal.aborted) { await api('/'+id+'/stop',AbortSignal.timeout(5000),{}).catch(()=>{}); delete msg.movieJob; }
    throw e;
  }
}

const urls=new Map();
export function releaseMovie(id) {const url=urls.get(id); if(url) URL.revokeObjectURL(url); urls.delete(id);}
export async function showMovies(root) {
  for (const el of root.querySelectorAll('[data-movie-id]')) {
    const id=el.dataset.movieId;
    if (!allowedId.test(id) || el.dataset.loaded) continue;
    el.dataset.loaded='true';
    try {
      let url=urls.get(id);
      if (!url) {
        const blob=await getFile(id);
        if (!el.isConnected) continue;
        if (!(blob instanceof Blob)) { el.querySelector('small').hidden=false; continue; }
        url=urls.get(id) || URL.createObjectURL(blob); urls.set(id,url);
      }
      el.querySelector('video').src=url;
      const link=el.querySelector('a');link.href=url;link.hidden=false;
    } catch { /* storage can be unavailable on a different device */ }
    if (!el.querySelector('video').getAttribute('src')) el.querySelector('small').hidden=false;
  }
}
