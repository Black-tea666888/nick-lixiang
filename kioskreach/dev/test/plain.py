"""Opens every folded section and keeps the bottom menu, for tests that are about something else. test/fold.py covers the folding itself."""
from playwright.sync_api import BrowserContext
_new=BrowserContext.new_page
JS="""(()=>{const k='kioskreach-pref';try{const p=JSON.parse(localStorage[k]||'{}');p.navfix=true;localStorage[k]=JSON.stringify(p)}catch(e){}
addEventListener('DOMContentLoaded',()=>document.querySelectorAll('.fold').forEach(d=>d.open=true))})()"""
def new_page(self,*a,**k):self.add_init_script(JS);return _new(self,*a,**k)
BrowserContext.new_page=new_page
