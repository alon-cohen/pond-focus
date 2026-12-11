// Pond.app: a thin native window around the local Pond server (http://127.0.0.1:4800).
// pond://capture opens the small quick-capture panel (used by ⌃⌥P).
import Cocoa
import WebKit

let base = URL(string: "http://127.0.0.1:4800")!

final class Bridge: NSObject, WKScriptMessageHandler {
    var onClose: () -> Void = {}
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        if (m.body as? String) == "close" { onClose() }
    }
}

final class CapturePanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override func cancelOperation(_ sender: Any?) { orderOut(nil) }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var main: NSWindow?
    var mainView: WKWebView?
    var capture: CapturePanel?
    var captureView: WKWebView?
    let bridge = Bridge()
    var launchedForCapture = false

    func makeWebView(_ path: String) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(bridge, name: "pond")
        let v = WKWebView(frame: .zero, configuration: cfg)
        v.navigationDelegate = self
        v.setValue(false, forKey: "drawsBackground")
        v.load(URLRequest(url: base.appendingPathComponent(path)))
        return v
    }

    func applicationWillFinishLaunching(_ n: Notification) {
        NSAppleEventManager.shared().setEventHandler(self, andSelector: #selector(handleURL(_:reply:)),
            forEventClass: AEEventClass(kInternetEventClass), andEventID: AEEventID(kAEGetURL))
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        buildMenu()
        bridge.onClose = { [weak self] in self?.closeCapture() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            guard let self else { return }
            if !self.launchedForCapture { self.showMain() }
        }
    }

    @objc func handleURL(_ e: NSAppleEventDescriptor, reply: NSAppleEventDescriptor) {
        guard let s = e.paramDescriptor(forKeyword: keyDirectObject)?.stringValue, let u = URL(string: s) else { return }
        if u.host == "capture" { launchedForCapture = true; showCapture() } else { showMain() }
    }

    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { showMain(); return true }

    func showMain() {
        if main == nil {
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                             backing: .buffered, defer: false)
            w.titleVisibility = .hidden
            w.titlebarAppearsTransparent = true
            w.title = "Pond"
            w.isReleasedWhenClosed = false
            w.setFrameAutosaveName("PondMain")
            w.minSize = NSSize(width: 420, height: 500)
            let v = makeWebView("/")
            w.contentView = v
            mainView = v
            if w.frame.origin == .zero { w.center() }
            main = w
        }
        NSApp.activate(ignoringOtherApps: true)
        main?.makeKeyAndOrderFront(nil)
    }

    func showCapture() {
        if capture == nil {
            let p = CapturePanel(contentRect: NSRect(x: 0, y: 0, width: 560, height: 190),
                                 styleMask: [.titled, .closable, .fullSizeContentView, .nonactivatingPanel],
                                 backing: .buffered, defer: false)
            p.titleVisibility = .hidden
            p.titlebarAppearsTransparent = true
            p.isFloatingPanel = true
            p.level = .floating
            p.hidesOnDeactivate = false
            p.isReleasedWhenClosed = false
            p.isMovableByWindowBackground = true
            p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            let v = makeWebView("/capture")
            p.contentView = v
            captureView = v
            capture = p
        } else {
            captureView?.load(URLRequest(url: base.appendingPathComponent("/capture")))
        }
        if let screen = NSScreen.main {
            let f = screen.visibleFrame
            capture?.setFrameTopLeftPoint(NSPoint(x: f.midX - 280, y: f.maxY - f.height * 0.22))
        }
        NSApp.activate(ignoringOtherApps: true)
        capture?.makeKeyAndOrderFront(nil)
        if let v = captureView { capture?.makeFirstResponder(v) }
    }

    func closeCapture() {
        capture?.orderOut(nil)
        mainView?.evaluateJavaScript("window.dispatchEvent(new Event('focus'))")
        if main?.isVisible != true { NSApp.hide(nil) }
    }

    // Pond not running yet (just after login): show a friendly retry page.
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        w.loadHTMLString("""
        <body style="font:15px -apple-system;color:#4F6660;background:#E6EEEA;display:grid;place-items:center;height:90vh">
        <p>Pond is starting… <script>setTimeout(()=>location.href='\(w === captureView ? base.absoluteString + "/capture" : base.absoluteString)',1500)</script></p></body>
        """, baseURL: nil)
    }

    // Links to other sites open in the browser.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler h: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, a.navigationType == .linkActivated, u.host != base.host { NSWorkspace.shared.open(u); h(.cancel); return }
        h(.allow)
    }

    func buildMenu() {
        let bar = NSMenu()
        let appItem = NSMenuItem(); bar.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quick capture", action: #selector(menuCapture), keyEquivalent: "n")
        appMenu.addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "r")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Pond", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit Pond", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        let editItem = NSMenuItem(); bar.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        edit.addItem(.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        let winItem = NSMenuItem(); bar.addItem(winItem)
        let win = NSMenu(title: "Window")
        win.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = win
        NSApp.mainMenu = bar
    }
    @objc func menuCapture() { showCapture() }
    @objc func reload() { mainView?.reload() }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
