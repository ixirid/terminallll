import SwiftUI
import WebKit

/// Киоск в WKWebView. Сертификат кассы самоподписанный — доверяем ему только для хоста из сохранённой ссылки.
struct KioskWebView: UIViewRepresentable {
    let url: URL
    let reloadID: Int
    var onState: (_ loaded: Bool, _ error: String?) -> Void

    func makeCoordinator() -> Coord { Coord(host: url.host ?? "", onState: onState) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: cfg)
        w.navigationDelegate = context.coordinator
        w.uiDelegate = context.coordinator
        w.scrollView.isScrollEnabled = false
        w.scrollView.bounces = false
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.isOpaque = false
        w.backgroundColor = UIColor(red: 0.96, green: 0.97, blue: 1, alpha: 1)
        context.coordinator.lastReload = reloadID
        w.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
        return w
    }

    func updateUIView(_ w: WKWebView, context: Context) {
        if context.coordinator.lastReload != reloadID {
            context.coordinator.lastReload = reloadID
            w.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
        }
    }

    final class Coord: NSObject, WKNavigationDelegate, WKUIDelegate {
        let host: String
        let onState: (Bool, String?) -> Void
        var lastReload = 0
        init(host: String, onState: @escaping (Bool, String?) -> Void) { self.host = host; self.onState = onState }

        func webView(_ w: WKWebView, didReceive ch: URLAuthenticationChallenge,
                     completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
            if ch.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
               ch.protectionSpace.host == host, let t = ch.protectionSpace.serverTrust {
                completionHandler(.useCredential, URLCredential(trust: t))
            } else { completionHandler(.performDefaultHandling, nil) }
        }
        // камера для оплаты по лицу (только по https): разрешаем только нашему хосту
        @available(iOS 15.0, *)
        func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo,
                     type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(o.host == host ? .grant : .deny)
        }
        func webView(_ w: WKWebView, didFinish n: WKNavigation!) { onState(true, nil) }
        func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { report(e) }
        func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { report(e) }
        private func report(_ e: Error) {
            let ns = e as NSError
            if ns.code == NSURLErrorCancelled { return }
            DispatchQueue.main.async { self.onState(false, "\(ns.localizedDescription) (\(ns.code))") }
        }
    }
}
