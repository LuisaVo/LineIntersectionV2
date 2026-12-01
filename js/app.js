(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const presets = {
    lecture:'0,8,8,0\n8,6,0,2\n1,6,7,5\n-2,7,-2,1\n10,7,10,1',
    none:'0,8,1,1\n3,7,4,0\n6,9,7,2',
    many:'0,9,9,0\n1,0,8,9\n0,7,9,3\n2,9,7,0\n0,3,9,7',
    triple:'0,8,8,0\n0,0,8,8\n4,9,4,-1',
    horizontal:'0,5,8,5\n2,8,6,1\n7,9,1,0'
  };
  let segments=[], steps=[], index=0, mode='manual', paused=false, timer=null, predictionAnswered=false, seedEdited=false;
  const resultText = {none:'✗ No intersection',point:'✓ New event will be queued', 'already-known':'✓ Already known (in Q or reported)',above:'✗ Lies above the sweep line → ignored'};
  function stopTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
  function schedule(){stopTimer();if(mode==='auto'&&!paused&&steps.length&&index<steps.length-1) timer=setTimeout(()=>{index++;predictionAnswered=false;render();},1500/Number($('speed').value));}
  function validate(){
    const parsed=SweepEngine.parseSegments($('segments').value); segments=parsed.segments;
    const errors=parsed.errors.slice();
    if(segments.length>40) errors.push('Please use at most 40 segments for a readable visualization.');
    if(segments.length){const xs=segments.flatMap(s=>[s.x1,s.x2]),ys=segments.flatMap(s=>[s.y1,s.y2]);if(!Number.isFinite(Math.max(...xs)-Math.min(...xs))||!Number.isFinite(Math.max(...ys)-Math.min(...ys)))errors.push('Coordinate range is too large to draw; use smaller values.');}
    $('errors').textContent=errors.join('\n');
    $('play').disabled=errors.length>0||segments.length<2;
    $('input-note').textContent=errors.length?'Please correct the input above.':segments.length<2?'Add at least two valid segments to start.':`${segments.length} segments ready to explore.`;
    SweepView.canvas(errors.some(e=>e.includes('too large to draw'))?[]:segments,null); SweepView.panels(segments,null);
  }
  function render(){
    const running=steps.length>0, step=running?steps[index]:null;
    $('segments').readOnly=running; $('preset').disabled=running;$('random').disabled=running;$('count').disabled=running;$('seed').disabled=running;
    $('play').hidden=running;$('edit').hidden=!running;
    $('canvas-state').textContent=running?(step.kind==='done'?'SWEEP COMPLETE':'SWEEP IN PROGRESS'):'LIVE PREVIEW';
    $('back').disabled=!running||index===0;$('next').disabled=!running||index===steps.length-1;$('next-event').disabled=!running||!steps.slice(index+1).some(s=>s.kind==='event');$('restart').disabled=!running;
    $('manual').setAttribute('aria-pressed',String(mode==='manual'));$('auto').setAttribute('aria-pressed',String(mode==='auto'));
    $('pause').hidden=mode!=='auto'||!running;$('pause').disabled=running&&index===steps.length-1;$('pause').textContent=paused?'▶ Resume':'⏸ Pause';$('speed-wrap').hidden=mode!=='auto';$('speed-value').textContent=`${$('speed').value}×`;
    $('counter').textContent=running?`Step ${index+1} / ${steps.length}`:'Ready to start';$('progress').max=running?Math.max(1,steps.length-1):1;$('progress').value=running?index:0;$('progress-label').textContent=running?`${Math.round(index/Math.max(1,steps.length-1)*100)}%`:'0%';
    if(!running){$('phase').textContent='Ready when you are';$('message').textContent='Edit the segments to see a live preview, then press Play / Start.';$('warning').hidden=true;$('comparison-result').hidden=true;$('summary').hidden=true;$('prediction').hidden=true;validate();stopTimer();return;}
    const predict=mode==='manual'&&$('predict-toggle').checked&&step.kind==='compare'&&!predictionAnswered;
    $('phase').textContent=step.phase;$('message').textContent=predict?`Test adjacent neighbours ${step.compare.join(' and ')}. Make a prediction before revealing the result.`:step.message;
    $('warning').hidden=!step.warning||predict;$('warning').textContent=step.warning||'';
    $('comparison-result').hidden=step.kind!=='compare'||predict;$('comparison-result').textContent=resultText[step.compareResult]||'';
    $('prediction').hidden=!(mode==='manual'&&$('predict-toggle').checked&&step.kind==='compare');
    if(!predictionAnswered) $('prediction-feedback').textContent='';
    $('predict-yes').disabled=predictionAnswered;$('predict-no').disabled=predictionAnswered;
    $('summary').hidden=step.kind!=='done';
    if(step.kind==='done'){const tests=steps.filter(s=>s.kind==='compare').length;$('summary').textContent=`${segments.length} segments · ${step.found.length} distinct intersections · ${tests} neighbour tests vs ${segments.length*(segments.length-1)/2} brute-force pair tests. Neighbour tests may repeat as the sweep progresses.`;}
    SweepView.canvas(segments,step);SweepView.panels(segments,step);schedule();
  }
  function move(delta){if(!steps.length)return;index=Math.max(0,Math.min(steps.length-1,index+delta));predictionAnswered=false;render();}
  function reset(){stopTimer();steps=[];index=0;paused=false;predictionAnswered=false;render();}
  function setMode(value){mode=value;paused=false;predictionAnswered=false;render();}
  $('segments').value=presets.lecture;
  $('segments').addEventListener('input',validate);
  $('preset').addEventListener('change',()=>{$('segments').value=presets[$('preset').value];validate();});
  $('seed').addEventListener('input',()=>{seedEdited=true;});
  $('random').addEventListener('click',()=>{const n=Math.max(2,Math.min(40,Math.floor(Number($('count').value)||6)));$('count').value=n;let seed=Number($('seed').value);if(!Number.isFinite(seed))seed=0;if(!seedEdited)seed=(seed+1)>>>0;seedEdited=false;$('seed').value=seed;$('segments').value=SweepEngine.formatSegments(SweepEngine.randomSegments(n,seed));validate();});
  $('play').addEventListener('click',()=>{validate();if($('play').disabled)return;try{steps=SweepEngine.computeSteps(segments);if(!steps.length)throw Error('The engine returned no steps.');index=0;paused=false;predictionAnswered=false;render();}catch(e){steps=[];$('errors').textContent=`Could not start the sweep: ${e.message}`;}});
  $('edit').addEventListener('click',reset);$('back').addEventListener('click',()=>move(-1));$('next').addEventListener('click',()=>move(1));
  $('next-event').addEventListener('click',()=>{const next=steps.findIndex((s,i)=>i>index&&s.kind==='event');if(next>=0){index=next;predictionAnswered=false;render();}});
  $('restart').addEventListener('click',()=>{index=0;paused=false;predictionAnswered=false;render();});
  $('manual').addEventListener('click',()=>setMode('manual'));$('auto').addEventListener('click',()=>setMode('auto'));
  $('pause').addEventListener('click',()=>{paused=!paused;render();});$('speed').addEventListener('input',render);$('predict-toggle').addEventListener('change',render);
  function predict(answer){const step=steps[index],correct=step.compareResult==='point';predictionAnswered=true;$('prediction-feedback').textContent=answer===correct?'✓ Correct!':'✗ Not quite — see the result below.';render();}
  $('predict-yes').addEventListener('click',()=>predict(true));$('predict-no').addEventListener('click',()=>predict(false));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(steps.length){e.preventDefault();reset();}return;}if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.target.isContentEditable||(e.target.tagName==='BUTTON' && e.key===' '))return;if(e.key==='ArrowRight'||e.key===' '){e.preventDefault();move(1);}else if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}});
  render();
})();
