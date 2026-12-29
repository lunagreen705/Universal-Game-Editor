"""Real offline Chromium manuscript preview/adoption through the main workbench."""
import hashlib,json,os,tempfile,zipfile
from pathlib import Path
from xml.sax.saxutils import escape
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
def paragraph(t):return '<w:p><w:r><w:t xml:space="preserve">'+escape(t)+'</w:t></w:r></w:p>'
def document(body):return '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="'+W+'"><w:body>'+body+'</w:body></w:document>'
def make_file(path,doc,compression=zipfile.ZIP_DEFLATED,extras=()):
    with zipfile.ZipFile(path,'w',compression=compression) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr('word/document.xml',doc)
        for name,data in extras:z.writestr(name,data)
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
    temp=Path(t);docx=temp/'manuscript.docx';stored=temp/'stored.docx';macro=temp/'macro.docx';bad=temp/'bad.docx';external=temp/'external.docx';dtd=temp/'dtd.docx';path=temp/'path.docx'
    body=''.join(paragraph(s) for s in ['@title 合成手稿','@character hero 主角','@scene intro 導入','@page line_one','@speaker hero: 原話','未知：保留整行','［鏡頭：遠景］','@next end','@scene end 結尾','【角色：新角色】另一句'])+'<w:p><w:r><w:t>左</w:t><w:tab/><w:t>右</w:t><w:br/><w:t>續行</w:t></w:r></w:p><w:p><w:del><w:r><w:delText>原刪除文字</w:delText></w:r></w:del><w:ins><w:r><w:t>保留插入文字</w:t></w:r></w:ins></w:p><w:tbl><w:tr><w:tc>'+paragraph('格一')+'</w:tc><w:tc>'+paragraph('格二')+'</w:tc></w:tr></w:tbl>'
    xml=document(body);make_file(docx,xml);make_file(stored,xml,zipfile.ZIP_STORED)
    make_file(macro,xml,extras=[('word/vbaProject.bin',b'never execute')])
    make_file(path,xml,extras=[('../escape.txt','no extraction')])
    make_file(external,xml,extras=[('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r" Type="hyperlink" Target="https://example.invalid" TargetMode="External"/></Relationships>')])
    make_file(dtd,'<!DOCTYPE x [<!ENTITY ext SYSTEM "https://example.invalid/never">]>'+document(body.replace('原話','&ext;')).split('?>',1)[1])
    damaged=bytearray(docx.read_bytes());pos=damaged.index(b'PK\x01\x02');damaged[pos+16]^=1;bad.write_bytes(damaged)
    digest=hashlib.sha256(docx.read_bytes()).hexdigest()
    md=temp/'notes.markdown';md.write_text('# Scene: No guessing\nUnknown: literal narration\n',encoding='utf8')
    exe=os.environ.get('CHROMIUM_PATH');browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1440,'height':900}).new_page()
    errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda req:requests.append(req.url));page.on('dialog',lambda d:d.accept())
    page.goto((ROOT/'index.html').as_uri())
    initial=page.locator('#title').input_value()
    def inspect(path):
        page.locator('#manuscriptFile').set_input_files(path)
        page.wait_for_function("(name)=>{try{return JSON.parse(document.querySelector('#manuscriptReport').textContent).sourceName===name}catch{return false}}",arg=path.name)
        return json.loads(page.locator('#manuscriptReport').text_content())
    report=inspect(docx);assert report['ok'],report;assert report['sceneCount']==2
    raw=page.locator('#manuscriptText').text_content()
    assert '左\t右\n續行' in raw and '格一\t格二' in raw and '原刪除文字' in raw and '保留插入文字' in raw
    assert page.locator('#title').input_value()==initial
    assert not page.locator('#adoptManuscript').is_disabled()
    assert inspect(stored)['ok'] and raw==page.locator('#manuscriptText').text_content()
    for path_ in [macro,bad,dtd,external,path]:
        r=inspect(path_);assert not r['ok'],r;assert page.locator('#adoptManuscript').is_disabled()
    assert inspect(docx)['ok']
    page.locator('#adoptManuscript').click();assert page.locator('#title').input_value()=='合成手稿'
    assert page.locator('#scenes button').count()==2
    with page.expect_download() as x:page.locator('#save').click()
    out=temp/'output.json';x.value.save_as(out);project=json.loads(out.read_text(encoding='utf8'))
    assert project['scenes'][0]['pages'][0]=={'id':'line_one','speaker':'hero','text':'原話','effects':[],'cues':[]}
    assert '未知：保留整行' in project['scenes'][0]['pages'][1]['text'] and '［鏡頭：遠景］' in project['scenes'][0]['pages'][1]['text']
    assert project['scenes'][0]['next']=='end'
    assert hashlib.sha256(docx.read_bytes()).hexdigest()==digest
    assert inspect(md)['ok'];assert page.locator('#title').input_value()=='合成手稿'
    assert not errors,errors
    assert all(url.startswith(('file:','data:','blob:')) for url in requests),requests
    browser.close()
print('OK offline manuscript: preview/adopt, stored/deflated DOCX, literal notes and revisions, MD alias, dangerous ZIP/XML blocked, source untouched, no network.')
