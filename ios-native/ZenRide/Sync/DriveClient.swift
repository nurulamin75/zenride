import Foundation

/// Minimal Google Drive v3 client over URLSession. Same folder/file names as the web
/// app, so the backup is shared across iPhone, Android and the web.
struct DriveClient: Sendable {
    static let folderName = "ZenRide"
    static let docsFolderName = "Documents"
    static let fileName = "zenride-backup.json"
    private static let api = "https://www.googleapis.com/drive/v3"
    private static let upload = "https://www.googleapis.com/upload/drive/v3"

    enum Failure: LocalizedError {
        case scopeMissing, apiDisabled, expired, notFound, http(Int)
        var errorDescription: String? {
            switch self {
            case .scopeMissing: L("Drive access wasn't allowed. Tap Connect again and tick the Google Drive box on Google's screen.")
            case .apiDisabled: L("Google Drive API is turned off for this app. Enable it in Google Cloud Console.")
            case .expired: L("Your Google session expired. Sign in again.")
            case .notFound: L("That file is no longer in your Google Drive.")
            case let .http(code): L("Google Drive returned an error (%@). Try again.", "\(code)")
            }
        }
    }

    struct RemoteFile: Decodable, Sendable { let id: String; let modifiedTime: String? }

    let token: String

    private func send(_ req: URLRequest) async throws -> Data {
        var req = req
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, resp) = try await URLSession.shared.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 401 || code == 403 {
            let body = String(decoding: data, as: UTF8.self)
            if body.range(of: "accessNotConfigured|SERVICE_DISABLED|has not been used", options: .regularExpression) != nil { throw Failure.apiDisabled }
            if body.range(of: "insufficient|SCOPE_INSUFFICIENT", options: [.regularExpression, .caseInsensitive]) != nil { throw Failure.scopeMissing }
            throw Failure.expired
        }
        if code == 404 { throw Failure.notFound }
        guard (200..<300).contains(code) else { throw Failure.http(code) }
        return data
    }

    private func findOne(_ q: String) async throws -> RemoteFile? {
        var c = URLComponents(string: "\(Self.api)/files")!
        c.queryItems = [.init(name: "q", value: q), .init(name: "fields", value: "files(id,modifiedTime)"), .init(name: "spaces", value: "drive"), .init(name: "pageSize", value: "1")]
        struct List: Decodable { let files: [RemoteFile] }
        return try JSONDecoder().decode(List.self, from: try await send(URLRequest(url: c.url!))).files.first
    }

    func findBackup() async throws -> RemoteFile? {
        try await findOne("name='\(Self.fileName)' and trashed=false")
    }

    private func ensureFolder(_ name: String, parent: String? = nil) async throws -> String {
        let inParent = parent.map { " and '\($0)' in parents" } ?? ""
        if let f = try await findOne("name='\(name)' and mimeType='application/vnd.google-apps.folder' and trashed=false\(inParent)") { return f.id }
        var req = URLRequest(url: URL(string: "\(Self.api)/files?fields=id")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var meta: [String: Any] = ["name": name, "mimeType": "application/vnd.google-apps.folder"]
        if let parent { meta["parents"] = [parent] }
        req.httpBody = try JSONSerialization.data(withJSONObject: meta)
        return try JSONDecoder().decode(RemoteFile.self, from: try await send(req)).id
    }

    private func createFile(name: String, parent: String, content: Data, type: String) async throws -> RemoteFile {
        let boundary = "zenride\(UUID().uuidString)"
        var body = Data()
        let meta = try JSONSerialization.data(withJSONObject: ["name": name, "parents": [parent], "mimeType": type])
        body.append(Data("--\(boundary)\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".utf8))
        body.append(meta)
        body.append(Data("\r\n--\(boundary)\r\nContent-Type: \(type)\r\n\r\n".utf8))
        body.append(content)
        body.append(Data("\r\n--\(boundary)--".utf8))
        var req = URLRequest(url: URL(string: "\(Self.upload)/files?uploadType=multipart&fields=id,modifiedTime")!)
        req.httpMethod = "POST"
        req.setValue("multipart/related; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        return try JSONDecoder().decode(RemoteFile.self, from: try await send(req))
    }

    func upload(_ json: Data, knownId: String?) async throws -> RemoteFile {
        var id = knownId
        if id == nil { id = try await findBackup()?.id }
        if let id {
            var req = URLRequest(url: URL(string: "\(Self.upload)/files/\(id)?uploadType=media&fields=id,modifiedTime")!)
            req.httpMethod = "PATCH"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = json
            do {
                return try JSONDecoder().decode(RemoteFile.self, from: try await send(req))
            } catch let e as Failure {
                switch e { // the file was deleted by the user → create a new one
                case .http, .notFound: break
                default: throw e
                }
            }
        }
        return try await createFile(name: Self.fileName, parent: try await ensureFolder(Self.folderName), content: json, type: "application/json")
    }

    func download(_ id: String) async throws -> Data {
        try await send(URLRequest(url: URL(string: "\(Self.api)/files/\(id)?alt=media")!))
    }

    /// Saves a document into ZenRide/Documents and returns its Drive file ID.
    func uploadDocument(_ content: Data, name: String, type: String) async throws -> String {
        let root = try await ensureFolder(Self.folderName)
        let folder = try await ensureFolder(Self.docsFolderName, parent: root)
        return try await createFile(name: name, parent: folder, content: content, type: type).id
    }

    func trash(_ id: String) async throws {
        var req = URLRequest(url: URL(string: "\(Self.api)/files/\(id)")!)
        req.httpMethod = "PATCH"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = Data(#"{"trashed":true}"#.utf8)
        do { _ = try await send(req) } catch Failure.notFound {}
    }
}
