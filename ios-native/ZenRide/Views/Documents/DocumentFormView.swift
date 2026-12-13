import PhotosUI
import QuickLook
import SwiftUI
import UniformTypeIdentifiers

struct DocumentFormView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @Environment(\.dismiss) private var dismiss
    let existing: RideDocument?

    /// A file picked on this phone, waiting to be uploaded on save.
    private struct Attachment {
        let data: Data
        let type: UTType
        let image: UIImage?
    }

    private static let maxPDFBytes = 5 * 1024 * 1024

    @State private var kind: DocKind = .licence
    @State private var vehicleId = ""
    @State private var title = ""
    @State private var number = ""
    @State private var hasExpiry = false
    @State private var expiresOn = Date.now
    @State private var attachment: Attachment?
    @State private var pick: PhotosPickerItem?
    @State private var camera = false
    @State private var importing = false
    @State private var previewURL: URL?
    @State private var busy = false
    @State private var message: String?
    @State private var confirmDelete = false
    @State private var loaded = false
    @State private var saved = 0

    var body: some View {
        NavigationStack {
            Form {
                fileSection
                detailsSection
                if existing != nil { Section { Button(L("Delete document"), role: .destructive) { confirmDelete = true } } }
            }
            .disabled(busy)
            .navigationTitle(existing.map { $0.kind.label } ?? L("New document"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if busy {
                        ProgressView()
                    } else {
                        Button(L("Save"), systemImage: "checkmark") { Task { await save() } }.buttonStyle(.glassProminent)
                    }
                }
            }
            .onChange(of: pick) { _, item in
                guard let item else { return }
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) { attach(img) }
                    pick = nil
                }
            }
            .fullScreenCover(isPresented: $camera) { CameraPicker { attach($0) }.ignoresSafeArea() }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.pdf, .image]) { importFile($0) }
            .quickLookPreview($previewURL)
            .confirmationDialog(L("Delete this document?"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete"), role: .destructive) { Task { await delete() } }
            } message: {
                Text(existing?.driveFileId != nil ? L("The file moves to the trash in your Google Drive.") : L("This can't be undone."))
            }
            .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button(L("OK")) {} }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear(perform: load)
        }
    }

    private var detailsSection: some View {
        Section {
            Picker(L("Type"), selection: $kind) {
                ForEach(DocKind.allCases) { k in Label(k.label, systemImage: k.symbol).tag(k) }
            }
            .onChange(of: kind) { _, k in if existing == nil { defaultOwner(k) } }
            Picker(L("Belongs to"), selection: $vehicleId) {
                Text(L("Me (personal)")).tag("")
                ForEach(store.data.vehicles) { v in Text(v.name).tag(v.id) }
            }
            TextField(L("Title (optional)"), text: $title, prompt: kind == .other ? Text(L("Route permit")) : nil)
            TextField(L("Number (optional)"), text: $number)
            Toggle(L("Has an expiry date"), isOn: $hasExpiry)
            if hasExpiry { DatePicker(L("Expires on"), selection: $expiresOn, displayedComponents: .date) }
        } header: {
            Text(L("Details"))
        } footer: {
            Text(L("ZenRide reminds you 30 days before it expires."))
        }
    }

    @ViewBuilder private var fileSection: some View {
        let addTitle = attachment != nil || existing?.driveFileId != nil ? L("Replace with a photo") : L("Add a photo")
        Section {
            if let a = attachment {
                if let img = a.image {
                    Image(uiImage: img).resizable().scaledToFit().frame(maxHeight: 220).frame(maxWidth: .infinity)
                } else {
                    Label(L("PDF ready to upload"), systemImage: "doc.richtext")
                }
            } else if let id = existing?.driveFileId {
                Button(existing?.isPDF == true ? L("Open PDF") : L("View photo"), systemImage: existing?.isPDF == true ? "doc.richtext" : "photo") {
                    Task { await view(id) }
                }
            }
            if backup.connected {
                PhotosPicker(selection: $pick, matching: .images) {
                    Label(addTitle, systemImage: "photo.badge.plus")
                }
                if CameraPicker.available { Button(L("Take photo"), systemImage: "camera") { camera = true } }
                Button(L("Choose a PDF or image file"), systemImage: "folder") { importing = true }
            }
        } header: {
            Text(L("File"))
        } footer: {
            Text(backup.connected
                ? L("Saved in your Google Drive, in ZenRide/Documents. Only ZenRide and you can see it there.")
                : L("Connect Google Drive in Settings to attach a photo or PDF."))
        }
    }

    /// A licence is personal; other papers usually belong to the vehicle in use.
    private func defaultOwner(_ k: DocKind) {
        let active: String = store.activeVehicle?.id ?? ""
        vehicleId = k == .licence ? "" : active
    }

    private func attach(_ img: UIImage) {
        guard let jpeg = DataImage.jpeg(img, max: 2200, quality: 0.85, longestSide: true) else { return }
        attachment = Attachment(data: jpeg, type: .jpeg, image: UIImage(data: jpeg))
    }

    private func importFile(_ result: Result<URL, Error>) {
        guard let url = try? result.get() else { return }
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { message = L("Couldn't read that file."); return }
        if UTType(filenameExtension: url.pathExtension)?.conforms(to: .pdf) == true {
            guard data.count <= Self.maxPDFBytes else { message = L("That PDF is over 5 MB. Try a photo of the page instead."); return }
            attachment = Attachment(data: data, type: .pdf, image: nil)
        } else if let img = UIImage(data: data) {
            attach(img)
        } else {
            message = L("Choose a photo or a PDF.")
        }
    }

    private func view(_ fileId: String) async {
        busy = true
        defer { busy = false }
        do {
            let data = try await backup.drive().download(fileId)
            let url = URL.temporaryDirectory.appending(path: "\(existing?.displayTitle ?? "document").\(existing?.isPDF == true ? "pdf" : "jpg")")
            try data.write(to: url, options: .atomic)
            previewURL = url
        } catch {
            message = error.localizedDescription
        }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        var fileId = existing?.driveFileId
        var mimeType = existing?.mimeType
        do {
            if let a = attachment {
                let vehicle = store.data.vehicles.first { $0.id == vehicleId }
                let name = [kind.label, title.nilIfBlank, vehicle?.name].compactMap { $0 }.joined(separator: " - ") + "." + (a.type == .pdf ? "pdf" : "jpg")
                let drive = try await backup.drive()
                let mime = a.type.preferredMIMEType ?? "application/octet-stream"
                let uploaded = try await drive.uploadDocument(a.data, name: name, type: mime)
                if let old = fileId { try? await drive.trash(old) }
                fileId = uploaded
                mimeType = mime
            }
        } catch {
            message = error.localizedDescription
            return
        }
        store.save(RideDocument(id: existing?.id ?? newId(), kind: kind, vehicleId: vehicleId.nilIfBlank, title: title.nilIfBlank, number: number.nilIfBlank,
                                expiresOn: hasExpiry ? Day.string(expiresOn) : nil, driveFileId: fileId, mimeType: mimeType,
                                createdAt: existing?.createdAt ?? nowMs()))
        saved += 1
        dismiss()
    }

    private func delete() async {
        guard let e = existing else { return }
        if let id = e.driveFileId, backup.connected {
            busy = true
            defer { busy = false }
            do { try await backup.drive().trash(id) } catch { message = error.localizedDescription; return }
        }
        store.deleteDoc(e.id)
        dismiss()
    }

    private func load() {
        guard !loaded, let e = existing else { return }
        loaded = true
        kind = e.kind; vehicleId = e.vehicleId ?? ""; title = e.title ?? ""; number = e.number ?? ""
        if let d = e.expiresOn { hasExpiry = true; expiresOn = Day.date(d) }
    }
}
