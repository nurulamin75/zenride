import SwiftUI

/// Semicircle of ticks, drawn from one pivot so the segments stay evenly spaced.
private struct ArcGauge: View {
    var meter: Double?

    var body: some View {
        Canvas { context, size in
            let count = 13
            let pivot = CGPoint(x: size.width / 2, y: size.height - 4)
            let stem: CGFloat = 100
            let tickH: CGFloat = 24
            let tickW: CGFloat = 13
            let filled = Int((min(1, max(0, meter ?? 1)) * Double(count)).rounded())
            let active = meter == nil ? Color.lilacBar : Color.roseBar
            let idle = Color(.systemBackground)
            for i in 0..<count {
                let deg = -80.0 + (160.0 / Double(count - 1)) * Double(i)
                var mark = context
                mark.translateBy(x: pivot.x, y: pivot.y)
                mark.rotate(by: .degrees(deg))
                let rect = CGRect(x: -tickW / 2, y: -stem, width: tickW, height: tickH)
                mark.fill(Path(roundedRect: rect, cornerRadius: tickW / 2), with: .color(i < filled ? active : idle))
            }
        }
        .frame(height: 112)
        .accessibilityHidden(true)
    }
}

/// The home card. The round button swaps what it shows and which of the ten styles it uses.
struct SummaryCard: View {
    @Environment(Store.self) private var store
    @Environment(\.colorScheme) private var scheme
    @State private var customizing = false
    let monthKey: String
    let stats: VehicleStats
    let fuel: Double
    let service: Double
    let expense: Double
    let ridden: Double
    let oil: Reminder

    var body: some View {
        let face = Self.face(store.settings, monthKey: monthKey, stats: stats, fuel: fuel, service: service, expense: expense, ridden: ridden, oil: oil)
        Group {
            switch store.settings.homeStyle {
            case .plate: plate(face)
            case .lilac: pastel(face, .lilac)
            case .sky: pastel(face, .sky)
            case .rose: pastel(face, .rose)
            case .sun: pastel(face, .sun)
            case .arc: arc(face)
            case .poster: poster(face)
            case .overview: overview(face)
            case .rows: rows(face)
            case .ink: ink(face)
            }
        }
        .sheet(isPresented: $customizing) { customize }
    }

    private var customize: some View {
        NavigationStack {
            Form {
                Picker(L("Show"), selection: Binding(get: { store.settings.homeFocus }, set: { v in store.update { $0.homeFocus = v } })) {
                    Text(L("Odometer")).tag(HomeFocus.odometer)
                    Text(L("Mileage")).tag(HomeFocus.mileage)
                    Text(L("This month")).tag(HomeFocus.month)
                    Text(L("Engine oil")).tag(HomeFocus.oil)
                }
                Picker(L("Style"), selection: Binding(get: { store.settings.homeStyle }, set: { v in store.update { $0.homeStyle = v } })) {
                    ForEach(HomeStyle.allCases, id: \.self) { Text(Self.styleName($0)).tag($0) }
                }
            }
            .navigationTitle(L("Customize card"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(L("Done")) { customizing = false } } }
        }
        .presentationDetents([.medium, .large])
    }

