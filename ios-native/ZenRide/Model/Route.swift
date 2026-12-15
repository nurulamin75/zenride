import Foundation
import CoreLocation

// Port of src/lib/geo.ts — GPS trip maths: distances, the compact route encoding
// stored on a Trip, path simplification and fix filtering. Keep the two in step.

/// One point of a route: degrees, and seconds since the recording started.
struct RoutePoint: Hashable, Codable, Sendable {
    var lat: Double
    var lng: Double
    var t: Double
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
}

enum Route {
    static let earthRadius = 6_371_000.0
    private static func rad(_ d: Double) -> Double { d * .pi / 180 }

    /// Great-circle distance in metres.
    static func haversine(_ aLat: Double, _ aLng: Double, _ bLat: Double, _ bLng: Double) -> Double {
        let dLat = rad(bLat - aLat), dLng = rad(bLng - aLng)
        let h = pow(sin(dLat / 2), 2) + cos(rad(aLat)) * cos(rad(bLat)) * pow(sin(dLng / 2), 2)
        return 2 * earthRadius * asin(min(1, sqrt(h)))
    }
    static func haversine(_ a: RoutePoint, _ b: RoutePoint) -> Double { haversine(a.lat, a.lng, b.lat, b.lng) }

    static func pathDistance(_ pts: [RoutePoint]) -> Double {
        zip(pts, pts.dropFirst()).reduce(0) { $0 + haversine($1.0, $1.1) }
    }

    // MARK: Encoding
    // Google's encoded-polyline algorithm with a third value per point: whole seconds since the
    // start. Each value is stored as the difference from the previous point.

    private static func put(_ v: Int, _ out: inout [UInt8]) {
        var n = v < 0 ? ~(v << 1) : v << 1
        while n >= 0x20 {
            out.append(UInt8((0x20 | (n & 0x1f)) + 63))
            n >>= 5
        }
        out.append(UInt8(n + 63))
    }

