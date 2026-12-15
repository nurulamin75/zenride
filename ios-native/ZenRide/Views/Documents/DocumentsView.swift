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
    /// Tab root draws its own title row. Pushed from Home or Settings keeps the system back button.
    var root = false
    @State private var editor: Editor?

    var body: some View {
        let docs = store.data.docs
        let groups = ([(key: "personal", label: L("Personal"), items: docs.filter { $0.vehicleId == nil })]
            + store.data.vehicles.map { v in (key: v.id, label: v.name, items: docs.filter { $0.vehicleId == v.id }) })
            .filter { !$0.items.isEmpty }

        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if groups.isEmpty {
                    ContentUnavailableView {
                        Label(L("No documents yet"), systemImage: "doc.text")
                    } description: {
                        Text(L("Add your driving licence, registration, insurance or tax token to keep them in one place."))
                    } actions: {
                        Button(L("Add document")) { editor = .document(nil) }.buttonStyle(.glassProminent)
                    }
                    .padding(.top, 40)
                }
                ForEach(groups, id: \.key) { group in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(group.label).font(.caption.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase)
                        VStack(spacing: 8) {
                            ForEach(group.items) { doc in
                                Button { editor = .document(doc) } label: {
                                    HStack(spacing: 8) {
                                        DocRow(doc: doc)
                                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                                    }
                                    .padding(.leading, 6)
                                    .padding(.trailing, 16)
                                    .padding(.vertical, 6)
                                    .background(Color(.secondarySystemBackground), in: Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                Text(backup.connected
                    ? L("Attached files are saved in your Google Drive, in ZenRide/Documents.")
                    : L("Connect Google Drive in Settings to attach photos and PDFs. Expiry reminders work without it."))
                    .font(.footnote).foregroundStyle(.secondary).frame(maxWidth: .infinity).multilineTextAlignment(.center)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
        }
        .navigationTitle(root ? "" : L("Files"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(root ? .hidden : .automatic, for: .navigationBar)
        .toolbar {
            if !root {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(L("Add document"), systemImage: "plus") { editor = .document(nil) }
                }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if root {
                ScreenHeader(title: L("Files")) {
                    Button { editor = .document(nil) } label: {
                        Image(systemName: "plus").font(.system(size: 17, weight: .semibold)).foregroundStyle(.primary)
                    }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.circle)
                    .tint(.primary)
                    .accessibilityLabel(L("Add document"))
                }
            }
        }
        .editorSheet($editor)
    }
}
