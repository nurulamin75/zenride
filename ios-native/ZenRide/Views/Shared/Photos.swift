import PhotosUI
import SwiftUI

/// Decodes "data:image/jpeg;base64,…" photos once and keeps them in memory.
@MainActor
enum DataImage {
    private static var cache: [String: UIImage] = [:]

    static func image(_ dataURL: String?) -> UIImage? {
        guard let s = dataURL else { return nil }
        let key = "\(s.count):\(s.prefix(64).suffix(24)):\(s.suffix(24))"
        if let hit = cache[key] { return hit }
        guard let comma = s.firstIndex(of: ","), let data = Data(base64Encoded: String(s[s.index(after: comma)...])), let img = UIImage(data: data) else { return nil }
        cache[key] = img
        return img
    }

    /// Scales so the width (or the longest side) is at most `max` px and returns JPEG data.
    static func jpeg(_ img: UIImage, max: CGFloat, quality: CGFloat, longestSide: Bool = false) -> Data? {
        let side = longestSide ? Swift.max(img.size.width, img.size.height) : img.size.width
        let scale = min(1, max / side)
        let size = CGSize(width: (img.size.width * scale).rounded(), height: (img.size.height * scale).rounded())
        let fmt = UIGraphicsImageRendererFormat.default()
        fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
            .jpegData(compressionQuality: quality)
    }

    private static func dataURL(_ jpeg: Data?) -> String? {
        jpeg.map { "data:image/jpeg;base64," + $0.base64EncodedString() }
    }

    /// Cover: 1200 px wide at 0.72 — the same budget as the web app.
    static func cover(_ data: Data) -> String? {
        UIImage(data: data).flatMap { dataURL(jpeg($0, max: 1200, quality: 0.72)) }
    }

    /// Receipt: 1000 px on the longest side at 0.6 (~60 KB), small enough to keep many in the backup.
    static func receipt(_ img: UIImage) -> String? {
        dataURL(jpeg(img, max: 1000, quality: 0.6, longestSide: true))
    }
}

/// Receipt or pump photo on a form: pick, snap, preview full screen, remove.
struct PhotoField: View {
    @Binding var photo: String?
    @State private var pick: PhotosPickerItem?
    @State private var camera = false
    @State private var viewing = false

    var body: some View {
        Section {
            if let img = DataImage.image(photo) {
                HStack(spacing: 14) {
                    Button { viewing = true } label: {
                        Image(uiImage: img).resizable().scaledToFill().frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(L("View photo"))
                    Spacer()
                    Button(L("Remove"), systemImage: "trash", role: .destructive) { photo = nil }
                        .labelStyle(.iconOnly)
                }
                .fullScreenCover(isPresented: $viewing) { PhotoViewer(image: img) }
            } else {
                PhotosPicker(selection: $pick, matching: .images) { Label(L("Add receipt photo"), systemImage: "photo.badge.plus") }
                if CameraPicker.available {
                    Button(L("Take photo"), systemImage: "camera") { camera = true }
                }
            }
        }
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) { photo = DataImage.receipt(img) }
                pick = nil
            }
        }
        .fullScreenCover(isPresented: $camera) {
            CameraPicker { photo = DataImage.receipt($0) }.ignoresSafeArea()
        }
    }
}

/// Full-screen photo with pinch to zoom.
struct PhotoViewer: View {
    @Environment(\.dismiss) private var dismiss
    let image: UIImage
    @State private var zoom = 1.0
    @GestureState private var pinch = 1.0

    var body: some View {
        NavigationStack {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .scaleEffect(zoom * pinch)
                .gesture(MagnifyGesture().updating($pinch) { v, s, _ in s = v.magnification }.onEnded { zoom = min(4, max(1, zoom * $0.magnification)) })
                .onTapGesture(count: 2) { withAnimation(.snappy) { zoom = zoom > 1 ? 1 : 2.5 } }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(.black)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button(L("Close"), systemImage: "xmark") { dismiss() } } }
        }
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    static var available: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }
    let onImage: (UIImage) -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(onImage: onImage) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let onImage: (UIImage) -> Void
        init(onImage: @escaping (UIImage) -> Void) { self.onImage = onImage }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let img = info[.originalImage] as? UIImage { onImage(img) }
            picker.dismiss(animated: true)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { picker.dismiss(animated: true) }
    }
}
