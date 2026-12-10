import Foundation

/// Minimal Google Drive v3 client over URLSession. Same folder/file names as the web
/// app, so the backup is shared across iPhone, Android and the web.
struct DriveClient: Sendable {
    static let folderName = "ZenRide"
    static let fileName = "zenride-backup.json"
    private static let api = "https://www.googleapis.com/drive/v3"
    private static let upload = "https://www.googleapis.com/upload/drive/v3"

    enum Failure: LocalizedError {
        case scopeMissing, apiDisabled, expired, http(Int)
        var errorDescription: String? {
            switch self {
            case .scopeMissing: "Drive access wasn't allowed. Tap Connect again and tick the Google Drive box on Google's screen."
            case .apiDisabled: "Google Drive API is turned off for this app. Enable it in Google Cloud Console."
            case .expired: "Your Google session expired. Sign in again."
            case let .http(code): "Google Drive returned an error (\(code)). Try again."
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

    private func ensureFolder() async throws -> String {
        if let f = try await findOne("name='\(Self.folderName)' and mimeType='application/vnd.google-apps.folder' and trashed=false") { return f.id }
        var req = URLRequest(url: URL(string: "\(Self.api)/files?fields=id")!)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["name": Self.folderName, "mimeType": "application/vnd.google-apps.folder"])
        return try JSONDecoder().decode(RemoteFile.self, from: try await send(req)).id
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
                if case .http = e {} else { throw e } // the file was deleted by the user → create a new one
            }
        }
        let folder = try await ensureFolder()
        let boundary = "zenride\(UUID().uuidString)"
        var body = Data()
        let meta = try JSONSerialization.data(withJSONObject: ["name": Self.fileName, "parents": [folder], "mimeType": "application/json"])
        body.append(Data("--\(boundary)\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".utf8))
        body.append(meta)
        body.append(Data("\r\n--\(boundary)\r\nContent-Type: application/json\r\n\r\n".utf8))
        body.append(json)
        body.append(Data("\r\n--\(boundary)--".utf8))
        var req = URLRequest(url: URL(string: "\(Self.upload)/files?uploadType=multipart&fields=id,modifiedTime")!)
        req.httpMethod = "POST"
        req.setValue("multipart/related; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        return try JSONDecoder().decode(RemoteFile.self, from: try await send(req))
    }

    func download(_ id: String) async throws -> Data {
        try await send(URLRequest(url: URL(string: "\(Self.api)/files/\(id)?alt=media")!))
    }
}
