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
