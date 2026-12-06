import SwiftUI

@main
struct LiltApp: App {
    @StateObject private var model = LiltModel(demo: CommandLine.arguments.contains("--demo") || Bundle.main.bundleIdentifier == "org.lilt.language.preview")
    var body: some Scene {
        WindowGroup {
            LiltRootView(model: model).tint(LoomTokens.accent).preferredColorScheme(.dark)
                #if os(macOS)
                .frame(minWidth: 760, minHeight: 640)
                #endif
        }
        #if os(macOS)
        .defaultSize(width: 1240, height: 840)
        .windowStyle(.hiddenTitleBar)
        .commands { CommandGroup(replacing: .newItem) { } }
        #endif
        #if os(macOS)
        Settings { PreferencesView(model: model).tint(LoomTokens.accent).preferredColorScheme(.dark).frame(width: 620, height: 720) }
        #endif
    }
}
