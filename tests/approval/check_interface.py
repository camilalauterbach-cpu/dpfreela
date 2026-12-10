import asyncio,json,time,base64
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
ROOT=Path('/tmp/browser/approval'); screenshots=ROOT/'screenshots';screenshots.mkdir(exist_ok=True)
fixture=json.loads((ROOT/'fixture.json').read_text())
user={'id':'10000000-0000-4000-8000-000000000001','aud':'authenticated','role':'authenticated','email':'homologacao@example.invalid','email_confirmed_at':'2026-01-01T00:00:00Z','created_at':'2026-01-01T00:00:00Z','app_metadata':{'provider':'email','providers':['email']},'user_metadata':{}}
def enc(x): return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
token=enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':user['id'],'aud':'authenticated','role':'authenticated','exp':int(time.time())+3600})+'.assinatura-ficticia'
session={'access_token':token,'refresh_token':'ficticio-apenas-teste-local','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await browser.new_context();page=await context.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(e.stack))
  async def route(reqroute):
   request=reqroute.request;parts=urlsplit(request.url)
   if '/auth/v1/' in parts.path:
    body=session if '/token' in parts.path else user
    await reqroute.fulfill(status=200,json=body);return
   if '/rest/v1/' in parts.path:
    response=await context.request.fetch('http://127.0.0.1:55440'+parts.path+('?' + parts.query if parts.query else ''),method=request.method,headers={'accept':request.headers.get('accept','application/json'),'content-type':'application/json'},data=request.post_data)
    await reqroute.fulfill(response=response);return
   if '/functions/v1/' in parts.path:
    await reqroute.fulfill(status=200,json={'ok':True,'result':{'summary':'Teste isolado','risk':'baixo','duplicates':[],'divergences':[],'recommendation':'Conferir'},'candidates':0});return
   if '/storage/v1/' in parts.path:
    await reqroute.fulfill(status=200,json=[]);return
   await reqroute.continue_()
  await page.route('**/*',route)
  await page.goto('http://localhost:8080',wait_until='domcontentloaded')
  await page.evaluate('(s)=>localStorage.setItem("sb-haqoulzaandgcwnbrytz-auth-token",JSON.stringify(s))',session)
  await page.goto('http://localhost:8080/events/'+fixture['event'],wait_until='domcontentloaded')
  await page.wait_for_timeout(1800)
  close=page.get_by_role('button',name='Fechar',exact=True)
  if await close.count(): await close.first.click()
  await page.screenshot(path=str(screenshots/'1_event.png'))
  await page.get_by_role('tab',name='Cadastros',exact=True).click()
  await page.get_by_role('button',name='Aprovar',exact=True).first.wait_for()
  await page.screenshot(path=str(screenshots/'2_submissions.png'))
  row=page.locator('[data-submission-id="'+fixture['submission']+'"]')
  await row.get_by_role('button',name='Aprovar',exact=True).click()
  await page.get_by_role('button',name='Sim, completar',exact=True).click()
  await page.get_by_text('Chave Pix PJ inválida.',exact=False).first.wait_for()
  await page.screenshot(path=str(screenshots/'3_invalid_pix.png'))
  await row.get_by_role('button',name='Revisar dados',exact=True).click()
  await page.get_by_label('Chave Pix PJ',exact=True).fill('33.000.167/0001-01')
  await page.get_by_label('Justificativa',exact=True).fill('Correção autorizada em teste fictício')
  await page.get_by_role('button',name='Salvar revisão',exact=True).click()
  await page.get_by_role('dialog').wait_for(state='hidden')
  await page.wait_for_timeout(800)
  await row.get_by_role('button',name='Aprovar',exact=True).click()
  print('confirmation',await page.get_by_role('alertdialog').inner_text())
  await page.get_by_role('button',name='Sim, completar',exact=True).click()
  await page.wait_for_url('**/workers/'+fixture['worker'])
  await page.get_by_role('heading',name='Pessoa Fictícia Homologação',exact=True).wait_for()
  await page.get_by_role('tab',name='Pagamento',exact=True).click()
  await page.get_by_role('button',name='Gerenciar dados bancários / Pix',exact=True).click()
  await page.wait_for_timeout(600)
  await page.screenshot(path=str(screenshots/'4_worker.png'))
  await page.get_by_role('button',name='Preencher dados bancários',exact=True).click()
  await page.wait_for_timeout(400)
  assert await page.get_by_placeholder('Informe a chave',exact=True).input_value()=='52998224725'
  await page.screenshot(path=str(screenshots/'7_saved_pf.png'))
  print('PF Pix read back:',await page.get_by_placeholder('Informe a chave',exact=True).input_value())
  await page.get_by_role('combobox').first.click()
  await page.get_by_role('option',name='PJ · Pix 33000167000101',exact=True).click()
  await page.wait_for_function("document.querySelector('input[placeholder=\"Informe a chave\"]')?.value==='33000167000101'")
  assert await page.get_by_placeholder('Informe a chave',exact=True).input_value()=='33000167000101'
  await page.screenshot(path=str(screenshots/'8_saved_pj.png'))
  print('PJ Pix read back:',await page.get_by_placeholder('Informe a chave',exact=True).input_value())
  print('approved worker UI',page.url)
  await page.goto('http://localhost:8080/events/'+fixture['event'],wait_until='domcontentloaded')
  await page.get_by_role('tab',name='Cadastros',exact=True).click()
  await page.get_by_role('button',name='Aprovar',exact=True).click()
  await page.get_by_text('CNPJ divergente: a aprovação está bloqueada.',exact=False).wait_for()
  assert await page.get_by_role('button',name='Sim, completar',exact=True).is_disabled()
  await page.screenshot(path=str(screenshots/'5_cnpj_conflict.png'))
  await page.get_by_role('button',name='Não',exact=True).click()
  await page.set_viewport_size({'width':390,'height':844})
  await page.get_by_role('button',name='Revisar dados',exact=True).click()
  await page.wait_for_timeout(400)
  await page.screenshot(path=str(screenshots/'6_mobile_review.png'))
  assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
  print('CNPJ divergence blocked; mobile has no horizontal overflow; runtime errors',errors)
  assert not errors

  await browser.close()
asyncio.run(main())
