import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNativeNote,type NativeNote} from '../src/native-model';
import {familyNotes,pathSearch,relationRows,relationshipGraph} from '../src/native-relations';
const book='Novel/作品';
function person(name:string,links:Record<string,string[]>={}):NativeNote{return parseNativeNote(book+'/Character/'+name+'.md',book,{'nd-type':'character','nd-id':name,...links}).note!;}
function world(name:string,kind='family'):NativeNote{return parseNativeNote(book+'/Faction/'+name+'.md',book,{'nd-type':'world-setting','nd-id':name,'nd-setting-kind':kind}).note!;}
const resolve=(value:string)=>({path:value.slice(2,-2)}),link=(note:NativeNote)=>'[['+note.path+']]';
test('relations show parents and children with provenance without inventing siblings',()=>{
 const father=person('父親'),a=person('甲',{'nd-parents':[link(father)]}),b=person('乙',{'nd-parents':[link(father)]});const rows=relationRows(father,[father,a,b],resolve);assert.deepEqual(rows.map(row=>row.label),['子女','子女']);assert(rows.every(row=>row.reverse&&row.source===row.target));
 assert(!relationRows(a,[father,a,b],resolve).some(row=>row.label==='兄弟姊妹'));assert.equal(relationRows(a,[father,a,b],resolve)[0]?.source,a.path);
});
test('family highlighting uses resolved exact paths with context and no cross-book inclusion',()=>{
 const family=world('林家'),nation=world('霧國','country'),a=person('甲',{'nd-families':[link(family)],'nd-countries':[link(nation)]}),b=person('乙',{'nd-spouses':[link(a)]}),foreign={...person('外人'),path:'Novel/別部/Character/外人.md'};
 const notes=[family,nation,a,b,foreign],plan=relationshipGraph(notes,book,family.path,family.path,resolve);assert.deepEqual(new Set(plan.familyMembers),new Set([family.path,a.path]));assert(!plan.paths.includes(b.path));assert(!plan.paths.includes(nation.path));assert(!plan.paths.includes(foreign.path));
 const regex=new RegExp(plan.groupQuery.slice(6,-1));assert(regex.test(a.path));assert(!regex.test(a.path.replace('甲','甲乙')));assert.deepEqual(familyNotes(notes,resolve).map(n=>n.path),[family.path]);
});
test('graph search escapes special regex paths and caps nodes with a visible count',()=>{
 const path='Novel/作品 (a)/Character/甲+乙.md';assert(new RegExp(pathSearch([path]).slice(6,-1)).test(path));
 const family=world('大家族'),people=Array.from({length:500},(_,i)=>person(String(i),{'nd-families':[link(family)]}));const plan=relationshipGraph([family,...people],book,family.path,family.path,resolve);assert.equal(plan.paths.length,300);assert.equal(plan.total,501);assert.equal(plan.truncated,201);assert.throws(()=>relationshipGraph([family],book,'outside.md','',resolve));
});

test('chapter family references do not turn chapters into family members',()=>{
 const family=world('林家'),member=person('甲',{'nd-families':[link(family)]});
 const chapter=parseNativeNote(book+'/Chapter/001.md',book,{'nd-type':'chapter','nd-id':'chapter-1','nd-families':[link(family)]}).note!;
 const rows=relationRows(family,[family,member,chapter],resolve);
 assert.deepEqual(rows.filter(row=>row.label==='家族成員').map(row=>row.target),[member.path]);
 const plan=relationshipGraph([family,member,chapter],book,family.path,family.path,resolve);assert(!plan.familyMembers.includes(chapter.path));
});

test('organization membership is typed separately from territory and has explicit reverse provenance',()=>{
 const organization=world('Organization/斥候署','organization'),territory=world('Territory/北領','territory');
 const member=person('成員',{'nd-organizations':[link(organization)],'nd-territories':[link(territory)]});const notes=[organization,territory,member];
 const forward=relationRows(member,notes,resolve);assert(forward.some(row=>row.label==='組織'&&row.target===organization.path&&!row.error));assert(forward.some(row=>row.label==='領地'&&row.target===territory.path));
 const reverse=relationRows(organization,notes,resolve);assert.equal(reverse.filter(row=>row.label==='組織成員').length,1);assert.equal(reverse[0]?.source,member.path);assert.equal(reverse[0]?.reverse,true);
 const wrong=person('錯誤目標'),bad=person('錯誤關係',{'nd-organizations':[link(wrong)]});assert(relationRows(bad,[bad,wrong],resolve).some(row=>row.error));
 const graph=relationshipGraph(notes,book,member.path,'',resolve);assert(graph.paths.includes(organization.path));assert(graph.paths.includes(territory.path));assert.deepEqual(graph.familyMembers,[]);
});

