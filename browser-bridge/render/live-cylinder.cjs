'use strict';

const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {join} = require('node:path');

function createCylinderStream() {
  let active = false;
  let starts = [];
  return function stream(req, res, input, origin, error) {
    const {radius, height, sides} = input;
    if (![radius,height].every(Number.isFinite) || radius < 0.3 || radius > 2 ||
        height < 0.5 || height > 4 || !Number.isInteger(sides) || sides < 8 || sides > 64) {
      throw error(400, 'सिलेंडर के माप मान्य नहीं हैं।');
    }
    const now = Date.now();
    starts = starts.filter(t => now - t < 60000);
    if (active || starts.length >= 10) throw error(429, 'Blender अभी व्यस्त है। थोड़ी देर में दोबारा चलाएँ।');
    active = true;
    starts.push(now);
    const child = spawn('blender', ['-b','-t','1','--factory-startup','--disable-autoexec',
      '--python-exit-code','1','--python',join(__dirname,'cylinder.py'),'--',JSON.stringify({radius,height,sides})],
      {stdio:['ignore','pipe','ignore'],env:{PATH:process.env.PATH,HOME:'/tmp',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1'}});
    res.writeHead(200, {'Content-Type':'application/x-ndjson','Cache-Control':'no-store, no-transform',
      'X-Accel-Buffering':'no','Access-Control-Allow-Origin':origin,'Vary':'Origin','X-Content-Type-Options':'nosniff'});
    res.write(JSON.stringify({state:'starting'})+'\n');
    let capped = false;
    const lines = createInterface({input:child.stdout});
    lines.on('line', line => {
      if (res.destroyed || !line.startsWith('REA ')) return;
      try {
        const event = JSON.parse(line.slice(4));
        if (event.stage === 'cap') capped = true;
        res.write(JSON.stringify(event)+'\n');
      } catch { child.kill('SIGKILL'); }
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 40000);
    res.once('close', () => { if (child.exitCode === null) child.kill('SIGKILL'); });
    child.once('error', () => {});
    child.once('close', code => {
      clearTimeout(timer); active = false;
      if (!res.destroyed) res.end(JSON.stringify({state:code===0 && capped ? 'done':'error'})+'\n');
    });
  };
}
module.exports = {createCylinderStream};
