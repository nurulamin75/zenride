import MapKit
import SwiftUI

/// Live trip recording (port of src/screens/RideRecorder.tsx).
struct RideRecorderView: View {
    @Environment(Store.self) private var store
    @Environment(RideRecorder.self) private var ride
    @Environment(\.dismiss) private var dismiss
    @State private var vehicleId = ""
    @State private var purpose: TripPurpose = .personal
    @State private var showInfo = false
    @State private var camera: MapCameraPosition = .userLocation(fallback: .automatic)
    @State private var confirmDiscard = false
    @State private var tooShort = false
    @State private var saved = 0
    var onSaved: (Trip) -> Void = { _ in }

    var body: some View {
        @Bindable var ride = ride
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    messages
                    if ride.isActive { live } else { intro }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
            }
            .navigationTitle(!ride.isActive ? L("Record a trip") : ride.status == .paused ? L("Paused") : L("Recording"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Close"), systemImage: "chevron.down") { dismiss() } }
            }
            .confirmationDialog(L("Discard this trip?"), isPresented: $confirmDiscard, titleVisibility: .visible) {
                Button(L("Discard"), role: .destructive) { ride.discard(); dismiss() }
            } message: { Text(L("The route recorded so far is deleted.")) }
            .confirmationDialog(L("Too short to save"), isPresented: $tooShort, titleVisibility: .visible) {
                Button(L("Discard"), role: .destructive) { ride.discard(); dismiss() }
            } message: { Text(L("Less than 50 m was recorded. Discard this trip?")) }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear {
                if vehicleId.isEmpty { vehicleId = ride.vehicleId ?? store.activeVehicle?.id ?? "" }
                purpose = ride.purpose
            }
        }
    }

    @ViewBuilder private var messages: some View {
        if ride.failure == .denied {
            notice("location.slash", L("Location access is off"),
                   L("Allow location for ZenRide, set to “While using the app” or “Allow all the time”.")) {
                Button(L("Open settings")) { if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) } }
            }
        }
        if ride.interrupted && ride.status == .paused {
            notice("pause.circle", L("Recording stopped when ZenRide closed"), L("Resume to carry on, or finish to save what was recorded.")) { EmptyView() }
        }
    }

    private func notice<A: View>(_ symbol: String, _ title: String, _ text: String, @ViewBuilder action: () -> A) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Bubble(symbol: symbol, size: 44)
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.subheadline.weight(.semibold))
                Text(text).font(.subheadline).foregroundStyle(.secondary)
                action()
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background(Color.rose, in: .rect(cornerRadius: 26, style: .continuous))
    }

    private var intro: some View {
        VStack(spacing: 12) {
            if store.data.vehicles.count > 1 {
                Picker(L("Vehicle"), selection: $vehicleId) { ForEach(store.data.vehicles) { Text($0.name).tag($0.id) } }
                    .pickerStyle(.segmented)
            }
            Picker(L("Purpose"), selection: $purpose) { ForEach(TripPurpose.allCases) { Text($0.label).tag($0) } }
                .pickerStyle(.segmented)
            // One line, with the details behind an info button.
            HStack(spacing: 10) {
                Image(systemName: "map").accessibilityHidden(true)
                Text(L("ZenRide draws your route as you ride")).font(.subheadline.weight(.medium))
                Spacer(minLength: 4)
                Button { withAnimation(.snappy) { showInfo.toggle() } } label: {
                    Image(systemName: showInfo ? "info.circle.fill" : "info.circle").font(.title3)
                }
                .buttonStyle(.plain)
                .foregroundStyle(.secondary)
                .accessibilityLabel(L("More info"))
            }
            .padding(.leading, 18).padding(.trailing, 12).padding(.vertical, 12)
            .background(Color.sky, in: .capsule)
            if showInfo {
                Text(L("Lock the phone and ride; iOS shows a blue location pill while it records. Distance, time and speed are saved with the trip, and the odometer moves on by the distance."))
                    .font(.footnote).foregroundStyle(.secondary).padding(.horizontal, 18)
                    .transition(.opacity)
            }
            Button {
                ride.start(vehicleId: vehicleId, purpose: purpose)
            } label: {
                Label(L("Start recording"), systemImage: "play.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10)
            }
            .buttonStyle(.glassProminent)
            .tint(.sun)
            .foregroundStyle(Color.ink)
            .disabled(vehicleId.isEmpty)
            Text(L("Your route stays on your phone and in your own Drive backup.")).font(.footnote).foregroundStyle(.secondary)
        }
        .padding(.top, 8)
    }

    private var live: some View {
        let s = store.settings
        let u = Ride.speedUnit(s)
        let avg = ride.movingTime > 20 ? ride.distance / ride.movingTime : nil
        return VStack(spacing: 10) {
            Map(position: $camera) {
                if ride.points.count > 1 {
                    MapPolyline(coordinates: ride.points.map(\.coordinate))
                        .stroke(Color(UIColor(hex: 0x3A7BD5)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                }
                UserAnnotation()
            }
            .mapStyle(.standard(pointsOfInterest: .excludingAll))
            .frame(height: 300)
            .clipShape(.rect(cornerRadius: 26, style: .continuous))
            .overlay(alignment: .topTrailing) {
                if !camera.followsUserLocation {
                    Button(L("Follow my position"), systemImage: "location.fill") {
                        withAnimation { camera = .userLocation(fallback: .automatic) }
                    }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.glass)
                    .buttonBorderShape(.circle)
                    .padding(10)
                }
            }

            if ride.isRecording { gpsStatus }

            TimelineView(.periodic(from: .now, by: 1)) { _ in
                VStack(spacing: 8) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(Num.n(Ride.distance(ride.distance, s), 2)).font(.system(size: 52, weight: .light)).monospacedDigit()
                        Text(s.distanceUnit.rawValue).font(.title3).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, minHeight: 96)
                    .background(Color.lilac, in: .rect(cornerRadius: 26, style: .continuous))
                    HStack(spacing: 8) {
                        stat(Ride.clock(ride.elapsed), L("Time"))
                        stat(ride.speed.map { ride.status == .paused ? "—" : Num.n(Ride.speed($0, s)) } ?? "—", "\(L("Now")) · \(u)")
                        stat(avg.map { Num.n(Ride.speed($0, s)) } ?? "—", "\(L("Avg")) · \(u)")
                        stat(ride.maxSpeed > 0 ? Num.n(Ride.speed(ride.maxSpeed, s)) : "—", "\(L("Top")) · \(u)")
                    }
                }
            }

            if store.data.vehicles.count > 1 {
                Picker(L("Vehicle"), selection: Binding(get: { ride.vehicleId ?? "" }, set: { ride.setVehicle($0) })) {
                    ForEach(store.data.vehicles) { Text($0.name).tag($0.id) }
                }
                .pickerStyle(.segmented)
            }
            Picker(L("Purpose"), selection: Binding(get: { ride.purpose }, set: { ride.purpose = $0 })) {
                ForEach(TripPurpose.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)

            HStack(spacing: 10) {
                if ride.status == .paused {
                    Button { ride.resume() } label: { Label(L("Resume"), systemImage: "play.fill").frame(maxWidth: .infinity).padding(.vertical, 8) }
                        .buttonStyle(.glass)
                } else {
                    Button { ride.pause() } label: { Label(L("Pause"), systemImage: "pause.fill").frame(maxWidth: .infinity).padding(.vertical, 8) }
                        .buttonStyle(.glass)
                }
                Button { finish() } label: { Label(L("Finish"), systemImage: "stop.fill").frame(maxWidth: .infinity).padding(.vertical, 8) }
                    .buttonStyle(.glassProminent)
                    .tint(.sun)
                    .foregroundStyle(Color.ink)
            }
            .font(.headline)
            .padding(.top, 6)
            Button(L("Discard trip"), role: .destructive) { confirmDiscard = true }
                .font(.subheadline)
                .padding(.top, 4)
        }
    }

    private var gpsStatus: some View {
        let (color, text): (Color, String) = {
            guard let a = ride.accuracy, !ride.points.isEmpty else {
                return (.secondary, ride.accuracy.map { L("Finding GPS · ±%@ m", Num.n($0)) } ?? L("Finding GPS…"))
            }
            return a > Route.maxAccuracy ? (.orange, L("Weak GPS · ±%@ m", Num.n(a))) : (.green, L("GPS · ±%@ m", Num.n(a)))
        }()
        return HStack(spacing: 8) {
            Circle().fill(color).frame(width: 8, height: 8)
            Text(text).font(.footnote).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 4) {
            Text(value).font(.title3.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            Text(label).font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, minHeight: 70)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func finish() {
        if ride.distance < 50 { tooShort = true; return }
        guard let trip = ride.finish(into: store) else { return }
        saved += 1
        dismiss()
        onSaved(trip)
    }
}

/// Floating pill over the tabs while a ride is being recorded.
struct RidePill: View {
    @Environment(Store.self) private var store
    @Environment(RideRecorder.self) private var ride
    let open: () -> Void

    var body: some View {
        if ride.isActive {
            TimelineView(.periodic(from: .now, by: 1)) { _ in
                Button(action: open) {
                    HStack(spacing: 8) {
                        Circle().fill(ride.isRecording ? Color.red : Color.orange).frame(width: 9, height: 9)
                        Text(ride.isRecording ? L("Recording") : L("Paused")).fontWeight(.semibold)
                        Text("\(Num.n(Ride.distance(ride.distance, store.settings), 1)) \(store.settings.distanceUnit.rawValue) · \(Ride.clock(ride.elapsed))")
                            .monospacedDigit().foregroundStyle(.secondary)
                        Image(systemName: "chevron.up").font(.caption.weight(.semibold))
                    }
                    .font(.subheadline)
                    .padding(.horizontal, 16).padding(.vertical, 10)
                }
                .buttonStyle(.glass)
            }
        }
    }
}

/// Map and numbers of a trip recorded with GPS.
struct TripRouteSection: View {
    @Environment(Store.self) private var store
    let trip: Trip
    @State private var expanded = false

    var body: some View {
        let s = store.settings
        let points = Route.decode(trip.route)
        let u = Ride.speedUnit(s)
        let odo = trip.distance
        let gps = trip.gpsDistance.map { Ride.distance($0, s) }
        let total = trip.startedAt.flatMap { a in trip.endedAt.map { ($0 - a) / 1000 } }
        let avg = trip.gpsDistance.flatMap { d in trip.movingTime.flatMap { $0 > 0 ? d / $0 : nil } }

        Section {
            RouteMapView(points: points, interactive: false)
                .frame(height: 240)
                .listRowInsets(EdgeInsets())
                .overlay(alignment: .topTrailing) {
                    Button(L("Expand map"), systemImage: "arrow.up.left.and.arrow.down.right") { expanded = true }
                        .labelStyle(.iconOnly).buttonStyle(.glass).buttonBorderShape(.circle).padding(10)
                }
            if let gps {
                LabeledContent {
                    Text("\(Num.n(gps, 2)) \(s.distanceUnit.rawValue)").monospacedDigit()
                } label: {
                    Text(L("GPS distance"))
                    if abs(gps - odo) > max(0.3, gps * 0.05) { Text(L("Odometer says %@", "\(Num.n(odo, 1)) \(s.distanceUnit.rawValue)")) }
                }
            }
            if let a = trip.startedAt, let b = trip.endedAt {
                LabeledContent(L("When"), value: "\(Ride.timeOfDay(a)) – \(Ride.timeOfDay(b))")
            }
            if let total {
                LabeledContent {
                    Text(Ride.duration(total))
                } label: {
                    Text(L("Duration"))
                    if let m = trip.movingTime { Text(L("%@ moving", Ride.duration(m))) }
                }
            }
            if let avg { LabeledContent(L("Average speed"), value: "\(Num.n(Ride.speed(avg, s))) \(u)") }
            if let top = trip.maxSpeed, top > 0 { LabeledContent(L("Top speed"), value: "\(Num.n(Ride.speed(top, s))) \(u)") }
        } footer: {
            SpeedLegend()
        }
        .sheet(isPresented: $expanded) {
            NavigationStack {
                RouteMapView(points: points, interactive: true)
                    .ignoresSafeArea(edges: .bottom)
                    .safeAreaInset(edge: .bottom) { SpeedLegend().padding(10).background(.regularMaterial, in: .capsule).padding(.bottom, 8) }
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button(L("Close map"), systemImage: "xmark") { expanded = false } } }
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
    }
}

/// A saved route coloured by speed, dashed across pauses, start and finish marked.
struct RouteMapView: View {
    let points: [RoutePoint]
    let interactive: Bool

    var body: some View {
        let runs = Route.speedRuns(points)
        Map(initialPosition: .automatic, interactionModes: interactive ? .all : []) {
            ForEach(runs) { run in
                if run.gap {
                    MapPolyline(coordinates: run.pts.map(\.coordinate))
                        .stroke(Color.secondary, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [4, 8]))
                } else {
                    MapPolyline(coordinates: run.pts.map(\.coordinate))
                        .stroke(Color(UIColor(hex: Route.colors[Route.colorIndex(run.speed)])), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                }
            }
            if let first = points.first {
                Annotation(L("Start"), coordinate: first.coordinate) { dot(Color(UIColor(hex: 0x3FA66A))) }
            }
            if let last = points.last, points.count > 1 {
                Annotation(L("Finish"), coordinate: last.coordinate) { dot(Color(.label)) }
            }
        }
        .mapStyle(.standard(pointsOfInterest: .excludingAll))
        .accessibilityLabel(L("Map of the route"))
    }

    private func dot(_ c: Color) -> some View {
        Circle().fill(c).frame(width: 14, height: 14).overlay(Circle().stroke(.white, lineWidth: 3))
    }
}

struct SpeedLegend: View {
    @Environment(Store.self) private var store
    var body: some View {
        let s = store.settings
        let b = Route.bands.map { Int(Ride.speed($0, s).rounded()) }
        let labels = ["<\(b[0])", "\(b[0])–\(b[1])", "\(b[1])–\(b[2])", "\(b[2])–\(b[3])", "\(b[3])+"]
        HStack(spacing: 8) {
            ForEach(0..<5, id: \.self) { i in
                HStack(spacing: 3) {
                    Capsule().fill(Color(UIColor(hex: Route.colors[i]))).frame(width: 12, height: 4)
                    Text(labels[i])
                }
            }
            Text(Ride.speedUnit(s)).fontWeight(.semibold)
        }
        .font(.caption2)
        .monospacedDigit()
        .foregroundStyle(.secondary)
        .accessibilityLabel(L("Speed colours"))
    }
}
