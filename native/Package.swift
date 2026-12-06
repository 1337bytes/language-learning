// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LiltNative",
    platforms: [.macOS(.v14), .iOS(.v17)],
    products: [.library(name: "LiltCore", targets: ["LiltCore"])],
    targets: [
        .target(name: "LiltCore", resources: [.process("Resources")], linkerSettings: [.linkedFramework("JavaScriptCore")]),
        .testTarget(name: "LiltCoreTests", dependencies: ["LiltCore"])
    ]
)
