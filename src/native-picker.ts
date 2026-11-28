import {FuzzySuggestModal, type App, type FuzzyMatch} from 'obsidian';
import {t} from './i18n';

export interface NoteChoice {path:string;subpath:string;label:string}

/** Host owns the overlay, keyboard selection, dismissal and focus containment. */
export class NativeNotePicker extends FuzzySuggestModal<NoteChoice> {
 constructor(app:App,private choices:NoteChoice[],label:string,private choose:(choice:NoteChoice)=>void){
  super(app);this.limit=60;this.setPlaceholder(label);this.inputEl.setAttribute('aria-label',label);
  this.inputEl.spellcheck=false;this.inputEl.setAttribute('autocapitalize','none');this.inputEl.setAttribute('autocorrect','off');
  this.emptyStateText=t('沒有符合的筆記。');
 }
 getItems():NoteChoice[]{return this.choices;}
 getItemText(item:NoteChoice):string{return item.label+' '+item.path+item.subpath;}
 renderSuggestion(match:FuzzyMatch<NoteChoice>,el:HTMLElement):void{
  el.createDiv({text:match.item.label});
  if(this.choices.some(other=>other!==match.item&&other.label===match.item.label))el.createDiv({cls:'suggestion-note',text:match.item.path+match.item.subpath});
 }
 onChooseItem(item:NoteChoice):void{this.choose(item);}
}