test('serving a family adds a named reverse relation and graph context without family membership',()=>{
 const family=world('林家'),organization=world('Organization/斥候署','organization'),employer=person('雇主'),member=person('成員',{'nd-families':[link(family)]}),servant=person('侍從',{'nd-serves':[link(family),link(employer),link(organization)]});
 const notes=[family,organization,employer,member,servant],rows=relationRows(servant,notes,resolve);
 assert.equal(rows.filter(row=>row.label==='服務對象'&&!row.error).length,2);assert(rows.some(row=>row.value===link(organization)&&row.error));
 const reverse=relationRows(family,notes,resolve);assert(reverse.some(row=>row.label==='效力人物'&&row.target===servant.path&&row.reverse));assert(!reverse.some(row=>row.label==='家族成員'&&row.target===servant.path));
 const graph=relationshipGraph(notes,book,family.path,family.path,resolve);assert(!graph.paths.includes(servant.path));assert(!graph.familyMembers.includes(servant.path));assert.deepEqual(new Set(graph.familyMembers),new Set([family.path,member.path]));
 const territory=world('北領','territory'),bad=person('錯誤',{'nd-serves':[link(territory)]});assert(relationRows(bad,[bad,territory],resolve).some(row=>row.error));assert(!relationRows(territory,[bad,territory],resolve).some(row=>row.label==='效力人物'));assert(!relationshipGraph([bad,territory],book,bad.path,'',resolve).paths.includes(territory.path));
});


test('family focus excludes setting references and unrelated two-hop neighbors, including when they precede members',()=>{
 const family=world('家族'),country=world('國家','country'),other=world('另一家族');
 country.links['nd-families']=[link(family)];
 const member=person('甲',{'nd-families':[link(family)],'nd-spouses':[link(person('配偶'))]}),spouse=person('配偶'),service=person('侍女',{'nd-serves':[link(family)]}),archived={...person('封存',{'nd-families':[link(family)]}),archived:true};
 const notes=[country,spouse,service,archived,other,family,member];
 const plan=relationshipGraph(notes,book,family.path,family.path,resolve);
 assert.deepEqual(plan.paths,[family.path,member.path]);assert.equal(plan.familyFocus,true);
 assert.deepEqual(plan.familyMembers,plan.paths);assert.throws(()=>relationshipGraph(notes,book,country.path,country.path,resolve));
 assert(!familyNotes(notes,resolve).some(n=>n.path===country.path));
 const general=relationshipGraph(notes,book,member.path,'',resolve);assert(general.paths.includes(spouse.path));
});

test('family focus supports zero members and deterministically prioritizes members under the cap',()=>{
 const family=world('家族'),members=['丙','乙','甲'].map(name=>person(name,{'nd-families':[link(family)]}));
 const first=relationshipGraph([family,...members],book,family.path,family.path,resolve,2),second=relationshipGraph([family,...members.reverse()],book,family.path,family.path,resolve,2);
 assert.deepEqual(first,second);assert.equal(first.total,4);assert.equal(first.truncated,2);assert.equal(first.paths[0],family.path);
 const empty=relationshipGraph([family],book,family.path,family.path,resolve);assert.deepEqual(empty.paths,[family.path]);
});


test('a character graph includes only incoming and outgoing one-hop relations, with no shared-country expansion',()=>{
 const country=world('國家','country'),family=world('家族'),parent=person('父親'),center=person('本人',{'nd-countries':[link(country)],'nd-families':[link(family)],'nd-parents':[link(parent)]}),other=person('同國人',{'nd-countries':[link(country)]}),child=person('子女',{'nd-parents':[link(center)]}),servant=person('貼身侍女',{'nd-serves':[link(center)]});
 const plan=relationshipGraph([country,family,parent,center,other,child,servant],book,center.path,'',resolve);
 assert.deepEqual(new Set(plan.paths),new Set([center.path,country.path,family.path,parent.path,child.path,servant.path]));assert(!plan.paths.includes(other.path));
});
