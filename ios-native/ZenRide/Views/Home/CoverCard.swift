import PhotosUI
import SwiftUI

struct CoverCard: View {
    @Environment(Store.self) private var store
    let vehicle: Vehicle
    let odometer: Double
    @State private var pick: PhotosPickerItem?
    @State private var showPicker = false
    @State private var confirmRemove = false

    var body: some View {
        ZStack {
            if let img = DataImage.image(vehicle.cover) {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFill()
                    .accessibilityLabel(L("Cover photo of %@", vehicle.name))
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
                if let data = try? await item.loadTransferable(type: Data.self), let cover = DataImage.cover(data) {
                    var v = vehicle
                    v.cover = cover
                    store.save(v)
                }
                pick = nil
            }
        }
        .confirmationDialog(L("Remove cover photo?"), isPresented: $confirmRemove, titleVisibility: .visible) {
            Button(L("Remove"), role: .destructive) {
                var v = vehicle
                v.cover = nil
                store.save(v)
            }
        }
    }

    /// Odometer on Liquid Glass, floating over the photo.
    private var plate: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(L("Odometer")).font(.footnote.weight(.medium)).foregroundStyle(.secondary)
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
                Label(L("Add cover photo"), systemImage: "photo.badge.plus").font(.subheadline.weight(.medium))
            }
            .buttonStyle(.glass)
            .padding(12)
        } else {
            Menu {
                Button(L("Choose a new photo"), systemImage: "photo") { showPicker = true }
                Button(L("Remove photo"), systemImage: "trash", role: .destructive) { confirmRemove = true }
            } label: {
                Image(systemName: "camera").font(.body.weight(.medium)).frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)
            .accessibilityLabel(L("Change cover photo"))
            .padding(12)
        }
    }
}
