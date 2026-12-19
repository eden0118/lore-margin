export interface OrderedEvent {path:string;order:number|null}
export interface EventMove {path:string;anchor:string;side:'before'|'after'}
export interface EventOrderChange {path:string;previous:number|null;order:number}
const LOCAL_WINDOW=60;

/** Input is the full, active composition sequence, not the current search or page. */
export function planEventMove(events:readonly OrderedEvent[],move:EventMove):EventOrderChange[]|null {
 const from=events.findIndex(note=>note.path===move.path),anchor=events.findIndex(note=>note.path===move.anchor);
 if(from<0||anchor<0||from===anchor)return [];
 const to=anchor+Number(move.side==='after')-Number(from<anchor);
 if(to===from)return [];
 const desired=events.slice(),[moved]=desired.splice(from,1);
 desired.splice(to,0,moved!);
 const spread=(start:number,end:number):EventOrderChange[]|undefined=>{
  const left=desired[start-1],right=desired[end],width=end-start;
  if(left?.order===null)return;
  const low=left?.order??-1,high=right?.order??(Number.MAX_SAFE_INTEGER+1);
  if(high-low<=width)return;
  const step=Math.min(10,Math.floor((high-low)/(width+1)));
  return desired.slice(start,end).flatMap((note,i)=>{
   const order=low+step*(i+1);
   return note.order===order?[]:[{path:note.path,previous:note.order,order}];
  });
 };
 for(let width=1;width<=Math.min(LOCAL_WINDOW,desired.length);width++){
  for(let start=Math.max(0,to-width+1);start<=Math.min(to,desired.length-width);start++){
   const changes=spread(start,start+width);
   if(changes)return changes;
  }
 }
 // A long run of unranked or duplicate notes can span pages. Expand linearly instead of
 // repeatedly trying every interval, and keep all notes beyond the affected run untouched.
 let start=to,end=to+1;
 while(start>0||end<desired.length){
  if(start>0)start--;
  if(desired[start-1]?.order!==null&&end<desired.length)end++;
  const changes=spread(start,end);if(changes)return changes;
 }
 return null;
}

/** Undo only completed writes. Continue restoring independent files if one restore fails. */
export async function saveEventOrder<T>(changes:readonly EventOrderChange[],write:(change:EventOrderChange)=>Promise<T>,restore:(change:EventOrderChange,receipt:T)=>Promise<void>,confirm:()=>void):Promise<void>{
 const completed:{change:EventOrderChange;receipt:T}[]=[];
 try{for(const change of changes)completed.push({change,receipt:await write(change)});confirm();}
 catch(error){
  const failures:unknown[]=[];
  for(const {change,receipt} of completed.reverse())try{await restore(change,receipt);}catch(failure){failures.push(failure);}
  if(failures.length)throw new AggregateError([error,...failures]);
  throw error;
 }
}
