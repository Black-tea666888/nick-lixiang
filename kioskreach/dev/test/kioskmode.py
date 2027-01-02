"""Opens the kiosk map instead of "What's around", for tests written for it. test/life.py covers the new home."""
from playwright.sync_api import Browser,BrowserContext
_n=BrowserContext.new_page
JS="""try{const k='kioskreach-pref',p=JSON.parse(localStorage[k]||'{}');if(!p.mode){p.mode='kiosk';localStorage[k]=JSON.stringify(p)}}catch(e){}"""
def new_page(self,*a,**k):self.add_init_script(JS);return _n(self,*a,**k)
BrowserContext.new_page=new_page
_b=Browser.new_page
def new_page2(self,*a,**k):
    g=_b(self,*a,**k);g.add_init_script(JS);return g
Browser.new_page=new_page2
