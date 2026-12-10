import SwiftUI

/// Which form sheet is open.
enum Editor: Identifiable {
    case fuel(FuelLog?)
    case service(ServiceLog?, ServiceKind)
    case vehicle(Vehicle?)

    var id: String {
        switch self {
        case let .fuel(f): "fuel-\(f?.id ?? "new")"
        case let .service(s, k): "service-\(s?.id ?? "new-\(k.rawValue)")"
        case let .vehicle(v): "vehicle-\(v?.id ?? "new")"
        }
    }
}

extension View {
    func editorSheet(_ item: Binding<Editor?>) -> some View {
        sheet(item: item) { e in
            switch e {
            case let .fuel(f): FuelFormView(existing: f)
            case let .service(s, k): ServiceFormView(existing: s, kind: k)
            case let .vehicle(v): VehicleFormView(existing: v)
            }
        }
    }
}

/// Toolbar "+" (actions live in the toolbar, not the tab bar — Apple HIG).
struct AddMenu: View {
    @Binding var editor: Editor?
    var body: some View {
        Menu {
            Button("Add fuel", systemImage: "fuelpump") { editor = .fuel(nil) }
            Button("Add service", systemImage: "wrench.adjustable") { editor = .service(nil, .engine_oil) }
            Button("Add vehicle", systemImage: "motorcycle") { editor = .vehicle(nil) }
        } label: {
            Image(systemName: "plus")
        }
        .accessibilityLabel("Add")
    }
}
