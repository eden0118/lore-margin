/** Keep rendered Markdown tables semantic and scrollable inside the selected note. */
export function preparePreviewTables(root:HTMLElement,label:(index:number)=>string):()=>void{
 const wrappers:HTMLElement[]=[];
 for(const table of root.querySelectorAll('table')){
  if(table.closest('.nd-native-table-scroll'))continue;
  const parent=table.parentElement,wrapper=parent?.classList.contains('note-table-wrap')?parent:root.ownerDocument.createElement('div');wrapper.classList.add('nd-native-table-scroll');
  wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label',label(wrappers.length+1));
  if(table.parentElement!==wrapper){table.before(wrapper);wrapper.append(table);}wrappers.push(wrapper);
 }
 if(!wrappers.length)return ()=>{};
 const refresh=()=>{for(const wrapper of wrappers){const overflow=wrapper.clientWidth>0&&wrapper.scrollWidth> wrapper.clientWidth+1;wrapper.tabIndex=overflow?0:-1;wrapper.dataset.overflow=String(overflow);}};
 const observer=new ResizeObserver(refresh);for(const wrapper of wrappers)observer.observe(wrapper);refresh();
 return ()=>observer.disconnect();
}
