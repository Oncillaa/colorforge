"""Chromium user journeys against a real nested-path server, without network APIs or personal images."""
import argparse,base64,json,os,subprocess,tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
checks=[]
def ok(label):checks.append(label);print("ok:",label,flush=True)
def raster(p,kind="image/png",scene="strips"):
    b64=p.evaluate("""([type,scene])=>{const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');if(scene==='strips'){g.fillStyle='#ff0000';g.fillRect(0,0,64,64);g.fillStyle='#0000ff';g.fillRect(64,0,64,64);}else if(scene==='alpha'){g.fillStyle='rgba(20,120,200,.5)';g.fillRect(0,0,64,64);}return c.toDataURL(type).split(',')[1]}""",[kind,scene])
    return base64.b64decode(b64)
def download(p,button,path):
    with p.expect_download() as job:button.click()
    f=job.value;assert f.failure() is None;f.save_as(str(path));return path.read_text(encoding="utf-8")
def desktop(browser,url,tmp,capture):
    ctx=browser.new_context(viewport={"width":1440,"height":1000},locale="en-US",accept_downloads=True)
    p=ctx.new_page();p.set_default_timeout(6000);requests=[];errors=[];failed=[]
    p.on("pageerror",lambda e:errors.append(str(e)));p.on("request",lambda r:requests.append(r.url));p.on("response",lambda r:failed.append((r.status,r.url)) if r.status>=400 else None)
    loc=p.locator;b=lambda name:p.get_by_role("button",name=name,exact=True);lb=lambda name:p.get_by_label(name,exact=True)
    p.goto(url);expect(loc(".tone")).to_have_count(6);expect(loc("#palette-name")).to_have_text("North Relay")
    expect(loc("#pair-options .pair-option")).to_have_count(3);assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if capture:p.screenshot(path=str(ROOT/"docs/desktop.png"),full_page=True)
    ok("real nested-path boot of original synthetic art, palette and contrast proof")
    orig=loc(".tone span").all_text_contents()
    loc("#mode").select_option("area");area=loc(".tone span").all_text_contents();loc("#mode").select_option("balanced")
    assert area!=orig;assert loc(".tone span").all_text_contents()==orig
    loc("#count").select_option("8");expect(loc(".tone")).to_have_count(8);loc("#count").select_option("6")
    ok("dominant/keep-accents extraction and requested palette size")
    loc("#ink-hex").fill("#777");loc("#ink-hex").press("Enter");loc("#paper-hex").fill("#fff");loc("#paper-hex").press("Enter")
    expect(loc("#ratio")).to_have_text("4.47:1");expect(loc("#grades .off")).to_have_count(3)
    loc("#ink-hex").fill("invalid");loc("#ink-hex").press("Enter");expect(loc("#ink-hex")).to_have_value("#777777")
    loc("#ink-hex").fill("#000");loc("#ink-hex").press("Enter");expect(loc("#ratio")).to_have_text("21.00:1")
    loc("#swap").click();expect(loc("#ink-hex")).to_have_value("#FFFFFF");expect(loc("#paper-hex")).to_have_value("#000000")
    loc(".pair-option").last.click();assert loc("#ratio").inner_text()==loc(".pair-option b").last.inner_text()
    ok("manual HEX, invalid input recovery, true WCAG flags, swap and pair alternatives")
    loc("#paper-active").click();selected=loc(".tone span").nth(2).inner_text();loc(".tone").nth(2).click();expect(loc("#paper-hex")).to_have_value(selected)
    loc("#photo").focus();p.keyboard.press("ArrowRight");p.keyboard.press("Shift+ArrowDown");probe=loc("#pixel-code").inner_text().split(" · ")[0];p.keyboard.press("Enter");expect(loc("#paper-hex")).to_have_value(probe)
    ok("swatch and keyboard pixel sampling apply to the selected target")
    loc(".token").first.click();lb("CSS token name").fill("tone-02");loc("#confirm").click();expect(loc("#dialog-error")).to_contain_text("unique")
    lb("CSS token name").fill("alpine-blue");lb("Token group").select_option("accent");loc("#confirm").click()
    loc(".filter").filter(has_text="Accent").click();expect(loc(".token").filter(has_text="alpine-blue")).to_have_count(1)
    loc("#count").select_option("7");expect(loc("#dialog")).to_be_visible();loc("#cancel").click();expect(loc("#count")).to_have_value("6")
    loc("#css").click();expect(loc(".css-preview")).to_contain_text("--cf-alpine-blue:")
    text=download(p,b("Download CSS"),tmp/"palette.css");assert "--cf-alpine-blue:" in text and "/* accent */" in text
    data=json.loads(download(p,b("Download JSON"),tmp/"palette.json"));assert data["format"]=="colorforge" and "swatches" in data and "image" not in data
    loc("#cancel").click();ok("safe token names, role filtering, change guard, actual CSS and JSON exports")
    loc("#save").click();lb("Palette name").fill("Archive colors");loc("#confirm").click();expect(loc("#palette-name")).to_have_text("Archive colors")
    loc("#save").click();loc("#confirm").click();expect(loc("#dialog-body")).to_contain_text("Replace that copy");loc("#cancel").click()
    p.reload();loc("#library").click();b("Archive colors").click();expect(loc("#no-image")).to_be_visible();expect(loc("#count")).to_be_disabled()
    stored=p.evaluate("JSON.parse(localStorage.getItem('oncilla.colorforge.library.v1'))");assert len(stored)==1 and set(stored[0])=={"name","format","version","ink","paper","swatches"}
    ok("local library, overwrite confirmation, persistence without photos and token-only restore")
    loc("#library").click();loc("#json-file").set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b'{'})
    expect(loc("#dialog-error")).to_contain_text("valid JSON");data["name"]="<b>New</b>"
    loc("#json-file").set_input_files({"name":"copy.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
    expect(loc("#palette-name")).to_have_text("<b>New</b>");expect(loc("#palette-name b")).to_have_count(0)
    ok("JSON import rejects invalid documents and keeps labels literal")
    def upload(kind,name,scene="strips"):loc("#file").set_input_files({"name":name,"mimeType":kind,"buffer":raster(p,kind,scene)})
    upload("image/png","bands.png");expect(loc("#source-name")).to_have_text("bands.png");expect(loc(".tone")).to_have_count(2)
    assert set(loc(".tone span").all_text_contents())=={"#FF0000","#0000FF"}
    for kind,name in [("image/jpeg","bands.jpg"),("image/webp","bands.webp")]:
        upload(kind,name);expect(loc("#source-name")).to_have_text(name);expect(loc("#source-meta")).to_contain_text("128 × 64")
    ok("real local PNG, JPEG and WebP files decoded and extracted")
    upload("image/png","empty.png","empty");expect(loc("#toast")).to_contain_text("no visible pixels")
    expect(loc("#source-name")).to_have_text("bands.webp")
    loc("#file").set_input_files({"name":"fake.png","mimeType":"image/png","buffer":b'<svg width="3"></svg>'})
    expect(loc("#toast")).to_contain_text("Choose a readable PNG")
    upload("image/png","alpha.png","alpha");expect(loc(".tone")).to_have_count(1)
    loc("#photo").click(position={"x":8,"y":8});expect(loc("#pixel-code")).to_contain_text("50%")
    loc("#best").click();expect(loc("#toast")).to_contain_text("black or white")
    ok("format guards, transparent-image rejection, partial-alpha readout and one-color fallback")
    loc("#lang").click();expect(loc("#import-image")).to_have_text("＋ Открыть фото");p.reload();expect(loc("#import-image")).to_have_text("＋ Открыть фото")
    assert not errors,errors;assert not failed,failed
    assert not [r for r in requests if r.startswith(("http:","https:")) and urlparse(r).netloc!=urlparse(url).netloc],requests
    ok("persisted RU UI, no JS exceptions, no failed requests or third-party calls")
    ctx.close()
def mobile(browser,url,capture):
    ctx=browser.new_context(viewport={"width":390,"height":844},locale="ru-RU",has_touch=True,is_mobile=True,device_scale_factor=1)
    p=ctx.new_page();p.set_default_timeout(6000);loc=p.locator;p.goto(url);expect(loc("#palette-name")).to_have_text("Северная станция")
    if capture:p.screenshot(path=str(ROOT/"docs/mobile.png"),full_page=True)
    loc("#paper-active").tap();loc(".tone").first.tap();expect(loc("#paper-hex")).to_have_value(loc(".tone span").first.inner_text())
    loc("#suggestions summary").tap();loc(".pair-option").first.tap();loc("#css").tap();expect(loc(".css-preview")).to_be_visible()
    loc("#cancel").tap();loc("#library").tap();expect(loc("#dialog-title")).to_have_text("Мои палитры");loc("#cancel").tap()
    for w in [320,360,390,700,768,1024]:
        p.set_viewport_size({"width":w,"height":760});assert p.evaluate("document.documentElement.scrollWidth <= window.screen.width || document.documentElement.scrollWidth <= innerWidth")
        assert p.evaluate("document.documentElement.scrollWidth")<=w+1,(w,p.evaluate("document.documentElement.scrollWidth"))
    ok("Russian touch UI: swatches, contrast, dialogs; no horizontal page overflow at 320–1024px");ctx.close()

def verify_empty_directory(browser, tmp, filename):
    # The source tree must not be able to mask a forgotten relative icon or other asset.
    import shutil
    solo=tmp/'standalone-only';solo.mkdir()
    dest=solo/filename;shutil.copyfile(tmp/filename,dest)
    assert list(solo.iterdir())==[dest]
    for locale in ['en-US','ru-RU']:
        c=browser.new_context(offline=True,locale=locale,is_mobile=True,has_touch=True,viewport={'width':320,'height':750})
        p=c.new_page();failures=[];badconsole=[];requests=[];errors=[]
        p.on('requestfailed',lambda r:failures.append((r.url,r.failure)))
        p.on('request',lambda r:requests.append(r.url))
        p.on('console',lambda m:badconsole.append(m.text) if m.type=='error' else None)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(dest.as_uri());expect(p.locator('header img').first).to_be_visible()
        assert p.locator('header img').first.evaluate("i=>i.complete && i.naturalWidth>0 && i.currentSrc.startsWith('data:image/svg+xml;base64,')")
        assert p.locator('link[rel=icon]').evaluate("e=>e.href.startsWith('data:image/svg+xml;base64,')")
        assert p.evaluate("document.documentElement.scrollWidth")<=320
        assert not failures and not errors and not badconsole,(failures,errors,badconsole)
        assert not [r for r in requests if r.startswith(('http:','https:')) or (r.startswith('file:') and r!=dest.as_uri())],requests
        c.close()

def portable(browser,tmp):
    file=tmp/"ColorForge.html";subprocess.run(["node","tools/build-portable.mjs",str(file)],cwd=ROOT,check=True)
    ctx=browser.new_context(locale="en-US");p=ctx.new_page();p.set_default_timeout(6000);req=[];err=[];p.on("request",lambda r:req.append(r.url));p.on("pageerror",lambda e:err.append(str(e)))
    p.goto(file.as_uri());expect(p.locator(".tone")).to_have_count(6)
    p.locator("#file").set_input_files({"name":"local.png","mimeType":"image/png","buffer":raster(p)});expect(p.locator(".tone")).to_have_count(2)
    p.locator("#css").click();text=download(p,p.get_by_role("button",name="Download CSS",exact=True),tmp/"portable.css")
    assert "#FF0000" in text and "#0000FF" in text
    assert not [r for r in req if r.startswith(("http:","https:"))],req;assert not err,err
    ok("standalone file:// boot, local PNG and CSS export without any HTTP request");ctx.close()
    verify_empty_directory(browser,tmp,"ColorForge.html")

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--chromium",default=os.environ.get("CHROMIUM_BIN"));parser.add_argument("--screenshots",action="store_true");args=parser.parse_args()
    with tempfile.TemporaryDirectory() as d:
        with subprocess.Popen(["node","server.mjs"],cwd=ROOT,env={**os.environ,"PORT":"0","BASE_PATH":"/apps/colorforge/"},stdout=subprocess.PIPE,text=True) as server:
            try:
                url=server.stdout.readline().strip().split()[-1]
                with sync_playwright() as pw:
                    br=pw.chromium.launch(executable_path=args.chromium or None)
                    try:desktop(br,url,Path(d),args.screenshots);mobile(br,url,args.screenshots);portable(br,Path(d))
                    finally:br.close()
            finally:server.terminate()
    print(f"{len(checks)} browser checks passed",flush=True)
if __name__=="__main__":main()
