import SwiftUI

@main
struct LumenKioskApp: App {
    var body: some Scene { WindowGroup { RootView().ignoresSafeArea() } }
}

enum Palette {
    static let accent = Color(red: 0.31, green: 0.36, blue: 0.96)
    static let ink = Color(red: 0.07, green: 0.09, blue: 0.17)
    static let bg = LinearGradient(colors: [Color.white, Color(red: 0.93, green: 0.95, blue: 1)], startPoint: .top, endPoint: .bottom)
}

struct RootView: View {
    @State private var saved: String? = UserDefaults.standard.string(forKey: "kioskURL")
    @State private var useHTTPS = UserDefaults.standard.bool(forKey: "useHTTPS")
    @State private var manual = ""
    @State private var showManual = false
    @State private var showMenu = false
    @State private var resetTaps = 0
    @State private var reloadID = 0
    @State private var loaded = false
    @State private var error: String? = nil

    /// Ссылка из QR: https://host:3443/kiosk#t=TOKEN&h=3080. По умолчанию открываем http-порт (WebSocket с самоподписанным
    /// сертификатом в iOS-приложении не работает); режим «https» нужен только для камеры (оплата по лицу) и доверенного сертификата.
    private var target: URL? {
        guard let s = saved, let u = URL(string: s), let host = u.host else { return nil }
        if useHTTPS { return u }
        var port = 3080
        if let f = u.fragment {
            for part in f.split(separator: "&") where part.hasPrefix("h=") { port = Int(part.dropFirst(2)) ?? 3080 }
        }
        let token = (u.fragment ?? "").split(separator: "&").first(where: { $0.hasPrefix("t=") }).map(String.init) ?? ""
        return URL(string: "http://\(host):\(port)/kiosk#\(token)")
    }

    var body: some View {
        ZStack {
            Palette.bg.ignoresSafeArea()
            if let url = target {
                KioskWebView(url: url, reloadID: reloadID) { ok, err in
                    loaded = ok; error = err
                    if err != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 4) { if !loaded { reloadID += 1 } } }
                }.ignoresSafeArea()
                if !loaded { ConnectingView(host: url.host ?? "", error: error, retry: { reloadID += 1 }, change: forget) }
                Color.clear.frame(width: 80, height: 80).contentShape(Rectangle())
                    .onTapGesture { resetTaps += 1; if resetTaps >= 5 { resetTaps = 0; showMenu = true } }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            } else {
                ScannerView { code in accept(code) }.ignoresSafeArea()
                ScannerOverlay(manual: { showManual = true })
            }
        }
        .sheet(isPresented: $showManual) {
            VStack(spacing: 14) {
                Text("Адрес киоска").font(.headline)
                Text("Вставьте ссылку с кассы (кнопка «Подключить киоск»)")
                    .font(.footnote).foregroundColor(.gray).multilineTextAlignment(.center)
                TextField("https://192.168.1.5:3443/kiosk#t=…", text: $manual)
                    .textFieldStyle(RoundedBorderTextFieldStyle())
                    .autocapitalization(.none).disableAutocorrection(true)
                HStack(spacing: 12) {
                    Button("Отмена") { showManual = false }
                    Button("Подключить") { accept(manual); showManual = false }
                }
                Spacer()
            }.padding(24)
        }
        .actionSheet(isPresented: $showMenu) {
            ActionSheet(title: Text("Киоск"), message: Text(useHTTPS ? "Режим: HTTPS (для камеры, нужен доверенный сертификат)" : "Режим: HTTP (быстро и надёжно, без оплаты по лицу)"), buttons: [
                .default(Text(useHTTPS ? "Перейти на HTTP" : "Перейти на HTTPS (лицо)")) { setHTTPS(!useHTTPS) },
                .default(Text("Обновить страницу")) { reloadID += 1 },
                .destructive(Text("Забыть кассу")) { forget() },
                .cancel(Text("Закрыть")),
            ])
        }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
    }

    private func setHTTPS(_ v: Bool) { useHTTPS = v; UserDefaults.standard.set(v, forKey: "useHTTPS"); loaded = false; error = nil; reloadID += 1 }

    private func accept(_ s: String) {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let u = URL(string: t), u.scheme?.hasPrefix("http") == true, t.contains("/kiosk") else { return }
        UserDefaults.standard.set(t, forKey: "kioskURL")
        loaded = false; error = nil
        saved = t
    }
    private func forget() {
        UserDefaults.standard.removeObject(forKey: "kioskURL")
        resetTaps = 0; loaded = false; error = nil; saved = nil
    }
}

