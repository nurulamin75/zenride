import CoreLocation
import Foundation
import Observation

/// Records a trip with the phone's GPS. Port of src/lib/recorder.ts.
///
/// Uses CLLocationUpdate.liveUpdates with a CLBackgroundActivitySession, so it keeps recording
/// with the screen locked (the blue location pill shows meanwhile). The ride in progress is saved
/// to a file every few seconds; if the app is killed mid-ride it comes back paused.
@MainActor
@Observable
final class RideRecorder {
    enum Status: String, Codable { case idle, starting, recording, paused }
    enum Failure { case denied, unavailable }

    private(set) var status: Status = .idle
    var vehicleId: String?
    var purpose: TripPurpose = .personal { didSet { persist(force: true) } }
    /// ms since epoch; point times are seconds after this.
    private(set) var startedAt: Double?
    private(set) var points: [RoutePoint] = []
    /// Metres.
    private(set) var distance = 0.0
    /// Seconds spent moving.
    private(set) var movingTime = 0.0
    /// m/s
    private(set) var maxSpeed = 0.0
    /// Current speed, m/s, when known.
    private(set) var speed: Double?
    /// Accuracy of the last fix, metres.
    private(set) var accuracy: Double?
    private(set) var failure: Failure?
    /// Restored after the app was closed mid-ride.
    private(set) var interrupted = false

    /// The recorder screen is open (UI state shared by the add menu and the floating pill).
    var presented = false
    /// A trip just finished, to open for review.
    var savedTrip: Trip?

    var isActive: Bool { status != .idle }
    var isRecording: Bool { status == .recording || status == .starting }

    @ObservationIgnored private var lastKept: Route.Fix?
    /// The next kept point follows a pause: draw it, but don't count the jump as distance.
    @ObservationIgnored private var afterPause = false
    @ObservationIgnored private var recentSpeeds: [Double] = []
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private var background: CLBackgroundActivitySession?
    @ObservationIgnored private var session: CLServiceSession?
    @ObservationIgnored private var savedAt = 0.0

    init() { restore() }

    // MARK: Draft

    private struct Draft: Codable {
        var vehicleId: String?
        var purpose: TripPurpose
        var startedAt: Double
        var points: [RoutePoint]
        var distance: Double
        var movingTime: Double
        var maxSpeed: Double
        var lastKept: Route.Fix?
    }

    nonisolated private static var draftURL: URL {
        let dir = URL.applicationSupportDirectory
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appending(path: "ride-draft.json")
    }

    private func persist(force: Bool = false) {
        guard let startedAt, status != .idle else { return }
        let now = nowMs()
        if !force && now - savedAt < 8000 { return }
        savedAt = now
        let draft = Draft(vehicleId: vehicleId, purpose: purpose, startedAt: startedAt, points: points, distance: distance,
                          movingTime: movingTime, maxSpeed: maxSpeed, lastKept: lastKept)
        Task.detached(priority: .utility) {
            if let raw = try? JSONEncoder().encode(draft) { try? raw.write(to: RideRecorder.draftURL, options: .atomic) }
        }
    }

    private func restore() {
        guard let raw = try? Data(contentsOf: Self.draftURL), let d = try? JSONDecoder().decode(Draft.self, from: raw) else { return }
        vehicleId = d.vehicleId
        purpose = d.purpose
        startedAt = d.startedAt
        points = d.points
        distance = d.distance
        movingTime = d.movingTime
        maxSpeed = d.maxSpeed
        lastKept = d.lastKept
        afterPause = true
        interrupted = true
        status = .paused
    }

    // MARK: Fixes

    private func onFix(_ fix: Route.Fix) {
        guard isRecording else { return }
        status = .recording
        accuracy = fix.accuracy
        failure = nil
        let chip = fix.speed.flatMap { $0 >= 0 ? $0 : nil }
        switch Route.judge(lastKept, fix) {
        case .ok:
            let start = startedAt ?? fix.time
            if let last = lastKept, !afterPause {
                let d = Route.haversine(last.lat, last.lng, fix.lat, fix.lng)
                let dt = (fix.time - last.time) / 1000
                distance += d
                // A long silence before this fix was mostly standing still.
                movingTime += dt <= 30 ? dt : min(dt, d / 2)
                let v = chip != nil && fix.accuracy <= 20 ? chip! : d / dt
                // Median of the last three readings, so one wild fix can't set a record.
                recentSpeeds = Array((recentSpeeds + [v]).suffix(3))
                if recentSpeeds.count == 3 { maxSpeed = max(maxSpeed, recentSpeeds.sorted()[1]) }
                speed = chip ?? d / dt
            }
            afterPause = false
            points.append(RoutePoint(lat: fix.lat, lng: fix.lng, t: max(0, (fix.time - start) / 1000)))
            lastKept = fix
        case .still:
            speed = (chip ?? 0) > 1 ? chip : 0
        default:
            break
        }
        persist()
    }

