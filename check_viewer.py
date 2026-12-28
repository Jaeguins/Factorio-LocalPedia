from pathlib import Path
import subprocess, tempfile
browser = Path('C:/Program Files/Google/Chrome/Application/chrome.exe')
with tempfile.TemporaryDirectory(dir='data') as d:
    tmp = Path(d).resolve()
    test = tmp/'test.html'
    html = Path('FactorioPlanets.html').read_bytes()
    test.write_bytes(html.replace(b'start().catch(error)',"""start().then(async()=>{
    const assert=(x,msg)=>{if(!x)throw Error(msg)}
    assert(document.querySelector('h1').textContent.includes('전자 회로'),'initial')
    await document.querySelector('.hero img').decode()
    $('query').value='철판';search()
    $('list').querySelector('button').click()
    assert(historyList[pos]==='item:iron-plate','search')
    assert($('detail').textContent.includes('소비 제작법'),'links')
    $('detail').querySelector('[data-key="recipe:iron-plate"]').click()
    assert($('detail').textContent.includes('3.2초'),'recipe')
    $('back').click()
    assert(historyList[pos]==='item:iron-plate','back')
    $('plannerTab').click()
    assert(!$('workspace').hidden,'plan')
    assert(!$('workspace').querySelector('.warning'),$('workspace').innerText)
    const solved=matrixPlan(plan().lines.map(lineData),plan().targets)
    assert(Math.abs(solved.rates[1]-1.5)<1e-7,'cable')
    assert(solved.flows.find(x=>x.k==='item:iron-ore').supply===1,'ore')
    assert(validProject(JSON.parse(JSON.stringify(project))),'round trip')
    const click=a=>document.querySelector('[data-act="'+a+'"]').click()
    click('new')
    click('book')
    visit('recipe:iron-gear-wheel')
    click('add|iron-gear-wheel')
    assert(plan().lines.length===1,'add')
    const field=document.querySelector('[data-field="target|item:iron-gear-wheel"]')
    field.value=300;field.dispatchEvent(new Event('change',{bubbles:true}))
    assert(plan().targets['item:iron-gear-wheel']===5,'target')
    assert($('workspace').textContent.includes('3.33333 / 4'),'machine count '+$('workspace').innerText)
    assert(JSON.parse(localStorage.getItem(storeKey)).zones.length===2,'local save')
    click('expand')
    assert(plan().lines[1].recipe==='iron-plate','expand')
    assert(!$('workspace').querySelector('.warning'),'expanded solve')
    const oil=['advanced-oil-processing','heavy-oil-cracking','light-oil-cracking'].map(makeLine).map(lineData)
    const oilAnswer=matrixPlan(oil,{'fluid:petroleum-gas':97.5},{},false)
    assert(Math.abs(oilAnswer.rates[0]-1)<1e-6,'oil '+JSON.stringify(oilAnswer.rates))
    document.body.innerHTML='TEST-PASSED'
    }).catch(e=>document.body.textContent='FAILED '+e.stack)""".encode()))
    result=subprocess.run([browser,'--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+str(tmp/'profile'),'--virtual-time-budget=15000','--dump-dom',test.as_uri()],capture_output=True,timeout=70)
    print(result.stdout[-400:].decode(errors='replace'), result.stderr[-300:].decode(errors='replace'))
    assert b'<body>TEST-PASSED' in result.stdout

