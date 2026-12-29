"""Real offline browser tests for typed RPG actions, explicit sequence edits, and safety."""
import os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    h=Path(tmp)/'h.html'
    scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','rpg-event-ui.js']
    fixture="""const project=UGE.fresh();project.characters=[{id:'hero',name:'Hero'},{id:'vendor',name:'Vendor'},{id:'npc',name:'NPC'}];
const r=project.rpg=UGERPG.empty();
r.stats=[{id:'hp',name:'HP',min:0,max:100,initial:50},{id:'power',name:'Power',min:0,max:100,initial:20}];r.hpStat='hp';r.slots=['hand'];
r.locations=[{id:'town',name:'Town'},{id:'forest',name:'Forest'}];r.routes=[{id:'trail',from:'town',to:'forest',minutes:10}];
r.items=[{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{power:5}},{id:'potion',name:'Potion',kind:'consumable',effects:{hp:10}},{id:'gem',name:'Gem',kind:'material'}];
r.skills=[{id:'jab',name:'Jab',attackStat:'power',defenseStat:'power',damageCount:1,damageSides:2,damageBonus:0}];
const actor=id=>({id,character:id,stats:{},items:id==='hero'?{sword:1,potion:1}:id==='vendor'?{potion:2}:{},coins:100,location:'town',equipment:{},schedule:id==='npc'?[{start:0,end:1440,location:'town'}]:[],skills:['jab']});
r.actors=['hero','vendor','npc'].map(actor);
r.shops=[{id:'shop',actor:'vendor',offers:[{item:'potion',buy:5,sell:null},{item:'gem',buy:null,sell:2}]}];
const event=UGEEvents.event('test_event','Event','page_enter',project.scenes[0].pages[0].id,false);project.events=[event];
window.project=project;window.ev=event;window.changes=0;window.mount=()=>UGERPGEventUI.mount(document.querySelector('#ui'),{project,event,onChange(next){event.rpgActions=next;window.changes++;}});mount();"""
    h.write_text('<!doctype html><html><meta charset="utf-8"><body><div id="ui"></div>'+''.join('<script src="'+(root/'src'/s).as_uri()+'"></script>' for s in scripts)+'<script>'+fixture+'</script></body></html>',encoding='utf-8')
    exe=os.environ.get('CHROMIUM_PATH');browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=browser.new_context(offline=True).new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda q:requests.append(q.url));page.on('dialog',lambda q:q.accept())
    page.goto(h.as_uri())
    def label(t):return page.get_by_label(t,exact=True)
    def btn(t):return page.get_by_role('button',name=t,exact=True)
    def pick(t,v):label(t).select_option(v)
    def fill(t,v):label(t).fill(str(v))
    def start(t,actor=None):
        pick('RPG 事件動作類型',t)
        if actor:pick('事件行動角色',actor)
    def insert():btn('加入 RPG 事件動作').click()
    def actions():return page.evaluate('ev.rpgActions||[]')
    def status():return page.locator('[data-rpg-event-status]').inner_text()
    assert page.evaluate('UGE.validate(project).errors')==[],page.evaluate('UGE.validate(project).errors')
    start('equip','hero');assert label('事件物品').locator('option').count()==2
    pick('事件物品','sword');assert actions()==[];insert()
    start('unequip','hero');pick('事件裝備部位','hand');insert()
    start('consume','hero');pick('事件物品','potion');insert()
    start('trade','hero');pick('事件商店','shop');pick('交易方向','buy');assert label('交易商品').locator('option').count()==2
    pick('交易商品','potion');fill('交易數量',1000000);insert();assert len(actions())==3 and '未變更' in status()
    fill('交易數量',2);insert()
    start('check','hero');pick('事件檢定能力','power');fill('骰子面數',1);insert();assert len(actions())==4
    fill('骰子面數',1000);fill('檢定難度',-4);insert()
    start('wait');fill('等待分鐘',15);insert()
    start('travel','hero');assert label('事件行動角色').locator('option[value="npc"]').count()==0
    pick('事件目的地','forest');insert()
    start('combat_start');pick('隊伍 1 新成員','hero');btn('加入隊伍 1').click()
    pick('隊伍 1 新成員','npc');btn('加入隊伍 1').click()
    assert label('隊伍 2 新成員').locator('option[value="hero"]').count()==0
    btn('隊伍 1 成員 2 上移').click();pick('隊伍 2 新成員','vendor');btn('加入隊伍 2').click();insert()
    start('attack','hero');assert label('事件攻擊對象').locator('option[value="hero"]').count()==0
    pick('事件攻擊對象','vendor');pick('事件戰鬥技能','jab');insert()
    start('pass','vendor');insert()
    expected=['equip','unequip','consume','trade','check','wait','travel','combat_start','attack','pass']
    assert [a['type'] for a in actions()]==expected,actions()
    assert actions()[7]['teams']==[['npc','hero'],['vendor']]
    assert page.evaluate('UGE.validate(project).errors')==[]
    # Reorder and remove without mutating non-RPG event properties or game config.
    before=page.evaluate('JSON.stringify(project.rpg)')
    btn('動作 7 上移').click();assert actions()[5]['type']=='travel'
    btn('動作 6 下移').click();assert actions()[6]['type']=='travel'
    btn('移除動作 7').click();assert len(actions())==9
    # Fix turn sequence and execute a real narrative event.
    btn('動作 7 下移').click();btn('動作 8 上移').click()
    page.evaluate("ev.rpgActions=ev.rpgActions.filter(x=>!['combat_start','attack','pass'].includes(x.type));mount()")
    assert page.evaluate('UGE.validate(project).errors')==[]
    result=page.evaluate('UGE.start(project)')
    assert result['rpg']['actors']['hero']['items']['potion']==2,result
    assert result['rpg']['time']==15
    assert page.evaluate('JSON.stringify(project.rpg)')==before
    # Stale out-of-band edits are refused; malformed source retained; limit enforced.
    page.evaluate("ev.rpgActions.push({type:'wait',minutes:1})")
    start('wait');insert();assert '其他地方變更' in status() and len(actions())==7
    page.evaluate("ev.rpgActions={type:'legacy'};mount()")
    assert btn('加入 RPG 事件動作').is_disabled()
    assert actions()=={'type':'legacy'}
    page.evaluate("ev.rpgActions=Array.from({length:64},()=>({type:'wait',minutes:1}));mount()")
    start('wait');insert();assert len(actions())==64 and '64' in status()
    assert errors==[],errors
    assert not [q for q in requests if q.startswith(('http:','https:'))],requests
    browser.close()
print('RPG event authoring offline Chromium passed')
