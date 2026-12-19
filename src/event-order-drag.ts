import type {EventMove} from './event-order';

/** The cards stay put while dragging, so painted card halves are stable drop targets in either layout. */
export function eventOrderDrag(region:HTMLElement,viewport:HTMLElement,move:(request:EventMove)=>void,settled:()=>void) {
 const doc=region.ownerDocument,win=doc.defaultView!;
 const listeners=new AbortController(),{signal}=listeners;
 let drag:{id:number;handle:HTMLElement;source:HTMLElement;path:string;startX:number;startY:number;x:number;y:number;started:boolean}|undefined;
 let target:HTMLElement|undefined,side:EventMove['side']='before',frame=0,lastTime=0;
 const mark=(next?:HTMLElement,nextSide:EventMove['side']='before')=>{
  if(target===next&&side===nextSide)return;
  target?.removeAttribute('data-drop-side');target=next;side=nextSide;
  if(target)target.dataset.dropSide=side;
 };
 const locate=()=>{
  if(!drag?.started)return;
  const hit=doc.elementFromPoint(drag.x,drag.y)?.closest<HTMLElement>('[data-event-drop]');
  if(!hit||!region.contains(hit)||hit.dataset.eventDrop===drag.path){mark();return;}
  const rect=hit.getBoundingClientRect();
  mark(hit,hit.dataset.edge==='previous'?'before':hit.dataset.edge==='next'?'after':drag.y<rect.top+rect.height/2?'before':'after');
 };
 const finish=()=>{
  const active=drag;drag=undefined;mark();win.cancelAnimationFrame(frame);lastTime=0;
  region.classList.remove('is-event-dragging');
  active?.source.removeAttribute('data-dragging');
  doc.removeEventListener('keydown',escape,true);
  if(active?.handle.hasPointerCapture(active.id))active.handle.releasePointerCapture(active.id);
 };
 const escape=(event:KeyboardEvent)=>{if(drag&&event.key==='Escape'){event.preventDefault();event.stopPropagation();finish();settled();}};
 const tick=(time:number)=>{
  if(!drag?.started)return;
  const {top,bottom,left,right,height}=viewport.getBoundingClientRect(),edge=Math.min(56,height/3);
  if(lastTime&&edge&&drag.x>=left&&drag.x<=right){
   const speed=drag.y<top+edge?Math.max(-1,(drag.y-top-edge)/edge):drag.y>bottom-edge?Math.min(1,(drag.y-bottom+edge)/edge):0;
   const before=viewport.scrollTop;
   if(speed)viewport.scrollTop+=speed*Math.min(32,time-lastTime)*0.8;
   if(before!==viewport.scrollTop)locate();
  }
  lastTime=time;frame=win.requestAnimationFrame(tick);
 };
 region.addEventListener('pointerdown',event=>{
  const handle=(event.target as Element).closest<HTMLElement>('.nd-event-grip'),source=handle?.closest<HTMLElement>('[data-event-drop]');
  if(drag||!event.isPrimary||event.button!==0||!handle||!source?.dataset.eventDrop)return;
  event.preventDefault();handle.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,handle,source,path:source.dataset.eventDrop,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,started:false};
  doc.addEventListener('keydown',escape,true);
 },{signal});
 region.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  drag.x=event.clientX;drag.y=event.clientY;
  if(!drag.started){
   if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<5)return;
   drag.started=true;drag.source.dataset.dragging='';region.classList.add('is-event-dragging');
   frame=win.requestAnimationFrame(tick);
  }
  locate();
 },{signal});
 region.addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  drag.x=event.clientX;drag.y=event.clientY;locate();
  const anchor=target?.dataset.eventDrop,request=drag.started&&anchor?{path:drag.path,anchor,side}:undefined;
  finish();if(request)move(request);settled();
 },{signal});
 for(const type of ['pointercancel','lostpointercapture'] as const)region.addEventListener(type,event=>{if(drag?.id===event.pointerId){finish();settled();}},{signal});
 return {tracking:()=>drag!==undefined,dispose:()=>{finish();listeners.abort();}};
}
