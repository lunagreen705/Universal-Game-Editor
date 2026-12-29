"""Real Chromium offline world authoring and read-only path/schedule preview."""
import json,os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    temp=Path(t);harness=temp/'world.html'
    scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','world-map.js','world-map-ui.js']
    fixture='''const project=UGE.fresh();
project.characters=[{id:'hero',name:'Hero'},{id:'npc',name:'Merchant'}];
const r=project.rpg=UGERPG.empty();
r.locations=[{id:'town',name:'Town'},{id:'market',name:'Market'},{id:'forest',name:'Forest'}];
r.routes=[{id:'north',from:'town',to:'market',minutes:20},{id:'east',from:'market',to:'forest',minutes:30}];
const actor=(id,schedule=[])=>({id,character:id,stats:{},items:{},coins:0,location:'town',equipment:{},schedule,skills:[]});
r.actors=[actor('hero'),actor('npc',[{start:60,end:120,location:'market'}])];
window.project=project;window.snapshot=UGERPG.initial(project,15);
window.mountWorld=()=>{window.world=UGEWorldMapUI.mount(document.querySelector('#map'),{project,state:window.snapshot,onChange:()=>{window.snapshot=null;mountWorld();}});};
mountWorld();'''
    harness.write_text('<!doctype html><html><head><meta charset="UTF-8"><style>body{background:#151b20;color:#fff;font:15px sans-serif}label{display:block}button,input,select{padding:5px}.subcard{padding:8px;border:1px solid #aaa;margin:5px}</style></head><body><main id="map"></main>'+''.join('<script src="'+(root/'src'/s).as_uri()+'"></script>' for s in scripts)+'<script>'+fixture+'</script></body></html>',encoding='utf8')
    exe=os.environ.get('CHROMIUM_PATH');browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=browser.new_context(offline=True,viewport={'width':1300,'height':900}).new_page()
    errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda q:requests.append(q.url));page.on('dialog',lambda d:d.accept())
    page.goto(harness.as_uri())
    ui=page.locator('#map')
    def label(name):return ui.get_by_label(name,exact=True)
    def button(name):return ui.get_by_role('button',name=name,exact=True)
    def set_value(name,value):
        f=label(name);f.fill(str(value));f.press('Tab')
    def project_state():return page.evaluate('JSON.parse(JSON.stringify(window.project))')
    def actual_state():return page.evaluate('JSON.parse(JSON.stringify(window.snapshot))')
    world_before=project_state();initial=actual_state()
    assert ui.locator('[data-world-location]').count()==3
    assert ui.locator('[data-world-route]').count()==2
    ui.locator('[data-world-location="market"]').press('Enter')
    assert label('規劃起點').input_value()=='market'
    label('規劃起點').select_option('town');label('規劃終點').select_option('forest')
    button('規劃最短路線').click()
    assert '50 分鐘，2 段' in ui.locator('[data-world-path-status]').inner_text()
    steps=ui.locator('[data-world-path-steps]').inner_text()
    assert 'Town → Market' in steps and 'Market → Forest' in steps
    assert actual_state()==initial and project_state()==world_before
    label('路線規劃模式').select_option('actual');label('快照旅行角色').select_option('hero')
    button('規劃最短路線').click();assert '精確 RPG 快照試算（未執行）' in ui.locator('[data-world-path-status]').inner_text()
    assert '未執行任何動作' in ui.locator('[data-world-path-steps]').inner_text()
    assert label('規劃起點').is_disabled()
    label('快照旅行角色').select_option('npc');button('規劃最短路線').click()
    assert 'scheduled NPC cannot travel manually' in ui.locator('[data-world-path-status]').inner_text()
    assert actual_state()==initial
    set_value('預覽累積分鐘',60)
    assert '假定時鐘' in ui.locator('[data-world-clock]').inner_text()
    assert 'Market；基礎地點：Town；依每日行程' in ui.locator('[data-world-occupancy]').inner_text()
    button('使用目前 RPG 時間').click()
    assert '目前 RPG 時鐘（唯讀）' in ui.locator('[data-world-clock]').inner_text()
    page.evaluate("window.snapshot=UGERPG.apply(project,window.snapshot,{type:'wait',minutes:60}).state;window.world.updateState(window.snapshot)")
    assert label('預覽累積分鐘').input_value()=='60'
    assert '01:00' in ui.locator('[data-world-clock]').inner_text()
    assert project_state()==world_before
    ui.get_by_text('作者世界資料編輯（按鈕才提交）',exact=True).click()
    set_value('新地點 ID（空白自動）','new_area');set_value('新地點名稱','New Area')
    assert len(project_state()['rpg']['locations'])==3
    button('新增世界地點').click()
    assert len(project_state()['rpg']['locations'])==4
    assert any(x['id']=='new_area' for x in project_state()['rpg']['locations'])
    assert actual_state() is None
    # Root-style re-mount after explicit update may collapse author section.
    def open_edits():
        detail=ui.get_by_text('作者世界資料編輯（按鈕才提交）',exact=True)
        if not detail.evaluate('(e)=>e.parentNode.open'):detail.click()
    open_edits();label('路線起點').select_option('forest');label('路線終點').select_option('new_area');set_value('路線耗時分鐘',15)
    button('儲存單向路線').click()
    assert any(q['from']=='forest' and q['to']=='new_area' and q['minutes']==15 for q in project_state()['rpg']['routes'])
    open_edits();label('要編輯行程的角色').select_option('npc')
    button('新增草稿時段').click();label('時段 2 地點').select_option('forest')
    assert len(next(a for a in project_state()['rpg']['actors'] if a['id']=='npc')['schedule'])==1
    button('儲存每日行程').click()
    sched=next(a for a in project_state()['rpg']['actors'] if a['id']=='npc')['schedule']
    assert sched==[{'start':60,'end':120,'location':'market'},{'start':120,'end':180,'location':'forest'}]
    open_edits();label('要編輯的世界地點').select_option('market');before=project_state();button('移除世界地點').click()
    assert 'referenced' in ui.locator('[data-world-edit-status]').inner_text()
    assert project_state()==before
    assert not errors,errors
    assert all(url.startswith(('file:','data:','blob:')) for url in requests),requests
    browser.close()
print('OK offline world workspace: keyboard map selection, directed path and exact read-only RPG preview, daily schedule/actual clock, explicit author edits and reference refusal.')