    private func tune(onDark: Bool) -> some View {
        Button { customizing = true } label: {
            Image(systemName: "slider.horizontal.3")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(onDark ? .white : Color.ink)
                .frame(width: 42, height: 42)
                .background(onDark ? AnyShapeStyle(.white.opacity(0.18)) : AnyShapeStyle(Color(.systemBackground)), in: .circle)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(L("Customize card"))
    }

    private func plate(_ face: Face) -> some View {
        VStack(spacing: 0) {
            HStack { tune(onDark: true); Spacer() }
            hero(face, light: true).padding(.top, 8)
            figures(face.figures, onDark: true, onPlate: true).padding(.top, 22)
        }
        .padding(16)
        .foregroundStyle(.white)
        // Solid purple (no gradient); white text stays above 4.5:1 in both modes.
        .background(Color.plate, in: .rect(cornerRadius: 32, style: .continuous))
    }

    private func pastel(_ face: Face, _ fill: Color) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                tune(onDark: false)
                Text(face.label).font(.headline)
                Spacer(minLength: 8)
                Text(face.pill).font(.subheadline.weight(.medium)).lineLimit(1).minimumScaleFactor(0.7)
                    .padding(.horizontal, 12).padding(.vertical, 7)
                    .background(Color(.systemBackground), in: .capsule)
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(face.value).font(.system(size: 54, weight: .semibold)).monospacedDigit()
                if !face.unit.isEmpty { Text(face.unit).font(.title3).foregroundStyle(.secondary) }
            }
            .padding(.top, 16)
            figures(face.figures, onDark: false).padding(.top, 16)
        }
        .padding(20)
        .background(fill, in: .rect(cornerRadius: 30, style: .continuous))
    }

    private func arc(_ face: Face) -> some View {
        VStack(spacing: 8) {
            HStack { tune(onDark: false); Spacer() }
            arcMeter(face.meter)
            Text(face.label).font(.subheadline).foregroundStyle(.secondary)
            Text(face.value).font(.system(size: 48, weight: .semibold)).monospacedDigit()
            if !face.unit.isEmpty { Text(face.unit).foregroundStyle(.secondary) }
            Text(face.pill).font(.subheadline).foregroundStyle(.secondary)
            figures(face.figures, onDark: false)
        }
        .padding(16)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 32, style: .continuous))
    }

    private func arcMeter(_ meter: Double?) -> some View {
        ArcGauge(meter: meter)
    }

    private func poster(_ face: Face) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 8) {
                    tune(onDark: false)
                    Text(face.label).font(.headline)
                }
                Spacer()
                Text(face.value).font(.system(size: 44, weight: .semibold)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1)
            }
            ForEach(face.figures) { f in
                HStack {
                    Text(f.k).foregroundStyle(.secondary)
                    Spacer()
                    Text(f.v).font(.title2.weight(.semibold)).monospacedDigit()
                }
                .padding(.vertical, 12)
                .overlay(alignment: .top) { Divider() }
            }
            Text(face.pill).font(.footnote).foregroundStyle(.secondary).padding(.top, 4)
        }
        .padding(18)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 28, style: .continuous))
    }

    private func overview(_ face: Face) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            tune(onDark: false)
            Text(face.label).font(.subheadline).foregroundStyle(.secondary)
            Text(face.value).font(.system(size: 40, weight: .semibold)).monospacedDigit()
            Text(face.pill).foregroundStyle(.secondary)
            if let meter = face.meter {
                ProgressView(value: meter).tint(.lilacBar)
            }
            figures(face.figures, onDark: false)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 28, style: .continuous))
    }

    private func rows(_ face: Face) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(face.label).font(.headline)
                Spacer()
                tune(onDark: false)
            }
            row(face.pill, "\(face.value) \(face.unit)".trimmingCharacters(in: .whitespaces))
            ForEach(face.figures) { f in row(f.k, f.v) }
        }
        .padding(18)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 28, style: .continuous))
    }

    private func row(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).foregroundStyle(.secondary)
            Spacer()
            Text(v).fontWeight(.semibold).monospacedDigit()
        }
        .padding(.vertical, 10)
    }

    private func ink(_ face: Face) -> some View {
        VStack(spacing: 8) {
            HStack { tune(onDark: true); Spacer() }
            hero(face, light: true)
            figures(face.figures, onDark: true)
        }
        .padding(16)
        .foregroundStyle(Color(.systemBackground))
        .background(Color(.label), in: .rect(cornerRadius: 32, style: .continuous))
    }

    private func hero(_ face: Face, light: Bool) -> some View {
        VStack(spacing: 8) {
            Text(face.label).font(.subheadline).opacity(light ? 0.9 : 1).foregroundStyle(light ? .white : .secondary)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(face.value).font(.system(size: 46, weight: .semibold)).monospacedDigit()
                if !face.unit.isEmpty { Text(face.unit).font(.title3.weight(.medium)).opacity(0.9) }
            }
            Text(face.pill)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.ink)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(Color.sun, in: .capsule)
        }
        .frame(maxWidth: .infinity)
    }

    private func figures(_ items: [FaceItem], onDark: Bool, onPlate: Bool = false) -> some View {
        // On the purple card in dark mode, white tiles glare: use translucent dark tiles there.
        let dim = onPlate && scheme == .dark
        return HStack(spacing: 8) {
            ForEach(items) { f in
                VStack(spacing: 2) {
                    Text(f.k).font(.caption2).lineLimit(1).minimumScaleFactor(0.6)
                    Text(f.v).font(.callout.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .background(dim ? AnyShapeStyle(Color(red: 0.325, green: 0.373, blue: 0.753)) : onDark ? AnyShapeStyle(.white.opacity(0.94)) : AnyShapeStyle(Color(.systemBackground)), in: .rect(cornerRadius: 18, style: .continuous))
                .foregroundStyle(dim ? Color.white : Color.ink)
            }
        }
    }

    private struct Face {
        var label: String
        var value: String
        var unit: String
        var pill: String
        var figures: [FaceItem]
        var meter: Double?
    }

    private struct FaceItem: Identifiable {
        var id: String { k }
        var k: String
        var v: String
    }

    private static func styleName(_ style: HomeStyle) -> String {
        switch style {
        case .plate: L("Balance")
        case .lilac: L("Lilac")
        case .sky: L("Sky")
        case .rose: L("Rose")
        case .sun: L("Sun")
        case .arc: L("Arc")
        case .poster: L("Big type")
        case .overview: L("Overview")
        case .rows: L("Rows")
        case .ink: L("Ink")
        }
    }

    private static func face(_ s: Settings, monthKey: String, stats: VehicleStats, fuel: Double, service: Double, expense: Double, ridden: Double, oil: Reminder) -> Face {
        let unit = s.distanceUnit.rawValue
        let econ = stats.fuelType.economyUnit(s)
        let spent = fuel + service + expense
        let month = Day.date(monthKey + "-01").formatted(.dateTime.month(.wide).locale(Lang.locale))
        switch s.homeFocus {
        case .mileage:
            return Face(
                label: stats.estimated ? L("Avg. mileage ≈") : L("Avg. mileage"),
                value: stats.avgEconomy.map { Num.n($0, 1) } ?? "—",
                unit: econ,
                pill: stats.lastEconomy.map { L("Last mileage") + " " + Num.n($0, 1) } ?? L("Not enough fill-ups yet"),
                figures: [
                    FaceItem(k: L("Odometer"), v: Num.n(stats.odometer)),
                    FaceItem(k: L("Best %@", econ), v: stats.bestEconomy.map { Num.n($0, 1) } ?? "—"),
                    FaceItem(k: L("Per %@", unit), v: stats.costPerDistance.map { Num.money($0, s, digits: 2) } ?? "—"),
                ],
                meter: stats.avgEconomy.flatMap { avg in stats.bestEconomy.map { best in min(1, avg / best) } }
            )
        case .month:
            return Face(
                label: month,
                value: Num.money(spent, s),
                unit: "",
                pill: "\(Num.n(ridden)) \(unit)",
                figures: [
                    FaceItem(k: L("Fuel"), v: Num.money(fuel, s)),
                    FaceItem(k: L("Service"), v: Num.money(service, s)),
                    FaceItem(k: L("Other"), v: Num.money(expense, s)),
                ],
                meter: nil
            )
        case .oil:
            let known = oil.state != .unknown && oil.remainingDistance != nil
            let left = oil.remainingDistance ?? 0
            let span = oil.dueDistance.flatMap { due in oil.last.map { due - $0.odometer } }
            return Face(
                label: L("Engine oil"),
                value: known ? Num.n(abs(left)) : "—",
                unit: known ? (left >= 0 ? L("%@ left", unit) : L("%@ over", unit)) : "",
                pill: known ? L("%@%% used", "\(Int((oil.progress * 100).rounded()))") : L("Not set"),
                figures: [
                    FaceItem(k: L("Last"), v: oil.last.map { Num.n($0.odometer) } ?? "—"),
                    FaceItem(k: L("Every"), v: span.map { Num.n($0) } ?? "—"),
                    FaceItem(k: L("This month"), v: Num.money(spent, s)),
                ],
                meter: known ? oil.progress : nil
            )
        case .odometer:
            return Face(
                label: L("Odometer"),
                value: Num.n(stats.odometer),
                unit: unit,
                pill: "\(Num.n(ridden)) \(unit) · \(month)",
                figures: [
                    FaceItem(k: stats.estimated ? L("Avg. mileage ≈") : L("Avg. mileage"), v: stats.avgEconomy.map { Num.n($0, 1) } ?? "—"),
                    FaceItem(k: L("Last mileage"), v: stats.lastEconomy.map { Num.n($0, 1) } ?? "—"),
                    FaceItem(k: L("This month"), v: Num.money(spent, s)),
                ],
                meter: nil
            )
        }
    }
}
