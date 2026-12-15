import SwiftUI
import UIKit

extension Color {
    private static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
    // Pastel card surfaces (same palette as the web app)
    static let lilac = dyn(0xEEF0FD, 0x1D1F33)
    static let sky = dyn(0xE7F1F8, 0x17252E)
    static let rose = dyn(0xFBEAF0, 0x2C1C22)
    static let lilacBar = dyn(0x6672D6, 0x8A95EF)
    /// Solid purple for the Home summary card (white text ≥ 5.8:1 light, 7.6:1 dark).
    static let plate = dyn(0x4F5BC4, 0x3F4AA8)
    static let skyBar = dyn(0x58809B, 0x6A93AD)
    static let roseBar = dyn(0xB94F74, 0xC97B97)
    static let sun = Color(UIColor(hex: 0xF6E27F))
    static let ink = Color(UIColor(hex: 0x111111))
    static let okText = dyn(0x1F7A50, 0x4CC38A)
    static let warnText = dyn(0x94560E, 0xE8A44A)
    static let dangerFill = Color(UIColor(hex: 0xC9252B))
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

enum Tone: CaseIterable {
    case lilac, sky, rose
    var fill: Color { switch self { case .lilac: .lilac; case .sky: .sky; case .rose: .rose } }
    var bar: Color { switch self { case .lilac: .lilacBar; case .sky: .skyBar; case .rose: .roseBar } }
}

/// Section header used inside scroll views (Apple's large-title style lists).
struct SectionTitle: View {
    let text: String
    var trailing: AnyView? = nil
    var body: some View {
        HStack {
            Text(text).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
            Spacer()
            trailing
        }
        .padding(.horizontal, 4)
        .padding(.top, 18)
    }
}

/// Round white "bubble" behind an SF Symbol, as on the pastel cards.
struct Bubble: View {
    let symbol: String
    var size: CGFloat = 46
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.4, weight: .medium))
            .frame(width: size, height: size)
            .background(.background, in: .circle)
            .accessibilityHidden(true)
    }
}

/// Black capsule tag ("64% used").
struct Tag: View {
    let text: String
    var danger = false
    var body: some View {
        Text(text)
            .font(.footnote.weight(.semibold))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .foregroundStyle(danger ? Color.white : Color(.systemBackground))
            .background(danger ? Color.dangerFill : Color(.label), in: .capsule)
    }
}


/// iOS Settings-style row icon: a white symbol on a coloured rounded square, all the same width.
struct TileLabelStyle: LabelStyle {
    let color: Color
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 14) {
            configuration.icon
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 30, height: 30)
                .background(color, in: .rect(cornerRadius: 8, style: .continuous))
                .accessibilityHidden(true)
            configuration.title
        }
    }
}

extension LabelStyle where Self == TileLabelStyle {
    static func tile(_ color: Color) -> TileLabelStyle { TileLabelStyle(color: color) }
}

extension Color {
    // Accessible (≥ 4.4:1 with white) versions of the iOS system tints, same as the web app.
    static let tileBlue = Color(UIColor(hex: 0x0062CC))
    static let tileGreen = Color(UIColor(hex: 0x248A3D))
    static let tileOrange = Color(UIColor(hex: 0xC93400))
    static let tilePurple = Color(UIColor(hex: 0x5856D6))
    static let tileViolet = Color(UIColor(hex: 0x8944AB))
    static let tileGray = Color(UIColor(hex: 0x6C6C70))
    static let tileRed = Color(UIColor(hex: 0xD70015))
    static let tileInk = Color(UIColor(hex: 0x1C1C1E))
}
