import ctypes, ctypes.wintypes, glob, json, os, shutil, subprocess, time, traceback, urllib.request
import websocket
from PIL import ImageGrab
from pywinauto import Desktop, mouse, keyboard
os.makedirs("shots", exist_ok=True)
u = ctypes.windll.user32
u.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
n = [0]
def shot(name):
    n[0] += 1
    ImageGrab.grab(all_screens=True).save(f"shots/{n[0]:02d}-{name}.png")
def step(f):
    print("==", f.__name__, flush=True)
    try: f()
    except Exception: print(traceback.format_exc()[-900:]); shot("ERR-" + f.__name__)
setup = glob.glob("tss-desktop/src-tauri/target/debug/bundle/nsis/*.exe")[0]
subprocess.run([setup, "/S"], check=True)
exe = os.path.join(os.environ["LOCALAPPDATA"], "Two Steps Studio", "tss-desktop.exe")
game = r"C:\Gry\Pixel & Courier"
os.makedirs(game, exist_ok=True)
shutil.copy(r"C:\Windows\System32\timeout.exe", game + r"\Game.exe")
data = os.path.join(os.environ["APPDATA"], "gg.twostepsstudio.desktop")
os.makedirs(data, exist_ok=True)
entry = dict(gameId="7", releaseId="r", version="1.0", platform="windows", installDir=game, executablePath="Game.exe", manifest=[], installedAt="2026", updatedAt="2026")
json.dump({"7": entry}, open(data + r"\game-library.json", "w"))
def pages(): return [t for t in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json")) if t["type"] == "page"]
def js(code, where="twostepsstudio.gg"):
    t = next(t for t in pages() if where in t["url"])
    ws = websocket.create_connection(t["webSocketDebuggerUrl"], timeout=40)
    ws.send(json.dumps(dict(id=1, method="Runtime.evaluate", params=dict(expression=f"(async()=>{{{code}}})()", awaitPromise=True, returnByValue=True))))
    r = json.loads(ws.recv())["result"]; ws.close()
    return r["result"].get("value") if "exceptionDetails" not in r else r
inv = "const inv=window.__TAURI__.core.invoke;"
def win(): return u.FindWindowW(None, "Two Steps Studio")
def menu(): return u.FindWindowW(None, "Two Steps Studio - menu")
def rect(h):
    r = ctypes.wintypes.RECT(); u.GetWindowRect(h, ctypes.byref(r)); return (r.left, r.top, r.right, r.bottom)
def webviews():
    out = subprocess.run(["powershell", "-c", "(Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | ? CommandLine -like '*gg.twostepsstudio*' | Measure-Object WorkingSetSize -Sum | % { \"$($_.Count) processes $([int]($_.Sum/1MB)) MB\" })"], capture_output=True, text=True)
    return out.stdout.strip()
P = [None]
def names(): return [t["url"] for t in pages()]
def start():
    P[0] = subprocess.Popen([exe], creationflags=subprocess.CREATE_NO_WINDOW)
    for _ in range(60):
        time.sleep(1)
        try:
            if any("twostepsstudio.gg" in t["url"] for t in pages()): time.sleep(4); shot("open"); return
        except Exception: pass
    raise Exception("site did not open")
def icon():
    for w in Desktop(backend="uia").windows():
        if "verflow" in w.class_name() or "verflow" in w.window_text():
            for b in w.descendants(control_type="Button"):
                if "Two Steps" in b.window_text(): return b
def tray(button="right"):
    b = icon()
    if b is None or not b.is_visible():
        bar = Desktop(backend="uia").window(class_name="Shell_TrayWnd")
        next(b for b in bar.descendants(control_type="Button") if "idden" in b.window_text() or "Chevron" in b.window_text()).click_input()
        time.sleep(1.5); b = icon()
    b.click_input(button=button)
def opened():
    t0 = time.time()
    while time.time() - t0 < 10:
        h = menu()
        if h and u.IsWindowVisible(h): return round(time.time() - t0, 2)
        time.sleep(0.03)
    return None
def our_menu():
    print("webviews before", webviews())
    tray(); print("opened after s", opened(), names(), menu()); time.sleep(1.5); shot("menu")
    print("rect", rect(menu()), "foreground", u.GetForegroundWindow() == menu(), "webviews open", webviews())
    print(js("return [...document.querySelectorAll('button')].map(b=>b.innerText)", "tray.html"))
    print("no commands", js("try { return ['CALLED', await window.__TAURI__.core.invoke('game_get_library')] } catch (e) { return String(e) }", "tray.html"))
    print("scroll", js("return [document.documentElement.scrollHeight, innerHeight, innerWidth]", "tray.html"))
    keyboard.send_keys("{DOWN}{DOWN}"); time.sleep(.5); shot("menu-keys")
    keyboard.send_keys("{ESC}"); time.sleep(3); print("closed by Esc", not menu(), "webviews after", webviews())
def click_away():
    tray(); opened(); time.sleep(1); mouse.click(coords=(600, 300)); time.sleep(1.5); print("closed by click away", not menu())
def click(label):
    tray(); opened(); time.sleep(1)
    x, y = js(f"const r=[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith('{label}')).getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2].map(v=>v*devicePixelRatio)", "tray.html")
    l, t, _, _ = rect(menu()); mouse.move(coords=(int(l + x), int(t + y))); time.sleep(.3); shot("hover"); mouse.click(coords=(int(l + x), int(t + y))); time.sleep(2)
    print(label, "-> closed", not menu())
def play():
    click("Zagraj"); print(js(inv + "return await inv('game_get_status',{gameId:'7'})"))
def hide_show():
    click("Poka"); print("visible", bool(u.IsWindowVisible(win()))); click("Poka"); print("visible", bool(u.IsWindowVisible(win())))
def update():
    click("Sprawd"); time.sleep(4); shot("update"); mouse.click(coords=(10, 500)); keyboard.send_keys("{ESC}")
def suggest():
    print(js(inv + "return [await inv('game_suggest_install_dir',{folderName:'Duszki'}), await inv('game_suggest_install_dir',{folderName:'..\\\\..\\\\Windows'})]"))
def microphone():
    js("location.href='/en/dev/tools'"); time.sleep(8); u.SetForegroundWindow(win()); time.sleep(1); print(js("return location.href"))
    js("window.mic='asked'; const b=document.createElement('button'); b.id='mic'; b.style='position:fixed;inset:200px 300px;z-index:99999;background:red'; b.onclick=()=>navigator.mediaDevices.getUserMedia({audio:true}).then(()=>window.mic='allowed',e=>window.mic=String(e)); document.body.append(b)")
    r = rect(win()); mouse.click(coords=((r[0] + r[2]) // 2, (r[1] + r[3]) // 2)); time.sleep(3); shot("microphone"); print(js("return window.mic"))
    js("document.getElementById('mic').remove()")
def quit_app():
    click("Zamknij"); time.sleep(3); print("exited", P[0].poll())
for f in (start, our_menu, click_away, play, hide_show, update, suggest, microphone, quit_app): step(f)
for p in glob.glob(os.path.join(os.environ["LOCALAPPDATA"], "gg.twostepsstudio.desktop", "logs", "*")): print(p, open(p, encoding="utf-8").read())
