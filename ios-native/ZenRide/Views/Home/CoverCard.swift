import PhotosUI
import SwiftUI

/// Decodes "data:image/jpeg;base64,…" covers once and keeps them in memory.
@MainActor
enum CoverImages {
    private static var cache: [String: UIImage] = [:]
    static func image(for v: Vehicle) -> UIImage? {
        guard let s = v.cover else { return nil }
        let key = "\(v.id):\(s.count):\(s.suffix(24))"
        if let hit = cache[key] { return hit }
        guard let comma = s.firstIndex(of: ","), let data = Data(base64Encoded: String(s[s.index(after: comma)...])), let img = UIImage(data: data) else { return nil }
        cache[key] = img
        return img
    }

    /// Resize to 1200 px wide and JPEG at 0.72 — the same budget as the web app.
    static func encode(_ data: Data) -> String? {
        guard let img = UIImage(data: data) else { return nil }
        let scale = min(1, 1200 / img.size.width)
        let size = CGSize(width: (img.size.width * scale).rounded(), height: (img.size.height * scale).rounded())
        let fmt = UIGraphicsImageRendererFormat.default()
        fmt.scale = 1
        let resized = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpeg = resized.jpegData(compressionQuality: 0.72) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

struct CoverCard: View {
    @Environment(Store.self) private var store
    let vehicle: Vehicle
    let odometer: Double
    @State private var pick: PhotosPickerItem?
    @State private var showPicker = false
    @State private var confirmRemove = false

    var body: some View {
        ZStack {
            if let img = CoverImages.image(for: vehicle) {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFill()
                    .accessibilityLabel("Cover photo of \(vehicle.name)")
            } else {
                Color.lilac
                Image(systemName: vehicle.type.symbol)
                    .font(.system(size: 96, weight: .light))
                    .foregroundStyle(Color.lilacBar.opacity(0.6))
                    .offset(y: -18)
                    .accessibilityHidden(true)
            }
        }
        .frame(maxWidth: .infinity)
        .aspectRatio(16 / 11, contentMode: .fit)
        .clipShape(.rect(cornerRadius: 32, style: .continuous))
        .overlay(alignment: .bottomLeading) { plate }
        .overlay(alignment: .topTrailing) { photoButton }
        .photosPicker(isPresented: $showPicker, selection: $pick, matching: .images)
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self), let cover = CoverImages.encode(data) {
                    var v = vehicle
                    v.cover = cover
                    store.save(v)
                }
                pick = nil
            }
        }
        .confirmationDialog("Remove cover photo?", isPresented: $confirmRemove, titleVisibility: .visible) {
            Button("Remove", role: .destructive) {
                var v = vehicle
                v.cover = nil
                store.save(v)
            }
        }
    }

    /// Odometer on Liquid Glass, floating over the photo.
    private var plate: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Odometer").font(.footnote.weight(.medium)).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(Num.n(odometer)).font(.system(size: 34, weight: .bold, design: .rounded)).monospacedDigit()
                Text(store.settings.distanceUnit.rawValue).font(.subheadline.weight(.medium)).foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 11)
        .glassEffect(.regular, in: .rect(cornerRadius: 24, style: .continuous))
        .padding(12)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var photoButton: some View {
        if vehicle.cover == nil {
            Button { showPicker = true } label: {
                Label("Add cover photo", systemImage: "photo.badge.plus").font(.subheadline.weight(.medium))
            }
            .buttonStyle(.glass)
            .padding(12)
        } else {
            Menu {
                Button("Choose a new photo", systemImage: "photo") { showPicker = true }
                Button("Remove photo", systemImage: "trash", role: .destructive) { confirmRemove = true }
            } label: {
                Image(systemName: "camera").font(.body.weight(.medium)).frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)
            .accessibilityLabel("Change cover photo")
            .padding(12)
        }
    }
}
