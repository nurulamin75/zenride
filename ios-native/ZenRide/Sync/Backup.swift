@preconcurrency import GoogleSignIn
import Observation
import UIKit

/// Google Drive backup: sign-in, upload on change (debounced), restore.
@MainActor
@Observable
final class Backup {
    static let driveScope = "https://www.googleapis.com/auth/drive.file"

    var connected: Bool { didSet { save() } }
    var email: String? { didSet { save() } }
    var fileId: String? { didSet { save() } }
    var lastBackupAt: Date? { didSet { save() } }
    /// `updatedAt` of the data last uploaded.
    var syncedDataAt: Double? { didSet { save() } }
    var busy = false
    var error: String?

    @ObservationIgnored private var debounce: Task<Void, Never>?
    @ObservationIgnored private weak var store: Store?

    init() {
        let d = UserDefaults.standard
        connected = d.bool(forKey: "sync.connected")
        email = d.string(forKey: "sync.email")
        fileId = d.string(forKey: "sync.fileId")
        lastBackupAt = d.object(forKey: "sync.lastBackupAt") as? Date
        syncedDataAt = d.object(forKey: "sync.syncedDataAt") as? Double
    }

    private func save() {
        let d = UserDefaults.standard
        d.set(connected, forKey: "sync.connected")
        d.set(email, forKey: "sync.email")
        d.set(fileId, forKey: "sync.fileId")
        d.set(lastBackupAt, forKey: "sync.lastBackupAt")
        d.set(syncedDataAt, forKey: "sync.syncedDataAt")
    }

    func attach(_ store: Store) {
        self.store = store
        store.onChange = { [weak self] in self?.scheduleAutoBackup() }
        if connected { Task { _ = try? await GIDSignIn.sharedInstance.restorePreviousSignIn() } }
    }

    var hasPendingChanges: Bool {
        guard connected, let s = store else { return false }
        return s.data.updatedAt > 0 && s.data.updatedAt != syncedDataAt
    }

    // MARK: Auth

    private static var presenter: UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var top = scene?.keyWindow?.rootViewController
        while let next = top?.presentedViewController { top = next }
        return top
    }

    /// A valid access token that carries the Drive scope, signing in if needed.
    private func token(interactive: Bool) async throws -> String {
        let gid = GIDSignIn.sharedInstance
        var user = gid.currentUser
        if user == nil { user = try? await gid.restorePreviousSignIn() }
        if user == nil || !(user!.grantedScopes ?? []).contains(Self.driveScope) {
            guard interactive, let vc = Self.presenter else { throw DriveClient.Failure.expired }
            if let u = user {
                user = try await u.addScopes([Self.driveScope], presenting: vc).user
            } else {
                user = try await gid.signIn(withPresenting: vc, hint: email, additionalScopes: [Self.driveScope]).user
            }
        }
        guard let user else { throw DriveClient.Failure.expired }
        // Granular consent: Google lets people untick Drive and still sign in.
        guard (user.grantedScopes ?? []).contains(Self.driveScope) else { throw DriveClient.Failure.scopeMissing }
        let fresh = try await user.refreshTokensIfNeeded()
        email = fresh.profile?.email ?? email
        return fresh.accessToken.tokenString
    }

    // MARK: Actions

    /// Connect and report whether a backup already exists in Drive.
    func connect() async -> Bool? {
        busy = true; error = nil
        defer { busy = false }
        do {
            let t = try await token(interactive: true)
            let remote = try await DriveClient(token: t).findBackup()
            fileId = remote?.id
            connected = true
            return remote != nil
        } catch {
            if (error as NSError).code == GIDSignInError.canceled.rawValue { return nil }
            self.error = error.localizedDescription
            return nil
        }
    }

    @discardableResult
    func backupNow(interactive: Bool = true) async -> Bool {
        guard connected, !busy, let store else { return false }
        busy = true; error = nil
        defer { busy = false }
        let snapshot = store.data.updatedAt
        do {
            let t = try await token(interactive: interactive)
            let info = try await DriveClient(token: t).upload(store.encoded(), knownId: fileId)
            fileId = info.id
            lastBackupAt = .now
            syncedDataAt = snapshot
            return true
        } catch {
            if interactive || !(error is DriveClient.Failure) { self.error = error.localizedDescription }
            return false
        }
    }

    func fetchRemote() async throws -> AppData? {
        busy = true; error = nil
        defer { busy = false }
        do {
            let t = try await token(interactive: true)
            let client = DriveClient(token: t)
            guard let remote = try await client.findBackup() else { return nil }
            fileId = remote.id
            return try JSONDecoder().decode(AppData.self, from: try await client.download(remote.id))
        } catch {
            self.error = error.localizedDescription
            throw error
        }
    }

    func applyRestore(_ data: AppData) {
        store?.replaceAll(with: data)
        syncedDataAt = data.updatedAt
    }

    func disconnect() {
        GIDSignIn.sharedInstance.signOut()
        connected = false; email = nil; fileId = nil; lastBackupAt = nil; syncedDataAt = nil; error = nil
    }

    // MARK: Auto backup

    private func scheduleAutoBackup() {
        debounce?.cancel()
        guard connected, store?.settings.autoBackup == true else { return }
        debounce = Task { [weak self] in
            try? await Task.sleep(for: .seconds(3))
            guard !Task.isCancelled else { return }
            await self?.backupNow(interactive: false)
        }
    }

    /// Call when the app moves to the background.
    func flush() {
        guard store?.settings.autoBackup == true, hasPendingChanges else { return }
        Task { await backupNow(interactive: false) }
    }
}
