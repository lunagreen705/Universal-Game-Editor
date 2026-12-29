"""Integrated writer-first navigation, readiness and advanced graph text checkpoints."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    d=Path(t);exe=os.environ.get('CHROMIUM_PATH');b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=b.new_context(offline=True,accept_downloads=True).new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda dialog:dialog.accept());page.goto((root/'index.html').as_uri())
    expect(page.locator('#projectOverviewStatus')).to_contain_text('1 場／1 頁')
    page.locator('#goWriting').click();expect(page.locator('#workspaceFocus')).to_have_value('writing');expect(page.locator('#storySection')).to_be_visible();expect(page.locator('#workspaceManager')).to_be_hidden()
    page.locator('#goVerify').click();expect(page.locator('#workspaceFocus')).to_have_value('play')
    page.locator('#readiness').get_by_role('button',name='產生製作就緒報告').click()
    expect(page.locator('#readiness').get_by_role('button',name='下載就緒報告 JSON')).to_be_enabled(timeout=10000)
    with page.expect_download() as dl:page.locator('#readiness').get_by_role('button',name='下載就緒報告 JSON').click()
    report=d/'report.json';dl.value.save_as(report);data=json.loads(report.read_text(encoding='utf8'));assert data['project']['fingerprint'].startswith('sha256:')
    page.locator('#clearMedia').click();expect(page.locator('#readiness').get_by_role('button',name='下載就緒報告 JSON')).to_be_disabled()
    page.locator('#start').click()
    page.locator('#play').get_by_role('button',name='下一頁').click()
    page.locator('#saveEngine').select_option('godot-timed')
    with page.expect_download() as dl:page.locator('#engineCheckpoint').click()
    save=d/'graph.json';dl.value.save_as(save);assert json.loads(save.read_text(encoding='utf8'))['route']
    page.locator('#checkpointGraphSourceEngine').select_option('godot-timed')
    page.locator('#checkpointCurrentGraph').check();page.locator('#checkpointFile').set_input_files(str(save))
    expect(page.locator('#checkpointStatus')).to_contain_text('godot-timed')
    page.locator('#goExport').click();expect(page.locator('#engineToolbar')).to_have_attribute('open','')
    page.set_viewport_size({'width':390,'height':844});page.reload();assert page.evaluate('document.documentElement.scrollWidth')<=390
    assert page.locator('#engineToolbar').get_attribute('open') is None
    page.locator('#goWriting').click();expect(page.locator('#storySection')).to_be_visible()
    assert not errors,errors;b.close()
print('OK integrated author workflow, actual readiness report and exact advanced graph checkpoint UI.')
