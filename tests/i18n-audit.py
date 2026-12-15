# Переклади: у кожній мові є всі ключі I18N, а в DOM не лишається українського тексту. python3 tests/i18n-audit.py
import os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.dirname(__file__)+'/..'); fails=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files']); pg=b.new_page(viewport={'width':430,'height':900})
    pg.goto('file://'+ROOT+'/index.html'); pg.wait_for_timeout(1000)
    for l in ['en','ko','ja','zh','es']:
        miss=pg.evaluate("l=>Object.keys(I18N.ua).filter(k=>I18N[l][k]===undefined)",l)
        pg.evaluate("l=>{lang=l; applyI18n&&applyI18n();}",l); pg.wait_for_timeout(250)
        dom=pg.evaluate("""()=>{var out=new Set(),w=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT),n;
          while(n=w.nextNode()){ if(n.nodeType===3){ if(n.parentNode.tagName!=='SCRIPT'&&n.parentNode.tagName!=='STYLE'&&TR_CYR.test(n.nodeValue)) out.add(n.nodeValue.trim().slice(0,80)); }
            else ['title','placeholder','aria-label'].forEach(a=>{var v=n.getAttribute&&n.getAttribute(a); if(v&&TR_CYR.test(v)) out.add('['+a+'] '+v.slice(0,80));}); }
          return Array.from(out);}""")
        print('%s: бракує ключів %d, українського тексту в DOM %d'%(l,len(miss),len(dom)))
        for x in miss[:10]+dom[:10]: print('   ',x)
        if miss or dom: fails.append(l)
    b.close()
print('FAILS: '+', '.join(fails) if fails else 'ALL PASS'); raise SystemExit(1 if fails else 0)
