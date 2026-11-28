import {ItemView,type WorkspaceLeaf} from 'obsidian';
import {t} from './i18n';

/** Accept restored chapter leaves long enough to retire only this plugin's old view. */
export class RetiredNavigationView extends ItemView {
 private closed=false;
 private timer?:number;
 constructor(leaf:WorkspaceLeaf,private retiredType:string){super(leaf);}
 getViewType():string{return this.retiredType;}
 getDisplayText():string{return t('小說章節');}
 async onOpen():Promise<void>{
  this.closed=false;
  this.app.workspace.onLayoutReady(()=>{
   if(this.closed)return;
   this.timer=window.setTimeout(()=>{this.timer=undefined;if(!this.closed&&this.leaf.view===this)this.leaf.detach();},0);
  });
 }
 async onClose():Promise<void>{this.closed=true;if(this.timer!==undefined)window.clearTimeout(this.timer);this.timer=undefined;}
}