    /// JavaScript's Math.round (halves round up, also for negatives).
    private static func jsRound(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

    static func encode(_ pts: [RoutePoint]) -> String {
        var out: [UInt8] = []
        var pLat = 0, pLng = 0, pT = 0
        for p in pts {
            let lat = jsRound(p.lat * 1e5), lng = jsRound(p.lng * 1e5)
            let t = max(pT, jsRound(p.t))
            put(lat - pLat, &out); put(lng - pLng, &out); put(t - pT, &out)
            pLat = lat; pLng = lng; pT = t
        }
        return String(decoding: out, as: UTF8.self)
    }

    /// Inverse of `encode`. Stops cleanly at the first malformed value.
    static func decode(_ s: String?) -> [RoutePoint] {
        guard let s, !s.isEmpty else { return [] }
        let bytes = Array(s.utf8)
        var i = 0
        func next() -> Int? {
            var shift = 0, result = 0
            while true {
                guard i < bytes.count, shift <= 30 else { return nil }
                let b = Int(bytes[i]) - 63
                i += 1
                guard b >= 0 else { return nil }
                result |= (b & 0x1f) << shift
                shift += 5
                if b < 0x20 { break }
            }
            return result & 1 != 0 ? ~(result >> 1) : result >> 1
        }
        var pts: [RoutePoint] = []
        var lat = 0, lng = 0, t = 0
        while i < bytes.count {
            guard let dLat = next(), let dLng = next(), let dT = next() else { break }
            lat += dLat; lng += dLng; t += dT
            let la = Double(lat) / 1e5, ln = Double(lng) / 1e5
            if abs(la) > 90 || abs(ln) > 180 { break }
            pts.append(RoutePoint(lat: la, lng: ln, t: Double(t)))
        }
        return pts
    }

    // MARK: Simplification

    /// Douglas–Peucker with the synchronised distance: each point is measured against where the
    /// rider would have been at that moment moving steadily between the kept points, so bends and
    /// changes of speed survive while steady straight stretches shrink to a few points.
    static func simplify(_ pts: [RoutePoint], tolerance: Double = 8) -> [RoutePoint] {
        guard pts.count >= 3 else { return pts }
        let lat0 = rad(pts[0].lat)
        let xy = pts.map { (rad($0.lng) * cos(lat0) * earthRadius, rad($0.lat) * earthRadius) }
        var keep = [Bool](repeating: false, count: pts.count)
        keep[0] = true; keep[pts.count - 1] = true
        var stack = [(0, pts.count - 1)]
        while let (a, b) = stack.popLast() {
            let (ax, ay) = xy[a], (bx, by) = xy[b]
            let span = pts[b].t - pts[a].t
            var worst = -1, worstD = tolerance
            if b > a + 1 {
                for k in (a + 1)..<b {
                    let u = span > 0 ? (pts[k].t - pts[a].t) / span : 0.5
                    let d = hypot(xy[k].0 - (ax + u * (bx - ax)), xy[k].1 - (ay + u * (by - ay)))
                    if d > worstD { worstD = d; worst = k }
                }
            }
            if worst > 0 {
                keep[worst] = true
                stack.append((a, worst)); stack.append((worst, b))
            }
        }
        return pts.indices.filter { keep[$0] }.map { pts[$0] }
    }

    // MARK: Drawing

    /// A pause or lost signal: this long apart in time and this far in space. Drawn dashed.
    static let gapSeconds = 60.0
    static let gapMetres = 100.0
    /// Speed bands in m/s (15, 30, 50, 70 km/h) and their colours, slow → fast.
    static let bands = [15.0, 30, 50, 70].map { $0 / 3.6 }
    static let colors: [UInt32] = [0xD64545, 0xE8913A, 0xD9B526, 0x3FA66A, 0x3A7BD5]

    static func colorIndex(_ mps: Double) -> Int { bands.firstIndex { mps < $0 } ?? colors.count - 1 }

    struct Run: Identifiable {
        let id: Int
        var pts: [RoutePoint]
        /// Average speed over the run, m/s; NaN for gaps.
        var speed: Double
        var gap: Bool
    }

    /// Splits a route into runs of similar speed so the map can colour it.
    static func speedRuns(_ pts: [RoutePoint]) -> [Run] {
        func band(_ v: Double) -> Int { bands.firstIndex { v < $0 } ?? -1 }
        var runs: [Run] = []
        guard pts.count > 1 else { return runs }
        for i in 1..<pts.count {
            let a = pts[i - 1], b = pts[i]
            let dt = b.t - a.t, d = haversine(a, b)
            let gap = dt > gapSeconds && d > gapMetres
            let v = dt > 0 ? d / dt : 0
            if var last = runs.last, last.gap == gap, gap || band(last.speed) == band(v) {
                let t0 = last.pts[0].t
                last.pts.append(b)
                last.speed = gap ? .nan : pathDistance(last.pts) / max(1, b.t - t0)
                runs[runs.count - 1] = last
            } else {
                runs.append(Run(id: runs.count, pts: [a, b], speed: gap ? .nan : v, gap: gap))
            }
        }
        return runs
    }

    // MARK: Live filtering

    struct Fix: Codable, Sendable {
        var lat: Double
        var lng: Double
        /// Metres, 68% confidence.
        var accuracy: Double
        /// m/s from the GPS chip, when known.
        var speed: Double?
        /// ms since epoch.
        var time: Double
    }

    /// Fixes worse than this are too vague to draw.
    static let maxAccuracy = 35.0
    /// Faster than this between two fixes is a GPS jump, not a ride (≈ 250 km/h).
    static let maxSpeed = 70.0

    enum Verdict { case vague, old, still, jump, ok }

    /// Should `fix` extend a route whose last kept point is `last`? Points closer than the GPS can
    /// tell apart are skipped, so a parked bike doesn't "ride" around on drift.
    static func judge(_ last: Fix?, _ fix: Fix) -> Verdict {
        guard fix.accuracy <= maxAccuracy else { return .vague }
        guard let last else { return .ok }
        let dt = (fix.time - last.time) / 1000
        if dt <= 0 { return .old }
        let d = haversine(last.lat, last.lng, fix.lat, fix.lng)
        if d < max(5, fix.accuracy / 2) { return .still }
        if d / dt > maxSpeed { return .jump }
        return .ok
    }
}
