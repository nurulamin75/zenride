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
    var body: some View {
        Menu {
            Button(L("Add fuel"), systemImage: "fuelpump") { editor = .fuel(nil) }
            Button(L("Add service"), systemImage: "wrench.adjustable") { editor = .service(nil, .engine_oil) }
            Button(L("Add expense"), systemImage: "creditcard") { editor = .expense(nil) }
            Button(L("Add trip"), systemImage: "point.topleft.down.to.point.bottomright.curvepath") { editor = .trip(nil) }
            Divider()
            Button(L("Add vehicle"), systemImage: "motorcycle") { editor = .vehicle(nil) }
        } label: {
            Image(systemName: "plus")
        }
        .accessibilityLabel(L("Add"))
    }
}
