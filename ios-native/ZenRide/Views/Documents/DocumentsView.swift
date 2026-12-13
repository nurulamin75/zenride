import SwiftUI

extension RideDocument {
    /// "Expired", "Expires in 5 days" (due) or "Till 8 Dec 2027".
    var expiry: (text: String, due: Bool)? {
        guard let expiresOn else { return nil }
        let days = Day.daysBetween(Day.today, expiresOn)
        if days < 0 { return (L("Expired"), true) }
        if days <= 30 { return (L("Expires %@", Day.relative(days)), true) }
        return (L("Till %@", Day.short(expiresOn, withYear: true)), false)
    }
}

struct DocRow: View {
    @Environment(Store.self) private var store
    let doc: RideDocument

    var body: some View {
        let vehicle = store.data.vehicles.first { $0.id == doc.vehicleId }
        HStack(spacing: 14) {
            Bubble(symbol: doc.kind.symbol, size: 44)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(doc.displayTitle).font(.headline)
                    if doc.driveFileId != nil { Image(systemName: "paperclip").font(.caption).foregroundStyle(.secondary).accessibilityLabel(L("Has a file")) }
                }
                let detail = [doc.title == nil ? nil : doc.kind.label, vehicle?.name, doc.number].compactMap { $0 }.joined(separator: " · ")
                if !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }
            }
            Spacer()
            if let exp = doc.expiry {
                if exp.due { Tag(text: exp.text, danger: true) } else { Text(exp.text).font(.footnote).foregroundStyle(.secondary) }
            }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

struct DocumentsView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var editor: Editor?

    var body: some View {
        let docs = store.data.docs
        let groups = ([(key: "personal", label: L("Personal"), items: docs.filter { $0.vehicleId == nil })]
            + store.data.vehicles.map { v in (key: v.id, label: v.name, items: docs.filter { $0.vehicleId == v.id }) })
            .filter { !$0.items.isEmpty }

        List {
            if groups.isEmpty {
                ContentUnavailableView {
                    Label(L("No documents yet"), systemImage: "doc.text")
                } description: {
                    Text(L("Add your driving licence, registration, insurance or tax token to keep them in one place."))
                } actions: {
                    Button(L("Add document")) { editor = .document(nil) }.buttonStyle(.glassProminent)
                }
                .listRowBackground(Color.clear)
            }
            ForEach(groups, id: \.key) { group in
                Section(group.label) {
                    ForEach(group.items) { doc in
                        Button { editor = .document(doc) } label: { DocRow(doc: doc) }.buttonStyle(.plain)
                    }
                }
            }
            Section {} footer: {
                Text(backup.connected
                    ? L("Attached files are saved in your Google Drive, in ZenRide/Documents.")
                    : L("Connect Google Drive in Settings to attach photos and PDFs. Expiry reminders work without it."))
            }
        }
        .navigationTitle(L("Documents"))
        .toolbar { Button(L("Add document"), systemImage: "plus") { editor = .document(nil) } }
        .editorSheet($editor)
    }
}
