/* SVG and panel rendering. The engine's snapshots are never modified. */
window.SweepView = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const palette = ['#0072B2','#D55E00','#009E73','#CC79A7','#8A6400','#5B4BA3','#007F86','#B44352','#436B35','#845922'];
  const color = (id, segments) => palette[Math.max(0, segments.findIndex(s => s.id === id)) % palette.length];
  const fmt = n => {
    if (!Number.isFinite(n)) return '—';
    if (Math.abs(n) < 1e-10) return '0';
    return Number(n.toPrecision(6)).toString();
  };
  const point = p => `(${fmt(p.x)}, ${fmt(p.y)})`;
  function el(name, attrs = {}, text) {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function html(tag, className, text) {
    const node = document.createElement(tag); if (className) node.className = className;
    if (text !== undefined) node.textContent = text; return node;
  }
  function tickStep(span) {
    const raw = span / 7, power = Math.pow(10, Math.floor(Math.log10(raw)));
    const unit = raw / power; return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
  }
  let previousSweep = null;
  function canvas(segments, step) {
    const svg = document.getElementById('canvas'); svg.replaceChildren();
    const xs = segments.flatMap(s => [s.x1,s.x2]), ys = segments.flatMap(s => [s.y1,s.y2]);
    if (!segments.length) { svg.append(el('text',{x:500,y:300,'text-anchor':'middle',fill:'#829398','font-size':20},'Enter segments to see a preview')); previousSweep = null; return; }
    let minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    let rangeX = maxX - minX, rangeY = maxY - minY;
    const base = Math.max(rangeX, rangeY, 1e-9); if (!rangeX) {minX -= base / 2; maxX += base / 2; rangeX = base;} if (!rangeY) {minY -= base / 2; maxY += base / 2; rangeY = base;}
    const scale = Math.min(850 / rangeX, 470 / rangeY);
    const cx = minX + rangeX / 2, cy = minY + rangeY / 2;
    const X = x => 500 + (x-cx)*scale, Y = y => 300 - (y-cy)*scale;
    const left = cx - 460/scale, right = cx + 460/scale, bottom = cy - 260/scale, top = cy + 260/scale;
    const tickX = tickStep(right-left), tickY = tickStep(top-bottom);
    for (let i=0, x=Math.ceil(left/tickX)*tickX; x<=right && i<20; i++,x+=tickX) {
      svg.append(el('line',{x1:X(x),x2:X(x),y1:40,y2:560,stroke:Math.abs(x)<tickX*1e-8?'#bbccd0':'#eaf0f1','stroke-width':Math.abs(x)<tickX*1e-8?1.5:1}));
      svg.append(el('text',{x:X(x),y:579,'text-anchor':'middle',fill:'#7a9099','font-size':12},fmt(x)));
    }
    for (let i=0, y=Math.ceil(bottom/tickY)*tickY; y<=top && i<20; i++,y+=tickY) {
      svg.append(el('line',{x1:40,x2:960,y1:Y(y),y2:Y(y),stroke:Math.abs(y)<tickY*1e-8?'#bbccd0':'#eaf0f1','stroke-width':Math.abs(y)<tickY*1e-8?1.5:1}));
      svg.append(el('text',{x:34,y:Y(y)+4,'text-anchor':'end',fill:'#7a9099','font-size':12},fmt(y)));
    }
    const line = (x1,y1,x2,y2,stroke,width,opacity) => el('line',{x1:X(x1),y1:Y(y1),x2:X(x2),y2:Y(y2),stroke,'stroke-width':width,'stroke-opacity':opacity,'stroke-linecap':'round'});
    const sweep = step ? (step.sweepY === null ? (step.kind === 'done' ? minY - (minY-bottom)*.6 : maxY + (top-maxY)*.6) : step.sweepY) : null;
    segments.forEach(s => {
      const c = color(s.id,segments), compared = step?.compare?.includes(s.id), active = step?.status?.includes(s.id);
      const high = Math.max(s.y1,s.y2), low = Math.min(s.y1,s.y2);
      let opacity = !step ? .9 : sweep < low ? .22 : sweep > high ? .38 : active ? .95 : .55;
      if (compared) opacity = 1;
      const width = compared ? 6 : 3.5;
      svg.append(line(s.x1,s.y1,s.x2,s.y2,c,width,opacity));
      if (step && !compared && sweep < high && sweep > low && s.y1 !== s.y2) {
        const t = (sweep-s.y1)/(s.y2-s.y1), ix = s.x1+t*(s.x2-s.x1);
        const upper = s.y1 > s.y2 ? [s.x1,s.y1] : [s.x2,s.y2];
        svg.append(line(upper[0],upper[1],ix,sweep,'#fbfdfd',width+1,.65));
      }
      [[s.x1,s.y1],[s.x2,s.y2]].forEach(([x,y])=>svg.append(el('circle',{cx:X(x),cy:Y(y),r:4.5,fill:c,stroke:'white','stroke-width':1.5,opacity:compared?1:Math.max(opacity,.45)})));
      const upper = window.SweepEngine.upperLower(s).upper;
      const label = el('text',{x:X(upper.x)+8,y:Y(upper.y)-8,fill:c,'font-size':16,'font-weight':800,'paint-order':'stroke',stroke:'white','stroke-width':4,'stroke-linejoin':'round'},s.id); svg.append(label);
    });
    if (step) {
      step.queue.forEach((q,i) => {const mark=el('circle',{cx:X(q.x),cy:Y(q.y),r:q.kind==='intersection'?7:5,fill:'white',stroke:q.kind==='intersection'?'#ad4f98':'#8199a2','stroke-width':2}); mark.append(el('title',{},`Queue ${i+1}: ${q.kind} ${point(q)} · ${q.segs.join(', ')}`));svg.append(mark);});
      step.found.forEach(p => {const x=X(p.x),y=Y(p.y), mark=el('path',{d:`M ${x} ${y-8} L ${x+8} ${y} L ${x} ${y+8} L ${x-8} ${y} Z`,fill:'#d35f35',stroke:'white','stroke-width':2});mark.append(el('title',{},`Intersection ${point(p)}: ${p.segs.join(', ')}`));svg.append(mark);});
      const sy=Y(sweep), group=el('g',{transform:`translate(0 ${previousSweep === null ? sy : previousSweep})`,style:'transition: transform 450ms ease'});
      group.append(el('line',{x1:40,x2:960,y1:0,y2:0,stroke:'#007f83','stroke-width':2.5,'stroke-dasharray':'9 6'}));
      group.append(el('rect',{x:750,y:-25,width:205,height:22,rx:5,fill:'#007f83'}));
      group.append(el('text',{x:760,y:-10,fill:'white','font-size':12,'font-weight':700},`sweep line ℓ · y = ${step.sweepY === null ? (step.kind === 'done' ? 'below' : 'above') : fmt(step.sweepY)}`)); svg.append(group);
      if (previousSweep !== null) requestAnimationFrame(()=>group.setAttribute('transform',`translate(0 ${sy})`)); previousSweep=sy;
      if (step.event) {const mark=el('circle',{cx:X(step.event.x),cy:Y(step.event.y),r:9,fill:'#1874a5',stroke:'white','stroke-width':3});mark.append(el('title',{},`Current event ${point(step.event)}`));svg.append(mark);}
      if (step.kind === 'compare' && step.compare && step.sweepY !== null) {
        const coords=step.compare.map(id=>segments.find(s=>s.id===id)).filter(Boolean).map(s=>{const t=s.y1 === s.y2 ? 0.5 :Math.max(0,Math.min(1,(step.sweepY-s.y1)/(s.y2-s.y1)));return s.x1+t*(s.x2-s.x1);});
        if(coords.length===2){const x=X((coords[0]+coords[1])/2),y=Y(step.sweepY);svg.append(el('circle',{cx:x,cy:y,r:13,fill:'#fff6df',stroke:'#c47b14','stroke-width':2}));svg.append(el('text',{x,y:y+6,'text-anchor':'middle',fill:'#9c5b00','font-size':18,'font-weight':800},'?'));}
      }
    } else previousSweep=null;
  }
  function panels(segments, step) {
    const queue=document.getElementById('queue'), status=document.getElementById('status'), found=document.getElementById('found'); queue.replaceChildren();status.replaceChildren();found.replaceChildren();
    if (!step || !step.queue.length) queue.append(html('li','empty',step?'Queue is empty.':'Start the sweep to see events.'));
    else step.queue.forEach((q,i)=>{const li=html('li','queue-item'+(step.newEvent && q.x===step.newEvent.x && q.y===step.newEvent.y?' queue-new':''));li.append(html('span','rank',String(i+1).padStart(2,'0')),html('i','hollow'+(q.kind==='intersection'?' intersection':'')),html('strong','',point(q)),html('span','',q.segs.join(', ')),html('span','queue-kind',q.kind));queue.append(li);});
    if (!step || !step.status.length) status.append(html('span','empty','No active segments.'));
    else step.status.forEach((id,i)=>{
      const chip=html('span','chip'+(step.compare?.includes(id)?' compare':'')+(step.highlight?.added.includes(id)?' added':''));const swatch=html('i','swatch');swatch.style.setProperty('--segment-color',color(id,segments));chip.append(swatch,document.createTextNode(id));status.append(chip);
      if(step.kind==='compare' && step.compare && i<step.status.length-1 && step.compare.includes(id) && step.compare.includes(step.status[i+1])) status.append(html('span','question','?'));
    });
    document.getElementById('status-state').textContent=step?(step.statusPending?'PENDING UPDATE':'UPDATED'):'WAITING';
    document.getElementById('removed').textContent=step?.highlight?.removed.length?`Removed: ${step.highlight.removed.join(', ')}`:'';
    document.getElementById('event-point').textContent=step?.event?`${point(step.event)} · ${step.event.type}`:'No event selected.';
    for(const key of ['U','L','C']) document.getElementById('set-'+key.toLowerCase()).textContent=step?.event?.[key]?.join(', ') || '—';
    document.getElementById('found-count').textContent=`${step?.found.length || 0} FOUND`;
    if(!step?.found.length) found.append(html('span','empty','Intersections will appear here.'));
    else step.found.forEach(p=>found.append(html('span','chip',`${point(p)} · ${p.segs.join(', ')}`)));
  }
  return {canvas,panels,fmt};
})();