/// Экран «Подключаемся к кассе…» с понятной ошибкой и подсказками.
struct ConnectingView: View {
    let host: String
    let error: String?
    let retry: () -> Void
    let change: () -> Void
    @State private var spin = false

    var body: some View {
        ZStack {
            Palette.bg.ignoresSafeArea()
            ScrollView { VStack(spacing: 18) {
                ZStack {
                    Circle().fill(Palette.accent.opacity(0.12)).frame(width: 96, height: 96)
                    Circle().trim(from: 0, to: 0.28).stroke(Palette.accent, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                        .frame(width: 96, height: 96).rotationEffect(.degrees(spin ? 360 : 0))
                        .animation(Animation.linear(duration: 1.1).repeatForever(autoreverses: false), value: spin)
                    Text("L").font(.system(size: 38, weight: .bold, design: .rounded)).foregroundColor(Palette.accent)
                }
                Text(error == nil ? "Подключаемся к кассе…" : "Нет связи с кассой")
                    .font(.system(size: 22, weight: .semibold, design: .rounded)).foregroundColor(Palette.ink)
                Text(host).font(.system(size: 15, design: .monospaced)).foregroundColor(.gray)
                if let e = error {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(e).font(.footnote).foregroundColor(Color.red)
                        Text("• Телефон и ПК должны быть в одной Wi-Fi сети\n• Касса запущена (npm start)\n• Брандмауэр Windows пропускает порт 3080\n• В настройках iPhone разрешён доступ к локальной сети для Lumen Kiosk")
                            .font(.footnote).foregroundColor(Palette.ink.opacity(0.75))
                    }.padding(14).background(Color.white).cornerRadius(16)
                    HStack(spacing: 12) {
                        Button(action: retry) { Text("Повторить").bold().frame(maxWidth: .infinity).padding(14).background(Palette.accent).foregroundColor(.white).cornerRadius(14) }
                        Button(action: change) { Text("Другая касса").bold().frame(maxWidth: .infinity).padding(14).background(Color.white).foregroundColor(Palette.accent).cornerRadius(14) }
                    }
                }
            }.padding(28).frame(maxWidth: 520).padding(.top, 60) }
        }.onAppear { spin = true }
    }
}

/// Рамка и подсказки поверх камеры QR-сканера.
struct ScannerOverlay: View {
    let manual: () -> Void
    var body: some View {
        GeometryReader { g in
            let side = min(g.size.width, g.size.height) * 0.62
            ZStack {
                Color.black.opacity(0.35).ignoresSafeArea()
                RoundedRectangle(cornerRadius: 28).frame(width: side, height: side).blendMode(.destinationOut)
                RoundedRectangle(cornerRadius: 28).stroke(Color.white, lineWidth: 4).frame(width: side, height: side)
                VStack(spacing: 8) {
                    Text("Подключение к кассе").font(.system(size: 24, weight: .bold, design: .rounded)).foregroundColor(.white)
                    Text("Наведите камеру на QR-код кассы").font(.system(size: 16)).foregroundColor(.white.opacity(0.85))
                }.position(x: g.size.width / 2, y: g.size.height * 0.14)
                Button(action: manual) {
                    Text("Ввести адрес вручную").font(.system(size: 16, weight: .semibold)).padding(.horizontal, 22).padding(.vertical, 14)
                        .background(Color.white).foregroundColor(Palette.accent).cornerRadius(16)
                }.position(x: g.size.width / 2, y: g.size.height * 0.88)
            }.compositingGroup()
        }.ignoresSafeArea()
    }
}