    private func startWatching() {
        stopWatching()
        session = CLServiceSession(authorization: .whenInUse)
        background = CLBackgroundActivitySession()
        task = Task { [weak self] in
            do {
                for try await update in CLLocationUpdate.liveUpdates(.otherNavigation) {
                    guard let self else { return }
                    if update.authorizationDenied || update.authorizationDeniedGlobally {
                        self.fail(.denied)
                        return
                    }
                    guard let loc = update.location else { continue }
                    self.onFix(Route.Fix(lat: loc.coordinate.latitude, lng: loc.coordinate.longitude,
                                         accuracy: loc.horizontalAccuracy < 0 ? .infinity : loc.horizontalAccuracy,
                                         speed: loc.speed >= 0 ? loc.speed : nil,
                                         time: (loc.timestamp.timeIntervalSince1970 * 1000).rounded()))
                }
            } catch {
                self?.fail(.unavailable)
            }
        }
    }

    private func fail(_ f: Failure) {
        stopWatching()
        failure = f
        status = points.isEmpty ? .idle : .paused
    }

    private func stopWatching() {
        task?.cancel()
        task = nil
        background?.invalidate()
        background = nil
        session?.invalidate()
        session = nil
    }

    // MARK: Actions

    func start(vehicleId: String, purpose: TripPurpose) {
        reset(keepPurpose: false)
        self.vehicleId = vehicleId
        self.purpose = purpose
        startedAt = nowMs()
        status = .starting
        persist(force: true)
        startWatching()
    }

    func pause() {
        guard isRecording else { return }
        stopWatching()
        afterPause = true
        recentSpeeds = []
        speed = nil
        status = .paused
        persist(force: true)
    }

    func resume() {
        guard status == .paused else { return }
        interrupted = false
        failure = nil
        status = .recording
        startWatching()
    }

    func setVehicle(_ id: String) {
        vehicleId = id
        persist(force: true)
    }

    func discard() { reset(keepPurpose: true) }

    private func reset(keepPurpose: Bool) {
        stopWatching()
        status = .idle
        startedAt = nil
        points = []
        distance = 0; movingTime = 0; maxSpeed = 0
        speed = nil; accuracy = nil; failure = nil
        interrupted = false
        lastKept = nil; afterPause = false; recentSpeeds = []
        if !keepPurpose { vehicleId = nil }
        try? FileManager.default.removeItem(at: Self.draftURL)
    }

    /// Saves the ride as a trip and returns it. The odometer runs on from the vehicle's latest
    /// reading by the GPS distance; the rider can correct it.
    func finish(into store: Store) -> Trip? {
        let d = store.data
        guard let startedAt,
              let vehicle = d.vehicles.first(where: { $0.id == vehicleId }) ?? store.activeVehicle else { return nil }
        stopWatching()
        let now = nowMs()
        // Forgot to stop after parking? End the trip where the movement ended.
        let endedAt = lastKept.map { now - $0.time > 3 * 60_000 ? $0.time : now } ?? now
        let start = d.currentOdometer(vehicle)
        let ridden = max(0.1, (Ride.distance(distance, d.settings) * 10).rounded() / 10)
        let trip = Trip(id: newId(), vehicleId: vehicle.id, date: Day.string(Date(timeIntervalSince1970: startedAt / 1000)),
                        startOdometer: start, endOdometer: ((start + ridden) * 10).rounded() / 10, purpose: purpose,
                        route: Route.encode(Route.simplify(points)), startedAt: startedAt, endedAt: endedAt,
                        movingTime: movingTime.rounded(), gpsDistance: distance.rounded(), maxSpeed: (maxSpeed * 10).rounded() / 10,
                        createdAt: now)
        store.save(trip)
        reset(keepPurpose: true)
        return trip
    }

    var elapsed: Double { startedAt.map { (nowMs() - $0) / 1000 } ?? 0 }
}
