"""Real offline Chromium typed progression draft, event insertion and safety checks."""
import json,os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    harness=Path(t)/'progression.html'
    scripts=['catalog.js','events.js','rpg.js','direction.js','interaction.js','core.js','progression-ui.js']
    fixture='''const project=UGE.fresh();
project.characters=[{id:'hero',name:'Hero'},{id:'npc',name:'NPC'}];
const r=project.rpg=UGERPG.empty();
r.stats=[{id:'hp',name:'HP',min:0,max:100,initial:10},{id:'attack',name:'Attack',min:0,max:100,initial:5}];r.hpStat='hp';
r.locations=[{id:'town',name:'Town'}];r.items=[{id:'gem',name:'Gem',kind:'material'}];
r.skills=[{id:'jab',name:'Jab',attackStat:'attack',defenseStat:'attack',damageCount:1,damageSides:2,damageBonus:0},{id:'study',name:'Study',attackStat:'attack',defenseStat:'attack',damageCount:1,damageSides:2,damageBonus:0}];
const actor=id=>({id,character:id,stats:{},items:{},coins:0,location:'town',equipment:{},schedule:[],skills:[]});
r.actors=[actor('hero'),actor('npc')];
const ev=UGEEvents.event('reward_event','Reward','page_enter',project.scenes[0].pages[0].id,false);project.events=[ev];
window.project=project;window.mountAll=()=>{UGEProgressionUI.mount(document.querySelector('#progression'),{project,onChange:mountAll});UGEProgressionUI.mountAction(document.querySelector('#action'),{project,onInsert(a){const current=ev.rpgActions||[];if(current.length>=64)throw Error('too many actions');ev.rpgActions=[...current,a];}});};
mountAll();'''
    harness.write_text('<!doctype html><html><head><meta charset="utf-8"><style>body{background:#151b20;color:#fff;font:14px sans-serif}label{display:block}.subcard{padding:6px;border:1px solid #888;margin:4px}textarea{width:90%;height:120px}</style></head><body><main id="progression"></main><aside id="action"></aside>'+''.join('<script src="'+(root/'src'/s).as_uri()+'"></script>' for s in scripts)+'<script>'+fixture+'</script></body></html>',encoding='utf8')
    exe=os.environ.get('CHROMIUM_PATH');browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=browser.new_context(offline=True,viewport={'width':1300,'height':900}).new_page()
    errors=[];requests=[];dialogs=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda q:requests.append(q.url));page.on('dialog',lambda dialog:(dialogs.append(dialog.message),dialog.accept()))
    page.goto(harness.as_uri())
    ui=page.locator('#progression');action=page.locator('#action')
    def label(scope,name):return scope.get_by_label(name,exact=True)
    def button(scope,name):return scope.get_by_role('button',name=name,exact=True)
    def fill(scope,name,value):label(scope,name).fill(str(value))
    def choose(scope,name,value):label(scope,name).select_option(value)
    def config():return page.evaluate('JSON.parse(JSON.stringify(project.rpg.progression))')
    button(ui,'啟用成長規則').click()
    assert config()=={'classes':[],'profiles':[],'rewards':[],'learnables':[],'cooldowns':[]}
    fill(ui,'新職業 ID（空白自動）','reader');button(ui,'＋職業').click()
    cls=ui.locator('[data-progression-row="reader"]');fill(cls,'職業名稱','Reader')
    button(cls,'＋等級里程碑').click()
    milestone=cls.locator('[data-progression-milestone="2"]')
    fill(milestone,'等級 2 XP 門檻',10)
    choose(milestone,'新增 能力成長','attack');button(milestone,'加入 能力成長').click();fill(milestone,'能力增量 attack',3)
    choose(milestone,'新增里程碑技能','jab');button(milestone,'加入里程碑技能').click()
    choose(ui,'新增職業角色','hero');button(ui,'＋角色職業').click()
    profile=ui.locator('[data-progression-row="hero"]');choose(profile,'角色所屬職業','reader')
    fill(ui,'新職業 ID（空白自動）','vendor');button(ui,'＋職業').click()
    fill(ui.locator('[data-progression-row="vendor"]'),'職業名稱','Vendor')
    choose(ui,'新增職業角色','npc');button(ui,'＋角色職業').click()
    choose(ui.locator('[data-progression-row="npc"]'),'角色所屬職業','vendor')
    fill(ui,'新獎勵 ID（空白自動）','quest');button(ui,'＋授權獎勵').click()
    reward=ui.locator('[data-progression-row="quest"]');fill(reward,'獎勵名稱','Reward')
    label(reward,'允許職業 Reader · reader').check()
    fill(reward,'獎勵 XP',10);fill(reward,'獎勵金幣',5)
    choose(reward,'新增 獎勵物品','gem');button(reward,'加入 獎勵物品').click();fill(reward,'獎勵數量 gem',1)
    choose(ui,'新增可學技能','study');button(ui,'＋可學技能').click()
    learn=ui.locator('[data-progression-row="study"]');label(learn,'允許職業 Reader · reader').check()
    fill(learn,'最低等級',2);fill(learn,'學習金幣成本',3)
    choose(learn,'新增 學習物品成本','gem');button(learn,'加入 學習物品成本').click();fill(learn,'學習數量 gem',1)
    choose(ui,'新增冷卻技能','jab');button(ui,'＋技能冷卻').click()
    cd=ui.locator('[data-progression-row="jab"]');fill(cd,'完整禁止輪次',1)
    # All form edits remain draft until explicit adoption.
    assert config()=={'classes':[],'profiles':[],'rewards':[],'learnables':[],'cooldowns':[]}
    button(ui,'檢查成長草稿').click();assert '通過靜態驗證' in ui.locator('[data-progression-status]').inner_text()
    button(ui,'驗證並採用成長規則').click()
    saved=config()
    assert saved['classes'][0]['milestones']==[{'xp':0,'statGains':{},'skills':[]},{'xp':10,'statGains':{'attack':3},'skills':['jab']}]
    assert saved['profiles']==[{'actor':'hero','class':'reader','xp':0},{'actor':'npc','class':'vendor','xp':0}]
    assert saved['rewards'][0]['items']=={'gem':1}
    assert saved['learnables'][0]['items']=={'gem':1}
    assert saved['cooldowns']==[{'skill':'jab','rounds':1}]
    # Static authorized skill insertion is available even at initial XP zero;
    # the form states dynamic eligibility is checked when the event executes.
    choose(action,'成長動作角色','npc')
    assert button(action,'加入成長事件動作').is_disabled()
    choose(action,'成長動作角色','hero')
    choose(action,'成長事件動作','learn_skill')
    assert not button(action,'加入成長事件動作').is_disabled()
    assert '最低等級 2' in action.inner_text() and '仍由事件執行時檢查' in action.inner_text()
    choose(action,'成長事件動作','grant_reward')
    button(action,'加入成長事件動作').click()
    choose(action,'成長事件動作','learn_skill');button(action,'加入成長事件動作').click()
    assert page.evaluate('project.events[0].rpgActions')==[{'type':'grant_reward','actor':'hero','reward':'quest'},{'type':'learn_skill','actor':'hero','skill':'study'}]
    assert page.evaluate('(()=>{const s=UGE.start(project).rpg;return {xp:s.progression.profiles.hero.xp,learned:s.progression.profiles.hero.learned,coins:s.actors.hero.coins,attack:s.actors.hero.stats.attack}})()')=={'xp':10,'learned':['study'],'coins':2,'attack':8}
    button(ui,'停用成長（須先移除依賴）').click();assert '未停用' in ui.locator('[data-progression-status]').inner_text()
    assert config()==saved
    button(ui.locator('[data-progression-row="quest"]'),'移除授權獎勵').click();assert '仍被作者事件引用' in ui.locator('[data-progression-status]').inner_text()
    # Independent advanced JSON draft cannot silently overwrite visual draft.
    ui.get_by_text('進階 JSON（選用，不必手寫）',exact=True).click()
    raw=label(ui,'RPG 成長規則 JSON');raw.fill('{"malformed":true}')
    fill(ui.locator('[data-progression-row="reader"]'),'職業名稱','Uncommitted')
    assert raw.input_value()=='{"malformed":true}'
    button(ui,'驗證並採用成長規則').click();assert 'JSON 尚未載入' in ui.locator('[data-progression-status]').inner_text()
    button(ui,'驗證並載入 JSON 草稿').click();assert 'JSON 未採用' in ui.locator('[data-progression-status]').inner_text()
    assert config()==saved
    button(ui,'以視覺草稿重填 JSON').click()
    assert json.loads(raw.input_value())['classes'][0]['name']=='Uncommitted'
    # Temporarily invalid typed draft remains uncommitted.
    fill(ui.locator('[data-progression-milestone="2"]'),'等級 2 XP 門檻',0)
    button(ui,'檢查成長草稿').click();assert 'non-increasing XP' in ui.locator('[data-progression-status]').inner_text()
    button(ui,'驗證並採用成長規則').click();assert config()==saved
    fill(ui.locator('[data-progression-milestone="2"]'),'等級 2 XP 門檻',10)
    # Parent re-render keeps an uncommitted draft for the same project.
    page.evaluate('mountAll()')
    assert label(ui.locator('[data-progression-row="reader"]'),'職業名稱').input_value()=='Uncommitted'
    # An external base change requires explicit re-review and never auto-replaces the draft.
    page.evaluate("project.rpg.progression.classes[0].name='Current external name';mountAll()")
    assert '來源已變更' in ui.locator('[data-progression-draft-status]').inner_text() or '目前專案規則已改變' in ui.locator('[data-progression-draft-status]').inner_text()
    button(ui,'驗證並採用成長規則').click();assert config()['classes'][0]['name']=='Current external name'
    button(ui,'確認以既有草稿覆核目前規則').click();button(ui,'驗證並採用成長規則').click()
    assert config()['classes'][0]['name']=='Uncommitted'
    assert not errors,errors
    assert all(url.startswith(('file:','data:','blob:')) for url in requests),requests
    browser.close()
print('OK offline typed progression: full class/milestone/reward/learn/cooldown authoring, explicit validated adoption, event action insertion/runtime, dependency refusal, independent JSON and stale draft safeguards.')
