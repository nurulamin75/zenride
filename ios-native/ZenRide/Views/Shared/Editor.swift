import SwiftUI

/// Which form sheet is open.
enum Editor: Identifiable {
    case fuel(FuelLog?)
    case service(ServiceLog?, ServiceKind)
    case expense(ExpenseLog?)
    case trip(Trip?)
    case vehicle(Vehicle?)
    case document(RideDocument?)

    var id: String {
        switch self {
        case let .fuel(f): "fuel-\(f?.id ?? "new")"
        case let .service(s, k): "service-\(s?.id ?? "new-\(k.rawValue)")"
        case let .expense(x): "expense-\(x?.id ?? "new")"
        case let .trip(t): "trip-\(t?.id ?? "new")"
        case let .vehicle(v): "vehicle-\(v?.id ?? "new")"
        case let .document(d): "document-\(d?.id ?? "new")"
        }
    }

    init(_ entry: Entry) {
        switch entry {
        case let .fuel(f): self = .fuel(f)
        case let .service(s): self = .service(s, s.kind)
        case let .expense(x): self = .expense(x)
        case let .trip(t): self = .trip(t)
        }
    }
}

extension View {
    func editorSheet(_ item: Binding<Editor?>) -> some View {
        sheet(item: item) { e in
            switch e {
            case let .fuel(f): FuelFormView(existing: f)
            case let .service(s, k): ServiceFormView(existing: s, kind: k)
            case let .expense(x): ExpenseFormView(existing: x)
            case let .trip(t): TripFormView(existing: t)
            case let .vehicle(v): VehicleFormView(existing: v)
            case let .document(d): DocumentFormView(existing: d)
            }
        }
    }
}

/// Toolbar "+" (actions live in the toolbar, not the tab bar — Apple HIG).
struct AddMenu: View {
    @Binding var editor: Editor?
    /// Draws the glass circle itself. Tab screens use this beside a large title; the system toolbar draws its own circle.
    var circled = false
    @Environment(RideRecorder.self) private var ride
    var body: some View {
        Menu {
            Button(L("Add fuel"), systemImage: "fuelpump") { editor = .fuel(nil) }
            Button(L("Add service"), systemImage: "wrench.adjustable") { editor = .service(nil, .engine_oil) }
            Button(L("Add expense"), systemImage: "creditcard") { editor = .expense(nil) }
            Button(L("Record trip (GPS)"), systemImage: "location.north.circle") { ride.presented = true }
            Button(L("Add trip"), systemImage: "point.topleft.down.to.point.bottomright.curvepath") { editor = .trip(nil) }
            Divider()
            Button(L("Add vehicle"), systemImage: "motorcycle") { editor = .vehicle(nil) }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: circled ? 19 : 17, weight: .semibold))
                .foregroundStyle(.primary)
                // Home's circled plus matches the 52 pt logo on the other side.
                .frame(width: circled ? 31 : nil, height: circled ? 31 : nil)
        }
        .modifier(GlassCircleButton(enabled: circled))
        .accessibilityLabel(L("Add"))
    }
}

/// Same round glass control the system draws in the Home toolbar.
struct GlassCircleButton: ViewModifier {
    var enabled: Bool
    func body(content: Content) -> some View {
        if enabled {
            content.buttonStyle(.glass).buttonBorderShape(.circle).tint(.primary)
        } else {
            content
        }
    }
}

/// The round plus used beside a large page title.
struct PlusGlyph: View {
    var body: some View {
        Image(systemName: "plus")
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(.primary)
            .modifier(GlassCircleButton(enabled: true))
    }
}

/// Large title and trailing action, vertically centered with each other.
struct ScreenHeader<Trailing: View>: View {
    let title: String
    /// Match the screen behind it (grouped lists are gray) so there's no white strip.
    var background: Color = Color(.systemBackground)
    @ViewBuilder var trailing: () -> Trailing
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Text(title)
                .font(.system(size: 31, weight: .bold))
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            trailing()
        }
        .padding(.horizontal, 20)
        .padding(.top, 4)
        .padding(.bottom, 6)
        .background(background)
    }
}
